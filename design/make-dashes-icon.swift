// "Chamiibo Dashes" icon: the Chameleon Ultra GUI iOS icon (chameleon + its NFC waves,
// unchanged) with the six amiibo-style dashes around it.
// Usage: swift design/make-dashes-icon.swift design
import AppKit

let root = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "design"
let S = 1024, F = CGFloat(S)
let assets = "\(root)/Chamiibo Dashes.icon/Assets"
try? FileManager.default.removeItem(atPath: assets)
try! FileManager.default.createDirectory(atPath: assets, withIntermediateDirectories: true)

func rgb(_ h: UInt32) -> CGColor {
  CGColor(srgbRed: CGFloat((h >> 16) & 255) / 255, green: CGFloat((h >> 8) & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1)
}
let sage = rgb(0xCBD0BA), green = rgb(0x415A43)           // sampled from the iOS app icon
let night = rgb(0x1B241D), light = rgb(0xCBD0BA)           // dark appearance
// amiibo dash colors, top to bottom
let left: [UInt32] = [0xED2226, 0xB7CE00, 0x00B8EF]
let right: [UInt32] = [0x009677, 0xF8B700, 0xD4288F]

func ctx() -> CGContext {
  CGContext(data: nil, width: S, height: S, bitsPerComponent: 8, bytesPerRow: S * 4,
            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
}
func save(_ c: CGContext, _ p: String) {
  try! NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])!
    .write(to: URL(fileURLWithPath: p))
}

// Foreground (chameleon + waves). Proportions measured on the amiibo logo, relative to
// the "a" (w x h): dash length 0.339w, thickness 0.298h, middle dash center 0.927w from the
// center, top/bottom dash centers at (0.808w, 0.5h). The chameleon art takes the "a" role.
var r = CGRect(x: 0, y: 0, width: S, height: S)
let fg = NSImage(contentsOfFile: "\(root)/src/foreground-color.png")!.cgImage(forProposedRect: &r, context: nil, hints: nil)!
// bbox of the art in the source
let probe = ctx(); probe.draw(fg, in: r)
let pp = probe.data!.bindMemory(to: UInt8.self, capacity: S * S * 4)
var bx0 = S, by0 = S, bx1 = 0, by1 = 0
for y in 0..<S { for x in 0..<S where pp[(y * S + x) * 4 + 3] > 100 {
  bx0 = min(bx0, x); bx1 = max(bx1, x); by0 = min(by0, y); by1 = max(by1, y) } }
let srcW = CGFloat(bx1 - bx0), srcH = CGFloat(by1 - by0)
let aW: CGFloat = 372                       // whole group ~2.18 aW wide -> ~810 px of 1024
let k = aW / srcW, aH = srcH * k
let artRect = CGRect(x: F / 2 - (CGFloat(bx0) + srcW / 2) * k, y: F / 2 - (CGFloat(by0) + srcH / 2) * k, width: F * k, height: F * k)
func drawArt(_ c: CGContext, _ color: CGColor) {
  let layer = ctx(); layer.draw(fg, in: artRect)
  layer.setBlendMode(.sourceIn); layer.setFillColor(color); layer.fill(r)
  c.draw(layer.makeImage()!, in: r)
}
func dash(_ c: CGContext, dx: CGFloat, dy: CGFloat, color: UInt32) {
  let center = CGPoint(x: F / 2 + dx, y: F / 2 + dy)
  let ang = atan2(dy, dx)
  let len = 0.339 * aW, w1 = 0.298 * aH, w0 = w1 * 0.8
  let d = CGVector(dx: cos(ang), dy: sin(ang)), n = CGVector(dx: -d.dy, dy: d.dx)
  func p(_ t: CGFloat, _ ww: CGFloat) -> CGPoint {
    CGPoint(x: center.x + d.dx * t + n.dx * ww / 2, y: center.y + d.dy * t + n.dy * ww / 2) }
  let pts = [p(-len / 2, -w0), p(len / 2, -w1), p(len / 2, w1), p(-len / 2, w0)]
  let path = CGMutablePath()
  path.move(to: CGPoint(x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2))
  for i in 1...4 { path.addArc(tangent1End: pts[i % 4], tangent2End: pts[(i + 1) % 4], radius: 0.03 * aW) }
  path.closeSubpath(); c.addPath(path); c.setFillColor(rgb(color)); c.fillPath()
}
func drawDashes(_ c: CGContext) {
  let ox = 0.808 * aW, oy = 0.5 * aH, mx = 0.927 * aW   // CG y up: +oy is the top row
  let rows: [CGFloat] = [oy, 0, -oy]
  for i in 0..<3 {
    let x = i == 1 ? mx : ox
    dash(c, dx: -x, dy: rows[i], color: left[i])
    dash(c, dx: x, dy: rows[i], color: right[i])
  }
}
func fill(_ c: CGContext, _ col: CGColor) { c.setFillColor(col); c.fill(r) }

