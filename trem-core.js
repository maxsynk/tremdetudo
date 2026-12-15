/* ======================================================================
   trem-core.js v3.1 — compartilhado pelas telas
   Tema · utilidades · marca · Enter nos formulários · sessão por papel ·
   e a camada tremApi, que fala com o Worker quando o api.js está
   configurado e, quando não está, roda o mesmo sistema no banco local
   do navegador (modo demonstração, com as mesmas regras).
   ====================================================================== */

/* ---------- TEMA ---------- */
const THEME_KEY = 'trem-theme';
const THEME_LABEL = { auto: 'Automático', light: 'Claro', dark: 'Escuro' };
const THEME_ICON = { auto: 'fa-circle-half-stroke', light: 'fa-sun', dark: 'fa-moon' };
let themeMode = 'auto';
try { themeMode = localStorage.getItem(THEME_KEY) || 'auto'; } catch (_) {}

function metaTema() {
  const todas = document.getElementsByTagName('meta');
  for (let i = 0; i < todas.length; i++) if (todas[i].getAttribute('name') === 'theme-color') return todas[i];
  return null;
}
function applyTheme() {
  let escuroNoSistema = false;
  try { escuroNoSistema = window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (_) {}
  const dark = themeMode === 'dark' || (themeMode === 'auto' && escuroNoSistema);
  document.documentElement.setAttribute('data-tema', dark ? 'dark' : 'light');
  // atualiza todas as metas theme-color (as paginas tem mais de uma)
  const metas = document.getElementsByTagName('meta');
  for (let i = 0; i < metas.length; i++) {
    if (metas[i].getAttribute('name') === 'theme-color') metas[i].setAttribute('content', dark ? '#0F0F0F' : '#FFFFFF');
  }
  const el = document.getElementById('theme-btn');
  const icon = el ? el.querySelector('i') : null;
  if (icon) icon.className = 'fa-solid ' + THEME_ICON[themeMode];
}
function cycleTheme() {
  const ordem = ['auto', 'light', 'dark'];
  themeMode = ordem[(ordem.indexOf(themeMode) + 1) % ordem.length];
  try { localStorage.setItem(THEME_KEY, themeMode); } catch (_) {}
  applyTheme();
  toast('Tema: ' + THEME_LABEL[themeMode]);
}
applyTheme();
try {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
    if (themeMode === 'auto') applyTheme();
  });
} catch (_) {}
document.addEventListener('DOMContentLoaded', applyTheme);

/* ---------- CONSTANTES ---------- */
const ORDER_FLOW = ['Novo Pedido', 'Em Preparo', 'Saiu para Entrega', 'Concluído'];
const VEICULOS = ['moto', 'bicicleta'];
const CATS_LOJA = ['Mercado', 'Mercearia', 'Padaria', 'Lanchonete', 'Restaurante', 'Pizzaria', 'Doces e bolos',
  'Sorvete e açaí', 'Hortifruti', 'Açougue', 'Farmácia', 'Pet shop', 'Material de construção',
  'Papelaria', 'Salão', 'Barbearia', 'Academia', 'Serviços'];
const CAT_ICON = {
  'Mercado': 'fa-cart-shopping', 'Mercearia': 'fa-basket-shopping', 'Padaria': 'fa-bread-slice',
  'Lanchonete': 'fa-burger', 'Restaurante': 'fa-utensils', 'Pizzaria': 'fa-pizza-slice',
  'Doces e bolos': 'fa-cake-candles', 'Sorvete e açaí': 'fa-ice-cream', 'Hortifruti': 'fa-carrot',
  'Açougue': 'fa-drumstick-bite', 'Farmácia': 'fa-prescription-bottle-medical', 'Pet shop': 'fa-paw',
  'Material de construção': 'fa-trowel-bricks', 'Papelaria': 'fa-pen-ruler', 'Salão': 'fa-scissors',
  'Barbearia': 'fa-scissors', 'Academia': 'fa-dumbbell', 'Serviços': 'fa-screwdriver-wrench',
};

/* ---------- UTILIDADES ---------- */
const $ = (id) => document.getElementById(id);
const brl = (n) => 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',');
const rate = (n) => Number(n || 0).toFixed(1).replace('.', ',');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[c]));
const soDigitos = (v) => String(v || '').replace(/\D/g, '');
const centavos = (v) => Math.max(0, Math.round(Number(String(v).replace(',', '.')) * 100) || 0);
const reais = (c) => (Number(c) || 0) / 100;
const iconeCategoria = (c) => CAT_ICON[c] || 'fa-store';
const hojeISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const agoraISO = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const dataBR = (iso) => (!iso || String(iso).indexOf('-') < 0) ? String(iso || '') : String(iso).split(' ')[0].split('-').reverse().join('/');
const horaBR = (iso) => (!iso || String(iso).indexOf(' ') < 0) ? '' : String(iso).split(' ')[1].slice(0, 5);
const codigoBonito = (c) => String(c || '').replace(/\D/g, '').padStart(4, '0').split('').join(' ');
const fotoSrc = (f) => {
  if (!f) return '';
  if (/^(https?:|data:|blob:)/i.test(f)) return f;
  return (typeof API_URL !== 'undefined' ? API_URL : '') + f;
};

function toast(msg) {
  let t = $('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast hidden'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), 3200);
}

function confirmar(titulo, textoAviso, rotulo) {
  return new Promise((res) => {
    const ov = document.createElement('div');
    ov.className = 'overlay top';
    ov.innerHTML =
      '<div class="sheet"><div class="sheet-body stack">' +
        '<h2 class="h2">' + esc(titulo) + '</h2>' +
        '<p class="small muted">' + esc(textoAviso || '') + '</p>' +
        '<button class="btn btn-perigo btn-block" data-sim>' + esc(rotulo || 'Confirmar') + '</button>' +
        '<button class="btn btn-ghost btn-block" data-nao>Cancelar</button>' +
      '</div></div>';
    document.body.appendChild(ov);
    const fim = (v) => { ov.remove(); res(v); };
    const sim = ov.querySelector('[data-sim]');
    const nao = ov.querySelector('[data-nao]');
    sim.onclick = () => fim(true);
    nao.onclick = () => fim(false);
    ov.onclick = (ev) => { if (ev.target === ov) fim(false); };
  });
}

/* ---------- MARCA ----------
   A marca usa um trem vetorial inline para nao depender de um PNG externo. */
