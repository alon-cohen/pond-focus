// Draws WA Reader's icon: a soft speech bubble with reading lines, in Pond's colours.
import AppKit
let S: CGFloat = 1024
let img = NSImage(size: NSSize(width: S, height: S))
img.lockFocus()
let inset: CGFloat = 100, side = S - 2 * inset
let bg = NSBezierPath(roundedRect: NSRect(x: inset, y: inset, width: side, height: side), xRadius: 185, yRadius: 185)
NSGradient(starting: NSColor(srgbRed: 0.16, green: 0.29, blue: 0.27, alpha: 1), ending: NSColor(srgbRed: 0.09, green: 0.16, blue: 0.16, alpha: 1))!.draw(in: bg, angle: -90)
// bubble
let b = NSBezierPath(roundedRect: NSRect(x: 245, y: 330, width: 534, height: 400), xRadius: 140, yRadius: 140)
b.move(to: NSPoint(x: 330, y: 360)); b.line(to: NSPoint(x: 270, y: 245)); b.line(to: NSPoint(x: 430, y: 335)); b.close()
NSColor(srgbRed: 0.36, green: 0.72, blue: 0.53, alpha: 1).setFill(); b.fill()
// reading lines
NSColor(srgbRed: 0.09, green: 0.16, blue: 0.16, alpha: 0.85).setFill()
for (y, w) in [(600.0, 330.0), (520.0, 380.0), (440.0, 230.0)] {
  NSBezierPath(roundedRect: NSRect(x: 322, y: y, width: w, height: 38), xRadius: 19, yRadius: 19).fill()
}
img.unlockFocus()
let rep = NSBitmapImageRep(data: img.tiffRepresentation!)!
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
