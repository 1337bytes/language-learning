import { foldAccents } from './learning'
import type { Exercise, Progress } from './types'

export const vocabularyFilters = ['All', 'New', 'Learning', 'Recalled'] as const
export type VocabularyFilter = typeof vocabularyFilters[number]
export type VocabularyIndex = { item: Exercise; searchable: string }[]

export function vocabularyStatus(item: Exercise, progress: Record<string, Progress>): Exclude<VocabularyFilter, 'All'> {
  return progress[item.key]?.successes ? 'Recalled' : progress[item.key] ? 'Learning' : 'New'
}

export function indexVocabulary(items: Exercise[], locale: string): VocabularyIndex {
  return items.map(item => ({ item, searchable: foldAccents(`${item.answer} ${item.prompt} ${item.entry.sentence}`.toLocaleLowerCase(locale)) }))
}

export function searchVocabulary(index: VocabularyIndex, query: string, locale: string, progress: Record<string, Progress>, filter: VocabularyFilter): Exercise[] {
  const search = foldAccents(query.trim().toLocaleLowerCase(locale))
  return index.filter(({ item, searchable }) => (filter === 'All' || vocabularyStatus(item, progress) === filter)
    && searchable.includes(search)).map(({ item }) => item)
}