function svgMarca(px) {
  const t = px || 48;
  return '<svg class="brand-train" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="' + t + '" height="' + t + '" role="img" aria-label="Trem de Tudo">' +
    '<rect width="64" height="64" rx="16" fill="currentColor"/>' +
    '<path d="M17 15h25a7 7 0 0 1 7 7v19H13V19a4 4 0 0 1 4-4Z" fill="#fff"/>' +
    '<path d="M19 20h9v10h-9zm13 0h11v10H32z" fill="#00C853"/>' +
    '<path d="M13 36h36v5H13zm5 5h26l-4 8H22z" fill="#fff"/>' +
    '<circle cx="23" cy="51" r="5" fill="#27221f"/><circle cx="40" cy="51" r="5" fill="#27221f"/>' +
    '<path d="M25 57h13" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>' +
    '</svg>';
}
function marcaHTML(opt) {
  const o = opt || {};
  const linha = o.sub ? '<div class="tagline">' + esc(o.sub) + '</div>'
    : (o.tagline ? '<div class="tagline">Tem de tudo no seu bairro, uai!</div>' : '');
  return '<span class="brand-arrival" aria-label="Trem de Tudo">' +
    '<span class="brand-engine" aria-hidden="true">' + svgMarca(48) + '</span>' +
    '<span class="brand-copy"><span class="wordmark"><span class="word-car">Trem</span><span class="de">de</span><span class="word-car tudo">Tudo</span></span>' + linha + '</span>' +
    '</span>';
}
// Mantem compatibilidade com as paginas que chamam brandHTML.
function brandHTML(opt) { return marcaHTML(opt); }
// Foto da loja na lista. Sem logo, mostra o ícone da categoria.
function marcaLoja(loja, px) {
  const t = px || 48;
  const url = fotoSrc(loja && loja.logo);
  if (url) return '<span class="loja-logo" style="width:' + t + 'px;height:' + t + 'px"><img src="' + esc(url) + '" alt=""></span>';
  return '<span class="loja-logo vazio" style="width:' + t + 'px;height:' + t + 'px"><i class="fa-solid ' +
    iconeCategoria(loja && loja.categoria) + '"></i></span>';
}

/* ---------- ENTER ACIONA A AÇÃO ---------- */
function aoEnter(campos, acao) {
  const lista = Array.isArray(campos) ? campos : [campos];
  lista.forEach((id) => {
    const el = $(id);
    if (el) el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); acao(); } });
  });
}
// Vale para qualquer campo dentro do bloco, inclusive os criados depois.
function entrarComEnter(alvo, acao) {
  const el = typeof alvo === 'string' ? $(alvo) : alvo;
  if (!el) return;
  el.addEventListener('keydown', (ev) => {
    const tag = ev.target && ev.target.tagName;
    if (ev.key === 'Enter' && tag !== 'BUTTON' && tag !== 'TEXTAREA') { ev.preventDefault(); acao(); }
  });
}

/* ---------- FOTO: reduz e envia ---------- */
async function comprimirImagem(arquivo, lado, maxBytes) {
  const alvoLado = lado || 600;
  const limite = maxBytes || 120 * 1024;
  if (!arquivo || String(arquivo.type).indexOf('image/') !== 0) throw new Error('Escolha uma imagem.');
  const img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  let ladoAtual = alvoLado, qualidade = 0.75, blob = null;
  for (let i = 0; i < 8; i++) {
    blob = await desenharQuadrado(img, ladoAtual, qualidade);
    if (blob.size <= limite) break;
    if (qualidade > 0.45) qualidade -= 0.1; else ladoAtual = Math.round(ladoAtual * 0.85);
  }
  if (img.close) img.close();
  if (!blob || blob.size > limite) throw new Error('Não consegui reduzir essa foto. Tente outra.');
  return blob;
}
async function desenharQuadrado(img, lado, qualidade) {
  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, lado, lado);
  const escala = Math.min(1, lado / img.width, lado / img.height);
  const w = Math.round(img.width * escala), h = Math.round(img.height * escala);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, Math.round((lado - w) / 2), Math.round((lado - h) / 2), w, h);
  let blob = await new Promise((r) => c.toBlob(r, 'image/webp', qualidade));
  if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', qualidade));
  return blob;
}
// Devolve a URL para guardar (servidor no modo real, dataURL no modo local).
async function subirFoto(arquivo, lojaId) {
  const blob = await comprimirImagem(arquivo);
  const r = await tremApi.enviarFoto(blob, lojaId);
  return { url: r.url || r.chave, bytes: blob.size, blob };
}

/* ======================================================================
   BANCO LOCAL — modo demonstração (quando o api.js está sem endereço).
   Guarda as mesmas regras do servidor, para o app treinar sozinho.
   ====================================================================== */
const TREM_DB_KEY = 'trem-db-v3';
const TREM_SESSAO_PREFIX = 'trem-sessao-v4:';
const tremAppAtual = () => {
  const p = String(location.pathname || '').toLowerCase();
  return p.endsWith('loja.html') ? 'comerciante' : p.endsWith('entregador.html') ? 'entregador' : p.endsWith('gestor.html') ? 'gestor' : 'cliente';
};
const TREM_SESSAO_KEY = () => TREM_SESSAO_PREFIX + tremAppAtual();
const tremHash = (s) => { let h = 5381; const t = String(s); for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0; return 'h' + h.toString(16); };
const codigo4 = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0');

