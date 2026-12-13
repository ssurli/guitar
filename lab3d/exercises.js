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

export async function loadExercises(url = '../index.html') {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Impossibile leggere ' + url);
  const src = await res.text();
  const exBlock = sliceBlock(src, 'const TECH_EXERCISES = {', '\n};');
  const parseBlock = sliceBlock(src, 'function techTabParse(tab) {', '\n}');
  // eslint-disable-next-line no-new-func
  const out = new Function(exBlock + '\n' + parseBlock + '\nreturn { TECH_EXERCISES, techTabParse };')();
  const list = [];
  Object.entries(out.TECH_EXERCISES).forEach(([cat, arr]) => {
    arr.forEach((ex, i) => list.push({ id: cat + ':' + i, cat, catName: CATEGORY_NAMES[cat] || cat, ...ex }));
  });
  return { list, parse: out.techTabParse };
}

// Da tab ASCII a passi temporali: ogni nota è un ottavo, salvo ex.chords
// (note nella stessa colonna suonano insieme). Stessa regola del Play dell'app.
export function toSteps(ex, parse) {
  const notes = parse(ex.tab).notes;
  const steps = [];
  notes.forEach(n => {
    const last = steps[steps.length - 1];
    if (ex.chords && last && last.notes[0].col === n.col) last.notes.push(n);
    else steps.push({ notes: [n] });
  });
  steps.forEach((s, i) => { s.i = i; });
  return steps;
}
