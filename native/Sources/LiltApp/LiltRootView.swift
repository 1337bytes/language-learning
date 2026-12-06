import SwiftUI
import Combine

enum Destination: String, CaseIterable, Identifiable {
    case practice = "Practice", vocabulary = "Vocabulary", progress = "Progress", preferences = "Preferences & data"
    static let navigation: [Self] = [.practice, .vocabulary, .progress]
    var id: Self { self }
    var symbol: String {
        switch self {
        case .practice: return "book"
        case .vocabulary: return "globe"
        case .progress: return "chart.bar"
        case .preferences: return "slider.horizontal.3"
        }
    }
}
struct LiltRootView: View {
    @ObservedObject var model: LiltModel
    @State private var destination = Destination.practice
    @State private var showPreferences = false
    @State private var showMethod = false
    @Environment(\.scenePhase) private var scenePhase
    private let refreshTimer = Timer.publish(every: 30, on: .main, in: .common).autoconnect()

    var body: some View {
        Group {
            #if os(macOS)
            HStack(spacing: 0) {
                sidebar.frame(width: 224)
                Rectangle().fill(LoomTokens.separator).frame(width: 1)
                VStack(spacing: 0) {
                    topbar
                    detail(destination)
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            #else
            TabView(selection: $destination) {
                ForEach(Destination.navigation) { item in
                    NavigationStack {
                        detail(item)
                            .navigationTitle(model.snapshot?.course.target.name ?? "Lilt")
                            .navigationBarTitleDisplayMode(.inline)
                            .toolbarBackground(LoomTokens.surfaceRaised, for: .navigationBar)
                            .toolbar {
                                ToolbarItem(placement: .topBarLeading) { CourseMenu(model: model, compact: true) }
                                ToolbarItem(placement: .topBarTrailing) {
                                    Button("Preferences", systemImage: "slider.horizontal.3") { showPreferences = true }
                                }
                            }
                    }
                    .tabItem { Label(item.rawValue, systemImage: item.symbol) }.tag(item)
                }
            }.toolbarBackground(LoomTokens.surface, for: .tabBar)
            #endif
        }
        .background(LoomTokens.surfaceRaised)
        .foregroundStyle(LoomTokens.textPrimary)
        .sheet(isPresented: $showPreferences) {
            NavigationStack {
                PreferencesView(model: model)
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { showPreferences = false } } }
            }.preferredColorScheme(.dark)
        }
        .sheet(isPresented: $showMethod) { MethodView().preferredColorScheme(.dark) }
        .alert("Lilt", isPresented: Binding(get: { model.issue != nil && !model.preferencesPresented }, set: { if !$0 { model.issue = nil } })) {
            Button("OK", role: .cancel) { model.issue = nil }
        } message: { Text(model.issue ?? "") }
        .onReceive(refreshTimer) { _ in model.refresh() }
        .onChange(of: scenePhase) { _, phase in if phase == .active { model.refresh() } }
    }
    #if os(macOS)
    private var sidebar: some View {
        VStack(alignment: .leading, spacing: LoomTokens.Spacing.s6) {
            HStack(spacing: LoomTokens.Spacing.s3) {
                Image(systemName: "book").font(.system(size: 18, weight: .medium)).foregroundStyle(LoomTokens.onAccent)
                    .frame(width: 32, height: 32).background(LoomTokens.accent, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
                Text("Lilt").font(.system(size: 22, weight: .semibold))
            }.padding(.horizontal, LoomTokens.Spacing.s3).padding(.top, LoomTokens.Spacing.s4)
            CourseMenu(model: model)
            VStack(spacing: LoomTokens.Spacing.s1) {
                ForEach(Destination.navigation) { item in navigationButton(item) }
            }
            Spacer()
            VStack(alignment: .leading, spacing: LoomTokens.Spacing.s4) {
                navigationButton(.preferences)
                Text("Open-source language learning").font(.caption2).foregroundStyle(LoomTokens.textMuted).padding(.horizontal, LoomTokens.Spacing.s3)
            }
        }.padding(LoomTokens.Spacing.s4).frame(maxHeight: .infinity).background(LoomTokens.surface)
    }
    private func navigationButton(_ item: Destination) -> some View {
        Button { destination = item } label: {
            HStack(spacing: LoomTokens.Spacing.s3) {
                Image(systemName: item.symbol).font(.system(size: 16)).frame(width: 18)
                Text(item.rawValue).modifier(LoomTypeStyle(.label))
                Spacer(minLength: 0)
                if item == .practice, let due = model.snapshot?.due, due > 0 { Text(String(due)).font(.caption2).monospacedDigit() }
            }.padding(.horizontal, LoomTokens.Spacing.s3).frame(height: 40)
                .foregroundStyle(destination == item ? LoomTokens.accent : LoomTokens.textMuted)
                .background(destination == item ? LoomTokens.accentSoft : .clear, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
                .contentShape(Rectangle())
        }.buttonStyle(LiltRowStyle(selected: destination == item))
            .clipShape(RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
            .accessibilityAddTraits(destination == item ? .isSelected : [])
    }
    private var topbar: some View {
        HStack(spacing: LoomTokens.Spacing.s3) {
            Text(model.snapshot?.course.source.name ?? "").foregroundStyle(LoomTokens.textMuted)
            Image(systemName: "arrow.right").font(.caption2).foregroundStyle(LoomTokens.textMuted)
            Text(model.snapshot?.course.target.name ?? "")
            Spacer()
            Button { showMethod = true } label: { Label("How it works", systemImage: "questionmark.circle") }
                .buttonStyle(LiltButtonStyle(kind: .quiet))
        }.modifier(LoomTypeStyle(.caption)).frame(height: 56).padding(.horizontal, LiltLayout.pageInset)
            .overlay(alignment: .bottom) { LiltDivider().padding(.horizontal, LiltLayout.pageInset) }
    }
    #endif
    @ViewBuilder private func detail(_ destination: Destination) -> some View {
        VStack(spacing: 0) {
            if let warning = model.storageWarning {
                Label(warning, systemImage: "exclamationmark.triangle").modifier(LoomTypeStyle(.caption))
                    .foregroundStyle(LoomTokens.warning).padding(12).frame(maxWidth: .infinity).background(LoomTokens.warningSoft)
            }
            if model.demo { Text("Preview · progress is not saved").font(.caption2).foregroundStyle(LoomTokens.textMuted).padding(.top, 4) }
            if model.snapshot == nil {
                ContentUnavailableView("Unable to load practice", systemImage: "exclamationmark.triangle", description: Text(model.issue ?? "Close and reopen Lilt to try again."))
            } else {
                switch destination {
                case .practice: PracticeView(model: model) { openPreferences() }
                case .vocabulary: VocabularyView(model: model) { key in model.perform("practice", values: ["value": key]); self.destination = .practice }
                case .progress: LearningProgressView(model: model)
                case .preferences: PreferencesView(model: model)
                }
            }
        }.frame(maxWidth: .infinity, maxHeight: .infinity).background(LoomTokens.surfaceRaised)
    }
    private func openPreferences() {
        #if os(macOS)
        destination = .preferences
        #else
        showPreferences = true
        #endif
    }
}
struct CourseMenu: View {
    @ObservedObject var model: LiltModel
    var compact = false
    var body: some View {
        Group {
            if compact {
                menu
            } else {
                VStack(alignment: .leading, spacing: LoomTokens.Spacing.s1) {
                    Text("Course").font(.caption2).foregroundStyle(LoomTokens.textMuted)
                    menu
                }.padding(LoomTokens.Spacing.s3).frame(maxWidth: .infinity, alignment: .leading)
                    .background(LoomTokens.surface, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
                    .overlay(RoundedRectangle(cornerRadius: LoomTokens.Radius.md).strokeBorder(LoomTokens.separator))
            }
        }
    }
    private var menu: some View {
        Menu {
            ForEach(model.snapshot?.courses ?? []) { course in
                Button { model.perform("course", values: ["value": course.id]) } label: {
                    if course.id == model.snapshot?.course.id { Label(course.label, systemImage: "checkmark") }
                    else { Text(course.label) }
                }
            }
        } label: {
            if compact { Image(systemName: "globe") }
            else { Text("\(model.snapshot?.course.target.name ?? "") from \(model.snapshot?.course.source.name ?? "")").modifier(LoomTypeStyle(.caption)).lineLimit(1) }
        }
        .foregroundStyle(LoomTokens.textPrimary)
        #if os(macOS)
        .menuStyle(.borderlessButton)
        #endif
        .accessibilityLabel("Course: \(model.snapshot?.course.target.name ?? "") from \(model.snapshot?.course.source.name ?? "")")
    }
}
struct ModePicker: View {
    @ObservedObject var model: LiltModel
    var body: some View {
        HStack(spacing: 2) {
            ForEach([("word", "Words"), ("cloze", "Missing word"), ("sentence", "Sentences")], id: \.0) { mode, label in
                Button { model.perform("mode", values: ["value": mode]) } label: {
                    Text(label).modifier(LoomTypeStyle(.caption)).lineLimit(1)
                        .padding(.horizontal, LoomTokens.Spacing.s3).frame(maxWidth: .infinity, minHeight: LiltLayout.segmentHeight)
                        .foregroundStyle(model.snapshot?.mode == mode ? LoomTokens.textPrimary : LoomTokens.textMuted)
                        .background(model.snapshot?.mode == mode ? LoomTokens.surface : .clear, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.sm))
                        .overlay(RoundedRectangle(cornerRadius: LoomTokens.Radius.sm).strokeBorder(model.snapshot?.mode == mode ? LoomTokens.separator : .clear))
                }.buttonStyle(.plain).accessibilityAddTraits(model.snapshot?.mode == mode ? .isSelected : [])
            }
        }.padding(3).background(LoomTokens.surfaceRaised, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
            .overlay(RoundedRectangle(cornerRadius: LoomTokens.Radius.md).strokeBorder(LoomTokens.separator))
            .accessibilityElement(children: .contain).accessibilityLabel("Practice type")
    }
}
struct MethodView: View {
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        VStack(alignment: .leading, spacing: LoomTokens.Spacing.s6) {
            LiltPageHeading(title: "How practice works", subtitle: "Type your answer. Press Return. Keep going.")
            Text("Correct answers advance immediately. Orange accent corrections stay above the next question.")
            Text("If you miss an answer, edit it and press Return to check your correction, or skip for now. Your original review stays saved.")
            Text("Audio and “I don’t know” count as hints. Assisted answers return for another try.")
            Button("Back to practice") { dismiss() }.buttonStyle(LiltButtonStyle(kind: .primary))
        }.modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted).padding(32)
            .frame(idealWidth: 480).background(LoomTokens.surface)
    }
}
