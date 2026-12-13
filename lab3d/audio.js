// Suono del prototipo: note da campioni di chitarra elettrica (pulita, senza ampli) che passano
// in un ampli simulato. Finché i campioni non sono caricati, o se mancano, la nota è sintetizzata
// (corda Karplus-Strong renderizzata in un AudioBuffer, come il playNote dell'app).

const OPEN_MIDI = [64, 59, 55, 50, 45, 40];
let ctx = null, master = null, input = null, amp = null;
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
    master.connect(c.destination);
    chain(amp.post, amp.delay, amp.fbLp, amp.fb, amp.delay);
    amp.fbLp.connect(amp.echo); amp.echo.connect(master);
    master.connect(amp.rev); chain(amp.rev, amp.wet, c.destination);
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

// Flusso audio da registrare insieme al canvas (per un futuro export del clip)
export function audioStreamDest() {
  const c = audioCtx();
  const d = c.createMediaStreamDestination();
  master.connect(d);
  return d;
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
  if (string != null) voices[string] = { g, src };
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
