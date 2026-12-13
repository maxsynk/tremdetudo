/* trem-instalar.js v2 — modal central "Instalar app" nas 4 telas (index, loja, entregador, gestor).
   - Aparece TODA vez que a tela abre, só não aparece se o app já estiver instalado.
   - Android/Chrome: botão "Instalar agora" (prompt nativo). Se o navegador não liberar o
     prompt, mostra o passo a passo do menu. iPhone/Safari: passo a passo do Compartilhar.
   - Registra o service worker (sw.js) em um único lugar, para não haver conflito entre telas. */
(function () {
  'use strict';

  var CFG = {
    atrasoMs: 700,            // espera após o splash sumir
    esperaSplashMaxMs: 6000,
    esperaPromptMs: 2500,     // quanto esperar o navegador liberar o prompt nativo
    instaladoDias: 45,        // quanto tempo lembrar que já instalou (se não abrir mais o app)
    aviso: 'O Trem de Tudo não está na Play Store nem na App Store. O acesso é somente pelo QR Code.'
  };

  var pagina = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') || 'index';
  var TITULOS = {
    index: 'Instale o Trem de Tudo', loja: 'Instale o Painel da Loja',
    entregador: 'Instale o app do Entregador', gestor: 'Instale o Painel do Gestor'
  };
  var titulo = TITULOS[pagina] || 'Instale o Trem de Tudo';
  var chaveInstalado = 'tt:instalado:' + pagina;
  var deferred = null, aberto = false, jaTentou = false;

  /* ---------- service worker (um só registro, mesmo endereço em todas as telas) ---------- */
  function registrarSW() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(function (reg) { try { reg.update(); } catch (_) {} })
      .catch(function (e) { try { console.warn('[SW] não registrado', e); } catch (_) {} });
  }
  if (document.readyState === 'complete') registrarSW();
  else window.addEventListener('load', registrarSW, { once: true });

  /* ---------- ambiente ---------- */
  function standalone() {
    try { if (window.matchMedia && matchMedia('(display-mode: standalone)').matches) return true; } catch (_) {}
    return window.navigator.standalone === true;
  }
  function lembrouInstalado() {
    try {
      var t = parseInt(localStorage.getItem(chaveInstalado) || '0', 10);
      return !!t && Date.now() < t;
    } catch (_) { return false; }
  }
  function marcarInstalado() {
    try { localStorage.setItem(chaveInstalado, String(Date.now() + CFG.instaladoDias * 864e5)); } catch (_) {}
  }
  function instalado() {
    if (standalone()) { marcarInstalado(); return true; }   // abriu pelo ícone: renova a lembrança
    return lembrouInstalado();
  }
  function ua() { return navigator.userAgent || ''; }
  function ios() { return /iphone|ipad|ipod/i.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1); }
  function iosSafari() { return ios() && /safari/i.test(ua()) && !/crios|fxios|edgios|opios/i.test(ua()); }
  function celular() { return ios() || /android|mobile/i.test(ua()); }
  function escuro() {
    var d = document.documentElement;
    var v = (d.getAttribute('data-tema') || d.getAttribute('data-theme') || '').toLowerCase();
    if (v) return v === 'dark';
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }

  /* ---------- visual ---------- */
  var css =
    '#tt-inst{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.6);opacity:0;transition:opacity .25s}' +
    '#tt-inst.on{opacity:1}' +
    '#tt-inst .box{width:min(380px,100%);max-height:92vh;overflow:auto;background:#fff;color:#111;border-radius:22px;padding:24px 20px 18px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.4);transform:translateY(12px) scale(.97);transition:transform .25s}' +
    '#tt-inst.on .box{transform:none}' +
    '#tt-inst.dk .box{background:#161616;color:#fff;border:1px solid #2a2a2a}' +
    '#tt-inst .ic{width:64px;height:64px;margin:0 auto 12px;border-radius:16px;background:#000;display:flex;align-items:center;justify-content:center;color:#FF5500;font-size:30px;font-weight:800;font-style:italic;font-family:Inter,Arial,sans-serif}' +
    '#tt-inst h2{margin:0 0 8px;font-size:20px;font-weight:800;letter-spacing:-.01em}' +
    '#tt-inst p{margin:0 0 10px;font-size:14px;line-height:1.4;opacity:.85}' +
    '#tt-inst .aviso{margin:12px 0 4px;padding:10px 12px;border-radius:12px;background:rgba(255,85,0,.12);color:#c2410c;font-size:13px;font-weight:600;line-height:1.35}' +
    '#tt-inst.dk .aviso{color:#ff8a4d}' +
    '#tt-inst .passos{text-align:left;font-size:13.5px;line-height:1.55;margin:10px 0 0;padding:10px 12px;border-radius:12px;background:rgba(127,127,127,.12)}' +
    '#tt-inst .btns{display:flex;flex-direction:column;gap:8px;margin-top:16px}' +
    '#tt-inst button{border:0;border-radius:14px;padding:13px 16px;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit}' +
    '#tt-inst .ok{background:#FF5500;color:#fff}' +
    '#tt-inst .nao{background:transparent;color:inherit;opacity:.7;font-weight:600}';

  function corpoHTML() {
    if (deferred) return '<p>Instale o app na tela inicial para abrir mais rápido, como um app normal.</p>';
    if (ios()) {
      if (!iosSafari()) return '<p>No iPhone, a instalação só funciona pelo <b>Safari</b>. Abra este endereço no Safari e siga os passos.</p>' + passosIOS();
      return '<p>Para instalar no iPhone:</p>' + passosIOS();
    }
    return '<p>Para instalar no celular:</p><div class="passos">1. Toque no menu <b>⋮</b> (três pontinhos) do navegador.<br>2. Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.<br>3. Confirme em <b>Instalar</b>.</div>';
  }
  function passosIOS() {
    return '<div class="passos">1. Toque em <b>Compartilhar</b> (quadrado com seta) na barra do Safari.<br>2. Escolha <b>Adicionar à Tela de Início</b>.<br>3. Toque em <b>Adicionar</b>.</div>';
  }

  function pintar() {
    var m = document.getElementById('tt-inst'); if (!m) return;
    m.className = (escuro() ? 'dk ' : '') + 'on';
    m.innerHTML =
      '<div class="box"><div class="ic">T</div><h2></h2>' + corpoHTML() + '<div class="aviso"></div>' +
      '<div class="btns">' +
      (deferred ? '<button class="ok" type="button" data-a="instalar">Instalar agora</button>' : '<button class="ok" type="button" data-a="entendi">Entendi</button>') +
      '<button class="nao" type="button" data-a="nao">Agora não</button></div></div>';
    m.querySelector('h2').textContent = titulo;
    m.querySelector('.aviso').textContent = CFG.aviso;
    m.querySelector('.ok').addEventListener('click', function () { deferred ? instalarAgora() : fechar(); });
    m.querySelector('.nao').addEventListener('click', fechar);
  }

  function fechar() {
    var m = document.getElementById('tt-inst');
    aberto = false;                       // só vale para esta visita: na próxima entrada aparece de novo
    if (!m) return;
    m.classList.remove('on');
    setTimeout(function () { if (m.parentNode) m.parentNode.removeChild(m); }, 300);
  }

  function abrir() {
    if (aberto || document.getElementById('tt-inst') || instalado()) return;
    aberto = true;
    if (!document.getElementById('tt-inst-css')) {
      var st = document.createElement('style'); st.id = 'tt-inst-css'; st.textContent = css; document.head.appendChild(st);
    }
    var m = document.createElement('div');
    m.id = 'tt-inst'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    document.body.appendChild(m);
    pintar();
    requestAnimationFrame(function () { m.classList.add('on'); });
  }

  function instalarAgora() {
    if (!deferred || !deferred.prompt) { pintar(); return; }
    var d = deferred; deferred = null;
    try {
      d.prompt();
      d.userChoice.then(function (r) {
        if (r && r.outcome === 'accepted') { marcarInstalado(); fechar(); }
        else { deferred = d; pintar(); }  // recusou: o modal volta ao normal e a próxima entrada oferece de novo
      });
    } catch (_) { fechar(); }
  }

  /* ---------- botão do topo (qualquer #btn-instalar*) ---------- */
  function botoes() {
    return Array.prototype.slice.call(document.querySelectorAll('[id^="btn-instalar"]'));
  }
  function mostrarBotoes() {
    if (instalado()) return;
    botoes().forEach(function (b) { b.classList.remove('hidden'); });
  }
  function esconderBotoes() { botoes().forEach(function (b) { b.classList.add('hidden'); }); }

  /* ---------- quando oferecer ---------- */
  function aguardarSplash(cb) {
    var ini = Date.now();
    (function loop() {
      var s = document.getElementById('splash');
      if (!s || Date.now() - ini > CFG.esperaSplashMaxMs) return setTimeout(cb, CFG.atrasoMs);
      setTimeout(loop, 200);
    })();
  }

  function tentar() {
    if (instalado()) { esconderBotoes(); return; }
    mostrarBotoes();
    if (deferred || iosSafari()) { abrir(); return; }
    if (!celular()) return;                      // computador sem prompt: não incomoda
    // celular sem prompt nativo: espera um pouco e mostra o passo a passo do menu
    setTimeout(function () { if (!instalado()) abrir(); }, CFG.esperaPromptMs);
  }

  window.__installLiberado = true;
  window.__mostrarBotaoInstall = mostrarBotoes;
  window.__instalarApp = function () {
    if (instalado()) { if (window.toast) toast('O app já está instalado neste aparelho.'); return; }
    if (deferred) { instalarAgora(); return; }
    abrir();
  };
  window.TremInstalar = { tentar: tentar, abrir: abrir, config: CFG };

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    mostrarBotoes();
    if (aberto) pintar();                        // o modal estava no modo manual: vira "Instalar agora"
    else if (jaTentou && document.readyState === 'complete') aguardarSplash(abrir);
  });
  window.addEventListener('appinstalled', function () {
    deferred = null; marcarInstalado(); fechar(); esconderBotoes();
    if (window.toast) toast('App instalado. Abra pelo ícone na tela inicial.');
  });

  function iniciar() { jaTentou = true; aguardarSplash(tentar); }
  if (document.readyState === 'complete') iniciar();
  else window.addEventListener('load', iniciar, { once: true });
})();
