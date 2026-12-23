/* trem-sw.js v10 — sem clients.claim (evita loop de reload),
   HTML e código (JS/CSS/manifests) SEMPRE vêm da rede; o cache é só rede de
   segurança quando não há internet. Antes havia um timeout de 2,5 s que
   devolvia JS antigo do cache e fazia parecer que o deploy não aconteceu. */
const CACHE = 'trem-cache-v16';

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
  './trem-loja-pagamento.js', './trem-cupom-editar.js', './trem-gestor-extras.js', './trem-push.js'
];

const API_BASE = 'https://tremdetudo.maxsynksistemas.workers.dev';
function urlAbsoluta(u) {
  u = String(u || '').trim();
  if (!u) return '';
  if (/^https:/i.test(u)) return u;
  if (/^(data:|blob:|http:)/i.test(u)) return '';
  return API_BASE + (u.charAt(0) === '/' ? '' : '/') + u;
}
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let d = {};
    try { d = event.data ? event.data.json() : {}; } catch (_) { d = { body: event.data ? event.data.text() : '' }; }
    const img = urlAbsoluta(d.image || d.imagem);
    const title = String(d.title || 'Trem de Tudo').slice(0, 100);
    const options = {
      body: String(d.body || 'Há novidades no seu bairro.').slice(0, 240),
      icon: './icon-192.png', badge: './icon-192.png',
      actions: [{ action: 'abrir', title: 'Ver agora' }],
      timestamp: Date.now(),
      vibrate: [120, 60, 120],
      requireInteraction: false,
      tag: String(d.tag || 'trem-' + Date.now()).slice(0, 100),
      renotify: true, data: { url: String(d.url || './index.html'), image: img }
    };
    if (img) options.image = img;   // imagem grande, como Mercado Livre / Shopee
    try { await self.registration.showNotification(title, options); }
    catch (_) { delete options.image; await self.registration.showNotification(title, options); }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = new URL(event.notification.data && event.notification.data.url || './index.html', self.location.origin);
  const url = destino.origin === self.location.origin ? destino.href : self.location.origin + '/index.html';
  event.waitUntil((async () => {
    const abas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const aba of abas) {
      if (new URL(aba.url).origin === self.location.origin) { await aba.navigate(url); return aba.focus(); }
    }
    return self.clients.openWindow(url);
  })());
});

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
    event.respondWith(redePrimeiro(req, false));
    return;
  }
  // código e manifests: sempre rede primeiro, sem corrida por tempo.
  if (/\.(js|css|webmanifest)$/.test(url.pathname)) {
    event.respondWith(redePrimeiro(req, true));
    return;
  }
  event.respondWith(assetStrategy(req));
});

async function redePrimeiro(req, semFallbackIndex) {
  try {
    const res = await fetch(req, { cache: 'no-store' });
    if (res && res.ok) {
      // Não cacheia JS/CSS/manifests vazios: uma resposta 200 de 0 bytes
      // não pode substituir a última versão boa em disco.
      const tipoCodigo = /\.(js|css|webmanifest)$/.test(new URL(req.url).pathname);
      if (tipoCodigo) {
        const corpo = await res.clone().arrayBuffer();
        const manifesto = /\.webmanifest$/.test(new URL(req.url).pathname);
        const corpoValido = manifesto ? corpo.byteLength > 2 : corpo.byteLength > 0;
        if (corpoValido) {
          const cache = await caches.open(CACHE);
          cache.put(req, res.clone()).catch(() => {});
        } else {
          const cached = await caches.match(req, { ignoreSearch: true });
          if (cached) return cached;
          return new Response('', { status: 502, statusText: 'Resposta vazia do servidor' });
        }
      } else {
        const cache = await caches.open(CACHE);
        cache.put(req, res.clone()).catch(() => {});
      }
    }
    return res;
  } catch (_) {
    // Usa a versão guardada apenas se a rede falhar por completo.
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
