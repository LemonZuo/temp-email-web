import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { SearchIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { CopyButton } from '@/components/common/copy-button'
import { AddressText } from '@/components/common/address-text'
import { MailWorkspace } from '@/components/mail/mail-workspace'
import { useIsMobile } from '@/hooks/use-mobile'
import { api, type ListResponse, type SimpleListResponse } from '@/lib/api'
import { errorMessage } from '@/lib/format'
import { buildForwardDraft, buildReplyDraft } from '@/lib/mail-actions'
import type { MailAttachment, RawMail } from '@/lib/mail-parser'
import { switchToMailOwner } from '@/lib/session'
import { useApp } from '@/store/app'
import { useCompose } from '@/store/compose'
import { usePrefs } from '@/store/prefs'
import { defineMessages, useT } from '@/i18n'

const messages = defineMessages({
  zh: {
    reply: '回复',
    forward: '转发',
    mailId: '邮件 ID',
    showAll: '显示全部邮件',
    saveToS3Success: '已保存到 S3',
    switchedToOwner: '这封邮件属于 {address}，已切换到该邮箱',
    emptyTitle: '收件箱是空的',
    emptyDesc: '把上方的地址填到需要接收邮件的地方，新邮件会自动出现在这里',
  },
  en: {
    reply: 'Re',
    forward: 'Fwd',
    mailId: 'Mail ID',
    showAll: 'Show all mails',
    saveToS3Success: 'Saved to S3',
    switchedToOwner: 'This mail belongs to {address}; switched to that mailbox',
    emptyTitle: 'Your inbox is empty',
    emptyDesc: 'Use the address above anywhere you need to receive mail — new mails show up here',
  },
})

/** Phones only: the sidebar (which shows the address on desktop) is hidden, so keep the address one tap from copying. */
function CurrentAddressBar({ address }: { address: string }) {
  return (
    <div className="flex items-center gap-2 pl-1">
      <AddressText value={address} className="min-w-0 flex-1 font-mono text-sm font-medium" />
      <CopyButton value={address} label variant="outline" size="sm" className="shrink-0" />
    </div>
  )
}

/** `/` — inbox of the current address. Supports `?mail_id=` to show a single mail. */
export default function InboxPage() {
  const t = useT(messages)
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const address = useApp((s) => s.addressSettings.address)
  const enableProcessing = useApp((s) => s.addressSettings.enableMailProcessing)
  const readFromServer = useApp((s) => s.addressSettings.enableMailProcessingReadFromServer)
  const openSettings = useApp((s) => s.openSettings)
  const replaceDraft = useCompose((s) => s.replaceDraft)
  const showTotal = usePrefs((s) => s.inboxShowTotal)
  const mailId = searchParams.get('mail_id') || ''
  const [mailIdInput, setMailIdInput] = useState(mailId)

  useEffect(() => {
    if (!mailId) return
    switchToMailOwner(mailId).then(
      (owner) => owner && toast.info(t('switchedToOwner', { address: owner })),
      (error) => toast.error(errorMessage(error)),
    )
  }, [mailId, t])

  const fetchMails = async (limit: number, offset: number): Promise<ListResponse<RawMail> | SimpleListResponse<RawMail>> => {
    if (mailId) {
      const mail = await api.get<RawMail | null>(`/api/mail/${encodeURIComponent(mailId)}`)
      return mail ? { results: [mail], count: 1 } : { results: [], count: 0 }
    }
    // Without the total the worker skips counting every mail of the address on each load / refresh
    const pagination = showTotal ? '' : '&pagination=simple'
    return api.get(`/api/mails?limit=${limit}&offset=${offset}${pagination}`)
  }

  const saveToS3 = async (id: number, attachment: MailAttachment) => {
    try {
      const { url } = await api.post<{ url: string }>('/api/attachment/put_url', { key: `${id}/${attachment.filename}` })
      const form = new FormData()
      form.append(attachment.filename, attachment.blob)
      const res = await fetch(url, { method: 'PUT', body: form })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      toast.success(t('saveToS3Success'))
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <MailWorkspace
      queryKey={['mailbox', address, 'inbox', { mailId, showTotal }]}
      fetchMails={fetchMails}
      autoOpenFirst={!!mailId}
      deleteMail={openSettings.enableUserDeleteEmail ? (id) => api.delete(`/api/mails/${id}`) : undefined}
      markRead={
        openSettings.enableMailReadStatus ? (id, isUnread) => api.patch(`/api/mails/${id}/read`, { isUnread }) : undefined
      }
      onReply={
        openSettings.enableSendMail
          ? (mail) => {
              replaceDraft(buildReplyDraft(mail, t('reply')))
              navigate('/compose')
            }
          : undefined
      }
      onForward={
        openSettings.enableSendMail
          ? (mail) => {
              replaceDraft(buildForwardDraft(mail, t('forward')))
              navigate('/compose')
            }
          : undefined
      }
      saveToS3={openSettings.isS3Enabled ? saveToS3 : undefined}
      processing={enableProcessing ? { readFromServer } : undefined}
      emptyTitle={t('emptyTitle')}
      emptyDescription={t('emptyDesc')}
      listHeader={
        mailId ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (mailIdInput.trim()) setSearchParams({ mail_id: mailIdInput.trim() })
            }}
          >
            <InputGroup className="h-8">
              <InputGroupAddon>{t('mailId')}</InputGroupAddon>
              <InputGroupInput value={mailIdInput} onChange={(e) => setMailIdInput(e.target.value)} inputMode="numeric" />
              <InputGroupAddon align="inline-end">
                <InputGroupButton type="submit" size="icon-xs" aria-label={t('query')}>
                  <SearchIcon />
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
            <Button type="button" variant="ghost" size="sm" onClick={() => setSearchParams({})}>
              <XIcon />
              {t('showAll')}
            </Button>
          </form>
        ) : isMobile ? (
          <CurrentAddressBar address={address} />
        ) : undefined
      }
    />
  )
}
