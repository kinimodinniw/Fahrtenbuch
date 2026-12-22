// Ein 3D-Diagramm auf einer Zeichenfläche: Säulen, Band oder Ring.
import * as T from './three.min.js';

const H = 4;            // Höhe der Diagrammwand
const SICHT = 6.3;      // sichtbare Höhe der Kamera
const SCHRAEG = { yaw: -0.5, pitch: 0.36 };
const VORNE = { yaw: 0, pitch: 0.0001 };
const RING = { yaw: 0.5, pitch: 0.85 }, RING_VORNE = { yaw: 0, pitch: Math.PI / 2 - 0.001 };
const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runde Achsenschritte. */
export function achse(min, max, ziel = 4) {
  if (max <= min) max = min + 1;
  const roh = (max - min) / ziel, p = 10 ** Math.floor(Math.log10(roh));
  const s = [1, 2, 2.5, 5, 10].find(f => f * p >= roh - 1e-9) * p;
  const a = Math.floor(min / s + 1e-9) * s, b = Math.ceil(max / s - 1e-9) * s;
  const ticks = [];
  for (let i = 0; a + i * s <= b + s / 1e6; i++) ticks.push(+(a + i * s).toFixed(6));
  return { a, b, ticks };
}

function saeule(b, t) {
  const r = Math.min(b, t) * 0.16, x = b / 2, z = t / 2, s = new T.Shape();
  s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.quadraticCurveTo(x, -z, x, -z + r);
  s.lineTo(x, z - r); s.quadraticCurveTo(x, z, x - r, z);
  s.lineTo(-x + r, z); s.quadraticCurveTo(-x, z, -x, z - r);
  s.lineTo(-x, -z + r); s.quadraticCurveTo(-x, -z, -x + r, -z);
  const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  return g;
}

export class Diagramm3D {
  /** onWahl(index|null) meldet das angetippte Element. */
  constructor(huelle, onWahl) {
    this.h = huelle; this.onWahl = onWahl;
    this.r = new T.WebGLRenderer({ antialias: true, alpha: true });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap;
    this.c = this.r.domElement;
    this.c.tabIndex = 0; this.c.setAttribute('role', 'img');
    this.l = document.createElement('div'); this.l.className = 'achsen'; this.l.setAttribute('aria-hidden', 'true');
    huelle.replaceChildren(this.c, this.l);
    this.s = new T.Scene();
    this.k = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    this.s.add(new T.HemisphereLight(0xffffff, 0x9aa6a8, 2.1));
    const d = this.d = new T.DirectionalLight(0xffffff, 1.9);
    d.position.set(-4, 9, 8); d.castShadow = true; d.shadow.mapSize.set(1024, 1024); d.shadow.radius = 5; d.shadow.bias = -0.002;
    this.s.add(d, d.target);
    this.g = new T.Group(); this.s.add(this.g);
    this.blick = { ...SCHRAEG }; this.wahl = null; this.wachs = 1;
    this.bedienung();
    this.ro = new ResizeObserver(() => { if (this.h.clientWidth && this.h.clientWidth !== this.breite) this.baue(false); });
    this.ro.observe(huelle);
  }

