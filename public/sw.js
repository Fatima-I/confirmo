// Notification clicks only. No caching and no fetch handler: the app always loads from the network.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const raw = event.notification.data && event.notification.data.url
  let target
  try {
    target = new URL(raw || '/', self.location.origin)
  } catch {
    target = new URL('/', self.location.origin)
  }
  // Only ever open pages of this site.
  if (target.origin !== self.location.origin) target = new URL('/', self.location.origin)

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const samePage = windows.find((client) => new URL(client.url).pathname === target.pathname)
    if (samePage) {
      await samePage.focus()
      return
    }
    const client = windows[0]
    if (client) {
      await client.focus()
      try {
        await client.navigate(target.href)
        return
      } catch {
        // A page this worker does not control cannot be navigated; open the page instead.
      }
    }
    await self.clients.openWindow(target.href)
  })())
})
