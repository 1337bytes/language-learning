import SwiftUI

struct LearningProgressView: View {
    @ObservedObject var model: LiltModel
    @State private var passage = ""
    var body: some View {
        ScrollView {
            if let snapshot = model.snapshot {
                VStack(alignment: .leading, spacing: LoomTokens.Spacing.s6) {
                    LiltPageHeading(title: "Progress", subtitle: "Your recall history and practiced word coverage.")
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: LoomTokens.Spacing.s8) { metrics(snapshot.dailyRecalls, snapshot.learned, snapshot.due, minimumWidth: 160) }
                        VStack(alignment: .leading, spacing: LoomTokens.Spacing.s5) { metrics(snapshot.dailyRecalls, snapshot.learned, snapshot.due) }
                    }.liltCard()
                    VStack(alignment: .leading, spacing: LoomTokens.Spacing.s4) {
                        HStack { Text("Daily goal").modifier(LoomTypeStyle(.headline)); Spacer(); Text("\(snapshot.dailyRecalls) / \(snapshot.goal)").modifier(LoomTypeStyle(.caption)).monospacedDigit() }
                        LiltProgressBar(value: Double(snapshot.dailyRecalls) / Double(snapshot.goal))
                        Text("Independent recalls today").modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
                    }.liltCard()
                    VStack(alignment: .leading, spacing: LoomTokens.Spacing.s4) {
                        Label("Text coverage", systemImage: "globe").modifier(LoomTypeStyle(.headline))
                        Text("Paste \(snapshot.course.target.name) text to see how much uses word forms you’ve recalled.").modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted)
                        Text("Your \(snapshot.course.target.name) passage").modifier(LoomTypeStyle(.caption))
                        TextEditor(text: $passage).modifier(LoomTypeStyle(.body)).scrollContentBackground(.hidden).frame(minHeight: 110).padding(LoomTokens.Spacing.s2)
                            .background(LoomTokens.surfaceRaised, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
                            .overlay(RoundedRectangle(cornerRadius: LoomTokens.Radius.md).strokeBorder(LoomTokens.separator)).accessibilityLabel("Text to measure")
                        Button("Measure coverage") { model.measureCoverage(String(passage.prefix(20000))) }.buttonStyle(LiltButtonStyle())
                        if let result = model.coverageResult {
                            HStack(alignment: .firstTextBaseline, spacing: LoomTokens.Spacing.s4) {
                                Text("\(result.percent)%").modifier(LoomTypeStyle(.display))
                                Text("\(result.matched) of \(result.total) word occurrences matched").modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
                            }
                            LiltProgressBar(value: Double(result.percent) / 100)
                        }
                        Text("Exact practiced forms, not comprehension. Sentence and missing-word practice don’t mark each word as known.").modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
                    }.liltCard()
                    VStack(alignment: .leading, spacing: LoomTokens.Spacing.s4) {
                        Text("Recent activity").modifier(LoomTypeStyle(.headline))
                        if snapshot.history.isEmpty { Text("Your practice history will appear here.").modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted) }
                        ForEach(Array(snapshot.history.enumerated()), id: \.offset) { index, event in
                            if index > 0 { LiltDivider() }
                            HStack(alignment: .firstTextBaseline, spacing: LoomTokens.Spacing.s3) {
                                Circle().fill(event.result == "Correct" ? LoomTokens.success : LoomTokens.warning).frame(width: 6, height: 6).accessibilityHidden(true)
                                VStack(alignment: .leading, spacing: LoomTokens.Spacing.s1) {
                                    Text(event.answer).modifier(LoomTypeStyle(.callout))
                                    Text(event.result).modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
                                }
                                Spacer()
                                if let date = parseDate(event.at) { Text(date, style: .date).font(.caption2).foregroundStyle(LoomTokens.textMuted) }
                            }
                        }
                    }.liltCard()
                }.liltPage()
            }
        }.onChange(of: model.snapshot?.course.id) { _, _ in passage = "" }
    }
    @ViewBuilder private func metrics(_ daily: Int, _ learned: Int, _ due: Int, minimumWidth: CGFloat = 0) -> some View {
        Metric(value: String(learned), label: "Items recalled independently").frame(minWidth: minimumWidth, maxWidth: .infinity, alignment: .leading)
        Metric(value: String(daily), label: "Recalls today").frame(minWidth: minimumWidth, maxWidth: .infinity, alignment: .leading)
        Metric(value: String(due), label: "Reviews ready now").frame(minWidth: minimumWidth, maxWidth: .infinity, alignment: .leading)
    }
}
