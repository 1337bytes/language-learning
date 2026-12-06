import { describe, expect, it } from 'vitest'
import { ukrainian } from '../src/data/ukrainian'
import { coverage, exercises, initialProgress, recordAttempt } from '../src/lib/learning'
import { createNativeSession } from '../src/lib/native'
import { emptyStore, parseCourse, parseStore } from '../src/lib/storage'
import type { Course } from '../src/lib/types'

const retiredId = 'uk-tatoeba-10138041'
const canonicalId = 'uk-tatoeba-10138042'
const now = new Date('2026-11-21T12:00:00Z')
const oldKey = `${ukrainian.id}:sentence:${retiredId}`

function oldBackup() {
  const store = { ...emptyStore(), activeCourse: ukrainian.id, mode: 'sentence' as const }
  for (const mode of ['sentence', 'cloze'] as const) {
    const key = `${ukrainian.id}:${mode}:${retiredId}`
    const attempt = recordAttempt(key, initialProgress(now), mode === 'sentence', false, now)
    store.progress[key] = attempt.progress
    store.events.push(attempt.event)
  }
  return JSON.stringify(store)
}

describe('reviewed content retirement', () => {
  it('keeps old identities for history while excluding them from practice in either cache order', () => {
    for (const mode of ['sentence', 'cloze'] as const) {
      const active = exercises(ukrainian, mode)
      const historical = exercises(ukrainian, mode, { includeRetired: true })
      expect(active.some(item => item.entry.id === retiredId)).toBe(false)
      expect(historical.find(item => item.entry.id === retiredId)?.entry.retired).toContain('incorrect case')
      expect(historical.find(item => item.entry.id === retiredId)?.entry.sentence).toBe('В якому міста воні живе?')
      expect(exercises(ukrainian, mode)).toBe(active)
      expect(exercises(ukrainian, mode, { includeRetired: true })).toBe(historical)
      expect(active.some(item => item.entry.id === canonicalId)).toBe(true)
    }
    const copy = { ...ukrainian }
    exercises(copy, 'sentence', { includeRetired: true })
    expect(exercises(copy, 'sentence').some(item => item.entry.id === retiredId)).toBe(false)
  })

  it('restores every old schedule and event without transferring success to the replacement', () => {
    const backup = oldBackup()
    const restored = parseStore(JSON.parse(backup))
    expect(JSON.parse(JSON.stringify(restored))).toEqual(JSON.parse(backup))
    expect(restored.progress[oldKey].card.due).toBeInstanceOf(Date)
    expect(restored.progress[`${ukrainian.id}:sentence:${canonicalId}`]).toBeUndefined()
  })

  it('keeps native history visible but prevents queued or manual practice of retired entries', () => {
    const session = createNativeSession(() => new Date(+now + 24 * 60 * 60 * 1000))
    const send = (request: object) => JSON.parse(session.dispatch(JSON.stringify(request)))
    const restored = send({ action: 'restore', value: oldBackup() })
    expect(restored.error).toBeUndefined()
    expect(restored.snapshot.active.key).not.toBe(oldKey)
    expect(restored.snapshot.vocabulary.some((item: { key: string }) => item.key === oldKey)).toBe(false)
    expect(restored.snapshot.due).toBe(0)
    expect(restored.snapshot.learned).toBe(0)
    expect(restored.snapshot.history).toContainEqual(expect.objectContaining({ answer: 'В якому міста воні живе?', result: 'Correct · Retired' }))
    expect(send({ action: 'practice', value: oldKey }).error).toBe('Exercise not found.')
    expect(send({ action: 'refresh' }).storeJSON).toBe(restored.storeJSON)
  })

  it('validates retirement reasons and excludes retired word credit from coverage', () => {
    const course: Course = { ...ukrainian, id: 'retired-word-pack', entries: [{ id: 'old', modes: ['word'], word: 'слово', meaning: 'слово', sentence: '', translation: '', note: 'Old example.', retired: 'Reviewed error.' }] }
    expect(parseCourse(course)).toEqual(course)
    expect(exercises(course, 'word')).toEqual([])
    const key = `${course.id}:word:old`
    const progress = { [key]: recordAttempt(key, initialProgress(now), true, false, now).progress }
    expect(coverage('слово', course, progress).matched).toBe(0)
    for (const retired of ['', '  ', false, {}, 'a'.repeat(2001)]) {
      expect(() => parseCourse({ ...course, entries: [{ ...course.entries[0], retired }] })).toThrow('review reason')
    }
  })
})
