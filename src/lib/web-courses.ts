import type { Course, Store } from './types'
import { courseCatalog } from '../data/course-catalog'
import { emptyStore, parseStoreWithCourses, STORAGE_KEY } from './storage-core'

const loaders: Record<string, () => Promise<Course>> = {
  'en-es-foundations': () => import('../data/spanish').then(module => module.spanish),
  'ru-uk-foundations': () => import('../data/ukrainian').then(module => module.ukrainian),
  'en-ka-foundations': () => import('../data/georgian').then(module => module.georgian),
}
export interface WebStore { store: Store; builtIns: Course[]; warning: string }
export class CourseLoadError extends Error {
  constructor() { super('The course could not be loaded. Check your connection and try again. Your saved progress has not been changed.') }
}

// A failed download is retryable; successful loads and concurrent requests share one promise.
export function createCourseLoader(sources: Record<string, () => Promise<Course>>) {
  const cache = new Map<string, Promise<Course>>()
  return (id: string): Promise<Course> => {
    const source = Object.hasOwn(sources, id) ? sources[id] : undefined
    if (!source) return Promise.reject(new Error('Course not found.'))
    const existing = cache.get(id)
    if (existing) return existing
    const pending = Promise.resolve().then(source).catch(() => {
      cache.delete(id)
      throw new CourseLoadError()
    })
    cache.set(id, pending)
    return pending
  }
}
export const loadBuiltInCourse = createCourseLoader(loaders)

export async function parseWebStore(value: unknown, load = loadBuiltInCourse): Promise<WebStore> {
  // This only discovers dependencies. The shared parser below still validates every field/key.
  const candidate = value as Partial<Store> | null
  const ids = new Set<unknown>([candidate?.activeCourse])
  if (candidate?.progress && typeof candidate.progress === 'object') {
    for (const key of Object.keys(candidate.progress)) ids.add(key.split(':')[0])
  }
  if (Array.isArray(candidate?.events)) {
    for (const event of candidate.events) if (typeof event?.key === 'string') ids.add(event.key.split(':')[0])
  }
  const builtIns = await Promise.all(courseCatalog.filter(course => ids.has(course.id)).map(course => load(course.id)))
  return { store: parseStoreWithCourses(value, builtIns), builtIns, warning: '' }
}

export async function loadWebStore(read = () => localStorage.getItem(STORAGE_KEY), load = loadBuiltInCourse): Promise<WebStore> {
  let raw: string | null
  let result: WebStore
  try {
    raw = read()
    result = await parseWebStore(raw ? JSON.parse(raw) : emptyStore(), load)
  } catch (error) {
    // Never treat a missing course chunk as a corrupt backup or start saving an empty store.
    if (error instanceof CourseLoadError) throw error
    const fallback = await parseWebStore(emptyStore(), load)
    return { ...fallback, warning: 'Saved progress could not be loaded. It has been left untouched. Export any new practice before closing, or restore a valid backup.' }
  }
  // Another tab can save while course chunks are downloading. Do not mount a stale,
  // writable store after that window; the user can reopen the current saved state.
  if (read() !== raw) throw new Error('Progress changed in another tab while opening this course. Reload to open the latest saved progress.')
  return result
}
