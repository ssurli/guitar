// Sfondi del manico 3D. Ogni sfondo è un disegno su canvas largo il doppio della vista
// (scorre in parallasse con la telecamera), con il colore della nebbia e i riflessi adatti.
import { drawLuccaSky } from './lucca-sky.js';

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// studio buio: un alone di luce calda dietro il manico, bordi quasi neri
function drawStudio(g, w, h) {
  g.fillStyle = '#0c0a0e'; g.fillRect(0, 0, w, h);
  [0.27, 0.77].forEach(cx => {
    const r = g.createRadialGradient(w * cx, h * 0.42, 0, w * cx, h * 0.42, h * 0.75);
    r.addColorStop(0, 'rgba(78,60,70,0.95)'); r.addColorStop(0.45, 'rgba(38,28,40,0.7)'); r.addColorStop(1, 'rgba(12,10,14,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  // grana leggera, per non avere un gradiente «di plastica»
  seed = 7;
  for (let i = 0; i < 14000; i++) {
    g.fillStyle = `rgba(255,255,255,${rnd() * 0.025})`;
    g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
  }
}

// palco: fondo scuro, fasci di luce dall'alto, luci sfocate (bokeh) e un po' di foschia
function drawStage(g, w, h) {
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#07060b'); bg.addColorStop(0.6, '#140c1c'); bg.addColorStop(1, '#0a0710');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  seed = 21;
  const cols = ['255,170,60', '255,90,70', '120,150,255', '200,110,255', '255,220,150'];
  // fasci
  for (let i = 0; i < 9; i++) {
    const x = (i + 0.5) / 9 * w + (rnd() - 0.5) * 60, c = cols[i % cols.length];
    const gr = g.createLinearGradient(x, 0, x, h * 0.9);
    gr.addColorStop(0, `rgba(${c},0.32)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr;
    const spread = 90 + rnd() * 120, tilt = (rnd() - 0.5) * 260;
    g.beginPath(); g.moveTo(x - 10, 0); g.lineTo(x + 10, 0); g.lineTo(x + spread + tilt, h * 0.9); g.lineTo(x - spread + tilt, h * 0.9); g.fill();
  }
  // bokeh
  g.filter = 'blur(10px)';
  for (let i = 0; i < 90; i++) {
    const c = cols[(rnd() * cols.length) | 0], r = 10 + rnd() * 38;
    g.fillStyle = `rgba(${c},${0.12 + rnd() * 0.3})`;
    g.beginPath(); g.arc(rnd() * w, h * (0.5 + rnd() * 0.45), r, 0, Math.PI * 2); g.fill();
  }
  g.filter = 'none';
  const haze = g.createLinearGradient(0, h * 0.55, 0, h);
  haze.addColorStop(0, 'rgba(60,40,80,0)'); haze.addColorStop(1, 'rgba(60,40,80,0.35)');
  g.fillStyle = haze; g.fillRect(0, 0, w, h);
}

// tramonto senza città: solo il cielo, con qualche nuvola sfumata
function drawSunset(g, w, h) {
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#2b1d48'); bg.addColorStop(0.45, '#8a4a6c'); bg.addColorStop(0.72, '#e08a62'); bg.addColorStop(0.86, '#f6c27e'); bg.addColorStop(1, '#5a3048');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  seed = 5;
  g.filter = 'blur(14px)';
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(${rnd() > 0.5 ? '255,190,160' : '120,70,120'},${0.15 + rnd() * 0.2})`;
    const x = rnd() * w, y = h * (0.15 + rnd() * 0.5);
    g.beginPath(); g.ellipse(x, y, 120 + rnd() * 220, 14 + rnd() * 18, 0, 0, Math.PI * 2); g.fill();
  }
  g.filter = 'none';
}

// env: colori del «cielo» che si riflette su tasti, corde e vernice
const WARM = ['#3a2a55', '#d9826a', '#f6c48a', '#1a1018'];
const NEUTRAL = ['#16141c', '#5a5866', '#8a8894', '#0e0d12'];
export const BACKGROUNDS = {
  studio:   { label: 'Studio scuro', draw: drawStudio, fog: 0x0f0c12, env: NEUTRAL, hemi: [0xe8e0ff, 0x18141c] },
  palco:    { label: 'Palco', draw: drawStage, fog: 0x120c18, env: NEUTRAL, hemi: [0xffd8c0, 0x1a1020] },
  tramonto: { label: 'Tramonto', draw: drawSunset, fog: 0x8a4a5c, env: WARM, hemi: [0xffd8b0, 0x2a1830] },
  lucca:    { label: 'Lucca', draw: drawLuccaSky, fog: 0x8a4a5c, env: WARM, hemi: [0xffd8b0, 0x2a1830] },
};
