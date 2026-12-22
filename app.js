import { zahl, berechne, kennzahlen, jahre, monate, spritProMonat, gesamt, pruefe } from './calc.js';
import { laden, sichern, leeren, neueId, pruefeSicherung, merke } from './speicher.js';
import { CHANGELOG } from './changelog.js';

const $ = (s, w = document) => w.querySelector(s);
const inhalt = $('#inhalt'), dialog = $('#dialog');
let daten = laden();

// ---------- Formatierung ----------
const LOC = 'de-AT';
// de-AT trennt Tausender mit schmalem Leerzeichen; gewohnt ist hier der Punkt.
const z = (v, n = 0) => v === null || v === undefined || !Number.isFinite(v) ? '–' : v.toLocaleString('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n });
const eur = (v, n = 2) => v === null || v === undefined || !Number.isFinite(v) ? '–' : z(v, n) + ' €';
const tag = d => d ? new Date(d + 'T12:00').toLocaleDateString(LOC, { day: 'numeric', month: 'short', year: 'numeric' }) : 'ohne Datum';
const kurz = d => { const [, m, t] = d.split('-'); return `${+t}.${+m}.`; };
const monat = (m, stil = 'short') => new Date(m + '-15T12:00').toLocaleDateString(LOC, { month: stil, year: stil === 'long' ? 'numeric' : undefined });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const heute = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const feldwert = v => v === null || v === undefined ? '' : String(v).replace('.', ',');

function melde(text, aktion, tun) {
  const m = $('#meldung'); clearTimeout(melde.t);
  m.replaceChildren(document.createTextNode(text));
  if (aktion) { const b = document.createElement('button'); b.textContent = aktion; b.onclick = () => { m.hidden = true; tun(); }; m.append(b); }
  m.hidden = false; melde.t = setTimeout(() => { m.hidden = true; }, aktion ? 8000 : 3500);
}
function speichere() {
  if (sichern(daten)) return true;
  melde('Speichern fehlgeschlagen. Der Browser-Speicher ist voll oder gesperrt.');
  return false;
}
/** Ändert die Daten, speichert und bietet Rückgängig an. */
function aendere(fn, text) {
  const vorher = structuredClone(daten);
  fn(); 
  if (!speichere()) { daten = vorher; zeige(); return false; }
  zeige();
  melde(text, 'Rückgängig', () => { daten = vorher; speichere(); zeige(); });
  return true;
}

// ---------- Formularfelder ----------
const feld = (id, name, einheit, wert = '', o = {}) => `
  <div class="feld ${o.gross ? 'gross' : ''}" data-feld="${id}">
    <label for="${o.vor || ''}${id}">${name}</label>
    <div class="eingabe"><input id="${o.vor || ''}${id}" name="${id}" type="${o.typ || 'text'}" ${o.typ === 'date' ? '' : `inputmode="${o.modus || 'decimal'}"`} autocomplete="off" value="${esc(wert)}" placeholder="${esc(o.platz || '')}" ${o.liste ? `list="${o.liste}"` : ''} aria-describedby="${o.vor || ''}${id}-f">${einheit ? `<b>${einheit}</b>` : ''}</div>
    <p class="fehler" id="${o.vor || ''}${id}-f" hidden></p>
  </div>`;

/** Auswahlliste, häufigste zuerst. „Andere …“ öffnet ein Textfeld. */
function sortenAuswahl(wert, vor) {
  const n = new Map();
  for (const t of daten.tankungen) if (t.sorte) n.set(t.sorte, (n.get(t.sorte) || 0) + 1);
  const sorten = [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'));
  const opt = ([s, z]) => `<option value="${esc(s)}" ${s === wert ? 'selected' : ''}>${esc(s)} (${z}×)</option>`;
  const oben = sorten.slice(0, 5), rest = sorten.slice(5);
  return `<div class="feld"><label for="${vor}sorte">Tankstelle oder Sorte</label>
    <div class="eingabe"><select id="${vor}sorte" name="sorte"><option value="">Keine Angabe</option>
      ${oben.length ? `<optgroup label="Am häufigsten">${oben.map(opt).join('')}</optgroup>` : ''}${rest.length ? `<optgroup label="Weitere">${rest.map(opt).join('')}</optgroup>` : ''}
      <option value="§neu">Andere …</option></select></div></div>
    <div data-neu hidden>${feld('sorteNeu', 'Neue Tankstelle oder Sorte', '', '', { vor, modus: 'text' })}</div>`;
}

function tankFormular(t, vor) {
  const letzte = berechne(daten.tankungen).at(-1);
  return `
  <form novalidate id="${vor}tankform">
    ${t ? '' : `<div class="foto"><label class="knopf"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/></svg><span>Tacho fotografieren</span><input type="file" accept="image/*" id="tachofoto"></label>
      <div class="fotostatus klein" role="status" hidden></div></div>`}
    ${feld('km', 'Kilometerstand', 'km', t ? z(t.km) : '', { gross: 1, vor, modus: 'numeric', platz: !t && letzte ? 'zuletzt ' + z(letzte.km) : '' })}
    <div class="paar">
      ${feld('liter', 'Getankte Liter', 'l', feldwert(t?.liter), { gross: 1, vor })}
      ${feld('summe', 'Gesamtsumme', '€', feldwert(t?.summe), { gross: 1, vor })}
    </div>
    <div class="ergebnis" aria-live="polite">
      <div><span class="zahl" data-aus="gefahren">–</span><span>gefahren</span></div>
      <div><span class="zahl" data-aus="verbrauch">–</span><span>l/100 km</span></div>
      <div><span class="zahl" data-aus="literpreis">–</span><span>je Liter</span></div>
    </div>
    <p class="hinweis" data-aus="hinweis" hidden></p>
    <details ${t ? 'open' : ''}><summary>Weitere Angaben</summary><div class="mehr">
      <div class="paar">
        ${feld('datum', 'Datum', '', t?.datum || heute(), { vor, typ: 'date' })}
        ${feld('bc', 'Bordcomputer', 'l/100', feldwert(t?.bc), { vor, platz: 'optional' })}
      </div>
      ${sortenAuswahl(t?.sorte || '', vor)}
      ${feld('strecke', 'Tageskilometer', 'km', feldwert(t?.strecke), { vor, platz: 'aus Kilometerstand' })}
      <label class="haken"><input type="checkbox" name="luecke" ${t?.luecke ? 'checked' : ''}><span>Davor fehlt eine Tankung. Ohne Tageskilometer wird für diese Tankung kein Verbrauch berechnet.</span></label>
    </div></details>
    <div class="knoepfe">
      ${t ? '<button type="button" class="knopf weg" data-tun="loeschen">Löschen</button><button type="button" class="knopf" data-tun="zu">Abbrechen</button>' : ''}
      <button class="knopf haupt">${t ? 'Änderungen speichern' : 'Tankung speichern'}</button>
    </div>
  </form>`;
}

function liesTankung(form) {
  const w = n => form.elements[n].value;
  return { datum: w('datum'), km: zahl(w('km'), true), liter: zahl(w('liter')), summe: zahl(w('summe')), bc: zahl(w('bc')), strecke: zahl(w('strecke')), sorte: (w('sorte') === '§neu' ? w('sorteNeu') : w('sorte')).trim(), luecke: form.elements.luecke.checked };
}
function zeigeFehler(form, fehler) {
  let erstes = null;
  for (const f of form.querySelectorAll('[data-feld]')) {
    const text = fehler[f.dataset.feld], p = $('.fehler', f), e = $('input', f);
    f.classList.toggle('falsch', !!text); p.hidden = !text; p.textContent = text || '';
    text ? e.setAttribute('aria-invalid', 'true') : e.removeAttribute('aria-invalid');
    if (text && !erstes) erstes = e;
  }
  if (erstes) { const d = erstes.closest('details'); if (d) d.open = true; erstes.focus(); }
  return !erstes;
}
/** Tachofoto auslesen und gefundene Werte eintragen. Das Foto wird nirgends gespeichert. */
function bindeFoto(form, rechne) {
  const ein = $('#tachofoto', form), aus = $('.fotostatus', form); if (!ein) return;
  const sag = html => { aus.hidden = false; aus.innerHTML = html; };
  ein.addEventListener('change', async () => {
    const datei = ein.files[0]; if (!datei) return;
    ein.disabled = true; ein.parentElement.classList.add('laeuft'); sag('Foto wird vorbereitet …');
    try {
      const { leseTacho } = await import('./tacho.js');
      const r = await leseTacho(datei, t => { aus.textContent = t; });
      if (!form.isConnected) return;
      const da = [], fehlt = [], setze = (n, v, text) => { form.elements[n].value = v; da.push(text); };
      if (r.km !== null) setze('km', z(r.km), `Kilometerstand ${z(r.km)}`); else fehlt.push('Kilometerstand');
      const tripA = r.trip === 'A';
      if (!tripA) {
        if (r.strecke !== null) setze('strecke', feldwert(r.strecke), `Tageskilometer ${z(r.strecke, 1)}`); else fehlt.push('Tageskilometer');
        if (r.bc !== null) setze('bc', feldwert(r.bc), `Bordcomputer ${z(r.bc, 1)} l/100 km`); else fehlt.push('Bordcomputer');
      }
      const saetze = [];
      if (da.length) saetze.push(`<strong>Gelesen:</strong> ${da.join(', ')}. Bitte kurz mit dem Tacho vergleichen.`);
      if (fehlt.length) saetze.push(`<strong>Nicht sicher lesbar:</strong> ${fehlt.join(', ')}. Trag ${fehlt.length > 1 ? 'die Werte' : 'den Wert'} selbst ein oder fotografiere noch einmal, möglichst gerade und ohne Spiegelung.`);
      if (tripA) saetze.push('Das Foto zeigt <strong>Trip A</strong>. Tageskilometer und Bordcomputer-Wert wurden nicht übernommen, weil für die Tankung Trip B zählt.');
      const letzte = berechne(daten.tankungen).at(-1);
      if (r.km !== null && letzte && r.km <= letzte.km) saetze.push(`Der Kilometerstand liegt nicht über dem letzten (${z(letzte.km)} km). Ist es ein älteres Foto?`);
      else if (r.km !== null && letzte && r.strecke !== null && !tripA && Math.abs(r.km - letzte.km - r.strecke) > 50) saetze.push(`Seit der letzten Tankung sind es laut Tacho ${z(r.km - letzte.km)} km, Trip B zeigt ${z(r.strecke, 1)} km. Vielleicht fehlt eine Tankung, oder Trip B wurde nicht zurückgesetzt.`);
      sag(saetze.map(x => `<p>${x}</p>`).join(''));
      if (da.length) { $('details', form).open = true; form.querySelectorAll('.falsch').forEach(f => { f.classList.remove('falsch'); $('.fehler', f).hidden = true; }); rechne(); }
    } catch (e) {
      console.error(e);
      if (form.isConnected) sag(navigator.onLine ? 'Das Foto ließ sich nicht auslesen. Versuch es mit einem neuen Foto (JPEG oder HEIC) oder trag die Werte selbst ein.' : 'Beim ersten Mal braucht die Texterkennung Internet. Trag die Werte selbst ein oder versuch es später noch einmal.');
    } finally { ein.value = ''; ein.disabled = false; ein.parentElement.classList.remove('laeuft'); }
  });
}

function bindeTankung(form, alt) {
  const andere = () => daten.tankungen.filter(t => t.id !== alt?.id);
  const rechne = () => {
    const n = liesTankung(form), aus = k => $(`[data-aus=${k}]`, form);
    const kmOk = n.km > 0;
    const e = berechne([...andere(), { ...n, km: kmOk ? n.km : Infinity, id: '§' }]).find(t => t.id === '§');
    const g = kmOk && e.gefahren > 0 ? e.gefahren : null;
    aus('gefahren').textContent = g ? z(g) + ' km' : '–';
    aus('verbrauch').textContent = g && n.liter > 0 ? z(n.liter / g * 100, 2) : '–';
    aus('literpreis').textContent = n.liter > 0 && n.summe > 0 ? eur(n.summe / n.liter, 3) : '–';
    const h = pruefe(n, andere()).hinweise; aus('hinweis').hidden = !h.length; aus('hinweis').textContent = h.join(' ');
  };
  form.elements.sorte.addEventListener('change', e => {
    const neu = e.target.value === '§neu'; $('[data-neu]', form).hidden = !neu;
    if (neu) form.elements.sorteNeu.focus();
  });
  form.addEventListener('input', e => {
    const f = e.target.closest('.falsch'); if (f) { f.classList.remove('falsch'); $('.fehler', f).hidden = true; $('input', f).removeAttribute('aria-invalid'); }
    rechne();
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const n = liesTankung(form), { fehler } = pruefe(n, andere());
    if (!zeigeFehler(form, fehler)) return;
    dialog.close();
    const ok = aendere(() => {
      if (alt) daten.tankungen = daten.tankungen.map(t => t.id === alt.id ? { ...n, id: alt.id } : t);
      else daten.tankungen.push({ ...n, id: neueId() });
    }, alt ? 'Tankung geändert' : 'Tankung gespeichert');
    if (ok) navigator.storage?.persist?.().catch(() => {});
  });
  bindeFoto(form, rechne);
  rechne();
}

function oeffne(html, titel) {
  dialog.innerHTML = `<h2 id="dt">${titel}</h2>${html}`; dialog.setAttribute('aria-labelledby', 'dt'); dialog.showModal(); dialog.scrollTop = 0;
}
dialog.addEventListener('click', e => { if (e.target === dialog || e.target.dataset.tun === 'zu') dialog.close(); });

function bearbeiteTankung(id) {
  const t = daten.tankungen.find(x => x.id === id);
  oeffne(tankFormular(t, 'd-'), 'Tankung bearbeiten');
  bindeTankung($('form', dialog), t);
  $('[data-tun=loeschen]', dialog).onclick = () => { dialog.close(); aendere(() => { daten.tankungen = daten.tankungen.filter(x => x.id !== id); }, 'Tankung gelöscht'); };
}

function bearbeiteKosten(id) {
  const k = daten.kosten.find(x => x.id === id), vor = 'k-';
  oeffne(`<form novalidate>
    ${feld('text', 'Beschreibung', '', k?.text || '', { vor, modus: 'text' })}
    ${feld('preis', 'Preis', '€', feldwert(k?.preis), { vor, platz: 'offen' })}
    <div class="paar">${feld('datum', 'Datum', '', k ? k.datum || '' : heute(), { vor, typ: 'date' })}${feld('km', 'Kilometerstand', 'km', k?.km ? z(k.km) : '', { vor, modus: 'numeric', platz: 'optional' })}</div>
    <div class="knoepfe">${k ? '<button type="button" class="knopf weg" data-tun="loeschen">Löschen</button>' : ''}<button type="button" class="knopf" data-tun="zu">Abbrechen</button><button class="knopf haupt">Speichern</button></div>
  </form>`, k ? 'Kosten bearbeiten' : 'Kosten eintragen');
  const f = $('form', dialog);
  f.onsubmit = e => {
    e.preventDefault();
    const n = { text: f.elements.text.value.trim(), preis: zahl(f.elements.preis.value), datum: f.elements.datum.value || null, km: zahl(f.elements.km.value, true) }, fehler = {};
    if (!n.text) fehler.text = 'Beschreibung eintragen, z. B. Ölwechsel.';
    if (Number.isNaN(n.preis)) fehler.preis = 'Preis als Zahl eintragen oder leer lassen.';
    if (Number.isNaN(n.km)) fehler.km = 'Kilometerstand als Zahl eintragen oder leer lassen.';
    if (!zeigeFehler(f, fehler)) return;
    dialog.close();
    aendere(() => { k ? daten.kosten = daten.kosten.map(x => x.id === id ? { ...n, id } : x) : daten.kosten.push({ ...n, id: neueId() }); }, k ? 'Kosten geändert' : 'Kosten gespeichert');
  };
  if (k) $('[data-tun=loeschen]', dialog).onclick = () => { dialog.close(); aendere(() => { daten.kosten = daten.kosten.filter(x => x.id !== id); }, 'Eintrag gelöscht'); };
}

function bearbeiteFahrzeug() {
  const a = daten.fahrzeug, vor = 'f-';
  oeffne(`<form novalidate>
    ${feld('name', 'Name', '', a.name, { vor, modus: 'text' })}
    <div class="paar">${feld('kaufpreis', 'Kaufpreis', '€', feldwert(a.kaufpreis), { vor })}${feld('anmeldung', 'Anmeldung', '€', feldwert(a.anmeldung), { vor })}</div>
    <div class="paar">${feld('kaufdatum', 'Gekauft am', '', a.kaufdatum || '', { vor, typ: 'date' })}${feld('kaufkm', 'Kilometerstand', 'km', a.kaufkm ? z(a.kaufkm) : '', { vor, modus: 'numeric' })}</div>
    ${feld('fin', 'Fahrgestellnummer', '', a.fin, { vor, modus: 'text' })}
    <div class="knoepfe"><button type="button" class="knopf" data-tun="zu">Abbrechen</button><button class="knopf haupt">Speichern</button></div>
  </form>`, 'Fahrzeug');
  const f = $('form', dialog), w = n => f.elements[n].value;
  f.onsubmit = e => {
    e.preventDefault();
    const n = { name: w('name').trim() || 'Insignia B', fin: w('fin').trim(), kaufdatum: w('kaufdatum') || null, kaufkm: zahl(w('kaufkm'), true), kaufpreis: zahl(w('kaufpreis')), anmeldung: zahl(w('anmeldung')) }, fehler = {};
    for (const k of ['kaufkm', 'kaufpreis', 'anmeldung']) if (Number.isNaN(n[k])) fehler[k] = 'Als Zahl eintragen oder leer lassen.';
    if (!zeigeFehler(f, fehler)) return;
    dialog.close(); aendere(() => { daten.fahrzeug = n; }, 'Fahrzeug geändert');
  };
}

// ---------- Seiten ----------
const zeile = (n, w, stark) => `<div${stark ? ' class="stark"' : ''}><dt>${n}</dt><dd class="zahl">${w}</dd></div>`;

function start() {
  const l = berechne(daten.tankungen), k = kennzahlen(l), t = l.at(-1);
  inhalt.innerHTML = `<div class="seite" id="start">
    <img class="titelbild" src="titelbild.jpg" alt="Schwarzer Opel Insignia B Sports Tourer auf einer Wiese am See" width="1602" height="756">
    <div class="kopf"><h1>${esc(daten.fahrzeug.name)}</h1>${t ? `<span class="zahl">${z(t.km)} km</span>` : ''}</div>
    <div class="zweispaltig">
      <section class="karte">${tankFormular(null, '')}</section>
      ${t ? `<section>
        <h2>Letzte Tankung</h2>
        <dl class="zeilen">${zeile(tag(t.datum) + (t.sorte ? ', ' + esc(t.sorte) : ''), eur(t.summe))}${zeile('Preis je Liter', eur(t.literpreis, 3))}${zeile('Verbrauch', z(t.verbrauch, 2) + ' l/100 km')}</dl>
        <h2 style="margin-top:22px">Durchschnitt</h2>
        <dl class="zeilen">
          ${zeile('Verbrauch', z(k.verbrauch, 2) + ' l/100 km', 1)}
          ${zeile('Kraftstoff im Monat', eur(spritProMonat(l)))}
          ${zeile('Kosten je Tankung', eur(k.spalten.summe.mittel))}
          ${zeile('Kraftstoff auf 100 km', eur(k.kostenJeKm === null ? null : k.kostenJeKm * 100))}
        </dl></section>`
      : `<section><h2>Noch keine Daten auf diesem Gerät</h2><p class="leise" style="margin:8px 0 14px">Übernimm deine bisherige Liste aus der Datei „Insignia-Daten.json“ oder trag gleich die erste Tankung ein.</p><button class="knopf" data-tun="import">Daten importieren</button></section>`}
    </div></div>`;
  bindeTankung($('#tankform'));
}

function verlauf() {
  const l = berechne(daten.tankungen), k = kennzahlen(l), s = k.spalten;
  const zl = (n, a) => `<tr><th scope="row">${n}</th>${a.map(x => `<td>${x}</td>`).join('')}</tr>`;
  const reihe = (n, w) => zl(n, [z(s.gefahren[w]), z(s.liter[w], 2), eur(s.summe[w]), z(s.verbrauch[w], 2), z(s.bc[w], 2), eur(s.literpreis[w], 3)]);
  inhalt.innerHTML = `<div class="seite"><h1>Verlauf</h1>${!l.length ? leerText() : `
    <ul class="liste">${[...l].reverse().map(t => `<li><button data-tank="${t.id}">
      <span>${tag(t.datum)}</span><span class="zahl">${t.verbrauch ? z(t.verbrauch, 2) + ' l/100' : '–'}</span>
      <span class="klein">${z(t.km)} km${t.sorte ? ', ' + esc(t.sorte) : ''}</span><span class="klein rechts">${z(t.liter, 2)} l, ${eur(t.summe)}</span>
      ${t.fehlt ? `<span class="vermerk">Davor fehlt vermutlich eine Tankung: Der Tacho ist ${z(t.differenz)} km weiter${t.strecke ? `, eingetragen sind ${z(t.strecke)} km` : ''}.</span>` : ''}
    </button></li>`).join('')}</ul>
    <section><h2 style="margin-bottom:10px">Auswertung</h2><div class="rollen"><table>
      <thead><tr><th></th><th>km</th><th>Liter</th><th>Kosten</th><th>l/100 km</th><th>Bordcomp.</th><th>€ je Liter</th></tr></thead>
      <tbody>${zl('Summe', [z(k.km), z(k.liter, 2), eur(k.kosten), '', '', ''])}
      ${zl('Mittelwert', [z(s.gefahren.mittel), z(s.liter.mittel, 2), eur(s.summe.mittel), z(k.verbrauch, 2), z(s.bc.mittel, 2), eur(k.literpreis, 3)])}
      ${reihe('Höchster', 'max')}${reihe('Niedrigster', 'min')}</tbody></table></div></section>
    <section><h2 style="margin-bottom:10px">Nach Jahr</h2><div class="rollen"><table>
      <thead><tr><th>Jahr</th><th>Tankungen</th><th>km</th><th>Liter</th><th>Kosten</th><th>l/100 km</th></tr></thead>
      <tbody>${jahre(l).map(j => zl(j.jahr, [j.anzahl, z(j.km), z(j.liter, 2), eur(j.kosten), z(j.verbrauch, 2)])).join('')}</tbody></table></div></section>`}</div>`;
}
const leerText = () => '<p class="leise">Noch keine Tankungen. Trag unter „Tanken“ die erste ein oder importiere in den Einstellungen deine Daten.</p>';

function kostenSeite() {
  const g = gesamt(daten), f = daten.fahrzeug, l = berechne(daten.tankungen), t = l.at(-1);
  const kmSeit = t && f.kaufkm ? t.km - f.kaufkm : null;
  const sortiert = [...daten.kosten].sort((a, b) => (b.datum || '9999').localeCompare(a.datum || '9999'));
  inhalt.innerHTML = `<div class="seite"><h1>Kosten</h1>
    <section class="karte"><dl class="zeilen" style="margin:0">
      ${zeile('Fahrzeug und Anmeldung', eur(g.fahrzeug))}${zeile('Ersatzteile und Reparaturen', eur(g.teile))}${zeile('Gesamt inkl. Auto', eur(g.mitAuto), 1)}
      ${zeile('Kraftstoff', eur(g.sprit))}${zeile('Alles zusammen', eur(g.alles), 1)}
      ${kmSeit > 0 ? zeile(`Laufende Kosten je km (${z(kmSeit)} km seit Kauf)`, eur((g.teile + g.sprit) / kmSeit, 3)) : ''}
    </dl></section>
    <section><div class="kopf" style="margin-bottom:10px;align-items:center"><h2>Ersatzteile und Reparaturen</h2><button class="knopf" data-tun="kosten-neu">Kosten eintragen</button></div>
      ${sortiert.length ? `<ul class="liste">${sortiert.map(k => `<li><button data-kosten="${k.id}"><span>${esc(k.text)}</span><span class="zahl">${k.preis === null ? 'offen' : eur(k.preis)}</span><span class="klein">${tag(k.datum)}${k.km ? ', ' + z(k.km) + ' km' : ''}</span></button></li>`).join('')}</ul>` : '<p class="leise">Noch nichts eingetragen.</p>'}</section>
    <section><div class="kopf" style="align-items:center"><h2>Fahrzeug</h2><button class="knopf" data-tun="fahrzeug">Bearbeiten</button></div>
      <dl class="zeilen">${zeile('Gekauft am', f.kaufdatum ? tag(f.kaufdatum) : '–')}${zeile('Kilometerstand beim Kauf', f.kaufkm ? z(f.kaufkm) + ' km' : '–')}${zeile('Kaufpreis', eur(f.kaufpreis))}${zeile('Anmeldung', eur(f.anmeldung))}${zeile('Fahrgestellnummer', esc(f.fin) || '–')}</dl></section></div>`;
}

// ---------- Diagramme ----------
/** Durchschnittliche Abweichung Bordcomputer minus Realverbrauch, nur Tankungen mit beiden Werten. */
function bcAbweichung(punkte) {
  const p = punkte.filter(t => t.verbrauch > 0 && t.bc > 0);
  if (!p.length) return '';
  const m = f => p.reduce((q, t) => q + f(t), 0) / p.length;
  const real = m(t => t.verbrauch), bc = m(t => t.bc), d = bc - real, vz = Math.abs(d) < 0.005 ? '±' : d > 0 ? '+' : '−';
  const satz = vz === '±' ? 'Der Bordcomputer trifft den tatsächlichen Verbrauch im Schnitt genau.'
    : `Der Bordcomputer zeigt im Schnitt ${z(Math.abs(d), 2)} l/100 km (${z(Math.abs(d) / real * 100, 1)} %) zu ${d > 0 ? 'viel' : 'wenig'} an.`;
  return `<section class="karte"><h2>Bordcomputer und Realverbrauch</h2><dl class="zeilen">
    ${zeile('Tatsächlich', z(real, 2) + ' l/100 km')}${zeile('Laut Bordcomputer', z(bc, 2) + ' l/100 km')}${zeile('Durchschnittliche Differenz', vz + z(Math.abs(d), 2) + ' l/100 km', 1)}</dl>
    <p class="klein leise" style="margin-top:8px">${satz} Mittelwert aus ${p.length === 1 ? 'einer Tankung' : p.length + ' Tankungen'} im gewählten Zeitraum.</p></section>`;
}

const ARTEN = {
  verbrauch: { name: 'Verbrauch', titel: 'Verbrauch in l/100 km', art: 'saeulen', reihen: [['Tatsächlich', '--reihe1', t => t.verbrauch], ['Laut Bordcomputer', '--reihe2', t => t.bc]], f: v => z(v, 2), a: v => z(v, v % 1 ? 1 : 0), nur: t => t.verbrauch !== null },
  preis: { name: 'Literpreis', titel: 'Literpreis in Euro', art: 'band', reihen: [['Literpreis', '--reihe2', t => t.literpreis]], f: v => eur(v, 3), a: v => z(v, 2), ab0: false, fuss: 'Die Achse beginnt nicht bei null, damit die Schwankungen sichtbar sind.' },
  tankung: { name: 'Kosten je Tankung', titel: 'Kosten je Tankung in Euro', art: 'saeulen', reihen: [['Kosten', '--reihe1', t => t.summe]], f: v => eur(v), a: v => z(v) },
  strecke: { name: 'Strecke', titel: 'Gefahrene Kilometer je Tankung', art: 'saeulen', reihen: [['Strecke', '--reihe1', t => t.gefahren]], f: v => z(v) + ' km', a: v => z(v), nur: t => t.gefahren !== null },
  monat: { name: 'Pro Monat', titel: 'Kosten pro Monat in Euro', art: 'gestapelt', reihen: [['Kraftstoff', '--reihe1', m => m.sprit], ['Ersatzteile und Reparaturen', '--reihe2', m => m.teile]], f: v => eur(v), a: v => z(v) },
  gesamt: { name: 'Gesamtkosten', titel: 'Gesamtkosten nach Bereich', art: 'ring' },
};
/**
 * Sommer und Winter im Vergleich, über alle Einträge. Winter: 1. November bis 15. April (Winterreifenzeit in Österreich).
 * Der Sprit einer Tankung wurde seit der vorigen verbraucht, deshalb zählt die Mitte zwischen beiden Tagen.
 */
function saisonVergleich(l) {
  const g = { sommer: { liter: 0, km: 0, n: 0 }, winter: { liter: 0, km: 0, n: 0 } };
  l.forEach((t, i) => {
    if (t.verbrauch === null) return;
    const a = Date.parse(l[i - 1]?.datum ?? t.datum), b = Date.parse(t.datum);
    const md = new Date((a + b) / 2).toISOString().slice(5, 10), s = g[md >= '11-01' || md <= '04-15' ? 'winter' : 'sommer'];
    s.liter += t.liter; s.km += t.gefahren; s.n++;
  });
  const v = s => s.n ? s.liter / s.km * 100 : null, so = v(g.sommer), wi = v(g.winter);
  const anz = s => s.n === 1 ? '1 Tankung' : s.n + ' Tankungen', wert = x => x === null ? 'noch keine Werte' : z(x, 2) + ' l/100 km';
  let satz = 'Der Vergleich erscheint, sobald es Tankungen aus Sommer und Winter gibt.', diff = '';
  if (so !== null && wi !== null) {
    const d = wi - so, gleich = Math.abs(d) < 0.005;
    diff = zeile('Winter gegenüber Sommer', (gleich ? '±' : d > 0 ? '+' : '−') + z(Math.abs(d), 2) + ' l/100 km', 1);
    satz = gleich ? 'Im Winter und im Sommer ist der Verbrauch gleich.' : `Im Winter verbraucht das Auto ${z(Math.abs(d) / so * 100, 1)} % ${d > 0 ? 'mehr' : 'weniger'} als im Sommer.`;
    if (Math.min(g.sommer.n, g.winter.n) < 5) satz += ' Noch ein vorläufiger Wert, weil erst wenige Tankungen vorliegen.';
  }
  return `<section class="karte"><h2>Sommer und Winter</h2><dl class="zeilen">
    ${zeile(`Sommer (${anz(g.sommer)})`, wert(so))}${zeile(`Winter (${anz(g.winter)})`, wert(wi))}${diff}</dl>
    <p class="klein leise" style="margin-top:8px">${satz} Winter ist 1. November bis 15. April. Es zählen alle Tankungen, unabhängig vom gewählten Zeitraum.</p></section>`;
}

/** Mittelwert über alle Einträge, unabhängig vom gewählten Zeitraum. */
function langzeit(l, art) {
  const k = kennzahlen(l), seit = `seit ${tag(l[0].datum)}`, m = monate(l, daten.kosten);
  const tank = n => `Über alle ${n} Tankungen ${seit}.`;
  const imMonat = m.reduce((q, x) => q + x.sprit + x.teile, 0) / m.length;
  const mitStrecke = l.filter(t => t.verbrauch !== null);
  const eins = (linie, text, hinweis) => ({ linie, zeilen: [['Ø Langzeitmittel', text]], text: hinweis });
  switch (art) {
    case 'verbrauch': return eins(k.verbrauch, z(k.verbrauch, 2) + ' l/100 km', `Tatsächlicher Verbrauch. ${tank(mitStrecke.length)}`);
    case 'preis': return eins(k.literpreis, eur(k.literpreis, 3), tank(l.length));
    case 'tankung': return eins(k.spalten.summe.mittel, eur(k.spalten.summe.mittel), tank(l.length));
    case 'strecke': return eins(k.spalten.gefahren.mittel, z(k.spalten.gefahren.mittel) + ' km', tank(l.filter(t => t.gefahren !== null).length));
    case 'monat': return eins(imMonat, eur(imMonat), `Kraftstoff und Reparaturen, über ${m.length === 1 ? 'einen Monat' : m.length + ' Monate'} ${seit}.`);
    default: return { linie: null, zeilen: [['Ø Laufende Kosten im Monat', eur(imMonat)]], text: `Kraftstoff und Reparaturen ohne Kaufpreis und Anmeldung, über ${m.length === 1 ? 'einen Monat' : m.length + ' Monate'}.` };
  }
}

let sicht = { art: 'verbrauch', raum: '12', vorne: true }, bild = null;

async function diagramme() {
  const l = berechne(daten.tankungen);
  if (!l.length) { inhalt.innerHTML = `<div class="seite"><h1>Diagramme</h1>${leerText()}</div>`; return; }
  const js = jahre(l).map(j => j.jahr);
  const raeume = [['12', 'Letzte 12'], ...js.slice(0, 3).map(j => [j, j]), ['alle', 'Alle']];
  const d = ARTEN[sicht.art], ring = d.art === 'ring';
  if (!raeume.some(r => r[0] === sicht.raum)) sicht.raum = '12';
  const gedrueckt = b => `aria-pressed="${b}"`;

  let punkte, def, legende;
  const mittel = langzeit(l, sicht.art);
  const passt = datum => !/^\d{4}$/.test(sicht.raum) || datum.startsWith(sicht.raum);
  if (ring) {
    const g = gesamt(daten);
    punkte = [['Fahrzeug und Anmeldung', '--reihe3', g.fahrzeug], ['Kraftstoff', '--reihe1', g.sprit], ['Ersatzteile und Reparaturen', '--reihe2', g.teile]].filter(p => p[2] > 0);
    def = { art: 'ring', titel: d.titel, reihen: punkte.map(p => ({ farbe: p[1], werte: [p[2]] })) };
    legende = punkte.map(p => [p[0], p[1], eur(p[2])]);
  } else {
    punkte = sicht.art === 'monat' ? monate(l, daten.kosten).filter(m => passt(m.monat)) : l.filter(d.nur || (() => true)).filter(t => passt(t.datum));
    if (sicht.raum === '12') punkte = punkte.slice(-12);
    const reihen = d.reihen.filter(r => punkte.some(p => r[2](p)));
    def = { art: d.art, titel: d.titel, mittel: mittel.linie, ab0: d.ab0, format: d.a, xText: punkte.map(p => p.monat ? monat(p.monat) : kurz(p.datum)), reihen: reihen.map(r => ({ farbe: r[1], werte: punkte.map(p => r[2](p) ?? null) })) };
    legende = reihen.length > 1 ? reihen.map(r => [r[0], r[1]]) : [];
    def.r = reihen;
  }
  const kopfzeile = p => p.monat ? monat(p.monat, 'long') : tag(p.datum);
  inhalt.innerHTML = `<div class="seite"><h1>Diagramme</h1>
    <div class="chips" role="group" aria-label="Diagramm">${Object.entries(ARTEN).map(([k, v]) => `<button data-art="${k}" ${gedrueckt(k === sicht.art)}>${v.name}</button>`).join('')}</div>
    <section class="karte"><h2>${d.titel}</h2>
      <div class="ablese klein" aria-live="polite"></div>
      <div class="buehne"></div>
      ${legende.length ? `<div class="legende">${legende.map(e => `<span><i style="background:var(${e[1]})"></i>${e[0]}${e[2] ? ` <span class="zahl">${e[2]}</span>` : ''}</span>`).join('')}</div>` : ''}
      <dl class="zeilen langzeit">${mittel.zeilen.map(m => zeile(m[0], m[1], 1)).join('')}</dl><p class="klein leise">${mittel.text}</p>
      ${d.fuss ? `<p class="klein leise" style="margin-top:8px">${d.fuss}</p>` : ''}
    </section>
    <div class="steuer">${ring ? '' : `<div class="wahl" role="group" aria-label="Zeitraum">${raeume.map(r => `<button data-raum="${r[0]}" ${gedrueckt(r[0] === sicht.raum)}>${r[0] === '12' && sicht.art === 'monat' ? '12 Monate' : r[1]}</button>`).join('')}</div>`}
      <div class="wahl" role="group" aria-label="Ansicht"><button data-vorne="1" ${gedrueckt(sicht.vorne)}>Von vorn</button><button data-vorne="0" ${gedrueckt(!sicht.vorne)}>3D</button></div></div>
    ${ring ? '' : `
    ${sicht.art === 'verbrauch' ? bcAbweichung(punkte) + saisonVergleich(l) : ''}
    <details><summary>Als Tabelle</summary><div class="rollen"><table><thead><tr><th>${sicht.art === 'monat' ? 'Monat' : 'Datum'}</th>${def.r.map(r => `<th>${r[0]}</th>`).join('')}</tr></thead><tbody>${[...punkte].reverse().map(p => `<tr><td>${kopfzeile(p)}</td>${def.r.map(r => `<td>${r[2](p) === null ? '–' : d.f(r[2](p))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`}</div>`;
  const aktiv = $('.chips [aria-pressed=true]'); aktiv.parentElement.scrollLeft = aktiv.offsetLeft - 60;

  const ablese = $('.ablese'), buehne = $('.buehne');
  const zeigeWert = i => {
    if (i === null) { ablese.innerHTML = `<span class="leise">${ring ? 'Bereich' : sicht.art === 'preis' ? 'Punkt' : 'Säule'} antippen für den genauen Wert${sicht.vorne ? '' : ', seitlich wischen zum Drehen'}.</span>`; return; }
    const p = punkte[i];
    ablese.innerHTML = ring ? `<strong>${p[0]}</strong><br><span class="zahl">${eur(p[2])}</span>`
      : `<strong>${kopfzeile(p)}</strong><br>${def.r.map(r => { const v = r[2](p); return v === null ? '' : `${def.r.length > 1 ? r[0] + ' ' : ''}<span class="zahl">${d.f(v)}</span>`; }).filter(Boolean).join(', ')}`;
  };
  zeigeWert(null);
  if (!punkte.length) { buehne.innerHTML = '<p class="leer">Für diesen Zeitraum gibt es noch keine Werte.</p>'; return; }
  try {
    const { Diagramm3D } = await import('./diagramm3d.js');
    if (!buehne.isConnected) return;
    bild = new Diagramm3D(buehne, zeigeWert); bild.hinweis = () => { if (bild.wahl === null) zeigeWert(null); }; bild.zeige(def, sicht.vorne);
  } catch (e) {
    console.error(e);
    if (!buehne.isConnected) return;
    buehne.innerHTML = '<p class="leer">Dieses Gerät kann die 3D-Ansicht nicht darstellen. Die Werte stehen in der Tabelle darunter.</p>';
    const t = $('details', inhalt); if (t) t.open = true;
  }
}
function raeumeBild() { if (bild) { bild.ro.disconnect(); bild.lauf = -1; bild.leere(); bild.def = null; bild.r.dispose(); bild.r.forceContextLoss(); bild = null; } }

// ---------- Einstellungen ----------
function einstellungen() {
  const th = merke.lies('thema', 'auto'), s = merke.lies('gesichert', '');
  inhalt.innerHTML = `<div class="seite"><h1>Einstellungen</h1>
    <section><h2 style="margin-bottom:10px">Darstellung</h2><div class="wahl" role="group" aria-label="Darstellung">${[['light', 'Hell'], ['dark', 'Dunkel'], ['auto', 'Automatisch']].map(([k, n]) => `<button data-thema="${k}" aria-pressed="${k === th}">${n}</button>`).join('')}</div>
      <p class="klein leise" style="margin-top:8px">Automatisch folgt der Einstellung deines Geräts.</p></section>
    <section><h2>Daten</h2><p class="leise" style="margin:6px 0 12px">Deine Einträge liegen nur auf diesem Gerät. Mit Export und Import bringst du sie auf ein anderes. ${s ? `Zuletzt gesichert: ${tag(s)}.` : 'Noch keine Sicherung erstellt.'}</p>
      <div class="knoepfe"><button class="knopf" data-tun="export">Sicherung exportieren</button><button class="knopf" data-tun="import">Daten importieren</button><button class="knopf" data-tun="csv">Tankungen als CSV</button><button class="knopf weg" data-tun="leeren">Alle Daten löschen</button></div></section>
    <section class="changelog"><h2 style="margin-bottom:10px">Changelog</h2>${CHANGELOG.map(c => `<div class="karte" style="margin-bottom:10px"><h3>Version ${c.version}</h3><p class="klein leise">${tag(c.datum)}</p><ul>${c.punkte.map(p => `<li>${p}</li>`).join('')}</ul></div>`).join('')}</section></div>`;
}

function setzeThema(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  $('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
}

async function gibAus(name, text, typ) {
  const datei = new File([text], name, { type: typ });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(datei); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000); return true;
}
const csvText = s => { s = String(s ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

function importiere() {
  // Sichtbares, echtes Dateifeld: Safari meldet bei unsichtbaren Feldern die Auswahl oft nicht zurück.
  oeffne(`<p style="margin-bottom:14px">Wähle die Datei „Insignia-Daten.json“ oder eine Sicherung aus dieser App.</p>
    <input type="file" id="imp-datei" class="datei" aria-label="Sicherungsdatei">
    <details><summary>Inhalt stattdessen einfügen</summary><div class="mehr">
      <textarea id="imp-text" rows="5" aria-label="Inhalt der JSON-Datei" placeholder="Gesamten Inhalt der JSON-Datei hier einfügen"></textarea>
      <button class="knopf" id="imp-los">Text importieren</button></div></details>
    <p class="fehler" id="imp-fehler" role="alert" style="margin:10px 0"></p>
    <div class="knoepfe"><button class="knopf" data-tun="zu">Abbrechen</button></div>`, 'Daten importieren');
  const zeigeF = s => { $('#imp-fehler').textContent = s; };
  const verarbeite = text => {
    try {
      let roh;
      try { roh = JSON.parse(text.replace(/^\uFEFF/, '').trim()); } catch { throw new Error('Das ist kein lesbares JSON. Nimm die Datei „Insignia-Daten.json“, nicht die ZIP oder die Numbers-Liste.'); }
      const neu = pruefeSicherung(roh);
      const tun = () => { dialog.close(); aendere(() => { daten = neu; }, `${neu.tankungen.length} Tankungen importiert`); };
      if (!daten.tankungen.length && !daten.kosten.length) return tun();
      dialog.close();
      oeffne(`<p style="margin-bottom:16px">Auf diesem Gerät sind ${daten.tankungen.length} Tankungen gespeichert. Der Import ersetzt sie durch ${neu.tankungen.length} aus der Datei.</p><div class="knoepfe"><button class="knopf" data-tun="zu">Abbrechen</button><button class="knopf haupt" id="ja">Ersetzen</button></div>`, 'Vorhandene Daten ersetzen?');
      $('#ja').onclick = tun;
    } catch (x) { zeigeF(x.message); }
  };
  $('#imp-datei').addEventListener('change', e => {
    const d = e.target.files[0]; if (!d) return;
    zeigeF('');
    const l = new FileReader();
    l.onload = () => verarbeite(String(l.result));
    l.onerror = () => zeigeF('Die Datei ließ sich nicht lesen. Liegt sie in iCloud, lade sie zuerst in der Dateien-App.');
    l.readAsText(d);
  });
  $('#imp-los').onclick = () => { zeigeF(''); verarbeite($('#imp-text').value); };
}

const TUN = {
  import: importiere,
  'kosten-neu': () => bearbeiteKosten(null),
  fahrzeug: bearbeiteFahrzeug,
  async export() { if (await gibAus(`Insignia-Sicherung-${heute()}.json`, JSON.stringify(daten, null, 1), 'application/json')) { merke.setze('gesichert', heute()); if (location.hash === '#einstellungen') einstellungen(); } },
  csv() {
    const k = [['Datum', 'Kilometerstand', 'Gefahrene km', 'Getankte Liter', 'Kosten je Tank', 'Verbrauch tats.', 'Verbrauch laut BC', 'Kosten je Liter', 'Kraftstofftyp']];
    const n = (v, s) => v === null ? '' : v.toFixed(s).replace('.', ',');
    for (const t of berechne(daten.tankungen)) k.push([t.datum.split('-').reverse().join('.'), t.km, n(t.gefahren, 1), n(t.liter, 2), n(t.summe, 2), n(t.verbrauch, 2), n(t.bc, 2), n(t.literpreis, 3), csvText(t.sorte)]);
    gibAus(`Insignia-Tankungen-${heute()}.csv`, '\ufeff' + k.map(r => r.join(';')).join('\r\n'), 'text/csv');
  },
  leeren() {
    oeffne('<p style="margin-bottom:16px">Alle Tankungen, Kosten und Fahrzeugdaten auf diesem Gerät werden gelöscht. Exportiere vorher eine Sicherung, wenn du sie behalten willst.</p><div class="knoepfe"><button class="knopf" data-tun="zu">Abbrechen</button><button class="knopf weg" id="ja">Alle Daten löschen</button></div>', 'Alle Daten löschen?');
    $('#ja').onclick = () => { dialog.close(); aendere(() => { daten = leeren(); }, 'Alle Daten gelöscht'); };
  },
};

inhalt.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tun) TUN[d.tun]?.();
  else if (d.tank) bearbeiteTankung(d.tank);
  else if (d.kosten) bearbeiteKosten(d.kosten);
  else if (d.thema) { merke.setze('thema', d.thema); setzeThema(d.thema); einstellungen(); $(`[data-thema=${d.thema}]`).focus(); }
  else if (d.art || d.raum) { const y = scrollY; if (d.art) { sicht.art = d.art; sicht.vorne = true; } else sicht.raum = d.raum; zeige(); scrollTo(0, y); $(d.art ? `[data-art=${d.art}]` : `[data-raum="${d.raum}"]`)?.focus({ preventScroll: true }); }
  else if (d.vorne) { sicht.vorne = d.vorne === '1'; b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); bild?.ansicht(sicht.vorne); bild?.hinweis(); }
});

const SEITEN = { start, verlauf, diagramme, kosten: kostenSeite, einstellungen };
function zeige() {
  raeumeBild();
  const s = SEITEN[location.hash.slice(1)] ? location.hash.slice(1) : 'start';
  document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === '#' + s ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  SEITEN[s]();
}
addEventListener('hashchange', () => { sicht.vorne = true; zeige(); scrollTo(0, 0); });
addEventListener('storage', e => { if (e.key === 'insignia-b.daten') { daten = laden(); zeige(); } });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { setzeThema(merke.lies('thema', 'auto')); if (bild) zeige(); });
setzeThema(merke.lies('thema', 'auto'));
zeige();

// Offline-Betrieb und Hinweis auf neue Versionen
if ('serviceWorker' in navigator) {
  const vorher = !!navigator.serviceWorker.controller; let neu = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (vorher && neu) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(r => {
    const bereit = w => melde('Neue Version verfügbar', 'Laden', () => { neu = true; w.postMessage('jetzt'); });
    if (r.waiting && vorher) bereit(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && vorher) bereit(w); }); });
  }).catch(e => console.warn('Offline-Betrieb nicht verfügbar', e));
}
