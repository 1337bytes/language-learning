import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowRight, BookOpen, ChartNoAxesCombined, Check, ChevronDown, CircleHelp, Feather, Globe2, Headphones, CircleAlert, Settings2, Upload, Volume2, X } from 'lucide-react'
import { HStack, Text, VStack } from '@loom/primitives'
import { VocabularyList } from './components/VocabularyList'
import { AnswerInput } from './components/AnswerInput'
import { Metric } from './components/Metric.loom'
import { PracticePrompt } from './components/PracticePrompt.loom'
import { ClozePrompt } from './components/ClozePrompt.loom'
import { courseCatalog } from './data/course-catalog'
import { loadBuiltInCourse, parseWebStore, type WebStore } from './lib/web-courses'
import { modes } from './lib/types'
import { accentCorrection, coverage, exercises, initialProgress, nextExercise, normalizeAnswer, submitAnswer, submitCorrection, stages } from './lib/learning'
import { downloadJson, parseCourse, STORAGE_KEY } from './lib/storage-core'
import type { Exercise, Mode, Store } from './lib/types'
import { deferCorrectedExercise, isReviewReady, nextReviewAt, type ReviewDeferrals } from './lib/review-queue'

const modeLabels: Record<Mode, string> = { word: 'Words', cloze: 'Missing word', sentence: 'Sentences' }
const characterKeys: Record<string, string> = { es: 'áéíóúüñ¿¡', uk: 'іїєґй’', ka: 'აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ' }
type View = 'learn' | 'library' | 'progress' | 'settings'
const localDay = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`

export function App({ loaded }: { loaded: WebStore }) {
  const [builtIns, setBuiltIns] = useState(loaded.builtIns)
  const [loadingCourse, setLoadingCourse] = useState<string | null>(null)
  const courseRequest = useRef(0)
  const [store, setStore] = useState<Store>(loaded.store)
  const [warning, setWarning] = useState(loaded.warning)
  const [canSave, setCanSave] = useState(!loaded.warning)
  const [view, setView] = useState<View>('learn')
  const mode = store.mode
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState<'correct' | 'incorrect' | null>(null)
  const [assisted, setAssisted] = useState(false)
  const attemptLock = useRef(false)
  const [reviewDue, setReviewDue] = useState<Date | null>(null)
  const [lastResult, setLastResult] = useState<{ exercise: Exercise; input: string; locale: string; assisted: boolean; corrected?: boolean } | null>(null)
  const [query, setQuery] = useState('')
  const [passage, setPassage] = useState('Hoy quiero hablar con mi amigo. Tengo tiempo para aprender. La vida es bella.')
  const [toast, setToast] = useState('')
  const [now, setNow] = useState(() => new Date())
  const [deferrals, setDeferrals] = useState<ReviewDeferrals>({})
  const [showMethod, setShowMethod] = useState(false)
  const answerRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const packRef = useRef<HTMLInputElement>(null)
  const backupRef = useRef<HTMLInputElement>(null)
  const courses = useMemo(() => [...courseCatalog, ...store.courses], [store.courses])
  const course = [...builtIns, ...store.courses].find(item => item.id === store.activeCourse)!
  const items = exercises(course, mode)
  const active = useMemo(() => items.find(item => item.key === activeKey) ?? nextExercise(items, store.progress, now, deferrals), [items, activeKey, store.progress, now, deferrals])
  const nextReview = useMemo(() => active ? undefined : nextReviewAt(items, store.progress, now, deferrals), [active, items, store.progress, now, deferrals])
  const progress = active ? store.progress[active.key] ?? initialProgress(now) : null
  const courseEvents = useMemo(() => store.events.filter(event => event.key.startsWith(`${course.id}:`)), [store.events, course.id])
  const todayEvents = useMemo(() => {
    const today = localDay(now)
    return courseEvents.filter(event => localDay(new Date(event.at)) === today)
  }, [courseEvents, now])
  const recalledToday = useMemo(() => todayEvents.filter(event => event.stage === 3 && event.correct && !event.assisted).length, [todayEvents])
  const allItems = useMemo(() => modes.flatMap(type => exercises(course, type)), [course])
  const itemByKey = useMemo(() => new Map(modes.flatMap(type => exercises(course, type, { includeRetired: true })).map(item => [item.key, item])), [course])
  const learned = useMemo(() => allItems.filter(item => (store.progress[item.key]?.successes ?? 0) > 0).length, [allItems, store.progress])
  const due = useMemo(() => allItems.filter(item => isReviewReady(store.progress[item.key], now, deferrals[item.key])).length, [allItems, store.progress, now, deferrals])
  const inProgress = useMemo(() => allItems.filter(item => store.progress[item.key] && store.progress[item.key].successes === 0).length, [allItems, store.progress])
  const coverageResult = useMemo(() => view === 'progress' ? coverage(passage, course, store.progress) : null, [view, passage, course, store.progress])
  const correction = feedback && active ? accentCorrection(answer, active, course.target.code) : null
  const lastCorrection = useMemo(() => lastResult ? accentCorrection(lastResult.input, lastResult.exercise, lastResult.locale) : null, [lastResult])

  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(timer) }, [])
  useEffect(() => {
    if (!canSave) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)) }
    catch { setWarning('Your browser could not save progress. Export a backup before closing this tab.'); setCanSave(false) }
  }, [store, canSave])
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 5000); return () => clearTimeout(timer) }, [toast])
  useEffect(() => { if (view === 'learn') answerRef.current?.focus({ preventScroll: true }) }, [view, active?.key, progress?.stage, feedback])
  useEffect(() => { const sync = () => setWarning('Progress changed in another tab. Export this tab’s practice before reloading to avoid overwriting it.'); const handler = (event: StorageEvent) => { if (event.key === STORAGE_KEY) { setCanSave(false); sync() } }; window.addEventListener('storage', handler); return () => window.removeEventListener('storage', handler) }, [])

  useEffect(() => { if (active && activeKey === null) setActiveKey(active.key) }, [active?.key, activeKey])

  useEffect(() => { if (!feedback) attemptLock.current = false }, [active?.key, feedback, course.id, mode, view])

  function clearAnswer() { setAnswer(''); setFeedback(null); setAssisted(false); setReviewDue(null) }
  function changeMode(next: Mode) { setLastResult(null); setStore(current => ({ ...current, mode: next })); setActiveKey(null); clearAnswer() }
  async function changeCourse(id: string) {
    if (id === course.id) return
    const request = ++courseRequest.current
    setLoadingCourse(id)
    try {
      const next = store.courses.find(item => item.id === id) ?? await loadBuiltInCourse(id)
      if (request !== courseRequest.current) return
      setBuiltIns(current => current.some(item => item.id === next.id) || store.courses.some(item => item.id === next.id) ? current : [...current, next])
      setLastResult(null); setPassage(next.entries.filter(entry => !entry.retired && entry.sentence).slice(0, 3).map(entry => entry.sentence).join(' '))
      setQuery(''); setStore(current => ({ ...current, activeCourse: id })); setActiveKey(null); clearAnswer()
    } catch (error) {
      if (request === courseRequest.current) setToast(error instanceof Error ? error.message : 'Could not load this course. Try again.')
    } finally { if (request === courseRequest.current) setLoadingCourse(null) }
  }
  function check(reveal = false) {
    if (!active || !progress) return
    if (feedback) {
      const result = submitCorrection(active, progress, answer, course.target.code, store.strictAccents)
      if (result.autoAdvance) {
        setLastResult({ exercise: active, input: answer, locale: course.target.code, assisted: true, corrected: true })
        advance()
      } else {
        answerRef.current?.focus({ preventScroll: true })
      }
      return
    }
    if (attemptLock.current) return
    attemptLock.current = true
    const result = submitAnswer(active, progress, answer, { locale: course.target.code, strictAccents: store.strictAccents, assisted, reveal, now: new Date() })
    setStore(current => ({ ...current, progress: { ...current.progress, [active.key]: result.progress }, events: [...current.events, result.event] }))
    if (result.autoAdvance) {
      setLastResult({ exercise: active, input: answer, locale: course.target.code, assisted: result.assisted })
      setActiveKey(null)
      clearAnswer(); setNow(new Date())
    } else {
      setLastResult(null)
      setActiveKey(active.key)
      setAssisted(result.assisted)
      setFeedback('incorrect')
      setReviewDue(result.progress.card.due)
    }
  }

  function advance() {
    if (!feedback || !active) return
    const advancedAt = new Date()
    setDeferrals(current => deferCorrectedExercise(current, active.key, advancedAt))
    setActiveKey(null)
    clearAnswer(); setNow(advancedAt)
  }
  function listen() {
    if (!active) return
    if (!('speechSynthesis' in window)) { setToast('Speech is not available in this browser.'); return }
    if (!feedback) setAssisted(true)
    const speech = new SpeechSynthesisUtterance(active.answer)
    speech.lang = course.target.code; speech.rate = 0.8
    speech.onerror = () => setToast('Audio is unavailable. Check your device’s installed language voices.')
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(speech)
  }
  async function importFile(file: File | undefined, type: 'pack' | 'backup') {
    if (!file) return
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Please choose a JSON file smaller than 10 MB.')
      const parsed: unknown = JSON.parse(await file.text())
      if (type === 'pack') {
        const pack = parseCourse(parsed)
        if (courses.some(item => item.id === pack.id)) throw new Error('A course with this ID already exists. Give the new pack its own ID.')
        ++courseRequest.current; setLoadingCourse(null)
        setStore(current => ({ ...current, courses: [...current.courses, pack], activeCourse: pack.id }))
        setLastResult(null); setView('learn'); setActiveKey(null); clearAnswer(); setToast(`Ready to learn ${pack.target.name} from ${pack.source.name}.`)
      } else {
        const restored = await parseWebStore(parsed)
        const backup = restored.store
        if (!window.confirm('Replace this browser’s progress with this backup? Export your current progress first if you want to keep it.')) return
        ++courseRequest.current; setLoadingCourse(null); setBuiltIns(restored.builtIns)
        setLastResult(null); setDeferrals({}); setStore(backup); setCanSave(true); setWarning(''); setActiveKey(null); clearAnswer(); setToast('Your progress has been restored.')
      }
    } catch (error) { setToast(error instanceof Error ? error.message : 'Could not import this file.') }
  }
  function practice(item: Exercise) { setLastResult(null); setActiveKey(item.key); clearAnswer(); setView('learn') }
  function addAccent(char: string) {
    const input = answerRef.current
    const start = input?.selectionStart ?? answer.length, end = input?.selectionEnd ?? answer.length
    setAnswer(answer.slice(0, start) + char + answer.slice(end))
    requestAnimationFrame(() => { input?.focus(); input?.setSelectionRange(start + char.length, start + char.length) })
  }

  return <div className="app-shell">
    <a href="#main" className="skip-link">Skip to practice</a>
    <aside className="sidebar">
      <a className="brand" href="#" onClick={event => { event.preventDefault(); setView('learn') }} aria-label="Lilt home"><span className="brand-symbol"><BookOpen size={20} /></span>Lilt</a>
      <div className="course-control"><div><label htmlFor="course">Course</label><select id="course" title={`${course.target.name} from ${course.source.name}`} value={loadingCourse ?? course.id} disabled={loadingCourse !== null} onChange={event => void changeCourse(event.target.value)}>{courses.map(item => <option key={item.id} value={item.id}>{item.target.name} from {item.source.name}</option>)}</select></div><ChevronDown size={14} /></div>{loadingCourse && <p className="course-loading" role="status">Opening course…</p>}
      <nav aria-label="Main navigation">{([
        ['learn', BookOpen, 'Practice'], ['library', Globe2, 'Vocabulary'], ['progress', ChartNoAxesCombined, 'Progress'],
      ] as const).map(([id, Icon, label]) => <button key={id} className={`nav-item ${view === id ? 'selected' : ''}`} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}><Icon size={19} />{label}{id === 'learn' && due > 0 && <span className="nav-count">{due}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><button className={`nav-item ${view === 'settings' ? 'selected' : ''}`} aria-current={view === 'settings' ? 'page' : undefined} onClick={() => setView('settings')}><Settings2 size={19} />Preferences & data</button><div className="open-source">Open-source language learning</div></div>
    </aside>

    <main id="main" className="main">
      <header className="topbar"><span><span className="breadcrumb">{course.source.name}</span><ArrowRight size={12} /><span>{course.target.name}</span></span><button className="mobile-preferences icon-button" onClick={() => setView('settings')} aria-label="Preferences and data"><Settings2 size={17} /></button><button className="method-button" onClick={() => setShowMethod(true)}><CircleHelp size={17} />How it works</button></header>
      {warning && <div className="warning" role="alert">{warning}</div>}
      {view === 'learn' && <>
        <section className="page-heading practice-heading"><h1>Practice</h1><p>Build your {course.target.name} vocabulary, one answer at a time.</p></section>
        <div className="learning-grid"><section className="practice-area" aria-label="Typing practice">
          <div className="practice-toolbar"><div className="tabs" aria-label="Practice type">{modes.map(type => <button key={type} className={mode === type ? 'active' : ''} aria-pressed={mode === type} onClick={() => changeMode(type)}>{modeLabels[type]}</button>)}</div><span className="course-size">{items.length} {mode === 'cloze' ? 'sentence gaps' : mode === 'word' ? 'words' : 'sentences'}</span></div>
          {lastResult && <div className={`last-result ${lastCorrection ? 'with-correction' : ''}`} role="status"><Check size={16} /><span>{lastResult.corrected ? 'Corrected — kept for another try:' : lastResult.assisted ? 'With a hint — scheduled for another try:' : lastCorrection ? 'Accepted — notice the accent:' : 'Correct:'}</span><strong lang={lastResult.locale}>{lastCorrection ? lastCorrection.map((part, index) => <span key={index} className={part.highlight ? 'accent-letter' : undefined}>{part.char}</span>) : lastResult.exercise.answer}</strong></div>}
          {active && progress ? <article className="practice-card">
            <div className="card-topline"><span className="exercise-label">{modeLabels[mode]}<span className="review-label">{progress.card.reps > 0 ? 'Review' : 'New'}</span></span><button className="icon-button" onClick={listen} aria-label="Listen to the answer" title="Listen (counts as a hint during recall)"><Volume2 size={20} /></button></div>

            <div className={`prompt ${mode !== 'word' ? 'sentence-prompt' : ''}`} dir={course.target.direction ?? 'ltr'} lang={course.target.code}>{mode === 'cloze' && active.context ? <ClozePrompt sentence={`${active.context.before}${feedback ? active.answer : '____'}${active.context.after}`} translation={active.prompt} /> : <PracticePrompt source={active.prompt} scaffold={feedback ? active.answer : ''} instruction={mode === 'word' ? 'Translate the word.' : 'Translate the sentence.'} />}</div>
            <form onSubmit={event => { event.preventDefault(); check() }}>
              <label className="answer-label" htmlFor="answer">{mode === 'cloze' ? 'Missing word in' : 'Your answer in'} {course.target.name}</label>
              <div className={`answer-field ${feedback ?? ''}`}><AnswerInput inputRef={answerRef} multiline={mode === 'sentence'} locale={course.target.code} direction={course.target.direction ?? 'ltr'} value={answer} onChange={setAnswer} onSubmit={() => check()} placeholder={mode === 'cloze' ? 'Type only the missing word…' : mode === 'word' ? 'Type the word…' : 'Type the whole sentence…'} />{feedback === 'correct' && <Check size={22} />}</div>
              <div className="input-tools">{characterKeys[course.target.code] && <div className={`accent-keys keys-${course.target.code}`} aria-label={`${course.target.name} characters`}>{characterKeys[course.target.code].split('').map(char => <button key={char} type="button" onClick={() => addAccent(char)} aria-label={`Insert ${char}`}>{char}</button>)}</div>}<span title="Quotes and sentence dashes are optional. Keep apostrophes and hyphens inside words.">{store.strictAccents ? 'Accents required.' : 'Accents optional.'} Sentence punctuation optional.</span></div>

              {correction && <div className="accent-correction" role="status"><span>{feedback === 'correct' ? 'Accepted — notice the spelling:' : 'Check the spelling:'}</span><strong lang={course.target.code}>{correction.map((part, index) => <span key={index} className={part.highlight ? 'accent-letter' : undefined}>{part.char}</span>)}</strong></div>}
              <div id="answer-feedback" aria-live="polite" className={`feedback ${feedback ?? ''}`}>{feedback === 'correct' ? <><Check size={17} /><span>{assisted ? 'That’s it. We’ll bring it back for another try.' : 'Correct.'}</span></> : feedback === 'incorrect' ? <><CircleAlert size={17} /><span>The answer is <strong lang={course.target.code}>{active.answer}</strong>. Edit your answer and press Enter to try again.</span></> : assisted ? <span>Hint used. This attempt won’t count as independent recall.</span> : <span><span className="keyboard-hint">↵</span> {answer.trim() ? 'Enter to check' : 'Type an answer, or press Enter to reveal'}</span>}</div>
              <div className="card-actions">{!feedback ? <><button type="button" className="text-button" onClick={() => check(true)}><CircleHelp size={16} />I don’t know</button><button className="primary-button" type="submit">{answer.trim() ? 'Check answer' : 'Show answer'}<span className="enter-key">↵</span></button></> : <><span className="next-label">{assisted || feedback === 'incorrect' ? 'Saved for another try.' : 'Saved.'} {reviewDue && <span title={reviewDue.toLocaleString()}>Your next review is scheduled.</span>}</span><div className="correction-actions"><button type="button" className="text-button" onClick={advance}>Skip for now</button><button type="submit" className="primary-button">Check correction<span className="enter-key">↵</span></button></div></>}</div>
            </form>
            {feedback && <div className="context-note"><span>{active.entry.sentence ? 'IN CONTEXT' : 'WORD NOTE'}</span>{active.entry.sentence && <><p lang={course.target.code}>{active.entry.sentence}</p><p>{active.entry.translation}</p></>}{feedback && <small>{active.entry.note}</small>}{active.entry.attribution && <details className="source-note"><summary>Source</summary><small>{active.entry.attribution}</small></details>}</div>}
          </article> : <article className="practice-card empty-state"><Check size={32} /><h2>All set for now.</h2><p>{nextReview ? `Next review at ${nextReview.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. ` : 'Your next review will appear when it’s due. '}Try {mode === 'word' ? 'sentences' : 'words'} in the meantime.</p><button className="primary-button" onClick={() => changeMode(mode === 'word' ? 'sentence' : 'word')}>Practice {mode === 'word' ? 'sentences' : 'words'}<ArrowRight size={16} /></button></article>}
        </section><aside className="learning-aside">
          <section className="daily-card">
            <div className="section-heading"><h2>Today</h2><button className="text-button" onClick={() => setView('settings')}>Edit goal</button></div>
            <div className="goal-total"><strong>{recalledToday}</strong><span>/ {store.goal} recalls</span></div>
            <progress className="daily-progress" value={Math.min(recalledToday, store.goal)} max={store.goal} aria-label="Daily recall goal" />
            <p>{recalledToday >= store.goal ? 'Daily goal complete.' : `${Math.max(0, store.goal - recalledToday)} more to reach your daily goal.`}</p>
            <div className="daily-stats"><Metric value={String(due)} label="Due for review" /><Metric value={String(inProgress)} label="Still learning" /></div>
          </section>
          <section className="session-help"><h3>Keyboard shortcuts</h3><p><kbd>Enter</kbd><span>Check answer and continue</span></p><p><kbd>Enter</kbd><span>Reveal when the field is empty</span></p></section>
          <div className="privacy-note">Progress saved in this browser.</div>
        </aside></div>
      </>}

      {view === 'library' && <section className="secondary-page"><h1>Vocabulary</h1><p>Browse your course and practice individual items.</p><div className="library-toolbar"><input aria-label="Search vocabulary" placeholder="Find a word or meaning…" value={query} onChange={event => setQuery(event.target.value)} /><div className="tabs">{modes.map(type => <button key={type} className={mode === type ? 'active' : ''} aria-pressed={mode === type} onClick={() => changeMode(type)}>{modeLabels[type]}</button>)}</div></div><VocabularyList key={`${course.id}:${mode}`} items={items} progress={store.progress} query={query} locale={course.target.code} practice={practice} /><details className="attribution"><summary>Course sources</summary><p>{course.attribution}</p></details></section>}

      {view === 'progress' && coverageResult && <section className="secondary-page"><h1>Progress</h1><p>Your recall history and practiced word coverage.</p><div className="progress-metrics"><Metric value={String(learned)} label="items recalled independently" /><Metric value={String(todayEvents.length)} label="attempts today" /><Metric value={String(due)} label="reviews ready now" /></div><section className="coverage-card"><HStack gap={3} align="center"><Globe2 size={23} /><h2>Text coverage</h2></HStack><p>Paste {course.target.name} text to see how much uses word forms you’ve recalled. Aim toward 80% over time; coverage varies with the text.</p><label htmlFor="passage">Your {course.target.name} passage</label><textarea id="passage" rows={4} maxLength={20000} value={passage} onChange={event => setPassage(event.target.value)} dir={course.target.direction ?? 'ltr'} /><div className="coverage-result"><strong>{coverageResult.percent}%</strong><div><b>practiced word coverage</b><span>{coverageResult.matched} of {coverageResult.total} word occurrences matched</span></div></div><div className="coverage-meter"><span style={{ width: `${coverageResult.percent}%` }} /><i title="80% aspiration" /></div><p className="coverage-preview" lang={course.target.code} dir={course.target.direction ?? 'ltr'}>{[...new Intl.Segmenter(course.target.code, { granularity: 'word' }).segment(passage)].map((part, index) => <mark key={index} className={coverageResult.known.has(normalizeAnswer(part.segment, course.target.code)) ? 'matched' : ''}>{part.segment}</mark>)}</p><small>This measures exact practiced forms, not comprehension or lasting mastery. Sentence practice doesn’t automatically mark each word as known.</small></section><section className="activity-card"><h2>Recent activity</h2>{courseEvents.slice(-8).reverse().map((event, index) => <div className="activity-row" key={`${event.at}-${index}`}><span className={`activity-dot ${event.correct && !event.assisted ? 'success' : ''}`} /><span>{itemByKey.get(event.key)?.answer}</span><small>{stages[event.stage]} · {event.assisted ? 'with a hint' : event.correct ? 'correct' : 'practice again'}{itemByKey.get(event.key)?.entry.retired ? ' · Retired' : ''}</small><time>{new Date(event.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time></div>)}{!courseEvents.length && <p>Your practice history will appear here.</p>}</section></section>}

      {view === 'settings' && <section className="secondary-page"><h1>Preferences & data</h1><p>Adjust your practice and manage your courses and progress.</p><section className="settings-card"><h2>Daily goal</h2><p>Count answers you recalled without revealing or hearing them.</p><div className="goal-options">{[5, 10, 20].map(goal => <button className={store.goal === goal ? 'selected' : ''} aria-pressed={store.goal === goal} key={goal} onClick={() => setStore(current => ({ ...current, goal }))}><strong>{goal}</strong><span>recalls / day</span></button>)}</div></section><section className="settings-card"><h2>Accent handling</h2><p>By default, missing accents are accepted. The correct spelling appears after your answer, with changed letters highlighted in orange. Distinct letters such as ñ, ї, and й remain distinct, even with accents optional.</p><label className="toggle-row"><input type="checkbox" checked={store.strictAccents} onChange={event => setStore(current => ({ ...current, strictAccents: event.target.checked }))} />Strict accents — require the exact accent marks</label></section><section className="settings-card"><Globe2 className="settings-icon" /><h2>Language courses</h2><p>Import a language pack with a source language, a target language, words, and sentence pairs. Included courses teach Spanish from English, Ukrainian from Russian, and Georgian from English. Add more pairs with your own content.</p><div className="button-row"><button className="primary-button" onClick={() => packRef.current?.click()}><Upload size={16} />Import course pack</button><button className="secondary-button" onClick={() => downloadJson({ ...course, id: 'my-new-course', entries: [course.entries.find(entry => !entry.retired)!] }, 'lilt-course-template.json')}><ArrowDownToLine size={16} />Get template</button></div><p className="small-print">JSON · up to 10 MB · language-aware typing and right-to-left layouts</p></section><section className="settings-card"><h2>Progress backups</h2><p>Progress is saved on this browser and device. Export a backup to move it elsewhere or keep a copy.</p><div className="button-row"><button className="secondary-button" onClick={() => downloadJson(store, `lilt-progress-${new Date().toISOString().slice(0, 10)}.json`)}><ArrowDownToLine size={16} />Export progress</button><button className="secondary-button" onClick={() => backupRef.current?.click()}><Upload size={16} />Restore backup</button></div></section><section className="settings-card about-card"><Feather size={24} /><VStack gap={2}><Text typography="headline">About Lilt</Text><Text typography="callout" color="textMuted">Open-source language learning. Built with Loom and FSRS spaced repetition.</Text></VStack><p className="attribution">{course.attribution}</p><p className="small-print">Speech uses voices supplied by your browser or operating system. Availability and offline support vary.</p></section></section>}
      
    </main>
    <input ref={packRef} className="visually-hidden" type="file" accept=".json,application/json" aria-label="Import course JSON" onChange={event => { void importFile(event.target.files?.[0], 'pack'); event.target.value = '' }} />
    <input ref={backupRef} className="visually-hidden" type="file" accept=".json,application/json" aria-label="Restore progress JSON" onChange={event => { void importFile(event.target.files?.[0], 'backup'); event.target.value = '' }} />
    {toast && <div className="toast" role="status">{toast}<button onClick={() => setToast('')} aria-label="Dismiss notification"><X size={16} /></button></div>}
    {showMethod && <MethodDialog close={() => setShowMethod(false)} />}
  </div>
}

function MethodDialog({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className="method-dialog" aria-labelledby="method-title" onClose={close} onClick={event => { if (event.target === event.currentTarget) close() }}><div><button className="icon-button close-dialog" onClick={close} aria-label="Close explanation"><X size={21} /></button><h2 id="method-title">How practice works</h2><p>Practice starts with a question. There are no required copying stages or difficulty ratings.</p><ol><li><b>Type your answer.</b><span>Fill one word in Missing word mode, or translate a word or whole sentence.</span></li><li><b>Press Enter to check and move on.</b><span>Correct answers advance immediately. Orange accent corrections stay above the next question. An empty answer reveals the solution.</span></li><li><b>Pause only when you need to.</b><span>If you miss an answer, edit it and press Enter to check your correction, or skip it for now. Fixing it moves on without adding another review or correct-answer credit. The original result and review date stay saved.</span></li></ol><div className="dialog-note"><Headphones size={20} /><p>Audio and “I don’t know” are always available. Assisted answers come back for another try and don’t count as independent recall.</p></div><button className="primary-button" onClick={close}>Back to practice<ArrowRight size={17} /></button></div></dialog>
}
