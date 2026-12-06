import type { Course } from '../lib/types'

export const defaultCourseId = 'en-es-foundations'
export const courseCatalog: Pick<Course, 'id' | 'source' | 'target'>[] = [
  { id: defaultCourseId, source: { code: 'en', name: 'English' }, target: { code: 'es', name: 'Spanish' } },
  { id: 'ru-uk-foundations', source: { code: 'ru', name: 'Russian' }, target: { code: 'uk', name: 'Ukrainian' } },
  { id: 'en-ka-foundations', source: { code: 'en', name: 'English' }, target: { code: 'ka', name: 'Georgian' } },
]
