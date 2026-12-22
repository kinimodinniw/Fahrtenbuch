// Daten liegen nur in diesem Browser (localStorage) – nie im Repository.
const KEY = 'insignia-b.daten';
const leer = () => ({
  app: 'insignia-b', version: 1,
  fahrzeug: { name: 'Insignia B', fin: '', kaufdatum: null, kaufkm: null, kaufpreis: null, anmeldung: null },
  tankungen: [], kosten: [],
});

export const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const num = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const dat = v => (/^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) ? v : null);
const txt = v => (typeof v === 'string' ? v.trim().slice(0, 200) : '');

/** Prüft und säubert eine Sicherung. Wirft einen Fehler, wenn sie nicht zur App passt. */
export function pruefeSicherung(roh) {
  if (!roh || roh.app !== 'insignia-b' || !Array.isArray(roh.tankungen) || !Array.isArray(roh.kosten))
    throw new Error('Das ist keine Sicherung dieser App. Wähle eine JSON-Datei, die hier exportiert wurde.');
  const f = roh.fahrzeug || {};
  const tankungen = roh.tankungen.map(t => ({
    id: neueId(), datum: dat(t.datum), km: num(t.km), liter: num(t.liter), summe: num(t.summe),
    strecke: num(t.strecke) || null, bc: num(t.bc) || null, sorte: txt(t.sorte), luecke: t.luecke === true,
  }));
  if (tankungen.some(t => !t.datum || !t.km || !t.liter || !t.summe))
    throw new Error('In der Sicherung ist mindestens eine Tankung unvollständig. Es wurde nichts übernommen.');
  return {
    ...leer(),
    fahrzeug: { name: txt(f.name) || 'Insignia B', fin: txt(f.fin), kaufdatum: dat(f.kaufdatum), kaufkm: num(f.kaufkm), kaufpreis: num(f.kaufpreis), anmeldung: num(f.anmeldung) },
    tankungen,
    kosten: roh.kosten.map(k => ({ id: neueId(), text: txt(k.text) || 'Ohne Beschreibung', datum: dat(k.datum), km: num(k.km), preis: num(k.preis) })),
  };
}

export function laden() {
  let s = null;
  try { s = localStorage.getItem(KEY); } catch { /* Speicher gesperrt */ }
  if (!s) return leer();
  try { return { ...leer(), ...JSON.parse(s) }; }
  catch {
    try { localStorage.setItem(KEY + '.defekt', s); } catch { /* egal */ }
    return leer();
  }
}

export function sichern(daten) {
  try { localStorage.setItem(KEY, JSON.stringify(daten)); return true; } catch { return false; }
}
export const leeren = leer;

export const merke = {
  lies(k, sonst) { try { return localStorage.getItem('insignia-b.' + k) ?? sonst; } catch { return sonst; } },
  setze(k, v) { try { localStorage.setItem('insignia-b.' + k, v); } catch { /* egal */ } },
};
