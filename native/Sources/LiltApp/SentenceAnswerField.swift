import SwiftUI

#if os(macOS)
import AppKit

struct SentenceAnswerField: NSViewRepresentable {
    @Binding var text: String
    let label: String
    let fontSize: CGFloat
    let rightToLeft: Bool
    let controller: AnswerFieldController
    let focusChanged: (Bool) -> Void
    let submit: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeNSView(context: Context) -> NSScrollView {
        let scroll = NSScrollView()
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.borderType = .noBorder
        let field = NativeSentenceField()
        field.delegate = context.coordinator
        field.isRichText = false
        field.drawsBackground = false
        field.isEditable = true
        field.isSelectable = true
        field.allowsUndo = true
        field.isHorizontallyResizable = false
        field.isVerticallyResizable = true
        field.autoresizingMask = [.width]
        field.textContainerInset = .zero
        field.textContainer?.lineFragmentPadding = 0
        field.textContainer?.widthTracksTextView = true
        field.isContinuousSpellCheckingEnabled = false
        field.isAutomaticSpellingCorrectionEnabled = false
        field.isAutomaticQuoteSubstitutionEnabled = false
        field.isAutomaticDashSubstitutionEnabled = false
        field.isAutomaticTextReplacementEnabled = false
        field.setAccessibilityIdentifier("practice.answer")
        scroll.documentView = field
        context.coordinator.field = field
        controller.focusAction = { [weak coordinator = context.coordinator] in coordinator?.focus() }
        controller.insertAction = { [weak coordinator = context.coordinator] in coordinator?.insert($0) }
        field.ready = { [weak coordinator = context.coordinator] in coordinator?.focus() }
        return scroll
    }
    func updateNSView(_ scroll: NSScrollView, context: Context) {
        context.coordinator.parent = self
        guard let field = context.coordinator.field else { return }
        field.font = .systemFont(ofSize: fontSize)
        field.textColor = NSColor(LoomTokens.textPrimary)
        field.insertionPointColor = NSColor(LoomTokens.accent)
        field.alignment = rightToLeft ? .right : .left
        field.baseWritingDirection = rightToLeft ? .rightToLeft : .leftToRight
        field.setAccessibilityLabel(label)
        if field.string != text {
            field.string = text
            field.setSelectedRange(NSRange(location: text.utf16.count, length: 0))
            field.undoManager?.removeAllActions()
        }
        field.needsDisplay = true
    }
    func sizeThatFits(_ proposal: ProposedViewSize, nsView: NSScrollView, context: Context) -> CGSize? {
        guard let field = context.coordinator.field, let container = field.textContainer, let manager = field.layoutManager else { return nil }
        let width = max(1, proposal.width ?? 200)
        container.containerSize = NSSize(width: width, height: .greatestFiniteMagnitude)
        manager.ensureLayout(for: container)
        let line = manager.defaultLineHeight(for: field.font ?? .systemFont(ofSize: fontSize))
        let height = ceil(min(max(manager.usedRect(for: container).height, line * 2), line * 5))
        return CGSize(width: width, height: height)
    }

    final class Coordinator: NSObject, NSTextViewDelegate {
        var parent: SentenceAnswerField
        weak var field: NativeSentenceField?
        init(_ parent: SentenceAnswerField) { self.parent = parent }
        func focus() {
            guard let field, let window = field.window, window.firstResponder !== field else { return }
            window.makeFirstResponder(field)
        }
        func insert(_ character: String) {
            focus()
            guard let field else { return }
            field.insertText(character, replacementRange: field.selectedRange())
        }
        func textDidChange(_ notification: Notification) {
            guard let field else { return }
            if parent.text != field.string { parent.text = field.string }
            field.needsDisplay = true
        }
        func textDidBeginEditing(_ notification: Notification) { updateFocus() }
        func textDidEndEditing(_ notification: Notification) { updateFocus() }
        func textView(_ textView: NSTextView, doCommandBy commandSelector: Selector) -> Bool {
            guard commandSelector == #selector(NSResponder.insertNewline(_:)) else { return false }
            if textView.hasMarkedText() { return false }
            if NSApp.currentEvent?.isARepeat != true { parent.submit() }
            return true
        }
        private func updateFocus() {
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.parent.focusChanged(self.field?.window?.firstResponder === self.field)
            }
        }
    }
}

final class NativeSentenceField: NSTextView {
    var ready: (() -> Void)?
    private let answerUndoManager = UndoManager()
    override var undoManager: UndoManager? { answerUndoManager }
    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        if window != nil { DispatchQueue.main.async { [weak self] in self?.ready?() } }
    }
    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        if string.isEmpty {
            let paragraph = NSMutableParagraphStyle()
            paragraph.alignment = alignment
            ("Type the whole sentence…" as NSString).draw(in: bounds, withAttributes: [.font: font ?? NSFont.systemFont(ofSize: 19), .foregroundColor: NSColor(LoomTokens.textMuted), .paragraphStyle: paragraph])
        }
    }
}
#else
import UIKit

