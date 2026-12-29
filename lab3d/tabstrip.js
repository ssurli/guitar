// Tab scorrevole in alto: sei corde colorate, numeri dei tasti e linea del tempo
// fissa; la tab scorre sotto la linea.
import { STRING_COLORS } from './neck3d.js';

const NAMES = ['e', 'B', 'G', 'D', 'A', 'E'];

export class TabStrip {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.pxPerStep = 38;
  }

  resize(w, h) {
    const r = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * r);
    this.canvas.height = Math.round(h * r);
    this.w = w; this.h = h;
    this.g.setTransform(r, 0, 0, r, 0, 0);
  }

  draw(steps, pos) {
    const { g, w, h } = this;
    g.clearRect(0, 0, w, h);
    // pannello trasparente: si vede la scena sotto; le note restano leggibili perché
    // ognuna ha la sua «pillola» scura piena
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(9,7,13,0.45)'); bg.addColorStop(1, 'rgba(9,7,13,0.15)');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(0, h - 1, w, 1);
    const top = Math.max(14, h * 0.13), gap = (h - top * 2) / 5, left = 26;
    const fs = Math.round(Math.max(11, Math.min(19, gap * 0.78)));   // testo che cresce con lo schermo
    this.pxPerStep = Math.max(38, fs * 3.1);
    const head = w * 0.3;
    const x0 = head - Math.max(0, pos) * this.pxPerStep;

    for (let s = 0; s < 6; s++) {
      const y = top + s * gap;
      g.strokeStyle = STRING_COLORS[s];
      g.globalAlpha = 0.7;
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(left, y); g.lineTo(w, y); g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = STRING_COLORS[s];
      g.font = `bold ${Math.round(fs * 0.8)}px "Space Mono", ui-monospace, monospace`;
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(NAMES[s], 6, y);
    }

    const FONT = `bold ${fs}px "Space Mono", ui-monospace, monospace`;
    g.font = FONT;
    g.textAlign = 'center';
    steps.forEach((st, i) => {
      const x = x0 + i * this.pxPerStep;
      if (x < left - 10 || x > w + 20) return;
      const past = i < Math.floor(pos);
      st.notes.forEach(n => {
        const y = top + n.string * gap;
        if (n.sustain) {                 // nota tenuta: una linea che prolunga la nota
          g.globalAlpha = past ? 0.35 : 0.9;
          g.strokeStyle = STRING_COLORS[n.string]; g.lineWidth = 3;
          g.beginPath(); g.moveTo(x - this.pxPerStep / 2, y); g.lineTo(x + this.pxPerStep / 2, y); g.stroke();
          g.globalAlpha = 1;
          return;
        }
        const tech = n.tech && n.tech !== 'b' && n.tech !== '~' ? n.tech : '';
        const label = (n.tap ? 'T' : '') + n.fret + tech;
        const tw = g.measureText(label).width + fs * 0.7, th = fs * 1.35;
        const isCur = i === Math.floor(pos);
        g.globalAlpha = past ? 0.4 : 1;
        // ogni nota in una «pillola» scura bordata del colore della corda; la corrente è gialla piena
        g.fillStyle = isCur ? (n.paint ? n.paint.bg : '#fbbf24') : 'rgba(16,12,22,0.95)';
        g.strokeStyle = isCur ? '#fbbf24' : STRING_COLORS[n.string];
        g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(x - tw / 2, y - th / 2, tw, th, th / 2); g.fill(); g.stroke();
        const col = isCur ? (n.paint ? n.paint.fg : '#1a1208') : '#ffffff';
        g.fillStyle = col;
        g.fillText(label, x, y + 1);
        g.strokeStyle = isCur ? '#fbbf24' : STRING_COLORS[n.string];
        g.lineWidth = 1.6;
        const ex = x + tw / 2 + 1;
        if (n.bendTo != null) {          // bend: freccia che sale e ampiezza (½, full, 1½)
          const amt = n.bendTo - n.fret;
          const txt = amt === 1 ? '½' : amt === 2 ? 'full' : amt === 3 ? '1½' : String(amt / 2);
          g.beginPath(); g.moveTo(ex, y); g.quadraticCurveTo(ex + 9, y, ex + 9, y - 11); g.stroke();
          g.beginPath(); g.moveTo(ex + 6, y - 8); g.lineTo(ex + 9, y - 12); g.lineTo(ex + 12, y - 8); g.stroke();
          g.font = `bold ${Math.round(fs * 0.75)}px "Space Mono", ui-monospace, monospace`;
          g.fillStyle = '#fbbf24';
          g.fillText(txt, ex + 9, y - 17);
          g.font = FONT;
        } else if (n.tech === '~') {    // vibrato: linea ondulata
          g.beginPath();
          for (let k = 0; k <= 16; k++) g.lineTo(ex + k, y - 9 + Math.sin(k * 1.2) * 2);
          g.stroke();
        }
        g.globalAlpha = 1;
      });
    });

    g.strokeStyle = '#f59e0b';
    g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(head, 2); g.lineTo(head, h - 2); g.stroke();
  }
}
