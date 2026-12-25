// Point d'entrée des widgets CozyMoney (les widgets eux-mêmes sont dans FloussiWidget.swift).
// Copié dans ios/App/FloussiWidget/ par mobile/scripts/configurer-natif.mjs.
import SwiftUI
import WidgetKit

@main
struct FloussiWidgetBundle: WidgetBundle {
    var body: some Widget {
        FloussiWidget()
        FloussiBudgetWidget()
        FloussiAjoutWidget()
    }
}
