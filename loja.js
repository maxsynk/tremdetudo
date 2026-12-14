
/* =====================================================================
   Trem de Tudo - Painel da Loja v3
   Corrige: um codigo por pedido (itens agrupados), status que nao volta
   depois de finalizado, itens e servicos com editar/pausar/excluir e
   logo da loja.
   ===================================================================== */

var CATS = ['Mercado','Mercearia','Padaria','Lanchonete','Restaurante','Pizzaria','Doces e bolos',
  'Sorvete e acai','Hortifruti','Acougue','Farmacia','Pet shop','Material de construcao',
  'Papelaria','Salao','Barbearia','Academia','Servicos'];

var IC_CAT = {
  'Mercado':'fa-cart-shopping','Mercearia':'fa-basket-shopping','Padaria':'fa-bread-slice',
  'Lanchonete':'fa-burger','Restaurante':'fa-utensils','Pizzaria':'fa-pizza-slice',
  'Doces e bolos':'fa-cake-candles','Sorvete e acai':'fa-ice-cream','Hortifruti':'fa-carrot',
  'Acougue':'fa-drumstick-bite','Farmacia':'fa-prescription-bottle-medical','Pet shop':'fa-paw',
  'Material de construcao':'fa-trowel-bricks','Papelaria':'fa-pen-ruler','Salao':'fa-scissors',
  'Barbearia':'fa-scissors','Academia':'fa-dumbbell','Servicos':'fa-screwdriver-wrench'
};
function tremIc(c) { return IC_CAT[c] || 'fa-store'; }
function tremCent(v) { return Math.round(Number(String(v).replace(',', '.')) * 100); }
function tremReais(c) { return (Number(c) || 0) / 100; }
function midia(p) { return !p ? '' : (/^(https?:|blob:|data:)/.test(p) ? p : (API_URL + p)); }
function tremVazio(icone, titulo, texto) {
  return '<div class="empty"><i class="fa-solid ' + icone + '"></i><div class="bold" style="color:var(--ink)">' + titulo + '</div><div class="small">' + texto + '</div></div>';
}
function semRota(e) { return !!e && (e.status === 404 || /nao encontrada|n\u00e3o encontrada|not found/i.test(e.message || '')); }
function ligarEnter(id, fn) {
  var el = $(id);
  if (!el) return;
  el.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); fn(); } });
}
function codigoDoPedido(p) { if (!p) return ''; var c = p.codigo_entrega || p.codigo || p.codigoEntrega; return c ? String(c) : ''; }

function tremTk() { return window.api && typeof api.tokenAtual === 'function' ? api.tokenAtual() : ''; }
async function tremIr(caminho, opcoes) {
  opcoes = opcoes || {};
  var cab = Object.assign({}, opcoes.headers || {});
  var t = tremTk();
  if (t) cab.Authorization = 'Bearer ' + t;
  var corpo = opcoes.body;
  if (corpo && !(corpo instanceof Blob) && !(corpo instanceof ArrayBuffer)) {
    cab['Content-Type'] = 'application/json';
    corpo = JSON.stringify(corpo);
  }
  var r = await fetch(API_URL + caminho, { method: opcoes.method || 'GET', headers: cab, body: corpo });
  var d = null; try { d = await r.json(); } catch (_) {}
  if (!r.ok) { var e = new Error((d && d.erro) || ('Erro ' + r.status)); e.status = r.status; throw e; }
  return d;
}

/* ---------- estado ---------- */
var LOJA = null, USUARIO = null;
var PEDIDOS = [], PRODUTOS = [], AGENDA = [], SERVICOS = [], EQUIPE = [];
var tab = 'pedidos', fotoPronta = null, veiculo = 'moto', modoVitrine = false;
var editandoProduto = null, editandoServico = null;

var VITRINE = {
  loja: { id:0, nome:'Mercearia do Ze', categoria:'Mercearia', tipo:'pedido', aberta:1, plano:'destaque',
    logo:null, taxa_entrega_centavos:400, pedido_minimo_centavos:1500, bairro:'Boa Vista' },
  pedidos: [
    { id:1042, status:'Novo Pedido', entrega:'entrega', endereco:'Rua das Flores, 142', pagamento:'Pix', pagamento_status:'informado',
      codigo_entrega:'4821', total_centavos:4068, cliente_nome:'Mariana Silva', cliente_id:9,
      itens:[{ nome:'Arroz Tipo 1 5kg', qty:1, preco_centavos:2690 },{ nome:'Leite Integral 1L', qty:2, preco_centavos:489 }] },
    { id:1041, status:'Em Preparo', entrega:'entrega', endereco:'Av. Boa Vista, 310', pagamento:'Dinheiro', pagamento_status:'dinheiro_na_entrega',
      codigo_entrega:'7735', total_centavos:5480, cliente_nome:'Carlos Eduardo', cliente_id:11,
      itens:[{ nome:'Cafe 500g', qty:2, preco_centavos:1750 }] }
  ],
  pedidos_extra: [
    { id:1039, status:'Concluído', entrega:'entrega', endereco:'Rua A, 10', pagamento:'Pix', pagamento_status:'confirmado', codigo_entrega:'1200', total_centavos:3200, taxa_entregador_centavos:400, entregador_id:13, entregador_nome:'Joao Moto', repasse_pago:0, cliente_nome:'Ana', cliente_id:5, itens:[{ nome:'Cafe 500g', qty:1, preco_centavos:2800 }] }
  ],
  produtos: [
    { id:101, nome:'Arroz Tipo 1 5kg', preco_centavos:2690, unidade:'pacote', foto:null, ativo:1 },
    { id:102, nome:'Cafe Torrado 500g', preco_centavos:1750, unidade:'pacote', foto:null, ativo:1 }
  ],
  agenda: [], servicos: [], equipe: []
};

/* ---------- boot ---------- */
document.addEventListener('DOMContentLoaded', async function () {
  initFormEntregadorLoja();
  $('brand').innerHTML = '<span class="brand-col-v6"><img class="brand-logo-v6" src="splash_trem_de_tudo-v6.svg" alt="Trem de Tudo - Painel da Loja"><span class="brand-sub-v6">Painel da Loja</span></span>';
  trocarTab('pedidos');
  ligarEnter('l-wa', entrar);
  ligarEnter('l-senha', entrar);
  window.addEventListener('scroll', function () { $('topbar').classList.toggle('scrolled', window.scrollY > 8); }, { passive:true });

  if (!window.api || !api.on()) { ligarVitrine(); return; }
  if (!api.temToken()) { $('login-card').classList.remove('hidden'); return; }
  await carregarTudo();
});

function ligarVitrine() {
  modoVitrine = true;
  LOJA = VITRINE.loja; PEDIDOS = VITRINE.pedidos.concat(VITRINE.pedidos_extra || []); PRODUTOS = VITRINE.produtos.slice();
  AGENDA = []; SERVICOS = []; EQUIPE = [];
  $('aviso-vitrine').classList.remove('hidden');
  $('login-card').classList.add('hidden');
  $('painel').classList.remove('hidden');
  pintarLoja(); pintarKpis(); pintarPedidos(); initFormEntregadorLoja(); pintarProdutos(); pintarAgenda(); pintarServicos(); pintarEquipe(); initFormEntregadorLoja();
}

