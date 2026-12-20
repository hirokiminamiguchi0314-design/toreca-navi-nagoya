// ocr_vision.swift — macOS 標準フレームワーク（Vision.framework）だけで動く日本語OCR
// 使い方: swift ocr_vision.swift image1.jpg [image2.jpg ...]
// 出力: JSON 配列 [{"file": "...", "lines": [{"text": "...", "conf": 0.93, "x": 0.1, "y": 0.2, "w": 0.3, "h": 0.02}]}]
// x,y,w,h は画像内の正規化座標（x,w は左基準、y,h は下基準）。追加インストール不要。
import Foundation
import Vision
import AppKit

let args = Array(CommandLine.arguments.dropFirst())
var out: [[String: Any]] = []

for path in args {
    guard let img = NSImage(contentsOfFile: path),
          let tiff = img.tiffRepresentation,
          let rep = NSBitmapImageRep(data: tiff),
          let cg = rep.cgImage else {
        out.append(["file": path, "error": "load_failed"])
        continue
    }
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.recognitionLanguages = ["ja-JP", "en-US"]
    req.usesLanguageCorrection = false
    let handler = VNImageRequestHandler(cgImage: cg, options: [:])
    do {
        try handler.perform([req])
    } catch {
        out.append(["file": path, "error": "vision_failed"])
        continue
    }
    var lines: [[String: Any]] = []
    for obs in (req.results ?? []) {
        guard let cand = obs.topCandidates(1).first else { continue }
        let b = obs.boundingBox
        lines.append([
            "text": cand.string,
            "conf": Double(cand.confidence),
            "x": Double(b.origin.x),
            "y": Double(b.origin.y),
            "w": Double(b.size.width),
            "h": Double(b.size.height),
        ])
    }
    out.append(["file": path, "lines": lines])
}

let data = try! JSONSerialization.data(withJSONObject: out, options: [])
print(String(data: data, encoding: .utf8)!)
