# Research and implementation decisions

Reviewed November 15, 2026. This is an independent implementation, not a fork of Lingvist or the reference apps.

## Scheduling: FSRS

Use FSRS rather than SM-2. Its model tracks difficulty and memory stability and supports a desired retention target; the maintained implementations provide structured review logs and a path to personal parameter fitting. The [Open Spaced Repetition benchmark](https://github.com/open-spaced-repetition/srs-benchmark) measures prediction accuracy on held-out review histories. Prediction performance is useful evidence for scheduler selection, not proof that this app teaches languages faster.

The prototype pins [ts-fsrs 5.4.2](https://www.npmjs.com/package/ts-fsrs/v/5.4.2) for the workspace’s Node 22 runtime. It implements FSRS-6. The newer [ts-fsrs main branch](https://github.com/open-spaced-repetition/ts-fsrs) documents v6 / FSRS-7 and Node 24+, with a changed API. Upgrade through a reviewed data/scheduler migration rather than silently switching algorithms under existing histories.

The interaction now starts directly with recall. Automatic grading maps an independently correct answer to Good and a missed, revealed, or audio-assisted answer to Again. Correct submissions immediately advance; mistakes remain editable for correction. Enter advances only after a correct retry; retries never add review events or success credit. Legacy copying-stage histories are retained, but unfinished cards no longer require the old sequence. Parameter fitting is deferred until genuine independent review data exists.

## Reference products

| Reference | What informs Lilt |
| --- | --- |
| [Lingvist](https://lingvist.io/help/how-large-is-the-course/) | Frequency-oriented vocabulary in sentence context; its general courses contain thousands of frequent words. Lilt’s 64-word prototype is much smaller. |
| [Minicloze](https://github.com/benmanone/minicloze) | A focused Rust CLI for cloze practice using Tatoeba. Its lightweight sentence-first approach is useful; there is no need to adopt a Rust backend for this browser prototype. |
| [Ordkort](https://github.com/silicq/ordkort) | Browser-local language packs, FSRS review, typing and cloze modes, and reading-to-card workflows. Its source is AGPL-3.0; no Ordkort code was copied. |
| [Learning with Texts](https://github.com/HugoFara/learning-with-texts) | Reading connected to vocabulary knowledge, contextual word selection, and practice from imported texts. It motivates a later reading workspace; the current app only measures and highlights coverage in pasted text. |

## Corpus strategy

**Frequency comes first, then sentence selection.** [wordfreq](https://github.com/rspeer/wordfreq) combines multiple domains and offers frequency estimates across many languages. Its underlying data is a snapshot through roughly 2021. The prototype stores just the ranks used by its original teaching examples, with attribution and a reproducible extraction script. Ranks refer to surface forms, not lemmas or senses; equal-frequency bin ordering should not be treated as meaningful precision.

[Tatoeba](https://en.wiki.tatoeba.org/articles/show/using-the-tatoeba-corpus) is the preferred first sentence expansion source. Use direct translation links and retain sentence IDs, contributor names, language codes, and licenses. Reject sentences flagged as needing correction, language mismatches, duplicates, and examples with too much unknown vocabulary. Human review is still needed. Audio has its own licensing and cannot inherit the sentence-text license.

[WikiMatrix](https://github.com/facebookresearch/LASER/tree/main/tasks/WikiMatrix) provides automatically mined Wikipedia sentence pairs across many language combinations. It offers a margin score and suggests a 1.04 extraction threshold; that is an alignment heuristic, not a beginner-quality guarantee. Encyclopedic language, proper names, awkward alignments, attribution, and corpus licensing make it a later source. The prototype does not bundle either corpus.

Suggested ingestion pipeline: frequency list → select a target form/sense → directly linked bilingual examples → length/unknown-word/alignment filters → license and contributor metadata → review queue → versioned course pack. Prefer common words in short, natural, broadly useful contexts. Add accepted translations deliberately rather than guessing semantic equivalence from string distance.

## What “80%” means

It must name a corpus, tokenization method, and whether counts are forms, lemmas, or families. It does not mean understanding 80% of every text or 80% of its meaning. The app reports the percentage of word occurrences in the learner’s pasted passage matching independently recalled forms. It labels this **practiced word coverage**, not proficiency. The starter pack is insufficient for broad 80% coverage; a much larger, validated frequency curriculum is needed.

## Next milestones

1. Expand the reviewed Spanish pack toward the first 1,000–2,000 frequent forms, with sense distinctions, inflections, and accepted alternatives.
2. Build the attributed Tatoeba importer and content review queue. Add per-entry provenance in the learner UI and course-version migration.
3. Add a reading workspace: select unknown forms/phrases, retain their original context, and create review exercises. Include language-specific segmentation beyond generic Intl.Segmenter where needed.
4. Add IndexedDB, offline application caching, resumable sessions, optional encrypted synchronization, and personal FSRS fitting.
5. Add more reviewed source/target pairs. The engine accepts them now; actual course content and language-specific grading quality remain separate work.

## Missing-word mode and additional starter pairs

The app includes direct missing-word, whole-word, and whole-sentence recall tasks with separate histories. Sentence context is the task cue. Correct recall updates only that contextual card, and revealing or listening to the answer rates it Again. It does not credit the standalone vocabulary card or passage coverage.

Ukrainian from Russian and Georgian from English each include 40 original beginner entries. They use curated ordering without invented frequency ranks. Russian prompts and notes serve the Ukrainian course; English serves the Georgian course. These remain starter packs rather than comprehensive frequency curricula.

Alphabet checks used [Ukrainian Lessons’ alphabet guide](https://www.ukrainianlessons.com/ph-alphabet/), which distinguishes і, ї, and й, and the [Peace Corps Georgian beginner materials](https://www.livelingua.com/peace-corps/Georgian/Language-Lessons-Georgian.pdf) for the Georgian alphabet and basic pronouns. No lesson corpus or audio was imported. The grader preserves Cyrillic letters under the forgiving accent setting; Georgian has a complete on-screen alphabet to help learners without a Georgian keyboard.

## Interaction revision

User testing found the four-step copy/hide sequence and manual rating choice redundant. All modes now begin with a question. Enter saves a response and advances immediately if correct; an incorrect or revealed answer stays editable. Enter checks the correction and advances only if it is right, while Skip for now is available. The initial failed review is preserved and subsequent corrections do not alter scheduling or counts. Accepted missing accents are corrected in orange above the next question. The input stays focused, held Enter and IME composition are guarded, and an active question is pinned so a newly due review cannot replace it while the learner types.