async function conferirPapel() {
  try {
    var d = await tremIr('/api/eu');
    USUARIO = d.usuario || null;
    var p = String((USUARIO && (USUARIO.papel || USUARIO.tipo)) || '').toLowerCase();
    if (p && p !== 'comerciante') return false;
    return true;
  } catch (_) { return false; }
}

async function entrar() {
  var wa = $('l-wa').value.trim(), senha = $('l-senha').value;
  if (!wa || !senha) return toast('Informe WhatsApp e senha.');
  try {
    var u = await api.login('comerciante', wa, senha);
    var p = String((u && (u.papel || u.tipo)) || '').toLowerCase();
    if (p && p !== 'comerciante') { api.sair(); return toast('Este acesso nao e de uma loja.'); }
    $('login-card').classList.add('hidden');
    await carregarTudo();
  } catch (e) { toast(e.message || 'Nao consegui entrar.'); }
}

function sair() { api.sair(); location.reload(); }

function mostrarErro(msg) {
  var cx = $('aviso-erro');
  if (!cx) return;
  if (!msg) { cx.classList.add('hidden'); return; }
  $('aviso-erro-texto').innerHTML = msg;
  cx.classList.remove('hidden');
}

async function carregarTudo() {
  mostrarErro('');
  try {
    var d = await tremIr('/api/comerciante/loja');
    LOJA = d.loja;
  } catch (e) {
    toast(e.message || 'Falha ao carregar a loja.');
    if (e.status === 401 || /entre|acesso negado/i.test(e.message || '')) { api.sair(); $('login-card').classList.remove('hidden'); }
    return;
  }
  if (!(await conferirPapel())) { api.sair(); toast('Sessao de outro perfil. Entre novamente.'); $('login-card').classList.remove('hidden'); return; }
  $('painel').classList.remove('hidden');
  pintarLoja();
  await Promise.all([
    carregarPedidos(), carregarProdutos(), carregarAgenda(),
    carregarServicos(), carregarHorarios(), carregarEquipe()
  ]);
  pintarKpis();
  iniciarAtualizacaoLoja();
}

function trocarTab(t) {
  tab = t;
  ['pedidos','catalogo','agenda','repasses','ajustes'].forEach(function (x) { $('tab-' + x).classList.toggle('hidden', x !== t); });
  document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === t); });
  // O formulário é inserido quando a aba fica visível. Isso evita que um
  // script ainda indisponível no primeiro render deixe apenas um placeholder.
  if (t === 'ajustes') initFormEntregadorLoja();
}

/* ---------- loja / logo / status ---------- */
function pintarLoja() {
  if (!LOJA) return;
  $('nome-loja').textContent = LOJA.nome;
  var av = $('av-loja');
  if (LOJA.logo) av.innerHTML = '<img src="' + midia(LOJA.logo) + '" alt="">';
  else { av.textContent = String(LOJA.nome || 'T').trim().charAt(0).toUpperCase(); }

  var aberta = !!LOJA.aberta;
  $('sw-aberta').classList.toggle('on', aberta);
  $('status').innerHTML =
    '<div class="row">' +
      '<div class="tile ' + (aberta ? 'ok' : 'bad') + '"><i class="fa-solid ' + (aberta ? 'fa-door-open' : 'fa-door-closed') + '"></i></div>' +
      '<div class="grow"><b>' + (aberta ? 'Loja aberta' : 'Loja fechada') + '</b>' +
      '<div class="small muted">' + (aberta ? 'Aparecendo na lista e recebendo pedidos' : 'Abra para receber pedidos') + '</div></div>' +
      '<span class="tag ' + (LOJA.plano === 'destaque' ? 'brand' : '') + '">' + (LOJA.plano === 'destaque' ? 'Destaque' : 'Basico') + '</span>' +
    '</div>';

  $('r-taxa').value = tremReais(LOJA.taxa_entrega_centavos).toFixed(2);
  $('r-minimo').value = tremReais(LOJA.pedido_minimo_centavos).toFixed(2);
  $('r-pix').value = LOJA.chave_pix || ''; $('r-link').value = LOJA.link_pagamento || '';
  $('r-dinheiro').checked = !!LOJA.aceita_dinheiro; $('r-dmax').value = LOJA.dinheiro_max_centavos ? tremReais(LOJA.dinheiro_max_centavos).toFixed(2) : '';

  var caixaL = $('logo-box');
  if (LOJA.logo) {
    caixaL.innerHTML = '<img src="' + midia(LOJA.logo) + '" alt="Logo da loja">';
    $('logo-info').textContent = 'Logo publicada. Ela aparece no app do morador.';
  } else {
    caixaL.innerHTML = '<i class="fa-solid fa-image"></i><span>Enviar logo</span>';
    $('logo-info').textContent = 'Nenhuma logo enviada ainda.';
  }

  var agenda = LOJA.tipo === 'agenda';
  $('card-servico').classList.toggle('hidden', !agenda);
  $('card-horarios').classList.toggle('hidden', !agenda);
  $('lista-produtos').classList.toggle('hidden', agenda);
}

function pintarKpis() {
  var novos = PEDIDOS.filter(function (p) { return p.status === 'Novo Pedido'; }).length;
  var andando = PEDIDOS.filter(function (p) { return p.status === 'Em Preparo' || p.status === 'Saiu para Entrega'; }).length;
  var faturado = PEDIDOS.filter(function (p) { return p.status === 'Concluído'; }).reduce(function (a, p) { return a + (p.total_centavos || 0); }, 0);
  $('kpis').innerHTML =
    '<div class="kpi"><span>Novos</span><b>' + novos + '</b></div>' +
    '<div class="kpi"><span>Em andamento</span><b>' + andando + '</b></div>' +
    '<div class="kpi"><span>Faturado</span><b style="font-size:17px;margin-top:5px">' + brl(tremReais(faturado)) + '</b></div>';
}

async function alternarAberta() {
  var novo = LOJA.aberta ? 0 : 1;
  if (modoVitrine) { LOJA.aberta = novo; pintarLoja(); return toast(novo ? 'Loja aberta' : 'Loja fechada'); }
  try {
    await tremIr('/api/comerciante/abrir', { method:'POST', body:{ aberta: novo } });
    LOJA.aberta = novo; pintarLoja(); toast(novo ? 'Loja aberta' : 'Loja fechada');
  } catch (e) { toast(e.message); }
}

