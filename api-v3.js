/* ======================================================================
   api.js — ponte HTTP entre as telas e o Worker (v0.4).
   Só conversa com o servidor. Quem decide entre servidor e banco local
   é o tremApi, no trem-core.js.
   Se API_URL estiver vazio, tudo roda no banco local do navegador.
   ====================================================================== */

const API_URL = 'https://tremdetudo.maxsynksistemas.workers.dev';

// Tempo de espera por chamada. No celular fraco o Worker pode levar
// alguns segundos na primeira batida após ficar dormente; a troca por
// "Sem conexão" era o que derrubava a lista de pedidos sem retry.
const API_TIMEOUT_MS = 30000;

const API_ON = !!API_URL;

// Os apps compartilham a mesma origem; cada papel precisa de sua própria sessão.
const TOKEN_PREFIX = 'trem-token-v2:';
const tokenKey = (app) => TOKEN_PREFIX + (app || 'cliente');
const appAtual = () => {
  // aceita /gestor.html, /gestor e /gestor/ (GitHub Pages abre os três)
  const p = String(location.pathname || '').toLowerCase().replace(/\/+$/, '').replace(/\.html$/, '');
  const nome = p.split('/').pop();
  if (nome === 'loja') return 'comerciante';
  if (nome === 'entregador') return 'entregador';
  if (nome === 'gestor') return 'gestor';
  return 'cliente';
};
const papelToken = (t) => {
  try {
    const part = String(t || '').split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    const d = JSON.parse(atob(part + '='.repeat((4 - part.length % 4) % 4)));
    return ['cliente', 'comerciante', 'entregador', 'gestor'].includes(d.papel) ? d.papel : '';
  } catch (_) { return ''; }
};
const getToken = () => {
  try {
    const k = tokenKey(appAtual());
    let t = localStorage.getItem(k) || '';
    // Migra a chave antiga usando o papel contido no token; nunca copia a sessão
    // de um perfil para outro. Assim o cliente pode manter login após o lojista entrar.
    if (!t) {
      const antigo = localStorage.getItem('trem-token') || '';
      const papel = papelToken(antigo);
      if (papel) {
        localStorage.setItem(tokenKey(papel), antigo);
        localStorage.removeItem('trem-token');
        if (papel === appAtual()) t = antigo;
      }
    }
    // token de outro papel nunca é usado nesta tela (era isso que dava 403 / login que não entrava)
    const pp = papelToken(t);
    if (t && pp && pp !== appAtual()) { localStorage.removeItem(k); t = ''; }
    return t;
  } catch (_) { return ''; }
};
const setToken = (t) => {
  try { t ? localStorage.setItem(tokenKey(appAtual()), t) : localStorage.removeItem(tokenKey(appAtual())); } catch (_) {}
};
const limparToken = () => { try { localStorage.removeItem(tokenKey(appAtual())); } catch (_) {} };

/* Remove apenas o token do papel atual quando o Worker confirma 401.
   Evita que a interface continue usando uma sessão inválida em cada polling. */
const sessaoRecusada = () => {
  try { limparToken(); } catch (_) {}
  return new Error('Sessão expirada ou inválida. Entre novamente.');
};

/* ---------- chamada base ---------- */
async function chamar(rota, opcoes = {}) {
  if (!API_ON) throw new Error('API não configurada (API_URL vazio).');
  const headers = Object.assign({}, opcoes.headers || {});
  const token = opcoes.semToken ? '' : getToken();
  if (token) headers.Authorization = 'Bearer ' + token;
  let body = opcoes.body;
  if (body && !(body instanceof Blob) && !(body instanceof ArrayBuffer)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  let r = null;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), API_TIMEOUT_MS);
    try { r = await fetch(API_URL + rota, { method: opcoes.method || 'GET', headers, body, signal: ctl.signal }); }
    finally { clearTimeout(timer); }
  } catch (_) {
    const e = new Error('Sem conexão com o servidor. Confira a internet e tente de novo.');
    e.rede = true;
    e.status = 0;
    throw e;
  }
  let dados = null;
  try { dados = await r.json(); } catch (_) {}
  if (!r.ok) {
    if (r.status === 401 && !opcoes.semToken) {
      limparToken();
      const e = new Error('Sessão expirada ou inválida. Entre novamente.');
      e.status = 401;
      throw e;
    }
    const e = new Error((dados && dados.erro) || ('Erro ' + r.status));
    e.status = r.status;
    throw e;
  }
  return dados || {};
}

