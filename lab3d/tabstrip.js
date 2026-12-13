// Tab scorrevole in basso: sei corde colorate, numeri dei tasti e linea del tempo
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
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(12,8,14,0.78)');
    bg.addColorStop(1, 'rgba(12,8,14,0.35)');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const top = 20, gap = (h - 32) / 5, left = 22;
    const head = w * 0.3;
    const x0 = head - Math.max(0, pos) * this.pxPerStep;

    for (let s = 0; s < 6; s++) {
      const y = top + s * gap;
      g.strokeStyle = STRING_COLORS[s];
      g.globalAlpha = 0.55;
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(left, y); g.lineTo(w, y); g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = STRING_COLORS[s];
      g.font = 'bold 10px "Space Mono", ui-monospace, monospace';
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(NAMES[s], 6, y);
    }

    g.font = 'bold 12px "Space Mono", ui-monospace, monospace';
    g.textAlign = 'center';
    steps.forEach((st, i) => {
      const x = x0 + i * this.pxPerStep;
      if (x < left - 10 || x > w + 20) return;
      const past = i < Math.floor(pos);
      st.notes.forEach(n => {
        const y = top + n.string * gap;
        const tech = n.tech && n.tech !== 'b' && n.tech !== '~' ? n.tech : '';
        const label = (n.tap ? 'T' : '') + n.fret + tech;
        const tw = g.measureText(label).width + 6;
        g.fillStyle = 'rgba(12,8,14,0.95)';
        g.fillRect(x - tw / 2, y - 7, tw, 14);
        g.globalAlpha = past ? 0.45 : 1;
        const col = i === Math.floor(pos) ? '#fbbf24' : STRING_COLORS[n.string];
        g.fillStyle = col;
        g.fillText(label, x, y + 1);
        g.strokeStyle = col; g.lineWidth = 1.4;
        const ex = x + tw / 2 + 1;
        if (n.bendTo != null) {          // bend: freccia che sale e ampiezza (½, full, 1½)
          const amt = n.bendTo - n.fret;
          const txt = amt === 1 ? '½' : amt === 2 ? 'full' : amt === 3 ? '1½' : String(amt / 2);
          g.beginPath(); g.moveTo(ex, y); g.quadraticCurveTo(ex + 9, y, ex + 9, y - 11); g.stroke();
          g.beginPath(); g.moveTo(ex + 6, y - 8); g.lineTo(ex + 9, y - 12); g.lineTo(ex + 12, y - 8); g.stroke();
          g.font = 'bold 9px "Space Mono", ui-monospace, monospace';
          g.fillText(txt, ex + 9, y - 17);
          g.font = 'bold 12px "Space Mono", ui-monospace, monospace';
        } else if (n.tech === '~') {    // vibrato: linea ondulata
          g.beginPath();
          for (let k = 0; k <= 16; k++) g.lineTo(ex + k, y - 9 + Math.sin(k * 1.2) * 2);
          g.stroke();
        }
        g.globalAlpha = 1;
      });
    });

    g.strokeStyle = '#f59e0b';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(head, 2); g.lineTo(head, h - 2); g.stroke();
  }
}
