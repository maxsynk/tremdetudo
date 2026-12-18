/* Trem de Tudo · Web Push (opt-in explícito por dispositivo) */
(function () {
  'use strict';
  var papel = (location.pathname || '').toLowerCase().endsWith('loja.html') ? 'comerciante' :
    (location.pathname || '').toLowerCase().endsWith('entregador.html') ? 'entregador' :
    (location.pathname || '').toLowerCase().endsWith('gestor.html') ? 'gestor' : 'cliente';
  var eventos = ['mensagens', 'pedidos', 'promocoes', 'reengajamento'];
  var timerCarrinho = null;
  function b64Bytes(s) {
    var x = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (x.length % 4) x += '=';
    return Uint8Array.from(atob(x), function (c) { return c.charCodeAt(0); });
  }
  function toast(msg) { if (typeof window.toast === 'function') window.toast(msg); else alert(msg); }
  function temToken() { return !!(window.api && api.tokenAtual && api.tokenAtual()); }
  function regAtual() { return navigator.serviceWorker.ready; }
  function montarBotao() {
    var top = document.querySelector('.topbar'); if (!top || document.getElementById('tt-push-btn')) return;
    var st = document.createElement('style');
    st.textContent = '#tt-push-btn{border:1px solid var(--line);border-radius:999px;padding:7px 10px;background:var(--surface);color:var(--ink);font-size:11px;font-weight:700;white-space:nowrap}#tt-push-btn.ativo{color:var(--brand-text);border-color:var(--brand-line);background:var(--brand-soft)}';
    document.head.appendChild(st);
    var b = document.createElement('button'); b.id = 'tt-push-btn'; b.type = 'button'; b.innerHTML = '<i class="fa-solid fa-bell"></i> Ativar avisos';
    b.setAttribute('aria-label', 'Ativar notificações do Trem de Tudo');
    b.onclick = alternar; top.appendChild(b); atualizarBotao();
  }
  async function atualizarBotao() {
    var b = document.getElementById('tt-push-btn'); if (!b || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    try {
      var reg = await regAtual(), sub = await reg.pushManager.getSubscription();
      b.classList.toggle('ativo', !!sub);
      b.innerHTML = sub ? '<i class="fa-solid fa-bell"></i> Avisos ativos' : '<i class="fa-regular fa-bell"></i> Ativar avisos';
      b.setAttribute('aria-label', sub ? 'Desativar notificações do Trem de Tudo' : 'Ativar notificações do Trem de Tudo');
    } catch (_) {}
  }
  async function alternar() {
    var b = document.getElementById('tt-push-btn'); if (b) b.disabled = true;
    try {
      if (!window.api || !api.on()) throw new Error('Notificações disponíveis quando o app está conectado ao servidor.');
      if (papel !== 'cliente' && !temToken()) throw new Error('Entre no app para ativar as notificações do seu perfil.');
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw new Error('Este navegador não oferece notificações Push.');
      var reg = await regAtual(), existente = await reg.pushManager.getSubscription();
      if (existente) {
        await api.pushRemover(existente.endpoint); await existente.unsubscribe();
        toast('Notificações desativadas neste dispositivo.');
      } else {
        var perm = Notification.permission;
        if (perm !== 'granted') perm = await Notification.requestPermission();
        if (perm !== 'granted') throw new Error('Permissão não concedida. Você pode ativá-la nas configurações do navegador.');
        var pub = await api.pushChavePublica();
        var sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64Bytes(pub.chave_publica) });
        await api.pushInscrever({ app: papel, subscription: sub.toJSON(), eventos: eventos });
        toast('Notificações ativadas neste dispositivo.');
      }
    } catch (e) { toast(e.message || 'Não consegui configurar as notificações.'); }
    finally { if (b) b.disabled = false; atualizarBotao(); }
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
  window.TremPush = { atualizar: atualizarBotao, testar: function () { return api.pushTeste(); }, acompanharCarrinho: acompanharCarrinho };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarBotao, { once: true }); else montarBotao();
})();
