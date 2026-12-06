# Lilt for iOS and macOS

A native SwiftUI app with a focused, keyboard-friendly practice screen. The native shell follows the web layout and Loom design tokens: a course sidebar on macOS, bordered practice and summary cards, compact mode tabs, blue actions, and consistent vocabulary, progress, and preference panels. The app explicitly keeps a dark appearance, with generated dark color assets. On narrow layouts the daily summary moves below practice; iOS retains native tab navigation. It includes Spanish from English, Ukrainian from Russian, and Georgian from English; word, missing-word, and sentence practice; vocabulary search; progress; native speech; and JSON course/backup import and export.

When the macOS practice area is 720pt tall or less, the heading, prompt padding, and card spacing become compact. Below 600pt of practice space, the redundant page heading is omitted to keep correction actions visible. The same Loom spacing tokens are used on iOS. Text still follows Dynamic Type, controls keep their normal sizes, and long content remains scrollable.

Requires iOS 17+ or macOS 14+, Xcode, Node 22.12+, and XcodeGen. The project follows Zkool Till's separate Swift core/app structure and XcodeGen configuration. It does not depend on Till.

## Open and run

From the Lilt repository root:

```sh
npm ci
npm run native:project
open native/Lilt.xcodeproj
```

Choose **LiltMac → My Mac** or **LiltIOS → an iPhone/iPad simulator**, then Run. To install on a physical device, select your signing team in the iOS target's Signing & Capabilities settings. No signing identity, provisioning profile, or account is committed.

If your active developer directory points at Command Line Tools, prefix the build commands with `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer` (adjust to your Xcode installation).

```sh
cd native
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild \
  -project Lilt.xcodeproj -scheme LiltMac -destination 'platform=macOS' \
  -derivedDataPath build CODE_SIGNING_ALLOWED=NO build

DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild \
  -project Lilt.xcodeproj -scheme LiltIOS -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath build CODE_SIGNING_ALLOWED=NO build
```

The local macOS build is `native/build/Build/Products/Debug/Lilt.app`. This is a development build, not a notarized distribution. Simulator builds are under `native/build/Build/Products/Debug-iphonesimulator/`.

## Shared code

- `src/components/*.loom.tsx` remains the source for **ClozePrompt, PracticePrompt, and Metric**. Loom extracts IR; its upstream `gen swiftui` backend emits actual SwiftUI views in `Sources/LiltApp/Generated/`. The app instantiates these generated views. ClozePrompt composes PracticePrompt in both web and generated SwiftUI, keeping their typography and layout shared.
- The sibling Loom compiler now owns SwiftUI generation. `scripts/native/build.ts` calls `runGenSwiftUI`; `loom.config.ts` supplies the output directory and complete dark color roles. The backend supports stacks, text, native buttons, spacers/dividers, typed props, conditional visibility, and closed token variants. Unsupported IR fails generation before writing. See [Loom’s SwiftUI documentation](../../loom/docs/swiftui.md) for the supported subset. The old app-local emitter has been removed.
- `loom.tokens.ts` and the generated palette drive native spacing, radii, type sizes/weights/leading, and light colors. Generated asset catalogs also supply a native dark appearance. Native text scales with Dynamic Type; empty prompt text is omitted so it does not add a stack gap. `LiltStyle.swift` supplies shared native card, button, divider, badge, and progress styles against the same tokens. Navigation, text entry, menus, sheets, file dialogs, and speech are hand-authored platform controls.
- `src/lib/native.ts` adapts the existing TypeScript learning functions to a JSON API. The build bundles it with the same pinned `ts-fsrs` into `LiltCore/Resources/engine.js`. `LearningEngine.swift` executes that local bundle in Apple's JavaScriptCore. **No WKWebView, server, remote script, or separate FSRS port is involved.**
- Correct Return submissions save once and advance. Wrong/revealed answers stay editable; correcting them preserves the initial failed review without adding credit. Audio counts as assistance. Accents are optional by default, orange corrections remain visible, and distinct letters are preserved.
- Sentence answers use a wrapping editor that grows from two to five lines, then scrolls. Return still checks the answer; word and missing-word answers retain a single-line field.
- The shared grader accepts omitted quotation marks and sentence dashes. It preserves apostrophes/hyphens inside words, numeric separators, and symbols; ordinary apostrophe keyboard styles are equivalent. The bundled-engine tests verify that punctuation-free answers advance and count exactly once.

