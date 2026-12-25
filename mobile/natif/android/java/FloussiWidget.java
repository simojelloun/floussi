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
import android.os.Bundle;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;

/**
 * Widget CozyMoney, qui s'adapte à sa taille :
 *  - petit : solde, dépenses du mois, « + Dépense » ;
 *  - moyen (large d'au moins 250 dp) : en plus, budget du mois en barre et « + Revenu » ;
 *  - grand (haut d'au moins 280 dp) : en plus, revenus et dépenses du mois, 3 échéances et le premier objectif d'épargne.
 * Si un code de verrouillage est activé dans l'appli, aucun montant n'est fourni (« •••• »).
 * Les textes et montants sont préparés par l'appli (js/widget.js) dans files/floussi/widget.json :
 * le widget ne fait que les afficher. Fichier copié par mobile/scripts/configurer-natif.mjs.
 */
public class FloussiWidget extends AppWidgetProvider {

    /** Redessine tous les widgets CozyMoney posés sur l'écran d'accueil (appelé quand l'appli passe en arrière-plan). */
    public static void refresh(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int[] ids = m.getAppWidgetIds(new ComponentName(ctx, FloussiWidget.class));
        if (ids != null && ids.length > 0) draw(ctx, m, ids);
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        draw(ctx, m, ids);
    }

