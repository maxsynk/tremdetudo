/* ======================================================================
   trem-ajustes-v5.js — 5 ajustes pedidos:
   1) Sino de mensagens: clicar numa mensagem ABRE EM MODAL no meio da tela
      (fora do sino). Corrige o bug de "mensagem expandida ao reabrir o sino".
   2) Botao "Copiar cupom" nos cupons dentro da loja.
   3) Data do dia em que o pedido foi feito, no cartao do pedido.
   4) Compra em 2+ lojas: aviso que o pagamento e feito direto para cada
      loja e que a opcao ainda nao esta disponivel.
   5) Botao "Minhas compras" no login/conta, com finalizadas, em aberto
      e canceladas.

   Como usar (index.html, antes de </body>):
       <script src="trem-ajustes-v4.js"></script>
       <script src="trem-ajustes-v5.js"></script>
   O v5 precisa carregar DEPOIS do v4 e do trem-index-extras.js.
   ====================================================================== */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(n) { return typeof window.brl === 'function' ? window.brl(n) : 'R$ ' + Number(n || 0).toFixed(2).replace('.', ','); }
  function toast(m) { if (typeof window.toast === 'function') window.toast(m); }
  function midia(f) { if (!f) return ''; if (/^(https?:|data:|blob:)/i.test(f)) return f; return ((typeof API_URL !== 'undefined' ? API_URL : window.API_URL) || '') + f; }
  function logado() { return !!(window.api && api.temToken && api.temToken()); }

  var css = document.createElement('style');
  css.textContent =
    /* 1. sino v5 — lista compacta, sem expansão inline */
    '#t5-sino{position:fixed;z-index:11500;width:min(380px,calc(100vw - 16px));max-height:72vh;display:flex;flex-direction:column;background:var(--bg,#fff);border:1px solid var(--line,#e5e5e5);border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.28);overflow:hidden;animation:t5Pop .18s ease-out}' +
    '#t5-sino.hidden{display:none!important}' +
    '.t5-sino-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line,#e5e5e5)}' +
    '.t5-sino-lista{overflow:auto;padding:8px;display:flex;flex-direction:column;gap:6px}' +
    '.t5-msg{text-align:left;border:1px solid var(--line,#e5e5e5);border-radius:12px;padding:8px 10px;background:var(--surface,#f7f7f7);cursor:pointer;width:100%;font:inherit;color:inherit;display:block;box-sizing:border-box;transition:background .15s ease,border-color .15s ease}' +
    '.t5-msg:hover{background:var(--surface-2,#eee)}' +
    '.t5-msg.nova{border-color:var(--brand,#00C853);background:var(--brand-soft,#E6F9EE)}' +
    '.t5-row{display:flex;gap:10px;align-items:center}' +
    '.t5-msg .th{width:44px;height:44px;border-radius:10px;object-fit:cover;flex:none;background:var(--surface-2,#eee);display:block}' +
    '.t5-msg .th.ph{display:grid;place-items:center;color:var(--brand,#00C853);font-size:18px}' +
    '.t5-txt{min-width:0;flex:1}' +
    '.t5-msg b{display:block;font-size:13.5px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.t5-msg .t{display:block;font-size:12.5px;margin-top:1px;line-height:1.3;color:var(--muted,#6E6E6E);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.t5-msg .d{display:block;font-size:10.5px;color:var(--muted,#6E6E6E);margin-top:2px}' +
    '.t5-vazio{padding:18px 12px;text-align:center;font-size:13px;color:var(--muted,#6E6E6E)}' +
    /* 1b. modal de mensagem (fora do sino, no meio da tela) */
    '.t5-ov{position:fixed;inset:0;z-index:12500;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:18px;animation:t5Fade .2s both}' +
    '.t5-box{width:100%;max-width:420px;max-height:92vh;overflow:auto;background:var(--bg,#fff);color:var(--ink,#111);border-radius:22px;padding:20px;display:flex;flex-direction:column;gap:10px;box-shadow:0 20px 60px rgba(0,0,0,.4);animation:t5Pop2 .3s cubic-bezier(.2,1.2,.4,1) both}' +
    '.t5-box .msg-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}' +
    '.t5-box .msg-head b{font-size:16px;line-height:1.3;flex:1;min-width:0;word-break:break-word}' +
    '.t5-box .msg-meta{font-size:11.5px;color:var(--muted,#6E6E6E)}' +
    '.t5-box .msg-img{width:100%;max-height:300px;object-fit:contain;border-radius:14px;background:var(--surface-2,#eee);display:block}' +
    '.t5-box .msg-texto{margin:0;line-height:1.55;white-space:pre-wrap;font-size:14px;word-break:break-word}' +
    /* 5. minhas compras */
    '.t5-filtros{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}' +
    '.t5-filtro{height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--line,#e5e5e5);font-size:13px;font-weight:700;background:var(--bg,#fff);color:var(--ink-2,#333)}' +
    '.t5-filtro.on{background:var(--brand,#00C853);border-color:var(--brand,#00C853);color:#fff}' +
    '@keyframes t5Pop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}' +
    '@keyframes t5Fade{from{opacity:0}to{opacity:1}}' +
    '@keyframes t5Pop2{from{opacity:0;transform:scale(.93) translateY(12px)}to{opacity:1;transform:none}}' +
    '@media(prefers-reduced-motion:reduce){#t5-sino,.t5-ov,.t5-box{animation:none}}';
  document.head.appendChild(css);

  /* =====================================================================
     1. SINO DE MENSAGENS — clicar numa mensagem ABRE EM MODAL no meio da tela.
     Não há mais estado "aberta dentro do sino": o clique sempre: fecha o sino,
     marca como lida e abre um modal centralizado com os detalhes completos.
     ===================================================================== */
  var K_LIDAS = 'tt:msgs-lidas';
  var lidas = (function () { try { return JSON.parse(localStorage.getItem(K_LIDAS) || '[]'); } catch (_) { return []; } })();
  var t5Msgs = [], t5Aberto = false;

  function marcarLida(id) {
    id = Number(id) || 0; if (!id) return;
    if (lidas.indexOf(id) < 0) { lidas.push(id); lidas = lidas.slice(-60); try { localStorage.setItem(K_LIDAS, JSON.stringify(lidas)); } catch (_) {} }
  }
  function dataCurta(s) {
    var t = String(s || '');
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) {
      var p = t.slice(0, 10).split('-'), h = t.slice(11, 16);
      return p[2] + '/' + p[1] + '/' + p[0] + (h ? ' às ' + h : '');
    }
    return t;
  }

  function caixaSino() {
    var c = $('t5-sino');
    if (!c) {
      c = document.createElement('div'); c.id = 't5-sino'; c.className = 'hidden';
      c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', 'Mensagens e avisos');
      document.body.appendChild(c);
      /* fecha o sino ao clicar fora dele (nem no botão do sino) */
      document.addEventListener('click', function (ev) {
        if (!t5Aberto) return;
        var b = $('t5-sino'), sino = $('tt-messages-btn');
        if (b && !b.contains(ev.target) && sino && !sino.contains(ev.target)) fecharSino();
      });
      /* ESC: fecha primeiro o modal; se não houver modal, fecha o sino */
      document.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Escape') return;
        var modal = $('t5-msg-modal');
        if (modal) { modal.remove(); return; }
        if (t5Aberto) fecharSino();
      });
    }
    return c;
  }
  function posicionarSino() {
    var c = caixaSino(), sino = $('tt-messages-btn'); if (!sino) return;
    var r = sino.getBoundingClientRect();
    c.style.top = Math.round(r.bottom + 8) + 'px';
    c.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
  }
  function desenharSino() {
    var c = caixaSino();
    var itens = t5Msgs.slice(0, 7);
    c.innerHTML =
      '<div class="t5-sino-head"><b>Mensagens e avisos</b><button type="button" class="btn btn-ghost btn-xs" id="t5-sino-x">Fechar</button></div>' +
      '<div class="t5-sino-lista">' +
      (itens.length ? itens.map(function (n) {
        var id = Number(n.id) || 0, nova = lidas.indexOf(id) < 0;
        var img = n.imagem ? midia(n.imagem) : '';
        return '<div class="t5-msg' + (nova ? ' nova' : '') + '" data-id="' + id + '" role="button" tabindex="0">' +
          '<div class="t5-row">' +
            (img ? '<img class="th" src="' + esc(img) + '" alt="" loading="lazy">' : '<span class="th ph"><i class="fa-solid fa-bell"></i></span>') +
            '<div class="t5-txt"><b>' + esc(n.titulo || 'Aviso') + '</b>' +
              (n.texto ? '<span class="t">' + esc(n.texto) + '</span>' : '') +
              '<span class="d">' + esc(dataCurta(n.criado_em)) + '</span></div>' +
          '</div>' +
        '</div>';
      }).join('') : '<div class="t5-vazio">' + (logado() ? 'Você não tem mensagens recentes.' : 'Entre na sua conta para ver as mensagens.') + '</div>') +
      '</div>';
    var x = $('t5-sino-x'); if (x) x.onclick = fecharSino;
    Array.prototype.forEach.call(c.querySelectorAll('.t5-msg'), function (b) {
      b.addEventListener('click', function () {
        var id = Number(b.getAttribute('data-id')) || 0;
        marcarLida(id);
        var msg = null;
        for (var i = 0; i < t5Msgs.length; i++) { if (Number(t5Msgs[i].id) === id) { msg = t5Msgs[i]; break; } }
        fecharSino();
        abrirModalMensagem(msg);
      });
      b.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); b.click(); }
      });
    });
  }

  /* Modal centralizado com os detalhes da mensagem (fora do sino). */
  function abrirModalMensagem(n) {
    if (!n) return;
    var antigo = $('t5-msg-modal');
    if (antigo) antigo.remove();
    var loja = Number(n.loja_id) || 0;
    var img = n.imagem ? midia(n.imagem) : '';
    var o = document.createElement('div');
    o.className = 't5-ov';
    o.id = 't5-msg-modal';
    o.setAttribute('role', 'dialog');
    o.setAttribute('aria-modal', 'true');
    o.setAttribute('aria-label', n.titulo || 'Mensagem');
    o.innerHTML = '<div class="t5-box">' +
      '<div class="msg-head"><b>' + esc(n.titulo || 'Aviso') + '</b>' +
        '<button type="button" class="btn btn-ghost btn-xs" id="t5-mm-x" aria-label="Fechar"><i class="fa-solid fa-xmark"></i></button></div>' +
      '<div class="msg-meta"><i class="fa-regular fa-clock"></i> ' + esc(dataCurta(n.criado_em)) + '</div>' +
      (img ? '<img class="msg-img" src="' + esc(img) + '" alt="">' : '') +
      (n.texto ? '<p class="msg-texto">' + esc(n.texto) + '</p>' : '') +
      (loja ? '<button type="button" class="btn btn-primary btn-block" id="t5-mm-loja"><i class="fa-solid fa-store"></i> Abrir loja</button>' : '') +
      '<button type="button" class="btn btn-ghost btn-block" id="t5-mm-fechar">Fechar</button>' +
    '</div>';
    document.body.appendChild(o);
    function fechar() { o.remove(); }
    o.querySelector('#t5-mm-x').onclick = fechar;
    o.querySelector('#t5-mm-fechar').onclick = fechar;
    o.addEventListener('click', function (ev) { if (ev.target === o) fechar(); });
    var lojaBtn = o.querySelector('#t5-mm-loja');
    if (lojaBtn) lojaBtn.onclick = function () {
      fechar();
      if (typeof window.openStore === 'function') window.openStore(loja);
    };
  }

  function abrirSino() {
    caixaSino(); t5Aberto = true; desenharSino(); posicionarSino();
    caixaSino().classList.remove('hidden');
    t5Msgs.slice(0, 7).forEach(function (n) { marcarLida(n.id); });
    var d = $('tt-messages-dot'); if (d) d.classList.add('hidden');
  }
  function fecharSino() {
    var c = $('t5-sino'); if (c) c.classList.add('hidden');
    t5Aberto = false;
  }

  window.abrirMensagensApp = function () {
    if (t5Aberto) { fecharSino(); return; }
    t5Msgs = [];
    abrirSino();
    if (!logado()) { desenharSino(); return; }
    api.ir('/api/notificacoes').then(function (d) {
      t5Msgs = (d && d.notificacoes) || [];
      if (t5Aberto) desenharSino();
    }).catch(function () { if (t5Aberto) desenharSino(); });
  };
  window.closeMessagesApp = fecharSino;

  /* =====================================================================
     2. BOTAO "COPIAR CUPOM" DENTRO DA LOJA
     ===================================================================== */
  function copiarTexto(txt, okMsg) {
    try {
      navigator.clipboard.writeText(txt).then(function () { toast(okMsg); }, function () { toast('Código: ' + txt); });
    } catch (_) { toast('Código: ' + txt); }
  }
  function injetarBotoesCopiar() {
    /* cupons do index (botao "Usar no meu pedido") */
    document.querySelectorAll('#s-body article.card').forEach(function (card) {
      if (card.querySelector('.t5-copiar')) return;
      var btnUsar = card.querySelector('button[onclick*="usarCupomPublicado"]');
      if (!btnUsar) return;
      var m = String(btnUsar.getAttribute('onclick') || '').match(/usarCupomPublicado\('([^']+)'/);
      var cod = m ? m[1] : (card.querySelector('b') || {}).textContent || '';
      cod = String(cod).trim();
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-soft btn-xs t5-copiar'; b.style.marginTop = '6px';
      b.innerHTML = '<i class="fa-regular fa-copy"></i> Copiar cupom';
      b.onclick = function (ev) { ev.stopPropagation(); if (cod) copiarTexto(cod, 'Cupom ' + cod + ' copiado. Use no checkout.'); };
      (btnUsar.parentNode || card).appendChild(b);
    });
    /* cupons injetados pelo trem-ajustes-v4 (cards .ttv4-cupom) */
    document.querySelectorAll('#s-body .ttv4-cupom, .ttv4-cupom').forEach(function (card) {
      if (card.querySelector('.t5-copiar')) return;
      var bUsar = card.querySelector('[data-cod]');
      if (!bUsar) return;
      var cod = String(bUsar.getAttribute('data-cod') || '').trim();
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-soft btn-xs t5-copiar';
      b.innerHTML = '<i class="fa-regular fa-copy"></i> Copiar cupom';
      b.onclick = function (ev) { ev.stopPropagation(); if (cod) copiarTexto(cod, 'Cupom ' + cod + ' copiado.'); };
      card.appendChild(b);
    });
  }
  var openStoreBase = window.openStore;
  window.openStore = function (id) {
    var r = openStoreBase ? openStoreBase.apply(this, arguments) : null;
    Promise.resolve(r).then(function () { setTimeout(injetarBotoesCopiar, 120); }).catch(function () {});
    return r;
  };

  /* =====================================================================
     3. DATA DO PEDIDO NO CARTAO DO CLIENTE
     ===================================================================== */
  function dataPedido(o) {
    var t = String(o && (o.criado_em || o.data || '') || '');
    if (!t) return '';
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) {
      var p = t.slice(0, 10).split('-'), h = t.slice(11, 16);
      return 'Feito em ' + p[2] + '/' + p[1] + '/' + p[0] + (h ? ' às ' + h : '');
    }
    return t ? 'Feito em ' + t : '';
  }
  var cartaoBase = window.cartaoPedido;
  if (typeof cartaoBase === 'function') {
    window.cartaoPedido = function (o) {
      var html = cartaoBase(o);
      var d = dataPedido(o);
      if (!d) return html;
      try {
        var t = document.createElement('div'); t.innerHTML = html;
        var card = t.querySelector('.card');
        var header = card && card.querySelector(':scope > .row.between');
        if (header) {
          var p = document.createElement('div');
          p.className = 'xs muted';
          p.style.marginTop = '6px';
          p.innerHTML = '<i class="fa-regular fa-clock"></i> ' + esc(d);
          header.parentNode.insertBefore(p, header.nextSibling);
          return t.innerHTML;
        }
      } catch (_) {}
      return html;
    };
  }

  /* =====================================================================
     4. COMPRA EM 2+ LOJAS: AVISO (opcao ainda indisponivel)
     ===================================================================== */
  function avisoMultiLojas(lojaAntiga, lojaNova, aoAceitar) {
    var o = document.createElement('div'); o.className = 't5-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<div class="t5-box">' +
      '<div style="text-align:center;font-size:40px">🛒</div>' +
      '<h2 class="h2" style="text-align:center;margin:0">Comprar de mais de uma loja</h2>' +
      '<p class="small" style="text-align:center;margin:0">No momento, <b>esta opção não está disponível</b>: não é possível fechar a compra de 2 lojas ou mais no mesmo pedido.</p>' +
      '<div class="notice"><i class="fa-solid fa-circle-info"></i><div><b>Os pagamentos são feitos diretamente para cada loja.</b> Para comprar em <b>' + esc(lojaNova) + '</b>, termine ou esvazie o pedido atual da loja <b>' + esc(lojaAntiga) + '</b>.</div></div>' +
      '<button type="button" class="btn btn-primary btn-block" id="t5-ml-ok">Esvaziar sacola e pedir em ' + esc(lojaNova) + '</button>' +
      '<button type="button" class="btn btn-ghost btn-block" id="t5-ml-no">Manter minha sacola atual</button>' +
    '</div>';
    document.body.appendChild(o);
    o.querySelector('#t5-ml-no').onclick = function () { o.remove(); };
    o.querySelector('#t5-ml-ok').onclick = function () { o.remove(); aoAceitar(); };
  }

  var finalizarAdicaoBase = window.finalizarAdicao;
  window.finalizarAdicao = function (s, it, storeId, itemId, variacao, adicionais) {
    var cart = window.cart || [];
    if (cart.length && Number(cart[0].storeId) !== Number(storeId)) {
      avisoMultiLojas(cart[0].storeName, s.name, function () {
        window.cart = [];
        if (typeof updateCart === 'function') updateCart();
        finalizarAdicaoBase(s, it, storeId, itemId, variacao, adicionais);
      });
      return;
    }
    return finalizarAdicaoBase(s, it, storeId, itemId, variacao, adicionais);
  };

  /* =====================================================================
     5. BOTAO "MINHAS COMPRAS" (finalizadas, em aberto e canceladas)
     ===================================================================== */
  var t5FiltroCompras = 'abertos';
  function overlayCompras() {
    var o = document.createElement('div'); o.className = 't5-ov'; o.id = 't5-compras-ov';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<div class="t5-box" style="max-width:520px">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
        '<h2 class="h2" style="margin:0">Minhas compras</h2>' +
        '<button type="button" class="btn btn-ghost btn-xs" id="t5-comp-x">Fechar</button></div>' +
      '<div class="t5-filtros">' +
        '<button type="button" class="t5-filtro" data-f="abertos">Em aberto</button>' +
        '<button type="button" class="t5-filtro" data-f="finalizados">Finalizadas</button>' +
        '<button type="button" class="t5-filtro" data-f="cancelados">Canceladas</button>' +
      '</div>' +
      '<div id="t5-comp-lista"></div>' +
    '</div>';
    document.body.appendChild(o);
    o.querySelector('#t5-comp-x').onclick = function () { o.remove(); };
    o.addEventListener('click', function (e) { if (e.target === o) o.remove(); });
    return o;
  }
  window.t5TrocarFiltroCompras = function (f) {
    t5FiltroCompras = f;
    var ov = $('t5-compras-ov');
    if (!ov) return;
    Array.prototype.forEach.call(ov.querySelectorAll('.t5-filtro'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-f') === f);
    });
    pintarCompras();
  };
  window.t5VerCompras = async function (filtroInicial) {
    if (!window.USUARIO) { toast('Entre na sua conta para ver suas compras.'); if (typeof openAuth === 'function') openAuth('login'); return; }
    if (filtroInicial) t5FiltroCompras = filtroInicial;
    var antigo = $('t5-compras-ov'); if (antigo) antigo.remove();
    var ov = overlayCompras();
    window.t5TrocarFiltroCompras(t5FiltroCompras);
    try {
      var d = await tremApi.meusPedidos();
      window.__t5Pedidos = d.pedidos || [];
    } catch (e) {
      window.__t5Pedidos = [];
      var lb = ov.querySelector('#t5-comp-lista');
      if (lb) lb.innerHTML = '<p class="small muted">' + esc(e.message || 'Não consegui carregar suas compras.') + '</p>';
      return;
    }
    pintarCompras();
  };
  function pintarCompras() {
    var lb = document.querySelector('#t5-comp-lista');
    if (!lb) return;
    var tudo = window.__t5Pedidos || [];
    var lista = tudo.filter(function (p) {
      var st = p.status;
      if (t5FiltroCompras === 'finalizados') return st === 'Concluído';
      if (t5FiltroCompras === 'cancelados') return st === 'Cancelado';
      return st !== 'Concluído' && st !== 'Cancelado';
    });
    lb.innerHTML = lista.length
      ? lista.map(window.cartaoPedido).join('')
      : '<p class="small muted" style="text-align:center;padding:16px 0">Nenhuma compra ' + (t5FiltroCompras === 'finalizados' ? 'finalizada' : t5FiltroCompras === 'cancelados' ? 'cancelada' : 'em aberto') + ' por enquanto.</p>';
  }

  /* botao entra na tela de login e na tela "Sua conta" */
  var renderAuthAnterior = window.renderAuth;
  window.renderAuth = function () {
    renderAuthAnterior.apply(this, arguments);
    try {
      var ok = $('a-ok');
      var container = ok && ok.parentNode;
      var eLogin = ($('a-wa') && $('a-senha') && $('a-ok')) && !(window.authContaMode && window.USUARIO);
      var eConta = !!(window.authContaMode && window.USUARIO);
      if (!container || container.querySelector('#t5-btn-compras')) return;
      if (eLogin || eConta) {
        var b = document.createElement('button');
        b.type = 'button'; b.id = 't5-btn-compras';
        b.className = 'btn btn-soft btn-block';
        b.style.marginTop = '8px';
        b.innerHTML = '<i class="fa-solid fa-receipt"></i> Minhas compras (finalizadas, em aberto e canceladas)';
        b.onclick = function () { window.t5VerCompras('abertos'); };
        container.insertBefore(b, ok.nextSibling);
      }
    } catch (_) {}
  };

  /* no index, o "Meus pedidos" ganha os mesmos filtros rapidos no topo */
  var openOrdersBase = window.openOrders;
  window.openOrders = function () {
    var r = openOrdersBase ? openOrdersBase.apply(this, arguments) : null;
    Promise.resolve(r).then(function () {
      var body = $('orders-body');
      if (!body || $('t5-orders-chips')) return;
      var chips = document.createElement('div');
      chips.className = 't5-filtros'; chips.id = 't5-orders-chips';
      chips.innerHTML = '<button class="t5-filtro on" data-f="abertos" onclick="t5FiltrarPedidos(\'abertos\',this)">Em aberto</button>' +
        '<button class="t5-filtro" data-f="finalizados" onclick="t5FiltrarPedidos(\'finalizados\',this)">Finalizadas</button>' +
        '<button class="t5-filtro" data-f="cancelados" onclick="t5FiltrarPedidos(\'cancelados\',this)">Canceladas</button>' +
        '<button class="t5-filtro" data-f="todos" onclick="t5FiltrarPedidos(\'todos\',this)">Todas</button>';
      body.insertBefore(chips, body.firstChild);
    }).catch(function () {});
    return r;
  };
  window.t5FiltrarPedidos = function (f, btn) {
    var body = $('orders-body'); if (!body) return;
    Array.prototype.forEach.call(body.querySelectorAll('#t5-orders-chips .t5-filtro'), function (b) { b.classList.toggle('on', b === btn); });
    var cards = body.querySelectorAll('.card');
    var textoCard = function (c) { var t = c.querySelector('.tag'); return t ? String(t.textContent).trim() : ''; };
    cards.forEach(function (c) {
      if (c.id === 't5-orders-chips' || c.contains($('t5-orders-chips'))) return;
      if (c.closest && c.closest('#t5-orders-chips')) return;
      var st = textoCard(c);
      var mostrar = f === 'todos' ? true
        : f === 'finalizados' ? st === 'Concluído'
        : f === 'cancelados' ? st === 'Cancelado'
        : (st !== 'Concluído' && st !== 'Cancelado');
      c.style.display = mostrar ? '' : 'none';
    });
  };

})();
