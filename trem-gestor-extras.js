/* trem-gestor-extras.js — abas Financeiro, Divulgação, Mensagens e Repasses do gestor.
   Incluir no gestor.html antes de </body>:  <script src="trem-gestor-extras.js"></script> */
(function () {
  var PAC = { prof:'Profissional (serviços)', destaque_serv:'Destaque (serviços)', vitrine:'Vitrine', cheia:'Loja Cheia', vip:'Shopping VIP' };
  var PAC_DESC = { prof:'Agenda de serviços, até 5 serviços cadastrados e horários para agendamento.', destaque_serv:'Serviços ilimitados e destaque na vitrine de serviços.', vitrine:'Catálogo de pedidos com até 15 produtos e 1 entregador cadastrado.', cheia:'Catálogo de pedidos com até 60 produtos e entregadores ilimitados.', vip:'Produtos e entregadores ilimitados, com destaque Shopping VIP.' };
  var TIPO_PAC = { agenda:['prof','destaque_serv'], pedido:['vitrine','cheia','vip'] };
  var LJ = [], conversa = 0, imgBanner = null, imgAviso = null, REP = null, bairrosFiltroMsg = 'todos', MS_RES=[], MS_CUPS=[], DV_EDIT_ID=0;
  var R = function (c) { return brl((Number(c) || 0) / 100); };
  var D = function (s) { return s ? String(s).slice(0, 10).split('-').reverse().join('/') : '-'; };
  var go = async function (f) { try { return await f(); } catch (e) { toast(e.message || 'Falha.'); } };
  var optLojas = function (todas) { return (todas ? '<option value="todas">Todas as lojas</option>' : '') + LJ.map(function (l) { return '<option value="' + l.id + '">' + esc(l.nome) + '</option>'; }).join(''); };
  var optBairros = function (todos) { return (todos ? '<option value="todos">Todos os bairros</option>' : '<option value="">Escolha o bairro</option>') + (window.BAIRROS || []).map(function (b) { return '<option value="' + b.id + '">' + esc(b.nome) + '</option>'; }).join(''); };

  var css = document.createElement('style');
  css.textContent = '.gx-kpis{display:grid;grid-template-columns:1fr 1fr;gap:10px}.gx-kpi{border:1px solid var(--line);border-radius:14px;padding:12px;background:var(--card);animation:gxIn .35s both}.gx-kpi b{display:block;font-size:20px}' +
    '.gx-chat{max-height:280px;overflow:auto;display:flex;flex-direction:column;gap:6px;padding:4px 0}.gx-b{max-width:82%;padding:8px 12px;border-radius:14px;font-size:14px;animation:gxIn .25s both}.gx-b.l{background:var(--surface);align-self:flex-start}.gx-b.g{background:var(--brand);color:var(--on-brand);align-self:flex-end}' +
    '.gx-th{width:100%;max-height:120px;object-fit:cover;border-radius:12px;margin-top:8px}.gx-i{border:1px solid var(--line);background:var(--surface);color:var(--brand);border-radius:50%;width:24px;height:24px;font-weight:800}.gx-conv{width:100%;text-align:left;cursor:pointer}.gx-conv:hover{border-color:var(--brand)}.gx-preview{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gx-section-title{margin:12px 0 0}@keyframes gxIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){.gx-kpi,.gx-b{animation:none}}';
  document.head.appendChild(css);

  var tabs = $('tabs'), ref = $('tab-nova');
  // As abas extras ficam disponíveis apenas na sessão válida do Gestor.
  // Não substituir falhas de sessão por modo vitrine: isso mascara 401/403.
    [['fin', 'Financeiro', 'fa-wallet'], ['div', 'Divulgação', 'fa-bullhorn'], ['msg', 'Conversas', 'fa-comments'], ['qual', 'Qualidade', 'fa-star'], ['rep', 'Repasses', 'fa-money-bill-transfer'], ['auto', 'Automações', 'fa-bolt']].forEach(function (t) {
    var b = document.createElement('button'); b.dataset.tab = t[0]; b.innerHTML = '<i class="fa-solid ' + t[2] + '"></i> ' + t[1];
    b.setAttribute('onclick', "trocarTab('" + t[0] + "')"); tabs.appendChild(b);
    var s = document.createElement('section'); s.id = 'tab-' + t[0]; s.className = 'stack hidden'; ref.parentNode.appendChild(s);
  });
  var ABAS = ['lojas', 'entregadores', 'bairro', 'nova', 'fin', 'div', 'msg', 'qual', 'rep', 'auto'];
  window.trocarTab = function (t) {
    ABAS.forEach(function (x) { var e = $('tab-' + x); if (e) e.classList.toggle('hidden', x !== t); });
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === t); });
    if (modoVitrine) return;
    ({ fin: pintarFin, div: pintarDiv, msg: pintarMsg, qual: pintarQualidade, rep: pintarRep, auto: pintarAuto })[t] && ({ fin: pintarFin, div: pintarDiv, msg: pintarMsg, qual: pintarQualidade, rep: pintarRep, auto: pintarAuto })[t]();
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
      h += '<div class="notice"><i class="fa-solid fa-circle-info"></i><div><b>Como ler este painel</b><div class="xs">"Recebido" soma mensalidades registradas, não inclui vendas das lojas. Um pacote é ativado após confirmar o pagamento; o período é calculado em blocos de 30 dias. Teste é temporário e não conta como receita.</div></div></div>';
      h += '<div class="card stack"><b>Registrar pagamento / liberar loja</b>' +
        '<select id="fx-loja" class="field" onchange="fxPacotes()">' + optLojas() + '</select>' +
        '<select id="fx-pac" class="field"></select>' +
        '<div class="row"><input id="fx-meses" class="field" type="number" min="1" max="12" value="1" placeholder="Meses"><input id="fx-valor" class="field" inputmode="decimal" placeholder="Valor (vazio = tabela)"></div>' +
        '<input id="fx-obs" class="field" placeholder="Observação (ex: Pix recebido)">' +
        '<button class="btn btn-primary btn-block" onclick="fxPagar()">Ativar pacote</button>' +
        '<div class="row"><input id="fx-dias" class="field" type="number" min="1" max="60" value="7" placeholder="Dias de teste"><button class="btn btn-soft btn-xs" onclick="fxTeste()">Dar teste</button></div><div class="xs muted">O gestor escolhe quantos dias de teste conceder à loja selecionada acima.</div></div>';
      h += '<div class="card stack"><b>Valores e o que cada pacote oferece (R$/mês)</b>' + Object.keys(PAC).map(function (k) {
        return '<div style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="row"><label class="grow small" for="pr-' + k + '"><b>' + PAC[k] + '</b></label><input id="pr-' + k + '" class="field" style="max-width:120px" inputmode="decimal" value="' + ((pr[k] || 0) / 100).toFixed(2).replace('.', ',') + '"></div><div class="xs muted">' + PAC_DESC[k] + '</div><div class="xs muted">Cobrança mensal de referência; o campo de ativação permite registrar um valor diferente para negociar uma condição específica.</div></div>'; }).join('') +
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
  async function comprimirImagemBanner(file) {
    if (!file || String(file.type).indexOf('image/') !== 0) throw new Error('Escolha uma imagem.');
    var img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    var escala = Math.min(1, 1200 / img.width, 675 / img.height);
    var w = Math.max(1, Math.round(img.width * escala)), h = Math.max(1, Math.round(img.height * escala));
    var qualidade = .78, blob = null;
    for (var i = 0; i < 10; i++) {
      var canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
      var ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, w, h);
      blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/webp', qualidade); });
      if (!blob || blob.type !== 'image/webp') blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', qualidade); });
      if (blob && blob.size <= 140 * 1024) break;
      if (qualidade > .5) qualidade -= .08;
      else { w = Math.max(1, Math.round(w * .85)); h = Math.max(1, Math.round(h * .85)); qualidade = .72; }
    }
    if (img.close) img.close();
    if (!blob || blob.size > 140 * 1024) throw new Error('Imagem grande demais. Use uma imagem deitada e tente novamente.');
    return blob;
  }
  async function enviarImg(ev) {
    var f = ev.target.files[0]; if (!f) return null;
    var blob = await comprimirImagemBanner(f);
    var r = await tremIr('/api/gestor/fotos', { method: 'POST', body: blob });
    return { url: r.url, previa: URL.createObjectURL(blob) };
  }
  window.dvImgBanner = function (ev) { go(async function () { imgBanner = await enviarImg(ev); $('dv-b-prev').innerHTML = imgBanner ? '<img class="gx-th" src="' + imgBanner.previa + '" alt="">' : ''; }); };
  window.dvImgAviso = function (ev) { go(async function () { imgAviso = await enviarImg(ev); $('dv-a-prev').innerHTML = imgAviso ? '<img class="gx-th" src="' + imgAviso.previa + '" alt="">' : ''; }); };
  async function pintarDiv() {
    var box = $('tab-div'); box.innerHTML = '<p class="small muted">Carregando...</p>';
    await go(async function () {
      await lojas();
      var bn = (await tremIr('/api/gestor/banners')).banners || [], av = (await tremIr('/api/gestor/avisos')).avisos || [], cups=(await tremIr('/api/gestor/cupons')).cupons||[], pushSum=await tremIr('/api/gestor/push/resumo');
      var hojeDiv = new Date().toISOString().slice(0,10);
      bn.sort(function(a,b){return String(a.fim||'9999').localeCompare(String(b.fim||'9999'));});
      bn.forEach(function(b){ b._vigente=(Number(b.ativo)===1 && (!b.inicio || String(b.inicio).slice(0,10)<=hojeDiv) && (!b.fim || String(b.fim).slice(0,10)>=hojeDiv)); });
      var h = '<div class="notice"><i class="fa-solid fa-circle-info"></i><div><b>Como funciona a divulgação</b><div class="xs">Propaganda, promoção, oferta e destaque aparecem na vitrine do app entre as datas escolhidas. Vincule uma loja para identificar o anunciante; escolha um bairro para limitar a exibição àquela região, ou deixe geral. Valores registrados aqui são controle comercial, não cobrança automática. O Push de campanha por bairro alcança clientes logados naquele bairro.</div></div></div>' +
        '<div class="card stack"><div class="row between"><b><i class="fa-solid fa-bullhorn"></i> Nova propaganda / promoção</b><button class="gx-i" title="Ajuda sobre divulgação" onclick="alert(\'Escolha o formato, identifique o anunciante e defina período e bairro. Promoções podem ser orgânicas; o valor é um registro manual. Para uma oferta com preço reduzido, configure também o preço no catálogo da loja.\')">i</button></div>' +
        '<select id="dv-tipo" class="field"><option value="propaganda">Propaganda paga</option><option value="promocao">Promoção</option><option value="oferta">Oferta</option><option value="destaque">Destaque do dia</option></select>' +
        '<input id="dv-tit" class="field" maxlength="80" placeholder="Título (emojis aceitos)"><input id="dv-txt" class="field" maxlength="200" placeholder="Texto curto (emojis aceitos)"><div class="xs muted">Você pode colar emojis do teclado do celular, como no WhatsApp.</div>' +
        '<div id="dv-form-title" class="xs muted">Nova divulgação</div>' +
        '<select id="dv-loja" class="field"><option value="">Trem de Tudo (divulgação geral)</option>' + optLojas() + '</select>' +
        '<select id="dv-bairro" class="field">' + optBairros(true) + '</select>' +
        '<div class="row"><input id="dv-ini" class="field" type="date" aria-label="Início"><input id="dv-fim" class="field" type="date" aria-label="Fim"></div>' +
        '<input id="dv-val" class="field" inputmode="decimal" placeholder="Valor pago pelo anúncio (R$)">' +
        '<label class="btn btn-soft btn-block"><i class="fa-solid fa-image"></i> Imagem<input type="file" accept="image/*" hidden onchange="dvImgBanner(event)"></label><div class="xs muted">Imagem deitada, ideal 16:9. O app reduz para até 1200 × 675 px e 140 KB em WebP ou JPEG.</div><div id="dv-b-prev"></div>' +
        '<button class="btn btn-primary btn-block" onclick="dvCriarBanner()">Publicar</button></div>';
      h += '<div class="card"><b>No ar</b>' + (bn.length ? bn.map(function (b) {
        return '<div class="card stack" style="margin:10px 0"><div class="row between"><b class="small">' + esc(b.titulo) + '</b><span class="tag">' + esc(b.tipo) + '</span> <span class="tag ' + (b._vigente?'ok':'bad') + '">' + (b._vigente?'No ar':'Pausada/fora da validade') + '</span></div><div class="small"><i class="fa-solid fa-store"></i> Anunciante: <b>' + (b.loja_id ? '<a href="index.html?loja='+Number(b.loja_id)+'" target="_blank" rel="noopener" class="bold">'+esc(b.loja_nome||'Ver loja')+'</a>' : '<b>Trem de Tudo (geral)</b>') + '</div><div class="xs muted"><i class="fa-solid fa-location-dot"></i> Alcance: ' + esc(b.bairro_nome || 'Todos os bairros') + '</div>' + (b.texto ? '<div class="xs muted">' + esc(b.texto) + '</div>' : '') + '<div class="xs muted">' + (b.inicio ? 'De ' + D(b.inicio) : 'Imediato') + ' até ' + D(b.fim) + ' · Valor registrado: ' + R(b.valor_pago_centavos) + '</div>' +
          '<button class="btn btn-soft btn-xs" onclick="dvEditarBanner(' + b.id + ')"><i class="fa-solid fa-pen"></i> Editar</button> <button class="btn btn-soft btn-xs" onclick="dvAtivo(' + b.id + ',' + (b.ativo ? 0 : 1) + ')">' + (b.ativo ? 'Pausar' : 'Ativar') + '</button> <button class="btn btn-soft btn-xs" onclick="dvDel(' + b.id + ')" aria-label="Excluir"><i class="fa-solid fa-trash"></i></button></div>'; }).join('') : '<p class="small muted">Nenhuma propaganda.</p>') + '</div>';
      h += '<div class="card stack"><div class="row between"><b><i class="fa-solid fa-ticket"></i> Cupons</b><button class="gx-i" title="Informações sobre cupons" onclick="alert(\'Cupons aceitam validade, limite de usos, pedido mínimo, público de primeira compra, loja e bairro. O desconto é aplicado no total do pedido e não desconta a taxa de entrega.\')">i</button></div><input id="cp-codigo" class="field" maxlength="32" placeholder="Código (ex: BEMVINDO)"><input id="cp-titulo" class="field" maxlength="80" placeholder="Nome do cupom"><div class="row"><select id="cp-tipo" class="field"><option value="valor">Desconto em reais</option><option value="percentual">Desconto percentual</option></select><input id="cp-valor" class="field" type="number" min="1" step="0.01" placeholder="Valor / %"></div><div class="row"><input id="cp-max" class="field" type="number" step="0.01" placeholder="Teto (R$; opcional)"><input id="cp-min" class="field" type="number" step="0.01" placeholder="Pedido mínimo (R$)"></div><div class="row"><input id="cp-total" class="field" type="number" min="0" placeholder="Usos totais (0 = sem limite)"><input id="cp-user" class="field" type="number" min="1" value="1" placeholder="Por cliente"></div><select id="cp-loja" class="field"><option value="">Todas as lojas</option>'+optLojas()+'</select><select id="cp-bairro" class="field">'+optBairros(true)+'</select><select id="cp-publico" class="field"><option value="todos">Todos os clientes</option><option value="novos">Primeira compra</option></select><div class="row"><label class="small grow">Início<input id="cp-ini" class="field" type="date"></label><label class="small grow">Fim<input id="cp-fim" class="field" type="date"></label></div><button class="btn btn-primary btn-block" onclick="cpCriar()">Criar cupom</button>'+(cups.length?cups.map(function(c){window.__cupsG=window.__cupsG||{};window.__cupsG[c.id]=c;return '<div class="row between sep"><div><b>'+esc(c.codigo)+'</b> · '+esc(c.titulo)+'<div class="xs muted">'+(c.tipo==='percentual'?c.valor+'%':R(c.valor))+' · '+c.usados+'/'+(c.limite_total||'∞')+' usos'+(c.loja_nome?' · '+esc(c.loja_nome):'')+(c.bairro_nome?' · '+esc(c.bairro_nome):'')+' · '+(c.ativo?'ativo':'pausado')+'</div></div><span class="row" style="gap:6px;flex:none"><button class="btn btn-soft btn-xs" onclick="cpEditar('+c.id+')"><i class="fa-solid fa-pen"></i> Editar</button><button class="btn btn-soft btn-xs" onclick="cpAtivo('+c.id+','+(c.ativo?0:1)+')">'+(c.ativo?'Pausar':'Ativar')+'</button></span></div>';}).join(''):'<p class="xs muted">Nenhum cupom cadastrado.</p>')+'</div>';
      h += '<div class="card stack"><div class="row between"><b><i class="fa-solid fa-bell"></i> Enviar notificação Push</b><button class="gx-i" title="Ajuda sobre Push" onclick="alert(\'Escolha um público. O sistema envia apenas para dispositivos que ativaram Push e escolheram receber esse tipo de aviso. Promoções têm limite de 3 por pessoa a cada 24 horas. O resultado mostra envios aceitos pelo serviço de Push; a exibição depende das permissões do dispositivo.\')">i</button></div>' +
        '<select id="av-dest" class="field" onchange="$(\'av-loja\').classList.toggle(\'hidden\',this.value!==\'loja\')"><option value="clientes">Clientes</option><option value="lojas">Lojas</option><option value="entregadores">Entregadores</option><option value="todos">Geral — todos os perfis</option><option value="loja">Uma loja específica</option></select>' +
        '<select id="av-loja" class="field hidden">' + optLojas() + '</select>' +
        '<input id="av-tit" class="field" maxlength="80" placeholder="Título"><textarea id="av-txt" class="field" style="height:90px;padding:12px" maxlength="600" placeholder="Mensagem (ou envie só uma imagem)"></textarea>' +
        '<input id="av-exp" class="field" type="date" aria-label="Expira em">' +
        '<label class="btn btn-soft btn-block"><i class="fa-solid fa-image"></i> Imagem<input type="file" accept="image/*" hidden onchange="dvImgAviso(event)"></label><div id="dv-a-prev"></div>' +
        '<button class="btn btn-primary btn-block" onclick="dvCriarAviso()">Enviar Push agora</button><div id="av-resultado" class="xs muted" aria-live="polite"></div>' +
        '<div class="sep"><b class="small">Inscrições ativas</b><div class="xs muted">'+(pushSum.inscricoes||[]).map(function(x){return esc(x.papel)+': '+x.n}).join(' · ')+'</div><button class="btn btn-ghost btn-xs" onclick="dvPushAtualizar()">Atualizar diagnóstico</button></div>'+
        ((pushSum.ultimos||[]).length?'<div class="sep"><b class="small">Últimos resultados Push</b>'+(pushSum.ultimos||[]).slice(0,8).map(function(x){return '<div class="row between sep"><span class="xs">'+esc(x.papel)+' · '+esc(x.evento)+' · '+esc(x.titulo||'')+'</span><span class="tag '+(x.resultado==='enviada'?'ok':x.resultado==='falhou'?'bad':'')+'">'+esc(x.resultado)+(x.status_http?' · HTTP '+x.status_http:'')+'</span></div>';}).join('')+'</div>':'')+
        (av.filter(function (a) { return a.ativo; }).map(function (a) { return '<div class="row between sep"><span class="small">' + esc(a.titulo || a.texto || 'Imagem') + ' <span class="tag">' + a.destino + '</span></span><button class="btn btn-soft btn-xs" onclick="dvDelAviso(' + a.id + ')">Retirar</button></div>'; }).join('')) + '</div>';
      box.innerHTML = h;
    });
  }
  window.dvEditarBanner = function(id){go(async function(){var b=(await tremIr('/api/gestor/banners')).banners.find(function(x){return Number(x.id)===Number(id)});if(!b)return toast('Divulgação não encontrada.');DV_EDIT_ID=id;$('dv-tipo').value=b.tipo;$('dv-tit').value=b.titulo||'';$('dv-txt').value=b.texto||'';$('dv-loja').value=b.loja_id||'';$('dv-bairro').value=b.bairro_id||'todos';$('dv-ini').value=(b.inicio||'').slice(0,10);$('dv-fim').value=(b.fim||'').slice(0,10);$('dv-val').value=((Number(b.valor_pago_centavos)||0)/100).toFixed(2);imgBanner=b.imagem?{url:b.imagem}:null;$('dv-form-title').textContent='Editando divulgação #'+id;document.querySelector('#tab-div .btn-primary').textContent='Salvar alterações';$('tab-div').scrollIntoView({behavior:'smooth'});});};
  window.dvCriarBanner = function () { go(async function () {
    var titulo = $('dv-tit').value.trim(), ini = $('dv-ini').value, fim = $('dv-fim').value;
    if (!titulo) return toast('Informe o título da divulgação.');
    if (ini && fim && fim < ini) return toast('A data final precisa ser igual ou posterior ao início.');
    var body={ tipo:$('dv-tipo').value,titulo:titulo,texto:$('dv-txt').value,loja_id:+$('dv-loja').value||null,bairro_id:$('dv-bairro').value==='todos'?null:+$('dv-bairro').value||null,inicio:ini||undefined,fim:fim||null,valor_pago_centavos:tremCentG($('dv-val').value),imagem:imgBanner&&imgBanner.url };
    if(DV_EDIT_ID){body.banner_id=DV_EDIT_ID;await tremIr('/api/gestor/banners/editar',{method:'POST',body:body});toast('Alterações da divulgação salvas.');DV_EDIT_ID=0;}else{await tremIr('/api/gestor/banners',{method:'POST',body:body});toast('Publicado no index.');}
    imgBanner=null;pintarDiv(); }); };
  window.dvAtivo = function (id, a) { go(async function () { await tremIr('/api/gestor/banners/editar', { method: 'POST', body: { banner_id: id, ativo: a } }); pintarDiv(); }); };
  window.dvDel = function (id) { confirmar('Excluir propaganda?', 'Ela sai do ar na hora.', 'Excluir').then(function (ok) { if (ok) go(async function () { await tremIr('/api/gestor/banners/excluir', { method: 'POST', body: { banner_id: id } }); pintarDiv(); }); }); };
  window.dvCriarAviso = function () { go(async function () {
    var d = await tremIr('/api/gestor/avisos', { method: 'POST', body: { destino: $('av-dest').value, loja_id: +$('av-loja').value || null, titulo: $('av-tit').value, texto: $('av-txt').value, expira_em: $('av-exp').value || null, imagem: imgAviso && imgAviso.url } });
    imgAviso = null;
    var r = d.resultado || {}, resumo = (r.aceitas || 0) + ' dispositivos aceitos pelo Push; ' + (r.falhas || 0) + ' falhas; ' + (r.limitadas || 0) + ' respeitaram limite de frequência.';
    toast('Notificação processada. ' + resumo); pintarDiv(); }); };
  window.dvDelAviso = function (id) { go(async function () { await tremIr('/api/gestor/avisos/excluir', { method: 'POST', body: { aviso_id: id } }); pintarDiv(); }); };
  window.dvPushAtualizar=function(){go(async function(){var r=await tremIr('/api/gestor/push/resumo');toast('Inscrições por perfil: '+(r.inscricoes||[]).map(function(x){return x.papel+' '+x.n}).join(', '));pintarDiv();});};
  window.cpCriar=function(){go(async function(){var ini=$('cp-ini').value,fim=$('cp-fim').value;if(ini&&fim&&fim<ini)return toast('A validade final deve ser posterior ao início.');await tremIr('/api/gestor/cupons',{method:'POST',body:{codigo:$('cp-codigo').value,titulo:$('cp-titulo').value,tipo:$('cp-tipo').value,valor:($('cp-tipo').value==='percentual'?Math.round(+$('cp-valor').value):Math.round((+$('cp-valor').value)*100)),desconto_max_centavos:tremCentG($('cp-max').value),pedido_minimo_centavos:tremCentG($('cp-min').value),limite_total:+$('cp-total').value||0,limite_por_cliente:+$('cp-user').value||1,loja_id:+$('cp-loja').value||null,bairro_id:$('cp-bairro').value==='todos'?null:+$('cp-bairro').value||null,publico:$('cp-publico').value,inicio:ini||null,fim:fim||null}});toast('Cupom criado.');pintarDiv();});};
  window.cpEditar=function(id){var c=(window.__cupsG||{})[id];if(c&&window.TremCupomEditar)TremCupomEditar.abrir(c,{modo:'gestor',aoSalvar:pintarDiv});};
  window.cpAtivo=function(id,a){go(async function(){await tremIr('/api/gestor/cupons/ativo',{method:'POST',body:{cupom_id:id,ativo:a}});pintarDiv();});};

  /* ---------- MENSAGENS ---------- */
  async function pintarMsg() {
    var box = $('tab-msg');
    await go(async function () {
      var cv = (await tremIr('/api/gestor/mensagens')).conversas || [], th = '';
      MS_RES=(await tremIr('/api/gestor/respostas-rapidas')).respostas||[];
      MS_CUPS=((await tremIr('/api/gestor/cupons')).cupons||[]).filter(function(c){return c.ativo;});
      if (conversa) {
        var ms = (await tremIr('/api/gestor/mensagens?loja_id=' + conversa)).mensagens || [], lojaAtual = cv.find(function (x) { return Number(x.loja_id) === Number(conversa); });
        th = '<div class="card stack"><div class="row between"><div><b>' + esc(lojaAtual ? lojaAtual.loja_nome : 'Conversa') + '</b><div class="xs muted">' + esc(lojaAtual ? lojaAtual.bairro : '') + '</div></div>' + (lojaAtual && lojaAtual.finalizada ? '<button class="btn btn-soft btn-xs" onclick="msReabrir(' + conversa + ')"><i class="fa-solid fa-folder-open"></i> Reabrir</button>' : '<button class="btn btn-soft btn-xs" onclick="msFinalizar(' + conversa + ')"><i class="fa-solid fa-check"></i> Finalizar</button>') + '</div>' +
          '<div class="gx-chat" id="gx-chat">' + ms.map(function (m) { return '<div class="gx-b ' + (m.de === 'gestor' ? 'g' : 'l') + '">' + esc(m.texto) + '<div class="xs" style="opacity:.7;margin-top:3px">' + D(m.criado_em) + '</div></div>'; }).join('') + '</div>' +
          '<div class="row"><select id="ms-resposta" class="field grow"><option value="">Resposta rápida…</option>'+MS_RES.map(function(x){return '<option value="'+x.id+'">'+esc(x.titulo)+'</option>';}).join('')+'</select><button class="btn btn-soft btn-xs" onclick="msUsarResposta()">Usar</button></div>'+
          (MS_CUPS.length?'<div class="row"><select id="ms-cupom" class="field grow"><option value="">Cupom para enviar no chat…</option>'+MS_CUPS.map(function(x){return '<option value="'+x.id+'">'+esc(x.codigo)+' · '+esc(x.titulo)+'</option>';}).join('')+'</select><button class="btn btn-soft btn-xs" onclick="msUsarCupom()">Inserir</button></div>':'')+
          '<textarea id="ms-txt" class="field" style="height:80px;padding:12px" maxlength="500" placeholder="Responder a esta loja"></textarea><div class="row"><button class="btn btn-ghost btn-xs" onclick="msSalvarResposta()">Salvar como resposta rápida</button><button class="btn btn-primary grow" onclick="msEnviar(false)">Enviar resposta</button></div><button class="btn btn-ghost btn-xs" onclick="msAbrir(0)">Voltar às conversas</button></div>';
      }
      var abertas = cv.filter(function (c) { return !c.finalizada && c.ultima; }), fechadas = cv.filter(function (c) { return !!c.finalizada; });
      if (bairrosFiltroMsg !== 'todos') {
        abertas = abertas.filter(function (c) { return String(c.bairro_id || '') === bairrosFiltroMsg; });
        fechadas = fechadas.filter(function (c) { return String(c.bairro_id || '') === bairrosFiltroMsg; });
      }
      var cardConversa = function (c) { return '<button class="card stack gx-conv" onclick="msAbrir(' + c.loja_id + ')"><span class="row between"><b>' + esc(c.loja_nome) + '</b>' + (c.nao_lidas ? '<span class="tag">' + c.nao_lidas + ' nova(s)</span>' : '<span class="xs muted">' + D(c.ultima_em) + '</span>') + '</span><span class="xs muted">' + esc(c.bairro || 'Sem bairro') + '</span><span class="small gx-preview">' + esc(c.ultima || '') + '</span></button>'; };
      box.innerHTML = '<div class="card stack"><div class="row between"><b>Conversas com as lojas</b><button class="btn btn-soft btn-xs" onclick="pintarMsg()"><i class="fa-solid fa-rotate"></i> Atualizar</button></div>' +
        '<label class="small">Filtrar conversas por bairro<select id="ms-filtro-bairro" class="field" onchange="msFiltrarBairro(this.value)">' + optBairros(true).replace('value="todos"', 'value="todos"' + (bairrosFiltroMsg === 'todos' ? ' selected' : '')).replace(/value="(\d+)"/g, function (m, id) { return m + (bairrosFiltroMsg === id ? ' selected' : ''); }) + '</select></label>' +
        (conversa ? th : '<h3 class="h2 gx-section-title">Em aberto (' + abertas.length + ')</h3><div class="stack">' + (abertas.length ? abertas.map(cardConversa).join('') : '<p class="small muted">Nenhuma conversa em aberto neste filtro.</p>') + '</div>') +
        '<details class="card"><summary><b>Finalizadas (' + fechadas.length + ')</b></summary><div class="stack" style="margin-top:10px">' + (fechadas.length ? fechadas.map(cardConversa).join('') : '<p class="small muted">Ainda não há conversas finalizadas.</p>') + '</div></details>' +
        '<div class="card stack"><b>Enviar comunicado por bairro</b><p class="xs muted">A mensagem individual acima responde a uma loja. Este envio coletivo alcança somente as lojas ativas do bairro escolhido.</p><select id="ms-bairro" class="field">' + optBairros(false) + '</select><textarea id="ms-txt-bairro" class="field" style="height:80px;padding:12px" maxlength="500" placeholder="Mensagem para as lojas deste bairro"></textarea><button class="btn btn-soft btn-block" onclick="msEnviarBairro()">Enviar para o bairro</button></div></div>';
      var c = $('gx-chat'); if (c) c.scrollTop = c.scrollHeight;
    });
  }
  window.msAbrir = function (v) { conversa = +v || 0; pintarMsg(); };
  window.msUsarResposta=function(){var x=MS_RES.find(function(r){return Number(r.id)===Number($('ms-resposta').value)});if(x)$('ms-txt').value=x.texto;};
  window.msSalvarResposta=function(){go(async function(){var texto=$('ms-txt').value.trim();if(!texto)return toast('Escreva a resposta antes de salvar.');var titulo=prompt('Nome curto para esta resposta rápida:');if(!titulo)return;await tremIr('/api/gestor/respostas-rapidas',{method:'POST',body:{titulo:titulo,texto:texto}});toast('Resposta rápida salva.');pintarMsg();});};
  window.msUsarCupom=function(){var c=MS_CUPS.find(function(x){return Number(x.id)===Number($('ms-cupom').value)});if(!c)return;var t='Cupom '+c.codigo+': '+c.titulo+'. '+(c.descricao||'Use este código no checkout.')+(c.fim?' Válido até '+D(c.fim)+'.':'');$('ms-txt').value=t;};
  window.msFiltrarBairro = function (v) { bairrosFiltroMsg = v || 'todos'; pintarMsg(); };
  window.msEnviar = function (todas) { go(async function () {
    if (!todas && !conversa) return toast('Escolha a loja.');
    await tremIr('/api/gestor/mensagens', { method: 'POST', body: { loja_id: todas ? 'todas' : conversa, texto: $('ms-txt').value } });
    toast('Mensagem enviada.'); pintarMsg(); }); };
  window.msEnviarBairro = function () { go(async function () {
    var bairro = $('ms-bairro').value, texto = $('ms-txt-bairro').value.trim();
    if (!bairro) return toast('Escolha o bairro.');
    if (!texto) return toast('Escreva a mensagem.');
    if (!confirm('Enviar esta mensagem a todas as lojas ativas do bairro selecionado?')) return;
    var r = await tremIr('/api/gestor/mensagens', { method:'POST', body:{ loja_id:'bairro', bairro_id:+bairro, texto:texto } });
    toast('Mensagem enviada para ' + (r.enviadas || 0) + ' loja(s).'); pintarMsg();
  }); };
  window.msFinalizar = function (id) { if (!confirm('Finalizar esta conversa? Ela ficará arquivada e poderá ser aberta novamente.')) return;
    go(async function () { await tremIr('/api/gestor/mensagens/finalizar', { method:'POST', body:{ loja_id:id } }); conversa = 0; toast('Conversa finalizada.'); pintarMsg(); }); };
  window.msReabrir = function (id) { go(async function () { await tremIr('/api/gestor/mensagens/reabrir', { method:'POST', body:{ loja_id:id } }); toast('Conversa reaberta.'); pintarMsg(); }); };

  /* ---------- QUALIDADE ---------- */
  async function pintarQualidade() {
    var box=$('tab-qual'); box.innerHTML='<p class="small muted">Carregando qualidade e ocorrências...</p>';
    await go(async function(){
      var d=await tremIr('/api/gestor/qualidade'), r=d.resumo||{}, oc=d.ocorrencias||[], av=d.avaliacoes||[];
      box.innerHTML='<div class="gx-kpis"><div class="gx-kpi"><span class="small muted">Pedidos (30 dias)</span><b>'+(r.pedidos||0)+'</b></div><div class="gx-kpi"><span class="small muted">Cancelamentos</span><b>'+(r.cancelados||0)+'</b></div><div class="gx-kpi"><span class="small muted">Concluídos</span><b>'+(r.concluidos||0)+'</b></div><div class="gx-kpi"><span class="small muted">Ocorrências abertas</span><b>'+oc.filter(function(x){return x.status!=='resolvida'}).length+'</b></div></div>'+
        '<div class="notice"><i class="fa-solid fa-circle-info"></i><div><b>Central de qualidade</b><div class="xs">Acompanhe problemas relatados pelos clientes, altere o estado durante a apuração e registre a solução. As notas ajudam a identificar lojas que precisam de atenção.</div></div></div>'+
        '<div class="card stack"><b>Ocorrências de pedidos</b>'+(oc.length?oc.map(function(x){return '<div class="card stack"><div class="row between"><b>Pedido #'+x.pedido_id+' · '+esc(x.loja_nome)+'</b><span class="tag">'+esc(x.status)+'</span></div><div class="xs muted">'+esc(x.cliente_nome)+' · '+esc(x.categoria)+' · '+D(x.criado_em)+'</div><p class="small">'+esc(x.descricao)+'</p><select id="qo-s-'+x.id+'" class="field"><option value="aberta" '+(x.status==='aberta'?'selected':'')+'>Aberta</option><option value="em_analise" '+(x.status==='em_analise'?'selected':'')+'>Em análise</option><option value="resolvida" '+(x.status==='resolvida'?'selected':'')+'>Resolvida</option></select><textarea id="qo-r-'+x.id+'" class="field" maxlength="800" placeholder="Anotação ou solução registrada">'+esc(x.resposta||'')+'</textarea><button class="btn btn-soft btn-sm" onclick="qualResolver('+x.id+')">Salvar acompanhamento</button></div>';}).join(''):'<p class="small muted">Nenhuma ocorrência registrada.</p>')+'</div>'+
        '<div class="card stack"><b>Avaliações recentes</b>'+(av.length?av.map(function(x){return '<div class="row between sep"><div><b>'+esc(x.loja_nome)+' · '+('★'.repeat(x.nota))+'</b><div class="xs muted">Pedido #'+x.pedido_id+' · '+esc(x.cliente_nome)+' · '+D(x.criado_em)+'</div>'+(x.comentario?'<div class="small">'+esc(x.comentario)+'</div>':'')+'</div></div>';}).join(''):'<p class="small muted">Ainda não há avaliações.</p>')+'</div>';
    });
  }
  window.qualResolver=function(id){go(async function(){await tremIr('/api/gestor/qualidade/resolver',{method:'POST',body:{ocorrencia_id:id,status:$('qo-s-'+id).value,resposta:$('qo-r-'+id).value}});toast('Acompanhamento salvo.');pintarQualidade();});};

  /* ---------- REPASSES (auditoria) ---------- */
  async function pintarRep() {
    var box = $('tab-rep'); box.innerHTML = '<p class="small muted">Carregando...</p>';
    await go(async function () {
      REP = await tremIr('/api/gestor/repasses');
      var pend = REP.pendentes || [], diverg = REP.divergencias || [], pagos = REP.pagos || [];
      var tot = pend.reduce(function (a, x) { return a + (Number(x.a_pagar_centavos) || 0); }, 0);
      box.innerHTML = '<div class="notice"><i class="fa-solid fa-circle-info"></i><div><b>Fluxo recomendado: Pix manual com conferência</b><div class="xs">A loja paga o entregador pelas corridas concluídas e marca o repasse como pago no painel dela, registrando o comprovante. Este painel do gestor consolida pendências e divergências; ele não movimenta dinheiro. Repasse automático ou divisão no recebimento depende de contratar e integrar um provedor de pagamentos.</div></div></div>' +
        '<div class="gx-kpis"><div class="gx-kpi"><span class="small muted">Pendente para entregadores</span><b>' + R(tot) + '</b><div class="xs muted">Soma de entregas concluídas ainda não marcadas como pagas.</div></div><div class="gx-kpi"><span class="small muted">Divergências</span><b style="color:' + (diverg.length ? 'var(--bad)' : 'inherit') + '">' + diverg.length + '</b><div class="xs muted">Pedidos que precisam de conferência.</div></div></div>' +
        '<div class="card stack"><b>Localizar repasses</b><input id="rep-busca" class="field" placeholder="Filtrar por loja ou entregador" oninput="renderRepasses()"><div id="rep-listas"></div></div>' +
        '<div class="card"><b>O que cada etapa significa</b><div class="small sep"><b>1. Conferir:</b> compare entregas concluídas com os valores devidos.</div><div class="small sep"><b>2. Pagar:</b> a loja faz Pix ao entregador (recomendação simples para começar).</div><div class="small sep"><b>3. Registrar:</b> a loja marca as corridas como pagas e guarda o comprovante para auditoria.</div><div class="small sep"><b>4. Acompanhar:</b> o gestor revisa divergências e atrasos, sem confirmar pagamento no lugar da loja.</div></div>';
      renderRepasses();
    });
  }

  window.renderRepasses = function () {
    if (!REP) return;
    var el = $('rep-listas'); if (!el) return;
    var q = (($('rep-busca') || {}).value || '').trim().toLowerCase();
    var pend = (REP.pendentes || []).filter(function (x) { return !q || (x.loja_nome + ' ' + x.entregador_nome).toLowerCase().indexOf(q) >= 0; });
    var diverg = (REP.divergencias || []).filter(function (x) { return !q || (String(x.id) + ' ' + String(x.problema) + ' ' + String(x.loja_nome || '') + ' ' + String(x.entregador_nome || '')).toLowerCase().indexOf(q) >= 0; });
    var pagos = (REP.pagos || []).filter(function (x) { return !q || (x.loja_nome + ' ' + x.entregador_nome).toLowerCase().indexOf(q) >= 0; });
    el.innerHTML = '<h3 class="h2">Pendentes por loja e entregador</h3>' + (pend.length ? pend.map(function (x) { return '<div class="row between sep"><div><b class="small">' + esc(x.entregador_nome) + '</b><div class="xs muted">Pagador: ' + esc(x.loja_nome) + ' · ' + x.corridas + ' corrida(s) · mais antiga: ' + D(x.mais_antiga) + '</div></div><b>' + R(x.a_pagar_centavos) + '</b></div>'; }).join('') : '<p class="small muted">Nenhuma pendência corresponde ao filtro.</p>') +
      '<h3 class="h2">Divergências para revisar</h3>' + (diverg.length ? diverg.map(function (x) { return '<div class="row between sep"><div class="small">Pedido #' + x.id + '<div class="xs muted">' + esc(x.loja_nome || 'Loja') + ' · ' + esc(x.entregador_nome || 'Sem entregador') + '</div><div class="xs muted">' + esc(x.problema) + '</div></div><span class="tag bad">revisar</span></div>'; }).join('') : '<p class="small muted">Nenhuma divergência corresponde ao filtro.</p>') +
      '<h3 class="h2">Histórico de pagamentos</h3>' + (pagos.length ? pagos.map(function (x) { return '<div class="row between sep"><div class="small">' + esc(x.entregador_nome) + ' · ' + esc(x.loja_nome) + ' · ' + D(x.repasse_em) + (x.repasse_comprovante ? '<div class="xs muted">Comprovante: ' + esc(x.repasse_comprovante) + '</div>' : '') + '</div><b>' + R(x.taxa_entregador_centavos) + '</b></div>'; }).join('') : '<p class="small muted">Nenhum pagamento corresponde ao filtro.</p>');
  };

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
    return '<div class="card stack"><div class="row between"><b><i class="fa-solid ' + a.ic + '"></i> ' + a.nome + '</b><button class="gx-i" title="Informações sobre ' + a.nome + '" onclick="autoInfo(\'' + a.id + '\')">i</button>' +
      '<span class="tag">' + (ultima ? 'rodou ' + D(ultima) : 'aguardando') + '</span></div>' +
      '<p class="small muted" style="margin:0">' + a.desc + '</p>' +
      '<div class="xs muted">' + a.quando + '</div></div>';
  }

  window.autoInfo = function (id) {
    var a = AUTO.find(function (x) { return x.id === id; });
    if (a) alert(a.nome + '\n\nO que faz: ' + a.desc + '\n\nQuando roda: ' + a.quando + '\n\nUse “Executar agora” para iniciar uma verificação manual; os avisos já enviados não são repetidos.');
  };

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
