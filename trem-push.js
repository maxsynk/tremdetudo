/* Trem de Tudo · Web Push (opt-in explícito por dispositivo) */
(function () {
  'use strict';
  var papel = (location.pathname || '').toLowerCase().endsWith('loja.html') ? 'comerciante' :
    (location.pathname || '').toLowerCase().endsWith('entregador.html') ? 'entregador' :
    (location.pathname || '').toLowerCase().endsWith('gestor.html') ? 'gestor' : 'cliente';
  var eventos = ['mensagens', 'pedidos', 'promocoes', 'reengajamento'];
  var timerCarrinho = null;
  function limite(p, ms, msg) {
    return Promise.race([p, new Promise(function (_, reject) { setTimeout(function () { reject(new Error(msg)); }, ms); })]);
  }
  function b64Bytes(s) {
    var x = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (x.length % 4) x += '=';
    return Uint8Array.from(atob(x), function (c) { return c.charCodeAt(0); });
  }
  function toast(msg) { if (typeof window.toast === 'function') window.toast(msg); else alert(msg); }
  function temToken() { return !!(window.api && api.tokenAtual && api.tokenAtual()); }
  async function regAtual() {
    if (!('serviceWorker' in navigator)) throw new Error('Este navegador não suporta notificações Push.');
    var reg = await limite(navigator.serviceWorker.getRegistration(), 7000, 'O navegador demorou para localizar o serviço de notificações. Atualize a página e tente novamente.');
    if (!reg) reg = await limite(navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }), 10000, 'Não consegui preparar as notificações. Verifique a conexão e tente novamente.');
    if (!reg.active) reg = await limite(navigator.serviceWorker.ready, 12000, 'O serviço de notificações ainda não iniciou. Atualize a página e tente novamente.');
    if (!reg || !reg.active) throw new Error('O serviço de notificações não ficou pronto. Atualize a página e tente novamente.');
    return reg;
  }
  function montarBotao() {
    var top = document.querySelector('.topbar'); if (!top || document.getElementById('tt-push-btn')) return;
    var st = document.createElement('style');
    st.textContent = '#tt-push-btn{border:1px solid var(--line);border-radius:999px;padding:5px 8px;background:var(--surface);color:var(--ink);font-size:10px;font-weight:700;white-space:nowrap}#tt-push-btn.ativo{color:var(--brand-text);border-color:var(--brand-line);background:var(--brand-soft)}#tt-push-test{white-space:nowrap}@media(max-width:480px){#tt-push-btn,#tt-push-test{font-size:9px;padding:4px 6px}}';
    document.head.appendChild(st);
    var b = document.createElement('button'); b.id = 'tt-push-btn'; b.type = 'button'; b.innerHTML = '<i class="fa-solid fa-bell"></i> Ativar avisos';
    b.setAttribute('aria-label', 'Ativar notificações do Trem de Tudo');
    b.onclick = ativar; top.appendChild(b);
    var g=document.createElement('button');g.id='tt-push-manage';g.type='button';g.className='btn btn-ghost btn-xs hidden';g.textContent='Gerenciar avisos';g.onclick=gerenciarAvisos;top.appendChild(g);
    atualizarBotao();
    if (papel === 'gestor') {
      var t = document.createElement('button'); t.id = 'tt-push-test'; t.type = 'button'; t.className = 'btn btn-ghost btn-xs hidden';
      t.setAttribute('aria-label','Enviar notificação Push de teste do Gestor');
      t.style.display='none';
      t.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Testar Push';
      t.onclick = async function () {
        t.disabled = true;
        try {
          var r = await api.pushTeste(), s = r && r.resultado || {};
          if (s.aceitas) toast('Teste Push aceito pelo serviço para este dispositivo. Confira as notificações do sistema.');
          else toast('Teste sem entrega: '+(s.sem_inscricao ? 'este dispositivo não tem inscrição ativa.' : 'houve falha no envio.'));
        } catch(e) { toast(e.message||'Não consegui enviar o teste Push.'); }
        finally { t.disabled = false; }
      };
      top.appendChild(t);
      document.addEventListener('tt:gestor-login',function(){if(document.getElementById('tt-push-test')===t){t.style.display='';t.classList.remove('hidden');}});
      document.addEventListener('tt:gestor-logout',function(){if(document.getElementById('tt-push-test')===t){t.style.display='none';t.classList.add('hidden');}});
    } else {
      var presente = document.getElementById('tt-push-test'); if (presente) presente.remove();
    }
  }
  async function atualizarBotao() {
    var b = document.getElementById('tt-push-btn'); if (!b || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    try {
      var reg = await limite(regAtual(), 14000, 'O serviço de notificações não respondeu. Atualize a página e tente novamente.'), sub = await limite(reg.pushManager.getSubscription(), 7000, 'Não consegui consultar a inscrição deste dispositivo.');
      b.classList.toggle('ativo', !!sub);
      b.innerHTML = '<i class="fa-regular fa-bell"></i> Ativar avisos';
      b.disabled = false;
      b.classList.toggle('hidden',!!sub);
      b.setAttribute('aria-label', 'Ativar notificações do Trem de Tudo');
      var ger=document.getElementById('tt-push-manage');if(ger)ger.classList.toggle('hidden',!sub);
      var authAtivar=document.getElementById('auth-push-activate');if(authAtivar)authAtivar.classList.toggle('hidden',!!sub);
      var authGer=document.getElementById('auth-push-manage');if(authGer)authGer.classList.toggle('hidden',!sub);
      var teste = document.getElementById('tt-push-test'); if (teste && papel === 'gestor') teste.classList.toggle('hidden', !sub); if(teste)teste.style.display=(sub&&document.getElementById('painel')&&!document.getElementById('painel').classList.contains('hidden'))?'':'none';
      var authOv=document.getElementById('auth-ov');if(authOv&&!authOv.classList.contains('hidden')){var authAtivar2=document.getElementById('auth-push-activate');if(authAtivar2)authAtivar2.classList.toggle('hidden',!!sub);var authGer2=document.getElementById('auth-push-manage');if(authGer2)authGer2.classList.toggle('hidden',!sub);}
    } catch (e) { b.disabled = false; }
  }
  async function gerenciarAvisos(){
    if(!('serviceWorker' in navigator))return;
    try{
      var reg=await regAtual(),sub=await reg.pushManager.getSubscription();
      if(!sub){await atualizarBotao();return;}
      var ok=confirm('As notificações estão ativas neste dispositivo. Deseja desativá-las?');
      if(!ok)return;
      if(window.api&&api.pushRemover)await api.pushRemover(sub.endpoint);
      await sub.unsubscribe();toast('Notificações desativadas neste dispositivo.');
    }catch(e){toast(e.message||'Não foi possível alterar as notificações.');}
    await atualizarBotao();
  }
  async function ativar() {
    var b = document.getElementById('tt-push-btn'); if (b) b.disabled = true;
    try {
      if (!window.api || !api.on()) throw new Error('Notificações disponíveis quando o app está conectado ao servidor.');
      if (papel !== 'cliente' && !temToken()) throw new Error('Entre no app para ativar as notificações do seu perfil.');
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw new Error('Este navegador não oferece notificações Push.');
      var reg = await limite(regAtual(), 14000, 'O serviço de notificações não respondeu. Atualize a página e tente novamente.'), existente = await limite(reg.pushManager.getSubscription(), 7000, 'Não consegui consultar a inscrição deste dispositivo.');
      if (!existente) {
        var perm = Notification.permission;
        if (perm === 'denied') throw new Error('As notificações estão bloqueadas nas permissões do navegador. Libere-as para este site e tente novamente.');
        if (perm !== 'granted') perm = await limite(Notification.requestPermission(), 60000, 'A permissão não foi respondida. Tente novamente e aceite as notificações do site.');
        if (perm !== 'granted') throw new Error('Permissão não concedida. Você pode ativá-la nas configurações do navegador.');
        var pub = await limite(api.pushChavePublica(), 10000, 'O servidor não respondeu ao consultar a chave Push.');
        if (!pub || !pub.chave_publica) throw new Error('O servidor não está com Push configurado.');
        var sub = await limite(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64Bytes(pub.chave_publica) }), 15000, 'O navegador não concluiu a inscrição Push. Confira as permissões do site.');
        try {
          await limite(api.pushInscrever({ app: papel, subscription: sub.toJSON(), eventos: eventos }), 10000, 'O servidor demorou para salvar esta inscrição.');
        } catch (e) { try { await sub.unsubscribe(); } catch (_) {} throw e; }
        toast('Notificações ativadas neste dispositivo.');
      } else toast('As notificações já estão ativadas neste dispositivo.');
    } catch (e) { toast(e.message || 'Não consegui configurar as notificações.'); }
    finally { if (b) { b.disabled = false; } await atualizarBotao(); }
  }
  function acompanharCarrinho(itens) {
    clearTimeout(timerCarrinho);
    timerCarrinho = setTimeout(async function () {
      if (papel !== 'cliente' || !temToken() || !window.api || !api.on()) return;
      var qtd = (itens || []).reduce(function (n, c) { return n + Math.max(0, Number(c.qty) || 0); }, 0);
      try {
        await api.pushCarrinho(qtd ? { loja_id: itens[0].storeId, itens: qtd } : { itens: 0 });
      } catch (_) {}
    }, 900);
  }
  window.TremPush = { atualizar: atualizarBotao, testar: function () { return api.pushTeste(); }, acompanharCarrinho: acompanharCarrinho, gerenciar: gerenciarAvisos };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarBotao, { once: true }); else montarBotao();
})();
