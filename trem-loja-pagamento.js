/* trem-loja-pagamento.js — modal GRANDE no meio da tela quando o cliente avisa "Já paguei".
   Incluir no loja.html antes de </body>, depois do trem-loja-extras.js:
   <script src="trem-loja-pagamento.js"></script> */
(function () {
  var SONECA = {}, aberto = false, audio = null, bipe = null, ocupado = false;
  var R = function (c) { return brl((Number(c) || 0) / 100); };

  var css = document.createElement('style');
  css.textContent = '.pg-ov{position:fixed;inset:0;z-index:9800;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:16px;animation:pgFade .2s both}' +
    '.pg-box{width:100%;max-width:460px;max-height:94vh;overflow:auto;background:var(--bg);border-radius:28px;padding:22px 20px;text-align:center;border:3px solid var(--brand);box-shadow:0 0 0 8px var(--brand-soft);animation:pgPop .45s cubic-bezier(.2,1.4,.4,1) both}' +
    '.pg-ico{width:76px;height:76px;margin:0 auto 10px;border-radius:50%;background:var(--brand);color:var(--on-brand);display:grid;place-items:center;font-size:34px;animation:pgPulse 1.4s ease-in-out infinite}' +
    '.pg-tot{font-size:44px;font-weight:900;line-height:1.1;margin:6px 0}.pg-met{display:inline-flex;gap:6px;align-items:center;padding:6px 14px;border-radius:999px;background:var(--brand-soft);font-weight:800}' +
    '.pg-itens{text-align:left;margin:14px 0;padding:10px 12px;border:1px solid var(--line);border-radius:14px;font-size:14px;max-height:130px;overflow:auto}' +
    '.pg-fila{font-size:12px;font-weight:700;color:var(--muted);margin-bottom:8px}.pg-box .btn{height:56px;font-size:17px;margin-top:10px}' +
    '@keyframes pgFade{from{opacity:0}to{opacity:1}}@keyframes pgPop{from{opacity:0;transform:scale(.85) translateY(24px)}to{opacity:1;transform:none}}' +
    '@keyframes pgPulse{0%,100%{box-shadow:0 0 0 0 var(--brand-soft)}50%{box-shadow:0 0 0 16px transparent}}' +
    '@media(prefers-reduced-motion:reduce){.pg-ov,.pg-box,.pg-ico{animation:none}}';
  document.head.appendChild(css);

  /* o modal antigo ficava dentro da aba Agenda e sumia nas outras abas */
  var velho = document.getElementById('pag-modal'); if (velho) velho.remove();

  function pendentes() {
    var mapa = {}, lista = [], agora = Date.now();
    (window.PEDIDOS || []).forEach(function (p) {
      if (p.pagamento_status !== 'informado' || p.status !== 'Novo Pedido') return;
      var k = String(p.cliente_whatsapp || p.cliente_nome || p.id);
      if (!mapa[k]) { mapa[k] = { chave: k, ids: [], total: 0, itens: [], cliente: p.cliente_nome, pagamento: p.pagamento }; lista.push(mapa[k]); }
      var g = mapa[k]; g.ids.push(p.id); g.total += p.total_centavos || 0; g.itens = g.itens.concat(p.itens || []);
    });
    return lista.filter(function (g) { return !(SONECA[g.chave] > agora); });
  }

  /* som de alerta enquanto o modal estiver aberto */
  function tocar() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      [0, 0.22].forEach(function (d) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = d ? 1175 : 880; o.type = 'sine'; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.0001, audio.currentTime + d); g.gain.exponentialRampToValueAtTime(0.35, audio.currentTime + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + d + 0.18);
        o.start(audio.currentTime + d); o.stop(audio.currentTime + d + 0.2);
      });
    } catch (_) {}
    try { if (navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch (_) {}
  }
  function pararSom() { clearInterval(bipe); bipe = null; }
  ['click', 'touchstart', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function u() { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (_) {} document.removeEventListener(ev, u); }, { once: true });
  });

  function fechar(o) { pararSom(); aberto = false; o.remove(); setTimeout(function () { window.avisarPagamento(); }, 350); }

  async function decidir(g, st, o) {
    if (ocupado) return; ocupado = true;
    var btns = o.querySelectorAll('button'); btns.forEach(function (b) { b.disabled = true; });
    try {
      for (var i = 0; i < g.ids.length; i++) await tremIr('/api/comerciante/pedidos/pagamento', { method: 'POST', body: { pedido_id: g.ids[i], pagamento_status: st } });
      toast(st === 'confirmado' ? 'Pagamento confirmado. Pode preparar o pedido!' : 'Pagamento recusado. Avise o cliente.');
      if (typeof carregarPedidos === 'function') await carregarPedidos();
      fechar(o);
    } catch (e) { toast(e.message || 'Não consegui registrar.'); btns.forEach(function (b) { b.disabled = false; }); }
    ocupado = false;
  }

  window.avisarPagamento = function () {
    if (aberto || window.modoVitrine) return;
    var fila = pendentes(); if (!fila.length) return;
    var g = fila[0]; aberto = true;
    var met = g.pagamento === 'Cartao' ? ['fa-credit-card', 'Cartão (link)'] : ['fa-qrcode', 'Pix'];
    var o = document.createElement('div'); o.className = 'pg-ov'; o.setAttribute('role', 'alertdialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Confirmar pagamento');
    o.innerHTML = '<div class="pg-box">' + (fila.length > 1 ? '<div class="pg-fila">' + fila.length + ' pagamentos aguardando</div>' : '') +
      '<div class="pg-ico"><i class="fa-solid fa-sack-dollar"></i></div><h2 class="h2">Cliente avisou: já paguei!</h2>' +
      '<div class="pg-tot">' + R(g.total) + '</div><span class="pg-met"><i class="fa-solid ' + met[0] + '"></i> ' + met[1] + '</span>' +
      '<p class="small muted" style="margin-top:10px"><b>' + esc(g.cliente || 'Cliente') + '</b> · Pedido #' + g.ids.join(' + #') + '</p>' +
      '<div class="pg-itens">' + (g.itens.length ? g.itens.map(function (i) { return '<div>' + (i.qty || 1) + 'x ' + esc(i.nome) + '</div>'; }).join('') : 'Itens no pedido') + '</div>' +
      '<p class="small muted">Confira no app do banco ou da maquininha antes de liberar.</p>' +
      '<button class="btn btn-primary btn-block" id="pg-ok"><i class="fa-solid fa-circle-check"></i> Pagamento recebido, liberar</button>' +
      '<button class="btn btn-soft btn-block" id="pg-soneca">Ainda não caiu (avisar em 2 min)</button>' +
      '<button class="btn btn-ghost btn-block" id="pg-no" style="height:44px;font-size:14px;color:var(--bad)">Recusar pagamento</button></div>';
    document.body.appendChild(o);
    o.querySelector('#pg-ok').onclick = function () { decidir(g, 'confirmado', o); };
    o.querySelector('#pg-no').onclick = function () { confirmar('Recusar pagamento?', 'O pedido não avança. Fale com o cliente.', 'Recusar').then(function (s) { if (s) decidir(g, 'recusado', o); }); };
    o.querySelector('#pg-soneca').onclick = function () { SONECA[g.chave] = Date.now() + 120000; fechar(o); };
    tocar(); bipe = setInterval(tocar, 4000);
    o.querySelector('#pg-ok').focus();
  };

  /* a tela do lojista nunca atualizava sozinha: busca pedidos novos a cada 15 s */
  setInterval(function () {
    if (document.hidden || !tremTk() || aberto || window.modoVitrine || typeof carregarPedidos !== 'function') return;
    carregarPedidos();
  }, 15000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && tremTk() && typeof carregarPedidos === 'function') carregarPedidos(); });
})();