var c = ctx(); fill(c, sage); save(c, "\(assets)/1 Background.png")
c = ctx(); fill(c, night); save(c, "\(assets)/1 Background Dark.png")
c = ctx(); drawDashes(c); save(c, "\(assets)/2 Dashes.png")
c = ctx(); drawArt(c, green); save(c, "\(assets)/3 Chameleon.png")
c = ctx(); drawArt(c, light); save(c, "\(assets)/3 Chameleon Dark.png")
c = ctx(); fill(c, sage); drawDashes(c); drawArt(c, green); save(c, "\(root)/flat-dashes-1024.png")
c = ctx(); fill(c, night); drawDashes(c); drawArt(c, light); save(c, "\(root)/flat-dashes-dark-1024.png")
c = ctx(); fill(c, sage); c.translateBy(x: 102.4, y: 102.4); c.scaleBy(x: 0.8, y: 0.8)
drawDashes(c); drawArt(c, green); save(c, "\(root)/maskable-dashes-1024.png")

let json = """
{
  "fill" : "automatic",
  "groups" : [
    { "name" : "Chameleon", "shadow" : { "kind" : "neutral", "opacity" : 0.5 },
      "translucency" : { "enabled" : true, "value" : 0.4 },
      "layers" : [
        { "name" : "Chameleon Dark", "image-name" : "3 Chameleon Dark.png", "glass" : true,
          "hidden-specializations" : [ { "value" : true }, { "appearance" : "dark", "value" : false } ] },
        { "name" : "Chameleon", "image-name" : "3 Chameleon.png", "glass" : true,
          "hidden-specializations" : [ { "value" : false }, { "appearance" : "dark", "value" : true } ] } ] },
    { "name" : "Dashes", "shadow" : { "kind" : "neutral", "opacity" : 0.4 },
      "translucency" : { "enabled" : true, "value" : 0.3 },
      "layers" : [ { "name" : "Dashes", "image-name" : "2 Dashes.png", "glass" : true } ] },
    { "name" : "Background", "shadow" : { "kind" : "neutral", "opacity" : 0.5 },
      "translucency" : { "enabled" : false, "value" : 0 },
      "layers" : [
        { "name" : "Background Dark", "image-name" : "1 Background Dark.png",
          "hidden-specializations" : [ { "value" : true }, { "appearance" : "dark", "value" : false } ] },
        { "name" : "Background", "image-name" : "1 Background.png",
          "hidden-specializations" : [ { "value" : false }, { "appearance" : "dark", "value" : true } ] } ] }
  ],
  "supported-platforms" : { "squares" : "shared" }
}
"""
try! json.write(toFile: "\(root)/Chamiibo Dashes.icon/icon.json", atomically: true, encoding: .utf8)
print("ok")

// Transparent variant (no background) for apple-touch-icon: iOS draws its own tile behind it.
c = ctx(); drawDashes(c); drawArt(c, green); save(c, "\(root)/clear-dashes-1024.png")
