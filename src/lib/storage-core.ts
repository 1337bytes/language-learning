import type { Card } from 'ts-fsrs'
import { courseCatalog, defaultCourseId } from '../data/course-catalog'
import { clozeParts } from './cloze'
import { modes } from './types'
import { exercises } from './learning'
import type { Course, Event, Progress, Store } from './types'

export const STORAGE_KEY = 'lilt.progress.v1'
export function emptyStore(): Store { return { version: 1, progress: {}, events: [], courses: [], activeCourse: defaultCourseId, goal: 10, strictAccents: false, mode: 'cloze' } }
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown, max = 2000): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= max
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const identifier = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value) && !['__proto__', 'constructor', 'prototype'].includes(value)

function validLanguage(value: unknown): boolean {
  if (!object(value) || !text(value.name, 80) || !text(value.code, 40) || (value.direction !== undefined && value.direction !== 'rtl' && value.direction !== 'ltr')) return false
  try { new Intl.Locale(value.code); return true } catch { return false }
}
export function parseCourse(value: unknown): Course {
  if (!object(value) || value.schemaVersion !== 1 || !identifier(value.id) || !text(value.title, 120) || !validLanguage(value.source) || !validLanguage(value.target) || !text(value.description) || !text(value.attribution) || !Array.isArray(value.entries) || value.entries.length < 1 || value.entries.length > 10000) throw new Error('This is not a valid Lilt course pack. Check the example format in the README.')
  const ids = new Set<string>()
  for (const entry of value.entries) {
    if (!object(entry) || !identifier(entry.id) || ids.has(entry.id) || !['word', 'meaning', 'sentence', 'translation', 'note'].every(key => typeof entry[key] === 'string' && (entry[key] as string).length <= 2000) || (entry.frequencyRank !== undefined && (!nonnegative(entry.frequencyRank) || !Number.isInteger(entry.frequencyRank) || entry.frequencyRank < 1)) || (entry.attribution !== undefined && !text(entry.attribution))) throw new Error('Each entry needs a unique ID and text fields. Frequency ranks must be positive integers.')
    if (entry.modes !== undefined && (!Array.isArray(entry.modes) || !entry.modes.length || new Set(entry.modes).size !== entry.modes.length || !entry.modes.every(mode => modes.includes(mode)))) throw new Error('Entry modes must be a nonempty list of unique practice modes.')
    const enabled = (entry.modes ?? modes) as readonly string[]
    if (entry.retired !== undefined && !text(entry.retired)) throw new Error('A retired entry needs a nonempty review reason.')
    if (entry.frequencyLemma !== undefined && (!text(entry.frequencyLemma, 80) || entry.frequencyRank === undefined)) throw new Error('A frequency lemma needs a nonempty name and a source rank.')
    if (entry.sentenceSource !== undefined) {
      const source = entry.sentenceSource
      if (!object(source) || !['targetId', 'translationId'].every(key => typeof source[key] === 'string' && /^[1-9]\d{0,15}$/.test(source[key] as string))) throw new Error('Sentence source IDs must be positive Tatoeba identifiers.')
    }
    if (!text(entry.note) || (enabled.includes('word') && (!text(entry.word) || !text(entry.meaning))) || ((enabled.includes('sentence') || enabled.includes('cloze')) && (!text(entry.sentence) || !text(entry.translation)))) throw new Error('Provide a word and meaning for vocabulary, or a sentence and translation for sentence practice.')
    if (entry.modes && enabled.includes('cloze') && !clozeParts(entry as unknown as Course['entries'][number], (value.target as Course['target']).code)) throw new Error('A missing-word entry needs a matching word in its sentence.')
    for (const field of ['alternatives', 'wordAlternatives']) if (entry[field] !== undefined && (!Array.isArray(entry[field]) || !(entry[field] as unknown[]).every(item => text(item)))) throw new Error('Alternative answers must be arrays of text.')
    if (entry.cloze !== undefined) {
      if (!object(entry.cloze) || !text(entry.cloze.answer) || (entry.cloze.occurrence !== undefined && (!Number.isInteger(entry.cloze.occurrence) || (entry.cloze.occurrence as number) < 1)) || (entry.cloze.alternatives !== undefined && (!Array.isArray(entry.cloze.alternatives) || !entry.cloze.alternatives.every(item => text(item))))) throw new Error('Cloze needs an answer, an optional positive occurrence, and text alternatives.')
      if (!clozeParts(entry as unknown as Course['entries'][number], (value.target as Course['target']).code)) throw new Error('The cloze answer must match a whole word in the sentence at the selected occurrence.')
    }
    ids.add(entry.id)
  }
  return value as unknown as Course
}

