// Saves the app for offline use. It never sees the statement.
// Change the version number whenever any file changes.
const CACHE = 'wrapped-v4';
const FILES = ["./", "index.html", "style.css", "manifest.webmanifest", "icon.svg", "vendor/fflate.js", "vendor/pdf.min.js", "vendor/pdf.worker.min.js", "vendor/pdfjs-LICENSE.txt", "js/main.js", "js/parse.js", "js/pdf.js", "js/table.js", "js/banks.js", "js/stats.js", "js/slides.js", "js/card.js", "js/fx.js", "js/music.js", "js/store.js", "js/track.js", "fonts/Anton-400-latin-ext.woff2", "fonts/Anton-400-latin.woff2", "fonts/Archivo-500_900-latin-ext.woff2", "fonts/Archivo-500_900-latin.woff2", "fonts/BarlowCondensed-500-latin-ext.woff2", "fonts/BarlowCondensed-500-latin.woff2", "fonts/BarlowCondensed-700-latin-ext.woff2", "fonts/BarlowCondensed-700-latin.woff2", "fonts/BricolageGrotesque-500_800-latin-ext.woff2", "fonts/BricolageGrotesque-500_800-latin.woff2", "fonts/JetBrainsMono-400_800-latin-ext.woff2", "fonts/JetBrainsMono-400_800-latin.woff2", "fonts/KaushanScript-400-latin-ext.woff2", "fonts/KaushanScript-400-latin.woff2", "fonts/fonts.css"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== CACHE && n.startsWith('wrapped-')).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET' && !new URL(e.request.url).pathname.startsWith('/api/')) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
