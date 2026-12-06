// Native session adapter. The learning transitions and FSRS stay shared with web.
import { builtInCourses } from '../data/courses'
import { accentCorrection, coverage, exercises, initialProgress, nextExercise, submitAnswer, submitCorrection } from './learning'
import { emptyStore, parseCourse, parseStore } from './storage'
import { modes, type Exercise, type Store } from './types'
import { deferCorrectedExercise, isReviewReady, nextReviewAt, type ReviewDeferrals } from './review-queue'

type Request = { action: string; value?: string; answer?: string; reveal?: boolean; enabled?: boolean; goal?: number }
const characterKeys: Record<string, string> = { es: 'áéíóúüñ¿¡', uk: 'іїєґй’', ka: 'აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ' }
const day = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`

export function createNativeSession(clock: () => Date = () => new Date()) {
  let store = emptyStore()
  let activeKey: string | null = null
  let missed = false
  let assisted = false
  let lastResult: { message: string; answer: string; parts: { char: string; highlight: boolean }[] } | null = null
  let correctionTries = 0
  let deferrals: ReviewDeferrals = {}
  const courses = () => [...builtInCourses, ...store.courses]
  const course = () => courses().find(item => item.id === store.activeCourse)!
  const items = () => exercises(course(), store.mode)
  function active(): Exercise | undefined {
    const exercise = items().find(item => item.key === activeKey) ?? nextExercise(items(), store.progress, clock(), deferrals)
    activeKey = exercise?.key ?? null
    return exercise
  }
  function reset(clearResult = true) {
    activeKey = null; missed = false; assisted = false; correctionTries = 0
    if (clearResult) lastResult = null
  }
  function snapshot() {
    const selected = course(), current = active(), now = clock()
    const allItems = modes.flatMap(mode => exercises(selected, mode))
    const historicalItems = new Map(modes.flatMap(mode => exercises(selected, mode, { includeRetired: true })).map(item => [item.key, item]))
    const events = store.events.filter(event => event.key.startsWith(`${selected.id}:`))
    const today = events.filter(event => day(new Date(event.at)) === day(now))
    return {
      course: { id: selected.id, source: selected.source, target: selected.target, attribution: selected.attribution },
      courses: courses().map(({ id, source, target }) => ({ id, source, target })),
      mode: store.mode, goal: store.goal, strictAccents: store.strictAccents,
      active: current ?? null, missed, assisted, correctionTries, lastResult,
      characters: [...(characterKeys[selected.target.code] ?? '')],
      nextReview: nextReviewAt(items(), store.progress, now, deferrals)?.toISOString() ?? null,
      dailyRecalls: today.filter(event => event.stage === 3 && event.correct && !event.assisted).length,
      dailyAttempts: today.length,
      due: allItems.filter(item => isReviewReady(store.progress[item.key], now, deferrals[item.key])).length,
      learned: allItems.filter(item => (store.progress[item.key]?.successes ?? 0) > 0).length,
      vocabulary: items().map(item => ({ key: item.key, answer: item.answer, display: item.context ? `${item.context.before}____${item.context.after}` : item.answer, prompt: item.prompt, sentence: item.entry.sentence, note: item.entry.note, state: (store.progress[item.key]?.successes ?? 0) > 0 ? 'Recalled' : store.progress[item.key] ? 'Learning' : 'New' })),
      history: events.slice(-20).reverse().map(event => ({ at: event.at, answer: historicalItems.get(event.key)?.answer ?? '', result: (event.assisted ? 'With a hint' : event.correct ? 'Correct' : 'Practice again') + (historicalItems.get(event.key)?.entry.retired ? ' · Retired' : '') })),
    }
  }
  function dispatch(input: string): string {
    try {
      const request = JSON.parse(input) as Request
      switch (request.action) {
        case 'refresh': break
        case 'restore': {
          const restored = parseStore(JSON.parse(request.value ?? ''))
          store = restored; deferrals = {}; reset(); break
        }
        case 'course': {
          if (!courses().some(item => item.id === request.value)) throw new Error('Course not found.')
          store = { ...store, activeCourse: request.value! }; reset(); break
        }
        case 'mode': {
          if (!modes.includes(request.value as Store['mode'])) throw new Error('Unknown practice mode.')
          store = { ...store, mode: request.value as Store['mode'] }; reset(); break
        }
        case 'goal': {
          if (![5, 10, 20].includes(request.goal ?? 0)) throw new Error('Choose 5, 10, or 20 recalls.')
          store = { ...store, goal: request.goal! }; break
        }
        case 'accents': store = { ...store, strictAccents: request.enabled === true }; break
        case 'hint': assisted = true; break
        case 'skip': {
          if (missed && activeKey) {
            deferrals = deferCorrectedExercise(deferrals, activeKey, clock())
            reset()
          }
          break
        }
        case 'practice': {
          if (!items().some(item => item.key === request.value)) throw new Error('Exercise not found.')
          reset(); activeKey = request.value!; break
        }
        case 'importCourse': {
          const imported = parseCourse(JSON.parse(request.value ?? ''))
          if (courses().some(item => item.id === imported.id)) throw new Error('A course with this ID already exists.')
          store = { ...store, courses: [...store.courses, imported], activeCourse: imported.id }; reset(); break
        }
        case 'coverage': {
          const result = coverage(request.value ?? '', course(), store.progress)
          return JSON.stringify({ coverage: { total: result.total, matched: result.matched, percent: result.percent } })
        }
        case 'submit': {
          const exercise = active()
          if (!exercise) break
          const previous = store.progress[exercise.key] ?? initialProgress(clock())
          const answer = request.answer ?? ''
          const result = missed
            ? submitCorrection(exercise, previous, answer, course().target.code, store.strictAccents)
            : submitAnswer(exercise, previous, answer, { locale: course().target.code, strictAccents: store.strictAccents, assisted, reveal: request.reveal, now: clock() })
          if (result.event) {
            store = { ...store, progress: { ...store.progress, [exercise.key]: result.progress }, events: [...store.events, result.event] }
            assisted = result.event.assisted
          }
          if (result.autoAdvance) {
            if (missed) deferrals = deferCorrectedExercise(deferrals, exercise.key, clock())
            const parts = accentCorrection(answer, exercise, course().target.code)
            lastResult = {
              message: missed ? 'Corrected · scheduled for another try' : assisted ? 'With a hint · scheduled for another try' : parts ? 'Correct · notice the accent' : 'Correct',
              answer: exercise.answer, parts: parts ?? [{ char: exercise.answer, highlight: false }],
            }
            reset(false)
          } else { missed = true; correctionTries += 1; lastResult = null }
          break
        }
        default: throw new Error('Unknown native command.')
      }
      return JSON.stringify({ snapshot: snapshot(), storeJSON: JSON.stringify(store) })
    } catch (error) {
      return JSON.stringify({ error: error instanceof Error ? error.message : String(error) })
    }
  }
  return { dispatch }
}
export const dispatch = createNativeSession().dispatch
