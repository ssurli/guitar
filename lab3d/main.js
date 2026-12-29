import { loadExercises, toSteps } from './exercises.js';
import { audioCtx, pluck, pluckBend, hz, setTone, TONES, backingStep, shuffleStep, muteOthers, glide, outLatency, clickAt, audioStreamDest } from './audio.js';
import { TabStrip } from './tabstrip.js';
import { parseAsciiTab } from './asciitab.js';
import { slideSteps, Painter, KEYS, tonicOf } from './paint.js';

const $ = id => document.getElementById(id);
const stage = $('stage');
const NAMES = ['e', 'B', 'G', 'D', 'A', 'E'];
// passi di attesa prima della prima nota e di pausa a fine giro; con la base: una battuta
// di conteggio prima e una battuta di accordo finale dopo
let LEAD_IN = 2;
let TAIL = 3;

const state = {
  list: [], parse: null, ex: null, steps: [],
  playing: false, t0: 0, step: 0.3, bpm: 90,
  lastIdx: -1, scheduled: -1, loopN: 0, zoom: 1,
};

let neck = null;
const tab = new TabStrip($('tab'));
let painter = null;            // quadro a olio (Guitarzorn): null se spento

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
  $('rec').addEventListener('click', () => rec ? finishClip(false) : startClip());
  setupImport();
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
  setupPainter(qs.get('quadro') === '1');
  choose(+sel.value);
  onResize();
  window.addEventListener('resize', onResize);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Importa tab: si incolla una tab ASCII e la si guarda suonare. Il testo resta solo in questo
// browser (localStorage), non va da nessuna parte.
function setupImport() {
  const dlg = $('imp'), ta = $('imp-text'), msg = $('imp-msg');
  try { ta.value = localStorage.getItem('lab3d.importTab') || ''; } catch (e) { /* storage non disponibile */ }
  const preview = () => {
    const r = parseAsciiTab(ta.value);
    msg.textContent = r.steps.length ? 'Trovate ' + r.info + '.' + (r.warnings.length ? ' ' + r.warnings.join(' ') : '') : (ta.value.trim() ? r.warnings.join(' ') : '');
    return r;
  };
  ta.addEventListener('input', preview);
  $('import').addEventListener('click', () => { preview(); dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', ''); });
  $('imp-close').addEventListener('click', () => dlg.close ? dlg.close() : dlg.removeAttribute('open'));
  $('imp-go').addEventListener('click', () => {
    const r = preview();
    if (!r.steps.length) return;
    try { localStorage.setItem('lab3d.importTab', ta.value); } catch (e) { /* storage non disponibile */ }
    const ex = { id: 'import', cat: 'import', catName: 'Tab importata', title: 'Tab importata (' + r.info + ')',
      subdiv: +$('imp-subdiv').value, bpmMid: +$('imp-bpm').value || 90, steps: r.steps };
    const sel = $('ex');
    let i = state.list.findIndex(e => e.id === 'import');
    if (i < 0) {
      state.list.push(ex); i = state.list.length - 1;
      const g = document.createElement('optgroup'); g.label = ex.catName;
      const o = document.createElement('option'); o.value = i; g.appendChild(o); sel.appendChild(g);
    } else state.list[i] = ex;
    sel.querySelector('option[value="' + i + '"]').textContent = ex.title;
    stop(); sel.value = i; choose(i);
    dlg.close ? dlg.close() : dlg.removeAttribute('open');
    play();
  });
}

// Quadro a olio: il motore si carica solo se serve
function setupPainter(on) {
  const box = $('quadro'), ton = $('tonic');
  KEYS.forEach((k, i) => { const o = document.createElement('option'); o.value = i; o.textContent = k; ton.appendChild(o); });
  ton.addEventListener('change', () => { stop(); if (painter) painter.setPiece(state.steps, +ton.value, state.ex.backing, state.ex.bar); });
  const apply = async () => {
    stop();
    if (!box.checked) {
      if (painter) painter.clear();
      painter = null; document.body.classList.remove('paint'); onResize(); return;
    }
    const p = new Painter($('art'), $('artfx'), $('legend'));
    try { await p.load(); } catch (e) { console.error(e); box.checked = false; $('rec-msg').textContent = 'Il quadro non si carica: ricarica la pagina.'; return; }
    if (!box.checked) return;          // se intanto è partito il Play, il quadro recupera le note già suonate
    painter = p; document.body.classList.add('paint');
    p.setPiece(state.steps, +ton.value, state.ex.backing, state.ex.bar);
    onResize();
  };
  box.addEventListener('change', apply);
  if (on) { box.checked = true; apply(); }
}

function setZoom(z) {
  state.zoom = Math.min(1.6, Math.max(0.5, z));
  if (neck) neck.zoom = state.zoom;
  try { localStorage.setItem('lab3d.zoom', state.zoom.toFixed(3)); } catch (e) { /* storage non disponibile */ }
}

const barOf = ex => (ex && ex.bar) || 16;          // passi in una battuta
function choose(i) {
  state.ex = state.list[i];
  state.steps = toSteps(state.ex, state.parse);
  LEAD_IN = state.ex.backing ? barOf(state.ex) : 2;
  TAIL = state.ex.backing ? barOf(state.ex) * 1.25 : 3;
  $('tonic').value = tonicOf(state.ex);
  if (painter) painter.setPiece(state.steps, +$('tonic').value, state.ex.backing, state.ex.bar);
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
    state.t0 = c.currentTime - outLatency() - (pos + LEAD_IN) * state.step;
  }
}

function play() {
  const c = audioCtx();
  state.playing = true;
  if (painter) painter.reset();
  state.t0 = c.currentTime + 0.05;
  state.scheduled = -1; state.lastIdx = -1; state.backed = null;
  $('play').textContent = '■ Stop';
}

function stop() {
  state.playing = false;
  $('play').textContent = '▶ Play';
  if (rec) finishClip(true);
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
      state.backed = null;
      p -= k * len;
    } else { stop(); return state.steps.length - 1; }
  }
  // quello che si vede segue quello che si SENTE: si toglie il ritardo di uscita dell'audio
  // (telefoni, cuffie Bluetooth). Nel clip no: lì l'audio è registrato prima dell'uscita
  return rec ? p : p - outLatency() / state.step;
}