struct SentenceAnswerField: UIViewRepresentable {
    @Binding var text: String
    let label: String
    let fontSize: CGFloat
    let rightToLeft: Bool
    let controller: AnswerFieldController
    let focusChanged: (Bool) -> Void
    let submit: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeUIView(context: Context) -> NativeSentenceField {
        let field = NativeSentenceField()
        field.delegate = context.coordinator
        field.backgroundColor = .clear
        field.textContainerInset = .zero
        field.textContainer.lineFragmentPadding = 0
        field.autocapitalizationType = .none
        field.autocorrectionType = .no
        field.spellCheckingType = .no
        field.smartQuotesType = .no
        field.smartDashesType = .no
        field.returnKeyType = .go
        field.keyboardAppearance = .dark
        field.contentInsetAdjustmentBehavior = .never
        field.accessibilityIdentifier = "practice.answer"
        field.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        context.coordinator.field = field
        controller.focusAction = { [weak coordinator = context.coordinator] in coordinator?.focus() }
        controller.insertAction = { [weak coordinator = context.coordinator] in coordinator?.insert($0) }
        field.ready = { [weak coordinator = context.coordinator] in coordinator?.focus() }
        return field
    }
    func updateUIView(_ field: NativeSentenceField, context: Context) {
        context.coordinator.parent = self
        field.font = .systemFont(ofSize: fontSize)
        field.textColor = UIColor(LoomTokens.textPrimary)
        field.tintColor = UIColor(LoomTokens.accent)
        field.textAlignment = rightToLeft ? .right : .left
        field.semanticContentAttribute = rightToLeft ? .forceRightToLeft : .forceLeftToRight
        field.accessibilityLabel = label
        if field.text != text {
            field.text = text
            field.selectedRange = NSRange(location: text.utf16.count, length: 0)
            field.undoManager?.removeAllActions()
        }
        field.setNeedsDisplay()
    }
    func sizeThatFits(_ proposal: ProposedViewSize, uiView: NativeSentenceField, context: Context) -> CGSize? {
        let width = max(1, proposal.width ?? 200)
        let line = uiView.font?.lineHeight ?? fontSize * 1.3
        let height = uiView.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height
        return CGSize(width: width, height: ceil(min(max(height, line * 2), line * 5)))
    }

    final class Coordinator: NSObject, UITextViewDelegate {
        var parent: SentenceAnswerField
        weak var field: NativeSentenceField?
        init(_ parent: SentenceAnswerField) { self.parent = parent }
        func focus() {
            guard let field, field.window != nil, !field.isFirstResponder else { return }
            let selection = field.selectedRange
            field.becomeFirstResponder()
            field.selectedRange = selection
        }
        func insert(_ character: String) { focus(); field?.insertText(character) }
        func textViewDidChange(_ textView: UITextView) {
            if parent.text != textView.text { parent.text = textView.text }
            textView.setNeedsDisplay()
        }
        func textViewDidBeginEditing(_ textView: UITextView) { updateFocus() }
        func textViewDidEndEditing(_ textView: UITextView) { updateFocus() }
        func textView(_ textView: UITextView, shouldChangeTextIn range: NSRange, replacementText text: String) -> Bool {
            guard text == "\n" else { return true }
            if textView.markedTextRange != nil { return true }
            parent.submit()
            return false
        }
        private func updateFocus() {
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.parent.focusChanged(self.field?.isFirstResponder == true)
            }
        }
    }
}

final class NativeSentenceField: UITextView {
    var ready: (() -> Void)?
    private var returnHeld = false
    private func hasReturn(_ presses: Set<UIPress>) -> Bool {
        presses.contains { $0.key?.keyCode == .keyboardReturnOrEnter || $0.key?.keyCode == .keypadEnter }
    }
    override func didMoveToWindow() {
        super.didMoveToWindow()
        if window != nil { DispatchQueue.main.async { [weak self] in self?.ready?() } }
    }
    override func draw(_ rect: CGRect) {
        super.draw(rect)
        if text.isEmpty {
            let paragraph = NSMutableParagraphStyle()
            paragraph.alignment = textAlignment
            ("Type the whole sentence…" as NSString).draw(in: bounds, withAttributes: [.font: font ?? UIFont.systemFont(ofSize: 19), .foregroundColor: UIColor(LoomTokens.textMuted), .paragraphStyle: paragraph])
        }
    }
    override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        if hasReturn(presses) {
            if returnHeld { return }
            returnHeld = true
        }
        super.pressesBegan(presses, with: event)
    }
    override func pressesEnded(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        if hasReturn(presses) { returnHeld = false }
        super.pressesEnded(presses, with: event)
    }
    override func pressesCancelled(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        if hasReturn(presses) { returnHeld = false }
        super.pressesCancelled(presses, with: event)
    }
}
#endif
