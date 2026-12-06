import Foundation
import JavaScriptCore

public struct Language: Decodable, Equatable {
    public let code: String
    public let name: String
    public let direction: String?
}
public struct CourseSummary: Decodable, Identifiable {
    public let id: String
    public let source: Language
    public let target: Language
    public var label: String { "\(target.name) from \(source.name)" }
}
public struct Course: Decodable {
    public let id: String
    public let source: Language
    public let target: Language
    public let attribution: String
}
public struct PracticeExercise: Decodable, Identifiable {
    public let key: String
    public let mode: String
    public let answer: String
    public let prompt: String
    public let context: Context?
    public let entry: Entry
    public var id: String { key }
    public struct Context: Decodable { public let before: String; public let after: String }
    public struct Entry: Decodable {
        public let sentence: String
        public let translation: String
        public let note: String
        public let attribution: String?
    }
}
public struct FeedbackPart: Decodable { public let char: String; public let highlight: Bool }
public struct LastResult: Decodable {
    public let message: String
    public let answer: String
    public let parts: [FeedbackPart]
}
public struct VocabularyItem: Decodable, Identifiable {
    public let key: String
    public let answer: String
    public let display: String
    public let prompt: String
    public let sentence: String
    public let note: String
    public let state: String
    public var id: String { key }
}
public struct HistoryItem: Decodable {
    public let at: String
    public let answer: String
    public let result: String
}
public struct SessionSnapshot: Decodable {
    public let course: Course
    public let courses: [CourseSummary]
    public let mode: String
    public let goal: Int
    public let strictAccents: Bool
    public let active: PracticeExercise?
    public let missed: Bool
    public let assisted: Bool
    public let correctionTries: Int
    public let lastResult: LastResult?
    public let characters: [String]
    public let nextReview: String?
    public let dailyRecalls: Int
    public let dailyAttempts: Int
    public let due: Int
    public let learned: Int
    public let vocabulary: [VocabularyItem]
    public let history: [HistoryItem]
}
public struct EngineResponse: Decodable {
    public let snapshot: SessionSnapshot
    public let storeJSON: String
}
public struct CoverageResult: Decodable {
    public let total: Int
    public let matched: Int
    public let percent: Int
}
public enum LiltError: LocalizedError {
    case message(String)
    public var errorDescription: String? { if case let .message(text) = self { return text }; return nil }
}

/// Thread-confined JavaScriptCore adapter. It executes bundled local code only;
/// there is no web view, network loader, or duplicated scheduler implementation.
public final class LearningEngine {
    private let context: JSContext
    private let module: JSValue
    public init() throws {
        guard let context = JSContext(), let url = Bundle.module.url(forResource: "engine", withExtension: "js") else {
            throw LiltError.message("The bundled learning engine is missing. Rebuild the app with npm run native:generate.")
        }
        self.context = context
        let source = try String(contentsOf: url, encoding: .utf8)
        context.evaluateScript(source, withSourceURL: url)
        if let exception = context.exception { throw LiltError.message(exception.toString() ?? "Unable to load the learning engine.") }
        guard let module = context.objectForKeyedSubscript("LiltEngine"), !module.isUndefined else { throw LiltError.message("Learning engine did not initialize.") }
        self.module = module
    }
    private func call(_ request: [String: Any]) throws -> Data {
        let data = try JSONSerialization.data(withJSONObject: request, options: [.sortedKeys])
        guard let input = String(data: data, encoding: .utf8) else { throw LiltError.message("Unable to encode this action.") }
        context.exception = nil
        let result = module.invokeMethod("dispatch", withArguments: [input])
        if let exception = context.exception { throw LiltError.message(exception.toString() ?? "Unable to complete this action.") }
        guard let output = result?.toString()?.data(using: .utf8) else { throw LiltError.message("The learning engine returned no result.") }
        if let object = try JSONSerialization.jsonObject(with: output) as? [String: Any], let message = object["error"] as? String { throw LiltError.message(message) }
        return output
    }
    public func send(_ action: String, values: [String: Any] = [:]) throws -> EngineResponse {
        var request = values
        request["action"] = action
        return try JSONDecoder().decode(EngineResponse.self, from: call(request))
    }
    public func coverage(_ text: String) throws -> CoverageResult {
        struct Response: Decodable { let coverage: CoverageResult }
        return try JSONDecoder().decode(Response.self, from: call(["action": "coverage", "value": text])).coverage
    }
}

public struct ProgressFile {
    public let url: URL
    public init(url: URL) { self.url = url }
    public func load() throws -> String? {
        guard FileManager.default.fileExists(atPath: url.path) else { return nil }
        return try String(contentsOf: url, encoding: .utf8)
    }
    public func save(_ json: String) throws {
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(json.utf8).write(to: url, options: .atomic)
    }
}
