/* ======================================================================
   INÍCIO: trem-core.js (v3)
   Compartilhado por morador (index.html), loja (loja.html),
   gestor (gestor.html) e entregador (entregador.html).
   Tema, marca, banco local de teste, utilitários, sessão validada por
   papel, código de entrega e atalho de Enter nos formulários.
   A ponte com o Worker está em api.js (window.api).
   ====================================================================== */

/* ---------- INÍCIO: TEMA (Automático / Claro / Escuro) ---------- */
const THEME_KEY = 'trem-theme';
const THEME_LABEL = { auto:'Automático', light:'Claro', dark:'Escuro' };
const THEME_ICON  = { auto:'fa-circle-half-stroke', light:'fa-sun', dark:'fa-moon' };
let themeMode = 'auto';
try { themeMode = localStorage.getItem(THEME_KEY) || 'auto'; } catch (_) {}

// Acha o meta de cor do tema sem depender de seletor com colchetes
// (alguns publicadores leem esse formato como campo em branco).
function metaTema() {
  const metas = document.getElementsByTagName('meta');
  for (let i = 0; i < metas.length; i++) {
    if (metas[i].getAttribute('name') === 'theme-color') return metas[i];
  }
  return null;
}

function applyTheme() {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = themeMode === 'dark' || (themeMode === 'auto' && prefersDark);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  const meta = metaTema();
  if (meta) meta.setAttribute('content', dark ? '#0F0F0F' : '#FFFFFF');
  const icon = document.querySelector('#theme-btn i');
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
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (themeMode === 'auto') applyTheme(); });
document.addEventListener('DOMContentLoaded', applyTheme);
/* ---------- FIM: TEMA ---------- */


/* ---------- INÍCIO: CONSTANTES ---------- */
const BAIRROS = ['Bairro São José', 'Bairro Centro', 'Bairro Industrial'];
const PLANS = { basico:{ name:'Básico', price:39.90 }, destaque:{ name:'Destaque', price:79.90 } };
const ORDER_FLOW = ['Novo Pedido', 'Em Preparo', 'Saiu para Entrega', 'Concluído'];
const CAT_ICON = {
  'Todos':'fa-border-all', 'Mercado':'fa-cart-shopping', 'Mercearia':'fa-basket-shopping',
  'Padaria':'fa-bread-slice', 'Lanchonete':'fa-burger', 'Restaurante':'fa-utensils',
  'Pizzaria':'fa-pizza-slice', 'Doces':'fa-cake-candles', 'Doces e bolos':'fa-cake-candles',
  'Bebidas':'fa-bottle-water', 'Sorvete e açaí':'fa-ice-cream', 'Hortifruti':'fa-carrot',
  'Açougue':'fa-drumstick-bite', 'Farmacia':'fa-prescription-bottle-medical',
  'Farmácia':'fa-prescription-bottle-medical', 'Pet Shop':'fa-paw', 'Pet shop':'fa-paw',
  'Construcao':'fa-trowel-bricks', 'Construção':'fa-trowel-bricks',
  'Material de construção':'fa-trowel-bricks', 'Papelaria':'fa-pen-ruler',
  'Beleza':'fa-spa', 'Salão':'fa-scissors', 'Barbearia':'fa-scissors',
  'Academia':'fa-dumbbell', 'Serviços':'fa-screwdriver-wrench', 'Servicos':'fa-screwdriver-wrench'
};
/* ---------- FIM: CONSTANTES ---------- */


