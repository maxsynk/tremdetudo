/* ======================================================================
   trem-ajustes-v5.js — 5 ajustes pedidos:
   1) Sino de mensagens: a mensagem expande DENTRO do sino, sem fechar.
      CORREÇÃO: ao fechar o sino (e ao reabrir), a mensagem expandida é
      recolhida (t5AbertaId = null).
      CORREÇÃO: ao fechar o sino, a mensagem expandida é recolhida
      (t5AbertaId = null), para que ao reabrir nenhuma esteja aberta.
   2) Botao "Copiar cupom" nos cupons dentro da loja.
   3) Data do dia em que o pedido foi feito, no cartao do pedido.
   4) Compra em 2+ lojas: aviso que o pagamento e feito direto para cada
@@ -11,7 +11,9 @@
      e canceladas.

   Como usar (index.html, antes de </body>):
       <script src="trem-ajustes.js"></script>
       <script src="trem-ajustes-v4.js"></script>
       <script src="trem-ajustes-v5.js"></script>
   O v5 precisa carregar DEPOIS do v4 e do trem-index-extras.js.
   ====================================================================== */
(function () {
  'use strict';
@@ -20,7 +22,7 @@
  function brl(n) { return typeof window.brl === 'function' ? window.brl(n) : 'R$ ' + Number(n || 0).toFixed(2).replace('.', ','); }
  function toast(m) { if (typeof window.toast === 'function') window.toast(m); }
  function midia(f) { if (!f) return ''; if (/^(https?:|data:|blob:)/i.test(f)) return f; return ((typeof API_URL !== 'undefined' ? API_URL : window.API_URL) || '') + f; }
  function logado() { return !!(window.USUARIO || (window.api && api.temToken && api.temToken())); }
  function logado() { return !!(window.api && api.temToken && api.temToken()); }

  var css = document.createElement('style');
  css.textContent =
@@ -51,7 +53,7 @@
    '.t5-box{width:100%;max-width:420px;max-height:92vh;overflow:auto;background:var(--bg,#fff);color:var(--ink,#111);border-radius:22px;padding:20px;display:flex;flex-direction:column;gap:10px;box-shadow:0 20px 60px rgba(0,0,0,.4);animation:t5Pop2 .3s cubic-bezier(.2,1.2,.4,1) both}' +
    /* 5. minhas compras */
    '.t5-filtros{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}' +
    '.t5-filtro{height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--line,#e5e5e5);font-size:13px;font-weight:700;background:var(--bg,#fff);color:var(--ink-2,#333);cursor:pointer}' +
    '.t5-filtro{height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--line,#e5e5e5);font-size:13px;font-weight:700;background:var(--bg,#fff);color:var(--ink-2,#333)}' +
    '.t5-filtro.on{background:var(--brand,#00C853);border-color:var(--brand,#00C853);color:#fff}' +
    '@keyframes t5Pop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}' +
    '@keyframes t5Fade{from{opacity:0}to{opacity:1}}' +
@@ -61,7 +63,7 @@

  /* =====================================================================
     1. SINO DE MENSAGENS — a mensagem abre DENTRO do sino, sem fechar.
     CORREÇÃO: ao fechar (e ao abrir), recolhe a mensagem expandida.
     CORREÇÃO: ao fechar o sino, recolhe a mensagem expandida.
     ===================================================================== */
  var K_LIDAS = 'tt:msgs-lidas';
  var lidas = (function () { try { return JSON.parse(localStorage.getItem(K_LIDAS) || '[]'); } catch (_) { return []; } })();
@@ -108,7 +110,7 @@
      '<div class="t5-sino-head"><b>Mensagens e avisos</b><button type="button" class="btn btn-ghost btn-xs" id="t5-sino-x">Fechar</button></div>' +
      '<div class="t5-sino-lista">' +
      (itens.length ? itens.map(function (n) {
        var id = Number(n.id) || 0, nova = lidas.indexOf(id) < 0, aberta = t5AbertaId !== null && String(id) === String(t5AbertaId), loja = Number(n.loja_id) || 0;
        var id = Number(n.id) || 0, nova = lidas.indexOf(id) < 0, aberta = String(id) === String(t5AbertaId), loja = Number(n.loja_id) || 0;
        var img = n.imagem ? midia(n.imagem) : '';
        return '<div class="t5-msg' + (nova ? ' nova' : '') + (aberta ? ' open' : '') + '" data-id="' + id + '" role="button" tabindex="0" aria-expanded="' + (aberta ? 'true' : 'false') + '">' +
          '<div class="t5-row">' +
@@ -131,7 +133,7 @@
        /* Clique na mensagem: expande/recolhe AQUI DENTRO. O sino NAO fecha. */
        var id = Number(b.getAttribute('data-id')) || 0;
        marcarLida(id);
        t5AbertaId = (t5AbertaId !== null && String(t5AbertaId) === String(id)) ? null : id;
        t5AbertaId = String(t5AbertaId) === String(id) ? null : id;
        desenharSino();
      });
      b.addEventListener('keydown', function (ev) {
@@ -140,26 +142,25 @@
    });
  }
  function abrirSino() {
    t5AbertaId = null;
    caixaSino(); t5Aberto = true; desenharSino(); posicionarSino();
    caixaSino().classList.remove('hidden');
    t5Msgs.slice(0, 7).forEach(function (n) { marcarLida(n.id); });
    var d = $('tt-messages-dot'); if (d) d.classList.add('hidden');
  }
  /* CORREÇÃO: ao fechar, recolhe a mensagem que estava expandida. */
  function fecharSino() {
    var c = $('t5-sino'); if (c) c.classList.add('hidden');
    t5Aberto = false;
    t5AbertaId = null;
    t5AbertaId = null;   /* <-- aqui: nenhuma mensagem fica aberta ao reabrir */
  }

  window.abrirMensagensApp = function () {
    if (t5Aberto) { fecharSino(); return; }
    t5Msgs = []; t5AbertaId = null;
    abrirSino();
    if (!logado() || !window.api || typeof api.ir !== 'function') { desenharSino(); return; }
    if (!logado()) { desenharSino(); return; }
    api.ir('/api/notificacoes').then(function (d) {
      t5Msgs = (d && d.notificacoes) || [];
      t5AbertaId = null;
      if (t5Aberto) desenharSino();
    }).catch(function () { if (t5Aberto) desenharSino(); });
  };
@@ -169,29 +170,26 @@
     2. BOTAO "COPIAR CUPOM" DENTRO DA LOJA
     ===================================================================== */
  function copiarTexto(txt, okMsg) {
    if (!txt) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast(okMsg); }, function () { toast('Código: ' + txt); });
      } else {
        toast('Código: ' + txt);
      }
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
      var cod = m ? m[1] : ((card.querySelector('b') || {}).textContent || '');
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
@@ -207,24 +205,21 @@
  var openStoreBase = window.openStore;
  window.openStore = function (id) {
    var r = openStoreBase ? openStoreBase.apply(this, arguments) : null;
    Promise.resolve(r).then(function () { setTimeout(injetarBotoesCopiar, 150); }).catch(function () {});
    Promise.resolve(r).then(function () { setTimeout(injetarBotoesCopiar, 120); }).catch(function () {});
    return r;
  };

  /* =====================================================================
     3. DATA DO PEDIDO NO CARTAO DO CLIENTE
     ===================================================================== */
  function dataPedido(o) {
    var t = String(o && (o.criado_em || o.data || o.created_at || '') || '');
    if (!t) {
      var hoje = new Date();
      return 'Feito em ' + String(hoje.getDate()).padStart(2, '0') + '/' + String(hoje.getMonth() + 1).padStart(2, '0') + '/' + hoje.getFullYear();
    }
    var t = String(o && (o.criado_em || o.data || '') || '');
    if (!t) return '';
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) {
      var p = t.slice(0, 10).split('-'), h = t.slice(11, 16);
      return 'Feito em ' + p[2] + '/' + p[1] + '/' + p[0] + (h ? ' às ' + h : '');
    }
    return 'Feito em ' + t;
    return t ? 'Feito em ' + t : '';
  }
  var cartaoBase = window.cartaoPedido;
  if (typeof cartaoBase === 'function') {
@@ -236,16 +231,16 @@
        var t = document.createElement('div'); t.innerHTML = html;
        var card = t.querySelector('.card');
        var header = card && card.querySelector(':scope > .row.between');
        if (header && !card.querySelector('.t5-data-pedido')) {
        if (header) {
          var p = document.createElement('div');
          p.className = 'xs muted t5-data-pedido';
          p.className = 'xs muted';
          p.style.marginTop = '6px';
          p.innerHTML = '<i class="fa-regular fa-clock"></i> ' + esc(d);
          header.parentNode.insertBefore(p, header.nextSibling);
          return t.innerHTML;
        }
      } catch (_) {}
      return html;
      return html.replace('</div>', '</div>', 1);
    };
  }

