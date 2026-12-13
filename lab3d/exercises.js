// Esercizi di Tecnica letti da ../index.html, così il prototipo usa gli stessi dati
// dell'app senza copiarli. Si estraggono due blocchi di sorgente (TECH_EXERCISES e
// techTabParse) e si valutano qui. È un ponte provvisorio: se il prototipo diventa
// parte dell'app, questi due blocchi vanno spostati in un modulo in js/.

const CATEGORY_NAMES = {
  alternate: 'Plettrata alternata',
  legato: 'Legato',
  tapping: 'Tapping',
  skipping: 'String skipping',
  dwps: 'DWPS',
  'legato-phrasing': 'Fraseggio legato',
  ejohnson: 'Pentatoniche dominanti',
  equator: 'Equator Trick',
  doublestops: 'Double stops',
};

function sliceBlock(src, startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  if (a < 0) throw new Error('Blocco non trovato: ' + startMarker);
  const b = src.indexOf(endMarker, a);
  if (b < 0) throw new Error('Fine blocco non trovata: ' + startMarker);
  return src.slice(a, b + endMarker.length);
}

import { SOLOS, parseSolo } from './solos.js';

export async function loadExercises(url = '../index.html') {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Impossibile leggere ' + url);
  const src = await res.text();
  const exBlock = sliceBlock(src, 'const TECH_EXERCISES = {', '\n};');
  const parseBlock = sliceBlock(src, 'function techTabParse(tab) {', '\n}');
  // forme di sweep e loro trasporto (SWEEP_SHAPES, il blocco che le completa, sweepFrets)
  const a = src.indexOf('const SWEEP_SHAPES = [');
  const b = src.indexOf('const TECH_EXERCISES = {', a);
  const sweepBlock = a >= 0 && b > a ? src.slice(a, b) : 'const SWEEP_SHAPES = []; function sweepFrets() { return []; }';
  // eslint-disable-next-line no-new-func
  const out = new Function(exBlock + '\n' + parseBlock + '\n' + sweepBlock +
    '\nreturn { TECH_EXERCISES, techTabParse, SWEEP_SHAPES, sweepFrets };')();
  const list = [];
  // sweep: arpeggio su e giù nella tonalità scelta (?key=0..11, come nell'app; La se manca)
  const kp = parseInt(new URLSearchParams(location.search).get('key'), 10);
  const keyIdx = Number.isInteger(kp) && kp >= 0 && kp < 12 ? kp : 9;
  const KEYS = ['Do', 'Do#', 'Re', 'Mib', 'Mi', 'Fa', 'Fa#', 'Sol', 'Lab', 'La', 'Sib', 'Si'];
  out.SWEEP_SHAPES.forEach((sh, i) => {
    const frets = out.sweepFrets(keyIdx, sh);
    const up = sh.strings.map((st, k) => ({ string: st, fret: frets[k] }));
    const seq = [...up, ...up.slice(0, -1).reverse()];      // su e giù, senza ripetere la nota in cima
    list.push({ id: 'sweep:' + i, cat: 'sweep', catName: 'Sweep picking', title: 'Sweep ' + sh.name + ' in ' + KEYS[keyIdx],
      bpmMid: 80, subdiv: 4, steps: seq.map((n, k) => ({ notes: [{ ...n, i: k }] })) });
  });
  // assoli con base (per i clip): in cima alla lista
  SOLOS.slice().reverse().forEach(so => list.unshift({ ...so, cat: 'solo', catName: 'Assoli con base', steps: parseSolo(so.tab) }));
  // sequenza passata da un Play qualsiasi dell'app (?seq=1, vedi js/play3d.js)
  if (new URLSearchParams(location.search).get('seq') === '1') {
    try {
      const sq = JSON.parse(localStorage.getItem('lab3d.seq') || 'null');
      if (sq && Array.isArray(sq.steps) && sq.steps.length) {
        let k = 0;
        list.unshift({ id: 'seq', cat: 'seq', catName: "Dall'app", title: sq.title || 'Sequenza', bpmMid: sq.bpm || 80,
          steps: sq.steps.map(st => ({ notes: st.notes.map(n => ({ string: n.string, fret: n.fret, i: k++ })) })) });
      }
    } catch (e) { /* sequenza illeggibile: si mostra la lista normale */ }
  }
  Object.entries(out.TECH_EXERCISES).forEach(([cat, arr]) => {
    arr.forEach((ex, i) => list.push({ id: cat + ':' + i, cat, catName: CATEGORY_NAMES[cat] || cat, ...ex }));
  });
  return { list, parse: out.techTabParse };
}

// Da tab ASCII a passi temporali (gli sweep arrivano già in passi): ogni nota è un ottavo, salvo ex.chords
// (note nella stessa colonna suonano insieme). Stessa regola del Play dell'app.
export function toSteps(ex, parse) {
  if (ex.steps) return markHow(ex.steps.map((s, i) => ({ ...s, i })), ex);
  const notes = parse(ex.tab).notes;
  const steps = [];
  notes.forEach(n => {
    const last = steps[steps.length - 1];
    if (ex.chords && last && last.notes[0].col === n.col) last.notes.push(n);
    else steps.push({ notes: [n] });
  });
  steps.forEach((s, i) => { s.i = i; });
  return markHow(steps, ex);
}

// Come si suona ogni nota: 'tap' (dito della destra, T nella tab), 'legato' (hammer-on o
// pull-off dalla nota prima sulla stessa corda: nessuna plettrata) o 'pick'.
// Negli sweep il plettro scivola da una corda all'altra: 'sweep'.
export function markHow(steps, ex) {
  let prev = null;
  steps.forEach(st => st.notes.forEach(n => {
    if (n.sustain) {                     // nota tenuta: stessa tecnica di quella da cui viene
      n.how = prev ? prev.how : 'pick'; if (prev && prev.legato) n.legato = prev.legato;
      return;
    }
    if (n.tap) n.how = 'tap';
    else if (prev && prev.string === n.string && /[hp/\\]/.test(prev.tech || '')) n.how = 'legato';
    else n.how = ex && ex.cat === 'sweep' ? 'sweep' : 'pick';
    if (n.how === 'legato') n.legato = prev.tech;          // 'h', 'p' o slide '/' '\'
    prev = n;
  }));
  // corde a vuoto: si mostrano poco oltre la nota tastata più alta lì vicino (verso i pickup),
  // non sul capotasto; senza note tastate vicine, al 3° tasto
  steps.forEach((st, i) => st.notes.forEach(n => {
    if (n.fret !== 0) return;
    let hi = 0;
    for (let k = Math.max(0, i - 4); k < Math.min(steps.length, i + 5); k++) steps[k].notes.forEach(m => { hi = Math.max(hi, m.fret); });
    n.showAt = hi > 0 ? Math.min(22, hi + 1.5) : 3;
  }));
  return steps;
}
