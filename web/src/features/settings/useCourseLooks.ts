import { useLayoutEffect } from 'react'
import { useCourses } from '../../api/hooks'
import { announceLooks, setCourseLooks } from '../../design/courseLooks'
import { applyTheme, readStoredTheme } from '../../lib/theme'

/** Keeps every course drawing on the saved mark and colour. Called once, by the Shell. */
export function useCourseLooks() {
  const { data } = useCourses()
  useLayoutEffect(() => {
    if (!Array.isArray(data) || !setCourseLooks(data)) return
    applyTheme(readStoredTheme())
    announceLooks()
  }, [data])
}