@@ -268,20 +263,18 @@
  }

  var finalizarAdicaoBase = window.finalizarAdicao;
  if (typeof finalizarAdicaoBase === 'function') {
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
  }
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
@@ -316,7 +309,7 @@
    pintarCompras();
  };
  window.t5VerCompras = async function (filtroInicial) {
    if (!logado()) { toast('Entre na sua conta para ver suas compras.'); if (typeof openAuth === 'function') openAuth('login'); return; }
    if (!window.USUARIO) { toast('Entre na sua conta para ver suas compras.'); if (typeof openAuth === 'function') openAuth('login'); return; }
    if (filtroInicial) t5FiltroCompras = filtroInicial;
    var antigo = $('t5-compras-ov'); if (antigo) antigo.remove();
    var ov = overlayCompras();
@@ -349,47 +342,43 @@

  /* botao entra na tela de login e na tela "Sua conta" */
  var renderAuthAnterior = window.renderAuth;
  if (typeof renderAuthAnterior === 'function') {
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
  }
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
  if (typeof openOrdersBase === 'function') {
    window.openOrders = function () {
      var r = openOrdersBase.apply(this, arguments);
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
  }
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
@@ -406,4 +395,5 @@
      c.style.display = mostrar ? '' : 'none';
    });
  };

})();