/* ---------- INÍCIO: DADOS DE TESTE (só quando o Worker não está ligado) ---------- */
function seed() {
  return {
    stores: [
      { id:1, name:'Mercearia do Zé', category:'Mercearia', bairro:'Bairro São José', type:'produtos', open:true, plan:'destaque', paid:true, fee:4.00, time:'25-35 min', min:15, rating:4.8, reviews:132, dist:'0,4 km', logo:null,
        sections:[
          { title:'Mais pedidos', items:[
            { id:101, name:'Arroz Tipo 1 Mineiro 5kg', desc:'Grãos selecionados, soltinho no ponto.', price:26.90, unit:'pacote', emoji:'🌾' },
            { id:102, name:'Café Torrado do Sul de Minas 500g', desc:'Torra média, aroma de fazenda.', price:17.50, unit:'pacote', emoji:'☕' } ]},
          { title:'Laticínios', items:[
            { id:103, name:'Queijo Minas Frescal Artesanal', desc:'Peça de aproximadamente 500g.', price:24.00, unit:'peça', emoji:'🧀' },
            { id:104, name:'Leite Integral Caixa 1L', desc:'Longa vida, integral.', price:4.89, unit:'unidade', emoji:'🥛' } ]} ] },
      { id:2, name:'Lanchonete Trem Bão', category:'Lanchonete', bairro:'Bairro São José', type:'produtos', open:true, plan:'destaque', paid:true, fee:5.00, time:'30-45 min', min:20, rating:4.9, reviews:318, dist:'0,8 km', logo:null,
        sections:[
          { title:'Lanches', items:[
            { id:201, name:'X-Tropeiro Artesanal', desc:'Hambúrguer, feijão tropeiro, ovo e queijo.', price:24.90, unit:'lanche', emoji:'🍔' } ]},
          { title:'Porções e bebidas', items:[
            { id:202, name:'Pão de Queijo Recheado (8un)', desc:'Recheio de queijo cremoso.', price:18.00, unit:'porção', emoji:'🥐' },
            { id:203, name:'Suco Natural de Laranja 500ml', desc:'Espremido na hora.', price:8.50, unit:'copo', emoji:'🍊' } ]} ] },
      { id:3, name:'Constrular do Bairro', category:'Material de construção', bairro:'Bairro São José', type:'produtos', open:true, plan:'basico', paid:true, fee:10.00, time:'Entrega no dia', min:30, rating:4.6, reviews:54, dist:'1,2 km', logo:null,
        sections:[
          { title:'Obra e acabamento', items:[
            { id:301, name:'Cimento CP-II 50kg', desc:'Uso geral em obras e reboco.', price:34.90, unit:'saco', emoji:'🏗️' },
            { id:302, name:'Tinta Látex Branco Neve 3,6L', desc:'Acabamento fosco, alto rendimento.', price:68.00, unit:'galão', emoji:'🪣' } ]},
          { title:'Ferramentas', items:[
            { id:303, name:'Kit Chave de Fenda e Phillips', desc:'Cabo emborrachado, 6 peças.', price:29.90, unit:'kit', emoji:'🧰' } ]} ] },
      { id:4, name:'Barbearia & Salão Mineiro', category:'Barbearia', bairro:'Bairro São José', type:'agenda', open:true, plan:'destaque', paid:true, fee:0, time:'Agendamento rápido', min:0, rating:4.9, reviews:207, dist:'0,6 km', logo:null,
        services:[
          { id:401, name:'Corte Degradê + Acabamento', price:35.00, duration:'40 min' },
          { id:402, name:'Barba Terapia com Toalha Quente', price:25.00, duration:'30 min' },
          { id:403, name:'Escova e Hidratação Express', price:55.00, duration:'50 min' } ],
        slots:['09:00','10:00','11:30','14:00','15:30','17:00','18:30'] },
      { id:5, name:'Academia Forma & Saúde', category:'Academia', bairro:'Bairro São José', type:'agenda', open:true, plan:'basico', paid:false, fee:0, time:'Aula experimental e treinos', min:0, rating:4.7, reviews:88, dist:'1,0 km', logo:null,
        services:[
          { id:501, name:'Aula Experimental Musculação', price:0.00, duration:'60 min' },
          { id:502, name:'Avaliação Física Completa', price:40.00, duration:'45 min' },
          { id:503, name:'Treino Funcional em Grupo', price:20.00, duration:'50 min' } ],
        slots:['07:00','08:30','16:00','18:00','19:30'] },
      { id:6, name:'Padaria Pão Quente Uai', category:'Padaria', bairro:'Bairro Centro', type:'produtos', open:true, plan:'destaque', paid:true, fee:3.50, time:'20 min', min:10, rating:4.8, reviews:176, dist:'0,3 km', logo:null,
        sections:[
          { title:'Padaria', items:[
            { id:601, name:'Pão Francês Quentinho (10 unid)', desc:'Saindo do forno toda hora.', price:9.50, unit:'pacote', emoji:'🥖' },
            { id:602, name:'Broa de Fubá com Goiabada', desc:'Receita de roça.', price:14.00, unit:'unidade', emoji:'🍰' } ]} ] },
      { id:7, name:'Espetinho da Praça', category:'Lanchonete', bairro:'Bairro Industrial', type:'produtos', open:true, plan:'destaque', paid:true, fee:4.50, time:'30 min', min:18, rating:4.7, reviews:96, dist:'0,9 km', logo:null,
        sections:[
          { title:'Espetos e pratos', items:[
            { id:701, name:'Jantinha Completa + Espeto Boi', desc:'Arroz, farofa, vinagrete e espeto.', price:22.00, unit:'prato', emoji:'🍖' },
            { id:702, name:'Espetinho de Queijo Coalho', desc:'Na brasa, com mel.', price:9.00, unit:'unidade', emoji:'🧀' } ]} ] }
    ],
    pending: [],
    orders: [
      { id:'1042', storeId:1, storeName:'Mercearia do Zé', customer:'Mariana Silva', mine:false, address:'Rua Minas Gerais, 88 - São José', itemsText:'1x Arroz Tipo 1 5kg, 2x Leite Integral 1L', total:40.68, payment:'Pix na entrega', status:'Novo Pedido', codigo_entrega:'4317' },
      { id:'1041', storeId:2, storeName:'Lanchonete Trem Bão', customer:'Carlos Eduardo', mine:false, address:'Av. Principal, 310 - São José', itemsText:'2x X-Tropeiro Artesanal', total:54.80, payment:'Cartão / Dinheiro', status:'Em Preparo', codigo_entrega:'8821' },
      { id:'1040', storeId:2, storeName:'Lanchonete Trem Bão', customer:'Você', mine:true, address:'Rua das Flores, 142 - Bairro São José', itemsText:'1x X-Tropeiro Artesanal, 1x Suco Natural de Laranja', total:38.40, payment:'Pix na entrega', status:'Em Preparo', codigo_entrega:'5508' }
    ],
    bookings: [
      { id:'#AG-08', storeId:4, storeName:'Barbearia & Salão Mineiro', customer:'João Pedro', mine:false, service:'Corte Degradê + Acabamento', day:'Hoje', slot:'15:30', price:35.00 },
      { id:'#AG-07', storeId:4, storeName:'Barbearia & Salão Mineiro', customer:'Lucas Ferreira', mine:false, service:'Barba Terapia com Toalha Quente', day:'Hoje', slot:'17:00', price:25.00 }
    ]
  };
}
/* ---------- FIM: DADOS DE TESTE ---------- */


