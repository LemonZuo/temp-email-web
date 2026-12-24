import { useId, useState } from 'react'
import { BellIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { confirm } from '@/components/common/confirm'
import { errorMessage } from '@/lib/format'
import { WebPushError, checkWebPush, disableWebPush, enableWebPush, useWebPush, webPushBlocker } from '@/lib/web-push'
import { useApp } from '@/store/app'
import { useAuth } from '@/store/auth'
import { isTelegramWebApp } from '@/features/telegram/telegram-web-app'
import { defineMessages, useT } from '@/i18n'

const messages = defineMessages({
  zh: {
    title: '新邮件通知',
    offDesc: '收到新邮件时在此设备上弹出通知，不用一直开着网页。',
    onDesc: '此设备会收到这个邮箱的新邮件通知。在别的设备上开启后，这里会自动关闭。',
    install: 'iPhone / iPad 请先把网站添加到主屏幕，再从主屏幕打开，到这里开启。',
    unsupported: '当前浏览器不支持推送通知，或网站没有使用 HTTPS。',
    unconfirmed: '还没确认是否开启成功，请先关闭再重新开启。',
    confirmTitle: '在此设备上开启新邮件通知？',
    confirmDesc:
      '此设备会收到 {address} 的新邮件通知。通知里有主题、发件人，以及验证码或正文开头，可能显示在锁屏上。同一个邮箱只通知最后开启的那台设备。',
    turnOn: '开启通知',
    turnedOn: '已开启新邮件通知',
    turnedOff: '已关闭新邮件通知',
    failed: '没能更新通知设置',
    permission: '通知权限被拒绝，请在浏览器或系统设置里允许本站发送通知。',
    keyChanged: '站点的推送密钥已更换。请先关闭此浏览器里其他邮箱的通知，再重新开启。',
    service: '浏览器连不上推送服务。Chrome 用的是 Google 的服务，请检查网络后重试。',
  },
  en: {
    title: 'New mail notifications',
    offDesc: 'Get a notification on this device when mail arrives, without keeping the page open.',
    onDesc: 'This device is notified about new mail in this mailbox. Turning it on elsewhere turns it off here.',
    install: 'On iPhone / iPad, add this site to the Home Screen first, then open it from there and turn this on.',
    unsupported: 'This browser does not support push notifications, or the site is not served over HTTPS.',
    unconfirmed: 'Not confirmed yet. Turn it off and on again.',
    confirmTitle: 'Turn on new mail notifications on this device?',
    confirmDesc:
      'This device will be notified about new mail for {address}. Notifications show the subject, the sender and the code or first words of the mail, possibly on the lock screen. Only the device that turned it on last is notified.',
    turnOn: 'Turn on',
    turnedOn: 'New mail notifications are on',
    turnedOff: 'New mail notifications are off',
    failed: 'Could not update notifications',
    permission: 'Notifications are blocked. Allow them for this site in your browser or device settings.',
    keyChanged: 'The push key of this site changed. Turn off notifications for the other mailboxes in this browser first.',
    service: 'The browser could not reach its push service (Chrome uses Google). Check your network and try again.',
  },
})

/** Notification switch of the current mailbox. Hidden when the worker has Web Push off (unless it is still on here). */
export function WebPushSetting() {
  const t = useT(messages)
  const titleId = useId()
  const address = useApp((s) => s.addressSettings.address)
  const available = useApp((s) => !!s.openSettings.webPushPublicKey)
  const binding = useWebPush((s) => s.bindings[address])
  const [busy, setBusy] = useState(false)
  const enabled = !!binding

  if (isTelegramWebApp() || (!available && !enabled)) return null

  const blocker = webPushBlocker()
  const description = blocker
    ? t(blocker)
    : !enabled || busy
      ? t('offDesc')
      : binding.expiresAt
        ? t('onDesc')
        : t('unconfirmed')

  const toggle = async (on: boolean) => {
    const mailbox = { address, jwt: useAuth.getState().jwt }
    if (on && !(await confirm({ title: t('confirmTitle'), description: t('confirmDesc', { address }), confirmText: t('turnOn') }))) return
    setBusy(true)
    try {
      await (on ? enableWebPush(mailbox) : disableWebPush(mailbox))
      toast.success(t(on ? 'turnedOn' : 'turnedOff'))
    } catch (error) {
      if (error instanceof WebPushError) toast.warning(t(error.reason))
      else toast.error(t('failed'), { description: errorMessage(error) })
      // The request may have gone through although its response was lost
      if (on) await checkWebPush(mailbox, true).catch(() => undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Item variant="outline">
      <ItemMedia variant="icon">
        <BellIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle id={titleId}>{t('title')}</ItemTitle>
        <ItemDescription className="line-clamp-none">{description}</ItemDescription>
      </ItemContent>
      <ItemActions>
        {busy && <Spinner />}
        <Switch
          aria-labelledby={titleId}
          checked={enabled}
          // Turning off only needs the worker, so it stays possible when this browser can no longer receive notifications
          disabled={busy || (!enabled && !!blocker)}
          onCheckedChange={toggle}
        />
      </ItemActions>
    </Item>
  )
}
