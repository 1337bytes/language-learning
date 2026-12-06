import { describe, expect, it } from 'vitest'
import { Rating } from 'ts-fsrs'
import { builtInCourses } from '../src/data/courses'
import { spanish } from '../src/data/spanish'
import { ukrainian } from '../src/data/ukrainian'
import { georgian } from '../src/data/georgian'
import { clozeParts } from '../src/lib/cloze'
import { coverage, exercises, foldAccents, initialProgress, isCorrect, recordAttempt } from '../src/lib/learning'
import { emptyStore, parseCourse, parseStore } from '../src/lib/storage'
import { modes } from '../src/lib/types'

const now = new Date('2026-11-15T12:00:00Z')

describe('missing-word exercises', () => {
  it('blanks one whole target word and keeps the rest of the sentence', () => {
    const item = exercises(spanish, 'cloze')[0]
    expect(item.answer).toBe('de')
    expect(item.context).toEqual({ before: 'Soy ', after: ' México.' })
    expect(item.prompt).toBe('I am from Mexico.')
    expect(isCorrect('de', item, 'es')).toBe(true)
    expect(isCorrect('Soy de México', item, 'es')).toBe(false)
  })
  it('never hides substrings inside another word', () => {
    const entry = { ...spanish.entries[0], word: 'a', sentence: 'Voy a casa.' }
    expect(clozeParts(entry, 'es')).toEqual({ before: 'Voy ', answer: 'a', after: ' casa.' })
    expect(clozeParts({ ...entry, sentence: 'Mi casa.' }, 'es')).toBeUndefined()
  })
  it('supports a selected repeated occurrence and an inflected answer', () => {
    const entry = { ...spanish.entries[0], word: 'ser', sentence: 'Es lo que es.', cloze: { answer: 'es', occurrence: 2 } }
    expect(clozeParts(entry, 'es')).toEqual({ before: 'Es lo que ', answer: 'es', after: '.' })
    expect(parseCourse({ ...spanish, entries: [entry] }).entries[0].cloze?.answer).toBe('es')
  })
  it('skips imported entries without a matching form rather than showing a false blank', () => {
    const course = { ...spanish, entries: [{ ...spanish.entries[0], word: 'ser', sentence: 'Es bueno.' }] }
    expect(exercises(course, 'word')).toHaveLength(1)
    expect(exercises(course, 'cloze')).toHaveLength(0)
  })
  it('validates explicit cloze specifications and their alternatives', () => {
    for (const cloze of [{ answer: 'missing' }, { answer: 'de', occurrence: 0 }, { answer: 'de', alternatives: [5] }]) {
      expect(() => parseCourse({ ...spanish, entries: [{ ...spanish.entries[0], cloze }] })).toThrow()
    }
    const course = { ...spanish, entries: [{ ...spanish.entries[0], cloze: { answer: 'de', alternatives: ['desde'] } }] }
    expect(isCorrect('desde', exercises(course, 'cloze')[0], 'es')).toBe(true)
  })
  it('starts with a blank and schedules contextual recall independently', () => {
    const exercise = exercises(spanish, 'cloze')[0]
    const initial = initialProgress(now)
    expect(initial.stage).toBe(3)
    const result = recordAttempt(exercise.key, initial, true, false, now)
    expect(result.event.rating).toBe(Rating.Good)
    expect(result.progress.card.reps).toBe(1)
    expect(new Set(modes.map(mode => exercises(spanish, mode)[0].key)).size).toBe(3)
    expect(coverage('de', spanish, { [exercise.key]: result.progress }).matched).toBe(0)
  })
  it('never credits a revealed or audio-assisted missing word as successful recall', () => {
    const exercise = exercises(spanish, 'cloze')[0]
    const result = recordAttempt(exercise.key, initialProgress(now), true, true, now, Rating.Easy)
    expect(result.event.rating).toBe(Rating.Again)
    expect(result.progress.successes).toBe(0)
  })
})

describe('Ukrainian and Georgian courses', () => {
  it('ships the requested language directions with expanded vocabulary', () => {
    expect([ukrainian.source.code, ukrainian.target.code]).toEqual(['ru', 'uk'])
    expect([georgian.source.code, georgian.target.code]).toEqual(['en', 'ka'])
    expect(exercises(ukrainian, 'word').length).toBeGreaterThanOrEqual(1000)
    expect(exercises(georgian, 'word').length).toBeGreaterThanOrEqual(1000)
    expect(exercises(ukrainian, 'word').every(item => /[А-Яа-яЁё]/u.test(item.prompt))).toBe(true)
    expect(exercises(ukrainian, 'sentence').every(item => /[А-Яа-яЁё]/u.test(item.prompt))).toBe(true)
  })
  it('provides valid cloze contexts and grades every canonical answer', () => {
    for (const course of builtInCourses) {
      expect(parseCourse(course)).toBe(course)
      expect(exercises(course, 'cloze').length).toBeGreaterThanOrEqual(500)
      for (const mode of modes) for (const item of exercises(course, mode)) {
        expect(isCorrect(item.answer, item, course.target.code, true)).toBe(true)
        if (item.context) expect(item.context.before + item.answer + item.context.after).toBe(item.entry.sentence)
      }
    }
  })
  it('preserves distinct Cyrillic letters in forgiving mode', () => {
    const eat = exercises(ukrainian, 'word').find(item => item.answer === 'їсти')!
    const mine = exercises(ukrainian, 'word').find(item => item.answer === 'мій')!
    expect(isCorrect('істи', eat, 'uk')).toBe(false)
    expect(isCorrect('міи', mine, 'uk')).toBe(false)
    expect(isCorrect('їсти', eat, 'uk')).toBe(true)
    expect(foldAccents('й ї ё ñ')).toBe('й ї ё ñ')
    expect(foldAccents('café')).toBe('cafe')
  })
  it('does not accept a different Georgian letter or Latin lookalike', () => {
    const coffee = exercises(georgian, 'word').find(item => item.answer === 'ყავა')!
    expect(isCorrect('ქავა', coffee, 'ka')).toBe(false)
    expect(isCorrect('ყავა', coffee, 'ka')).toBe(true)
    expect(isCorrect('kava', coffee, 'ka')).toBe(false)
  })
  it('restores both new built-in courses and cloze scheduling states', () => {
    for (const course of [ukrainian, georgian]) {
      const store = emptyStore()
      store.activeCourse = course.id
      const item = exercises(course, 'cloze')[0]
      const result = recordAttempt(item.key, initialProgress(now), true, false, now)
      store.progress[item.key] = result.progress
      store.events.push(result.event)
      const restored = parseStore(JSON.parse(JSON.stringify(store)))
      expect(restored.activeCourse).toBe(course.id)
      expect(restored.progress[item.key].card.due).toEqual(result.progress.card.due)
    }
  })
  it('keeps existing Spanish backups compatible', () => {
    const store = emptyStore()
    const item = exercises(spanish, 'word')[0]
    store.progress[item.key] = { ...initialProgress(now), stage: 0 }
    expect(parseStore(JSON.parse(JSON.stringify(store))).progress[item.key].stage).toBe(0)
  })
})