/* ---------- fachada do servidor (mesmos nomes do banco local) ---------- */
const api = {
  on: () => API_ON,
  temToken: () => !!getToken(),
  tokenAtual: () => getToken(),
  sair: () => limparToken(),
  URL: () => API_URL,

  /* chamada genérica autenticada (usada pelo index para rotas novas) */
  ir: (rota, opcoes) => chamar(rota, opcoes),
  pushChavePublica: () => chamar('/api/push/chave-publica'),
  pushInscrever: (dados) => chamar('/api/push/inscricoes', { method: 'POST', body: dados }),
  pushRemover: (endpoint) => chamar('/api/push/remover', { method: 'POST', body: { endpoint } }),
  pushTeste: () => chamar('/api/push/teste', { method: 'POST', body: {} }),
  pushCarrinho: (dados) => chamar('/api/push/carrinho', { method: 'POST', body: dados }),

  /* público */
  ping: () => chamar('/api/ping'),
  inicio: (bairro_id) => chamar('/api/inicio?bairro_id=' + (Number(bairro_id) || 0)),
  bairros: () => chamar('/api/bairros'),
  lojas: (bairro_id) => chamar('/api/lojas' + (bairro_id ? '?bairro_id=' + bairro_id : '')),
  lojaDetalhe: (id) => chamar('/api/lojas/' + id),

  /* sessão */
  login: async (app, whatsapp, senha) => {
    const d = await chamar('/api/login', { method: 'POST', semToken: true, body: { app, whatsapp: String(whatsapp || '').replace(/\D/g, '') || String(whatsapp || '').trim(), senha } });
    // A aplicação usa sua própria chave de token, determinada pelo caminho atual.
    setToken(d.token);
    return d.usuario;
  },
  cadastro: (dados) => chamar('/api/cadastro', { method: 'POST', semToken: true, body: dados }),
  eu: () => chamar('/api/eu'),
  salvarEndereco: (d) => chamar('/api/perfil/endereco', { method: 'POST', body: d }),
  trocarSenha: (senha_atual, senha_nova) => chamar('/api/senha', { method: 'POST', body: { senha_atual, senha_nova } }),

  /* cliente */
  criarPedido: (d) => chamar('/api/pedidos', { method: 'POST', body: d }),
  meusPedidos: () => chamar('/api/pedidos'),
  marcarAgendamento: (d) => chamar('/api/agendamentos', { method: 'POST', body: d }),
  meusAgendamentos: () => chamar('/api/agendamentos'),

  /* comerciante */
  minhaLoja: () => chamar('/api/comerciante/loja'),
  salvarLoja: (d) => chamar('/api/comerciante/loja', { method: 'POST', body: d }),
  produtos: () => chamar('/api/comerciante/produtos'),
  salvarProduto: (d) => chamar('/api/comerciante/produtos', { method: 'POST', body: d }),
  editarProduto: (d) => chamar('/api/comerciante/produtos/editar', { method: 'POST', body: d }),
  ativarProduto: (d) => chamar('/api/comerciante/produtos/ativo', { method: 'POST', body: d }),
  excluirProduto: (d) => chamar('/api/comerciante/produtos/excluir', { method: 'POST', body: d }),
  servicos: () => chamar('/api/comerciante/servicos'),
  salvarServico: (d) => chamar('/api/comerciante/servicos', { method: 'POST', body: d }),
  editarServico: (d) => chamar('/api/comerciante/servicos/editar', { method: 'POST', body: d }),
  excluirServico: (d) => chamar('/api/comerciante/servicos/excluir', { method: 'POST', body: d }),
  horarios: () => chamar('/api/comerciante/horarios'),
  salvarHorarios: (horarios) => chamar('/api/comerciante/horarios', { method: 'POST', body: { horarios } }),
  pedidosDaLoja: () => chamar('/api/comerciante/pedidos'),
  statusPedidoLoja: (d) => chamar('/api/comerciante/pedidos/status', { method: 'POST', body: d }),
  agendamentosDaLoja: () => chamar('/api/comerciante/agendamentos'),
  statusAgendamento: (d) => chamar('/api/comerciante/agendamentos/status', { method: 'POST', body: d }),
  equipeDaLoja: () => chamar('/api/comerciante/entregadores'),
  criarEntregadorLoja: (d) => chamar('/api/comerciante/entregadores', { method: 'POST', body: d }),
  ativarEntregadorLoja: (d) => chamar('/api/comerciante/entregadores/ativo', { method: 'POST', body: d }),

  /* gestor */
  resumoGestor: () => chamar('/api/gestor/resumo'),
  criarBairro: (nome) => chamar('/api/gestor/bairros', { method: 'POST', body: { nome } }),
  primeiroGestor: (dados, setupKey) =>
    chamar('/api/gestor/primeiro', { method: 'POST', body: dados, headers: { 'X-Setup-Key': setupKey } }),
  lojasGestor: () => chamar('/api/gestor/lojas'),
  criarLoja: (d) => chamar('/api/gestor/lojas', { method: 'POST', body: d }),
  editarLoja: (d) => chamar('/api/gestor/lojas/editar', { method: 'POST', body: d }),
  ativaLoja: (d) => chamar('/api/gestor/lojas/ativa', { method: 'POST', body: d }),
  excluirLoja: (d) => chamar('/api/gestor/lojas/excluir', { method: 'POST', body: d }),
  senhaLoja: (d) => chamar('/api/gestor/lojas/senha', { method: 'POST', body: d }),
  logoLoja: (d) => chamar('/api/gestor/lojas/logo', { method: 'POST', body: d }),
  entregadoresGestor: () => chamar('/api/gestor/entregadores'),
  criarEntregadorGestor: (d) => chamar('/api/gestor/entregadores', { method: 'POST', body: d }),
  aprovarEntregador: (d) => chamar('/api/gestor/entregadores/aprovar', { method: 'POST', body: d }),
  excluirEntregador: (d) => chamar('/api/gestor/entregadores/excluir', { method: 'POST', body: d }),

  /* entregador */
  definirDisponivel: (disponivel) => chamar('/api/entregador/disponivel', { method: 'POST', body: { disponivel } }),
  corridas: () => chamar('/api/entregador/corridas'),
  aceitar: (pedido_id) => chamar('/api/entregador/aceitar', { method: 'POST', body: { pedido_id } }),
  minhasCorridas: () => chamar('/api/entregador/minhas'),
  statusCorrida: (d) => chamar('/api/entregador/status', { method: 'POST', body: d }),
  ganhos: () => chamar('/api/entregador/ganhos'),

  /* foto (comerciante e gestor) */
  enviarFoto: async (blob, lojaId) => {
    if (!API_ON) throw new Error('API não configurada.');
    const url = API_URL + '/api/fotos' + (lojaId ? '?loja_id=' + lojaId : '');
    let r;
    try {
      r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': blob.type || 'image/webp', Authorization: 'Bearer ' + getToken() },
        body: blob,
      });
    } catch (_) {
      const e = new Error('Sem conexão com o servidor.');
      e.rede = true;
      throw e;
    }
    let d = null;
    try { d = await r.json(); } catch (_) {}
    if (!r.ok || !d || !d.ok) {
      const e = new Error((d && d.erro) || 'Falha ao enviar a foto');
      e.status = r.status;
      throw e;
    }
    return d;
  },
};

window.api = api;
