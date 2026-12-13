// Suono del prototipo: stessa idea del playNote dell'app (corda Karplus-Strong
// renderizzata in un AudioBuffer, filtro di tono e risonanza del corpo), in forma
// ridotta. Se il prototipo entra nell'app, si userà il motore audio dell'app.

const OPEN_MIDI = [64, 59, 55, 50, 45, 40];
let ctx = null, master = null, input = null, amp = null;
let tone = 'crunch';

// Suoni: pulito, crunch (drive moderato) e lead (più gain, medi in avanti, eco).
// La catena dell'ampli: gain d'ingresso → saturazione → filtri «cassa» → volume.
export const TONES = {
  clean:  { label: 'Pulito', pre: 1,   drive: 0,   mid: 0, hi: 9000, post: 1,    echo: 0 },
  crunch: { label: 'Crunch', pre: 4,   drive: 3.5, mid: 3, hi: 5200, post: 0.42, echo: 0 },
  lead:   { label: 'Lead',   pre: 11,  drive: 9,   mid: 6, hi: 4600, post: 0.3,  echo: 0.22 },
};

function driveCurve(k) {
  const n = 2048, c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1) * 2 - 1;
    c[i] = Math.tanh(k * x) / Math.tanh(k);   // saturazione morbida, simmetrica
  }
  return c;
}

export function audioCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    input = ctx.createGain();                  // qui entrano le note
    master = ctx.createGain();                 // uscita dell'ampli
    master.gain.value = 0.8;
    const rev = ctx.createConvolver();
    rev.buffer = impulse(ctx, 1.6);
    const wet = ctx.createGain(); wet.gain.value = 0.18;
    master.connect(ctx.destination);
    master.connect(rev); rev.connect(wet); wet.connect(ctx.destination);
    // ampli
    amp = {
      pre: ctx.createGain(),
      shaper: ctx.createWaveShaper(),
      hp: ctx.createBiquadFilter(),
      mid: ctx.createBiquadFilter(),
      lp: ctx.createBiquadFilter(),
      post: ctx.createGain(),
      delay: ctx.createDelay(1),
      fb: ctx.createGain(),
      echo: ctx.createGain(),
    };
    amp.shaper.oversample = '4x';
    amp.hp.type = 'highpass'; amp.hp.frequency.value = 90;
    amp.mid.type = 'peaking'; amp.mid.frequency.value = 850; amp.mid.Q.value = 0.9;
    amp.lp.type = 'lowpass'; amp.lp.Q.value = 0.7;
    amp.delay.delayTime.value = 0.32; amp.fb.gain.value = 0.3;
    input.connect(amp.pre); amp.pre.connect(amp.shaper); amp.shaper.connect(amp.hp);
    amp.hp.connect(amp.mid); amp.mid.connect(amp.lp); amp.lp.connect(amp.post); amp.post.connect(master);
    amp.post.connect(amp.delay); amp.delay.connect(amp.fb); amp.fb.connect(amp.delay);
    amp.delay.connect(amp.echo); amp.echo.connect(master);
    applyTone();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function applyTone() {
  if (!amp) return;
  const t = TONES[tone] || TONES.crunch;
  amp.pre.gain.value = t.pre;
  amp.shaper.curve = t.drive > 0 ? driveCurve(t.drive) : null;
  amp.mid.gain.value = t.mid;
  amp.lp.frequency.value = t.hi;
  amp.post.gain.value = t.post;
  amp.echo.gain.value = t.echo;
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
  const len = Math.floor(c.sampleRate * secs);
  const b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return b;
}

export const hz = (string, fret) => 440 * Math.pow(2, (OPEN_MIDI[string] + fret - 69) / 12);

// soft: nota in legato o tapping (senza plettro): attacco più dolce e un po' più piano
export function pluck(freq, when, duration = 0.8, soft = false) {
  const c = audioCtx();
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
