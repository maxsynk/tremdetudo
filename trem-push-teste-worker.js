/* ======================================================================
   trem-push-teste-worker.js - envio de Web Push com VAPID (Cloudflare Worker)
   Serve para DUAS coisas:
   1) Diagnosticar: publique como Worker separado e teste o envio com um
      aparelho real (rota POST /teste). Se a resposta vier "enviadas: 1",
      a criptografia e o VAPID estão certos.
   2) Corrigir: copie a função enviarPushLista (e as auxiliares) para o seu
      Worker principal e chame-a nas rotas que criam mensagem ou aviso.

   VARIÁVEIS DO WORKER (Settings > Variables and Secrets):
     VAPID_PUBLIC_KEY   texto com a chave pública (87 caracteres, começa com B)
     VAPID_PRIVATE_KEY  segredo com a chave privada em base64url (43 caracteres)
        ou VAPID_PRIVATE_JWK com o JSON JWK da chave privada
     VAPID_SUBJECT      mailto:seuemail@exemplo.com
     PUSH_DEBUG_TOKEN   (só no Worker de teste) um segredo seu, ex.: trem123

   COMO TESTAR (PowerShell), depois de publicar:
     $b = @{ endpoint = "https://fcm.googleapis.com/..."; keys = @{ p256dh = "..."; auth = "..." } } | ConvertTo-Json -Depth 5
     Invoke-RestMethod -Method Post -Uri "https://trem-push-teste.SEUSUBDOMINIO.workers.dev/teste" -Headers @{ "x-debug-token" = "trem123" } -ContentType "application/json" -Body $b
   ====================================================================== */

const enc = new TextEncoder();

function b64uToBytes(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64u(buf) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function concat(...partes) {
  let n = 0;
  partes.forEach((p) => { n += p.length; });
  const out = new Uint8Array(n);
  let o = 0;
  partes.forEach((p) => { out.set(p, o); o += p.length; });
  return out;
}

/* ---------- chave privada: aceita os dois formatos ---------- */
function chavePrivada(env) {
  let jwk = env.VAPID_PRIVATE_JWK;
  if (jwk) {
    try { return typeof jwk === 'string' ? JSON.parse(jwk) : jwk; }
    catch (_) { throw new Error('VAPID_PRIVATE_JWK não é um JSON válido.'); }
  }
  const raw = env.VAPID_PRIVATE_KEY;
  if (!raw) throw new Error('Falta VAPID_PRIVATE_KEY (ou VAPID_PRIVATE_JWK) nas variáveis do Worker.');
  const pub = b64uToBytes(env.VAPID_PUBLIC_KEY || '');
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('VAPID_PUBLIC_KEY inválida: precisa ter 65 bytes (87 caracteres em base64url, começando com B).');
  const d = b64uToBytes(raw);
  if (d.length !== 32) throw new Error('VAPID_PRIVATE_KEY inválida: precisa ter 32 bytes (43 caracteres em base64url).');
  return { kty: 'EC', crv: 'P-256', x: bytesToB64u(pub.slice(1, 33)), y: bytesToB64u(pub.slice(33, 65)), d: bytesToB64u(d) };
}
function chavePublicaB64u(env, jwk) {
  if (env.VAPID_PUBLIC_KEY) return env.VAPID_PUBLIC_KEY;
  if (jwk && jwk.x && jwk.y) return bytesToB64u(concat(new Uint8Array([4]), b64uToBytes(jwk.x), b64uToBytes(jwk.y)));
  throw new Error('Falta VAPID_PUBLIC_KEY nas variáveis do Worker.');
}

/* ---------- cabeçalho VAPID (RFC 8292) ---------- */
async function cabecalhoVapid(endpoint, env) {
  const jwk = chavePrivada(env);
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d, ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']
  );
  const header = bytesToB64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = bytesToB64u(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: env.VAPID_SUBJECT || 'mailto:admin@exemplo.com'
  })));
  const assinatura = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(header + '.' + payload));
  return { Authorization: 'vapid t=' + header + '.' + payload + '.' + bytesToB64u(assinatura) + ', k=' + chavePublicaB64u(env, jwk) };
}