async function salvarRecebimento() {
  var link = $('r-link').value.trim();
  if (link && !/^https:\/\//i.test(link)) return toast('O link precisa comecar com https://');
  var d = { chave_pix: $('r-pix').value.trim(), link_pagamento: link, aceita_dinheiro: $('r-dinheiro').checked ? 1 : 0, dinheiro_max_centavos: tremCent($('r-dmax').value || 0) };
  if (modoVitrine) { Object.assign(LOJA, d); return toast('Recebimento salvo (vitrine).'); }
  try {
    await tremIr('/api/comerciante/regras', { method:'POST', body:Object.assign({ taxa_entrega_centavos: LOJA.taxa_entrega_centavos, pedido_minimo_centavos: LOJA.pedido_minimo_centavos }, d) });
    Object.assign(LOJA, d); toast('Recebimento salvo.');
  } catch (e) { toast(e.message); }
}

async function salvarRegras() {
  var taxa = tremCent($('r-taxa').value || 0);
  var minimo = tremCent($('r-minimo').value || 0);
  if (modoVitrine) { LOJA.taxa_entrega_centavos = taxa; LOJA.pedido_minimo_centavos = minimo; return toast('Regras salvas (vitrine).'); }
  try {
    await tremIr('/api/comerciante/regras', { method:'POST', body:{ taxa_entrega_centavos: taxa, pedido_minimo_centavos: minimo } });
    LOJA.taxa_entrega_centavos = taxa; LOJA.pedido_minimo_centavos = minimo;
    toast('Regras salvas.');
  } catch (e) { toast(e.message); }
}

async function reduzirFoto(arquivo) {
  try {
    var mod = await import('./comprimir-foto.js');
    if (mod && typeof mod.comprimirFoto === 'function') return await mod.comprimirFoto(arquivo);
  } catch (_) {}
  return await new Promise(function (resolve, reject) {
    var leitor = new FileReader();
    leitor.onload = function () {
      var img = new Image();
      img.onload = function () {
        var lado = 600, canvas = document.createElement('canvas');
        canvas.width = lado; canvas.height = lado;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, lado, lado);
        var esc = Math.min(1, lado / img.width, lado / img.height);
        var w = Math.round(img.width * esc), h = Math.round(img.height * esc);
        ctx.drawImage(img, Math.round((lado - w) / 2), Math.round((lado - h) / 2), w, h);
        canvas.toBlob(function (b) {
          if (!b) { reject(new Error('Nao consegui reduzir essa imagem.')); return; }
          if (b.size > 220 * 1024) { reject(new Error('A imagem ficou grande. Tente outra.')); return; }
          resolve(b);
        }, 'image/jpeg', 0.82);
      };
      img.onerror = function () { reject(new Error('Imagem invalida.')); };
      img.src = leitor.result;
    };
    leitor.onerror = function () { reject(new Error('Nao consegui ler o arquivo.')); };
    leitor.readAsDataURL(arquivo);
  });
}

async function escolherLogo(ev) {
  var f = ev.target.files && ev.target.files[0];
  if (!f) return;
  $('logo-info').textContent = 'Reduzindo a imagem...';
  try {
    var blob = await reduzirFoto(f);
    if (modoVitrine) {
      LOJA.logo = URL.createObjectURL(blob);
      pintarLoja(); toast('Logo atualizada (vitrine).'); return;
    }
    var up = await tremIr('/api/fotos', { method:'POST', body: blob, headers:{ 'Content-Type': blob.type } });
    var url = up.url || up.chave;
    if (!url) throw new Error('O servidor nao devolveu o endereco da imagem.');
    await tremIr('/api/comerciante/loja', { method:'POST', body:{ logo: url } });
    LOJA.logo = url;
    pintarLoja(); toast('Logo publicada.');
  } catch (e) {
    $('logo-info').textContent = 'Falha ao enviar a logo.';
    toast(semRota(e) ? 'A rota de logo ainda nao esta publicada no Worker.' : e.message);
  }
  $('logo-input').value = '';
}

async function removerLogo() {
  if (modoVitrine) { LOJA.logo = null; pintarLoja(); return toast('Logo removida (vitrine).'); }
  try {
    await tremIr('/api/comerciante/loja', { method:'POST', body:{ logo: null } });
    LOJA.logo = null; pintarLoja(); toast('Logo removida.');
  } catch (e) { toast(semRota(e) ? 'A rota de logo ainda nao esta publicada no Worker.' : e.message); }
}

/* ---------- pedidos ---------- */
async function carregarPedidos() {
  if (modoVitrine) { pintarPedidos(); return; }
  try {
    var d = await tremIr('/api/comerciante/pedidos');
    PEDIDOS = (d && (d.pedidos || (Array.isArray(d) ? d : []))) || [];
    mostrarErro('');
    pintarPedidos(); pintarKpis();
  } catch (e) {
    var lista = $('lista-pedidos');
    var msg = (e && (e.message || e.erro)) || '';
    var ajuda = (e.rede || e.status === 0) ? 'Confira a internet e toque em Atualizar.'
      : (/^Erro interno/i.test(msg) || e.status === 500 ? 'O servidor falhou ao carregar os pedidos. Toque em Atualizar de novo; se insistir, avise o gestor.'
      : (msg || 'Tente de novo.'));
    lista.innerHTML = tremVazio('fa-triangle-exclamation','Não carregou os pedidos', esc(ajuda));
  }
}

var _pollLojaTimer = null, _pollLojaBusy = false;
async function atualizarPedidosLoja(btn) {
  if (_pollLojaBusy) return;
  _pollLojaBusy = true;
  if (btn) { btn.disabled=true; btn.dataset.label=btn.innerHTML; btn.innerHTML='<i class="fa-solid fa-rotate fa-spin"></i> Atualizando...'; }
  try {
    await carregarPedidos();
    await carregarRepasses();
  } finally {
    if (btn) { btn.disabled=false; btn.innerHTML=btn.dataset.label || '<i class="fa-solid fa-rotate"></i> Atualizar'; }
    _pollLojaBusy = false;
  }
}
function iniciarAtualizacaoLoja() {
  if (_pollLojaTimer) return;
  _pollLojaTimer = setInterval(function () {
    if (document.hidden || modoVitrine || !tremTk() || _pollLojaBusy) return;
    atualizarPedidosLoja();
  }, 12000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && !modoVitrine && tremTk() && !_pollLojaBusy) atualizarPedidosLoja();
  });
}
async function carregarRepasses() {
  if (modoVitrine) { pintarRepasses(); return; }
  // Os repasses são renderizados a partir da mesma lista de pedidos.
  if (!PEDIDOS.length) await carregarPedidos();
  pintarRepasses();
}

/* Agrupa visualmente os pedidos em andamento do mesmo cliente: um cartao,
   todos os itens e UM codigo de entrega. Pedidos finalizados ficam separados. */
function agrupar(lista) {
  var grupos = [], mapa = {};
  lista.forEach(function (p) {
    var fim = (p.status === 'Concluído' || p.status === 'Cancelado');
    var dono = String(p.cliente_id || p.cliente_whatsapp || p.cliente_nome || '');
    var chave = fim ? ('f' + p.id) : ('a' + dono);
    if (!mapa[chave]) {
      mapa[chave] = { base:p, itens:[], ids:[], total:0, status:p.status, codigo:codigoDoPedido(p), endereco:p.endereco, pagamento:p.pagamento, entrega:p.entrega, cliente:p.cliente_nome, pag_status:p.pagamento_status, entregador:p.entregador_nome || '', entregador_id:p.entregador_id || null };
      grupos.push(mapa[chave]);
    }
    var g = mapa[chave];
    g.ids.push(p.id);
    g.itens = g.itens.concat(p.itens || []);
    g.total += (p.total_centavos || 0);
    if (!g.codigo) g.codigo = codigoDoPedido(p);
    if (!g.entregador && p.entregador_nome) g.entregador = p.entregador_nome;
    if (!g.entregador_id && p.entregador_id) g.entregador_id = p.entregador_id;
    var ia = ORDER_FLOW.indexOf(g.status), ib = ORDER_FLOW.indexOf(p.status);
    if (ia < 0 || (ib >= 0 && ib < ia)) g.status = p.status;
  });
  return grupos;
}

