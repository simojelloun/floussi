// Widget MoneyOasis pour l'iPhone : solde par devise et bouton « + Dépense ».
// Copié dans ios/App/FloussiWidget/ par mobile/scripts/configurer-natif.mjs (voir mobile/WIDGET.md).
// Les textes et montants sont préparés par l'appli (js/widget.js) ; l'appli les recopie dans le
// groupe d'applis partagé à chaque passage en arrière-plan. Le widget ne fait que les afficher.
import SwiftUI
import WidgetKit

let floussiGroupe = "group.io.github.simojelloun.floussi"

struct FloussiLigne: Decodable { let cur: String; let amount: String }
struct FloussiResume: Decodable {
    var title: String? = "Solde"
    var add: String? = "+ Dépense"
    var open: String? = "Ouvrir MoneyOasis"
    var note: String? = nil
    var hidden: Bool? = true
    var rtl: Bool? = false
    var accent: String? = nil
    var lines: [FloussiLigne]? = nil

    static func lire() -> FloussiResume {
        guard let dossier = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: floussiGroupe),
              let data = try? Data(contentsOf: dossier.appendingPathComponent("widget.json")),
              let r = try? JSONDecoder().decode(FloussiResume.self, from: data) else { return FloussiResume() }
        return r
    }
}

struct FloussiEntree: TimelineEntry { let date: Date; let r: FloussiResume }

struct FloussiFournisseur: TimelineProvider {
    func placeholder(in context: Context) -> FloussiEntree {
        FloussiEntree(date: Date(), r: FloussiResume(hidden: false, lines: [FloussiLigne(cur: "MAD", amount: "12 480,00 DH")]))
    }
    func getSnapshot(in context: Context, completion: @escaping (FloussiEntree) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : FloussiEntree(date: Date(), r: FloussiResume.lire()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<FloussiEntree>) -> Void) {
        let e = FloussiEntree(date: Date(), r: FloussiResume.lire())
        completion(Timeline(entries: [e], policy: .after(Date().addingTimeInterval(30 * 60))))
    }
}

extension Color {
    init(hex: String?, defaut: Color) {
        guard let h = hex, h.hasPrefix("#"), h.count == 7, let v = UInt32(h.dropFirst(), radix: 16) else { self = defaut; return }
        self = Color(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

struct FloussiVue: View {
    @Environment(\.widgetFamily) var famille
    let e: FloussiEntree

    var body: some View {
        let r = e.r, accent = Color(hex: r.accent, defaut: Color(red: 0.11, green: 0.37, blue: 0.65))
        let masque = (r.hidden ?? true) || (r.lines ?? []).isEmpty
        VStack(alignment: .leading, spacing: 4) {
            Text(r.title ?? "Solde").font(.caption).foregroundStyle(.secondary)
            if masque {
                Text("••••").font(.title2.bold())
            } else {
                ForEach(Array((r.lines ?? []).prefix(famille == .systemSmall ? 2 : 3).enumerated()), id: \.offset) { _, l in
                    Text(l.amount).font(.title3.bold()).minimumScaleFactor(0.5).lineLimit(1)
                }
            }
            if let n = r.note, !n.isEmpty {
                Text(n).font(.caption2).foregroundStyle(.secondary).lineLimit(2)
            }
            Spacer(minLength: 2)
            // petit widget : tout le widget ouvre la saisie ; moyen : seul le bouton le fait
            Link(destination: URL(string: "floussi://depense")!) {
                Text(r.add ?? "+ Dépense").font(.subheadline.bold()).foregroundStyle(.white)
                    .frame(maxWidth: .infinity).padding(.vertical, 8)
                    .background(accent, in: Capsule())
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .environment(\.layoutDirection, (r.rtl ?? false) ? .rightToLeft : .leftToRight)
        .widgetURL(URL(string: famille == .systemSmall ? "floussi://depense" : "floussi://accueil"))
    }
}

struct FloussiWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FloussiWidget", provider: FloussiFournisseur()) { e in
            if #available(iOS 17.0, *) {
                FloussiVue(e: e).containerBackground(.background, for: .widget)
            } else {
                FloussiVue(e: e).padding()
            }
        }
        .configurationDisplayName("MoneyOasis")
        .description("Solde et ajout rapide d'une dépense.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
