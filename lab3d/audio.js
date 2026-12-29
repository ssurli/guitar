// Suono del prototipo: note da campioni di chitarra elettrica (pulita, senza ampli) che passano
// in un ampli simulato. Finché i campioni non sono caricati, o se mancano, la nota è sintetizzata
// (corda Karplus-Strong renderizzata in un AudioBuffer, come il playNote dell'app).

const OPEN_MIDI = [64, 59, 55, 50, 45, 40];
let ctx = null, master = null, input = null, amp = null, out = null, lim = null, back = null;
let tone = 'crunch';

// ---------------------------------------------------------------------------
// Campioni di chitarra elettrica (note singole registrate, una ogni 3 semitoni circa):
// ogni nota si ottiene dal campione più vicino cambiando la velocità di lettura.
// Fonte: pacchetto npm tonejs-instrument-guitar-electric-mp3 (licenza MIT dichiarata),
// dal progetto tonejs-instruments. Se il caricamento non riesce si usa la sintesi.
const SAMPLE_NOTES = ['E2', 'Fs2', 'A2', 'C3', 'Ds3', 'Fs3', 'A3', 'C4', 'Ds4', 'Fs4', 'A4', 'C5', 'Ds5', 'Fs5', 'A5', 'C6'];
const SAMPLE_OFFSET = 0.026;           // silenzio iniziale nei file
const samples = [];                     // { midi, buf }
let samplesLoading = null;
const noteMidi = n => {
  const m = /^([A-G])(s?)(\d)$/.exec(n);
  return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0);
};
function loadSamples(c) {
  if (samplesLoading) return samplesLoading;
  const base = new URL('./samples/guitar-electric/', import.meta.url);
  samplesLoading = Promise.all(SAMPLE_NOTES.map(async n => {
    try {
      const r = await fetch(new URL(n + '.mp3', base));
      if (!r.ok) return;
      const buf = await c.decodeAudioData(await r.arrayBuffer());
      samples.push({ midi: noteMidi(n), buf });
    } catch (e) { /* manca un campione: si usano i vicini */ }
  })).then(() => samples.sort((x, y) => x.midi - y.midi));
  return samplesLoading;
}
export const samplesReady = () => samples.length > 0;

// ---------------------------------------------------------------------------
// Ampli. Catena (come un pedale + testata + cassa):
//   ingresso → taglio dei bassi prima della saturazione (suono più «stretto»)
//   → spinta sui medi stile overdrive → 1° stadio valvolare (saturazione asimmetrica)
//   → filtro fra gli stadi (toglie il ronzio acuto) → 2° stadio (solo Lead)
//   → tone stack bassi/medi/alti → cassa 4x12 simulata (risonanza ~110 Hz, presenza
//   ~2,4 kHz, taglio ripido sopra ~5 kHz) → volume → raddoppio stereo (Lead) → eco, riverbero.
export const TONES = {
  clean:  { label: 'Pulito', tight: 60,  push: 0, pre: 1.2, k1: 1.1, k2: 0, g2: 1,   bass: 2,   mid: -1.5, treble: 2.5, cabLp: 7200, post: 0.85, echo: 0,    rev: 0.24, wide: 0 },
  // gain dimezzato dopo la prima prova (troppo distorto): Crunch = ampli appena spinto, Lead = assolo ma con dinamica
  crunch: { label: 'Crunch', tight: 100, push: 2.5, pre: 2.2, k1: 1.9, k2: 0, g2: 1,    bass: 1.5, mid: 1.5,  treble: 1.5, cabLp: 5800, post: 0.48, echo: 0,    rev: 0.18, wide: 0 },
  lead:   { label: 'Lead',   tight: 130, push: 4,   pre: 3.8, k1: 2.6, k2: 1.4, g2: 1.4, bass: 0.5, mid: 2.5,  treble: 0.5, cabLp: 5200, post: 0.25, echo: 0.22, rev: 0.2,  wide: 1 },
};

