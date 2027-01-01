// CozyMoney : commande Siri « Ajoute une dépense dans CozyMoney » (iOS 16 et plus ; l'appli reste compatible iOS 15).
// Siri demande quelle dépense, écoute la réponse, puis ouvre l'appli avec la phrase. js/widget.js la reçoit par l'adresse
// floussi://depense?dit=… et js/dictee.js remplit la saisie : rien n'est enregistré tant que l'utilisateur n'a pas validé.
// C'est Siri qui écoute, avec les règles d'Apple ; l'appli ne reçoit que le texte.
// Textes : Localizable.strings (question, titres) et AppShortcuts.strings (phrases à dire), dans les quatre langues.
import AppIntents
import Capacitor
import UIKit

@available(iOS 16.0, *)
struct AjouterDepenseIntent: AppIntent {
    static var title: LocalizedStringResource = "Add an expense"
    static var description = IntentDescription("Opens CozyMoney with the expense filled in from your sentence. Check it, then save.")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "Expense", requestValueDialog: "Which expense?")
    var phrase: String

    static var parameterSummary: some ParameterSummary { Summary("Add the expense \(\.$phrase)") }

    @MainActor
    func perform() async throws -> some IntentResult {
        // « n » distingue deux demandes, même avec la même phrase, et évite de reprendre la même deux fois.
        let texte = String(phrase.prefix(200)).addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
        let n = Int(Date().timeIntervalSince1970 * 1000)
        if let url = URL(string: "floussi://depense?n=\(n)&dit=\(texte)") {
            // même chemin que le widget ; si la page n'est pas encore prête, Capacitor garde l'adresse pour elle
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: url)
        }
        return .result()
    }
}

@available(iOS 16.0, *)
struct CozyMoneyShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AjouterDepenseIntent(),
            phrases: [
                "Add an expense in \(.applicationName)",
                "Add an expense to \(.applicationName)",
                "New expense in \(.applicationName)",
                "Log an expense in \(.applicationName)",
                "Expense \(.applicationName)",
                "Enter an expense in \(.applicationName)",
                "Enter a new expense in \(.applicationName)",
                "Add an expense with \(.applicationName)",
                "Add an expense on \(.applicationName)",
                "Add a new expense to \(.applicationName)",
                "New expense with \(.applicationName)",
                "\(.applicationName) new expense",
                "\(.applicationName) add an expense"
            ],
            shortTitle: "Add an expense",
            systemImageName: "plus.circle.fill"
        )
    }
}
