import { createEmptyCard, fsrs, Rating, type Grade } from 'ts-fsrs'
import type { Course, Event, Exercise, Mode, Progress } from './types'
import { clozeParts } from './cloze'
import { isReviewReady, type ReviewDeferrals } from './review-queue'

export const scheduler = fsrs({ request_retention: 0.9, enable_fuzz: false })
export const stages = ['Copy', 'Fill the gaps', 'Less help', 'Recall'] as const

// Course packs are immutable. Reuse segmentation and ordering across keystrokes,
// native refreshes, and statistics instead of rebuilding thousands of cards.
const exerciseCache = new WeakMap<Course, Partial<Record<Mode, Exercise[]>>>()
const historicalExerciseCache = new WeakMap<Course, Partial<Record<Mode, Exercise[]>>>()
export function exercises(course: Course, mode: Mode, options: { includeRetired?: boolean } = {}): Exercise[] {
  const cache = options.includeRetired ? historicalExerciseCache : exerciseCache
  const cached = cache.get(course)
  if (cached?.[mode]) return cached[mode]
  const result: Exercise[] = [...course.entries].sort((a, b) => (a.frequencyRank ?? Infinity) - (b.frequencyRank ?? Infinity)).flatMap(entry => {
    if (entry.retired && !options.includeRetired) return []
    if (entry.modes && !entry.modes.includes(mode)) return []
    const cloze = mode === 'cloze' ? clozeParts(entry, course.target.code) : undefined
    if (mode === 'cloze' && !cloze) return []
    return [{
    key: `${course.id}:${mode}:${entry.id}`, entry, mode,
    answer: cloze?.answer ?? (mode === 'word' ? entry.word : entry.sentence),
    prompt: mode === 'word' ? entry.meaning : entry.translation,
    alternatives: (mode === 'cloze' ? entry.cloze?.alternatives : mode === 'word' ? entry.wordAlternatives : entry.alternatives) ?? [],
    ...(cloze ? { context: { before: cloze.before, after: cloze.after } } : {}),
  }]
  })
  cache.set(course, { ...cached, [mode]: result })
  return result
}

export function initialProgress(now = new Date()): Progress {
  return { stage: 3, card: createEmptyCard(now), successes: 0, attempts: 0 }
}

