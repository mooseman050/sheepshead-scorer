// The service worker: a small script the phone runs in the background that
// keeps a copy of the app on the phone, so it opens with no internet (SPEC 5.10).
//
// This is a template. When the app is built, vite.config.ts fills in the
// version (it changes whenever any file changes) and the list of every file
// of the app, and saves the result as sw.js next to index.html.
//
// Updates: when a new version is published, the phone downloads the new sw.js
// and all new files in the background. The new version then waits until the
// app tells it to take over (the "New version available — tap to update" bar).

const VERSION = __VERSION__
const FILES = __FILES__
const CACHE = `sheepshead-${VERSION}`

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's own cache so we always store fresh files.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))),
  )
})

self.addEventListener('activate', (event) => {
  // Throw away copies of older versions.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sheepshead-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return

  // Opening the app (any page address) → the saved index.html.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches
        .open(CACHE)
        .then((cache) => cache.match('index.html', { ignoreVary: true }))
        .then((saved) => saved || fetch(request)),
    )
    return
  }

  // Everything else: the saved copy, or the internet if we don't have one.
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(request, { ignoreSearch: true, ignoreVary: true }))
      .then((saved) => saved || fetch(request)),
  )
})
