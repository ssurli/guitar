import { loadExercises, toSteps } from './exercises.js';
import { audioCtx, pluck, pluckBend, hz, setTone, TONES } from './audio.js';
import { TabStrip } from './tabstrip.js';

const $ = id => document.getElementById(id);
const stage = $('stage');
const NAMES = ['e', 'B', 'G', 'D', 'A', 'E'];
const LEAD_IN = 2;        // passi di attesa prima della prima nota
const TAIL = 3;           // passi di pausa a fine giro, prima di ricominciare

const state = {
  list: [], parse: null, ex: null, steps: [],
  playing: false, t0: 0, step: 0.3, bpm: 90,
  lastIdx: -1, scheduled: -1, loopN: 0, zoom: 1,
};

let neck = null;
const tab = new TabStrip($('tab'));

async function init() {
  try {
    const { Neck3D } = await import('./neck3d.js');
    neck = new Neck3D($('gl'));
  } catch (e) {
    console.warn(e);
    $('nogl').hidden = false;
  }
  try {
    const { list, parse } = await loadExercises();
    state.list = list; state.parse = parse;
  } catch (e) {
    $('ex-title').textContent = 'Non riesco a leggere gli esercizi: apri la pagina da un server (es. python3 -m http.server).';
    console.error(e);
    return;
  }
  const sel = $('ex');
  let group = null, lastCat = null;
  state.list.forEach((ex, i) => {
    if (ex.cat !== lastCat) {
      group = document.createElement('optgroup'); group.label = ex.catName;
      sel.appendChild(group); lastCat = ex.cat;
    }
    const o = document.createElement('option');
    o.value = i; o.textContent = ex.title;
    group.appendChild(o);
  });
  const qs = new URLSearchParams(location.search);
  const want = qs.get('seq') === '1' ? 'seq' : qs.get('ex');
  const start = Math.max(0, state.list.findIndex(e => e.id === want));
  sel.value = start >= 0 ? start : 0;
  sel.addEventListener('change', () => { stop(); choose(+sel.value); });
  $('play').addEventListener('click', () => state.playing ? stop() : play());
  // suono: pulito / crunch / lead, ricordato fra una visita e l'altra
  const toneSel = $('tone');
  Object.entries(TONES).forEach(([k, t]) => { const o = document.createElement('option'); o.value = k; o.textContent = t.label; toneSel.appendChild(o); });
  let savedTone = 'crunch';
  try { savedTone = localStorage.getItem('lab3d.tone') || 'crunch'; } catch (e) { /* storage non disponibile */ }
  toneSel.value = TONES[savedTone] ? savedTone : 'crunch';
  setTone(toneSel.value);
  toneSel.addEventListener('change', () => {
    setTone(toneSel.value);
    try { localStorage.setItem('lab3d.tone', toneSel.value); } catch (e) { /* storage non disponibile */ }
  });
  // zoom: − allontana, + avvicina; si ricorda fra una visita e l'altra
  const saved = parseFloat(localStorage.getItem('lab3d.zoom'));
  const narrow = window.matchMedia('(max-width: 600px)').matches;
  setZoom(Number.isFinite(saved) ? saved : narrow ? 0.8 : 1);
  $('zoom-in').addEventListener('click', () => setZoom(state.zoom / 1.15));
  $('zoom-out').addEventListener('click', () => setZoom(state.zoom * 1.15));
  $('bpm').addEventListener('input', e => setBpm(+e.target.value));
  // regia della telecamera: attiva salvo scelta diversa
  const regia = $('regia');
  regia.checked = localStorage.getItem('lab3d.regia') !== '0';
  const applyRegia = () => {
    if (neck) neck.regia = regia.checked;
    try { localStorage.setItem('lab3d.regia', regia.checked ? '1' : '0'); } catch (e) { /* storage non disponibile */ }
  };
  regia.addEventListener('change', applyRegia);
  applyRegia();
  // vista: Video (diagonale) o Seduto (manico più disteso); ignorata se l'URL forza ?cam=
  const viewSel = $('view');
  neckViews().then(VIEWS => {
    if (!VIEWS) VIEWS = { video: { label: 'Video' } };   // file vecchio in cache: almeno una voce
    Object.entries(VIEWS).forEach(([k, v]) => { const o = document.createElement('option'); o.value = k; o.textContent = v.label; viewSel.appendChild(o); });
    viewSel.value = VIEWS[localStorage.getItem('lab3d.view')] ? localStorage.getItem('lab3d.view') : 'video';
    const applyView = () => {
      if (neck && !new URLSearchParams(location.search).get('cam')) neck.setView(viewSel.value);
      try { localStorage.setItem('lab3d.view', viewSel.value); } catch (e) { /* storage non disponibile */ }
    };
    viewSel.addEventListener('change', applyView);
    applyView();
    // sfondo: Palco (predefinito, scelto dall'utente), Studio scuro, Tramonto, Lucca
    const bgSel = $('bg');
    import('./neck3d.js').then(m => {
      const BG = m.BACKGROUNDS || {};
      Object.entries(BG).forEach(([k, v]) => { const o = document.createElement('option'); o.value = k; o.textContent = v.label; bgSel.appendChild(o); });
      const saved = localStorage.getItem('lab3d.bg');
      bgSel.value = BG[saved] ? saved : 'palco';
      const applyBg = () => {
        if (neck && neck.setBackground) neck.setBackground(bgSel.value);
        try { localStorage.setItem('lab3d.bg', bgSel.value); } catch (e) { /* storage non disponibile */ }
      };
      bgSel.addEventListener('change', applyBg);
      applyBg();
    }).catch(() => { bgSel.parentElement.hidden = true; });
  });
  choose(+sel.value);
  onResize();
  window.addEventListener('resize', onResize);
  requestAnimationFrame(frame);
}

