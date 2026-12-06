import { describe, expect, it } from 'vitest'
import { georgian } from '../src/data/georgian'
import { coverage, exercises, initialProgress, submitAnswer } from '../src/lib/learning'
import { emptyStore, parseCourse, parseStore } from '../src/lib/storage'
import commonForms from '../scripts/corpus/common-forms.json'

describe('Georgian everyday verb forms', () => {
  const words = exercises(georgian, 'word')
  it('includes every selected form once with explicit source-family ordering', () => {
    const ranks: Record<string, number> = { 'ყოფნა': 2, 'მაქვს': 9, 'მინდა': 20 }
    for (const group of commonForms.ka) for (const form of group.forms) {
      const matches = words.filter(item => item.answer === form.word)
      expect(matches).toHaveLength(1)
      expect(matches[0].entry.frequencyLemma).toBe(group.frequencyLemma)
      expect(matches[0].entry.frequencyRank).toBe(ranks[group.frequencyLemma])
      if (!['ვარ', 'ხარ', 'არის'].includes(form.word)) {
        expect(matches[0].prompt).toBe(form.meaning)
        expect(matches[0].entry.attribution).toContain(group.source)
      }
    }
    expect(words.find(item => item.answer === 'ვარ')).toMatchObject({ key: 'en-ka-foundations:word:ka-35', prompt: 'I am' })
    expect(words.findIndex(item => item.answer === 'ვარ')).toBeLessThan(15)
    expect(words.find(item => item.answer === 'გაქვს')?.prompt).not.toBe(words.find(item => item.answer === 'გაქვთ')?.prompt)
  })
  it('keeps related forms as independent recall and FSRS cards', () => {
    const now = new Date('2026-11-21T12:00:00Z')
    const item = words.find(item => item.answer === 'ვართ')!
    const result = submitAnswer(item, initialProgress(now), item.answer, { now, locale: 'ka', strictAccents: false, assisted: false })
    const store = { ...emptyStore(), activeCourse: georgian.id, progress: { [item.key]: result.progress }, events: [result.event] }
    const restored = parseStore(JSON.parse(JSON.stringify(store)))
    expect(restored.progress[item.key]).toEqual(result.progress)
    expect(restored.progress[words.find(item => item.answer === 'ვარ')!.key]).toBeUndefined()
    expect(coverage('ვართ ვარ იყვნენ', georgian, restored.progress).matched).toBe(1)
  })
  it('validates frequency-family metadata in imported packs', () => {
    const entry = words.find(item => item.answer === 'გვაქვს')!.entry
    const pack = { ...georgian, id: 'my-georgian', entries: [entry] }
    expect(parseCourse(pack).entries[0].frequencyLemma).toBe('მაქვს')
    expect(() => parseCourse({ ...pack, entries: [{ ...entry, frequencyRank: undefined }] })).toThrow('source rank')
    expect(() => parseCourse({ ...pack, entries: [{ ...entry, frequencyLemma: '' }] })).toThrow('frequency lemma')
  })
  it('omits rejected new sentences and keeps the source-backed replacements', () => {
    const sentences = exercises(georgian, 'sentence')
    expect(sentences.some(item => /8979443|7980340/.test(item.key))).toBe(false)
    expect(sentences.find(item => item.key.endsWith('8453177'))).toMatchObject({ answer: 'ისინი არიან ბიბლიოთეკაში.', prompt: "They're in the library." })
    expect(sentences.find(item => item.key.endsWith('6194939'))).toMatchObject({ answer: 'კუებს კბილები არ აქვთ.', prompt: "Turtles don't have teeth." })
  })
})
