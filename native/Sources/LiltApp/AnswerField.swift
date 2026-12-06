import SwiftUI

/// Character buttons send an editing command to the field, rather than changing
/// the answer string behind the native editor's selection and undo history.
@MainActor
final class AnswerFieldController: ObservableObject {
    var focusAction: (() -> Void)?
    var insertAction: ((String) -> Void)?
    func focus() { focusAction?() }
    func insert(_ character: String) { insertAction?(character) }
}

#if os(macOS)
import AppKit

struct AnswerField: NSViewRepresentable {
    @Binding var text: String
    let placeholder: String
    let label: String
    let fontSize: CGFloat
    let rightToLeft: Bool
    let controller: AnswerFieldController
    let focusChanged: (Bool) -> Void
    let submit: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeNSView(context: Context) -> NativeAnswerField {
        let field = NativeAnswerField()
        field.delegate = context.coordinator
        field.isBordered = false
        field.drawsBackground = false
        field.focusRingType = .none
        field.isEditable = true
        field.isSelectable = true
        field.usesSingleLineMode = true
        field.cell?.isScrollable = true
        field.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        field.setAccessibilityIdentifier("practice.answer")
        context.coordinator.field = field
        controller.focusAction = { [weak coordinator = context.coordinator] in coordinator?.focus() }
        controller.insertAction = { [weak coordinator = context.coordinator] in coordinator?.insert($0) }
        field.ready = { [weak coordinator = context.coordinator] in coordinator?.focus() }
        return field
    }
    func updateNSView(_ field: NativeAnswerField, context: Context) {
        context.coordinator.parent = self
        field.font = .systemFont(ofSize: fontSize)
        field.textColor = NSColor(LoomTokens.textPrimary)
        field.placeholderAttributedString = NSAttributedString(string: placeholder, attributes: [.foregroundColor: NSColor(LoomTokens.textMuted)])
        field.alignment = rightToLeft ? .right : .left
        field.baseWritingDirection = rightToLeft ? .rightToLeft : .leftToRight
        field.setAccessibilityLabel(label)
        if field.stringValue != text {
            field.stringValue = text
            context.coordinator.selection = NSRange(location: text.utf16.count, length: 0)
            (field.currentEditor() as? NSTextView)?.setSelectedRange(context.coordinator.selection)
        }
    }
    func sizeThatFits(_ proposal: ProposedViewSize, nsView: NativeAnswerField, context: Context) -> CGSize? {
        CGSize(width: proposal.width ?? 200, height: ceil(nsView.intrinsicContentSize.height))
    }

    final class Coordinator: NSObject, NSTextFieldDelegate {
        var parent: AnswerField
        weak var field: NativeAnswerField?
        private weak var editor: NSTextView?
        private var selectionObserver: NSObjectProtocol?
        var selection = NSRange(location: 0, length: 0)
        init(_ parent: AnswerField) { self.parent = parent }
        deinit { if let selectionObserver { NotificationCenter.default.removeObserver(selectionObserver) } }

        func focus() {
            guard let field, let window = field.window else { return }
            if field.currentEditor() == nil {
                let savedSelection = selection
                window.makeFirstResponder(field)
                (field.currentEditor() as? NSTextView)?.setSelectedRange(savedSelection)
            }
        }
        func insert(_ character: String) {
            focus()
            guard let field, let editor = field.currentEditor() as? NSTextView else { return }
            editor.insertText(character, replacementRange: editor.selectedRange())
            selection = editor.selectedRange()
            if parent.text != field.stringValue { parent.text = field.stringValue }
        }
        func controlTextDidBeginEditing(_ notification: Notification) {
            guard let field, let editor = field.currentEditor() as? NSTextView else { return }
            self.editor = editor
            editor.isContinuousSpellCheckingEnabled = false
            editor.isAutomaticSpellingCorrectionEnabled = false
            editor.isAutomaticQuoteSubstitutionEnabled = false
            editor.isAutomaticDashSubstitutionEnabled = false
            editor.isAutomaticTextReplacementEnabled = false
            editor.baseWritingDirection = parent.rightToLeft ? .rightToLeft : .leftToRight
            if let selectionObserver { NotificationCenter.default.removeObserver(selectionObserver) }
            selectionObserver = NotificationCenter.default.addObserver(forName: NSTextView.didChangeSelectionNotification, object: editor, queue: .main) { [weak self] _ in
                guard let self, let editor = self.editor else { return }
                self.selection = editor.selectedRange()
            }
            updateFocus()
        }
        func controlTextDidChange(_ notification: Notification) {
            guard let field else { return }
            if let editor { selection = editor.selectedRange() }
            if parent.text != field.stringValue { parent.text = field.stringValue }
        }
        func controlTextDidEndEditing(_ notification: Notification) {
            if let editor { selection = editor.selectedRange() }
            if let selectionObserver { NotificationCenter.default.removeObserver(selectionObserver) }
            selectionObserver = nil
            editor = nil
            updateFocus()
        }
        func control(_ control: NSControl, textView: NSTextView, doCommandBy commandSelector: Selector) -> Bool {
            guard commandSelector == #selector(NSResponder.insertNewline(_:)) else { return false }
            if textView.hasMarkedText() { return false }
            if NSApp.currentEvent?.isARepeat != true { parent.submit() }
            return true
        }
        private func updateFocus() {
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.parent.focusChanged(self.field?.currentEditor() != nil)
            }
        }
    }
}