/* ---------- criptografia aes128gcm (RFC 8291) ---------- */
async function hkdf(salt, ikm, info, tamanho) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, tamanho * 8));
}
async function criptografar(texto, p256dh, auth) {
  const uaPub = b64uToBytes(p256dh);
  const authSecret = b64uToBytes(auth);
  if (uaPub.length !== 65 || uaPub[0] !== 4) throw new Error('chave p256dh da inscrição inválida');
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, par.privateKey, 256));

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPub, asPub);
  const ikm = await hkdf(authSecret, segredo, keyInfo, 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const cabecalho = concat(salt, new Uint8Array([0, 0, 0x10, 0]), new Uint8Array([asPub.length]), asPub);
  const cekKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const cifra = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: cabecalho, tagLength: 128 }, cekKey, enc.encode(texto)
  ));
  return concat(cabecalho, cifra);
}

/* ---------- envio ---------- */
async function enviarUma(insc, aviso, env) {
  const endpoint = insc && insc.endpoint;
  const keys = (insc && insc.keys) || {};
  if (!endpoint || !keys.p256dh || !keys.auth) {
    return { ok: false, status: 0, erro: 'inscrição sem endpoint, p256dh ou auth' };
  }
  const corpo = await criptografar(JSON.stringify({
    title: aviso.title || 'Trem de Tudo',
    body: aviso.body || 'Há novidades no seu bairro.',
    url: aviso.url || './index.html',
    tag: aviso.tag,
    image: aviso.image
  }), keys.p256dh, keys.auth);
  const vapid = await cabecalhoVapid(endpoint, env);
  const r = await fetch(endpoint, {
    method: 'POST',
    headers: Object.assign({
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      'TTL': '86400',
      'Urgency': 'high'
    }, vapid),
    body: corpo
  });
  const detalhe = r.status >= 400 ? (await r.text()).slice(0, 200) : '';
  return {
    ok: r.status >= 200 && r.status < 300,
    status: r.status,
    morta: r.status === 404 || r.status === 410,
    erro: detalhe || undefined
  };
}

/* Copie esta função para o Worker principal.
   inscricoes: lista de { endpoint, keys: { p256dh, auth } } vindas do banco. */
export async function enviarPushLista(inscricoes, aviso, env) {
  const out = { enviadas: 0, falhas: 0, mortas: [], detalhes: [] };
  for (const insc of inscricoes || []) {
    try {
      const r = await enviarUma(insc, aviso, env);
      if (r.ok) out.enviadas++;
      else out.falhas++;
      if (r.morta) out.mortas.push(insc.endpoint);
      out.detalhes.push({ endpoint: String(insc.endpoint || '').slice(0, 70), status: r.status, erro: r.erro });
    } catch (e) {
      out.falhas++;
      out.detalhes.push({ endpoint: String(insc.endpoint || '').slice(0, 70), status: 0, erro: String((e && e.message) || e) });
    }
  }
  return out;
}

/* ---------- Worker de teste ---------- */
function json(dados, status) {
  return new Response(JSON.stringify(dados, null, 2), {
    status: status || 200,
    headers: { 'content-type': 'application/json; charset=utf-8' }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/chave-publica') {
        return json({ chave_publica: env.VAPID_PUBLIC_KEY || null });
      }
      if (url.pathname === '/teste' && request.method === 'POST') {
        if (!env.PUSH_DEBUG_TOKEN || request.headers.get('x-debug-token') !== env.PUSH_DEBUG_TOKEN) {
          return json({ erro: 'token de diagnóstico inválido ou ausente' }, 401);
        }
        const body = await request.json();
        const inscricoes = body.inscricoes || [body];
        const r = await enviarPushLista(inscricoes, {
          title: body.title || 'Teste Trem de Tudo',
          body: body.body || 'Se você está vendo isto, o Push funciona.',
          url: body.url || './index.html'
        }, env);
        return json(r);
      }
      return json({ ok: true, uso: 'GET /chave-publica  |  POST /teste com header x-debug-token' });
    } catch (e) {
      return json({ erro: String((e && e.message) || e) }, 500);
    }
  }
};
