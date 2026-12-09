const CACHE = 'trem-cache-v6';
const CORE = [
  './index.html',
  './loja.html',
  './entregador.html',
  './gestor.html',
  './manifest.webmanifest',
  './manifest-loja.webmanifest',
  './manifest-entregador.webmanifest',
  './manifest-gestor.webmanifest',
  './splash_trem_de_tudo-v6.svg',
  './logo-trem.svg',
  './app-capa.jpg',
  './app-capa-512.jpg',
  './app-capa-192.jpg',
  './app-capa-180.jpg',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './trem.css'
];
self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).catch(function () {}).then(function () { return self.skipWaiting(); })
  );
});
self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { if (k !== CACHE) return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});
self.addEventListener('fetch', function (e) {
  var url = e.request.url;
  if (e.request.method !== 'GET') return;
  if (url.indexOf('/api/') !== -1) return; // API sempre de rede
  e.respondWith(
    fetch(e.request).then(function (res) {
      var copia = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copia); });
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (m) {
        return m || caches.match('./index.html');
      });
    })
  );
});
