// Builds the Chamiibo icon layers and flat exports.
// Usage: swift design/make-icon-layers.swift design
// In:  design/src/foreground-color.png (Chameleon Ultra GUI icon foreground, GPL-3.0)
// Out: design/Chamiibo.icon/Assets/{1 Background,2 Waves,3 Chameleon}.png
//      design/flat-1024.png (full bleed), design/maskable-1024.png (Android safe zone)
import AppKit

let root = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "design"
// "waves" (default): six concentric arcs from the chameleon's corner.
// "dashes": six short radial dashes, three per side, like the amiibo logo.
let variant = CommandLine.arguments.count > 2 ? CommandLine.arguments[2] : "waves"
let S = 1024
let iconName = variant == "dashes" ? "Chamiibo Dashes" : "Chamiibo"
let suffix = variant == "dashes" ? "-dashes" : ""
let assets = "\(root)/\(iconName).icon/Assets"
try? FileManager.default.createDirectory(atPath: assets, withIntermediateDirectories: true)

func rgb(_ h: UInt32) -> CGColor {
  CGColor(srgbRed: CGFloat((h >> 16) & 255) / 255, green: CGFloat((h >> 8) & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1)
}
let green = rgb(0x3F5A43), sage = rgb(0xCDD3BC), sageDark = rgb(0xAEB89A)
// Dark appearance: deep green background, light sage chameleon.
let nightTop = rgb(0x26332A), nightBottom = rgb(0x141B16), bodyLight = rgb(0xD6DEC4)
// Six wave colors in the spirit of the amiibo "a" (own values, not traced).
let waves: [UInt32] = [0xE8383D, 0xF59A23, 0xF7D417, 0x3DB54A, 0x2E86DE, 0x8E44AD]

func context() -> CGContext {
  CGContext(data: nil, width: S, height: S, bitsPerComponent: 8, bytesPerRow: S * 4,
            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
}
func save(_ c: CGContext, _ path: String) {
  let rep = NSBitmapImageRep(cgImage: c.makeImage()!)
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
}

// 1. Chameleon body: keep only the connected shape (drops the three waves), recolor flat.
let src = NSImage(contentsOfFile: "\(root)/src/foreground-color.png")!
var rect = CGRect(x: 0, y: 0, width: S, height: S)
let srcImg = src.cgImage(forProposedRect: &rect, context: nil, hints: nil)!
let sc = context(); sc.draw(srcImg, in: rect)
let px = sc.data!.bindMemory(to: UInt8.self, capacity: S * S * 4)
// Label every opaque component; keep the body plus the pieces inside it (the "C" eye).
var label = [Int](repeating: -1, count: S * S)
func alpha(_ x: Int, _ y: Int) -> UInt8 { px[((S - 1 - y) * S + x) * 4 + 3] } // CG rows are bottom-up
var boxes: [(Int, Int, Int, Int)] = []
for sy in 0..<S { for sx in 0..<S where label[sy * S + sx] < 0 && alpha(sx, sy) >= 100 {
  let id = boxes.count; var b = (sx, sy, sx, sy); var st = [(sx, sy)]
  while let (x, y) = st.popLast() {
    if x < 0 || y < 0 || x >= S || y >= S || label[y * S + x] >= 0 || alpha(x, y) < 100 { continue }
    label[y * S + x] = id; b = (min(b.0, x), min(b.1, y), max(b.2, x), max(b.3, y))
    st += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
  }
  boxes.append(b)
} }
let bodyId = label[760 * S + 260]
let bb = boxes[bodyId]
var keepIds = Set<Int>()
for (i, b) in boxes.enumerated() where b.0 >= bb.0 && b.1 >= bb.1 && b.2 <= bb.2 && b.3 <= bb.3 { keepIds.insert(i) }
var keep = [Bool](repeating: false, count: S * S)
for i in 0..<(S * S) where label[i] >= 0 && keepIds.contains(label[i]) { keep[i] = true }
var minX = S, minY = S, maxX = 0, maxY = 0
func bodyImage(_ color: CGColor) -> CGImage {
  let body = context(); let bp = body.data!.bindMemory(to: UInt8.self, capacity: S * S * 4)
  let c = color.components!
  for y in 0..<S { for x in 0..<S where keep[y * S + x] {
    let a = alpha(x, y), i = ((S - 1 - y) * S + x) * 4
    bp[i] = UInt8(c[0] * CGFloat(a)); bp[i + 1] = UInt8(c[1] * CGFloat(a)); bp[i + 2] = UInt8(c[2] * CGFloat(a)); bp[i + 3] = a
  } }
  return body.makeImage()!
}
for y in 0..<S { for x in 0..<S where keep[y * S + x] {
  minX = min(minX, x); maxX = max(maxX, x); minY = min(minY, y); maxY = max(maxY, y)
} }
let bodyImg = bodyImage(green), bodyImgLight = bodyImage(bodyLight)
let bw = CGFloat(maxX - minX), bh = CGFloat(maxY - minY)

// Layout (top-left coordinates): waves are concentric with the body's bottom-left corner;
// the whole group (body + waves) is centered in the canvas.
let scale: CGFloat = 0.6
let waveWidth: CGFloat = 24, waveGap: CGFloat = 13
let bodySize = CGSize(width: bw * scale, height: bh * scale)
let firstR = max(bodySize.width, bodySize.height) + 34
let outerR = firstR + 5 * (waveWidth + waveGap) + waveWidth / 2
let groupOrigin = CGPoint(x: (CGFloat(S) - outerR) / 2, y: (CGFloat(S) - outerR) / 2) // top-left of group
let corner = CGPoint(x: groupOrigin.x, y: groupOrigin.y + outerR) // waves center = body corner
let wavesTarget = CGRect(x: corner.x, y: corner.y - bodySize.height, width: bodySize.width, height: bodySize.height)
// Dashes variant: chameleon centered, a bit larger.
let dashScale: CGFloat = 0.66
let dashBody = CGSize(width: bw * dashScale, height: bh * dashScale)
let dashesTarget = CGRect(x: (CGFloat(S) - dashBody.width) / 2, y: (CGFloat(S) - dashBody.height) / 2,
                          width: dashBody.width, height: dashBody.height)
let target = variant == "dashes" ? dashesTarget : wavesTarget
// Colors sampled from the amiibo logo dashes, top to bottom.
let leftDashes: [UInt32] = [0xED2226, 0xB7CE00, 0x00B8EF]
let rightDashes: [UInt32] = [0x009677, 0xF8B700, 0xD4288F]

func flip(_ c: CGContext) { c.translateBy(x: 0, y: CGFloat(S)); c.scaleBy(x: 1, y: -1) }

func drawBody(_ c: CGContext, in t: CGRect, dark: Bool = false) {
  c.saveGState(); flip(c)
  // draw the cropped body into t (top-left space); image itself needs a local flip
  let crop = (dark ? bodyImgLight : bodyImg).cropping(to: CGRect(x: minX, y: minY, width: Int(bw), height: Int(bh)))!
  c.translateBy(x: t.minX, y: t.maxY); c.scaleBy(x: 1, y: -1)
  c.draw(crop, in: CGRect(x: 0, y: 0, width: t.width, height: t.height))
  c.restoreGState()
}

func drawWaves(_ c: CGContext, center: CGPoint, k: CGFloat = 1) {
  c.saveGState(); flip(c)
  c.setLineCap(.round)
  let width = waveWidth * k, gap = waveGap * k
  let first = firstR * k
  for (i, hex) in waves.enumerated() {
    let r = first + CGFloat(i) * (width + gap)
    c.setStrokeColor(rgb(hex)); c.setLineWidth(width)
    c.addArc(center: center, radius: r, startAngle: -.pi / 2 + 0.09, endAngle: -0.09, clockwise: false)
    c.strokePath()
  }
  c.restoreGState()
}

func drawDashes(_ c: CGContext) {
  c.saveGState(); flip(c)
  let center = CGPoint(x: CGFloat(S) / 2, y: CGFloat(S) / 2)
  let r1: CGFloat = 338, r2: CGFloat = 412, span: CGFloat = 0.2 // radians per dash
  let angles: [CGFloat] = [-0.58, 0, 0.58] // top, middle, bottom (y grows downward)
  for side in [CGFloat.pi, 0] {
    let colors = side == 0 ? rightDashes : leftDashes
    for (i, a0) in angles.enumerated() {
      let mid = side == 0 ? a0 : .pi - a0
      let path = CGMutablePath()
      path.addArc(center: center, radius: r2, startAngle: mid - span / 2, endAngle: mid + span / 2, clockwise: false)
      path.addArc(center: center, radius: r1, startAngle: mid + span / 2 * (r2 / r1) * 0.92, endAngle: mid - span / 2 * (r2 / r1) * 0.92, clockwise: true)
      path.closeSubpath()
      c.addPath(path); c.setFillColor(rgb(colors[i]))
      c.setLineJoin(.round); c.setLineWidth(14); c.setStrokeColor(rgb(colors[i]))
      c.drawPath(using: .fillStroke)
    }
  }
  c.restoreGState()
}
func drawMarks(_ c: CGContext) { if variant == "dashes" { drawDashes(c) } else { drawWaves(c, center: corner) } }

func drawBackground(_ c: CGContext, dark: Bool = false) {
  let colors = dark ? [nightTop, nightBottom] : [sage, sageDark]
  let g = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB)!, colors: colors as CFArray, locations: [0, 1])!
  c.drawLinearGradient(g, start: CGPoint(x: 0, y: CGFloat(S)), end: CGPoint(x: 0, y: 0), options: [])
}

