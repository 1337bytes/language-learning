import SwiftUI
import LiltCore

struct PracticeView: View {
    @ObservedObject var model: LiltModel
    var editGoal: () -> Void = {}
    @State private var answerFocused = false
    @StateObject private var answerEditor = AnswerFieldController()
    @ScaledMetric(relativeTo: .body) private var answerSize = 19
    @Environment(\.dynamicTypeSize) private var typeSize
    private func compactLayout(for size: CGSize) -> Bool {
        #if os(iOS)
        true
        #else
        size.height <= 720
        #endif
    }

    var body: some View {
        GeometryReader { geometry in
            let compact = compactLayout(for: geometry.size)
            ScrollView {
                if let snapshot = model.snapshot {
                    VStack(alignment: .leading, spacing: compact ? LoomTokens.Spacing.s4 : LoomTokens.Spacing.s6) {
                        #if os(macOS)
                        if compact && geometry.size.height >= 600 {
                            Text("Practice").modifier(LoomTypeStyle(.headline)).accessibilityAddTraits(.isHeader)
                        } else if !compact {
                            LiltPageHeading(title: "Practice", subtitle: "Build your \(snapshot.course.target.name) vocabulary, one answer at a time.")
                        }
                        #endif
                        if geometry.size.width >= 900 && !typeSize.isAccessibilitySize {
                            HStack(alignment: .top, spacing: LoomTokens.Spacing.s6) {
                                practiceColumn(snapshot, compactLayout: compact)
                                VStack(spacing: LoomTokens.Spacing.s6) {
                                    DailySummary(snapshot: snapshot, editGoal: editGoal)
                                    if !model.demo {
                                        Label("Saved on this device", systemImage: "checkmark.circle")
                                            .modifier(LoomTypeStyle(.footnote)).foregroundStyle(LoomTokens.textMuted)
                                            .frame(maxWidth: .infinity, alignment: .leading)
                                    }
                                }.frame(width: 224).padding(.top, 56)
                            }
                        } else {
                            practiceColumn(snapshot, compactLayout: compact)
                            DailySummary(snapshot: snapshot, compact: true, editGoal: editGoal)
                        }
                    }.liltPage(maxWidth: 1200, verticalInset: compact ? LoomTokens.Spacing.s4 : nil)
                }
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .onAppear { answerEditor.focus() }
        .onChange(of: model.focusRevision) { _, _ in answerEditor.focus() }
    }
    @ViewBuilder private func practiceColumn(_ snapshot: SessionSnapshot, compactLayout: Bool) -> some View {
        VStack(alignment: .leading, spacing: LoomTokens.Spacing.s4) {
            HStack(spacing: LoomTokens.Spacing.s4) {
                ModePicker(model: model).frame(maxWidth: 360)
                Spacer(minLength: 0)
                #if os(macOS)
                Text("\(snapshot.vocabulary.count.formatted()) items").modifier(LoomTypeStyle(.footnote)).foregroundStyle(LoomTokens.textMuted).fixedSize()
                #endif
            }
            if let result = snapshot.lastResult { resultStrip(result) }
            if let exercise = snapshot.active { exerciseCard(exercise, snapshot: snapshot, compactLayout: compactLayout) }
            else {
                VStack(spacing: LoomTokens.Spacing.s4) {
                    Image(systemName: "checkmark.circle").font(.largeTitle).foregroundStyle(LoomTokens.success)
                    Text("All set for now").modifier(LoomTypeStyle(.headline))
                    if let date = snapshot.nextReview.flatMap(parseDate) {
                        Text("Next review \(date, style: .relative). Try another practice type or course.")
                    } else { Text("Try another practice type or course.") }
                }.modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted)
                    .frame(maxWidth: .infinity).padding(.vertical, LoomTokens.Spacing.s12).liltCard()
            }
        }.frame(maxWidth: .infinity, alignment: .topLeading)
    }
    private func exerciseCard(_ exercise: PracticeExercise, snapshot: SessionSnapshot, compactLayout: Bool) -> some View {
        VStack(alignment: .leading, spacing: compactLayout ? LoomTokens.Spacing.s3 : LoomTokens.Spacing.s4) {
            HStack(spacing: LoomTokens.Spacing.s3) {
                Text(snapshot.mode == "cloze" ? "Missing word" : snapshot.mode == "word" ? "Words" : "Sentences")
                    .modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
                LiltBadge(title: snapshot.vocabulary.first(where: { $0.key == exercise.key })?.state == "New" ? "New" : "Review")
                Spacer()
                Button { model.listen() } label: { Image(systemName: "speaker.wave.2").font(.system(size: 18)) }
                    .buttonStyle(LiltButtonStyle(kind: .icon)).accessibilityLabel("Listen to the answer")
                    .help("Listen to the answer. This counts as a hint.")
            }
            prompt(exercise, snapshot: snapshot)
                .padding(.vertical, compactLayout ? LoomTokens.Spacing.s2 : LoomTokens.Spacing.s8)
                .environment(\.layoutDirection, snapshot.course.target.direction == "rtl" ? .rightToLeft : .leftToRight)
            VStack(alignment: .leading, spacing: LoomTokens.Spacing.s2) {
                Text(snapshot.mode == "cloze" ? "Missing word in \(snapshot.course.target.name)" : "Your answer in \(snapshot.course.target.name)")
                    .modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
                answerInput(snapshot)
                    .padding(.horizontal, LoomTokens.Spacing.s4).padding(.vertical, 14)
                    .background(LoomTokens.surfaceRaised, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
                    .overlay(RoundedRectangle(cornerRadius: LoomTokens.Radius.md).strokeBorder(snapshot.missed ? LoomTokens.warning : answerFocused ? LoomTokens.accent : LoomTokens.separator, lineWidth: 1))
                    .overlay {
                        if answerFocused {
                            RoundedRectangle(cornerRadius: LoomTokens.Radius.md + 2)
                                .strokeBorder(snapshot.missed ? LoomTokens.warning.opacity(0.2) : LoomTokens.accent.opacity(0.2), lineWidth: 2)
                                .padding(-2).allowsHitTesting(false)
                        }
                    }
            }
            inputTools(snapshot)
            if snapshot.missed || snapshot.assisted {
                feedback(exercise, snapshot: snapshot).padding(.vertical, LoomTokens.Spacing.s2)
            }
            LiltDivider()
            VStack(alignment: .trailing, spacing: LoomTokens.Spacing.s2) {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: LoomTokens.Spacing.s4) { secondaryAction(snapshot); Spacer(minLength: 8); submitButton(snapshot) }
                    VStack(alignment: .trailing, spacing: LoomTokens.Spacing.s2) { submitButton(snapshot); secondaryAction(snapshot) }
                }
                #if os(macOS)
                Text("Return to \(model.answer.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "reveal" : "check and continue")")
                    .modifier(LoomTypeStyle(.footnote)).foregroundStyle(LoomTokens.textMuted)
                #endif
            }
            if snapshot.missed {
                VStack(alignment: .leading, spacing: LoomTokens.Spacing.s2) {
                    Text(exercise.entry.sentence.isEmpty ? "WORD NOTE" : "IN CONTEXT").font(.caption2.weight(.medium)).foregroundStyle(LoomTokens.textMuted)
                    if !exercise.entry.sentence.isEmpty {
                        Text(exercise.entry.sentence).modifier(LoomTypeStyle(.body))
                        Text(exercise.entry.translation).modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted)
                    }
                    Text(exercise.entry.note).modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
                    if let attribution = exercise.entry.attribution {
                        DisclosureGroup("Source") {
                            Text(attribution).font(.caption2).foregroundStyle(LoomTokens.textMuted).textSelection(.enabled)
                        }.modifier(LoomTypeStyle(.caption))
                    }
                }.padding(LoomTokens.Spacing.s4).frame(maxWidth: .infinity, alignment: .leading)
                    .background(LoomTokens.surfaceRaised, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
            }
        }.liltCard(padding: compactLayout ? LoomTokens.Spacing.s4 : LoomTokens.Spacing.s6)
    }
    @ViewBuilder private func answerInput(_ snapshot: SessionSnapshot) -> some View {
        if snapshot.mode == "sentence" {
            SentenceAnswerField(text: $model.answer, label: "Your answer in \(snapshot.course.target.name)",
                fontSize: answerSize, rightToLeft: snapshot.course.target.direction == "rtl",
                controller: answerEditor, focusChanged: { answerFocused = $0 }, submit: { model.submit() })
        } else {
            AnswerField(text: $model.answer,
                placeholder: snapshot.mode == "cloze" ? "Type only the missing word…" : "Type your answer…",
                label: snapshot.mode == "cloze" ? "Missing word in \(snapshot.course.target.name)" : "Your answer in \(snapshot.course.target.name)",
                fontSize: answerSize, rightToLeft: snapshot.course.target.direction == "rtl",
                controller: answerEditor, focusChanged: { answerFocused = $0 }, submit: { model.submit() })
        }
    }
    private func inputTools(_ snapshot: SessionSnapshot) -> some View {
        ViewThatFits(in: .horizontal) {
            #if os(macOS)
            HStack(alignment: .center, spacing: LoomTokens.Spacing.s4) {
                characterKeys(snapshot).frame(width: min(400, CGFloat(snapshot.characters.count) * (LiltLayout.characterSize + 4)))
                Spacer(minLength: 0)
                accentHint(snapshot).frame(minWidth: 120, maxWidth: 180).multilineTextAlignment(.trailing)
            }
            #endif
            VStack(alignment: .leading, spacing: LoomTokens.Spacing.s2) {
                characterKeys(snapshot)
                accentHint(snapshot)
            }
        }
    }
    private func accentHint(_ snapshot: SessionSnapshot) -> some View {
        Text("\(snapshot.strictAccents ? "Accents required." : "Accents optional.") Sentence punctuation optional.")
            .modifier(LoomTypeStyle(.footnote)).foregroundStyle(LoomTokens.textMuted)
            .fixedSize(horizontal: false, vertical: true)
            .help("Quotes and sentence dashes are optional. Keep apostrophes and hyphens inside words.")
    }
    @ViewBuilder private func characterKeys(_ snapshot: SessionSnapshot) -> some View {
            if !snapshot.characters.isEmpty {
                #if os(iOS)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: LoomTokens.Spacing.s1) {
                        ForEach(snapshot.characters, id: \.self) { character in
                            Button(character) { answerEditor.insert(character) }
                                .buttonStyle(LiltButtonStyle(kind: .character)).accessibilityLabel("Insert \(character)")
                        }
                    }
                }.frame(height: LiltLayout.characterSize)
                #else
                LazyVGrid(columns: [GridItem(.adaptive(minimum: LiltLayout.characterSize), spacing: 4)], alignment: .leading, spacing: 4) {
                    ForEach(snapshot.characters, id: \.self) { character in
                        Button(character) { answerEditor.insert(character) }
                            .buttonStyle(LiltButtonStyle(kind: .character)).accessibilityLabel("Insert \(character)")
                    }
                }.frame(maxWidth: snapshot.characters.count > 12 ? 400 : CGFloat(snapshot.characters.count) * (LiltLayout.characterSize + 4), alignment: .leading)
                #endif
            }
    }
    @ViewBuilder private func feedback(_ exercise: PracticeExercise, snapshot: SessionSnapshot) -> some View {
        if snapshot.missed {
            VStack(alignment: .leading, spacing: LoomTokens.Spacing.s2) {
                Label("The answer is \(exercise.answer).", systemImage: "arrow.uturn.backward")
                    .foregroundStyle(LoomTokens.warning)
                Text(snapshot.correctionTries > 1 ? "Not quite. Edit your answer and try again." : "Edit your answer and press Return to try again.")
                    .foregroundStyle(LoomTokens.textMuted)
                Text("Saved for another try. Correcting it won’t add correct-answer credit.")
                    .font(.caption2).foregroundStyle(LoomTokens.textMuted)
            }.modifier(LoomTypeStyle(.caption)).accessibilityElement(children: .combine)
        } else if snapshot.assisted {
            Label("Hint used. This review will return for another try.", systemImage: "info.circle")
                .modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
        }
    }
    private func secondaryAction(_ snapshot: SessionSnapshot) -> some View {
        Button {
            if snapshot.missed { model.perform("skip") } else { model.submit(reveal: true) }
        } label: {
            if snapshot.missed { Text("Skip for now") }
            else { Label("I don’t know", systemImage: "questionmark.circle") }
        }.buttonStyle(LiltButtonStyle(kind: .quiet))
    }
    private func submitButton(_ snapshot: SessionSnapshot) -> some View {
        Button { model.submit() } label: {
            HStack(spacing: LoomTokens.Spacing.s5) {
                Text(snapshot.missed ? "Check correction" : model.answer.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "Show answer" : "Check answer")
                Image(systemName: "return").opacity(0.7)
            }
        }.buttonStyle(LiltButtonStyle(kind: .primary)).accessibilityIdentifier("practice.submit")
    }
    @ViewBuilder private func prompt(_ exercise: PracticeExercise, snapshot: SessionSnapshot) -> some View {
        if let context = exercise.context, snapshot.mode == "cloze" {
            ClozePrompt(sentence: context.before + (snapshot.missed ? exercise.answer : "____") + context.after, translation: exercise.prompt)
        } else {
            PracticePrompt(source: exercise.prompt, scaffold: snapshot.missed ? exercise.answer : "", instruction: snapshot.mode == "word" ? "Translate the word." : "Translate the sentence.")
        }
    }
    private func resultStrip(_ result: LastResult) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: LoomTokens.Spacing.s2) {
            Image(systemName: "checkmark").foregroundStyle(LoomTokens.success)
            Text(result.message + ": ").foregroundStyle(LoomTokens.textMuted) + result.parts.reduce(Text("")) { text, part in
                text + Text(verbatim: part.char).foregroundColor(part.highlight ? LoomTokens.warning : LoomTokens.textPrimary).underline(part.highlight)
            }
            Spacer(minLength: 0)
        }.modifier(LoomTypeStyle(.caption)).liltCard(padding: LoomTokens.Spacing.s3).accessibilityElement(children: .combine)
    }
}
struct DailySummary: View {
    let snapshot: SessionSnapshot
    var compact = false
    var editGoal: () -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: LoomTokens.Spacing.s4) {
            HStack {
                Text("Today").modifier(LoomTypeStyle(.headline))
                Spacer()
                Button("Edit goal", action: editGoal).buttonStyle(.plain).modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
            }
            if compact {
                HStack(spacing: LoomTokens.Spacing.s6) {
                    goal
                    Spacer(minLength: 0)
                    Metric(value: String(snapshot.due), label: "Due for review")
                }
            } else { goal }
            LiltProgressBar(value: Double(snapshot.dailyRecalls) / Double(snapshot.goal))
            Text(snapshot.dailyRecalls >= snapshot.goal ? "Daily goal complete." : "\(snapshot.goal - snapshot.dailyRecalls) more to reach your daily goal.")
                .font(.caption2).foregroundStyle(LoomTokens.textMuted)
            if !compact {
                LiltDivider()
                HStack(alignment: .top, spacing: LoomTokens.Spacing.s4) {
                    Metric(value: String(snapshot.due), label: "Due reviews").frame(maxWidth: .infinity, alignment: .leading)
                    Metric(value: String(snapshot.learned), label: "Recalled").frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }.liltCard(padding: LoomTokens.Spacing.s5)
    }
    private var goal: some View {
        HStack(alignment: .firstTextBaseline, spacing: LoomTokens.Spacing.s2) {
            Text(String(snapshot.dailyRecalls)).modifier(LoomTypeStyle(.display)).monospacedDigit()
            Text("/ \(snapshot.goal) recalls").modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
        }
    }
}
func parseDate(_ value: String) -> Date? {
    let formatter = ISO8601DateFormatter(); formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter.date(from: value) ?? ISO8601DateFormatter().date(from: value)
}
