/* trem-gestor-extras.js — abas Financeiro, Divulgação, Mensagens e Repasses do gestor.
   Incluir no gestor.html antes de </body>:  <script src="trem-gestor-extras.js"></script> */
(function () {
  var PAC = { prof:'Profissional (serviços)', destaque_serv:'Destaque (serviços)', vitrine:'Vitrine', cheia:'Loja Cheia', vip:'Shopping VIP' };
  var PAC_DESC = { prof:'Página de serviços, cadastro de serviços e horários para receber agendamentos.', destaque_serv:'Recursos do Profissional com posição de destaque na vitrine de serviços.', vitrine:'Presença básica no catálogo do bairro para apresentar a loja e seus produtos.', cheia:'Catálogo de produtos ampliado para divulgar uma variedade maior de itens.', vip:'Maior destaque no catálogo e recursos de visibilidade do pacote Shopping VIP.' };
  var TIPO_PAC = { agenda:['prof','destaque_serv'], pedido:['vitrine','cheia','vip'] };
  var LJ = [], conversa = 0, imgBanner = null, imgAviso = null;
  var R = function (c) { return brl((Number(c) || 0) / 100); };
  var D = function (s) { return s ? String(s).slice(0, 10).split('-').reverse().join('/') : '-'; };
  var go = async function (f) { try { return await f(); } catch (e) { toast(e.message || 'Falha.'); } };
  var optLojas = function (todas) { return (todas ? '<option value="todas">Todas as lojas</option>' : '') + LJ.map(function (l) { return '<option value="' + l.id + '">' + esc(l.nome) + '</option>'; }).join(''); };

  var css = document.createElement('style');
  css.textContent = '.gx-kpis{display:grid;grid-template-columns:1fr 1fr;gap:10px}.gx-kpi{border:1px solid var(--line);border-radius:14px;padding:12px;background:var(--card);animation:gxIn .35s both}.gx-kpi b{display:block;font-size:20px}' +
    '.gx-chat{max-height:280px;overflow:auto;display:flex;flex-direction:column;gap:6px;padding:4px 0}.gx-b{max-width:82%;padding:8px 12px;border-radius:14px;font-size:14px;animation:gxIn .25s both}.gx-b.l{background:var(--surface);align-self:flex-start}.gx-b.g{background:var(--brand);color:var(--on-brand);align-self:flex-end}' +
    '.gx-th{width:100%;max-height:120px;object-fit:cover;border-radius:12px;margin-top:8px}@keyframes gxIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){.gx-kpi,.gx-b{animation:none}}';
  document.head.appendChild(css);

  var tabs = $('tabs'), ref = $('tab-nova');
  [['fin', 'Financeiro', 'fa-wallet'], ['div', 'Divulgação', 'fa-bullhorn'], ['msg', 'Conversas', 'fa-comments'], ['rep', 'Repasses', 'fa-money-bill-transfer'], ['auto', 'Automações', 'fa-bolt']].forEach(function (t) {
    var b = document.createElement('button'); b.dataset.tab = t[0]; b.innerHTML = '<i class="fa-solid ' + t[2] + '"></i> ' + t[1];
    b.setAttribute('onclick', "trocarTab('" + t[0] + "')"); tabs.appendChild(b);
    var s = document.createElement('section'); s.id = 'tab-' + t[0]; s.className = 'stack hidden'; ref.parentNode.appendChild(s);
  });
  var ABAS = ['lojas', 'entregadores', 'bairro', 'nova', 'fin', 'div', 'msg', 'rep', 'auto'];
  window.trocarTab = function (t) {
    ABAS.forEach(function (x) { var e = $('tab-' + x); if (e) e.classList.toggle('hidden', x !== t); });
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === t); });
    if (modoVitrine) return;
    ({ fin: pintarFin, div: pintarDiv, msg: pintarMsg, rep: pintarRep, auto: pintarAuto })[t] && ({ fin: pintarFin, div: pintarDiv, msg: pintarMsg, rep: pintarRep, auto: pintarAuto })[t]();
  };
  async function lojas() { var d = await tremIr('/api/gestor/lojas'); LJ = d.lojas || []; return LJ; }

  /* ---------- FINANCEIRO ---------- */
  async function pintarFin() {
    var box = $('tab-fin'); box.innerHTML = '<p class="small muted">Carregando...</p>';
    await go(async function () {
      await lojas();
      var f = await tremIr('/api/gestor/financeiro'), pr = (await tremIr('/api/gestor/precos')).precos, n = f.lojas || {};
      var h = '<div class="gx-kpis">' +
        '<div class="gx-kpi"><span class="small muted">Recebido no mês</span><b>' + R(f.receita_mes_centavos) + '</b></div>' +
        '<div class="gx-kpi"><span class="small muted">Total recebido</span><b>' + R(f.receita_total_centavos) + '</b></div>' +
        '<div class="gx-kpi"><span class="small muted">Pagantes / em teste</span><b>' + (n.ativas || 0) + ' / ' + (n.teste || 0) + '</b></div>' +
        '<div class="gx-kpi"><span class="small muted">Bloqueadas</span><b style="color:var(--bad)">' + (n.bloqueadas || 0) + '</b></div></div>';
      h += '<div class="card"><b>Vencendo em breve</b>' + ((f.vencendo || []).length ? f.vencendo.map(function (l) {
        return '<div class="row between sep"><span>' + esc(l.nome) + '</span><span class="tag">' + D(l.assinatura_ate || l.trial_ate) + '</span></div>'; }).join('') : '<p class="small muted">Nada vencendo nos próximos dias.</p>') + '</div>';
      h += '<div class="card stack"><b>Registrar pagamento / liberar loja</b>' +
        '<select id="fx-loja" class="field" onchange="fxPacotes()">' + optLojas() + '</select>' +
        '<select id="fx-pac" class="field"></select>' +
        '<div class="row"><input id="fx-meses" class="field" type="number" min="1" max="12" value="1" placeholder="Meses"><input id="fx-valor" class="field" inputmode="decimal" placeholder="Valor (vazio = tabela)"></div>' +
        '<input id="fx-obs" class="field" placeholder="Observação (ex: Pix recebido)">' +
        '<button class="btn btn-primary btn-block" onclick="fxPagar()">Ativar pacote</button>' +
        '<div class="row"><input id="fx-dias" class="field" type="number" min="1" max="60" value="7" placeholder="Dias de teste"><button class="btn btn-soft btn-xs" onclick="fxTeste()">Dar teste</button></div><div class="xs muted">O gestor escolhe quantos dias de teste conceder à loja selecionada acima.</div></div>';
      h += '<div class="card stack"><b>Valores e o que cada pacote oferece (R$/mês)</b>' + Object.keys(PAC).map(function (k) {
        return '<div style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="row"><label class="grow small" for="pr-' + k + '"><b>' + PAC[k] + '</b></label><input id="pr-' + k + '" class="field" style="max-width:120px" inputmode="decimal" value="' + ((pr[k] || 0) / 100).toFixed(2).replace('.', ',') + '"></div><div class="xs muted">' + PAC_DESC[k] + '</div></div>'; }).join('') +
        '<button class="btn btn-primary btn-block" onclick="fxPrecos()">Salvar valores</button></div>';
      h += '<div class="card"><b>Últimos pagamentos</b>' + ((f.ultimas || []).length ? f.ultimas.map(function (m) {
        return '<div class="row between sep"><div><b class="small">' + esc(m.loja_nome) + '</b><div class="xs muted">' + (PAC[m.pacote] || m.pacote) + ' · até ' + D(m.validade_ate) + '</div></div><b>' + R(m.valor_centavos) + '</b></div>'; }).join('') : '<p class="small muted">Nenhum pagamento registrado.</p>') + '</div>';
      box.innerHTML = h; fxPacotes();
    });
  }
  window.fxPacotes = function () {
    var l = LJ.find(function (x) { return String(x.id) === $('fx-loja').value; });
    $('fx-pac').innerHTML = ((l && TIPO_PAC[l.tipo]) || []).map(function (k) { return '<option value="' + k + '">' + PAC[k] + '</option>'; }).join('');
  };
  window.fxPagar = function () { go(async function () {
    var v = $('fx-valor').value.trim();
    await tremIr('/api/gestor/lojas/assinatura', { method: 'POST', body: { loja_id: +$('fx-loja').value, pacote: $('fx-pac').value, meses: +$('fx-meses').value || 1, obs: $('fx-obs').value, valor_centavos: v ? tremCentG(v) : undefined } });
    toast('Pacote ativado e loja avisada.'); pintarFin(); }); };
  window.fxTeste = function () { go(async function () { var dias = Math.max(1, Math.min(60, Number(($('fx-dias') || {}).value) || 7)); await tremIr('/api/gestor/lojas/teste', { method: 'POST', body: { loja_id: +$('fx-loja').value, dias: dias } }); toast('Teste de ' + dias + ' dia(s) concedido.'); pintarFin(); }); };
  window.fxPrecos = function () { go(async function () {
    for (var k in PAC) await tremIr('/api/gestor/precos', { method: 'POST', body: { chave: k, centavos: tremCentG($('pr-' + k).value) } });
    toast('Valores salvos.'); }); };
  function tremCentG(v) { return Math.round(Number(String(v).replace(',', '.')) * 100) || 0; }

  /* ---------- DIVULGAÇÃO: anúncios + aviso em modal ---------- */
  async function enviarImg(ev) {
    var f = ev.target.files[0]; if (!f) return null;
    var blob = await comprimirImagem(f, 900, 140 * 1024);
    var r = await tremIr('/api/gestor/fotos', { method: 'POST', body: blob });
    return { url: r.url, previa: URL.createObjectURL(blob) };
  }
  window.dvImgBanner = function (ev) { go(async function () { imgBanner = await enviarImg(ev); $('dv-b-prev').innerHTML = imgBanner ? '<img class="gx-th" src="' + imgBanner.previa + '" alt="">' : ''; }); };
  window.dvImgAviso = function (ev) { go(async function () { imgAviso = await enviarImg(ev); $('dv-a-prev').innerHTML = imgAviso ? '<img class="gx-th" src="' + imgAviso.previa + '" alt="">' : ''; }); };
  async function pintarDiv() {
    var box = $('tab-div'); box.innerHTML = '<p class="small muted">Carregando...</p>';
    await go(async function () {
      await lojas();
      var bn = (await tremIr('/api/gestor/banners')).banners || [], av = (await tremIr('/api/gestor/avisos')).avisos || [];
      var h = '<div class="card stack"><b><i class="fa-solid fa-bullhorn"></i> Nova propaganda / promoção</b>' +
        '<select id="dv-tipo" class="field"><option value="propaganda">Propaganda paga</option><option value="promocao">Promoção</option><option value="oferta">Oferta</option><option value="destaque">Destaque do dia</option></select>' +
        '<input id="dv-tit" class="field" maxlength="80" placeholder="Título"><input id="dv-txt" class="field" maxlength="200" placeholder="Texto curto">' +
        '<select id="dv-loja" class="field"><option value="">Sem loja (propaganda geral)</option>' + optLojas() + '</select>' +
        '<div class="row"><input id="dv-ini" class="field" type="date" aria-label="Início"><input id="dv-fim" class="field" type="date" aria-label="Fim"></div>' +
        '<input id="dv-val" class="field" inputmode="decimal" placeholder="Valor pago pelo anúncio (R$)">' +
        '<label class="btn btn-soft btn-block"><i class="fa-solid fa-image"></i> Imagem<input type="file" accept="image/*" hidden onchange="dvImgBanner(event)"></label><div id="dv-b-prev"></div>' +
        '<button class="btn btn-primary btn-block" onclick="dvCriarBanner()">Publicar</button></div>';
      h += '<div class="card"><b>No ar</b>' + (bn.length ? bn.map(function (b) {
        return '<div class="card stack" style="margin:10px 0"><div class="row between"><b class="small">' + esc(b.titulo) + '</b><span class="tag">' + esc(b.tipo) + '</span></div><div class="small"><i class="fa-solid fa-store"></i> Anunciante: <b>' + esc(b.loja_nome || 'Trem de Tudo (geral)') + '</b></div>' + (b.texto ? '<div class="xs muted">' + esc(b.texto) + '</div>' : '') + '<div class="xs muted">' + (b.inicio ? 'De ' + D(b.inicio) : 'Imediato') + ' até ' + D(b.fim) + ' · ' + R(b.valor_pago_centavos) + '</div>' +
          '<button class="btn btn-soft btn-xs" onclick="dvAtivo(' + b.id + ',' + (b.ativo ? 0 : 1) + ')">' + (b.ativo ? 'Pausar' : 'Ativar') + '</button> <button class="btn btn-soft btn-xs" onclick="dvDel(' + b.id + ')" aria-label="Excluir"><i class="fa-solid fa-trash"></i></button></div>'; }).join('') : '<p class="small muted">Nenhuma propaganda.</p>') + '</div>';
      h += '<div class="card stack"><b><i class="fa-solid fa-message"></i> Aviso em modal ao abrir o app</b>' +
        '<select id="av-dest" class="field" onchange="$(\'av-loja\').classList.toggle(\'hidden\',this.value!==\'loja\')"><option value="clientes">Clientes (index)</option><option value="lojas">Todas as lojas</option><option value="todos">Todos</option><option value="loja">Uma loja</option></select>' +
        '<select id="av-loja" class="field hidden">' + optLojas() + '</select>' +
        '<input id="av-tit" class="field" maxlength="80" placeholder="Título"><textarea id="av-txt" class="field" style="height:90px;padding:12px" maxlength="600" placeholder="Mensagem (ou envie só uma imagem)"></textarea>' +
        '<input id="av-exp" class="field" type="date" aria-label="Expira em">' +
        '<label class="btn btn-soft btn-block"><i class="fa-solid fa-image"></i> Imagem<input type="file" accept="image/*" hidden onchange="dvImgAviso(event)"></label><div id="dv-a-prev"></div>' +
        '<button class="btn btn-primary btn-block" onclick="dvCriarAviso()">Enviar aviso</button>' +
        (av.filter(function (a) { return a.ativo; }).map(function (a) { return '<div class="row between sep"><span class="small">' + esc(a.titulo || a.texto || 'Imagem') + ' <span class="tag">' + a.destino + '</span></span><button class="btn btn-soft btn-xs" onclick="dvDelAviso(' + a.id + ')">Retirar</button></div>'; }).join('')) + '</div>';
      box.innerHTML = h;
    });
  }
  window.dvCriarBanner = function () { go(async function () {
    await tremIr('/api/gestor/banners', { method: 'POST', body: { tipo: $('dv-tipo').value, titulo: $('dv-tit').value, texto: $('dv-txt').value, loja_id: +$('dv-loja').value || null, inicio: $('dv-ini').value || undefined, fim: $('dv-fim').value || null, valor_pago_centavos: tremCentG($('dv-val').value), imagem: imgBanner && imgBanner.url } });
    imgBanner = null; toast('Publicado no index.'); pintarDiv(); }); };
  window.dvAtivo = function (id, a) { go(async function () { await tremIr('/api/gestor/banners/editar', { method: 'POST', body: { banner_id: id, ativo: a } }); pintarDiv(); }); };
  window.dvDel = function (id) { confirmar('Excluir propaganda?', 'Ela sai do ar na hora.', 'Excluir').then(function (ok) { if (ok) go(async function () { await tremIr('/api/gestor/banners/excluir', { method: 'POST', body: { banner_id: id } }); pintarDiv(); }); }); };
  window.dvCriarAviso = function () { go(async function () {
    await tremIr('/api/gestor/avisos', { method: 'POST', body: { destino: $('av-dest').value, loja_id: +$('av-loja').value || null, titulo: $('av-tit').value, texto: $('av-txt').value, expira_em: $('av-exp').value || null, imagem: imgAviso && imgAviso.url } });
    imgAviso = null; toast('Aviso enviado. Aparece quando abrirem o app.'); pintarDiv(); }); };
  window.dvDelAviso = function (id) { go(async function () { await tremIr('/api/gestor/avisos/excluir', { method: 'POST', body: { aviso_id: id } }); pintarDiv(); }); };

  /* ---------- MENSAGENS ---------- */
  async function pintarMsg() {
    var box = $('tab-msg');
    await go(async function () {
      var cv = (await tremIr('/api/gestor/mensagens')).conversas || [], th = '';
      if (conversa) { var ms = (await tremIr('/api/gestor/mensagens?loja_id=' + conversa)).mensagens || [];
        th = '<div class="gx-chat" id="gx-chat">' + ms.map(function (m) { return '<div class="gx-b ' + (m.de === 'gestor' ? 'g' : 'l') + '">' + esc(m.texto) + '</div>'; }).join('') + '</div>'; }
      box.innerHTML = '<div class="card stack"><b>Conversas</b><select id="ms-loja" class="field" onchange="msAbrir(this.value)"><option value="0">Escolha uma loja...</option>' +
        cv.map(function (c) { return '<option value="' + c.loja_id + '"' + (c.loja_id === conversa ? ' selected' : '') + '>' + esc(c.loja_nome) + (c.nao_lidas ? ' (' + c.nao_lidas + ' nova)' : '') + '</option>'; }).join('') + '</select>' + th +
        '<textarea id="ms-txt" class="field" style="height:80px;padding:12px" maxlength="500" placeholder="Escreva a mensagem"></textarea>' +
        '<button class="btn btn-primary btn-block" onclick="msEnviar(false)">Enviar' + (conversa ? ' para esta loja' : '') + '</button>' +
        '<button class="btn btn-soft btn-block" onclick="msEnviar(true)">Enviar para TODAS as lojas</button></div>';
      var c = $('gx-chat'); if (c) c.scrollTop = c.scrollHeight;
    });
  }
  window.msAbrir = function (v) { conversa = +v || 0; pintarMsg(); };
  window.msEnviar = function (todas) { go(async function () {
    if (!todas && !conversa) return toast('Escolha a loja.');
    await tremIr('/api/gestor/mensagens', { method: 'POST', body: { loja_id: todas ? 'todas' : conversa, texto: $('ms-txt').value } });
    toast('Mensagem enviada.'); pintarMsg(); }); };

  /* ---------- REPASSES (auditoria) ---------- */
  async function pintarRep() {
    var box = $('tab-rep'); box.innerHTML = '<p class="small muted">Carregando...</p>';
    await go(async function () {
      var d = await tremIr('/api/gestor/repasses');
      var tot = (d.pendentes || []).reduce(function (a, x) { return a + x.a_pagar_centavos; }, 0);
      box.innerHTML = '<div class="gx-kpis"><div class="gx-kpi"><span class="small muted">A repassar aos entregadores</span><b>' + R(tot) + '</b></div><div class="gx-kpi"><span class="small muted">Divergências</span><b style="color:' + ((d.divergencias || []).length ? 'var(--bad)' : 'inherit') + '">' + (d.divergencias || []).length + '</b></div></div>' +
        '<div class="card"><b>Pendentes por loja e entregador</b>' + ((d.pendentes || []).length ? d.pendentes.map(function (x) { return '<div class="row between sep"><div><b class="small">' + esc(x.entregador_nome) + '</b><div class="xs muted">' + esc(x.loja_nome) + ' · ' + x.corridas + ' corrida(s) · desde ' + D(x.mais_antiga) + '</div></div><b>' + R(x.a_pagar_centavos) + '</b></div>'; }).join('') : '<p class="small muted">Tudo em dia.</p>') + '</div>' +
        '<div class="card"><b>Divergências</b>' + ((d.divergencias || []).length ? d.divergencias.map(function (x) { return '<div class="row between sep"><span class="small">Pedido #' + x.id + ' · ' + esc(x.problema) + '</span><span class="tag bad">revisar</span></div>'; }).join('') : '<p class="small muted">Nenhuma.</p>') + '</div>' +
        '<div class="card"><b>Últimos repasses pagos</b>' + ((d.pagos || []).length ? d.pagos.map(function (x) { return '<div class="row between sep"><span class="small">' + esc(x.entregador_nome) + ' · ' + esc(x.loja_nome) + ' · ' + D(x.repasse_em) + '</span><b>' + R(x.taxa_entregador_centavos) + '</b></div>'; }).join('') : '<p class="small muted">Nada pago ainda.</p>') + '</div>';
    });
  }

  /* ---------- AUTOMAÇÕES ---------- */
  var AUTO = [
    { id:'vencimento_plano', nome:'Vencimento de planos', ic:'fa-calendar-check',
      desc:'Avisa a loja 7, 3 e 1 dia antes do vencimento, no dia e depois que vence. Envia notificação no painel e mensagem na conversa da loja.',
      quando:'Todo dia, 09:00 (horário de Brasília)' },
    { id:'janela_campanha', nome:'Janela de campanhas', ic:'fa-bullhorn',
      desc:'Promoções e propagandas entram e saem do ar sozinhas pelas datas de início e fim já cadastradas em Divulgação.',
      quando:'Automático na leitura da vitrine' },
    { id:'loja_sem_movimento', nome:'Loja parada', ic:'fa-store-slash',
      desc:'Registra lojas abertas há 7 dias ou mais sem nenhum pedido, para você cobrar antes de virar prejuízo.',
      quando:'Todo dia, junto com o vencimento' }
  ];

  function cardAuto(a, ultima) {
    return '<div class="card stack"><div class="row between"><b><i class="fa-solid ' + a.ic + '"></i> ' + a.nome + '</b>' +
      '<span class="tag">' + (ultima ? 'rodou ' + D(ultima) : 'aguardando') + '</span></div>' +
      '<p class="small muted" style="margin:0">' + a.desc + '</p>' +
      '<div class="xs muted">' + a.quando + '</div></div>';
  }

  async function pintarAuto() {
    var box = $('tab-auto'); box.innerHTML = '<p class="small muted">Carregando...</p>';
    await go(async function () {
      var d = await tremIr('/api/gestor/automacoes/resumo');
      var r = d.resumo || {}, ex = d.execucoes || [], at = d.lojas_atencao || [];
      var porAuto = {};
      ex.forEach(function (e) { if (!porAuto[e.automacao] || e.ultima > porAuto[e.automacao]) porAuto[e.automacao] = e.ultima; });
      var totalExec = ex.reduce(function (s, e) { return s + (e.total || 0); }, 0);

      var h = '<div class="gx-kpis">' +
        '<div class="gx-kpi"><span class="small muted">Lojas pedindo atenção</span><b>' + (r.lojas_atencao || 0) + '</b></div>' +
        '<div class="gx-kpi"><span class="small muted">Campanhas no ar</span><b>' + (r.campanhas_ativas || 0) + '</b></div>' +
        '<div class="gx-kpi"><span class="small muted">Avisos ativos</span><b>' + (r.avisos_ativos || 0) + '</b></div>' +
        '<div class="gx-kpi"><span class="small muted">Pedidos parados +30min</span><b style="color:' + ((r.pedidos_parados || 0) ? 'var(--bad)' : 'inherit') + '">' + (r.pedidos_parados || 0) + '</b></div>' +
        '</div>';

      h += '<div class="card stack"><div class="row between"><b>Motor de automações</b><span class="tag">' + totalExec + ' execuções</span></div>' +
        '<p class="small muted" style="margin:0">Roda sozinho todo dia às 09:00 de Brasília. O botão abaixo roda agora, sem duplicar avisos já enviados.</p>' +
        '<button class="btn btn-primary btn-block" onclick="autoRodar()"><i class="fa-solid fa-play"></i> Executar agora</button>' +
        '<div id="auto-saida"></div></div>';

      AUTO.forEach(function (a) { h += cardAuto(a, porAuto[a.id]); });

      if (at.length) {
        h += '<div class="card"><b>Lojas com plano vencendo ou vencido</b>' + at.map(function (l) {
          var venc = l.assinatura_ate || l.trial_ate, dias = venc ? Math.ceil((new Date(String(venc).replace(' ', 'T') + 'Z') - new Date()) / 864e5) : 0;
          var rot = dias < 0 ? 'vencido há ' + Math.abs(dias) + 'd' : dias === 0 ? 'vence hoje' : 'em ' + dias + 'd';
          return '<div class="row between sep"><div><b class="small">' + esc(l.nome) + '</b><div class="xs muted">' + (PAC[l.pacote] || 'sem pacote') + ' · ' + D(venc) + '</div></div>' +
            '<span class="tag" style="' + (dias <= 0 ? 'color:var(--bad)' : '') + '">' + rot + '</span></div>';
        }).join('') + '</div>';
      }

      if (ex.length) {
        h += '<div class="card"><b>Histórico por automação</b>' + ex.map(function (e) {
          return '<div class="row between sep"><span class="small">' + esc(e.automacao.replace(/_/g, ' ')) + '</span>' +
            '<span class="xs muted">' + e.total + 'x · ' + D(e.ultima) + '</span></div>';
        }).join('') + '</div>';
      }
      box.innerHTML = h;
    });
  }

  window.autoRodar = function () { go(async function () {
    var b = document.querySelector('#tab-auto .btn-primary'); if (b) b.disabled = true;
    var d = await tremIr('/api/gestor/automacoes/executar', { method: 'POST', body: {} });
    var res = d.resultado || {}, n = res.processadas || 0;
    var saida = $('auto-saida');
    if (saida) saida.innerHTML = '<div class="notice"><i class="fa-solid fa-circle-check"></i><div><b>' +
      (n ? n + ' aviso(s) enviado(s)' : 'Nada novo para avisar agora') + '</b><div class="xs muted">' +
      esc(res.data_local || '') + ' · ' + esc(res.hora_local || '') + ' (Brasília)</div></div></div>';
    toast(n ? n + ' aviso(s) enviado(s).' : 'Tudo em dia, nada novo para avisar.');
    setTimeout(pintarAuto, 1800); }); };

  /* selos de plano/assinatura na lista de lojas */
  var _d = window.carregarTudo;
})();
