// Widgets CozyMoney pour l'iPhone (iOS 16 ou plus) :
//  - « CozyMoney » (solde) : petit, moyen, grand, et sur l'écran verrouillé (rectangulaire, en ligne) ;
//  - « Budget du mois » : petit (anneau) et rond sur l'écran verrouillé ;
//  - « Ajout rapide » : un « + » rond sur l'écran verrouillé, qui ouvre la saisie d'une dépense.
// Copié dans ios/App/FloussiWidget/ par mobile/scripts/configurer-natif.mjs (voir mobile/WIDGET.md).
// Les textes et montants sont préparés par l'appli (js/widget.js) ; l'appli les recopie dans le
// groupe d'applis partagé à chaque passage en arrière-plan. Les widgets ne font que les afficher.
// Si un code de verrouillage est activé dans l'appli, « hidden » est vrai et aucun montant n'est fourni.
import SwiftUI
import WidgetKit

let floussiGroupe = "group.io.github.simojelloun.floussi"

// ----- Données (fichier widget.json écrit par js/widget.js) -----
struct FloussiLigne: Decodable { let cur: String; let amount: String }
struct FloussiMois: Decodable { var rev: String?; var dep: String?; var depLabel: String?; var depAmt: String? }
struct FloussiBudget: Decodable { var r: Double?; var pct: Int?; var state: String?; var spent: String?; var of: String?; var rest: String? }
struct FloussiEcheance: Decodable { var title: String?; var date: String?; var amount: String?; var late: Bool? }
struct FloussiEcheances: Decodable { var items: [FloussiEcheance]?; var next: String? }
struct FloussiObjectif: Decodable { var name: String?; var label: String?; var r: Double?; var pct: Int?; var line: String? }
struct FloussiTextes: Decodable { var budget: String?; var noBudget: String?; var due: String?; var noDue: String? }

struct FloussiResume: Decodable {
    var title: String? = "Solde"
    var add: String? = "+ Dépense"
    var addRev: String? = "+ Revenu"
    var open: String? = "Ouvrir CozyMoney"
    var note: String? = nil
    var hidden: Bool? = true
    var rtl: Bool? = false
    var accent: String? = nil
    var lines: [FloussiLigne]? = nil
    var month: FloussiMois? = nil
    var budget: FloussiBudget? = nil
    var due: FloussiEcheances? = nil
    var goal: FloussiObjectif? = nil
    var txt: FloussiTextes? = nil

    var masque: Bool { (hidden ?? true) || (lines ?? []).isEmpty }

    static func lire() -> FloussiResume {
        guard let dossier = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: floussiGroupe),
              let data = try? Data(contentsOf: dossier.appendingPathComponent("widget.json")),
              let r = try? JSONDecoder().decode(FloussiResume.self, from: data) else { return FloussiResume() }
        return r
    }

    /// Exemple montré dans la galerie des widgets (jamais les vrais montants).
    static let exemple = FloussiResume(
        hidden: false,
        lines: [FloussiLigne(cur: "MAD", amount: "12 480,00 DH"), FloussiLigne(cur: "EUR", amount: "1 150,00 €")],
        month: FloussiMois(rev: "+9 000,00 DH", dep: "−3 210,00 DH", depLabel: "Dépensé ce mois", depAmt: "3 210,00 DH"),
        budget: FloussiBudget(r: 0.64, pct: 64, state: "", spent: "Dépensé 3 210,00 DH", of: "sur 5 000,00 DH", rest: "Reste 1 790,00 DH"),
        due: FloussiEcheances(items: [FloussiEcheance(title: "Loyer", date: "1 janv.", amount: "−3 500,00 DH", late: false),
                                      FloussiEcheance(title: "Internet", date: "5 janv.", amount: "−299,00 DH", late: false)],
                              next: "Loyer : dans 3 jours"),
        goal: FloussiObjectif(name: "Voyage", label: "Objectif : Voyage", r: 0.62, pct: 62, line: "6 200,00 DH sur 10 000,00 DH · en bonne voie"))
}

struct FloussiEntree: TimelineEntry { let date: Date; let r: FloussiResume }

