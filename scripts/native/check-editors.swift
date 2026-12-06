import AppKit
import SwiftUI

@MainActor private final class EditorState: ObservableObject {
    @Published var text = ""
    let controller = AnswerFieldController()
    var submissions = 0
}

private struct EditorHost: View {
    @ObservedObject var state: EditorState
    var body: some View {
        VStack {
            SentenceAnswerField(text: $state.text, label: "Your answer in Spanish", fontSize: 19,
                rightToLeft: false, controller: state.controller, focusChanged: { _ in },
                submit: { state.submissions += 1 })
            Spacer(minLength: 0)
        }
    }
}

@MainActor private func descendants<T: NSView>(_ view: NSView, of type: T.Type) -> [T] {
    (view as? T).map { [$0] } ?? view.subviews.flatMap { descendants($0, of: type) }
}

@main struct EditorChecks {
    @MainActor static func main() {
        do { try check() }
        catch {
            FileHandle.standardError.write(Data("Native editor check failed: \(error.localizedDescription)\n".utf8))
            exit(1)
        }
    }
    @MainActor private static func check() throws {
        _ = NSApplication.shared
        let state = EditorState()
        let host = NSHostingView(rootView: EditorHost(state: state))
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 320, height: 400),
            styleMask: [.borderless], backing: .buffered, defer: false)
        window.contentView = host
        // Exercise the real representable inside a private, never-shown host window.
        func layout() {
            RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.1))
            host.layoutSubtreeIfNeeded()
        }
        func require(_ condition: @autoclosure () -> Bool, _ message: String) throws {
            if !condition() { throw NSError(domain: "LiltEditorChecks", code: 1, userInfo: [NSLocalizedDescriptionKey: message]) }
        }
        layout()
        guard let field = descendants(host, of: NativeSentenceField.self).first,
              let scroll = field.enclosingScrollView,
              let manager = field.layoutManager, let container = field.textContainer,
              let font = field.font else { throw NSError(domain: "LiltEditorChecks", code: 2) }
        let line = manager.defaultLineHeight(for: font)
        print("Empty editor: document=\(field.frame), viewport=\(scroll.contentSize), container=\(container.containerSize)")
        try require(field.bounds.width > 250, "The sentence document must fill its viewport width")
        try require(scroll.contentSize.height >= line * 2 - 1, "An empty sentence editor must show two lines")

        let long = String(repeating: "Quiero aprender español y entender lo que leo cada día. ", count: 10)
        state.controller.insert(long)
        layout()
        print("Long editor: document=\(field.frame), viewport=\(scroll.contentSize), used=\(manager.usedRect(for: container))")
        try require(state.text == long, "Native edits must update the SwiftUI binding")
        try require(manager.usedRect(for: container).height > line * 5, "Long answers must wrap into more than five lines")
        try require(scroll.contentSize.height >= line * 5 - 1 && scroll.contentSize.height <= line * 5 + 1, "The viewport must grow to five lines and stop")
        try require(field.frame.height > scroll.contentSize.height, "The full answer must remain reachable by vertical scrolling")
        try require(field.frame.width <= scroll.contentSize.width + 1, "Long answers must not create horizontal scrolling")

        let narrowHeight = manager.usedRect(for: container).height
        window.setContentSize(NSSize(width: 640, height: 400))
        layout()
        try require(manager.usedRect(for: container).height < narrowHeight, "Widening the window must reflow the answer")
        window.setContentSize(NSSize(width: 180, height: 400))
        layout()
        try require(field.frame.width <= 181 && container.containerSize.width <= 181, "Narrow windows must constrain the text container")
        try require(state.text == long, "Resizing must preserve the answer")

        state.text = "cafe"
        layout()
        field.setSelectedRange(NSRange(location: 3, length: 1))
        state.controller.insert("é")
        layout()
        try require(state.text == "café", "Character buttons must replace the selected text")
        field.undoManager?.undo()
        layout()
        try require(state.text == "cafe", "Native undo must restore a character-button replacement")
        try require(scroll.contentSize.height <= line * 2 + 1, "The editor must shrink after a shorter answer")

        field.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        layout()
        try require(state.submissions == 1 && state.text == "cafe", "Return must submit once without inserting a newline")
        field.setMarkedText("か", selectedRange: NSRange(location: 1, length: 0), replacementRange: NSRange(location: NSNotFound, length: 0))
        try require(field.hasMarkedText(), "The IME fixture must have active marked text")
        field.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        layout()
        try require(state.submissions == 1, "Return while composing must not submit a review")
        field.unmarkText()
        state.text = ""
        layout()
        try require(field.string.isEmpty && !field.undoManager!.canUndo, "A cleared question must not undo into the previous answer")
        window.contentView = nil
        print("Native sentence editor checks passed")
    }
}
