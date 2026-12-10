import { useMemo, useState } from 'react'
import { useInfiniteQuery, useQueryClient, type InfiniteData, type QueryKey } from '@tanstack/react-query'
import type { ListResponse, SimpleListResponse } from '@/lib/api'

/** Stable fallback so `items` keeps its identity while there is no data (effects depend on it). */
const EMPTY: never[] = []

type Page<Item> = {
  items: Item[]
  /** Backend offset of this page, moved by local deletes / prepends since it was fetched (only the last page's is used) */
  offset: number
  /** Rows the backend returned, before de-duplication */
  size: number
  /** Total rows; only offset 0 responses carry it, so it lives on the first page. null with simple pagination */
  count: number | null
  /** Simple pagination: whether rows follow this page */
  hasMore?: boolean
}

type Data<Item> = InfiniteData<Page<Item>, number>

/** All loaded rows in order; a row repeated by a later page (positions moved) is kept once. */
function flatten<Item extends { id: number }>(pages: Page<Item>[] | undefined): Item[] {
  if (!pages) return EMPTY
  const seen = new Set<number>()
  const out: Item[] = []
  for (const page of pages)
    for (const item of page.items)
      if (!seen.has(item.id)) {
        seen.add(item.id)
        out.push(item)
      }
  return out
}

function total(pages: Page<unknown>[] | undefined, loaded: number, hasMore: boolean): number | null {
  const count = pages?.[0]?.count
  if (count != null) return Math.max(count, loaded)
  return hasMore ? null : loaded
}

/** Result of {@link useInfiniteList}'s `peek`: the newest rows and how many of them are not loaded yet. */
export type ListHead<Item> = { page: Page<Item>; fresh: number }

/**
 * "Load more" pagination over the worker's offset list endpoints (newest first, `id desc`).
 *
 * The backend has no cursor, so positions move under us: mails that arrive after a page was loaded make the next page
 * repeat a few rows (dropped by id), and local deletes are subtracted from the next offset so no row is skipped.
 * New mails are picked up with `peek` + `merge` (one request for the newest page) instead of refetching every loaded
 * page. The worker rejects `limit > 100` and only counts rows when `offset == 0`. With `?pagination=simple` it returns
 * `hasMore` instead of counting (the total is then known only once everything is loaded).
 */
