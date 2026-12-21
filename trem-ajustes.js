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
    '.t5-msg{text
