import { useEffect, useState } from 'react'
import { BookOpen } from 'lucide-react'
import { App } from './App'
import { loadWebStore, type WebStore } from './lib/web-courses'

export function Startup() {
  const [loaded, setLoaded] = useState<WebStore | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setError('')
    loadWebStore().then(result => { if (active) setLoaded(result) }, reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Could not open your course. Please try again.')
    })
    return () => { active = false }
  }, [])
  if (loaded) return <App loaded={loaded} />
  return <main className="startup-card" aria-busy={!error}>
    <div className="brand"><span className="brand-symbol"><BookOpen size={20} /></span>Lilt</div>
    {error ? <><h1>Couldn’t open your course</h1><p role="alert">{error}</p><button className="primary-button" onClick={() => window.location.reload()}>Reload and try again</button></>
      : <p role="status">Opening your course…</p>}
  </main>
}