function pagTxt(g) {
  var st = g.pag_status, p = g.pagamento || '';
  if (st === 'confirmado') return p + ' - pago';
  if (st === 'informado') return p + ' - AGUARDANDO CONFIRMACAO';
  if (st === 'dinheiro_na_entrega') return 'Dinheiro na entrega';
  return p;
}

function pintarPedidos() {
  pintarRepasses();
  var caixa = $('lista-pedidos');
  if (!PEDIDOS.length) { caixa.innerHTML = tremVazio('fa-receipt','Nenhum pedido ainda','Quando um cliente pedir, aparece aqui.'); return; }
  var grupos = agrupar(PEDIDOS);
  caixa.innerHTML = grupos.map(function (g) {
    var idx = ORDER_FLOW.indexOf(g.status);
    var novo = g.status === 'Novo Pedido';
    var fim = g.status === 'Concluído';
    var proximoStatus = g.entrega === 'retirada' && g.status === 'Em Preparo' ? 'Concluído' : (ORDER_FLOW[idx + 1] || 'Concluído');
    var rotuloAvancar = g.entrega === 'entrega' && g.status === 'Em Preparo' ? 'Aguardar entregador' : (proximoStatus === 'Concluído' ? 'Finalizar pedido' : 'Avançar');
    var bloquearAvancoLoja = g.entrega === 'entrega' && g.status === 'Em Preparo';
    if (g.entrega === 'entrega' && g.status === 'Em Preparo' && g.entregador_id) rotuloAvancar = 'Aguardando saída do entregador';
    if (g.entrega === 'entrega' && g.status === 'Em Preparo' && !g.entregador_id) rotuloAvancar = 'Aguardando aceite do entregador';
    if (g.entrega === 'entrega' && g.status === 'Saiu para Entrega') rotuloAvancar = 'Em rota com entregador';
    if (g.entrega === 'entrega' && g.status === 'Concluído') rotuloAvancar = 'Concluído';
    var aguardandoEntregador = g.entrega === 'entrega' && (g.status === 'Em Preparo' || g.status === 'Saiu para Entrega');
    var estadoEntregador = g.entrega === 'entrega' && g.status === 'Em Preparo'
      ? (g.entregador ? 'Entregador aceitou: ' + esc(g.entregador) : 'Pedido pronto; aguardando um entregador aceitar.')
      : (g.entrega === 'entrega' && g.status === 'Saiu para Entrega' ? 'Entregador saiu para entrega' + (g.entregador ? ': ' + esc(g.entregador) : '.') : '');
    var podeExcluirSemEntregador = g.entrega === 'entrega' && g.status === 'Em Preparo' && !g.entregador_id;
    var itens = (g.itens || []).map(function (i) {
      return '<div class="row between small"><span>' + (i.qty || 1) + 'x ' + esc(i.nome || '') + '</span>' +
        '<span class="muted">' + brl(tremReais(i.preco_centavos) * (i.qty || 1)) + '</span></div>';
    }).join('');
    return '<div class="card ' + (novo ? 'new' : '') + (fim ? ' fim' : '') + '">' +
      '<div class="row between"><b>#' + g.ids.join(' + #') + ' - ' + esc(g.cliente || 'Cliente') + '</b>' +
      '<span class="tag ' + (fim ? 'ok' : (novo ? 'brand' : '')) + '">' + esc(g.status) + '</span></div>' +
      (itens ? '<div style="margin-top:8px">' + itens + '</div>' : '') +
      '<p class="small muted" style="margin-top:8px"><i class="fa-solid fa-location-dot"></i> ' +
        esc(g.entrega === 'retirada' ? 'Retirada na loja' : (g.endereco || '')) + '</p>' +
      '<div class="track">' + ORDER_FLOW.map(function (_, i) { return '<i class="' + (i <= idx ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
      (estadoEntregador ? '<p class="small" style="color:var(--brand);margin:8px 0"><i class="fa-solid fa-motorcycle"></i> ' + estadoEntregador + '</p>' : '') +
      (g.entrega === 'entrega' && g.status === 'Saiu para Entrega' && !g.entregador ? '<p class="small" style="color:var(--bad);margin:8px 0">Pedido saiu para entrega sem entregador atribuído. Fale com o gestor.</p>' : '') +
      (g.entrega === 'entrega' && g.status === 'Concluído' && g.entregador ? '<p class="small muted" style="margin:8px 0"><i class="fa-solid fa-motorcycle"></i> Entregue por: <b>' + esc(g.entregador) + '</b></p>' : '') +
      (g.codigo && !fim ? '<div class="codigo-box"><div><div class="xs muted">Codigo de entrega</div><b class="small">O entregador confirma com este numero</b></div><span class="codigo">' + esc(g.codigo) + '</span></div>' : '') +
      '<div class="row between sep" style="gap:8px;flex-wrap:wrap"><div><b>' + brl(tremReais(g.total)) +
        ' <span class="muted small" style="font-weight:500">' + esc(pagTxt(g)) + '</span></b></div>' +
        ((g.pag_status === 'informado' || (g.pag_status === 'recusado' && g.status === 'Novo Pedido')) ? '<button class="btn btn-soft btn-sm" onclick="confirmarPag(\'' + g.ids.join(',') + '\')">' + (g.pag_status === 'recusado' ? 'Confirmar agora' : 'Confirmar pagamento') + '</button>' : '') +
        (g.pag_status === 'recusado' ? '<span class="small" style="color:var(--bad)">Pagamento recusado</span>' : '') +
        '<div class="row" style="gap:6px;margin-left:auto">' +
        '<button class="btn btn-primary btn-sm" ' + (fim || bloquearAvancoLoja || g.status === 'Cancelado' ? 'disabled' : '') + ' onclick="avancarGrupo(\'' + g.ids.join(',') + '\')">' +
        (fim ? 'Finalizado' : (g.status === 'Cancelado' ? 'Cancelado' : rotuloAvancar)) + '</button>' +
        (g.status === 'Cancelado' ? '<button class="btn btn-perigo btn-sm" onclick="excluirPedidoLoja(\'' + g.ids.join(',') + '\')">Excluir</button>' : (!fim ? '<button class="btn btn-ghost btn-sm" onclick="cancelarPedidoLoja(\'' + g.ids.join(',') + '\')">Cancelar pedido</button>' : '')) +
        '</div></div>' +
      (fim ? '<div class="xs muted center" style="margin-top:8px">Finalizado. Este pedido nao muda mais.</div>' : '') +
    '</div>';
  }).join('');
  avisarPagamento(grupos);
}

var PAG_VISTOS = {};
function avisarPagamento(grupos) {
  if (typeof window.avisarPagamento === 'function') return; // o modal global cuida do aviso e do retry seguro
  var m = $('pag-modal');
  var g = grupos.find(function (x) { return x.pag_status === 'informado' && !PAG_VISTOS[x.ids.join(',')]; });
  if (!g) return;
  var k = g.ids.join(',');
  $('pag-modal-info').innerHTML = '<b>Pedido #' + g.ids.join(' + #') + '</b><br>' + esc(g.cliente || 'Cliente') + '<br><span style="font-size:28px;font-weight:800">' + brl(tremReais(g.total)) + '</span><br><span class="small muted">' + esc(g.pagamento || '') + '</span>';
  $('pag-modal-ok').onclick = async function () { await confirmarPag(k); if (!String($('pag-modal-info').textContent).includes('AGUARDANDO')) { PAG_VISTOS[k] = 1; m.style.display = 'none'; } };
  $('pag-modal-no').onclick = function () { m.style.display = 'none'; };
  m.style.display = 'flex';
  try { if (navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch (e) {}
}

async function confirmarPag(idsTxt) {
  var ids = String(idsTxt).split(',').map(Number).filter(Boolean);
  if (modoVitrine) {
    PEDIDOS.forEach(function (p) { if (ids.indexOf(p.id) >= 0) p.pagamento_status = 'confirmado'; });
    pintarPedidos(); return toast('Pagamento confirmado (vitrine).');
  }
  try {
    for (var i = 0; i < ids.length; i++) await tremIr('/api/comerciante/pedidos/pagamento', { method:'POST', body:{ pedido_id: ids[i], pagamento_status:'confirmado' } });
    await carregarPedidos(); toast('Pagamento confirmado. Pode preparar!');
  } catch (e) { toast(e.message); }
}

function pintarRepasses() {
  var box = $('lista-repasses'); if (!box) return;
  var por = {};
  PEDIDOS.forEach(function (p) {
    if (p.status !== 'Concluído' || p.entrega === 'retirada' || !p.entregador_id || p.repasse_pago) return;
    var n = p.entregador_nome || 'Entregador', t = p.taxa_entregador_centavos || 0;
    if (!por[n]) por[n] = { total:0, ids:[] };
    por[n].total += t; por[n].ids.push(p.id);
  });
  var nomes = Object.keys(por);
  if (!nomes.length) { box.innerHTML = tremVazio('fa-wallet', 'Nada a repassar', 'As taxas das entregas concluidas aparecem aqui.'); return; }
  box.innerHTML = nomes.map(function (n) {
    return '<div class="card"><div class="row between"><div><b>' + esc(n) + '</b><div class="small muted">' + por[n].ids.length + ' corrida(s) a pagar</div></div>' +
      '<b>' + brl(tremReais(por[n].total)) + '</b></div>' +
      '<button class="btn btn-primary btn-block btn-sm" style="margin-top:10px" onclick="marcarRepasse(\'' + por[n].ids.join(',') + '\')">Marcar como pago</button></div>';
  }).join('');
}

async function marcarRepasse(idsTxt) {
  var ids = String(idsTxt).split(',').map(Number).filter(Boolean);
  if (modoVitrine) { PEDIDOS.forEach(function (p) { if (ids.indexOf(p.id) >= 0) p.repasse_pago = 1; }); pintarRepasses(); return toast('Repasse marcado como pago (vitrine).'); }
  try {
    var r = await tremIr('/api/comerciante/repasses/pagar', { method:'POST', body:{ pedido_ids: ids } });
    await carregarPedidos();
    if (!r || !Number(r.pagos)) return toast('Nenhum repasse foi atualizado. Confira se a corrida foi concluída e pertence a esta loja.');
    toast('Repasse marcado como pago.');
  } catch (e) { toast(e.message || 'Nao consegui marcar o repasse.'); }
}

/* Sessão recusada pelo servidor: limpa o token vencido e devolve a tela de
   entrada, senão o lojista fica preso em "Acesso negado" sem saber o motivo. */
function tratarSessaoExpirada() {
  try { api.sair(); } catch (_) {}
  toast('Sua sessão expirou. Entre novamente para continuar.');
  var login = $('login-card'), painel = $('painel');
  if (login) login.classList.remove('hidden');
  if (painel) painel.classList.add('hidden');
  if (_pollLojaTimer) { clearInterval(_pollLojaTimer); _pollLojaTimer = null; }
}

async function cancelarPedidoLoja(idsTxt) {
  var ids = String(idsTxt).split(',').map(Number).filter(Boolean);
  if (!ids.length || !(await confirmar('Cancelar pedido', 'Deseja cancelar este pedido? A loja e o cliente verão a atualização.', 'Cancelar pedido'))) return;
  try {
    for (var i = 0; i < ids.length; i++) {
      await tremIr('/api/comerciante/pedidos/cancelar?pedido_id=' + encodeURIComponent(ids[i]), { method:'POST', body:{ pedido_id:ids[i] } });
    }
    await carregarPedidos();
    toast('Pedido cancelado.');
  } catch (e) {
    if (e && (e.status === 401 || /acesso negado/i.test(e.message || ''))) return tratarSessaoExpirada();
    toast(e.message || 'Nao consegui cancelar o pedido.');
  }
}

async function excluirPedidoLoja(idsTxt) {
  var ids = String(idsTxt).split(',').map(Number).filter(Boolean);
  if (!ids.length || !(await confirmar('Excluir pedido cancelado', 'Essa ação remove permanentemente o pedido e os itens. Não pode ser desfeita.', 'Excluir definitivamente'))) return;
  try {
    for (var i = 0; i < ids.length; i++) {
      await tremIr('/api/comerciante/pedidos/excluir-cancelado?pedido_id=' + encodeURIComponent(ids[i]), { method:'POST', body:{ pedido_id:ids[i] } });
    }
    await carregarPedidos();
    toast('Pedido cancelado excluido.');
  } catch (e) { toast(e.message || 'Nao consegui excluir.'); }
}

async function avancarGrupo(idsTxt) {
  var ids = String(idsTxt).split(',').map(function (x) { return Number(x); }).filter(Boolean);
  if (!ids.length) return;
  var pend = ids.some(function (id) { var p = PEDIDOS.find(function (x) { return x.id === id; }); return p && p.pagamento !== 'Dinheiro' && p.pagamento_status !== 'confirmado'; });
  if (pend) { toast('Confirme o pagamento antes de avancar.'); return; }
  if (modoVitrine) {
    ids.forEach(function (id) {
      var p = PEDIDOS.find(function (x) { return x.id === id; });
      if (!p) return;
      var i = ORDER_FLOW.indexOf(p.status);
      if (i >= 0 && i < ORDER_FLOW.length - 1) p.status = ORDER_FLOW[i + 1];
    });
    pintarPedidos(); pintarKpis(); return toast('Pedidos avancados (vitrine).');
  }

  var problemas = [];
  for (var k = 0; k < ids.length; k++) {
    var p = PEDIDOS.find(function (x) { return x.id === ids[k]; });
    if (!p) continue;
    var i = ORDER_FLOW.indexOf(p.status);
    if (i < 0 || i >= ORDER_FLOW.length - 1) continue;
    var destino = p.entrega === 'retirada' && p.status === 'Em Preparo' ? 'Concluído' : ORDER_FLOW[i + 1];
    try {
      await tremIr('/api/comerciante/pedidos/status', { method:'POST', body:{ pedido_id:p.id, status: destino } });
    } catch (e) {
      problemas.push('#' + p.id + ': ' + e.message);
    }
  }
  /* Recarrega SEMPRE do servidor: o que manda e o banco, nao a tela. */
  await carregarPedidos();
  if (problemas.length) toast(problemas[0]);
  else toast('Pedido atualizado.');
}

/* ---------- catalogo ---------- */
async function carregarProdutos() {
  if (modoVitrine) { pintarProdutos(); return; }
  try {
    var d = await tremIr('/api/comerciante/produtos');
    PRODUTOS = d.produtos || [];
  } catch (e) {
    PRODUTOS = [];
    if (!semRota(e)) toast(e.message);
  }
  pintarProdutos();
}

function pintarProdutos() {
  if (LOJA && LOJA.tipo === 'agenda') { $('lista-produtos').innerHTML = tremVazio('fa-scissors','Loja de agenda','Esta loja trabalha com servicos, nao com itens.'); return; }
  if (!PRODUTOS.length) { $('lista-produtos').innerHTML = tremVazio('fa-box-open','Nenhum item cadastrado','Cadastre o primeiro item no formulario acima.'); return; }
  $('lista-produtos').innerHTML = PRODUTOS.map(function (it) {
    var img = midia(it.foto);
    var ativo = (it.ativo === undefined || !!it.ativo);
    if (editandoProduto === it.id) {
      return '<div class="linha-prod" style="display:block">' +
        '<input class="field" id="ep-nome" value="' + esc(it.nome) + '" placeholder="Nome" enterkeyhint="next">' +
        '<div class="row" style="margin-top:8px">' +
          '<input class="field" id="ep-preco" type="number" step="0.01" inputmode="decimal" value="' + tremReais(it.preco_centavos).toFixed(2) + '" placeholder="Preco" enterkeyhint="next">' +
          '<input class="field" id="ep-unidade" value="' + esc(it.unidade || 'un') + '" placeholder="Unidade" enterkeyhint="done">' +
        '<textarea class="field" id="ep-desc" rows="2" maxlength="300" placeholder="Descrição (opcional)" enterkeyhint="done">' + esc(it.descricao || '') + '</textarea>' +
        '</div>' +
        '<div class="acoes">' +
          '<button class="btn btn-ghost btn-sm" onclick="limparFormItem()">Cancelar</button>' +
          '<button class="btn btn-primary btn-sm" onclick="salvarEdicaoProduto(' + it.id + ')">Salvar</button>' +
        '</div></div>';
    }
    return '<div class="linha-prod ' + (ativo ? '' : 'pausado') + '">' +
      '<div class="thumb" style="width:52px;height:52px">' +
        (img ? '<img src="' + img + '" alt="">' : '<i class="fa-solid fa-box-open muted"></i>') +
      '</div>' +
      '<div class="grow" style="min-width:0"><div class="bold small ellipsis">' + esc(it.nome) + '</div>' +
      '<div class="xs muted">Unidade: ' + esc(it.unidade || 'un') + (it.descricao ? ' · ' + esc(it.descricao) : '') + (ativo ? '' : ' - pausado') + '</div>' +
      '<div class="acoes">' +
        '<button class="btn btn-ghost btn-xs" onclick="editarProduto(' + it.id + ')"><i class="fa-solid fa-pen"></i> Editar</button>' +
        '<button class="btn btn-soft btn-xs" onclick="alternarProduto(' + it.id + ', ' + (ativo ? 'false' : 'true') + ')">' + (ativo ? 'Pausar' : 'Ativar') + '</button>' +
        '<button class="btn btn-perigo btn-xs" onclick="excluirProduto(' + it.id + ')"><i class="fa-solid fa-trash"></i> Excluir</button>' +
      '</div></div>' +
      '<b>' + brl(tremReais(it.preco_centavos)) + '</b>' +
    '</div>';
  }).join('');
}

function editarProduto(id) { editandoProduto = id; pintarProdutos(); }
function limparFormItem() {
  editandoProduto = null;
  if ($('p-nome')) $('p-nome').value = '';
  if ($('p-preco')) $('p-preco').value = '';
  if ($('p-unidade')) $('p-unidade').value = '';
  if ($('p-desc')) $('p-desc').value = '';
  fotoPronta = null;
  var caixa = $('photo');
  if (caixa) { caixa.classList.remove('has-photo'); caixa.innerHTML = '<i class="fa-solid fa-camera"></i><span>Toque para enviar</span>'; }
  if ($('foto-info')) $('foto-info').textContent = '';
  if ($('titulo-item')) $('titulo-item').textContent = 'Novo item';
  if ($('btn-salvar-item')) $('btn-salvar-item').textContent = 'Salvar no catalogo';
  var bc = $('btn-cancelar-item'); if (bc) bc.classList.add('hidden');
  pintarProdutos();
}

async function salvarEdicaoProduto(id) {
  var nome = $('ep-nome').value.trim();
  var preco = tremCent($('ep-preco').value);
  var unidade = $('ep-unidade').value.trim() || 'un';
  if (!nome) return toast('Informe o nome do item.');
  if (isNaN(preco)) return toast('Informe o preco.');
  if (modoVitrine) {
    var it = PRODUTOS.find(function (x) { return x.id === id; });
    if (it) { it.nome = nome; it.preco_centavos = preco; it.unidade = unidade; it.descricao = (($('ep-desc') || {}).value || '').trim(); }
    editandoProduto = null; pintarProdutos(); return toast('Item atualizado (vitrine).');
  }
  try {
    await tremIr('/api/comerciante/produtos/editar', { method:'POST', body:{ produto_id:id, nome:nome, preco_centavos:preco, unidade:unidade, descricao: (($('ep-desc') || {}).value || '').trim() } });
    editandoProduto = null;
    await carregarProdutos();
    toast('Item atualizado.');
  } catch (e) { toast(semRota(e) ? 'A rota de editar item ainda nao esta publicada no Worker.' : e.message); }
}

async function alternarProduto(id, ativo) {
  if (modoVitrine) {
    var it = PRODUTOS.find(function (x) { return x.id === id; });
    if (it) it.ativo = ativo ? 1 : 0;
    pintarProdutos();
    return toast(ativo ? 'Item ativado (vitrine).' : 'Item pausado (vitrine).');
  }
  try {
    await tremIr('/api/comerciante/produtos/ativo', { method:'POST', body:{ produto_id: id, ativo: ativo } });
    await carregarProdutos();
    toast(ativo ? 'Item voltou para a vitrine.' : 'Item pausado. Ele some da loja para o cliente.');
  } catch (e) { toast(semRota(e) ? 'A rota de ativar item ainda nao esta publicada no Worker.' : e.message); }
}

async function excluirProduto(id) {
  var it = PRODUTOS.find(function (x) { return x.id === id; });
  if (!(await confirmar('Excluir item', 'Excluir "' + ((it && it.nome) || 'este item') + '" do catálogo? Esta ação não pode ser desfeita.', 'Excluir item'))) return;
  if (modoVitrine) {
    PRODUTOS = PRODUTOS.filter(function (x) { return x.id !== id; });
    pintarProdutos(); return toast('Item excluido (vitrine).');
  }
  try {
    await tremIr('/api/comerciante/produtos/excluir', { method:'POST', body:{ produto_id:id } });
    await carregarProdutos();
    toast('Item excluido.');
  } catch (e) { toast(semRota(e) ? 'A rota de excluir item ainda nao esta publicada no Worker.' : e.message); }
}

async function escolherFoto(ev) {
  var f = ev.target.files && ev.target.files[0];
  if (!f) return;
  var caixa = $('photo');
  caixa.classList.add('has-photo');
  caixa.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Reduzindo...</span>';
  try {
    var blob = await reduzirFoto(f);
    fotoPronta = { blob: blob, url: URL.createObjectURL(blob) };
    caixa.innerHTML = '<img src="' + fotoPronta.url + '" alt="Previa">';
    $('foto-info').textContent = 'Foto pronta: ' + Math.round(blob.size / 1024) + ' KB (quadrada 600px, fundo branco).';
  } catch (e) {
    fotoPronta = null;
    caixa.classList.remove('has-photo');
    caixa.innerHTML = '<i class="fa-solid fa-camera"></i><span>Toque para enviar</span>';
    $('foto-info').textContent = '';
    toast(e.message || 'Falha ao processar a foto.');
  }
}

async function salvarProduto() {
  var nome = $('p-nome').value.trim();
  var preco = tremCent($('p-preco').value);
  var unidade = $('p-unidade').value.trim() || 'un';
  if (!nome) return toast('Informe o nome do item.');
  if (isNaN(preco)) return toast('Informe o preco.');

  var foto = null;
  if (fotoPronta) {
    if (modoVitrine) { foto = fotoPronta.url; }
    else {
      try {
        var up = await tremIr('/api/fotos', { method:'POST', body: fotoPronta.blob, headers:{ 'Content-Type': fotoPronta.blob.type } });
        foto = up.url || up.chave;
      } catch (e2) { return toast('Foto: ' + e2.message); }
    }
  }

  if (modoVitrine) {
    PRODUTOS.unshift({ id: Date.now(), nome: nome, descricao: (($('p-desc') || {}).value || '').trim(), preco_centavos: preco, unidade: unidade, foto: foto, ativo: 1 });
  } else {
    try {
      await tremIr('/api/comerciante/produtos', { method:'POST', body:{ nome: nome, preco_centavos: preco, unidade: unidade, foto: foto, descricao: (($('p-desc') || {}).value || '').trim() } });
    } catch (e3) { return toast(e3.message); }
    await carregarProdutos();
  }

  limparFormItem();
  toast('Item salvo no catalogo.');
}

/* ---------- agenda e servicos ---------- */
async function carregarAgenda() {
  if (modoVitrine) { pintarAgenda(); return; }
  try {
    var d = await tremIr('/api/comerciante/agendamentos');
    AGENDA = d.agendamentos || [];
  } catch (e) {
    AGENDA = [];
    if (!semRota(e)) toast(e.message);
  }
  pintarAgenda();
}

function pintarAgenda() {
  var caixa = $('lista-agenda');
  var agenda = LOJA && LOJA.tipo === 'agenda';
  if (!AGENDA.length) {
    caixa.innerHTML = tremVazio('fa-calendar-days', agenda ? 'Nenhum horario marcado' : 'Sem agenda',
      agenda ? 'Os horarios escolhidos pelos clientes aparecem aqui.' : 'Esta loja trabalha com catalogo, nao com agenda.');
    return;
  }
  caixa.innerHTML = AGENDA.map(function (a) {
    var dataBR = (a.dia && a.dia.indexOf('-') > 0) ? a.dia.split('-').reverse().join('/') : esc(a.dia || '');
    var cancelado = a.status === 'Cancelado';
    var atendido = a.status === 'Atendido';
    return '<div class="card row between">' +
      '<div><div class="bold" style="color:var(--brand-text)">' + dataBR + ' - ' + esc(a.horario) + '</div>' +
      '<b>' + esc(a.cliente_nome || 'Cliente') + '</b>' +
      '<div class="small muted">' + esc(a.servico_nome || '') + ' - ' + esc(a.status || '') + '</div></div>' +
      '<div style="text-align:right"><b>' + brl(tremReais(a.preco_centavos)) + '</b>' +
      (cancelado || atendido ? '' : '<div><button class="btn btn-ghost btn-sm" style="margin-top:6px" onclick="mudarAgendamento(' + a.id + ', \'Atendido\')">Atendido</button></div>') +
      '</div></div>';
  }).join('');
}

async function mudarAgendamento(id, status) {
  if (modoVitrine) return toast('No modo vitrine nao grava.');
  try {
    await tremIr('/api/comerciante/agendamentos/status', { method:'POST', body:{ agendamento_id: id, status: status } });
    await carregarAgenda();
    toast('Agendamento marcado como ' + status.toLowerCase() + '.');
  } catch (e) { toast(semRota(e) ? 'A rota de agenda ainda nao esta publicada no Worker.' : e.message); }
}

async function carregarServicos() {
  if (modoVitrine || !LOJA || LOJA.tipo !== 'agenda') { pintarServicos(); return; }
  try {
    var d = await tremIr('/api/comerciante/servicos');
    SERVICOS = d.servicos || [];
  } catch (e) {
    SERVICOS = [];
    if (!semRota(e)) toast(e.message);
  }
  pintarServicos();
}

function pintarServicos() {
  if (!LOJA || LOJA.tipo !== 'agenda') { $('lista-servicos').innerHTML = '<p class="small muted">Sem servicos nesta loja.</p>'; return; }
  if (!SERVICOS.length) { $('lista-servicos').innerHTML = '<p class="small muted">Nenhum servico cadastrado ainda.</p>'; return; }
  $('lista-servicos').innerHTML = SERVICOS.map(function (s) {
    if (editandoServico === s.id) {
      return '<div style="padding:10px 0">' +
        '<input class="field" id="es-nome" value="' + esc(s.nome) + '" placeholder="Servico" enterkeyhint="next">' +
        '<div class="row" style="margin-top:8px">' +
          '<input class="field" id="es-preco" type="number" step="0.01" inputmode="decimal" value="' + tremReais(s.preco_centavos).toFixed(2) + '" placeholder="Preco" enterkeyhint="next">' +
          '<input class="field" id="es-duracao" type="number" inputmode="numeric" value="' + (s.duracao_min || 30) + '" placeholder="Minutos" enterkeyhint="done">' +
        '</div>' +
        '<div class="acoes"><button class="btn btn-ghost btn-sm" onclick="limparFormServico()">Cancelar</button>' +
        '<button class="btn btn-primary btn-sm" onclick="salvarEdicaoServico(' + s.id + ')">Salvar</button></div></div>';
    }
    return '<div class="row between" style="padding:10px 0;border-bottom:1px solid var(--line)">' +
      '<div><div class="bold small">' + esc(s.nome) + '</div>' +
      '<div class="xs muted">' + (s.duracao_min || 30) + ' min</div></div>' +
      '<div style="text-align:right"><b>' + brl(tremReais(s.preco_centavos)) + '</b>' +
      '<div class="acoes">' +
        '<button class="btn btn-ghost btn-xs" onclick="editarServico(' + s.id + ')">Editar</button>' +
        '<button class="btn btn-perigo btn-xs" onclick="excluirServico(' + s.id + ')">Excluir</button>' +
      '</div></div></div>';
  }).join('');
}

function editarServico(id) { editandoServico = id; pintarServicos(); }
function limparFormServico() {
  editandoServico = null;
  if ($('s-nome')) $('s-nome').value = '';
  if ($('s-preco')) $('s-preco').value = '';
  if ($('s-duracao')) $('s-duracao').value = '';
  if ($('titulo-servico')) $('titulo-servico').textContent = 'Novo servico';
  if ($('btn-salvar-servico')) $('btn-salvar-servico').textContent = 'Salvar servico';
  var bc = $('btn-cancelar-servico'); if (bc) bc.classList.add('hidden');
  pintarServicos();
}

async function salvarEdicaoServico(id) {
  var nome = $('es-nome').value.trim();
  var preco = tremCent($('es-preco').value || 0);
  var duracao = Number($('es-duracao').value) || 30;
  if (!nome) return toast('Informe o nome do servico.');
  if (modoVitrine) {
    var s = SERVICOS.find(function (x) { return x.id === id; });
    if (s) { s.nome = nome; s.preco_centavos = preco; s.duracao_min = duracao; }
    editandoServico = null; pintarServicos(); return toast('Servico atualizado (vitrine).');
  }
  try {
    await tremIr('/api/comerciante/servicos/editar', { method:'POST', body:{ servico_id:id, nome:nome, preco_centavos:preco, duracao_min:duracao } });
    editandoServico = null;
    await carregarServicos();
    toast('Servico atualizado.');
  } catch (e) { toast(semRota(e) ? 'A rota de editar servico ainda nao esta publicada no Worker.' : e.message); }
}

async function excluirServico(id) {
  var s = SERVICOS.find(function (x) { return x.id === id; });
  if (!(await confirmar('Excluir serviço', 'Excluir o serviço "' + ((s && s.nome) || '') + '"?', 'Excluir serviço'))) return;
  if (modoVitrine) { SERVICOS = SERVICOS.filter(function (x) { return x.id !== id; }); pintarServicos(); return toast('Servico excluido (vitrine).'); }
  try {
    await tremIr('/api/comerciante/servicos/excluir', { method:'POST', body:{ servico_id:id } });
    await carregarServicos();
    toast('Servico excluido.');
  } catch (e) { toast(semRota(e) ? 'A rota de excluir servico ainda nao esta publicada no Worker.' : e.message); }
}

async function salvarServico() {
  var nome = $('s-nome').value.trim();
  var preco = tremCent($('s-preco').value || 0);
  var duracao = Number($('s-duracao').value) || 30;
  if (!nome) return toast('Informe o nome do servico.');
  if (modoVitrine) { SERVICOS.unshift({ id: Date.now(), nome: nome, preco_centavos: preco, duracao_min: duracao }); }
  else {
    try {
      await tremIr('/api/comerciante/servicos', { method:'POST', body:{ nome: nome, preco_centavos: preco, duracao_min: duracao } });
    } catch (e) {
      return toast(semRota(e) ? 'A rota de servicos ainda nao esta publicada no Worker.' : e.message);
    }
    await carregarServicos();
  }
  limparFormServico();
  toast('Servico salvo.');
}

async function carregarHorarios() {
  if (modoVitrine || !LOJA || LOJA.tipo !== 'agenda') return;
  try {
    var d = await tremIr('/api/comerciante/horarios');
    $('h-lista').value = (d.horarios || []).map(function (h) { return h.horario; }).join(', ');
  } catch (e) {
    if (!semRota(e)) toast(e.message);
  }
}

async function salvarHorarios() {
  var lista = $('h-lista').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  if (!lista.length) return toast('Informe ao menos um horario.');
  if (lista.some(function (h) { return !/^\d{2}:\d{2}$/.test(h); })) return toast('Use o formato 09:00, separado por virgula.');
  if (modoVitrine) return toast('No modo vitrine nao grava.');
  try {
    await tremIr('/api/comerciante/horarios', { method:'POST', body:{ horarios: lista } });
    toast('Horarios salvos.');
  } catch (e) { toast(e.message); }
}

/* ---------- equipe ---------- */
function setVeiculo(v, el) {
  veiculo = v;
  ['ch-moto','ch-bike'].forEach(function (i) { $(i).classList.remove('on'); });
  el.classList.add('on');
}

async function carregarEquipe() {
  if (modoVitrine) { pintarEquipe(); return; }
  try {
    var d = await tremIr('/api/comerciante/entregadores');
    EQUIPE = d.entregadores || [];
  } catch (e) {
    EQUIPE = [];
    if (!semRota(e)) toast(e.message);
  }
  pintarEquipe();
}

function pintarEquipe() {
  if (!EQUIPE.length) { $('lista-equipe').innerHTML = '<p class="small muted">Nenhum entregador cadastrado pela loja.</p>'; return; }
  $('lista-equipe').innerHTML = EQUIPE.map(function (e) {
    return '<div class="row between" style="padding:10px 0;border-bottom:1px solid var(--line)">' +
      '<div><div class="bold small">' + esc(e.nome) + '</div>' +
      '<div class="xs muted">' + esc(e.veiculo || '') + ' - ' + esc(e.whatsapp || '') + '</div></div>' +
      '<div style="text-align:right"><span class="tag ' + (e.aprovado ? 'ok' : '') + '">' + (e.aprovado ? 'Ativo' : 'Pendente') + '</span>' +
      '<div class="acoes"><button class="btn btn-soft btn-xs" onclick="editarEntregadorLoja(' + e.id + ')">Editar</button><button class="btn btn-perigo btn-xs" onclick="excluirEntregador(' + e.id + ')">Excluir</button></div></div></div>';
  }).join('');
}

function initFormEntregadorLoja() {
  var box=$('e-form'); if(!box) return;
  if(typeof TremCad==='undefined') { box.innerHTML='<p class="small muted">Carregando formulário completo...</p>'; return; }
  if(box.dataset.ready) return;
  box.innerHTML=TremCad.entregadorHTML('e');
  TremCad.ligarEntregador('e');
  box.dataset.ready='1';
}
async function criarEntregador() {
  if (modoVitrine) return toast('No modo vitrine nao da para cadastrar.');
  if (typeof TremCad==='undefined') return toast('Faltou carregar o formulario completo. Recarregue a pagina.');
  var r=TremCad.lerEntregador('e');
  if(r.erro) return toast(r.erro);
  try {
    await tremIr('/api/comerciante/entregadores', { method:'POST', body:r.dados });
    $('e-form').innerHTML=''; delete $('e-form').dataset.ready;
    initFormEntregadorLoja();
    await carregarEquipe();
    toast('Entregador cadastrado com dados completos.');
  } catch (e) { toast(e.message); }
}

async function editarEntregadorLoja(id) {
  var e = EQUIPE.find(function(x){return Number(x.id)===Number(id);}); if(!e)return;
  var nome = prompt('Nome completo:',e.nome||''); if(nome===null)return;
  var whatsapp = prompt('WhatsApp:',e.whatsapp||''); if(whatsapp===null)return;
  if(modoVitrine){ e.nome=nome; e.whatsapp=whatsapp; pintarEquipe(); return toast('Dados editados (vitrine).'); }
  try { await tremIr('/api/comerciante/entregadores/editar',{method:'POST',body:{usuario_id:id,nome:nome,whatsapp:whatsapp}}); await carregarEquipe(); toast('Cadastro atualizado.'); }
  catch(err){toast(err.message||'Não foi possível atualizar.');}
}

async function excluirEntregador(id) {
  if (!(await confirmar('Excluir entregador', 'Remover este entregador da equipe da loja?', 'Excluir entregador'))) return;
  if (modoVitrine) { EQUIPE = EQUIPE.filter(function (x) { return x.id !== id; }); pintarEquipe(); return toast('Excluido (vitrine).'); }
  try {
    await tremIr('/api/comerciante/entregadores/excluir', { method:'POST', body:{ usuario_id:id } });
    await carregarEquipe();
    toast('Entregador removido.');
  } catch (e) { toast(semRota(e) ? 'A rota de excluir entregador ainda nao esta publicada no Worker.' : e.message); }
}
