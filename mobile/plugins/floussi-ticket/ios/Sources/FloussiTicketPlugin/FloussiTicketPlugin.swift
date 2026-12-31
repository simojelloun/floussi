import Capacitor
import Foundation

/// Lit le texte d'un ticket photographié. JavaScript : FloussiTicket.read({image: jpeg en base64, ar: lire l'arabe}) → {items: […]}.
@objc(FloussiTicketPlugin)
public class FloussiTicketPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FloussiTicketPlugin"
    public let jsName = "FloussiTicket"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)]

    @objc func read(_ call: CAPPluginCall) {
        guard let s = call.getString("image"), let data = Data(base64Encoded: s) else { return call.reject("image", "error") }
        let langues = TicketReader.langues(arabe: call.getBool("ar") ?? false)
        if langues.isEmpty { return call.reject("ar", "unsupported") }
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                call.resolve(["items": try TicketReader.lire(data, langues: langues)])
            } catch { call.reject("read", "error", error) }
        }
    }
}
