import CoreGraphics
import Foundation
import ImageIO
import Vision

/// Lecture du texte d'une image avec Vision, le moteur d'Apple intégré à l'appareil : rien n'est envoyé, aucun coût.
/// Sans dépendance à Capacitor, pour être essayé seul (voir essai/main.swift).
enum TicketReader {
    struct Illisible: Error {}

    /// Langues à lire, parmi celles que ce système connaît. La première choisit le modèle : l'arabe demande donc sa propre lecture.
    /// Vide si l'arabe est demandé sur une version d'iOS qui ne le lit pas.
    static func langues(arabe: Bool) -> [String] {
        let voulues = arabe ? ["ar-SA", "fr-FR"] : ["fr-FR", "en-US", "es-ES"]
        let r = VNRecognizeTextRequest(); r.recognitionLevel = .accurate
        let connues = (try? r.supportedRecognitionLanguages()) ?? []
        if arabe && !connues.contains("ar-SA") { return [] }
        return voulues.filter { connues.contains($0) }
    }

    /// Morceaux de texte : s (texte), x, y, w, h (0 à 1, origine en haut à gauche), a (pente), c (confiance 0 à 100).
    static func lire(_ data: Data, langues: [String]) throws -> [[String: Any]] {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil), let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { throw Illisible() }
        let r = VNRecognizeTextRequest()
        r.recognitionLevel = .accurate
        r.usesLanguageCorrection = false // des noms et des nombres : la correction les abîmerait
        if !langues.isEmpty { r.recognitionLanguages = langues }
        try VNImageRequestHandler(cgImage: img, options: [:]).perform([r])
        let forme = Double(img.height) / Double(img.width)
        return (r.results ?? []).compactMap { o in
            guard let t = o.topCandidates(1).first else { return nil }
            let b = o.boundingBox, dx = Double(o.topRight.x - o.topLeft.x), dy = Double(o.topLeft.y - o.topRight.y)
            // hauteur du texte lui-même : celle du cadre droit grandit avec la pente
            let h = hypot(Double(o.topLeft.x - o.bottomLeft.x) / forme, Double(o.topLeft.y - o.bottomLeft.y))
            return ["s": t.string, "x": Double(b.minX), "y": Double(b.midY) * -1 + 1 - h / 2, "w": Double(b.width), "h": h,
                    "a": abs(dx) > 0.001 ? dy / dx : 0, "c": Double(t.confidence) * 100]
        }
    }
}
