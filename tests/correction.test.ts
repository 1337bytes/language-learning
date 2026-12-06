import { describe, expect, it } from 'vitest'
import { Rating } from 'ts-fsrs'
import { spanish } from '../src/data/spanish'
import { exercises, initialProgress, submitAnswer, submitCorrection } from '../src/lib/learning'
import { modes } from '../src/lib/types'

const now = new Date('2026-11-15T12:00:00Z')
const options = { locale: 'es', strictAccents: false, assisted: false, now }

describe('editing a failed answer', () => {
  for (const mode of modes) {
    it(`keeps the original failed ${mode} review after incorrect and correct retries`, () => {
      const exercise = exercises(spanish, mode)[0]
      const failed = submitAnswer(exercise, initialProgress(now), 'wrong', options)
      const snapshot = JSON.stringify(failed.progress)
      expect(failed.event.rating).toBe(Rating.Again)
      expect(failed.progress.card.reps).toBe(1)
      for (const answer of ['still wrong', '', exercise.answer]) {
        const retry = submitCorrection(exercise, failed.progress, answer, 'es', false)
        expect(retry.autoAdvance).toBe(answer === exercise.answer)
        expect(retry.event).toBeNull()
        expect(retry.progress).toBe(failed.progress)
        expect(JSON.stringify(retry.progress)).toBe(snapshot)
        expect(retry.progress.successes).toBe(0)
        expect(retry.progress.attempts).toBe(1)
      }
    })
  }

  it('allows a revealed answer to be typed without creating a second review', () => {
    const exercise = exercises(spanish, 'cloze')[0]
    const revealed = submitAnswer(exercise, initialProgress(now), '', { ...options, reveal: true })
    const corrected = submitCorrection(exercise, revealed.progress, exercise.answer, 'es', false)
    expect(corrected.autoAdvance).toBe(true)
    expect(corrected.event).toBeNull()
    expect(corrected.progress.card.due).toEqual(revealed.progress.card.due)
    expect(corrected.progress.card.reps).toBe(1)
    expect(corrected.progress.successes).toBe(0)
  })

  it('respects accent strictness during corrections', () => {
    const exercise = exercises(spanish, 'cloze').find(item => item.entry.word === 'sí')!
    const failed = submitAnswer(exercise, initialProgress(now), 'no', options)
    expect(submitCorrection(exercise, failed.progress, 'si', 'es', false).autoAdvance).toBe(true)
    expect(submitCorrection(exercise, failed.progress, 'si', 'es', true).autoAdvance).toBe(false)
    expect(submitCorrection(exercise, failed.progress, 'sí', 'es', true).autoAdvance).toBe(true)
  })

  it('preserves existing successes, lapses, and review history on a later correction', () => {
    const exercise = exercises(spanish, 'word')[0]
    const learned = submitAnswer(exercise, initialProgress(now), exercise.answer, options)
    const failed = submitAnswer(exercise, learned.progress, 'wrong', { ...options, now: new Date('2026-11-16T12:00:00Z') })
    const corrected = submitCorrection(exercise, failed.progress, exercise.answer, 'es', false)
    expect(corrected.progress).toBe(failed.progress)
    expect(corrected.progress.successes).toBe(1)
    expect(corrected.progress.card.reps).toBe(2)
    expect(corrected.event).toBeNull()
  })
})
