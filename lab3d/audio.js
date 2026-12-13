// Suono del prototipo: stessa idea del playNote dell'app (corda Karplus-Strong
// renderizzata in un AudioBuffer, filtro di tono e risonanza del corpo), in forma
// ridotta. Se il prototipo entra nell'app, si userà il motore audio dell'app.

const OPEN_MIDI = [64, 59, 55, 50, 45, 40];
let ctx = null, master = null;

export function audioCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.8;
    const rev = ctx.createConvolver();
    rev.buffer = impulse(ctx, 1.6);
    const wet = ctx.createGain(); wet.gain.value = 0.18;
    master.connect(ctx.destination);
    master.connect(rev); rev.connect(wet); wet.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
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

export function pluck(freq, when, duration = 0.8) {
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
    out[n] *= e * 0.8;
  }
  const src = c.createBufferSource(); src.buffer = buf;
  const lpf = c.createBiquadFilter(); lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(Math.min(9000, freq * 16), when);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(1000, freq * 4.5), when + ring * 0.5);
  const body = c.createBiquadFilter(); body.type = 'peaking';
  body.frequency.value = Math.min(260, Math.max(90, freq * 0.9)); body.Q.value = 1.1;
  body.gain.value = freq < 250 ? 4.5 : 2;
  src.connect(lpf); lpf.connect(body); body.connect(master);
  src.start(when); src.stop(when + ring + 0.05);
  src.onended = () => { try { body.disconnect(); } catch (e) { /* già scollegato */ } };
}
