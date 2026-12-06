import { builtInCourses } from '../data/courses'
import { emptyStore, parseStoreWithCourses, STORAGE_KEY } from './storage-core'
import type { Store } from './types'

export { emptyStore, parseCourse, downloadJson, STORAGE_KEY } from './storage-core'
export function parseStore(value: unknown): Store { return parseStoreWithCourses(value, builtInCourses) }

export function loadStore(): { store: Store; warning: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return { store: raw ? parseStore(JSON.parse(raw)) : emptyStore(), warning: '' }
  } catch {
    return { store: emptyStore(), warning: 'Saved progress could not be loaded. It has been left untouched. Export any new practice before closing, or restore a valid backup.' }
  }
}
