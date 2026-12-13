// Lettore di tab ASCII incollate (formato da sito o da forum):
//
//   e|-----------------|---------5h7p5-------|
//   B|--------8--------|-----8-----------8---|   repeat 2x
//   G|---7-------7-----|--------------------|
//   ...
//
// Regole:
// - un «rigo» è un gruppo di 6 righe consecutive che cominciano con il nome della corda
//   (e B G D A E, in alto il mi cantino) seguito da | o -; le righe senza nome vanno bene se sono 6
//   di fila e piene di trattini;
// - i numeri vicini sono un tasto solo (17 = diciassettesimo); oltre il 24 si spezzano a coppie;
// - h p = hammer-on / pull-off, / \ s = slide (in 3D: legato), b o ^ = bend (b9 = fino al 9,
//   senza arrivo un tono sopra), ~ = vibrato, t T = tapping, x = nota stoppata (saltata),
//   r = rilascio del bend (ignorato);
// - note nella stessa colonna suonano insieme;
// - la tab ASCII non scrive il ritmo: la distanza fra le note fa da indicazione approssimativa.
//   Lo spazio più frequente fra due note vale un passo; il doppio due passi, e così via (max 4);
// - «repeat 4x», «x4», «4x» scritti accanto al rigo lo ripetono (fino a 8 volte).

const NAMES = { e: 0, b: 1, g: 2, d: 3, a: 4 };   // la E maiuscola in basso è il mi grave

function stringOf(name, idx) {
  // e/E: la prima del rigo è il cantino, la sesta il mi grave
  if (/^e$/i.test(name)) return idx === 0 ? 0 : idx === 5 ? 5 : name === 'e' ? 0 : 5;
  return NAMES[name.toLowerCase()];
}

// separa le righe di tab dal resto (titoli, accordi, commenti) e le raggruppa a sei
function findSystems(text) {
  const lines = text.replace(/\t/g, '    ').split(/\r?\n/);
  const systems = [];
  for (let i = 0; i + 5 < lines.length; i++) {
    const six = lines.slice(i, i + 6);
    if (!six.every(isTabLine)) continue;
    const extra = lines.slice(Math.max(0, i - 1), i + 7).join(' ');
    systems.push({ lines: six, first: i, repeat: repeatOf(extra) });
    i += 5;
  }
  return systems;
}

function isTabLine(l) {
  const m = /^\s*([eEbBgGdDaA])?\s*[|:]?(.*)$/.exec(l);
  if (!m) return false;
  const body = m[2];
  const dashes = (body.match(/-/g) || []).length;
  return dashes >= 4 && /^[-|0-9hpbrtTsx~^/\\()<>.*=\s]/.test(body.trimStart());
}

function repeatOf(s) {
  const m = /(?:repeat|ripeti|rip\.?)\s*(?:x\s*)?(\d+)\s*x?|(\d+)\s*x\b|\bx\s*(\d+)/i.exec(s.replace(/[-|0-9hpbrtsTx~^/\\]{6,}/g, ' '));
  const n = m ? +(m[1] || m[2] || m[3]) : 1;
  return Math.max(1, Math.min(8, n));
}

