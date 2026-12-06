import type { Card, ReviewLog } from 'ts-fsrs'

export const modes = ['word', 'cloze', 'sentence'] as const
export type Mode = typeof modes[number]
export type Stage = 0 | 1 | 2 | 3
export interface Language { code: string; name: string; direction?: 'ltr' | 'rtl' }
export interface Entry {
  id: string
  /** Omitted for legacy combined entries. Explicit modes allow independent vocab/sentence corpora. */
  modes?: Mode[]
  word: string
  meaning: string
  sentence: string
  translation: string
  note: string
  /** Reviewed reason for keeping an old identity/history but removing it from practice. */
  retired?: string
  alternatives?: string[]
  wordAlternatives?: string[]
  frequencyRank?: number
  /** When present, frequencyRank describes this source lemma/family, not the individual form. */
  frequencyLemma?: string
  attribution?: string
  sentenceSource?: { targetId: string; translationId: string }
  cloze?: { answer: string; occurrence?: number; alternatives?: string[] }
}
export interface Course {
  schemaVersion: 1
  id: string
  title: string
  source: Language
  target: Language
  description: string
  attribution: string
  entries: Entry[]
}
export interface Exercise { key: string; entry: Entry; mode: Mode; answer: string; prompt: string; alternatives: string[]; context?: { before: string; after: string } }
export interface Progress { stage: Stage; card: Card; successes: number; attempts: number }
export interface Event {
  key: string; at: string; stage: Stage; correct: boolean; assisted: boolean
  rating?: number; log?: ReviewLog
}
export interface Store { version: 1; progress: Record<string, Progress>; events: Event[]; courses: Course[]; activeCourse: string; goal: number; strictAccents: boolean; mode: Mode }
