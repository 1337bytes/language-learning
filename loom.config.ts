import { defineConfig } from '@loom/compiler'
export default defineConfig({
  tokens: './loom.tokens.ts', components: './src/components/**/*.loom.tsx',
  out: { generated: './generated', ir: './.loom', web: './dist/loom' },
  web: { cnImport: '@/lib/utils', componentDir: 'src/components/generated' },
  swiftui: {
    out: 'native/Sources/LiltApp/Generated',
    darkColors: {
      surface: '#1c2027', surfaceRaised: '#14171c', textPrimary: '#edf0f5', textMuted: '#a5adb9', separator: '#343b47',
      accent: { seed: 'accent', step: '400' }, accentSoft: '#202e45', onAccent: { seed: 'accent', step: '900' },
      success: { seed: 'success', step: '300' }, successSoft: { seed: 'success', step: '900' },
      warning: { seed: 'warning', step: '300' }, warningSoft: { seed: 'warning', step: '900' },
    },
  },
})
