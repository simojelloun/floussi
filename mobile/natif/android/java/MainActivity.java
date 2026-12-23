package io.github.simojelloun.floussi;

import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.BridgeActivity;

// MoneyOasis : en quittant l'appli, le widget de l'écran d'accueil est redessiné avec le dernier solde.
// (Fichier écrit par mobile/scripts/configurer-natif.mjs.)
public class MainActivity extends BridgeActivity {
    @Override
    public void onPause() {
        super.onPause();
        FloussiWidget.refresh(this);
        // l'appli finit d'écrire widget.json juste après : seconde mise à jour un peu plus tard
        new Handler(Looper.getMainLooper()).postDelayed(() -> FloussiWidget.refresh(getApplicationContext()), 1500);
    }
}
