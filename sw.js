/* Pianola — guarda la app en el teléfono para que abra rápido y funcione sin internet */
const CACHE = 'pianola-v6';
const NOTES = []; for (let m = 21; m <= 108; m++) { const k = { 0: 'C', 3: 'Ds', 6: 'Fs', 9: 'A' }[m % 12]; if (k) NOTES.push(k + (Math.floor(m / 12) - 1)); }
const CORE = ['./', 'index.html', 'midi.js', 'js/data.js', 'js/sound.js', 'js/music.js', 'js/sheet.js', 'js/clean.js', 'js/app.js', 'js/learn.js', 'js/game.js', 'js/record.js', 'js/boot.js',
  'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', ...['l3', 'rel'].flatMap(d => NOTES.map(n => `samples/${d}/${n}.mp3`))];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // la página: primero internet (para recibir actualizaciones), si no hay, la copia guardada
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put('index.html', cp)); return r; }).catch(() => caches.match('index.html')));
    return;
  }
  // lo demás (código, sonidos, analizador, fuentes): primero la copia guardada
  if (url.origin === location.origin || /jsdelivr|gstatic|googleapis/.test(url.hostname)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
      return r;
    })));
  }
});
