// ===== MoneyOasis : widget de l'écran d'accueil (ajouté par mobile/scripts/configurer-natif.mjs) =====
// L'appli écrit Documents/floussi/widget.json ; on le recopie dans le groupe d'applis partagé avec le widget,
// puis on demande au widget de se redessiner. Sans le groupe d'applis (pas encore activé dans Xcode), rien ne se passe.
extension AppDelegate {
    /// Appelé au lancement : met le widget à jour chaque fois que l'appli passe en arrière-plan.
    static func floussiSuivreWidget() {
        NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { _ in
            AppDelegate.floussiPublierWidgetBientot()
        }
    }
    static func floussiPublierWidget() {
        let fm = FileManager.default
        guard let groupe = fm.containerURL(forSecurityApplicationGroupIdentifier: "group.io.github.simojelloun.floussi"),
              let docs = fm.urls(for: .documentDirectory, in: .userDomainMask).first,
              let data = try? Data(contentsOf: docs.appendingPathComponent("floussi/widget.json")) else { return }
        try? data.write(to: groupe.appendingPathComponent("widget.json"), options: .atomic)
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
    }
    static func floussiPublierWidgetBientot() {
        AppDelegate.floussiPublierWidget()
        // l'appli finit d'écrire widget.json juste après le passage en arrière-plan : seconde copie un peu plus tard
        var tache: UIBackgroundTaskIdentifier = .invalid
        tache = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(tache); tache = .invalid }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
            AppDelegate.floussiPublierWidget()
            if tache != .invalid { UIApplication.shared.endBackgroundTask(tache); tache = .invalid }
        }
    }
}