function tremSeed() {
  return {
    bairros: [{ id: 1, nome: 'Boa Vista', ativo: 1 }],
    usuarios: [
      { id: 1, papel: 'gestor', nome: 'Gestor Boa Vista', whatsapp: '34999990000', senha: tremHash('123456'), bairro_id: 1, ativo: 1 },
      { id: 2, papel: 'comerciante', nome: 'Zé da Mercearia', whatsapp: '34999990001', senha: tremHash('123456'), bairro_id: 1, ativo: 1 },
      { id: 3, papel: 'comerciante', nome: 'Rita Lanches', whatsapp: '34999990002', senha: tremHash('123456'), bairro_id: 1, ativo: 1 },
      { id: 4, papel: 'comerciante', nome: 'Marcos Barbearia', whatsapp: '34999990003', senha: tremHash('123456'), bairro_id: 1, ativo: 1 },
      { id: 5, papel: 'entregador', nome: 'Pedro Alves', whatsapp: '34999990011', senha: tremHash('123456'), bairro_id: 1, ativo: 1 },
      { id: 6, papel: 'entregador', nome: 'Ana Paula', whatsapp: '34999990012', senha: tremHash('123456'), bairro_id: 1, ativo: 1 },
      { id: 7, papel: 'cliente', nome: 'Marina Silva', whatsapp: '34999990021', senha: tremHash('123456'), bairro_id: 1, ativo: 1 },
    ],
    entregadores: [
      { usuario_id: 5, veiculo: 'moto', origem: 'proprio', loja_id: null, aprovado: 1, disponivel: 1 },
      { usuario_id: 6, veiculo: 'bicicleta', origem: 'proprio', loja_id: null, aprovado: 0, disponivel: 0 },
    ],
    lojas: [
      { id: 1, dono_id: 2, bairro_id: 1, nome: 'Mercearia do Zé', categoria: 'Mercearia', tipo: 'pedido', aberta: 1, ativa: 1, plano: 'destaque', taxa_entrega_centavos: 400, pedido_minimo_centavos: 1500, logo: null, tempo_estimado: '25-35 min', avaliacao: 4.8, avaliacoes: 132 },
      { id: 2, dono_id: 3, bairro_id: 1, nome: 'Lanchonete Trem Bão', categoria: 'Lanchonete', tipo: 'pedido', aberta: 1, ativa: 1, plano: 'destaque', taxa_entrega_centavos: 500, pedido_minimo_centavos: 2000, logo: null, tempo_estimado: '30-45 min', avaliacao: 4.9, avaliacoes: 318 },
      { id: 3, dono_id: 4, bairro_id: 1, nome: 'Barbearia Boa Vista', categoria: 'Barbearia', tipo: 'agenda', aberta: 1, ativa: 1, plano: 'basico', taxa_entrega_centavos: 0, pedido_minimo_centavos: 0, logo: null, tempo_estimado: 'Agenda', avaliacao: 4.9, avaliacoes: 207 },
    ],
    produtos: [
      { id: 101, loja_id: 1, nome: 'Arroz Tipo 1 5kg', descricao: 'Grãos selecionados.', preco_centavos: 2690, unidade: 'pacote', foto: null, ativo: 1 },
      { id: 102, loja_id: 1, nome: 'Café Torrado 500g', descricao: 'Torra média, do Sul de Minas.', preco_centavos: 1750, unidade: 'pacote', foto: null, ativo: 1 },
      { id: 103, loja_id: 1, nome: 'Leite Integral 1L', descricao: 'Longa vida.', preco_centavos: 489, unidade: 'unidade', foto: null, ativo: 1 },
      { id: 201, loja_id: 2, nome: 'X-Tropeiro Artesanal', descricao: 'Hambúrguer, feijão tropeiro, ovo e queijo.', preco_centavos: 2490, unidade: 'lanche', foto: null, ativo: 1 },
      { id: 202, loja_id: 2, nome: 'Suco de Laranja 500ml', descricao: 'Espremido na hora.', preco_centavos: 850, unidade: 'copo', foto: null, ativo: 1 },
    ],
    servicos: [
      { id: 301, loja_id: 3, nome: 'Corte degradê + acabamento', preco_centavos: 3500, duracao_min: 40, ativo: 1 },
      { id: 302, loja_id: 3, nome: 'Barba com toalha quente', preco_centavos: 2500, duracao_min: 30, ativo: 1 },
    ],
    horarios: [
      { id: 1, loja_id: 3, horario: '09:00' }, { id: 2, loja_id: 3, horario: '10:00' },
      { id: 3, loja_id: 3, horario: '14:00' }, { id: 4, loja_id: 3, horario: '15:30' },
      { id: 5, loja_id: 3, horario: '17:00' },
    ],
    pedidos: [],
    pedido_itens: [],
    agendamentos: [],
  };
}

let L = null;
function tremAbrir() {
  if (L) return L;
  try { const raw = localStorage.getItem(TREM_DB_KEY); if (raw) L = JSON.parse(raw); } catch (_) {}
  if (!L || !L.lojas) L = tremSeed();
  return L;
}
function tremSalvar() { try { localStorage.setItem(TREM_DB_KEY, JSON.stringify(L)); } catch (_) { toast('Sem espaço no navegador para salvar.'); } }
const novoId = (arr) => arr.reduce((a, x) => Math.max(a, x.id || 0), 0) + 1;

const localSessao = {
  por(usuario_id) { try { localStorage.setItem(TREM_SESSAO_KEY(), JSON.stringify({ usuario_id })); } catch (_) {} },
  sair() { try { localStorage.removeItem(TREM_SESSAO_KEY()); } catch (_) {} },
  usuario() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(TREM_SESSAO_KEY()) || 'null'); } catch (_) {}
    if (!s) return null;
    return tremAbrir().usuarios.find((u) => u.id === s.usuario_id && u.ativo) || null;
  },
};