struct FloussiFournisseur: TimelineProvider {
    func placeholder(in context: Context) -> FloussiEntree { FloussiEntree(date: Date(), r: .exemple) }
    func getSnapshot(in context: Context, completion: @escaping (FloussiEntree) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : FloussiEntree(date: Date(), r: FloussiResume.lire()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<FloussiEntree>) -> Void) {
        let e = FloussiEntree(date: Date(), r: FloussiResume.lire())
        completion(Timeline(entries: [e], policy: .after(Date().addingTimeInterval(30 * 60))))
    }
}

// ----- Petits outils d'affichage -----
extension Color {
    init(hex: String?, defaut: Color) {
        guard let h = hex, h.hasPrefix("#"), h.count == 7, let v = UInt32(h.dropFirst(), radix: 16) else { self = defaut; return }
        self = Color(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

let floussiBleu = Color(red: 0.11, green: 0.37, blue: 0.65)
let floussiVert = Color(red: 0.12, green: 0.48, blue: 0.27)
let floussiRouge = Color(red: 0.70, green: 0.16, blue: 0.20)
func floussiAccent(_ r: FloussiResume) -> Color { Color(hex: r.accent, defaut: floussiBleu) }
/// Couleur de la jauge : thème, orange à 80 %, rouge au-delà du budget.
func floussiJauge(_ r: FloussiResume) -> Color {
    switch r.budget?.state ?? "" {
    case "crit": return floussiRouge
    case "warn": return Color(red: 0.80, green: 0.45, blue: 0.0)
    default: return floussiAccent(r)
    }
}
enum FloussiLien {
    static let depense = URL(string: "floussi://depense")!
    static let revenu = URL(string: "floussi://revenu")!
    static let accueil = URL(string: "floussi://accueil")!
    static let budgets = URL(string: "floussi://budgets")!
    static let echeances = URL(string: "floussi://echeances")!
    static let objectifs = URL(string: "floussi://objectifs")!
}

struct FloussiBarre: View {
    let r: Double; let couleur: Color
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.secondary.opacity(0.2))
                Capsule().fill(couleur).frame(width: max(0, min(1, r)) * g.size.width)
            }
        }
        .frame(height: 7)
    }
}

struct FloussiBouton: View {
    let texte: String; let url: URL; let plein: Bool; let accent: Color
    var body: some View {
        Link(destination: url) {
            Text(texte).font(.subheadline.bold()).lineLimit(1).minimumScaleFactor(0.7)
                .foregroundStyle(plein ? Color.white : accent)
                .frame(maxWidth: .infinity).padding(.vertical, 9)
                .background(plein ? accent : accent.opacity(0.14), in: Capsule())
        }
    }
}

extension View {
    /// Fond du widget : celui du système à partir d'iOS 17, une simple marge avant.
    @ViewBuilder func floussiFond(accessoire: Bool = false) -> some View {
        if #available(iOS 17.0, *) {
            if accessoire { self.containerBackground(for: .widget) { AccessoryWidgetBackground() } }
            else { self.containerBackground(.background, for: .widget) }
        } else {
            if accessoire { self } else { self.padding() }
        }
    }
    func floussiSens(_ r: FloussiResume) -> some View {
        environment(\.layoutDirection, (r.rtl ?? false) ? .rightToLeft : .leftToRight)
    }
}

// ----- Widget « CozyMoney » (solde) -----
struct FloussiSoldeVue: View {
    @Environment(\.widgetFamily) var famille
    let e: FloussiEntree
    var r: FloussiResume { e.r }

    var body: some View {
        switch famille {
        case .systemMedium: moyen
        case .systemLarge: grand
        case .accessoryRectangular: rectangulaire
        case .accessoryInline: enLigne
        default: petit
        }
    }