// prenota l'audio un po' in anticipo, così il tempo resta stabile anche se un fotogramma tarda
function schedule() {
  if (!state.playing) return;
  const c = audioCtx();
  const ahead = c.currentTime + 0.2;
  const steps = state.steps, ex = state.ex, back = ex && ex.backing;
  // base: dal conteggio (passi negativi) fino all'accordo finale
  if (back) {
    const from = state.backed == null ? -LEAD_IN : state.backed + 1;
    for (let i = from; i <= steps.length; i++) {
      const t = state.t0 + (i + LEAD_IN) * state.step;
      if (t > ahead) break;
      if (i < 0) { if ((i + LEAD_IN) % (barOf(state.ex) / 4) === 0) clickAt(t); }
      else if (i < steps.length) (state.ex.feel === 'shuffle' ? shuffleStep : backingStep)(i, t, back[Math.floor(i / barOf(state.ex)) % back.length], state.step);
      else backingStep(0, t, back[0], state.step * 1.25);   // accordo finale sulla tonica
      state.backed = i;
    }
  }
  for (let i = state.scheduled + 1; i < steps.length; i++) {
    const t = state.t0 + (i + LEAD_IN) * state.step;
    if (t > ahead) break;
    if (ex.mono && !steps[i].notes[0].sustain) muteOthers(steps[i].notes.map(n => n.string), t);
    steps[i].notes.forEach(n => {
      if (n.sustain) return;                      // nota tenuta: suona già dal passo prima
      let held = 0;                               // passi tenuti dopo questo
      while (steps[i + held + 1] && steps[i + held + 1].notes.some(m => m.sustain && m.string === n.string)) held++;
      const dur = held ? (held + 1) * state.step + 0.15 : Math.min(1.6, state.step * 2.6);
      if (n.bendTo != null) {
        pluckBend(hz(n.string, n.fret), hz(n.string, n.bendTo), t, state.step * (held ? 1.6 : 0.45), dur, n.string);
      } else pluck(hz(n.string, n.fret), t, dur, n.how !== 'pick' && n.how !== 'sweep', n.string);
      const nx = steps[i + held + 1] && steps[i + held + 1].notes[0];
      if (nx && !nx.sustain && nx.how === 'legato' && nx.string === n.string && nx.legato !== 'h' && nx.legato !== 'p') {
        const end = t + (held + 1) * state.step;
        glide(n.string, Math.pow(2, (nx.fret - n.fret) / 12), end - slideSteps(held + 1, state.step) * state.step, end);
      }
    });
    state.scheduled = i;
  }
}