const local = (() => {
  const D = () => tremAbrir();
  const perfil = (u) => {
    const p = { id: u.id, papel: u.papel, nome: u.nome, whatsapp: u.whatsapp, bairro_id: u.bairro_id };
    if (u.papel === 'comerciante') {
      const l = D().lojas.find((x) => x.dono_id === u.id);
      if (l) { p.loja_id = l.id; p.loja = l; }
    }
    if (u.papel === 'entregador') Object.assign(p, D().entregadores.find((e) => e.usuario_id === u.id) || {});
    return p;
  };
  const exigir = (papel) => {
    const u = localSessao.usuario();
    if (!u || u.papel !== papel) { const e = new Error('Acesso negado.'); e.status = 401; throw e; }
    return u;
  };
  const falha = (msg, status) => { const e = new Error(msg); e.status = status || 400; throw e; };
  const comBairro = (l) => Object.assign({}, l, { bairro: (D().bairros.find((b) => b.id === l.bairro_id) || {}).nome || '' });
  const itensDo = (id) => D().pedido_itens.filter((i) => i.pedido_id === id);

  // Só avança, nunca volta (mesma regra do servidor).
  const avancar = (pedido, novo, deQuem, codigo) => {
    const iAtual = ORDER_FLOW.indexOf(pedido.status), iNovo = ORDER_FLOW.indexOf(novo);
    if (iNovo < 0) falha('Status inválido.');
    if (pedido.status === 'Concluído') falha('Este pedido já foi finalizado e não muda mais.', 409);
    if (iNovo <= iAtual) falha('O pedido já está em "' + pedido.status + '".', 409);
    if (deQuem === 'loja' && pedido.entrega === 'retirada' && novo === 'Concluído' && soDigitos(codigo) !== pedido.codigo_entrega)
      falha('Código de entrega incorreto.', 403);
    pedido.status = novo;
    pedido.atualizado_em = agoraISO();
    if (novo === 'Saiu para Entrega') pedido.saiu_em = agoraISO();
    if (novo === 'Concluído') pedido.concluido_em = agoraISO();
    tremSalvar();
    return { ok: true, pedido_id: pedido.id, status: novo };
  };

  return {
    local: true,
    temSessao: () => !!localSessao.usuario(),

    inicio: async () => {
      // local: sem banners demo; retorna lista vazia
      return { banners: [], aviso: null };
    },
    bairros: async () => { tremAbrir(); return { bairros: D().bairros.filter((b) => b.ativo).map((b) => ({ id: b.id, nome: b.nome })) }; },
    lojas: async (bairroId) => ({
      lojas: D().lojas.filter((l) => l.ativa && (!bairroId || l.bairro_id === Number(bairroId)))
        .map(comBairro)
        .sort((a, b) => (b.aberta - a.aberta) || ((b.plano === 'destaque') - (a.plano === 'destaque')) || a.nome.localeCompare(b.nome)),
    }),
    lojaDetalhe: async (id) => {
      tremAbrir();
      const l = D().lojas.find((x) => x.id === Number(id) && x.ativa);
      if (!l) falha('Loja não encontrada.', 404);
      return {
        loja: comBairro(l),
        produtos: D().produtos.filter((p) => p.loja_id === l.id && p.ativo),
        servicos: D().servicos.filter((s) => s.loja_id === l.id && s.ativo),
        horarios: D().horarios.filter((h) => h.loja_id === l.id).map((h) => h.horario).sort(),
      };
    },

    entrar: async (app, whatsapp, senha) => {
      tremAbrir();
      const wa = soDigitos(whatsapp);
      const u = D().usuarios.find((x) => x.whatsapp === wa && x.papel === app && x.ativo);
      if (!u || u.senha !== tremHash(senha)) falha('WhatsApp ou senha incorretos.', 401);
      localSessao.por(u.id);
      return perfil(u);
    },
    sair: () => { localSessao.sair(); },
    eu: async () => {
      const u = localSessao.usuario();
      if (!u) falha('Entre de novo.', 401);
      return { usuario: perfil(u) };
    },
    cadastro: async (d) => {
      tremAbrir();
      const wa = soDigitos(d.whatsapp);
      if (!d.nome || wa.length < 10 || wa.length > 14) falha('Informe nome e WhatsApp com DDD.');
      if (!d.senha || d.senha.length < 6) falha('A senha precisa ter 6 caracteres ou mais.');
      if (D().usuarios.some((u) => u.whatsapp === wa && u.papel === d.papel)) falha('Esse WhatsApp já está cadastrado.', 409);
      const id = novoId(D().usuarios);
      const u = { id, papel: d.papel, nome: d.nome, whatsapp: wa, senha: tremHash(d.senha), bairro_id: Number(d.bairro_id) || 1, ativo: 1 };
      if (d.papel === 'cliente') Object.assign(u, {
        cpf: soDigitos(d.cpf), email: d.email || null,
        endereco: d.endereco_texto || d.endereco || '', cep: d.cep || '', rua: d.rua || '', numero: d.numero || '',
        complemento: d.complemento || '', bairro_nome: d.bairro_nome || '', cidade: d.cidade || '', uf: d.uf || '',
        referencia: d.referencia || '', cor_casa: d.cor_casa || '', observacao: d.observacao || ''
      });
      D().usuarios.push(u);
      if (d.papel === 'entregador') D().entregadores.push({ usuario_id: id, veiculo: VEICULOS.indexOf(d.veiculo) >= 0 ? d.veiculo : 'moto', origem: 'proprio', loja_id: null, aprovado: 0, disponivel: 0,
        ...(d.cpf ? { cpf: soDigitos(d.cpf), nascimento: d.nascimento || null, email: d.email || null, placa: d.placa || null, modelo_veiculo: d.modelo_veiculo || null,
          cnh_categoria: d.cnh_categoria || null, cep: d.cep || '', rua: d.rua || '', numero: d.numero || '', complemento: d.complemento || '',
          bairro_nome: d.bairro_nome || '', cidade: d.cidade || '', uf: d.uf || '', referencia: d.referencia || '' } : {}) });
      tremSalvar();
      return { ok: true };
    },
    salvarEndereco: async (d) => {
      const u = exigir('cliente');
      Object.assign(u, {
        endereco: d.endereco_texto || d.endereco || '', cep: d.cep || '', rua: d.rua || '', numero: d.numero || '',
        complemento: d.complemento || '', bairro_nome: d.bairro_nome || '', cidade: d.cidade || '', uf: d.uf || '',
        referencia: d.referencia || '', cor_casa: d.cor_casa || '', observacao: d.observacao || ''
      });
      tremSalvar();
      return { ok: true, usuario: perfil(u) };
    },
    trocarSenha: async (atual, nova) => {
      const u = localSessao.usuario();
      if (!u) falha('Entre de novo.', 401);
      if (u.senha !== tremHash(atual)) falha('Senha atual incorreta.', 403);
      if (!nova || nova.length < 6) falha('A senha nova precisa ter 6 caracteres ou mais.');
      u.senha = tremHash(nova);
      tremSalvar();
      return { ok: true };
    },

    /* cliente */
    criarPedido: async (c) => {
      const u = exigir('cliente');
      const loja = D().lojas.find((l) => l.id === Number(c.loja_id) && l.ativa);
      if (!loja) falha('Loja não encontrada.');
      if (!loja.aberta) falha('A loja está fechada agora.');
      const linhas = [];
      for (const i of (c.itens || [])) {
        const prod = D().produtos.find((x) => x.id === Number(i.produto_id) && x.loja_id === loja.id && x.ativo);
        if (!prod) falha('Um dos itens não está mais disponível.');
        linhas.push({ produto_id: prod.id, nome: prod.nome, preco_centavos: prod.preco_centavos, qty: Math.max(1, Math.min(99, Number(i.qty) || 1)) });
      }
      if (!linhas.length) falha('Seu pedido está sem itens.');
      const subtotal = linhas.reduce((a, l) => a + l.preco_centavos * l.qty, 0);
      if (subtotal < (loja.pedido_minimo_centavos || 0)) falha('O pedido mínimo desta loja é ' + brl(reais(loja.pedido_minimo_centavos)) + '.');
      const enderecoCompleto = c.entrega === 'retirada' ? '' : String(c.endereco || u.endereco || '').trim();
      const endereco = c.entrega === 'retirada' ? 'Retirada na loja' : enderecoCompleto.slice(0, 180);
      if (c.entrega !== 'retirada' && !endereco) falha('Informe o endereço de entrega.');
      const taxa = c.entrega === 'retirada' ? 0 : (loja.taxa_entrega_centavos || 0);

      const aberto = D().pedidos.find((p) => p.cliente_id === u.id && p.loja_id === loja.id &&
        (p.status === 'Novo Pedido' || p.status === 'Em Preparo') && p.entrega === c.entrega && p.endereco === endereco);
      if (aberto) {
        linhas.forEach((l) => D().pedido_itens.push(Object.assign({ id: novoId(D().pedido_itens), pedido_id: aberto.id }, l)));
        aberto.subtotal_centavos += subtotal;
        aberto.taxa_centavos = taxa;
        aberto.total_centavos = aberto.subtotal_centavos + taxa;
        aberto.atualizado_em = agoraISO();
        tremSalvar();
        return { ok: true, pedido_id: aberto.id, codigo_entrega: aberto.codigo_entrega, agrupado: true, total_centavos: aberto.total_centavos };
      }
      const id = novoId(D().pedidos);
      const pedido = {
        id, cliente_id: u.id, loja_id: loja.id, entregador_id: null, entrega: c.entrega, endereco,
        pagamento: String(c.pagamento || 'Pix na entrega'), subtotal_centavos: subtotal, taxa_centavos: taxa,
        total_centavos: subtotal + taxa, codigo_entrega: codigo4(), status: 'Novo Pedido',
        criado_em: agoraISO(), atualizado_em: agoraISO(), aceito_em: null, saiu_em: null, concluido_em: null,
      };
      D().pedidos.push(pedido);
      linhas.forEach((l) => D().pedido_itens.push(Object.assign({ id: novoId(D().pedido_itens), pedido_id: id }, l)));
      tremSalvar();
      return { ok: true, pedido_id: id, codigo_entrega: pedido.codigo_entrega, agrupado: false, total_centavos: pedido.total_centavos };
    },
    meusPedidos: async () => {
      const u = exigir('cliente');
      return {
        pedidos: D().pedidos.filter((p) => p.cliente_id === u.id).sort((a, b) => b.id - a.id).map((p) => {
          const l = D().lojas.find((x) => x.id === p.loja_id) || {};
          return Object.assign({}, p, { loja_nome: l.nome, loja_logo: l.logo, itens: itensDo(p.id) });
        }),
      };
    },
    marcarAgendamento: async (c) => {
      const u = exigir('cliente');
      const loja = D().lojas.find((l) => l.id === Number(c.loja_id) && l.ativa && l.tipo === 'agenda');
      if (!loja) falha('Loja não encontrada.');
      const serv = D().servicos.find((s) => s.id === Number(c.servico_id) && s.loja_id === loja.id && s.ativo);
      if (!serv) falha('Serviço não encontrado.');
      if (!D().horarios.some((h) => h.loja_id === loja.id && h.horario === c.horario)) falha('Esse horário não é atendido pela loja.');
      if (D().agendamentos.some((a) => a.loja_id === loja.id && a.dia === c.dia && a.horario === c.horario && a.status !== 'Cancelado'))
        falha('Esse horário já foi marcado. Escolha outro.', 409);
      const id = novoId(D().agendamentos);
      D().agendamentos.push({ id, cliente_id: u.id, loja_id: loja.id, servico_id: serv.id, dia: c.dia, horario: c.horario, preco_centavos: serv.preco_centavos, status: 'Confirmado', criado_em: agoraISO() });
      tremSalvar();
      return { ok: true, agendamento_id: id };
    },
    meusAgendamentos: async () => {
      const u = exigir('cliente');
      return {
        agendamentos: D().agendamentos.filter((a) => a.cliente_id === u.id).map((a) => Object.assign({}, a, {
          loja_nome: (D().lojas.find((l) => l.id === a.loja_id) || {}).nome,
          servico_nome: (D().servicos.find((s) => s.id === a.servico_id) || {}).nome,
        })),
      };
    },

    /* comerciante */
    minhaLoja: async () => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      if (!l) falha('Loja não encontrada.', 403);
      return { loja: comBairro(l) };
    },
    salvarLoja: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      if (!l) falha('Loja não encontrada.', 403);
      if (c.aberta !== undefined) l.aberta = c.aberta ? 1 : 0;
      if (c.taxa_entrega_centavos !== undefined) l.taxa_entrega_centavos = Number(c.taxa_entrega_centavos) || 0;
      if (c.pedido_minimo_centavos !== undefined) l.pedido_minimo_centavos = Number(c.pedido_minimo_centavos) || 0;
      if (c.tempo_estimado !== undefined) l.tempo_estimado = c.tempo_estimado;
      if (c.logo !== undefined) l.logo = c.logo || null;
      tremSalvar();
      return { ok: true, loja: l };
    },
    produtos: async () => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      return { produtos: D().produtos.filter((p) => p.loja_id === l.id).sort((a, b) => b.ativo - a.ativo || b.id - a.id) };
    },
    salvarProduto: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      if (!String(c.nome || '').trim()) falha('Informe o nome do item.');
      const id = novoId(D().produtos);
      D().produtos.push({
        id, loja_id: l.id, nome: String(c.nome).trim(), descricao: c.descricao || '',
        preco_centavos: Number(c.preco_centavos) || 0, unidade: c.unidade || 'un', foto: c.foto || null, ativo: 1,
      });
      tremSalvar();
      return { ok: true, produto_id: id };
    },
    editarProduto: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      const p = D().produtos.find((x) => x.id === Number(c.produto_id) && x.loja_id === l.id);
      if (!p) falha('Item não encontrado.', 404);
      if (c.nome !== undefined) p.nome = String(c.nome).trim();
      if (c.descricao !== undefined) p.descricao = c.descricao;
      if (c.preco_centavos !== undefined) p.preco_centavos = Number(c.preco_centavos) || 0;
      if (c.unidade !== undefined) p.unidade = c.unidade || 'un';
      if (c.foto !== undefined) p.foto = c.foto || null;
      tremSalvar();
      return { ok: true };
    },
    ativarProduto: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      const p = D().produtos.find((x) => x.id === Number(c.produto_id) && x.loja_id === l.id);
      if (!p) falha('Item não encontrado.', 404);
      p.ativo = c.ativo ? 1 : 0;
      tremSalvar();
      return { ok: true };
    },
    excluirProduto: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      const id = Number(c.produto_id);
      const p = D().produtos.find((x) => x.id === id && x.loja_id === l.id);
      if (!p) falha('Item não encontrado.', 404);
      if (D().pedido_itens.some((i) => i.produto_id === id)) {
        p.ativo = 0; tremSalvar();
        return { ok: true, pausado: true, aviso: 'Este item já tem pedidos no histórico. Ele foi pausado em vez de apagado.' };
      }
      L.produtos = D().produtos.filter((x) => x.id !== id);
      tremSalvar();
      return { ok: true };
    },
    servicos: async () => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      return { servicos: D().servicos.filter((s) => s.loja_id === l.id) };
    },
    salvarServico: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      if (!String(c.nome || '').trim()) falha('Informe o nome do serviço.');
      const id = novoId(D().servicos);
      D().servicos.push({ id, loja_id: l.id, nome: String(c.nome).trim(), preco_centavos: Number(c.preco_centavos) || 0, duracao_min: Number(c.duracao_min) || 30, ativo: 1 });
      tremSalvar();
      return { ok: true, servico_id: id };
    },
    editarServico: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      const s = D().servicos.find((x) => x.id === Number(c.servico_id) && x.loja_id === l.id);
      if (!s) falha('Serviço não encontrado.', 404);
      if (c.nome !== undefined) s.nome = String(c.nome).trim();
      if (c.preco_centavos !== undefined) s.preco_centavos = Number(c.preco_centavos) || 0;
      if (c.duracao_min !== undefined) s.duracao_min = Number(c.duracao_min) || 30;
      tremSalvar();
      return { ok: true };
    },
    excluirServico: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      const id = Number(c.servico_id);
      if (D().agendamentos.some((a) => a.servico_id === id)) falha('Este serviço já tem agendamentos. Ele não pode ser apagado.', 409);
      L.servicos = D().servicos.filter((x) => !(x.id === id && x.loja_id === l.id));
      tremSalvar();
      return { ok: true };
    },
    horarios: async () => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      return { horarios: D().horarios.filter((h) => h.loja_id === l.id).map((h) => h.horario).sort() };
    },
    salvarHorarios: async (lista) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      const limpos = (lista || []).map((h) => String(h).trim()).filter((h) => /^\d{2}:\d{2}$/.test(h));
      if (!limpos.length) falha('Informe ao menos um horário no formato 09:00.');
      L.horarios = D().horarios.filter((h) => h.loja_id !== l.id);
      limpos.forEach((h) => L.horarios.push({ id: novoId(L.horarios), loja_id: l.id, horario: h }));
      tremSalvar();
      return { ok: true, horarios: limpos };
    },
    pedidosDaLoja: async () => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      return {
        pedidos: D().pedidos.filter((p) => p.loja_id === l.id).sort((a, b) => b.id - a.id).map((p) => Object.assign({}, p, {
          cliente_nome: (D().usuarios.find((x) => x.id === p.cliente_id) || {}).nome,
          cliente_whatsapp: (D().usuarios.find((x) => x.id === p.cliente_id) || {}).whatsapp,
          entregador_nome: p.entregador_id ? (D().usuarios.find((x) => x.id === p.entregador_id) || {}).nome : null,
          itens: itensDo(p.id),
        })),
      };
    },
    mudarStatusPedido: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      const p = D().pedidos.find((x) => x.id === Number(c.pedido_id) && x.loja_id === l.id);
      if (!p) falha('Pedido não encontrado.', 404);
      return avancar(p, c.status, 'loja', c.codigo);
    },
    agendamentosDaLoja: async () => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      return {
        agendamentos: D().agendamentos.filter((a) => a.loja_id === l.id).map((a) => Object.assign({}, a, {
          cliente_nome: (D().usuarios.find((x) => x.id === a.cliente_id) || {}).nome,
          cliente_whatsapp: (D().usuarios.find((x) => x.id === a.cliente_id) || {}).whatsapp,
          servico_nome: (D().servicos.find((s) => s.id === a.servico_id) || {}).nome,
        })),
      };
    },
    mudarStatusAgendamento: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      const a = D().agendamentos.find((x) => x.id === Number(c.agendamento_id) && x.loja_id === l.id);
      if (!a) falha('Agendamento não encontrado.', 404);
      a.status = c.status;
      tremSalvar();
      return { ok: true };
    },
    equipeDaLoja: async () => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      return {
        entregadores: D().entregadores.filter((e) => e.loja_id === l.id).map((e) => Object.assign({}, e, {
          nome: (D().usuarios.find((x) => x.id === e.usuario_id) || {}).nome,
          whatsapp: (D().usuarios.find((x) => x.id === e.usuario_id) || {}).whatsapp,
        })),
      };
    },
    criarEntregadorLoja: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      const wa = soDigitos(c.whatsapp);
      if (!c.nome || wa.length < 10) falha('Informe nome e WhatsApp com DDD.');
      if (!c.senha || c.senha.length < 6) falha('A senha precisa ter 6 caracteres ou mais.');
      if (D().usuarios.some((x) => x.whatsapp === wa && x.papel === 'entregador')) falha('Esse WhatsApp já está cadastrado.', 409);
      const id = novoId(D().usuarios);
      D().usuarios.push({ id, papel: 'entregador', nome: c.nome, whatsapp: wa, senha: tremHash(c.senha), bairro_id: l.bairro_id, ativo: 1 });
      D().entregadores.push({ usuario_id: id, veiculo: VEICULOS.indexOf(c.veiculo) >= 0 ? c.veiculo : 'moto', origem: 'loja', loja_id: l.id, aprovado: 1, disponivel: 0 });
      tremSalvar();
      return { ok: true, usuario_id: id };
    },
    ativarEntregadorLoja: async (c) => {
      const u = exigir('comerciante');
      const l = D().lojas.find((x) => x.dono_id === u.id);
      const e = D().entregadores.find((x) => x.usuario_id === Number(c.usuario_id) && x.loja_id === l.id);
      if (!e) falha('Entregador não encontrado.', 404);
      e.aprovado = c.ativo ? 1 : 0;
      tremSalvar();
      return { ok: true };
    },

    /* gestor */
    resumoGestor: async () => {
      exigir('gestor');
      const d = D();
      return {
        resumo: {
          lojas: d.lojas.length,
          abertas: d.lojas.filter((l) => l.aberta && l.ativa).length,
          inativas: d.lojas.filter((l) => !l.ativa).length,
          sem_logo: d.lojas.filter((l) => !l.logo).length,
          entregadores: d.entregadores.length,
          pendentes: d.entregadores.filter((e) => !e.aprovado).length,
          pedidos_hoje: d.pedidos.filter((p) => String(p.criado_em).slice(0, 10) === hojeISO()).length,
        },
      };
    },
    criarBairro: async (nome) => {
      exigir('gestor');
      if (!String(nome || '').trim()) falha('Informe o nome do bairro.');
      const id = novoId(D().bairros);
      D().bairros.push({ id, nome: String(nome).trim(), ativo: 1 });
      tremSalvar();
      return { ok: true, id };
    },
    lojasGestor: async () => {
      exigir('gestor');
      return {
        lojas: D().lojas.slice().sort((a, b) => b.ativa - a.ativa || b.id - a.id).map((l) => {
          const dono = D().usuarios.find((u) => u.id === l.dono_id) || {};
          return Object.assign({}, l, {
            bairro: (D().bairros.find((b) => b.id === l.bairro_id) || {}).nome || '',
            dono_nome: dono.nome, dono_whatsapp: dono.whatsapp,
            produtos: D().produtos.filter((p) => p.loja_id === l.id && p.ativo).length,
            pedidos: D().pedidos.filter((p) => p.loja_id === l.id).length,
          });
        }),
      };
    },
    criarLoja: async (c) => {
      exigir('gestor');
      const dono = c.dono || {}, l = c.loja || {};
      const wa = soDigitos(dono.whatsapp);
      if (!dono.nome || wa.length < 10) falha('Responsável: informe nome e WhatsApp com DDD.');
      if (!dono.senha || dono.senha.length < 6) falha('A senha precisa ter 6 caracteres ou mais.');
      if (!String(l.nome || '').trim()) falha('Informe o nome da loja.');
      if (D().usuarios.some((u) => u.whatsapp === wa && u.papel === 'comerciante')) falha('Esse WhatsApp já está cadastrado.', 409);
      const idDono = novoId(D().usuarios);
      D().usuarios.push({ id: idDono, papel: 'comerciante', nome: dono.nome, whatsapp: wa, senha: tremHash(dono.senha), bairro_id: Number(l.bairro_id) || 1, ativo: 1 });
      const id = novoId(D().lojas);
      D().lojas.push({
        id, dono_id: idDono, bairro_id: Number(l.bairro_id) || 1, nome: String(l.nome).trim(), categoria: l.categoria,
        tipo: l.tipo === 'agenda' ? 'agenda' : 'pedido', aberta: 1, ativa: 1, plano: l.plano === 'destaque' ? 'destaque' : 'basico',
        taxa_entrega_centavos: 0, pedido_minimo_centavos: 0, logo: l.logo || null, tempo_estimado: '30-45 min', avaliacao: 0, avaliacoes: 0,
      });
      tremSalvar();
      return { ok: true, loja_id: id };
    },
    editarLoja: async (c) => {
      exigir('gestor');
      const l = D().lojas.find((x) => x.id === Number(c.loja_id));
      if (!l) falha('Loja não encontrada.', 404);
      if (c.nome) l.nome = String(c.nome).trim();
      if (c.categoria) l.categoria = c.categoria;
      if (c.tipo) l.tipo = c.tipo;
      if (c.bairro_id) l.bairro_id = Number(c.bairro_id);
      if (c.plano) l.plano = c.plano;
      if (c.taxa_entrega_centavos !== undefined) l.taxa_entrega_centavos = Number(c.taxa_entrega_centavos) || 0;
      if (c.pedido_minimo_centavos !== undefined) l.pedido_minimo_centavos = Number(c.pedido_minimo_centavos) || 0;
      if (c.dono_nome) { const d = D().usuarios.find((u) => u.id === l.dono_id); if (d) d.nome = c.dono_nome; }
      tremSalvar();
      return { ok: true };
    },
    ativaLoja: async (c) => {
      exigir('gestor');
      const l = D().lojas.find((x) => x.id === Number(c.loja_id));
      if (!l) falha('Loja não encontrada.', 404);
      l.ativa = c.ativa ? 1 : 0;
      tremSalvar();
      return { ok: true };
    },
    senhaLoja: async (c) => {
      exigir('gestor');
      const l = D().lojas.find((x) => x.id === Number(c.loja_id));
      if (!l) falha('Loja não encontrada.', 404);
      if (!c.senha || c.senha.length < 6) falha('A senha precisa ter 6 caracteres ou mais.');
      const d = D().usuarios.find((u) => u.id === l.dono_id);
      if (d) d.senha = tremHash(c.senha);
      tremSalvar();
      return { ok: true };
    },
    excluirLoja: async (c) => {
      exigir('gestor');
      const id = Number(c.loja_id);
      const l = D().lojas.find((x) => x.id === id);
      if (!l) falha('Loja não encontrada.', 404);
      if (D().pedidos.some((p) => p.loja_id === id)) falha('Esta loja já tem pedidos no histórico. Use Inativar.', 409);
      L.produtos = D().produtos.filter((p) => p.loja_id !== id);
      L.servicos = D().servicos.filter((s) => s.loja_id !== id);
      L.horarios = D().horarios.filter((h) => h.loja_id !== id);
      L.lojas = D().lojas.filter((x) => x.id !== id);
      const d = D().usuarios.find((u) => u.id === l.dono_id);
      if (d) d.ativo = 0;
      tremSalvar();
      return { ok: true };
    },
    logoLoja: async (c) => {
      exigir('gestor');
      const l = D().lojas.find((x) => x.id === Number(c.loja_id));
      if (!l) falha('Loja não encontrada.', 404);
      l.logo = c.logo || null;
      tremSalvar();
      return { ok: true, logo: l.logo };
    },
    entregadoresGestor: async () => {
      exigir('gestor');
      return {
        entregadores: D().entregadores.slice().sort((a, b) => a.aprovado - b.aprovado).map((e) => {
          const u = D().usuarios.find((x) => x.id === e.usuario_id) || {};
          const l = D().lojas.find((x) => x.id === e.loja_id);
          return Object.assign({}, e, {
            id: e.usuario_id, nome: u.nome, whatsapp: u.whatsapp, bairro_id: u.bairro_id,
            bairro: (D().bairros.find((b) => b.id === u.bairro_id) || {}).nome, loja_nome: l ? l.nome : null,
          });
        }),
      };
    },
    criarEntregadorGestor: async (c) => {
      exigir('gestor');
      const wa = soDigitos(c.whatsapp);
      if (!c.nome || wa.length < 10) falha('Informe nome e WhatsApp com DDD.');
      if (!c.senha || c.senha.length < 6) falha('A senha precisa ter 6 caracteres ou mais.');
      if (VEICULOS.indexOf(c.veiculo) < 0) falha('Escolha moto ou bicicleta.');
      if (D().usuarios.some((u) => u.whatsapp === wa && u.papel === 'entregador')) falha('Esse WhatsApp já está cadastrado.', 409);
      const id = novoId(D().usuarios);
      D().usuarios.push({ id, papel: 'entregador', nome: c.nome, whatsapp: wa, senha: tremHash(c.senha), bairro_id: Number(c.bairro_id) || 1, ativo: 1 });
      D().entregadores.push({ usuario_id: id, veiculo: c.veiculo, origem: 'proprio', loja_id: null, aprovado: 1, disponivel: 0 });
      tremSalvar();
      return { ok: true, usuario_id: id };
    },
    aprovarEntregador: async (c) => {
      exigir('gestor');
      const e = D().entregadores.find((x) => x.usuario_id === Number(c.usuario_id));
      if (!e) falha('Entregador não encontrado.', 404);
      e.aprovado = c.aprovado ? 1 : 0;
      tremSalvar();
      return { ok: true };
    },
    excluirEntregador: async (c) => {
      exigir('gestor');
      const id = Number(c.usuario_id);
      if (D().pedidos.some((p) => p.entregador_id === id)) falha('Este entregador já tem entregas no histórico. Suspenda em vez de excluir.', 409);
      L.entregadores = D().entregadores.filter((e) => e.usuario_id !== id);
      const u = D().usuarios.find((x) => x.id === id);
      if (u) u.ativo = 0;
      tremSalvar();
      return { ok: true };
    },

    /* entregador */
    definirDisponivel: async (v) => {
      const u = exigir('entregador');
      const e = D().entregadores.find((x) => x.usuario_id === u.id);
      if (e) { e.disponivel = v ? 1 : 0; tremSalvar(); }
      return { ok: true, disponivel: v ? 1 : 0 };
    },
    corridas: async () => {
      const u = exigir('entregador');
      const e = D().entregadores.find((x) => x.usuario_id === u.id);
      if (!e || !e.aprovado) falha('Seu cadastro ainda não foi aprovado pelo gestor.', 403);
      return {
        corridas: D().pedidos.filter((p) => !p.entregador_id && p.status === 'Em Preparo').filter((p) => {
          const l = D().lojas.find((x) => x.id === p.loja_id) || {};
          return e.loja_id ? l.id === e.loja_id : l.bairro_id === u.bairro_id;
        }).sort((a, b) => a.id - b.id).map((p) => {
          const l = D().lojas.find((x) => x.id === p.loja_id) || {};
          return {
            id: p.id, status: p.status, entrega: p.entrega, endereco: p.endereco, total_centavos: p.total_centavos,
            taxa_centavos: p.taxa_centavos, criado_em: p.criado_em,
            loja_nome: l.nome, loja_logo: l.logo, loja_categoria: l.categoria,
            cliente_nome: (D().usuarios.find((x) => x.id === p.cliente_id) || {}).nome,
          };
        }),
      };
    },
    aceitar: async (pedidoId) => {
      const u = exigir('entregador');
      const e = D().entregadores.find((x) => x.usuario_id === u.id);
      if (!e || !e.aprovado) falha('Seu cadastro ainda não foi aprovado pelo gestor.', 403);
      const p = D().pedidos.find((x) => x.id === Number(pedidoId));
      if (!p) falha('Corrida não encontrada.', 404);
      if (p.status === 'Concluído') falha('Essa corrida já foi finalizada.', 409);
      if (p.entregador_id) falha('Outro entregador já pegou essa corrida.', 409);
      if (p.status !== 'Em Preparo') falha('Essa corrida ainda não está liberada pela loja.', 409);
      p.entregador_id = u.id;
      p.aceito_em = agoraISO();
      tremSalvar();
      return { ok: true, pedido_id: p.id };
    },
    minhasCorridas: async () => {
      const u = exigir('entregador');
      return {
        corridas: D().pedidos.filter((p) => p.entregador_id === u.id)
          .sort((a, b) => (a.status === 'Concluído') - (b.status === 'Concluído') || b.id - a.id).map((p) => {
            const l = D().lojas.find((x) => x.id === p.loja_id) || {};
            const c = D().usuarios.find((x) => x.id === p.cliente_id) || {};
            return {
              id: p.id, status: p.status, entrega: p.entrega, endereco: p.endereco, total_centavos: p.total_centavos,
              taxa_centavos: p.taxa_centavos, pagamento: p.pagamento, criado_em: p.criado_em,
              loja_nome: l.nome, loja_logo: l.logo, cliente_nome: c.nome, cliente_whatsapp: c.whatsapp,
            };
          }),
      };
    },
    statusCorrida: async (c) => {
      const u = exigir('entregador');
      const p = D().pedidos.find((x) => x.id === Number(c.pedido_id) && x.entregador_id === u.id);
      if (!p) falha('Corrida não encontrada com você.', 404);
      if (c.status !== 'Saiu para Entrega' && c.status !== 'Concluído') falha('O entregador só marca "Saiu para Entrega" ou "Concluído".');
      if (c.status === 'Concluído' && p.entrega === 'entrega' && soDigitos(c.codigo) !== p.codigo_entrega)
        falha('Código de entrega incorreto. Peça o código de 4 dígitos ao cliente.', 403);
      return avancar(p, c.status, 'entregador', c.codigo);
    },
    ganhos: async () => {
      const u = exigir('entregador');
      const meus = D().pedidos.filter((p) => p.entregador_id === u.id && p.status === 'Concluído');
      const hoje = hojeISO();
      const sete = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
      const soma = (arr) => ({ entregas: arr.length, centavos: arr.reduce((a, p) => a + (p.taxa_centavos || 0), 0) });
      return {
        hoje: soma(meus.filter((p) => String(p.concluido_em || '').slice(0, 10) === hoje)),
        semana: soma(meus.filter((p) => String(p.concluido_em || '').slice(0, 10) >= sete)),
      };
    },

    /* foto */
    enviarFoto: (blob) => new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res({ ok: true, url: fr.result, bytes: blob.size });
      fr.onerror = () => rej(new Error('Não consegui ler a foto.'));
      fr.readAsDataURL(blob);
    }),
  };
})();

