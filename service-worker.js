/* service-worker.js – SegreGreen PWA */

const CACHE_VERSION = 'v3-20250915';   // <─ bump on every deploy
const RUNTIME_CACHE = `runtime-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  '/',                 // root (served as index.html by most hosts)
  '/index.html',
  '/offline.html',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  // Google-fonts CSS & Unsplash hero image
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap',
  'https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=1050&q=80'
];

/* install – cache app-shell */
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(RUNTIME_CACHE)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .catch(err => console.error('Pre-cache failed:', err))
  );
  self.skipWaiting();                     // activate immediately
});

/* activate – clear old versions */
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(k => k !== RUNTIME_CACHE)
            .map(k => caches.delete(k))
        )
      )
  );
  self.clients.claim();                   // control any open pages
});

/* fetch – two-tier strategy
   • HTML → cache-first (good offline UX)
   • everything else → network-first, fallback cache */
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const {destination} = event.request;

  // Treat navigation and HTML like an app-shell request.
  if (destination === 'document' || event.request.mode === 'navigate') {
    event.respondWith(
      caches.match('/index.html')
        .then(resp => resp || fetch(event.request))
        .catch(() => caches.match('/offline.html'))
    );
    return;
  }

  // For static assets & API calls → network-first
  event.respondWith(
    fetch(event.request)
      .then(response => {
        // Cache a clone if we got OK response.
        if (response && response.status === 200) {
          const respClone = response.clone();
          caches.open(RUNTIME_CACHE).then(cache =>
            cache.put(event.request, respClone)
          );
        }
        return response;
      })
      .catch(() =>
        // network failed → try cache
        caches.match(event.request)
      )
  );
});

/* background-sync */
self.addEventListener('sync', event => {
  if (event.tag === 'waste-report-sync') {
    event.waitUntil(syncWasteReports());
  }
});

/* push-notifications */
self.addEventListener('push', event => {
  const options = {
    body: event.data ? event.data.text() : 'New update available!',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-72x72.png',
    vibrate: [100, 50, 100],
    data: {dateOfArrival: Date.now(), primaryKey: 1},
    actions: [
      {action: 'explore', title: 'View Details', icon: '/icons/checkmark.png'},
      {action: 'close',   title: 'Close',        icon: '/icons/xmark.png'}
    ]
  };
  event.waitUntil(
    self.registration.showNotification('SegreGreen Update', options)
  );
});

/* ---------- helper functions ---------- */

async function syncWasteReports() {
  try {
    const reports = await getStoredReports();
    for (const r of reports) await submitReport(r);
    await clearStoredReports();
  } catch (err) {
    console.error('Background-sync failed:', err);
  }
}

/* stubs – replace with real IndexedDB helpers */
async function getStoredReports() { return []; }
async function submitReport(r)    { /* POST to API */ }
async function clearStoredReports() {}