    var titre: some View { Text(r.title ?? "Solde").font(.caption).foregroundStyle(.secondary) }
    func solde(_ n: Int) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            if r.masque {
                Text("••••").font(.title2.bold())
            } else {
                ForEach(Array((r.lines ?? []).prefix(n).enumerated()), id: \.offset) { i, l in
                    Text(l.amount).font(i == 0 ? .title2.bold() : .subheadline.weight(.semibold))
                        .minimumScaleFactor(0.5).lineLimit(1)
                }
            }
        }
    }
    var depensesDuMois: String {
        if r.masque { return r.note ?? "" }
        let label = r.month?.depLabel ?? ""
        return label.isEmpty ? (r.note ?? "") : label + " " + (r.month?.depAmt ?? "")
    }
    var noteBas: some View {
        Text(depensesDuMois).font(.caption2).foregroundStyle(.secondary).lineLimit(2)
    }

    // Petit : solde, dépenses du mois, « + Dépense » (tout le widget ouvre la saisie).
    var petit: some View {
        VStack(alignment: .leading, spacing: 4) {
            titre
            solde(1)
            noteBas
            Spacer(minLength: 2)
            Text(r.add ?? "+ Dépense").font(.subheadline.bold()).foregroundStyle(.white)
                .frame(maxWidth: .infinity).padding(.vertical, 8)
                .background(floussiAccent(r), in: Capsule())
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .widgetURL(FloussiLien.depense)
        .floussiSens(r)
    }

    // Moyen : solde (2 devises), budget du mois en barre, « + Dépense » et « + Revenu ».
    var moyen: some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                titre
                solde(2)
                Spacer(minLength: 2)
                if !r.masque, let b = r.budget {
                    Link(destination: FloussiLien.budgets) {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(b.spent ?? "").lineLimit(1)
                                Spacer(minLength: 4)
                                Text(b.of ?? "").lineLimit(1)
                            }
                            .font(.caption2).foregroundStyle(.secondary).minimumScaleFactor(0.7)
                            FloussiBarre(r: b.r ?? 0, couleur: floussiJauge(r))
                        }
                    }
                } else {
                    noteBas
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            VStack(spacing: 10) {
                FloussiBouton(texte: r.add ?? "+ Dépense", url: FloussiLien.depense, plein: true, accent: floussiAccent(r))
                FloussiBouton(texte: r.addRev ?? "+ Revenu", url: FloussiLien.revenu, plein: false, accent: floussiAccent(r))
            }
            .frame(width: 118)
        }
        .widgetURL(FloussiLien.accueil)
        .floussiSens(r)
    }

    // Grand : solde, mois, budget, 3 échéances, premier objectif d'épargne, deux boutons.
    var grand: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 2) { titre; solde(2) }
                Spacer(minLength: 6)
                if !r.masque, let m = r.month {
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(m.rev ?? "").foregroundStyle(floussiVert)
                        Text(m.dep ?? "").foregroundStyle(floussiRouge)
                    }
                    .font(.caption.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
                }
            }
            if r.masque {
                Text(r.note ?? "").font(.caption).foregroundStyle(.secondary)
                Spacer(minLength: 0)
            } else {
                if let b = r.budget {
                    Link(destination: FloussiLien.budgets) {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(r.txt?.budget ?? "Budget du mois").bold()
                                Spacer(minLength: 4)
                                Text(b.rest ?? "")
                            }
                            .font(.caption).lineLimit(1).minimumScaleFactor(0.7)
                            FloussiBarre(r: b.r ?? 0, couleur: floussiJauge(r))
                        }
                    }
                }
                Link(destination: FloussiLien.echeances) { echeances }
                if let g = r.goal {
                    Link(destination: FloussiLien.objectifs) {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(g.label ?? "").bold().lineLimit(1)
                                Spacer(minLength: 4)
                                Text("\(g.pct ?? 0) %").foregroundStyle(.secondary)
                            }
                            .font(.caption)
                            FloussiBarre(r: g.r ?? 0, couleur: floussiVert)
                            Text(g.line ?? "").font(.caption2).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
                        }
                    }
                }
                Spacer(minLength: 0)
            }
            HStack(spacing: 10) {
                FloussiBouton(texte: r.add ?? "+ Dépense", url: FloussiLien.depense, plein: true, accent: floussiAccent(r))
                FloussiBouton(texte: r.addRev ?? "+ Revenu", url: FloussiLien.revenu, plein: false, accent: floussiAccent(r))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetURL(FloussiLien.accueil)
        .floussiSens(r)
    }

    var echeances: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(r.txt?.due ?? "À venir").font(.caption.bold()).foregroundStyle(.secondary)
            if (r.due?.items ?? []).isEmpty {
                Text(r.txt?.noDue ?? "").font(.caption).foregroundStyle(.secondary)
            }
            ForEach(Array((r.due?.items ?? []).prefix(3).enumerated()), id: \.offset) { _, x in
                HStack(spacing: 6) {
                    Text(x.title ?? "").lineLimit(1)
                    Text(x.date ?? "").foregroundStyle((x.late ?? false) ? floussiRouge : Color.secondary).lineLimit(1)
                    Spacer(minLength: 4)
                    Text(x.amount ?? "").bold().lineLimit(1)
                }
                .font(.footnote).minimumScaleFactor(0.7)
            }
        }
    }

    // Écran verrouillé, rectangulaire : dépenses du mois et prochaine échéance.
    var rectangulaire: some View {
        VStack(alignment: .leading, spacing: 1) {
            if r.masque {
                Text("CozyMoney").font(.headline)
                Text(r.note ?? "").font(.caption).lineLimit(2)
            } else {
                Text(r.month?.depLabel ?? "").font(.caption).foregroundStyle(.secondary)
                Text(r.month?.depAmt ?? "").font(.headline).minimumScaleFactor(0.6).lineLimit(1)
                Text(ligneSuivante).font(.caption).lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .widgetURL(FloussiLien.accueil)
        .floussiSens(r)
    }
    var ligneSuivante: String {
        if let n = r.due?.next, !n.isEmpty { return n }
        return r.budget?.rest ?? ""
    }

    // Écran verrouillé, en ligne (au-dessus de l'heure).
    var enLigne: some View {
        Text(r.masque ? "CozyMoney" : (r.due?.next?.isEmpty == false ? ligneSuivante : depensesDuMois))
            .widgetURL(FloussiLien.accueil)
    }
}

struct FloussiWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FloussiWidget", provider: FloussiFournisseur()) { e in
            FloussiSoldeVue(e: e).floussiFond()
        }
        .configurationDisplayName("CozyMoney")
        .description("Solde, mois en cours et ajout rapide.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline])
    }
}