    /** Le widget a été agrandi ou réduit : on choisit à nouveau ce qu'il montre. */
    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager m, int id, Bundle options) {
        draw(ctx, m, new int[]{id});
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

    private static final int[][] DUE = {
        {R.id.floussi_widget_due1, R.id.floussi_widget_due1_title, R.id.floussi_widget_due1_amount},
        {R.id.floussi_widget_due2, R.id.floussi_widget_due2_title, R.id.floussi_widget_due2_amount},
        {R.id.floussi_widget_due3, R.id.floussi_widget_due3_title, R.id.floussi_widget_due3_amount}};

    private static void text(RemoteViews v, int id, String s) {
        v.setTextViewText(id, s);
        v.setViewVisibility(id, s == null || s.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private static int stateColor(String state, int accent) {
        if ("crit".equals(state)) return Color.parseColor("#B3283A");
        if ("warn".equals(state)) return Color.parseColor("#CC7300");
        return accent;
    }

    private static void bar(RemoteViews v, int id, double r, int color) {
        v.setProgressBar(id, 100, (int) Math.round(Math.max(0, Math.min(1, r)) * 100), false);
        if (color != 0 && Build.VERSION.SDK_INT >= 31) v.setColorStateList(id, "setProgressTintList", ColorStateList.valueOf(color));
    }

    private static void draw(Context ctx, AppWidgetManager m, int[] ids) {
        JSONObject o = read(ctx);
        if (o == null) o = new JSONObject();
        int accent = 0;
        // couleur choisie dans Réglages › Apparence (teinte foncée : le texte du bouton reste blanc et lisible)
        try { accent = Color.parseColor(o.optString("accent", "")); } catch (Exception e) { accent = 0; }
        String title = o.optString("title", "Solde"), add = o.optString("add", "+ Dépense"), addRev = o.optString("addRev", "+ Revenu");
        String note = o.optString("note", o.optString("open", "Ouvrir CozyMoney"));
        boolean hidden = o.optBoolean("hidden", true);
        StringBuilder amounts = new StringBuilder();
        JSONArray lines = o.optJSONArray("lines");
        if (!hidden && lines != null) {
            for (int k = 0; k < Math.min(2, lines.length()); k++) {
                JSONObject l = lines.optJSONObject(k);
                if (l == null) continue;
                if (amounts.length() > 0) amounts.append('\n');
                amounts.append(l.optString("amount"));
            }
        }
        if (amounts.length() == 0) hidden = true;
        JSONObject month = hidden ? null : o.optJSONObject("month");
        JSONObject budget = hidden ? null : o.optJSONObject("budget");
        JSONObject due = hidden ? null : o.optJSONObject("due");
        JSONObject goal = hidden ? null : o.optJSONObject("goal");
        JSONObject txt = o.optJSONObject("txt");
        if (txt == null) txt = new JSONObject();

        for (int id : ids) {
            Bundle op = m.getAppWidgetOptions(id);
            int w = op == null ? 0 : op.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            int h = op == null ? 0 : op.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            boolean wide = w >= 250, tall = wide && h >= 280;

            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.floussi_widget);
            v.setTextViewText(R.id.floussi_widget_title, title);
            v.setTextViewText(R.id.floussi_widget_amount, hidden ? "••••" : amounts.toString());

            // grand : revenus et dépenses du mois à droite du titre
            text(v, R.id.floussi_widget_month, tall && month != null ? month.optString("rev") + "\n" + month.optString("dep") : "");

            // budget du mois (moyen et grand)
            boolean showBudget = wide && budget != null;
            v.setViewVisibility(R.id.floussi_widget_budget, showBudget ? View.VISIBLE : View.GONE);
            if (showBudget) {
                v.setTextViewText(R.id.floussi_widget_budget_text, tall
                    ? txt.optString("budget", "") + " · " + budget.optString("rest")
                    : budget.optString("spent") + " " + budget.optString("of"));
                bar(v, R.id.floussi_widget_budget_bar, budget.optDouble("r", 0), stateColor(budget.optString("state"), accent));
            }
            // la petite ligne du bas : dépenses du mois (ou message si masqué), sauf quand la barre de budget la remplace
            String depLine = month != null ? month.optString("depLabel") + " " + month.optString("depAmt") : note;
            text(v, R.id.floussi_widget_note, hidden ? note : (showBudget && !tall ? "" : (tall ? "" : depLine)));

            // échéances (grand)
            JSONArray items = due == null ? null : due.optJSONArray("items");
            v.setViewVisibility(R.id.floussi_widget_due, tall && due != null ? View.VISIBLE : View.GONE);
            if (tall && due != null) {
                int n = items == null ? 0 : items.length();
                v.setTextViewText(R.id.floussi_widget_due_title, n == 0 ? txt.optString("noDue", "") : txt.optString("due", ""));
                for (int k = 0; k < 3; k++) {
                    JSONObject x = k < n ? items.optJSONObject(k) : null;
                    v.setViewVisibility(DUE[k][0], x == null ? View.GONE : View.VISIBLE);
                    if (x == null) continue;
                    v.setTextViewText(DUE[k][1], x.optString("title") + " · " + x.optString("date"));
                    v.setTextViewText(DUE[k][2], x.optString("amount"));
                }
                v.setOnClickPendingIntent(R.id.floussi_widget_due, open(ctx, "floussi://echeances", 4));
            }

            // premier objectif d'épargne (grand)
            v.setViewVisibility(R.id.floussi_widget_goal, tall && goal != null ? View.VISIBLE : View.GONE);
            if (tall && goal != null) {
                v.setTextViewText(R.id.floussi_widget_goal_title, goal.optString("label") + " · " + goal.optInt("pct") + " %");
                bar(v, R.id.floussi_widget_goal_bar, goal.optDouble("r", 0), Color.parseColor("#1E7A46"));
                v.setTextViewText(R.id.floussi_widget_goal_line, goal.optString("line"));
                v.setOnClickPendingIntent(R.id.floussi_widget_goal, open(ctx, "floussi://objectifs", 5));
            }

            v.setTextViewText(R.id.floussi_widget_add, add);
            v.setTextViewText(R.id.floussi_widget_add_rev, addRev);
            v.setViewVisibility(R.id.floussi_widget_add_rev, wide ? View.VISIBLE : View.GONE);
            if (accent != 0 && Build.VERSION.SDK_INT >= 31) v.setColorStateList(R.id.floussi_widget_add, "setBackgroundTintList", ColorStateList.valueOf(accent));
            v.setOnClickPendingIntent(R.id.floussi_widget_root, open(ctx, null, 1));
            v.setOnClickPendingIntent(R.id.floussi_widget_add, open(ctx, "floussi://depense", 2));
            v.setOnClickPendingIntent(R.id.floussi_widget_add_rev, open(ctx, "floussi://revenu", 3));
            if (showBudget) v.setOnClickPendingIntent(R.id.floussi_widget_budget, open(ctx, "floussi://budgets", 6));
            m.updateAppWidget(id, v);
        }
    }
}
