/* ============ INÍCIO: comprimir-foto.js ============
   Reduz a foto do produto no celular antes de enviar:
   quadrada 400x400, fundo branco, WebP (ou JPEG no Safari) até ~140 KB.
   O Worker aceita no máximo 150 KB. */

const LADO = 400;
const MAX_BYTES = 140 * 1024;

function paraBlob(canvas, tipo, qualidade) {
  return new Promise((ok) => canvas.toBlob(ok, tipo, qualidade));
}

async function abrirImagem(arquivo) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(arquivo); } catch (_) { /* cai para <img> */ }
  }
  return new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => falha(new Error('Não consegui abrir essa foto.'));
    img.src = URL.createObjectURL(arquivo);
  });
}

export async function comprimirFoto(arquivo) {
  if (!arquivo || !/^image\//.test(arquivo.type)) throw new Error('Escolha um arquivo de imagem.');
  const img = await abrirImagem(arquivo);
  const w = img.width || img.naturalWidth;
  const h = img.height || img.naturalHeight;
  if (!w || !h) throw new Error('Foto inválida.');

  const canvas = document.createElement('canvas');
  canvas.width = LADO;
  canvas.height = LADO;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, LADO, LADO);

  // Enquadra a foto inteira dentro do quadrado (sem cortar), centralizada.
  const escala = Math.min(LADO / w, LADO / h);
  const dw = w * escala, dh = h * escala;
  ctx.drawImage(img, (LADO - dw) / 2, (LADO - dh) / 2, dw, dh);

  // Tenta WebP; se o navegador devolver outro formato, usa JPEG.
  let tipo = 'image/webp';
  let teste = await paraBlob(canvas, tipo, 0.85);
  if (!teste || teste.type !== 'image/webp') tipo = 'image/jpeg';

  let blob = null;
  for (const q of [0.85, 0.75, 0.65, 0.55, 0.45, 0.35]) {
    blob = await paraBlob(canvas, tipo, q);
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  if (!blob || blob.size > 150 * 1024) throw new Error('Foto ainda muito grande. Tente outra.');
  return blob;
}
/* ============ FIM: comprimir-foto.js ============ */