// Icon Composer layers
var c = context(); drawBackground(c); save(c, "\(assets)/1 Background.png")
c = context(); drawMarks(c); save(c, "\(assets)/2 Waves.png")
c = context(); drawBody(c, in: target); save(c, "\(assets)/3 Chameleon.png")
c = context(); drawBackground(c, dark: true); save(c, "\(assets)/1 Background Dark.png")
c = context(); drawBody(c, in: target, dark: true); save(c, "\(assets)/3 Chameleon Dark.png")
c = context(); drawBackground(c, dark: true); drawMarks(c); drawBody(c, in: target, dark: true)
save(c, "\(root)/flat\(suffix)-dark-1024.png")

// Flat full-bleed composite (apple-touch-icon, favicons): the OS adds its own mask.
c = context(); drawBackground(c); drawMarks(c); drawBody(c, in: target)
save(c, "\(root)/flat\(suffix)-1024.png")

// Android maskable: same art shrunk into the 80% safe zone.
c = context(); drawBackground(c)
c.saveGState(); c.translateBy(x: 102.4, y: 102.4); c.scaleBy(x: 0.8, y: 0.8)
drawMarks(c); drawBody(c, in: target); c.restoreGState()
save(c, "\(root)/maskable\(suffix)-1024.png")
print("body bbox \(minX),\(minY) \(Int(bw))x\(Int(bh)); layers in \(assets)")
