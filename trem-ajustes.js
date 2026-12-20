/* ======================================================================
   trem-ajustes-v4.js - ajustes finais do index (itens 1, 3, 4, 5 e 7)
   Como usar: no index.html, antes de </body> e DEPOIS de
   trem-index-extras.js e trem-push.js:
       <script src="trem-ajustes-v4.js"></script>
   Nao apaga nada do index: so sobrescreve funcoes e acrescenta CSS.
   ====================================================================== */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(n) { return typeof window.brl === 'function' ? window.brl(n) : 'R$ ' + Number(n || 0).toFixed(2).replace('.', ','); }
  function rate(n) { return typeof window.rate === 'function' ? window.rate(n) : Number(n || 0).toFixed(1).replace('.', ','); }
  function midia(f) { if (!f) return ''; return /^(https?:|data:|blob:)/i.test(f) ? f : ((window.API_URL || '') + f); }
  function icone(c) { return typeof window.icone === 'function' ? window.icone(c) : 'fa-store'; }
  function toast(m) { if (typeof window.toast === 'function') window.toast(m); }
  function lojas() { return window.LOJAS || []; }
  function home() { return window.HOME_CFG || { avisos: [], anuncios: [] }; }
  function reduzido() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } }
  function hoje() { return new Date().toISOString().slice(0, 10); }
  function pintarPush() { if (window.TremPush && typeof window.TremPush.pintar === 'function') window.TremPush.pintar(); }
  function filtroAtivo() {
    var q = ($('q') || {}).value || '', f = window.flt || {};
    return !!(q.trim() || f.open || f.agenda || f.top);
  }

  var css = document.createElement('style');
  css.textContent = [
    /* 1. tela exclusiva de login */
    '#auth-ov{position:fixed!important;inset:0!important;z-index:12000!important;background:var(--bg,#fff)!important;padding:0!important;margin:0!important;align-items:stretch!important;justify-content:stretch!important}',
    '#auth-ov .sheet{width:100%!important;max-width:none!important;height:100%!important;max-height:100%!important;border-radius:0!important;box-shadow:none!important;animation:none!important;display:flex!important;flex-direction:column!important}',
    '#auth-ov .sheet-head{border-bottom:0;padding:10px 12px;justify-content:flex-end}',
    '#auth-ov .sheet-head .h2{display:none}',
    '#auth-ov .sheet-body{width:min(440px,100%);margin:0 auto;flex:1;overflow:auto;padding:8px 20px 40px!important;display:block!important}',
    '.ttv4-login{display:flex;flex-direction:column;gap:12px;width:100%;min-width:0}',
    '.ttv4-brand{text-align:center;margin:6px 0 12px}',
    '.ttv4-brand img{width:min(230px,62vw);height:auto;display:block;margin:0 auto}',
    '.ttv4-brand span{display:block;margin-top:6px;font-size:12px;font-weight:700;color:var(--brand,#00C853)}',
    '.ttv4-h{font-size:24px;font-weight:800;margin:0;letter-spacing:-.02em;text-align:center}',
    '.ttv4-p{font-size:14px;color:var(--muted,#6E6E6E);text-align:center;margin:0 0 4px;line-height:1.45}',
    '.ttv4-login .field{min-height:50px;border-radius:12px;width:100%;min-width:0}',
    '.ttv4-login .btn{min-height:50px}',
    '.ttv4-nota{font-size:12px;color:var(--muted,#6E6E6E);text-align:center;margin:6px 0 0;line-height:1.4}',

    /* 1. tela "Sua conta" depois do login */
    '.ttv4-conta{display:flex;flex-direction:column;gap:12px;width:100%;min-width:0}',
    '.ttv4-perfil{display:flex;align-items:center;gap:12px;padding:14px;border:1px solid var(--line,#e5e5e5);border-radius:16px;background:var(--card,#fff)}',
    '.ttv4-avatar{width:60px;height:60px;border-radius:50%;background:var(--brand-soft,#E6F9EE);color:var(--brand-text,#007A33);display:flex;align-items:center;justify-content:center;font-size:28px;flex:none;overflow:hidden}',
    '.ttv4-avatar img{width:100%;height:100%;object-fit:contain;background:#fff;display:block}',
    '.ttv4-bloco{padding:14px;border:1px solid var(--line,#e5e5e5);border-radius:16px;background:var(--card,#fff)}',
    '.ttv4-titulo{font-size:13px;font-weight:700;margin-bottom:10px}',
    '.ttv4-linha{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
    '.ttv4-linha .field{flex:1 1 150px;min-width:0;height:42px}',
    '.ttv4-linha .btn{flex:none}',

    /* 3 e 4. carrossel de propaganda paga no topo */
    '#hl,#hl-dots,#promo-banner,#anuncios-title{display:none!important}',
    '#ttv4-ads{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:8px 16px 14px}',
    '#ttv4-ads::-webkit-scrollbar{display:none}',
    '.ttv4-ad{position:relative;flex:0 0 100%;scroll-snap-align:start;min-height:clamp(170px,38vw,300px);border:0;border-radius:18px;overflow:hidden;cursor:pointer;padding:0;text-align:left;color:#fff;background:linear-gradient(135deg,#00C853,#FF2E63);display:block}',
    '.ttv4-ad-bg{position:absolute;inset:0;display:block}',
    '.ttv4-ad-bg img{width:100%;height:100%;object-fit:cover;display:block}',
    '.ttv4-ad-shade{position:absolute;inset:0;display:block;background:linear-gradient(to top,rgba(0,0,0,.88) 0%,rgba(0,0,0,.45) 55%,rgba(0,0,0,.05) 100%)}',
    '.ttv4-ad-body{position:absolute;left:16px;right:16px;bottom:14px;display:flex;flex-direction:column;gap:4px}',
    '.ttv4-ad-loja{font-size:12px;font-weight:700;opacity:.95}',
    '.ttv4-ad-tit{font-size:clamp(18px,4.4vw,26px);font-weight:800;line-height:1.15;text-shadow:0 2px 10px rgba(0,0,0,.55)}',
    '.ttv4-ad-txt{font-size:13px;opacity:.96;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
    '.ttv4-ad-cta{font-size:12px;font-weight:800;margin-top:4px;display:inline-flex;align-items:center;gap:6px}',
    '.ttv4-ad.semloja .ttv4-ad-cta{opacity:.85}',

    /* 3. lojas VIP no lugar de "Anúncios e lançamentos": maiores que as "Mais bem avaliadas" */
    '#ttv4-vips{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:10px 16px 16px}',
    '#ttv4-vips::-webkit-scrollbar{display:none}',
    '.ttv4-vip{flex:0 0 clamp(190px,60vw,260px);scroll-snap-align:start;border:2px solid #E8B93C;border-radius:18px;overflow:hidden;background:var(--card,#fff);padding:0;text-align:left;font:inherit;color:inherit;cursor:pointer;display:flex;flex-direction:column;box-shadow:0 0 0 1px rgba(232,185,60,.25),0 0 16px rgba(250,204,21,.35);animation:ttv4Ouro 2.2s ease-in-out infinite}',
    '.ttv4-vip-capa{position:relative;height:128px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#FFF6D6,#FDE68A);overflow:hidden}',
    '.ttv4-vip-capa img{width:100%;height:100%;object-fit:contain;background:#fff;display:block;padding:4px}',
    '.ttv4-vip-capa i{font-size:44px;color:#92400E}',
    '.ttv4-vip-selo{position:absolute;top:8px;left:8px;display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;background:linear-gradient(135deg,#FFE680,#F59E0B);color:#3a1d00;font-size:10px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;box-shadow:0 4px 12px rgba(0,0,0,.25)}',
    '.ttv4-vip-body{padding:10px 12px 12px;display:flex;flex-direction:column;gap:3px}',
    '.ttv4-vip-body b{font-size:15px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ttv4-vip-meta{font-size:12px;color:var(--muted,#6E6E6E)}',
    '.ttv4-vip-meta i{color:#E8890C}',
    '.ttv4-vip-tags{display:flex;gap:5px;flex-wrap:wrap;margin-top:4px}',
    '.ttv4-vip-tags span{font-size:10px;font-weight:700;padding:2px 7px;border-radius:6px;background:var(--surface,#f5f5f5);color:var(--ink,#111)}',
    '.ttv4-vip-tags .ok{background:#DCFCE7;color:#166534}.ttv4-vip-tags .bad{background:#FEE2E2;color:#991B1B}.ttv4-vip-tags .free{background:#DCFCE7;color:#166534}',
    '@keyframes ttv4Ouro{0%,100%{box-shadow:0 0 0 1px rgba(232,185,60,.25),0 0 12px rgba(250,204,21,.3)}50%{box-shadow:0 0 0 1px rgba(250,204,21,.5),0 0 22px rgba(250,204,21,.7)}}',

    /* 5. cupons dentro da loja */
    '.ttv4-cupons{padding:14px 16px 6px;display:flex;flex-direction:column;gap:10px}',
    '.ttv4-cupom{border:1px dashed var(--brand-line,#B3EFCB);background:var(--brand-soft,#E6F9EE);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:6px}',
    '.ttv4-cupom .cod{font-size:18px;font-weight:800;letter-spacing:.06em;color:var(--brand-text,#007A33)}',
    '.ttv4-cupom .des{font-size:12px;font-weight:800;padding:3px 8px;border-radius:8px;background:var(--brand,#00C853);color:#fff}',

    /* 7. imagens enquadradas: nada é recortado */
    '.marca img,.logo-box img,.photo-box img,.thumb img,.prod-img img,.avatar img,.tile img,.promo-icon-image,.ttv4-avatar img,.av-box img{object-fit:contain!important;background:#fff}',
    '.mini-cover img,.ttv4-vip-capa img{object-fit:contain!important;background:#fff;padding:3px}',
    '.prod-img,.thumb,.marca,.logo-box,.photo-box,.mini-cover{background:#fff}'
  ].join('');
  document.head.appendChild(css);

  /* ===================== 1. LOGIN EM TELA EXCLUSIVA ===================== */
  var renderAuthBase = window.renderAuth;
  window.renderAuth = function () {
    if ((window.authModo || 'login') !== 'login' && typeof renderAuthBase === 'function') {
      return renderAuthBase.apply(this, arguments);
    }
    var t = $('auth-title'); if (t) t.textContent = 'Entrar';
    var b = $('auth-body'); if (!b) return;
    b.innerHTML =
      '<div class="ttv4-login">' +
        '<div class="ttv4-brand"><img src="splash_trem_de_tudo-v6.svg" alt="Trem de Tudo" onerror="this.style.display=\'none\'"><span>Tem de tudo quanto é trem, UAI!</span></div>' +
        '<h2 class="ttv4-h">Entrar no Trem de Tudo</h2>' +
        '<p class="ttv4-p">Use o WhatsApp e a senha que você cadastrou.</p>' +
        '<div><label class="label" for="a-wa">WhatsApp</label><input id="a-wa" class="field" inputmode="numeric" autocomplete="username" placeholder="DDD + número" enterkeyhint="next"></div>' +
        '<div><label class="label" for="a-senha">Senha</label><input id="a-senha" class="field" type="password" autocomplete="current-password" placeholder="Mínimo 6 caracteres" enterkeyhint="go"></div>' +
        '<button class="btn btn-primary btn-block" id="a-ok" onclick="enviarAuth()">Entrar</button>' +
        '<button class="btn btn-ghost btn-block" onclick="trocarAuth()">Não tenho conta, quero criar</button>' +
        '<div class="tt-push-slot"></div>' +
        '<p class="ttv4-nota">O WhatsApp serve só para entrar. Nada é enviado sem a sua permissão.</p>' +
      '</div>';
    ['a-wa', 'a-senha'].forEach(function (id) {
      var el = $(id); if (!el) return;
      el.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); if (typeof window.enviarAuth === 'function') window.enviarAuth(); }
      });
    });
    var wa = $('a-wa'); if (wa) setTimeout(function () { wa.focus(); }, 80);
    pintarPush();
  };

  /* ===================== 1. "SUA CONTA" DEPOIS DO LOGIN ===================== */
  if (typeof window.salvarEmojiCliente !== 'function') window.salvarEmojiCliente = function () { toast('Atualize o app para trocar o emoji do perfil.'); };
  if (typeof window.salvarAvatarCliente !== 'function') window.salvarAvatarCliente = function () { toast('Atualize o app para trocar a foto do perfil.'); };

  window.abrirConta = function () {
    var u = window.USUARIO || null;
    if (!u) { if (typeof window.openAuth === 'function') window.openAuth('login'); return; }
    var foto = u.foto ? '<img src="' + esc(midia(u.foto)) + '" alt="">' : esc(u.emoji_perfil || '👤');
    var emojis = ['', '😀', '😎', '🥰', '🐶', '🐱', '🌟', '🍔', '🚲'];
    var sel = $('bairro'), op = sel && sel.selectedOptions ? sel.selectedOptions[0] : null;
    var box = $('conta-body'); if (!box) return;
    box.innerHTML =
      '<div class="ttv4-conta">' +
        '<div class="ttv4-perfil"><div class="ttv4-avatar">' + foto + '</div>' +
          '<div style="min-width:0"><div class="bold">' + esc(u.nome || 'Morador') + '</div><div class="small muted">' + esc(u.whatsapp || '') + '</div></div>' +
        '</div>' +
        '<div class="ttv4-bloco"><div class="ttv4-titulo">Foto ou emoji do perfil</div>' +
          '<div class="ttv4-linha">' +
            '<label class="btn btn-soft btn-sm" for="cliente-avatar-input"><i class="fa-solid fa-camera"></i> Trocar foto</label>' +
            '<input id="cliente-avatar-input" type="file" accept="image/*" class="hidden" onchange="salvarAvatarCliente(event)">' +
            '<select id="cliente-emoji" class="field" aria-label="Emoji do perfil" onchange="salvarEmojiCliente(this.value)">' +
              emojis.map(function (e) { return '<option value="' + e + '"' + ((u.emoji_perfil || '') === e ? ' selected' : '') + '>' + (e || 'Sem emoji') + '</option>'; }).join('') +
            '</select>' +
          '</div>' +
        '</div>' +
        '<div class="ttv4-bloco"><div class="ttv4-titulo">Avisos no celular</div><div class="tt-push-slot"></div></div>' +
        '<div class="ttv4-bloco"><div class="ttv4-titulo">Onde você está</div><div class="small">' + esc(op ? op.textContent : 'Nova Serrana') + '</div></div>' +
        '<button class="btn btn-ghost btn-block" onclick="sairConta()"><i class="fa-solid fa-right-from-bracket"></i> Sair da conta</button>' +
      '</div>';
    var ov = $('conta-ov'); if (ov) ov.classList.remove('hidden');
    pintarPush();
  };

  /* ===================== 3 e 4. PROPAGANDA PAGA NO TOPO ===================== */
  function bannersPagos() {
    var h = home(), vistos = {}, lista = [], hj = hoje();
    (h.anuncios || []).concat(h.avisos || []).forEach(function (b) {
      if (!b || b.ativo === false) return;
      if (!String(b.titulo || '').trim()) return;
      var ini = String(b.inicio || '').slice(0, 10), fim = String(b.ate || b.fim || '').slice(0, 10);
      if (ini && ini > hj) return;
      if (fim && fim < hj) return;
      var k = String(b.id || b.titulo);
      if (vistos[k]) return;
      vistos[k] = 1; lista.push(b);
    });
    return lista;
  }
  function nomeDaLoja(id, b) {
    if (b && b.loja_nome) return b.loja_nome;
    var s = lojas().filter(function (x) { return Number(x.id) === Number(id); })[0];
    return (s && s.name) || 'Trem de Tudo';
  }
  function cardAd(b, i) {
    var loja = Number(b.loja_id) || 0;
    var fundo = b.imagem ? '<img src="' + esc(midia(b.imagem)) + '" alt="" loading="lazy">' : '';
    return '<button type="button" class="ttv4-ad' + (loja ? '' : ' semloja') + '" data-i="' + i + '" onclick="ttv4AbrirAd(' + i + ',' + loja + ')">' +
      '<span class="ttv4-ad-bg">' + fundo + '</span><span class="ttv4-ad-shade"></span>' +
      '<span class="ttv4-ad-body">' +
        '<span class="ttv4-ad-loja"><i class="fa-solid fa-store"></i> ' + esc(nomeDaLoja(loja, b)) + '</span>' +
        '<b class="ttv4-ad-tit">' + esc(b.titulo) + '</b>' +
        (b.texto || b.sub ? '<span class="ttv4-ad-txt">' + esc(b.texto || b.sub) + '</span>' : '') +
        '<span class="ttv4-ad-cta">' + (loja ? 'Ver na loja <i class="fa-solid fa-chevron-right"></i>' : 'Toque para ver mais <i class="fa-solid fa-chevron-right"></i>') + '</span>' +
      '</span></button>';
  }
  function cardAnuncie() {
    return '<button type="button" class="ttv4-ad semloja" data-i="0" onclick="ttv4Anuncie()">' +
      '<span class="ttv4-ad-shade"></span><span class="ttv4-ad-body">' +
      '<span class="ttv4-ad-loja"><i class="fa-solid fa-bullhorn"></i> Espaço livre</span>' +
      '<b class="ttv4-ad-tit">Anuncie seu negócio aqui</b>' +
      '<span class="ttv4-ad-txt">Sua loja no topo do app do bairro, para todo mundo ver.</span>' +
      '<span class="ttv4-ad-cta">Quero anunciar <i class="fa-solid fa-chevron-right"></i></span>' +
      '</span></button>';
  }
  window.ttv4Anuncie = function () { if (typeof window.openParceiros === 'function') window.openParceiros(); };

  var pausaAte = 0;
  function pausar(seg) { pausaAte = Date.now() + (seg || 10) * 1000; }
  window.ttv4AbrirAd = function (i, loja) {
    var box = $('ttv4-ads');
    if (box) {
      var card = box.querySelector('[data-i="' + i + '"]');
      if (card && card.scrollIntoView) { try { card.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (_) {} }
    }
    pausar(12);
    if (Number(loja) > 0) {
      window.__ttDeepLinkLoja = Number(loja);
      if (typeof window.openStore === 'function') window.openStore(Number(loja));
    } else {
      avancar('ttv4-ads');
    }
  };

  var adsHtml = '';
  window.renderDestaque = function () {
    var sec = $('hl-sec'); if (!sec) return;
    if (filtroAtivo()) { sec.classList.add('hidden'); return; }
    var box = $('ttv4-ads');
    if (!box) {
      box = document.createElement('div'); box.id = 'ttv4-ads';
      var hl = $('hl'); if (hl && hl.parentNode) hl.parentNode.insertBefore(box, hl); else sec.appendChild(box);
      ['touchstart', 'mouseenter'].forEach(function (ev) { box.addEventListener(ev, function () { pausar(12); }, { passive: true }); });
    }
    var lista = bannersPagos();
    var html = lista.length ? lista.map(cardAd).join('') : cardAnuncie();
    if (html !== adsHtml) { adsHtml = html; box.innerHTML = html; box.scrollLeft = 0; }
    sec.classList.remove('hidden');
  };

  /* ===================== 3. LOJAS VIP NO LUGAR DE "ANÚNCIOS E LANÇAMENTOS" ===================== */
  function lojasVip() {
    var vip = lojas().filter(function (s) { return s && /vip/i.test(String(s.plan || '') + ' ' + String(s.pacote || '')); });
    if (vip.length) return vip.map(function (s) { return { s: s, selo: 'VIP' }; });
    return lojas().filter(function (s) { return s && /destaque/i.test(String(s.plan || '')); }).map(function (s) { return { s: s, selo: 'Destaque' }; });
  }
  function cardVip(v, i) {
    var s = v.s;
    var capa = s.logo ? '<img src="' + esc(midia(s.logo)) + '" alt="" loading="lazy">' : '<i class="fa-solid ' + icone(s.category) + '"></i>';
    return '<button type="button" class="ttv4-vip" data-i="' + i + '" onclick="openStore(' + Number(s.id) + ')">' +
      '<span class="ttv4-vip-capa">' + capa + '<span class="ttv4-vip-selo"><i class="fa-solid fa-crown"></i> ' + v.selo + '</span></span>' +
      '<span class="ttv4-vip-body"><b>' + esc(s.name) + '</b>' +
        '<span class="ttv4-vip-meta"><i class="fa-solid fa-star"></i> ' + rate(s.rating) + ' · ' + esc(s.category || '') + '</span>' +
        '<span class="ttv4-vip-tags">' +
          (s.open ? '<span class="ok">Aberta</span>' : '<span class="bad">Fechada</span>') +
          (s.fee ? '<span>' + brl(s.fee) + '</span>' : '<span class="free">Frete grátis</span>') +
        '</span>' +
      '</span></button>';
  }
  var vipsHtml = '';
  window.renderPromoBanner = function () {
    var box = $('ttv4-vips'), anchor = $('promo-banner');
    if (!box) {
      if (!anchor || !anchor.parentNode) return;
      box = document.createElement('div'); box.id = 'ttv4-vips';
      anchor.parentNode.insertBefore(box, anchor);
      ['touchstart', 'mouseenter'].forEach(function (ev) { box.addEventListener(ev, function () { pausar(12); }, { passive: true }); });
    }
    if (filtroAtivo()) { box.style.display = 'none'; return; }
    var lista = lojasVip();
    if (!lista.length) { box.style.display = 'none'; box.innerHTML = ''; vipsHtml = ''; return; }
    var html = lista.map(cardVip).join('');
    if (html !== vipsHtml) { vipsHtml = html; box.innerHTML = html; box.scrollLeft = 0; }
    box.style.display = '';
  };

  /* carrossel girando sozinho (para sozinho ao tocar) */
  function avancar(id) {
    var box = $(id); if (!box) return;
    var cards = box.querySelectorAll('[data-i]'); if (cards.length < 2) return;
    var atual = 0, w = box.clientWidth;
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].offsetLeft - box.offsetLeft <= box.scrollLeft + w / 2) atual = i;
    }
    var prox = (atual + 1) % cards.length;
    var alvo = cards[prox].offsetLeft - box.offsetLeft;
    try { box.scrollTo({ left: alvo, behavior: 'smooth' }); } catch (_) { box.scrollLeft = alvo; }
  }
  var tAds = null, tVips = null;
  function iniciarCarrosseis() {
    clearInterval(tAds); clearInterval(tVips);
    if (reduzido()) return;
    tAds = setInterval(function () { if (!document.hidden && Date.now() > pausaAte) avancar('ttv4-ads'); }, 5000);
    tVips = setInterval(function () { if (!document.hidden && Date.now() > pausaAte) avancar('ttv4-vips'); }, 4200);
  }

  /* ===================== 5. CUPONS: BOTÃO DO RODAPÉ E PÁGINA DA LOJA ===================== */
  function buscarCupons(qs) {
    if (!window.API_URL) return Promise.resolve([]);
    return fetch(window.API_URL + '/api/cupons' + (qs || ''))
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { return (d && (d.cupons || d.itens)) || []; });
  }
  function carregarCupons() {
    if (!window.MODO_API || !window.API_URL) return Promise.resolve([]);
    var v = ($('bairro') || {}).value, bairroId = v === 'cidade' ? 0 : (Number(v) || 0);
    return buscarCupons('?bairro_id=' + encodeURIComponent(bairroId))
      .catch(function () { return buscarCupons(''); })
      .catch(function () { return []; })
      .then(function (lista) {
        if (typeof window.setCupons === 'function') window.setCupons(lista);
        else {
          window.CUPONS_PUBLICOS = lista;
          if (typeof window.renderCuponsPublicos === 'function') window.renderCuponsPublicos();
        }
        return lista;
      });
  }
  window.carregarCuponsPublicos = carregarCupons;

  window.openCoupons = function () {
    var el = $('cupons-publicos');
    if (el) {
      el.classList.remove('hidden');
      el.innerHTML = '<h2 class="h2"><i class="fa-solid fa-ticket" style="color:var(--brand)"></i> Cupons</h2><p class="small muted">Buscando cupons...</p>';
      try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) {}
    }
    carregarCupons().then(function (lista) {
      if (!lista.length) toast('Nenhuma loja publicou cupons válidos nesta região.');
      if (el) { try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) {} }
    });
  };

  function cardCupom(c) {
    var desc = c.tipo === 'percentual' ? (Number(c.valor) || 0) + '% OFF' : brl((Number(c.valor) || 0) / 100) + ' OFF';
    return '<div class="ttv4-cupom">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
        '<span class="cod">' + esc(c.codigo) + '</span><span class="des">' + esc(desc) + '</span></div>' +
      (c.titulo ? '<div class="small"><b>' + esc(c.titulo) + '</b></div>' : '') +
      (c.descricao ? '<div class="xs muted">' + esc(c.descricao) + '</div>' : '') +
      (c.pedido_minimo_centavos ? '<div class="xs muted">Pedido mínimo: ' + brl(Number(c.pedido_minimo_centavos) / 100) + '</div>' : '') +
      '<button type="button" class="btn btn-soft btn-xs" data-cod="' + esc(c.codigo) + '">Usar este cupom</button>' +
    '</div>';
  }
  function injetarCuponsLoja(id) {
    var body = $('s-body'); if (!body) return Promise.resolve();
    var antigo = body.querySelector('#ttv4-cupons-loja'); if (antigo) antigo.remove();
    Array.prototype.forEach.call(body.querySelectorAll('section'), function (sec) {
      var h2 = sec.querySelector('h2');
      if (h2 && /Cupons desta loja/i.test(h2.textContent || '')) sec.remove();
    });
    var publicos = (window.CUPONS_PUBLICOS || []).filter(function (c) { return Number(c.loja_id) === Number(id); });
    return buscarCupons('?loja_id=' + encodeURIComponent(id)).catch(function () { return []; }).then(function (daApi) {
      var filtrados = daApi.filter(function (c) { return !c.loja_id || Number(c.loja_id) === Number(id); });
      var mapa = {}, lista = [];
      filtrados.concat(publicos).forEach(function (c) {
        var k = String(c.codigo || '').toUpperCase(); if (!k || mapa[k]) return; mapa[k] = 1; lista.push(c);
      });
      if (!lista.length) return;
      var html = '<section id="ttv4-cupons-loja" class="ttv4-cupons">' +
        '<h2 class="h2"><i class="fa-solid fa-ticket" style="color:var(--brand)"></i> Cupons desta loja</h2>' +
        lista.map(cardCupom).join('') + '</section>';
      var alvo = body.firstElementChild;
      if (alvo && alvo.nextSibling) body.insertAdjacentHTML('beforebegin', html);
      else body.insertAdjacentHTML('afterbegin', html);
      var sec = body.querySelector('#ttv4-cupons-loja'); if (!sec) return;
      Array.prototype.forEach.call(sec.querySelectorAll('[data-cod]'), function (b) {
        b.onclick = function () {
          var cod = b.getAttribute('data-cod');
          window.codigoCupom = cod;
          try { if (navigator.clipboard) navigator.clipboard.writeText(cod); } catch (_) {}
          toast('Cupom ' + cod + ' pronto para usar no pedido.');
        };
      });
    });
  }
  var openStoreBase = window.openStore;
  window.openStore = function (id) {
    var r = typeof openStoreBase === 'function' ? openStoreBase.apply(this, arguments) : null;
    Promise.resolve(r).then(function () { return injetarCuponsLoja(id); }).catch(function () {});
    return r;
  };

  /* ===================== INÍCIO ===================== */
  function iniciar() {
    ['tt-push-btn', 'tt-push-manage', 'tt-push-test'].forEach(function (id) {
      var el = $(id); if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    if (typeof window.render === 'function') window.render();
    else { window.renderDestaque(); window.renderPromoBanner(); }
    iniciarCarrosseis();
    setTimeout(carregarCupons, 600);
    window.addEventListener('tt:login', function () { setTimeout(carregarCupons, 300); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar, { once: true }); else iniciar();
})();
