/* Trem de Tudo · Web Push v4
   - Sem botões soltos no topo (nem "Ativar avisos", nem "Gerenciar avisos").
   - Os controles aparecem dentro de um bloco com a classe "tt-push-slot"
     (tela de login e tela "Sua conta").
   - Depois do login, o aparelho é inscrito de novo sozinho: é isso que faz a
     notificação chegar com o app fechado e a tela apagada.
   - Som de apito de trem (fúú fúú) para mensagens novas com o app aberto.
   Substitui o trem-push.js antigo. Vale para as 4 telas. */
(function () {
  'use strict';
  var papel = (location.pathname || '').toLowerCase().endsWith('loja.html') ? 'comerciante' :
    (location.pathname || '').toLowerCase().endsWith('entregador.html') ? 'entregador' :
    (location.pathname || '').toLowerCase().endsWith('gestor.html') ? 'gestor' : 'cliente';
  var eventos = ['mensagens', 'pedidos', 'promocoes', 'reengajamento'];
  var timerCarrinho = null, ultimoToken = false, reativando = false, ctxSom = null;

  function limite(p, ms, msg) {
    return Promise.race([p, new Promise(function (_, reject) { setTimeout(function () { reject(new Error(msg)); }, ms); })]);
  }
  function b64Bytes(s) {
    var x = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (x.length % 4) x += '=';
    return Uint8Array.from(atob(x), function (c) { return c.charCodeAt(0); });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(msg) { if (typeof window.toast === 'function') window.toast(msg); else alert(msg); }
  function temToken() { return !!(window.api && api.tokenAtual && api.tokenAtual()); }
  function suportado() { return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window); }

  async function regAtual() {
    if (!('serviceWorker' in navigator)) throw new Error('Este navegador não suporta notificações Push.');
    var reg = await limite(navigator.serviceWorker.getRegistration(), 7000, 'O navegador demorou para localizar o serviço de notificações. Atualize a página e tente de novo.');
    if (!reg) reg = await limite(navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }), 10000, 'Não consegui preparar as notificações. Verifique a conexão e tente de novo.');
    if (!reg.active) reg = await limite(navigator.serviceWorker.ready, 12000, 'O serviço de notificações ainda não iniciou. Atualize a página e tente de novo.');
    if (!reg || !reg.active) throw new Error('O serviço de notificações não ficou pronto. Atualize a página e tente de novo.');
    return reg;
  }
  function inscricao() {
    return regAtual().then(function (reg) {
      return limite(reg.pushManager.getSubscription(), 7000, 'Não consegui consultar a inscrição deste aparelho.');
    });
  }
  function salvar(sub) {
    return limite(api.pushInscrever({ app: papel, subscription: sub.toJSON(), eventos: eventos }), 10000, 'O servidor demorou para salvar esta inscrição.');
  }

  /* ---------- ativar (com gesto do usuário) ---------- */
  async function ativar() {
    try {
      if (!window.api || !api.on()) throw new Error('Notificações disponíveis quando o app está conectado ao servidor.');
      if (!suportado()) throw new Error('Este navegador não oferece notificações Push.');
      if (!temToken()) throw new Error('Entre na sua conta para ativar os avisos.');
      var reg = await limite(regAtual(), 14000, 'O serviço de notificações não respondeu. Atualize a página e tente de novo.');
      var sub = await limite(reg.pushManager.getSubscription(), 7000, 'Não consegui consultar a inscrição deste aparelho.');
      if (!sub) {
        var perm = Notification.permission;
        if (perm === 'denied') throw new Error('As notificações estão bloqueadas nas permissões do navegador. Libere-as para este site e tente de novo.');
        if (perm !== 'granted') perm = await limite(Notification.requestPermission(), 60000, 'A permissão não foi respondida. Tente de novo e aceite as notificações do site.');
        if (perm !== 'granted') throw new Error('Permissão não concedida. Você pode liberá-la nas configurações do navegador.');
        var pub = await limite(api.pushChavePublica(), 10000, 'O servidor não respondeu ao consultar a chave Push.');
        if (!pub || !pub.chave_publica) throw new Error('O servidor não está com Push configurado (chave pública ausente).');
        sub = await limite(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64Bytes(pub.chave_publica) }), 15000, 'O navegador não concluiu a inscrição Push. Confira as permissões do site.');
      }
      try { await salvar(sub); } catch (e) { toast(e.message || 'Inscrição criada, mas o servidor não confirmou o cadastro.'); }
      toast('Avisos ativados neste aparelho.');
      return true;
    } catch (e) {
      toast(e.message || 'Não consegui configurar as notificações.');
      return false;
    } finally { pintar(); }
  }

  /* ---------- gerenciar (desligar) ---------- */
  async function gerenciar() {
    try {
      var sub = await inscricao();
      if (!sub) { toast('Os avisos ainda não estão ativos neste aparelho.'); return; }
      if (!confirm('Os avisos estão ativos neste aparelho. Deseja desativar?')) return;
      try { if (window.api && api.pushRemover) await api.pushRemover(sub.endpoint); } catch (_) {}
      await sub.unsubscribe();
      toast('Avisos desativados neste aparelho.');
    } catch (e) { toast(e.message || 'Não foi possível alterar as notificações.'); }
    pintar();
  }

  /* ---------- reativar sozinho depois do login (a peça que faltava) ----------
     Não pede permissão: só age se a pessoa já autorizou. Garante que o servidor
     tem o endereço deste aparelho, inclusive depois de reinstalar o app. */
  async function reativar() {
    if (reativando) return;
    reativando = true;
    try {
      if (!window.api || !api.on() || !suportado() || !temToken()) return;
      if (Notification.permission !== 'granted') return;
      var reg = await limite(regAtual(), 14000, 'Serviço de notificações não respondeu.');
      var sub = await limite(reg.pushManager.getSubscription(), 7000, 'Sem resposta ao consultar a inscrição.');
      if (!sub) {
        var pub = await limite(api.pushChavePublica(), 10000, 'Sem chave pública.');
        if (!pub || !pub.chave_publica) return;
        sub = await limite(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64Bytes(pub.chave_publica) }), 15000, 'Inscrição não concluída.');
      }
      try { await salvar(sub); } catch (_) {}
    } catch (e) { try { console.warn('[push] reativar:', e && e.message); } catch (_) {} }
    finally { reativando = false; pintar(); }
  }

  /* ---------- bloco visual (.tt-push-slot) ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.tt-push-slot{margin-top:4px}' +
    '.tt-push-on,.tt-push-off{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px;border:1px solid var(--line,#e5e5e5);border-radius:14px;background:var(--surface,#f7f7f7);font-size:13px;line-height:1.35}' +
    '.tt-push-on{border-color:var(--brand-line,#B3EFCB);background:var(--brand-soft,#E6F9EE)}' +
    '.tt-push-on i{color:var(--brand,#00C853)}.tt-push-off i{color:var(--muted,#6E6E6E)}' +
    '.tt-push-on span,.tt-push-off span{flex:1 1 160px;min-width:0}' +
    '.tt-push-on .btn,.tt-push-off .btn{flex:none}';
  document.head.appendChild(css);

  function pintar() {
    var slots = document.querySelectorAll('.tt-push-slot');
    if (!slots.length) return;
    var lista = Array.prototype.slice.call(slots);
    if (!suportado()) {
      lista.forEach(function (s) { s.innerHTML = '<div class="tt-push-off"><span>Este navegador não oferece notificações Push.</span></div>'; });
      return;
    }
    if (!temToken()) {
      lista.forEach(function (s) { s.innerHTML = '<div class="tt-push-off"><span>Entre na sua conta para ativar os avisos no celular.</span></div>'; });
      return;
    }
    inscricao().then(function (sub) {
      lista.forEach(function (slot) {
        slot.innerHTML = sub
          ? '<div class="tt-push-on"><i class="fa-solid fa-bell"></i><span>Avisos ativos neste aparelho, mesmo com a tela apagada.</span><button type="button" class="btn btn-ghost btn-xs" data-tt="gerenciar">Gerenciar avisos</button></div>'
          : '<div class="tt-push-off"><i class="fa-regular fa-bell"></i><span>Receba avisos no celular, mesmo com a tela apagada.</span><button type="button" class="btn btn-primary btn-xs" data-tt="ativar">Ativar avisos</button></div>';
        var a = slot.querySelector('[data-tt="ativar"]'); if (a) a.onclick = ativar;
        var g = slot.querySelector('[data-tt="gerenciar"]'); if (g) g.onclick = gerenciar;
      });
    }).catch(function (e) {
      lista.forEach(function (s) { s.innerHTML = '<div class="tt-push-off"><span>' + esc(e.message || 'Não foi possível verificar as notificações.') + '</span></div>'; });
    });
  }

  /* ---------- nada de botões no topo ---------- */
  function limparTopo() {
    ['tt-push-btn', 'tt-push-manage'].forEach(function (id) {
      var el = document.getElementById(id); if (el && el.parentNode) el.parentNode.removeChild(el);
    });
  }
  /* nas telas de lojista, entregador e gestor o bloco entra no cartão de login */
  function garantirSlotLogin() {
    if (papel === 'cliente') return;
    var wa = document.getElementById('l-wa'); if (!wa) return;
    var card = wa.closest ? wa.closest('.card') : null;
    if (!card || card.querySelector('.tt-push-slot')) return;
    var slot = document.createElement('div'); slot.className = 'tt-push-slot'; card.appendChild(slot);
  }

  /* ---------- botão de teste do Gestor (só depois do login) ---------- */
  function montarTesteGestor() {
    if (papel !== 'gestor' || document.getElementById('tt-push-test')) return;
    var top = document.querySelector('.topbar'); if (!top) return;
    var t = document.createElement('button'); t.id = 'tt-push-test'; t.type = 'button'; t.className = 'btn btn-ghost btn-xs hidden';
    t.setAttribute('aria-label', 'Enviar notificação Push de teste do Gestor');
    t.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Testar Push';
    t.onclick = async function () {
      t.disabled = true;
      try {
        if (!temToken()) throw new Error('Entre novamente no Gestor para enviar o teste.');
        if (!await ativar()) throw new Error('Não foi possível registrar este aparelho no Gestor. Confira a permissão de notificações e tente de novo.');
        var r;
        try { r = await api.pushTeste(); }
        catch (e1) {
          if (e1.status === 403) { try { r = await api.ir('/api/gestor/push/teste', { method: 'POST', body: {} }); } catch (_) { throw e1; } }
          else throw e1;
        }
        var s = (r && r.resultado) || r || {};
        if (s.aceitas) toast('Teste aceito pelo serviço de Push para este aparelho. Confira as notificações do sistema.');
        else toast('Teste sem entrega: ' + (s.sem_inscricao ? 'este aparelho não tem inscrição ativa.' : 'houve falha no envio.'));
      } catch (e) {
        if (e.status === 403 || /somente o gestor/i.test(e.message || '')) {
          toast('A sessão atual não foi reconhecida como Gestor pelo servidor. Saia do Gestor, entre novamente e reative os avisos neste aparelho.');
        } else toast(e.message || 'Não consegui enviar o teste Push.');
      }
      finally { t.disabled = false; }
    };
    top.appendChild(t);
    document.addEventListener('tt:gestor-login', function () { t.classList.remove('hidden'); });
    document.addEventListener('tt:gestor-logout', function () { t.classList.add('hidden'); });
  }

  /* ---------- som de maria-fumaça: "fúú fúú" ---------- */
  function apitoTrem() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var ctx = ctxSom || (ctxSom = new AC());
      if (ctx.state === 'suspended') ctx.resume();
      var t0 = ctx.currentTime + 0.03;
      [0, 0.44].forEach(function (ini, i) {
        var dur = i === 0 ? 0.34 : 0.66, f = i === 0 ? 880 : 830;
        var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
        var lfo = ctx.createOscillator(), lg = ctx.createGain();
        o1.type = 'triangle'; o2.type = 'sine';
        o1.frequency.setValueAtTime(f, t0 + ini); o1.frequency.linearRampToValueAtTime(f * 0.8, t0 + ini + dur);
        o2.frequency.setValueAtTime(f * 1.5, t0 + ini); o2.frequency.linearRampToValueAtTime(f * 1.2, t0 + ini + dur);
        lfo.frequency.value = 9; lg.gain.value = 16; lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
        g.gain.setValueAtTime(0.0001, t0 + ini);
        g.gain.exponentialRampToValueAtTime(0.2, t0 + ini + 0.05);
        g.gain.setValueAtTime(0.2, t0 + ini + dur - 0.1);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + ini + dur);
        o1.connect(g); o2.connect(g); g.connect(ctx.destination);
        o1.start(t0 + ini); o2.start(t0 + ini); lfo.start(t0 + ini);
        o1.stop(t0 + ini + dur + 0.03); o2.stop(t0 + ini + dur + 0.03); lfo.stop(t0 + ini + dur + 0.03);
      });
      if (navigator.vibrate) navigator.vibrate([140, 90, 260]);
    } catch (_) {}
  }

  /* ---------- carrinho abandonado ---------- */
  function acompanharCarrinho(itens) {
    clearTimeout(timerCarrinho);
    timerCarrinho = setTimeout(async function () {
      if (papel !== 'cliente' || !temToken() || !window.api || !api.on()) return;
      var qtd = (itens || []).reduce(function (n, c) { return n + Math.max(0, Number(c.qty) || 0); }, 0);
      try { await api.pushCarrinho(qtd ? { loja_id: itens[0].storeId, itens: qtd } : { itens: 0 }); } catch (_) {}
    }, 900);
  }

  window.TremPush = {
    ativar: ativar, gerenciar: gerenciar, reativar: reativar, pintar: pintar, atualizar: pintar,
    apitoTrem: apitoTrem, acompanharCarrinho: acompanharCarrinho,
    testar: function () { return api.pushTeste(); }
  };

  function iniciar() {
    limparTopo(); garantirSlotLogin(); montarTesteGestor(); pintar();
    var n = 0, vigia = setInterval(function () {
      limparTopo(); garantirSlotLogin(); pintar();
      var t = temToken(); if (t && !ultimoToken) reativar(); ultimoToken = t;
      if (++n > 15) clearInterval(vigia);
    }, 2500);
    setInterval(function () { var t = temToken(); if (t && !ultimoToken) reativar(); ultimoToken = t; }, 4000);
    if (temToken()) reativar();
    document.addEventListener('visibilitychange', function () { if (!document.hidden && temToken()) reativar(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar, { once: true }); else iniciar();
})();
