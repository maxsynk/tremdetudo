/* trem-index-extras.js — Destaque do Dia com 2 anúncios por vez, banners do gestor e aviso em modal.
   Incluir no index.html antes de </body>:  <script src="trem-index-extras.js"></script> */
(function () {
  var BANNERS = [];
  var css = document.createElement('style');
  css.textContent = '.hl2-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;animation:hlIn .45s both}.hl2-grid.um{grid-template-columns:1fr}' +
    '.hl2{position:relative;min-height:168px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;padding:12px;overflow:hidden;background-size:cover;background-position:center}' +
    '.hl2 .nm{font-weight:800;font-size:15px;line-height:1.2;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.hl2 .btn{height:36px;font-size:13px;padding:0 12px}' +
    '.hl2.ban::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.72))}.hl2.ban>*{position:relative}' +
    '.hl2 .hl-selo{font-size:10px;padding:3px 8px;align-self:flex-start}' +
    '.av-ov{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:18px;animation:avFade .25s both}' +
    '.av-box{width:100%;max-width:420px;max-height:90vh;overflow:auto;background:var(--bg);border-radius:24px;padding:18px;animation:avPop .4s cubic-bezier(.2,1.3,.4,1) both}.av-box img{width:100%;border-radius:16px;margin-bottom:12px;display:block}' +
    '@keyframes hlIn{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:none}}@keyframes avFade{from{opacity:0}to{opacity:1}}@keyframes avPop{from{opacity:0;transform:scale(.9) translateY(16px)}to{opacity:1;transform:none}}' +
    '@media(prefers-reduced-motion:reduce){.hl2-grid,.av-ov,.av-box{animation:none}}';
  document.head.appendChild(css);

  var API = function () { return (typeof API_URL !== 'undefined' ? API_URL : ''); };

  /* junta lojas em destaque e banners do gestor, intercalados */
  window.montarDestaques = function () {
    var lojas = LOJAS.filter(function (s) { return isHighlight(s); })
      .sort(function (a, b) { return (b.open - a.open) || ((b.rating || 0) - (a.rating || 0)) || (a.id - b.id); })
      .map(function (s) { return { k: 'l', s: s }; });
    var bans = BANNERS.map(function (b) { return { k: 'b', b: b }; }), out = [];
    for (var i = 0; i < Math.max(lojas.length, bans.length); i++) { if (lojas[i]) out.push(lojas[i]); if (bans[i]) out.push(bans[i]); }
    DESTAQUES = out;
    if (destaqueIdx >= DESTAQUES.length) destaqueIdx = 0;
  };

  function cartao(it) {
    if (it.k === 'l') {
      var s = it.s;
      return '<div class="hl-dia hl2" role="button" tabindex="0" onclick="openStore(' + s.id + ')" onkeydown="if(event.key===\'Enter\'){openStore(' + s.id + ')}">' +
        '<span class="hl-selo"><i class="fa-solid fa-star"></i> Destaque</span>' +
        '<div class="row" style="gap:8px">' + marcaDaLoja(s, 'marca') + '<div class="grow" style="min-width:0"><div class="nm">' + esc(s.name) + '</div><div class="xs">' + esc(s.category || '') + '</div></div></div>' +
        '<div class="xs row" style="gap:10px"><span><i class="fa-solid fa-clock"></i> ' + esc(String(s.time || '30 min').split(' - ')[0]) + '</span><span><i class="fa-solid fa-motorcycle"></i> ' + (s.fee ? brl(s.fee) : 'Grátis') + '</span></div>' +
        '<span class="btn btn-block">' + (s.open ? 'Ver a loja' : 'Fechada agora') + '</span></div>';
    }
    var b = it.b, abre = b.loja_id ? 'openStore(' + b.loja_id + ')' : '';
    var rot = { promocao: 'Promoção', oferta: 'Oferta', destaque: 'Destaque', propaganda: 'Patrocinado' }[b.tipo] || 'Anúncio';
    return '<div class="hl-dia hl2' + (b.imagem ? ' ban' : '') + '" ' + (abre ? 'role="button" tabindex="0" onclick="' + abre + '"' : '') + (b.imagem ? ' style="background-image:url(\'' + esc(midia(b.imagem)) + '\')"' : '') + '>' +
      '<span class="hl-selo"><i class="fa-solid fa-bullhorn"></i> ' + rot + '</span><div><div class="nm">' + esc(b.titulo) + '</div>' + (b.texto ? '<div class="xs">' + esc(b.texto) + '</div>' : '') + '</div>' +
      (b.loja_nome ? '<span class="btn btn-block">' + esc(b.loja_nome) + '</span>' : '') + '</div>';
  }

  /* 2 anúncios por vez: divide o banner em duas metades */
  window.renderDestaque = function () {
    var sec = $('hl-sec'), caixa = $('hl'), dots = $('hl-dots');
    if (!sec || !caixa) return;
    if (($('q').value || '').trim()) { sec.classList.add('hidden'); return; }
    montarDestaques();
    var n = DESTAQUES.length;
    if (!n) { sec.classList.add('hidden'); return; }
    if (destaqueIdx % 2) destaqueIdx -= 1;
    var par = [DESTAQUES[destaqueIdx]];
    if (n > 1) par.push(DESTAQUES[(destaqueIdx + 1) % n]);
    var bairro = ($('bairro-label') || {}).textContent || '';
    $('hl-titulo').textContent = 'Destaque do dia' + (bairro ? ' em ' + bairro : '');
    caixa.innerHTML = '<div class="hl2-grid' + (par.length < 2 ? ' um' : '') + '">' + par.map(cartao).join('') + '</div>';
    var paginas = Math.ceil(n / 2);
    dots.innerHTML = paginas > 1 ? Array.apply(null, Array(paginas)).map(function (_, i) {
      return '<button class="hl-dot ' + (i === destaqueIdx / 2 ? 'on' : '') + '" onclick="irDestaque(' + i + ')" aria-label="Página ' + (i + 1) + ' de ' + paginas + '"></button>'; }).join('') : '';
    sec.classList.remove('hidden');
  };
  window.irDestaque = function (i) { destaqueIdx = i * 2; pausarDestaque(12); renderDestaque(); };
  window.outroDestaque = function () {
    if (DESTAQUES.length < 3) { toast('Estes são os destaques de agora.'); return; }
    destaqueIdx = (destaqueIdx + 2) % DESTAQUES.length; pausarDestaque(15); renderDestaque();
  };
  window.iniciarDestaque = function () {
    clearInterval(destaqueTimer);
    var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, caixa = $('hl');
    if (caixa) {
      caixa.addEventListener('mouseenter', function () { destaquePausa = Date.now() + 600000; });
      caixa.addEventListener('mouseleave', function () { destaquePausa = 0; });
      caixa.addEventListener('touchstart', function () { pausarDestaque(20); }, { passive: true });
    }
    if (reduz) return;
    destaqueTimer = setInterval(function () {
      if (document.hidden || Date.now() < destaquePausa || DESTAQUES.length < 3) return;
      destaqueIdx = (destaqueIdx + 2) % DESTAQUES.length; renderDestaque();
    }, 6000);
  };

  /* aviso do gestor em modal, 1 vez por aviso */
  function mostrarAviso(a) {
    var vistos = []; try { vistos = JSON.parse(localStorage.getItem('trem-avisos-visto') || '[]'); } catch (_) {}
    if (!a || vistos.indexOf(a.id) >= 0) return;
    var o = document.createElement('div'); o.className = 'av-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<div class="av-box">' + (a.imagem ? '<img src="' + esc(midia(a.imagem)) + '" alt="">' : '') +
      (a.titulo ? '<h2 class="h2">' + esc(a.titulo) + '</h2>' : '') + (a.texto ? '<p style="margin:8px 0 14px">' + esc(a.texto) + '</p>' : '') +
      '<button class="btn btn-primary btn-block">Entendi</button></div>';
    var fim = function () { vistos.push(a.id); try { localStorage.setItem('trem-avisos-visto', JSON.stringify(vistos.slice(-30))); } catch (_) {} o.remove(); };
    o.querySelector('button').onclick = fim;
    o.addEventListener('click', function (e) { if (e.target === o) fim(); });
    document.body.appendChild(o);
  }

  var primeira = true;
  function carregar() {
    if (!API()) return;
    var sel = $('bairro'), b = sel ? Number(sel.value) || 0 : 0;
    fetch(API() + '/api/inicio?bairro_id=' + b).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) return;
      BANNERS = d.banners || [];
      try { renderDestaque(); } catch (_) {}
      if (primeira) { primeira = false; setTimeout(function () { mostrarAviso(d.aviso); }, 7000); } // depois do splash
    }).catch(function () {});
  }
  setTimeout(carregar, 1200);
  setInterval(function () { if (!document.hidden) carregar(); }, 90000);
  document.addEventListener('change', function (e) { if (e.target && e.target.id === 'bairro') setTimeout(carregar, 400); });
})();
