/* ============ INÍCIO: trem-core.js ============
   Utilitários e modo protótipo compartilhados pelos 4 HTMLs.
   Carregue depois do api.js:  <script src="trem-core.js"></script> */

/* ---------- atalhos ---------- */
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const rate = (n) => (n ? Number(n).toFixed(1).replace('.', ',') : 'Novo');

function toast(msg) {
  const antigo = document.querySelector('.toast');
  if (antigo) antigo.remove();
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

/* ---------- tema: sistema → claro → escuro ---------- */
const TEMAS = ['system', 'light', 'dark'];
function temaSalvo() { try { return localStorage.getItem('trem-tema') || 'system'; } catch (_) { return 'system'; } }
function aplicarTema() {
  const t = temaSalvo();
  const efetivo = t === 'system'
    ? (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : t;
  document.documentElement.setAttribute('data-theme', efetivo);
  const cor = document.querySelector('meta[name="theme-color"]');
  if (cor) cor.setAttribute('content', efetivo === 'dark' ? '#0E0E0E' : '#FFFFFF');
}
function cycleTheme() {
  const prox = TEMAS[(TEMAS.indexOf(temaSalvo()) + 1) % TEMAS.length];
  try { localStorage.setItem('trem-tema', prox); } catch (_) {}
  aplicarTema();
  toast({ system: 'Tema: automático', light: 'Tema: claro', dark: 'Tema: escuro' }[prox]);
}
aplicarTema();
if (window.matchMedia) {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (temaSalvo() === 'system') aplicarTema(); });
}

/* ---------- marca e links de navegação ---------- */
function brandHTML(op) {
  op = op || {};
  const linha = op.sub || (op.tagline ? 'Tem de tudo no seu bairro, uai!' : '');
  return '<div><div class="wordmark">Trem<span class="de">de</span><span class="tudo">Tudo</span></div>' +
    (linha ? '<div class="tagline">' + esc(linha) + '</div>' : '') + '</div>';
}
function devLinks(atual, extra) {
  const paginas = [['index.html', 'Morador'], ['loja.html', 'Loja'], ['gestor.html', 'Gestor'], ['entregador.html', 'Entregador']];
  return paginas.filter((p) => p[0] !== atual).map((p) => '<a href="' + p[0] + '">' + p[1] + '</a>').join(' · ');
}

/* ---------- fluxo de pedido ---------- */
const ORDER_FLOW = ['Novo Pedido', 'Em Preparo', 'Saiu para Entrega', 'Concluído'];

/* ---------- ícones por categoria (loja e morador) ---------- */
const CAT_ICON = {
  'Mercearia': 'fa-basket-shopping', 'Pizzaria': 'fa-pizza-slice', 'Doces e bolos': 'fa-cake-candles',
  'Sorvete e açaí': 'fa-ice-cream', 'Pet shop': 'fa-paw', 'Material de construção': 'fa-trowel-bricks',
  'Salão': 'fa-scissors', 'Barbearia': 'fa-scissors'
};
/* Categorias do gestor que aparecem agrupadas nos ícones do morador. */
const GRUPO_CAT = {
  'Mercearia': 'Mercado', 'Pizzaria': 'Restaurante', 'Doces e bolos': 'Doces', 'Sorvete e açaí': 'Doces',
  'Pet shop': 'Pet Shop', 'Material de construção': 'Construção', 'Salão': 'Beleza', 'Barbearia': 'Beleza'
};

const GRUPOS_MORADOR = ['Mercado', 'Padaria', 'Lanchonete', 'Restaurante', 'Doces', 'Bebidas', 'Hortifruti', 'Açougue',
  'Farmácia', 'Pet Shop', 'Construção', 'Beleza', 'Academia', 'Serviços', 'Papelaria'];
/* Categoria digitada em "Outros" (ou desconhecida) cai no grupo "Outros". */
function grupoDe(cat) {
  if (GRUPO_CAT[cat]) return GRUPO_CAT[cat];
  return GRUPOS_MORADOR.indexOf(cat) >= 0 ? cat : 'Outros';
}

/* ---------- conversão API → formato da tela do morador ---------- */
function normalizarLoja(l) {
  if (l.name) return l; // já está no formato da tela
  const agenda = l.tipo === 'agenda';
  return {
    id: l.id, name: l.nome, category: l.categoria, grupo: grupoDe(l.categoria),
    type: agenda ? 'agenda' : 'produtos', open: !!l.aberta, plano: l.plano, bairro: l.bairro,
    fee: (l.taxa_entrega_centavos || 0) / 100, min: (l.pedido_minimo_centavos || 0) / 100,
    rating: 0, time: agenda ? 'Agenda' : 'Entrega no bairro', dist: '',
    sections: [], services: [], slots: null
  };
}
function normalizarProdutos(lojaId, produtos) {
  const items = (produtos || []).map((p) => ({
    id: p.id, name: p.nome, desc: '', price: p.preco_centavos / 100, unit: p.unidade || 'un', foto: p.foto || null
  }));
  return items.length ? [{ title: 'Catálogo', items }] : [];
}
function allItems(s) { return (s.sections || []).reduce((a, x) => a.concat(x.items || []), []); }
function isHighlight(s) { return s.plano === 'destaque' || !!s.highlight; }

/* ---------- modo protótipo (sem servidor) ---------- */
const BAIRROS = ['Boa Vista'];
const DB_KEY = 'trem-db-proto';
const DB_PADRAO = {
  stores: [
    { id: 1, name: 'Mercearia do Zé', category: 'Mercearia', grupo: 'Mercado', type: 'produtos', open: true, plano: 'destaque',
      rating: 4.8, time: '25-35 min', dist: '400 m', fee: 4, min: 15, bairro: 'Boa Vista', services: [], slots: null,
      sections: [{ title: 'Mercearia', items: [
        { id: 101, name: 'Arroz Tipo 1 5kg', desc: 'Pacote de 5kg', price: 26.9, unit: 'pacote', emoji: '🍚' },
        { id: 102, name: 'Café Torrado 500g', desc: '', price: 17.5, unit: 'pacote', emoji: '☕' }] }] },
    { id: 2, name: 'Barbearia Boa Vista', category: 'Barbearia', grupo: 'Beleza', type: 'agenda', open: true, plano: 'basico',
      rating: 4.9, time: 'Agenda', dist: '800 m', fee: 0, min: 0, bairro: 'Boa Vista', sections: [],
      services: [{ id: 201, name: 'Corte', price: 35, duration: '30 min' }, { id: 202, name: 'Corte + barba', price: 55, duration: '50 min' }],
      slots: ['09:00', '10:00', '11:00', '14:00', '16:00'] }
  ],
  orders: [], bookings: []
};
const DB = (() => {
  try { const s = JSON.parse(localStorage.getItem(DB_KEY)); if (s && s.stores) return s; } catch (_) {}
  return JSON.parse(JSON.stringify(DB_PADRAO));
})();
function saveDB() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (_) {}
  if (typeof window.onDbChange === 'function') window.onDbChange();
}
/* ============ FIM: trem-core.js ============ */
