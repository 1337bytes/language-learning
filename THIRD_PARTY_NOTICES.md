# Third-party notices

## Teaching material

Original words, example sentences, translations, and notes in `src/data/spanish.ts`, `src/data/ukrainian.ts`, and `src/data/georgian.ts` are dedicated under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The frequency metadata is separate and covered below. No Lingvist, Minicloze, Ordkort, or Learning with Texts source code was copied. The expanded corpus below has separate licenses.

## Frequency ranks

`src/data/spanish-frequency.json` is an adaptation of the Spanish word-frequency data in **wordfreq 3.1.1**, by Robyn Speer: [repository](https://github.com/rspeer/wordfreq). It contains only integer positions for 64 selected forms from `top_n_list('es', 100000)`, not the full corpus or original frequency values. The rank subset is distributed under [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Regeneration code is in `scripts/frequency.py`.

wordfreq’s data sources and acknowledgments include [Google Books Ngrams](https://books.google.com/ngrams), [Wikipedia](https://www.wikipedia.org/), [ParaCrawl](https://paracrawl.eu/), the [Leeds Internet Corpus](http://corpus.leeds.ac.uk/list.html), [OPUS OpenSubtitles](https://opus.nlpl.eu/OpenSubtitles.php) and OpenSubtitles, and [SUBTLEX lists by Marc Brysbaert and colleagues](http://crr.ugent.be/programs-data/subtitle-frequencies). See the upstream [license and source acknowledgments](https://github.com/rspeer/wordfreq#license) for complete provenance and terms. Citation: Robyn Speer (2022), rspeer/wordfreq: v3.0 (v3.0.2), [Zenodo](https://doi.org/10.5281/zenodo.7199437).

## Software and typography

React, React DOM, Vite, TypeScript, ts-fsrs, Lucide, and development dependencies keep their upstream licenses in the installed package distribution. The exact versions are recorded in `package-lock.json`. Loom is consumed from the adjacent local checkout; it is not vendored or relicensed by Lilt.

The web and native apps use system fonts. Speech uses operating-system/browser voices rather than redistributed audio recordings.

The native app bundles the shared learning engine and ts-fsrs 5.4.2 (MIT); its full license is included in `native/Sources/LiltCore/Resources/ts-fsrs-LICENSE.txt`. SwiftUI components are generated from Lilt’s Loom IR by Loom's upstream SwiftUI backend. Zkool Till was used as a project-structure reference; no payment or wallet code is included.

## Expanded offline course corpus

`src/data/corpus/es.json`, `uk.json`, and `ka.json` contain separately licensed vocabulary and sentence adaptations. Each entry records source attribution. `manifest.json` records output counts and hashes; `sources.json` records source URLs and snapshot checksums. See [corpus documentation](docs/corpus.md) for transformations and limitations.

- **Spanish glosses:** English Wiktionary contributors, via [doozan/spanish_data](https://github.com/doozan/spanish_data). Wiktionary adaptations are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Individual word-page links are recorded. Selection, formatting, and removal of dictionary markup are Lilt adaptations.
- **Ukrainian glosses in Russian:** Russian Wiktionary contributors, extracted by [Kaikki/Wiktextract](https://kaikki.org/dictionary/rawdata.html), CC BY-SA 4.0. Individual source-page links are recorded.
- **Ukrainian common forms:** English Wiktionary contributors, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Selected pronoun/verb forms, determiners, prepositions, particles, adverbs and everyday expressions in `scripts/corpus/common-forms.json` include pinned source-page revisions. Lilt adapts these into Russian glosses and grammatical notes under the same license. Generated word entries retain those source links and attribution. Existing authored foundation text remains CC0; its added frequency metadata is licensed separately.
- **Spanish common forms:** English Wiktionary contributors, CC BY-SA 4.0. The Spanish supplement in `scripts/corpus/common-forms.json` adapts selected forms of estar, tener, haber and ser, demonstratives, possessives, conjunctions and años into English teaching glosses and grammatical notes. Each group pins its source revision; individual generated entries retain the source link. Lilt's adaptations remain under the same license.
- **Reviewed senses:** `scripts/corpus/sense-reviews.json` records Lilt's gloss and grammatical-note adaptations from pinned English Wiktionary revisions, under CC BY-SA 4.0. These supplement the original word and Tatoeba credits, which remain in each updated entry. The initial review covers Spanish son and café.
- **Spanish and Ukrainian frequency metadata:** wordfreq 3.1.1 by Robyn Speer, CC BY-SA 4.0; source acknowledgments above apply. The selected ranks refer to forms in the mixed-domain corpus, not guaranteed everyday meanings.
- **Georgian frequency and English glosses:** EasyGeorgian Research, Lasse N. and Tamar N., [Spoken Georgian Frequency List v2026.07](https://easygeorgian.com/spoken-georgian-frequency/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selection omits proper names and transforms rows into learning entries; no claim of endorsement is made.
- **Georgian verb-form supplement:** English Wiktionary contributors, CC BY-SA 4.0. The Georgian groups in `scripts/corpus/common-forms.json` pin the არის, აქვს and უნდა revisions used for selected forms of be, have and want. Lilt adapts these into English prompts and notes under the same license. Ordering uses the EasyGeorgian source families ყოფნა, მაქვს and მინდა; `frequencyLemma` discloses that the associated rank is a family rank, not a measured rank for the individual form. Authored foundation wording remains CC0.
- **Sentence pairs:** [Tatoeba](https://tatoeba.org/), its named contributors, and (for the Spanish export) doozan/spanish_data. [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/) or CC0 as recorded. Each pair retains sentence IDs and contributor names. Lilt selects, deduplicates, normalizes whitespace, and adds missing-word specifications. No Tatoeba audio is bundled.

These data licenses do not change the MIT license on Lilt's application code or the CC0 dedication of the original authored foundation examples.
