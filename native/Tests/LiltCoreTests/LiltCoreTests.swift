import XCTest
@testable import LiltCore

final class LiltCoreTests: XCTestCase {
    func testJavaScriptCoreLoadsAllCoursesAndModes() throws {
        let engine = try LearningEngine()
        let initial = try engine.send("refresh")
        XCTAssertEqual(initial.snapshot.courses.count, 3)
        XCTAssertEqual(initial.snapshot.mode, "cloze")
        for course in initial.snapshot.courses {
            _ = try engine.send("course", values: ["value": course.id])
            for mode in ["word", "cloze", "sentence"] {
                let result = try engine.send("mode", values: ["value": mode])
                XCTAssertNotNil(result.snapshot.active)
                XCTAssertGreaterThanOrEqual(result.snapshot.vocabulary.count, mode == "word" ? 1000 : 500)
                XCTAssertFalse(result.snapshot.active!.answer.isEmpty)
            }
        }
    }
    func testSpanishCommonFormsAreBundledAndPracticeable() throws {
        let engine = try LearningEngine()
        let words = try engine.send("mode", values: ["value": "word"]).snapshot.vocabulary
        XCTAssertEqual(words.first { $0.answer == "son" }?.prompt, "they are (from ser); tone / sound (noun)")
        XCTAssertEqual(words.first { $0.answer == "café" }?.prompt, "coffee; brown (color)")
        XCTAssertEqual(words.first { $0.answer == "van" }?.prompt, "they / you (plural) go; van (vehicle)")
        XCTAssertEqual(words.first { $0.answer == "dije" }?.prompt, "I said; adornment / locket (noun)")
        for form in ["su", "está", "esta", "tiene", "ha", "fue", "años", "voy", "vas", "dice", "dijo", "podemos", "pueden", "hizo", "hice", "haciendo"] {
            let matches = words.filter { $0.answer == form }
            XCTAssertEqual(matches.count, 1)
            let item = try XCTUnwrap(matches.first)
            let selected = try engine.send("practice", values: ["value": item.key])
            XCTAssertEqual(selected.snapshot.active?.answer, form)
        }
    }
    func testUkrainianDeterminersAreBundledAndDistinct() throws {
        let engine = try LearningEngine()
        _ = try engine.send("course", values: ["value": "ru-uk-foundations"])
        let words = try engine.send("mode", values: ["value": "word"]).snapshot.vocabulary
        let item = try XCTUnwrap(words.first { $0.answer == "все" })
        XCTAssertEqual(item.prompt, "всё (средний род)")
        XCTAssertEqual(words.first { $0.answer == "всі" }?.prompt, "все (множественное число)")
        for form in ["ця", "цього", "цю", "ті", "які", "якими"] {
            XCTAssertEqual(words.filter { $0.answer == form }.count, 1)
        }
        _ = try engine.send("practice", values: ["value": item.key])
        let failed = try engine.send("submit", values: ["answer": "всі"])
        XCTAssertTrue(failed.snapshot.missed)
        let corrected = try engine.send("submit", values: ["answer": "все"])
        XCTAssertEqual(corrected.storeJSON, failed.storeJSON)
        XCTAssertEqual(corrected.snapshot.dailyRecalls, 0)
        XCTAssertEqual(corrected.snapshot.dailyAttempts, 1)
    }
    func testGeorgianVerbFormsAreBundledAndRemainDistinct() throws {
        let engine = try LearningEngine()
        _ = try engine.send("course", values: ["value": "en-ka-foundations"])
        let words = try engine.send("mode", values: ["value": "word"]).snapshot.vocabulary
        XCTAssertEqual(words.first { $0.answer == "ვარ" }?.key, "en-ka-foundations:word:ka-35")
        for form in ["ვართ", "არიან", "იყო", "იქნება", "გვაქვს", "აქვთ", "გვინდა", "მინდოდა"] {
            XCTAssertEqual(words.filter { $0.answer == form }.count, 1)
        }
        let singular = try XCTUnwrap(words.first { $0.answer == "გაქვს" })
        let plural = try XCTUnwrap(words.first { $0.answer == "გაქვთ" })
        XCTAssertNotEqual(singular.prompt, plural.prompt)
        _ = try engine.send("practice", values: ["value": singular.key])
        let failed = try engine.send("submit", values: ["answer": plural.answer])
        XCTAssertTrue(failed.snapshot.missed)
        let corrected = try engine.send("submit", values: ["answer": singular.answer])
        XCTAssertEqual(corrected.storeJSON, failed.storeJSON)
        XCTAssertEqual(corrected.snapshot.dailyRecalls, 0)
    }
    func testUkrainianFunctionWordsAreBundledWithoutVariantCredit() throws {
        let engine = try LearningEngine()
        _ = try engine.send("course", values: ["value": "ru-uk-foundations"])
        let words = try engine.send("mode", values: ["value": "word"]).snapshot.vocabulary
        for form in ["у", "по", "ж", "же", "просто", "через", "б", "би", "при", "зі", "щодо", "лише", "саме", "поки", "над", "перед"] {
            XCTAssertEqual(words.filter { $0.answer == form }.count, 1)
        }
        let short = try XCTUnwrap(words.first { $0.answer == "б" })
        let full = try XCTUnwrap(words.first { $0.answer == "би" })
        XCTAssertNotEqual(short.prompt, full.prompt)
        _ = try engine.send("practice", values: ["value": short.key])
        let failed = try engine.send("submit", values: ["answer": full.answer])
        XCTAssertTrue(failed.snapshot.missed)
        let corrected = try engine.send("submit", values: ["answer": short.answer])
        XCTAssertEqual(corrected.storeJSON, failed.storeJSON)
        XCTAssertEqual(corrected.snapshot.dailyRecalls, 0)
        XCTAssertEqual(corrected.snapshot.dailyAttempts, 1)
    }
    func testRetiredSentenceRestoresHistoryWithoutReturningToPractice() throws {
        let engine = try LearningEngine()
        _ = try engine.send("course", values: ["value": "ru-uk-foundations"])
        let words = try engine.send("mode", values: ["value": "sentence"]).snapshot.vocabulary
        let replacement = try XCTUnwrap(words.first { $0.key.hasSuffix(":uk-tatoeba-10138042") })
        let retiredKey = "ru-uk-foundations:sentence:uk-tatoeba-10138041"
        _ = try engine.send("practice", values: ["value": replacement.key])
        let reviewed = try engine.send("submit", values: ["answer": replacement.answer])
        let oldBackup = reviewed.storeJSON.replacingOccurrences(of: replacement.key, with: retiredKey)
        let restored = try engine.send("restore", values: ["value": oldBackup])
        XCTAssertFalse(restored.snapshot.vocabulary.contains { $0.key == retiredKey })
        XCTAssertEqual(restored.snapshot.learned, 0)
        XCTAssertEqual(restored.snapshot.due, 0)
        XCTAssertEqual(restored.snapshot.dailyRecalls, 1)
        XCTAssertEqual(restored.snapshot.history.first?.answer, "В якому міста воні живе?")
        XCTAssertEqual(restored.snapshot.history.first?.result, "Correct · Retired")
        XCTAssertThrowsError(try engine.send("practice", values: ["value": retiredKey]))
        XCTAssertEqual(try engine.send("refresh").storeJSON, restored.storeJSON)
    }
    func testReturnAdvancesAndPersistsExactlyOneReview() throws {
        let engine = try LearningEngine()
        let first = try XCTUnwrap(engine.send("refresh").snapshot.active)
        let result = try engine.send("submit", values: ["answer": first.answer])
        XCTAssertNotEqual(first.key, result.snapshot.active?.key)
        XCTAssertEqual(result.snapshot.dailyRecalls, 1)
        XCTAssertEqual(result.snapshot.dailyAttempts, 1)
        let store = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(result.storeJSON.utf8)) as? [String: Any])
        XCTAssertEqual((store["events"] as? [Any])?.count, 1)
        let restarted = try LearningEngine()
        let restored = try restarted.send("restore", values: ["value": result.storeJSON])
        XCTAssertEqual(restored.snapshot.dailyRecalls, 1)
        let restoredStore = try JSONSerialization.jsonObject(with: Data(restored.storeJSON.utf8)) as? NSDictionary
        XCTAssertEqual(restoredStore, store as NSDictionary)
    }
    func testMistakeAndCorrectionsPreserveOriginalFSRSSchedule() throws {
        let engine = try LearningEngine()
        let first = try XCTUnwrap(engine.send("refresh").snapshot.active)
        let failed = try engine.send("submit", values: ["answer": "incorrect"])
        XCTAssertTrue(failed.snapshot.missed)
        let retry = try engine.send("submit", values: ["answer": "still incorrect"])
        XCTAssertEqual(retry.storeJSON, failed.storeJSON)
        XCTAssertEqual(retry.snapshot.correctionTries, 2)
        let corrected = try engine.send("submit", values: ["answer": first.answer])
        XCTAssertEqual(corrected.storeJSON, failed.storeJSON)
        XCTAssertFalse(corrected.snapshot.missed)
        XCTAssertEqual(corrected.snapshot.dailyRecalls, 0)
        XCTAssertEqual(corrected.snapshot.dailyAttempts, 1)
        XCTAssertNotEqual(corrected.snapshot.active?.key, first.key)
    }
    func testAccentToleranceHighlightAndStrictMode() throws {
        let engine = try LearningEngine()
        let initial = try engine.send("refresh")
        let item = try XCTUnwrap(initial.snapshot.vocabulary.first { $0.answer.lowercased() == "sí" })
        _ = try engine.send("practice", values: ["value": item.key])
        let accepted = try engine.send("submit", values: ["answer": "si"])
        XCTAssertFalse(accepted.snapshot.missed)
        XCTAssertEqual(accepted.snapshot.lastResult?.parts.filter(\.highlight).map(\.char), ["í"])
        _ = try engine.send("practice", values: ["value": item.key])
        _ = try engine.send("accents", values: ["enabled": true])
        let strict = try engine.send("submit", values: ["answer": "si"])
        XCTAssertTrue(strict.snapshot.missed)
    }
    func testHintAndRevealDoNotEarnCredit() throws {
        let engine = try LearningEngine()
        let first = try XCTUnwrap(engine.send("refresh").snapshot.active)
        _ = try engine.send("hint")
        let hinted = try engine.send("submit", values: ["answer": first.answer])
        XCTAssertEqual(hinted.snapshot.dailyRecalls, 0)
        XCTAssertEqual(hinted.snapshot.dailyAttempts, 1)
        let revealed = try engine.send("submit", values: ["answer": ""])
        XCTAssertTrue(revealed.snapshot.missed)
        let skipped = try engine.send("skip")
        XCTAssertEqual(skipped.storeJSON, revealed.storeJSON)
        XCTAssertFalse(skipped.snapshot.missed)
    }
    func testSentenceQuotesAreOptionalInBundledEngine() throws {
        let engine = try LearningEngine()
        _ = try engine.send("course", values: ["value": "ru-uk-foundations"])
        let sentences = try engine.send("mode", values: ["value": "sentence"])
        let quoted = try XCTUnwrap(sentences.snapshot.vocabulary.first { $0.answer == "Як сказати \"блог\" латинською мовою?" })
        _ = try engine.send("practice", values: ["value": quoted.key])
        let accepted = try engine.send("submit", values: ["answer": "Як сказати блог латинською мовою"])
        XCTAssertFalse(accepted.snapshot.missed)
        XCTAssertNotEqual(accepted.snapshot.active?.key, quoted.key)
        XCTAssertEqual(accepted.snapshot.dailyRecalls, 1)
        XCTAssertEqual(accepted.snapshot.dailyAttempts, 1)
    }
    func testInvalidRestoreLeavesSessionUntouched() throws {
        let engine = try LearningEngine()
        let prior = try engine.send("refresh")
        XCTAssertThrowsError(try engine.send("restore", values: ["value": "{invalid}"]))
        XCTAssertEqual(try engine.send("refresh").storeJSON, prior.storeJSON)
    }
    func testCoverageKeepsClozeSeparateFromWords() throws {
        let engine = try LearningEngine()
        let cloze = try XCTUnwrap(engine.send("refresh").snapshot.active)
        _ = try engine.send("submit", values: ["answer": cloze.answer])
        XCTAssertEqual(try engine.coverage(cloze.answer).matched, 0)
        let word = try XCTUnwrap(engine.send("mode", values: ["value": "word"]).snapshot.active)
        _ = try engine.send("submit", values: ["answer": word.answer])
        XCTAssertEqual(try engine.coverage(word.answer).percent, 100)
    }
    func testAtomicProgressFileRoundTrip() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let file = ProgressFile(url: directory.appendingPathComponent("Lilt/progress.json"))
        XCTAssertNil(try file.load())
        let engine = try LearningEngine()
        let original = try engine.send("refresh")
        try file.save(original.storeJSON)
        let contents = try XCTUnwrap(file.load())
        XCTAssertEqual(contents, original.storeJSON)
        XCTAssertNoThrow(try engine.send("restore", values: ["value": contents]))
    }
}
