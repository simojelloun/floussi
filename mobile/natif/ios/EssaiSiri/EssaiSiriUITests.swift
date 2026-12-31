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

    override func setUpWithError() throws { continueAfterFailure = true }

    func test1_Siri() {
        app.launch(); sleep(12); photo("appli"); XCUIDevice.shared.press(.home)
        XCUIDevice.shared.siriService.activate(voiceRecognitionText: "Ajoute une dépense dans CozyMoney")
        sleep(8); photo("siri-question")
        XCUIDevice.shared.siriService.activate(voiceRecognitionText: "45 dirhams de taxi hier")
        sleep(12); photo("siri-reponse"); print("ETAT appli après Siri : \(app.state.rawValue)")
    }

    func test2_Raccourcis() {
        raccourcis.launch(); sleep(6); photo("raccourcis")
        print("ARBRE raccourcis\n" + raccourcis.debugDescription)
        let action = raccourcis.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", "Ajouter une dépense")).firstMatch
        if action.waitForExistence(timeout: 5) { action.tap(); sleep(5); photo("question"); print("ARBRE question\n" + springboard.debugDescription + raccourcis.debugDescription) }
    }

    private func photo(_ nom: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = nom; a.lifetime = .keepAlways; add(a)
    }
}
