// 写真の人物の、顔の幅と、目からあごまでの長さを測る（macOS だけ。文字認識などと同じ Vision を使い、外へは送らない）。
// 使い方: swift frontend/scripts/design/measure-face.swift <フォルダー> > faces.json
// フォルダーの中の <id>/bust.webp か <id>.png を読む。値は、画像の一辺を 1 とした割合
import AppKit
import Vision

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let items = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
  .sorted { $0.path < $1.path }
var lines: [String] = []
for item in items {
  let file = item.pathExtension.isEmpty ? item.appendingPathComponent("bust.webp") : item
  guard ["png", "webp"].contains(file.pathExtension), let image = NSImage(contentsOf: file),
    let picture = image.cgImage(forProposedRect: nil, context: nil, hints: nil)
  else { continue }
  let id = item.deletingPathExtension().lastPathComponent
  let request = VNDetectFaceLandmarksRequest()
  try VNImageRequestHandler(cgImage: picture).perform([request])
  let unit = CGSize(width: 1, height: 1)
  guard let face = request.results?.max(by: { $0.boundingBox.width < $1.boundingBox.width }),
    let marks = face.landmarks, let contour = marks.faceContour?.pointsInImage(imageSize: unit),
    let left = marks.leftPupil?.pointsInImage(imageSize: unit).first,
    let right = marks.rightPupil?.pointsInImage(imageSize: unit).first
  else {
    FileHandle.standardError.write("顔が見つからない: \(id)\n".data(using: .utf8)!)
    continue
  }
  let xs = contour.map(\.x)
  let chin = contour.map(\.y).min()!
  let values = [xs.max()! - xs.min()!, (left.y + right.y) / 2 - chin]
    .map { String(format: "%.3f", Double($0)) }
  lines.append("  \"\(id)\": { \"width\": \(values[0]), \"eyeToChin\": \(values[1]) }")
}
print("{\n" + lines.joined(separator: ",\n") + "\n}")
