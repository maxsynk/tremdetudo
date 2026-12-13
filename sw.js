/* trem-sw.js v9 — sem clients.claim (evita loop de reload),
   network-first para HTML, JS, CSS e manifests (atualização chega sempre),
   cache-first só para imagens/SVG/fontes, precache tolerante a falha. */
const CACHE = 'trem-cache-v9';

const CORE = [
  './index.html', './loja.html', './entregador.html', './gestor.html',
  './manifest.webmanifest', './manifest-loja.webmanifest',
  './manifest-entregador.webmanifest', './manifest-gestor.webmanifest',
  './splash_trem_de_tudo-v6.svg', './splash_trem_de_tudo-v6-claro.svg',
  './logo-trem.svg', './app-capa.jpg', './app-capa-512.jpg',
  './app-capa-192.jpg', './app-capa-180.jpg',
  './apple-touch-icon.png', './icon-192.png', './icon-512.png',
  './trem.css', './api-v3.js', './trem-core.js', './trem-cadastro.js', './trem-splash.js',
  './trem-instalar.js', './trem-index-extras.js', './trem-loja-extras.js',
  './trem-loja-pagamento.js', './trem-gestor-extras.js'
];

/* ========= INSTALL ========= */
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(CORE.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'reload' });
        if (res && res.ok) await cache.put(url, res);
        else console.warn('[SW] Falhou (não-OK):', url, res && res.status);
      } catch (err) {
        console.warn('[SW] Falhou (erro):', url, err && err.message);
      }
    }));
    await self.skipWaiting();
    // ⚠️ clients.claim() REMOVIDO — era o gatilho do loop de reload
  })());
});

/* ========= ACTIVATE ========= */
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    // Sem clients.claim(): o SW novo assume só na próxima navegação,
    // sem disparar controllerchange e sem interromper quem está na tela.
  })());
});

/* ========= FETCH ========= */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0) return;
  if (url.pathname.endsWith('/sw.js')) return;

  const accept = req.headers.get('accept') || '';
  if (req.mode === 'navigate' || accept.indexOf('text/html') !== -1) {
    event.respondWith(htmlStrategy(req));
    return;
  }
  // código e manifests: rede primeiro (senão a tela nova roda com JS velho do cache)
  if (/\.(js|css|webmanifest)$/.test(url.pathname)) {
    event.respondWith(htmlStrategy(req, true));
    return;
  }
  event.respondWith(assetStrategy(req));
});

async function htmlStrategy(req, semFallbackIndex) {
  const net = fetch(req).then(async (res) => {
    if (res && res.ok) {
      const cache = await caches.open(CACHE);
      cache.put(req, res.clone()).catch(() => {});
    }
    return res;
  });
  const timeout = new Promise((_, rej) =>
    setTimeout(() => rej(new Error('timeout')), 2500));
  try {
    return await Promise.race([net, timeout]);
  } catch (_) {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    if (semFallbackIndex) return new Response('', { status: 504, statusText: 'Offline' });
    const idx = await caches.match('./index.html', { ignoreSearch: true });
    if (idx) return idx;
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

async function assetStrategy(req) {
  const cached = await caches.match(req, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const cache = await caches.open(CACHE);
      cache.put(req, res.clone()).catch(() => {});
    }
    return res;
  } catch (_) {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

/* ========= (futuro) atualização manual via postMessage ========= */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});