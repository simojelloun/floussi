// CozyMoney : essai de la commande « Ajouter une dépense » dans le simulateur iPhone, en français.
// Le test fait ce que ferait l'utilisateur : il lance l'action depuis l'app Raccourcis, répond « 45 dirhams de taxi hier »
// à la question posée, et vérifie que CozyMoney s'ouvre avec la phrase. L'appli est ici en version gratuite : elle présente donc
// Premium, ce qu'elle ne fait ici que si une phrase est arrivée ; le remplissage lui-même est vérifié par tests/dictee.spec.js.
// Installé dans le projet Xcode par « ruby scripts/essai-siri-ios.rb » (voir WIDGET.md).
import XCTest

final class EssaiSiriUITests: XCTestCase {
    private let app = XCUIApplication()
    private let raccourcis = XCUIApplication(bundleIdentifier: "com.apple.shortcuts")
    private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUpWithError() throws { continueAfterFailure = false }

    func test_Raccourcis() {
        // lancement normal d'abord : si la page reste blanche ici aussi, le simulateur est en cause, pas la commande
        let debut = Date(); app.launch()
        let normale = app.webViews.buttons.firstMatch.waitForExistence(timeout: 120)
        print("LANCEMENT NORMAL page affichée : \(normale), après \(Int(Date().timeIntervalSince(debut))) s"); photo("lancement-normal")
        XCTAssertTrue(normale, "l'appli lancée normalement reste blanche"); app.terminate()
        raccourcis.launch(); sleep(8)
        for t in ["Continuer", "Continue", "Plus tard"] where raccourcis.buttons[t].exists { raccourcis.buttons[t].tap(); sleep(2) }
        photo("raccourcis")
        // iOS 27 s'ouvre sur « Tous les raccourcis » (ceux de l'utilisateur) : ceux des applis sont un cran plus haut, dans « Bibliothèque ».
        if !element(raccourcis).exists, raccourcis.navigationBars.buttons["BackButton"].exists {
            raccourcis.navigationBars.buttons["BackButton"].tap(); sleep(4); photo("raccourcis-bibliotheque")
            for _ in 0..<4 where !raccourcis.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'CozyMoney'")).firstMatch.exists { raccourcis.swipeUp(); sleep(1) }
            print("ARBRE bibliotheque\n" + raccourcis.debugDescription)
        }
        let dossier = raccourcis.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'CozyMoney'")).firstMatch
        if !element(raccourcis).exists, dossier.exists { dossier.tap(); sleep(3); photo("raccourcis-cozymoney") }
        essayer(raccourcis, "raccourcis")
    }

    private func element(_ dans: XCUIApplication) -> XCUIElement {
        dans.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'Ajouter une dépense' AND elementType != 49 AND elementType != 45")).firstMatch
    }
    private func essayer(_ dans: XCUIApplication, _ nom: String) {
        print("ARBRE \(nom)\n" + dans.debugDescription)
        guard element(dans).waitForExistence(timeout: 5) else { XCTFail("\(nom) : action introuvable"); return }
        element(dans).tap()
        let champ = springboard.textFields.firstMatch  // la question arrive après le réveil de l'appli : parfois plus de 6 secondes
        XCTAssertTrue(champ.waitForExistence(timeout: 40), "\(nom) : la question n'est pas posée"); photo(nom + "-question")
        champ.tap(); champ.typeText("45 dirhams de taxi hier"); sleep(1); photo(nom + "-reponse")
        springboard.buttons.matching(NSPredicate(format: "label IN {'Done', 'OK', 'Terminé'}")).firstMatch.tap()  // celui de la question, pas la touche du clavier
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 20), "\(nom) : CozyMoney ne s'est pas ouvert")
        let debut = Date()
        let ouverte = app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Restaurer mes achats'")).firstMatch.waitForExistence(timeout: 90)
        print("LANCEMENT PAR LA COMMANDE phrase arrivée : \(ouverte), après \(Int(Date().timeIntervalSince(debut))) s")
        if !ouverte { print("ARBRE appli\n" + app.debugDescription) }
        photo(nom + "-appli"); XCTAssertTrue(ouverte, "\(nom) : la phrase n'est pas arrivée dans l'appli")
    }

    private func photo(_ nom: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = nom; a.lifetime = .keepAlways; add(a)
    }
}