export function useInfiniteList<Raw, Item extends { id: number }>({
  queryKey,
  fetchPage,
  transform,
  pageSize = 20,
  enabled = true,
}: {
  /** Base key; include every filter that changes the result */
  queryKey: QueryKey
  fetchPage: (limit: number, offset: number) => Promise<ListResponse<Raw> | SimpleListResponse<Raw>>
  /** Optional async mapping of rows (e.g. mail parsing) */
  transform?: (rows: Raw[]) => Item[] | Promise<Item[]>
  pageSize?: number
  enabled?: boolean
}) {
  const queryClient = useQueryClient()
  const key = [...queryKey, 'infinite', pageSize]
  const [peeking, setPeeking] = useState(false)

  const load = async (offset: number): Promise<Page<Item>> => {
    const res = await fetchPage(pageSize, offset)
    const rows = res?.results || []
    const items = transform ? await transform(rows) : (rows as unknown as Item[])
    if (res && 'hasMore' in res && typeof res.hasMore === 'boolean') {
      return { items, offset, size: rows.length, count: null, hasMore: res.hasMore }
    }
    return { items, offset, size: rows.length, count: (res && 'count' in res && res.count) || 0 }
  }

  const query = useInfiniteQuery({
    queryKey: key,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => load(pageParam),
    getNextPageParam: (last, pages) => {
      const next = last.offset + last.size
      if (last.hasMore !== undefined) return last.hasMore ? next : undefined
      return last.size < pageSize || next >= (pages[0].count ?? 0) ? undefined : next
    },
    enabled,
  })

  const pages = query.data?.pages
  const items = useMemo(() => flatten(pages), [pages])

  const update = (fn: (data: Data<Item>) => Data<Item>) =>
    queryClient.setQueryData<Data<Item>>(key, (data) => (data ? fn(data) : data))

  /** Drops rows deleted on the server; later pages are requested that many rows earlier. */
  const removeItems = (ids: Iterable<number>) =>
    update((data) => {
      const gone = new Set(ids)
      const found = new Set<number>()
      const next = data.pages.map((page) => {
        const kept = page.items.filter((item) => {
          if (!gone.has(item.id)) return true
          found.add(item.id) // a row repeated on two pages is still one row on the server
          return false
        })
        return kept.length === page.items.length ? page : { ...page, items: kept }
      })
      if (found.size === 0) return data
      const last = next.length - 1
      next[last] = { ...next[last], offset: next[last].offset - found.size }
      if (next[0].count !== null) next[0] = { ...next[0], count: Math.max(0, next[0].count - found.size) }
      return { ...data, pages: next }
    })

  /** Patches a loaded row in place (read status...). */
  const updateItem = (id: number, patch: Partial<Item>) =>
    update((data) => ({
      ...data,
      pages: data.pages.map((page) =>
        page.items.some((item) => item.id === id)
          ? { ...page, items: page.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) }
          : page,
      ),
    }))

  /** Fetches the newest page without touching the list. `fresh` counts rows newer than everything loaded. */
  const peek = async (): Promise<ListHead<Item>> => {
    setPeeking(true)
    try {
      const page = await load(0)
      const known = queryClient.getQueryData<Data<Item>>(key)?.pages.flatMap((p) => p.items.map((item) => item.id)) || []
      const newest = known.length ? Math.max(...known) : -Infinity
      return { page, fresh: page.items.filter((item) => item.id > newest).length }
    } finally {
      setPeeking(false)
    }
  }

  /**
   * Puts the rows of a `peek` newer than the list on top. When the newest page shares no row with the list (more new
   * mails than one page, or the loaded ones were deleted elsewhere) the list restarts from that page instead.
   */
  const merge = ({ page }: ListHead<Item>) =>
    queryClient.setQueryData<Data<Item>>(key, (data) => {
      if (!data) return { pages: [page], pageParams: [0] }
      const known = new Set(data.pages.flatMap((p) => p.items.map((item) => item.id)))
      if (!page.items.some((item) => known.has(item.id))) {
        return known.size === 0 && page.items.length === 0 ? data : { pages: [page], pageParams: [0] }
      }
      const newest = Math.max(...known)
      const fresh = page.items.filter((item) => item.id > newest)
      if (fresh.length === 0) {
        return { ...data, pages: [{ ...data.pages[0], count: page.count }, ...data.pages.slice(1)] }
      }
      const next = [...data.pages]
      const last = next.length - 1
      next[last] = { ...next[last], offset: next[last].offset + fresh.length }
      return {
        pages: [{ items: fresh, offset: 0, size: fresh.length, count: page.count }, ...next],
        pageParams: [0, ...data.pageParams],
      }
    })

  /** Back to the newest page only (refresh button): one request instead of refetching every loaded page. */
  const reload = async () => {
    update((data) => ({ pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) }))
    await query.refetch()
  }

  return {
    items,
    /** Rows on the server; null while unknown (simple pagination with more to load) */
    total: total(pages, items.length, query.hasNextPage),
    pageSize,
    hasMore: query.hasNextPage,
    /** Loads the next page and resolves to every loaded row (a second call while one runs reuses it). */
    loadMore: async () => flatten((await query.fetchNextPage({ cancelRefetch: false })).data?.pages),
    isLoading: query.isLoading,
    isLoadingMore: query.isFetchingNextPage,
    loadMoreError: query.isFetchNextPageError ? query.error : null,
    /** First page failed and nothing is on screen */
    error: query.isError && !query.isFetchNextPageError ? query.error : null,
    isRefreshing: query.isRefetching || peeking,
    reload,
    peek,
    merge,
    removeItems,
    updateItem,
  }
}

export type InfiniteList<Item extends { id: number }> = ReturnType<typeof useInfiniteList<unknown, Item>>
