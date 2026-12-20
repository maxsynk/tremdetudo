/* trem-index-extras.js v4 — sino de mensagens do topo + aviso do gestor em modal.
   - Clicar no sino abre a lista LOGO ABAIXO dele, com as 7 últimas mensagens.
   - A cada 30 s confere se chegou mensagem nova: acende o ponto, toca o apito
     de trem e mostra um aviso na tela.
   - Substitui o trem-index-extras.js antigo. Incluir no index.html antes de </body>. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function midia(f) { if (!f) return ''; if (/^(https?:|data:|blob:)/i.test(f)) return f; var base = (typeof API_URL !== 'undefined' ? API_URL : (window.API_URL || '')); return base + (f.charAt(0) === '/' ? '' : '/') + f; }
  function toast(m) { if (typeof window.toast === 'function') window.toast(m); }

  var K_VISTO = 'tt:msgs-ultimo-id', K_LIDAS = 'tt:msgs-lidas';
  var ultimoId = Number(localStorage.getItem(K_VISTO) || 0);
  var lidas = (function () { try { return JSON.parse(localStorage.getItem(K_LIDAS) || '[]'); } catch (_) { return []; } })();
  var cache = [], aberto = false, timer = null, abertoId = null;

  function logado() { return !!(window.api && api.temToken && api.temToken()); }
  function buscar() {
    if (!logado()) return Promise.resolve([]);
    return api.ir('/api/notificacoes').then(function (d) { return (d && d.notificacoes) || []; }).catch(function () { return []; });
  }
  function dataCurta(s) {
    var t = String(s || '');
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) {
      var p = t.slice(0, 10).split('-'), h = t.slice(11, 16);
      return p[2] + '/' + p[1] + '/' + p[0] + (h ? ' às ' + h : '');
    }
    return t;
  }
  function marcarLida(id) {
    id = Number(id) || 0; if (!id) return;
    if (lidas.indexOf(id) < 0) { lidas.push(id); lidas = lidas.slice(-60); try { localStorage.setItem(K_LIDAS, JSON.stringify(lidas)); } catch (_) {} }
  }
  function ponto(v) { var d = $('tt-messages-dot'); if (d) d.classList.toggle('hidden', !v); }

  var css = document.createElement('style');
  css.textContent =
    '#ttv4-sino{position:fixed;z-index:11000;width:min(380px,calc(100vw - 16px));max-height:72vh;display:flex;flex-direction:column;background:var(--bg,#fff);border:1px solid var(--line,#e5e5e5);border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.28);overflow:hidden;animation:ttv4Pop .18s ease-out}' +
    '#ttv4-sino.hidden{display:none!important}' +
    '.ttv4-sino-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line,#e5e5e5)}' +
    '.ttv4-sino-head b{font-size:15px}' +
    '.ttv4-sino-lista{overflow:auto;padding:8px;display:flex;flex-direction:column;gap:6px}' +
    '.ttv4-msg{text-align:left;border:1px solid var(--line,#e5e5e5);border-radius:12px;padding:8px 10px;background:var(--surface,#f7f7f7);cursor:pointer;width:100%;font:inherit;color:inherit;display:block;box-sizing:border-box}' +
    '.ttv4-msg.nova{border-color:var(--brand,#00C853);background:var(--brand-soft,#E6F9EE)}' +
    '.ttv4-row{display:flex;gap:10px;align-items:center}' +
    '.ttv4-msg .th{width:44px;height:44px;border-radius:10px;object-fit:cover;flex:none;background:var(--surface-2,#eee);display:block}' +
    '.ttv4-msg .th.ph{display:grid;place-items:center;color:var(--brand,#00C853);font-size:18px}' +
    '.ttv4-txt{min-width:0;flex:1}' +
    '.ttv4-msg b{display:block;font-size:13.5px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.ttv4-msg .t{display:block;font-size:12.5px;margin-top:1px;line-height:1.3;color:var(--muted,#6E6E6E);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.ttv4-msg .d{display:block;font-size:10.5px;color:var(--muted,#6E6E6E);margin-top:2px}' +
    '.ttv4-seta{font-size:11px;color:var(--muted,#6E6E6E);flex:none}' +
    '.ttv4-msg.open b,.ttv4-msg.open .t{white-space:normal;overflow:visible}' +
    '.ttv4-msg.open .t{color:inherit;font-size:13.5px}' +
    '.ttv4-msg.open .th{width:36px;height:36px}' +
    '.ttv4-det{margin-top:10px;display:flex;flex-direction:column;gap:10px;animation:ttv4Pop .18s ease-out}' +
    '.ttv4-det .big{width:100%;max-height:260px;object-fit:contain;border-radius:12px;background:var(--surface-2,#eee);display:block}' +
    '.ttv4-vazio{padding:18px 12px;text-align:center;font-size:13px;color:var(--muted,#6E6E6E)}' +
    '@keyframes ttv4Pop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}' +
    '.av-ov{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:18px;animation:avFade .25s both}' +
    '.av-box{width:100%;max-width:420px;max-height:90vh;overflow:auto;background:var(--bg,#fff);border-radius:24px;padding:18px;animation:avPop .4s cubic-bezier(.2,1.3,.4,1) both}' +
    '.av-box img{width:100%;max-height:46vh;object-fit:contain;background:var(--surface,#f7f7f7);border-radius:16px;margin-bottom:12px;display:block}' +
    '@keyframes avFade{from{opacity:0}to{opacity:1}}@keyframes avPop{from{opacity:0;transform:scale(.9) translateY(16px)}to{opacity:1;transform:none}}' +
    '@media(prefers-reduced-motion:reduce){#ttv4-sino,.av-ov,.av-box{animation:none}}';
  document.head.appendChild(css);

  function caixa() {
    var c = $('ttv4-sino');
    if (!c) {
      c = document.createElement('div'); c.id = 'ttv4-sino'; c.className = 'hidden';
      c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', 'Mensagens e avisos');
      document.body.appendChild(c);
      document.addEventListener('click', function (ev) {
        if (!aberto) return;
        var b = $('ttv4-sino'), sino = $('tt-messages-btn');
        if (b && !b.contains(ev.target) && sino && !sino.contains(ev.target)) fechar();
      });
      document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && aberto) fechar(); });
    }
    return c;
  }
  function posicionar() {
    var c = caixa(), sino = $('tt-messages-btn'); if (!sino) return;
    var r = sino.getBoundingClientRect();
    c.style.top = Math.round(r.bottom + 8) + 'px';
    c.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
  }
  function desenhar() {
    var c = caixa();
    var itens = cache.slice(0, 7);
    c.innerHTML =
      '<div class="ttv4-sino-head"><b>Mensagens e avisos</b><button type="button" class="btn btn-ghost btn-xs" id="ttv4-sino-x">Fechar</button></div>' +
      '<div class="ttv4-sino-lista">' +
      (itens.length ? itens.map(function (n) {
        var id = Number(n.id) || 0, nova = lidas.indexOf(id) < 0, aberta = String(id) === String(abertoId), loja = Number(n.loja_id) || 0;
        var img = n.imagem ? midia(n.imagem) : '';
        return '<div class="ttv4-msg' + (nova ? ' nova' : '') + (aberta ? ' open' : '') + '" data-id="' + id + '" role="button" tabindex="0" aria-expanded="' + (aberta ? 'true' : 'false') + '">' +
          '<div class="ttv4-row">' +
            (img ? '<img class="th" src="' + esc(img) + '" alt="" loading="lazy">' : '<span class="th ph"><i class="fa-solid fa-bell"></i></span>') +
            '<div class="ttv4-txt"><b>' + esc(n.titulo || 'Aviso') + '</b>' +
              (n.texto ? '<span class="t">' + esc(n.texto) + '</span>' : '') +
              '<span class="d">' + esc(dataCurta(n.criado_em)) + '</span></div>' +
            '<i class="fa-solid fa-chevron-' + (aberta ? 'up' : 'down') + ' ttv4-seta"></i>' +
          '</div>' +
          (aberta ? '<div class="ttv4-det">' + (img ? '<img class="big" src="' + esc(img) + '" alt="">' : '') +
            (loja ? '<button type="button" class="btn btn-primary btn-xs" data-loja="' + loja + '">Abrir loja</button>' : '') + '</div>' : '') +
        '</div>';
      }).join('') : '<div class="ttv4-vazio">' + (logado() ? 'Você não tem mensagens recentes.' : 'Entre na sua conta para ver as mensagens.') + '</div>') +
      '</div>';
    var x = $('ttv4-sino-x'); if (x) x.onclick = fechar;
    Array.prototype.forEach.call(c.querySelectorAll('.ttv4-msg'), function (b) {
      var alternar = function () {
        var id = Number(b.getAttribute('data-id')) || 0;
        marcarLida(id);
        abertoId = String(abertoId) === String(id) ? null : id;
        desenhar();
      };
      b.addEventListener('click', function (ev) {
        var bl = ev.target.closest ? ev.target.closest('[data-loja]') : null;
        if (bl) { ev.stopPropagation(); fechar(); if (typeof window.openStore === 'function') window.openStore(Number(bl.getAttribute('data-loja'))); return; }
        alternar();
      });
      b.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); alternar(); } });
    });
  }
  function abrir() {
    caixa(); aberto = true; desenhar(); posicionar();
    caixa().classList.remove('hidden');
    cache.slice(0, 7).forEach(function (n) { marcarLida(n.id); });
    ponto(false);
  }
  function fechar() { var c = $('ttv4-sino'); if (c) c.classList.add('hidden'); aberto = false; }

  /* o index chama isto ao clicar no sino */
  window.abrirMensagensApp = function () {
    if (aberto) { fechar(); return; }
    cache = [];
    abrir();
    buscar().then(function (ns) { cache = ns; if (aberto) desenhar(); });
  };
  window.closeMessagesApp = fechar;

  /* a cada 30 s: mensagem nova acende o ponto, toca o apito e avisa na tela */
  var K_VISTO_AV = 'tt:avisos-ultimo-id';
  var ultimoAv = Number(localStorage.getItem(K_VISTO_AV) || 0);
  function detectar(lista, ultimo, chave) {
    if (!lista.length) return ultimo;
    var maior = lista.reduce(function (a, n) { return Math.max(a, Number(n.id) || 0); }, 0);
    if (ultimo && maior > ultimo) {
      var nova = lista.filter(function (n) { return Number(n.id) === maior; })[0] || lista[0];
      var temNova = lista.some(function (n) { return Number(n.id) > ultimo && lidas.indexOf(Number(n.id) || 0) < 0; });
      if (temNova) {
        ponto(true);
        if (window.TremPush && typeof window.TremPush.apitoTrem === 'function') window.TremPush.apitoTrem();
        else { try { if (navigator.vibrate) navigator.vibrate([140, 90, 260]); } catch (_) {} }
        toast('Nova mensagem: ' + (nova.titulo || 'Aviso'));
      }
    }
    if (maior > ultimo) { try { localStorage.setItem(chave, String(maior)); } catch (_) {} return maior; }
    return ultimo;
  }
  function conferir() {
    if (document.hidden) return;
    buscar().then(function (ns) {
      if (!ns.length) return;
      var reais = ns.filter(function (n) { return !n._aviso; });
      var avs = ns.filter(function (n) { return n._aviso; });
      cache = ns.slice().sort(function (a, b) { return String(b.criado_em || '').localeCompare(String(a.criado_em || '')); }).slice(0, 7);
      ultimoId = detectar(reais, ultimoId, K_VISTO);
      ultimoAv = detectar(avs, ultimoAv, K_VISTO_AV);
      if (aberto) desenhar();
    });
  }

  /* ---------- aviso do gestor em modal (1 vez por aviso) ---------- */
  var mostrado = false;
  function lerVistos() { try { return JSON.parse(localStorage.getItem('trem-avisos-visto') || '[]'); } catch (_) { return []; } }
  function mostrar(a) {
    var vistos = lerVistos();
    if (!a || vistos.indexOf(a.id) >= 0 || document.querySelector('.av-ov')) return;
    var o = document.createElement('div'); o.className = 'av-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<div class="av-box">' + (a.imagem ? '<img src="' + esc(midia(a.imagem)) + '" alt="">' : '') +
      (a.titulo ? '<h2 class="h2">' + esc(a.titulo) + '</h2>' : '') + (a.texto ? '<p style="margin:8px 0 14px">' + esc(a.texto) + '</p>' : '') +
      '<button class="btn btn-primary btn-block">Entendi</button></div>';
    var fim = function () {
      vistos.push(a.id);
      try { localStorage.setItem('trem-avisos-visto', JSON.stringify(vistos.slice(-30))); } catch (_) {}
      o.remove();
    };
    o.querySelector('button').onclick = fim;
    o.addEventListener('click', function (e) { if (e.target === o) fim(); });
    document.body.appendChild(o);
  }
  window.TremAviso = function (aviso) {
    if (!aviso) return;
    var tentar = function (n) {
      if (document.getElementById('splash') || document.getElementById('tt-inst')) {
        if (n < 40) setTimeout(function () { tentar(n + 1); }, 1500);
        return;
      }
      mostrar(aviso);
    };
    if (mostrado && lerVistos().indexOf(aviso.id) >= 0) return;
    mostrado = true;
    setTimeout(function () { tentar(0); }, 1500);
  };

  function iniciar() {
    var antigo = $('messages-ov'); if (antigo) antigo.classList.add('hidden');
    clearInterval(timer); timer = setInterval(conferir, 30000);
    setTimeout(conferir, 4000);
    window.addEventListener('focus', conferir);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) conferir(); });
    window.addEventListener('tt:login', function () { setTimeout(conferir, 800); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar, { once: true }); else iniciar();
})();
