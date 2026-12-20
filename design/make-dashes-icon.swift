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

// Foreground (chameleon + waves) as an alpha mask, recolorable.
var r = CGRect(x: 0, y: 0, width: S, height: S)
let fg = NSImage(contentsOfFile: "\(root)/src/foreground-color.png")!.cgImage(forProposedRect: &r, context: nil, hints: nil)!
let artScale: CGFloat = 0.64
func drawArt(_ c: CGContext, _ color: CGColor) {
  let layer = ctx()
  let w = F * artScale, o = (F - w) / 2
  layer.draw(fg, in: CGRect(x: o, y: o, width: w, height: w))
  layer.setBlendMode(.sourceIn); layer.setFillColor(color); layer.fill(r)
  c.draw(layer.makeImage()!, in: r)
}

// One amiibo dash: a quad that flares outward, rounded corners, pointing along `angle`.
func dash(_ c: CGContext, angle: CGFloat, color: UInt32) {
  let center = CGPoint(x: F / 2, y: F / 2)
  let r0: CGFloat = 330, r1: CGFloat = 430      // inner and outer distance from center
  let w0: CGFloat = 66, w1: CGFloat = 92         // inner and outer width (flare)
  let d = CGVector(dx: cos(angle), dy: sin(angle)), n = CGVector(dx: -d.dy, dy: d.dx)
  func p(_ rr: CGFloat, _ ww: CGFloat) -> CGPoint {
    CGPoint(x: center.x + d.dx * rr + n.dx * ww / 2, y: center.y + d.dy * rr + n.dy * ww / 2)
  }
  let pts = [p(r0, -w0), p(r1, -w1), p(r1, w1), p(r0, w0)]
  let path = CGMutablePath()
  let rad: CGFloat = 10
  path.move(to: CGPoint(x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2))
  for i in 1...4 { path.addArc(tangent1End: pts[i % 4], tangent2End: pts[(i + 1) % 4], radius: rad) }
  path.closeSubpath()
  c.addPath(path); c.setFillColor(rgb(color)); c.fillPath()
}
func drawDashes(_ c: CGContext) {
  // CG y grows upward: +0.6 rad is the upper dash. Same angles as the amiibo logo (~35°).
  let a: [CGFloat] = [0.6, 0, -0.6]
  for i in 0..<3 {
    dash(c, angle: .pi - a[i], color: left[i])
    dash(c, angle: a[i], color: right[i])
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
