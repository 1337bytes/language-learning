import { describe, expect, it } from 'vitest'
import { Rating } from 'ts-fsrs'
import { spanish } from '../src/data/spanish'
import { accentCorrection, coverage, exercises, initialProgress, isCorrect, nextExercise, recordAttempt, submitAnswer } from '../src/lib/learning'
import { emptyStore, parseCourse, parseStore } from '../src/lib/storage'
import type { Course, Exercise, Progress } from '../src/lib/types'

const now = new Date('2026-11-15T12:00:00Z')
const words = exercises(spanish, 'word')
const accented = words.find(item => item.answer === 'sí')!
const sentence = exercises(spanish, 'sentence').find(item => item.entry.word === 'hola')!
const exercise = (answer: string): Exercise => ({ ...words[0], answer })

describe('answer checking', () => {
  it('accepts omitted accents by default and highlights only the changed letter', () => {
    expect(isCorrect('si', accented, 'es')).toBe(true)
    expect(accentCorrection('si', accented, 'es')).toEqual([{ char: 's', highlight: false }, { char: 'í', highlight: true }])
  })
  it('requires accents in strict mode and handles decomposed Unicode', () => {
    expect(isCorrect('si', accented, 'es', true)).toBe(false)
    expect(isCorrect('si\u0301', accented, 'es', true)).toBe(true)
  })
  it('ignores case, punctuation, and extra whitespace', () => {
    expect(isCorrect('  HOLA   como estas  ', sentence, 'es')).toBe(true)
    expect(isCorrect('¡HOLA, CÓMO ESTÁS!', sentence, 'es', true)).toBe(true)
  })
  it('preserves ñ even when accents are optional', () => {
    expect(isCorrect('manana', exercise('mañana'), 'es')).toBe(false)
    expect(isCorrect('mañana', exercise('mañana'), 'es')).toBe(true)
  })
  it('does not accept unrelated answers or typos', () => {
    expect(isCorrect('se', accented, 'es')).toBe(false)
    expect(isCorrect('', accented, 'es')).toBe(false)
  })
  it('supports explicit translation alternatives and their accent feedback', () => {
    const alternate = { ...exercise('Quiero café.'), alternatives: ['Me gustaría un café.'] }
    expect(isCorrect('me gustaria un cafe', alternate, 'es')).toBe(true)
    expect(accentCorrection('me gustaria un cafe', alternate, 'es')?.filter(item => item.highlight).map(item => item.char)).toEqual(['í', 'é'])
    expect(accentCorrection('Quiero café', alternate, 'es')).toBeNull()
  })
})

describe('direct recall and scheduling', () => {
  it('starts immediately in recall, with missing-word mode as the default', () => {
    expect(initialProgress(now).stage).toBe(3)
    expect(emptyStore().mode).toBe('cloze')
  })
  it('moves legacy unfinished practice to direct recall without losing its history', () => {
    const old = { ...initialProgress(now), stage: 1 as const, attempts: 2 }
    const result = recordAttempt(words[0].key, old, true, false, now)
    expect(result.progress.stage).toBe(3)
    expect(result.progress.attempts).toBe(3)
    expect(result.progress.card.reps).toBe(1)
    expect(old.stage).toBe(1)
    expect(old.card.reps).toBe(0)
  })
  it('grades a correct answer and selects the next card in one submission', () => {
    const item = words[0]
    const result = submitAnswer(item, initialProgress(now), item.answer, { locale: 'es', strictAccents: false, assisted: false, now })
    expect(result.autoAdvance).toBe(true)
    expect(result.event.rating).toBe(Rating.Good)
    expect(nextExercise(words, { [item.key]: result.progress }, now)?.key).toBe(words[1].key)
  })
  it('keeps a wrong or revealed answer on screen and schedules Again immediately', () => {
    const options = { locale: 'es', strictAccents: false, assisted: false, now }
    for (const result of [submitAnswer(words[0], initialProgress(now), 'wrong', options), submitAnswer(words[0], initialProgress(now), '', options), submitAnswer(words[0], initialProgress(now), 'de', { ...options, reveal: true })]) {
      expect(result.autoAdvance).toBe(false)
      expect(result.event.rating).toBe(Rating.Again)
      expect(result.progress.card.reps).toBe(1)
      expect(result.progress.successes).toBe(0)
    }
  })
  it('advances accepted missing accents, but pauses when strict spelling fails', () => {
    const options = { locale: 'es', strictAccents: false, assisted: false, now }
    expect(submitAnswer(accented, initialProgress(now), 'si', options).autoAdvance).toBe(true)
    expect(submitAnswer(accented, initialProgress(now), 'si', { ...options, strictAccents: true }).autoAdvance).toBe(false)
  })
  it('advances correct audio-assisted answers without giving recall credit', () => {
    const result = submitAnswer(words[0], initialProgress(now), 'de', { locale: 'es', strictAccents: false, assisted: true, now })
    expect(result.autoAdvance).toBe(true)
    expect(result.progress.successes).toBe(0)
    expect(result.event.rating).toBe(Rating.Again)
  })
  it('schedules independent recall with actual FSRS memory state', () => {
    const progress = { ...initialProgress(now), stage: 3 as const }
    const result = recordAttempt(words[0].key, progress, true, false, now, Rating.Good)
    expect(result.progress.card.reps).toBe(1)
    expect(result.progress.card.stability).toBeGreaterThan(0)
    expect(result.progress.card.due.getTime()).toBeGreaterThan(now.getTime())
    expect(result.progress.successes).toBe(1)
    expect(result.event.log?.rating).toBe(Rating.Good)
  })
  it('records revealed/audio-assisted recall as Again even if the typed answer is correct', () => {
    const progress = { ...initialProgress(now), stage: 3 as const }
    const result = recordAttempt(words[0].key, progress, true, true, now, Rating.Easy)
    expect(result.event.rating).toBe(Rating.Again)
    expect(result.progress.successes).toBe(0)
  })
  it('uses distinct FSRS schedules for hard and easy responses', () => {
    const progress = { ...initialProgress(now), stage: 3 as const }
    const hard = recordAttempt(words[0].key, progress, true, false, now, Rating.Hard)
    const easy = recordAttempt(words[0].key, progress, true, false, now, Rating.Easy)
    expect(easy.progress.card.due.getTime()).toBeGreaterThan(hard.progress.card.due.getTime())
  })
  it('prioritizes due reviews over unfinished and new items', () => {
    const progress: Record<string, Progress> = {
      [words[0].key]: { ...initialProgress(now), stage: 1 },
      [words[5].key]: { ...initialProgress(now), stage: 3 },
    }
    expect(nextExercise(words, progress, now)?.key).toBe(words[5].key)
    progress[words[5].key].card.due = new Date(now.getTime() + 86400000)
    expect(nextExercise(words, progress, now)?.key).toBe(words[0].key)
  })
  it('returns no item when all reviews are in the future', () => {
    const progress = { ...initialProgress(now), stage: 3 as const, card: { ...initialProgress(now).card, due: new Date(now.getTime() + 60000) } }
    expect(nextExercise([words[0]], { [words[0].key]: progress }, now)).toBeUndefined()
  })
  it('orders new words by measured frequency and isolates word and sentence progress', () => {
    expect(words[0].answer).toBe('de')
    expect(words[1].answer).toBe('la')
    expect(words[0].key).not.toBe(exercises(spanish, 'sentence')[0].key)
  })
})