/* ---------- INÍCIO: BANCO LOCAL (protótipo, fora do ar com o Worker ligado) ---------- */
const DB_KEY = 'trem-db-v2';
let DB;
function loadDB() {
  try { const raw = localStorage.getItem(DB_KEY); if (raw) return JSON.parse(raw); } catch (_) {}
  return seed();
}
function saveDB() { try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (_) {} }
function resetDB() { DB = seed(); saveDB(); }
DB = loadDB();
window.addEventListener('storage', ev => {
  if (ev.key === DB_KEY) { DB = loadDB(); if (typeof window.onDbChange === 'function') window.onDbChange(); }
});
/* ---------- FIM: BANCO LOCAL ---------- */


/* ---------- INÍCIO: UTILITÁRIOS ---------- */
const $ = id => document.getElementById(id);
const brl = n => 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',');
const rate = n => Number(n || 0).toFixed(1).replace('.', ',');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const getStore = id => DB.stores.find(s => s.id === id);
const allItems = s => (s.sections || []).flatMap(x => x.items);
const isHighlight = s => s.plan === 'destaque';
const nextStoreId = () => Math.max(0, ...DB.stores.map(s => s.id)) + 1;
const dataBR = iso => (iso && String(iso).indexOf('-') > 0) ? String(iso).split('-').reverse().join('/') : (iso || '');
const somenteDigitos = v => String(v || '').replace(/\D/g, '');

function toast(msg) {
  let t = $('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast hidden'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), 2600);
}

// Endereço final de uma imagem vinda da API (/fotos/... vira API_URL + /fotos/...).
function midiaSrc(caminho) {
  if (!caminho) return null;
  if (/^(https?:|data:|blob:)/i.test(String(caminho))) return caminho;
  return (typeof API_URL !== 'undefined' ? API_URL : '') + caminho;
}

// Bloco de imagem da loja: logo quando existe, ícone da categoria quando não.
function marcaLoja(s, classe) {
  const logo = midiaSrc(s && (s.logo || s.foto));
  if (logo) return '<div class="' + (classe || 'tile lg') + '"><img src="' + logo + '" alt=""></div>';
  return '<div class="' + (classe || 'tile lg') + '"><i class="fa-solid ' + iconeDe(s && s.category) + '"></i></div>';
}
function iconeDe(cat) { return (CAT_ICON && CAT_ICON[cat]) || 'fa-store'; }

