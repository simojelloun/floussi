// CozyMoney : action « Proposer une dépense depuis la banque » pour une automatisation « Notification » de l'app Raccourcis (iOS 27 et plus).
// L'utilisateur choisit l'appli de sa banque ; iOS donne le texte de chaque notification à cette action, sans ouvrir CozyMoney.
// Ici on range seulement le texte dans un dossier privé de l'appli. js/banque.js le lit à l'ouverture suivante, cherche le montant
// et le commerçant, propose la dépense sur l'Accueil, puis efface le fichier : rien n'est enregistré sans l'utilisateur.
// L'action ne rend aucun résultat : sinon, Raccourcis demanderait une autorisation, impossible à donner téléphone verrouillé.
// Textes : Localizable.strings, dans les quatre langues.
import AppIntents
import Foundation

@available(iOS 16.0, *)
struct NoterBanqueIntent: AppIntent {
    static var title: LocalizedStringResource = "Suggest an expense from my bank"
    static var description = IntentDescription("Gives CozyMoney the text of a bank notification. CozyMoney then suggests the expense on its Home screen: you check it, then save.")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "Notification text", requestValueDialog: "What does the notification say?")
    var texte: String

    static var parameterSummary: some ParameterSummary { Summary("Suggest an expense from \(\.$texte)") }

    /// Même dossier que BANK_DIR dans js/banque.js ; « LIBRARY » de Capacitor : privé, jamais visible dans Fichiers.
    static let dossier = "floussi/banque"
    /// Au-delà, les plus anciens sont effacés : appli jamais rouverte, ou automatisation posée sur une appli bavarde.
    static let maximum = 60

    func perform() async throws -> some IntentResult {
        let propre = texte.trimmingCharacters(in: .whitespacesAndNewlines)
        // sans aucun chiffre, il n'y a pas de montant : rien n'est gardé
        guard propre.rangeOfCharacter(from: .decimalDigits) != nil else { return .result() }
        let fm = FileManager.default
        let racine = try fm.url(for: .libraryDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        let ici = racine.appendingPathComponent(Self.dossier, isDirectory: true)
        try fm.createDirectory(at: ici, withIntermediateDirectories: true)
        let ms = Int(Date().timeIntervalSince1970 * 1000)
        let fichier = ici.appendingPathComponent("\(ms)-\(UUID().uuidString.prefix(8)).txt")
        // lisible après le premier déverrouillage : une notification arrive souvent téléphone verrouillé
        try Data(String(propre.prefix(600)).utf8).write(to: fichier, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        let tous = ((try? fm.contentsOfDirectory(atPath: ici.path)) ?? []).filter { $0.hasSuffix(".txt") }.sorted()
        for vieux in tous.dropLast(Self.maximum) { try? fm.removeItem(at: ici.appendingPathComponent(vieux)) }
        return .result()
    }
}
