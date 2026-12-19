/* trem-index-extras.js v2 — aviso do gestor em modal (1 vez por aviso).
   Os destaques e banners agora são desenhados só pelo index.html (função renderDestaque),
   porque a versão antiga deste arquivo substituía a do index e quebrava a tela
   (usava a variável destaqueIdx, que não existe). O index chama window.TremAviso(aviso).
   Incluir no index.html antes de </body>:  <script src="trem-index-extras.js"></script> */
(function () {
  window.abrirMensagensApp = async function(){
    var box=document.getElementById('messages-app-body'),ov=document.getElementById('messages-ov');if(!box||!ov)return;ov.classList.remove('hidden');box.innerHTML='<p class="small muted">Carregando mensagens...</p>';
    if(!window.api||!api.temToken||!api.temToken()){box.innerHTML='<p class="small muted">Entre na sua conta para ver as mensagens e avisos.</p><button class="btn btn-primary btn-block" onclick="closeMessagesApp();openAuth(\'login\')">Entrar</button>';return;}
    try{var d=await api.ir('/api/notificacoes');var ns=(d.notificacoes||[]).slice(0,5);box.innerHTML=ns.length?ns.map(function(n){return '<article class="card stack"><b>'+esc(n.titulo||'Aviso')+'</b><div class="small">'+esc(n.texto||'')+'</div><div class="xs muted">'+esc(n.criado_em||'')+'</div></article>';}).join(''):'<p class="small muted">Você não tem mensagens recentes.</p>';}catch(e){box.innerHTML='<p class="small muted">'+esc(e.message||'Não foi possível carregar mensagens.')+'</p>';}
  };
  window.closeMessagesApp=function(){var x=document.getElementById('messages-ov');if(x)x.classList.add('hidden');};
  var css = document.createElement('style');
  css.textContent =
    '.av-ov{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:18px;animation:avFade .25s both}' +
    '.av-box{width:100%;max-width:420px;max-height:90vh;overflow:auto;background:var(--bg);border-radius:24px;padding:18px;animation:avPop .4s cubic-bezier(.2,1.3,.4,1) both}.av-box img{width:100%;border-radius:16px;margin-bottom:12px;display:block}' +
    '@keyframes avFade{from{opacity:0}to{opacity:1}}@keyframes avPop{from{opacity:0;transform:scale(.9) translateY(16px)}to{opacity:1;transform:none}}' +
    '@media(prefers-reduced-motion:reduce){.av-ov,.av-box{animation:none}}';
  document.head.appendChild(css);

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

  /* o index chama isto a cada carga de /api/inicio. Espera o splash e o instalador saírem. */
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
})();
