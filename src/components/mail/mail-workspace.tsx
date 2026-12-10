import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { QueryKey } from '@tanstack/react-query'
import {
  CheckSquareIcon,
  CircleAlertIcon,
  DownloadIcon,
  InboxIcon,
  ListChecksIcon,
  MailOpenIcon,
  RefreshCwIcon,
  SearchIcon,
  TimerIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmptyState } from '@/components/common/empty-state'
import { confirm } from '@/components/common/confirm'
import { useHistorySelection } from '@/hooks/use-history-selection'
import { usePaneMode } from '@/hooks/use-pane-mode'
import { useInfiniteList } from '@/hooks/use-infinite-list'
import { useListScroll } from '@/hooks/use-list-scroll'
import type { ListResponse, SimpleListResponse } from '@/lib/api'
import { errorMessage } from '@/lib/format'
import { parseMails, type MailAttachment, type ParsedMail, type RawMail } from '@/lib/mail-parser'
import { cn } from '@/lib/utils'
import { usePrefs } from '@/store/prefs'
import { InfiniteListEnd, LoadedCount, NewMailsPill } from './infinite-list'
import { MailListItem } from './mail-list'
import { MailReader, type MailReaderProps } from './mail-reader'
import { ThreePane } from './three-pane'
import { defineMessages, useT } from '@/i18n'

const messages = defineMessages({
  zh: {
    searchPlaceholder: '搜索已加载的邮件',
    loadFailed: '邮件加载失败',
    retry: '重试',
    emptyTitle: '收件箱是空的',
    emptyDesc: '新邮件到达后会显示在这里',
    noMatch: '没有匹配的邮件',
    selectMail: '选择一封邮件阅读',
    selectMailDesc: '从左侧列表中选择邮件查看内容',
    autoRefresh: '自动刷新',
    autoRefreshIn: '{n} 秒后自动刷新',
    selectMode: '多选',
    selectAll: '全选',
    selected: '已选 {n} 封',
    deleteSelected: '删除所选',
    downloadSelected: '下载所选 (.zip)',
    deleteSelectedConfirm: '确定删除选中的 {n} 封邮件吗？',
    deleting: '正在删除 {done}/{total}',
    deleted: '已删除 {n} 封邮件',
    pleaseSelect: '请先选择邮件',
    markedRead: '已标为已读',
    markedUnread: '已标为未读',
    reply: '回复',
    forward: '转发',
  },
  en: {
    searchPlaceholder: 'Search loaded mails',
    loadFailed: 'Could not load mails',
    retry: 'Retry',
    emptyTitle: 'Your inbox is empty',
    emptyDesc: 'New mails will show up here',
    noMatch: 'No matching mails',
    selectMail: 'Select a mail to read',
    selectMailDesc: 'Choose a mail from the list to view it here',
    autoRefresh: 'Auto refresh',
    autoRefreshIn: 'Refreshing in {n}s',
    selectMode: 'Select',
    selectAll: 'Select all',
    selected: '{n} selected',
    deleteSelected: 'Delete selected',
    downloadSelected: 'Download selected (.zip)',
    deleteSelectedConfirm: 'Delete {n} selected mails?',
    deleting: 'Deleting {done}/{total}',
    deleted: 'Deleted {n} mails',
    pleaseSelect: 'Select some mails first',
    markedRead: 'Marked as read',
    markedUnread: 'Marked as unread',
    reply: 'Reply',
    forward: 'Forward',
  },
})

export type MailWorkspaceProps = {
  /** Base react-query key; include filters (address, keyword...) */
  queryKey: QueryKey
  fetchMails: (limit: number, offset: number) => Promise<ListResponse<RawMail> | SimpleListResponse<RawMail>>
  /** Enables delete (single + bulk) */
  deleteMail?: (id: number) => Promise<unknown>
  /** Enables read/unread status */
  markRead?: (id: number, isUnread: boolean) => Promise<unknown>
  onReply?: (mail: ParsedMail) => void
  onForward?: (mail: ParsedMail) => void
  saveToS3?: (mailId: number, attachment: MailAttachment) => Promise<void>
  /** AI summaries / translation in the reader (current mailbox only) */
  processing?: MailReaderProps['processing']
  /** Show the recipient address (admin / multi-address views) */
  showRecipient?: boolean
  /** Extra controls rendered above the list (filters) */
  listHeader?: React.ReactNode
  emptyTitle?: string
  emptyDescription?: string
  /** Open the first mail right away (`?mail_id=` links). Otherwise nothing is opened until the user picks a mail. */
  autoOpenFirst?: boolean
}