  bedienung() {
    let start = null;
    const c = this.c;
    c.addEventListener('pointerdown', e => { start = { x: e.clientX, y: e.clientY, yaw: this.blick.yaw, pitch: this.blick.pitch, weg: 0 }; });
    c.addEventListener('pointermove', e => {
      if (!start) { if (e.pointerType === 'mouse') { const i = this.treffer(e); if (i !== null && i !== this.wahl) this.waehle(i); } return; }
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      start.weg = Math.max(start.weg, Math.hypot(dx, dy));
      if (start.weg < 6 || this.vorne) return; // gedreht wird nur in 3D
      if (!c.hasPointerCapture(e.pointerId)) c.setPointerCapture(e.pointerId);
      const ring = this.def?.art === 'ring', max = ring ? Infinity : 1.1;
      this.blick.yaw = Math.max(-max, Math.min(max, start.yaw - dx * 0.008));
      if (e.pointerType === 'mouse') this.blick.pitch = Math.max(ring ? 0.35 : 0.0001, Math.min(1.3, start.pitch + dy * 0.006));
      this.zeichne();
    });
    c.addEventListener('pointerup', e => { if (start && start.weg < 6) this.waehle(this.treffer(e)); start = null; });
    c.addEventListener('pointercancel', () => { start = null; });
    c.addEventListener('keydown', e => {
      const n = this.def?.anzahl || 0;
      if (!n || !['ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'Escape') return this.waehle(null);
      const v = this.wahl ?? (e.key === 'ArrowRight' ? -1 : n);
      this.waehle(Math.max(0, Math.min(n - 1, v + (e.key === 'ArrowRight' ? 1 : -1))));
    });
    c.addEventListener('webglcontextrestored', () => this.baue(false));
  }

  treffer(e) {
    const b = this.c.getBoundingClientRect(), p = new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
    const rc = new T.Raycaster(); rc.setFromCamera(p, this.k);
    const t = rc.intersectObjects(this.teile || [], false)[0];
    if (t) return t.object.userData.i;
    // Daneben getippt: bei Säulen und Band zählt die nächste Spalte.
    if (this.def?.art === 'ring' || !this.xs?.length) return null;
    const px = e.clientX - b.left; let best = null, d = 28;
    this.xs.forEach((x, i) => { const q = Math.abs(this.projiziere(x, 0, 0).x - px); if (q < d) { d = q; best = i; } });
    return best;
  }

  waehle(i) {
    this.wahl = i;
    for (const m of this.teile || []) {
      const an = i === null || m.userData.i === i;
      m.material.color.copy(m.userData.farbe);
      if (!an) m.material.color.lerp(this.flaeche, 0.62);
    }
    this.onWahl(i); this.zeichne();
  }

  farbe(name) {
    const p = document.createElement('i'); p.style.color = `var(${name})`; this.h.append(p);
    const f = getComputedStyle(p).color; p.remove();
    return new T.Color().setStyle(f);
  }

  ansicht(vorne) {
    this.vorne = vorne;
    const ziel = this.blickFuer(vorne), von = { ...this.blick }, t0 = performance.now(), dauer = ruhig() ? 0 : 420;
    const lauf = t => {
      const p = dauer ? Math.min(1, (t - t0) / dauer) : 1, e = 1 - (1 - p) ** 3;
      this.blick.yaw = von.yaw + (ziel.yaw - von.yaw) * e; this.blick.pitch = von.pitch + (ziel.pitch - von.pitch) * e;
      this.zeichne(); if (p < 1) requestAnimationFrame(lauf);
    };
    requestAnimationFrame(lauf);
  }

  /** Breite Diagramme weniger verdrehen, sonst ragt die Wand oben hinaus. */
  schraeg() {
    const b = SICHT * this.h.clientWidth / this.h.clientHeight;
    return { yaw: SCHRAEG.yaw * Math.min(1, 7.5 / b), pitch: SCHRAEG.pitch };
  }

  blickFuer(vorne) {
    if (this.def.art === 'ring') return vorne ? RING_VORNE : RING;
    return vorne ? VORNE : this.schraeg();
  }

  /** def: {art:'saeulen'|'gestapelt'|'band'|'ring', reihen:[{farbe,werte}], xText:[], format, ab0} */
  zeige(def, vorne = false) {
    this.def = { ...def, anzahl: def.art === 'ring' ? def.reihen.length : def.xText.length };
    this.wahl = null;
    this.vorne = vorne; this.blick = { ...this.blickFuer(vorne) };
    this.c.setAttribute('aria-label', def.titel + '. Mit den Pfeiltasten durch die Werte gehen; die Tabelle darunter zeigt alle Zahlen.');
    this.baue(true);
  }

  leere() {
    this.g.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.g.clear(); this.l.replaceChildren(); this.teile = []; this.schilder = []; this.xs = [];
  }

  teil(geo, name, i) {
    const f = this.farbe(name), m = new T.Mesh(geo, new T.MeshLambertMaterial({ color: f }));
    m.castShadow = m.receiveShadow = true; m.userData = { i, farbe: f };
    this.g.add(m); this.teile.push(m); return m;
  }

  schild(text, x, y, z, art) {
    const e = document.createElement('span'); e.className = art; e.textContent = text; this.l.append(e);
    this.schilder.push({ e, x, y, z });
  }

  baue(neu) {
    if (!this.def || !this.h.clientWidth) return;
    this.leere();
    const w = this.breite = this.h.clientWidth, h = this.h.clientHeight, a = w / h, def = this.def;
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2.5)); this.r.setSize(w, h);
    const s = this.k; s.left = -SICHT * a / 2; s.right = -s.left; s.top = SICHT / 2; s.bottom = -s.top; s.updateProjectionMatrix();
    this.flaeche = this.farbe('--flaeche');
    def.art === 'ring' ? this.ring() : this.wand(SICHT * a, w);
    if (this.wahl !== null) this.waehle(this.wahl);
    if (neu && !ruhig()) this.animiere(); else { this.wachs = 1; this.zeichne(); }
  }

