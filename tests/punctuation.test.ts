import { describe, expect, it } from 'vitest'
import { Rating } from 'ts-fsrs'
import { ukrainian } from '../src/data/ukrainian'
import { accentCorrection, exercises, initialProgress, isCorrect, submitAnswer, submitCorrection } from '../src/lib/learning'
import { createNativeSession } from '../src/lib/native'
import type { Exercise } from '../src/lib/types'

const sentence = (answer: string): Exercise => ({ key: 'test:sentence:one', mode: 'sentence', answer, prompt: 'Translate', alternatives: [], entry: { id: 'one', word: 'one', meaning: 'one', sentence: answer, translation: 'Translate', note: '' } })
const now = new Date('2026-11-21T12:00:00Z')
const blog = exercises(ukrainian, 'sentence').find(item => item.answer === 'Як сказати "блог" латинською мовою?')!

describe('optional sentence punctuation', () => {
  it.each([
    ['es', 'Ella dijo: «Sí, café.»', 'ella dijo sí café'],
    ['es', '«Hola», dijo ella.', '“Hola”, dijo ella!'],
    ['es', '¿Quieres (más) café…?', 'quieres más café'],
    ['uk', 'Київ — столиця України.', 'Київ столиця України'],
    ['uk', 'Київ — столиця України.', 'Київ - столиця України'],
    ['uk', '«Привіт», — сказав він.', 'Привіт сказав він'],
    ['ka', 'მან თქვა: „გამარჯობა!“', 'მან თქვა გამარჯობა'],
    ['ka', 'მან თქვა: „გამარჯობა!“', 'მან თქვა «გამარჯობა»'],
  ])('accepts punctuation changes in %s: %s', (locale, canonical, input) => {
    expect(isCorrect(input, sentence(canonical), locale, true)).toBe(true)
    expect(accentCorrection(input, sentence(canonical), locale)).toBeNull()
  })
  it('grades the shipped quoted Ukrainian sentence as independent recall', () => {
    expect(blog).toBeDefined()
    const result = submitAnswer(blog, initialProgress(now), 'Як сказати блог латинською мовою', { locale: 'uk', strictAccents: true, assisted: false, now })
    expect(result.autoAdvance).toBe(true)
    expect(result.event.rating).toBe(Rating.Good)
    expect(result.progress.successes).toBe(1)
  })
  it('keeps accent feedback accurate when quotes and dashes are omitted', () => {
    const item = sentence('«Sí» — quiero café.')
    expect(isCorrect('Si quiero cafe', item, 'es')).toBe(true)
    expect(isCorrect('Si quiero cafe', item, 'es', true)).toBe(false)
    expect(accentCorrection('Si quiero cafe', item, 'es')?.filter(part => part.highlight).map(part => part.char)).toEqual(['í', 'é'])
  })
  it('preserves lexical apostrophes, hyphens, decimal separators and symbols', () => {
    const eat = sentence("Я хочу з'їсти хліб.")
    expect(isCorrect('Я хочу з’їсти хліб', eat, 'uk', true)).toBe(true)
    expect(isCorrect('Я хочу зʼїсти хліб', eat, 'uk', true)).toBe(true)
    expect(isCorrect('Я хочу зїсти хліб', eat, 'uk')).toBe(false)
    expect(isCorrect('so‑called', sentence('so-called'), 'en')).toBe(true)
    expect(isCorrect('socalled', sentence('so-called'), 'en')).toBe(false)
    expect(isCorrect('so called', sentence('so-called'), 'en')).toBe(false)
    expect(isCorrect('314', sentence('3.14'), 'en')).toBe(false)
    expect(isCorrect('314', sentence('3,14'), 'es')).toBe(false)
    expect(isCorrect('C', sentence('C++'), 'en')).toBe(false)
  })
  it('does not grant extra credit when punctuation-free input corrects a missed answer', () => {
    const failed = submitAnswer(blog, initialProgress(now), 'помилка', { locale: 'uk', strictAccents: true, assisted: false, now })
    const corrected = submitCorrection(blog, failed.progress, 'Як сказати блог латинською мовою', 'uk', true)
    expect(corrected.autoAdvance).toBe(true)
    expect(corrected.progress).toBe(failed.progress)
    expect(corrected.event).toBeNull()
    expect(corrected.progress.successes).toBe(0)
  })
  it('uses the same accepted punctuation and scheduling in the native adapter', () => {
    const session = createNativeSession(() => now)
    const send = (action: string, payload: Record<string, unknown> = {}) => JSON.parse(session.dispatch(JSON.stringify({ action, ...payload })))
    send('course', { value: ukrainian.id }); send('mode', { value: 'sentence' })
    send('practice', { value: blog.key })
    const result = send('submit', { answer: 'Як сказати блог латинською мовою' })
    expect(result.snapshot.missed).toBe(false)
    expect(result.snapshot.active.key).not.toBe(blog.key)
    expect(result.snapshot.dailyRecalls).toBe(1)
    const saved = JSON.parse(result.storeJSON)
    expect(saved.events).toHaveLength(1)
    expect(saved.events[0].rating).toBe(Rating.Good)
    expect(saved.progress[blog.key].successes).toBe(1)
  })
})
