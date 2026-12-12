/* trem-instalar.js v1 — modal central "Instalar app" (Android/Chrome e iPhone/Safari) */
(function () {
  'use strict';

  var CFG = {
    atrasoMs: 700,          // espera após o splash sumir
    esperaSplashMaxMs: 6000,
    ocultarHoras: 24,       // após "Agora não", não mostra de novo por X horas
    titulo: 'Instale o Trem de Tudo',
    aviso: 'O Trem de Tudo não está na Play Store nem na App Store. O acesso é somente pelo QR Code.'
  };

  var pagina = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') || 'index';
  var chaveOculto = 'tt:instalar-oculto:' + pagina;
  var deferred = null, aberto = false, ja = false;

  function instalado() {
    try {
      if (window.matchMedia && matchMedia('(display-mode: standalone)').matches) return true;
    } catch (_) {}
    return window.navigator.standalone === true;
  }
  function ios() {
    var ua = navigator.userAgent || '';
    return /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  }
  function iosSafari() {
    var ua = navigator.userAgent || '';
    return ios() && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  }
  function snooze() {
    try {
      var t = parseInt(localStorage.getItem(chaveOculto) || '0', 10);
      return t && Date.now() < t;
    } catch (_) { return false; }
  }
  function escuro() {
    var d = document.documentElement;
    var v = (d.getAttribute('data-tema') || d.getAttribute('data-theme') || '').toLowerCase();
    if (v) return v === 'dark';
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }

  var css =
    '#tt-inst{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.6);opacity:0;transition:opacity .25s}' +
    '#tt-inst.on{opacity:1}' +
    '#tt-inst .box{width:min(380px,100%);background:#fff;color:#111;border-radius:22px;padding:24px 20px 18px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.4);transform:translateY(12px) scale(.97);transition:transform .25s}' +
    '#tt-inst.on .box{transform:none}' +
    '#tt-inst.dk .box{background:#161616;color:#fff;border:1px solid #2a2a2a}' +
    '#tt-inst .ic{width:64px;height:64px;margin:0 auto 12px;border-radius:16px;background:#000;display:flex;align-items:center;justify-content:center;color:#FF5500;font-size:30px;font-weight:800;font-style:italic;font-family:Inter,Arial,sans-serif}' +
    '#tt-inst h2{margin:0 0 8px;font-size:20px;font-weight:800;letter-spacing:-.01em}' +
    '#tt-inst p{margin:0 0 10px;font-size:14px;line-height:1.4;opacity:.85}' +
    '#tt-inst .aviso{margin:12px 0 4px;padding:10px 12px;border-radius:12px;background:rgba(255,85,0,.12);color:#c2410c;font-size:13px;font-weight:600;line-height:1.35}' +
    '#tt-inst.dk .aviso{color:#ff8a4d}' +
    '#tt-inst .passos{text-align:left;font-size:13.5px;line-height:1.5;margin:10px 0 0;padding:10px 12px;border-radius:12px;background:rgba(127,127,127,.12)}' +
    '#tt-inst .btns{display:flex;flex-direction:column;gap:8px;margin-top:16px}' +
    '#tt-inst button{border:0;border-radius:14px;padding:13px 16px;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit}' +
    '#tt-inst .ok{background:#FF5500;color:#fff}' +
    '#tt-inst .nao{background:transparent;color:inherit;opacity:.7;font-weight:600}';

  function fechar(lembrar) {
    var m = document.getElementById('tt-inst');
    if (lembrar) {
      try { localStorage.setItem(chaveOculto, String(Date.now() + CFG.ocultarHoras * 3600000)); } catch (_) {}
    }
    aberto = false;
    if (!m) return;
    m.classList.remove('on');
    setTimeout(function () { if (m.parentNode) m.parentNode.removeChild(m); }, 300);
  }

  function abrir() {
    if (aberto || document.getElementById('tt-inst')) return;
    aberto = true;
    if (!document.getElementById('tt-inst-css')) {
      var st = document.createElement('style'); st.id = 'tt-inst-css'; st.textContent = css; document.head.appendChild(st);
    }
    var m = document.createElement('div');
    m.id = 'tt-inst';
    m.className = escuro() ? 'dk' : '';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');

    var temEvento = !!deferred;
    var corpo = temEvento
      ? '<p>Instale o app na tela inicial para abrir mais rápido, como um app normal.</p>'
      : '<p>Para instalar no iPhone:</p><div class="passos">1. Toque em <b>Compartilhar</b> (quadrado com seta) na barra do Safari.<br>2. Escolha <b>Adicionar à Tela de Início</b>.<br>3. Toque em <b>Adicionar</b>.</div>';

    m.innerHTML =
      '<div class="box">' +
      '<div class="ic">T</div>' +
      '<h2></h2>' + corpo +
      '<div class="aviso"></div>' +
      '<div class="btns">' +
      (temEvento ? '<button class="ok" type="button">Instalar agora</button>' : '<button class="ok" type="button">Entendi</button>') +
      '<button class="nao" type="button">Agora não</button>' +
      '</div></div>';
    m.querySelector('h2').textContent = CFG.titulo;
    m.querySelector('.aviso').textContent = CFG.aviso;
    document.body.appendChild(m);
    requestAnimationFrame(function () { m.classList.add('on'); });

    m.querySelector('.ok').addEventListener('click', function () {
      if (deferred && deferred.prompt) {
        var d = deferred; deferred = null;
        try {
          d.prompt();
          d.userChoice.then(function (r) { fechar(!(r && r.outcome === 'accepted')); });
        } catch (_) { fechar(true); }
      } else {
        fechar(true);
      }
    });
    m.querySelector('.nao').addEventListener('click', function () { fechar(true); });
  }

  function aguardarSplash(cb) {
    var ini = Date.now();
    (function loop() {
      var s = document.getElementById('splash');
      if (!s || Date.now() - ini > CFG.esperaSplashMaxMs) return setTimeout(cb, CFG.atrasoMs);
      setTimeout(loop, 200);
    })();
  }

  function tentar() {
    if (ja && !aberto) { /* permite reabrir só se liberar depois (gestor) */ }
    if (instalado() || snooze()) return;
    if (window.__installLiberado === false) return;   // gestor: só após liberar
    if (!deferred && !iosSafari()) return;            // só mostra quando é realmente instalável
    ja = true;
    abrir();
  }

  window.TremInstalar = { tentar: tentar, abrir: abrir, config: CFG };

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    if (document.readyState === 'complete') aguardarSplash(tentar);
  });
  window.addEventListener('appinstalled', function () { deferred = null; fechar(false); });

  function iniciar() { aguardarSplash(tentar); }
  if (document.readyState === 'complete') iniciar();
  else window.addEventListener('load', iniciar, { once: true });
})();
