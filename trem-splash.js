/* trem-splash.js - abertura animada do Trem de Tudo (usada nos 4 apps)
   Incluir logo depois de <body>:  <script src="trem-splash.js"></script>      */
(function () {
  /* ====== CONFIG: mude aqui ====== */
  var CFG = {
    tempo: 6000,          // ms que o splash fica na tela (depois do load). A animacao do SVG dura 2800
    tempoReduzido: 3500,  // ms para quem usa "reduzir movimento"
    limite: 7000,         // ms maximo, mesmo se a pagina demorar a carregar
    tagline: 'Tem de tudo quanto é trem, UAI!',
    svgEscuro: 'splash_trem_de_tudo-v6.svg',        // para fundo preto
    svgClaro: 'splash_trem_de_tudo-v6-claro.svg',   // para fundo branco
    mostrarLogo: false,     // <-- NOVO: false = esconde a logo SVG grande da splash
    mostrarSpinner: true    // <-- NOVO: true = mostra um spinner no lugar da logo
  };
  /* =============================== */

  var doc = document.documentElement;

  function escuro() { // o trem-core.js ja resolve "automatico" e grava data-tema="dark" ou "light"
    var v = (doc.getAttribute('data-tema') || doc.getAttribute('data-theme') || '').toLowerCase();
    if (v) return v === 'dark';
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function svg() { return escuro() ? CFG.svgEscuro : CFG.svgClaro; }

  var css = '#splash{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#000;transition:opacity .5s,visibility .5s}' +
    '#splash.claro{background:#fff}' +
    '#splash img{width:min(620px,88vw);height:auto}' +
    '#splash .tagline{font-size:15px;font-weight:600;color:#fff;letter-spacing:.02em;text-align:center;padding:0 20px}' +
    '#splash.claro .tagline{color:#333}' +
    '#splash .spinner{width:56px;height:56px;border-radius:50%;border:4px solid rgba(255,255,255,.18);border-top-color:#fff;animation:ts-spin .9s linear infinite}' +
    '#splash.claro .spinner{border-color:rgba(0,0,0,.12);border-top-color:#111}' +
    '@keyframes ts-spin{to{transform:rotate(360deg)}}' +
    '#splash.hide{opacity:0;visibility:hidden;pointer-events:none}' +
    '@media(prefers-reduced-motion:reduce){#splash{transition:none}#splash .spinner{animation-duration:2.4s}}';

  /* logo do topo do app acompanha o tema */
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
  window.TremSplash = { sync: syncSplash, config: CFG };

  try {
    new MutationObserver(syncSplash).observe(doc, { attributes: true, attributeFilter: ['data-tema', 'data-theme'] });
  } catch (e) {}
  document.addEventListener('DOMContentLoaded', function () { setTimeout(syncSplash, 0); });
  window.addEventListener('load', syncSplash);

  /* cada app mostra a abertura 1 vez por sessao */
  var chave = 'splash-v8-' + ((location.pathname.split('/').pop()) || 'index');
  var visto = false;
  try { visto = sessionStorage.getItem(chave) === '1'; sessionStorage.setItem(chave, '1'); } catch (e) {}
  if (visto) return;

  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var s = document.createElement('div');
  s.id = 'splash'; s.setAttribute('aria-label', 'Trem de Tudo');
  s.className = escuro() ? '' : 'claro';

  var html = '';
  if (CFG.mostrarLogo)   html += '<img src="' + svg() + '" alt="Trem de Tudo">';
  if (CFG.mostrarSpinner) html += '<div class="spinner" aria-hidden="true"></div>';
  html += '<div class="tagline"></div>';
  s.innerHTML = html;
  s.querySelector('.tagline').textContent = CFG.tagline;
  document.body.insertBefore(s, document.body.firstChild);

  var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fim = function () {
    s.classList.add('hide');
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 550);
  };
  s.addEventListener('click', fim);
  window.addEventListener('load', function () { setTimeout(fim, reduz ? CFG.tempoReduzido : CFG.tempo); });
  setTimeout(fim, reduz ? CFG.tempoReduzido : CFG.limite);
})();
