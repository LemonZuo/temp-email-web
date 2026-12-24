import { decodeAddressToken } from './address-token'
import { api, loadAddressSettings } from './api'
import { queryClient } from './query-client'
import { disableWebPushOnLeave, hasWebPush } from './web-push'
import { useAuth } from '@/store/auth'
import { NO_ADDRESS_SETTINGS, useApp } from '@/store/app'

/** Switch the current mailbox to another address JWT and reload address-scoped data. */
export async function switchAddress(jwt: string) {
  useAuth.getState().setJwt(jwt)
  useAuth.getState().setAddressPassword('')
  queryClient.removeQueries({ queryKey: ['mailbox'] })
  await loadAddressSettings()
}

/** Forget the current mailbox (stays in the local address cache). Its notifications on this device are turned off. */
export function leaveAddress() {
  const { jwt } = useAuth.getState()
  const address = decodeAddressToken(jwt)?.address
  if (address) disableWebPushOnLeave({ address, jwt })
  useAuth.getState().setJwt('')
  useAuth.getState().setAddressPassword('')
  queryClient.removeQueries({ queryKey: ['mailbox'] })
  useApp.getState().set({ addressSettings: { ...NO_ADDRESS_SETTINGS, fetched: true } })
}

/**
 * A notification only carries the mail id, and may be for another mailbox than the current one. Looks for the mail in the
 * other mailboxes with notifications on and switches to its mailbox; returns that address, or null when nothing changed.
 */
export async function switchToMailOwner(mailId: string): Promise<string | null> {
  const { jwt, localAddressCache } = useAuth.getState()
  const current = decodeAddressToken(jwt)?.address
  const others = localAddressCache
    .map((token) => ({ token, address: decodeAddressToken(token)?.address ?? '' }))
    .filter(({ address }) => address !== current && hasWebPush(address))
  if (others.length === 0) return null
  const hasMail = (addressJwt: string) =>
    api.get(`/api/mail/${encodeURIComponent(mailId)}`, { addressJwt }).then(Boolean, () => false)
  if (await hasMail(jwt)) return null
  for (const { token, address } of others) {
    if (!(await hasMail(token))) continue
    if (useAuth.getState().jwt !== jwt) return null
    await switchAddress(token)
    return address
  }
  return null
}
