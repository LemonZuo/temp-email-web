import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

type EntryState = { mail?: unknown } & Record<string, unknown>

/**
 * Which list item is open. While list and reader take turns (`single`), an open item is its own history entry, so the
 * system back (Android back button, iOS edge swipe) closes it instead of leaving the page. Side by side it is plain
 * state. Also remembered locally, so a rotated tablet keeps the mail open when the panes come back side by side.
 */
export function useHistorySelection(single: boolean | undefined) {
  const location = useLocation()
  const navigate = useNavigate()
  const [localId, setLocalId] = useState<number | null>(null)
  const state = (location.state ?? null) as EntryState | null
  const entryId = typeof state?.mail === 'number' ? state.mail : null
  const selectedId = single ? entryId : localId

  const select = (id: number | null) => {
    setLocalId(id)
    if (!single) return
    if (id === null) {
      if (entryId !== null) navigate(-1)
      return
    }
    if (id === entryId) return
    const here = { pathname: location.pathname, search: location.search, hash: location.hash }
    // moving between mails (prev / next / after a delete) replaces the entry: one back still returns to the list
    navigate(here, { state: { ...state, mail: id }, replace: entryId !== null })
  }

  return [selectedId, select] as const
}
