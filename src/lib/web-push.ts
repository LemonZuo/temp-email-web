import { create } from 'zustand'
import { toast } from 'sonner'
import { defineMessages, getLocale, translate } from '@/i18n'
import { readJson, writeJson } from '@/store/storage'
import { ApiError, api, apiFetch } from './api'

/**
 * New-mail notifications (Web Push). The worker keeps one "binding" per mailbox — the device that turned notifications
 * on last — and this browser remembers its own binding ids in localStorage (same key and shape as the previous frontend).
 */

const STORAGE_KEY = 'webPushBindings'
const RECHECK_MS = 60_000

const messages = defineMessages({
  zh: { revokeFailed: '没能取消通知：此设备可能还会收到 {address} 的新邮件通知，请重新登录这个邮箱后关闭。' },
  en: { revokeFailed: 'Could not cancel notifications: this device may still be notified about {address}. Sign back in to turn them off.' },
})

type Binding = {
  bindingId: string
  /** Renew after this time (ms) */
  renewAt: number
  /** Missing until the worker has confirmed the binding */
  expiresAt?: number
  /** `p256dh` of the browser subscription the binding was made with */
  key?: string
}
type Bindings = Record<string, Binding>
/** Requests carry the mailbox's own JWT, so they stay correct when the user switches or leaves meanwhile. */
export type PushMailbox = { address: string; jwt: string }

const readBindings = () => readJson<Bindings>(localStorage, STORAGE_KEY, {})

/** Bindings of this browser by address. An address without one has notifications off. */
export const useWebPush = create<{ bindings: Bindings }>(() => ({ bindings: readBindings() }))

window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY || e.key === null) useWebPush.setState({ bindings: readBindings() })
})

const saveBinding = (address: string, binding: Binding | null) => {
  const bindings = readBindings()
  if (binding) bindings[address] = binding
  else delete bindings[address]
  writeJson(localStorage, STORAGE_KEY, bindings)
  useWebPush.setState({ bindings })
}

/** The mailbox was deleted: the worker already dropped its binding. */
export const forgetWebPush = (address: string) => {
  if (readBindings()[address]) saveBinding(address, null)
}

export const hasWebPush = (address: string) => !!readBindings()[address]

/** Why this browser cannot receive notifications, if so. iOS only allows them for sites opened from the home screen. */
export const webPushBlocker = (): 'install' | 'unsupported' | null => {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const installed =
    (navigator as Navigator & { standalone?: boolean }).standalone || window.matchMedia('(display-mode: standalone)').matches
  if (ios && !installed) return 'install'
  const supported =
    window.isSecureContext && 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window && 'locks' in navigator
  return supported ? null : 'unsupported'
}

export class WebPushError extends Error {
  reason: 'permission' | 'keyChanged' | 'service'
  constructor(reason: WebPushError['reason']) {
    super(reason)
    this.reason = reason
  }
}

/** One change at a time across tabs. */
const withLock = <T,>(action: () => Promise<T>): Promise<T> =>
  'locks' in navigator ? navigator.locks.request(STORAGE_KEY, action) : action()

const subscriptionKey = (subscription: PushSubscription) => subscription.toJSON().keys?.p256dh

const send = async ({ address, jwt }: PushMailbox, method: 'POST' | 'PUT', bindingId: string, subscription: PushSubscription) => {
  const result = await apiFetch<Required<Omit<Binding, 'key'>> | null>('/api/web_push', {
    method,
    body: { address, bindingId, subscription },
    addressJwt: jwt,
  })
  // `null`: another device has taken over since
  saveBinding(address, result && { ...result, key: subscriptionKey(subscription) })
}

const revoke = async ({ address, jwt }: PushMailbox, { bindingId, expiresAt }: Binding) => {
  await apiFetch('/api/web_push', {
    method: 'DELETE',
    // Unconfirmed: the POST may still arrive, so have the worker refuse it
    body: { address, bindingId, ...(expiresAt ? {} : { unconfirmed: true }) },
    addressJwt: jwt,
  })
  saveBinding(address, null)
}

