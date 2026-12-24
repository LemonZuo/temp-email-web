import { useEffect } from 'react'
import { checkWebPush } from '@/lib/web-push'
import { useApp } from '@/store/app'

/** Keeps the current mailbox's notification state up to date: on load, when switching to it, and when coming back. */
export function useWebPushSync() {
  const { address, jwt } = useApp((s) => s.addressSettings)
  const available = useApp((s) => !!s.openSettings.webPushPublicKey)
  useEffect(() => {
    if (!available || !address || !jwt) return
    // Background check: a failure changes nothing and is retried next time
    const check = () => {
      if (!document.hidden) checkWebPush({ address, jwt }).catch(() => undefined)
    }
    check()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
    }
  }, [available, address, jwt])
}