function setZoom(z) {
  state.zoom = Math.min(1.6, Math.max(0.5, z));
  if (neck) neck.zoom = state.zoom;
  try { localStorage.setItem('lab3d.zoom', state.zoom.toFixed(3)); } catch (e) { /* storage non disponibile */ }
}

function choose(i) {
  state.ex = state.list[i];
  state.steps = toSteps(state.ex, state.parse);
  $('ex-title').textContent = state.ex.title;
  $('ex-cat').textContent = state.ex.catName;
  $('bpm').value = state.ex.bpmMid || 90;
  setBpm(+$('bpm').value);
}

function setBpm(bpm) {
  const pos = position();
  state.bpm = bpm;
  state.step = 30 / bpm / ((state.ex && state.ex.subdiv) || 1);   // ottavi (sedicesimi negli sweep)
  $('bpm-val').textContent = bpm + ' BPM';
  if (state.playing) {         // il cambio di tempo non fa saltare la posizione
    const c = audioCtx();
    state.t0 = c.currentTime - (pos + LEAD_IN) * state.step;
  }
}

function play() {
  const c = audioCtx();
  state.playing = true;
  state.t0 = c.currentTime + 0.05;
  state.scheduled = -1; state.lastIdx = -1;
  $('play').textContent = '■ Stop';
}

function stop() {
  state.playing = false;
  $('play').textContent = '▶ Play';
}

// posizione in passi (frazionaria): <0 durante l'attesa iniziale
function position() {
  if (!state.playing) return -0.001;
  const c = audioCtx();
  const len = state.steps.length + TAIL;
  let p = (c.currentTime - state.t0) / state.step - LEAD_IN;
  if (p >= len) {
    if ($('loop').checked) {
      const k = Math.floor(p / len);
      state.t0 += k * len * state.step;
      // a ogni giro si riparte da capo: nessun passo del nuovo giro è già prenotato
      state.scheduled = -1;
      state.lastIdx = -1;
      p -= k * len;
    } else { stop(); return state.steps.length - 1; }
  }
  return p;
}

// prenota l'audio un po' in anticipo, così il tempo resta stabile anche se un fotogramma tarda
function schedule() {
  if (!state.playing) return;
  const c = audioCtx();
  const ahead = c.currentTime + 0.2;
  for (let i = state.scheduled + 1; i < state.steps.length; i++) {
    const t = state.t0 + (i + LEAD_IN) * state.step;
    if (t > ahead) break;
    state.steps[i].notes.forEach(n => {
      if (n.bendTo != null) {
        pluckBend(hz(n.string, n.fret), hz(n.string, n.bendTo), t, state.step * 0.45, Math.min(1.6, state.step * 2.6), n.string);
      } else pluck(hz(n.string, n.fret), t, Math.min(1.6, state.step * 2.6), n.how !== 'pick', n.string);
    });
    state.scheduled = i;
  }
}

async function neckViews() {
  try { return (await import('./neck3d.js')).VIEWS; } catch (e) { return { video: { label: 'Video' } }; }
}

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  schedule();
  const pos = position();
  const idx = Math.floor(pos);
  if (state.playing && idx !== state.lastIdx && idx >= 0 && idx < state.steps.length) {
    state.lastIdx = idx;
    if (neck) state.steps[idx].notes.forEach(n => neck.pluckString(n.string));
  }
  const nx = state.steps[Math.max(0, idx + 1)];
  $('next').textContent = nx ? nx.notes.map(n => NAMES[n.string] + '·' + n.fret).join(' + ') : '–';
  if (neck) neck.update(state.steps, pos, dt);
  tab.draw(state.steps, pos);
  requestAnimationFrame(frame);
}

function onResize() {
  const r = stage.getBoundingClientRect();
  if (neck) neck.resize(r.width, r.height);
  const tr = $('tab').getBoundingClientRect();
  tab.resize(tr.width, tr.height);
}

init();