describe('measured text coverage', () => {
  it('counts token occurrences without crediting copied words or sentence cards', () => {
    const word = words.find(item => item.answer === 'casa')!
    const progress = { [word.key]: { ...initialProgress(now), successes: 1 } }
    expect(coverage('Casa, casa nueva.', spanish, progress)).toMatchObject({ total: 3, matched: 2, percent: 67 })
    expect(coverage('casa', spanish, { [word.key]: initialProgress(now) }).percent).toBe(0)
    expect(coverage('casa', spanish, { [word.key.replace(':word:', ':sentence:')]: progress[word.key] }).percent).toBe(0)
    expect(coverage('123 !!', spanish, progress)).toMatchObject({ total: 0, percent: 0 })
  })
})

describe('portable data and validation', () => {
  it('round-trips progress with dates and strictness preference', () => {
    const store = emptyStore()
    store.strictAccents = true
    const result = recordAttempt(words[0].key, { ...initialProgress(now), stage: 3 }, true, false, now)
    store.progress[words[0].key] = result.progress
    store.events.push(result.event)
    const restored = parseStore(JSON.parse(JSON.stringify(store)))
    expect(restored.progress[words[0].key].card.due).toBeInstanceOf(Date)
    expect(restored.progress[words[0].key].card.last_review).toEqual(now)
    expect(restored.strictAccents).toBe(true)
    expect(restored.events).toHaveLength(1)
  })
  it('migrates older backups to forgiving accents and direct missing-word practice', () => {
    const { strictAccents: _, mode: __, ...old } = emptyStore()
    expect(parseStore(old).strictAccents).toBe(false)
    expect(parseStore(old).mode).toBe('cloze')
  })
  it('rejects invalid dates, foreign progress, and non-numeric goals', () => {
    const store = emptyStore()
    store.progress[words[0].key] = initialProgress(now)
    const serialized = JSON.parse(JSON.stringify(store))
    serialized.progress[words[0].key].card.due = 'yesterday-ish'
    expect(() => parseStore(serialized)).toThrow('date')
    expect(() => parseStore({ ...emptyStore(), progress: { unknown: initialProgress(now) } })).toThrow()
    expect(() => parseStore({ ...emptyStore(), goal: '10' })).toThrow()
  })
  it('supports arbitrary source and target language packs, including RTL', () => {
    const course: Course = { ...spanish, id: 'fr-ar', source: { code: 'fr', name: 'Français' }, target: { code: 'ar', name: 'العربية', direction: 'rtl' }, entries: [{ id: 'one', word: 'مرحبا', meaning: 'bonjour', sentence: 'مرحبا بك', translation: 'Bienvenue', note: 'Salutation' }] }
    expect(parseCourse(course).source.code).toBe('fr')
    expect(exercises(course, 'sentence')[0].answer).toBe('مرحبا بك')
  })
  it('rejects malformed courses, duplicate IDs, invalid locales, and alternatives', () => {
    expect(() => parseCourse({ ...spanish, entries: [spanish.entries[0], spanish.entries[0]] })).toThrow()
    expect(() => parseCourse({ ...spanish, target: { code: 'not_a_locale', name: 'Invalid' } })).toThrow()
    expect(() => parseCourse({ ...spanish, entries: [{ ...spanish.entries[0], alternatives: [42] }] })).toThrow()
    expect(() => parseCourse({ ...spanish, id: '__proto__' })).toThrow()
  })
  it('validates the expanded pack and vocabulary frequency ranks', () => {
    expect(parseCourse(spanish).entries.length).toBeGreaterThan(2000)
    expect(exercises(spanish, 'word').every(item => Number.isInteger(item.entry.frequencyRank) && item.entry.frequencyRank! > 0)).toBe(true)
    for (const mode of ['word', 'sentence'] as const) for (const item of exercises(spanish, mode)) expect(isCorrect(item.answer, item, 'es', true)).toBe(true)
  })
})
