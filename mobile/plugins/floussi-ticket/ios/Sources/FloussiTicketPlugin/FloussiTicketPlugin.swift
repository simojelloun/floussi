import Capacitor
import Foundation

/// Lit le texte d'un ticket photographié. JavaScript : FloussiTicket.read({image: jpeg en base64}) → {items: […]}.
@objc(FloussiTicketPlugin)
public class FloussiTicketPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FloussiTicketPlugin"
    public let jsName = "FloussiTicket"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)]

    @objc func read(_ call: CAPPluginCall) {
        guard let s = call.getString("image"), let data = Data(base64Encoded: s) else { return call.reject("image", "error") }
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                call.resolve(["items": try TicketReader.lire(data, langues: TicketReader.langues(["fr-FR", "ar-SA", "en-US", "es-ES"]))])
            } catch { call.reject("read", "error", error) }
        }
    }
}
