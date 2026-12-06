# Lilt

An open-source language-learning prototype built with **Loom**, React, and TypeScript. Choose Spanish from English, Ukrainian from Russian, or Georgian from English. Add other language pairs through course packs.

## Run

Requires Node 22.12+ and the Loom checkout next to this directory:

```text
design/
  loom/
  lilt/
```

```sh
npm ci
npm run dev
```

Open the Local URL printed by Vite (normally `http://127.0.0.1:5173`). `predev` generates Loom tokens automatically. `npm run build` regenerates tokens, checks TypeScript, and builds a static app in `dist/`. `npm run preview` serves that build.

Loom is a real local package dependency, installed as a copy with `install-links=true`. The reusable prompt and metrics are authored as `.loom.tsx`; Loom generates the token CSS, palette, type declarations, and component IR. Native form controls and application state live in the React shell because Loom does not currently provide input primitives. Changes to the sibling Loom package require reinstalling its local dependencies here.

## Native iOS and macOS app

The SwiftUI app lives in [`native/`](native/README.md). Run `npm run native:project`, open `native/Lilt.xcodeproj`, and choose the **LiltMac** or **LiltIOS** scheme. It reuses the existing Loom prompts and metric through Loom’s upstream SwiftUI generator, and runs the same learning/FSRS engine locally in JavaScriptCore. See the native README for builds, tests, supported generator primitives, and transferring web progress.

## Prototype features

- 1,400+ frequency-selected vocabulary items in each supported language, plus 1,000+ sentence pairs per course. Spanish and Ukrainian use wordfreq ranks; Georgian uses EasyGeorgian’s spoken-frequency data. Existing authored examples and progress IDs are preserved. These are dictionary-backed selections, not an exact top-1,000 list or a guarantee of 80% comprehension.
- Bundled corpus with per-item attribution, stable IDs, separate data licenses, and rebuild scripts. Native includes every course for offline use. Web downloads courses on demand; opening a course for the first time requires a connection. Reviewed flawed entries can be retired from practice while preserving their review history and backup compatibility. See [corpus sources and selection](docs/corpus.md).
- **Missing word** mode: a sentence with one blank (`Soy ____ México.`) plus its source-language translation. Type only the missing word. It starts directly with contextual recall and uses a separate FSRS card from word and whole-sentence practice. Revealing the answer or listening counts as assistance.
- Whole-sentence practice accepts additional source-backed translations where available; those variants do not relax missing-word grading.
- Direct recall in all three modes: **type → Enter → next question** for a correct answer. Missed or revealed answers remain editable. Correct the answer and press Enter to advance, or use Skip for now. Correction attempts never add a review, increment correct counts, or change the original Again schedule. No required copy/hide stages or manual difficulty ratings. Missing word is the default, and your chosen mode is saved.
- FSRS-6 via pinned `ts-fsrs` 5.4.2, targeting 90% retention. Correct independent responses automatically receive Good; failed or assisted responses receive Again. Every result is saved on submission, including mistakes, before moving on. Earlier partially guided cards join direct recall while preserving their existing attempts and history.
- Forgiving accent checking by default. `si` is accepted for `sí`, with the changed `í` highlighted orange above the next question so it never blocks progression. **Require accents** enables strict mode. Case, whitespace, and ordinary sentence punctuation are ignored in either mode; distinct letters such as `ñ`, `ї`, and `й` stay distinct. Accent tolerance never folds Cyrillic letters into different letters.
- Quotes, brackets, ellipses, and sentence dashes are optional in answers. Apostrophes and hyphens inside words remain part of their spelling; common keyboard variants are accepted. Decimal separators and symbols stay significant. A punctuation-free correction keeps the original failed review and earns no extra recall credit.
- Browser-local progress, daily goals, review history, JSON backup/restore, and a searchable vocabulary library with learning-status filters. The web library pages 50 rows at a time; native lists render lazily. Storage failures and conflicting writes from another tab are surfaced rather than silently losing progress.
- Language-pair JSON import with locale validation, Unicode segmentation, and right-to-left target layouts. English → Spanish, Russian → Ukrainian, and English → Georgian ship with content; other pairs require an imported pack.
- On-screen Spanish accents, Ukrainian letters absent from a Russian keyboard, and a full Georgian alphabet keyboard.
- Browser speech synthesis where a suitable device voice exists. Listening during an exercise with hidden text counts as assistance.
- Measured coverage of a pasted passage using independently recalled **word forms**. Repeated occurrences count; sentence practice does not declare all constituent words known. This is exposure/recall coverage, not a promise of comprehension or durable mastery.

Corrected or skipped mistakes stay out of the automatic queue for at least one minute in the current session, so a slow correction cannot immediately repeat the same card. This does not change the original FSRS schedule, review history, or success credit. Manual vocabulary practice can still open the item; restarting or restoring a backup starts a fresh session.

## Interface system

`loom.tokens.ts` defines semantic colors, a 4px spacing scale, compact 4/6/8px radii, and typography. The interface uses system sans-serif fonts, neutral surfaces, blue actions and focus, green success, and orange spelling/retry feedback. Color is paired with text or an icon. Prompts and metrics consume the same tokens through Loom primitives.

`src/styles.css` groups shared controls, navigation, practice, secondary screens, and responsive rules. Use the existing button, tab, input, card, and status styles when adding features. Keep one primary action per panel, concise labels, visible keyboard focus, and no decorative hero or motivational cards. Desktop navigation becomes a fixed bottom tab bar on mobile, matching the native app; the daily summary moves below practice. Phone layouts use tighter prompt spacing, larger character-key tap targets, and a horizontally scrolling character row. Native iOS omits the redundant page heading and idle Return hint to leave more room for the prompt and keyboard.

