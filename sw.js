const CACHE_PREFIX = 'aurora-planner:' + self.registration.scope + ':';
const CACHE = CACHE_PREFIX + '6.1.7';
const SHELL = ['./anlagen-v617.js', './anlagen-v617.css', './index.html', './cockpit-v61.js', './cockpit-v61.css', './print-v61.css', './ui-v614.css', './scanner-v615.css', './scanner-v615.js', './print-v61.js', './tools-v61.js', './voice-v61.js', './performance-v61.js', './database-v61.js', './planner-v61.css', './planner-v61.js', './production-v61.js', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
const absolute = p => new URL(p, self.registration.scope).href;
self.addEventListener('install', event => event.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(SHELL.map(p => new Request(absolute(p), { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  await Promise.all((await caches.keys()).filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE).map(k => caches.delete(k)));
})()));
self.addEventListener('fetch', event => {
  const r = event.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  const entry = absolute('./index.html');
  if (r.mode === 'navigate' && (u.pathname === new URL(entry).pathname || u.pathname === new URL(self.registration.scope).pathname)) {
    event.respondWith((async () => await caches.match(entry, { cacheName: CACHE }) || fetch(r))());
    return;
  }
  // Optional self-hosted OCR assets are cached only when successfully requested.
  const ocrRoot = absolute('./ocr/');
  if (r.url.startsWith(ocrRoot) && /^((tesseract|worker)\.min\.js|core\/tesseract-core[\w.-]+\.wasm(?:\.js)?|lang\/(deu|eng)\.traineddata\.gz)$/.test(r.url.slice(ocrRoot.length))) {
    event.respondWith((async()=>{const c=await caches.open('planner-ocr:'+self.registration.scope+':6.0');const hit=await c.match(r);if(hit)return hit;const res=await fetch(r);if(res.ok&&res.type==='basic'){try{await c.put(r,res.clone());}catch{}}return res;})());return;
  }
  if (!SHELL.some(p => absolute(p) === r.url)) return;
  event.respondWith((async () => await caches.match(r, { cacheName: CACHE }) || fetch(r))());
});
