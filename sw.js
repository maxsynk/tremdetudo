/* trem-sw.js v7 — cache-first para estáticos, network-first para HTML,
   sem clients.claim, precache tolerante a falha. */
const CACHE = 'trem-cache-v7';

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
  './splash_trem_de_tudo-v6-claro.svg',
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

/* ========== INSTALL ========== */
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Precache tolerante: um 404 não derruba os outros
    await Promise.all(CORE.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'reload' });
        if (res && res.ok) await cache.put(url, res);
        else console.warn('[SW] Falhou (não-OK):', url, res && res.status);
      } catch (err) {
        console.warn('[SW] Falhou (erro):', url, err && err.message);
      }
    }));
    await self.skipWaiting();   // ativa logo
    // ⚠️ NÃO chamamos clients.claim() — evita controllerchange e loop
  })());
});

/* ========== ACTIVATE ========== */
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Limpa caches antigos
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));

    // (Opcional) Navigation preload: acelera navegações
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch (_) {}
    }

    // ⚠️ clients.claim() REMOVIDO de propósito.
    // O SW novo assume na próxima navegação, sem interromper quem está na tela.
  })());
});

/* ========== FETCH ========== */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (_) { return; }

  // Só same-origin
  if (url.origin !== self.location.origin) return;

  // API sempre direto (sem cache)
  if (url.pathname.indexOf('/api/') === 0) return;

  // sw.js sempre direto (não interceptar)
  if (url.pathname.endsWith('/sw.js')) return;

  // Navegação / HTML → network-first com timeout curto, fallback cache
  const accept = req.headers.get('accept') || '';
  if (req.mode === 'navigate' || accept.indexOf('text/html') !== -1) {
    event.respondWith(htmlStrategy(req));
    return;
  }

  // Estáticos (JS, CSS, IMG, SVG, JSON…) → cache-first
  event.respondWith(assetStrategy(req));
});

/* --- HTML: rede com timeout de 2.5s, senão cache, senão index --- */
async function htmlStrategy(req) {
  const fromNetwork = fetch(req)
    .then(async (res) => {
      if (res && res.ok) {
        const cache = await caches.open(CACHE);
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    });

  const timeout = new Promise((_, rej) =>
    setTimeout(() => rej(new Error('timeout')), 2500)
  );

  try {
    return await Promise.race([fromNetwork, timeout]);
  } catch (_) {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    const idx = await caches.match('./index.html', { ignoreSearch: true });
    if (idx) return idx;
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

/* --- Estáticos: cache primeiro, rede depois, SEM fallback para HTML --- */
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
    // Falha de rede e sem cache → erro real (nunca devolva index.html aqui)
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

/* ========== (futuro) atualização manual via postMessage ========== */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
