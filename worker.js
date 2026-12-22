/* ======================================================================
   Trem de Tudo · API v0.4 — Cloudflare Worker (D1 + R2)
   Bindings: DB (D1) · FOTOS (R2) · Segredos: SEGREDO, SETUP_KEY
   Requer a migração migracao-v0.4.sql já aplicada no D1.
   Novidades da v0.4:
   - Pagamento: Pix, link de cartão e dinheiro; "Já paguei" + confirmação da loja
   - Taxa do entregador separada do pedido, repasses (a receber / recebido)
   - Teste de 7 dias, mensalidade, bloqueio e pacotes com limites
   - Gestor: financeiro, preços, banners/propagandas, avisos em modal, mensagens, auditoria
   ====================================================================== */

const VEICULOS = ['moto', 'bicicleta'];
const TIPOS_LOJA = ['pedido', 'agenda'];
const FLUXO = ['Novo Pedido', 'Em Preparo', 'Saiu para Entrega', 'Concluído'];
const SENHA_ITERACOES = 100000;
const TOKEN_DIAS = 30;
const FOTO_MAX_BYTES = 150 * 1024;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Setup-Key',
};

const json = (dados, status = 200) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
const ok = (dados = {}) => json(Object.assign({ ok: true }, dados));
const erro = (mensagem, status = 400) => json({ ok: false, erro: mensagem }, status);
const reais = (c) => 'R$ ' + (Number(c || 0) / 100).toFixed(2).replace('.', ',');

/* ---------- utilitários ---------- */
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const b64u = (b) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function desb64u(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
}
function bytesB64u(s) {
  let v = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  while (v.length % 4) v += '=';
  return Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
}
function concatBytes(...parts) {
  const n = parts.reduce((a, x) => a + x.length, 0), out = new Uint8Array(n);
  let i = 0; for (const x of parts) { out.set(x, i); i += x.length; } return out;
}
async function hkdf(ikm, salt, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: typeof info === 'string' ? enc.encode(info) : info }, k, len * 8));
}
async function vapidJwt(endpoint, env) {
  const u = new URL(endpoint), now = Math.floor(Date.now() / 1000);
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud: u.origin, exp: now + 12 * 60 * 60, sub: env.VAPID_SUBJECT || 'mailto:maxsynksistemas@gmail.com' })));
  const input = head + '.' + body;
  const jwk = JSON.parse(env.VAPID_PRIVATE_JWK);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(input));
  return input + '.' + b64u(sig);
}
async function cifrarPush(payload, subscription) {
  const clienteBytes = bytesB64u(subscription.p256dh);
  const auth = bytesB64u(subscription.auth);
  const clientePub = await crypto.subtle.importKey('raw', clienteBytes, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const dh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: clientePub }, par.privateKey, 256));
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  // RFC 8291: the auth secret and ECDH result derive the input keying material.
  const ikm = await hkdf(dh, auth, concatBytes(enc.encode('WebPush: info\0'), clienteBytes, pub), 32);
  const cek = await hkdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = await hkdf(ikm, salt, 'Content-Encoding: nonce\0', 12);
  const plain = concatBytes(enc.encode(JSON.stringify(payload)), new Uint8Array([2]));
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, aes, plain));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return concatBytes(salt, rs, new Uint8Array([pub.length]), pub, encrypted);
}
async function enviarPush(env, sub, payload) {
  const endpoint = String(sub.endpoint || '');
  let host = '';
  try {
    const u = new URL(endpoint);
    host = u.hostname.toLowerCase();
    const permitido = u.protocol === 'https:' && !u.username && !u.password &&
      (!u.port || u.port === '443') &&
      (host === 'fcm.googleapis.com' || host === 'web.push.apple.com' ||
       host === 'updates.push.services.mozilla.com' || host.endsWith('.push.services.mozilla.com'));
    if (!permitido) return { ok:false, stale:true, status:0, erro:'endpoint_invalido' };
  } catch (_) { return { ok:false, stale:true, status:0, erro:'endpoint_invalido' }; }
  if (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC_KEY) return { ok:false, status:0, erro:'vapid_nao_configurado' };
  const body = await cifrarPush(payload, sub);
  const jwt = await vapidJwt(endpoint, env);
  const r = await fetch(endpoint, { method: 'POST', headers: {
    Authorization: 'vapid t=' + jwt + ', k=' + env.VAPID_PUBLIC_KEY,
    'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal'
  }, body });
  if (r.status === 404 || r.status === 410) return { ok:false, stale:true, status:r.status, erro:'inscricao_expirada' };
  return r.status >= 200 && r.status < 300
    ? { ok:true, status:r.status }
    : { ok:false, status:r.status, erro:'servico_push_rejeitou' };
}
async function notificarPush(env, papeis, evento, payload, usuarioIds) {
  const resumo = { tentadas:0, aceitas:0, falhas:0, sem_inscricao:0, limitadas:0 };
  if (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC_KEY) { resumo.falhas++; return resumo; }
  const roles = Array.isArray(papeis) ? papeis : [papeis];
  if (!roles.length) return resumo;
  let sql = `SELECT id, usuario_id, papel, endpoint, p256dh, auth, eventos_json FROM push_subscriptions WHERE papel IN (${roles.map(() => '?').join(',')})`;
  const binds = roles.slice();
  if (Array.isArray(usuarioIds)) {
    if (!usuarioIds.length) return resumo;
    sql += ` AND usuario_id IN (${usuarioIds.map(() => '?').join(',')})`;
    binds.push(...usuarioIds);
  }
  const r = await env.DB.prepare(sql).bind(...binds).all();
  const tarefas = (r.results || []).map(async (s) => {
    let eventos = [];
    try { eventos = JSON.parse(s.eventos_json || '[]'); } catch (_) {}
    if (!eventos.includes(evento)) return;
    if (evento === 'promocoes' && s.usuario_id) {
      const freq = await env.DB.prepare(`SELECT COUNT(*) AS n FROM push_delivery_logs
        WHERE usuario_id = ? AND evento = 'promocoes' AND resultado = 'enviada' AND criado_em >= datetime('now','-24 hours')`).bind(s.usuario_id).first();
      if ((freq && freq.n || 0) >= 3) {
        resumo.limitadas++;
        await env.DB.prepare(`INSERT INTO push_delivery_logs (usuario_id,papel,evento,resultado,titulo,erro)
          VALUES (?,?,?,'limitada',?,'limite diário de 3 promoções')`).bind(s.usuario_id,s.papel,evento,texto(payload.title,100)).run();
        return;
      }
    }
    resumo.tentadas++;
    try {
      const envio = await enviarPush(env, s, payload);
      const resultado = envio.ok ? 'enviada' : 'falhou';
      if (envio.ok) resumo.aceitas++; else resumo.falhas++;
      if (envio.stale) await env.DB.prepare('DELETE FROM push_subscriptions WHERE id = ?').bind(s.id).run();
      await env.DB.prepare(`INSERT INTO push_delivery_logs (usuario_id,papel,evento,resultado,status_http,erro,titulo)
        VALUES (?,?,?,?,?,?,?)`).bind(s.usuario_id,s.papel,evento,resultado,envio.status || null,envio.erro || null,texto(payload.title,100)).run();
    } catch (e) {
      resumo.falhas++;
      console.warn('[Push] envio falhou:', e && e.message);
      try { await env.DB.prepare(`INSERT INTO push_delivery_logs (usuario_id,papel,evento,resultado,erro,titulo)
        VALUES (?,?,?,'falhou',?,?)`).bind(s.usuario_id,s.papel,evento,texto(e && e.message,160),texto(payload.title,100)).run(); } catch (_) {}
    }
  });
  if (!tarefas.length) resumo.sem_inscricao++;
  await Promise.all(tarefas);
  if (r.results && r.results.length) resumo.sem_inscricao += r.results.length - resumo.tentadas - resumo.limitadas;
  return resumo;
}
function emSegundoPlano(ctx, fn) {
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(Promise.resolve().then(fn).catch((e) => console.warn('[Push]', e && e.message)));
}
async function notificarCancelamentoPedido(env, pedidoId, origem) {
  const p = await env.DB.prepare(`SELECT p.id,p.cliente_id,p.loja_id,l.dono_id,l.nome AS loja_nome
    FROM pedidos p JOIN lojas l ON l.id=p.loja_id WHERE p.id=?`).bind(pedidoId).first();
  if (!p) return;
  const titulo = 'Pedido cancelado';
  const textoPush = origem === 'cliente' ? 'O cliente cancelou o pedido #' + p.id + ' da loja ' + p.loja_nome + '.' : 'O pedido #' + p.id + ' foi cancelado pela loja.';
  const tasks = [];
  if (origem === 'cliente') tasks.push(notificarPush(env,'comerciante','pedidos',{title:titulo,body:textoPush,url:'loja.html',tag:'pedido-cancelado-'+p.id},[p.dono_id]));
  else tasks.push(notificarPush(env,'cliente','pedidos',{title:titulo,body:textoPush,url:'index.html',tag:'pedido-cancelado-'+p.id},[p.cliente_id]));
  await Promise.all(tasks);
}
function iguais(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const soDigitos = (v) => String(v || '').replace(/\D/g, '');
const whatsappValido = (w) => w.length >= 10 && w.length <= 13;
const texto = (v, max = 80) => String(v || '').trim().slice(0, max);
const inteiro = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.trunc(n) : d; };
const centavos = (v) => Math.max(0, Math.round(Number(v) || 0));
const codigoEntrega = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 10000).padStart(4, '0');
};
async function lerCorpo(req) {
  try { const c = await req.json(); return c && typeof c === 'object' ? c : {}; } catch { return {}; }
}

/* ---------- senha e sessão ---------- */
async function hashSenha(senha, salt) {
  const chave = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: SENHA_ITERACOES },
    chave, 256
  );
  return hex(bits);
}
async function assinar(corpo, segredo) {
  const k = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(corpo)));
}
async function criarToken(u, env) {
  const corpo = b64u(enc.encode(JSON.stringify({ uid: u.id, papel: u.papel, exp: Date.now() + TOKEN_DIAS * 864e5 })));
  return corpo + '.' + (await assinar(corpo, env.SEGREDO));
}
async function lerToken(req, env) {
  const h = req.headers.get('Authorization') || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [corpo, ass] = t.split('.');
  if (!corpo || !ass) return null;
  if (!iguais(ass, await assinar(corpo, env.SEGREDO))) return null;
  try {
    const d = JSON.parse(desb64u(corpo));
    return d.exp > Date.now() ? d : null;
  } catch { return null; }
}
async function exigir(req, env, papeis) {
  const lista = Array.isArray(papeis) ? papeis : [papeis];
  const t = await lerToken(req, env);
  if (!t || !lista.includes(t.papel)) return null;
  return env.DB.prepare('SELECT * FROM usuarios WHERE id = ? AND ativo = 1').bind(t.uid).first();
}
async function bloqueado(env, whatsapp) {
  const r = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM tentativas_login WHERE whatsapp = ? AND criado_em > datetime('now','-10 minutes')"
  ).bind(whatsapp).first();
  return r.n >= 8;
}

/* ---------- perfis e lojas ---------- */
async function perfil(env, u) {
  const p = { id: u.id, papel: u.papel, nome: u.nome, whatsapp: u.whatsapp, bairro_id: u.bairro_id, foto: u.foto || null, emoji_perfil: u.emoji_perfil || null, cpf: u.cpf || null, email: u.email || null, endereco: u.endereco || null, endereco_texto: u.endereco_texto || u.endereco || null, rua: u.rua || null, numero: u.numero || null, complemento: u.complemento || null, referencia: u.referencia || null, cor_casa: u.cor_casa || null, observacao: u.observacao || null, cep: u.cep || null, bairro_nome: u.bairro_nome || null, cidade: u.cidade || null, uf: u.uf || null };
  if (u.papel === 'comerciante') {
    const l = await env.DB.prepare('SELECT id, nome, logo, aberta, ativa, tipo, plano, pacote, trial_ate, assinatura_ate FROM lojas WHERE dono_id = ?').bind(u.id).first();
    if (l) { p.loja_id = l.id; p.loja = Object.assign(l, { assinatura: assinatura(l) }); }
  }
  if (u.papel === 'entregador') {
    const e = await env.DB.prepare('SELECT veiculo, origem, loja_id, aprovado, disponivel FROM entregadores WHERE usuario_id = ?').bind(u.id).first();
    if (e) Object.assign(p, e);
  }
  return p;
}
async function lojaDoDono(env, u) {
  return env.DB.prepare('SELECT * FROM lojas WHERE dono_id = ?').bind(u.id).first();
}
function resumoLoja(l) {
  return {
    id: l.id, nome: l.nome, categoria: l.categoria, tipo: l.tipo,
    aberta: l.aberta, ativa: l.ativa, plano: l.plano,
    bairro_id: l.bairro_id, bairro: l.bairro,
    logo: l.logo || null,
    tempo_estimado: l.tempo_estimado || '30-45 min',
    avaliacao: l.avaliacao || 0, avaliacoes: l.avaliacoes || 0,
    taxa_entrega_centavos: l.taxa_entrega_centavos || 0,
    pedido_minimo_centavos: l.pedido_minimo_centavos || 0,
  };
}

/* ---------- contas ---------- */
function validarPessoa(c) {
  const nome = texto(c.nome);
  const whatsapp = soDigitos(c.whatsapp);
  const senha = String(c.senha || '');
  if (!nome) return { erro: 'Informe o nome.' };
  if (!whatsappValido(whatsapp)) return { erro: 'WhatsApp inválido. Use DDD + número.' };
  if (senha.length < 6) return { erro: 'A senha precisa ter pelo menos 6 caracteres.' };
  return { dados: { nome, whatsapp, senha } };
}
async function novoUsuarioStmt(env, { papel, nome, whatsapp, senha, bairro_id }) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashSenha(senha, salt);
  return env.DB.prepare(
    'INSERT INTO usuarios (papel, nome, whatsapp, senha_hash, senha_salt, bairro_id) VALUES (?,?,?,?,?,?)'
  ).bind(papel, nome, whatsapp, hash, salt, bairro_id || null);
}
const SQL_ID_USUARIO = '(SELECT id FROM usuarios WHERE whatsapp = ? AND papel = ?)';
async function bairroExiste(env, id) {
  const n = Number(id);
  if (!Number.isInteger(n)) return false;
  return !!(await env.DB.prepare('SELECT id FROM bairros WHERE id = ? AND ativo = 1').bind(n).first());
}
/* ---------- codigo de recuperacao ---------- */
function novoCodigo() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint8Array(12))].map((b) => A[b % 32]).join('').match(/.{4}/g).join('-');
}
const limparCodigo = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
async function salvarCodigo(env, uid) {
  const codigo = novoCodigo(), salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  await env.DB.prepare('INSERT OR REPLACE INTO recuperacao (usuario_id,codigo_hash,salt,ticket_hash,ticket_ate) VALUES (?,?,?,NULL,NULL)')
    .bind(uid, await hashSenha(limparCodigo(codigo), salt), salt).run();
  return codigo;
}
async function usuarioLogado(req, env) {
  const t = await lerToken(req, env);
  return t ? env.DB.prepare('SELECT * FROM usuarios WHERE id = ? AND ativo = 1').bind(t.uid).first() : null;
}
async function rotasRecuperacao(req, env, ctx, p) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS recuperacao (usuario_id INTEGER PRIMARY KEY, codigo_hash TEXT, salt TEXT, ticket_hash TEXT, ticket_ate TEXT)').run();
  const c = await lerCorpo(req);

  if (p === '/api/senha/recuperar') {
    const dig = soDigitos(c.whatsapp), wa = dig.length >= 12 && dig.startsWith('55') ? dig.slice(2) : dig;
    if (!whatsappValido(wa)) return erro('WhatsApp inválido.');
    const chave = 'rec:' + wa;
    if (await bloqueado(env, chave)) return erro('Muitas tentativas. Espere 10 minutos.', 429);
    await env.DB.prepare('INSERT INTO tentativas_login (whatsapp) VALUES (?)').bind(chave).run();
    const u = await env.DB.prepare('SELECT * FROM usuarios WHERE whatsapp IN (?,?) AND papel = ? AND ativo = 1 LIMIT 1').bind(wa, dig, String(c.app || '')).first();
    const r = u && await env.DB.prepare('SELECT * FROM recuperacao WHERE usuario_id = ?').bind(u.id).first();
    if (!r || !r.codigo_hash || !iguais(await hashSenha(limparCodigo(c.codigo), r.salt), r.codigo_hash))
      return erro('WhatsApp ou código incorretos.', 403);
    const ticket = hex(crypto.getRandomValues(new Uint8Array(24)));
    // o codigo vale uma vez
    const up = await env.DB.prepare("UPDATE recuperacao SET codigo_hash = NULL, ticket_hash = ?, ticket_ate = datetime('now','+1 day') WHERE usuario_id = ? AND codigo_hash = ?")
      .bind(await hashSenha(ticket, r.salt), u.id, r.codigo_hash).run();
    if (!up.meta.changes) return erro('Código já utilizado.', 403);
    await env.DB.prepare('DELETE FROM tentativas_login WHERE whatsapp = ?').bind(chave).run();
    return ok({ token: await criarToken(u, env), ticket });
  }

  const u = await usuarioLogado(req, env);
  if (!u) return erro('Entre de novo.', 401);

  if (p === '/api/senha/codigo') {
    const chave = 'cod:' + u.id;
    if (await bloqueado(env, chave)) return erro('Muitas tentativas. Espere 10 minutos.', 429);
    if (!iguais(await hashSenha(String(c.senha_atual || ''), u.senha_salt), u.senha_hash)) {
      await env.DB.prepare('INSERT INTO tentativas_login (whatsapp) VALUES (?)').bind(chave).run();
      return erro('Senha atual incorreta.', 403);
    }
    return ok({ codigo: await salvarCodigo(env, u.id) });
  }

  if (p === '/api/senha/nova') {
    const nova = String(c.senha_nova || '');
    if (nova.length < 6) return erro('A senha precisa ter 6 caracteres ou mais.');
    const r = await env.DB.prepare("SELECT * FROM recuperacao WHERE usuario_id = ? AND ticket_ate > datetime('now')").bind(u.id).first();
    if (!r || !iguais(await hashSenha(String(c.ticket || ''), r.salt), r.ticket_hash)) return erro('Prazo para trocar a senha expirou. Fale com o gestor.', 403);
    await trocarSenha(env, u.id, nova);
    const codigo = await salvarCodigo(env, u.id);
    emSegundoPlano(ctx, () => notificarPush(env, u.papel, 'pedidos', { title: 'Senha alterada', body: 'Sua senha do Trem de Tudo foi trocada. Se não foi você, fale com o gestor.', tag: 'senha' }, [u.id]));
    return ok({ codigo });
  }
  return erro('Rota não encontrada.', 404);
}

/* Trocar Pix ou link de pagamento exige a senha */
async function exigirSenhaPix(req, env) {
  if (req.method !== 'POST' || new URL(req.url).pathname !== '/api/comerciante/loja') return null;
  const u = await usuarioLogado(req, env);
  const loja = u && await env.DB.prepare('SELECT chave_pix, link_pagamento FROM lojas WHERE dono_id = ?').bind(u.id).first();
  if (!loja) return null;
  const c = await lerCorpo(req.clone());
  const mudou = ['chave_pix', 'link_pagamento'].some((k) => c[k] !== undefined && String(c[k] || '').trim() !== String(loja[k] || '').trim());
  if (!mudou) return null;
  const chave = 'pix:' + u.id;
  if (await bloqueado(env, chave)) return erro('Muitas tentativas. Espere 10 minutos.', 429);
  if (c.senha_atual && iguais(await hashSenha(String(c.senha_atual), u.senha_salt), u.senha_hash)) return null;
  if (c.senha_atual) await env.DB.prepare('INSERT INTO tentativas_login (whatsapp) VALUES (?)').bind(chave).run();
  return erro('Confirme sua senha para alterar o pagamento.', 428);
}

async function trocarSenha(env, uid, senhaNova) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashSenha(senhaNova, salt);
  await env.DB.prepare('UPDATE usuarios SET senha_hash = ?, senha_salt = ? WHERE id = ?').bind(hash, salt, uid).run();
}
async function criarEntregadorStmt(env, dados, { bairro_id, loja_id, origem }) {
  const v = validarPessoa(dados);
  if (v.erro) return { erro: v.erro };
  if (texto(dados.nome,120).split(/\s+/).filter(Boolean).length < 2) return { erro: 'Informe o nome completo do entregador.' };
  if (!VEICULOS.includes(dados.veiculo)) return { erro: 'Escolha moto ou bicicleta.' };
  const colunas = await env.DB.prepare('PRAGMA table_info(entregadores)').all();
  const permitidas = new Set((colunas.results || []).map((x) => x.name));
  const dadosE = { veiculo: dados.veiculo, origem, loja_id: loja_id || null, aprovado: 1, disponivel: 0 };
  const dadosU = { papel: 'entregador', ...v.dados, bairro_id };
  const cpf = soDigitos(dados.cpf);
  if (cpf && cpf.length !== 11) return { erro: 'CPF inválido.' };
  ['cpf','email','endereco','cep','rua','numero','complemento','bairro_nome','cidade','uf','referencia','cor_casa','observacao'].forEach((k) => {
    if (dados[k] !== undefined) dadosU[k] = k === 'cpf' ? cpf : dados[k];
  });
  ['cpf','rg','nascimento','email','cep','rua','numero','complemento','bairro_nome','cidade','uf','referencia','modelo_veiculo','placa','cnh_numero','cnh_categoria','cnh_ear','bike_tipo','bike_bag','emergencia_nome','emergencia_tel','pix_tipo','pix_chave','documentos'].forEach((k) => {
    if (permitidas.has(k) && dados[k] !== undefined && dados[k] !== '') dadosE[k] = k === 'cpf' ? cpf : dados[k];
  });
  if (dados.veiculo === 'moto') {
    if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(String(dados.placa || '').toUpperCase().replace(/[^A-Z0-9]/g,''))) return { erro:'Placa inválida.' };
    if (String(dados.modelo_veiculo || '').trim().length < 2) return { erro:'Informe modelo e cor da moto.' };
    if (soDigitos(dados.cnh_numero).length !== 11) return { erro:'Informe os 11 dígitos da CNH.' };
    if (!['A','AB','outra'].includes(dados.cnh_categoria)) return { erro:'Escolha a categoria da CNH.' };
  }
  const especiaisUsuario = ['cpf','email','endereco','cep','rua','numero','complemento','bairro_nome','cidade','uf','referencia','cor_casa','observacao'].filter((k) => dadosU[k] !== undefined);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashSenha(v.dados.senha,salt);
  const userCols = ['papel','nome','whatsapp','senha_hash','senha_salt','bairro_id',...especiaisUsuario];
  const userVals = [ 'entregador',v.dados.nome,v.dados.whatsapp,hash,salt,bairro_id || null,...especiaisUsuario.map((k)=>dadosU[k]) ];
  const userStmt = env.DB.prepare(`INSERT INTO usuarios (${userCols.join(',')}) VALUES (${userCols.map(()=>'?').join(',')})`).bind(...userVals);
  const eCols = Object.keys(dadosE).filter((k)=>permitidas.has(k));
  const eVals = eCols.map((k)=>dadosE[k]);
  const stmtE = env.DB.prepare(
    `INSERT INTO entregadores (usuario_id, ${eCols.join(',')}) VALUES (${SQL_ID_USUARIO}, ${eCols.map(()=>'?').join(',')})`
  ).bind(v.dados.whatsapp,'entregador',...eVals);
  const r = await env.DB.batch([userStmt,stmtE]);
  return { ok:true, usuario_id:r[0].meta.last_row_id };
}