// Enter dentro do formulário aciona o botão principal (entrar, cadastrar, salvar).
// Uso: aoEnter(['l-wa','l-senha'], entrar) ou aoEnter('h-lista', salvarHorarios).
function aoEnter(ids, acao) {
  const lista = Array.isArray(ids) ? ids : [ids];
  lista.forEach(function (id) {
    const el = $(id);
    if (!el) return;
    el.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.keyCode === 13) { ev.preventDefault(); acao(); }
    });
  });
}

// Uma sessão só vale se o papel bater com o app. Token de outro papel é descartado,
// para o painel do gestor (ou da loja) não abrir com sessão trocada.
async function tremSessao(papel) {
  if (!window.api || !api.on() || !api.temToken()) return null;
  try {
    const d = await api.eu();
    const u = d && d.usuario;
    if (!u || (papel && u.papel !== papel)) { api.sair(); return null; }
    return u;
  } catch (_) { api.sair(); return null; }
}

// Código de entrega: 4 dígitos. Se a API mandar o código, ele manda; senão o mesmo
// cálculo roda em todos os apps e todos mostram o mesmo número para o mesmo pedido.
function codigoEntrega(p) {
  if (p && p.codigo_entrega) return String(p.codigo_entrega);
  const bruto = somenteDigitos(p && (p.id != null ? p.id : p.pedido_id));
  const n = Number(bruto || 0) + 7919;
  return String((n * 48271) % 9000 + 1000);
}

// Converte a loja vinda da API (snake_case) para o formato das telas (camelCase).
function normalizarLoja(l) {
  return {
    id: l.id,
    name: l.nome,
    category: l.categoria,
    type: l.tipo === 'pedido' ? 'produtos' : 'agenda',
    open: !!l.aberta,
    plan: l.plano,
    fee: (l.taxa_entrega_centavos || 0) / 100,
    bairro: l.bairro,
    logo: l.logo || null,
    ativa: l.ativa === undefined ? true : !!l.ativa,
    tipo: l.tipo,
    // Campos que a API ainda não tem: placeholders da Fase 1
    rating: 4.8, reviews: 0, dist:'-', time:'30 min', min: 0, paid: true,
    sections: [], services: [], slots: [],
  };
}
function normalizarProdutos(idLoja, produtos) {
  return [{
    title: 'Cardápio',
    items: (produtos || []).map(p => ({
      id: p.id,
      name: p.nome,
      desc: '',
      price: p.preco_centavos / 100,
      unit: p.unidade || 'un',
      emoji: p.foto ? '📷' : '🛍️',
      foto: p.foto || null,
    })),
  }];
}
/* ---------- FIM: UTILITÁRIOS ---------- */


/* ---------- INÍCIO: MARCA ---------- */
function logoSVG(px) {
  return `<svg viewBox="0 0 64 64" width="${px}" height="${px}" role="img" aria-label="Trem de Tudo" style="flex:none;border-radius:${Math.round(px * 0.25)}px">
    <rect width="64" height="64" rx="16" fill="#E8590C"/>
    <rect x="26" y="9" width="12" height="9" rx="2" fill="#fff"/>
    <circle cx="32" cy="31" r="16" fill="#fff"/>
    <path d="M32 21 L41.5 38 H22.5 Z" fill="#E8590C"/>
    <rect x="18" y="45" width="28" height="7" rx="2" fill="#fff"/>
    <path d="M21 52 L16 59 H48 L43 52 Z" fill="#fff"/>
  </svg>`;
}
function brandHTML(opt) {
  const o = opt || {};
  const line = o.sub ? `<div class="tagline">${o.sub}</div>` : (o.tagline ? '<div class="tagline">Tem de tudo no seu bairro, uai!</div>' : '');
  return `${logoSVG(o.size || 48)}<div><div class="wordmark">Trem<span class="de">de</span><span class="tudo">Tudo</span></div>${line}</div>`;
}
/* ---------- FIM: MARCA ---------- */


/* ---------- INÍCIO: RODAPÉ DE TESTE (fora do ar na v3) ----------
   A barra "Atalhos de teste" saiu de todas as páginas. A função ficou só para
   compatibilidade: se algum HTML antigo ainda chamar devLinks(), recebe vazio
   e nada aparece. Apague este bloco quando todos os HTMLs estiverem na v3. */
function devLinks() { return ''; }
/* ---------- FIM: RODAPÉ DE TESTE ---------- */

/* ======================================================================
   FIM: trem-core.js (v3)
   ====================================================================== */
