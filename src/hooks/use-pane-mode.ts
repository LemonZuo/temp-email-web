import { useCallback, useState } from 'react'

/**
 * Narrower than this, list and reader take turns instead of sharing the width: phones, tablets in portrait (the
 * sidebar keeps 256px there, which left the reader about 200px) and narrow windows. List minimum 280px + a readable
 * reader.
 */
const SPLIT_MIN_WIDTH = 720

/**
 * Measures the space of a `ThreePane` (spread the result into its props). `single` is `undefined` until the first
 * measurement (taken before paint), then whether list and reader take turns.
 */
export function usePaneMode() {
  const [width, setWidth] = useState<number | null>(null)
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    setWidth(el.getBoundingClientRect().width)
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return { measure, single: width === null ? undefined : width < SPLIT_MIN_WIDTH }
}

export type PaneMode = ReturnType<typeof usePaneMode>
