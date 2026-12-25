// Ritaglio del viso da una foto. Il viso viene cercato nel browser (pico.js, licenza MIT):
// la foto non viene inviata a nessuno. Il riquadro proposto si può sempre correggere.
import { pico } from './pico.js';

const RAPPORTO = 3 / 4;   // larghezza / altezza, come lo spazio della foto nel riquadro

let cascata = null;
async function caricaCascata() {
  if (!cascata) {
    const r = await fetch(new URL('./facefinder.bin', import.meta.url));
    if (!r.ok) throw new Error('rilevatore del viso non trovato');
    cascata = pico.unpack_cascade(new Int8Array(await r.arrayBuffer()));
  }
  return cascata;
}

// Viso più grande trovato: { x, y, lato } nelle misure della foto, oppure null.
export async function trovaViso(bmp) {
  const classifica = await caricaCascata();
  const k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  const lw = Math.round(bmp.width * k), lh = Math.round(bmp.height * k);
  // margine attorno alla foto: senza, un viso che riempie l'inquadratura non viene trovato
  const m = Math.round(Math.max(lw, lh) * 0.35);
  c.width = lw + 2 * m; c.height = lh + 2 * m;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, m, m, lw, lh);
  const rgba = g.getImageData(0, 0, c.width, c.height).data;
  const grigi = new Uint8Array(c.width * c.height);
  for (let i = 0; i < grigi.length; i++) grigi[i] = (2 * rgba[4 * i] + 7 * rgba[4 * i + 1] + rgba[4 * i + 2]) / 10;
  const trovati = pico.cluster_detections(pico.run_cascade(
    { pixels: grigi, nrows: c.height, ncols: c.width, ldim: c.width }, classifica,
    { shiftfactor: 0.1, minsize: 24, maxsize: Math.min(c.width, c.height), scalefactor: 1.1 }), 0.2)
    .filter(d => d[3] > 5)
    .sort((a, b) => b[2] * Math.min(b[3], 50) - a[2] * Math.min(a[3], 50));
  if (!trovati.length) return null;
  const [riga, colonna, lato] = trovati[0];
  return { x: (colonna - m) / k, y: (riga - m) / k, lato: lato / k };
}

// Riquadro 3:4 di larghezza `w` centrato in (cx, cy), tenuto dentro la foto.
export function riquadro(bmp, cx, cy, w) {
  w = Math.max(20, Math.min(w, bmp.width, bmp.height * RAPPORTO));
  const h = w / RAPPORTO;
  return {
    x: Math.max(0, Math.min(cx - w / 2, bmp.width - w)),
    y: Math.max(0, Math.min(cy - h / 2, bmp.height - h)),
    w, h
  };
}
export const riquadroDelViso = (bmp, v) => v
  ? riquadro(bmp, v.x, v.y, v.lato * 1.2)
  : riquadro(bmp, bmp.width / 2, bmp.height * 0.4, Math.min(bmp.width, bmp.height) * 0.8);

// Mostra la foto con il riquadro proposto. Ritorna { bytes, url } del solo viso, o null se si annulla.
export async function ritagliaViso(file) {
  const bmp = await createImageBitmap(file);
  let viso = null;
  try { viso = await trovaViso(bmp); } catch (e) { console.warn(e); }
  let r = riquadroDelViso(bmp, viso);

  const d = document.createElement('dialog');
  d.className = 'ritaglio';
  d.innerHTML = `<h3>Ritaglio del viso</h3>
    <p class="hint">${viso ? 'Ho trovato il viso.' : 'Non ho trovato il viso da solo.'} Trascina il riquadro e regola la grandezza, poi conferma.</p>
    <canvas></canvas>
    <label>Grandezza <input type="range" min="5" max="100" step="1"></label>
    <div class="btns"><button type="button" class="primary" data-ok>Usa questo ritaglio</button><button type="button" data-no>Annulla</button></div>`;
  document.body.appendChild(d);

  const tela = d.querySelector('canvas'), slider = d.querySelector('input');
  const k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
  tela.width = Math.round(bmp.width * k); tela.height = Math.round(bmp.height * k);
  const maxW = Math.min(bmp.width, bmp.height * RAPPORTO);
  slider.value = Math.round(100 * r.w / maxW);
  const g = tela.getContext('2d');
  const disegna = () => {
    g.drawImage(bmp, 0, 0, tela.width, tela.height);
    g.fillStyle = 'rgba(0, 0, 0, .55)';
    g.beginPath();
    g.rect(0, 0, tela.width, tela.height);
    g.rect(r.x * k, r.y * k, r.w * k, r.h * k);
    g.fill('evenodd');
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.strokeRect(r.x * k, r.y * k, r.w * k, r.h * k);
  };
  slider.oninput = () => { r = riquadro(bmp, r.x + r.w / 2, r.y + r.h / 2, maxW * slider.value / 100); disegna(); };
  const sposta = e => {
    const b = tela.getBoundingClientRect();
    r = riquadro(bmp, (e.clientX - b.left) * bmp.width / b.width, (e.clientY - b.top) * bmp.height / b.height, r.w);
    disegna();
  };
  tela.onpointerdown = e => { tela.setPointerCapture(e.pointerId); sposta(e); };
  tela.onpointermove = e => { if (tela.hasPointerCapture(e.pointerId)) sposta(e); };
  disegna();
  d.showModal();

  const ok = await new Promise(fine => {
    d.querySelector('[data-ok]').onclick = () => fine(true);
    d.querySelector('[data-no]').onclick = () => fine(false);
    d.oncancel = () => fine(false);
  });
  d.remove();
  if (!ok) return null;

  const out = document.createElement('canvas');
  out.width = Math.round(Math.min(600, r.w)); out.height = Math.round(out.width / RAPPORTO);
  out.getContext('2d').drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, out.width, out.height);
  const blob = await new Promise(fine => out.toBlob(fine, 'image/jpeg', 0.88));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob) };
}
