// Trem de Tudo · reduz a foto REAL do produto no celular, antes de enviar.
// A foto é a original do lojista, só menor: quadrada, sem cortar nada,
// com sobras em branco quando a foto não é quadrada. Sai em WebP (ou JPEG
// se o aparelho não gerar WebP) com no máximo ~120 KB.
//
// Uso (nos apps, como módulo):
//   import { enviarFoto } from './comprimir-foto.js';
//   const r = await enviarFoto(arquivoDoInput, 'https://SEU-WORKER.workers.dev', token);
//   // r.chave e r.url vão para o cadastro do produto

export async function comprimirFoto(arquivo, { lado = 600, maxBytes = 120 * 1024 } = {}) {
  if (!arquivo || !String(arquivo.type).startsWith('image/')) throw new Error('Escolha uma imagem.');
  const img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  let ladoAtual = lado;
  let qualidade = 0.75;
  let blob = null;
  for (let i = 0; i < 8; i++) {
    blob = await desenhar(img, ladoAtual, qualidade);
    if (blob.size <= maxBytes) break;
    if (qualidade > 0.45) qualidade -= 0.1;
    else ladoAtual = Math.round(ladoAtual * 0.85);
  }
  if (img.close) img.close();
  if (!blob || blob.size > maxBytes) throw new Error('Não consegui reduzir essa foto. Tente outra.');
  return blob;
}

async function desenhar(img, lado, qualidade) {
  const canvas = document.createElement('canvas');
  canvas.width = lado;
  canvas.height = lado;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, lado, lado);
  const escala = Math.min(1, lado / img.width, lado / img.height);
  const w = Math.round(img.width * escala);
  const h = Math.round(img.height * escala);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, Math.round((lado - w) / 2), Math.round((lado - h) / 2), w, h);
  let blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', qualidade));
  if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', qualidade));
  return blob;
}

export async function enviarFoto(arquivo, apiUrl, token) {
  const blob = await comprimirFoto(arquivo);
  const r = await fetch(apiUrl + '/api/fotos', {
    method: 'POST',
    headers: { 'Content-Type': blob.type, Authorization: 'Bearer ' + token },
    body: blob,
  });
  const dados = await r.json();
  if (!dados.ok) throw new Error(dados.erro || 'Falha ao enviar a foto.');
  return dados; // { ok, chave, url, bytes }
}
