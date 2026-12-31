// CozyMoney : essai de la commande « Ajouter une dépense » dans le simulateur iPhone, en français.
// Le test fait ce que ferait l'utilisateur : il lance l'action depuis l'app Raccourcis, répond « 45 dirhams de taxi hier »
// à la question posée, et vérifie que CozyMoney s'ouvre avec la phrase. L'appli est ici en version gratuite : elle présente donc
// « Saisie en une phrase » (Premium) ; le remplissage lui-même est vérifié par tests/dictee.spec.js.
// Installé dans le projet Xcode par « ruby scripts/essai-siri-ios.rb » (voir WIDGET.md).
import XCTest

final class EssaiSiriUITests: XCTestCase {
    private let app = XCUIApplication()
    private let raccourcis = XCUIApplication(bundleIdentifier: "com.apple.shortcuts")
    private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUpWithError() throws { continueAfterFailure = false }

    func test_Raccourcis() {
        app.launch(); sleep(8); app.terminate()
        raccourcis.launch(); sleep(8)
        for t in ["Continuer", "Continue", "Plus tard"] where raccourcis.buttons[t].exists { raccourcis.buttons[t].tap(); sleep(2) }
        photo("raccourcis")
        let dossier = raccourcis.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'CozyMoney'")).firstMatch
        if !element(raccourcis).exists, dossier.exists { dossier.tap(); sleep(3); photo("raccourcis-cozymoney") }
        essayer(raccourcis, "raccourcis")
    }

    /// La même action, posée dans un raccourci créé à la main.
    func test_RaccourciPerso() {
        raccourcis.launch(); sleep(6)
        raccourcis.buttons["Créer un raccourci"].firstMatch.tap(); sleep(4); photo("perso-1")
        print("ARBRE perso 1\n" + raccourcis.debugDescription)
        let champ = raccourcis.searchFields.firstMatch
        XCTAssertTrue(champ.waitForExistence(timeout: 5)); champ.tap(); champ.typeText("Ajouter une dépense"); sleep(4); photo("perso-2")
        print("ARBRE perso 2\n" + raccourcis.debugDescription)
        element(raccourcis).tap(); sleep(4); photo("perso-3")
        print("ARBRE perso 3\n" + raccourcis.debugDescription)
    }

    private func element(_ dans: XCUIApplication) -> XCUIElement {
        dans.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'Ajouter une dépense' AND elementType != 49 AND elementType != 45")).firstMatch
    }
    private func essayer(_ dans: XCUIApplication, _ nom: String) {
        print("ARBRE \(nom)\n" + dans.debugDescription)
        guard element(dans).waitForExistence(timeout: 5) else { XCTFail("\(nom) : action introuvable"); return }
        element(dans).tap(); sleep(6); photo(nom + "-question")
        print("ARBRE \(nom) question\n" + springboard.debugDescription + dans.debugDescription)
        for a in [springboard, dans] {
            let champ = a.textFields.firstMatch.exists ? a.textFields.firstMatch : a.textViews.firstMatch
            guard champ.exists else { continue }
            champ.tap(); champ.typeText("45 dirhams de taxi hier"); sleep(1); photo(nom + "-reponse")
            for b in ["OK", "Terminé", "Done", "Continuer"] where a.buttons[b].exists { a.buttons[b].tap(); break }
            break
        }
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 20), "\(nom) : CozyMoney ne s'est pas ouvert")
        let ouverte = app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Saisie en une phrase'")).firstMatch.waitForExistence(timeout: 25)
        photo(nom + "-appli"); XCTAssertTrue(ouverte, "\(nom) : la phrase n'est pas arrivée dans l'appli")
    }

    private func photo(_ nom: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = nom; a.lifetime = .keepAlways; add(a)
    }
}
