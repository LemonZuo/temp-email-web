import { useRef } from 'react'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import type { PaneMode } from '@/hooks/use-pane-mode'
import { usePrefs } from '@/store/prefs'

/**
 * List + reader split used by inbox / sendbox screens (the sidebar is the third pane).
 * The list keeps a pixel width (dragging the handle changes and remembers it); extra room goes to the reader.
 * Without room for both (`single`, measured by `usePaneMode` through `measure`) only one pane is visible: the reader
 * replaces the list when something is open.
 */
export function ThreePane({
  list,
  reader,
  hasSelection,
  single,
  measure,
}: {
  list: React.ReactNode
  reader: React.ReactNode
  hasSelection: boolean
} & PaneMode) {
  const listPaneWidth = usePrefs((s) => s.listPaneWidth)
  const width = useRef(listPaneWidth)
  return (
    <div ref={measure} className="flex h-full min-h-0 flex-col">
      {single === undefined ? null : single ? (
        hasSelection ? reader : list
      ) : (
        <ResizablePanelGroup
          orientation="horizontal"
          className="h-full"
          onLayoutChanged={() => {
            const next = Math.round(width.current)
            if (Math.abs(next - usePrefs.getState().listPaneWidth) > 1) usePrefs.getState().set({ listPaneWidth: next })
          }}
        >
          <ResizablePanel
            id="list"
            defaultSize={`${listPaneWidth}px`}
            minSize="280px"
            maxSize="60%"
            groupResizeBehavior="preserve-pixel-size"
            onResize={(size) => {
              width.current = size.inPixels
            }}
            className="flex min-h-0 flex-col"
          >
            {list}
          </ResizablePanel>
          <ResizableHandle />
          <ResizablePanel id="reader" minSize="30%" className="flex min-h-0 flex-col">
            {reader}
          </ResizablePanel>
        </ResizablePanelGroup>
      )}
    </div>
  )
}
