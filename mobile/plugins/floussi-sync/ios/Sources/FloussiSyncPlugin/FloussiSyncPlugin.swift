import Capacitor
import CloudKit
import Foundation
import UIKit

/// Fichiers de synchronisation de MoneyOasis dans la base PRIVÉE iCloud de l'utilisateur (CloudKit).
/// Un enregistrement « Fichier » par fichier, dans une zone à part ; le contenu est compressé dans une pièce jointe.
/// Codes d'erreur attendus par js/synchro.js : offline, noaccount, quota, setup, error.
@objc(FloussiSyncPlugin)
public class FloussiSyncPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FloussiSyncPlugin"
    public let jsName = "FloussiSync"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "list", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise)
    ]

    private struct Refus: Error { let code: String }
    private let zone = CKRecordZone.ID(zoneName: "Floussi", ownerName: CKCurrentUserDefaultName)
    /// Créer un CKContainer sans l'autorisation iCloud ferme l'appli brutalement : on ne le fait que si « npm run synchro-ios »
    /// a ajouté cette autorisation, ce qu'il signale par la clé FloussiICloud dans Info.plist.
    private lazy var container: CKContainer? = {
        guard let id = Bundle.main.object(forInfoDictionaryKey: "FloussiICloud") as? String, !id.isEmpty else { return nil }
        return CKContainer(identifier: id)
    }()

    // MARK: méthodes appelées depuis JavaScript

    @objc func connect(_ call: CAPPluginCall) {
        run(call) { _ in ["device": await MainActor.run { UIDevice.current.name }] }
    }

    @objc func list(_ call: CAPPluginCall) {
        run(call) { db in
            var files: [String: String] = [:], token: CKServerChangeToken?, more = true
            do {
                while more {
                    let r = try await db.recordZoneChanges(inZoneWith: self.zone, since: token, desiredKeys: [])
                    for (id, res) in r.modificationResultsByID { files[id.recordName] = try res.get().record.recordChangeTag ?? "" }
                    for d in r.deletions { files[d.recordID.recordName] = nil }
                    token = r.changeToken; more = r.moreComing
                }
            } catch let e as CKError where e.code == .zoneNotFound || e.code == .userDeletedZone {
                return ["files": [[String: String]]()] // rien n'a encore été envoyé, ou l'utilisateur a tout supprimé dans les réglages iCloud
            }
            return ["files": files.map { ["name": $0.key, "rev": $0.value] }]
        }
    }

    @objc func read(_ call: CAPPluginCall) {
        guard let name = call.getString("name") else { return call.reject("name", "error") }
        run(call) { db in
            let rec = try await db.record(for: self.id(name))
            guard let url = (rec["data"] as? CKAsset)?.fileURL else { throw Refus(code: "error") }
            let brut = try (Data(contentsOf: url) as NSData).decompressed(using: .zlib) as Data
            guard let texte = String(data: brut, encoding: .utf8) else { throw Refus(code: "error") }
            return ["data": texte]
        }
    }

    @objc func write(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), let data = call.getString("data") else { return call.reject("name", "error") }
        run(call) { db in
            let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("floussi-" + UUID().uuidString)
            defer { try? FileManager.default.removeItem(at: tmp) }
            try ((Data(data.utf8) as NSData).compressed(using: .zlib) as Data).write(to: tmp, options: .completeFileProtectionUntilFirstUserAuthentication)
            let save = { () async throws -> String in
                let rec = CKRecord(recordType: "Fichier", recordID: self.id(name))
                rec["data"] = CKAsset(fileURL: tmp)
                let r = try await db.modifyRecords(saving: [rec], deleting: [], savePolicy: .allKeys, atomically: false)
                guard let res = r.saveResults[rec.recordID] else { throw Refus(code: "error") }
                return try res.get().recordChangeTag ?? ""
            }
            do { return ["rev": try await save()] } catch let e as CKError where e.code == .zoneNotFound || e.code == .userDeletedZone {
                _ = try await db.modifyRecordZones(saving: [CKRecordZone(zoneID: self.zone)], deleting: [])
                return ["rev": try await save()]
            }
        }
    }

    @objc func remove(_ call: CAPPluginCall) {
        guard let name = call.getString("name") else { return call.reject("name", "error") }
        run(call) { db in
            do { _ = try await db.deleteRecord(withID: self.id(name)) } catch let e as CKError where e.code == .unknownItem || e.code == .zoneNotFound || e.code == .userDeletedZone {}
            return [:]
        }
    }

    // MARK: outils

    private func id(_ name: String) -> CKRecord.ID { CKRecord.ID(recordName: name, zoneID: zone) }

    /// Vérifie le compte iCloud, exécute l'opération et traduit les erreurs. L'envoi peut se terminer juste après la sortie de l'appli.
    private func run(_ call: CAPPluginCall, _ work: @escaping (CKDatabase) async throws -> [String: Any]) {
        guard let container = container else { return call.reject("iCloud n'est pas activé dans cette version", "setup") }
        Task {
            let tache = await MainActor.run { () -> UIBackgroundTaskIdentifier in
                var t: UIBackgroundTaskIdentifier = .invalid
                t = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(t) }
                return t
            }
            do {
                guard try await container.accountStatus() == .available else { throw Refus(code: "noaccount") }
                call.resolve(try await work(container.privateCloudDatabase))
            } catch { call.reject(error.localizedDescription, Self.code(error)) }
            await MainActor.run { UIApplication.shared.endBackgroundTask(tache) }
        }
    }

    private static func code(_ error: Error) -> String {
        if let r = error as? Refus { return r.code }
        guard let e = error as? CKError else { return "error" }
        switch e.code {
        case .networkUnavailable, .networkFailure, .serviceUnavailable, .requestRateLimited, .zoneBusy: return "offline"
        case .notAuthenticated, .accountTemporarilyUnavailable: return "noaccount"
        case .quotaExceeded: return "quota"
        case .badContainer, .missingEntitlement, .permissionFailure: return "setup"
        default: return "error"
        }
    }
}
