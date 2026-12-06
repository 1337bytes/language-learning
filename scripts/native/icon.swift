// Generates Lilt's code-drawn book icon. Run from the repository root.
import AppKit
import Foundation

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
    .appendingPathComponent("native/Sources/LiltApp/Assets.xcassets")
let folder = root.appendingPathComponent("AppIcon.appiconset")
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
var images = [[String: String]]()
func render(pixels: Int, name: String) throws {
    let image = NSImage(size: NSSize(width: pixels, height: pixels))
    image.lockFocus()
    let context = NSGraphicsContext.current!.cgContext
    context.scaleBy(x: CGFloat(pixels) / 1024, y: CGFloat(pixels) / 1024)
    NSColor(srgbRed: 49/255, green: 93/255, blue: 168/255, alpha: 1).setFill()
    NSBezierPath(rect: NSRect(x: 0, y: 0, width: 1024, height: 1024)).fill()
    let book = NSBezierPath()
    book.move(to: NSPoint(x: 512, y: 270))
    book.curve(to: NSPoint(x: 240, y: 312), controlPoint1: NSPoint(x: 422, y: 328), controlPoint2: NSPoint(x: 340, y: 330))
    book.line(to: NSPoint(x: 240, y: 710))
    book.curve(to: NSPoint(x: 512, y: 666), controlPoint1: NSPoint(x: 340, y: 732), controlPoint2: NSPoint(x: 422, y: 724))
    book.curve(to: NSPoint(x: 784, y: 710), controlPoint1: NSPoint(x: 602, y: 724), controlPoint2: NSPoint(x: 684, y: 732))
    book.line(to: NSPoint(x: 784, y: 312))
    book.curve(to: NSPoint(x: 512, y: 270), controlPoint1: NSPoint(x: 684, y: 330), controlPoint2: NSPoint(x: 602, y: 328))
    book.line(to: NSPoint(x: 512, y: 666))
    book.lineWidth = 38; book.lineJoinStyle = .round; book.lineCapStyle = .round
    NSColor.white.setStroke(); book.stroke()
    image.unlockFocus()
    guard let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff), let png = bitmap.representation(using: .png, properties: [:]) else { fatalError("Icon rendering failed") }
    try png.write(to: folder.appendingPathComponent(name))
}
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let name = "mac-\(size)-\(scale).png"
        try render(pixels: size * scale, name: name)
        images.append(["idiom": "mac", "size": "\(size)x\(size)", "scale": "\(scale)x", "filename": name])
    }
}
try render(pixels: 1024, name: "ios-1024.png")
images.append(["idiom": "universal", "platform": "ios", "size": "1024x1024", "filename": "ios-1024.png"])
try JSONSerialization.data(withJSONObject: ["images": images, "info": ["author": "Lilt", "version": 1]], options: [.prettyPrinted, .sortedKeys]).write(to: folder.appendingPathComponent("Contents.json"))
try JSONSerialization.data(withJSONObject: ["info": ["author": "Lilt", "version": 1]], options: [.prettyPrinted, .sortedKeys]).write(to: root.appendingPathComponent("Contents.json"))