/* ======================================================================
   tremApi — as telas falam só com ele.
   ====================================================================== */
const servidor = (() => {
  const a = () => window.api;
  return {
    local: false,
    temSessao: () => !!a() && a().temToken(),
    bairros: () => a().bairros(),
    inicio: (b) => a().inicio(b),
    lojas: (b) => a().lojas(b),
    lojaDetalhe: (id) => a().lojaDetalhe(id),
    entrar: (app, wa, senha) => a().login(app, wa, senha),
    sair: () => a().sair(),
    eu: () => a().eu(),
    cadastro: (d) => a().cadastro(d),
    salvarEndereco: (d) => a().salvarEndereco(d),
    trocarSenha: (at, nova) => a().trocarSenha(at, nova),
    criarPedido: (d) => a().criarPedido(d),
    meusPedidos: () => a().meusPedidos(),
    marcarAgendamento: (d) => a().marcarAgendamento(d),
    meusAgendamentos: () => a().meusAgendamentos(),
    minhaLoja: () => a().minhaLoja(),
    salvarLoja: (d) => a().salvarLoja(d),
    produtos: () => a().produtos(),
    salvarProduto: (d) => a().salvarProduto(d),
    editarProduto: (d) => a().editarProduto(d),
    ativarProduto: (d) => a().ativarProduto(d),
    excluirProduto: (d) => a().excluirProduto(d),
    servicos: () => a().servicos(),
    salvarServico: (d) => a().salvarServico(d),
    editarServico: (d) => a().editarServico(d),
    excluirServico: (d) => a().excluirServico(d),
    horarios: () => a().horarios(),
    salvarHorarios: (h) => a().salvarHorarios(h),
    pedidosDaLoja: () => a().pedidosDaLoja(),
    mudarStatusPedido: (d) => a().statusPedidoLoja(d),
    agendamentosDaLoja: () => a().agendamentosDaLoja(),
    mudarStatusAgendamento: (d) => a().statusAgendamento(d),
    equipeDaLoja: () => a().equipeDaLoja(),
    criarEntregadorLoja: (d) => a().criarEntregadorLoja(d),
    ativarEntregadorLoja: (d) => a().ativarEntregadorLoja(d),
    resumoGestor: () => a().resumoGestor(),
    criarBairro: (n) => a().criarBairro(n),
    lojasGestor: () => a().lojasGestor(),
    criarLoja: (d) => a().criarLoja(d),
    editarLoja: (d) => a().editarLoja(d),
    ativaLoja: (d) => a().ativaLoja(d),
    excluirLoja: (d) => a().excluirLoja(d),
    senhaLoja: (d) => a().senhaLoja(d),
    logoLoja: (d) => a().logoLoja(d),
    entregadoresGestor: () => a().entregadoresGestor(),
    criarEntregadorGestor: (d) => a().criarEntregadorGestor(d),
    aprovarEntregador: (d) => a().aprovarEntregador(d),
    excluirEntregador: (d) => a().excluirEntregador(d),
    definirDisponivel: (v) => a().definirDisponivel(v),
    corridas: () => a().corridas(),
    aceitar: (id) => a().aceitar(id),
    minhasCorridas: () => a().minhasCorridas(),
    statusCorrida: (d) => a().statusCorrida(d),
    ganhos: () => a().ganhos(),
    enviarFoto: (blob, lojaId) => a().enviarFoto(blob, lojaId),
  };
})();

const tremApi = (typeof API_ON !== 'undefined' && API_ON) ? servidor : local;

/* ---------- SESSÃO ----------
   Só abre a tela do papel certo. Token de outro papel é descartado. */
async function tremSessao(papel) {
  if (!tremApi.temSessao()) return { estado: 'fora' };
  try {
    const d = await tremApi.eu();
    const u = d.usuario;
    if (!u || (papel && u.papel !== papel)) { tremApi.sair(); return { estado: 'fora', motivo: 'papel' }; }
    return { estado: 'dentro', usuario: u };
  } catch (e) {
    if (e && e.status === 401) { tremApi.sair(); return { estado: 'fora' }; }
    return { estado: 'erro', mensagem: (e && e.message) || 'Não consegui falar com o servidor.' };
  }
}
function tremSair() { tremApi.sair(); }

/* ---------- AVISO DE MODO ---------- */
function avisoModo() {
  if (tremApi.local) {
    return '<b>Modo demonstração.</b> O <code>api.js</code> está sem endereço, então os dados ficam neste navegador. ' +
      'Para usar o servidor, cole o endereço do Worker no <code>api.js</code>.';
  }
  return '';
}
