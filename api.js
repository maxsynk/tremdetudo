/* ======================================================================
   api.js (v3) — ponte entre os HTMLs e o Worker (Cloudflare D1 + R2).
   Se API_URL estiver vazio, os HTMLs caem no modo protótipo (localStorage).
   ====================================================================== */

const API_URL = ''; // <-- COLOQUE AQUI: 'https://trem-api.SEU-SUBDOMINIO.workers.dev'

const API_ON = !!API_URL;
const TOKEN_KEY = 'trem-token';
const getToken = () => localStorage.getItem(TOKEN_KEY) || '';
const setToken = (t) => t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);
const limparSessao = () => localStorage.removeItem(TOKEN_KEY);

/* ---------- chamada base (JSON) ---------- */
async function chamar(rota, opcoes = {}) {
  if (!API_ON) throw new Error('API não configurada (API_URL vazio).');
  const headers = { ...(opcoes.headers || {}) };
  const token = getToken();
  if (token && !headers.Authorization) headers['Authorization'] = 'Bearer ' + token;
  let corpo = opcoes.body;
  if (corpo && !(corpo instanceof Blob) && !(corpo instanceof ArrayBuffer)) {
    headers['Content-Type'] = 'application/json';
    corpo = JSON.stringify(corpo);
  }
  const r = await fetch(API_URL + rota, { method: opcoes.method || 'GET', headers, body: corpo });
  let dados = null;
  try { dados = await r.json(); } catch (_) {}
  if (!r.ok) {
    const e = new Error((dados && dados.erro) || ('Erro ' + r.status));
    e.status = r.status;
    // 401 só derruba a sessão quando o token era de fato enviado e foi recusado.
    if (r.status === 401 && token) limparSessao();
    throw e;
  }
  return dados;
}

/* ---------- chamada de arquivo (foto/logo, corpo binário) ---------- */
async function enviarBlob(rota, blob) {
  if (!API_ON) throw new Error('API não configurada (API_URL vazio).');
  const r = await fetch(API_URL + rota, {
    method:'POST',
    headers:{ 'Content-Type': blob.type || 'application/octet-stream', Authorization:'Bearer ' + getToken() },
    body: blob,
  });
  let d = null; try { d = await r.json(); } catch (_) {}
  if (!r.ok) {
    const e = new Error((d && d.erro) || 'Falha ao enviar a imagem.');
    e.status = r.status;
    throw e;
  }
  return d;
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

  /* login / cadastro */
  login: async (app, whatsapp, senha) => {
    const d = await chamar('/api/login', { method:'POST', body:{ app, whatsapp, senha } });
    setToken(d.token);
    return d.usuario;
  },
  cadastro: (dados) => chamar('/api/cadastro', { method:'POST', body:dados }),
  eu: () => chamar('/api/eu'),

  /* fotos (produto, logo da loja) */
  fotos: {
    enviar: (blob) => enviarBlob('/api/fotos', blob),
    enviarArquivo: async (arquivo) => {
      const mod = await import('./comprimir-foto.js');
      const blob = await mod.comprimirFoto(arquivo);
      const d = await enviarBlob('/api/fotos', blob);
      return { blob, url: d.url, chave: d.chave };
    },
  },

  /* morador */
  pedidos: {
    criar: (dados) => chamar('/api/pedidos', { method:'POST', body:dados }),
    listar: () => chamar('/api/pedidos'),
    um: (id) => chamar('/api/pedidos/' + id),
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
    editarLoja: (dados) => chamar('/api/gestor/lojas/editar', { method:'POST', body:dados }),
    ativarLoja: (loja_id, ativa) => chamar('/api/gestor/lojas/ativa', { method:'POST', body:{ loja_id, ativa } }),
    excluirLoja: (loja_id) => chamar('/api/gestor/lojas/excluir', { method:'POST', body:{ loja_id } }),
    listarEntregadores: () => chamar('/api/gestor/entregadores'),
    aprovarEntregador: (usuario_id, aprovado = true) =>
      chamar('/api/gestor/entregadores/aprovar', { method:'POST', body:{ usuario_id, aprovado } }),
  },

  /* comerciante (loja) */
  comerciante: {
    minhaLoja: () => chamar('/api/comerciante/loja'),
    abrir: (aberta) => chamar('/api/comerciante/abrir', { method:'POST', body:{ aberta } }),
    regras: (dados) => chamar('/api/comerciante/regras', { method:'POST', body:dados }),
    logo: (logo) => chamar('/api/comerciante/logo', { method:'POST', body:{ logo } }),

    pedidos: () => chamar('/api/comerciante/pedidos'),
    statusPedido: (pedido_id, status) =>
      chamar('/api/comerciante/pedidos/status', { method:'POST', body:{ pedido_id, status } }),

    produtos: () => chamar('/api/comerciante/produtos'),
    criarProduto: (dados) => chamar('/api/comerciante/produtos', { method:'POST', body:dados }),
    editarProduto: (dados) => chamar('/api/comerciante/produtos/editar', { method:'POST', body:dados }),
    ativoProduto: (produto_id, ativo) =>
      chamar('/api/comerciante/produtos/ativo', { method:'POST', body:{ produto_id, ativo } }),
    excluirProduto: (produto_id) =>
      chamar('/api/comerciante/produtos/excluir', { method:'POST', body:{ produto_id } }),

    servicos: () => chamar('/api/comerciante/servicos'),
    criarServico: (dados) => chamar('/api/comerciante/servicos', { method:'POST', body:dados }),
    editarServico: (dados) => chamar('/api/comerciante/servicos/editar', { method:'POST', body:dados }),
    excluirServico: (servico_id) =>
      chamar('/api/comerciante/servicos/excluir', { method:'POST', body:{ servico_id } }),

    horarios: () => chamar('/api/comerciante/horarios'),
    salvarHorarios: (horarios) => chamar('/api/comerciante/horarios', { method:'POST', body:{ horarios } }),

    agendamentos: () => chamar('/api/comerciante/agendamentos'),
    statusAgendamento: (agendamento_id, status) =>
      chamar('/api/comerciante/agendamentos/status', { method:'POST', body:{ agendamento_id, status } }),

    listarEntregadores: () => chamar('/api/comerciante/entregadores'),
    criarEntregador: (dados) => chamar('/api/comerciante/entregadores', { method:'POST', body:dados }),
    enviarFoto: (blob) => enviarBlob('/api/fotos', blob),
  },

  /* entregador */
  entregador: {
    disponivel: (disponivel) => chamar('/api/entregador/disponivel', { method:'POST', body:{ disponivel } }),
    corridas: () => chamar('/api/entregador/corridas'),
    aceitar: (pedido_id) => chamar('/api/entregador/aceitar', { method:'POST', body:{ pedido_id } }),
    minhas: () => chamar('/api/entregador/minhas'),
    status: (pedido_id, status, codigo) =>
      chamar('/api/entregador/status', { method:'POST', body:{ pedido_id, status, codigo } }),
    ganhos: () => chamar('/api/entregador/ganhos'),
  },
};

window.api = api;