const matches = (m: ParsedMail, kw: string) =>
  [m.subject, m.text, m.message, m.sender].some((f) => (f || '').toLowerCase().includes(kw))

/** Inbox-style list + reader for any endpoint returning raw mails. Older mails load as the list scrolls. */
export function MailWorkspace({
  queryKey,
  fetchMails,
  deleteMail,
  markRead,
  onReply,
  onForward,
  saveToS3,
  processing,
  showRecipient,
  listHeader,
  emptyTitle,
  emptyDescription,
  autoOpenFirst,
}: MailWorkspaceProps) {
  const t = useT(messages)
  const pane = usePaneMode()
  const { autoRefresh, autoRefreshInterval } = usePrefs()
  const mails = useInfiniteList<RawMail, ParsedMail>({ queryKey, fetchPage: fetchMails, transform: parseMails })
  const { items } = mails
  const listKey = JSON.stringify(queryKey)
  const scroll = useListScroll(listKey)

  const [selectedId, setSelectedId] = useHistorySelection(pane.single)
  const [keyword, setKeyword] = useState('')
  const [selectMode, setSelectMode] = useState(false)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [countdown, setCountdown] = useState(autoRefreshInterval)
  /** Mails that arrived while the list was scrolled down (shown as a pill instead of shifting the list) */
  const [newCount, setNewCount] = useState(0)
  const [countKey, setCountKey] = useState(listKey)
  if (countKey !== listKey) {
    setCountKey(listKey)
    setNewCount(0)
  }

  const kw = keyword.trim().toLowerCase()
  const filtered = useMemo(() => (kw ? items.filter((m) => matches(m, kw)) : items), [items, kw])

  const isUnread = useCallback((m: ParsedMail) => !!markRead && m.is_unread === 1, [markRead])

  const selected = filtered.find((m) => m.id === selectedId) || items.find((m) => m.id === selectedId) || null

  // `?mail_id=` links open their mail once; closing it (back) does not reopen it
  const autoOpenId = autoOpenFirst && !selectMode && pane.single !== undefined ? (filtered[0]?.id ?? null) : null
  const autoOpened = useRef<number | null>(null)
  const autoOpen = useEffectEvent((id: number) => setSelectedId(id))
  useEffect(() => {
    if (autoOpenId === null || autoOpenId === autoOpened.current) return
    autoOpened.current = autoOpenId
    autoOpen(autoOpenId)
  }, [autoOpenId])

  /** Refresh button: newest page only, back to the top */
  const refresh = async () => {
    setNewCount(0)
    scroll.toTop()
    await mails.reload()
  }

  /** New-mails pill: put the new mails on top of what is loaded and scroll up to them */
  const showNew = async () => {
    try {
      mails.merge(await mails.peek())
      setNewCount(0)
      scroll.toTop()
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  // Auto refresh only looks for new mails: they go straight in at the top, or wait behind a pill when scrolled down
  const lastCheck = useRef(0)
  const checkNew = useEffectEvent(async () => {
    lastCheck.current = Date.now()
    try {
      const head = await mails.peek()
      if (scroll.atTop()) {
        mails.merge(head)
        setNewCount(0)
      } else setNewCount(head.fresh)
    } catch {
      // quiet: the next tick tries again
    }
  })
  const timerKey = `${autoRefresh}:${autoRefreshInterval}`
  const [countdownKey, setCountdownKey] = useState(timerKey)
  if (countdownKey !== timerKey) {
    setCountdownKey(timerKey)
    setCountdown(autoRefreshInterval)
  }
  const left = useRef(autoRefreshInterval)
  useEffect(() => {
    if (!autoRefresh) return
    left.current = autoRefreshInterval
    const timer = setInterval(() => {
      if (document.hidden) return // no requests from a tab / app in the background
      left.current -= 1
      if (left.current <= 0) {
        left.current = autoRefreshInterval
        void checkNew()
      }
      setCountdown(left.current)
    }, 1000)
    return () => clearInterval(timer)
  }, [autoRefresh, autoRefreshInterval])

  // Coming back to the page (other tab / app, phone unlocked) looks for new mails right away, auto refresh or not:
  // the usual flow is copying the address, requesting a code elsewhere, then switching back for it.
  const onReturn = useEffectEvent(() => {
    if (document.visibilityState !== 'visible' || Date.now() - lastCheck.current < 5000) return
    left.current = autoRefreshInterval
    setCountdown(autoRefreshInterval)
    void checkNew()
  })
  useEffect(() => {
    const handler = () => onReturn()
    document.addEventListener('visibilitychange', handler)
    window.addEventListener('pageshow', handler) // restored from the back / forward cache (iOS)
    return () => {
      document.removeEventListener('visibilitychange', handler)
      window.removeEventListener('pageshow', handler)
    }
  }, [])

  const setRead = async (mail: ParsedMail, unread: boolean, notify = false) => {
    if (!markRead) return
    const previous = mail.is_unread ?? 0
    mails.updateItem(mail.id, { is_unread: unread ? 1 : 0 })
    try {
      await markRead(mail.id, unread)
      if (notify) toast.success(unread ? t('markedUnread') : t('markedRead'))
    } catch (error) {
      mails.updateItem(mail.id, { is_unread: previous })
      if (notify) toast.error(errorMessage(error))
    }
  }

  const openMail = (mail: ParsedMail) => {
    if (selectMode) {
      toggleChecked(mail.id, !checked.has(mail.id))
      return
    }
    setSelectedId(mail.id)
    if (isUnread(mail)) void setRead(mail, false)
  }

  const toggleChecked = (id: number, value: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev)
      if (value) next.add(id)
      else next.delete(id)
      return next
    })

  const exitSelectMode = () => {
    setSelectMode(false)
    setChecked(new Set())
  }

  const selectedIndex = selected ? filtered.findIndex((m) => m.id === selected.id) : -1
  const goPrev = selectedIndex > 0 ? () => openMail(filtered[selectedIndex - 1]) : undefined
  const goNext =
    selectedIndex >= 0 && selectedIndex < filtered.length - 1
      ? () => openMail(filtered[selectedIndex + 1])
      : selected && selectedIndex === filtered.length - 1 && mails.hasMore
        ? // last loaded mail: load the next page and keep reading
          async () => {
            const loaded = await mails.loadMore()
            const visible = kw ? loaded.filter((m) => matches(m, kw)) : loaded
            const next = visible[visible.findIndex((m) => m.id === selected.id) + 1]
            if (next) openMail(next)
          }
        : undefined

  const handleDelete = deleteMail
    ? async () => {
        if (!selected) return
        try {
          await deleteMail(selected.id)
          toast.success(t('deleted', { n: 1 }))
          setSelectedId(filtered[selectedIndex + 1]?.id ?? null)
          mails.removeItems([selected.id])
        } catch (error) {
          toast.error(errorMessage(error))
        }
      }
    : undefined

  const bulkDelete = async () => {
    if (!deleteMail) return
    const ids = [...checked]
    if (ids.length === 0) return toast.error(t('pleaseSelect'))
    if (!(await confirm({ title: t('deleteSelectedConfirm', { n: ids.length }), description: t('irreversible'), destructive: true, confirmText: t('delete') }))) return
    const toastId = toast.loading(t('deleting', { done: 0, total: ids.length }))
    const done: number[] = []
    try {
      for (const id of ids) {
        await deleteMail(id)
        done.push(id)
        toast.loading(t('deleting', { done: done.length, total: ids.length }), { id: toastId })
      }
      toast.success(t('deleted', { n: done.length }), { id: toastId })
    } catch (error) {
      toast.error(errorMessage(error), { id: toastId })
    } finally {
      exitSelectMode()
      mails.removeItems(done)
    }
  }

  const bulkDownload = async () => {
    const picked = items.filter((m) => checked.has(m.id))
    if (picked.length === 0) return toast.error(t('pleaseSelect'))
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    for (const m of picked) {
      const name = `${m.id}-${(m.subject || 'mail').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60)}.eml`
      zip.file(name, m.raw || '')
    }
    const blob = await zip.generateAsync({ type: 'blob' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `mails-${Date.now()}.zip`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  const allChecked = filtered.length > 0 && filtered.every((m) => checked.has(m.id))

  const list = (
    <div className="flex h-full min-h-0 flex-col">
      {/* list toolbar */}
      <div className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
        {selectMode ? (
          <>
            <Checkbox
              className="mx-2"
              checked={allChecked}
              onCheckedChange={(v) => setChecked(v === true ? new Set(filtered.map((m) => m.id)) : new Set())}
              aria-label={t('selectAll')}
            />
            <span className="flex-1 truncate text-sm">{t('selected', { n: checked.size })}</span>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm" className="max-md:size-9" onClick={bulkDownload} aria-label={t('downloadSelected')}>
                  <DownloadIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t('downloadSelected')}</TooltipContent>
            </Tooltip>
            {deleteMail && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon-sm" className="max-md:size-9" onClick={bulkDelete} aria-label={t('deleteSelected')}>
                    <Trash2Icon className="text-destructive" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('deleteSelected')}</TooltipContent>
              </Tooltip>
            )}
            <Button variant="ghost" size="icon-sm" className="max-md:size-9" onClick={exitSelectMode} aria-label={t('cancel')}>
              <XIcon />
            </Button>
          </>
        ) : (
          <>
            <InputGroup className="h-8 flex-1 max-md:h-9">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={t('searchPlaceholder')} />
            </InputGroup>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm" className="max-md:size-9" onClick={refresh} aria-label={t('refresh')}>
                  <RefreshCwIcon className={cn(mails.isRefreshing && 'animate-spin')} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{autoRefresh ? t('autoRefreshIn', { n: countdown }) : t('refresh')}</TooltipContent>
            </Tooltip>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={t('more')} className="relative max-md:size-9">
                  <ListChecksIcon />
                  {autoRefresh && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => setSelectMode(true)}>
                  <CheckSquareIcon />
                  {t('selectMode')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem
                  checked={autoRefresh}
                  onCheckedChange={(v) => usePrefs.getState().set({ autoRefresh: v === true })}
                >
                  <TimerIcon />
                  {t('autoRefresh')}
                  {autoRefresh && <span className="ml-auto text-xs text-muted-foreground tabular-nums">{countdown}s</span>}
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
      {listHeader && <div className="shrink-0 border-b p-2">{listHeader}</div>}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <NewMailsPill count={newCount} onClick={showNew} />
        <ScrollArea viewportRef={scroll.viewportRef} className="min-h-0 flex-1">
          {mails.isLoading ? (
            <div className="grid gap-px">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex gap-3 border-b px-3 py-3">
                  <Skeleton className="size-9 rounded-full" />
                  <div className="grid flex-1 gap-2">
                    <Skeleton className="h-3.5 w-1/2" />
                    <Skeleton className="h-3.5 w-4/5" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : mails.error && items.length === 0 ? (
            <EmptyState className="py-16" icon={<CircleAlertIcon />} title={t('loadFailed')} description={errorMessage(mails.error)}>
              <Button variant="outline" onClick={refresh}>
                <RefreshCwIcon />
                {t('retry')}
              </Button>
            </EmptyState>
          ) : (
            <>
              {filtered.length === 0 ? (
                <EmptyState
                  className="py-16"
                  icon={<InboxIcon />}
                  title={keyword ? t('noMatch') : emptyTitle || t('emptyTitle')}
                  description={keyword ? undefined : emptyDescription || t('emptyDesc')}
                />
              ) : (
                filtered.map((mail) => (
                  <MailListItem
                    key={mail.id}
                    mail={mail}
                    selected={!selectMode && mail.id === selectedId}
                    unread={isUnread(mail)}
                    showRecipient={showRecipient}
                    selectable={selectMode}
                    checked={checked.has(mail.id)}
                    onCheckedChange={(v) => toggleChecked(mail.id, v)}
                    onClick={() => openMail(mail)}
                  />
                ))
              )}
              <InfiniteListEnd list={mails} root={scroll.viewport} auto={!kw} searching={!!kw} />
            </>
          )}
        </ScrollArea>
      </div>
      <LoadedCount loaded={items.length} total={mails.total} />
    </div>
  )

  const reader = selected ? (
    <MailReader
      key={selected.id}
      mail={selected}
      unread={isUnread(selected)}
      showRecipient={showRecipient}
      onBack={pane.single ? () => setSelectedId(null) : undefined}
      onPrev={goPrev}
      onNext={goNext}
      onReply={onReply ? () => onReply(selected) : undefined}
      onForward={onForward ? () => onForward(selected) : undefined}
      onDelete={handleDelete}
      onToggleRead={markRead ? () => void setRead(selected, !isUnread(selected), true) : undefined}
      onSaveToS3={saveToS3 ? (a) => saveToS3(selected.id, a) : undefined}
      processing={processing}
    />
  ) : (
    <EmptyState className="h-full" icon={<MailOpenIcon />} title={t('selectMail')} description={t('selectMailDesc')} />
  )

  return <ThreePane list={list} reader={reader} hasSelection={!!selected} {...pane} />
}