Regenerate after changing shared components, tokens, course data, or learning code:

```sh
npm run native:generate
npm run native:check    # fails if checked-in native output has drifted
```

After changing the sibling compiler checkout, reinstall the local `@loom/compiler` dependency (npm copies it with this project’s `install-links=true` setting). A clean `npm ci` includes the latest local compiler source.

Run `npm run native:project` when native source files are added or removed so XcodeGen updates the checked-in project. Generated files are committed and never hand-edited. The book app icon is code-drawn; regenerate it separately with `xcrun swift scripts/native/icon.swift` from the repository root.

Corrected or skipped mistakes stay out of the automatic queue for at least one minute in the current session, so a slow correction cannot immediately repeat the same card. This does not change the original FSRS schedule, review history, or success credit. Manual vocabulary practice can still open the item; restarting or restoring a backup starts a fresh session.

## Progress and privacy

Native progress uses the same version-1 JSON format as web backups. Export from the web's Preferences & data page, then restore through native Preferences (or reverse the process). Restore asks before replacing current progress. Importing an invalid backup leaves existing state intact.

Native storage is an atomically written `Lilt/progress.json` file in the app's Application Support directory (inside its container when sandboxed). A load failure preserves the original file and disables overwriting it until a valid backup is restored. A save failure is shown with an export option. The app does not automatically read browser localStorage or sync devices.

Practice and scheduling work offline. Voice availability depends on the installed system voices. The bundled courses are starter sets, not a complete 80%-coverage curriculum. The included notices retain corpus attribution and ts-fsrs's MIT license.

For isolated UI checks, launch with `--demo`; all progress stays in memory. Builds with the bundle ID `org.lilt.language.preview` also use this mode, making it possible to inspect a second app without altering normal practice.

## Verification

```sh
npm test
npm run native:check
npm run build
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer npm run native:editors:check
cd native
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer swift test --disable-sandbox
```

The Swift integration tests run the actual bundled engine inside JavaScriptCore, covering all courses and modes, correct-answer advance, repeated corrections without extra reviews, accents, hint grading, failed imports, backup hydration, separate word coverage, and atomic disk persistence. TypeScript tests additionally compare native results with the web FSRS transition. Generator regression tests live upstream in Loom and include an opt-in Apple SDK compile test.

`native:editors:check` compiles the actual AppKit editor sources into a temporary test executable and hosts the sentence field in a private window that is never shown. It checks wrapping, two-to-five-line sizing, scrolling, window-width changes, selection-aware character insertion, Undo, Return submission, IME composition, and clearing undo history between questions. This requires macOS with Xcode and complements, rather than replaces, visual and device-level interaction checks.

Render the actual macOS SwiftUI screens without opening windows or changing saved progress:

```sh
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer npm run native:preview
# Optional destination (defaults to lilt-native-previews in the system temporary directory):
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer npm run native:preview -- /tmp/lilt-previews
```

The preview command checks generated output, builds LiltCore with Xcode's SwiftPM build system, compiles the current native views and color catalog into an isolated temporary app, and renders five PNGs: desktop, minimum-window cloze, the longest Spanish sentence, Georgian character keys, and Ukrainian correction. All models use in-memory demo state. Temporary build files are removed; PNGs remain at the printed paths. These are real AppKit/SwiftUI renders, but do not verify iOS keyboard behavior or live window interactions.
