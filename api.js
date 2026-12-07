/* ======================================================================
   api.js — ponte entre os HTMLs e o Worker (Cloudflare D1 + R2).
   Se API_URL estiver vazio, os HTMLs caem no modo protótipo (localStorage).
   ====================================================================== */

const API_URL = ''; // <-- COLOQUE AQUI: 'https://trem-api.SEU-SUBDOMINIO.workers.dev'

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

  /* gestor */
  gestor: {
    primeiro: (dados, setupKey) => chamar('/api/gestor/primeiro', {
      method:'POST', body:dados, headers:{ 'X-Setup-Key': setupKey },
    }),
    criarBairro: (nome) => chamar('/api/gestor/bairros', { method:'POST', body:{ nome } }),
    criarLoja: (dados) => chamar('/api/gestor/lojas', { method:'POST', body:dados }),
    listarLojas: () => chamar('/api/gestor/lojas'),
    listarEntregadores: () => chamar('/api/gestor/entregadores'),
    aprovarEntregador: (usuario_id, aprovado = true) =>
      chamar('/api/gestor/entregadores/aprovar', { method:'POST', body:{ usuario_id, aprovado } }),
  },

  /* comerciante */
  comerciante: {
    minhaLoja: () => chamar('/api/comerciante/loja'),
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
    criarEntregador: (dados) => chamar('/api/comerciante/entregadores', { method:'POST', body:dados }),
    listarEntregadores: () => chamar('/api/comerciante/entregadores'),
  },
};

window.api = api;