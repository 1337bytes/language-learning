import { describe, expect, it } from 'vitest'
import { indexVocabulary, searchVocabulary } from '../src/lib/vocabulary'
import { initialProgress } from '../src/lib/learning'
import type { Exercise } from '../src/lib/types'

function word(answer: string, prompt: string, sentence = ''): Exercise {
  return { key: `course:word:${answer}`, mode: 'word', answer, prompt, alternatives: [], entry: { id: answer, word: answer, meaning: prompt, sentence, translation: '', note: '' } }
}

describe('indexed vocabulary search', () => {
  const items = [word('café', 'coffee', 'Quiero café caliente.'), word('niño', 'boy'), word('nino', 'a different form')]
  const index = indexVocabulary(items, 'es')
  it('finds answers, translations and context with case and accent tolerance', () => {
    for (const query of [' CAFÉ ', 'cafe', 'COFFEE', 'caliente']) {
      expect(searchVocabulary(index, query, 'es', {}, 'All')).toEqual([items[0]])
    }
    expect(searchVocabulary(index, '', 'es', {}, 'All')).toEqual(items)
    expect(searchVocabulary(index, 'absent', 'es', {}, 'All')).toEqual([])
  })
  it('keeps distinct Spanish and Ukrainian letters distinct', () => {
    expect(searchVocabulary(index, 'nino', 'es', {}, 'All')).toEqual([items[2]])
    const ukrainian = [word('їсти', 'есть'), word('його', 'его')]
    const ukIndex = indexVocabulary(ukrainian, 'uk')
    expect(searchVocabulary(ukIndex, ' ЇСТИ ', 'uk', {}, 'All')).toEqual([ukrainian[0]])
    expect(searchVocabulary(ukIndex, 'істи', 'uk', {}, 'All')).toEqual([])
    expect(searchVocabulary(ukIndex, 'иого', 'uk', {}, 'All')).toEqual([])
    expect(searchVocabulary(ukIndex, 'ЕГО', 'uk', {}, 'All')).toEqual([ukrainian[1]])
  })
  it('supports Georgian and locale-specific casing', () => {
    const georgian = word('წყალი', 'water')
    expect(searchVocabulary(indexVocabulary([georgian], 'ka'), 'წყა', 'ka', {}, 'All')).toEqual([georgian])
    const turkish = word('IŞIK', 'light')
    expect(searchVocabulary(indexVocabulary([turkish], 'tr'), 'ışık', 'tr', {}, 'All')).toEqual([turkish])
  })
  it('updates learning filters without rebuilding or mutating the text index', () => {
    const failed = { ...initialProgress(), attempts: 1 }
    const recalled = { ...initialProgress(), attempts: 1, successes: 1 }
    const progress = { [items[0].key]: failed, [items[1].key]: recalled }
    expect(searchVocabulary(index, '', 'es', progress, 'New')).toEqual([items[2]])
    expect(searchVocabulary(index, '', 'es', progress, 'Learning')).toEqual([items[0]])
    expect(searchVocabulary(index, '', 'es', progress, 'Recalled')).toEqual([items[1]])
    expect(searchVocabulary(index, 'coffee', 'es', { ...progress, [items[0].key]: recalled }, 'Recalled')).toEqual([items[0]])
    expect(searchVocabulary(index, '', 'es', {}, 'New')).toEqual(items)
  })
})