/** The browser subscription for the worker's current key (one per browser, shared by its mailboxes). */
const subscribe = async (manager: PushManager) => {
  const { webPushPublicKey } = await api.get<{ webPushPublicKey?: string }>('/open_api/settings')
  if (!webPushPublicKey) throw new Error('Web Push is turned off')
  const raw = atob(webPushPublicKey.replace(/-/g, '+').replace(/_/g, '/'))
  const applicationServerKey = Uint8Array.from(raw, (c) => c.charCodeAt(0))
  const current = await manager.getSubscription()
  if (current) {
    const existing = current.options.applicationServerKey
    const bytes = existing && new Uint8Array(existing)
    if (!bytes || (bytes.length === applicationServerKey.length && bytes.every((b, i) => b === applicationServerKey[i]))) return current
    // The worker's key was replaced. Unsubscribing would silently cut off the mailboxes still using the old one.
    const currentKey = subscriptionKey(current)
    if (Object.values(readBindings()).some((b) => !b.key || b.key === currentKey)) throw new WebPushError('keyChanged')
    await current.unsubscribe()
  }
  try {
    return await manager.subscribe({ userVisibleOnly: true, applicationServerKey })
  } catch (error) {
    const name = (error as DOMException).name
    if (name === 'NotAllowedError') throw new WebPushError('permission')
    // The browser could not reach its push service (Chrome: Google FCM)
    if (name === 'AbortError') throw new WebPushError('service')
    throw error
  }
}

/** Must be called from a click: browsers only ask for permission then. */
export async function enableWebPush(mailbox: PushMailbox) {
  if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') {
    throw new WebPushError('permission')
  }
  await withLock(async () => {
    if (hasWebPush(mailbox.address)) return
    await navigator.serviceWorker.register('/web-push.js')
    const { pushManager } = await navigator.serviceWorker.ready
    const subscription = await subscribe(pushManager)
    // Remembered before the request: if its response is lost, the binding can still be cancelled
    const bindingId = crypto.randomUUID()
    saveBinding(mailbox.address, { bindingId, renewAt: 0 })
    if (readBindings()[mailbox.address]?.bindingId !== bindingId) {
      useWebPush.setState({ bindings: readBindings() })
      throw new Error('localStorage is not available')
    }
    try {
      await send(mailbox, 'POST', bindingId, subscription)
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) saveBinding(mailbox.address, null)
      throw error
    }
  })
}

export const disableWebPush = (mailbox: PushMailbox) =>
  withLock(async () => {
    const binding = readBindings()[mailbox.address]
    if (binding) await revoke(mailbox, binding)
  })

/** When a mailbox leaves this browser. Runs in the background, so leaving never waits for it; only a failure is reported. */
export function disableWebPushOnLeave(mailbox: PushMailbox) {
  if (!hasWebPush(mailbox.address)) return
  disableWebPush(mailbox).catch(() =>
    toast.warning(translate(messages, getLocale(), 'revokeFailed', { address: mailbox.address }), { duration: Infinity }),
  )
}

const checkedAt = new Map<string, number>()

/** Compares the binding with the worker and this browser: taken over by another device, permission withdrawn, or due for renewal. */
export async function checkWebPush(mailbox: PushMailbox, force = false) {
  const { address, jwt } = mailbox
  if (!hasWebPush(address) || webPushBlocker()) return
  if (!force && Date.now() - (checkedAt.get(address) ?? 0) < RECHECK_MS) return
  checkedAt.set(address, Date.now())
  await withLock(async () => {
    const binding = readBindings()[address]
    if (!binding) return
    const { active } = await api.post<{ active: boolean }>(
      '/api/web_push/check',
      { address, bindingId: binding.bindingId },
      { addressJwt: jwt },
    )
    if (!active) {
      // Unconfirmed: its POST may still arrive, keep it so it can be cancelled
      if (binding.expiresAt) saveBinding(address, null)
      return
    }
    const registration = await navigator.serviceWorker.getRegistration()
    const subscription = Notification.permission === 'granted' ? await registration?.pushManager.getSubscription() : null
    if (!subscription) await revoke(mailbox, binding)
    else if (Date.now() >= binding.renewAt || subscriptionKey(subscription) !== binding.key) {
      await send(mailbox, 'PUT', binding.bindingId, subscription)
    }
  })
}
