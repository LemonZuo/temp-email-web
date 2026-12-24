// Service worker for new-mail notifications. Registered only when the user turns notifications on (src/lib/web-push.ts).
// It has no fetch handler and caches nothing, so it never affects how the site loads.

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('push', (event) => {
  if (!event.data) return
  const { mailId, title, body } = event.data.json()
  const fallback = navigator.language.toLowerCase().startsWith('zh') ? '收到新邮件' : 'New email'
  event.waitUntil(
    self.registration.showNotification(title || fallback, { body, icon: '/icon-192.png', data: { mailId } }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const mailId = event.notification.data?.mailId
  if (Number.isSafeInteger(mailId) && mailId > 0) {
    event.waitUntil(self.clients.openWindow(`/?mail_id=${mailId}`))
  }
})
