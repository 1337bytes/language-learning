import type { Exercise, Progress } from './types'

// Session pacing is separate from evidence of recall. Never persist these holds
// in the FSRS card or history: correcting a revealed answer is not a new review.
export type ReviewDeferrals = Readonly<Record<string, number>>
export const correctionPauseMs = 60_000

export function deferCorrectedExercise(deferrals: ReviewDeferrals, key: string, now: Date): ReviewDeferrals {
  return { ...Object.fromEntries(Object.entries(deferrals).filter(([, until]) => until > +now)), [key]: +now + correctionPauseMs }
}

export function isReviewReady(progress: Progress | undefined, now: Date, deferredUntil = 0): boolean {
  return progress?.stage === 3 && +progress.card.due <= +now && deferredUntil <= +now
}

export function nextReviewAt(items: Exercise[], progress: Record<string, Progress>, now: Date, deferrals: ReviewDeferrals = {}): Date | undefined {
  let next = Infinity
  for (const item of items) {
    const saved = progress[item.key]
    if (saved?.stage !== 3) continue
    const available = Math.max(+saved.card.due, deferrals[item.key] ?? 0)
    if (available > +now) next = Math.min(next, available)
  }
  return Number.isFinite(next) ? new Date(next) : undefined
}