// ---------------------------------------------------------------------------
// Clip verticale per i social: il palco passa a 9:16, ogni fotogramma (manico + tab + scritte)
// si ricompone su una tela 1080×1920 e si registra con l'audio (chitarra + base) in un file.
let rec = null;
function pickMime() {
  const C = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return C.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}
function startClip() {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    $('rec-msg').textContent = 'Questo browser non sa registrare video: usa Chrome o Edge.';
    return;
  }
  stop();
  document.body.classList.add('rec');
  const out = document.createElement('canvas'); out.width = 1080; out.height = 1920;
  const mime = pickMime();
  const stream = out.captureStream(30);
  const a = audioStreamDest().stream.getAudioTracks()[0];
  if (a) stream.addTrack(a);
  const mr = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8e6, audioBitsPerSecond: 192e3 } : undefined);
  const chunks = [];
  mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  rec = { out, g: out.getContext('2d'), mr, chunks, mime: mr.mimeType || mime, loop: $('loop').checked, icon: new Image() };
  rec.icon.src = '../favicon.svg';
  $('loop').checked = false;
  // col quadro l'attesa è dimezzata: nei primi secondi si vede stendere il fondo
  if (painter && state.ex.backing) LEAD_IN = state.ex.bar || 8;
  $('rec').textContent = '■ Ferma clip';
  $('rec-msg').textContent = 'Registrazione in corso: lascia la pagina aperta fino alla fine.';
  onResize();
  // un attimo per far assestare palco e telecamera, poi via dall'inizio
  setTimeout(() => { if (!rec) return; mr.start(500); play(); }, 600);
}
function finishClip(ended) {
  const r = rec; if (!r) return;
  rec = null;
  const done = () => {
    document.body.classList.remove('rec');
    $('loop').checked = r.loop;
    LEAD_IN = state.ex.backing ? barOf(state.ex) : 2;
    $('rec').textContent = '⏺ Clip';
    onResize();
  };
  if (r.mr.state === 'inactive') { done(); $('rec-msg').textContent = ''; return; }
  // mezzo secondo in più a fine brano, così la coda dell'accordo entra nel video
  setTimeout(() => {
    r.mr.onstop = () => {
      done();
      const type = (r.mime || 'video/webm').split(';')[0];
      const blob = new Blob(r.chunks, { type });
      const name = 'assolo-3d-' + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '') + (type.includes('mp4') ? '.mp4' : '.webm');
      const url = URL.createObjectURL(blob);
      const aEl = document.createElement('a'); aEl.href = url; aEl.download = name; document.body.appendChild(aEl); aEl.click(); aEl.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      $('rec-msg').textContent = 'Clip salvato: ' + name + (type.includes('mp4') ? '' : ' (WebM: Instagram lo vuole in MP4, vedi le note)');
      window.__lastClip = { size: blob.size, type, name };
    };
    try { r.mr.stop(); } catch (e) { done(); }
  }, ended ? 500 : 0);
}
function composeClip(pos) {
  const { g, out } = rec, W = out.width, H = out.height;
  const sr = stage.getBoundingClientRect(), k = W / sr.width;
  g.fillStyle = '#0d0a10'; g.fillRect(0, 0, W, H);
  const put = id => { const b = $(id).getBoundingClientRect(); g.drawImage($(id), (b.left - sr.left) * k, (b.top - sr.top) * k, b.width * k, b.height * k); return b; };
  put('gl');
  const tr = put('tab');
  if (painter) { put('art'); put('artfx'); put('legend'); }
  g.textBaseline = 'middle'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 10;
  g.fillStyle = '#fff';
  const top = 40;
  if (rec.icon.complete && rec.icon.naturalWidth) g.drawImage(rec.icon, 40, top - 22, 44, 44);
  g.font = '700 38px Inter, system-ui, sans-serif'; g.textAlign = 'left';
  g.fillText('Guitar Improv Lab', 96, top);
  if (painter) {                 // col quadro: indirizzo in alto, niente scritte sopra la tela
    g.textAlign = 'right'; g.fillStyle = '#fbbf24'; g.font = '700 30px "Space Mono", monospace';
    g.fillText('ssurli.github.io/guitar', W - 40, top);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '400 28px Inter, system-ui, sans-serif'; g.globalAlpha = 0.85;
    g.fillText(['solo:penta', 'solo:shuffle'].includes(state.ex.id) ? 'Pentatonica e tavolozza di Zorn: cinque note, quattro colori' : 'Ogni nota un colore, ogni tecnica una pennellata', W / 2, H - 42);
    g.globalAlpha = 1; g.shadowBlur = 0;
    return;
  }
  // prossima nota, sotto la tab
  const ny = (tr.bottom - sr.top) * k + 50;
  g.font = '400 24px "Space Mono", monospace'; g.globalAlpha = 0.75; g.fillText('PROSSIMA', 40, ny); g.globalAlpha = 1;
  g.font = '700 46px "Space Mono", monospace'; g.fillText($('next').textContent, 200, ny);
  // titolo e indirizzo in basso
  g.textAlign = 'center';
  g.font = '700 40px Inter, system-ui, sans-serif';
  g.fillText(state.ex.title.replace(/ \(originale\)$/, ''), W / 2, H - 150);
  g.font = '400 30px Inter, system-ui, sans-serif'; g.globalAlpha = 0.85;
  g.fillText('Assolo originale · manico 3D', W / 2, H - 102);
  g.fillStyle = '#fbbf24'; g.font = '700 34px "Space Mono", monospace'; g.globalAlpha = 1;
  g.fillText('ssurli.github.io/guitar', W / 2, H - 54);
  g.shadowBlur = 0;
  void pos;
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
    if (neck) state.steps[idx].notes.forEach(n => { if (!n.sustain) neck.pluckString(n.string); });
  }
  const nx = state.steps[Math.max(0, idx + 1)];
  $('next').textContent = nx ? nx.notes.map(n => NAMES[n.string] + '·' + n.fret).join(' + ') : '–';
  if (neck) neck.update(state.steps, pos, dt);
  tab.draw(state.steps, pos);
  if (painter) painter.update(pos, LEAD_IN, state.step, state.playing);
  if (rec && rec.mr.state === 'recording') composeClip(pos);
  requestAnimationFrame(frame);
}

function onResize() {
  const r = $('gl').getBoundingClientRect();        // col quadro il manico occupa solo una parte del palco
  if (neck) {
    // nel clip il manico si disegna a 1080 punti di larghezza, come il video
    neck.renderer.setPixelRatio(rec ? 1080 / stage.getBoundingClientRect().width : Math.min(2, window.devicePixelRatio || 1));
    neck.resize(r.width, r.height);
  }
  const tr = $('tab').getBoundingClientRect();
  tab.resize(tr.width, tr.height);
  if (painter) {
    const a = $('artfx').getBoundingClientRect(), l = $('legend').getBoundingClientRect();
    painter.resize(a.width, a.height, l.width, l.height);
  }
}

init();
