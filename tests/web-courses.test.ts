import { describe, expect, it, vi } from 'vitest'
import { builtInCourses } from '../src/data/courses'
import { courseCatalog } from '../src/data/course-catalog'
import { createCourseLoader, CourseLoadError, loadWebStore, parseWebStore } from '../src/lib/web-courses'
import { emptyStore, parseStore } from '../src/lib/storage'
import { exercises, initialProgress, submitAnswer } from '../src/lib/learning'

const now = new Date('2026-11-21T12:00:00Z')
const serialized = (value: unknown) => JSON.parse(JSON.stringify(value))
const loader = () => vi.fn(async (id: string) => builtInCourses.find(course => course.id === id)!)

describe('on-demand web courses', () => {
  it('keeps the lightweight catalog identical to the actual courses', () => {
    expect(courseCatalog).toEqual(builtInCourses.map(({ id, source, target }) => ({ id, source, target })))
  })
  it('loads only Spanish for a new learner and only the selected course for an empty returning store', async () => {
    const load = loader()
    const first = await loadWebStore(() => null, load)
    expect(first.store).toEqual(emptyStore())
    expect(load.mock.calls.flat()).toEqual([builtInCourses[0].id])
    load.mockClear()
    await parseWebStore({ ...emptyStore(), activeCourse: builtInCourses[2].id }, load)
    expect(load.mock.calls.flat()).toEqual([builtInCourses[2].id])
  })
  it('loads courses referenced only by history and preserves exact cross-course FSRS data', async () => {
    const store = emptyStore()
    for (const course of builtInCourses) {
      const item = exercises(course, 'sentence')[0]
      const result = submitAnswer(item, initialProgress(now), item.answer, { now, locale: course.target.code, strictAccents: false, assisted: false, reveal: false })
      store.events.push(result.event)
      if (course !== builtInCourses[1]) store.progress[item.key] = result.progress
    }
    const backup = serialized(store), load = loader()
    expect((await parseWebStore(backup, load)).store).toEqual(parseStore(backup))
    expect(load.mock.calls.flat()).toEqual(courseCatalog.map(course => course.id))
  })
  it('can open an imported-only course without downloading bundled courses', async () => {
    const pack = { ...builtInCourses[0], id: 'my-course', entries: [builtInCourses[0].entries[0]] }
    const backup = { ...emptyStore(), activeCourse: pack.id, courses: [pack] }
    const load = loader()
    expect((await parseWebStore(backup, load)).store).toEqual(parseStore(backup))
    expect(load).not.toHaveBeenCalled()
  })
  it('rejects collisions with unloaded bundled courses, nonexistent keys, and malformed history', async () => {
    const load = loader()
    await expect(parseWebStore({ ...emptyStore(), courses: [builtInCourses[2]] }, load)).rejects.toThrow('Duplicate')
    await expect(parseWebStore(serialized({ ...emptyStore(), progress: { 'en-ka-foundations:word:missing': initialProgress(now) } }), load)).rejects.toThrow('Invalid learning progress')
    await expect(parseWebStore({ ...emptyStore(), events: [null] }, load)).rejects.toThrow('Invalid practice history')
  })
  it('preserves retired identities during lazy backup validation', async () => {
    const course = builtInCourses[1]
    const retired = exercises(course, 'sentence', { includeRetired: true }).find(item => item.entry.retired)!
    expect(retired).toBeDefined()
    const backup = serialized({ ...emptyStore(), activeCourse: course.id, progress: { [retired.key]: initialProgress(now) } })
    expect((await parseWebStore(backup, loader())).store).toEqual(parseStore(backup))
  })
  it('keeps invalid stored data protected and never falls back to an empty store on a failed download', async () => {
    expect((await loadWebStore(() => '{broken', loader())).warning).toContain('left untouched')
    const load = createCourseLoader({ [courseCatalog[0].id]: async () => { throw new Error('offline') } })
    await expect(loadWebStore(() => JSON.stringify(emptyStore()), load)).rejects.toBeInstanceOf(CourseLoadError)
  })
  it('shares in-flight requests and retries a failed load without caching its rejection', async () => {
    const source = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(builtInCourses[0])
    const load = createCourseLoader({ spanish: source })
    const first = load('spanish'), same = load('spanish')
    expect(same).toBe(first)
    await expect(first).rejects.toBeInstanceOf(CourseLoadError)
    expect(await load('spanish')).toBe(builtInCourses[0])
    expect(await load('spanish')).toBe(builtInCourses[0])
    expect(source).toHaveBeenCalledTimes(2)
    await expect(load('__proto__')).rejects.toThrow('not found')
  })
  it('does not open a writable stale store when another tab saves during a download', async () => {
    let raw = JSON.stringify(emptyStore())
    const load = async () => {
      raw = JSON.stringify({ ...emptyStore(), goal: 20 })
      return builtInCourses[0]
    }
    await expect(loadWebStore(() => raw, load)).rejects.toThrow('Progress changed in another tab')
    expect(JSON.parse(raw).goal).toBe(20)
  })
})
