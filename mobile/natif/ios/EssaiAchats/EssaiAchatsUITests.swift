// CozyMoney : essai des achats Premium dans le simulateur iPhone, avec le magasin d'essai de Xcode.
// Aucun compte Apple, aucun produit dans App Store Connect, rien de réel n'est acheté.
// Le test pilote la vraie appli (mêmes écrans, même module d'achat @capgo/native-purchases, StoreKit 2)
// et joue le rôle du magasin : achat, achat fait sur un autre appareil, résiliation, expiration, remboursement, « Demander l'achat ».
// Installé dans le projet Xcode par « npm run essai-achats-ios » (voir NOTICE.md, section 7 quater).
import StoreKitTest
import XCTest

final class EssaiAchatsUITests: XCTestCase {
    private let annuel = "floussi_pro_annuel"
    private let aVie = "floussi_pro_a_vie"
    private let app = XCUIApplication()
    private var magasin: SKTestSession!

    override func setUpWithError() throws {
        continueAfterFailure = false
        magasin = try SKTestSession(configurationFileNamed: "CozyMoney")
        magasin.resetToDefaultState()
        magasin.disableDialogs = true
        magasin.clearTransactions()
        magasin.storefront = "FRA"
        magasin.locale = Locale(identifier: "fr_FR")
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR"]
    }

    override func tearDownWithError() throws {
        photo("fin")
        app.terminate()
        magasin.clearTransactions()
    }

    // MARK: - Les essais

    /// L'offre affiche les prix du magasin, l'essai d'un mois et les deux formules.
    func test1_OffreEtPrix() {
        lancer()
        ouvrirOffre()
        attendre("7,99")
        attendre("19,99")
        attendre("Essayer gratuitement pendant 1 mois")
        attendre("Restaurer mes achats")
        photo("offre")
    }

    /// Abonnement annuel avec essai : actif tout de suite, encore actif après relance, puis résiliation et expiration.
    func test2_AbonnementAnnuel() throws {
        lancer()
        ouvrirOffre()
        toucher("Essayer gratuitement pendant 1 mois")
        attendre("Actif")
        toucher("Actif")
        attendre("Premium est actif")
        attendre("renouvelé le")
        attendre("Gérer mon abonnement")
        photo("abonnement-actif")

        // l'appli relancée relit l'abonnement dans le magasin
        relancer()
        ouvrirReglages()
        attendre("Actif")

        // résiliation dans les réglages du compte : Premium reste jusqu'à l'échéance, l'écran le dit
        let achat = try XCTUnwrap(magasin.allTransactions().first { $0.productIdentifier == annuel }, "abonnement absent du magasin d'essai")
        try magasin.disableAutoRenewForTransaction(identifier: numericCast(achat.identifier))
        relancer()
        ouvrirReglages()
        toucher("Actif")
        attendre("Abonnement arrêté")
        photo("abonnement-arrete")

        // fin de l'abonnement : retour à la version gratuite, et l'essai gratuit n'est plus promis (il a déjà servi)
        try magasin.expireSubscription(productIdentifier: annuel)
        relancer()
        ouvrirReglages()
        toucher("Passer à CozyMoney Premium")
        attendre("S'abonner à CozyMoney Premium")
        XCTAssertFalse(element("Essayer gratuitement").exists, "l'essai gratuit est encore proposé alors qu'il a déjà servi")
        photo("apres-expiration")
    }

    /// Achat à vie : pas d'abonnement à gérer ; un remboursement retire Premium sans relancer l'appli.
    func test3_AchatAVie() throws {
        lancer()
        ouvrirOffre()
        toucher("Un seul paiement")
        toucher("Acheter à vie")
        attendre("Actif")
        toucher("Actif")
        attendre("Premium est actif")
        attendre("rien à renouveler")
        XCTAssertFalse(element("Gérer mon abonnement").exists, "un achat à vie n'a pas d'abonnement à gérer")
        photo("a-vie-actif")
        fermer()

        let achat = try XCTUnwrap(magasin.allTransactions().first { $0.productIdentifier == aVie }, "achat à vie absent du magasin d'essai")
        try magasin.refundTransaction(identifier: numericCast(achat.identifier))
        attendre("Passer à CozyMoney Premium")
    }

    /// Rien à restaurer, puis un achat fait ailleurs (autre appareil, code) : Premium arrive tout seul, et à l'ouverture suivante.
    func test4_RestaurerEtAchatFaitAilleurs() throws {
        lancer()
        ouvrirOffre()
        toucher("Restaurer mes achats")
        message("Aucun achat CozyMoney Premium")

        try magasin.buyProduct(productIdentifier: aVie)
        attendre("Actif")
        photo("achat-fait-ailleurs")

        relancer()
        ouvrirReglages()
        attendre("Actif")
    }

    /// « Demander l'achat » (accord d'un parent) : l'appli dit que l'achat attend, puis active Premium quand il est accepté.
    func test5_DemanderLAchat() throws {
        magasin.askToBuyEnabled = true
        lancer()
        ouvrirOffre()
        toucher("Essayer gratuitement pendant 1 mois")
        photo("achat-en-attente")
        message("Achat en attente de validation")
        attendre("Passer à CozyMoney Premium")

        let achat = try XCTUnwrap(magasin.allTransactions().first { $0.productIdentifier == annuel }, "demande d'achat absente du magasin d'essai")
        try magasin.approveAskToBuyTransaction(identifier: numericCast(achat.identifier))
        attendre("Actif")
    }

