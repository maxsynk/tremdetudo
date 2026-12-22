/* ======================================================================
   trem-ajustes.js — versão autossuficiente (não depende de v4/v5)
   Correções:
     1) Sino: clique na mensagem abre MODAL centralizado (fora do sino)
     2) Botão "Copiar cupom" dentro da loja
     3) Data do pedido no cartão ("Feito em DD/MM/AAAA às HH:MM")
     4) Aviso ao tentar comprar em 2+ lojas
     5) "Minhas compras" (finalizadas/em aberto/canceladas) APÓS login:
        - dentro de "Sua conta" (#auth-body quando authContaMode && USUARIO)
        - na aba "Pedidos" (#orders-body) quando logado
        - NUNCA no formulário de login antes de entrar
     6) Cupom: percentual E reais (centavos -> reais), sem loop/observer:
        - recalcula cupomDesconto em reais antes/depois de updateCart e
          aplicarCupomCheckout
        - atualiza linhas Subtotal / Desconto / Total e botão de pagar
     7) Rodapé "Tem um comércio? [Cadastrar]" -> mesma função do link
        "Falar com o gestor" (abrirSolicitarAcesso)
   Como usar no index.html:
     - REMOVA <script src="trem-ajustes-v4.js"> (estava dando 404)
     - REMOVA <script src="trem-ajustes-v5.js"> se existir
     - ADICIONE: <script src="trem-ajustes.js" defer></script>
   ====================================================================== */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(n) { return typeof window.brl === 'function' ? window.brl(n) : 'R$ ' + Number(n || 0).toFixed(2).replace('.', ','); }
  function toast(m) { if (typeof window.toast === 'function') window.toast(m); }
  function midia(f) { if (!f) return ''; if (/^(https?:|data:|blob:)/i.test(f)) return f; return ((typeof API_URL !== 'undefined' ? API_URL : window.API_URL) || '') + f; }
  function logado() { return !!(window.api && api.temToken && api.temToken()); }
  function norm(s) {
    s = String(s == null ? '' : s).toLowerCase();
    return s.normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s;
  }
  function parseNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v == null ? '' : v).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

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
     1. SINO — clique na mensagem abre MODAL centralizado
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
      var cel = container.querySelector('[data-cod], [data-codigo], .cupom-codigo, b, strong');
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
    var lista = $('cupons-lista');
    if (lista) {
      Array.prototype.forEach.call(lista.querySelectorAll('article.card, .card'), function (card) {
        if (card.querySelector('.t5-copiar')) return;
        var btns = card.querySelectorAll('button');
        var alvo = null;
        Array.prototype.forEach.call(btns, function (b) { if (/copiar/i.test(String(b.textContent || ''))) alvo = b; });
        if (alvo) return;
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
    try { coletarCuponsDoDom(); } catch (_) {}
  }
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
     5. MINHAS COMPRAS (APÓS LOGIN — em "Sua conta" e em "Pedidos")
     ===================================================================== */
  var t5FiltroCompras = 'abertos';
  var t5FiltroPedidos = 'todos';

  function ehCancelado(st) { return /cancel|recus/i.test(String(st || '')); }
  function ehFinalizado(st) { return /conclu|finaliz|entregue/i.test(String(st || '')) && !ehCancelado(st); }
  function statusDoCard(c) {
    if (!c) return '';
    var tags = c.querySelectorAll('.tag, .badge, [class*="status"], [class*="tag"]');
    for (var i = 0; i < tags.length; i++) {
      var t = String(tags[i].textContent || '').trim();
      if (/conclu|cancel|finaliz|entreg|abert|prepar|saiu|pedido|pendente/i.test(t)) return t;
    }
    var txt = String(c.textContent || '');
    var m = txt.match(/\b(Concluído|Concluido|Cancelado|Finalizado|Entregue|Em aberto|Em preparo|Saiu para entrega|Pendente)\b/i);
    return m ? m[1] : '';
  }

  function normalizeResp(r) {
    if (!r) return [];
    if (Array.isArray(r)) return r;
    if (Array.isArray(r.pedidos)) return r.pedidos;
    if (Array.isArray(r.orders)) return r.orders;
    if (Array.isArray(r.data)) return r.data;
    return [];
  }
  async function carregarMeusPedidos() {
    var lista = [];
    /* 1) array global MEUS_PEDIDOS (do index.html) */
    try {
      if (Array.isArray(window.MEUS_PEDIDOS) && window.MEUS_PEDIDOS.length) lista = window.MEUS_PEDIDOS.slice();
    } catch (_) {}
    /* 2) tremApi.meusPedidos */
    if (!lista.length && window.tremApi && typeof window.tremApi.meusPedidos === 'function') {
      try { var r = await window.tremApi.meusPedidos(); var arr = normalizeResp(r); if (arr.length) lista = arr; } catch (_) {}
    }
    /* 3) api.ir */
    if (!lista.length && window.api && typeof window.api.ir === 'function') {
      var eps = ['/api/pedidos/meus', '/api/meus-pedidos', '/api/pedidos?meus=1', '/api/pedidos'];
      for (var i = 0; i < eps.length && !lista.length; i++) {
        try {
          var r2 = await window.api.ir(eps[i]);
          var arr2 = normalizeResp(r2);
          if (arr2.length) lista = arr2;
        } catch (_) {}
      }
    }
    /* 4) local (protótipo offline) */
    if (!lista.length && typeof local !== 'undefined' && local) {
      try {
        if (typeof local.meusPedidos === 'function') {
          var r3 = await local.meusPedidos(); var arr3 = normalizeResp(r3); if (arr3.length) lista = arr3;
        }
        if (!lista.length && typeof local.pedidos === 'function') {
          var r4 = await local.pedidos(); var arr4 = normalizeResp(r4); if (arr4.length) lista = arr4;
        }
        if (!lista.length && typeof local.listarPedidos === 'function') {
          var r5 = await local.listarPedidos(); var arr5 = normalizeResp(r5); if (arr5.length) lista = arr5;
        }
        if (!lista.length && local.dados && Array.isArray(local.dados.pedidos)) {
          lista = local.dados.pedidos.slice();
        }
      } catch (_) {}
    }
    /* 5) localStorage */
    if (!lista.length) {
      try {
        var keys = ['tt:pedidos', 'tt:meus-pedidos', 'trem:pedidos', 'tt:orders'];
        for (var k = 0; k < keys.length && !lista.length; k++) {
          var raw = localStorage.getItem(keys[k]);
          if (raw) { var arr6 = normalizeResp(JSON.parse(raw)); if (arr6.length) lista = arr6; }
        }
      } catch (_) {}
    }
    if (lista.length) {
      try { window.MEUS_PEDIDOS = lista; } catch (_) {}
      window.__t5Pedidos = lista;
    }
    return lista;
  }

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
  window.t5TrocarFiltroCompras = function (f) {
    t5FiltroCompras = f;
    var ov = $('t5-compras-ov'); if (!ov) return;
    Array.prototype.forEach.call(ov.querySelectorAll('.t5-filtro'), function (b) { b.classList.toggle('on', b.getAttribute('data-f') === f); });
    pintarCompras();
  };
  window.t5VerCompras = async function (filtroInicial) {
    if (!window.USUARIO) {
      toast('Entre na sua conta para ver suas compras.');
      if (typeof openAuth === 'function') openAuth('login');
      return;
    }
    if (filtroInicial) t5FiltroCompras = filtroInicial;
    overlayCompras();
    window.t5TrocarFiltroCompras(t5FiltroCompras);
    var lista = await carregarMeusPedidos();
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

  /* Injeta botão APENAS quando logado, dentro de "Sua conta" ou #conta-body */
  function injetarBotaoComprasConta() {
    if (!window.USUARIO) {
      var old = $('t5-btn-compras'); if (old) old.remove();
      return;
    }
    var alvo = null;
    var emConta = !!(window.authContaMode && $('auth-body') && !$('auth-ov').classList.contains('hidden'));
    var contaOv = $('conta-ov');
    if (emConta) alvo = $('auth-body');
    else if (contaOv && !contaOv.classList.contains('hidden') && $('conta-body')) alvo = $('conta-body');
    if (!alvo) return;
    if (alvo.querySelector('#t5-btn-compras')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 't5-btn-compras';
    b.className = 'btn btn-primary btn-block';
    b.style.margin = '10px 0';
    b.innerHTML = '<i class="fa-solid fa-receipt"></i> Minhas compras (finalizadas, em aberto e canceladas)';
    b.onclick = function () { window.t5VerCompras('abertos'); };
    var sair = null;
    Array.prototype.forEach.call(alvo.querySelectorAll('button'), function (x) {
      if (/sair da conta/i.test(x.textContent || '')) sair = x;
    });
    if (sair && sair.parentNode) sair.parentNode.insertBefore(b, sair);
    else alvo.insertBefore(b, alvo.firstChild);
  }
  var obsAuth = null;
  function observarAuthBody() {
    var body = $('auth-body');
    if (!body || obsAuth) return;
    obsAuth = new MutationObserver(function () { injetarBotaoComprasConta(); });
    obsAuth.observe(body, { childList: true, subtree: true });
    injetarBotaoComprasConta();
  }

  /* Injeta chips no #orders-body apenas logado, e garante pedidos carregados */
  var t5OrdersTimer = null;
  async function melhorarPedidosSheet() {
    if (!window.USUARIO) return;
    var body = $('orders-body'); if (!body) return;
    var temCard = !!body.querySelector('.card');
    if (!temCard) {
      var lista = await carregarMeusPedidos();
      if (lista && lista.length && $('orders-body') === body) {
        var html = lista.map(function (p) {
          var h = typeof window.cartaoPedido === 'function' ? window.cartaoPedido(p) : '';
          return h || ('<div class="card"><b>Pedido #' + esc(p.id || '') + '</b></div>');
        }).join('');
        /* remove mensagens de vazio existentes, mantém chips se houver */
        var chipsExist = body.querySelector('#t5-orders-chips');
        body.innerHTML = '';
        if (chipsExist) body.appendChild(chipsExist);
        var wrap = document.createElement('div');
        wrap.id = 't5-orders-list';
        wrap.innerHTML = html;
        body.appendChild(wrap);
      }
    }
    if (!$('t5-orders-chips')) {
      var chips = document.createElement('div');
      chips.className = 't5-filtros'; chips.id = 't5-orders-chips';
      chips.innerHTML =
        '<button class="t5-filtro" data-f="abertos" onclick="t5FiltrarPedidos(\'abertos\',this)">Em aberto</button>' +
        '<button class="t5-filtro" data-f="finalizados" onclick="t5FiltrarPedidos(\'finalizados\',this)">Finalizadas</button>' +
        '<button class="t5-filtro" data-f="cancelados" onclick="t5FiltrarPedidos(\'cancelados\',this)">Canceladas</button>' +
        '<button class="t5-filtro" data-f="todos" onclick="t5FiltrarPedidos(\'todos\',this)">Todas</button>';
      body.insertBefore(chips, body.firstChild);
      var ativo = body.querySelector('#t5-orders-chips .t5-filtro[data-f="' + t5FiltroPedidos + '"]');
      if (ativo) ativo.classList.add('on');
    }
    window.t5FiltrarPedidos(t5FiltroPedidos, body.querySelector('#t5-orders-chips .t5-filtro.on') || body.querySelector('#t5-orders-chips .t5-filtro[data-f="' + t5FiltroPedidos + '"]'));
  }
  window.t5FiltrarPedidos = function (f, btn) {
    t5FiltroPedidos = f || 'todos';
    var body = $('orders-body'); if (!body) return;
    Array.prototype.forEach.call(body.querySelectorAll('#t5-orders-chips .t5-filtro'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-f') === t5FiltroPedidos);
    });
    var cards = body.querySelectorAll('.card');
    cards.forEach(function (c) {
      if (c.id === 't5-orders-chips') return;
      if (c.closest && c.closest('#t5-orders-chips')) return;
      var st = statusDoCard(c);
      var mostrar = t5FiltroPedidos === 'todos' ? true
        : t5FiltroPedidos === 'finalizados' ? ehFinalizado(st)
        : t5FiltroPedidos === 'cancelados' ? ehCancelado(st)
        : (!ehFinalizado(st) && !ehCancelado(st));
      c.style.display = mostrar ? '' : 'none';
    });
  };

  /* =====================================================================
     6. CUPOM (PERCENTUAL E REAIS) — sem observer, sem loop
     Formato confirmado no index.html (renderCuponsPublicos):
        c.tipo === 'percentual' -> c.valor é a PORCENTAGEM (10 = 10%)
        outro tipo              -> c.valor está em CENTAVOS (500 = R$ 5,00)
     ===================================================================== */
  var t5CuponsCache = [];
  var t5InUpdateCart = false;
  var t5Pintando = false;

  function registrarCupomFromApi(c) {
    if (!c) return;
    var cod = String(c.codigo || c.code || c.cod || '').trim().toUpperCase();
    if (!cod) return;
    var tipoRaw = norm(String(c.tipo || c.type || c.tipo_desconto || c.modo || ''));
    var isPercent = /percent/.test(tipoRaw) || /%/.test(tipoRaw);
    var percentual = 0, reais = 0;
    if (isPercent) {
      percentual = parseNum(c.valor != null ? c.valor : (c.percentual != null ? c.percentual : 0));
      if (percentual > 100) percentual = percentual / 100;
    } else {
      if (c._t5_reais != null) reais = Number(c._t5_reais) || 0;
      else if (c.valor_reais != null) reais = Number(c.valor_reais) || 0;
      else {
        var v = parseNum(c.valor != null ? c.valor : (c.valor_centavos != null ? c.valor_centavos : 0));
        /* API/back-end guarda em centavos para reais; caso venha em reais (ex.: 5.5), respeita */
        reais = (v >= 100 || Number.isInteger(v) && v >= 100) ? v / 100 : v;
        if (v >= 100 && !(v % 100)) reais = v / 100;
      }
    }
    var normObj = { codigo: cod, isPercent: isPercent, percentual: percentual, reais: reais };
    var idx = -1;
    for (var i = 0; i < t5CuponsCache.length; i++) {
      if (t5CuponsCache[i].codigo === cod) { idx = i; break; }
    }
    if (idx >= 0) t5CuponsCache[idx] = normObj; else t5CuponsCache.push(normObj);
  }
  function registrarCupons(lista) {
    if (!Array.isArray(lista)) return;
    lista.forEach(registrarCupomFromApi);
  }
  function registrarCupomFromDom(cod, card) {
    if (!cod || !card) return;
    var txt = String(card.textContent || '');
    var mP = txt.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s*)?(?:off|desconto)/i);
    var mR = txt.match(/R\$\s*([\d.,]+)\s*(?:off|de\s*desconto)?/i);
    if (mP) {
      registrarCupomFromApi({ codigo: cod, tipo: 'percentual', valor: parseNum(mP[1]) });
    } else if (mR) {
      /* No DOM o valor já está em reais; uso _t5_reais direto */
      registrarCupomFromApi({ codigo: cod, tipo: 'reais', _t5_reais: parseNum(mR[1]) });
    }
  }
  function coletarCuponsDoDom() {
    var raizes = [];
    var sb = $('s-body'); if (sb) raizes.push(sb);
    var cl = $('cupons-lista'); if (cl) raizes.push(cl);
    raizes.forEach(function (raiz) {
      var cards = raiz.querySelectorAll('article.card, .card, .ttv4-cupom, [class*="cupom"]');
      Array.prototype.forEach.call(cards, function (card) {
        var cod = extrairCodigoCupom(card, card);
        if (cod) registrarCupomFromDom(cod, card);
      });
    });
  }
  function coletarCuponsDeFontes() {
    if (Array.isArray(window.CUPONS_PUBLICOS)) registrarCupons(window.CUPONS_PUBLICOS);
    try {
      if (typeof local !== 'undefined' && local) {
        if (Array.isArray(local.cupons)) registrarCupons(local.cupons);
        if (local.dados && Array.isArray(local.dados.cupons)) registrarCupons(local.dados.cupons);
        if (typeof local.cupons === 'function') {
          Promise.resolve(local.cupons()).then(function (r) {
            registrarCupons((r && (r.cupons || r)) || []);
          }).catch(function () {});
        }
      }
    } catch (_) {}
    try {
      if (window.active && Array.isArray(window.active.cupons)) registrarCupons(window.active.cupons);
    } catch (_) {}
  }
  function acharCupomNormalizado(codigo) {
    var c = String(codigo || '').trim().toUpperCase();
    if (!c) return null;
    for (var i = 0; i < t5CuponsCache.length; i++) {
      if (t5CuponsCache[i].codigo === c) return t5CuponsCache[i];
    }
    /* tenta fontes e DOM */
    coletarCuponsDeFontes();
    coletarCuponsDoDom();
    for (var j = 0; j < t5CuponsCache.length; j++) {
      if (t5CuponsCache[j].codigo === c) return t5CuponsCache[j];
    }
    return null;
  }

  function calcSubtotalFromCart() {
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
  function calcularDesconto(cupom, subtotal) {
    if (!cupom || subtotal <= 0) return 0;
    var desc = cupom.isPercent
      ? (subtotal * (Number(cupom.percentual) || 0) / 100)
      : (Number(cupom.reais) || 0);
    if (!isFinite(desc) || desc < 0) desc = 0;
    if (desc > subtotal) desc = subtotal;
    return desc;
  }
  function sanitizarCupom() {
    var sub = calcSubtotalFromCart();
    var cod = String(window.cupomAplicado || '').trim().toUpperCase();
    if (!cod) {
      var d0 = Number(window.cupomDesconto);
      if (!isFinite(d0) || d0 < 0) window.cupomDesconto = 0;
      return 0;
    }
    var cup = acharCupomNormalizado(cod);
    if (cup) {
      var desc = calcularDesconto(cup, sub);
      window.cupomDesconto = desc;
      try {
        if (typeof window.descontoCupom !== 'undefined') window.descontoCupom = desc;
        if (typeof window.valorDesconto !== 'undefined') window.valorDesconto = desc;
      } catch (_) {}
      return desc;
    }
    var d = Number(window.cupomDesconto);
    if (!isFinite(d) || d < 0) { window.cupomDesconto = 0; d = 0; }
    if (sub > 0 && d > sub) { window.cupomDesconto = sub; d = sub; }
    return d;
  }

  /* ---------- leitura/atualização segura do DOM do carrinho ---------- */
  function getLabelSemValor(el) {
    try {
      var clone = el.cloneNode(true);
      var all = clone.querySelectorAll('*');
      var remover = [];
      for (var i = 0; i < all.length; i++) {
        var x = all[i];
        if (x.children.length === 0 && /R\$\s*[\d.,]+/.test(x.textContent || '')) remover.push(x);
      }
      for (var r = 0; r < remover.length; r++) { try { remover[r].remove(); } catch (_) {} }
      return norm(clone.textContent).replace(/\s+/g, ' ').trim();
    } catch (_) { return ''; }
  }
  function getValorEl(row) {
    if (!row) return null;
    var all = row.querySelectorAll('*');
    var best = null;
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.children.length === 0 && /R\$\s*[\d.,]+/.test(el.textContent || '')) best = el;
    }
    if (best) return best;
    for (var j = 0; j < all.length; j++) {
      if (/R\$\s*[\d.,]+/.test(all[j].textContent || '')) best = all[j];
    }
    return best;
  }
  function acharRowsResumo(root) {
    var out = { subtotal: [], desconto: [], total: [], entrega: [] };
    if (!root) return out;
    var cands = root.querySelectorAll('div, li, p, tr, section');
    for (var i = 0; i < cands.length; i++) {
      var el = cands[i];
      if (el.children.length === 0) continue;
      if (!/R\$\s*[\d.,]+/.test(el.textContent || '')) continue;
      if (el.querySelectorAll('button').length > 1) continue;
      var lab = getLabelSemValor(el);
      if (!lab) continue;
      if (/subtotal|sub-total|total dos itens/.test(lab) && !/desconto/.test(lab)) out.subtotal.push(el);
      else if (/desconto|cupom/.test(lab) && !/total/.test(lab)) out.desconto.push(el);
      else if (/total/.test(lab) && !/subtotal|desconto/.test(lab)) out.total.push(el);
      else if (/entrega|frete|taxa de entrega/.test(lab)) out.entrega.push(el);
    }
    return out;
  }
  function setTextoSeDiferente(el, txt) {
    if (!el) return;
    if (String(el.textContent || '').trim() !== txt) el.textContent = txt;
  }
  function lerValorRow(row) {
    var el = getValorEl(row);
    if (!el) return null;
    var m = String(el.textContent || '').match(/R\$\s*([\d.,]+)/i);
    return m ? parseNum(m[1]) : null;
  }
  function pintarTotais() {
    if (t5Pintando || !window.USUARIO && false) return;
    var body = $('cart-body'); if (!body) return;
    t5Pintando = true;
    try {
      var rows = acharRowsResumo(body);
      var sub = calcSubtotalFromCart();
      if (!sub || sub <= 0) {
        for (var i = 0; i < rows.subtotal.length; i++) {
          var sv = lerValorRow(rows.subtotal[i]);
          if (sv != null) { sub = sv; break; }
        }
      }
      var fee = 0;
      if (rows.entrega.length) {
        var ev = lerValorRow(rows.entrega[0]);
        if (ev != null) fee = ev;
        else if (/gratis|grátis|free/i.test(rows.entrega[0].textContent || '')) fee = 0;
      }
      if (!fee) {
        var cart = window.cart || [];
        if (cart.length) {
          var first = cart[0];
          var sid = first.storeId != null ? first.storeId : (first.loja_id != null ? first.loja_id : null);
          if (sid != null && Array.isArray(window.LOJAS)) {
            for (var l = 0; l < window.LOJAS.length; l++) {
              if (Number(window.LOJAS[l].id) === Number(sid)) { fee = Number(window.LOJAS[l].fee) || 0; break; }
            }
          }
        }
      }
      var desc = Number(window.cupomDesconto);
      if (!isFinite(desc) || desc < 0) desc = 0;
      if (sub > 0 && desc > sub) desc = sub;
      var total = sub + fee - desc;
      if (total < 0) total = 0;

      for (var s = 0; s < rows.subtotal.length; s++) {
        var elS = getValorEl(rows.subtotal[s]);
        if (elS && sub > 0) setTextoSeDiferente(elS, brl(sub));
      }
      if (!rows.desconto.length && desc > 0 && rows.total.length) {
        /* cria linha de desconto antes do total */
        var rowT = rows.total[0];
        var nova = document.createElement('div');
        nova.className = 'row between';
        nova.innerHTML = '<span>Desconto</span><b>- ' + esc(brl(desc)) + '</b>';
        if (rowT.parentNode) rowT.parentNode.insertBefore(nova, rowT);
        rows.desconto.push(nova);
      }
      for (var d = 0; d < rows.desconto.length; d++) {
        var elD = getValorEl(rows.desconto[d]);
        if (elD) setTextoSeDiferente(elD, desc > 0 ? '- ' + brl(desc) : brl(0));
      }
      for (var t = 0; t < rows.total.length; t++) {
        var elT = getValorEl(rows.total[t]);
        if (elT) setTextoSeDiferente(elT, brl(total));
      }
      /* ids com total */
      Array.prototype.forEach.call(body.querySelectorAll('[id]'), function (el) {
        var id = String(el.id || '').toLowerCase();
        if (id.indexOf('total') >= 0 && id.indexOf('subtotal') < 0) {
          if (el.children.length === 0 && /R\$/i.test(el.textContent || '')) {
            setTextoSeDiferente(el, brl(total));
          }
        }
      });
      /* botões de pagar/finalizar com R$ */
      Array.prototype.forEach.call(body.querySelectorAll('button, .btn'), function (b) {
        var txt = String(b.textContent || '');
        if (!/R\$\s*[\d.,]+/.test(txt)) return;
        if (!/pagar|finalizar|pedir|confirmar|enviar/i.test(txt)) return;
        var novo = txt.replace(/R\$\s*[\d.,]+/i, brl(total));
        setTextoSeDiferente(b, novo);
      });
      /* barra inferior "Ver sacola" — só corrige se estiver zerada indevidamente ou se houver cupom */
      var sum = $('cart-sum');
      if (sum && sub > 0) {
        var sumTxt = String(sum.textContent || '');
        if (/R\$\s*0,00/.test(sumTxt) || desc > 0) {
          setTextoSeDiferente(sum, brl(total));
        }
      }
    } catch (_) {} finally {
      t5Pintando = false;
    }
  }

  function ligarCupom() {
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
    coletarCuponsDeFontes();

    /* wrap updateCart (sem observer!) */
    if (typeof window.updateCart === 'function' && !window.updateCart.__t5Cart) {
      var origUpdate = window.updateCart;
      window.__t5OrigUpdateCart = origUpdate;
      var wrappedUpdate = function () {
        if (t5InUpdateCart) return origUpdate.apply(this, arguments);
        t5InUpdateCart = true;
        try {
          sanitizarCupom();
          var r = origUpdate.apply(this, arguments);
          sanitizarCupom();
          pintarTotais();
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
        var codInput = inp && inp.value ? String(inp.value).trim().toUpperCase() : '';
        if (codInput) window.codigoCupom = codInput;
        var r;
        try { r = origAplicar.apply(this, arguments); } catch (_) { r = null; }
        function posFix() {
          try { coletarCuponsDoDom(); coletarCuponsDeFontes(); } catch (_) {}
          var cod = codInput || String(window.cupomAplicado || window.codigoCupom || '').trim().toUpperCase();
          if (cod) {
            var cup = acharCupomNormalizado(cod);
            if (cup) {
              window.cupomAplicado = cod;
              window.codigoCupom = cod;
              sanitizarCupom();
              /* atualiza DOM com valor correto (sem loop) */
              if (window.__t5OrigUpdateCart && !t5InUpdateCart) {
                t5InUpdateCart = true;
                try { window.__t5OrigUpdateCart(); } finally { t5InUpdateCart = false; }
              }
              sanitizarCupom();
              pintarTotais();
            } else {
              /* cupom não encontrado em cache/DOM/local: mantém se desconto válido */
              var d = Number(window.cupomDesconto);
              if (!isFinite(d) || d < 0) window.cupomDesconto = 0;
              pintarTotais();
            }
          }
        }
        posFix();
        setTimeout(posFix, 80);
        setTimeout(posFix, 300);
        return r;
      };
      wrappedAplicar.__t5Cup = true;
      window.aplicarCupomCheckout = wrappedAplicar;
    }
  }

  /* =====================================================================
     7. RODAPÉ "Tem um comércio? [Cadastrar]" -> abrirSolicitarAcesso
     ===================================================================== */
  document.addEventListener('click', function (ev) {
    if (!ev.target || !ev.target.closest) return;
    var dentro = ev.target.closest('#seja-parceiro');
    if (!dentro) return;
    var b = ev.target.closest('button, a, [role="button"]');
    if (!b) return;
    var txt = norm(String(b.textContent || '').trim());
    if (/cadastr/.test(txt)) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (typeof window.abrirSolicitarAcesso === 'function') {
        window.abrirSolicitarAcesso();
      } else if (typeof window.openParceiros === 'function') {
        window.openParceiros();
        setTimeout(function () {
          if (typeof window.abrirSolicitarAcesso === 'function') window.abrirSolicitarAcesso();
        }, 60);
      } else {
        toast('Fale com o gestor para cadastrar sua loja.');
      }
    }
  }, true);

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
        setTimeout(function () {
          injetarBotaoComprasConta();
          observarAuthBody();
        }, 30);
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
        if (!window.USUARIO) return r; /* não injeta nada fora do login */
        Promise.resolve(r).then(function () {
          setTimeout(function () { melhorarPedidosSheet(); }, 200);
          setTimeout(function () { melhorarPedidosSheet(); }, 650);
        }).catch(function () {});
        return r;
      };
      wrap.__t5Ord = true;
      window.openOrders = wrap;
    }
  }
  function ligarRenderCupons() {
    if (typeof window.renderCuponsPublicos === 'function' && !window.renderCuponsPublicos.__t5RC) {
      var orig = window.renderCuponsPublicos;
      var wrap = function () {
        var r = orig.apply(this, arguments);
        setTimeout(function () { try { injetarBotoesCopiar(); coletarCuponsDoDom(); } catch (_) {} }, 60);
        return r;
      };
      wrap.__t5RC = true;
      window.renderCuponsPublicos = wrap;
    }
  }
  function ligarUsarCupom() {
    if (typeof window.usarCupomPublicado === 'function' && !window.usarCupomPublicado.__t5U) {
      var orig = window.usarCupomPublicado;
      var wrap = function (codigo, lojaId) {
        try { coletarCuponsDoDom(); coletarCuponsDeFontes(); } catch (_) {}
        if (codigo) {
          var c = String(codigo).trim().toUpperCase();
          /* garante registro a partir do DOM da loja se existir */
          var sb = $('s-body');
          if (sb) {
            Array.prototype.forEach.call(sb.querySelectorAll('article.card, .card, [class*="cupom"]'), function (card) {
              var cd = extrairCodigoCupom(card, card);
              if (cd && cd.toUpperCase() === c) registrarCupomFromDom(cd, card);
            });
          }
        }
        return orig.apply(this, arguments);
      };
      wrap.__t5U = true;
      window.usarCupomPublicado = wrap;
    }
  }

  function wrapAll() {
    ligarOpenStore();
    ligarCartaoPedido();
    ligarMultiLoja();
    ligarRenderAuth();
    ligarOpenOrders();
    ligarRenderCupons();
    ligarUsarCupom();
    /* ligarCupom desativado: o index.html ja calcula o cupom */
    window.abrirMensagensApp = abrirMensagensApp;
  }

  wrapAll();
  document.addEventListener('DOMContentLoaded', function () {
    wrapAll();
    observarSBody();
    observarAuthBody();
    try { coletarCuponsDoDom(); } catch (_) {}
  });
  window.addEventListener('load', function () {
    wrapAll();
    observarSBody();
    observarAuthBody();
    try { coletarCuponsDoDom(); } catch (_) {}
  });
  var t5Ticks = 0;
  var t5Timer = setInterval(function () {
    wrapAll();
    t5Ticks++;
    if (t5Ticks > 25) clearInterval(t5Timer);
  }, 300);

})();
