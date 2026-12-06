import type { Entry } from '../lib/types'

/** Preserve authored entries and their progress IDs; append distinct corpus items. */
export function expandEntries(authored: Entry[], corpus: Entry[]): Entry[] {
  const words = new Set(authored.map(entry => entry.word.toLocaleLowerCase()))
  const sentences = new Set(authored.map(entry => entry.sentence.toLocaleLowerCase()))
  const ranks = new Map(corpus.filter(entry => entry.modes?.includes('word')).map(entry => [entry.word, entry]))
  return [...authored.map(entry => {
    if (entry.frequencyRank !== undefined) return entry
    const source = ranks.get(entry.word)
    return { ...entry, frequencyRank: source?.frequencyRank, ...(source?.frequencyLemma ? { frequencyLemma: source.frequencyLemma } : {}) }
  }), ...corpus.filter(entry => {
    const key = (entry.modes?.includes('word') ? entry.word : entry.sentence).toLocaleLowerCase()
    const seen = entry.modes?.includes('word') ? words : sentences
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })]
}
