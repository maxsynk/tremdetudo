/* ======================================================================
   api.js v3 — ponte entre os 4 HTMLs e o Worker (Cloudflare D1 + R2).
   Se API_URL estiver vazio, os HTMLs caem no modo protótipo (localStorage).

   COMO LIGAR: troque a linha do API_URL pelo endereço do seu Worker.
   ====================================================================== */

const API_URL = 'https://tremdetudo.maxsynksistemas.workers.dev'; // endereço do Worker (deixe '' para voltar ao modo protótipo)

const API_ON = !!API_URL;
const TOKEN_KEY = 'trem-token';
const getToken = () => localStorage.getItem(TOKEN_KEY) || '';
const setToken = (t) => t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);
const limparSessao = () => localStorage.removeItem(TOKEN_KEY);

/* ---------- chamada base ---------- */
async function chamar(rota, opcoes = {}) {
  if (!API_ON) throw new Error('API não configurada (API_URL vazio).');
  const headers = { ...(opcoes.headers || {}) };
  const token = getToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;
  if (opcoes.body && !(opcoes.body instanceof Blob) && !(opcoes.body instanceof ArrayBuffer)) {
    headers['Content-Type'] = 'application/json';
    opcoes.body = JSON.stringify(opcoes.body);
  }
  const r = await fetch(API_URL + rota, { ...opcoes, headers });
  let dados = null;
  try { dados = await r.json(); } catch (_) {}
  if (!r.ok) {
    if (r.status === 401) limparSessao();
    throw new Error((dados && dados.erro) || `Erro ${r.status}`);
  }
  return dados;
}

/* ---------- fachada única ---------- */
const api = {
  /* estado */
  on: () => API_ON,
  temToken: () => !!getToken(),
  sair: () => limparSessao(),

  /* públicas */
  ping: () => chamar('/api/ping'),
  bairros: () => chamar('/api/bairros'),
  lojas: (bairro_id) => chamar('/api/lojas' + (bairro_id ? '?bairro_id=' + bairro_id : '')),
  loja: (id) => chamar('/api/lojas/' + id),

  /* login/cadastro */
  login: async (app, whatsapp, senha) => {
    const d = await chamar('/api/login', { method:'POST', body:{ app, whatsapp, senha } });
    setToken(d.token);
    return d.usuario;
  },
  cadastro: (dados) => chamar('/api/cadastro', { method:'POST', body:dados }),
  eu: () => chamar('/api/eu'),

  /* morador (cliente) */
  pedidos: {
    criar: (dados) => chamar('/api/pedidos', { method:'POST', body:dados }),
    listar: () => chamar('/api/pedidos'),
  },
  enderecos: {
    listar: () => chamar('/api/enderecos'),
    criar: (dados) => chamar('/api/enderecos', { method:'POST', body:dados }),
  },
  agendamentos: {
    criar: (dados) => chamar('/api/agendamentos', { method:'POST', body:dados }),
    listar: () => chamar('/api/agendamentos'),
  },

  /* gestor */
  gestor: {
    primeiro: (dados, setupKey) => chamar('/api/gestor/primeiro', {
      method:'POST', body:dados, headers:{ 'X-Setup-Key': setupKey },
    }),
    criarBairro: (nome) => chamar('/api/gestor/bairros', { method:'POST', body:{ nome } }),
    criarLoja: (dados) => chamar('/api/gestor/lojas', { method:'POST', body:dados }),
    listarLojas: () => chamar('/api/gestor/lojas'),
    ativarLoja: (loja_id, ativa = true) =>
      chamar('/api/gestor/lojas/ativa', { method:'POST', body:{ loja_id, ativa } }),
    mudarPlano: (loja_id, plano) =>
      chamar('/api/gestor/lojas/plano', { method:'POST', body:{ loja_id, plano } }),
    listarEntregadores: () => chamar('/api/gestor/entregadores'),
    aprovarEntregador: (usuario_id, aprovado = true) =>
      chamar('/api/gestor/entregadores/aprovar', { method:'POST', body:{ usuario_id, aprovado } }),
    ativarUsuario: (usuario_id, ativo = true) =>
      chamar('/api/gestor/usuarios/ativo', { method:'POST', body:{ usuario_id, ativo } }),
  },

  /* comerciante */
  comerciante: {
    minhaLoja: () => chamar('/api/comerciante/loja'),
    abrirFechar: (aberta) => chamar('/api/comerciante/abrir', { method:'POST', body:{ aberta } }),
    salvarRegras: (dados) => chamar('/api/comerciante/regras', { method:'POST', body:dados }),
    enviarFoto: async (blob) => {
      const r = await fetch(API_URL + '/api/fotos', {
        method:'POST',
        headers:{ 'Content-Type': blob.type, 'Authorization':'Bearer ' + getToken() },
        body: blob,
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error((d && d.erro) || 'Falha ao enviar foto');
      return d;
    },
    listarProdutos: () => chamar('/api/comerciante/produtos'),
    criarProduto: (dados) => chamar('/api/comerciante/produtos', { method:'POST', body:dados }),
    editarProduto: (dados) => chamar('/api/comerciante/produtos', { method:'POST', body:dados }),
    ativarProduto: (produto_id, ativo = true) =>
      chamar('/api/comerciante/produtos/ativo', { method:'POST', body:{ produto_id, ativo } }),
    listarServicos: () => chamar('/api/comerciante/servicos'),
    salvarServico: (dados) => chamar('/api/comerciante/servicos', { method:'POST', body:dados }),
    listarHorarios: () => chamar('/api/comerciante/horarios'),
    salvarHorarios: (horarios) => chamar('/api/comerciante/horarios', { method:'POST', body:{ horarios } }),
    listarPedidos: () => chamar('/api/comerciante/pedidos'),
    mudarStatusPedido: (pedido_id, status) =>
      chamar('/api/comerciante/pedidos/status', { method:'POST', body:{ pedido_id, status } }),
    listarAgendamentos: () => chamar('/api/comerciante/agendamentos'),
    mudarStatusAgendamento: (agendamento_id, status) =>
      chamar('/api/comerciante/agendamentos/status', { method:'POST', body:{ agendamento_id, status } }),
    criarEntregador: (dados) => chamar('/api/comerciante/entregadores', { method:'POST', body:dados }),
    listarEntregadores: () => chamar('/api/comerciante/entregadores'),
  },

  /* entregador */
  entregador: {
    ficarDisponivel: (disponivel) => chamar('/api/entregador/disponivel', { method:'POST', body:{ disponivel } }),
    corridas: () => chamar('/api/entregador/corridas'),
    aceitar: (pedido_id) => chamar('/api/entregador/aceitar', { method:'POST', body:{ pedido_id } }),
    minhas: () => chamar('/api/entregador/minhas'),
    mudarStatus: (pedido_id, status) => chamar('/api/entregador/status', { method:'POST', body:{ pedido_id, status } }),
    ganhos: () => chamar('/api/entregador/ganhos'),
  },
};

window.api = api;
