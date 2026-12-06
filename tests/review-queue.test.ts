import { describe, expect, it } from 'vitest'
import { spanish } from '../src/data/spanish'
import { exercises, initialProgress, nextExercise, submitAnswer, submitCorrection } from '../src/lib/learning'
import { correctionPauseMs, deferCorrectedExercise, isReviewReady, nextReviewAt } from '../src/lib/review-queue'
import { createNativeSession } from '../src/lib/native'
import { modes } from '../src/lib/types'

const start = new Date('2026-11-21T12:00:00Z')

describe('review pacing without rescheduling FSRS', () => {
  it('moves past an overdue corrected card, then makes it available again', () => {
    const items = exercises(spanish, 'word').slice(0, 2)
    const failed = submitAnswer(items[0], initialProgress(start), 'wrong', { locale: 'es', strictAccents: false, assisted: false, now: start })
    const correctedAt = new Date(+failed.progress.card.due + 10_000)
    const corrected = submitCorrection(items[0], failed.progress, items[0].answer, 'es', false)
    const saved = { [items[0].key]: corrected.progress }
    const before = JSON.stringify(saved)
    const held = deferCorrectedExercise({}, items[0].key, correctedAt)
    expect(nextExercise(items, saved, correctedAt, held)?.key).toBe(items[1].key)
    expect(nextExercise([items[0]], saved, correctedAt, held)).toBeUndefined()
    expect(isReviewReady(corrected.progress, correctedAt, held[items[0].key])).toBe(false)
    expect(nextReviewAt(items, saved, correctedAt, held)).toEqual(new Date(+correctedAt + correctionPauseMs))
    expect(nextExercise(items, saved, new Date(+correctedAt + correctionPauseMs - 1), held)?.key).toBe(items[1].key)
    expect(nextExercise(items, saved, new Date(+correctedAt + correctionPauseMs), held)?.key).toBe(items[0].key)
    expect(JSON.stringify(saved)).toBe(before)
    expect(corrected.event).toBeNull()
    expect(corrected.progress).toBe(failed.progress)
  })

  it('keeps a later FSRS due date and prioritizes other ready reviews over unseen words', () => {
    const items = exercises(spanish, 'word').slice(0, 3)
    const future = { ...initialProgress(start), card: { ...initialProgress(start).card, due: new Date(+start + 86_400_000) } }
    const saved = { [items[0].key]: future, [items[1].key]: initialProgress(start) }
    const held = deferCorrectedExercise({}, items[0].key, start)
    expect(nextReviewAt(items, saved, start, held)).toEqual(future.card.due)
    expect(nextExercise(items, saved, start, held)?.key).toBe(items[1].key)
  })

  it('prunes expired session holds without changing the input', () => {
    const before = { old: +start - 1, another: +start + 120_000 }
    const next = deferCorrectedExercise(before, 'current', start)
    expect(next).toEqual({ another: +start + 120_000, current: +start + correctionPauseMs })
    expect(before.old).toBe(+start - 1)
  })
})

describe('native session advancement after a long correction', () => {
  for (const mode of modes) for (const action of ['correct', 'skip']) {
    it(`${action} leaves an overdue ${mode} card without credit or a second review`, () => {
      let clock = new Date(start)
      const engine = createNativeSession(() => clock)
      const send = (action: string, values: Record<string, unknown> = {}) => JSON.parse(engine.dispatch(JSON.stringify({ action, ...values })))
      const first = send('mode', { value: mode }).snapshot.active
      const failed = send('submit', { answer: 'wrong' })
      const original = JSON.parse(failed.storeJSON)
      clock = new Date(+new Date(original.progress[first.key].card.due) + 10_000)
      expect(send('refresh').snapshot.active.key).toBe(first.key)
      expect(send('submit', { answer: 'still wrong' }).storeJSON).toBe(failed.storeJSON)
      const result = action === 'correct' ? send('submit', { answer: first.answer }) : send('skip')
      expect(result.snapshot.active.key).not.toBe(first.key)
      expect(result.snapshot.missed).toBe(false)
      expect(result.snapshot.dailyRecalls).toBe(0)
      expect(result.snapshot.dailyAttempts).toBe(1)
      expect(result.snapshot.due).toBe(0)
      expect(result.storeJSON).toBe(failed.storeJSON)
      const nextKey = result.snapshot.active.key
      clock = new Date(+clock + correctionPauseMs)
      // A review becoming due must not replace the question being typed.
      expect(send('refresh').snapshot.active.key).toBe(nextKey)
      expect(send('refresh').snapshot.due).toBe(1)
      expect(send('submit', { answer: result.snapshot.active.answer }).snapshot.active.key).toBe(first.key)
    })
  }

  it('a one-card course shows an honest next-review time and resumes after the pause', () => {
    let clock = new Date(start)
    const engine = createNativeSession(() => clock)
    const send = (action: string, values: Record<string, unknown> = {}) => JSON.parse(engine.dispatch(JSON.stringify({ action, ...values })))
    send('importCourse', { value: JSON.stringify({ ...spanish, id: 'one-card-test', entries: [spanish.entries[0]] }) })
    const first = send('mode', { value: 'word' }).snapshot.active
    const failed = send('submit', { reveal: true })
    clock = new Date(+start + 120_000)
    const skipped = send('skip')
    expect(skipped.snapshot.active).toBeNull()
    expect(skipped.snapshot.nextReview).toBe(new Date(+clock + correctionPauseMs).toISOString())
    expect(skipped.storeJSON).toBe(failed.storeJSON)
    clock = new Date(+clock + correctionPauseMs)
    expect(send('refresh').snapshot.active.key).toBe(first.key)
    expect(send('refresh').storeJSON).toBe(failed.storeJSON)
  })

  it('holds survive mode switches, manual practice overrides them, and restore clears them', () => {
    let clock = new Date(start)
    const engine = createNativeSession(() => clock)
    const send = (action: string, values: Record<string, unknown> = {}) => JSON.parse(engine.dispatch(JSON.stringify({ action, ...values })))
    const first = send('mode', { value: 'word' }).snapshot.active
    const failed = send('submit', { reveal: true })
    clock = new Date(+start + 120_000)
    send('skip')
    send('mode', { value: 'sentence' })
    expect(send('mode', { value: 'word' }).snapshot.active.key).not.toBe(first.key)
    expect(send('practice', { value: first.key }).snapshot.active.key).toBe(first.key)
    // Restoring a backup starts a fresh session; no ephemeral queue state leaks into it.
    expect(send('restore', { value: failed.storeJSON }).snapshot.active.key).toBe(first.key)
    const restarted = createNativeSession(() => clock)
    const restored = JSON.parse(restarted.dispatch(JSON.stringify({ action: 'restore', value: failed.storeJSON })))
    expect(restored.snapshot.active.key).toBe(first.key)
  })
})