    /// Achat refusé par le magasin : message clair, l'appli reste en version gratuite.
    func test6_AchatRefuse() {
        magasin.failTransactionsEnabled = true
        lancer()
        ouvrirOffre()
        toucher("Essayer gratuitement pendant 1 mois")
        message("pas abouti")
        attendre("Passer à CozyMoney Premium")
    }

    // MARK: - Outils

    private func lancer() {
        app.launch()
        XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: 180), "l'appli ne s'affiche pas")
        passerTutoriel()
        attendre("Réglages", .link, delai: 180)
        sleep(4) // l'appli relit les achats dans le magasin juste après son démarrage
    }

    /// Au tout premier lancement, le tutoriel couvre l'appli : on le passe. Aux lancements suivants, « Réglages » est là tout de suite.
    private func passerTutoriel() {
        let passer = app.webViews.buttons.matching(NSPredicate(format: "label == %@", "Passer")).firstMatch
        let limite = Date().addingTimeInterval(180)
        while Date() < limite {
            if passer.exists { sleep(1); passer.tap(); sleep(1); if !passer.exists { return } }
            else if element("Réglages", .link).exists {
                // le tutoriel peut s'ouvrir juste après l'Accueil
                if !passer.waitForExistence(timeout: 3) { return }
            } else { sleep(1) }
        }
    }

    private func relancer() {
        app.terminate()
        lancer()
    }

    private func ouvrirReglages() {
        toucher("Réglages", .link)
        // tout premier lancement d'un simulateur encore froid : l'appui peut se perdre et l'Accueil reste affiché ; on appuie une seconde fois
        if !element("CozyMoney Premium").waitForExistence(timeout: 20) { toucher("Réglages", .link) }
        attendre("CozyMoney Premium")
        sleep(1)
    }

    private func ouvrirOffre() {
        ouvrirReglages()
        toucher("Passer à CozyMoney Premium")
        attendre("Voyez venir la fin du mois")
    }

    private func element(_ texte: String, _ type: XCUIElement.ElementType = .any) -> XCUIElement {
        app.webViews.descendants(matching: type).matching(NSPredicate(format: "label CONTAINS %@", texte)).firstMatch
    }

    /// Message bref de l'appli (bandeau en bas de l'écran). Il est aussi écrit dans la zone lue par VoiceOver, que le test
    /// ne voit pas tant que la feuille Premium est ouverte : on la referme d'abord.
    private func message(_ texte: String, file: StaticString = #filePath, line: UInt = #line) {
        sleep(2)
        fermer(file: file, line: line)
        attendre(texte, file: file, line: line)
    }

    /// Referme la feuille ouverte, par sa croix. (Le titre de la feuille porte aussi le mot « Fermer » pour un lecteur
    /// d'écran : on vise donc le bouton lui-même, par son nom exact.)
    private func fermer(file: StaticString = #filePath, line: UInt = #line) {
        let croix = app.webViews.buttons.matching(NSPredicate(format: "label == %@", "Fermer")).firstMatch
        if !croix.waitForExistence(timeout: 45) {
            photo("manque-Fermer")
            XCTFail("bouton « Fermer » introuvable. Écran : \(ecran())", file: file, line: line)
        }
        croix.tap()
        sleep(1)
    }

    /// Ce que l'écran affiche, pour comprendre un échec sans avoir l'image sous les yeux.
    private func ecran() -> String {
        guard let racine = try? app.webViews.firstMatch.snapshot() else { return "(écran illisible)" }
        var textes: [String] = []
        var vus = Set<String>()
        func lire(_ e: XCUIElementSnapshot) {
            if !e.label.isEmpty && vus.insert(e.label).inserted { textes.append(e.label) }
            e.children.forEach(lire)
        }
        lire(racine)
        return String(textes.joined(separator: " | ").prefix(2500))
    }

    /// Ce que le magasin d'essai a enregistré (état 1 : payé) : dit si c'est l'achat ou l'appli qui n'a pas suivi.
    private func achats() -> String {
        let liste = magasin.allTransactions().map { "\($0.productIdentifier) état \($0.state.rawValue)" }
        return liste.isEmpty ? "aucun achat" : liste.joined(separator: ", ")
    }

    @discardableResult
    private func attendre(_ texte: String, _ type: XCUIElement.ElementType = .any, delai: TimeInterval = 45,
                          file: StaticString = #filePath, line: UInt = #line) -> XCUIElement {
        let e = element(texte, type)
        if !e.waitForExistence(timeout: delai) {
            photo("manque-" + texte)
            XCTFail("texte attendu à l'écran : « \(texte) ». Magasin : \(achats()). Écran : \(ecran())", file: file, line: line)
        }
        return e
    }

    private func toucher(_ texte: String, _ type: XCUIElement.ElementType = .any, file: StaticString = #filePath, line: UInt = #line) {
        let e = attendre(texte, type, file: file, line: line)
        let vue = app.webViews.firstMatch
        var essais = 0
        // hors de l'écran : on fait défiler vers lui (la feuille Premium est plus haute que l'écran)
        while !e.isHittable && essais < 6 {
            if e.frame.midY < vue.frame.midY { vue.swipeDown(velocity: .slow) } else { vue.swipeUp(velocity: .slow) }
            essais += 1
        }
        if e.isHittable { e.tap() } else { e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
    }

    private func photo(_ nom: String) {
        let p = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        p.name = nom
        p.lifetime = .keepAlways
        add(p)
    }
}
