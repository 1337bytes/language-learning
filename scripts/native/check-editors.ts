import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

if (process.platform !== 'darwin') throw new Error('Native editor checks require macOS and Xcode.')
const directory = mkdtempSync(join(tmpdir(), 'lilt-editor-checks-'))
try {
  const binary = join(directory, 'EditorChecks')
  execFileSync('xcrun', ['swiftc', '-parse-as-library', '-swift-version', '5',
    'scripts/native/check-editors.swift',
    'native/Sources/LiltApp/AnswerField.swift',
    'native/Sources/LiltApp/SentenceAnswerField.swift',
    'native/Sources/LiltApp/Generated/LoomTokens.swift', '-o', binary], { stdio: 'inherit' })
  execFileSync(binary, [], { stdio: 'inherit', timeout: 30_000 })
} finally { rmSync(directory, { recursive: true, force: true }) }