// Normalization preserves spelling. Accent tolerance is a separate preference.
export function normalizeAnswer(text: string, locale = 'es'): string {
  const characters = [...text.normalize('NFC').toLocaleLowerCase(locale)]
  return characters.map((char, index) => {
    const before = characters[index - 1] ?? '', after = characters[index + 1] ?? ''
    const insideWord = /[\p{L}\p{M}\p{N}]/u.test(before) && /[\p{L}\p{M}\p{N}]/u.test(after)
    // Keyboard apostrophe styles are equivalent; removing a word's apostrophe
    // changes its spelling (for example, Ukrainian з'їсти).
    if (/[’‘ʼ']/u.test(char)) return insideWord ? "'" : ''
    if (/[-‐‑]/u.test(char)) return insideWord ? '-' : ' '
    if (/[‒–—―]/u.test(char)) return ' '
    // Sentence punctuation is optional, but numeric separators aren't: 3.14 ≠ 314.
    if (/[.,،]/u.test(char) && /\p{N}/u.test(before) && /\p{N}/u.test(after)) return char
    if (/[¿?¡!.,;:，。？！؛،…"«»‹›“”„‟()\[\]{}]/u.test(char)) return ''
    return char
  }).join('').replace(/\s+/gu, ' ').trim()
}
export function foldAccents(text: string): string {
  // Fold Latin diacritics only. Cyrillic ї/й/ё and Spanish ñ are distinct letters.
  // Stress marks may be omitted without accepting a different Cyrillic letter.
  return [...text.normalize('NFC')].map(char => /\p{Script=Latin}/u.test(char) && !/[ñÑ]/u.test(char) ? char.normalize('NFD').replace(/\p{M}/gu, '') : char === '\u0301' ? '' : char).join('')
}
export function isCorrect(input: string, exercise: Exercise, locale: string, strictAccents = false): boolean {
  const normalize = (text: string) => strictAccents ? normalizeAnswer(text, locale) : foldAccents(normalizeAnswer(text, locale))
  return [exercise.answer, ...exercise.alternatives].some(item => normalize(item) === normalize(input))
}
export function accentCorrection(input: string, exercise: Exercise, locale: string): { char: string; highlight: boolean }[] | null {
  const normalized = normalizeAnswer(input, locale)
  const expected = [exercise.answer, ...exercise.alternatives].find(item => foldAccents(normalizeAnswer(item, locale)) === foldAccents(normalized))
  if (!expected || normalizeAnswer(expected, locale) === normalized) return null
  const typed = [...normalized]
  let position = 0
  return [...normalizeAnswer(expected, locale)].map(char => ({ char, highlight: char !== typed[position++] }))
}

export function nextExercise(items: Exercise[], progress: Record<string, Progress>, now = new Date(), deferrals: ReviewDeferrals = {}): Exercise | undefined {
  const available = items.filter(item => (deferrals[item.key] ?? 0) <= +now)
  const due = available.filter(item => isReviewReady(progress[item.key], now))
    .sort((a, b) => progress[a.key].card.due.getTime() - progress[b.key].card.due.getTime())
  return due[0] ?? available.find(item => progress[item.key] && progress[item.key].stage < 3) ?? available.find(item => !progress[item.key])
}

export function recordAttempt(key: string, previous: Progress, correct: boolean, assisted: boolean, now: Date, grade: Grade = Rating.Good): { progress: Progress; event: Event } {
  // Old partially guided cards join the direct recall flow without losing history.
  const event: Event = { key, at: now.toISOString(), stage: 3, correct, assisted }
  const progress: Progress = { ...previous, stage: 3, attempts: previous.attempts + 1 }
  const rating = correct && !assisted ? grade : Rating.Again
  const scheduled = scheduler.next(previous.card, now, rating)
  progress.card = scheduled.card
  progress.successes += correct && !assisted ? 1 : 0
  event.rating = rating
  event.log = scheduled.log
  return { progress, event }
}

export function submitAnswer(exercise: Exercise, previous: Progress, input: string, options: { locale: string; strictAccents: boolean; assisted: boolean; reveal?: boolean; now: Date }) {
  const assisted = options.assisted || !!options.reveal || !input.trim()
  const correct = !options.reveal && !!input.trim() && isCorrect(input, exercise, options.locale, options.strictAccents)
  return { ...recordAttempt(exercise.key, previous, correct, assisted, options.now), correct, assisted, autoAdvance: correct }
}

// The first failed/revealed attempt already scheduled Again. Corrections are
// spelling practice, not additional reviews or evidence of independent recall.
export function submitCorrection(exercise: Exercise, previous: Progress, input: string, locale: string, strictAccents: boolean) {
  const correct = !!input.trim() && isCorrect(input, exercise, locale, strictAccents)
  return { progress: previous, event: null, correct, autoAdvance: correct }
}

export function coverage(text: string, course: Course, progress: Record<string, Progress>) {
  const known = new Set(course.entries.filter(entry => !entry.retired && (progress[`${course.id}:word:${entry.id}`]?.successes ?? 0) > 0).map(entry => normalizeAnswer(entry.word, course.target.code)))
  const tokens = [...new Intl.Segmenter(course.target.code, { granularity: 'word' }).segment(text)].filter(item => item.isWordLike && /\p{L}/u.test(item.segment))
  const matched = tokens.filter(item => known.has(normalizeAnswer(item.segment, course.target.code))).length
  return { total: tokens.length, matched, percent: tokens.length ? Math.round(matched / tokens.length * 100) : 0, tokens, known }
}
