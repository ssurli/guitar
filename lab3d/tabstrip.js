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
    g.fillStyle = 'rgba(12,8,14,0.72)';
    g.fillRect(0, 0, w, h);
    const top = 14, gap = (h - 28) / 5, left = 22;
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
        const label = (n.tap ? 'T' : '') + n.fret + (n.tech && n.tech !== 'b' ? n.tech : '') + (n.bendTo != null ? 'b' : '');
        const tw = g.measureText(label).width + 6;
        g.fillStyle = 'rgba(12,8,14,0.95)';
        g.fillRect(x - tw / 2, y - 7, tw, 14);
        g.globalAlpha = past ? 0.45 : 1;
        g.fillStyle = i === Math.floor(pos) ? '#ffffff' : STRING_COLORS[n.string];
        g.fillText(label, x, y + 1);
        g.globalAlpha = 1;
      });
    });

    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(head - this.pxPerStep * 0.5 + this.pxPerStep * 0.5, 4); g.lineTo(head, h - 4); g.stroke();
    g.fillStyle = '#ffffff';
    g.fillRect(head - 5, 2, 10, 5);
  }
}
