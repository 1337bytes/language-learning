import { describe, expect, it } from 'vitest'
import { createNativeSession } from '../src/lib/native'
import { emptyStore, parseStore } from '../src/lib/storage'
import { exercises, initialProgress, submitAnswer } from '../src/lib/learning'
import { spanish } from '../src/data/spanish'

const now = new Date('2026-11-20T12:00:00.000Z')
const session = () => {
  const engine = createNativeSession(() => now)
  return (action: string, values: Record<string, unknown> = {}) => JSON.parse(engine.dispatch(JSON.stringify({ action, ...values })))
}
describe('native session shares web learning behavior', () => {
  it('produces exactly the web FSRS result and a compatible backup', () => {
    const send = session(), first = send('refresh').snapshot.active
    const native = send('submit', { answer: first.answer })
    const web = submitAnswer(exercises(spanish, 'cloze')[0], initialProgress(now), first.answer, { locale: 'es', strictAccents: false, assisted: false, now })
    const restored = parseStore(JSON.parse(native.storeJSON))
    expect(restored.progress[first.key]).toEqual(web.progress)
    expect(restored.events[0]).toEqual(JSON.parse(JSON.stringify(web.event)))
    expect(native.snapshot.active.key).not.toBe(first.key)
    expect(native.snapshot.dailyRecalls).toBe(1)
  })
  it('saves a failed review only once through multiple corrections', () => {
    const send = session(), first = send('refresh').snapshot.active
    const failed = send('submit', { answer: 'wrong' })
    expect(failed.snapshot.missed).toBe(true)
    const again = send('submit', { answer: 'still wrong' })
    expect(again.storeJSON).toBe(failed.storeJSON)
    const corrected = send('submit', { answer: first.answer })
    expect(corrected.storeJSON).toBe(failed.storeJSON)
    expect(corrected.snapshot.dailyRecalls).toBe(0)
    expect(corrected.snapshot.active.key).not.toBe(first.key)
    expect(corrected.snapshot.lastResult.message).toContain('Corrected')
  })
  it('reveals and audio hints schedule Again without credit', () => {
    for (const hint of ['reveal', 'audio']) {
      const send = session(), first = send('refresh').snapshot.active
      if (hint === 'audio') send('hint')
      const result = send('submit', { answer: hint === 'audio' ? first.answer : '', reveal: hint === 'reveal' })
      const store = parseStore(JSON.parse(result.storeJSON))
      expect(store.events[0].rating).toBe(1)
      expect(store.progress[first.key].successes).toBe(0)
      if (hint === 'reveal') expect(send('skip').snapshot.active.key).not.toBe(first.key)
    }
  })
  it('shows accent corrections and honors strictness', () => {
    for (const strict of [false, true]) {
      const send = session(), state = send('refresh')
      const item = state.snapshot.vocabulary.find((item: { answer: string }) => item.answer.toLowerCase() === 'sí')
      send('practice', { value: item.key }); send('accents', { enabled: strict })
      const result = send('submit', { answer: 'si' })
      expect(result.snapshot.missed).toBe(strict)
      if (!strict) expect(result.snapshot.lastResult.parts).toContainEqual({ char: 'í', highlight: true })
    }
  })
  it('preserves imported web state and rejects invalid backups without replacing it', () => {
    const send = session(), backup = { ...emptyStore(), strictAccents: true, mode: 'sentence', goal: 20 }
    expect(send('restore', { value: JSON.stringify(backup) }).snapshot.goal).toBe(20)
    expect(send('restore', { value: '{bad json' }).error).toBeTruthy()
    expect(JSON.parse(send('refresh').storeJSON)).toEqual(backup)
  })
  it('keeps a question pinned when another review becomes due', () => {
    let clock = new Date(now)
    const native = createNativeSession(() => clock)
    const send = (action: string, values = {}) => JSON.parse(native.dispatch(JSON.stringify({ action, ...values })))
    const first = send('refresh').snapshot.active
    const next = send('submit', { answer: first.answer }).snapshot.active
    clock = new Date(+now + 86400000)
    expect(send('refresh').snapshot.active.key).toBe(next.key)
  })
  it('does not credit cloze or sentences to word coverage', () => {
    const send = session(), first = send('refresh').snapshot.active
    send('submit', { answer: first.answer })
    expect(send('coverage', { value: first.answer }).coverage.percent).toBe(0)
    send('mode', { value: 'word' })
    const word = send('refresh').snapshot.active
    send('submit', { answer: word.answer })
    expect(send('coverage', { value: word.answer }).coverage.percent).toBe(100)
  })
})
