import { describe, expect, it } from 'vitest'
import { builtInCourses } from '../src/data/courses'
import { spanish } from '../src/data/spanish'
import { ukrainian } from '../src/data/ukrainian'
import commonForms from '../scripts/corpus/common-forms.json'
import senseReviews from '../scripts/corpus/sense-reviews.json'
import { exercises, initialProgress, isCorrect, recordAttempt, submitAnswer, submitCorrection } from '../src/lib/learning'
import { emptyStore, parseCourse, parseStore } from '../src/lib/storage'
import type { Course, Entry } from '../src/lib/types'

const vocabulary: Entry = { id: 'vocab', modes: ['word'], word: 'libro', meaning: 'book', sentence: '', translation: '', note: 'Noun.' }
const sentence: Entry = { id: 'example', modes: ['sentence', 'cloze'], word: 'libro', meaning: 'book', sentence: 'Es un libro.', translation: 'It is a book.', note: 'Example.' }
const pack: Course = { ...spanish, id: 'independent-corpus', entries: [vocabulary, sentence] }

describe('independent vocabulary and sentence corpora', () => {
  it('uses reviewed senses without changing the existing written answers', () => {
    for (const review of senseReviews.es) for (const change of review.changes) {
      const entry = spanish.entries.find(item => item.id === change.entryId)!
      expect(entry.word).toBe(change.word)
      expect(entry.modes).toEqual(change.modes)
      expect(entry.meaning).toBe(change.after.meaning)
      expect(entry.note).toBe(change.after.note)
      expect(entry.attribution).toContain(change.source)
    }
    const words = exercises(spanish, 'word')
    expect(words.find(item => item.answer === 'son')!.prompt).toBe('they are (from ser); tone / sound (noun)')
    expect(words.find(item => item.answer === 'café')!.prompt).toBe('coffee; brown (color)')
    const sentence = exercises(spanish, 'sentence').find(item => item.entry.id === 'es-tatoeba-1991789')!
    expect(sentence.answer).toBe('Pero el café no está bueno.')
    expect(sentence.prompt).toBe("But the coffee isn't good.")
  })
  it('restores pre-review sense histories with unchanged FSRS schedules and credit', () => {
    const store = emptyStore()
    const keys = ['en-es-foundations:word:es-lex-98aa667548255288', 'en-es-foundations:word:es-lex-850f7dc43910ff89',
      'en-es-foundations:word:es-lex-970b1897af0abab6', 'en-es-foundations:word:es-lex-98d3cd1fefd7a565']
    const now = new Date('2026-11-20T12:00:00Z')
    for (const [index, key] of keys.entries()) {
      const attempt = recordAttempt(key, initialProgress(now), index === 1, false, now)
      store.progress[key] = attempt.progress
      store.events.push(attempt.event)
    }
    const oldBackup = JSON.stringify(store)
    const restored = parseStore(JSON.parse(oldBackup))
    // Hydration can reorder object properties; compare every serialized value.
    expect(JSON.parse(JSON.stringify(restored))).toEqual(JSON.parse(oldBackup))
    for (const key of keys) {
      expect(restored.progress[key].card.due).toBeInstanceOf(Date)
      expect(restored.progress[key].card.due.getTime()).toBe(store.progress[key].card.due.getTime())
    }
    expect(restored.progress[keys[0]].successes).toBe(0)
    expect(restored.progress[keys[1]].successes).toBe(1)
    expect(restored.events).toHaveLength(4)
  })
  it('teaches frequent Spanish forms with useful prompts and pinned source notes', () => {
    const words = exercises(spanish, 'word')
    for (const group of commonForms.es) for (const form of group.forms) {
      const matches = words.filter(item => item.answer === form.word)
      expect(matches).toHaveLength(1)
      expect(matches[0].prompt).toBe(form.meaning)
      expect(matches[0].entry.note).toBe(form.note)
      expect(matches[0].entry.attribution).toContain(group.source)
      expect(matches[0].entry.frequencyRank).toBeLessThanOrEqual(3000)
      expect(matches[0].entry.modes).toEqual(['word'])
    }
    const find = (word: string) => words.find(item => item.answer === word)!
    expect(find('su').entry.frequencyRank).toBe(20)
    expect(find('ha').prompt).toContain('auxiliary')
    expect(find('tiene').prompt).toContain('possession')
    expect(find('esta').prompt).toContain('feminine singular')
    expect(find('está').prompt).toContain('state or location')
    expect(isCorrect('esta', find('está'), 'es')).toBe(true)
    expect(isCorrect('esta', find('está'), 'es', true)).toBe(false)
    expect(isCorrect('anos', find('años'), 'es')).toBe(false)
  })
  it('omits the rejected sentence and malformed source prompt from selected material', () => {
    for (const item of exercises(spanish, 'sentence')) {
      expect(['1685710', '1015139', '2258660', '4462081']).not.toContain(item.entry.sentenceSource?.targetId)
    }
    for (const item of exercises(ukrainian, 'sentence')) {
      expect(['10895439', '10138041', '11906004', '11906013']).not.toContain(item.entry.sentenceSource?.targetId)
      expect(item.entry.sentenceSource?.translationId).not.toBe('9955922')
      expect(item.alternatives).not.toContain('Вони хочуть зґвалтувати наших жінок.')
      expect(item.alternatives).not.toContain('В якому міста воні живе?')
      expect(item.alternatives.some(answer => /заїбал/.test(answer))).toBe(false)
    }
  })
  it('teaches the common Ukrainian forms that dictionary filtering excludes', () => {
    const words = exercises(ukrainian, 'word')
    for (const group of commonForms.uk) for (const form of group.forms) {
      const matches = words.filter(item => item.answer === form.word)
      expect(matches).toHaveLength(1)
      expect(matches[0].entry.frequencyRank).toBeGreaterThan(0)
      expect(matches[0].entry.frequencyRank).toBeLessThanOrEqual(3000)
      if (matches[0].entry.modes) {
        expect(matches[0].prompt).toBe(form.meaning)
        expect(matches[0].entry.note).toBe(form.note)
        expect(matches[0].entry.attribution).toContain(group.source)
        expect(matches[0].entry.modes).toEqual(['word'])
      }
    }
    const rank = (word: string) => words.find(item => item.answer === word)!.entry.frequencyRank
    expect(rank('його')).toBe(22)
    expect(rank('мені')).toBe(44)
    expect(rank('було')).toBe(38)
    // Authored foundations keep their card IDs and prompts while gaining ranks.
    expect(words.find(item => item.answer === 'дякую')).toMatchObject({ entry: { id: 'uk-24', frequencyRank: 162 }, prompt: 'спасибо' })
    expect(words.find(item => item.answer === 'можу')).toMatchObject({ entry: { id: 'uk-35', frequencyRank: 212 }, prompt: 'могу' })
    expect(words.filter(item => !item.entry.frequencyRank)).toHaveLength(0)
    const orderedRanks = words.map(item => item.entry.frequencyRank!)
    expect(orderedRanks).toEqual([...orderedRanks].sort((a, b) => a - b))
  })
  it('teaches common Spanish verb readings and distinguishes person and tense', () => {
    const words = exercises(spanish, 'word')
    const find = (word: string) => words.find(item => item.answer === word)!
    expect(find('van')).toMatchObject({ key: 'en-es-foundations:word:es-lex-970b1897af0abab6', prompt: 'they / you (plural) go; van (vehicle)' })
    expect(find('dije')).toMatchObject({ key: 'en-es-foundations:word:es-lex-98d3cd1fefd7a565', prompt: 'I said; adornment / locket (noun)' })
    expect(find('puede').prompt).toContain('can')
    expect(find('hace').prompt).toContain('does or makes')
    expect(find('voy').entry.frequencyRank).toBe(156)
    expect(find('dice').entry.frequencyRank).toBe(152)
    expect(find('hizo').entry.frequencyRank).toBe(223)
    expect(find('podía').prompt).toContain('ongoing past')
    expect(find('podría').prompt).toContain('conditional')
    expect(isCorrect('hice', find('hizo'), 'es')).toBe(false)
    expect(isCorrect('podemos', find('pueden'), 'es')).toBe(false)
    expect(isCorrect('podia', find('podía'), 'es')).toBe(true)
    expect(isCorrect('podia', find('podía'), 'es', true)).toBe(false)
  })
  it('distinguishes frequent Ukrainian determiner forms and keeps cloze answers contextual', () => {
    const words = exercises(ukrainian, 'word')
    const find = (word: string) => words.find(item => item.answer === word)!
    expect(find('які').entry.frequencyRank).toBe(31)
    expect(find('цього').entry.frequencyRank).toBe(80)
    expect(find('все').prompt).toBe('всё (средний род)')
    expect(find('всі').prompt).toBe('все (множественное число)')
    expect(isCorrect('всі', find('все'), 'uk')).toBe(false)
    expect(isCorrect('все', find('всі'), 'uk')).toBe(false)
    expect(find('цю').prompt).toBe('эту')
    expect(find('якій').prompt).toContain('дательный / местный')
    const gap = exercises(ukrainian, 'cloze').find(item => item.entry.id === 'uk-tatoeba-7100957')!
    expect(gap.answer).toBe('цю')
    expect(gap.context).toMatchObject({ before: 'Вона вже знала ', after: ' історію.' })
    expect(isCorrect('ця', gap, 'uk')).toBe(false)
    expect(isCorrect('цю', gap, 'uk')).toBe(true)
  })
  it('distinguishes Ukrainian particle forms and limits preposition variants to sourced sentences', () => {
    const words = exercises(ukrainian, 'word')
    const find = (word: string) => words.find(item => item.answer === word)!
    expect(find('у').entry.frequencyRank).toBe(5)
    expect(find('б').prompt).toContain('после гласной')
    expect(find('би').prompt).toContain('после согласной')
    expect(find('ж').prompt).not.toBe(find('же').prompt)
    expect(isCorrect('би', find('б'), 'uk')).toBe(false)
    expect(isCorrect('же', find('ж'), 'uk')).toBe(false)
    const sentence = exercises(ukrainian, 'sentence').find(item => item.entry.id === 'uk-tatoeba-10134033')!
    expect(sentence.answer).toBe('Побачимось за годину.')
    expect(isCorrect('Побачимось через годину.', sentence, 'uk')).toBe(true)
    const gap = exercises(ukrainian, 'cloze').find(item => item.entry.id === 'uk-tatoeba-10128219')!
    expect(gap.context).toEqual({ before: 'Побачимось ', after: ' годину.' })
    expect(isCorrect('через', gap, 'uk')).toBe(true)
    expect(isCorrect('за', gap, 'uk')).toBe(false)
  })
  it('accepts sourced sentence variants without leaking them into missing-word answers', () => {
    for (const course of builtInCourses) {
      const variants = exercises(course, 'sentence').filter(item => item.alternatives.length)
      expect(variants.length).toBeGreaterThan(20)
      for (const item of variants) {
        expect(item.entry.sentenceSource?.translationId).toMatch(/^[1-9]\d*$/)
        for (const answer of item.alternatives) expect(isCorrect(answer, item, course.target.code, true)).toBe(true)
        const gap = exercises(course, 'cloze').find(gap => gap.entry.id === item.entry.id)!
        expect(gap.alternatives).toEqual([])
        expect(isCorrect(item.alternatives[0], gap, course.target.code)).toBe(false)
      }
    }
  })
  it('credits a first-try variant once but keeps a corrected variant on the original Again schedule', () => {
    const item = exercises(spanish, 'sentence').find(item => item.alternatives.length)!
    const now = new Date('2026-11-21T12:00:00Z')
    const options = { locale: 'es', strictAccents: true, assisted: false, now }
    const good = submitAnswer(item, initialProgress(now), item.alternatives[0], options)
    expect(good.autoAdvance).toBe(true)
    expect(good.progress.successes).toBe(1)
    const wrong = submitAnswer(item, initialProgress(now), 'incorrect', options)
    const corrected = submitCorrection(item, wrong.progress, item.alternatives[0], 'es', true)
    expect(corrected.autoAdvance).toBe(true)
    expect(corrected.progress).toBe(wrong.progress)
    expect(corrected.event).toBeNull()
    expect(corrected.progress.successes).toBe(0)
  })
  it('uses everyday meanings instead of misleading dictionary meta-definitions', () => {
    const meaning = (lang: string, word: string) => exercises(builtInCourses.find(c => c.target.code === lang)!, 'word').find(item => item.answer === word)!.prompt
    expect(meaning('es', 'al')).toBe('to the (a + el)')
    expect(meaning('es', 'he')).toContain('I have')
    expect(meaning('uk', 'кілька')).toBe('несколько')
    expect(meaning('uk', 'багато')).toBe('много')
    expect(meaning('ka', 'მჭირდება')).toBe('I need')
  })
  it('ships substantial, distinct, attributed offline material for every supported pair', () => {
    for (const course of builtInCourses) {
      const words = exercises(course, 'word'), sentences = exercises(course, 'sentence')
      expect(words.length).toBeGreaterThanOrEqual(1000)
      expect(sentences.length).toBeGreaterThanOrEqual(500)
      expect(new Set(words.map(item => item.answer.toLocaleLowerCase(course.target.code))).size).toBe(words.length)
      expect(new Set(course.entries.map(entry => entry.id)).size).toBe(course.entries.length)
      for (const entry of course.entries.filter(entry => entry.modes)) expect(entry.attribution).toMatch(/CC(?:[ -]BY|0)/)
      const contexts = exercises(course, 'cloze')
      expect(new Set(contexts.map(item => item.answer.toLocaleLowerCase(course.target.code))).size).toBeGreaterThan(100)
      for (const item of contexts) expect(`${item.context!.before}${item.answer}${item.context!.after}`).toBe(item.entry.sentence)
    }
  })
  it('creates only the explicitly supported practice cards', () => {
    expect(parseCourse(pack)).toBe(pack)
    expect(exercises(pack, 'word').map(x => x.entry.id)).toEqual(['vocab'])
    expect(exercises(pack, 'sentence').map(x => x.entry.id)).toEqual(['example'])
    expect(exercises(pack, 'cloze')[0].context).toEqual({ before: 'Es un ', after: '.' })
  })
  it('rejects invalid modes and missing content for enabled modes', () => {
    for (const entry of [
      { ...vocabulary, modes: [] }, { ...vocabulary, modes: ['word', 'word'] },
      { ...vocabulary, modes: ['invalid'] }, { ...vocabulary, modes: ['sentence'] },
      { ...sentence, word: 'absent' }, { ...vocabulary, meaning: '' },
    ]) expect(() => parseCourse({ ...pack, entries: [entry] })).toThrow()
  })
  it('restores valid cards but rejects progress for a mode the entry does not support', () => {
    const store = { ...emptyStore(), courses: [pack], activeCourse: pack.id }
    store.progress[`${pack.id}:word:vocab`] = initialProgress()
    expect(parseStore(JSON.parse(JSON.stringify(store))).progress[`${pack.id}:word:vocab`]).toBeDefined()
    store.progress[`${pack.id}:sentence:vocab`] = initialProgress()
    expect(() => parseStore(JSON.parse(JSON.stringify(store)))).toThrow()
  })
  it('keeps all original authored card IDs available in every practice mode', () => {
    for (const [index, course] of builtInCourses.entries()) {
      const prefix = ['es', 'uk', 'ka'][index], count = index === 0 ? 64 : 40
      for (const mode of ['word', 'cloze', 'sentence'] as const) {
        const keys = new Set(exercises(course, mode).map(item => item.key))
        for (let id = 1; id <= count; id++) expect(keys.has(`${course.id}:${mode}:${prefix}-${id}`)).toBe(true)
      }
    }
  })
})
