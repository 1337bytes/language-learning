import SwiftUI
import AVFoundation
import UniformTypeIdentifiers
import LiltCore

@MainActor
final class LiltModel: ObservableObject {
    @Published private(set) var snapshot: SessionSnapshot?
    @Published var answer = ""
    @Published var issue: String?
    @Published var storageWarning: String?
    @Published var focusRevision = 0
    @Published var coverageResult: CoverageResult?
    @Published var preferencesPresented = false
    private var engine: LearningEngine?
    private var file: ProgressFile?
    private var canSave = true
    private var latestJSON = ""
    private let speaker = AVSpeechSynthesizer()
    let demo: Bool

    init(demo: Bool = false) {
        self.demo = demo
        do {
            engine = try LearningEngine()
            if !demo {
                let directory = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
                file = ProgressFile(url: directory.appendingPathComponent("Lilt/progress.json"))
            }
            var response = try engine!.send("refresh")
            do {
                if let saved = try file?.load() { response = try engine!.send("restore", values: ["value": saved]) }
            } catch {
                canSave = false
                storageWarning = "Saved progress could not be loaded and has been left untouched. Export new practice or restore a valid backup. \(error.localizedDescription)"
            }
            snapshot = response.snapshot
            latestJSON = response.storeJSON
        } catch { issue = error.localizedDescription }
    }

    func perform(_ action: String, values: [String: Any] = [:]) {
        do {
            guard let engine else { throw LiltError.message("The learning engine is unavailable. Close and reopen the app.") }
            let response = try engine.send(action, values: values)
            let changedQuestion = snapshot?.active?.key != response.snapshot.active?.key
            let changedContext = snapshot?.course.id != response.snapshot.course.id || snapshot?.mode != response.snapshot.mode
            snapshot = response.snapshot
            if changedQuestion || changedContext || ["restore", "practice", "skip"].contains(action) { answer = "" }
            if changedContext { coverageResult = nil; speaker.stopSpeaking(at: .immediate) }
            if action == "restore" { canSave = true; storageWarning = nil }
            if latestJSON != response.storeJSON || action == "restore" {
                latestJSON = response.storeJSON
                if canSave {
                    do { try file?.save(latestJSON); storageWarning = nil }
                    catch { storageWarning = "Progress could not be saved. Export a backup before closing the app. \(error.localizedDescription)" }
                }
            }
            if action != "refresh" { focusRevision += 1 }
        } catch { issue = error.localizedDescription }
    }
    func submit(reveal: Bool = false) { perform("submit", values: ["answer": answer, "reveal": reveal]) }
    func refresh() { perform("refresh") }
    func listen() {
        guard let snapshot, let exercise = snapshot.active else { return }
        let utterance = AVSpeechUtterance(string: exercise.answer)
        guard let voice = AVSpeechSynthesisVoice(language: snapshot.course.target.code) else {
            issue = "No \(snapshot.course.target.name) voice is installed. Add one in your device’s accessibility speech settings."
            return
        }
        if !snapshot.missed { perform("hint") }
        utterance.voice = voice
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.85
        speaker.stopSpeaking(at: .immediate)
        speaker.speak(utterance)
    }
    func measureCoverage(_ text: String) {
        do { coverageResult = try engine?.coverage(text) } catch { issue = error.localizedDescription }
    }
    func readImport(_ url: URL) throws -> String {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
        guard size <= 10 * 1024 * 1024 else { throw LiltError.message("Choose a JSON file smaller than 10 MB.") }
        return try String(contentsOf: url, encoding: .utf8)
    }
    var backup: JSONDocument { JSONDocument(text: latestJSON) }
}

struct JSONDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var text: String
    init(text: String) { self.text = text }
    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents, let text = String(data: data, encoding: .utf8) else { throw CocoaError(.fileReadCorruptFile) }
        self.text = text
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: Data(text.utf8)) }
}
