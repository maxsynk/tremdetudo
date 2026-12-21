/* ======================================================================
   trem-ajustes.js — versão autossuficiente (não depende de v4/v5)
   Corrige:
     1) Sino de mensagens -> clique abre MODAL centralizado (fora do sino)
     2) Botão "Copiar cupom" dentro da loja (detecta "Usar no meu pedido")
     3) Data do pedido no cartão ("Feito em DD/MM/AAAA às HH:MM")
     4) Aviso ao tentar comprar em 2+ lojas
     5) Botão "Minhas compras" no login/conta (abertas/finalizadas/canceladas)
     6) BUG do cupom: total R$ 0,00 após aplicar cupom (NaN em cupomDesconto)
   Como usar:
     - No index.html, REMOVA <script src="trem-ajustes-v4.js"></script> (dá 404)
     - REMOVA também <script src="trem-ajustes-v5.js"></script> se existir
     - Adicione APENAS: <script src="trem-ajustes.js" defer></script>
   ====================================================================== */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(n) { return typeof window.brl === 'function' ? window.brl(n) : 'R$ ' + Number(n || 0).toFixed(2).replace('.', ','); }
  function toast(m) { if (typeof window.toast === 'function') window.toast(m); }
  function midia(f) { if (!f) return ''; if (/^(https?:|data:|blob:)/i.test(f)) return f; return ((typeof API_URL !== 'undefined' ? API_URL : window.API_URL) || '') + f; }
  function logado() { return !!(window.api && api.temToken && api.temToken()); }

  /* ===================== CSS ===================== */
  var css = document.createElement('style');
  css.textContent =
    '#t5-sino{position:fixed;z-index:11500;width:min(380px,calc(100vw - 16px));max-height:72vh;display:flex;flex-direction:column;background:var(--bg,#fff);border:1px solid var(--line,#e5e5e5);border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.28);overflow:hidden;animation:t5Pop .18s ease-out}' +
    '#t5-sino.hidden{display:none!important}' +
    '.t5-sino-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line,#e5e5e5)}' +
    '.t5-sino-lista{overflow:auto;padding:8px;display:flex;flex-direction:column;gap:6px}' +
    '.t5-msg{text-align:left;border:1px solid var(--line,#e5e5e5);border-radius:12px;padding:8px 10px;background:var(--surface,#f7f7f7);cursor:pointer;width:100%;font:inherit;color:inherit;display:block;box-sizing:border-box}' +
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
    '.t5-ov{position:fixed;inset:0;z-index:12500;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:18px;animation:t5Fade .2s both}' +
    '.t5-box{width:100%;max-width:420px;max-height:92vh;overflow:auto;background:var(--bg,#fff);color:var(--ink,#111);border-radius:22px;padding:20px;display:flex;flex-direction:column;gap:10px;box-shadow:0 20px 60px rgba(0,0,0,.4);animation:t5Pop2 .3s cubic-bezier(.2,1.2,.4,1) both}' +
    '.t5-box .msg-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}' +
    '.t5-box .msg-head b{font-size:16px;line-height:1.3;flex:1;min-width:0;word-break:break-word}' +
    '.t5-box .msg-meta{font-size:11.5px;color:var(--muted,#6E6E6E)}' +
    '.t5-box .msg-img{width:100%;max-height:300px;object-fit:contain;border-radius:14px;background:var(--surface-2,#eee);display:block}' +
    '.t5-box .msg-texto{margin:0;line-height:1.55;white-space:pre-wrap;font-size:14px;word-break:break-word}' +
    '.t5-filtros{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}' +
    '.t5-filtro{height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--line,#e5e5e5);font-size:13px;font-weight:700;background:var(--bg,#fff);color:var(--ink-2,#333)}' +
    '.t5-filtro.on{background:var(--brand,#00C853);border-color:var(--brand,#00C853);color:#fff}' +
    '@keyframes t5Pop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}' +
    '@keyframes t5Fade{from{opacity:0}to{opacity:1}}' +
    '@keyframes t5Pop2{from{opacity:0;transform:scale(.93) translateY(12px)}to{opacity:1;transform:none}}' +
    '@media(prefers-reduced-motion:reduce){#t5-sino,.t5-ov,.t5-box{animation:none}}';
  document.head.appendChild(css);

  /* =====================================================================
     1. SINO — clique na mensagem abre MODAL no centro da tela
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
      document.addEventListener('click', function (ev) {
        if (!t5Aberto) return;
        var b = $('t5-sino'), sino = $('tt-messages-btn');
        if (b && !b.contains(ev.target) && sino && !sino.contains(ev.target)) fecharSino();
      });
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
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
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
  function abrirModalMensagem(n) {
    if (!n) return;
    var antigo = $('t5-msg-modal'); if (antigo) antigo.remove();
    var loja = Number(n.loja_id) || 0;
    var img = n.imagem ? midia(n.imagem) : '';
    var o = document.createElement('div');
    o.className = 't5-ov'; o.id = 't5-msg-modal';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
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
    if (lojaBtn) lojaBtn.onclick = function () { fechar(); if (typeof window.openStore === 'function') window.openStore(loja); };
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
  function abrirMensagensApp() {
    if (t5Aberto) { fecharSino(); return; }
    t5Msgs = [];
    abrirSino();
    if (!logado()) { desenharSino(); return; }
    api.ir('/api/notificacoes').then(function (d) {
      t5Msgs = (d && d.notificacoes) || [];
      if (t5Aberto) desenharSino();
    }).catch(function () {
      /* fallback local/protótipo quando worker offline */
      try {
        if (typeof local !== 'undefined' && typeof local.notificacoes === 'function') {
          Promise.resolve(local.notificacoes()).then(function (r) {
            t5Msgs = (r && r.notificacoes) || [];
            if (t5Aberto) desenharSino();
          });
          return;
        }
      } catch (_) {}
      if (t5Aberto) desenharSino();
    });
  }
  window.abrirMensagensApp = abrirMensagensApp;
  window.closeMessagesApp = fecharSino;
  /* Captura clique no sino mesmo se onclick inline apontar para função antiga */
  document.addEventListener('click', function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('#tt-messages-btn') : null;
    if (!btn) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    abrirMensagensApp();
  }, true);

  /* =====================================================================
     2. BOTÃO "COPIAR CUPOM" DENTRO DA LOJA
     ===================================================================== */
  function copiarTexto(txt, okMsg) {
    txt = String(txt || '');
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy');
        ta.remove();
        toast(okMsg || ('Cupom ' + txt + ' copiado.'));
      } catch (_) { toast('Código: ' + txt); }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast(okMsg || ('Cupom ' + txt + ' copiado.')); }, fallback);
      } else fallback();
    } catch (_) { fallback(); }
  }
  function extrairCodigoCupom(btn, container) {
    var onclick = String(btn.getAttribute('onclick') || '');
    var m = onclick.match(/(?:usarCupom\w*|aplicarCupom\w*|copiarCupom\w*)\s*\(\s*['"]([^'"]+)['"]/i);
    if (m) return String(m[1]).trim();
    var attr = btn.getAttribute('data-cod') || btn.getAttribute('data-codigo') || btn.getAttribute('data-coupon') || btn.getAttribute('data-cupom');
    if (attr) return String(attr).trim();
    if (container) {
      var cel = container.querySelector('[data-cod], [data-codigo], .cupom-codigo, .bold, b, strong');
      if (cel) {
        var t = String(cel.getAttribute('data-cod') || cel.textContent || '').trim();
        var mm = t.match(/\b[A-Z0-9][A-Z0-9_-]{2,20}\b/g);
        if (mm && mm.length) {
          for (var i = 0; i < mm.length; i++) if (/\d/.test(mm[i])) return mm[i];
          return mm[0];
        }
      }
      var txt = String(container.textContent || '');
      var m2 = txt.match(/\b[A-Z]{2,}[0-9]{1,}[A-Z0-9]*\b/);
      if (m2) return m2[0];
    }
    return '';
  }
  function injetarBotoesCopiar() {
    var body = $('s-body') || document;
    var candidatos = body.querySelectorAll('button, .btn');
    Array.prototype.forEach.call(candidatos, function (btn) {
      if (btn.classList.contains('t5-copiar')) return;
      var txt = String(btn.textContent || '').trim();
      var onclick = String(btn.getAttribute('onclick') || '');
      var isUsar = /usar\s+no\s+meu\s+pedido|usar\s+cupom|aplicar\s+cupom|usar\s+no\s+pedido/i.test(txt) ||
                   /usarCupom|aplicarCupom/i.test(onclick);
      if (!isUsar) return;
      var container = btn.closest('article, .card, .ttv4-cupom, [class*="cupom"], [class*="coupon"]') || btn.parentElement;
      if (!container) return;
      if (container.querySelector('.t5-copiar')) return;
      var cod = extrairCodigoCupom(btn, container);
      if (!cod) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-soft btn-xs t5-copiar';
      b.style.marginTop = '6px';
      b.innerHTML = '<i class="fa-regular fa-copy"></i> Copiar cupom ' + esc(cod);
      b.onclick = function (ev) {
        ev.stopPropagation(); ev.preventDefault();
        copiarTexto(cod, 'Cupom ' + cod + ' copiado. Use no checkout.');
      };
      btn.insertAdjacentElement('afterend', b);
    });
    /* cupons globais da aba Cupons também */
    var lista = $('cupons-lista');
    if (lista) {
      Array.prototype.forEach.call(lista.querySelectorAll('article.card, .card'), function (card) {
        if (card.querySelector('.t5-copiar')) return;
        var btns = card.querySelectorAll('button');
        var alvo = null;
        Array.prototype.forEach.call(btns, function (b) {
          if (/copiar/i.test(String(b.textContent || ''))) alvo = b;
        });
        if (alvo) return; /* já tem copiar */
        var cod = extrairCodigoCupom(card, card);
        if (!cod) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-soft btn-xs t5-copiar';
        b.innerHTML = '<i class="fa-regular fa-copy"></i> Copiar cupom';
        b.onclick = function (ev) { ev.stopPropagation(); copiarTexto(cod, 'Cupom ' + cod + ' copiado.'); };
        card.appendChild(b);
      });
    }
  }
  /* Observa #s-body para pegar cupons renderizados async */
  var obsSBody = null;
  function observarSBody() {
    var sb = $('s-body');
    if (!sb || obsSBody) return;
    obsSBody = new MutationObserver(function () { injetarBotoesCopiar(); });
    obsSBody.observe(sb, { childList: true, subtree: true });
    injetarBotoesCopiar();
  }

  /* =====================================================================
     3. DATA DO PEDIDO NO CARTÃO
     ===================================================================== */
  function dataPedido(o) {
    if (!o) return '';
    var t = String(o.criado_em || o.data || o.criadoEm || o.data_criacao || o.created_at || o.data_pedido || '');
    if (!t) return '';
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) {
      var p = t.slice(0, 10).split('-'), h = t.slice(11, 16);
      return 'Feito em ' + p[2] + '/' + p[1] + '/' + p[0] + (h ? ' às ' + h : '');
    }
    return 'Feito em ' + t;
  }
  function inserirDataNoHtml(html, dataTxt) {
    if (!html || !dataTxt || html.indexOf('t5-data-pedido') >= 0) return html;
    try {
      var tmp = document.createElement('div');
      tmp.innerHTML = html;
      var card = tmp.querySelector('.card') || tmp.firstElementChild;
      if (!card) return html;
      var header = card.querySelector(':scope > .row.between');
      var div = document.createElement('div');
      div.className = 'xs muted t5-data-pedido';
      div.style.marginTop = '4px';
      div.style.marginBottom = '4px';
      div.innerHTML = '<i class="fa-regular fa-clock"></i> ' + esc(dataTxt);
      if (header && header.parentNode) header.parentNode.insertBefore(div, header.nextSibling);
      else card.insertBefore(div, card.firstChild);
      return tmp.innerHTML;
    } catch (_) { return html; }
  }

  /* =====================================================================
     4. AVISO MULTI-LOJAS
     ===================================================================== */
  function avisoMultiLojas(lojaAntiga, lojaNova, aoAceitar) {
    var antigo = $('t5-ml-ov'); if (antigo) antigo.remove();
    var o = document.createElement('div');
    o.className = 't5-ov'; o.id = 't5-ml-ov';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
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
  var t5MultiLojaLigado = false;
  function extrairStoreIdArgs(args) {
    if (!args || !args.length) return 0;
    if (args.length >= 3 && args[2] != null && !isNaN(Number(args[2])) && typeof args[2] !== 'object') return Number(args[2]);
    if (args[0] && typeof args[0] === 'object') {
      if (args[0].id != null) return Number(args[0].id);
      if (args[0].storeId != null) return Number(args[0].storeId);
    }
    if (args[1] && typeof args[1] === 'object' && args[1].storeId != null) return Number(args[1].storeId);
    if (args[2] && typeof args[2] === 'object' && args[2].id != null) return Number(args[2].id);
    return 0;
  }
  function extrairStoreNomeArgs(args) {
    if (args[0] && typeof args[0] === 'object') {
      if (args[0].name) return String(args[0].name);
      if (args[0].nome) return String(args[0].nome);
    }
    if (args[1] && typeof args[1] === 'object') {
      if (args[1].storeName) return String(args[1].storeName);
      if (args[1].loja_nome) return String(args[1].loja_nome);
    }
    return 'outra loja';
  }
  function ligarMultiLoja() {
    var nomes = ['finalizarAdicao', 'adicionarAoCarrinho', 'addToCart', 'adicionarItem', 'confirmarAdicao', 'adicionarProduto', 'colocarNaSacola'];
    nomes.forEach(function (nome) {
      var orig = window[nome];
      if (typeof orig !== 'function' || orig.__t5Multi) return;
      var wrapper = function () {
        var args = arguments;
        var storeId = extrairStoreIdArgs(args);
        var cart = window.cart || [];
        if (!wrapper.__t5Limpando && cart.length > 0 && storeId > 0) {
          var atualId = Number(cart[0].storeId != null ? cart[0].storeId : (cart[0].loja_id != null ? cart[0].loja_id : 0));
          if (atualId > 0 && atualId !== storeId) {
            var antiga = cart[0].storeName || cart[0].loja_nome || 'loja atual';
            var nova = extrairStoreNomeArgs(args);
            avisoMultiLojas(antiga, nova, function () {
              window.cart = [];
              if (typeof window.updateCart === 'function') { try { window.updateCart(); } catch (_) {} }
              wrapper.__t5Limpando = true;
              try { orig.apply(this, args); } finally { wrapper.__t5Limpando = false; }
            });
            return;
          }
        }
        return orig.apply(this, args);
      };
      wrapper.__t5Multi = true;
      try { window[nome] = wrapper; } catch (_) {}
    });
  }

  /* =====================================================================
     5. MINHAS COMPRAS (LOGIN / CONTA)
     ===================================================================== */
  var t5FiltroCompras = 'abertos';
  function overlayCompras() {
    var antigo = $('t5-compras-ov'); if (antigo) antigo.remove();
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
      '<div id="t5-comp-lista"><p class="small muted">Carregando compras…</p></div>' +
    '</div>';
    document.body.appendChild(o);
    o.querySelector('#t5-comp-x').onclick = function () { o.remove(); };
    o.addEventListener('click', function (e) { if (e.target === o) o.remove(); });
    return o;
  }
  function ehCancelado(st) { return /cancel|recus/i.test(String(st || '')); }
  function ehFinalizado(st) { return /conclu|finaliz|entregue/i.test(String(st || '')) && !ehCancelado(st); }
  window.t5TrocarFiltroCompras = function (f) {
    t5FiltroCompras = f;
    var ov = $('t5-compras-ov'); if (!ov) return;
    Array.prototype.forEach.call(ov.querySelectorAll('.t5-filtro'), function (b) { b.classList.toggle('on', b.getAttribute('data-f') === f); });
    pintarCompras();
  };
  async function carregarMeusPedidosParaModal() {
    try {
      if (window.MODO_API && typeof tremApi !== 'undefined' && tremApi.meusPedidos) {
        var d = await tremApi.meusPedidos();
        return (d && d.pedidos) || [];
      }
    } catch (_) {}
    try {
      if (typeof api !== 'undefined' && api.ir) {
        var d2 = await api.ir('/api/pedidos');
        if (d2 && (d2.pedidos || d2.orders)) return d2.pedidos || d2.orders;
      }
    } catch (_) {}
    try {
      if (typeof local !== 'undefined') {
        if (typeof local.meusPedidos === 'function') {
          var r = await local.meusPedidos(); return (r && r.pedidos) || r || [];
        }
        if (typeof local.pedidos === 'function') {
          var r2 = await local.pedidos(); return (r2 && r2.pedidos) || r2 || [];
        }
      }
    } catch (_) {}
    try {
      var raw = localStorage.getItem('tt:pedidos') || localStorage.getItem('tt:meus-pedidos');
      if (raw) { var arr = JSON.parse(raw); return Array.isArray(arr) ? arr : (arr.pedidos || []); }
    } catch (_) {}
    return [];
  }
  window.t5VerCompras = async function (filtroInicial) {
    if (!window.USUARIO) {
      toast('Entre na sua conta para ver suas compras.');
      if (typeof openAuth === 'function') openAuth('login');
      return;
    }
    if (filtroInicial) t5FiltroCompras = filtroInicial;
    var ov = overlayCompras();
    window.t5TrocarFiltroCompras(t5FiltroCompras);
    var lista = await carregarMeusPedidosParaModal();
    window.__t5Pedidos = lista || [];
    pintarCompras();
  };
  function pintarCompras() {
    var lb = document.querySelector('#t5-comp-lista'); if (!lb) return;
    var tudo = window.__t5Pedidos || [];
    var lista = tudo.filter(function (p) {
      var st = p.status || p.situacao || '';
      if (t5FiltroCompras === 'finalizados') return ehFinalizado(st);
      if (t5FiltroCompras === 'cancelados') return ehCancelado(st);
      return !ehFinalizado(st) && !ehCancelado(st);
    });
    lb.innerHTML = lista.length
      ? lista.map(function (p) {
          var html = typeof window.cartaoPedido === 'function' ? window.cartaoPedido(p) : '';
          return html || ('<div class="card"><b>Pedido #' + esc(p.id || '') + '</b></div>');
        }).join('')
      : '<p class="small muted" style="text-align:center;padding:16px 0">Nenhuma compra ' +
        (t5FiltroCompras === 'finalizados' ? 'finalizada' : t5FiltroCompras === 'cancelados' ? 'cancelada' : 'em aberto') +
        ' por enquanto.</p>';
  }
  function injetarBotaoComprasAuth() {
    var body = $('auth-body'); if (!body) return;
    var ok = $('a-ok');
    if (!ok) return; /* só aparece na tela de login/cadastro */
    if (body.querySelector('#t5-btn-compras')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 't5-btn-compras';
    b.className = 'btn btn-soft btn-block';
    b.style.marginTop = '8px';
    b.innerHTML = '<i class="fa-solid fa-receipt"></i> Minhas compras (finalizadas, em aberto e canceladas)';
    b.onclick = function () { window.t5VerCompras('abertos'); };
    ok.insertAdjacentElement('afterend', b);
  }
  var obsAuth = null;
  function observarAuthBody() {
    var body = $('auth-body');
    if (!body || obsAuth) return;
    obsAuth = new MutationObserver(function () { injetarBotaoComprasAuth(); });
    obsAuth.observe(body, { childList: true, subtree: true });
    injetarBotaoComprasAuth();
  }

  /* =====================================================================
     6. BUG DO CUPOM: total R$ 0,00 após aplicar cupom
     ===================================================================== */
  var t5InUpdateCart = false;
  var t5CuponsCache = [];
  function registrarCupons(lista) {
    if (!Array.isArray(lista)) return;
    lista.forEach(function (c) {
      if (!c) return;
      var cod = String(c.codigo || c.code || '').trim().toUpperCase();
      if (!cod) return;
      var idx = -1;
      for (var i = 0; i < t5CuponsCache.length; i++) {
        if (String(t5CuponsCache[i].codigo || t5CuponsCache[i].code || '').trim().toUpperCase() === cod) { idx = i; break; }
      }
      if (idx >= 0) t5CuponsCache[idx] = c; else t5CuponsCache.push(c);
    });
  }
  function calcSubtotal() {
    var c = window.cart || [], total = 0;
    for (var i = 0; i < c.length; i++) {
      var it = c[i];
      if (!it) continue;
      if (Array.isArray(it.items)) {
        for (var j = 0; j < it.items.length; j++) {
          var s = it.items[j];
          var qty = Number(s.qty != null ? s.qty : (s.quantidade != null ? s.quantidade : 1)) || 1;
          var pr = Number(s.price != null ? s.price : (s.unitPrice != null ? s.unitPrice : (s.valor != null ? s.valor : 0))) || 0;
          total += pr * qty;
        }
      } else {
        var q = Number(it.qty != null ? it.qty : (it.quantidade != null ? it.quantidade : (it.quant != null ? it.quant : 1))) || 1;
        var p = Number(it.price != null ? it.price : (it.unitPrice != null ? it.unitPrice : (it.valor != null ? it.valor : (it.preco != null ? it.preco : 0)))) || 0;
        total += p * q;
      }
    }
    return total;
  }
  function acharCupom(codigo) {
    var c = String(codigo || '').trim().toUpperCase();
    if (!c) return null;
    var fontes = [];
    if (window.CUPONS_PUBLICOS) fontes.push(window.CUPONS_PUBLICOS);
    if (t5CuponsCache.length) fontes.push(t5CuponsCache);
    if (window.active && (active.cupons || active.coupons)) fontes.push(active.cupons || active.coupons);
    if (typeof local !== 'undefined' && local.cupons) fontes.push(local.cupons);
    for (var f = 0; f < fontes.length; f++) {
      var arr = fontes[f];
      if (!Array.isArray(arr)) continue;
      for (var i = 0; i < arr.length; i++) {
        var x = arr[i];
        if (String(x.codigo || x.code || '').trim().toUpperCase() === c) return x;
      }
    }
    /* heurística de emergência para cupons percentuais óbvios tipo MAX10 / 10% */
    var m = c.match(/(\d{1,2})\s*$/);
    if (m) return { codigo: c, tipo: 'percentual', valor: Number(m[1]) };
    if (/MAX/i.test(c)) return { codigo: c, tipo: 'percentual', valor: 10 };
    return null;
  }
  function calcularDesconto(cupom, subtotal) {
    if (!cupom || subtotal <= 0) return 0;
    var raw = cupom.valor != null ? cupom.valor : (cupom.desconto != null ? cupom.desconto : cupom.value);
    var tipo = String(cupom.tipo || cupom.type || '').toLowerCase();
    var num = 0;
    if (typeof raw === 'number') num = raw;
    else {
      var s = String(raw == null ? '' : raw).replace(/[^\d,.-]/g, '').replace(',', '.');
      num = parseFloat(s);
    }
    if (!isFinite(num) || num <= 0) return 0;
    var isPercent = tipo.indexOf('percent') >= 0 || tipo.indexOf('%') >= 0 || String(raw).indexOf('%') >= 0;
    var desc = 0;
    if (isPercent) {
      if (num > 100) num = num / 100; /* ex: 1000 basis points -> 10% */
      desc = subtotal * (num / 100);
    } else {
      desc = num / 100; /* fixo em centavos */
    }
    if (!isFinite(desc) || desc < 0) desc = 0;
    if (desc > subtotal) desc = subtotal;
    return desc;
  }
  function sanitizarCupom() {
    var sub = calcSubtotal();
    var cod = String(window.cupomAplicado || '').trim().toUpperCase();
    if (!cod) {
      if (!isFinite(Number(window.cupomDesconto)) || Number(window.cupomDesconto) < 0) window.cupomDesconto = 0;
      return;
    }
    var cup = acharCupom(cod);
    if (cup) {
      window.cupomDesconto = calcularDesconto(cup, sub);
    } else {
      var d = Number(window.cupomDesconto);
      if (!isFinite(d) || d < 0) window.cupomDesconto = 0;
      else if (sub > 0 && d > sub) window.cupomDesconto = sub;
    }
  }
  function corrigirTotalSeZero() {
    var sub = calcSubtotal();
    if (sub <= 0) return;
    var desc = Number(window.cupomDesconto) || 0;
    if (!isFinite(desc)) { desc = 0; window.cupomDesconto = 0; }
    var cartSum = $('cart-sum');
    if (cartSum && /R\$\s*0,00/.test(cartSum.textContent || '') && desc < sub) {
      /* deixa o updateCart refazer se ainda estiver zerado */
      var body = $('cart-body');
      if (body && window.__t5OrigUpdateCart && !t5InUpdateCart) {
        t5InUpdateCart = true;
        try { window.__t5OrigUpdateCart(); } finally { t5InUpdateCart = false; }
      }
    }
  }
  function ligarCupom() {
    /* captura cupons do app para consulta local */
    var setCuponsOrig = window.setCupons;
    if (typeof setCuponsOrig === 'function' && !setCuponsOrig.__t5Cup) {
      var wrapSet = function (items) {
        try { registrarCupons(items); } catch (_) {}
        return setCuponsOrig.apply(this, arguments);
      };
      wrapSet.__t5Cup = true;
      window.setCupons = wrapSet;
    }
    if (Array.isArray(window.CUPONS_PUBLICOS)) registrarCupons(window.CUPONS_PUBLICOS);

    /* wrap updateCart */
    if (typeof window.updateCart === 'function' && !window.updateCart.__t5Cart) {
      var origUpdate = window.updateCart;
      window.__t5OrigUpdateCart = origUpdate;
      var wrappedUpdate = function () {
        if (t5InUpdateCart) return origUpdate.apply(this, arguments);
        t5InUpdateCart = true;
        try {
          sanitizarCupom();
          var r = origUpdate.apply(this, arguments);
          corrigirTotalSeZero();
          return r;
        } finally {
          t5InUpdateCart = false;
        }
      };
      wrappedUpdate.__t5Cart = true;
      window.updateCart = wrappedUpdate;
    }

    /* wrap aplicarCupomCheckout */
    if (typeof window.aplicarCupomCheckout === 'function' && !window.aplicarCupomCheckout.__t5Cup) {
      var origAplicar = window.aplicarCupomCheckout;
      var wrappedAplicar = function () {
        var inp = $('ck-cupom');
        if (inp && inp.value) window.codigoCupom = String(inp.value).trim().toUpperCase();
        var r = origAplicar.apply(this, arguments);
        function posFix() {
          var cod = String(window.cupomAplicado || (inp && inp.value) || window.codigoCupom || '').trim().toUpperCase();
          if (cod) {
            var cup = acharCupom(cod);
            if (cup) {
              window.cupomAplicado = cod;
              sanitizarCupom();
              if (window.__t5OrigUpdateCart && !t5InUpdateCart) {
                t5InUpdateCart = true;
                try { window.__t5OrigUpdateCart(); } finally { t5InUpdateCart = false; }
              }
            }
          }
        }
        posFix();
        setTimeout(posFix, 50);
        setTimeout(posFix, 250);
        setTimeout(posFix, 600);
        return r;
      };
      wrappedAplicar.__t5Cup = true;
      window.aplicarCupomCheckout = wrappedAplicar;
    }
  }

  /* =====================================================================
     WRAPPERS CENTRAIS (auto-reaplicados)
     ===================================================================== */
  function ligarOpenStore() {
    if (typeof window.openStore === 'function' && !window.openStore.__t5Open) {
      var orig = window.openStore;
      var wrap = function () {
        var r = orig.apply(this, arguments);
        Promise.resolve(r).then(function () {
          setTimeout(function () { observarSBody(); injetarBotoesCopiar(); }, 120);
          setTimeout(injetarBotoesCopiar, 400);
          setTimeout(injetarBotoesCopiar, 900);
        }).catch(function () {});
        return r;
      };
      wrap.__t5Open = true;
      window.openStore = wrap;
    }
  }
  function ligarCartaoPedido() {
    if (typeof window.cartaoPedido === 'function' && !window.cartaoPedido.__t5Data) {
      var orig = window.cartaoPedido;
      var wrap = function (o) {
        var html = orig.apply(this, arguments);
        var d = dataPedido(o);
        if (!d) return html;
        return inserirDataNoHtml(html, d);
      };
      wrap.__t5Data = true;
      window.cartaoPedido = wrap;
    }
  }
  function ligarRenderAuth() {
    if (typeof window.renderAuth === 'function' && !window.renderAuth.__t5Auth) {
      var orig = window.renderAuth;
      var wrap = function () {
        var r = orig.apply(this, arguments);
        setTimeout(function () { observarAuthBody(); injetarBotaoComprasAuth(); }, 30);
        return r;
      };
      wrap.__t5Auth = true;
      window.renderAuth = wrap;
    }
  }
  function ligarOpenOrders() {
    if (typeof window.openOrders === 'function' && !window.openOrders.__t5Ord) {
      var orig = window.openOrders;
      var wrap = function () {
        var r = orig.apply(this, arguments);
        Promise.resolve(r).then(function () {
          setTimeout(function () {
            var body = $('orders-body');
            if (!body || $('t5-orders-chips')) return;
            var chips = document.createElement('div');
            chips.className = 't5-filtros'; chips.id = 't5-orders-chips';
            chips.innerHTML =
              '<button class="t5-filtro on" data-f="abertos" onclick="t5FiltrarPedidos(\'abertos\',this)">Em aberto</button>' +
              '<button class="t5-filtro" data-f="finalizados" onclick="t5FiltrarPedidos(\'finalizados\',this)">Finalizadas</button>' +
              '<button class="t5-filtro" data-f="cancelados" onclick="t5FiltrarPedidos(\'cancelados\',this)">Canceladas</button>' +
              '<button class="t5-filtro" data-f="todos" onclick="t5FiltrarPedidos(\'todos\',this)">Todas</button>';
            body.insertBefore(chips, body.firstChild);
          }, 120);
        }).catch(function () {});
        return r;
      };
      wrap.__t5Ord = true;
      window.openOrders = wrap;
    }
  }
  window.t5FiltrarPedidos = function (f, btn) {
    var body = $('orders-body'); if (!body) return;
    Array.prototype.forEach.call(body.querySelectorAll('#t5-orders-chips .t5-filtro'), function (b) { b.classList.toggle('on', b === btn); });
    var cards = body.querySelectorAll('.card');
    cards.forEach(function (c) {
      if (c.id === 't5-orders-chips') return;
      if (c.closest && c.closest('#t5-orders-chips')) return;
      var tag = c.querySelector('.tag');
      var st = tag ? String(tag.textContent).trim() : '';
      var mostrar = f === 'todos' ? true
        : f === 'finalizados' ? ehFinalizado(st)
        : f === 'cancelados' ? ehCancelado(st)
        : (!ehFinalizado(st) && !ehCancelado(st));
      c.style.display = mostrar ? '' : 'none';
    });
  };

  function wrapAll() {
    ligarOpenStore();
    ligarCartaoPedido();
    ligarMultiLoja();
    ligarRenderAuth();
    ligarOpenOrders();
    ligarCupom();
    window.abrirMensagensApp = abrirMensagensApp;
  }

  /* Executa agora, no DOMContentLoaded, no load e re-checa nos primeiros segundos */
  wrapAll();
  document.addEventListener('DOMContentLoaded', function () {
    wrapAll();
    observarSBody();
    observarAuthBody();
  });
  window.addEventListener('load', function () {
    wrapAll();
    observarSBody();
    observarAuthBody();
  });
  var t5Ticks = 0;
  var t5Timer = setInterval(function () {
    wrapAll();
    t5Ticks++;
    if (t5Ticks > 25) clearInterval(t5Timer);
  }, 300);

})();