// saturazione asimmetrica: la semionda positiva satura prima, come una valvola
// (armoniche pari, suono più caldo di una tanh simmetrica)
function tubeCurve(k) {
  const n = 4096, c = new Float32Array(n), b = 0.18;
  const f = x => Math.tanh(k * (x + b)) - Math.tanh(k * b);
  const norm = Math.max(Math.abs(f(1)), Math.abs(f(-1)));
  for (let i = 0; i < n; i++) c[i] = f(i / (n - 1) * 2 - 1) / norm;
  return c;
}

const filt = (c, type, f, q, g) => {
  const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f;
  if (q != null) b.Q.value = q;
  if (g != null) b.gain.value = g;
  return b;
};
const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; };

export function audioCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    loadSamples(ctx);
    input = ctx.createGain();                  // qui entrano le note
    master = ctx.createGain();                 // uscita dell'ampli
    master.gain.value = 0.8;
    out = ctx.createGain();                    // uscita finale: chitarra + riverbero + base
    out.gain.value = 0.8;
    lim = ctx.createDynamicsCompressor();      // limitatore: con la base sotto, niente picchi distorti
    lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.15;
    out.connect(lim); lim.connect(ctx.destination);
    back = ctx.createGain();                   // base (batteria, basso, accordi), fuori dall'ampli
    back.gain.value = 0.55;
    back.connect(out);
    const c = ctx;
    amp = {
      tight: filt(c, 'highpass', 60, 0.7),
      push: filt(c, 'peaking', 760, 0.8, 0),
      pre: c.createGain(),
      sh1: c.createWaveShaper(),
      inter: filt(c, 'lowpass', 6500, 0.6),
      g2: c.createGain(),
      sh2: c.createWaveShaper(),
      bass: filt(c, 'lowshelf', 120, null, 0),
      mid: filt(c, 'peaking', 650, 0.7, 0),
      treble: filt(c, 'highshelf', 2800, null, 0),
      cabHp: filt(c, 'highpass', 75, 0.7),
      cabRes: filt(c, 'peaking', 110, 1.2, 3),
      cabBox: filt(c, 'peaking', 420, 1.0, -2.5),
      cabPres: filt(c, 'peaking', 2400, 1.4, 3),
      cabLp1: filt(c, 'lowpass', 5400, 0.7),
      cabLp2: filt(c, 'lowpass', 7000, 0.5),
      post: c.createGain(),
      // raddoppio stereo per il Lead: la copia a destra arriva 14 ms dopo
      dbl: c.createDelay(0.05), dblGain: c.createGain(), panL: c.createStereoPanner(), panR: c.createStereoPanner(),
      delay: c.createDelay(1), fb: c.createGain(), fbLp: filt(c, 'lowpass', 2800, 0.5), echo: c.createGain(),
      rev: c.createConvolver(), wet: c.createGain(),
    };
    amp.sh1.oversample = '4x'; amp.sh2.oversample = '4x';
    amp.dbl.delayTime.value = 0.014;
    amp.delay.delayTime.value = 0.34; amp.fb.gain.value = 0.32;
    amp.rev.buffer = impulse(c, 1.8);
    const cab = chain(input, amp.tight, amp.push, amp.pre, amp.sh1, amp.inter, amp.g2, amp.sh2,
      amp.bass, amp.mid, amp.treble, amp.cabHp, amp.cabRes, amp.cabBox, amp.cabPres, amp.cabLp1, amp.cabLp2, amp.post);
    cab.connect(amp.panL); amp.panL.connect(master);
    cab.connect(amp.dbl); chain(amp.dbl, amp.dblGain, amp.panR, master);
    master.connect(out);
    chain(amp.post, amp.delay, amp.fbLp, amp.fb, amp.delay);
    amp.fbLp.connect(amp.echo); amp.echo.connect(master);
    master.connect(amp.rev); chain(amp.rev, amp.wet, out);
    applyTone();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function applyTone() {
  if (!amp) return;
  const t = TONES[tone] || TONES.crunch;
  amp.tight.frequency.value = t.tight;
  amp.push.gain.value = t.push;
  amp.pre.gain.value = t.pre;
  amp.sh1.curve = tubeCurve(t.k1);
  amp.g2.gain.value = t.g2;
  amp.sh2.curve = t.k2 > 0 ? tubeCurve(t.k2) : null;
  amp.bass.gain.value = t.bass; amp.mid.gain.value = t.mid; amp.treble.gain.value = t.treble;
  amp.cabLp1.frequency.value = t.cabLp;
  amp.post.gain.value = t.post;
  amp.panL.pan.value = -0.35 * t.wide;
  amp.panR.pan.value = 0.35 * t.wide;
  amp.dblGain.gain.value = t.wide ? 0.85 : 0;
  amp.echo.gain.value = t.echo;
  amp.wet.gain.value = t.rev;
}

