const prefix = 'sudu-'
const cacheName = prefix + '__SUDU_VERSION__'
const assets = __SUDU_ASSETS__
const scope = new URL(self.registration.scope)
const index = new URL('index.html', scope)

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets.map(asset =>
    new Request(new URL(asset, scope), { cache: 'reload' })))))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)),
  )).then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return
  const appEntry = event.request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === index.pathname)
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    return (await cache.match(appEntry ? index : event.request)) || fetch(event.request)
  })())
})
