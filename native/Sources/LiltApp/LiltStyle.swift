import SwiftUI

// Native shell components use the same semantic roles and scales as the web UI.
enum LiltLayout {
    #if os(macOS)
    static let pageInset = LoomTokens.Spacing.s8
    static let controlHeight: CGFloat = 40
    static let characterSize: CGFloat = 32
    static let iconSize: CGFloat = 36
    static let segmentHeight: CGFloat = 34
    #else
    static let pageInset = LoomTokens.Spacing.s5
    static let controlHeight: CGFloat = 44
    static let characterSize: CGFloat = 44
    static let iconSize: CGFloat = 44
    static let segmentHeight: CGFloat = 44
    #endif
}

struct LiltCard: ViewModifier {
    var padding: CGFloat = LoomTokens.Spacing.s6
    func body(content: Content) -> some View {
        content.padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(LoomTokens.surface, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.lg))
            .overlay(RoundedRectangle(cornerRadius: LoomTokens.Radius.lg).strokeBorder(LoomTokens.separator))
    }
}
extension View {
    func liltCard(padding: CGFloat = LoomTokens.Spacing.s6) -> some View { modifier(LiltCard(padding: padding)) }
    func liltPage(maxWidth: CGFloat = 1040, verticalInset: CGFloat? = nil) -> some View {
        padding(.horizontal, LiltLayout.pageInset).padding(.vertical, verticalInset ?? LiltLayout.pageInset)
            .frame(maxWidth: maxWidth).frame(maxWidth: .infinity, alignment: .topLeading)
    }
}
struct LiltDivider: View {
    var body: some View { Rectangle().fill(LoomTokens.separator).frame(height: 1).accessibilityHidden(true) }
}
struct LiltPageHeading: View {
    let title: String
    let subtitle: String
    var body: some View {
        VStack(alignment: .leading, spacing: LoomTokens.Spacing.s2) {
            Text(title).modifier(LoomTypeStyle(.title)).foregroundStyle(LoomTokens.textPrimary).accessibilityAddTraits(.isHeader)
            Text(subtitle).modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}
struct LiltButtonStyle: ButtonStyle {
    enum Kind { case primary, secondary, quiet, icon, character }
    var kind: Kind = .secondary
    @Environment(\.isEnabled) private var enabled
    @State private var hovering = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .modifier(LoomTypeStyle(kind == .character ? .label : .caption))
            .padding(.horizontal, kind == .icon || kind == .character ? 0 : LoomTokens.Spacing.s3)
            .frame(minWidth: kind == .character ? LiltLayout.characterSize : kind == .icon ? LiltLayout.iconSize : nil,
                   minHeight: kind == .character ? LiltLayout.characterSize : kind == .icon ? LiltLayout.iconSize : LiltLayout.controlHeight)
            .foregroundStyle(kind == .primary ? LoomTokens.onAccent : kind == .quiet || kind == .icon || kind == .character ? LoomTokens.textMuted : LoomTokens.textPrimary)
            .background(background(pressed: configuration.isPressed), in: RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
            .overlay(RoundedRectangle(cornerRadius: LoomTokens.Radius.md).strokeBorder(kind == .secondary || kind == .character ? LoomTokens.separator : .clear))
            .contentShape(RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
            .opacity(enabled ? 1 : 0.45)
            .onHover { hovering = $0 }
    }
    private func background(pressed: Bool) -> Color {
        if kind == .primary { return LoomTokens.accent.opacity(pressed ? 0.75 : hovering ? 0.9 : 1) }
        if pressed || hovering { return LoomTokens.accentSoft }
        return kind == .secondary || kind == .character ? LoomTokens.surface : .clear
    }
}
struct LiltBadge: View {
    let title: String
    var success = false
    var body: some View {
        Text(title).modifier(LoomTypeStyle(.footnote)).foregroundStyle(success ? LoomTokens.success : LoomTokens.textMuted)
            .padding(.horizontal, 6).padding(.vertical, 3)
            .background(success ? LoomTokens.successSoft : LoomTokens.surfaceRaised, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.sm))
            .overlay(RoundedRectangle(cornerRadius: LoomTokens.Radius.sm).strokeBorder(LoomTokens.separator.opacity(success ? 0 : 1)))
    }
}

// Shared hover and press feedback for navigation and vocabulary rows.
struct LiltRowStyle: ButtonStyle {
    var selected = false
    @State private var hovering = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(selected || configuration.isPressed ? LoomTokens.accentSoft : hovering ? LoomTokens.surfaceRaised : .clear)
            .contentShape(Rectangle())
            .onHover { hovering = $0 }
    }
}
struct LiltProgressBar: View {
    let value: Double
    var body: some View {
        GeometryReader { geometry in
            ZStack(alignment: .leading) {
                Capsule().fill(LoomTokens.accentSoft)
                Capsule().fill(LoomTokens.accent).frame(width: geometry.size.width * min(1, max(0, value)))
            }
        }.frame(height: 4).accessibilityLabel("Progress").accessibilityValue("\(Int(min(1, max(0, value)) * 100)) percent")
    }
}
