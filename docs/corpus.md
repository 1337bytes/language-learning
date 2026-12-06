# Expanded course corpus

The course expansion keeps authored foundation IDs (`es-1`, `uk-1`, `ka-1`, etc.) intact. New vocabulary IDs are hashes of the target word; sentence IDs use the original Tatoeba ID. A frequency update must never reassign an existing ID to a different answer.

Vocabulary and sentence collections are independent. Explicit entry `modes` select which cards exist. A vocabulary-only entry has empty sentence/translation fields, not a fabricated example. A sentence entry can supply both sentence and missing-word practice without creating a duplicate vocabulary card. Legacy entries without `modes` retain all their existing behavior.

## Sources

- Spanish glosses: English Wiktionary, extracted by [doozan/spanish_data](https://github.com/doozan/spanish_data). Spanish sentence pairs use that project's Tatoeba export, including sentence IDs, owners, and self-reported language proficiency. The importer requires proficiency 4 or higher on both sides; this is not a human quality rating.
- Ukrainian glosses in Russian: Russian Wiktionary, extracted by [Kaikki/Wiktextract](https://kaikki.org/dictionary/rawdata.html). The source extract includes many languages, so the importer selects top-level `lang_code: uk` records only.
- Ukrainian common-form supplement: 114 selected forms and function words with Russian glosses and grammatical notes adapted from English Wiktionary. `scripts/corpus/common-forms.json` pins the source revision for each group: personal pronouns; forms of бути, могти, знати, хотіти and мати; three everyday expressions; forms of цей, той, який and весь; and common prepositions, particles and adverbs absent from the extract. This fills explicit dictionary gaps without trying to infer inflections automatically. Ranks still come from wordfreq, not editorial ordering.
- Spanish common-form supplement: 44 selected forms with English glosses and grammatical notes in the same file. Pinned English Wiktionary sources cover estar, tener, haber, ser, su, este, ese, todo, año, o and e. Prompts distinguish auxiliary/possessive meanings, tense, gender and number. Selection fills gaps in frequent forms without overwriting the published dictionary cards or inventing conjugations.
- Spanish and Ukrainian ranks: [wordfreq 3.1.1](https://github.com/rspeer/wordfreq), `top_n_list(language, 30000)`. These are word-form ranks from a mixed-domain corpus snapshot, not lemma ranks or promises of reading comprehension.
- Georgian words, English glosses, and ranks: [EasyGeorgian Spoken Georgian Frequency List v2026.07](https://easygeorgian.com/spoken-georgian-frequency/), Lasse N. and Tamar N. The source combines subtitles and forum writing and uses an LLM-assisted lemmatization pipeline. It is a useful spoken-frequency signal, not a perfect gold-standard dictionary. Proper-name rows are excluded. Its lemma ranks are not directly comparable with wordfreq's form ranks.
- Georgian common-form supplement: 21 explicitly selected forms of be, have and want, with English prompts and notes adapted from pinned English Wiktionary conjugation tables. Their `frequencyLemma` identifies the EasyGeorgian source family used for ordering. These forms have no separately measured frequency rank; the builder requires a real source family and records that distinction in each entry's attribution.
- Ukrainian–Russian and Georgian–English sentences: [Tatoeba API](https://api.tatoeba.org/), direct translation links only. Orphaned and unapproved sentences and translations are excluded. Owners, IDs, and licenses are retained per pair.

## Rebuild

Use an isolated Python environment with `wordfreq==3.1.1`. Fetch these files into a cache directory (never an app runtime dependency):

| Cached filename | Source |
| --- | --- |
| `es-dictionary.data` | `https://raw.githubusercontent.com/doozan/spanish_data/master/es-en.data` |
| `es-sentences.tsv` | `https://raw.githubusercontent.com/doozan/spanish_data/master/sentences.tsv` |
| `ka-frequency.csv` | `https://easygeorgian.com/data/spoken-georgian-frequency/spoken-georgian-frequency-v2026-07.csv` |
| `ru-dictionary.jsonl.gz` | `https://kaikki.org/dictionary/downloads/ru/ru-extract.jsonl.gz` |

The fetch script downloads these sources if missing, extracts Ukrainian dictionary records, and caches direct sentence pairs. Keep the published corpus JSON when rebuilding: it is also the baseline for preserving existing cards and applying reviewed updates. Run:

```sh
python scripts/corpus/fetch.py --cache /tmp/lilt-corpus
python scripts/corpus/build.py --cache /tmp/lilt-corpus
npm test
npm run native:generate
```

The sentence downloader caches every API page and resumes interrupted downloads. The builder emits bundled JSON, a count/checksum manifest, and source snapshot checksums. Editorial corrections in `scripts/corpus/overrides.json` are applied before sentence selection. Existing published word prompts are preserved; edits to those prompts use the explicit sense-review process below. Common forms, sentence exclusions and sense reviews are checksummed in `sources.json`. Source URLs can change their data; a rebuild is a reviewed content update, not a blind replacement. Review changed answers, provenance, and counts before accepting an update.

`scripts/corpus/sentence-exclusions.json` records specific rejected target/source IDs and reasons. Excluding a translation ID prevents that malformed prompt from returning with another target sentence; excluding a target ID prevents the rejected example from returning with another translation. These filters apply to new selections and alternative candidates. They do not silently remove already published cards; correcting an existing card still requires an explicit migration.

## Selection and review

The expansion selects frequent dictionary-backed words, rather than claiming that every one of the most frequent 1,000 forms has a suitable standalone teaching gloss. Initial filters exclude dictionary meta-definitions, obsolete/derogatory senses, duplicate target forms, non-target scripts, and long examples. Sentence selection favors short examples with frequent vocabulary; missing-word cards blank a word actually present in the sentence. Repeated name templates are reduced.

These filters do not constitute comprehensive linguistic review. Community translations can be awkward, regional, ambiguous, or incomplete. Preserve traceable attribution and improve reviewed overrides rather than replacing source text with unverified machine translations. Whole-sentence alternatives are included only when filtered target sentences share the same Tatoeba source-sentence ID and identical source text. They retain individual credits and never become missing-word alternatives. Broader translation variants and richer sense disambiguation remain editorial work. The app does not claim that completing this corpus guarantees 80% comprehension of arbitrary text.

## Licensing

Authored foundation material remains CC0. Wiktionary gloss adaptations and wordfreq metadata use CC BY-SA 4.0 with original contributor attribution. Georgian frequency/gloss data is CC BY 4.0. Tatoeba sentences retain CC BY 2.0 FR or CC0 as recorded per sentence. Code remains MIT; these data licenses are separate. See `THIRD_PARTY_NOTICES.md` and each entry's `attribution`.

## Current verified scope

After merging the authored foundations, the bundled courses contain:

| Pair | Vocabulary | Sentence / missing-word cards |
| --- | ---: | ---: |
| English → Spanish | 1,453 | 1,315 per mode |
| Russian → Ukrainian | 1,514 | 1,541 per mode |
| English → Georgian | 1,421 | 1,032 per mode |

A sentence and its missing-word exercise remain independent scheduled cards. Counts do not imply complete coverage of the most frequent 1,000 forms. The Ukrainian pack includes 514 additional examples drawn from a separate 5–12-word query. The first common-form supplement added 51 distinct word cards, supplied missing frequency ranks for six authored foundations, and enabled 116 additional sentence/missing-word pairs after editorial exclusions. It raised exact-form matches in wordfreq's first 100 from 57 to 73 and in its first 1,000 from 300 to 340.

The determiner supplement adds 41 forms of цей, той, який and весь, plus 38 directly translated sentence pairs selected from the existing cache. Review excluded Tatoeba #10138041, a malformed Ukrainian alternative with case and pronoun errors; the valid canonical pair is retained. Russian prompts and notes distinguish gender, number and case, including все (всё) versus всі (все). Only selected modern forms ranked within the first 3,000 are added; rarer and archaic variants are not synthesized. The merged vocabulary now matches 80 of wordfreq's first 100 forms and 373 of its first 1,000. These are exact-form counts, not text-comprehension percentages. All 11,951 previously available card keys, answers, prompts and cloze contexts remain available for history and backup validation; two flawed exercises from the retired sentence are removed from active practice. The update adds 117 independently scheduled exercises. Spanish and Georgian corpus files are unchanged, and a second build was byte-identical.

The Spanish supplement adds 44 word cards and 51 sentence/missing-word pairs. It raises exact-form matches in wordfreq's first 100 from 84 to 98 (the remaining items are the digits 1 and 2), and in its first 1,000 from 694 to 733. This measures inclusion in the vocabulary, not learner comprehension. Review excluded three newly proposed sentence pairs before publication: a wrong subject, a mismatched demonstrative/dialogue, and an unexplained regional greeting. All 11,805 previously available card identities, canonical answers, prompts and cloze contexts were preserved. A second build was byte-identical across all corpus outputs.

Source-backed variants are accepted on 170 Spanish, 64 Ukrainian, and 178 Georgian sentence cards. Further work should prioritize common forms missing from the dictionary selection, ambiguous senses beyond the initial editorial overrides, broader reviewed translation variants, and device-level iOS interaction checks. Structural checks and builds cannot substitute for that linguistic and usability review.

The Georgian verb-form update adds 18 distinct word cards plus 15 sentence/missing-word pairs. Three supplement forms already exist in the authored foundations (ვარ, ხარ, არის): their original IDs, prompts and notes stay intact, and they gain the disclosed family rank so they appear earlier. Other new forms include ვართ, გაქვს, გვაქვს, გინდა and მინდოდა. The source's first 100 lemmas were already present; this update fills inflection gaps rather than claiming more top-100 lemmas. Review excluded two proposed sentence targets before publication: #8979443 contains a spelling error and #7980340 mismatches this/that. All 12,068 previously available exercise identities, canonical answers, prompts and cloze contexts are preserved; the update adds 48 independently scheduled exercises. Spanish and Ukrainian corpus files remain byte-identical. Family membership never grants recall credit to a different written form.

The first explicit sense review adds the verb reading “they are” to `son` and the beverage reading “coffee” to `café`, while retaining the earlier noun/color senses in standalone word prompts. Three reviewed sentence entries now explain the sense used in their actual context. The review does not claim sense-specific frequency: the ranks still describe written forms.

The Ukrainian function-word update adds 16 word cards and 17 direct sentence pairs. It includes у, по, через, щодо, зі, при, над, перед, просто, лише, саме, поки and the separately prompted particle forms ж/же and б/би. All have measured wordfreq form ranks within the first 214. Exact-form inclusion rises from 80 to 89 of the first 100 and from 373 to 389 of the first 1,000; these are vocabulary inclusion counts, not comprehension claims. Two proposed profane examples were excluded before publication. All 12,114 previously active exercise keys, answers, prompts and cloze contexts remain unchanged. The previously retired entry and its metadata are also preserved. A second build produced byte-identical corpus files. The update adds 50 independently scheduled exercises. Spanish and Georgian JSON remain byte-identical. Source-linked sentence variants such as Побачимось через годину. are accepted only on the associated whole-sentence card; they do not relax standalone or missing-word grading.

## Safe content updates

The builder retains published entries even when a later frequency or sentence selection would omit them. It freezes the sentence, source prompt, and missing-word target of existing sentence IDs; additional metadata and accepted variants can be added. Existing word meanings, notes and credits are also frozen during ordinary dictionary refreshes; frequency metadata can be refreshed. This prevents an ordinary rebuild from deleting scheduled cards or silently turning an old review into a different question. Corrections that change a published canonical answer need an explicit reviewed migration.

`scripts/corpus/sense-reviews.json` records named updates with a reason, exact entry IDs, expected words/modes, before/after meanings and notes, and pinned Wiktionary source revisions. Only meanings and notes may change through this mechanism. Unknown identities, unexpected baseline text, unpinned sources and discontinuous review chains fail the build. Reapplying a review is idempotent; later reviews can extend an earlier review without restoring old text. Original credits remain intact and the review's source credit is appended once.

The `es-senses-2026-11-21` review updates five entries and only two practice prompts. All 11,951 existing exercise identities, answers and cloze contexts remain identical; Ukrainian and Georgian corpus files are byte-identical. Backups retain their FSRS cards, review dates, attempts and recall counts because the written answers and keys are unchanged. This preserves evidence of recalling a form, not evidence of mastering every newly explained sense. No new success credit is awarded by a content update.

Reviewed retirement is recorded in `sentence-exclusions.json` under `retiredEntries`, with the exact expected word, sentence, translation and modes. The builder adds a nonempty `retired` reason without changing the old ID or answers; unexpected baselines fail. The retired source cannot return as a newly selected sentence or alternative. Active vocabulary, queues, due counts and passage coverage omit retired entries. Backup validation and history use their original identities and retain every FSRS value and event. History labels them “Retired”; the valid replacement receives no inherited credit. Imported packs can use the same optional `retired` reason. Corpus manifest counts describe active material, with a separate `retiredEntries` count when applicable.

Run `python -m unittest discover -s scripts/corpus -p 'test_*.py'` in the pinned corpus environment. The update checks cover preserved cards, rejected ID reuse, conservative source-ID grouping, variant isolation, real common-form frequency ranks, and editorial source exclusions. The common-form update was checked against all 11,522 previously available exercise identities: no canonical answer, prompt, context, or key changed or disappeared. A second build produced byte-identical corpus files.

For additional medium-length Ukrainian examples, run `python scripts/corpus/fetch.py --cache /tmp/lilt-corpus --language uk --word-count 5-12 --maximum 1200` before rebuilding. The extra source snapshot has its own checksum.
