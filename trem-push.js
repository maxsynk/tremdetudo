/* ======================================================================
   trem-push.js v3 — Web Push do Trem de Tudo
   - NAO cria mais botao "Ativar avisos" nem "Gerenciar avisos" no topo
     (item 3 do gestor e item 4 do index).
   - O bloco de notificacoes agora vive DENTRO da tela de login de cada
     app e dentro de "Sua conta" (index), sempre embaixo do formulario.
   - Apos o login, o app ativa o Push AUTOMATICAMENTE quando a permissao
     ja foi concedida. Assim o cliente instalado recebe notificacao mesmo
     com o app fechado (padrao Web Push + VAPID, o mesmo mecanismo que
     Mercado Livre/Shopee usam na web).
   - Expoe TremPush.apitoTrem(): o "FUU FUU" de maria-fumaca, que toca
     sempre que o app aberto recebe novidade (item 13).
   ====================================================================== */
(function () {
  'use strict';

  var papel = (location.pathname || '').toLowerCase().indexOf('loja.html') >= 0 ? 'comerciante' :
    (location.pathname || '').toLowerCase().indexOf('entregador.html') >= 0 ? 'entregador' :
    (location.pathname || '').toLowerCase().indexOf('gestor.html') >= 0 ? 'gestor' : 'cliente';
  var eventos = ['mensagens', 'pedidos', 'promocoes', 'reengajamento'];
  var timerCarrinho = null, autoTimer = null, pintando = false;

  /* ---------- utilidades ---------- */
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
  function suportaPush() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }

  async function regAtual() {
    if (!('serviceWorker' in navigator)) throw new Error('Este navegador não suporta notificações Push.');
    var reg = await limite(navigator.serviceWorker.getRegistration(), 7000, 'O navegador demorou para localizar o serviço de notificações. Atualize a página e tente novamente.');
    if (!reg) reg = await limite(navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }), 10000, 'Não consegui preparar as notificações. Confira a conexão e tente de novo.');
    if (!reg.active) reg = await limite(navigator.serviceWorker.ready, 12000, 'O serviço de notificações ainda não iniciou. Atualize a página e tente novamente.');
    if (!reg || !reg.active) throw new Error('O serviço de notificações não ficou pronto. Atualize a página.');
    return reg;
  }

  /* =========================================================
     SOM DE MARIA-FUMACA "FUU FUU" (item 13)
     Duas batidas de apito com vibrato e tom caindo, igual apito
     de trem. Toca com o app aberto (foreground). Em push com o
     app FECHADO o Android/iOS usam o som padrao do aparelho:
     isso e limite do sistema operacional, nenhum site consegue
     trocar o som de uma notificacao em segundo plano.
     ========================================================= */
  var actx = null;
  function apitoTrem(vezes) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var n = Math.max(1, Math.min(4, Number(vezes) || 2));
      for (var v = 0; v < n; v++) {
        var t0 = actx.currentTime + v * 0.85;
        var o = actx.createOscillator(), g = actx.createGain(), lfo = actx.createOscillator(), lg = actx.createGain(), filtro = actx.createBiquadFilter();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(660, t0);
        o.frequency.exponentialRampToValueAtTime(430, t0 + 0.55);
        lfo.frequency.value = 26; lg.gain.value = 20;
        lfo.connect(lg); lg.connect(o.frequency);
        filtro.type = 'lowpass'; filtro.frequency.value = 2200;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.06);
        g.gain.setValueAtTime(0.35, t0 + 0.5);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.66);
        o.connect(filtro); filtro.connect(g); g.connect(actx.destination);
        o.start(t0); o.stop(t0 + 0.7); lfo.start(t0); lfo.stop(t0 + 0.7);
      }
    } catch (_) {}
    try { if (navigator.vibrate) navigator.vibrate([180, 90, 180]); } catch (_) {}
  }

  /* ---------- BLOCO DE NOTIFICACOES (tela de login / conta) ---------- */
  var css = document.createElement('style');
  css.textContent = '.tt-push-b{border:0;border-radius:10px;padding:9px 12px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;flex:none;white-space:nowrap}' +
    '.tt-push-b[data-on]{background:var(--brand,#00C853);color:var(--on-brand,#fff)}' +
    '.tt-push-b[data-off]{background:var(--surface-2,#EFEFEF);color:var(--bad,#C81E1E)}';
  document.head.appendChild(css);

  function blocoHTML() {
    return '<div id="tt-push-bloco" style="display:flex;align-items:center;gap:12px;padding:13px 14px;border:1px solid var(--line,#e5e5e5);border-radius:14px;background:var(--surface,#f7f7f7);margin-top:2px">' +
      '<i class="fa-solid fa-train" style="font-size:20px;color:var(--brand,#00C853);flex:none"></i>' +
      '<div style="min-width:0;flex:1">' +
        '<b style="font-size:13px;color:var(--ink,#111)">Avisos do Trem de Tudo</b>' +
        '<div style="font-size:11.5px;color:var(--muted,#777);line-height:1.35">Pedidos, mensagens e ofertas chegam por notificação, até com o app fechado.</div>' +
      '</div>' +
      '<button type="button" class="tt-push-b" data-on id="auth-push-activate">Ativar</button>' +
      '<button type="button" class="tt-push-b hidden" data-off id="auth-push-manage">Desativar</button>' +
      '<button type="button" class="tt-push-b hidden" id="auth-push-test">Testar</button>' +
    '</div>';
  }

  function visivel(id) {
    var el = document.getElementById(id);
    return !!el && !el.classList.contains('hidden') && el.offsetParent !== null;
  }

  function containerAtual() {
    if (papel === 'cliente') {
      if (visivel('auth-ov')) return document.getElementById('auth-body');
      if (visivel('conta-ov')) return document.getElementById('conta-body');
      return null;
    }
    if (papel === 'gestor') return visivel('bloco-entrar') ? document.getElementById('bloco-entrar') : null;
    if (papel === 'entregador') return visivel('card-login') ? document.getElementById('card-login') : null;
    if (papel === 'comerciante') return visivel('login-card') ? document.getElementById('login-card') : null;
    return null;
  }

  function pintar() {
    if (pintando) return;
    pintando = true;
    try {
      var alvo = containerAtual();
      if (!alvo) return;
      var el = document.getElementById('tt-push-bloco');
      if (el && el.parentNode !== alvo) el.remove();
      if (!document.getElementById('tt-push-bloco')) {
        var tmp = document.createElement('div');
        tmp.innerHTML = blocoHTML();
        el = tmp.firstChild;
        el.querySelector('#auth-push-activate').onclick = function () { ativar(false); };
        el.querySelector('#auth-push-manage').onclick = desativar;
        el.querySelector('#auth-push-test').onclick = testar;
        alvo.appendChild(el);
      }
    } finally { pintando = false; }
  }

  /* ---------- estado da inscricao ---------- */
  async function inscricaoAtual() {
    if (!suportaPush()) return null;
    try {
      var reg = await limite(regAtual(), 12000, '');
      return await limite(reg.pushManager.getSubscription(), 6000, '');
    } catch (_) { return null; }
  }

  async function atualizar() {
    pintar();
    var el = document.getElementById('tt-push-bloco'); if (!el) return;
    var sub = await inscricaoAtual();
    var btA = el.querySelector('#auth-push-activate');
    var btD = el.querySelector('#auth-push-manage');
    var btT = el.querySelector('#auth-push-test');
    if (btA) btA.classList.toggle('hidden', !!sub);
    if (btD) btD.classList.toggle('hidden', !sub);
    if (btT) btT.classList.toggle('hidden', !(sub && papel === 'gestor' && temToken()));
  }

  /* ---------- ativar / desativar / testar ---------- */
  async function ativar(silencioso) {
    var btn = document.getElementById('auth-push-activate');
    if (btn) btn.disabled = true;
    try {
      if (!window.api || !api.on()) throw new Error('Notificações disponíveis quando o app está conectado ao servidor.');
      if (papel !== 'cliente' && !temToken()) throw new Error('Entre no app para ativar as notificações do seu perfil.');
      if (!suportaPush()) throw new Error('Este navegador não oferece notificações Push.');
      var reg = await limite(regAtual(), 14000, 'O serviço de notificações não respondeu. Atualize a página e tente de novo.');
      var sub = await limite(reg.pushManager.getSubscription(), 7000, 'Não consegui consultar a inscrição deste dispositivo.');
      if (!sub) {
        var perm = Notification.permission;
        if (perm === 'denied') throw new Error('As notificações estão bloqueadas no navegador. Libere-as para este site e tente de novo.');
        if (perm !== 'granted') perm = await limite(Notification.requestPermission(), 60000, 'A permissão não foi respondida. Tente de novo e aceite as notificações.');
        if (perm !== 'granted') throw new Error('Permissão não concedida.');
        var pub = await limite(api.pushChavePublica(), 10000, 'O servidor não respondeu ao consultar a chave Push.');
        if (!pub || !pub.chave_publica) throw new Error('O servidor não está com o Push configurado (VAPID). Veja trem-worker-push.js.');
        sub = await limite(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64Bytes(pub.chave_publica) }), 15000, 'O navegador não concluiu a inscrição Push. Confira as permissões do site.');
        try {
          await limite(api.pushInscrever({ app: papel, subscription: sub.toJSON(), eventos: eventos }), 10000, 'O servidor demorou para salvar esta inscrição.');
        } catch (e) { try { await sub.unsubscribe(); } catch (_) {} throw e; }
        toast('Notificações ativadas neste dispositivo.');
      } else if (!silencioso) toast('As notificações já estão ativadas neste dispositivo.');
    } catch (e) {
      if (!silencioso) toast(e.message || 'Não consegui configurar as notificações.');
    } finally {
      if (btn) btn.disabled = false;
      atualizar();
    }
  }

  async function desativar() {
    try {
      var reg = await regAtual();
      var sub = await limite(reg.pushManager.getSubscription(), 7000, '');
      if (!sub) return atualizar();
      if (!confirm('Desativar as notificações neste dispositivo?')) return;
      if (window.api && api.pushRemover) { try { await api.pushRemover(sub.endpoint); } catch (_) {} }
      await sub.unsubscribe();
      toast('Notificações desativadas neste dispositivo.');
    } catch (e) { toast(e.message || 'Não foi possível desativar.'); }
    atualizar();
  }

  async function testar() {
    var t = document.getElementById('auth-push-test');
    if (t) t.disabled = true;
    try {
      var r = await api.pushTeste(), s = (r && r.resultado) || {};
      if (s.aceitas) toast('Teste Push aceito. Confira as notificações do aparelho.');
      else toast('Teste sem entrega: ' + (s.sem_inscricao ? 'este dispositivo não tem inscrição ativa.' : 'houve falha no envio.'));
    } catch (e) { toast(e.message || 'Não consegui enviar o teste Push.'); }
    finally { if (t) t.disabled = false; }
  }

  /* ---------- INSCRICAO AUTOMATICA APOS O LOGIN (item 12) ----------
     Quem ja concedeu permissao fica inscrito sem clicar em nada.
     Quem nunca concedeu ve o botao "Ativar" na propria tela de login. */
  async function autoAtivar() {
    if (!suportaPush() || !window.api || !api.on() || !temToken()) return;
    if (Notification.permission !== 'granted') return;
    var sub = await inscricaoAtual();
    if (!sub) { try { await ativar(true); } catch (_) {} }
  }

  /* ---------- carrinho abandonado (reengajamento) ---------- */
  function acompanharCarrinho(itens) {
    clearTimeout(timerCarrinho);
    timerCarrinho = setTimeout(async function () {
      if (papel !== 'cliente' || !temToken() || !window.api || !api.on() || !api.pushCarrinho) return;
      var qtd = (itens || []).reduce(function (n, c) { return n + Math.max(0, Number(c.qty) || 0); }, 0);
      try { await api.pushCarrinho(qtd ? { loja_id: itens[0].storeId, itens: qtd } : { itens: 0 }); } catch (_) {}
    }, 900);
  }

  /* ---------- inicio ---------- */
  function iniciar() {
    pintar();
    try {
      var mo = new MutationObserver(function () { pintar(); });
      var containers = [];
      if (papel === 'cliente') containers = ['auth-body', 'conta-body'];
      if (papel === 'gestor') containers = ['bloco-entrar'];
      if (papel === 'entregador') containers = ['card-login'];
      if (papel === 'comerciante') containers = ['login-card'];
      containers.forEach(function (id) {
        var el = document.getElementById(id);
        if (el) mo.observe(el, { childList: true });
      });
      ['auth-ov', 'conta-ov', 'bloco-entrar'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) mo.observe(el, { attributes: true, attributeFilter: ['class'] });
      });
    } catch (_) {}

    window.addEventListener('tt:login', function () { atualizar(); setTimeout(autoAtivar, 800); });
    setTimeout(autoAtivar, 4000);
    autoTimer = setInterval(function () { if (!document.hidden) autoAtivar(); }, 60000);
  }

  window.TremPush = {
    atualizar: atualizar,
    ativar: function () { return ativar(false); },
    autoAtivar: autoAtivar,
    testar: function () { return window.api && api.pushTeste ? api.pushTeste() : Promise.reject(new Error('API indisponível.')); },
    acompanharCarrinho: acompanharCarrinho,
    apitoTrem: apitoTrem
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar, { once: true }); else iniciar();
})();