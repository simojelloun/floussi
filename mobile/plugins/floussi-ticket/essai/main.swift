// Essai de TicketReader sur un Mac, sans l'appli : swiftc ../ios/Sources/FloussiTicketPlugin/TicketReader.swift main.swift -o essai && ./essai ticket.jpg …
// Écrit une ligne JSON par image, avec les deux lectures ; verifier.mjs les passe ensuite dans js/ticket.js.
import Foundation

for f in CommandLine.arguments.dropFirst() {
    let data = try Data(contentsOf: URL(fileURLWithPath: f)), arabe = TicketReader.langues(arabe: true)
    let latin = try TicketReader.lire(data, langues: TicketReader.langues(arabe: false))
    let ar = arabe.isEmpty ? [] : try TicketReader.lire(data, langues: arabe)
    print(String(data: try JSONSerialization.data(withJSONObject: ["f": f, "latin": latin, "ar": ar]), encoding: .utf8)!)
}
