// Sfondo: tramonto su Lucca stilizzata, disegnato in codice su un canvas.
// Da sinistra: Apuane sullo sfondo, Duomo di San Martino col campanile, Torre delle Ore,
// San Michele in Foro con l'angelo, Torre Guinigi con i lecci in cima; davanti le Mura
// alberate con un baluardo.

export function drawLuccaSky(g, w, h) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // cielo
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1f1533');
  sky.addColorStop(0.3, '#55305a');
  sky.addColorStop(0.52, '#c4655a');
  sky.addColorStop(0.64, '#f2a65e');
  sky.addColorStop(0.72, '#f7c97a');
  sky.addColorStop(1, '#f7c97a');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const sunX = w * 0.62, sunY = h * 0.66;
  const sun = g.createRadialGradient(sunX, sunY, 0, sunX, sunY, w * 0.55);
  sun.addColorStop(0, 'rgba(255,240,190,1)');
  sun.addColorStop(0.08, 'rgba(255,220,150,0.8)');
  sun.addColorStop(0.3, 'rgba(255,180,110,0.25)');
  sun.addColorStop(1, 'rgba(255,160,100,0)');
  g.fillStyle = sun; g.fillRect(0, 0, w, h);

  // nuvole a strisce
  for (let i = 0; i < 30; i++) {
    const x = rnd() * w, y = h * (0.12 + rnd() * 0.45), rx = w * (0.12 + rnd() * 0.3), ry = h * (0.006 + rnd() * 0.012);
    const warm = y > h * 0.4;
    g.fillStyle = warm ? `rgba(255,170,140,${0.18 + rnd() * 0.2})` : `rgba(160,110,170,${0.15 + rnd() * 0.2})`;
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  }

  const base = h * 0.8;             // linea di terra della città (sopra la tab)
  const U = w / 140;                // unità: il canvas è largo il doppio della vista (140 unità)

  // Apuane lontane
  g.fillStyle = '#9a5a6e';
  g.beginPath(); g.moveTo(0, base - 14 * U);
  const peaks = [[0, 14], [8, 19], [14, 15], [22, 24], [27, 18], [35, 21], [42, 15], [50, 17], [58, 13], [66, 16], [74, 12], [84, 14], [92, 10], [100, 12], [108, 16], [116, 11], [124, 18], [132, 13], [140, 15]];
  peaks.forEach(([x, y]) => g.lineTo(x * U, base - y * U));
  g.lineTo(w, base); g.lineTo(0, base); g.closePath(); g.fill();

  const ink = '#3a2238', ink2 = '#2c1a2c';
  const rect = (x, y, ww, hh, c = ink) => { g.fillStyle = c; g.fillRect(x * U, base - (y + hh) * U, ww * U, hh * U); };
  const arches = (x, y, ww, hh, n, c) => {
    g.fillStyle = c;
    const aw = ww / n;
    for (let i = 0; i < n; i++) {
      const cx = (x + aw * (i + 0.5)) * U, top = base - (y + hh) * U, r = aw * 0.3 * U;
      g.beginPath();
      g.moveTo(cx - r, base - y * U);
      g.lineTo(cx - r, top + r); g.arc(cx, top + r, r, Math.PI, 0); g.lineTo(cx + r, base - y * U);
      g.fill();
    }
  };
  const crown = (cx, y, r, n, c) => {   // chioma di alberi fatta di cerchi
    g.fillStyle = c;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI, rr = r * (0.55 + rnd() * 0.3);
      g.beginPath(); g.arc((cx + Math.cos(a) * r * 0.75) * U, base - (y + Math.sin(a) * r * 0.5) * U, rr * U, 0, Math.PI * 2); g.fill();
    }
  };

  // case basse
  g.fillStyle = '#4a2b45';
  for (let x = 0; x < 140; x += 3 + rnd() * 4) {
    const hh = 5 + rnd() * 6, ww = 3 + rnd() * 4;
    rect(x, 0, ww, hh, '#4a2b45');
    g.beginPath(); g.moveTo(x * U, base - hh * U); g.lineTo((x + ww / 2) * U, base - (hh + 1.2) * U); g.lineTo((x + ww) * U, base - hh * U); g.fill();
  }

  // Duomo di San Martino: facciata a tre ordini di loggette + campanile merlato
  rect(40, 0, 16, 14);
  arches(40, 0, 16, 7, 3, '#5b3550');
  arches(40.5, 8, 15, 2.6, 9, '#5b3550');
  arches(40.5, 11, 15, 2.2, 9, '#5b3550');
  rect(56.5, 0, 5, 27);
  for (let i = 0; i < 4; i++) arches(57, 14 + i * 3, 4, 2, 2, '#5b3550');
  for (let i = 0; i < 4; i++) rect(56.5 + i * 1.4, 27, 0.8, 1.2);

  // Torre delle Ore: alta e sottile, orologio e castello delle campane in cima
  rect(67, 0, 3.6, 33);
  g.fillStyle = '#f7d9a0';
  g.beginPath(); g.arc(68.8 * U, base - 28 * U, 1.1 * U, 0, Math.PI * 2); g.fill();
  g.strokeStyle = ink; g.lineWidth = 0.25 * U;
  g.beginPath(); g.moveTo(68.8 * U, base - 28 * U); g.lineTo(68.8 * U, base - 28.8 * U); g.moveTo(68.8 * U, base - 28 * U); g.lineTo(69.4 * U, base - 28 * U); g.stroke();
  g.strokeStyle = ink; g.lineWidth = 0.35 * U;
  g.strokeRect(67.3 * U, base - 37 * U, 3 * U, 4 * U);
  g.beginPath(); g.moveTo(67.3 * U, base - 37 * U); g.lineTo(68.8 * U, base - 38.6 * U); g.lineTo(70.3 * U, base - 37 * U); g.stroke();

  // San Michele in Foro: facciata alta a loggette, angelo in cima
  rect(82, 0, 14, 12);
  rect(84, 12, 10, 9);
  arches(82, 0, 14, 7, 5, '#5b3550');
  for (let i = 0; i < 4; i++) arches(84.3, 12.4 + i * 2.1, 9.4, 1.6, 7, '#5b3550');
  g.fillStyle = ink;
  g.beginPath(); g.moveTo(84 * U, base - 21 * U); g.lineTo(89 * U, base - 23.5 * U); g.lineTo(94 * U, base - 21 * U); g.fill();
  rect(88.6, 23.5, 0.8, 2.2);
  g.beginPath(); g.moveTo(89 * U, base - 25 * U); g.lineTo(87 * U, base - 26.6 * U); g.lineTo(89 * U, base - 25.6 * U); g.lineTo(91 * U, base - 26.6 * U); g.fill();

  // Torre Guinigi con i lecci sulla sommità
  rect(112, 0, 6, 30);
  for (let i = 0; i < 5; i++) rect(112.6 + i * 1.1, 30, 0.6, 0.9);
  for (let i = 0; i < 3; i++) arches(112.5, 8 + i * 7, 5, 3, 2, '#5b3550');
  crown(115, 31.5, 4.2, 9, '#2f3a2c');

  // Mura: cortina alberata e un baluardo a punta
  g.fillStyle = ink2;
  g.beginPath();
  g.moveTo(0, base + 2 * U);
  g.lineTo(0, base - 4 * U);
  g.lineTo(20 * U, base - 4 * U);
  g.lineTo(26 * U, base - 7 * U);     // baluardo
  g.lineTo(32 * U, base - 4 * U);
  g.lineTo(122 * U, base - 4 * U);
  g.lineTo(128 * U, base - 7 * U);    // baluardo
  g.lineTo(134 * U, base - 4 * U);
  g.lineTo(140 * U, base - 4 * U);
  g.lineTo(140 * U, base + 2 * U);
  g.closePath(); g.fill();
  for (let x = -2; x < 144; x += 3.2 + rnd() * 1.5) crown(x, 4.5 + ((Math.abs(x - 26) < 5 || Math.abs(x - 128) < 5) ? 2.5 : 0), 2.6, 6, '#263022');

  // terra
  g.fillStyle = '#1f1420';
  g.fillRect(0, base + 2 * U, w, h - base);
  const haze = g.createLinearGradient(0, base - 20 * U, 0, base);
  haze.addColorStop(0, 'rgba(247,180,120,0)');
  haze.addColorStop(1, 'rgba(247,180,120,0.18)');
  g.fillStyle = haze; g.fillRect(0, base - 20 * U, w, 20 * U);
}
