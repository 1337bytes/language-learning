# Lilt

- This is a standalone project consuming the sibling Loom checkout. Do not change Loom to make application features work.
- Keep portable visual components in `src/components/*.loom.tsx` using `@loom/primitives`. Use token names for styling. Forms and application state belong in the React or native SwiftUI shell.
- Never edit `generated/` by hand. Use `npm run loom:tokens`; validate portable components with `npm run loom:check`.
- Start directly with recall. A correct Enter submission saves once and advances immediately; mistakes/reveals remain editable. Enter checks the correction and advances if correct; retries must never add reviews or success credit or alter the first Again schedule. Provide an explicit skip action. No mandatory copy stages or rating clicks. Keep the input focused and accepted accent corrections visible above the next question.
- Corrected/skipped mistakes stay out of the automatic queue for at least one minute in the current session. Keep this pacing separate from persisted FSRS data; manual vocabulary practice may override it. Refreshes must not replace the question being typed, and next-review UI must account for the session hold.
- Missing-word mode tests contextual recall on its own FSRS card; never credit it as whole-word or sentence recall. Revealing an answer or hearing it remains assistance in every mode. Preserve legacy guided histories when migrating unfinished cards.
- Accents are optional by default, corrected letters are orange, and strictness is a persisted user preference. Preserve ñ as a distinct letter.
- Keep language pairs and exercise keys generic. Never let sentence practice silently mark its constituent words known.
- Preserve corpus provenance and separate data licenses. Do not invent coverage claims or frequency ranks.
- Run `npm test`, `npm run loom:check`, and `npm run build` for changes to learning behavior or data contracts.

- Native sources live in `native/`. Keep learning transitions shared through `src/lib/native.ts`; do not fork FSRS or answer grading in Swift. Regenerate native code with `npm run native:generate`, check drift with `npm run native:check`, and regenerate the Xcode project with `npm run native:project` after adding files. Use Loom’s upstream SwiftUI backend; configure output and dark roles in `loom.config.ts`. Unsupported Loom IR must fail generation. Run Swift tests and build both native targets for native changes.