/* ---------- fotos ---------- */
function tipoImagem(b) {
  const t = (i, n) => String.fromCharCode(...b.slice(i, i + n));
  if (b.length > 12 && t(0, 4) === 'RIFF' && t(8, 4) === 'WEBP') return { tipo: 'image/webp', ext: 'webp' };
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { tipo: 'image/jpeg', ext: 'jpg' };
  return null;
}
async function servirFoto(p, env) {
  const chave = decodeURIComponent(p.slice('/fotos/'.length));
  if (!/^lojas\/\d+\/[a-f0-9]{16}\.(webp|jpg)$/.test(chave)) return erro('Foto não encontrada.', 404);
  const obj = await env.FOTOS.get(chave);
  if (!obj) return erro('Foto não encontrada.', 404);
  return new Response(obj.body, {
    headers: {
      'Content-Type': chave.endsWith('.webp') ? 'image/webp' : 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, immutable',
      ...CORS,
    },
  });
}
async function guardarFoto(req, env, lojaId) {
  const buf = await req.arrayBuffer();
  if (!buf.byteLength) return erro('Nenhuma foto enviada.');
  if (buf.byteLength > FOTO_MAX_BYTES) return erro('Foto grande demais. Envie pelo app, que reduz sozinho.', 413);
  const img = tipoImagem(new Uint8Array(buf));
  if (!img) return erro('Formato inválido. Use WebP ou JPEG.', 415);
  const chave = `lojas/${lojaId}/${hex(crypto.getRandomValues(new Uint8Array(8)))}.${img.ext}`;
  await env.FOTOS.put(chave, buf, {
    httpMetadata: { contentType: img.tipo, cacheControl: 'public, max-age=31536000, immutable' },
  });
  return ok({ chave, url: '/fotos/' + chave, bytes: buf.byteLength });
}

/* ---------- pedidos ---------- */
async function itensDe(env, ids) {
  const mapa = new Map();
  if (!ids.length) return mapa;
  const r = await env.DB.prepare(
    `SELECT pedido_id, produto_id, nome, preco_centavos, qty FROM pedido_itens
      WHERE pedido_id IN (${ids.map(() => '?').join(',')}) ORDER BY id`
  ).bind(...ids).all();
  for (const it of r.results) {
    if (!mapa.has(it.pedido_id)) mapa.set(it.pedido_id, []);
    mapa.get(it.pedido_id).push(it);
  }
  return mapa;
}

// Cria o pedido ou soma os itens ao pedido que já está em aberto (mesmo código).
async function pedidoColunas(env) {
  const r = await env.DB.prepare('PRAGMA table_info(pedidos)').all();
  return new Set((r.results || []).map((x) => x.name));
}
async function usuarioColunas(env) {
  const r = await env.DB.prepare('PRAGMA table_info(usuarios)').all();
  return new Set((r.results || []).map((x) => x.name));
}
const LIM_PERFIL = { rua: 120, numero: 10, complemento: 60, bairro_nome: 80, cidade: 80, uf: 2, referencia: 120, cor_casa: 80, observacao: 160, email: 120 };
async function salvarPerfilCliente(env, uid, c) {
  const cols = await usuarioColunas(env), sets = [], binds = [];
  const put = (k, v) => { if (cols.has(k)) { sets.push(k + ' = ?'); binds.push(v); } };
  if (c.cep !== undefined) put('cep', soDigitos(c.cep).slice(0, 8) || null);
  for (const k of Object.keys(LIM_PERFIL)) {
    if (c[k] === undefined) continue;
    let v = texto(c[k], LIM_PERFIL[k]);
    if (k === 'uf') v = v.toUpperCase();
    put(k, v || null);
  }
  let end = texto(c.endereco_texto || c.endereco, 180);
  if (!end && c.rua !== undefined && texto(c.rua, 120)) {
    end = texto(c.rua, 120) + ', ' + (texto(c.numero, 10) || 'S/N') + (texto(c.complemento, 60) ? ' - ' + texto(c.complemento, 60) : '') +
      ' - ' + texto(c.bairro_nome, 80) + ', ' + texto(c.cidade, 80) + '/' + texto(c.uf, 2).toUpperCase();
  }
  if (end) { put('endereco', end); put('endereco_texto', end); }
  if (!sets.length) return false;
  binds.push(uid);
  await env.DB.prepare(`UPDATE usuarios SET ${sets.join(', ')} WHERE id = ?`).bind(...binds).run();
  return true;
}
async function criarPedidoDoCliente(env, cliente, c) {
  const itens = Array.isArray(c.itens) ? c.itens : [];
  if (!itens.length) return erro('Seu pedido está sem itens.');
  const lojaId = Number(c.loja_id);
  const loja = await env.DB.prepare('SELECT * FROM lojas WHERE id = ? AND ativa = 1').bind(lojaId).first();
  if (!loja) return erro('Loja não encontrada.');
  if (!loja.aberta) return erro('A loja está fechada agora.');
  if (!['entrega', 'retirada'].includes(c.entrega)) return erro('Escolha entrega ou retirada.');
  const endereco = c.entrega === 'retirada' ? 'Retirada na loja' : texto(c.endereco || cliente.endereco || '', 180);
  if (c.entrega === 'entrega' && !endereco) return erro('Informe o endereço de entrega.');
  const referencia = c.entrega === 'retirada' ? '' : texto(c.referencia || '', 160);
  const corCasa = c.entrega === 'retirada' ? '' : texto(c.cor_casa || '', 80);
  const pagamento = texto(c.pagamento, 40) || 'Pix';

  const ids = [...new Set(itens.map((i) => inteiro(i.produto_id)).filter(Boolean))];
  if (!ids.length) return erro('Itens inválidos.');
  const q = await env.DB.prepare(
    `SELECT id, nome, preco_centavos FROM produtos WHERE loja_id = ? AND ativo = 1 AND id IN (${ids.map(() => '?').join(',')})`
  ).bind(lojaId, ...ids).all();
  const catalogo = new Map(q.results.map((x) => [x.id, x]));
  const cfgRes=await env.DB.prepare(`SELECT * FROM produto_config WHERE produto_id IN (${ids.map(()=>'?').join(',')})`).bind(...ids).all();
  const cfgs=new Map((cfgRes.results||[]).map(x=>[x.produto_id,x]));
  const linhas = [];
  const qtdPorProduto=new Map();
  for (const i of itens) {
    const p = catalogo.get(inteiro(i.produto_id));
    if (!p) return erro('Um dos itens não está mais disponível.');
    const qty=Math.max(1,Math.min(99,inteiro(i.qty,1)));
    const cfg=cfgs.get(p.id)||{}, parse=(v)=>{try{return JSON.parse(v||'[]')}catch(_){return []}}, vars=parse(cfg.variacoes_json), adds=parse(cfg.adicionais_json);
    const variacao=texto(i.variacao,100), extras=Array.isArray(i.adicionais)?i.adicionais.map(x=>texto(x,100)):[];
    if(variacao&&!vars.includes(variacao)) return erro('Uma variação selecionada não está mais disponível.',409);
    if(extras.some(x=>!adds.includes(x))) return erro('Um adicional selecionado não está mais disponível.',409);
    const adicionalCent=extras.reduce((n,x)=>{const m=String(x).match(/:(\d+(?:[.,]\d{1,2})?)$/);return n+(m?Math.round(Number(m[1].replace(',','.'))*100):0)},0);
    const nome=p.nome+(variacao?' · '+variacao:'')+(extras.length?' + '+extras.map(x=>String(x).replace(/:\d+(?:[.,]\d{1,2})?$/,'')).join(', '):'');
    linhas.push({ produto_id: p.id, nome: nome, preco: p.preco_centavos+adicionalCent, qty: qty });
    qtdPorProduto.set(p.id,(qtdPorProduto.get(p.id)||0)+qty);
  }
  for(const [pid,qty] of qtdPorProduto){const cfg=cfgs.get(pid);if(cfg&&cfg.controla_estoque&&cfg.estoque<qty)return erro('Estoque insuficiente para '+(catalogo.get(pid).nome)+'. Disponível: '+cfg.estoque+'.',409);}
  const subtotal = linhas.reduce((a, l) => a + l.preco * l.qty, 0);
  const taxa = c.entrega === 'retirada' ? 0 : (loja.taxa_entrega_centavos || 0);
  let cupom = null, desconto = 0;
  const codigoCupom = texto(c.cupom, 32).toUpperCase();
  if (codigoCupom) {
    const abertoCupom = await env.DB.prepare("SELECT id FROM pedidos WHERE cliente_id=? AND loja_id=? AND status IN ('Novo Pedido','Em Preparo') ORDER BY id DESC LIMIT 1").bind(cliente.id,lojaId).first();
    if (abertoCupom) return erro('Cupons só podem ser aplicados em um novo pedido, não em um pedido já aberto.',409);
    cupom = await env.DB.prepare("SELECT * FROM cupons WHERE codigo=? AND ativo=1 AND (inicio IS NULL OR inicio<=datetime('now')) AND (fim IS NULL OR fim>=datetime('now')) AND (loja_id IS NULL OR loja_id=?)").bind(codigoCupom,lojaId).first();
    if (!cupom) return erro('Cupom inválido, expirado ou indisponível para esta loja.');
    if (cupom.bairro_id && !cupom.loja_id && Number(cupom.bairro_id)!==Number(cliente.bairro_id)) return erro('Este cupom não está disponível para o seu bairro.');
    const uso = await env.DB.prepare('SELECT COUNT(*) AS n FROM cupom_pedidos WHERE cupom_id=? AND usuario_id=?').bind(cupom.id,cliente.id).first();
    if (uso.n >= cupom.limite_por_cliente) return erro('Você já atingiu o limite de uso deste cupom.');
    if (cupom.limite_total>0 && cupom.usados>=cupom.limite_total) return erro('O limite de usos deste cupom foi atingido.');
    if (subtotal<cupom.pedido_minimo_centavos) return erro('O pedido mínimo para este cupom é '+reais(cupom.pedido_minimo_centavos)+'.');
    if (cupom.publico==='novos') {
      const anterior=await env.DB.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE cliente_id=? AND status<>'Cancelado'").bind(cliente.id).first();
      if(anterior.n>0) return erro('Este cupom é exclusivo para a primeira compra.');
    }
    desconto=cupom.tipo==='percentual'?Math.floor(subtotal*cupom.valor/100):cupom.valor;
    if(cupom.desconto_max_centavos>0) desconto=Math.min(desconto,cupom.desconto_max_centavos);
    desconto=Math.max(0,Math.min(subtotal,desconto));
  }
  if (subtotal < (loja.pedido_minimo_centavos || 0))
    return erro('O pedido mínimo desta loja é ' + reais(loja.pedido_minimo_centavos) + '.');

  const aberto = await env.DB.prepare(
    "SELECT * FROM pedidos WHERE cliente_id = ? AND loja_id = ? AND status IN ('Novo Pedido','Em Preparo') ORDER BY id DESC LIMIT 1"
  ).bind(cliente.id, lojaId).first();
  const pedidoCols = await pedidoColunas(env);

  if (aberto && aberto.entrega === c.entrega && aberto.endereco === endereco) {
    const novoSub = aberto.subtotal_centavos + subtotal;
    const novoTotal = novoSub + taxa;
    await env.DB.batch([
      ...linhas.map((l) =>
        env.DB.prepare('INSERT INTO pedido_itens (pedido_id, produto_id, nome, preco_centavos, qty) VALUES (?,?,?,?,?)')
          .bind(aberto.id, l.produto_id, l.nome, l.preco, l.qty)
      ),
      env.DB.prepare(`UPDATE pedidos SET subtotal_centavos = ?, taxa_centavos = ?, total_centavos = ?${pedidoCols.has('atualizado_em') ? ", atualizado_em = datetime('now')" : ''} WHERE id = ?`)
        .bind(novoSub, taxa, novoTotal, aberto.id),
    ]);
    for(const l of linhas) await env.DB.prepare('UPDATE produto_config SET estoque=MAX(0,estoque-?),atualizado_em=datetime(\'now\') WHERE produto_id=? AND controla_estoque=1').bind(l.qty,l.produto_id).run();
    return ok({ pedido_id: aberto.id, codigo_entrega: aberto.codigo_entrega, agrupado: true, total_centavos: novoTotal });
  }

  const codigo = codigoEntrega();
  const colunas = await pedidoColunas(env);
  const extras = [];
  if (colunas.has('referencia')) extras.push('referencia');
  if (colunas.has('cor_casa')) extras.push('cor_casa');
  const campos = ['cliente_id','loja_id','entrega','endereco',...extras,'pagamento','subtotal_centavos','taxa_centavos','total_centavos','codigo_entrega','status'];
  const valores = [cliente.id,lojaId,c.entrega,endereco,...extras.map((k) => k === 'referencia' ? referencia : corCasa),pagamento,subtotal,taxa,subtotal+taxa,codigo,'Novo Pedido'];
  const ins = await env.DB.prepare(`INSERT INTO pedidos (${campos.join(',')}) VALUES (${campos.map(() => '?').join(',')})`).bind(...valores).run();
  const pedidoId = ins.meta.last_row_id;
  await env.DB.batch(
    linhas.map((l) =>
      env.DB.prepare('INSERT INTO pedido_itens (pedido_id, produto_id, nome, preco_centavos, qty) VALUES (?,?,?,?,?)')
        .bind(pedidoId, l.produto_id, l.nome, l.preco, l.qty)
    )
  );
  if(cupom && desconto>0) {
    await env.DB.batch([
      env.DB.prepare('UPDATE pedidos SET total_centavos=MAX(0,total_centavos-?) WHERE id=?').bind(desconto,pedidoId),
      env.DB.prepare('INSERT INTO cupom_pedidos (pedido_id,cupom_id,usuario_id,codigo,desconto_centavos) VALUES (?,?,?,?,?)').bind(pedidoId,cupom.id,cliente.id,cupom.codigo,desconto),
      env.DB.prepare('UPDATE cupons SET usados=usados+1 WHERE id=?').bind(cupom.id)
    ]);
  }
  for(const l of linhas) await env.DB.prepare('UPDATE produto_config SET estoque=MAX(0,estoque-?),atualizado_em=datetime(\'now\') WHERE produto_id=? AND controla_estoque=1').bind(l.qty,l.produto_id).run();
  return ok({ pedido_id: pedidoId, codigo_entrega: codigo, agrupado: false, total_centavos: subtotal + taxa - desconto, desconto_centavos:desconto });
}

// Avança o status. Nunca volta, nunca pula e exige código quando é retirada.
async function avancarPedido(env, pedido, novo, { codigo, deQuem }, ctx) {
  const iAtual = FLUXO.indexOf(pedido.status);
  const iNovo = FLUXO.indexOf(novo);
  if (iNovo < 0) return erro('Status inválido.');
  if (pedido.status === 'Concluído') return erro('Este pedido já foi finalizado e não muda mais.', 409);
  if (iNovo <= iAtual) return erro('O pedido já está em "' + pedido.status + '".', 409);
  if (pedido.entrega === 'retirada' && novo === 'Concluído') {
    if (soDigitos(codigo) !== pedido.codigo_entrega) return erro('Código de retirada incorreto. Peça o código de 4 dígitos ao cliente.', 403);
  }
  // Pedido de entrega: a loja prepara; o despacho e a conclusao sao do entregador
  // (que confirma o codigo na porta). Impede finalizar pulando o passo a passo.
  if (deQuem === 'loja' && pedido.entrega === 'entrega' && novo !== 'Em Preparo')
    return erro('Pedido de entrega: a loja marca "Em Preparo" e o entregador faz o resto.', 409);
  // Sem pagamento confirmado a corrida nao aparece para o entregador.
  if (pedido.entrega === 'entrega' && novo === 'Em Preparo' && pedido.pagamento !== 'Dinheiro' && pedido.pagamento_status !== 'confirmado')
    return erro('Confirme o pagamento antes de preparar: sem isso o entregador não recebe o pedido.', 409);
  const colunas = await pedidoColunas(env);
  const sets = ['status = ?'];
  if (novo === 'Saiu para Entrega' && colunas.has('saiu_em')) sets.push("saiu_em = datetime('now')");
  if (novo === 'Concluído' && colunas.has('concluido_em')) sets.push("concluido_em = datetime('now')");
  if (colunas.has('atualizado_em')) sets.push("atualizado_em = datetime('now')");
  const sql = `UPDATE pedidos SET ${sets.join(', ')} WHERE id = ? AND status = ?`;
  const r = await env.DB.prepare(sql).bind(novo, pedido.id, pedido.status).run();
  if (!r.meta.changes) return erro('O pedido mudou de status; recarregue e tente novamente.', 409);
  const telas = { 'Em Preparo':'Pedido em preparo', 'Saiu para Entrega':'Pedido a caminho', 'Concluído':'Pedido concluído' };
  const textos = { 'Em Preparo':'A loja começou a preparar seu pedido.', 'Saiu para Entrega':'Seu pedido saiu para entrega.', 'Concluído':'Seu pedido foi entregue. Obrigado por comprar no bairro!' };
  emSegundoPlano(ctx, async () => {
    const envios = [notificarPush(env, 'cliente', 'pedidos', { title: telas[novo], body: textos[novo], url: 'index.html', tag: 'pedido-' + pedido.id + '-' + novo }, [pedido.cliente_id])];
    if (novo === 'Em Preparo' && pedido.entrega === 'entrega') {
      const lj = await env.DB.prepare('SELECT bairro_id FROM lojas WHERE id = ?').bind(pedido.loja_id).first();
      if (lj) {
        const entregadores = await env.DB.prepare(
          `SELECT e.usuario_id FROM entregadores e JOIN usuarios u ON u.id = e.usuario_id
            WHERE e.aprovado = 1 AND u.ativo = 1 AND u.bairro_id = ? AND (e.loja_id IS NULL OR e.loja_id = ?)`
        ).bind(lj.bairro_id, pedido.loja_id).all();
        envios.push(notificarPush(env, 'entregador', 'pedidos', { title: 'Nova entrega disponível', body: 'Um pedido está pronto para coleta no seu bairro.', url: 'entregador.html', tag: 'corrida-' + pedido.id }, (entregadores.results || []).map((x) => x.usuario_id)));
      }
    }
    await Promise.all(envios);
  });
  return ok({ pedido_id: pedido.id, status: novo });
}

/* ======================================================================
   BLOCO v0.4: pagamentos, assinatura, banners, avisos, mensagens, repasses
   ====================================================================== */
const PACOTES = {
  prof:          { tipo: 'agenda', nome: 'Profissional', servicos: 5, destaque: false },
  destaque_serv: { tipo: 'agenda', nome: 'Destaque', servicos: Infinity, destaque: true },
  vitrine:       { tipo: 'pedido', nome: 'Vitrine', produtos: 15, entregadores: 1, destaque: false },
  cheia:         { tipo: 'pedido', nome: 'Loja Cheia', produtos: 60, entregadores: Infinity, destaque: false },
  vip:           { tipo: 'pedido', nome: 'Shopping VIP', produtos: Infinity, entregadores: Infinity, destaque: true },
};
const PAGAMENTOS = ['Pix', 'Cartao', 'Dinheiro'];
const sqlData = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
const lerData = (s) => (s ? new Date(String(s).replace(' ', 'T') + 'Z') : null);
const diaSql = (v, fim) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v + (fim ? ' 23:59:59' : ' 00:00:00') : null);
const SQL_VISIVEL = "(l.assinatura_ate > datetime('now') OR l.trial_ate > datetime('now'))";

function assinatura(l) {
  const agora = new Date(), ass = lerData(l.assinatura_ate), tri = lerData(l.trial_ate);
  const dias = (d) => Math.max(0, Math.ceil((d - agora) / 864e5));
  if (ass && ass > agora) return { status: 'ativa', ate: l.assinatura_ate, dias: dias(ass), pacote: l.pacote || null, bloqueada: false };
  if (tri && tri > agora) return { status: 'teste', ate: l.trial_ate, dias: dias(tri), pacote: l.pacote || null, bloqueada: false };
  return { status: 'bloqueada', ate: l.assinatura_ate || l.trial_ate || null, dias: 0, pacote: l.pacote || null, bloqueada: true };
}
function limites(l, a) {
  if (a.status === 'ativa' && PACOTES[l.pacote]) return PACOTES[l.pacote];
  return l.tipo === 'agenda' ? PACOTES.destaque_serv : PACOTES.vip; // no teste vale o pacote cheio
}
async function precosMapa(env) {
  const r = await env.DB.prepare('SELECT chave, centavos FROM precos').all();
  return Object.fromEntries(r.results.map((x) => [x.chave, x.centavos]));
}
function resumoV4(l) {
  const a = assinatura(l);
  return Object.assign(resumoLoja(l), {
    plano: a.status === 'ativa' && PACOTES[l.pacote] && PACOTES[l.pacote].destaque ? 'destaque' : 'basico',
    pacote: l.pacote || null,
    chave_pix: l.chave_pix || '', link_pagamento: l.link_pagamento || '',
    aceita_dinheiro: l.aceita_dinheiro || 0, dinheiro_max_centavos: l.dinheiro_max_centavos || 0,
  });
}
async function lojaAuth(req, env, livre) {
  const u = await exigir(req, env, 'comerciante');
  if (!u) return { r: erro('Acesso negado.', 401) };
  const loja = await lojaDoDono(env, u);
  if (!loja) return { r: erro('Loja não encontrada.', 403) };
  if (!loja.ativa) return { r: erro('A loja está pausada pelo gestor do bairro.', 403) };
  const ass = assinatura(loja);
  if (ass.bloqueada && !livre)
    return { r: json({ ok: false, bloqueada: true, codigo: 'ASSINATURA', erro: 'Seu teste ou mensalidade terminou. Escolha um pacote para continuar.' }, 402) };
  return { u, loja, ass };
}
const listaPedidosLoja = (det) =>
  `SELECT p.id, p.status, p.entrega, p.endereco, ${det ? det + ',' : ''} p.pagamento, p.pagamento_status, p.troco_para_centavos,
          p.subtotal_centavos, p.taxa_centavos, p.taxa_entregador_centavos, p.total_centavos, p.codigo_entrega,
          p.repasse_pago, p.repasse_em, p.repasse_comprovante, p.entregador_id, p.criado_em,
          u.nome AS cliente_nome, u.whatsapp AS cliente_whatsapp, e.nome AS entregador_nome, e.whatsapp AS entregador_whatsapp
     FROM pedidos p JOIN usuarios u ON u.id = p.cliente_id LEFT JOIN usuarios e ON e.id = p.entregador_id`;
const colunasDetalhe = async (env) => {
  const c = await pedidoColunas(env);
  return ['referencia', 'cor_casa'].filter((k) => c.has(k)).map((k) => `p.${k}`).join(', ');
};

