/* ======================================================================
   trem-entregador-notify.js — Notificação de pedidos para entregadores
   - Faz polling de /api/pedidos-disponiveis a cada 15s
   - Também tenta WebSocket se o backend oferecer (/ws)
   - Mostra toast + badge flutuante com contagem
   - Quando clica, abre modal com os pedidos
   - Botão "Aceitar" chama /api/pedidos/:id/aceitar
   ====================================================================== */
(function () {
  'use strict';

  var API_URL = window.API_URL || (typeof API_URL !== 'undefined' ? API_URL : '');
  var TOKEN_KEY = 'tt:token';
  var POLL_MS = 15000;
  var t6Pedidos = [];
  var t6Vistos = {};
  var t6Ws = null;
  var t6Timer = null;

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; }
  }
  function authHeaders() {
    var tk = getToken();
    return tk ? { 'Authorization': 'Bearer ' + tk, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
  }
  function toast(m) {
    if (typeof window.toast === 'function') return window.toast(m);
    var t = document.createElement('div');
    t.textContent = m;
    t.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:#111;color:#fff;padding:10px 16px;border-radius:10px;z-index:99999;font-size:14px;box-shadow:0 6px 20px rgba(0,0,0,.3)';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3200);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ','); }

  /* =================== UI flutuante =================== */
  function garantirBadge() {
    var b = document.getElementById('t6-badge');
    if (b) return b;
    b = document.createElement('button');
    b.id = 't6-badge';
    b.type = 'button';
    b.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:9998;min-width:56px;height:56px;border-radius:50%;border:0;background:#00C853;color:#fff;font-size:22px;box-shadow:0 10px 30px rgba(0,200,83,.45);cursor:pointer;display:none;align-items:center;justify-content:center';
    b.innerHTML = '<i class="fa-solid fa-bell"></i><span id="t6-count" style="position:absolute;top:-6px;right:-6px;background:#FF2E63;color:#fff;font-size:12px;font-weight:800;border-radius:10px;padding:2px 6px;min-width:20px;text-align:center">0</span>';
    b.onclick = abrirModal;
    document.body.appendChild(b);
    return b;
  }
  function atualizarBadge(n) {
    var b = garantirBadge();
    var c = document.getElementById('t6-count');
    if (n > 0) {
      b.style.display = 'flex';
      if (c) c.textContent = String(n);
    } else {
      b.style.display = 'none';
    }
  }

  /* =================== Modal =================== */
  function abrirModal() {
    var old = document.getElementById('t6-modal');
    if (old) { old.remove(); return; }
    var o = document.createElement('div');
    o.id = 't6-modal';
    o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:16px';
    o.onclick = function (ev) { if (ev.target === o) o.remove(); };
    o.innerHTML = '<div style="background:#fff;border-radius:20px;padding:20px;width:100%;max-width:520px;max-height:88vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.4)">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">' +
        '<h2 style="margin:0;font-size:18px">Pedidos disponíveis</h2>' +
        '<button id="t6-x" style="border:0;background:#f3f3f3;border-radius:50%;width:36px;height:36px;font-size:16px;cursor:pointer">✕</button>' +
      '</div>' +
      '<div id="t6-lista"></div>' +
    '</div>';
    document.body.appendChild(o);
    o.querySelector('#t6-x').onclick = function () { o.remove(); };
    pintarLista();
  }
  function pintarLista() {
    var lb = document.getElementById('t6-lista');
    if (!lb) return;
    if (!t6Pedidos.length) {
      lb.innerHTML = '<p style="color:#777;text-align:center;padding:20px 0">Nenhum pedido disponível agora.</p>';
      return;
    }
    lb.innerHTML = t6Pedidos.map(function (p) {
      var id = Number(p.id) || 0;
      var loja = esc(p.loja_nome || p.loja || 'Loja');
      var bairro = esc(p.bairro_nome || p.bairro || '');
      var endereco = esc(p.endereco_entrega || p.endereco || '');
      var taxa = brl(Number(p.taxa_entrega_centavos || p.taxa_entrega || 0) / 100);
      var total = brl(Number(p.total_centavos || p.total || 0) / 100);
      var criado = p.criado_em ? new Date(p.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
      return '<div style="border:1px solid #eee;border-radius:14px;padding:14px;margin-bottom:10px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
          '<b style="font-size:15px">Pedido #' + id + '</b>' +
          '<span style="background:#E6F9EE;color:#00A844;font-size:11px;font-weight:700;padding:3px 8px;border-radius:99px">NOVO</span>' +
        '</div>' +
        '<div style="font-size:13px;color:#333;margin-bottom:4px"><b>Loja:</b> ' + loja + '</div>' +
        (bairro ? '<div style="font-size:13px;color:#333;margin-bottom:4px"><b>Bairro:</b> ' + bairro + '</div>' : '') +
        (endereco ? '<div style="font-size:13px;color:#333;margin-bottom:4px"><b>Endereço:</b> ' + endereco + '</div>' : '') +
        '<div style="font-size:13px;color:#333;margin-bottom:4px"><b>Taxa:</b> ' + taxa + ' · <b>Total:</b> ' + total + '</div>' +
        (criado ? '<div style="font-size:11px;color:#999;margin-bottom:8px">Recebido às ' + criado + '</div>' : '') +
        '<button onclick="window.t6Aceitar(' + id + ')" style="width:100%;background:#00C853;color:#fff;border:0;border-radius:10px;padding:12px;font-weight:700;cursor:pointer;font-size:14px">Aceitar pedido</button>' +
      '</div>';
    }).join('');
  }

  /* =================== Aceitar =================== */
  window.t6Aceitar = async function (id) {
    try {
      var r = await fetch(API_URL + '/api/pedidos/' + id + '/aceitar', {
        method: 'POST',
        headers: authHeaders()
      });
      if (!r.ok) throw new Error('Falha ao aceitar');
      toast('Pedido #' + id + ' aceito!');
      t6Pedidos = t6Pedidos.filter(function (p) { return Number(p.id) !== Number(id); });
      atualizarBadge(t6Pedidos.length);
      pintarLista();
      if (typeof window.t6RecarregarPainel === 'function') window.t6RecarregarPainel();
    } catch (e) {
      toast('Erro ao aceitar. Tente novamente.');
    }
  };

  /* =================== Polling =================== */
  async function buscarDisponiveis() {
    var tk = getToken();
    if (!tk) return; /* não logado, não faz nada */
    try {
      var r = await fetch(API_URL + '/api/pedidos-disponiveis?status=aguardando_entregador', {
        headers: authHeaders(),
        cache: 'no-store'
      });
      if (!r.ok) return;
      var d = await r.json();
      var lista = d.pedidos || d.data || (Array.isArray(d) ? d : []);
      if (!Array.isArray(lista)) return;

      var novos = [];
      lista.forEach(function (p) {
        var id = Number(p.id) || 0;
        if (!id) return;
        if (!t6Vistos[id]) {
          t6Vistos[id] = 1;
          novos.push(p);
        }
      });

      t6Pedidos = lista;
      atualizarBadge(lista.length);

      if (novos.length) {
        toast('🔔 ' + novos.length + ' novo(s) pedido(s) disponível(is)!');
        if (window.Notification && Notification.permission === 'granted') {
          try {
            new Notification('Trem de Tudo — Novo pedido', {
              body: novos.length + ' pedido(s) aguardando entregador',
              icon: '/apple-touch-icon.png'
            });
          } catch (_) {}
        }
        /* também toca um som simples se houver elemento de áudio */
        try {
          var a = new Audio('/notification.mp3'); a.volume = 0.5; a.play().catch(function () {});
        } catch (_) {}
      }

      /* Se o modal estiver aberto, atualiza */
      if (document.getElementById('t6-modal')) pintarLista();
    } catch (e) {
      /* silencioso */
    }
  }

  /* =================== WebSocket opcional =================== */
  function tentarWebSocket() {
    if (!window.WebSocket) return;
    var tk = getToken();
    if (!tk) return;
    try {
      var wsUrl = (API_URL || location.origin).replace(/^http/, 'ws') + '/ws/entregador?token=' + encodeURIComponent(tk);
      t6Ws = new WebSocket(wsUrl);
      t6Ws.onmessage = function (ev) {
        try {
          var d = JSON.parse(ev.data || '{}');
          if (d.tipo === 'pedido_disponivel' || d.type === 'order_available') {
            buscarDisponiveis();
            toast('🔔 Novo pedido disponível!');
          }
        } catch (_) {}
      };
      t6Ws.onclose = function () {
        t6Ws = null;
        setTimeout(tentarWebSocket, 30000);
      };
      t6Ws.onerror = function () { /* silencioso */ };
    } catch (_) {}
  }

  /* =================== Inicialização =================== */
  function iniciar() {
    if (!getToken()) {
      setTimeout(iniciar, 3000);
      return;
    }
    if (window.Notification && Notification.permission === 'default') {
      try { Notification.requestPermission(); } catch (_) {}
    }
    buscarDisponiveis();
    t6Timer = setInterval(buscarDisponiveis, POLL_MS);
    tentarWebSocket();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }

  window.t6Recarregar = buscarDisponiveis;
  window.t6VerModal = abrirModal;
})();