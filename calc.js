// Alle Berechnungen. Keine Anzeige, kein Speicher.

export const TAG = 86400000;

/** Deutsche oder englische Schreibweise einlesen. ganz=true: Kilometerstand (123.456 = 123456). */
export function zahl(text, ganz = false) {
  let s = String(text ?? '').replace(/[\s€'’]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (ganz ? /^\d{1,3}(\.\d{3})+$/.test(s) : /^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(s)) return NaN;
  return Number(s);
}

const mittel = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const summe = a => a.reduce((x, y) => x + y, 0);
const da = v => v !== null && v !== undefined && Number.isFinite(v);

/**
 * Rechnet zu jeder Tankung Strecke, Verbrauch und Literpreis aus.
 * Eine selbst eingetragene Strecke (Tageskilometer) hat Vorrang vor der Differenz der Kilometerstände.
 */
export function berechne(tankungen) {
  const sortiert = [...tankungen].sort((a, b) => a.km - b.km);
  return sortiert.map((t, i) => {
    const vor = sortiert[i - 1];
    const differenz = vor ? t.km - vor.km : null;
    const gefahren = da(t.strecke) ? t.strecke : (t.luecke ? null : differenz);
    return {
      ...t,
      differenz,
      gefahren,
      verbrauch: gefahren > 0 ? t.liter / gefahren * 100 : null,
      literpreis: t.liter > 0 ? t.summe / t.liter : null,
      kostenJeKm: gefahren > 0 ? t.summe / gefahren : null,
      // Der Tacho ist deutlich weiter als die eingetragene Strecke: dazwischen fehlt eine Tankung.
      fehlt: !!vor && (!!t.luecke || (da(t.strecke) && differenz - t.strecke > 50)),
    };
  });
}

/** Kennzahlen über eine Liste berechneter Tankungen. */
export function kennzahlen(liste) {
  const mitStrecke = liste.filter(t => t.verbrauch !== null);
  const km = summe(mitStrecke.map(t => t.gefahren));
  const liter = summe(liste.map(t => t.liter));
  const kosten = summe(liste.map(t => t.summe));
  const spalte = f => {
    const w = liste.map(f).filter(da);
    return w.length ? { mittel: mittel(w), max: Math.max(...w), min: Math.min(...w) } : { mittel: null, max: null, min: null };
  };
  return {
    anzahl: liste.length, km, liter, kosten,
    // Gewichtet: nur Liter, zu denen es auch eine Strecke gibt.
    verbrauch: km ? summe(mitStrecke.map(t => t.liter)) / km * 100 : null,
    literpreis: liter ? kosten / liter : null,
    kostenJeKm: km ? summe(mitStrecke.map(t => t.summe)) / km : null,
    spalten: {
      gefahren: spalte(t => t.gefahren), liter: spalte(t => t.liter), summe: spalte(t => t.summe),
      verbrauch: spalte(t => t.verbrauch), bc: spalte(t => t.bc), literpreis: spalte(t => t.literpreis),
    },
  };
}

export function jahre(liste) {
  const m = new Map();
  for (const t of liste) {
    const j = t.datum.slice(0, 4);
    if (!m.has(j)) m.set(j, []);
    m.get(j).push(t);
  }
  return [...m].sort((a, b) => b[0].localeCompare(a[0])).map(([jahr, l]) => ({ jahr, ...kennzahlen(l) }));
}

/** Lückenlose Monate vom ersten bis zum letzten Eintrag. */
export function monate(liste, kosten = []) {
  const alle = [...liste.map(t => t.datum), ...kosten.filter(k => k.datum && da(k.preis)).map(k => k.datum)].sort();
  if (!alle.length) return [];
  let [j, m] = alle[0].split('-').map(Number);
  const ende = alle.at(-1).slice(0, 7);
  const out = [];
  for (let n = 0; n < 1200; n++) {
    const key = `${j}-${String(m).padStart(2, '0')}`;
    out.push({
      monat: key,
      sprit: summe(liste.filter(t => t.datum.startsWith(key)).map(t => t.summe)),
      teile: summe(kosten.filter(k => k.datum?.startsWith(key) && da(k.preis)).map(k => k.preis)),
    });
    if (key >= ende) break;
    if (++m > 12) { m = 1; j++; }
  }
  return out;
}

export function spritProMonat(liste) {
  const m = monate(liste);
  return m.length ? summe(m.map(x => x.sprit)) / m.length : null;
}

export function gesamt(daten) {
  const f = daten.fahrzeug;
  const fahrzeug = (f.kaufpreis || 0) + (f.anmeldung || 0);
  const teile = summe(daten.kosten.map(k => k.preis).filter(da));
  const sprit = summe(daten.tankungen.map(t => t.summe));
  return { fahrzeug, teile, sprit, mitAuto: fahrzeug + teile, alles: fahrzeug + teile + sprit };
}

/**
 * Prüft eine Eingabe gegen die übrigen Tankungen.
 * fehler verhindert das Speichern, hinweis nicht.
 */
export function pruefe(neu, andere) {
  const fehler = {};
  if (!da(neu.km) || neu.km <= 0) fehler.km = 'Kilometerstand als Zahl eintragen, z. B. 169.500.';
  if (!da(neu.liter) || neu.liter <= 0) fehler.liter = 'Getankte Liter eintragen, z. B. 52,31.';
  if (!da(neu.summe) || neu.summe <= 0) fehler.summe = 'Gesamtsumme eintragen, z. B. 98,40.';
  if (!/^\d{4}-\d\d-\d\d$/.test(neu.datum || '')) fehler.datum = 'Datum wählen.';
  for (const [k, n] of [['bc', 'Verbrauch laut Bordcomputer'], ['strecke', 'Tageskilometer']])
    if (neu[k] !== null && !(neu[k] > 0)) fehler[k] = `${n} als Zahl eintragen oder leer lassen.`;
  const f = n => n.toLocaleString('de-DE');
  if (!fehler.km && !fehler.datum) {
    const davor = andere.filter(t => t.datum < neu.datum && t.km >= neu.km).sort((a, b) => b.km - a.km)[0];
    const danach = andere.filter(t => t.datum > neu.datum && t.km <= neu.km).sort((a, b) => a.km - b.km)[0];
    const gleich = andere.find(t => t.km === neu.km);
    if (gleich) fehler.km = `Zu ${f(neu.km)} km gibt es schon eine Tankung.`;
    else if (davor) fehler.km = `Der Stand muss über ${f(davor.km)} km liegen (letzte Tankung davor).`;
    else if (danach) fehler.km = `Der Stand muss unter ${f(danach.km)} km liegen (nächste Tankung danach).`;
  }
  const hinweise = [];
  if (!Object.keys(fehler).length) {
    const e = berechne([...andere, { ...neu, id: '§' }]).find(t => t.id === '§');
    if (e.verbrauch !== null && (e.verbrauch < 3.5 || e.verbrauch > 15))
      hinweise.push('Der Verbrauch ist ungewöhnlich. Falls du eine Tankung nicht eingetragen hast, setz unter „Weitere Angaben“ den Haken.');
    if (e.literpreis < 0.9 || e.literpreis > 3.5) hinweise.push('Der Literpreis ist ungewöhnlich. Stimmen Liter und Summe?');
  }
  return { fehler, hinweise };
}
