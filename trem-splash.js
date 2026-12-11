/* trem-splash.js v9 - abertura animada robusta (anti-loop de SW)
   Incluir logo depois de <body>: <script src="trem-splash.js"></script> */
(function () {
  'use strict';
  try { console.info('[splash] v9 iniciando'); } catch (e) {}

  var CFG = {
    tempo: 3600,           // ms após load para sumir
    tempoReduzido: 2500,
    limite: 7000,          // timeout absoluto — nunca prende mais que isso
    tagline: 'Tem de tudo quanto é trem, UAI!',
    svgEscuro: 'splash_trem_de_tudo-v6.svg',
    svgClaro:  'splash_trem_de_tudo-v6-claro.svg',
    mostrarLogo: false,
    mostrarSpinner: true,
    // Anti-loop: se houver >2 recargas em <8s, NÃO mostra splash e marca como visto
    antiLoopJanelaMs: 8000,
    antiLoopMaxReloads: 2
  };

  var doc = document.documentElement;

  function escuro() {
    var v = (doc.getAttribute('data-tema') || doc.getAttribute('data-theme') || '').toLowerCase();
    if (v) return v === 'dark';
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function svg() { return escuro() ? CFG.svgEscuro : CFG.svgClaro; }

  /* ===== Anti-loop de reload (protege o splash e o usuário) ===== */
  var reloadInfo = (function () {
    try {
      var raw = sessionStorage.getItem('tt:reloadInfo');
      var inf = raw ? JSON.parse(raw) : { count: 0, first: Date.now() };
      var agora = Date.now();
      if (agora - inf.first > CFG.antiLoopJanelaMs) inf = { count: 0, first: agora };
      inf.count = (inf.count || 0) + 1;
      sessionStorage.setItem('tt:reloadInfo', JSON.stringify(inf));
      return inf;
    } catch (e) { return { count: 1, first: Date.now() }; }
  })();

  var suspeitaLoop = reloadInfo.count > CFG.antiLoopMaxReloads;
  if (suspeitaLoop) {
    try { console.warn('[splash] Loop de reload detectado (' + reloadInfo.count + ' em <8s). Splash NAO sera exibido.'); } catch (e) {}
  }

  /* ===== CSS ===== */
  var css =
    '#splash{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#000;transition:opacity .45s,visibility .45s}' +
    '#splash.claro{background:#fff}' +
    '#splash img{width:min(620px,88vw);height:auto}' +
    '#splash .tagline{font-size:15px;font-weight:600;color:#fff;letter-spacing:.02em;text-align:center;padding:0 20px}' +
    '#splash.claro .tagline{color:#333}' +
    '#splash .spinner{width:56px;height:56px;border-radius:50%;border:4px solid rgba(255,255,255,.18);border-top-color:#fff;animation:ts-spin .9s linear infinite}' +
    '#splash.claro .spinner{border-color:rgba(0,0,0,.12);border-top-color:#111}' +
    '@keyframes ts-spin{to{transform:rotate(360deg)}}' +
    '#splash.hide{opacity:0;visibility:hidden;pointer-events:none}' +
    '@media(prefers-reduced-motion:reduce){#splash{transition:none}#splash .spinner{animation-duration:2.4s}}';

  /* ===== Sync de logo (roda mesmo sem splash) ===== */
  function syncLogos() {
    var el = document.querySelectorAll('img.brand-logo-v6'), n = svg();
    for (var i = 0; i < el.length; i++) if (el[i].getAttribute('src') !== n) el[i].setAttribute('src', n);
  }
  function syncSplash() {
    var s = document.getElementById('splash');
    if (s) {
      s.classList.toggle('claro', !escuro());
      var im = s.querySelector('img');
      if (im && im.getAttribute('src') !== svg()) im.setAttribute('src', svg());
    }
    syncLogos();
  }
  window.TremSplash = { sync: syncSplash, config: CFG, _reloadInfo: reloadInfo };

  try { new MutationObserver(syncSplash).observe(doc, { attributes: true, attributeFilter: ['data-tema', 'data-theme'] }); } catch (e) {}
  if (document.readyState !== 'loading') { setTimeout(syncSplash, 0); }
  else { document.addEventListener('DOMContentLoaded', function () { setTimeout(syncSplash, 0); }); }
  window.addEventListener('load', syncSplash);

  /* ===== Decide se mostra ===== */
  var chave = 'splash-v9-' + ((location.pathname.split('/').pop().replace(/\?.*$/, '')) || 'index');
  var visto = false;
  try { visto = sessionStorage.getItem(chave) === '1'; } catch (e) {}

  if (visto) {
    try { console.info('[splash] ja exibido nesta sessao, pulando'); } catch (e) {}
    return;
  }
  if (suspeitaLoop) {
    try { sessionStorage.setItem(chave, '1'); } catch (e) {}
    return;
  }
  try { sessionStorage.setItem(chave, '1'); } catch (e) {}

  /* ===== Monta ===== */
  function montar() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    var s = document.createElement('div');
    s.id = 'splash';
    s.setAttribute('aria-label', 'Trem de Tudo');
    s.className = escuro() ? '' : 'claro';

    var html = '';
    if (CFG.mostrarLogo)    html += '<img src="' + svg() + '" alt="Trem de Tudo">';
    if (CFG.mostrarSpinner) html += '<div class="spinner" aria-hidden="true"></div>';
    html += '<div class="tagline"></div>';
    s.innerHTML = html;
    var tg = s.querySelector('.tagline'); if (tg) tg.textContent = CFG.tagline;

    document.body.insertBefore(s, document.body.firstChild);

    var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var jaSaiu = false;
    function fim() {
      if (jaSaiu) return;
      jaSaiu = true;
      try { s.classList.add('hide'); } catch (e) {}
      setTimeout(function () { try { if (s.parentNode) s.parentNode.removeChild(s); } catch (e) {} }, 500);
    }
    s.addEventListener('click', fim);
    s.addEventListener('touchstart', fim, { passive: true });

    // Sai após load OU após limite absoluto (o que vier primeiro)
    if (document.readyState === 'complete') {
      setTimeout(fim, reduz ? CFG.tempoReduzido : CFG.tempo);
    } else {
      window.addEventListener('load', function () {
        setTimeout(fim, reduz ? CFG.tempoReduzido : CFG.tempo);
      }, { once: true });
    }
    setTimeout(fim, reduz ? CFG.tempoReduzido : CFG.limite);
    // Rede de segurança final: 12s
    setTimeout(fim, 12000);
  }

  if (document.body) montar();
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar, { once: true });
  else setTimeout(montar, 0);
})();
