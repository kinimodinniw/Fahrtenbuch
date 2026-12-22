// Liest Kilometerstand, Tageskilometer und Durchschnittsverbrauch aus einem Tachofoto.
// Alles läuft auf dem Gerät. Das Foto bleibt im Arbeitsspeicher und wird danach verworfen.
import Tesseract from './tesseract.min.js';

const url = n => new URL(n, import.meta.url).href;

/** Foto laden und auf eine handliche Größe bringen. */
async function ladeBild(datei) {
  const u = URL.createObjectURL(datei), img = new Image();
  try {
    img.src = u;
    await img.decode();
    const f = Math.min(1, 2600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f);
    c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(u); img.removeAttribute('src'); }
}

/** Ausschnitt drehen und vergrößern. a = {x, y, b, h} in Bildpunkten der gedrehten Ansicht. */
function ansicht(q, grad, a, faktor) {
  const w = grad * Math.PI / 180, B = Math.abs(q.width * Math.cos(w)) + Math.abs(q.height * Math.sin(w)), H = Math.abs(q.width * Math.sin(w)) + Math.abs(q.height * Math.cos(w));
  a = a || { x: 0, y: 0, b: B, h: H };
  const c = document.createElement('canvas'); c.width = Math.round(a.b * faktor); c.height = Math.round(a.h * faktor);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.scale(faktor, faktor); x.translate(-a.x + B / 2, -a.y + H / 2); x.rotate(w); x.drawImage(q, -q.width / 2, -q.height / 2);
  return c;
}

/** Helle, farblose Schrift herausheben: rote Zeiger und Spiegelungen verschwinden, Schrift wird schwarz auf weiß. */
function schrift(c, radius) {
  const x = c.getContext('2d', { willReadFrequently: true }), B = c.width, H = c.height, d = x.getImageData(0, 0, B, H), p = d.data, n = B * H;
  const g = new Uint8Array(n), s = new Float64Array((B + 1) * (H + 1));
  for (let i = 0; i < n; i++) g[i] = Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
  for (let y = 0; y < H; y++) { let z = 0; for (let i = 0; i < B; i++) { z += g[y * B + i]; s[(y + 1) * (B + 1) + i + 1] = s[y * (B + 1) + i + 1] + z; } }
  for (let y = 0; y < H; y++) {
    const o = Math.max(0, y - radius), u = Math.min(H, y + radius + 1);
    for (let i = 0; i < B; i++) {
      const l = Math.max(0, i - radius), r = Math.min(B, i + radius + 1);
      const m = (s[u * (B + 1) + r] - s[o * (B + 1) + r] - s[u * (B + 1) + l] + s[o * (B + 1) + l]) / ((u - o) * (r - l));
      const v = Math.max(0, Math.min(255, 255 - (g[y * B + i] - m - 6) * 255 / Math.max(35, 25 + m * 0.75))), k = (y * B + i) * 4;
      p[k] = p[k + 1] = p[k + 2] = v; p[k + 3] = 255;
    }
  }
  x.putImageData(d, 0, 0);
  return c;
}

/** Ringe, Kanten und Staub entfernen. Übrig bleibt, was die Größe von Buchstaben hat. */
function nurZeichen(c) {
  const x = c.getContext('2d', { willReadFrequently: true }), B = c.width, H = c.height, d = x.getImageData(0, 0, B, H), p = d.data, n = B * H;
  const nr = new Int32Array(n), st = new Int32Array(n), weg = [false], maxH = B * 0.055, maxB = B * 0.12;
  let k = 0;
  for (let s = 0; s < n; s++) {
    if (nr[s] || p[s * 4] > 150) continue;
    let z = 0, l = B, r = 0, o = H, u = 0, m = 0; st[z++] = s; nr[s] = ++k;
    while (z) {
      const i = st[--z], X = i % B, Y = (i - X) / B; m++;
      if (X < l) l = X; if (X > r) r = X; if (Y < o) o = Y; if (Y > u) u = Y;
      for (let b = Math.max(0, Y - 1); b <= Math.min(H - 1, Y + 1); b++) for (let a = Math.max(0, X - 1); a <= Math.min(B - 1, X + 1); a++) {
        const j = b * B + a; if (!nr[j] && p[j * 4] <= 150) { nr[j] = k; st[z++] = j; }
      }
    }
    weg.push(u - o > maxH || r - l > maxB || m < 4);
  }
  // Auch den weichen Rand der entfernten Teile löschen.
  for (let i = 0; i < n; i++) {
    let w = nr[i] ? weg[nr[i]] : false;
    if (!nr[i] && p[i * 4] < 250) {
      const X = i % B; let gut = false;
      for (const j of [i - 1, i + 1, i - B, i + B, i - 2, i + 2, i - 2 * B, i + 2 * B]) if (j >= 0 && j < n && Math.abs(j % B - X) < 3 && nr[j] && !weg[nr[j]]) gut = true;
      w = !gut;
    }
    if (w) p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = 255;
  }
  x.putImageData(d, 0, 0);
  return c;
}

