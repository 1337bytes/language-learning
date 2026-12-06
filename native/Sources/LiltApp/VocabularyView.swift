import SwiftUI

struct VocabularyView: View {
    @ObservedObject var model: LiltModel
    let practice: (String) -> Void
    @State private var query = ""
    @State private var status = "All"
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: LoomTokens.Spacing.s6) {
                LiltPageHeading(title: "Vocabulary", subtitle: "Browse your course and practice individual items.")
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: LoomTokens.Spacing.s4) { searchField.frame(minWidth: 240); ModePicker(model: model).frame(width: 340) }
                    VStack(spacing: LoomTokens.Spacing.s4) { searchField; ModePicker(model: model) }
                }
                if let snapshot = model.snapshot {
                    let matches = snapshot.vocabulary.filter { (status == "All" || $0.state == status) && (query.isEmpty || $0.answer.localizedStandardContains(query) || $0.prompt.localizedStandardContains(query) || $0.sentence.localizedStandardContains(query)) }
                    HStack {
                        Menu {
                            ForEach(["All", "New", "Learning", "Recalled"], id: \.self) { value in
                                Button { status = value } label: {
                                    if status == value { Label(value, systemImage: "checkmark") } else { Text(value) }
                                }
                            }
                        } label: { Label(status == "All" ? "All items" : status, systemImage: "line.3.horizontal.decrease") }
                        .accessibilityLabel("Filter by learning status")
                        Spacer()
                        Text("\(matches.count.formatted()) \(matches.count == 1 ? "item" : "items")").modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
                    }
                    LazyVStack(spacing: 0) {
                        ForEach(Array(matches.enumerated()), id: \.element.id) { index, item in
                            if index > 0 { LiltDivider() }
                            Button { practice(item.key) } label: {
                                HStack(spacing: LoomTokens.Spacing.s4) {
                                    Text(String(format: "%02d", index + 1)).modifier(LoomTypeStyle(.footnote)).monospacedDigit().foregroundStyle(LoomTokens.textMuted).frame(minWidth: 28, alignment: .leading)
                                    VStack(alignment: .leading, spacing: LoomTokens.Spacing.s1) {
                                        Text(item.display).modifier(LoomTypeStyle(.callout)).fontWeight(.medium).foregroundStyle(LoomTokens.textPrimary)
                                        Text(item.prompt).modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted)
                                    }
                                    Spacer(minLength: 0)
                                    LiltBadge(title: item.state, success: item.state == "Recalled").fixedSize()
                                    #if os(macOS)
                                    Image(systemName: "arrow.right").font(.caption).foregroundStyle(LoomTokens.textMuted)
                                    #endif
                                }.padding(LoomTokens.Spacing.s4).contentShape(Rectangle())
                            }.buttonStyle(LiltRowStyle())
                        }
                        if matches.isEmpty { ContentUnavailableView.search(text: query).padding(LoomTokens.Spacing.s6) }
                    }.liltCard(padding: 0).clipShape(RoundedRectangle(cornerRadius: LoomTokens.Radius.lg))
                    DisclosureGroup("Course sources") {
                        Text(snapshot.course.attribution).font(.caption2).foregroundStyle(LoomTokens.textMuted).textSelection(.enabled)
                    }.modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
                }
            }.liltPage()
        }
        .onChange(of: model.snapshot?.course.id) { _, _ in query = ""; status = "All" }
        .onChange(of: model.snapshot?.mode) { _, _ in status = "All" }
    }
    private var searchField: some View {
        HStack(spacing: LoomTokens.Spacing.s2) {
            Image(systemName: "magnifyingglass").foregroundStyle(LoomTokens.textMuted)
            TextField("Find a word or meaning…", text: $query).textFieldStyle(.plain).accessibilityLabel("Search vocabulary")
            if !query.isEmpty {
                Button { query = "" } label: { Image(systemName: "xmark.circle.fill") }.buttonStyle(.plain).foregroundStyle(LoomTokens.textMuted).accessibilityLabel("Clear search")
            }
        }.modifier(LoomTypeStyle(.callout)).padding(.horizontal, LoomTokens.Spacing.s3).frame(minHeight: LiltLayout.controlHeight)
            .background(LoomTokens.surface, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
            .overlay(RoundedRectangle(cornerRadius: LoomTokens.Radius.md).strokeBorder(LoomTokens.separator))
    }
}
