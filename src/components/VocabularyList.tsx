import { useEffect, useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { Exercise, Progress } from '../lib/types'
import { indexVocabulary, searchVocabulary, vocabularyFilters as filters, vocabularyStatus } from '../lib/vocabulary'

const pageSize = 50
export function VocabularyList({ items, progress, query, locale, practice }: {
  items: Exercise[]; progress: Record<string, Progress>; query: string; locale: string; practice: (item: Exercise) => void
}) {
  const [filter, setFilter] = useState<typeof filters[number]>('All')
  const [page, setPage] = useState(0)
  const status = (item: Exercise) => vocabularyStatus(item, progress)
  const index = useMemo(() => indexVocabulary(items, locale), [items, locale])
  const matches = useMemo(() => searchVocabulary(index, query, locale, progress, filter), [index, progress, query, locale, filter])
  useEffect(() => setPage(0), [query, filter, items])
  const currentPage = Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1))
  const first = currentPage * pageSize
  return <>
    <div className="library-filters" aria-label="Filter by learning status">
      {filters.map(value => <button key={value} className={filter === value ? 'selected' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}
      <span role="status">{matches.length.toLocaleString()} {matches.length === 1 ? 'item' : 'items'}</span>
    </div>
    <div className="word-list">{matches.slice(first, first + pageSize).map((item, index) => <button className="word-row" key={item.key} onClick={() => practice(item)}>
      <span className="word-number">{first + index + 1}</span>
      <span className="word-copy"><strong lang={locale}>{item.context ? `${item.context.before}____${item.context.after}` : item.answer}</strong><span>{item.prompt}</span></span>
      <span className={`word-status ${status(item) === 'Recalled' ? 'known' : ''}`}>{status(item)}</span><ArrowRight size={16} />
    </button>)}{matches.length === 0 && <p className="no-results">No matches. Try another search or learning status.</p>}</div>
    {matches.length > pageSize && <nav className="library-pagination" aria-label="Vocabulary pages">
      <button className="secondary-button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
      <span>{first + 1}–{Math.min(first + pageSize, matches.length)} of {matches.length.toLocaleString()}</span>
      <button className="secondary-button" disabled={first + pageSize >= matches.length} onClick={() => setPage(currentPage + 1)}>Next</button>
    </nav>}
  </>
}