function hydrateCard(value: unknown): Card {
  if (!object(value) || ![0, 1, 2, 3].includes(value.state as number) || !['stability', 'difficulty', 'elapsed_days', 'scheduled_days', 'reps', 'lapses', 'learning_steps'].every(key => nonnegative(value[key]))) throw new Error('Invalid review card in backup.')
  if (typeof value.due !== 'string' || !Number.isFinite(Date.parse(value.due)) || (value.last_review !== undefined && (typeof value.last_review !== 'string' || !Number.isFinite(Date.parse(value.last_review))))) throw new Error('Invalid review date in backup.')
  return { ...value, due: new Date(value.due), ...(value.last_review ? { last_review: new Date(value.last_review as string) } : {}) } as unknown as Card
}

export function parseStoreWithCourses(value: unknown, builtInCourses: readonly Course[]): Store {
  if (!object(value) || value.version !== 1 || !object(value.progress) || !Array.isArray(value.events) || !Array.isArray(value.courses) || !identifier(value.activeCourse) || ![5, 10, 20].includes(value.goal as number)) throw new Error('This is not a compatible Lilt progress backup.')
  const courses = value.courses.map(parseCourse)
  const allCourses = [...builtInCourses, ...courses]
  if (new Set([...courseCatalog, ...courses].map(course => course.id)).size !== courseCatalog.length + courses.length) throw new Error('Duplicate course IDs in backup.')
  if (!allCourses.some(course => course.id === value.activeCourse)) throw new Error('The active course is missing from this backup.')
  const validKeys = new Set(allCourses.flatMap(course => modes.flatMap(mode => exercises(course, mode, { includeRetired: true }).map(item => item.key))))
  const progress: Record<string, Progress> = {}
  for (const [key, item] of Object.entries(value.progress)) {
    if (!validKeys.has(key) || !object(item) || ![0, 1, 2, 3].includes(item.stage as number) || !nonnegative(item.successes) || !nonnegative(item.attempts)) throw new Error('Invalid learning progress in backup.')
    progress[key] = { stage: item.stage as Progress['stage'], successes: item.successes, attempts: item.attempts, card: hydrateCard(item.card) }
  }
  for (const event of value.events) {
    if (!object(event) || !validKeys.has(event.key as string) || typeof event.at !== 'string' || !Number.isFinite(Date.parse(event.at)) || ![0, 1, 2, 3].includes(event.stage as number) || typeof event.correct !== 'boolean' || typeof event.assisted !== 'boolean' || (event.rating !== undefined && ![1, 2, 3, 4].includes(event.rating as number))) throw new Error('Invalid practice history in backup.')
  }
  if (value.strictAccents !== undefined && typeof value.strictAccents !== 'boolean') throw new Error('Invalid accent preference in backup.')
  if (value.mode !== undefined && !modes.includes(value.mode as Store['mode'])) throw new Error('Invalid practice mode in backup.')
  return { version: 1, progress, events: value.events as Event[], courses, activeCourse: value.activeCourse, goal: value.goal as number, strictAccents: value.strictAccents === true, mode: (value.mode ?? 'cloze') as Store['mode'] }
}

export function downloadJson(value: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