export function setTone(name) {
  if (TONES[name]) tone = name;
  applyTone();
}

// Flusso audio da registrare insieme al canvas (export del clip): tutto quello che si sente
let streamDest = null;
export function audioStreamDest() {
  const c = audioCtx();
  if (!streamDest) { streamDest = c.createMediaStreamDestination(); lim.connect(streamDest); }
  return streamDest;
}

// ---------------------------------------------------------------------------
// Base per gli assoli: batteria, basso e accordi in quinta, tutto sintetizzato.
// Un passo = un sedicesimo; una battuta = 16 passi. Accordi: nome → nota di basso (MIDI).
const CHORD_ROOT = { E: 28, F: 29, 'F#': 30, G: 31, Ab: 32, A: 33, Bb: 34, B: 35, C: 36, 'C#': 37, D: 38, Eb: 39 };
const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);
let noiseBuf = null;
function noise(c) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = c.createBufferSource(); s.buffer = noiseBuf; return s;
}
function env(c, when, peak, decay) {
  const g = c.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(peak, when + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0008, when + decay);
  g.connect(back);
  return g;
}
function kick(c, t) {
  const o = c.createOscillator();
  o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  o.connect(env(c, t, 1.1, 0.32)); o.start(t); o.stop(t + 0.35);
}
function snare(c, t) {
  const n = noise(c), hp = filt(c, 'bandpass', 2200, 0.7);
  n.connect(hp); hp.connect(env(c, t, 0.55, 0.2)); n.start(t, Math.random() * 0.5); n.stop(t + 0.22);
  const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
  o.connect(env(c, t, 0.4, 0.1)); o.start(t); o.stop(t + 0.12);
}
function hat(c, t, open) {
  const n = noise(c), hp = filt(c, 'highpass', 7500, 0.7);
  n.connect(hp); hp.connect(env(c, t, open ? 0.16 : 0.12, open ? 0.18 : 0.045)); n.start(t, Math.random() * 0.5); n.stop(t + 0.2);
}
function bassNote(c, t, midi, dur) {
  const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midiHz(midi);
  const lp = filt(c, 'lowpass', 900, 1);
  lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(260, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.42, t + 0.006);
  g.gain.setTargetAtTime(0.25, t + 0.02, 0.05); g.gain.setTargetAtTime(0, t + dur * 0.85, 0.02);
  o.connect(lp); lp.connect(g); g.connect(back); o.start(t); o.stop(t + dur + 0.1);
}
function pad(c, t, midi, dur) {
  // accordo in quinta (fondamentale, quinta, ottava) un'ottava sopra il basso, morbido
  [0, 7, 12].forEach((iv, k) => [-6, 6].forEach(cents => {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midiHz(midi + 12 + iv); o.detune.value = cents;
    const lp = filt(c, 'lowpass', 1400, 0.5);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035 - k * 0.006, t + 0.08);
    g.gain.setValueAtTime(0.035 - k * 0.006, t + dur - 0.12); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(lp); lp.connect(g); g.connect(back); o.start(t); o.stop(t + dur + 0.05);
  }));
}
// i: passo (sedicesimo) dall'inizio dell'assolo; chord: es. 'Dm', 'Bb', 'A'
export function backingStep(i, t, chord, step) {
  const c = audioCtx();
  const p = ((i % 16) + 16) % 16;
  const root = CHORD_ROOT[(/^([A-G][b#]?)/.exec(chord || 'D') || [, 'D'])[1]] || 38;
  if (p === 0 || p === 8 || p === 10) kick(c, t);
  if (p === 4 || p === 12) snare(c, t);
  if (p % 2 === 0) hat(c, t, p === 14);
  if (p % 2 === 0) bassNote(c, t, root, step * 1.9);
  if (p === 0) pad(c, t, root, step * 16);
}
// Shuffle: 12 passi a battuta (terzine). Basso che cammina e bicordi quinta/sesta sulla chitarra.
export function shuffleStep(i, t, chord, step) {
  const c = audioCtx(), p = ((i % 12) + 12) % 12, beat = Math.floor(p / 3);
  const root = CHORD_ROOT[(/^([A-G][b#]?)/.exec(chord || 'A') || [, 'A'])[1]] || 33;
  if (p === 0 || p === 6) kick(c, t);
  if (p === 3 || p === 9) snare(c, t);
  if (p % 3 === 1) return;
  hat(c, t, false);
  if (p % 3 === 0) bassNote(c, t, root + [0, 4, 7, 9][beat], step * 2.7);
  [0, beat % 2 ? 9 : 7].forEach(iv => {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midiHz(root + 12 + iv);
    const lp = filt(c, 'lowpass', 1100, 0.7), g = c.createGain(), d = step * (p % 3 ? 0.8 : 1.5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.005); g.gain.setTargetAtTime(0, t + d, 0.02);
    o.connect(lp); lp.connect(g); g.connect(back); o.start(t); o.stop(t + d + 0.15);
  });
}
// ferma le corde che non fanno parte del passo nuovo (fraseggio a una voce)
export function muteOthers(keep, when) { for (let s = 0; s < 6; s++) if (!keep.includes(s)) muteString(s, when); }
// quanto dopo l'orologio audio il suono esce davvero (alto col Bluetooth)
export function outLatency() {
  const v = ctx && (ctx.outputLatency || ctx.baseLatency);
  return v > 0 ? Math.min(0.5, v) : 0;
}
// conteggio prima dell'attacco: quattro colpi di bacchetta
export function clickAt(t) {
  const c = audioCtx();
  const n = noise(c), bp = filt(c, 'bandpass', 3200, 4);
  n.connect(bp); bp.connect(env(c, t, 0.5, 0.05)); n.start(t); n.stop(t + 0.06);
}

function impulse(c, secs) {
  // stanza: 12 ms di pre-ritardo, coda che si scurisce nel tempo, canali diversi (spazio stereo)
  const len = Math.floor(c.sampleRate * secs), pre = Math.floor(c.sampleRate * 0.012);
  const b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / (len - pre);
      const a = 0.25 + 0.7 * t;                       // più passa il tempo, più il filtro chiude
      lp = lp * a + (Math.random() * 2 - 1) * (1 - a);
      d[i] = lp * Math.pow(1 - t, 2.6) * 2.2;
    }
  }
  return b;
}

export const hz = (string, fret) => 440 * Math.pow(2, (OPEN_MIDI[string] + fret - 69) / 12);

// Una voce per corda: una nota nuova sulla stessa corda ferma quella prima (come sulla chitarra).
const voices = [];
function muteString(string, when) {
  const v = voices[string];
  if (!v || string == null) return;
  try {
    v.g.gain.cancelScheduledValues(when);
    v.g.gain.setTargetAtTime(0, when, 0.012);
    v.src.stop(when + 0.12);
  } catch (e) { /* già finita */ }
}

// nota da campione: velocità di lettura = frequenza voluta / frequenza del campione;
// bendTo (Hz) la porta su in 'rise' secondi
function playSample(freq, when, duration, soft, string, bendTo, rise) {
  const c = ctx;
  const midi = 69 + 12 * Math.log2(freq / 440);
  let best = samples[0];
  samples.forEach(sm => { if (Math.abs(sm.midi - midi) < Math.abs(best.midi - midi)) best = sm; });
  const rate = freq / (440 * Math.pow(2, (best.midi - 69) / 12));
  const src = c.createBufferSource();
  src.buffer = best.buf;
  src.playbackRate.setValueAtTime(rate, when);
  if (bendTo) {
    src.playbackRate.setValueAtTime(rate, when + rise * 0.15);
    src.playbackRate.linearRampToValueAtTime(rate * bendTo / freq, when + rise);
  }
  const g = c.createGain();
  const peak = soft ? 0.62 : 0.95;
  const ring = Math.min(3.2, Math.max(duration, 1.4));
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(peak, when + (soft ? 0.008 : 0.002));
  g.gain.setValueAtTime(peak, when + ring - 0.25);
  g.gain.linearRampToValueAtTime(0, when + ring);
  src.connect(g); g.connect(input);
  muteString(string, when);
  // legato e tap: si salta l'attacco del plettro (la nota parte già «suonata»)
  src.start(when, SAMPLE_OFFSET + (soft ? 0.018 : 0));
  src.stop(when + ring + 0.05);
  if (string != null) voices[string] = { g, src, rate: rate * (bendTo ? bendTo / freq : 1) };
}

// slide: la nota che sta suonando sulla corda scivola di 'ratio' fra start e end
export function glide(string, ratio, start, end) {
  const v = voices[string];
  if (!v || !v.rate) return;                 // con la sintesi: nota d'arrivo senza scivolamento
  v.src.playbackRate.setValueAtTime(v.rate, start);
  v.src.playbackRate.exponentialRampToValueAtTime(v.rate * ratio, end);
}

// Nota con bend: dai campioni una sola nota che sale; con la sintesi due note (partenza e arrivo).
export function pluckBend(freq, toFreq, when, rise, duration, string) {
  audioCtx();
  if (samples.length) return playSample(freq, when, duration, false, string, toFreq, rise);
  pluck(freq, when, rise * 1.1, false, string);
  pluck(toFreq, when + rise, duration, true, string);
}

// soft: nota in legato o tapping (senza plettro): attacco più dolce e un po' più piano
export function pluck(freq, when, duration = 0.8, soft = false, string = null) {
  const c = audioCtx();
  if (samples.length) return playSample(freq, when, duration, soft, string);
  const sr = c.sampleRate;
  const ring = Math.min(3, duration * Math.max(1.5, 130 / freq));
  const N = Math.max(1, Math.floor(sr * ring));
  const L = Math.max(2, Math.round(sr / freq));
  const buf = c.createBuffer(1, N, sr);
  const out = buf.getChannelData(0);
  const exc = new Float32Array(L);
  let lp = 0;
  for (let i = 0; i < L; i++) { lp = 0.6 * (Math.random() * 2 - 1) + 0.4 * lp; exc[i] = lp; }
  const pp = Math.max(1, Math.round(L * (0.15 + Math.random() * 0.1)));
  for (let i = L - 1; i >= pp; i--) exc[i] -= 0.5 * exc[i - pp];
  const damp = 0.9965 - Math.min(0.012, (freq / 1200) * 0.012);
  let idx = 0, prev = 0;
  for (let n = 0; n < N; n++) {
    const cur = exc[idx];
    out[n] = cur;
    exc[idx] = (cur + prev) * 0.5 * damp;
    prev = cur;
    idx = idx + 1 >= L ? 0 : idx + 1;
  }
  const atk = Math.floor(sr * 0.003), fade = Math.max(1, Math.floor(N * 0.12));
  for (let n = 0; n < N; n++) {
    const e = n < atk ? n / atk : n > N - fade ? (N - n) / fade : 1;
    out[n] *= e * (soft ? 0.6 : 0.8);
  }
  const src = c.createBufferSource(); src.buffer = buf;
  const lpf = c.createBiquadFilter(); lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(Math.min(9000, freq * (soft ? 7 : 16)), when);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(1000, freq * 4.5), when + ring * 0.5);
  const body = c.createBiquadFilter(); body.type = 'peaking';
  body.frequency.value = Math.min(260, Math.max(90, freq * 0.9)); body.Q.value = 1.1;
  body.gain.value = freq < 250 ? 4.5 : 2;
  src.connect(lpf); lpf.connect(body); body.connect(input);
  src.start(when); src.stop(when + ring + 0.05);
  src.onended = () => { try { body.disconnect(); } catch (e) { /* già scollegato */ } };
}

// misuratore sull'uscita (usato dai test per controllare livelli e saturazione)
export function analyser() {
  const c = audioCtx();
  const a = c.createAnalyser(); a.fftSize = 4096;
  master.connect(a);
  return a;
}