final class NativeAnswerField: NSTextField {
    var ready: (() -> Void)?
    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        if window != nil { DispatchQueue.main.async { [weak self] in self?.ready?() } }
    }
}
#else
import UIKit

struct AnswerField: UIViewRepresentable {
    @Binding var text: String
    let placeholder: String
    let label: String
    let fontSize: CGFloat
    let rightToLeft: Bool
    let controller: AnswerFieldController
    let focusChanged: (Bool) -> Void
    let submit: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeUIView(context: Context) -> NativeAnswerField {
        let field = NativeAnswerField()
        field.delegate = context.coordinator
        field.borderStyle = .none
        field.backgroundColor = .clear
        field.autocapitalizationType = .none
        field.autocorrectionType = .no
        field.spellCheckingType = .no
        field.smartQuotesType = .no
        field.smartDashesType = .no
        field.returnKeyType = .go
        field.keyboardAppearance = .dark
        field.accessibilityIdentifier = "practice.answer"
        field.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        field.addTarget(context.coordinator, action: #selector(Coordinator.changed(_:)), for: .editingChanged)
        context.coordinator.field = field
        controller.focusAction = { [weak coordinator = context.coordinator] in coordinator?.focus() }
        controller.insertAction = { [weak coordinator = context.coordinator] in coordinator?.insert($0) }
        field.ready = { [weak coordinator = context.coordinator] in coordinator?.focus() }
        return field
    }
    func updateUIView(_ field: NativeAnswerField, context: Context) {
        context.coordinator.parent = self
        field.font = .systemFont(ofSize: fontSize)
        field.textColor = UIColor(LoomTokens.textPrimary)
        field.attributedPlaceholder = NSAttributedString(string: placeholder, attributes: [.foregroundColor: UIColor(LoomTokens.textMuted)])
        field.textAlignment = rightToLeft ? .right : .left
        field.semanticContentAttribute = rightToLeft ? .forceRightToLeft : .forceLeftToRight
        field.accessibilityLabel = label
        if field.text != text {
            field.text = text
            context.coordinator.selection = NSRange(location: text.utf16.count, length: 0)
            context.coordinator.restoreSelection()
        }
    }
    func sizeThatFits(_ proposal: ProposedViewSize, uiView: NativeAnswerField, context: Context) -> CGSize? {
        CGSize(width: proposal.width ?? 200, height: ceil(uiView.intrinsicContentSize.height))
    }

    final class Coordinator: NSObject, UITextFieldDelegate {
        var parent: AnswerField
        weak var field: NativeAnswerField?
        var selection = NSRange(location: 0, length: 0)
        init(_ parent: AnswerField) { self.parent = parent }
        func focus() {
            guard let field, field.window != nil, !field.isFirstResponder else { return }
            let savedSelection = selection
            field.becomeFirstResponder()
            selection = savedSelection
            restoreSelection()
        }
        func restoreSelection() {
            guard let field,
                  let start = field.position(from: field.beginningOfDocument, offset: selection.location),
                  let end = field.position(from: start, offset: selection.length) else { return }
            field.selectedTextRange = field.textRange(from: start, to: end)
        }
        func insert(_ character: String) {
            focus()
            guard let field else { return }
            field.insertText(character)
            changed(field)
        }
        @objc func changed(_ field: UITextField) {
            if parent.text != field.text { parent.text = field.text ?? "" }
            textFieldDidChangeSelection(field)
        }
        func textFieldDidChangeSelection(_ textField: UITextField) {
            guard let range = textField.selectedTextRange else { return }
            selection = NSRange(location: textField.offset(from: textField.beginningOfDocument, to: range.start), length: textField.offset(from: range.start, to: range.end))
        }
        func textFieldDidBeginEditing(_ textField: UITextField) { updateFocus() }
        func textFieldDidEndEditing(_ textField: UITextField) { updateFocus() }
        func textFieldShouldReturn(_ textField: UITextField) -> Bool {
            if textField.markedTextRange == nil { parent.submit() }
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

final class NativeAnswerField: UITextField {
    var ready: (() -> Void)?
    private var returnHeld = false
    private func hasReturn(_ presses: Set<UIPress>) -> Bool {
        presses.contains { $0.key?.keyCode == .keyboardReturnOrEnter || $0.key?.keyCode == .keypadEnter }
    }
    override func didMoveToWindow() {
        super.didMoveToWindow()
        if window != nil { DispatchQueue.main.async { [weak self] in self?.ready?() } }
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