Short desktop windows use tighter practice spacing below 800px in height. Below 650px, the page heading remains available to screen readers while leaving more room for typing. Prompt text and control sizes stay readable, and long content still scrolls normally. The 1280×720 recall/correction flow and 1280×600 sentence editor keep their primary actions in view; phone layouts use their existing rules.

Typing an answer reuses the current queue and course statistics instead of scanning the corpus and review history on each keystroke. Those values refresh when progress, course, or the review clock changes. Vocabulary search indexes normalized answer, translation, and context text once per course/mode; queries and learning-status changes reuse that index. Passage coverage is calculated only while the Progress screen is open.

Web startup loads the selected course and any courses referenced by saved reviews/history. Other bundled courses download when selected. Failed downloads keep the current practice intact; startup never treats a missing course chunk as corrupt progress. Backup validation still checks every exercise identity, including retired entries, using the same parser as native. A save from another tab during startup prevents opening an outdated writable store. Imported packs are already included in the backup and need no bundled-course download.

## Checks

```sh
npm test
npm run typecheck
npm run loom:check
npm run build
```

Tests cover accent tolerance and strictness, orange-letter feedback, Unicode matching, automatic advance, legacy progress compatibility, FSRS memory state and hint handling, queue priority, word/sentence isolation, exact-form text coverage, data validation, backup date hydration, non-English/RTL pairs, cloze boundary matching, all built-in course entries, and new-course backup compatibility. Browser checks verify Enter-only practice, mistakes pausing for correction, and accent feedback across automatic advances.

## Course packs

Use **Preferences & data → Get template**, edit the JSON, then **Import course pack**. A pack has a unique stable ID, source and target languages, attribution, and entries:

```json
{
  "schemaVersion": 1,
  "id": "fr-es-example",
  "title": "Espagnol : premiers mots",
  "source": { "code": "fr", "name": "Français" },
  "target": { "code": "es", "name": "Español", "direction": "ltr" },
  "description": "Apprendre avec des phrases courtes.",
  "attribution": "Original examples, CC0-1.0",
  "entries": [{
    "id": "water",
    "word": "agua",
    "meaning": "eau",
    "sentence": "Quiero agua.",
    "translation": "Je veux de l’eau.",
    "note": "Agua est un nom féminin.",
    "alternatives": ["Yo quiero agua."],
    "wordAlternatives": [],
    "frequencyRank": 253
  }]
}
```

`frequencyRank`, `alternatives`, `wordAlternatives`, and entry-level `attribution` are optional. If a rank describes a source lemma/family instead of the exact form, also supply `frequencyLemma` and explain the source in `attribution`. This affects ordering only; each written form keeps its own review and coverage credit. Missing-word exercises automatically match the entry’s word as a whole word in its sentence. Entries without such a match remain available in Words/Sentences. For an inflected form or repeated occurrence, add an optional `cloze` object, for example `"cloze": { "answer": "es", "occurrence": 2, "alternatives": [] }`. Occurrences are one-based; answers must match one whole word in the sentence. Cloze alternatives must be explicitly supplied and are not inherited from word or whole-sentence alternatives. Unranked entries follow ranked entries in their original order. Language codes use BCP 47; pack and entry IDs use letters, digits, underscores, and hyphens. Text is rendered as text, never executable HTML. Maximum import size is 10 MB and 10,000 entries. Importing an existing pack ID is rejected to protect progress; content-update migrations are future work. Explicit translation alternatives are accepted, but the app does not semantically grade arbitrary translations.

## Data and architecture

- `src/lib/learning.ts`: pure learning transitions, answer checking, FSRS adapter, queue, and coverage.
- `src/lib/storage.ts`: validated pack/backup import, storage loading, and exports.
- `src/data/courses.ts`: built-in course registry. `spanish.ts`, `ukrainian.ts`, and `georgian.ts` contain original teaching content and stable entry IDs.
- `src/lib/cloze.ts`: Unicode word-boundary matching for missing-word exercises.
- `src/lib/vocabulary.ts`: reusable vocabulary text index and live learning-status filtering for the web library.
- `src/data/spanish-frequency.json`: derived frequency ranks, separately licensed.
- `src/components/*.loom.tsx`: portable Loom components.
- `loom.tokens.ts` and `generated/`: source tokens and compiler output; never hand-edit generated files.
- `src/App.tsx`: browser UI; `src/styles.css`: responsive application shell.

Progress is stored under `lilt.progress.v1` in localStorage, separated by course ID, exercise mode, and entry ID. Exports include scheduling state and review events for future migration/optimization. Dates are ISO strings on disk and hydrated for scheduling. The prototype uses FSRS defaults; it does not yet fit personal parameters or sync across devices. Clearing browser storage removes local progress; export backups to keep it. Typography uses system fonts with no external font requests; speech availability and network behavior depend on the browser/OS.

Regenerate frequency ranks, if needed:

```sh
python3 -m venv .venv
.venv/bin/pip install wordfreq==3.1.1
.venv/bin/python scripts/frequency.py
```

See [research and roadmap](docs/research.md), [license](LICENSE), and [third-party notices](THIRD_PARTY_NOTICES.md). This repository contains the prototype, not a public deployment or a complete 80%-coverage course.

Entries may optionally specify `modes: ["word"]` or `modes: ["sentence", "cloze"]`. Vocabulary-only entries may leave sentence and translation empty; sentence-only entries do not create vocabulary cards. Omit `modes` for the original combined format.
