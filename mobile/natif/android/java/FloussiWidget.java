package io.github.simojelloun.floussi;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.os.Build;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;

/**
 * Widget MoneyOasis : solde par devise et bouton « + Dépense ».
 * Les textes et montants sont préparés par l'appli (js/widget.js) dans files/floussi/widget.json :
 * le widget ne fait que les afficher. Fichier copié par mobile/scripts/configurer-natif.mjs.
 */
public class FloussiWidget extends AppWidgetProvider {

    /** Redessine tous les widgets MoneyOasis posés sur l'écran d'accueil (appelé quand l'appli passe en arrière-plan). */
    public static void refresh(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int[] ids = m.getAppWidgetIds(new ComponentName(ctx, FloussiWidget.class));
        if (ids != null && ids.length > 0) draw(ctx, m, ids);
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        draw(ctx, m, ids);
    }

    private static JSONObject read(Context ctx) {
        File f = new File(new File(ctx.getFilesDir(), "floussi"), "widget.json");
        if (!f.exists()) return null;
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) f.length()];
            int n = 0, r;
            while (n < b.length && (r = in.read(b, n, b.length - n)) > 0) n += r;
            return new JSONObject(new String(b, 0, n, StandardCharsets.UTF_8));
        } catch (Exception e) {
            return null;
        }
    }

    private static PendingIntent open(Context ctx, String url, int code) {
        Intent i = new Intent(ctx, MainActivity.class);
        if (url != null) {
            i.setAction(Intent.ACTION_VIEW);
            i.setData(Uri.parse(url));
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void draw(Context ctx, AppWidgetManager m, int[] ids) {
        JSONObject o = read(ctx);
        String title = "Solde", add = "+ Dépense", note = "Ouvrir MoneyOasis";
        StringBuilder amounts = new StringBuilder();
        boolean hidden = true;
        int accent = 0;
        if (o != null) {
            // couleur choisie dans Réglages › Apparence (teinte foncée : le texte du bouton reste blanc et lisible)
            try { accent = Color.parseColor(o.optString("accent", "")); } catch (Exception e) { accent = 0; }
            title = o.optString("title", title);
            add = o.optString("add", add);
            note = o.optString("note", o.optString("open", note));
            hidden = o.optBoolean("hidden", true);
            JSONArray lines = o.optJSONArray("lines");
            if (!hidden && lines != null) {
                for (int k = 0; k < lines.length(); k++) {
                    JSONObject l = lines.optJSONObject(k);
                    if (l == null) continue;
                    if (amounts.length() > 0) amounts.append('\n');
                    amounts.append(l.optString("amount"));
                }
            }
        }
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.floussi_widget);
            v.setTextViewText(R.id.floussi_widget_title, title);
            v.setTextViewText(R.id.floussi_widget_amount, hidden || amounts.length() == 0 ? "••••" : amounts.toString());
            v.setTextViewText(R.id.floussi_widget_note, note);
            v.setViewVisibility(R.id.floussi_widget_note, note.isEmpty() ? View.GONE : View.VISIBLE);
            v.setTextViewText(R.id.floussi_widget_add, add);
            if (accent != 0 && Build.VERSION.SDK_INT >= 31) v.setColorStateList(R.id.floussi_widget_add, "setBackgroundTintList", ColorStateList.valueOf(accent));
            v.setOnClickPendingIntent(R.id.floussi_widget_root, open(ctx, null, 1));
            v.setOnClickPendingIntent(R.id.floussi_widget_add, open(ctx, "floussi://depense", 2));
            m.updateAppWidget(id, v);
        }
    }
}