// un rigo → eventi { col, notes:[...] } in ordine di colonna
function readSystem(sys, warn) {
  const rows = sys.lines.map((l, idx) => {
    const m = /^\s*([eEbBgGdDaA])?\s*([|:]?)(.*)$/.exec(l);
    const string = m[1] ? stringOf(m[1], idx) : idx;
    // il contenuto parte dopo il nome: le colonne sono allineate per posizione nella riga
    const start = l.length - m[3].length;
    return { string, body: l, start };
  });
  // allinea: tutte le righe partono dalla stessa colonna (quella più a destra fra gli inizi)
  const start = Math.max(...rows.map(r => r.start));
  const byCol = new Map();
  const bars = new Set();
  rows.forEach(r => {
    const s = r.body.slice(start);
    let i = 0, tapNext = false;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '|') { bars.add(i); i++; continue; }
      if (ch === 't' || ch === 'T') { tapNext = true; i++; continue; }
      if (/\d/.test(ch)) {
        let j = i; while (j < s.length && /\d/.test(s[j])) j++;
        let digits = s.slice(i, j);
        const frets = [];
        while (digits.length) {
          if (+digits <= 24) { frets.push(+digits); break; }
          frets.push(+digits.slice(0, 2) <= 24 ? +digits.slice(0, 2) : +digits[0]);
          digits = digits.slice(String(frets[frets.length - 1]).length);
        }
        frets.forEach((f, k) => {
          const col = i + k * 2;
          const note = { string: r.string, fret: f };
          if (tapNext) { note.tap = true; tapNext = false; }
          if (!byCol.has(col)) byCol.set(col, []);
          byCol.get(col).push(note);
        });
        // tecnica subito dopo il numero
        const last = byCol.get(i + (frets.length - 1) * 2);
        const note = last[last.length - 1];
        const t = s[j];
        if (t === 'h' || t === 'p') note.tech = t;
        else if (t === '/' || t === '\\' || t === 's') note.tech = t === 's' ? '/' : t;
        else if (t === '~') note.tech = '~';
        else if (t === 'b' || t === '^') {
          const mm = /^\d+/.exec(s.slice(j + 1));
          note.tech = 'b';
          note.bendTo = mm && +mm[0] <= 24 && +mm[0] > note.fret ? +mm[0] : note.fret + 2;
          if (mm && +mm[0] > note.fret) { i = j + 1 + mm[0].length; continue; }   // l'arrivo non è una nota nuova
        } else if (t === 'x') { /* stoppata */ }
        i = j; continue;
      }
      if (ch === 'x' && /-/.test(s[i - 1] || '-')) { i++; continue; }   // nota stoppata: niente suono
      i++;
    }
  });
  const cols = [...byCol.keys()].sort((a, b) => a - b);
  if (!cols.length) warn.push('Un rigo senza note (riga ' + (sys.first + 1) + ').');
  // le stanghette non contano come spazio ritmico
  return cols.map(c => ({ col: c - [...bars].filter(b => b < c).length, notes: byCol.get(c) }));
}

// testo incollato → { steps, info, warnings }
export function parseAsciiTab(text) {
  const warnings = [];
  const systems = findSystems(text || '');
  if (!systems.length) return { steps: [], info: '', warnings: ['Non trovo righe di tab: servono 6 righe di fila (e B G D A E) con trattini e numeri.'] };
  const events = [];      // { notes, gap } gap = distanza in colonne dalla nota prima
  let reps = 0;
  systems.forEach(sys => {
    const ev = readSystem(sys, warnings);
    for (let r = 0; r < sys.repeat; r++) {
      ev.forEach((e, k) => events.push({ notes: e.notes.map(n => ({ ...n })), gap: k ? e.col - ev[k - 1].col : null }));
    }
    if (sys.repeat > 1) reps++;
  });
  // unità ritmica: lo spazio più frequente fra due note
  const freq = new Map();
  events.forEach(e => { if (e.gap > 0) freq.set(e.gap, (freq.get(e.gap) || 0) + 1); });
  let unit = 2, best = 0;
  freq.forEach((n, g) => { if (n > best || (n === best && g < unit)) { best = n; unit = g; } });
  const steps = [];
  events.forEach((e, k) => {
    // la durata di una nota è lo spazio fino alla successiva
    const nx = events[k + 1];
    const len = nx && nx.gap > 0 ? Math.max(1, Math.min(4, Math.round(nx.gap / unit))) : 2;
    steps.push({ notes: e.notes });
    const n0 = e.notes[0];
    for (let s = 1; s < len; s++) {
      steps.push({ notes: [{ string: n0.string, fret: n0.fret, sustain: true, bendHeld: n0.bendTo }] });
    }
  });
  const nNotes = events.reduce((a, e) => a + e.notes.length, 0);
  const info = nNotes + ' note in ' + systems.length + (systems.length === 1 ? ' rigo' : ' righi') + (reps ? ', ' + reps + ' con ripetizione' : '');
  return { steps, info, warnings };
}
