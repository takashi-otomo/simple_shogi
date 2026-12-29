// 使い方: person <入力の画像> <マスクの PNG>。人物の範囲を白で書き出し、顔の下の端（上からの割合）を印字する
import Vision
import AppKit
let a = CommandLine.arguments
let cg = NSImage(contentsOfFile: a[1])!.cgImage(forProposedRect: nil, context: nil, hints: nil)!
let h = VNImageRequestHandler(cgImage: cg)
let m = VNGenerateForegroundInstanceMaskRequest(), f = VNDetectFaceRectanglesRequest()
try h.perform([m, f])
let r = m.results!.first!
let b = try r.generateScaledMaskForImage(forInstances: r.allInstances, from: h)
let ci = CIImage(cvPixelBuffer: b)
let rep = NSBitmapImageRep(ciImage: ci)
try rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: a[2]))
print(f.results!.map { 1 - $0.boundingBox.minY }.max() ?? 0.5)
