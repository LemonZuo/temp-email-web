import { useEffect, useEffectEvent, useState } from 'react'
import { ArrowUpIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import type { InfiniteList } from '@/hooks/use-infinite-list'
import { defineMessages, useT } from '@/i18n'

const messages = defineMessages({
  zh: {
    loadMore: '加载更多',
    loadMoreToSearch: '加载更多邮件继续搜索',
    noMore: '没有更多邮件了',
    loadMoreFailed: '加载失败',
    retry: '重试',
    loadedOf: '已加载 {n} / {total} 封',
    loaded: '已加载 {n} 封',
    newMails: '{n} 封新邮件',
  },
  en: {
    loadMore: 'Load more',
    loadMoreToSearch: 'Load more mails to keep searching',
    noMore: 'No more mails',
    loadMoreFailed: 'Could not load more',
    retry: 'Retry',
    loadedOf: '{n} of {total} loaded',
    loaded: '{n} loaded',
    newMails: '{n} new',
  },
})

type EndProps = {
  list: Pick<InfiniteList<{ id: number }>, 'items' | 'pageSize' | 'hasMore' | 'loadMore' | 'isLoadingMore' | 'loadMoreError'>
  /** Scroll viewport the sentinel is watched in */
  root: HTMLElement | null
  /** Load the next page when the end comes near (off while searching: a filter would page through everything) */
  auto: boolean
  searching?: boolean
}

/** Last row of an infinite list: loads more when it scrolls near, or says why it does not. */
export function InfiniteListEnd({ list, root, auto, searching }: EndProps) {
  const t = useT(messages)
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null)
  const [near, setNear] = useState(false)
  const { hasMore, isLoadingMore, loadMoreError, loadMore } = list

  useEffect(() => {
    if (!sentinel || !root) return
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root,
      rootMargin: '0px 0px 400px 0px',
    })
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [sentinel, root])

  // keeps loading while the end stays in view (a tall screen can show more than one page)
  const loadNext = useEffectEvent(() => void loadMore())
  const shouldLoad = auto && near && hasMore && !isLoadingMore && !loadMoreError
  useEffect(() => {
    if (shouldLoad) loadNext()
  }, [shouldLoad])

  if (!hasMore && !loadMoreError && list.items.length <= list.pageSize) return null
  return (
    <div ref={setSentinel} className="flex min-h-14 items-center justify-center gap-2 px-3 py-3 text-xs text-muted-foreground">
      {isLoadingMore ? (
        <>
          <Spinner />
          {t('loading')}
        </>
      ) : loadMoreError ? (
        <>
          {t('loadMoreFailed')}
          <Button variant="outline" size="sm" onClick={() => void loadMore()}>
            {t('retry')}
          </Button>
        </>
      ) : hasMore ? (
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => void loadMore()}>
          {searching ? t('loadMoreToSearch') : t('loadMore')}
        </Button>
      ) : (
        t('noMore')
      )}
    </div>
  )
}

/** Floating "N new mails" shown when mails arrive while the list is scrolled down. */
export function NewMailsPill({ count, onClick }: { count: number; onClick: () => void }) {
  const t = useT(messages)
  if (count <= 0) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
      <Button size="sm" className="pointer-events-auto rounded-full shadow-md" onClick={onClick}>
        <ArrowUpIcon />
        {t('newMails', { n: count })}
      </Button>
    </div>
  )
}

/** List footer: how much of the mailbox is loaded (`total` null: not counted, more to load). */
export function LoadedCount({ loaded, total }: { loaded: number; total: number | null }) {
  const t = useT(messages)
  if (total === 0 || (total === null && loaded === 0)) return null
  return (
    <div className="flex h-9 shrink-0 items-center border-t px-3 text-xs text-muted-foreground tabular-nums">
      {total === null ? t('loaded', { n: loaded }) : t('loadedOf', { n: loaded, total })}
    </div>
  )
}
