import { defineTokens } from '@loom/compiler'
export default defineTokens({
  seeds: { accent: '#315da8', neutral: '#74777c', success: '#39755b', warning: '#ae5700' },
  colors: {
    surface: { from: 'neutral', tone: 100, comment: 'Cards, inputs, and primary reading surface.' }, surfaceRaised: { from: 'neutral', tone: 98, comment: 'Application canvas and secondary surface.' },
    textPrimary: { from: 'neutral', tone: 18, comment: 'Primary text.' }, textMuted: { from: 'neutral', tone: 42, comment: 'Supporting text.' },
    separator: { from: 'neutral', tone: 88, comment: 'Control and section borders.' }, accent: { from: 'accent', tone: 40, comment: 'Primary actions and keyboard focus.' },
    accentSoft: { from: 'accent', tone: 96, comment: 'Selected navigation and controls.' }, onAccent: { from: 'accent', tone: 100, comment: 'Text on accent.' },
    success: { from: 'success', tone: 35, comment: 'Correct answers.' }, successSoft: { from: 'success', tone: 97, comment: 'Correct answer background.' },
    warning: { from: 'warning', tone: 40, comment: 'Accent corrections and retry feedback.' }, warningSoft: { from: 'warning', tone: 97, comment: 'Retry and warning backgrounds.' },
  },
  contrast: [['textPrimary', 'surface', 4.5], ['textMuted', 'surface', 4.5], ['onAccent', 'accent', 4.5]],
  spacing: { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48 },
  radius: { sm: 4, md: 6, lg: 8, full: 999 },
  typography: {
    display: { size: 32, line: 44, weight: 500 }, title: { size: 24, line: 32, weight: 600 },
    headline: { size: 16, line: 24, weight: 600 }, body: { size: 16, line: 26, weight: 400 },
    callout: { size: 14, line: 22, weight: 400 }, caption: { size: 12, line: 18, weight: 500 },
    label: { size: 13, line: 20, weight: 500 }, footnote: { size: 11, line: 16, weight: 400 },
  },
})
