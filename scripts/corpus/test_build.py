"""Regression checks for corpus updates and conservative translation variants."""
import unittest
from copy import deepcopy
from wordfreq import top_n_list
from build import preserve_cards, add_translation_variants, common_words, COMMON_FORMS, stable_id, sentence_allowed, apply_sense_reviews, SENSE_REVIEWS, apply_retirements


def example(identifier, text, prompt="I am here.", source_id="10", answer="aquí"):
    return dict(id=identifier, modes=["sentence", "cloze"], word=answer, sentence=text,
                translation=prompt, cloze={"answer": answer},
                sentenceSource={"targetId": identifier, "translationId": source_id},
                attribution=f"Tatoeba #{identifier} (author, CC BY 2.0 FR) → #{source_id} (translator, CC BY 2.0 FR)")


class CorpusUpdateTests(unittest.TestCase):
    def test_georgian_forms_disclose_family_ranks_instead_of_inventing_form_ranks(self):
        ranks = {"ყოფნა": 2, "მაქვს": 9, "მინდა": 20}
        entries = common_words("ka", ranks)
        self.assertEqual(len(entries), 21)
        for entry in entries:
            self.assertNotIn(entry["word"], ranks)
            self.assertEqual(entry["frequencyRank"], ranks[entry["frequencyLemma"]])
            self.assertEqual(entry["id"], stable_id("ka-lex-", entry["word"]))
            self.assertIn("not an independently measured form rank", entry["attribution"])
            self.assertIn("#Georgian", entry["attribution"])
            self.assertIn("CC BY-SA 4.0", entry["attribution"])
            self.assertNotIn("wordfreq", entry["attribution"])
        group = COMMON_FORMS["ka"][0]
        for invalid in ({}, {"ყოფნა": -1}):
            with self.assertRaises(ValueError):
                common_words("ka", invalid, [group])
        with self.assertRaisesRegex(ValueError, "frequency lemma"):
            common_words("ka", ranks, [dict(group, frequencyLemma="invented")])
        with self.assertRaisesRegex(ValueError, "exact form ranks"):
            common_words("es", {"su": 20}, [dict(COMMON_FORMS["es"][0], frequencyLemma="su")])

    def test_reviewed_georgian_errors_cannot_return_as_new_examples(self):
        self.assertFalse(sentence_allowed("ka", "8979443", "123"))
        self.assertFalse(sentence_allowed("ka", "7980340", "123"))

    def review_fixture(self):
        review = deepcopy(SENSE_REVIEWS["es"][0])
        change = review["changes"][0]
        review["changes"] = [change]
        entry = dict(id=change["entryId"], word=change["word"], modes=change["modes"], **change["before"], frequencyRank=40, sentence="", translation="", attribution="Original contributor, CC BY-SA 4.0.")
        return entry, review

    def test_dictionary_refresh_cannot_silently_replace_a_word_prompt(self):
        old, review = self.review_fixture()
        proposed = dict(old, meaning="an unrelated sense", note="new note", frequencyRank=41)
        preserved = preserve_cards([old], [proposed])[0]
        self.assertEqual(preserved, dict(old, frequencyRank=41))
        reviewed = apply_sense_reviews([preserved], "es", [review])[0]
        self.assertEqual(reviewed["meaning"], review["changes"][0]["after"]["meaning"])
        self.assertEqual((reviewed["id"], reviewed["word"], reviewed["modes"]), (old["id"], old["word"], old["modes"]))

    def test_sense_reviews_are_idempotent_and_keep_original_credits(self):
        old, review = self.review_fixture()
        once = apply_sense_reviews([old], "es", [review])
        self.assertEqual(apply_sense_reviews(once, "es", [review]), once)
        self.assertTrue(once[0]["attribution"].startswith(old["attribution"]))
        self.assertIn(review["changes"][0]["source"], once[0]["attribution"])
        self.assertEqual(old["meaning"], review["changes"][0]["before"]["meaning"])

    def test_sense_reviews_reject_wrong_identity_unexpected_text_and_answer_edits(self):
        old, review = self.review_fixture()
        for changed in [[], [dict(old, word="another")], [dict(old, modes=["sentence"])]]:
            with self.assertRaisesRegex(ValueError, "identity mismatch"):
                apply_sense_reviews(changed, "es", [review])
        with self.assertRaisesRegex(ValueError, "baseline mismatch"):
            apply_sense_reviews([dict(old, meaning="unexpected")], "es", [review])
        illegal = deepcopy(review)
        illegal["changes"][0]["after"]["word"] = "changed-answer"
        with self.assertRaisesRegex(ValueError, "only change meanings and notes"):
            apply_sense_reviews([old], "es", [illegal])
        unpinned = deepcopy(review)
        unpinned["changes"][0]["source"] = "https://en.wiktionary.org/wiki/son"
        with self.assertRaisesRegex(ValueError, "pinned source"):
            apply_sense_reviews([old], "es", [unpinned])

    def test_later_review_can_extend_history_without_reapplying_old_text(self):
        old, first = self.review_fixture()
        second = deepcopy(first)
        second["id"] = "later-review"
        second["changes"][0]["before"] = first["changes"][0]["after"]
        second["changes"][0]["after"]["note"] += " Further reviewed explanation."
        expected = apply_sense_reviews([old], "es", [first, second])
        intermediate = apply_sense_reviews([old], "es", [first])
        self.assertEqual(apply_sense_reviews(intermediate, "es", [first, second]), expected)
        self.assertEqual(apply_sense_reviews(expected, "es", [first, second]), expected)
        with self.assertRaisesRegex(ValueError, "Discontinuous"):
            apply_sense_reviews([old], "es", [second, first])

    def test_editorial_exclusions_follow_source_identity(self):
        self.assertFalse(sentence_allowed("uk", "10895439", "other-translation"))
        self.assertFalse(sentence_allowed("uk", "10138041", "10135552"))
        self.assertFalse(sentence_allowed("uk", "another-target", "9955922"))
        self.assertTrue(sentence_allowed("uk", "9962106", "a-corrected-source"))
        self.assertTrue(sentence_allowed("uk", "valid-target", "valid-source"))

    def test_retirement_preserves_identity_and_requires_reviewed_baseline(self):
        old = example("1", "An invalid sentence.")
        original = deepcopy(old)
        review = {old["id"]: {"expected": {k: old[k] for k in ("word", "sentence", "translation", "modes")}, "reason": "Reviewed grammar error."}}
        retired = apply_retirements([old], "uk", review)
        self.assertEqual(old, original)
        self.assertEqual(retired, [dict(old, retired="Reviewed grammar error.")])
        self.assertEqual(apply_retirements(retired, "uk", review), retired)
        for entries in ([], [dict(old, sentence="Changed question.")]):
            with self.assertRaisesRegex(ValueError, "baseline mismatch"):
                apply_retirements(entries, "uk", review)
        changed = deepcopy(review)
        changed[old["id"]]["reason"] = ""
        with self.assertRaisesRegex(ValueError, "Invalid retirement reason"):
            apply_retirements([old], "uk", changed)

    def test_common_forms_have_real_ranks_stable_ids_and_pinned_provenance(self):
        ranks = {word: i + 1 for i, word in enumerate(top_n_list("uk", 30000))}
        entries = common_words("uk", ranks)
        self.assertEqual(len(entries), 114)
        self.assertEqual(len({e["word"] for e in entries}), len(entries))
        for entry in entries:
            self.assertEqual(entry["frequencyRank"], ranks[entry["word"]])
            self.assertLessEqual(entry["frequencyRank"], 3000)
            self.assertEqual(entry["id"], stable_id("uk-lex-", entry["word"]))
            self.assertEqual(entry["modes"], ["word"])
            self.assertEqual((entry["sentence"], entry["translation"]), ("", ""))
            self.assertIn("oldid=", entry["attribution"])
            self.assertIn("CC BY-SA 4.0", entry["attribution"])
        self.assertEqual(common_words("ka", {}, []), [])
        by_word = {entry["word"]: entry for entry in entries}
        for word, rank in {"у": 5, "по": 27, "ж": 45, "через": 64, "б": 70, "зі": 93, "щодо": 99}.items():
            self.assertEqual(by_word[word]["frequencyRank"], rank)

    def test_spanish_supplement_fills_high_frequency_forms_without_guessed_ranks(self):
        ranks = {word: i + 1 for i, word in enumerate(top_n_list("es", 30000))}
        entries = common_words("es", ranks)
        self.assertEqual(len(entries), 90)
        for entry in entries:
            self.assertEqual(entry["frequencyRank"], ranks[entry["word"]])
            self.assertLessEqual(entry["frequencyRank"], 3000)
            self.assertEqual(entry["id"], stable_id("es-lex-", entry["word"]))
            self.assertIn("#Spanish", entry["attribution"])
            self.assertIn("English glosses", entry["attribution"])
            self.assertNotIn("Russian glosses", entry["attribution"])
        self.assertEqual({e["word"]: e["frequencyRank"] for e in entries}["su"], 20)
        group = COMMON_FORMS["es"][0]
        with self.assertRaisesRegex(ValueError, "pinned Ukrainian source"):
            common_words("uk", ranks, [group])
        with self.assertRaisesRegex(ValueError, "Invalid or duplicate"):
            common_words("es", {"її": 1}, [dict(group, forms=[dict(word="її", meaning="her", note="Wrong script")])])

    def test_common_forms_reject_missing_ranks_duplicates_and_unpinned_sources(self):
        group = dict(source=COMMON_FORMS["uk"][0]["source"], forms=[dict(word="мені", meaning="мне", note="Дательный падеж.")])
        with self.assertRaisesRegex(ValueError, "Missing frequency rank"):
            common_words("uk", {}, [group])
        with self.assertRaisesRegex(ValueError, "duplicate common form"):
            common_words("uk", {"мені": 44}, [group, group])
        with self.assertRaisesRegex(ValueError, "pinned Ukrainian source"):
            common_words("uk", {"мені": 44}, [dict(group, source="https://en.wiktionary.org/wiki/мені")])

    def test_existing_cards_survive_selection_and_target_changes(self):
        old = example("1", "Estoy aquí.")
        replacement = example("1", "Estoy aquí.", answer="Estoy")
        result = preserve_cards([old, example("2", "Yo estoy aquí.")], [replacement, example("3", "Aquí estoy.")])
        self.assertEqual([e["id"] for e in result], ["1", "2", "3"])
        self.assertEqual(result[0]["cloze"], old["cloze"])
        self.assertEqual(result[0]["sentence"], old["sentence"])

    def test_variants_require_the_same_source_id_and_prompt(self):
        original = example("1", "Estoy aquí.")
        valid = example("2", "Yo estoy aquí.")
        different_source = example("3", "Estoy ahí.", source_id="11")
        edited_prompt = example("4", "Estaba aquí.", prompt="I was here.")
        result = add_translation_variants([original], [valid, different_source, edited_prompt], "es")[0]
        self.assertEqual(result["alternatives"], ["Yo estoy aquí."])
        self.assertIn("#2 (author", result["attribution"])
        self.assertEqual(result["cloze"], {"answer": "aquí"})
        repeated = add_translation_variants([result], [valid], "es")[0]
        self.assertEqual(repeated, result)

    def test_word_ids_cannot_be_reused_for_a_different_answer(self):
        with self.assertRaises(ValueError):
            preserve_cards([dict(id="word", modes=["word"], word="casa")], [dict(id="word", modes=["word"], word="cosa")])


if __name__ == "__main__":
    unittest.main()
