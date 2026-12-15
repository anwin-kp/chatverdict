// ChatVerdict service worker: offline app shell + "share to ChatVerdict" (Web Share Target).
// It never caches AI requests or chats; shared files are kept only until the app picks them up.
const VERSION = 'cv-v1'
const SHARE_CACHE = 'cv-share'
const scope = new URL(self.registration.scope)

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll([scope.pathname, scope.pathname + 'manifest.webmanifest', scope.pathname + 'icon.svg'])).catch(() => {}))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== SHARE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (url.origin !== location.origin) return // AI providers etc.: straight to network

  // Files shared from WhatsApp/Files/Telegram into the installed app
  if (e.request.method === 'POST' && url.pathname === scope.pathname + 'share-target') {
    e.respondWith((async () => {
      const form = await e.request.formData()
      const files = form.getAll('chat').filter((f) => f && typeof f === 'object' && 'size' in f)
      const cache = await caches.open(SHARE_CACHE)
      await Promise.all((await cache.keys()).map((k) => cache.delete(k)))
      await Promise.all(files.map((f, i) =>
        cache.put(`shared/${i}`, new Response(f, { headers: { 'x-name': encodeURIComponent(f.name || `chat-${i}.txt`), 'content-type': f.type || 'application/octet-stream' } }))
      ))
      const text = form.get('text')
      if (!files.length && typeof text === 'string' && text.length > 50) {
        await cache.put('shared/0', new Response(text, { headers: { 'x-name': 'shared.txt', 'content-type': 'text/plain' } }))
      }
      return Response.redirect(scope.pathname + '?shared=1', 303)
    })())
    return
  }

  if (e.request.method !== 'GET') return

  // Pages: network first, fall back to the cached shell when offline
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then((res) => {
        const copy = res.clone()
        caches.open(VERSION).then((c) => c.put(scope.pathname, copy))
        return res
      }).catch(() => caches.match(scope.pathname))
    )
    return
  }

  // Hashed build assets and icons: cache first
  if (url.pathname.startsWith(scope.pathname + 'assets/') || /\.(png|svg|webmanifest)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)) }
        return res
      }))
    )
  }
})
