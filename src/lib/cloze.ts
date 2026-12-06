import type { Entry } from './types'

// Match a whole word, never a substring (e.g. Spanish “a” inside “casa”).
// Explicit forms support inflected words without modifying the vocabulary card.
export function clozeParts(entry: Entry, locale: string) {
  const sentence = entry.sentence.normalize('NFC')
  const answer = (entry.cloze?.answer ?? entry.word).normalize('NFC').toLocaleLowerCase(locale)
  const matches = [...new Intl.Segmenter(locale, { granularity: 'word' }).segment(sentence)]
    .filter(part => part.isWordLike && part.segment.toLocaleLowerCase(locale) === answer)
  const match = matches[(entry.cloze?.occurrence ?? 1) - 1]
  if (!match) return undefined
  return { answer: match.segment, before: sentence.slice(0, match.index), after: sentence.slice(match.index + match.segment.length) }
}
