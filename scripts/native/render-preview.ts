import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

if (process.platform !== 'darwin') throw new Error('Native previews require macOS and Xcode.')
const output = resolve(process.argv[2] ?? join(tmpdir(), 'lilt-native-previews'))
const temporary = mkdtempSync(join(tmpdir(), 'lilt-native-render-'))
const run = (args: string[]) => execFileSync('xcrun', args, { stdio: 'inherit' })
try {
  run(['swift', 'build', '--package-path', 'native', '--disable-sandbox'])
  const bin = execFileSync('xcrun', ['swift', 'build', '--package-path', 'native', '--show-bin-path'], { encoding: 'utf8' }).trim()
  const library = join(bin, 'libLiltCore.a')
  if (!existsSync(library)) throw new Error(`SwiftPM did not emit ${library}. Use the Xcode SwiftPM build system.`)
  const bundle = join(temporary, 'LiltRender.app', 'Contents')
  const resources = join(bundle, 'Resources')
  mkdirSync(resources, { recursive: true })
  mkdirSync(join(bundle, 'MacOS'))
  writeFileSync(join(bundle, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>LiltRender</string>
<key>CFBundleIdentifier</key><string>org.lilt.render</string>
<key>CFBundleName</key><string>LiltRender</string>
<key>CFBundlePackageType</key><string>APPL</string>
</dict></plist>
`)
  cpSync(join(bin, 'LiltNative_LiltCore.bundle'), join(resources, 'LiltNative_LiltCore.bundle'), { recursive: true })
  run(['actool', 'native/Sources/LiltApp/Generated/LoomColors.xcassets', '--compile', resources,
    '--platform', 'macosx', '--minimum-deployment-target', '14.0', '--target-device', 'mac'])
  const sourceDirectory = 'native/Sources/LiltApp'
  const sources = readdirSync(sourceDirectory, { recursive: true, encoding: 'utf8' })
    .filter(file => file.endsWith('.swift') && file !== 'LiltApp.swift')
    .sort().map(file => join(sourceDirectory, file))
  const binary = join(bundle, 'MacOS', 'LiltRender')
  run(['swiftc', '-parse-as-library', '-swift-version', '5', '-I', bin,
    'scripts/native/render-preview.swift', ...sources, library, '-framework', 'JavaScriptCore', '-o', binary])
  execFileSync(binary, [output], { stdio: 'inherit', timeout: 30_000 })
} finally { rmSync(temporary, { recursive: true, force: true }) }