// ----- Widget « Budget du mois » -----
struct FloussiBudgetVue: View {
    @Environment(\.widgetFamily) var famille
    let e: FloussiEntree
    var r: FloussiResume { e.r }

    var body: some View {
        if famille == .accessoryCircular { rond } else { petit }
    }

    var petit: some View {
        VStack(spacing: 6) {
            Text(r.txt?.budget ?? "Budget du mois").font(.caption).foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
            if r.masque {
                Spacer(minLength: 0)
                Image(systemName: "lock.fill").font(.title).foregroundStyle(.secondary)
                Spacer(minLength: 0)
            } else if let b = r.budget {
                ZStack {
                    Circle().stroke(Color.secondary.opacity(0.2), lineWidth: 10)
                    Circle().trim(from: 0, to: max(0.001, min(1, b.r ?? 0)))
                        .stroke(floussiJauge(r), style: StrokeStyle(lineWidth: 10, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                    Text("\(b.pct ?? 0) %").font(.title3.bold())
                }
                .padding(4)
                Text(b.rest ?? "").font(.caption.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.6)
            } else {
                Spacer(minLength: 0)
                Text(r.txt?.noBudget ?? "Aucun budget").font(.subheadline.weight(.semibold))
                Spacer(minLength: 0)
            }
        }
        .widgetURL(FloussiLien.budgets)
        .floussiSens(r)
    }

    var rond: some View {
        Group {
            if r.masque || r.budget == nil {
                Image(systemName: r.masque ? "lock.fill" : "chart.pie").font(.title3)
            } else {
                Gauge(value: max(0, min(1, r.budget?.r ?? 0))) {
                    Text("")
                } currentValueLabel: {
                    Text("\(r.budget?.pct ?? 0)%").font(.system(size: 14, weight: .bold))
                }
                .gaugeStyle(.accessoryCircularCapacity)
            }
        }
        .widgetURL(FloussiLien.budgets)
    }
}

struct FloussiBudgetWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FloussiBudgetWidget", provider: FloussiFournisseur()) { e in
            FloussiBudgetVue(e: e).floussiFond()
        }
        .configurationDisplayName("Budget du mois")
        .description("Ce qu'il reste à dépenser ce mois-ci.")
        .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

// ----- Widget « Ajout rapide » (écran verrouillé) -----
struct FloussiAjoutWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FloussiAjoutWidget", provider: FloussiFournisseur()) { _ in
            Image(systemName: "plus").font(.system(size: 24, weight: .semibold))
                .widgetURL(FloussiLien.depense)
                .floussiFond(accessoire: true)
        }
        .configurationDisplayName("Ajout rapide")
        .description("Ajouter une dépense depuis l'écran verrouillé.")
        .supportedFamilies([.accessoryCircular])
    }
}
