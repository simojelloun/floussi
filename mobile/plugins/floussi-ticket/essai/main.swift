// Essai de TicketReader sur un Mac, sans l'appli : swiftc ../ios/Sources/FloussiTicketPlugin/TicketReader.swift main.swift -o essai && ./essai ticket.jpg …
// Écrit une ligne JSON par image ; verifier.mjs les passe ensuite dans js/ticket.js.
import Foundation

let langues = TicketReader.langues(["fr-FR", "ar-SA", "en-US", "es-ES"])
FileHandle.standardError.write("Langues : \(langues)\n".data(using: .utf8)!)
for f in CommandLine.arguments.dropFirst() {
    let items = try TicketReader.lire(Data(contentsOf: URL(fileURLWithPath: f)), langues: langues)
    print(String(data: try JSONSerialization.data(withJSONObject: ["f": f, "items": items]), encoding: .utf8)!)
}
