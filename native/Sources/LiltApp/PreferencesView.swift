import SwiftUI
import UniformTypeIdentifiers

struct PreferencesView: View {
    @ObservedObject var model: LiltModel
    @State private var importing = false
    @State private var exporting = false
    @State private var importCourse = false
    @State private var pendingBackup: String?
    @State private var confirmRestore = false
    @State private var notice: String?

    var body: some View {
        ScrollView {
            if let snapshot = model.snapshot {
                VStack(alignment: .leading, spacing: LoomTokens.Spacing.s6) {
                    LiltPageHeading(title: "Preferences & data", subtitle: "Adjust your practice and manage your courses and progress.")
                    VStack(alignment: .leading, spacing: LoomTokens.Spacing.s4) {
                        Text("Daily goal").modifier(LoomTypeStyle(.headline))
                        Text("Count answers recalled without revealing or hearing them.").modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted)
                        HStack(spacing: LoomTokens.Spacing.s3) {
                            ForEach([5, 10, 20], id: \.self) { goal in
                                Button { model.perform("goal", values: ["goal": goal]) } label: {
                                    VStack(spacing: LoomTokens.Spacing.s1) {
                                        Text(String(goal)).modifier(LoomTypeStyle(.title))
                                        Text("recalls / day").modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.textMuted)
                                    }.frame(maxWidth: .infinity).padding(.vertical, LoomTokens.Spacing.s3)
                                        .foregroundStyle(snapshot.goal == goal ? LoomTokens.accent : LoomTokens.textPrimary)
                                        .background(snapshot.goal == goal ? LoomTokens.accentSoft : LoomTokens.surface, in: RoundedRectangle(cornerRadius: LoomTokens.Radius.md))
                                        .overlay(RoundedRectangle(cornerRadius: LoomTokens.Radius.md).strokeBorder(snapshot.goal == goal ? LoomTokens.accent : LoomTokens.separator))
                                }.buttonStyle(.plain).accessibilityAddTraits(snapshot.goal == goal ? .isSelected : [])
                            }
                        }.frame(maxWidth: 400)
                    }.liltCard()
                    VStack(alignment: .leading, spacing: LoomTokens.Spacing.s4) {
                        Text("Accent handling").modifier(LoomTypeStyle(.headline))
                        Text("Missing accents are accepted by default. Corrected letters appear in orange. Distinct letters such as ñ, ї, and й remain distinct.").modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted)
                        Toggle("Require exact accents", isOn: Binding(get: { model.snapshot?.strictAccents ?? false }, set: { model.perform("accents", values: ["enabled": $0]) }))
                            .toggleStyle(.switch).modifier(LoomTypeStyle(.callout))
                    }.liltCard()
                    VStack(alignment: .leading, spacing: LoomTokens.Spacing.s4) {
                        Text("Language courses").modifier(LoomTypeStyle(.headline))
                        Text("Learn Spanish from English, Ukrainian from Russian, or Georgian from English. Import a course pack to add another language pair.").modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted)
                        CourseMenu(model: model).frame(maxWidth: 360)
                        Button("Import course pack", systemImage: "square.and.arrow.down") { importCourse = true; importing = true }.buttonStyle(LiltButtonStyle(kind: .primary))
                    }.liltCard()
                    VStack(alignment: .leading, spacing: LoomTokens.Spacing.s4) {
                        Text("Progress backups").modifier(LoomTypeStyle(.headline))
                        Text("Progress is saved on this device. JSON backups work with the web version and let you move between devices.").modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted)
                        ViewThatFits(in: .horizontal) {
                            HStack(spacing: LoomTokens.Spacing.s3) { backupButtons }
                            VStack(alignment: .leading, spacing: LoomTokens.Spacing.s3) { backupButtons }
                        }
                        if let notice { Label(notice, systemImage: "checkmark.circle").modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.success) }
                        if let warning = model.storageWarning { Text(warning).modifier(LoomTypeStyle(.caption)).foregroundStyle(LoomTokens.warning) }
                    }.liltCard()
                    VStack(alignment: .leading, spacing: LoomTokens.Spacing.s3) {
                        Text("About Lilt").modifier(LoomTypeStyle(.headline))
                        Text("Open-source language learning. Practice at your own pace, with reviews scheduled around your recall.").modifier(LoomTypeStyle(.callout)).foregroundStyle(LoomTokens.textMuted)
                        Text(snapshot.course.attribution).font(.caption2).foregroundStyle(LoomTokens.textMuted).textSelection(.enabled)
                        Text("Speech uses voices installed on your device. No account or connection is needed for practice.").font(.caption2).foregroundStyle(LoomTokens.textMuted)
                    }.liltCard()
                }.liltPage()
            }
        }.background(LoomTokens.surfaceRaised).foregroundStyle(LoomTokens.textPrimary)
        .onAppear { model.preferencesPresented = true }
        .onDisappear { model.preferencesPresented = false }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            do {
                let text = try model.readImport(result.get())
                if importCourse { model.perform("importCourse", values: ["value": text]); if model.issue == nil { notice = "Course imported." } }
                else { pendingBackup = text; confirmRestore = true }
            } catch { model.issue = error.localizedDescription }
        }
        .fileExporter(isPresented: $exporting, document: model.backup, contentType: .json, defaultFilename: "lilt-progress") { result in
            switch result {
            case .success: notice = "Progress exported."
            case .failure(let error): model.issue = error.localizedDescription
            }
        }
        .confirmationDialog("Replace this device’s progress?", isPresented: $confirmRestore, titleVisibility: .visible) {
            Button("Restore backup", role: .destructive) {
                if let pendingBackup { model.perform("restore", values: ["value": pendingBackup]); if model.issue == nil { notice = "Progress restored." } }
                pendingBackup = nil
            }
            Button("Cancel", role: .cancel) { pendingBackup = nil }
        } message: { Text("Export your current progress first if you want to keep it. This also restores the backup’s courses and preferences.") }
        .alert("Lilt", isPresented: Binding(get: { model.issue != nil }, set: { if !$0 { model.issue = nil } })) {
            Button("OK", role: .cancel) { model.issue = nil }
        } message: { Text(model.issue ?? "") }
    }
    @ViewBuilder private var backupButtons: some View {
        Button("Export progress", systemImage: "square.and.arrow.up") { exporting = true }.buttonStyle(LiltButtonStyle())
        Button("Restore backup", systemImage: "square.and.arrow.down") { importCourse = false; importing = true }.buttonStyle(LiltButtonStyle())
    }

}
