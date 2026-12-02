// Derech Jumbotron — offline helper.
// Put this file next to index.html in GitHub. It lets the screen keep working
// (and even restart) when the internet is down, by remembering the page, its
// libraries, and every picture it has already shown.
const CACHE = 'derech-offline-v1';
const MAX_ENTRIES = 600;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function trim(cache){
  const keys = await cache.keys();
  if(keys.length > MAX_ENTRIES) await Promise.all(keys.slice(0, keys.length - MAX_ENTRIES).map(k => cache.delete(k)));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if(req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if(!/^https?:$/.test(url.protocol)) return;
  // Live database traffic must never be cached.
  if(/firebaseio\.com$|firebasedatabase\.app$/.test(url.hostname)) return;

  const isPage = req.mode === 'navigate';
  const key = isPage ? new Request(url.origin + url.pathname) : req;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(key);
    const fromNet = fetch(req).then(async (res) => {
      if(res && (res.ok || res.type === 'opaque')){
        cache.put(key, res.clone()).then(() => trim(cache)).catch(() => {});
      }
      return res;
    });
    if(isPage){
      // Page: use the fresh copy when online; fall back to the saved one.
      try{ return await Promise.race([fromNet, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 6000))]); }
      catch(err){ if(cached) return cached; return fromNet; }
    }
    // Everything else: show the saved copy instantly, refresh it quietly.
    if(cached){ fromNet.catch(() => {}); return cached; }
    return fromNet;
  })());
});
