package io.github.simojelloun.floussi.sync;

import android.app.Activity;
import android.net.Uri;
import android.os.Build;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Fichiers de synchronisation de MoneyOasis dans le dossier caché de l'appli, dans le Google Drive de l'utilisateur
 * (appDataFolder : invisible dans Drive, et MoneyOasis n'a accès à aucun autre fichier).
 * Codes d'erreur attendus par js/synchro.js : offline, auth, cancel, quota, setup, error.
 */
@CapacitorPlugin(name = "FloussiSync")
public class FloussiSyncPlugin extends Plugin {

    private static final String SCOPE = "https://www.googleapis.com/auth/drive.appdata";
    private static final String API = "https://www.googleapis.com/drive/v3/files";
    private static final String UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

    /** Opération à faire avec un jeton d'accès, hors du fil de l'interface. */
    private interface Work {
        JSObject run(String token) throws Exception;
    }

    private static class Refus extends Exception {
        final String code;

        Refus(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    private final ExecutorService pool = Executors.newSingleThreadExecutor();
    /** nom du fichier → identifiant Drive (rempli par list, utilisé uniquement dans pool) */
    private final Map<String, String> ids = new LinkedHashMap<>();
    private ActivityResultLauncher<IntentSenderRequest> consent;
    private PluginCall waiting;

    @Override
    public void load() {
        consent = bridge.registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), result -> {
            PluginCall call = waiting;
            waiting = null;
            if (call == null) return;
            if (result.getResultCode() != Activity.RESULT_OK) {
                call.reject("Annulé", "cancel");
                return;
            }
            try {
                Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(result.getData());
                call.resolve(device());
            } catch (ApiException e) {
                call.reject(e.getMessage(), code(e));
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        pool.shutdown();
    }

    // ----- méthodes appelées depuis JavaScript -----

    /** Demande l'accord de l'utilisateur (choix du compte Google) si ce n'est pas déjà fait. */
    @PluginMethod
    public void connect(PluginCall call) {
        authorize(call, true, r -> call.resolve(device()));
    }

    @PluginMethod
    public void list(PluginCall call) {
        run(call, this::listFiles);
    }

    @PluginMethod
    public void read(PluginCall call) {
        run(call, token -> {
            byte[] gz = http("GET", API + "/" + fileId(token, call.getString("name")) + "?alt=media", token, null, null);
            JSObject o = new JSObject();
            try (InputStream in = new GZIPInputStream(new java.io.ByteArrayInputStream(gz))) {
                o.put("data", new String(all(in), StandardCharsets.UTF_8));
            }
            return o;
        });
    }

    @PluginMethod
    public void write(PluginCall call) {
        run(call, token -> {
            String name = call.getString("name"), data = call.getString("data");
            if (name == null || data == null) throw new Refus("error", "name");
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            try (OutputStream gz = new GZIPOutputStream(buf)) {
                gz.write(data.getBytes(StandardCharsets.UTF_8));
            }
            if (!ids.containsKey(name)) listFiles(token);
            String id = ids.get(name);
            byte[] res;
            if (id != null) {
                res = http("PATCH", UPLOAD + "/" + id + "?uploadType=media&fields=id,md5Checksum", token, "application/gzip", buf.toByteArray());
            } else {
                String sep = "floussi" + System.nanoTime();
                JSONObject meta = new JSONObject().put("name", name).put("parents", new JSONArray().put("appDataFolder"));
                ByteArrayOutputStream body = new ByteArrayOutputStream();
                body.write(("--" + sep + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + meta + "\r\n--" + sep + "\r\nContent-Type: application/gzip\r\n\r\n").getBytes(StandardCharsets.UTF_8));
                buf.writeTo(body);
                body.write(("\r\n--" + sep + "--").getBytes(StandardCharsets.UTF_8));
                res = http("POST", UPLOAD + "?uploadType=multipart&fields=id,md5Checksum", token, "multipart/related; boundary=" + sep, body.toByteArray());
            }
            JSONObject f = new JSONObject(new String(res, StandardCharsets.UTF_8));
            ids.put(name, f.getString("id"));
            JSObject o = new JSObject();
            o.put("rev", f.optString("md5Checksum"));
            return o;
        });
    }

    @PluginMethod
    public void remove(PluginCall call) {
        run(call, token -> {
            String name = call.getString("name");
            http("DELETE", API + "/" + fileId(token, name), token, null, null);
            ids.remove(name);
            return new JSObject();
        });
    }

    // ----- Google Drive -----

    private JSObject listFiles(String token) throws Exception {
        JSArray files = new JSArray();
        ids.clear();
        String page = "";
        do {
            Uri.Builder u = Uri.parse(API).buildUpon()
                .appendQueryParameter("spaces", "appDataFolder")
                .appendQueryParameter("fields", "nextPageToken,files(id,name,md5Checksum)")
                .appendQueryParameter("orderBy", "modifiedTime desc")
                .appendQueryParameter("pageSize", "1000");
            if (!page.isEmpty()) u.appendQueryParameter("pageToken", page);
            JSONObject r = new JSONObject(new String(http("GET", u.build().toString(), token, null, null), StandardCharsets.UTF_8));
            JSONArray l = r.optJSONArray("files");
            for (int i = 0; l != null && i < l.length(); i++) {
                JSONObject f = l.getJSONObject(i);
                String name = f.getString("name");
                if (ids.containsKey(name)) continue; // Drive accepte deux fichiers du même nom : on garde le plus récent
                ids.put(name, f.getString("id"));
                JSObject o = new JSObject();
                o.put("name", name);
                o.put("rev", f.optString("md5Checksum"));
                files.put(o);
            }
            page = r.optString("nextPageToken", "");
        } while (!page.isEmpty());
        JSObject o = new JSObject();
        o.put("files", files);
        return o;
    }

    private String fileId(String token, String name) throws Exception {
        if (!ids.containsKey(name)) listFiles(token);
        String id = ids.get(name);
        if (id == null) throw new Refus("error", "Fichier introuvable");
        return id;
    }

    private static byte[] http(String method, String url, String token, String type, byte[] body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setRequestProperty("Authorization", "Bearer " + token);
            if (method.equals("PATCH")) {
                c.setRequestMethod("POST");
                c.setRequestProperty("X-HTTP-Method-Override", "PATCH");
            } else {
                c.setRequestMethod(method);
            }
            if (body != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", type);
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream out = c.getOutputStream()) {
                    out.write(body);
                }
            }
            int s = c.getResponseCode();
            if (s < 300) {
                try (InputStream in = c.getInputStream()) {
                    return in == null ? new byte[0] : all(in);
                }
            }
            String err = "";
            try (InputStream in = c.getErrorStream()) {
                if (in != null) err = new String(all(in), StandardCharsets.UTF_8);
            }
            if (s == 401) throw new Refus("auth", err);
            if (err.contains("storageQuotaExceeded")) throw new Refus("quota", err);
            if (err.contains("accessNotConfigured") || err.contains("SERVICE_DISABLED")) throw new Refus("setup", err);
            if (err.contains("insufficientPermissions") || err.contains("ACCESS_TOKEN_SCOPE_INSUFFICIENT")) throw new Refus("auth", err);
            if (s == 429 || s >= 500 || err.contains("ateLimitExceeded")) throw new Refus("offline", err);
            throw new Refus("error", s + " " + err);
        } finally {
            c.disconnect();
        }
    }

    private static byte[] all(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
        return out.toByteArray();
    }

    // ----- autorisation et exécution -----

    private interface Granted {
        void accept(AuthorizationResult r);
    }

    private void authorize(PluginCall call, boolean ask, Granted then) {
        AuthorizationRequest req = AuthorizationRequest.builder().setRequestedScopes(Collections.singletonList(new Scope(SCOPE))).build();
        Identity.getAuthorizationClient(getActivity())
            .authorize(req)
            .addOnSuccessListener(r -> {
                if (!r.hasResolution()) {
                    then.accept(r);
                } else if (!ask || r.getPendingIntent() == null) {
                    call.reject("Accord nécessaire", "auth"); // jamais de fenêtre Google sans geste de l'utilisateur
                } else {
                    if (waiting != null) waiting.reject("Annulé", "cancel");
                    waiting = call;
                    consent.launch(new IntentSenderRequest.Builder(r.getPendingIntent().getIntentSender()).build());
                }
            })
            .addOnFailureListener(e -> call.reject(e.getMessage(), code(e)));
    }

    private void run(PluginCall call, Work work) {
        run(call, work, true);
    }

    private void run(PluginCall call, Work work, boolean retry) {
        authorize(call, false, r -> pool.execute(() -> {
            String token = r.getAccessToken();
            try {
                call.resolve(work.run(token));
            } catch (Refus e) {
                if (e.code.equals("auth") && retry && token != null) {
                    // jeton périmé gardé en mémoire par Google Play : on l'oublie et on réessaie une fois
                    Identity.getAuthorizationClient(getActivity())
                        .clearToken(ClearTokenRequest.builder().setToken(token).build())
                        .addOnCompleteListener(t -> run(call, work, false));
                } else {
                    call.reject(e.getMessage(), e.code);
                }
            } catch (IOException e) {
                call.reject(e.getMessage(), "offline");
            } catch (Exception e) {
                call.reject(e.getMessage(), "error");
            }
        }));
    }

    private static String code(Exception e) {
        if (!(e instanceof ApiException)) return "error";
        switch (((ApiException) e).getStatusCode()) {
            case CommonStatusCodes.CANCELED:
                return "cancel";
            case CommonStatusCodes.NETWORK_ERROR:
            case CommonStatusCodes.TIMEOUT:
                return "offline";
            case CommonStatusCodes.SIGN_IN_REQUIRED:
            case CommonStatusCodes.RESOLUTION_REQUIRED:
                return "auth";
            case CommonStatusCodes.DEVELOPER_ERROR:
            case CommonStatusCodes.API_NOT_CONNECTED:
                return "setup";
            default:
                return "error";
        }
    }

    private static JSObject device() {
        JSObject o = new JSObject();
        String m = Build.MODEL == null ? "" : Build.MODEL, f = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
        o.put("device", m.toLowerCase().startsWith(f.toLowerCase()) ? m : f.substring(0, 1).toUpperCase() + f.substring(1) + " " + m);
        return o;
    }
}