  animiere() {
    const t0 = performance.now(), nr = this.lauf = (this.lauf || 0) + 1;
    const f = t => {
      if (nr !== this.lauf) return;
      const p = Math.min(1, Math.max(0, (t - t0) / 650)); this.wachs = Math.max(0.001, 1 - (1 - p) ** 3);
      this.zeichne(); if (p < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }

  wand(gesamt, px) {
    const { art, reihen, xText, format, ab0 = true, mittel = null } = this.def, n = xText.length;
    const P = Math.max(3, (gesamt - 1.75) / 1.06), T2 = 0.8;
    this.mitte = new T.Vector3(-0.3, H / 2 - 0.3, 0);
    const summen = art === 'gestapelt' ? xText.map((_, i) => reihen.reduce((q, r) => q + (r.werte[i] || 0), 0)) : reihen.flatMap(r => r.werte).filter(v => v !== null);
    if (mittel !== null) summen.push(mittel);
    const max = Math.max(...summen), min = Math.min(...summen);
    const { a, b, ticks } = achse(ab0 ? 0 : min - (max - min) * 0.12, max);
    const y = v => (v - a) / (b - a) * H;

    // Wand und Boden
    const pkt = [];
    for (const t of ticks) { pkt.push(-P / 2, y(t), -T2, P / 2, y(t), -T2); this.schild(format(t), -P / 2 - 0.08, y(t), -T2, 'y'); }
    pkt.push(-P / 2, 0, -T2, -P / 2, 0, T2, P / 2, 0, -T2, P / 2, 0, T2, -P / 2, 0, T2, P / 2, 0, T2);
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pkt, 3));
    this.g.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: this.farbe('--gitter') })));
    const boden = new T.Mesh(new T.PlaneGeometry(P, T2 * 2), new T.ShadowMaterial({ opacity: 0.22 }));
    boden.rotation.x = -Math.PI / 2; boden.receiveShadow = true; this.g.add(boden);

    const feld = P / n;
    this.xs = xText.map((_, i) => -P / 2 + feld * (i + 0.5));
    const pxFeld = px * (feld / gesamt), jede = Math.max(1, Math.ceil(44 / pxFeld));
    xText.forEach((t, i) => { if ((n - 1 - i) % jede === 0) this.schild(t, this.xs[i], 0, T2 + 0.12, 'x'); });

    // Langzeitmittel: von vorn eine Linie, in 3D eine Scheibe quer durch das Diagramm
    if (mittel !== null) {
      const f = this.farbe('--text'), ym = y(mittel), x = P / 2;
      const s = new T.Mesh(new T.PlaneGeometry(P, T2 * 2), new T.MeshBasicMaterial({ color: f, transparent: true, opacity: 0.13, side: T.DoubleSide, depthWrite: false }));
      s.rotation.x = -Math.PI / 2; s.position.y = ym; this.g.add(s);
      const rand = new T.Mesh(new T.BoxGeometry(P, 0.035, 0.02), new T.MeshBasicMaterial({ color: f }));
      rand.position.set(0, ym, T2); this.g.add(rand);
      this.schild('Ø', x + 0.08, ym, T2, 'mittel');
    }

    if (art === 'band') return this.band(reihen[0], y);
    const neben = art === 'saeulen' ? reihen.length : 1;
    const br = Math.min(0.62, feld * (neben > 1 ? 0.35 : 0.56)), tiefe = Math.min(0.6, br * 0.9);
    xText.forEach((_, i) => {
      let unten = 0;
      reihen.forEach((r, k) => {
        const v = r.werte[i]; if (!v) return;
        const m = this.teil(saeule(br, tiefe), r.farbe, i);
        m.position.x = this.xs[i] + (neben > 1 ? (k - (neben - 1) / 2) * (br + feld * 0.05) : 0);
        const spalt = unten ? 0.035 : 0;
        m.userData.y = unten + spalt; m.userData.hoehe = Math.max(0.01, y(v) - spalt);
        if (art === 'gestapelt') unten += y(v);
      });
    });
  }

  band(r, y) {
    const p = r.werte.map((v, i) => v === null ? null : new T.Vector2(this.xs[i], y(v))).filter(Boolean);
    const d = 0.06, tief = 0.7;
    if (p.length > 1) {
      const s = new T.Shape();
      p.forEach((q, i) => i ? s.lineTo(q.x, q.y + d) : s.moveTo(q.x, q.y + d));
      [...p].reverse().forEach(q => s.lineTo(q.x, q.y - d));
      const g = new T.ExtrudeGeometry(s, { depth: tief, bevelEnabled: false }); g.translate(0, 0, -tief / 2);
      const m = this.teil(g, r.farbe, -1); this.teile.pop(); m.userData.band = true;
    }
    r.werte.forEach((v, i) => {
      if (v === null) return;
      const m = this.teil(new T.SphereGeometry(0.13, 20, 14), r.farbe, i);
      m.position.set(this.xs[i], y(v), tief / 2); m.userData.band = true;
    });
  }

  ring() {
    this.mitte = new T.Vector3(0, 0.1, 0);
    const ges = this.def.reihen.reduce((q, r) => q + r.werte[0], 0), R = Math.min(2.5, (this.k.right - 0.25)), r = R * 0.55;
    let w = Math.PI / 2;
    this.def.reihen.forEach((reihe, i) => {
      const anteil = reihe.werte[0] / ges; if (!anteil) return;
      const e = w - anteil * Math.PI * 2, luft = anteil < 1 ? 0.012 : 0, s = new T.Shape();
      s.absarc(0, 0, R, w - luft, e + luft, true); s.absarc(0, 0, r, e + luft * 1.8, w - luft * 1.8, false); s.closePath();
      const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 72 }); g.rotateX(-Math.PI / 2);
      const m = this.teil(g, reihe.farbe, i); m.userData.y = 0; m.userData.hoehe = 0.75;
      const mi = (w + e) / 2;
      if (anteil >= 0.04) this.schild(Math.round(anteil * 100) + ' %', Math.cos(mi) * (R + r) / 2, 0.8, -Math.sin(mi) * (R + r) / 2, 'anteil');
      w = e;
    });
    const boden = new T.Mesh(new T.PlaneGeometry(9, 9), new T.ShadowMaterial({ opacity: 0.18 }));
    boden.rotation.x = -Math.PI / 2; boden.receiveShadow = true; this.g.add(boden);
  }

  projiziere(x, y, z) {
    const v = new T.Vector3(x, y, z).project(this.k);
    return { x: (v.x + 1) / 2 * this.breite, y: (1 - v.y) / 2 * this.h.clientHeight };
  }

  zeichne() {
    if (!this.def || !this.mitte) return;
    for (const m of this.g.children) {
      if (m.userData.hoehe) { m.scale.y = m.userData.hoehe * this.wachs; m.position.y = m.userData.y * this.wachs; }
    }
    const { yaw, pitch } = this.blick, d = 30, c = Math.cos(pitch);
    this.k.position.set(this.mitte.x + Math.sin(yaw) * c * d, this.mitte.y + Math.sin(pitch) * d, this.mitte.z + Math.cos(yaw) * c * d);
    this.k.lookAt(this.mitte); this.k.updateMatrixWorld();
    const q = this.d.shadow.camera, b = this.k.right + 1; q.left = -b; q.right = b; q.top = 6; q.bottom = -6; q.far = 40; q.updateProjectionMatrix();
    this.r.render(this.s, this.k);
    for (const s of this.schilder) { const p = this.projiziere(s.x, s.y, s.z); s.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; }
  }
}
