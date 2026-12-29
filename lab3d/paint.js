// Quadro a olio che cresce mentre il manico suona. Il motore pittorico e la codifica
// nota → pigmento, tecnica → gesto sono di Guitarzorn (vendor/guitarzorn, EUPL-1.2); qui c'è
// solo il collegamento: i passi dell'esercizio diventano eventi, e l'orologio è la stessa
// posizione che muove manico, tab e audio (nessun secondo timer, quindi nessuno scarto).
//
// Il colore dipende dal GRADO, non dalla nota: la tonica è sempre ocra, la terza minore
// vermiglione, la quarta nero, la quinta bianco, la settima minore ocra + nero.

const OPEN = [64, 59, 55, 50, 45, 40];
export const KEYS = ['Do', 'Do#', 'Re', 'Mib', 'Mi', 'Fa', 'Fa#', 'Sol', 'Lab', 'La', 'Sib', 'Si'];
const LEGEND = [[0, 'ocra'], [3, 'vermiglione'], [5, 'nero'], [7, 'bianco'], [10, 'ocra+nero']];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// tonica (0–11) dal primo accordo della base, es. 'Dm' → 2; La se non si sa
export function tonicOf(ex) {
  return rootOf((ex && ex.backing && ex.backing[0]) || 'A');
}
function rootOf(chord) {
  const m = CHORD.exec(chord);
  return (LETTER[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12;
}

// semitoni da sommare perché la tonica cada sul La della codifica (al massimo 6 su o giù)
export function keyShift(tonic) {
  const d = (9 - tonic + 12) % 12;
  return d > 6 ? d - 12 : d;
}

// passi del manico → eventi: { i, len, tech, notes:[{midi, to}] } (i e len in passi)
export function eventsFromSteps(steps) {
  const out = [];
  steps.forEach((st, i) => {
    const on = st.notes.filter(n => !n.sustain);
    if (!on.length) { if (out.length) out[out.length - 1].len = i + 1 - out[out.length - 1].i; return; }
    const n = on[0];
    let tech = 'normale';
    if (on.length === 2) tech = 'double_stop';
    else if (on.length > 2) tech = 'powerchord';
    else if (n.bendTo != null) tech = 'bend';
    else if (n.how === 'tap') tech = 'tapping';
    else if (n.tech === '~') tech = 'vibrato';
    else if (n.how === 'legato') tech = n.legato === 'h' ? 'hammer_on' : n.legato === 'p' ? 'pull_off' : 'slide';
    out.push({ i, len: 1, tech, notes: on.map(m => ({ midi: OPEN[m.string] + m.fret, to: m.bendTo != null ? OPEN[m.string] + m.bendTo : null })) });
  });
  return out;
}

// Lo spazio è il tempo: il pennello va sempre in avanti, da sinistra a destra, e la distanza fra
// due segni è la distanza fra due note. La tela è lunga quanto il brano e scorre sotto una
// finestra larga VIEW; a fine brano si vede il quadro intero, a fasce che si leggono come righe.
export const VIEW = 1200, HEIGHT = 800, MX = 90;
const BAR_PX = 340, MAX_W = 4400;
export function layoutFor(n, bar = 16) {
  const px = Math.min(Math.max(BAR_PX / bar, (VIEW - 2 * MX) / n), Math.max(4, (MAX_W - 2 * MX) / n));
  // brani lunghissimi (oltre 4 px a passo): a fine tela si ricomincia da una tela nuova
  const cols = Math.min(n, Math.floor((MAX_W - 2 * MX) / px));
  return { px, cols, width: Math.max(VIEW, Math.round(2 * MX + cols * px)) };
}
export const placeX = (i, L) => MX + (i % L.cols) * L.px;
export const placeY = h => Math.min(720, Math.max(80, HEIGHT / 2 - h * 540));   // h: -0.5 grave … 0.5 acuta

// fondo: grigio caldo chiaro, fatto con gli stessi quattro pigmenti (quasi tutto bianco)
const GROUND = {
  base: [0.13, 0.015, 0.009, 0.846],
  mix: (r, tone) => r < 0.5 ? [0.13, 0.015, 0.004 + 0.018 * tone, 0.85] : r < 0.74 ? [0.08, 0.01, 0.006, 0.904]
    : r < 0.92 ? [0.27, 0.035, 0.015, 0.68] : [0.14, 0.02, 0.045, 0.795],
};
const CHORD = /^([A-G])([b#]?)/;
export const inPentatonic = deg => [0, 3, 5, 7, 10].includes(((deg % 12) + 12) % 12);

// Avanzamento della pennellata (0–1) mentre la nota suona (t: 0 = attacco, 1 = fine): all'attacco
// il pennello tocca subito la tela (HIT), poi avanza rallentando appena, come il suono che si smorza. Nel bend la curva si compie mentre la corda sale
// (rise: quota della nota occupata dalla salita), poi il pennello quasi si ferma. A t = 1 è alzato.
const HIT = 0.16;
export function progress(t, rise) {
  if (t < 0) return 0;
  if (t >= 1) return 1;
  const f = rise ? (t < rise ? 0.75 * (1 - Math.pow(1 - t / rise, 1.6)) : 0.75 + 0.25 * (t - rise) / (1 - rise))
    : (1 - Math.exp(-0.9 * t)) / (1 - Math.exp(-0.9));
  return HIT + (1 - HIT) * f;
}
// misura del tocco: note tenute larghe, passaggi veloci piccoli, accento sul battere (len in sedicesimi)
export const touchSize = (len, beat) => len >= 4 ? 2.2 : len > 1.4 ? 1.5 : beat ? 1.25 : 0.9;

const PIG = [[240, 188, 70], [224, 70, 34], [44, 34, 27], [248, 240, 220]];
const rgbOf = p => [0, 1, 2].map(c => Math.round(PIG.reduce((a, q, k) => a + q[c] * p[k], 0)));
const lum = c => (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
const FONT = 'Inter, system-ui, sans-serif';

export class Painter {
  constructor(canvas, fx, legend) {
    canvas.width = VIEW; canvas.height = HEIGHT;
    this.view = canvas; this.canvas = document.createElement('canvas');   // finestra e tela intera
    this.fx = fx; this.legend = legend;
    this.eng = null; this.steps = []; this.events = []; this.tonic = 9; this.now = null;
  }

  async load() {
    await import('./vendor/guitarzorn/riff-paint-oil.js');
    await import('./vendor/guitarzorn/codifica.js');
    this.G = window.GuitarzornPaint7; this.C = window.GuitarzornCodifica;
  }

  pigment(midi) { return this.C.pigmentFor(midi + this.shift); }

  // steps: quelli del manico. A ogni nota si aggiunge .paint (colori del suo pigmento), così
  // cerchio sul manico, tab e pennellata hanno la stessa tinta
  setPiece(steps, tonic, backing, bar = 16) {
    this.bar = bar; this.layout = layoutFor(steps.length, bar);
    this.steps = steps; this.tonic = tonic; this.shift = keyShift(tonic);
    this.events = eventsFromSteps(steps);
    steps.forEach(st => st.notes.forEach(n => {
      const c = rgbOf(this.pigment(OPEN[n.string] + n.fret)), dark = lum(c) < 0.42;
      n.paint = { bg: `rgb(${c})`, fg: dark ? '#fff7e6' : '#1a1208', ring: dark ? '#fff7e6' : '#1a1208' };
    }));
    const all = this.events.flatMap(e => e.notes.map(n => n.midi));
    this.lo = Math.min(...all, 127) - 2; this.hi = Math.max(...all, 0) + 2;
    if (this.hi - this.lo < 14) { const p = (14 - this.hi + this.lo) / 2; this.lo -= p; this.hi += p; }
    // campiture: una per battuta, dalla fondamentale dell'accordo (senza base: la nota più lunga)
    this.masses = [];
    for (let b = 0; b * bar < steps.length; b++) {
      let pc;
      if (backing) pc = rootOf(backing[b % backing.length]);
      else { const e = this.events.filter(v => Math.floor(v.i / bar) === b).sort((x, y) => y.len - x.len)[0]; if (!e) continue; pc = e.notes[0].midi % 12; }
      this.masses.push({ i: b * bar, midi: 57 + (pc + 3) % 12 });
    }
    this.reset();
  }

  clear() { this.steps.forEach(st => st.notes.forEach(n => { delete n.paint; })); }

  // tela nuova: il fondo si stende durante l'attesa prima della prima nota
  reset() {
    if (!this.G) return;
    this.eng = this.G.create(this.canvas, 42, { ground: GROUND, width: this.layout.width });
    this.eng.queueGround();
    this.ground = this.eng.pending; this.ready = false;
    this.next = 0; this.nextMass = 0; this.open = []; this.moving = []; this.cam = 0; this.reveal = 0; this.page = 0; this.last = null; this.lastPos = null; this.now = null;
    let s = 20260; this.rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;   // stesso brano → stesso quadro
  }

  xy(i, midi) { return [placeX(i, this.layout), placeY((midi - this.lo) / (this.hi - this.lo) - 0.5)]; }

  // campitura larga dell'accordo: un colpo solo, insieme all'accordo, lunga la sua battuta.
  // Sta dalla parte opposta alla melodia (melodia acuta → campitura in basso), per equilibrio
  layMass(m, step) {
    const mel = this.events.filter(e => e.i >= m.i && e.i < m.i + this.bar).map(e => this.xy(e.i, e.notes[0].midi)[1]);
    const avg = mel.length ? mel.reduce((p, q) => p + q, 0) / mel.length : 400;
    const x = placeX(m.i, this.layout), y = avg < 400 ? avg + 210 : avg - 210, len = this.bar * this.layout.px * 1.1;
    const pig = this.C.mix(this.C.pigmentFor(m.midi + this.shift), GROUND.base, 0.3), tilt = this.rnd() * 0.5;
    [-1, 0, 1].forEach(j => {
      const id = 'm' + m.i + '_' + j;
      this.eng.noteOn(id, { pig, velocity: 1.3, x: x + this.rnd() * 40, y: Math.min(730, Math.max(70, y + j * 74 + this.rnd() * 20 - Math.sin(tilt) * len / 2)),
        ang: tilt + this.rnd() * 0.2, curve: this.rnd() * 0.002, speed: len / 0.13, wMul: 2.8, thickMul: 0.7, capacityMul: 1.3, dry: 1.4, opacity: 0.62, pickup: 0.05, maxLen: len * (0.85 + 0.2 * this.rnd()) });
      this.open.push({ id, end: m.i + 0.1 / step });
    });
  }

  strike(k, step) {
    const ev = this.events[k], nx = this.events[k + 1], g = this.C.TECNICHE[ev.tech].gesto;
    const stepPx = this.layout.px, size = touchSize(ev.len * 16 / this.bar, ev.i % (this.bar / 4) === 0), vel = 1.2 * (g.forza || 1);
    const groups = g.fuso ? [ev.notes] : ev.notes.map(n => [n]);
    // nota fuori dalla pentatonica: non un colore nuovo né un grigio, ma i due pigmenti vicini
    // accostati senza mescolarli, in due tocchi sottili
    const out = ev.notes.length === 1 && !inPentatonic(ev.notes[0].midi - this.tonic + 120);
    if (out) groups.push(ev.notes);
    groups.forEach((grp, v) => {
      const n = grp[0], [x0, y0] = this.xy(ev.i, n.midi);
      let pig = grp.map(m => this.pigment(m.midi)).reduce((a, b, j) => j ? this.C.mix(a, b, 1 / (j + 1)) : b);
      if (out) { let m = n.midi; do m += v ? 1 : -1; while (!inPentatonic(m - this.tonic + 120)); pig = this.pigment(m); }
      if (g.chiaro) pig = this.C.mix(pig, this.C.BIANCO, g.chiaro);
      let ang;
      if (g.dir === 'verso') ang = -(g.angolo || 1);
      else if (g.dir === 'fissa') ang = (g.angolo || 0) + this.rnd() * 0.15;
      else if (g.dir === 'libera') ang = this.rnd() * (g.apertura == null ? 0.8 : g.apertura);
      else {
        const q = nx && this.xy(nx.i, nx.notes[0].midi);
        ang = q && q[0] > x0 ? Math.atan2(q[1] - y0, q[0] - x0) * 0.75 + this.rnd() * 0.2 : this.rnd() * 0.4;
      }
      ang = Math.max(-1.1, Math.min(1.1, ang));            // sempre in avanti
      let x = x0, y = y0 + this.rnd() * 8 + (out ? v * 26 - 13 : 0);
      // legato: si parte dal tocco prima, se è ancora lì vicino (la pittura non perde il tempo)
      if (g.unita && this.last && Math.hypot(this.last.x - x0, this.last.y - y0) < 70) { x = Math.min(x0, (this.last.x + x0) / 2); y = (this.last.y + y0) / 2; }
      // la pennellata è lunga quanto la nota: non invade lo spazio di quelle dopo
      const len = Math.max(38, ev.len * stepPx * 0.95);
      const total = len + Math.min(110, Math.max(14, len * 0.42)) + 4, id = k + '_' + v;
      // la curva del gesto si ferma prima della verticale: il pennello non torna mai indietro
      let curve = g.curva == null ? this.rnd() * 0.003 : g.curva;
      curve = Math.max((-1.3 - ang) / total, Math.min((1.3 - ang) / total, curve));
      const st = this.eng.noteOn(id, {
        pig, velocity: vel, x, y, ang, curve, speed: 0,
        wMul: Math.max(0.85, g.larghezza || 1) * size * (out ? 0.55 : 1), thickMul: (g.spessore || 1) * (ev.len >= 4 ? 1.3 : 1), capacityMul: (g.carica || 1) * (ev.len >= 4 ? 1.7 : 1), dry: g.secco,
        maxLen: len, soft: g.bordo, pickup: v && g.raccoltaSeconda ? g.raccoltaSeconda : g.raccolta,
        opacity: g.opacita == null ? this.C.opacitaPer(vel) : g.opacita, wav: g.tremolo || 0, wavLen: g.passo || 62,
      });
      this.last = st;
      // il motore alza il pennello da solo dopo maxLen, in un tratto di stacco: la corsa totale
      // (corpo + stacco) si compie dentro la durata della nota, vedi drive()
      const rise = ev.tech === 'bend' ? Math.min(0.8, (ev.len > 1 ? 1.6 : 0.45) / ev.len) : 0;
      this.moving.push({ st, i: ev.i, len: ev.len * 0.96, rise, total });
      if (!v) this.now = { st, ev, at: ev.i };
    });
  }

  // pos: posizione in passi (la stessa di manico, tab e audio); lead: passi di attesa iniziale;
  // step: secondi per passo
  update(pos, lead, step, playing) {
    if (!this.eng) return;
    if (!playing) {                                   // fermo: il fondo si stende, il quadro resta com'è
      this.eng.tick(this.ready ? 900 : 40000, 0);
      this.ready = this.ready || this.eng.pending === 0;
      this.drawView(this.lastPos || 0, 0.03, this.lastPos != null && this.lastPos >= this.steps.length);
      this.drawFx(pos); return;
    }
    if (this.lastPos != null && pos < this.lastPos - 1) this.reset();       // nuovo giro
    const dt = this.lastPos == null ? 0 : Math.max(0, Math.min(0.25, (pos - this.lastPos) * step));
    this.lastPos = pos;
    if (!this.ready) {
      if (pos >= (lead >= 8 ? -4.5 : -0.5)) { this.eng.finish(); this.ready = true; }
      else {
        const left = this.ground * Math.min(1, Math.max(0, (-pos - 5) / Math.max(1, lead - 5)));
        let guard = 60;
        while (this.eng.pending > left && guard--) this.eng.tick(12000, 0);
      }
    }
    if (this.ready) {
      while (this.nextMass < this.masses.length && this.masses[this.nextMass].i <= pos) this.layMass(this.masses[this.nextMass++], step);
      while (this.next < this.events.length && this.events[this.next].i <= pos) {
        const page = Math.floor(this.events[this.next].i / this.layout.cols);
        if (page > this.page) {                       // brano più lungo della tela: tela nuova
          const { next, nextMass, lastPos } = this;
          this.reset(); this.eng.finish(); Object.assign(this, { ready: true, next, nextMass, lastPos, page });
        }
        this.lift(this.events[this.next].i);
        this.strike(this.next++, step);
      }
      this.lift(pos);
      this.drive(pos, dt);
      this.eng.tick(2400, dt);
    }
    this.drawView(pos, dt, pos >= this.steps.length + 1);
    this.drawFx(pos);
  }

  // porta ogni pennello dove deve essere a questa posizione del brano (in dt secondi)
  drive(pos, dt) {
    if (!(dt > 0)) return;
    this.moving = this.moving.filter(m => {
      const t = (pos - m.i) / m.len;
      if (m.st.done) return false;
      m.st.speed = Math.max(0, m.total * progress(t, m.rise) - m.st.length) / dt + (t >= 1 ? 400 : 0);
      return true;
    });
  }

  lift(pos) { this.open = this.open.filter(o => { if (o.end > pos) return true; this.eng.noteOff(o.id); return false; }); }

  resize(w, h, lw, lh) {
    const r = Math.min(2, window.devicePixelRatio || 1);
    [[this.fx, w, h], [this.legend, lw, lh]].forEach(([c, a, b]) => { c.width = Math.max(1, Math.round(a * r)); c.height = Math.max(1, Math.round(b * r)); });
  }

  // finestra sulla tela: scorre a velocità costante (il tempo), poi si vede il quadro intero
  drawView(pos, dt, end) {
    const L = this.layout, g = this.view.getContext('2d'), W = this.eng.width, wide = W > VIEW;
    if (!end) this.cam = Math.min(W - VIEW, Math.max(0, MX + (Math.max(0, pos) % L.cols) * L.px - VIEW * 0.45));
    this.reveal = end && wide ? Math.min(1, this.reveal + dt / 0.9) : 0;
    g.drawImage(this.canvas, -this.cam, 0);
    if (!this.reveal) return;
    // fasce: quante ne servono perché il quadro riempia la finestra
    const gap = 14, fit = r => Math.min((VIEW - 40) / (W / r), (HEIGHT - 40 - gap * (r - 1)) / (HEIGHT * r));
    const rows = [1, 2, 3].reduce((p, r) => fit(r) > fit(p) ? r : p), k = fit(rows), w = W / rows, h = HEIGHT * k;
    const x = (VIEW - w * k) / 2, y = (HEIGHT - rows * h - gap * (rows - 1)) / 2;
    g.globalAlpha = this.reveal * this.reveal * (3 - 2 * this.reveal);
    g.fillStyle = '#17130f'; g.fillRect(0, 0, VIEW, HEIGHT);
    for (let r = 0; r < rows; r++) g.drawImage(this.canvas, r * w, 0, w, HEIGHT, x, y + r * (h + gap), w * k, h);
    g.globalAlpha = 1;
  }

  // etichetta col nome della nota sulla punta del pennello + legenda dei colori
  drawFx(pos) {
    const g = this.fx.getContext('2d'), W = this.fx.width, H = this.fx.height, k = W / VIEW;
    g.clearRect(0, 0, W, H);
    const cur = this.now && pos >= 0 && pos < this.now.at + this.now.ev.len ? this.now : null;
    if (cur) {
      const n = cur.ev.notes[0], c = rgbOf(this.pigment(n.midi)), dark = lum(c) < 0.42, r = 25 * k;
      const x = (cur.st.x - this.cam) * k, y = cur.st.y * k, ly = y - 58 * k < r + 4 ? y + 58 * k : y - 58 * k;
      g.lineWidth = 3 * k; g.strokeStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8 * k;
      g.beginPath(); g.arc(x, y, 27 * k, 0, 7); g.stroke();
      g.fillStyle = `rgb(${c})`; g.beginPath(); g.arc(x, ly, r, 0, 7); g.fill(); g.stroke();
      g.shadowBlur = 0; g.fillStyle = dark ? '#fff7e6' : '#1a1208'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${Math.round(21 * k)}px ${FONT}`; g.fillText(KEYS[n.midi % 12], x, ly + k);
    }
    this.drawLegend(cur ? (cur.ev.notes[0].midi - this.tonic + 120) % 12 : -1);
  }

  drawLegend(deg) {
    const g = this.legend.getContext('2d'), W = this.legend.width, H = this.legend.height, cw = W / LEGEND.length;
    const r = Math.min(H * 0.27, cw * 0.2);
    g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
    LEGEND.forEach(([d, label], j) => {
      const x = (j + 0.5) * cw, y = H * 0.36, c = rgbOf(this.C.pigmentFor(57 + d)), on = d === deg;
      g.globalAlpha = on ? 1 : 0.72;
      g.fillStyle = `rgb(${c})`; g.strokeStyle = on ? '#fbbf24' : 'rgba(255,255,255,.55)'; g.lineWidth = on ? r * 0.22 : r * 0.07;
      g.beginPath(); g.arc(x, y, r * (on ? 1.12 : 1), 0, 7); g.fill(); g.stroke();
      g.fillStyle = lum(c) < 0.42 ? '#fff7e6' : '#1a1208'; g.font = `700 ${Math.round(r * 0.82)}px ${FONT}`;
      g.fillText(KEYS[(this.tonic + d) % 12], x, y + 1);
      g.fillStyle = '#f4ede4'; g.font = `400 ${Math.round(Math.min(H * 0.17, cw * 0.13))}px ${FONT}`; g.fillText(label, x, H * 0.84);
    });
    g.globalAlpha = 1;
  }
}
