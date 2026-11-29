import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'

/** Rows above this many pixels still count as "at the top" (new mails go straight in instead of a pill). */
const TOP_SLACK = 40

/**
 * Scroll state of a mail list viewport that survives the list unmounting (phones swap the list for the reader), so
 * going back lands where you were. `resetKey` (address / filters) starts a new list at the top.
 */
export function useListScroll(resetKey: string) {
  const saved = useRef(0)
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)

  const viewportRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    setViewport(el)
    el.scrollTop = saved.current
    const onScroll = () => {
      saved.current = el.scrollTop
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      setViewport(null)
    }
  }, [])

  const reset = useEffectEvent(() => {
    saved.current = 0
    viewport?.scrollTo({ top: 0 })
  })
  useEffect(() => reset(), [resetKey])

  return {
    viewportRef,
    viewport,
    atTop: () => saved.current < TOP_SLACK,
    toTop: () => {
      saved.current = 0
      viewport?.scrollTo({ top: 0, behavior: 'smooth' })
    },
  }
}