async function extras(req, env, p, m, url, ctx) {
  /* ================= PÚBLICAS ================= */
  if (m === 'GET' && p === '/api/push/chave-publica') {
    if (!env.VAPID_PUBLIC_KEY) return erro('Push ainda não está configurado neste ambiente.', 503);
    return ok({ chave_publica: env.VAPID_PUBLIC_KEY });
  }
  if (p === '/api/push/inscricoes' && m === 'POST') {
    const c = await lerCorpo(req), token = await lerToken(req, env);
    const u = token && await env.DB.prepare('SELECT id, papel FROM usuarios WHERE id = ? AND ativo = 1').bind(token.uid).first();
    const papelSolicitado = texto(c.app, 20);
    if (u && u.papel !== papelSolicitado) return erro('Perfil da inscrição não corresponde à sessão.', 403);
    if (!u && papelSolicitado !== 'cliente') return erro('Entre no aplicativo antes de ativar notificações.', 401);
    const sub = c.subscription || {}, endpoint = texto(sub.endpoint, 2000), keys = sub.keys || {};
    let hostPush = '';
    try { hostPush = new URL(endpoint).hostname.toLowerCase(); } catch (_) {}
    if (!hostPush || !/^https:\/\//i.test(endpoint) || !keys.p256dh || !keys.auth ||
        !(hostPush === 'fcm.googleapis.com' || hostPush === 'web.push.apple.com' ||
          hostPush === 'updates.push.services.mozilla.com' || hostPush.endsWith('.push.services.mozilla.com')))
      return erro('Inscrição Push inválida.');
    const aceitos = ['mensagens','pedidos','promocoes','reengajamento'];
    const eventos = aceitos; // Todos os perfis inscritos recebem pedidos, mensagens e promoções sem exigir atualização manual.
    await env.DB.prepare(
      `INSERT INTO push_subscriptions (usuario_id, papel, endpoint, p256dh, auth, eventos_json)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET usuario_id=excluded.usuario_id, papel=excluded.papel,
         p256dh=excluded.p256dh, auth=excluded.auth, eventos_json=excluded.eventos_json, atualizado_em=datetime('now')`
    ).bind(u ? u.id : null, papelSolicitado, endpoint, texto(keys.p256dh, 200), texto(keys.auth, 100), JSON.stringify(eventos)).run();
    return json({ ok: true }, 201);
  }
  if (p === '/api/push/remover' && m === 'POST') {
    const c = await lerCorpo(req), token = await lerToken(req, env);
    const u = token && await env.DB.prepare('SELECT id FROM usuarios WHERE id = ? AND ativo = 1').bind(token.uid).first();
    const endpoint = texto(c.endpoint, 2000);
    if (!endpoint) return erro('Inscrição inválida.');
    if (u) await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND usuario_id = ?').bind(endpoint, u.id).run();
    else await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ? AND papel = 'cliente' AND usuario_id IS NULL").bind(endpoint).run();
    return ok();
  }
  if (p === '/api/push/carrinho' && m === 'POST') {
    const u = await exigir(req, env, 'cliente');
    if (!u) return erro('Entre na sua conta para ativar o lembrete de carrinho.', 401);
    const c = await lerCorpo(req), itens = Math.max(0, Math.min(99, inteiro(c.itens)));
    if (!itens) {
      await env.DB.prepare('DELETE FROM push_carrinhos WHERE usuario_id = ?').bind(u.id).run();
      return ok({ acompanhado: false });
    }
    const sub = await env.DB.prepare("SELECT eventos_json FROM push_subscriptions WHERE usuario_id = ? AND papel = 'cliente' LIMIT 1").bind(u.id).first();
    let eventos = [];
    try { eventos = JSON.parse((sub && sub.eventos_json) || '[]'); } catch (_) {}
    if (!eventos.includes('reengajamento')) {
      await env.DB.prepare('DELETE FROM push_carrinhos WHERE usuario_id = ?').bind(u.id).run();
      return ok({ acompanhado: false });
    }
    const loja = await env.DB.prepare("SELECT id FROM lojas WHERE id = ? AND ativa = 1 AND tipo = 'pedido'").bind(inteiro(c.loja_id)).first();
    if (!loja) return erro('Loja inválida para acompanhar o carrinho.');
    await env.DB.prepare(
      `INSERT INTO push_carrinhos (usuario_id, loja_id, itens, atualizado_em, notificado_em)
       VALUES (?, ?, ?, datetime('now'), NULL)
       ON CONFLICT(usuario_id) DO UPDATE SET loja_id=excluded.loja_id, itens=excluded.itens,
         atualizado_em=datetime('now'), notificado_em=NULL`
    ).bind(u.id, loja.id, itens).run();
    return ok({ acompanhado: true });
  }
  if (p === '/api/push/teste' && m === 'POST') {
    const tk = await lerToken(req, env);
    const u = tk && await env.DB.prepare('SELECT * FROM usuarios WHERE id = ? AND ativo = 1').bind(tk.uid).first();
    if (!u) return erro('Sessão expirada. Saia, entre de novo e tente outra vez.', 401);
    const tela = u.papel === 'comerciante' ? 'loja.html' : u.papel === 'entregador' ? 'entregador.html' : u.papel === 'gestor' ? 'gestor.html' : 'index.html';
    const inscrita = await env.DB.prepare('SELECT id FROM push_subscriptions WHERE usuario_id=? AND papel=? LIMIT 1').bind(u.id, u.papel).first();
    if (!inscrita) return erro('Este dispositivo ainda não está inscrito para Push. Ative as notificações e tente novamente.', 409);
    const resultado = await notificarPush(env, u.papel, 'mensagens', { title: 'Trem de Tudo', body: 'Teste: as notificações estão funcionando neste dispositivo.', url: tela, tag: 'teste-push-' + Date.now() }, [u.id]);
    if (!resultado.tentadas) return erro('Este dispositivo ainda não está inscrito para Push. Ative as notificações e tente novamente.', 409);
    return ok({ resultado });
  }
  if (p === '/api/perfil/endereco' && m === 'POST') {
    const u = await exigir(req, env, 'cliente');
    if (!u) return erro('Entre na sua conta para salvar o endereço.', 401);
    const c = await lerCorpo(req);
    if (c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email).trim())) return erro('E-mail inválido.');
    if (c.cep !== undefined && c.rua !== undefined) {
      if (soDigitos(c.cep).length !== 8) return erro('CEP inválido (8 números).');
      if (!texto(c.rua, 120)) return erro('Informe a rua.');
      if (!texto(c.numero, 10)) return erro('Informe o número (ou S/N).');
    }
    await salvarPerfilCliente(env, u.id, c);
    const novo = await env.DB.prepare('SELECT * FROM usuarios WHERE id=?').bind(u.id).first();
    return ok({ usuario: await perfil(env, novo) });
  }
  if (p === '/api/perfil/avatar' && m === 'POST') {
    const u=await exigir(req,env,'cliente');if(!u)return erro('Entre na sua conta para editar o perfil.',401);
    const tipo=String(req.headers.get('Content-Type')||'');
    if(tipo.startsWith('image/')){
      const out=await guardarFoto(req,env,u.id);if(out.status>=300)return out;const d=await out.json();await env.DB.prepare('UPDATE usuarios SET foto=?,emoji_perfil=NULL WHERE id=?').bind(d.url,u.id).run();const novo=await env.DB.prepare('SELECT * FROM usuarios WHERE id=?').bind(u.id).first();return ok({usuario:await perfil(env,novo),foto:d.url});
    }
    const c=await lerCorpo(req), emoji=texto(c.emoji_perfil,12);
    if(!['😀','😎','🥰','😁','🤩','🙂','👨','👩','🧑','👴','👵','🐶','🐱','🦁','🐼','🦊','🌟','⚽','🎸','🍔','🚲'].includes(emoji))return erro('Escolha um emoji da lista.');
    await env.DB.prepare('UPDATE usuarios SET emoji_perfil=?,foto=NULL WHERE id=?').bind(emoji,u.id).run();const novo=await env.DB.prepare('SELECT * FROM usuarios WHERE id=?').bind(u.id).first();return ok({usuario:await perfil(env,novo)});
  }
  if (m === 'GET' && p === '/api/planos') {
    const pr = await precosMapa(env);
    return ok({ pacotes: Object.entries(PACOTES).map(([id, k]) => ({
      id, nome: k.nome, tipo: k.tipo, valor_centavos: pr[id] || 0,
      servicos: k.servicos === undefined ? null : (k.servicos === Infinity ? 'ilimitado' : k.servicos),
      produtos: k.produtos === undefined ? null : (k.produtos === Infinity ? 'ilimitado' : k.produtos),
      entregadores: k.entregadores === undefined ? null : (k.entregadores === Infinity ? 'ilimitado' : k.entregadores),
      destaque: k.destaque })) });
  }

  if (m === 'GET' && p === '/api/inicio') {
    const bairro = inteiro(url.searchParams.get('bairro_id'));
    const sqlBanners = `SELECT b.id, b.tipo, b.titulo, b.texto, b.imagem, b.loja_id, b.valor_pago_centavos, l.nome AS loja_nome
         FROM banners b LEFT JOIN lojas l ON l.id = b.loja_id
        WHERE b.ativo = 1 AND b.inicio <= datetime('now') AND (b.fim IS NULL OR b.fim > datetime('now'))
          AND (b.fim IS NULL OR b.fim >= date('now'))
          ${bairro ? 'AND (b.bairro_id IS NULL OR b.bairro_id = ?)' : ''} ORDER BY b.id DESC LIMIT 20`;
    const banners = await (bairro ? env.DB.prepare(sqlBanners).bind(bairro) : env.DB.prepare(sqlBanners)).all();
    const aviso = await env.DB.prepare(
      `SELECT id, titulo, texto, imagem FROM avisos WHERE ativo = 1 AND destino IN ('clientes','todos')
         AND (expira_em IS NULL OR expira_em > datetime('now')) ORDER BY id DESC LIMIT 1`
    ).first();
    return ok({ banners: banners.results, aviso: aviso || null });
  }

  if (m === 'GET' && p === '/api/notificacoes') {
    const u=await exigir(req,env,'cliente');if(!u)return erro('Entre na sua conta para ver as mensagens.',401);
    const r=await env.DB.prepare('SELECT id,tipo,titulo,texto,link,lida,criado_em FROM notificacoes WHERE usuario_id=? ORDER BY id DESC LIMIT 7').bind(u.id).all();
    await env.DB.prepare('UPDATE notificacoes SET lida=1 WHERE usuario_id=? AND lida=0').bind(u.id).run();
    const av=await env.DB.prepare(`SELECT id,titulo,texto,imagem,criado_em FROM avisos WHERE ativo=1 AND destino IN ('clientes','todos') AND (expira_em IS NULL OR expira_em>datetime('now')) ORDER BY id DESC LIMIT 7`).all();
    const avisos=(av.results||[]).map(a=>({id:1000000000+a.id,tipo:'aviso',titulo:a.titulo||'Aviso do Trem de Tudo',texto:a.texto,imagem:a.imagem,link:null,lida:0,criado_em:a.criado_em,_aviso:1}));
    return ok({notificacoes:r.results.concat(avisos)});
  }
  if (m === 'GET' && p === '/api/cupons') {
    const bairroId = inteiro(url.searchParams.get('bairro_id'));
    const r = await env.DB.prepare(`SELECT c.id,c.codigo,c.titulo,c.descricao,c.tipo,c.valor,c.desconto_max_centavos,c.pedido_minimo_centavos,c.inicio,c.fim,c.loja_id,c.bairro_id,c.limite_total,c.usados,l.nome AS loja_nome,b.nome AS bairro_nome FROM cupons c LEFT JOIN lojas l ON l.id=c.loja_id LEFT JOIN bairros b ON b.id=c.bairro_id WHERE c.ativo=1 AND (c.limite_total=0 OR c.usados<c.limite_total) AND (c.inicio IS NULL OR c.inicio<=datetime('now')) AND (c.fim IS NULL OR c.fim>=datetime('now')) AND (c.loja_id IS NOT NULL OR c.bairro_id IS NULL OR ?=0 OR c.bairro_id=?) AND (l.id IS NULL OR (l.ativa=1 AND ${SQL_VISIVEL})) ORDER BY c.loja_id IS NULL, c.id DESC LIMIT 100`).bind(bairroId,bairroId).all();
    return ok({cupons:r.results});
  }

  if (m === 'GET' && p === '/api/lojas') {
    const bairro = inteiro(url.searchParams.get('bairro_id'));
    const sql = `SELECT l.*, b.nome AS bairro FROM lojas l JOIN bairros b ON b.id = l.bairro_id
                  WHERE l.ativa = 1 AND ${SQL_VISIVEL} ${bairro ? 'AND l.bairro_id = ?' : ''}
                  ORDER BY l.aberta DESC, (l.pacote = 'vip') DESC, (l.pacote IN ('vip','destaque_serv') AND l.assinatura_ate > datetime('now')) DESC, l.nome`;
    const r = await (bairro ? env.DB.prepare(sql).bind(bairro) : env.DB.prepare(sql)).all();
    const ids = r.results.map((l) => l.id);
    const avaliacoes = new Map();
    if (ids.length) {
      const av = await env.DB.prepare(`SELECT a.loja_id, a.nota, a.comentario, a.resposta_loja, a.criado_em, u.nome AS cliente_nome FROM pedido_avaliacoes a JOIN usuarios u ON u.id=a.cliente_id WHERE a.loja_id IN (${ids.map(() => '?').join(',')}) ORDER BY a.id DESC LIMIT 250`).bind(...ids).all();
      for (const a of av.results || []) { if (!avaliacoes.has(a.loja_id)) avaliacoes.set(a.loja_id, []); avaliacoes.get(a.loja_id).push(a); }
    }
    return ok({ lojas: r.results.map((l) => Object.assign(resumoV4(l), { avaliacoes_comentadas: avaliacoes.get(l.id) || [] })) });
  }

  if (m === 'GET' && /^\/api\/lojas\/\d+$/.test(p)) {
    const id = inteiro(p.split('/').pop());
    const l = await env.DB.prepare(`SELECT l.*, b.nome AS bairro FROM lojas l JOIN bairros b ON b.id=l.bairro_id WHERE l.id=? AND l.ativa=1 AND ${SQL_VISIVEL}`).bind(id).first();
    if (!l) return erro('Loja não encontrada.',404);
    const [produtos,servicos,horarios] = await Promise.all([
      env.DB.prepare('SELECT p.id,p.nome,p.descricao,p.preco_centavos,p.unidade,p.foto,p.ativo,c.controla_estoque,c.estoque,c.variacoes_json,c.adicionais_json FROM produtos p LEFT JOIN produto_config c ON c.produto_id=p.id WHERE p.loja_id=? AND p.ativo=1 ORDER BY p.id').bind(id).all(),
      env.DB.prepare('SELECT id,nome,preco_centavos,duracao_min FROM servicos WHERE loja_id=? AND ativo=1 ORDER BY id').bind(id).all(),
      env.DB.prepare('SELECT horario FROM horarios WHERE loja_id=? ORDER BY horario').bind(id).all()
    ]);
    const av=await env.DB.prepare('SELECT a.nota,a.comentario,a.resposta_loja,a.criado_em,u.nome AS cliente_nome FROM pedido_avaliacoes a JOIN usuarios u ON u.id=a.cliente_id WHERE a.loja_id=? ORDER BY a.id DESC LIMIT 50').bind(id).all();
    return ok({loja:resumoV4(l),produtos:produtos.results,servicos:servicos.results,horarios:horarios.results.map((h)=>h.horario),avaliacoes:av.results});
  }

  /* ================= CLIENTE ================= */
  if (p === '/api/pedidos/avaliar' || p === '/api/pedidos/ocorrencia') {
    const u = await exigir(req, env, 'cliente');
    if (!u) return erro('Acesso negado.', 401);
    if (m !== 'POST') return erro('Método não permitido.', 405);
    const c = await lerCorpo(req), pedidoId = inteiro(c.pedido_id);
    const pedido = await env.DB.prepare('SELECT id,loja_id,status FROM pedidos WHERE id=? AND cliente_id=?').bind(pedidoId,u.id).first();
    if (!pedido) return erro('Pedido não encontrado.',404);
    if (p.endsWith('/avaliar')) {
      if (pedido.status !== 'Concluído') return erro('Você poderá avaliar depois que o pedido for concluído.',409);
      const nota = inteiro(c.nota);
      if (nota < 1 || nota > 5) return erro('Escolha uma nota de 1 a 5.');
      await env.DB.prepare('INSERT INTO pedido_avaliacoes (pedido_id,cliente_id,loja_id,nota,comentario) VALUES (?,?,?,?,?) ON CONFLICT(pedido_id) DO UPDATE SET nota=excluded.nota,comentario=excluded.comentario')
        .bind(pedidoId,u.id,pedido.loja_id,nota,texto(c.comentario,500)).run();
      return ok({salvo:true});
    }
    const descricao = texto(c.descricao,800), categoria = texto(c.categoria,40) || 'outro';
    if (!descricao) return erro('Descreva o que aconteceu.');
    const r = await env.DB.prepare('INSERT INTO pedido_ocorrencias (pedido_id,usuario_id,papel,categoria,descricao) VALUES (?,?,?,?,?)')
      .bind(pedidoId,u.id,'cliente',categoria,descricao).run();
    const gestores = await env.DB.prepare("SELECT id FROM usuarios WHERE papel='gestor' AND ativo=1").all();
    emSegundoPlano(ctx,()=>notificarPush(env,'gestor','mensagens',{title:'Problema em pedido',body:'O cliente relatou um problema no pedido #'+pedidoId+'.',url:'gestor.html',tag:'ocorrencia-'+r.meta.last_row_id},(gestores.results||[]).map(x=>x.id)));
    return json({ok:true,ocorrencia_id:r.meta.last_row_id},201);
  }

  if (p === '/api/cupons/validar' && m === 'POST') {
    const u=await exigir(req,env,'cliente'); if(!u)return erro('Entre na sua conta para usar cupom.',401);
    const c=await lerCorpo(req),codigo=texto(c.codigo,32).toUpperCase(),lojaId=inteiro(c.loja_id),subtotal=centavos(c.subtotal_centavos);
    const cp=await env.DB.prepare("SELECT c.*,l.nome AS loja_nome,b.nome AS bairro_nome FROM cupons c LEFT JOIN lojas l ON l.id=c.loja_id LEFT JOIN bairros b ON b.id=c.bairro_id WHERE c.codigo=? AND c.ativo=1 AND (c.inicio IS NULL OR c.inicio<=datetime('now')) AND (c.fim IS NULL OR c.fim>=datetime('now')) AND (c.loja_id IS NULL OR c.loja_id=?)").bind(codigo,lojaId).first();
    if(!cp){const opcoes=await env.DB.prepare("SELECT l.nome AS loja_nome,b.nome AS bairro_nome FROM cupons c LEFT JOIN lojas l ON l.id=c.loja_id LEFT JOIN bairros b ON b.id=l.bairro_id WHERE c.codigo=? AND c.ativo=1 AND (c.fim IS NULL OR c.fim>=datetime('now'))").bind(codigo).all();return erro(opcoes.results&&opcoes.results.length?'Este cupom vale em: '+opcoes.results.map(function(x){return x.loja_nome+(x.bairro_nome?' ('+x.bairro_nome+')':'')}).join(', '):'Cupom inválido, expirado ou indisponível.');}
    if(cp.bairro_id&&!cp.loja_id&&Number(cp.bairro_id)!==Number(u.bairro_id))return erro('Este cupom não está disponível para o seu bairro.');
    const usos=await env.DB.prepare('SELECT COUNT(*) AS n FROM cupom_pedidos WHERE cupom_id=? AND usuario_id=?').bind(cp.id,u.id).first();
    if(usos.n>=cp.limite_por_cliente)return erro('Você já atingiu o limite de uso deste cupom.');
    if(cp.limite_total>0&&cp.usados>=cp.limite_total)return erro('O limite de usos deste cupom foi atingido.');
    if(subtotal<cp.pedido_minimo_centavos)return erro('Pedido mínimo para este cupom: '+reais(cp.pedido_minimo_centavos)+'.');
    if(cp.publico==='novos'){const ant=await env.DB.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE cliente_id=? AND status<>'Cancelado'").bind(u.id).first();if(ant.n)return erro('Este cupom é exclusivo para a primeira compra.');}
    let desconto=cp.tipo==='percentual'?Math.floor(subtotal*cp.valor/100):cp.valor;
    if(cp.desconto_max_centavos>0)desconto=Math.min(desconto,cp.desconto_max_centavos);
    return ok({codigo:cp.codigo,titulo:cp.titulo,desconto_centavos:Math.max(0,Math.min(subtotal,desconto))});
  }

  if ((p === '/api/pedidos' || p === '/api/pedidos/cancelar' || p === '/api/pedidos/editar') && (m === 'POST' || m === 'GET')) {
    const u = await exigir(req, env, 'cliente');
    if (!u) return erro('Acesso negado.', 401);

    if (m === 'GET' && p === '/api/pedidos') {
      const colunas = await pedidoColunas(env);
      const det = ['referencia','cor_casa'].filter((k) => colunas.has(k)).map((k) => `p.${k}`).join(', ');
      const r = await env.DB.prepare(
        `SELECT p.id, p.loja_id, p.status, p.entrega, p.endereco, ${det ? det + ',' : ''} p.pagamento, p.pagamento_status, p.troco_para_centavos,
                p.subtotal_centavos, p.taxa_centavos, p.total_centavos, p.codigo_entrega, p.criado_em,
                l.nome AS loja_nome, l.logo AS loja_logo, l.chave_pix, l.link_pagamento
           FROM pedidos p JOIN lojas l ON l.id = p.loja_id WHERE p.cliente_id = ? ORDER BY p.id DESC LIMIT 40`
      ).bind(u.id).all();
      if (!colunas.has('referencia')) r.results.forEach((x) => { x.referencia = ''; });
      if (!colunas.has('cor_casa')) r.results.forEach((x) => { x.cor_casa = ''; });

      const itens = await itensDe(env, r.results.map((x) => x.id));
      return ok({ pedidos: r.results.map((x) => Object.assign({}, x, { itens: itens.get(x.id) || [] })) });
    }

    if (m === 'POST' && (p === '/api/pedidos/cancelar' || p === '/api/pedidos/editar')) {
      const c = await lerCorpo(req), id = inteiro(c.pedido_id);
      const pedido = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ? AND cliente_id = ?').bind(id, u.id).first();
      if (!pedido) return erro('Pedido não encontrado.', 404);
      if (p.endsWith('/cancelar')) {
        if (!['Novo Pedido','Em Preparo'].includes(pedido.status) || pedido.entregador_id)
          return erro('O pedido já foi separado ou saiu para entrega. Fale com a loja para solicitar ajuda.', 409);
        const colunas = await pedidoColunas(env);
        const sets = ["status = 'Cancelado'"];
        if (colunas.has('atualizado_em')) sets.push("atualizado_em = datetime('now')");
        const r = await env.DB.prepare(`UPDATE pedidos SET ${sets.join(', ')} WHERE id = ? AND cliente_id = ? AND status IN ('Novo Pedido','Em Preparo') AND entregador_id IS NULL`).bind(id,u.id).run();
        if (!r.meta.changes) return erro('O status mudou; atualize seus pedidos e tente novamente.',409);
        emSegundoPlano(ctx, () => notificarCancelamentoPedido(env,id,'cliente'));
        return ok({pedido_id:id,status:'Cancelado'});
      }
      if (!['Novo Pedido','Em Preparo'].includes(pedido.status) || pedido.entregador_id)
        return erro('O pedido já foi separado ou saiu para entrega. Fale com a loja para solicitar ajuda.', 409);
      const endereco = pedido.entrega === 'retirada' ? 'Retirada na loja' : texto(c.endereco || '',180);
      if (pedido.entrega === 'entrega' && !endereco) return erro('Informe o endereço de entrega.');
      const colunas = await pedidoColunas(env), sets = ['endereco = ?'], binds = [endereco];
      if (colunas.has('referencia')) { sets.push('referencia = ?'); binds.push(texto(c.referencia || '',160)); }
      if (colunas.has('cor_casa')) { sets.push('cor_casa = ?'); binds.push(texto(c.cor_casa || '',80)); }
      binds.push(id,u.id);
      const r = await env.DB.prepare(`UPDATE pedidos SET ${sets.join(', ')} WHERE id = ? AND cliente_id = ? AND status IN ('Novo Pedido','Em Preparo') AND entregador_id IS NULL`).bind(...binds).run();
      return r.meta.changes ? ok({pedido_id:id,endereco}) : erro('O status mudou; atualize seus pedidos e tente novamente.',409);
    }

    if (m !== 'POST' || p !== '/api/pedidos') return erro('Método não permitido.', 405);
    const c = await lerCorpo(req);
    const loja = await env.DB.prepare('SELECT * FROM lojas WHERE id = ? AND ativa = 1').bind(inteiro(c.loja_id)).first();
    if (!loja) return erro('Loja não encontrada.');
    if (assinatura(loja).bloqueada) return erro('Esta loja não está recebendo pedidos agora.');
    if (!PAGAMENTOS.includes(c.pagamento)) return erro('Escolha Pix, cartão ou dinheiro.');
    if (c.pagamento === 'Pix' && !loja.chave_pix) return erro('Esta loja ainda não cadastrou o Pix.');
    if (c.pagamento === 'Cartao' && !/^https:\/\//i.test(loja.link_pagamento || '')) return erro('Esta loja ainda não tem link de pagamento.');
    let total = 0;
    if (c.pagamento === 'Dinheiro') {
      if (!loja.aceita_dinheiro) return erro('Esta loja não aceita dinheiro.');
      if (c.entrega === 'retirada') return erro('Dinheiro só vale para entrega.');
      const ids = [...new Set((c.itens || []).map((i) => inteiro(i.produto_id)).filter(Boolean))];
      if (ids.length) {
        const q = await env.DB.prepare(`SELECT id, preco_centavos FROM produtos WHERE loja_id = ? AND id IN (${ids.map(() => '?').join(',')})`).bind(loja.id, ...ids).all();
        const pr = new Map(q.results.map((x) => [x.id, x.preco_centavos]));
        total = (c.itens || []).reduce((a, i) => a + (pr.get(inteiro(i.produto_id)) || 0) * Math.max(1, Math.min(99, inteiro(i.qty, 1))), 0) + (loja.taxa_entrega_centavos || 0);
      }
      if (loja.dinheiro_max_centavos > 0 && total > loja.dinheiro_max_centavos)
        return erro('Dinheiro só até ' + reais(loja.dinheiro_max_centavos) + ' nesta loja. Use Pix ou cartão.');
    }
    const r = await criarPedidoDoCliente(env, u, c);
    if (r.status >= 300) return r;
    const d = await r.clone().json();
    if (!d.agrupado) {
      const troco = c.pagamento === 'Dinheiro' && centavos(c.troco_para_centavos) >= total ? centavos(c.troco_para_centavos) : 0;
      await env.DB.prepare('UPDATE pedidos SET pagamento_status = ?, troco_para_centavos = ?, taxa_entregador_centavos = taxa_centavos WHERE id = ?')
        .bind(c.pagamento === 'Dinheiro' ? 'dinheiro_na_entrega' : 'informado', troco, d.pedido_id).run();
      emSegundoPlano(ctx, () => Promise.all([
        notificarPush(env, 'comerciante', 'pedidos', { title: 'Novo pedido', body: `Pedido #${d.pedido_id} recebido na loja ${loja.nome}.`, url: 'loja.html', tag: 'pedido-' + d.pedido_id }, [loja.dono_id]),
        notificarPush(env, 'cliente', 'pedidos', { title: 'Pedido enviado', body: `A loja ${loja.nome} recebeu seu pedido #${d.pedido_id}.`, url: 'index.html', tag: 'pedido-' + d.pedido_id }, [u.id]),
      ]));
    }
    await env.DB.prepare('DELETE FROM push_carrinhos WHERE usuario_id = ?').bind(u.id).run();
    return ok(Object.assign(d, { pagamento_status: c.pagamento === 'Dinheiro' ? 'dinheiro_na_entrega' : 'informado', aviso_pagamento: c.pagamento === 'Dinheiro' ? '' : 'A loja confirma o pagamento em até 5 minutos.' }));
  }

  /* gestor também envia fotos (logo de loja, banners) */
  if (m === 'POST' && p === '/api/fotos') {
    const g0 = await lerToken(req, env);
    if (g0 && g0.papel === 'gestor' && (await exigir(req, env, 'gestor')))
      return guardarFoto(req, env, inteiro(url.searchParams.get('loja_id')));
  }

  /* ================= LOJISTA ================= */
  if (p.startsWith('/api/comerciante/') || p === '/api/fotos') {
    // rotas liberadas mesmo bloqueada: assinatura, mensagens, avisos
    if (p === '/api/comerciante/cupons' && m === 'GET') {
      const a = await lojaAuth(req, env, true); if (a.r) return a.r;
      const r = await env.DB.prepare('SELECT id,codigo,titulo,descricao,tipo,valor,desconto_max_centavos,pedido_minimo_centavos,inicio,fim,ativo,usados,limite_total FROM cupons WHERE loja_id=? ORDER BY id DESC LIMIT 50').bind(a.loja.id).all();
      return ok({cupons:r.results});
    }
    if (p === '/api/comerciante/avaliacoes' && m === 'GET') {
      const a=await lojaAuth(req,env,true);if(a.r)return a.r;
      const r=await env.DB.prepare('SELECT id,pedido_id,nota,comentario,resposta_loja,criado_em FROM pedido_avaliacoes WHERE loja_id=? ORDER BY id DESC LIMIT 100').bind(a.loja.id).all();return ok({avaliacoes:r.results});
    }
    if (p === '/api/comerciante/avaliacoes/responder' && m === 'POST') {
      const a=await lojaAuth(req,env);if(a.r)return a.r;
      const c=await lerCorpo(req), id=inteiro(c.avaliacao_id), resposta=texto(c.resposta,500);if(!id||!resposta)return erro('Escreva uma resposta.');
      const r=await env.DB.prepare('UPDATE pedido_avaliacoes SET resposta_loja=?,respondido_em=datetime(\'now\') WHERE id=? AND loja_id=?').bind(resposta,id,a.loja.id).run();return r.meta.changes?ok():erro('Avaliação não encontrada.',404);
    }
    if (p === '/api/comerciante/cupons' && m === 'POST') {
      const a = await lojaAuth(req, env); if (a.r) return a.r;
      const c=await lerCorpo(req), codigo=texto(c.codigo,32).toUpperCase().replace(/[^A-Z0-9_-]/g,'');
      const tipo=c.tipo==='percentual'?'percentual':'valor', valor=tipo==='percentual'?inteiro(c.valor):centavos(c.valor);
      if(!codigo||!valor||(tipo==='percentual'&&valor>100))return erro('Informe um código e um desconto válido.');
      const inicio=diaSql(c.inicio,false)||new Date().toISOString().replace('T',' ').slice(0,19), fim=diaSql(c.fim,true), limite=Math.max(1,inteiro(c.limite_total,1));
      if(fim&&fim<inicio.slice(0,10))return erro('A validade final deve ser posterior ao início.');
      const r=await env.DB.prepare(`INSERT INTO cupons(codigo,titulo,descricao,tipo,valor,pedido_minimo_centavos,loja_id,bairro_id,publico,inicio,fim,limite_por_cliente,limite_total) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(codigo,texto(c.titulo,80)||codigo,texto(c.descricao,240),tipo,valor,centavos(c.pedido_minimo_centavos),a.loja.id,a.loja.bairro_id,'todos',inicio,fim,1,limite).run();
      return json({ok:true,cupom_id:r.meta.last_row_id},201);
    }
    if (p === '/api/comerciante/cupons/editar' && m === 'POST') {
      const a = await lojaAuth(req, env); if (a.r) return a.r;
      const c = await lerCorpo(req), id = inteiro(c.cupom_id);
      const cp = await env.DB.prepare('SELECT * FROM cupons WHERE id=? AND loja_id=?').bind(id, a.loja.id).first();
      if (!cp) return erro('Cupom não encontrado.', 404);
      const tipo = c.tipo === 'percentual' ? 'percentual' : c.tipo === 'valor' ? 'valor' : cp.tipo;
      const valor = c.valor === undefined ? cp.valor : (tipo === 'percentual' ? inteiro(c.valor) : centavos(c.valor));
      if (!valor || (tipo === 'percentual' && valor > 100)) return erro('Informe um desconto válido.');
      const inicio = c.inicio === undefined ? cp.inicio : (diaSql(c.inicio, false) || cp.inicio);
      const fim = c.fim === undefined ? cp.fim : diaSql(c.fim, true);
      if (fim && inicio && fim.slice(0, 10) < inicio.slice(0, 10)) return erro('A validade final deve ser posterior ao início.');
      const limite = c.limite_total === undefined ? cp.limite_total : Math.max(0, inteiro(c.limite_total));
      if (limite > 0 && limite < (cp.usados || 0)) return erro('O limite não pode ser menor que os usos já feitos (' + cp.usados + ').');
      await env.DB.prepare('UPDATE cupons SET titulo=?,descricao=?,tipo=?,valor=?,pedido_minimo_centavos=?,inicio=?,fim=?,limite_total=?,ativo=? WHERE id=? AND loja_id=?')
        .bind(texto(c.titulo, 80) || cp.codigo, c.descricao === undefined ? cp.descricao : texto(c.descricao, 240), tipo, valor,
          c.pedido_minimo_centavos === undefined ? cp.pedido_minimo_centavos : centavos(c.pedido_minimo_centavos), inicio, fim, limite,
          c.ativo === undefined ? cp.ativo : (c.ativo ? 1 : 0), id, a.loja.id).run();
      return ok();
    }
    if (p === '/api/comerciante/assinatura' && m === 'GET') {
      const a = await lojaAuth(req, env, true); if (a.r) return a.r;
      const pr = await precosMapa(env);
      const disp = Object.entries(PACOTES).filter(([, k]) => k.tipo === a.loja.tipo)
        .map(([id, k]) => ({ id, nome: k.nome, valor_centavos: pr[id] || 0 }));
      const lim = limites(a.loja, a.ass);
      const [np, ns, ne] = await Promise.all([
        env.DB.prepare('SELECT COUNT(*) AS n FROM produtos WHERE loja_id = ? AND ativo = 1').bind(a.loja.id).first(),
        env.DB.prepare('SELECT COUNT(*) AS n FROM servicos WHERE loja_id = ?').bind(a.loja.id).first(),
        env.DB.prepare('SELECT COUNT(*) AS n FROM entregadores WHERE loja_id = ?').bind(a.loja.id).first(),
      ]);
      const fim = (v) => (v === Infinity ? null : v);
      return ok({ assinatura: a.ass, pacotes: disp,
        limites: { produtos: fim(lim.produtos), servicos: fim(lim.servicos), entregadores: fim(lim.entregadores) },
        uso: { produtos: np.n, servicos: ns.n, entregadores: ne.n } });
    }
    if (p === '/api/comerciante/assinatura/solicitar' && m === 'POST') {
      const a = await lojaAuth(req, env, true); if (a.r) return a.r;
      const c = await lerCorpo(req);
      const k = PACOTES[c.pacote];
      if (!k || k.tipo !== a.loja.tipo) return erro('Pacote inválido para o seu tipo de loja.');
      await env.DB.prepare('INSERT INTO mensagens (loja_id, de, texto) VALUES (?, ?, ?)')
        .bind(a.loja.id, 'loja', 'Quero contratar o pacote ' + k.nome + '. Como faço o pagamento?').run();
      return ok();
    }
    if (p === '/api/comerciante/mensagens') {
      const a = await lojaAuth(req, env, true); if (a.r) return a.r;
      if (m === 'GET') {
        const r = await env.DB.prepare("SELECT id, de, texto, lida, criado_em FROM mensagens WHERE loja_id = ? AND de <> 'sistema' ORDER BY id DESC LIMIT 60").bind(a.loja.id).all();
        await env.DB.prepare("UPDATE mensagens SET lida = 1 WHERE loja_id = ? AND de = 'gestor' AND lida = 0").bind(a.loja.id).run();
        const nl = r.results.filter((x) => x.de === 'gestor' && !x.lida).length;
        return ok({ mensagens: r.results.reverse(), nao_lidas: nl });
      }
      if (m === 'POST') {
        const t = texto((await lerCorpo(req)).texto, 500);
        if (!t) return erro('Escreva a mensagem.');
        await env.DB.prepare('INSERT INTO mensagens (loja_id, de, texto) VALUES (?, ?, ?)').bind(a.loja.id, 'loja', t).run();
        const gestores = await env.DB.prepare("SELECT id FROM usuarios WHERE papel = 'gestor' AND ativo = 1").all();
        emSegundoPlano(ctx, () => notificarPush(env, 'gestor', 'mensagens', { title: 'Mensagem de uma loja', body: a.loja.nome + ': ' + t, url: 'gestor.html', tag: 'mensagem-loja-' + a.loja.id }, (gestores.results || []).map((x) => x.id)));
        return json({ ok: true }, 201);
      }
    }
    if (p === '/api/comerciante/avisos' && m === 'GET') {
      const a = await lojaAuth(req, env, true); if (a.r) return a.r;
      const r = await env.DB.prepare(
        `SELECT id, titulo, texto, imagem, criado_em FROM avisos WHERE ativo = 1 AND (expira_em IS NULL OR expira_em > datetime('now'))
           AND (destino IN ('lojas','todos') OR (destino = 'loja' AND loja_id = ?)) ORDER BY id DESC LIMIT 20`
      ).bind(a.loja.id).all();
      const nao = await env.DB.prepare("SELECT COUNT(*) AS n FROM mensagens WHERE loja_id = ? AND de = 'gestor' AND lida = 0").bind(a.loja.id).first();
      return ok({ avisos: r.results, mensagens_nao_lidas: nao.n });
    }

    if (m === 'GET' && p === '/api/comerciante/loja') return null;
    // Pedidos ativos e acerto de repasse precisam continuar acessíveis para concluir o trabalho da loja.
    // A loja precisa consultar pedidos (inclusive históricos) mesmo com a assinatura
    // vencida; pagamentos/status liberados mantêm o fluxo de pedidos já recebidos.
    const a = await lojaAuth(req, env,
      p === '/api/comerciante/repasses/pagar' ||
      p === '/api/comerciante/pedidos' ||
      p.startsWith('/api/comerciante/pedidos/'));
    if (a.r) return a.r;
    const { loja } = a;

    if(p==='/api/comerciante/respostas-rapidas'){
      if(m==='GET'){const r=await env.DB.prepare("SELECT id,titulo,texto FROM respostas_rapidas WHERE usuario_id=? AND papel='comerciante' AND ativo=1 ORDER BY id DESC LIMIT 40").bind(loja.dono_id).all();return ok({respostas:r.results});}
      if(m==='POST'){const c=await lerCorpo(req),titulo=texto(c.titulo,60),t=texto(c.texto,500);if(!titulo||!t)return erro('Informe um título e o texto da resposta.');await env.DB.prepare("INSERT INTO respostas_rapidas (usuario_id,papel,loja_id,titulo,texto) VALUES (?,'comerciante',?,?,?)").bind(loja.dono_id,loja.id,titulo,t).run();return json({ok:true},201);}
    }

    /* Rota de cancelamento do lojista. */
    if (m === 'POST' && p === '/api/comerciante/pedidos/cancelar') {
      let dados;
      try {
        dados = await req.clone().json();
      } catch (_) {
        dados = {};
      }
      const id = inteiro((dados && dados.pedido_id) || url.searchParams.get('pedido_id'));
      if (!id) return erro('Pedido inválido. Atualize a lista e tente novamente.', 400);

      let pedido = null;
      try {
        pedido = await env.DB.prepare(
          'SELECT id, status, entregador_id FROM pedidos WHERE id = ? AND loja_id = ?'
        ).bind(id, loja.id).first();
      } catch (e) {
        console.error('[cancelar pedido][select]', e);
        return erro('Falha ao ler o pedido: ' + String((e && e.message) || e).slice(0, 200), 500);
      }
      if (!pedido) return erro('Pedido não encontrado nesta loja.', 404);
      if (pedido.status === 'Concluído' || pedido.status === 'Cancelado')
        return erro('Este pedido não pode mais ser cancelado.', 409);
      if (pedido.entregador_id)
        return erro('Esta corrida já foi aceita pelo entregador. Peça ao gestor para liberá-la antes de cancelar.', 409);

      // Atualização em duas tentativas: a primeira respeita as colunas opcionais
      // e as travas; a segunda é mínima, para não falhar por detalhe de schema.
      let erroUpdate = '';
      try {
        const colunas = await pedidoColunas(env);
        const atualizado = colunas.has('atualizado_em') ? ", atualizado_em = datetime('now')" : '';
        const r1 = await env.DB.prepare(
          `UPDATE pedidos SET status = 'Cancelado'${atualizado} WHERE id = ? AND loja_id = ?`
        ).bind(id, loja.id).run();
        if (r1 && r1.meta && r1.meta.changes) {
          emSegundoPlano(ctx, () => notificarCancelamentoPedido(env,id,'loja'));
          return ok({ pedido_id: id, status: 'Cancelado' });
        }
        erroUpdate = 'nenhuma linha alterada';
      } catch (e) {
        erroUpdate = String((e && e.message) || e).slice(0, 200);
        console.error('[cancelar pedido][update]', e);
      }
      try {
        const r2 = await env.DB.prepare("UPDATE pedidos SET status = 'Cancelado' WHERE id = ? AND loja_id = ?")
          .bind(id, loja.id).run();
        if (r2 && r2.meta && r2.meta.changes) {
          emSegundoPlano(ctx, () => notificarCancelamentoPedido(env,id,'loja'));
          return ok({ pedido_id: id, status: 'Cancelado', via: 'simples' });
        }
        return erro('O pedido não foi alterado (' + erroUpdate + '). Atualize a lista e tente novamente.', 409);
      } catch (e2) {
        console.error('[cancelar pedido][update-simples]', e2);
        return erro('Falha ao gravar o cancelamento: ' + String((e2 && e2.message) || e2).slice(0, 200), 500);
      }
    }

    if (m === 'POST' && p === '/api/comerciante/pedidos/excluir-cancelado') {
      const dados = await lerCorpo(req.clone());
      const id = inteiro(dados.pedido_id || url.searchParams.get('pedido_id'));
      if (!id) return erro('Pedido inválido. Atualize a lista e tente novamente.', 400);
      const pedido = await env.DB.prepare('SELECT id, status, entregador_id FROM pedidos WHERE id = ? AND loja_id = ?')
        .bind(id, loja.id).first();
      if (!pedido) return erro('Pedido não encontrado nesta loja.', 404);
      if (pedido.status !== 'Cancelado' || pedido.entregador_id)
        return erro('Só é possível excluir pedido cancelado sem entregador atribuído.', 409);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM pedido_itens WHERE pedido_id = ?').bind(id),
        env.DB.prepare("DELETE FROM pedidos WHERE id = ? AND loja_id = ? AND status = 'Cancelado' AND entregador_id IS NULL").bind(id, loja.id),
      ]);
      return ok({ pedido_id: id, excluido: true });
    }

    if (m === 'POST' && p === '/api/comerciante/abrir') {
      const c = await lerCorpo(req);
      const ab = c.aberta ? 1 : 0;
      await env.DB.prepare("UPDATE lojas SET aberta = ?, atualizado_em = datetime('now') WHERE id = ?").bind(ab, loja.id).run();
      return ok({ aberta: ab });
    }

    if (m === 'POST' && p === '/api/comerciante/regras') {
      const c = await lerCorpo(req);
      const link = c.link_pagamento === undefined ? loja.link_pagamento : texto(c.link_pagamento, 300);
      if (link && !/^https:\/\//i.test(link)) return erro('O link de pagamento precisa começar com https://');
      const v = {
        taxa: c.taxa_entrega_centavos === undefined ? loja.taxa_entrega_centavos : centavos(c.taxa_entrega_centavos),
        min: c.pedido_minimo_centavos === undefined ? loja.pedido_minimo_centavos : centavos(c.pedido_minimo_centavos),
        pix: c.chave_pix === undefined ? loja.chave_pix : texto(c.chave_pix, 300),
        din: c.aceita_dinheiro === undefined ? loja.aceita_dinheiro : (c.aceita_dinheiro ? 1 : 0),
        dmax: c.dinheiro_max_centavos === undefined ? loja.dinheiro_max_centavos : centavos(c.dinheiro_max_centavos),
      };
      await env.DB.prepare(
        `UPDATE lojas SET taxa_entrega_centavos=?, pedido_minimo_centavos=?, chave_pix=?, link_pagamento=?,
           aceita_dinheiro=?, dinheiro_max_centavos=?, atualizado_em=datetime('now') WHERE id=?`
      ).bind(v.taxa, v.min, v.pix || null, link || null, v.din, v.dmax, loja.id).run();
      return ok({ taxa_entrega_centavos: v.taxa, pedido_minimo_centavos: v.min, chave_pix: v.pix, link_pagamento: link, aceita_dinheiro: v.din, dinheiro_max_centavos: v.dmax });
    }

    if (m === 'GET' && p === '/api/comerciante/pedidos') {
      const det = await colunasDetalhe(env);
      const colunas = await pedidoColunas(env);
      const r = await env.DB.prepare(listaPedidosLoja(det) + ' WHERE p.loja_id = ? ORDER BY p.id DESC LIMIT 80').bind(loja.id).all();
      const itens = await itensDe(env, r.results.map((x) => x.id));
      // Corrige apenas registros legados claramente inconsistentes: em preparo/
      // despacho/conclusão significa que a loja aceitou a cobrança; não inventa recusa.
      if (colunas.has('pagamento_status')) {
        for (const pedido of r.results) {
          if (['Em Preparo','Saiu para Entrega','Concluído'].includes(pedido.status) && pedido.pagamento_status === 'recusado') {
            pedido.pagamento_status = 'confirmado';
            await env.DB.prepare("UPDATE pedidos SET pagamento_status = 'confirmado' WHERE id = ? AND loja_id = ? AND pagamento_status = 'recusado'")
              .bind(pedido.id, loja.id).run();
          }
        }
      }
      return ok({ pedidos: r.results.map((x) => Object.assign({}, x, { itens: itens.get(x.id) || [] })) });
    }

    if (m === 'POST' && p === '/api/comerciante/pedidos/pagamento') {
      const c = await lerCorpo(req);
      const st = c.pagamento_status;
      if (!['confirmado', 'recusado'].includes(st)) return erro('Status de pagamento inválido.');
      const alvo = await env.DB.prepare('SELECT id, status, pagamento_status FROM pedidos WHERE id = ? AND loja_id = ?')
        .bind(inteiro(c.pedido_id), loja.id).first();
      if (!alvo) return erro('Pedido não encontrado.', 404);
      // Enquanto o pedido está novo, a loja pode confirmar, recusar ou voltar
      // atrás numa recusa feita por engano. Depois de avançar, não muda mais.
      if (alvo.status !== 'Novo Pedido' || !['informado','recusado'].includes(alvo.pagamento_status))
        return erro('Este pedido não está aguardando confirmação de pagamento. Atualize a lista.', 409);
      const colunas = await pedidoColunas(env);
      const atualizado = colunas.has('atualizado_em') ? ", atualizado_em = datetime('now')" : '';
      const r = await env.DB.prepare(
        `UPDATE pedidos SET pagamento_status = ?${atualizado} WHERE id = ? AND loja_id = ? AND status = 'Novo Pedido' AND pagamento_status IN ('informado','recusado')`
      ).bind(st, inteiro(c.pedido_id), loja.id).run();
      if (!r.meta.changes) return erro('Pedido não encontrado ou pagamento já tratado.', 409);
      return ok({ pagamento_status: st });
    }

    if (m === 'POST' && p === '/api/comerciante/pedidos/status') {
      const c = await lerCorpo(req.clone());
      const ped = await env.DB.prepare('SELECT status, pagamento_status FROM pedidos WHERE id = ? AND loja_id = ?').bind(inteiro(c.pedido_id), loja.id).first();
      if (ped && ped.status === 'Novo Pedido' && ped.pagamento_status === 'informado') return erro('Confirme o pagamento antes de avançar o pedido.', 409);
      if (ped && ped.pagamento_status === 'recusado' && ped.status === 'Novo Pedido') return erro('Pagamento recusado. Confirme o pagamento antes de avançar.', 409);
      // A validação já consumiu o corpo; repõe o JSON para a rota legado avançar o pedido.
      req = new Request(req.url, { method: req.method, headers: req.headers, body: JSON.stringify(c) });
    }

    if (m === 'POST' && p === '/api/comerciante/repasses/pagar') {
      const c = await lerCorpo(req);
      const ids = [...new Set((Array.isArray(c.pedido_ids) ? c.pedido_ids : []).map((x) => inteiro(x)).filter(Boolean))].slice(0, 200);
      if (!ids.length) return erro('Nenhuma corrida selecionada.');
      const r = await env.DB.prepare(
        `UPDATE pedidos SET repasse_pago = 1, repasse_em = datetime('now'), repasse_comprovante = ?
          WHERE loja_id = ? AND status = 'Concluído' AND entrega = 'entrega' AND entregador_id IS NOT NULL AND repasse_pago = 0
            AND id IN (${ids.map(() => '?').join(',')})`
      ).bind(c.comprovante ? texto(c.comprovante, 200) : null, loja.id, ...ids).run();
      if (!r.meta.changes) return erro('Nenhum repasse pendente e elegível encontrado. Recarregue a lista e tente novamente.',409);
      return ok({ pagos: r.meta.changes });
    }

    if (m === 'POST' && p === '/api/comerciante/entregadores/excluir') {
      const c = await lerCorpo(req);
      const id = inteiro(c.usuario_id);
      const e = await env.DB.prepare('SELECT usuario_id FROM entregadores WHERE usuario_id = ? AND loja_id = ?').bind(id, loja.id).first();
      if (!e) return erro('Entregador não encontrado.', 404);
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM pedidos WHERE entregador_id = ?').bind(id).first();
      if (n.n > 0) {
        await env.DB.prepare('UPDATE entregadores SET aprovado = 0, disponivel = 0 WHERE usuario_id = ?').bind(id).run();
        return ok({ suspenso: true, aviso: 'Já tem entregas no histórico. O cadastro foi suspenso em vez de apagado.' });
      }
      await env.DB.batch([
        env.DB.prepare('DELETE FROM entregadores WHERE usuario_id = ?').bind(id),
        env.DB.prepare('UPDATE usuarios SET ativo = 0 WHERE id = ?').bind(id),
      ]);
      return ok();
    }

    // limites do pacote
    if (m === 'POST' && ['/api/comerciante/produtos', '/api/comerciante/servicos', '/api/comerciante/entregadores'].includes(p)) {
      const lim = limites(loja, a.ass);
      const [tab, campo, nome] = p.endsWith('produtos') ? ['produtos', 'produtos', 'itens no catálogo']
        : p.endsWith('servicos') ? ['servicos', 'servicos', 'serviços'] : ['entregadores', 'entregadores', 'entregador(es)'];
      if (lim[campo] !== undefined) {
        const n = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${tab} WHERE loja_id = ?${tab === 'produtos' ? ' AND ativo = 1' : ''}`).bind(loja.id).first();
        if (n.n >= lim[campo]) return json({ ok: false, codigo: 'LIMITE', erro: `O pacote ${lim.nome} permite até ${lim[campo]} ${nome}. Faça upgrade para cadastrar mais.` }, 403);
      }
    }
    return null; // o resto segue para as rotas já existentes
  }

  /* ================= ENTREGADOR ================= */
  if (p === '/api/entregador/ganhos' && m === 'GET') {
    const u = await exigir(req, env, 'entregador');
    if (!u) return erro('Acesso negado.', 401);
    const soma = (cond) => env.DB.prepare(
      `SELECT COUNT(*) AS entregas, COALESCE(SUM(taxa_entregador_centavos),0) AS centavos FROM pedidos
        WHERE entregador_id = ? AND status = 'Concluído' AND ${cond}`).bind(u.id).first();
    const [hoje, semana, receber, recebido, porLoja, cash] = await Promise.all([
      soma("date(concluido_em) = date('now')"),
      soma("concluido_em > datetime('now','-7 days')"),
      soma('repasse_pago = 0'),
      soma('repasse_pago = 1'),
      env.DB.prepare(
        `SELECT l.id AS loja_id, l.nome AS loja_nome,
                COALESCE(SUM(CASE WHEN p.repasse_pago = 0 THEN p.taxa_entregador_centavos END),0) AS a_receber_centavos,
                COALESCE(SUM(CASE WHEN p.repasse_pago = 1 THEN p.taxa_entregador_centavos END),0) AS recebido_centavos,
                COUNT(*) AS corridas
           FROM pedidos p JOIN lojas l ON l.id = p.loja_id
          WHERE p.entregador_id = ? AND p.status = 'Concluído' AND p.entrega = 'entrega' GROUP BY l.id ORDER BY a_receber_centavos DESC`).bind(u.id).all(),
      env.DB.prepare(
        `SELECT COALESCE(SUM(total_centavos - taxa_entregador_centavos),0) AS centavos FROM pedidos
          WHERE entregador_id = ? AND pagamento = 'Dinheiro' AND status = 'Concluído' AND repasse_pago = 0`).bind(u.id).first(),
    ]);
    return ok({ hoje, semana, a_receber: receber, recebido, por_loja: porLoja.results, dinheiro_dos_pedidos_centavos: cash.centavos });
  }
  if (p === '/api/entregador/minhas' && m === 'GET') {
    const u = await exigir(req, env, 'entregador');
    if (!u) return erro('Acesso negado.', 401);
    const det = await colunasDetalhe(env);
    const r = await env.DB.prepare(
      `SELECT p.id, p.status, p.entrega, p.endereco, ${det ? det + ',' : ''} p.total_centavos, p.taxa_centavos, p.taxa_entregador_centavos,
              p.pagamento, p.pagamento_status, p.troco_para_centavos, p.repasse_pago, p.criado_em,
              l.nome AS loja_nome, l.logo AS loja_logo, u.nome AS cliente_nome, u.whatsapp AS cliente_whatsapp
         FROM pedidos p JOIN lojas l ON l.id = p.loja_id JOIN usuarios u ON u.id = p.cliente_id
        WHERE p.entregador_id = ? ORDER BY (p.status = 'Concluído'), p.id DESC LIMIT 40`).bind(u.id).all();
    if (!det.includes('referencia')) r.results.forEach((x) => { x.referencia = ''; });
    if (!det.includes('cor_casa')) r.results.forEach((x) => { x.cor_casa = ''; });
    return ok({ corridas: r.results });
  }

  /* ================= GESTOR ================= */
  if (p.startsWith('/api/gestor/') || p === '/api/gestor') {
    if (p === '/api/gestor/primeiro') return null;
    const g = await exigir(req, env, 'gestor');
    if (!g) return erro('Acesso negado.', 401);

    if (m === 'GET' && p === '/api/gestor/notificacoes') {
      const usuarioId = inteiro(url.searchParams.get('usuario_id'));
      if (!usuarioId) return erro('Informe o usuário.');
      const r = await env.DB.prepare(
        `SELECT id, tipo, titulo, texto, link, lida, criado_em FROM notificacoes
          WHERE usuario_id = ? ORDER BY id DESC LIMIT 100`).bind(usuarioId).all();
      return ok({ notificacoes: r.results });
    }
    if(m==='GET'&&p==='/api/gestor/push/resumo'){
      const r=await env.DB.prepare('SELECT papel,evento,resultado,status_http,erro,titulo,criado_em FROM push_delivery_logs ORDER BY id DESC LIMIT 30').all();
      const s=await env.DB.prepare('SELECT papel,COUNT(*) AS n FROM push_subscriptions GROUP BY papel').all();
      return ok({ultimos:r.results,inscricoes:s.results});
    }
    if(p==='/api/gestor/respostas-rapidas'){
      if(m==='GET'){const r=await env.DB.prepare("SELECT id,titulo,texto FROM respostas_rapidas WHERE usuario_id=? AND papel='gestor' AND ativo=1 ORDER BY id DESC LIMIT 40").bind(g.id).all();return ok({respostas:r.results});}
      if(m==='POST'){const c=await lerCorpo(req),titulo=texto(c.titulo,60),t=texto(c.texto,500);if(!titulo||!t)return erro('Informe um título e o texto da resposta.');await env.DB.prepare("INSERT INTO respostas_rapidas (usuario_id,papel,titulo,texto) VALUES (?,'gestor',?,?)").bind(g.id,titulo,t).run();return json({ok:true},201);}
    }

    if (m === 'GET' && p === '/api/gestor/qualidade') {
      const [oc, av, resumo] = await Promise.all([
        env.DB.prepare(`SELECT o.id,o.pedido_id,o.usuario_id,o.papel,o.categoria,o.descricao,o.status,o.resposta,o.criado_em,l.nome AS loja_nome,u.nome AS cliente_nome FROM pedido_ocorrencias o JOIN pedidos p ON p.id=o.pedido_id JOIN lojas l ON l.id=p.loja_id JOIN usuarios u ON u.id=o.usuario_id ORDER BY CASE o.status WHEN 'aberta' THEN 0 WHEN 'em_analise' THEN 1 ELSE 2 END,o.id DESC LIMIT 100`).all(),
        env.DB.prepare(`SELECT a.id,a.pedido_id,a.loja_id,a.nota,a.comentario,a.resposta_loja,a.criado_em,l.nome AS loja_nome,u.nome AS cliente_nome FROM pedido_avaliacoes a JOIN lojas l ON l.id=a.loja_id JOIN usuarios u ON u.id=a.cliente_id ORDER BY a.id DESC LIMIT 100`).all(),
        env.DB.prepare(`SELECT COUNT(*) AS pedidos, SUM(status='Cancelado') AS cancelados, SUM(status='Concluído') AS concluidos FROM pedidos WHERE criado_em>=datetime('now','-30 days')`).first()
      ]);
      return ok({ocorrencias:oc.results,avaliacoes:av.results,resumo:resumo||{}});
    }
    if (m === 'POST' && p === '/api/gestor/qualidade/resolver') {
      const c=await lerCorpo(req), id=inteiro(c.ocorrencia_id), status=['aberta','em_analise','resolvida'].includes(c.status)?c.status:'';
      if(!id||!status) return erro('Ocorrência ou status inválido.');
      const r=await env.DB.prepare("UPDATE pedido_ocorrencias SET status=?,resposta=?,atendido_por=?,atualizado_em=datetime('now') WHERE id=?").bind(status,texto(c.resposta,800)||null,g.id,id).run();
      return r.meta.changes?ok():erro('Ocorrência não encontrada.',404);
    }

    if (m === 'GET' && p === '/api/gestor/lojas') {
      const r = await env.DB.prepare(
        `SELECT l.id, l.nome, l.categoria, l.tipo, l.aberta, l.ativa, l.plano, l.pacote, l.logo, l.trial_ate, l.assinatura_ate,
                l.taxa_entrega_centavos, l.pedido_minimo_centavos, l.chave_pix, l.link_pagamento, l.aceita_dinheiro, l.dinheiro_max_centavos,
                b.nome AS bairro, b.id AS bairro_id, u.nome AS dono_nome, u.whatsapp AS dono_whatsapp,
                (SELECT COUNT(*) FROM produtos x WHERE x.loja_id = l.id AND x.ativo = 1) AS produtos,
                (SELECT COUNT(*) FROM pedidos pd WHERE pd.loja_id = l.id) AS pedidos,
                (SELECT COUNT(*) FROM mensagens mm WHERE mm.loja_id = l.id AND mm.de = 'loja' AND mm.lida = 0) AS msgs_nao_lidas
           FROM lojas l JOIN usuarios u ON u.id = l.dono_id JOIN bairros b ON b.id = l.bairro_id
          ORDER BY l.ativa DESC, l.id DESC`).all();
      return ok({ lojas: r.results.map((l) => Object.assign(l, { assinatura: assinatura(l) })) });
    }

    if (m === 'POST' && p === '/api/gestor/fotos') return guardarFoto(req, env, 0);

    if (m === 'GET' && p === '/api/gestor/precos') return ok({ precos: await precosMapa(env), pacotes: PACOTES });
    if (m === 'POST' && p === '/api/gestor/precos') {
      const c = await lerCorpo(req);
      if (!PACOTES[c.chave]) return erro('Pacote inválido.');
      await env.DB.prepare('INSERT INTO precos (chave, centavos) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET centavos = excluded.centavos')
        .bind(c.chave, centavos(c.centavos)).run();
      return ok();
    }

    if (m === 'POST' && p === '/api/gestor/lojas/abrir') {
      const c = await lerCorpo(req);
      const r = await env.DB.prepare('UPDATE lojas SET aberta = ? WHERE id = ?').bind(c.aberta ? 1 : 0, inteiro(c.loja_id)).run();
      if (!r.meta.changes) return erro('Loja não encontrada.', 404);
      return ok();
    }

    if (m === 'POST' && p === '/api/gestor/lojas/assinatura') {
      const c = await lerCorpo(req);
      const l = await env.DB.prepare('SELECT * FROM lojas WHERE id = ?').bind(inteiro(c.loja_id)).first();
      if (!l) return erro('Loja não encontrada.', 404);
      const k = PACOTES[c.pacote];
      if (!k || k.tipo !== l.tipo) return erro('Esse pacote não serve para uma loja do tipo "' + l.tipo + '".');
      const meses = Math.max(1, Math.min(12, inteiro(c.meses, 1)));
      const atual = lerData(l.assinatura_ate);
      const base = atual && atual > new Date() ? atual : new Date();
      const ate = sqlData(new Date(base.getTime() + meses * 30 * 864e5));
      const valor = c.valor_centavos === undefined ? ((await precosMapa(env))[c.pacote] || 0) * meses : centavos(c.valor_centavos);
      await env.DB.batch([
        env.DB.prepare('UPDATE lojas SET pacote = ?, assinatura_ate = ?, plano = ?, atualizado_em = datetime(\'now\') WHERE id = ?')
          .bind(c.pacote, ate, k.destaque ? 'destaque' : 'basico', l.id),
        env.DB.prepare('INSERT INTO mensalidades (loja_id, pacote, valor_centavos, meses, validade_ate, obs) VALUES (?,?,?,?,?,?)')
          .bind(l.id, c.pacote, valor, meses, ate, texto(c.obs, 200) || null),
        env.DB.prepare("INSERT INTO mensagens (loja_id, de, texto) VALUES (?, 'gestor', ?)")
          .bind(l.id, 'Pagamento recebido! Pacote ' + k.nome + ' ativo até ' + ate.slice(0, 10).split('-').reverse().join('/') + '.'),
      ]);
      return ok({ pacote: c.pacote, assinatura_ate: ate });
    }

    if (m === 'POST' && p === '/api/gestor/lojas/teste') {
      const c = await lerCorpo(req);
      const dias = Math.max(1, Math.min(60, inteiro(c.dias, 7)));
      const ate = sqlData(new Date(Date.now() + dias * 864e5));
      const r = await env.DB.prepare('UPDATE lojas SET trial_ate = ? WHERE id = ?').bind(ate, inteiro(c.loja_id)).run();
      if (!r.meta.changes) return erro('Loja não encontrada.', 404);
      return ok({ trial_ate: ate });
    }

    if (m === 'GET' && p === '/api/gestor/automacoes/resumo') {
      const [lojas, campanhas, avisos, carrinhos] = await Promise.all([
        env.DB.prepare(`SELECT COUNT(*) AS n FROM lojas WHERE ativa = 1 AND
          ((assinatura_ate IS NOT NULL AND assinatura_ate <= datetime('now','+7 days') AND assinatura_ate > datetime('now')) OR
           (trial_ate IS NOT NULL AND trial_ate <= datetime('now','+3 days') AND trial_ate > datetime('now')) OR
           (assinatura_ate IS NOT NULL AND assinatura_ate <= datetime('now') AND (trial_ate IS NULL OR trial_ate <= datetime('now'))) )`).first(),
        env.DB.prepare(`SELECT COUNT(*) AS n FROM banners WHERE ativo = 1 AND inicio <= datetime('now') AND (fim IS NULL OR fim > datetime('now'))`).first(),
        env.DB.prepare(`SELECT COUNT(*) AS n FROM avisos WHERE ativo = 1 AND (expira_em IS NULL OR expira_em > datetime('now'))`).first(),
        env.DB.prepare(`SELECT COUNT(*) AS n FROM pedidos WHERE status IN ('Novo Pedido','Em Preparo') AND criado_em <= datetime('now','-30 minutes')`).first(),
      ]);
      const exec = await env.DB.prepare(`SELECT automacao, resultado, COUNT(*) AS total, MAX(criado_em) AS ultima
        FROM automacao_execucoes GROUP BY automacao, resultado ORDER BY ultima DESC LIMIT 30`).all();
      const atencao = await env.DB.prepare(
        `SELECT id, nome, pacote, trial_ate, assinatura_ate FROM lojas WHERE ativa = 1 AND
          (assinatura_ate <= datetime('now','+7 days') OR trial_ate <= datetime('now','+3 days'))
          ORDER BY COALESCE(assinatura_ate, trial_ate) LIMIT 50`
      ).all();
      return ok({ resumo: { lojas_atencao: lojas.n, campanhas_ativas: campanhas.n, avisos_ativos: avisos.n, pedidos_parados: carrinhos.n }, execucoes: exec.results, lojas_atencao: atencao.results });
    }

    // Botão "executar agora": roda o mesmo motor que o Cron roda. Idempotente.
    if (m === 'POST' && p === '/api/gestor/automacoes/executar') {
      const res = await executarAutomacoes(env);
      return ok({ resultado: res });
    }

    if (m === 'GET' && p === '/api/gestor/financeiro') {
      const [mes, total, lojas, vencendo, ultimas] = await Promise.all([
        env.DB.prepare("SELECT COALESCE(SUM(valor_centavos),0) AS c FROM mensalidades WHERE criado_em >= date('now','start of month')").first(),
        env.DB.prepare('SELECT COALESCE(SUM(valor_centavos),0) AS c FROM mensalidades').first(),
        env.DB.prepare(
          `SELECT SUM(assinatura_ate > datetime('now')) AS ativas,
                  SUM(NOT (assinatura_ate > datetime('now')) AND trial_ate > datetime('now')) AS teste,
                  SUM(NOT (COALESCE(assinatura_ate,'') > datetime('now')) AND NOT (COALESCE(trial_ate,'') > datetime('now'))) AS bloqueadas
             FROM lojas`).first(),
        env.DB.prepare(
          `SELECT id, nome, pacote, assinatura_ate, trial_ate FROM lojas
            WHERE (assinatura_ate BETWEEN datetime('now') AND datetime('now','+7 days'))
               OR (trial_ate BETWEEN datetime('now') AND datetime('now','+3 days') AND COALESCE(assinatura_ate,'') < datetime('now'))
            ORDER BY COALESCE(assinatura_ate, trial_ate)`).all(),
        env.DB.prepare(
          `SELECT m.id, m.pacote, m.valor_centavos, m.meses, m.validade_ate, m.criado_em, l.nome AS loja_nome
             FROM mensalidades m JOIN lojas l ON l.id = m.loja_id ORDER BY m.id DESC LIMIT 30`).all(),
      ]);
      return ok({ receita_mes_centavos: mes.c, receita_total_centavos: total.c, lojas: lojas, vencendo: vencendo.results, ultimas: ultimas.results });
    }

    /* propagandas / promoções / ofertas pagas */
    if (m === 'GET' && p === '/api/gestor/banners') {
      const r = await env.DB.prepare(
        `SELECT b.*, l.nome AS loja_nome, br.nome AS bairro_nome FROM banners b LEFT JOIN lojas l ON l.id = b.loja_id LEFT JOIN bairros br ON br.id = b.bairro_id ORDER BY b.ativo DESC, b.id DESC LIMIT 100`).all();
      return ok({ banners: r.results });
    }
    if (m === 'POST' && (p === '/api/gestor/banners' || p === '/api/gestor/banners/editar')) {
      const c = await lerCorpo(req);
      const edit = p.endsWith('/editar');
      const b0 = edit ? await env.DB.prepare('SELECT * FROM banners WHERE id = ?').bind(inteiro(c.banner_id)).first() : null;
      if (edit && !b0) return erro('Banner não encontrado.', 404);
      const tipo = ['destaque', 'promocao', 'oferta', 'propaganda'].includes(c.tipo) ? c.tipo : (b0 ? b0.tipo : 'promocao');
      const titulo = texto(c.titulo ?? (b0 && b0.titulo), 80);
      if (!titulo) return erro('Informe o título.');
      const bairroId = c.bairro_id === undefined ? (b0 ? b0.bairro_id : null) : (inteiro(c.bairro_id) || null);
      if (bairroId && !(await bairroExiste(env, bairroId))) return erro('Escolha um bairro válido.');
      const campos = [tipo, titulo, texto(c.texto ?? (b0 && b0.texto), 200) || null,
        c.imagem === undefined ? (b0 ? b0.imagem : null) : (c.imagem ? texto(c.imagem, 200) : null),
        c.loja_id === undefined ? (b0 ? b0.loja_id : null) : (inteiro(c.loja_id) || null),
        bairroId,
        c.valor_pago_centavos === undefined ? (b0 ? b0.valor_pago_centavos : 0) : centavos(c.valor_pago_centavos),
        c.inicio === undefined ? (b0 ? b0.inicio : sqlData(new Date())) : (diaSql(c.inicio, false) || sqlData(new Date())),
        c.fim === undefined ? (b0 ? b0.fim : null) : diaSql(c.fim, true),
        c.ativo === undefined ? (b0 ? b0.ativo : 1) : (c.ativo ? 1 : 0)];
      if (edit) {
        await env.DB.prepare('UPDATE banners SET tipo=?, titulo=?, texto=?, imagem=?, loja_id=?, bairro_id=?, valor_pago_centavos=?, inicio=?, fim=?, ativo=? WHERE id=?')
          .bind(...campos, b0.id).run();
        return ok();
      }
      const r = await env.DB.prepare('INSERT INTO banners (tipo, titulo, texto, imagem, loja_id, bairro_id, valor_pago_centavos, inicio, fim, ativo) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(...campos).run();
      const pushCampanha = { title: titulo, body: texto(c.texto, 180) || 'Confira a nova promoção no Trem de Tudo.', url: 'index.html', tag: 'campanha-' + r.meta.last_row_id };
      if (bairroId) {
        const clientes = await env.DB.prepare("SELECT id FROM usuarios WHERE papel = 'cliente' AND ativo = 1 AND bairro_id = ?").bind(bairroId).all();
        const ids = (clientes.results || []).map((x) => x.id);
        if (ids.length) emSegundoPlano(ctx, () => notificarPush(env, 'cliente', 'promocoes', pushCampanha, ids));
      } else emSegundoPlano(ctx, () => notificarPush(env, 'cliente', 'promocoes', pushCampanha));
      return json({ ok: true, banner_id: r.meta.last_row_id }, 201);
    }
    if (m === 'POST' && p === '/api/gestor/banners/excluir') {
      await env.DB.prepare('DELETE FROM banners WHERE id = ?').bind(inteiro((await lerCorpo(req)).banner_id)).run();
      return ok();
    }

    /* aviso em modal ao abrir o app */
    if (m === 'GET' && p === '/api/gestor/avisos') {
      const r = await env.DB.prepare('SELECT * FROM avisos ORDER BY id DESC LIMIT 50').all();
      return ok({ avisos: r.results });
    }
    if (p === '/api/gestor/cupons' && m === 'GET') {
      const r=await env.DB.prepare(`SELECT c.*,l.nome AS loja_nome,b.nome AS bairro_nome FROM cupons c LEFT JOIN lojas l ON l.id=c.loja_id LEFT JOIN bairros b ON b.id=c.bairro_id ORDER BY c.id DESC LIMIT 100`).all();
      return ok({cupons:r.results});
    }
    if (p === '/api/gestor/cupons' && m === 'POST') {
      const c=await lerCorpo(req), codigo=texto(c.codigo,32).toUpperCase().replace(/[^A-Z0-9_-]/g,'');
      const tipo=c.tipo==='percentual'?'percentual':'valor', valor=tipo==='percentual'?inteiro(c.valor):centavos(c.valor);
      if(!codigo||!valor|| (tipo==='percentual'&&valor>100)) return erro('Informe código e desconto válido.');
      const r=await env.DB.prepare(`INSERT INTO cupons (codigo,titulo,descricao,tipo,valor,desconto_max_centavos,pedido_minimo_centavos,limite_total,limite_por_cliente,loja_id,bairro_id,publico,inicio,fim)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(codigo,texto(c.titulo,80)||codigo,texto(c.descricao,240),tipo,valor,centavos(c.desconto_max_centavos),centavos(c.pedido_minimo_centavos),Math.max(0,inteiro(c.limite_total)),Math.max(1,inteiro(c.limite_por_cliente,1)),inteiro(c.loja_id)||null,inteiro(c.bairro_id)||null,c.publico==='novos'?'novos':'todos',diaSql(c.inicio,false)||new Date().toISOString().replace('T',' ').slice(0,19),diaSql(c.fim,true)).run();
      return json({ok:true,cupom_id:r.meta.last_row_id},201);
    }
    if (p === '/api/gestor/cupons/editar' && m === 'POST') {
      const c = await lerCorpo(req), id = inteiro(c.cupom_id);
      const cp = await env.DB.prepare('SELECT * FROM cupons WHERE id=?').bind(id).first();
      if (!cp) return erro('Cupom não encontrado.', 404);
      const tipo = c.tipo === 'percentual' ? 'percentual' : c.tipo === 'valor' ? 'valor' : cp.tipo;
      const valor = c.valor === undefined ? cp.valor : (tipo === 'percentual' ? inteiro(c.valor) : centavos(c.valor));
      if (!valor || (tipo === 'percentual' && valor > 100)) return erro('Informe um desconto válido.');
      const inicio = c.inicio === undefined ? cp.inicio : (diaSql(c.inicio, false) || cp.inicio);
      const fim = c.fim === undefined ? cp.fim : diaSql(c.fim, true);
      if (fim && inicio && fim.slice(0, 10) < inicio.slice(0, 10)) return erro('A validade final deve ser posterior ao início.');
      const limite = c.limite_total === undefined ? cp.limite_total : Math.max(0, inteiro(c.limite_total));
      if (limite > 0 && limite < (cp.usados || 0)) return erro('O limite não pode ser menor que os usos já feitos (' + cp.usados + ').');
      await env.DB.prepare('UPDATE cupons SET titulo=?,descricao=?,tipo=?,valor=?,desconto_max_centavos=?,pedido_minimo_centavos=?,limite_total=?,limite_por_cliente=?,publico=?,inicio=?,fim=?,ativo=? WHERE id=?')
        .bind(texto(c.titulo, 80) || cp.codigo, c.descricao === undefined ? cp.descricao : texto(c.descricao, 240), tipo, valor,
          c.desconto_max_centavos === undefined ? cp.desconto_max_centavos : centavos(c.desconto_max_centavos),
          c.pedido_minimo_centavos === undefined ? cp.pedido_minimo_centavos : centavos(c.pedido_minimo_centavos), limite,
          c.limite_por_cliente === undefined ? cp.limite_por_cliente : Math.max(1, inteiro(c.limite_por_cliente, 1)),
          c.publico === undefined ? cp.publico : (c.publico === 'novos' ? 'novos' : 'todos'), inicio, fim,
          c.ativo === undefined ? cp.ativo : (c.ativo ? 1 : 0), id).run();
      return ok();
    }
    if (p === '/api/gestor/cupons/ativo' && m === 'POST') {
      const c=await lerCorpo(req),r=await env.DB.prepare('UPDATE cupons SET ativo=? WHERE id=?').bind(c.ativo?1:0,inteiro(c.cupom_id)).run();
      return r.meta.changes?ok():erro('Cupom não encontrado.',404);
    }
    if (m === 'POST' && p === '/api/gestor/avisos') {
      const c = await lerCorpo(req);
      const destino = ['clientes','lojas','entregadores','todos','loja','entregador'].includes(c.destino) ? c.destino : 'clientes';
      const titulo = texto(c.titulo, 80), corpo = texto(c.texto, 600), imagem = c.imagem ? texto(c.imagem, 200) : null;
      if (!corpo && !imagem) return erro('Escreva o texto ou envie uma imagem.');
      if (destino === 'loja' && !inteiro(c.loja_id)) return erro('Escolha a loja.');
      if (destino === 'entregador' && !inteiro(c.usuario_id)) return erro('Escolha o entregador.');
      const r = await env.DB.prepare('INSERT INTO avisos (destino, loja_id, titulo, texto, imagem, expira_em) VALUES (?,?,?,?,?,?)')
        .bind(destino, destino === 'loja' ? inteiro(c.loja_id) : null, titulo || null, corpo || null, imagem, diaSql(c.expira_em, true)).run();
      const dadosPush = { title: titulo || 'Aviso do Trem de Tudo', body: corpo || 'Você recebeu um novo aviso.', image: imagem ? (new URL(imagem, url.origin).href) : undefined, url: destino === 'loja' ? 'loja.html' : destino === 'entregador' ? 'entregador.html' : 'index.html', tag: 'aviso-' + r.meta.last_row_id };
      let resultado = { tentadas:0, aceitas:0, falhas:0, sem_inscricao:0, limitadas:0 };
      if (destino === 'clientes') resultado = await notificarPush(env, 'cliente', 'promocoes', dadosPush);
      else if (destino === 'lojas') resultado = await notificarPush(env, 'comerciante', 'mensagens', dadosPush);
      else if (destino === 'entregadores') resultado = await notificarPush(env, 'entregador', 'mensagens', dadosPush);
      else if (destino === 'todos') {
        const rs = await Promise.all([
          notificarPush(env, 'cliente', 'promocoes', dadosPush),
          notificarPush(env, ['comerciante','entregador','gestor'], 'mensagens', dadosPush)
        ]);
        resultado = rs.reduce((a,x) => { Object.keys(a).forEach((k) => { a[k] += x[k] || 0; }); return a; }, resultado);
      }
      else if (destino === 'loja') {
        const lojaAlvo = await env.DB.prepare('SELECT dono_id FROM lojas WHERE id = ?').bind(inteiro(c.loja_id)).first();
        if (lojaAlvo) resultado = await notificarPush(env, 'comerciante', 'mensagens', dadosPush, [lojaAlvo.dono_id]);
      }
      else if (destino === 'entregador') resultado = await notificarPush(env, 'entregador', 'mensagens', dadosPush, [inteiro(c.usuario_id)]);
      return json({ ok: true, aviso_id: r.meta.last_row_id, resultado }, 201);
    }
    if (m === 'POST' && p === '/api/gestor/avisos/excluir') {
      await env.DB.prepare('UPDATE avisos SET ativo = 0 WHERE id = ?').bind(inteiro((await lerCorpo(req)).aviso_id)).run();
      return ok();
    }

    /* conversa gestor <-> lojas */
    if (m === 'GET' && p === '/api/gestor/mensagens') {
      const lojaId = inteiro(url.searchParams.get('loja_id'));
      if (!lojaId) {
        const r = await env.DB.prepare(
          `SELECT l.id AS loja_id, l.nome AS loja_nome, b.id AS bairro_id, b.nome AS bairro,
                  CASE WHEN m.de = 'sistema' AND m.texto = 'CONVERSA_FINALIZADA' THEN 'Conversa finalizada'
                       WHEN m.de = 'sistema' AND m.texto = 'CONVERSA_REABERTA' THEN 'Conversa reaberta'
                       ELSE m.texto END AS ultima,
                  m.de AS ultima_de, m.criado_em AS ultima_em,
                  CASE WHEN m.de = 'sistema' AND m.texto = 'CONVERSA_FINALIZADA' THEN 1 ELSE 0 END AS finalizada,
                  (SELECT COUNT(*) FROM mensagens x WHERE x.loja_id = l.id AND x.de = 'loja' AND x.lida = 0) AS nao_lidas
             FROM lojas l JOIN bairros b ON b.id = l.bairro_id
             JOIN mensagens m ON m.id = (SELECT MAX(x.id) FROM mensagens x WHERE x.loja_id = l.id)
            ORDER BY finalizada ASC, nao_lidas DESC, ultima_em DESC`).all();
        return ok({ conversas: r.results });
      }
      const r = await env.DB.prepare("SELECT id, de, texto, criado_em FROM mensagens WHERE loja_id = ? AND de <> 'sistema' ORDER BY id DESC LIMIT 80").bind(lojaId).all();
      await env.DB.prepare("UPDATE mensagens SET lida = 1 WHERE loja_id = ? AND de = 'loja'").bind(lojaId).run();
      return ok({ mensagens: r.results.reverse() });
    }
    if (m === 'POST' && p === '/api/gestor/mensagens/finalizar') {
      const c = await lerCorpo(req);
      const lojaId = inteiro(c.loja_id);
      if (!lojaId) return erro('Escolha a loja da conversa.');
      const l = await env.DB.prepare('SELECT id FROM lojas WHERE id = ?').bind(lojaId).first();
      if (!l) return erro('Loja não encontrada.', 404);
      await env.DB.prepare("INSERT INTO mensagens (loja_id, de, texto) VALUES (?, 'sistema', 'CONVERSA_FINALIZADA')").bind(lojaId).run();
      return ok({ finalizada: true });
    }
    if (m === 'POST' && p === '/api/gestor/mensagens/reabrir') {
      const c = await lerCorpo(req);
      const lojaId = inteiro(c.loja_id);
      if (!lojaId) return erro('Escolha a loja da conversa.');
      const l = await env.DB.prepare('SELECT id FROM lojas WHERE id = ?').bind(lojaId).first();
      if (!l) return erro('Loja não encontrada.', 404);
      await env.DB.prepare("INSERT INTO mensagens (loja_id, de, texto) VALUES (?, 'sistema', 'CONVERSA_REABERTA')").bind(lojaId).run();
      return ok({ finalizada: false });
    }
    if (m === 'POST' && p === '/api/gestor/mensagens') {
      const c = await lerCorpo(req);
      const t = texto(c.texto, 500);
      if (!t) return erro('Escreva a mensagem.');
      let alvo;
      if (c.loja_id === 'bairro') {
        const bairroId = inteiro(c.bairro_id);
        if (!bairroId || !(await bairroExiste(env, bairroId))) return erro('Escolha um bairro válido.');
        alvo = (await env.DB.prepare('SELECT id FROM lojas WHERE ativa = 1 AND bairro_id = ?').bind(bairroId).all()).results.map((x) => x.id);
      } else alvo = c.loja_id === 'todas'
        ? (await env.DB.prepare('SELECT id FROM lojas WHERE ativa = 1').all()).results.map((x) => x.id)
        : [inteiro(c.loja_id)].filter(Boolean);
      if (!alvo.length) return erro('Escolha a loja.');
      await env.DB.batch(alvo.map((id) => env.DB.prepare("INSERT INTO mensagens (loja_id, de, texto) VALUES (?, 'gestor', ?)").bind(id, t)));
      const donos = await env.DB.prepare(`SELECT dono_id FROM lojas WHERE id IN (${alvo.map(() => '?').join(',')})`).bind(...alvo).all();
      emSegundoPlano(ctx, () => notificarPush(env, 'comerciante', 'mensagens', { title: 'Mensagem do gestor', body: t, url: 'loja.html', tag: 'gestor-msg-' + Date.now() }, (donos.results || []).map((x) => x.dono_id)));
      return json({ ok: true, enviadas: alvo.length }, 201);
    }

    /* auditoria de entregas e repasses */
    if (m === 'GET' && p === '/api/gestor/repasses') {
      const [pend, diverg, recentes] = await Promise.all([
        env.DB.prepare(
          `SELECT l.id AS loja_id, l.nome AS loja_nome, u.id AS entregador_id, u.nome AS entregador_nome,
                  COUNT(*) AS corridas, SUM(p.taxa_entregador_centavos) AS a_pagar_centavos, MIN(p.concluido_em) AS mais_antiga
             FROM pedidos p JOIN lojas l ON l.id = p.loja_id JOIN usuarios u ON u.id = p.entregador_id
            WHERE p.status = 'Concluído' AND p.repasse_pago = 0 GROUP BY l.id, u.id ORDER BY mais_antiga`).all(),
        env.DB.prepare(
          `SELECT p.id, p.loja_id, p.status, p.entrega, p.pagamento, p.pagamento_status, p.repasse_pago, p.criado_em,
                  l.nome AS loja_nome, e.nome AS entregador_nome,
                  CASE WHEN p.status = 'Concluído' AND p.entrega = 'entrega' AND p.entregador_id IS NULL THEN 'Concluído sem entregador'
                       WHEN p.pagamento_status = 'informado' AND p.status <> 'Novo Pedido' THEN 'Avançou sem confirmar pagamento'
                       WHEN p.repasse_pago = 0 AND p.status = 'Concluído' AND p.concluido_em < datetime('now','-7 days') THEN 'Repasse atrasado (+7 dias)'
                  END AS problema
             FROM pedidos p LEFT JOIN lojas l ON l.id = p.loja_id LEFT JOIN usuarios e ON e.id = p.entregador_id
            WHERE problema IS NOT NULL ORDER BY p.id DESC LIMIT 60`).all(),
        env.DB.prepare(
          `SELECT p.id, l.nome AS loja_nome, u.nome AS entregador_nome, p.taxa_entregador_centavos, p.repasse_em, p.repasse_comprovante
             FROM pedidos p JOIN lojas l ON l.id = p.loja_id JOIN usuarios u ON u.id = p.entregador_id
            WHERE p.repasse_pago = 1 ORDER BY p.repasse_em DESC LIMIT 40`).all(),
      ]);
      return ok({ pendentes: pend.results, divergencias: diverg.results, pagos: recentes.results });
    }
    if (m === 'GET' && p === '/api/gestor/pedidos') {
      const r = await env.DB.prepare(
        `SELECT p.id, p.status, p.entrega, p.pagamento, p.pagamento_status, p.total_centavos, p.taxa_entregador_centavos, p.repasse_pago, p.criado_em,
                l.nome AS loja_nome, c.nome AS cliente_nome, e.nome AS entregador_nome
           FROM pedidos p JOIN lojas l ON l.id = p.loja_id JOIN usuarios c ON c.id = p.cliente_id LEFT JOIN usuarios e ON e.id = p.entregador_id
          ORDER BY p.id DESC LIMIT 100`).all();
      return ok({ pedidos: r.results });
    }

    if (m === 'POST' && p === '/api/gestor/entregadores/senha') {
      const c = await lerCorpo(req);
      const id = inteiro(c.usuario_id), nova = String(c.senha || '');
      if (nova.length < 6) return erro('A senha precisa ter 6 caracteres ou mais.');
      const e = await env.DB.prepare('SELECT usuario_id FROM entregadores WHERE usuario_id = ?').bind(id).first();
      if (!e) return erro('Entregador não encontrado.', 404);
      await trocarSenha(env, id, nova);
      return ok();
    }
  }
  return null;
}

/* ======================================================================
   ROTAS
   ====================================================================== */
async function rotear(req, env, ctx) {
  const url = new URL(req.url);
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const m = req.method;

  if (m === 'GET' && p.startsWith('/fotos/')) return servirFoto(p, env);
  if (!p.startsWith('/api/')) return json({ ok: true, app: 'Trem de Tudo', versao: '0.4' });
  if (!env.SEGREDO) return erro('Falta configurar o segredo SEGREDO no Worker.', 500);
  if (m === 'GET' && p === '/api/ping') return ok({ versao: '0.4-fix-20261220' });

  // rotas novas e as que a v0.4 reescreveu (pagamento, assinatura, lojas, gestor...)
  const extra = await extras(req, env, p, m, url, ctx);
  if (extra) return extra;

  /* ---------- públicas ---------- */
  if (m === 'GET' && p === '/api/bairros') {
    const r = await env.DB.prepare('SELECT id, nome FROM bairros WHERE ativo = 1 ORDER BY nome').all();
    return ok({ bairros: r.results });
  }

  if (m === 'POST' && p.startsWith('/api/senha/')) return rotasRecuperacao(req, env, ctx, p);

  if (m === 'POST' && p === '/api/login') {
    const c = await lerCorpo(req);
    const digitado = soDigitos(c.whatsapp), wa = digitado.length >= 12 && digitado.length <= 13 && digitado.startsWith('55') ? digitado.slice(2) : digitado;
    const senha = String(c.senha || '');
    if (!['cliente', 'comerciante', 'gestor', 'entregador'].includes(c.app) || !whatsappValido(wa) || !senha)
      return erro('Informe WhatsApp e senha.');
    if (await bloqueado(env, wa)) return erro('Muitas tentativas. Espere 10 minutos.', 429);
    const u = await env.DB.prepare('SELECT * FROM usuarios WHERE whatsapp IN (?,?) AND papel = ? AND ativo = 1 ORDER BY CASE WHEN whatsapp=? THEN 0 ELSE 1 END LIMIT 1')
      .bind(wa, digitado, c.app, wa).first();
    const certo = u ? iguais(await hashSenha(senha, u.senha_salt), u.senha_hash) : (await hashSenha(senha, 'x'), false);
    if (!certo) {
      await env.DB.prepare("DELETE FROM tentativas_login WHERE criado_em < datetime('now','-1 day')").run();
      await env.DB.prepare('INSERT INTO tentativas_login (whatsapp) VALUES (?)').bind(wa).run();
      return erro('WhatsApp ou senha incorretos.', 401);
    }
    await env.DB.prepare('DELETE FROM tentativas_login WHERE whatsapp = ?').bind(wa).run();
    return ok({ token: await criarToken(u, env), usuario: await perfil(env, u) });
  }

  if (m === 'POST' && p === '/api/cadastro') {
    const c = await lerCorpo(req);
    if (!['cliente', 'entregador'].includes(c.papel)) return erro('Cadastro disponível só para cliente e entregador.');
    const v = validarPessoa(c);
    if (v.erro) return erro(v.erro);
    if (!(await bairroExiste(env, c.bairro_id))) return erro('Escolha o seu bairro.');
    if (c.papel === 'entregador' && !VEICULOS.includes(c.veiculo)) return erro('Escolha moto ou bicicleta.');
    const usuario = await novoUsuarioStmt(env, { papel: c.papel, ...v.dados, bairro_id: inteiro(c.bairro_id) });
    if (c.papel === 'cliente') {
      const rc = await usuario.run();
      try { await salvarPerfilCliente(env, rc.meta.last_row_id, c); } catch (e) { console.warn('[cadastro] endereço:', e && e.message); }
    } else {
      const r = await criarEntregadorStmt(env,c,{bairro_id:inteiro(c.bairro_id),loja_id:null,origem:'proprio'});
      if (r.erro) return erro(r.erro);
      await env.DB.prepare('UPDATE entregadores SET aprovado = 0, disponivel = 0 WHERE usuario_id = ?').bind(r.usuario_id).run();
    }
    return json({ ok: true }, 201);
  }

  /* ---------- logado ---------- */
  if (m === 'GET' && p === '/api/eu') {
    const t = await lerToken(req, env);
    const u = t && (await env.DB.prepare('SELECT * FROM usuarios WHERE id = ? AND ativo = 1').bind(t.uid).first());
    if (!u) return erro('Entre de novo.', 401);
    return ok({ usuario: await perfil(env, u) });
  }

  if (m === 'POST' && p === '/api/senha') {
    const t = await lerToken(req, env);
    const u = t && (await env.DB.prepare('SELECT * FROM usuarios WHERE id = ? AND ativo = 1').bind(t.uid).first());
    if (!u) return erro('Entre de novo.', 401);
    const c = await lerCorpo(req);
    const atual = String(c.senha_atual || ''), nova = String(c.senha_nova || '');
    if (nova.length < 6) return erro('A senha nova precisa ter 6 caracteres ou mais.');
    if (!iguais(await hashSenha(atual, u.senha_salt), u.senha_hash)) return erro('Senha atual incorreta.', 403);
    await trocarSenha(env, u.id, nova);
    return ok();
  }

  /* ---------- cliente: agendamentos (pedidos ficam em extras) ---------- */
  if (p === '/api/agendamentos') {
    const u = await exigir(req, env, 'cliente');
    if (!u) return erro('Acesso negado.', 401);

    if (m === 'POST') {
      const c = await lerCorpo(req);
      const lojaId = inteiro(c.loja_id), servicoId = inteiro(c.servico_id);
      const dia = texto(c.dia, 10), horario = texto(c.horario, 5);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return erro('Escolha o dia.');
      const loja = await env.DB.prepare("SELECT * FROM lojas WHERE id = ? AND ativa = 1 AND tipo = 'agenda'").bind(lojaId).first();
      if (!loja) return erro('Loja não encontrada.');
      if (assinatura(loja).bloqueada) return erro('Esta loja não está recebendo agendamentos agora.');
      const servico = await env.DB.prepare('SELECT * FROM servicos WHERE id = ? AND loja_id = ? AND ativo = 1')
        .bind(servicoId, lojaId).first();
      if (!servico) return erro('Serviço não encontrado.');
      const h = await env.DB.prepare('SELECT id FROM horarios WHERE loja_id = ? AND horario = ?').bind(lojaId, horario).first();
      if (!h) return erro('Esse horário não é atendido pela loja.');
      const ocupado = await env.DB.prepare(
        "SELECT id FROM agendamentos WHERE loja_id = ? AND dia = ? AND horario = ? AND status <> 'Cancelado'"
      ).bind(lojaId, dia, horario).first();
      if (ocupado) return erro('Esse horário já foi marcado. Escolha outro.', 409);
      const r = await env.DB.prepare(
        'INSERT INTO agendamentos (cliente_id, loja_id, servico_id, dia, horario, preco_centavos) VALUES (?,?,?,?,?,?)'
      ).bind(u.id, lojaId, servicoId, dia, horario, servico.preco_centavos).run();
      return json({ ok: true, agendamento_id: r.meta.last_row_id }, 201);
    }

    if (m === 'GET') {
      const r = await env.DB.prepare(
        `SELECT a.id, a.dia, a.horario, a.preco_centavos, a.status, a.criado_em,
                l.nome AS loja_nome, s.nome AS servico_nome
           FROM agendamentos a JOIN lojas l ON l.id = a.loja_id
           LEFT JOIN servicos s ON s.id = a.servico_id
          WHERE a.cliente_id = ? ORDER BY a.dia DESC, a.horario DESC LIMIT 30`
      ).bind(u.id).all();
      return ok({ agendamentos: r.results });
    }
  }

  /* ---------- GESTOR ---------- */
  if (m === 'POST' && p === '/api/gestor/primeiro') {
    if (!env.SETUP_KEY || req.headers.get('X-Setup-Key') !== env.SETUP_KEY) return erro('Chave de instalação inválida.', 401);
    const ja = await env.DB.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE papel = 'gestor'").first();
    if (ja.n > 0) return erro('Já existe um gestor.', 409);
    const v = validarPessoa(await lerCorpo(req));
    if (v.erro) return erro(v.erro);
    await (await novoUsuarioStmt(env, { papel: 'gestor', ...v.dados })).run();
    return json({ ok: true }, 201);
  }

  if (p.startsWith('/api/gestor/')) {
    const g = await exigir(req, env, 'gestor');
    if (!g) return erro('Acesso negado.', 401);
    const c = m === 'POST' ? await lerCorpo(req) : {};

    if (m === 'POST' && p === '/api/gestor/pedidos/liberar-entregador') {
      const g = await exigir(req, env, 'gestor');
      if (!g) return erro('Acesso negado.', 401);
      const id = inteiro(c.pedido_id);
      const pedido = await env.DB.prepare('SELECT id, status, entrega FROM pedidos WHERE id = ?').bind(id).first();
      if (!pedido) return erro('Pedido não encontrado.', 404);
      if (pedido.entrega !== 'entrega' || pedido.status === 'Concluído' || pedido.status === 'Cancelado')
        return erro('Este pedido não pode ser reaberto para entregador.', 409);
      const cols = await pedidoColunas(env);
      const sets = ['entregador_id = NULL'];
      if (cols.has('aceito_em')) sets.push('aceito_em = NULL');
      if (cols.has('atualizado_em')) sets.push("atualizado_em = datetime('now')");
      await env.DB.prepare(`UPDATE pedidos SET ${sets.join(', ')} WHERE id = ?`).bind(id).run();
      return ok({ pedido_id: id, liberado: true });
    }

    if (m === 'POST' && p === '/api/gestor/pedidos/reabrir') {
      const g = await exigir(req, env, 'gestor');
      if (!g) return erro('Acesso negado.', 401);
      const id = inteiro(c.pedido_id);
      const pedido = await env.DB.prepare('SELECT id, status, entrega, pagamento_status, entregador_id FROM pedidos WHERE id = ?').bind(id).first();
      if (!pedido) return erro('Pedido não encontrado.', 404);
      if (pedido.entrega !== 'entrega' || pedido.status === 'Concluído') return erro('Só é possível reabrir entrega não concluída.', 409);
      const cols = await pedidoColunas(env);
      const sets = ["status = 'Em Preparo'", 'entregador_id = NULL'];
      if (cols.has('aceito_em')) sets.push('aceito_em = NULL');
      if (cols.has('atualizado_em')) sets.push("atualizado_em = datetime('now')");
      await env.DB.prepare(`UPDATE pedidos SET ${sets.join(', ')} WHERE id = ?`).bind(id).run();
      return ok({ pedido_id: id, status: 'Em Preparo', reaberto: true });
    }

    if (m === 'POST' && p === '/api/gestor/pedidos/entregador') {
      const g = await exigir(req, env, 'gestor');
      if (!g) return erro('Acesso negado.', 401);
      const c2 = await lerCorpo(req.clone());
      const id = inteiro(c2.pedido_id), entregadorId = inteiro(c2.entregador_id);
      const pedido = await env.DB.prepare('SELECT id, loja_id, cliente_id, status, entrega, entregador_id FROM pedidos WHERE id = ?').bind(id).first();
      const ent = await env.DB.prepare('SELECT usuario_id, aprovado, loja_id FROM entregadores WHERE usuario_id = ?').bind(entregadorId).first();
      if (!pedido || !ent) return erro('Pedido ou entregador não encontrado.', 404);
      if (pedido.entrega !== 'entrega' || pedido.status === 'Concluído' || pedido.status === 'Cancelado') return erro('Este pedido não aceita atribuição.', 409);
      if (!ent.aprovado) return erro('O entregador ainda não foi aprovado.', 409);
      if (ent.loja_id && ent.loja_id !== pedido.loja_id) return erro('O entregador está vinculado a outra loja.', 403);
      const cols = await pedidoColunas(env);
      const sets = ['entregador_id = ?'];
      if (cols.has('atualizado_em')) sets.push("atualizado_em = datetime('now')");
      await env.DB.prepare(`UPDATE pedidos SET ${sets.join(', ')} WHERE id = ?`).bind(entregadorId, id).run();
      const dono = await env.DB.prepare('SELECT dono_id FROM lojas WHERE id = ?').bind(pedido.loja_id).first();
      emSegundoPlano(ctx, () => Promise.all([
        notificarPush(env, 'entregador', 'pedidos', { title: 'Corrida atribuída', body: 'O gestor atribuiu a corrida #' + id + ' a você.', url: 'entregador.html', tag: 'corrida-' + id }, [entregadorId]),
        notificarPush(env, 'cliente', 'pedidos', { title: 'Entregador definido', body: 'Um entregador foi designado para o pedido #' + id + '.', url: 'index.html', tag: 'pedido-' + id }, [pedido.cliente_id]),
        dono ? notificarPush(env, 'comerciante', 'pedidos', { title: 'Entregador definido', body: 'O gestor atribuiu um entregador ao pedido #' + id + '.', url: 'loja.html', tag: 'pedido-' + id }, [dono.dono_id]) : Promise.resolve(),
      ]));
      return ok({ pedido_id: id, entregador_id: entregadorId });
    }



    if (m === 'POST' && p === '/api/gestor/bairros') {
      const nome = texto(c.nome, 60);
      if (!nome) return erro('Informe o nome do bairro.');
      if (await env.DB.prepare('SELECT id FROM bairros WHERE lower(nome) = lower(?)').bind(nome).first()) return erro('Já existe um bairro com esse nome.', 409);
      const r = await env.DB.prepare('INSERT INTO bairros (nome) VALUES (?)').bind(nome).run();
      return json({ ok: true, id: r.meta.last_row_id }, 201);
    }
    if (m === 'POST' && p === '/api/gestor/bairros/editar') {
      const id = inteiro(c.bairro_id), nome = texto(c.nome, 60);
      if (!id || !nome) return erro('Informe o bairro e o novo nome.');
      const atual = await env.DB.prepare('SELECT id FROM bairros WHERE id = ?').bind(id).first();
      if (!atual) return erro('Bairro não encontrado.', 404);
      if (await env.DB.prepare('SELECT id FROM bairros WHERE lower(nome) = lower(?) AND id <> ?').bind(nome, id).first()) return erro('Já existe outro bairro com esse nome.', 409);
      await env.DB.prepare('UPDATE bairros SET nome = ? WHERE id = ?').bind(nome, id).run();
      return ok();
    }
    if (m === 'POST' && p === '/api/gestor/bairros/excluir') {
      const id = inteiro(c.bairro_id);
      if (!id) return erro('Escolha o bairro para excluir.');
      const atual = await env.DB.prepare('SELECT id, nome FROM bairros WHERE id = ?').bind(id).first();
      if (!atual) return erro('Bairro não encontrado.', 404);
      const [lojasBairro, usuariosBairro] = await Promise.all([
        env.DB.prepare('SELECT COUNT(*) AS n FROM lojas WHERE bairro_id = ?').bind(id).first(),
        env.DB.prepare('SELECT COUNT(*) AS n FROM usuarios WHERE bairro_id = ?').bind(id).first(),
      ]);
      if (lojasBairro.n || usuariosBairro.n) return erro('Este bairro possui lojas ou usuários vinculados. Edite o nome ou transfira os cadastros antes de excluir.', 409);
      await env.DB.prepare('DELETE FROM bairros WHERE id = ?').bind(id).run();
      return ok();
    }

    if (m === 'GET' && p === '/api/gestor/resumo') {
      const n = await env.DB.prepare(
        `SELECT (SELECT COUNT(*) FROM lojas) AS lojas,
                (SELECT COUNT(*) FROM lojas WHERE aberta = 1 AND ativa = 1) AS abertas,
                (SELECT COUNT(*) FROM lojas WHERE ativa = 0) AS inativas,
                (SELECT COUNT(*) FROM lojas WHERE logo IS NULL OR logo = '') AS sem_logo,
                (SELECT COUNT(*) FROM entregadores) AS entregadores,
                (SELECT COUNT(*) FROM entregadores WHERE aprovado = 0) AS pendentes,
                (SELECT COUNT(*) FROM pedidos WHERE date(criado_em) = date('now')) AS pedidos_hoje`
      ).first();
      return ok({ resumo: n });
    }

    if (m === 'POST' && p === '/api/gestor/lojas') {
      const dono = validarPessoa(c.dono || {});
      if (dono.erro) return erro('Responsável: ' + dono.erro);
      const l = c.loja || {};
      const nomeLoja = texto(l.nome);
      const categoria = texto(l.categoria, 40);
      if (!nomeLoja || !categoria || !TIPOS_LOJA.includes(l.tipo)) return erro('Confira nome, categoria e tipo da loja.');
      if (!(await bairroExiste(env, l.bairro_id))) return erro('Bairro inválido.');
      const r = await env.DB.batch([
        await novoUsuarioStmt(env, { papel: 'comerciante', ...dono.dados, bairro_id: inteiro(l.bairro_id) }),
        env.DB.prepare(
          `INSERT INTO lojas (dono_id, bairro_id, nome, categoria, tipo, logo, trial_ate)
           VALUES (${SQL_ID_USUARIO}, ?, ?, ?, ?, ?, datetime('now','+7 days'))`
        ).bind(dono.dados.whatsapp, 'comerciante', inteiro(l.bairro_id), nomeLoja, categoria, l.tipo,
               l.logo ? texto(l.logo, 200) : null),
      ]);
      return json({ ok: true, loja_id: r[1].meta.last_row_id }, 201);
    }

    if (m === 'POST' && p === '/api/gestor/lojas/editar') {
      const id = inteiro(c.loja_id);
      const l = await env.DB.prepare('SELECT * FROM lojas WHERE id = ?').bind(id).first();
      if (!l) return erro('Loja não encontrada.', 404);
      const nomeLoja = texto(c.nome ?? l.nome);
      const categoria = texto(c.categoria ?? l.categoria, 40);
      const tipo = TIPOS_LOJA.includes(c.tipo) ? c.tipo : l.tipo;
      const bairroId = (await bairroExiste(env, c.bairro_id)) ? inteiro(c.bairro_id) : l.bairro_id;
      const plano = ['basico', 'destaque'].includes(c.plano) ? c.plano : l.plano;
      const taxa = c.taxa_entrega_centavos === undefined ? l.taxa_entrega_centavos : centavos(c.taxa_entrega_centavos);
      const minimo = c.pedido_minimo_centavos === undefined ? l.pedido_minimo_centavos : centavos(c.pedido_minimo_centavos);
      if (!nomeLoja || !categoria) return erro('Confira nome e categoria.');
      await env.DB.prepare(
        `UPDATE lojas SET nome = ?, categoria = ?, tipo = ?, bairro_id = ?, plano = ?,
           taxa_entrega_centavos = ?, pedido_minimo_centavos = ?, atualizado_em = datetime('now') WHERE id = ?`
      ).bind(nomeLoja, categoria, tipo, bairroId, plano, taxa, minimo, id).run();
      if (c.dono_nome) {
        await env.DB.prepare('UPDATE usuarios SET nome = ? WHERE id = ?').bind(texto(c.dono_nome), l.dono_id).run();
      }
      return ok();
    }

    if (m === 'POST' && p === '/api/gestor/lojas/ativa') {
      const id = inteiro(c.loja_id);
      const v = c.ativa === false || c.ativa === 0 ? 0 : 1;
      const r = await env.DB.prepare('UPDATE lojas SET ativa = ? WHERE id = ?').bind(v, id).run();
      if (!r.meta.changes) return erro('Loja não encontrada.', 404);
      return ok({ ativa: v });
    }

    if (m === 'POST' && p === '/api/gestor/lojas/senha') {
      const id = inteiro(c.loja_id);
      const l = await env.DB.prepare('SELECT * FROM lojas WHERE id = ?').bind(id).first();
      if (!l) return erro('Loja não encontrada.', 404);
      const nova = String(c.senha || '');
      if (nova.length < 6) return erro('A senha precisa ter 6 caracteres ou mais.');
      await trocarSenha(env, l.dono_id, nova);
      return ok();
    }

    if (m === 'POST' && p === '/api/gestor/lojas/excluir') {
      const id = inteiro(c.loja_id);
      const l = await env.DB.prepare('SELECT * FROM lojas WHERE id = ?').bind(id).first();
      if (!l) return erro('Loja não encontrada.', 404);
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM pedidos WHERE loja_id = ?').bind(id).first();
      if (n.n > 0) return erro('Esta loja já tem pedidos no histórico. Use Inativar para tirar ela do ar sem perder o histórico.', 409);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM produtos WHERE loja_id = ?').bind(id),
        env.DB.prepare('DELETE FROM servicos WHERE loja_id = ?').bind(id),
        env.DB.prepare('DELETE FROM horarios WHERE loja_id = ?').bind(id),
        env.DB.prepare('DELETE FROM mensagens WHERE loja_id = ?').bind(id),
        env.DB.prepare('DELETE FROM lojas WHERE id = ?').bind(id),
        env.DB.prepare('UPDATE usuarios SET ativo = 0 WHERE id = ?').bind(l.dono_id),
      ]);
      return ok();
    }

    if (m === 'POST' && p === '/api/gestor/lojas/logo') {
      const id = inteiro(c.loja_id);
      const url2 = c.logo ? texto(c.logo, 200) : null;
      const r = await env.DB.prepare("UPDATE lojas SET logo = ?, atualizado_em = datetime('now') WHERE id = ?").bind(url2, id).run();
      if (!r.meta.changes) return erro('Loja não encontrada.', 404);
      return ok({ logo: url2 });
    }

    if (m === 'GET' && p === '/api/gestor/entregadores') {
      const [colE, colU] = await Promise.all([env.DB.prepare('PRAGMA table_info(entregadores)').all(), env.DB.prepare('PRAGMA table_info(usuarios)').all()]);
      const extraE = (colE.results || []).map((x) => x.name).filter((n) => ['cpf','rg','nascimento','email','cep','rua','numero','complemento','bairro_nome','cidade','uf','referencia','modelo_veiculo','placa','cnh_numero','cnh_categoria','cnh_ear','bike_tipo','bike_bag','emergencia_nome','emergencia_tel','pix_tipo','pix_chave','documentos'].includes(n));
      const emailU = (colU.results || []).some((x) => x.name === 'email') ? 'u.email AS usuario_email' : "'' AS usuario_email";
      const joinE = extraE.length ? ', ' + extraE.map((n) => `e.${n}`).join(', ') : '';
      const r = await env.DB.prepare(
        `SELECT u.id, u.nome, u.whatsapp, u.bairro_id, ${emailU}, e.veiculo, e.origem, e.loja_id, e.aprovado, e.disponivel${joinE}, b.nome AS bairro, l.nome AS loja_nome
           FROM entregadores e JOIN usuarios u ON u.id = e.usuario_id
           LEFT JOIN bairros b ON b.id = u.bairro_id LEFT JOIN lojas l ON l.id = e.loja_id
          ORDER BY e.aprovado, u.nome`
      ).all();
      return ok({ entregadores: r.results });
    }

    if (m === 'GET' && p === '/api/gestor/bairros') {
      const r = await env.DB.prepare('SELECT id, nome FROM bairros ORDER BY nome').all();
      return ok({ bairros: r.results || [] });
    }

    if (m === 'POST' && p === '/api/gestor/entregadores') {
      const bairro = (await bairroExiste(env, c.bairro_id)) ? inteiro(c.bairro_id) : null;
      if (texto(c.nome,120).split(/\s+/).filter(Boolean).length < 2) return erro('Informe o nome completo do entregador.');
      if (!bairro) return erro('Escolha um bairro ativo.');
      const lojaId = inteiro(c.loja_id) || null;
      let r;
      if (lojaId) {
        const l = await env.DB.prepare('SELECT id, bairro_id FROM lojas WHERE id = ? AND ativa = 1').bind(lojaId).first();
        if (!l) return erro('Loja não encontrada ou inativa.',404);
        r = await criarEntregadorStmt(env,c,{bairro_id:l.bairro_id,loja_id:l.id,origem:'loja'});
      } else r = await criarEntregadorStmt(env,c,{bairro_id:bairro,loja_id:null,origem:'proprio'});
      if (r.erro) return erro(r.erro);
      await env.DB.prepare('UPDATE entregadores SET aprovado = ? WHERE usuario_id = ?').bind(c.aprovado === false || c.aprovado === 0 ? 0 : 1,r.usuario_id).run();
      return json({ ok: true, usuario_id: r.usuario_id }, 201);
    }

    if (m === 'POST' && p === '/api/gestor/entregadores/editar') {
      const id = inteiro(c.usuario_id);
      const u = await env.DB.prepare("SELECT nome, whatsapp, bairro_id FROM usuarios WHERE id = ? AND papel = 'entregador'").bind(id).first();
      const e = u && await env.DB.prepare('SELECT veiculo, loja_id FROM entregadores WHERE usuario_id = ?').bind(id).first();
      if (!u || !e) return erro('Entregador não encontrado.',404);
      const nome = texto(c.nome === undefined ? u.nome : c.nome,120), whatsapp = soDigitos(c.whatsapp === undefined ? u.whatsapp : c.whatsapp);
      if (nome.split(/\s+/).filter(Boolean).length < 2) return erro('Informe nome e sobrenome.');
      if (!whatsappValido(whatsapp)) return erro('WhatsApp inválido. Use DDD + número.');
      const dup = await env.DB.prepare("SELECT id FROM usuarios WHERE whatsapp = ? AND papel = 'entregador' AND id <> ?").bind(whatsapp,id).first();
      if (dup) return erro('Este WhatsApp já está cadastrado para outro entregador.',409);
      const colU = await usuarioColunas(env);
      if (c.email !== undefined && colU.has('email')) {
        const email = texto(c.email,120);
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erro('E-mail inválido.');
        await env.DB.prepare('UPDATE usuarios SET email = ? WHERE id = ?').bind(email || null,id).run();
      }
      await env.DB.prepare('UPDATE usuarios SET nome = ?, whatsapp = ? WHERE id = ?').bind(nome,whatsapp,id).run();
      if (c.veiculo !== undefined) {
        if (!VEICULOS.includes(c.veiculo)) return erro('Escolha moto ou bicicleta.');
        await env.DB.prepare('UPDATE entregadores SET veiculo = ? WHERE usuario_id = ?').bind(c.veiculo,id).run();
      }
      if (c.bairro_id !== undefined && await bairroExiste(env,c.bairro_id)) await env.DB.prepare('UPDATE usuarios SET bairro_id = ? WHERE id = ?').bind(inteiro(c.bairro_id),id).run();
      return ok({usuario_id:id,nome,whatsapp});
    }

    if (m === 'POST' && p === '/api/gestor/entregadores/aprovar') {
      const r = await env.DB.prepare('UPDATE entregadores SET aprovado = ? WHERE usuario_id = ?')
        .bind(c.aprovado === false || c.aprovado === 0 ? 0 : 1, inteiro(c.usuario_id)).run();
      if (!r.meta.changes) return erro('Entregador não encontrado.', 404);
      return ok();
    }

    if (m === 'POST' && p === '/api/gestor/entregadores/excluir') {
      const id = inteiro(c.usuario_id);
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM pedidos WHERE entregador_id = ?').bind(id).first();
      if (n.n > 0) return erro('Este entregador já tem entregas no histórico. Suspenda o cadastro em vez de excluir.', 409);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM entregadores WHERE usuario_id = ?').bind(id),
        env.DB.prepare('UPDATE usuarios SET ativo = 0 WHERE id = ?').bind(id),
      ]);
      return ok();
    }

    return erro('Rota não encontrada.', 404);
  }

  /* ---------- COMERCIANTE (o bloqueio por mensalidade já passou em extras) ---------- */
  if (p.startsWith('/api/comerciante/') || p === '/api/fotos') {
    const u = await exigir(req, env, 'comerciante');
    if (!u) return erro('Acesso negado.', 401);
    const loja = await lojaDoDono(env, u);
    if (!loja) return erro('Loja não encontrada.', 403);
    if (!loja.ativa) return erro('A loja está pausada pelo gestor do bairro.', 403);
    const c = m === 'POST' && p !== '/api/fotos' ? await lerCorpo(req) : {};




    if (p === '/api/fotos' && m === 'POST') return guardarFoto(req, env, loja.id);

    if (m === 'GET' && p === '/api/comerciante/loja') {
      const b = await env.DB.prepare('SELECT nome FROM bairros WHERE id = ?').bind(loja.bairro_id).first();
      return ok({ loja: Object.assign({}, loja, { bairro: b ? b.nome : '', assinatura: assinatura(loja) }) });
    }

    if (m === 'POST' && p === '/api/comerciante/loja') {
      const aberta = c.aberta === undefined ? loja.aberta : (c.aberta ? 1 : 0);
      const taxa = c.taxa_entrega_centavos === undefined ? loja.taxa_entrega_centavos : centavos(c.taxa_entrega_centavos);
      const minimo = c.pedido_minimo_centavos === undefined ? loja.pedido_minimo_centavos : centavos(c.pedido_minimo_centavos);
      const tempo = c.tempo_estimado === undefined ? loja.tempo_estimado : texto(c.tempo_estimado, 30);
      const logo = c.logo === undefined ? loja.logo : (c.logo ? texto(c.logo, 200) : null);
      await env.DB.prepare(
        `UPDATE lojas SET aberta = ?, taxa_entrega_centavos = ?, pedido_minimo_centavos = ?,
           tempo_estimado = ?, logo = ?, atualizado_em = datetime('now') WHERE id = ?`
      ).bind(aberta, taxa, minimo, tempo, logo, loja.id).run();
      return ok({ aberta, taxa_entrega_centavos: taxa, pedido_minimo_centavos: minimo, tempo_estimado: tempo, logo });
    }

    /* catálogo */
    if (m === 'GET' && p === '/api/comerciante/produtos') {
      const r = await env.DB.prepare(
        `SELECT p.id,p.nome,p.descricao,p.preco_centavos,p.unidade,p.foto,p.ativo,c.controla_estoque,c.estoque,c.variacoes_json,c.adicionais_json FROM produtos p LEFT JOIN produto_config c ON c.produto_id=p.id WHERE p.loja_id = ? ORDER BY p.ativo DESC,p.id DESC`
      ).bind(loja.id).all();
      return ok({ produtos: r.results });
    }
    if (m === 'POST' && p === '/api/comerciante/produtos') {
      const nome = texto(c.nome);
      const preco = centavos(c.preco_centavos);
      if (!nome) return erro('Informe o nome do item.');
      const r = await env.DB.prepare(
        'INSERT INTO produtos (loja_id, nome, descricao, preco_centavos, unidade, foto) VALUES (?,?,?,?,?,?)'
      ).bind(loja.id, nome, texto(c.descricao, 200), preco, texto(c.unidade, 12) || 'un', c.foto || null).run();
      const lista=(v)=>Array.isArray(v)?v.map(x=>texto(x,80)).filter(Boolean).slice(0,30):String(v||'').split(',').map(x=>texto(x,80)).filter(Boolean).slice(0,30);
      await env.DB.prepare('INSERT INTO produto_config (produto_id,controla_estoque,estoque,variacoes_json,adicionais_json) VALUES (?,?,?,?,?)').bind(r.meta.last_row_id,c.controla_estoque?1:0,Math.max(0,inteiro(c.estoque)),JSON.stringify(lista(c.variacoes)),JSON.stringify(lista(c.adicionais))).run();
      return json({ ok: true, produto_id: r.meta.last_row_id }, 201);
    }
    if (m === 'POST' && p === '/api/comerciante/produtos/editar') {
      const id = inteiro(c.produto_id);
      const p0 = await env.DB.prepare('SELECT * FROM produtos WHERE id = ? AND loja_id = ?').bind(id, loja.id).first();
      if (!p0) return erro('Item não encontrado.', 404);
      await env.DB.prepare('UPDATE produtos SET nome = ?, descricao = ?, preco_centavos = ?, unidade = ?, foto = ? WHERE id = ?')
        .bind(texto(c.nome ?? p0.nome), texto(c.descricao ?? p0.descricao, 200),
              c.preco_centavos === undefined ? p0.preco_centavos : centavos(c.preco_centavos),
              texto(c.unidade ?? p0.unidade, 12) || 'un',
              c.foto === undefined ? p0.foto : (c.foto || null), id).run();
      if(c.controla_estoque!==undefined||c.estoque!==undefined||c.variacoes!==undefined||c.adicionais!==undefined){
        const lista=(v)=>Array.isArray(v)?v.map(x=>texto(x,80)).filter(Boolean).slice(0,30):String(v||'').split(',').map(x=>texto(x,80)).filter(Boolean).slice(0,30);
        await env.DB.prepare(`INSERT INTO produto_config (produto_id,controla_estoque,estoque,variacoes_json,adicionais_json) VALUES (?,?,?,?,?) ON CONFLICT(produto_id) DO UPDATE SET controla_estoque=excluded.controla_estoque,estoque=excluded.estoque,variacoes_json=excluded.variacoes_json,adicionais_json=excluded.adicionais_json,atualizado_em=datetime('now')`).bind(id,c.controla_estoque?1:0,Math.max(0,inteiro(c.estoque)),JSON.stringify(lista(c.variacoes)),JSON.stringify(lista(c.adicionais))).run();
      }
      return ok();
    }
    if (m === 'POST' && p === '/api/comerciante/produtos/ativo') {
      const r = await env.DB.prepare('UPDATE produtos SET ativo = ? WHERE id = ? AND loja_id = ?')
        .bind(c.ativo ? 1 : 0, inteiro(c.produto_id), loja.id).run();
      if (!r.meta.changes) return erro('Item não encontrado.', 404);
      return ok();
    }
    if (m === 'POST' && p === '/api/comerciante/produtos/excluir') {
      const id = inteiro(c.produto_id);
      const usado = await env.DB.prepare('SELECT COUNT(*) AS n FROM pedido_itens WHERE produto_id = ?').bind(id).first();
      if (usado.n > 0) {
        await env.DB.prepare('UPDATE produtos SET ativo = 0 WHERE id = ? AND loja_id = ?').bind(id, loja.id).run();
        return ok({ pausado: true, aviso: 'Este item já tem pedidos no histórico. Ele foi pausado em vez de apagado.' });
      }
      const r = await env.DB.prepare('DELETE FROM produtos WHERE id = ? AND loja_id = ?').bind(id, loja.id).run();
      if (!r.meta.changes) return erro('Item não encontrado.', 404);
      return ok();
    }

    /* serviços e horários */
    if (m === 'GET' && p === '/api/comerciante/servicos') {
      const r = await env.DB.prepare('SELECT id, nome, preco_centavos, duracao_min FROM servicos WHERE loja_id = ? ORDER BY id').bind(loja.id).all();
      return ok({ servicos: r.results });
    }
    if (m === 'POST' && p === '/api/comerciante/servicos') {
      const nome = texto(c.nome);
      if (!nome) return erro('Informe o nome do serviço.');
      const r = await env.DB.prepare('INSERT INTO servicos (loja_id, nome, preco_centavos, duracao_min) VALUES (?,?,?,?)')
        .bind(loja.id, nome, centavos(c.preco_centavos), inteiro(c.duracao_min, 30) || 30).run();
      return json({ ok: true, servico_id: r.meta.last_row_id }, 201);
    }
    if (m === 'POST' && p === '/api/comerciante/servicos/editar') {
      const id = inteiro(c.servico_id);
      const s0 = await env.DB.prepare('SELECT * FROM servicos WHERE id = ? AND loja_id = ?').bind(id, loja.id).first();
      if (!s0) return erro('Serviço não encontrado.', 404);
      await env.DB.prepare('UPDATE servicos SET nome = ?, preco_centavos = ?, duracao_min = ? WHERE id = ?')
        .bind(texto(c.nome ?? s0.nome),
              c.preco_centavos === undefined ? s0.preco_centavos : centavos(c.preco_centavos),
              c.duracao_min === undefined ? s0.duracao_min : (inteiro(c.duracao_min, 30) || 30), id).run();
      return ok();
    }
    if (m === 'POST' && p === '/api/comerciante/servicos/excluir') {
      const id = inteiro(c.servico_id);
      const usado = await env.DB.prepare('SELECT COUNT(*) AS n FROM agendamentos WHERE servico_id = ?').bind(id).first();
      if (usado.n > 0) return erro('Este serviço já tem agendamentos. Ele não pode ser apagado.', 409);
      const r = await env.DB.prepare('DELETE FROM servicos WHERE id = ? AND loja_id = ?').bind(id, loja.id).run();
      if (!r.meta.changes) return erro('Serviço não encontrado.', 404);
      return ok();
    }
    if (m === 'GET' && p === '/api/comerciante/horarios') {
      const r = await env.DB.prepare('SELECT horario FROM horarios WHERE loja_id = ? ORDER BY horario').bind(loja.id).all();
      return ok({ horarios: r.results.map((h) => h.horario) });
    }
    if (m === 'POST' && p === '/api/comerciante/horarios') {
      const lista = (Array.isArray(c.horarios) ? c.horarios : [])
        .map((h) => texto(h, 5)).filter((h) => /^\d{2}:\d{2}$/.test(h));
      if (!lista.length) return erro('Informe ao menos um horário no formato 09:00.');
      await env.DB.batch([
        env.DB.prepare('DELETE FROM horarios WHERE loja_id = ?').bind(loja.id),
        ...lista.map((h) => env.DB.prepare('INSERT INTO horarios (loja_id, horario) VALUES (?,?)').bind(loja.id, h)),
      ]);
      return ok({ horarios: lista });
    }

    /* status do pedido (a regra de pagamento confirmado já foi checada em extras) */
    if (m === 'POST' && p === '/api/comerciante/pedidos/status') {
      const pedido = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ? AND loja_id = ?')
        .bind(inteiro(c.pedido_id), loja.id).first();
      if (!pedido) return erro('Pedido não encontrado.', 404);
      return avancarPedido(env, pedido, texto(c.status, 30), { codigo: c.codigo, deQuem: 'loja' }, ctx);
    }

    /* Cancelar/excluir já foram resolvidos na camada de extras, que recebe o
       corpo original da requisição. Não duplicar aqui. */

    /* agenda */
    if (m === 'GET' && p === '/api/comerciante/agendamentos') {
      const r = await env.DB.prepare(
        `SELECT a.id, a.dia, a.horario, a.preco_centavos, a.status, u.nome AS cliente_nome, u.whatsapp AS cliente_whatsapp,
                s.nome AS servico_nome
           FROM agendamentos a JOIN usuarios u ON u.id = a.cliente_id
           LEFT JOIN servicos s ON s.id = a.servico_id
          WHERE a.loja_id = ? ORDER BY a.dia, a.horario`
      ).bind(loja.id).all();
      return ok({ agendamentos: r.results });
    }
    if (m === 'POST' && p === '/api/comerciante/agendamentos/status') {
      const status = texto(c.status, 20);
      if (!['Confirmado', 'Atendido', 'Cancelado'].includes(status)) return erro('Status inválido.');
      const r = await env.DB.prepare('UPDATE agendamentos SET status = ? WHERE id = ? AND loja_id = ?')
        .bind(status, inteiro(c.agendamento_id), loja.id).run();
      if (!r.meta.changes) return erro('Agendamento não encontrado.', 404);
      return ok({ status });
    }

    /* equipe da loja */
    if (m === 'GET' && p === '/api/comerciante/entregadores') {
      const colU = await usuarioColunas(env);
      const email = colU.has('email') ? 'u.email' : "''";
      const r = await env.DB.prepare(
        `SELECT u.id, u.nome, u.whatsapp, ${email} AS email, e.veiculo, e.aprovado, e.disponivel
           FROM entregadores e JOIN usuarios u ON u.id = e.usuario_id
          WHERE e.loja_id = ? ORDER BY u.nome`
      ).bind(loja.id).all();
      return ok({ entregadores: r.results });
    }
    if (m === 'POST' && p === '/api/comerciante/entregadores') {
      const r = await criarEntregadorStmt(env, c, { bairro_id: loja.bairro_id, loja_id: loja.id, origem: 'loja' });
      if (r.erro) return erro(r.erro);
      return json({ ok: true, usuario_id: r.usuario_id }, 201);
    }
    if (m === 'POST' && p === '/api/comerciante/entregadores/editar') {
      const id = inteiro(c.usuario_id), e = await env.DB.prepare('SELECT usuario_id FROM entregadores WHERE usuario_id = ? AND loja_id = ?').bind(id,loja.id).first();
      const u = e && await env.DB.prepare('SELECT nome, whatsapp FROM usuarios WHERE id = ? AND papel = \'entregador\'').bind(id).first();
      if (!u) return erro('Entregador não encontrado nesta loja.',404);
      const nome = texto(c.nome === undefined ? u.nome : c.nome,120), whatsapp = soDigitos(c.whatsapp === undefined ? u.whatsapp : c.whatsapp);
      if (nome.split(/\s+/).filter(Boolean).length < 2) return erro('Informe o nome completo.');
      if (!whatsappValido(whatsapp)) return erro('WhatsApp inválido.');
      const dup = await env.DB.prepare("SELECT id FROM usuarios WHERE whatsapp = ? AND papel = 'entregador' AND id <> ?").bind(whatsapp,id).first();
      if (dup) return erro('Este WhatsApp já está em uso.',409);
      await env.DB.prepare('UPDATE usuarios SET nome = ?, whatsapp = ? WHERE id = ?').bind(nome,whatsapp,id).run();
      return ok({usuario_id:id,nome,whatsapp});
    }
    if (m === 'POST' && p === '/api/comerciante/entregadores/ativo') {
      const r = await env.DB.prepare('UPDATE entregadores SET aprovado = ? WHERE usuario_id = ? AND loja_id = ?')
        .bind(c.ativo ? 1 : 0, inteiro(c.usuario_id), loja.id).run();
      if (!r.meta.changes) return erro('Entregador não encontrado.', 404);
      return ok();
    }

    return erro('Rota não encontrada.', 404);
  }

  /* ---------- ENTREGADOR (ganhos e minhas ficam em extras) ---------- */
  if (p.startsWith('/api/entregador/')) {
    const u = await exigir(req, env, 'entregador');
    if (!u) return erro('Acesso negado.', 401);
    const e = await env.DB.prepare('SELECT * FROM entregadores WHERE usuario_id = ?').bind(u.id).first();
    if (!e) return erro('Cadastro de entregador não encontrado.', 403);
    const c = m === 'POST' ? await lerCorpo(req) : {};

    if (m === 'POST' && p === '/api/entregador/disponivel') {
      // atualizado_em não existe em todas as instalações: só usa quando houver.
      const colE = await env.DB.prepare('PRAGMA table_info(entregadores)').all();
      const temAtualizado = new Set((colE.results || []).map((x) => x.name)).has('atualizado_em');
      const sql = `UPDATE entregadores SET disponivel = ?${temAtualizado ? ", atualizado_em = datetime('now')" : ''} WHERE usuario_id = ?`;
      await env.DB.prepare(sql).bind(c.disponivel ? 1 : 0, u.id).run();
      return ok({ disponivel: c.disponivel ? 1 : 0 });
    }

    if (m === 'GET' && p === '/api/entregador/corridas') {
      if (!e.aprovado) return erro('Seu cadastro ainda não foi aprovado pelo gestor.', 403);
      const filtroLoja = e.loja_id ? 'AND p.loja_id = ?' : 'AND l.bairro_id = ?';
      const alvo = e.loja_id || u.bairro_id;
      const colunas = await pedidoColunas(env);
      const det = ['referencia','cor_casa'].filter((k) => colunas.has(k)).map((k) => `p.${k}`).join(', ');
      const r = await env.DB.prepare(
        `SELECT p.id, p.status, p.endereco, ${det ? det + ',' : ''} p.total_centavos, p.taxa_centavos, p.taxa_entregador_centavos,
                p.pagamento, p.pagamento_status, p.troco_para_centavos, p.criado_em,
                l.nome AS loja_nome, l.logo AS loja_logo, l.categoria AS loja_categoria, u.nome AS cliente_nome
           FROM pedidos p JOIN lojas l ON l.id = p.loja_id JOIN usuarios u ON u.id = p.cliente_id
          WHERE p.entregador_id IS NULL AND p.entrega = 'entrega' AND p.status IN ('Em Preparo','Saiu para Entrega')
            AND COALESCE(p.pagamento_status, 'informado') <> 'recusado'
            AND (p.pagamento = 'Dinheiro' OR p.pagamento_status = 'confirmado')
            AND l.ativa = 1 ${filtroLoja} ORDER BY p.id`
      ).bind(alvo).all();
      if (!colunas.has('referencia')) r.results.forEach((x) => { x.referencia = ''; });
      if (!colunas.has('cor_casa')) r.results.forEach((x) => { x.cor_casa = ''; });
      return ok({ corridas: r.results });
    }

    if (m === 'POST' && p === '/api/entregador/aceitar') {
      if (!e.aprovado) return erro('Seu cadastro ainda não foi aprovado pelo gestor.', 403);
      const id = inteiro(c.pedido_id);
      const pedido = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ?').bind(id).first();
      if (!pedido) return erro('Corrida não encontrada.', 404);
      if (pedido.status === 'Concluído') return erro('Essa corrida já foi finalizada.', 409);
      if (pedido.entregador_id) return erro('Outro entregador já pegou essa corrida.', 409);
      if (pedido.entrega !== 'entrega' || !['Em Preparo','Saiu para Entrega'].includes(pedido.status)) return erro('Essa corrida ainda não está liberada pela loja.', 409);
      if (pedido.pagamento_status === 'recusado') return erro('Pagamento recusado. A loja precisa revisar o pedido antes de liberar a entrega.', 409);
      if (pedido.pagamento !== 'Dinheiro' && pedido.pagamento_status !== 'confirmado') return erro('A loja precisa confirmar o pagamento antes de liberar a entrega.', 409);
      const filtroLoja = e.loja_id ? pedido.loja_id === e.loja_id : (await env.DB.prepare('SELECT bairro_id FROM lojas WHERE id = ? AND ativa = 1').bind(pedido.loja_id).first())?.bairro_id === u.bairro_id;
      if (!filtroLoja) return erro('Esse pedido não pertence à sua loja ou bairro.', 403);
      // aceito_em é opcional: a atribuição da corrida não pode falhar por causa dela.
      const colP = await pedidoColunas(env);
      const sets = ['entregador_id = ?'];
      if (colP.has('aceito_em')) sets.push("aceito_em = datetime('now')");
      if (colP.has('atualizado_em')) sets.push("atualizado_em = datetime('now')");
      const r = await env.DB.prepare(
        `UPDATE pedidos SET ${sets.join(', ')} WHERE id = ? AND entregador_id IS NULL AND status IN ('Em Preparo','Saiu para Entrega')`
      ).bind(u.id, id).run();
      if (!r.meta.changes) return erro('Outro entregador já pegou essa corrida.', 409);
      const dono = await env.DB.prepare('SELECT dono_id FROM lojas WHERE id = ?').bind(pedido.loja_id).first();
      emSegundoPlano(ctx, () => Promise.all([
        notificarPush(env, 'cliente', 'pedidos', { title: 'Entregador aceitou', body: 'O entregador aceitou o pedido #' + id + '.', url: 'index.html', tag: 'pedido-' + id }, [pedido.cliente_id]),
        dono ? notificarPush(env, 'comerciante', 'pedidos', { title: 'Entregador a caminho', body: 'Um entregador aceitou o pedido #' + id + '.', url: 'loja.html', tag: 'pedido-' + id }, [dono.dono_id]) : Promise.resolve(),
      ]));
      return ok({ pedido_id: id });
    }

    if (m === 'POST' && p === '/api/entregador/status') {
      const pedido = await env.DB.prepare('SELECT * FROM pedidos WHERE id = ? AND entregador_id = ?')
        .bind(inteiro(c.pedido_id), u.id).first();
      if (!pedido) return erro('Corrida não encontrada com você.', 404);
      const novo = texto(c.status, 30);
      if (novo !== 'Saiu para Entrega' && novo !== 'Concluído') return erro('O entregador só marca "Saiu para Entrega" ou "Concluído".');
      if (novo === 'Concluído' && pedido.entrega === 'entrega' && soDigitos(c.codigo) !== pedido.codigo_entrega)
        return erro('Código de entrega incorreto. Peça o código de 4 dígitos ao cliente.', 403);
      return avancarPedido(env, pedido, novo, { codigo: c.codigo, deQuem: 'entregador' }, ctx);
    }

    return erro('Rota não encontrada.', 404);
  }

  return erro('Rota não encontrada.', 404);
}

/* ======================================================================
   MOTOR DE AUTOMAÇÕES (v0.6)
   Um único Cron Trigger acorda o Worker; as regras moram no código e o
   estado fica no D1. Idempotência garantida por automacao_execucoes.chave
   (UNIQUE), então rodar duas vezes no mesmo dia não duplica aviso.

   Fuso: o Cron roda em UTC. Toda decisão de calendário é feita convertendo
   o instante para America/Sao_Paulo com Intl antes de comparar com datas
   gravadas no banco, que também são UTC.
   ====================================================================== */
const TZ_BR = 'America/Sao_Paulo';
const calendarioBR = (d) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ_BR, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
// Data-calendário de um instante, já no fuso de Brasília, no formato AAAAMMDD para contas de dia.
const diaBR = (d) => calendarioBR(d).replace(/-/g, '');
const diaBRdeSql = (s) => (s ? diaBR(new Date(String(s).replace(' ', 'T') + 'Z')) : null);
const diasEntre = (a, b) => {
  const p = (x) => Date.UTC(+x.slice(0, 4), +x.slice(4, 6) - 1, +x.slice(6, 8));
  return Math.round((p(a) - p(b)) / 864e5);
};

const MARCOS_TRIAL = [3, 1, 0, -1, -3, -7];
const MARCOS_ASSINATURA = [7, 3, 1, 0, -1, -3, -7];

async function executarAutomacoes(env, agora = new Date()) {
  const hoje = diaBR(agora);
  const feitos = [];

  const abandonados = await env.DB.prepare(
    `SELECT usuario_id, loja_id, itens FROM push_carrinhos
      WHERE notificado_em IS NULL AND atualizado_em <= datetime('now', '-1 hour') LIMIT 100`
  ).all();
  await Promise.all((abandonados.results || []).map(async (c) => {
    await notificarPush(env, 'cliente', 'reengajamento', {
      title: 'Sua sacola ficou no app',
      body: c.itens === 1 ? 'Seu item ainda pode estar disponível. Volte para concluir o pedido.' : `Sua sacola com ${c.itens} itens ainda está esperando por você.`,
      url: 'index.html', tag: 'carrinho-' + c.usuario_id,
    }, [c.usuario_id]);
    await env.DB.prepare('UPDATE push_carrinhos SET notificado_em = datetime(\'now\') WHERE usuario_id = ? AND notificado_em IS NULL').bind(c.usuario_id).run();
  }));
  if (abandonados.results && abandonados.results.length) feitos.push('push_carrinhos_abandonados:' + abandonados.results.length);

  const lojas = await env.DB.prepare(
    `SELECT id, nome, dono_id, pacote, trial_ate, assinatura_ate, aberta FROM lojas WHERE ativa = 1`
  ).all();

  for (const l of lojas.results) {
    for (const tipo of ['trial', 'assinatura']) {
      const venc = tipo === 'trial' ? l.trial_ate : l.assinatura_ate;
      if (!venc) continue;

      const diaVenc = diaBRdeSql(venc);
      const dias = diasEntre(diaVenc, hoje); // >0 futuro, 0 hoje, <0 já passou
      const marcos = tipo === 'trial' ? MARCOS_TRIAL : MARCOS_ASSINATURA;
      if (!marcos.includes(dias)) continue;

      // A chave amarra loja + tipo + data de vencimento + marco, então o mesmo aviso
      // nunca é enviado duas vezes — nem se o Cron repetir, nem no dia seguinte.
      const chave = `plano:${l.id}:${tipo}:${diaVenc}:${dias}`;

      // Reserva a chave ANTES de enviar qualquer aviso. Se outra execução (botão + Cron)
      // já gravou esta chave, o INSERT OR IGNORE devolve changes = 0 e nada é duplicado.
      // A UNIQUE em automacao_execucoes.chave é o que garante isso, não uma checagem prévia.
      const reserva = await env.DB.prepare(
        `INSERT OR IGNORE INTO automacao_execucoes (automacao, chave, alvo_id, resultado, detalhe)
         VALUES ('vencimento_plano', ?, ?, 'concluida', ?)`
      ).bind(chave, l.id, `${tipo} vence em dia ${diaVenc} (${dias} dias do vencimento)`).run();
      if (!reserva.meta.changes) continue;

      const nomePlano = tipo === 'trial' ? 'teste gratuito' : 'assinatura';
      const titulo =
        dias < 0 ? `Seu ${nomePlano} venceu` :
        dias === 0 ? `Seu ${nomePlano} vence hoje` :
        `Seu ${nomePlano} vence em ${dias} dia${dias === 1 ? '' : 's'}`;
      const dataBr = diaVenc.slice(6, 8) + '/' + diaVenc.slice(4, 6) + '/' + diaVenc.slice(0, 4);
      const texto =
        dias < 0
          ? `O período terminou em ${dataBr}. Fale com o gestor para regularizar e manter a loja visível no app.`
          : `O período termina em ${dataBr}. Fale com o gestor para renovar e não perder a vitrine.`;

      await env.DB.batch([
        env.DB.prepare(
          `INSERT OR IGNORE INTO notificacoes (usuario_id, tipo, titulo, texto, link, dedupe_key)
           VALUES (?, 'plano', ?, ?, 'loja.html', ?)`
        ).bind(l.dono_id, titulo, texto, chave),
        env.DB.prepare(
          `INSERT INTO mensagens (loja_id, de, texto) VALUES (?, 'gestor', ?)`
        ).bind(l.id, `[Automático] ${titulo}. ${texto}`),
      ]);
      feitos.push({ automacao: 'vencimento_plano', loja: l.nome, loja_id: l.id, marco: dias });
    }
    // Loja aberta sem sinal de movimento há dias: registra observação sem alterar o estado da loja.
    if (l.aberta) {
      const chave = `loja_aberta:${l.id}:${hoje}`;
      const ultimo = await env.DB.prepare(
        `SELECT MAX(criado_em) AS u FROM pedidos WHERE loja_id = ?`
      ).bind(l.id).first();
      const diasSemPedido = ultimo && ultimo.u ? diasEntre(hoje, diaBRdeSql(ultimo.u)) : null;
      if (diasSemPedido !== null && diasSemPedido >= 7) {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO automacao_execucoes (automacao, chave, alvo_id, resultado, detalhe)
           VALUES ('loja_sem_movimento', ?, ?, 'observada', ?)`
        ).bind(chave, l.id, `aberta há ${diasSemPedido} dias sem pedido`).run();
      }
    }
  }

  return {
    data_local: calendarioBR(agora),
    hora_local: new Intl.DateTimeFormat('pt-BR', { timeZone: TZ_BR, hour: '2-digit', minute: '2-digit', hour12: false }).format(agora),
    processadas: feitos.length,
    execucoes: feitos,
  };
}

export { executarAutomacoes };

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(executarAutomacoes(env).catch((e) => console.error('[Automacoes]', e)));
  },
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    try {
      const barrado = await exigirSenhaPix(req, env);
      if (barrado) return barrado;
      return await rotear(req, env, ctx);
    } catch (e) {
      const msg = String((e && e.message) || e);
      if (msg.includes('UNIQUE')) return erro('Esse WhatsApp já está cadastrado para este papel.', 409);
      console.error('[Worker v0.4][dispatch]', e);
      if (new URL(req.url).pathname === '/api/comerciante/pedidos/cancelar') {
        return erro('Erro interno ao cancelar. Código CANCEL_DISPATCH — consulte o log do Worker.', 500);
      }
      return erro('Erro interno.', 500);
    }
  },
};
