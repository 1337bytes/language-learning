import AppKit
import SwiftUI
import LiltCore

@main struct PreviewRenderer {
    @MainActor static func main() throws {
        guard CommandLine.arguments.count == 2 else {
            throw LiltError.message("Pass an output directory for native previews.")
        }
        _ = NSApplication.shared
        NSApp.appearance = NSAppearance(named: .darkAqua)
        let directory = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        for (name, width, course, mode, correction) in [
            ("desktop", 1240, "es", "cloze", false),
            ("compact", 760, "es", "cloze", false),
            ("sentence", 760, "es", "sentence", false),
            ("georgian", 760, "ka", "word", false),
            ("correction", 760, "uk", "cloze", true),
        ] {
            let model = LiltModel(demo: true)
            guard let target = model.snapshot?.courses.first(where: { $0.target.code == course }) else {
                throw LiltError.message(model.issue ?? "Preview course is unavailable.")
            }
            model.perform("course", values: ["value": target.id])
            model.perform("mode", values: ["value": mode])
            if mode == "sentence", let item = model.snapshot?.vocabulary
                .sorted(by: { $0.answer.count == $1.answer.count ? $0.key < $1.key : $0.answer.count > $1.answer.count }).first {
                model.perform("practice", values: ["value": item.key])
                model.answer = item.answer
            }
            if correction {
                model.answer = "…"
                model.submit()
            }
            guard model.issue == nil, model.snapshot?.active != nil else {
                throw LiltError.message(model.issue ?? "Preview exercise is unavailable.")
            }
            let content = LiltRootView(model: model).tint(LoomTokens.accent).preferredColorScheme(.dark)
            let host = NSHostingView(rootView: content)
            // Never show or activate the window; this renders isolated demo state.
            let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: width, height: width == 1240 ? 720 : 640),
                                  styleMask: [.borderless], backing: .buffered, defer: false)
            window.appearance = NSAppearance(named: .darkAqua)
            window.contentView = host
            defer { window.contentView = nil }
            RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.3))
            host.layoutSubtreeIfNeeded()
            guard let image = host.bitmapImageRepForCachingDisplay(in: host.bounds) else {
                throw LiltError.message("Native preview image is unavailable.")
            }
            host.cacheDisplay(in: host.bounds, to: image)
            guard let png = image.representation(using: .png, properties: [:]) else {
                throw LiltError.message("Native preview PNG could not be encoded.")
            }
            let output = directory.appendingPathComponent("\(name).png")
            try png.write(to: output)
            print(output.path)
        }
    }
}