const zeilenAus = b => (b || []).flatMap(q => q.paragraphs.flatMap(a => a.lines));
const zahl = s => Number(s.replace(',', '.'));
const REGELN = {
  km: /(?<![\d.,])(\d{6})(?![\d.,]*\d)/,
  strecke: /T\w{0,3}[pP]\s*([AB8])\s*(\d{1,4}[.,]\d)(?!\d)/,
  bc: /V\w{0,2}rb\w*[.,:]*\s*(\d{1,2}[.,]\d)(?!\d)/,
};

/** Werte samt Lage der Ziffern aus dem Erkennungsergebnis holen. */
function finde(bloecke) {
  const f = {};
  for (const z of zeilenAus(bloecke)) for (const [k, regel] of Object.entries(REGELN)) {
    const t = z.text.match(regel); if (!t || f[k]) continue;
    const roh = t.at(-1), wort = z.words.find(w => w.text.includes(roh)) || z;
    f[k] = { wert: zahl(roh), roh, ort: wort.bbox };
    if (k === 'strecke') f.trip = t[1] === 'A' ? 'A' : 'B';
  }
  return f;
}

/**
 * Liest ein Foto aus. Ein Wert zählt nur, wenn zwei Lesungen übereinstimmen.
 * Ergebnis: { km, strecke, bc, trip, unsicher: ['km', …] }, nicht Gefundenes ist null.
 */
export async function leseTacho(datei, fortschritt = () => {}) {
  let w = null, q = null;
  try {
    fortschritt('Foto wird vorbereitet …');
    q = await ladeBild(datei);
    fortschritt('Texterkennung wird geladen …');
    w = await Tesseract.createWorker('eng', 1, { workerPath: url('tesseract-worker.min.js'), corePath: url('tesseract-core-simd-lstm.wasm.js'), langPath: url('.').replace(/\/$/, ''), gzip: true, cacheMethod: 'none', workerBlobURL: false });
    const stimmen = { km: {}, strecke: {}, bc: {} }; let trip = null;
    const stimme = (k, v) => { stimmen[k][v] = (stimmen[k][v] || 0) + 1; };
    const sieger = k => { const s = Object.entries(stimmen[k]).sort((a, b) => b[1] - a[1]); return s[0]?.[1] >= 2 && s[0][1] > (s[1]?.[1] || 0) ? Number(s[0][0]) : null; };
    const fertig = () => sieger('km') !== null && sieger('strecke') !== null && sieger('bc') !== null;

    const lies = async (grad, breite) => {
      const f = breite / q.width, c = nurZeichen(schrift(ansicht(q, grad, null, f), Math.round(breite / 60)));
      await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' });
      const g = finde((await w.recognize(c, {}, { blocks: true, text: false })).data.blocks); c.width = 0;
      if (g.trip) trip = trip === 'A' ? 'A' : g.trip;
      for (const k of ['km', 'strecke', 'bc']) {
        if (!g[k]) continue;
        stimme(k, g[k].wert);
        // Zweite Lesung: nur die Ziffern, stark vergrößert
        const { x0, y0, x1, y1 } = g[k].ort, h = (y1 - y0) / f, r = h * 0.35;
        const a = { x: x0 / f - r, y: y0 / f - r, b: (x1 - x0) / f + 2 * r, h: h + 2 * r }, n = 64 / h;
        const e = schrift(ansicht(q, grad, a, n), 60);
        await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789.' });
        const s = (await w.recognize(e, {}, { text: true })).data.text.trim().replace(/\s/g, ''); e.width = 0;
        const t = s.match(k === 'km' ? /^\d{6}/ : /^\d{1,4}\.\d$/); if (t) stimme(k, zahl(t[0]));
      }
      return g;
    };

    const winkel = [0, -7, 7, -14, 14, -21, 21];
    let bester = null;
    for (let i = 0; i < winkel.length && !fertig(); i++) {
      fortschritt(i ? 'Foto wird geradegerichtet …' : 'Werte werden gelesen …');
      const g = await lies(winkel[i], 1800);
      const n = ['km', 'strecke', 'bc'].filter(k => g[k]).length;
      if (n && (!bester || n > bester.n)) bester = { grad: winkel[i], n };
      if (n >= 2 || (n && i >= 2)) break;
    }
    if (bester && !fertig()) for (const b of [2300, 1400]) if (!fertig()) { fortschritt('Werte werden geprüft …'); await lies(bester.grad, b); }
    const erg = { km: sieger('km'), strecke: sieger('strecke'), bc: sieger('bc'), trip, unsicher: [] };
    erg.unsicher = ['km', 'strecke', 'bc'].filter(k => erg[k] === null && Object.keys(stimmen[k]).length);
    return erg;
  } finally {
    if (q) q.width = q.height = 0; // Bilddaten freigeben
    await w?.terminate();
  }
}
