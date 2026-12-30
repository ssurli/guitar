// node test/paint.test.js — collegamento manico 3D → quadro (parte pura di lab3d/paint.js)
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paint-'));
  const L = path.join(__dirname, '..', 'lab3d');
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  ['paint.js', 'solos.js', 'exercises.js'].forEach(f => fs.copyFileSync(path.join(L, f), path.join(dir, f)));
  const P = await import('file://' + dir + '/paint.js');
  const S = await import('file://' + dir + '/solos.js');
  const E = await import('file://' + dir + '/exercises.js');

  assert.strictEqual(P.tonicOf({ backing: ['Dm'] }), 2);
  assert.strictEqual(P.tonicOf({ backing: ['Bb'] }), 10);
  assert.strictEqual(P.tonicOf({ backing: ['F#m'] }), 6);
  assert.strictEqual(P.tonicOf({}), 9);
  for (let t = 0; t < 12; t++) {                       // la tonica cade sempre sul La della codifica
    assert.strictEqual((t + P.keyShift(t) + 12) % 12, 9);
    assert.ok(Math.abs(P.keyShift(t)) <= 6);
  }
  const so = S.SOLOS[0], steps = E.markHow(S.parseSolo(so.tab), { cat: 'solo' }), ev = P.eventsFromSteps(steps);
  assert.strictEqual(ev.length, steps.filter(s => !s.notes[0].sustain).length);
  assert.strictEqual(ev.reduce((a, e) => a + e.len, 0), steps.length);      // nessun buco: ogni passo ha il suo evento
  assert.deepStrictEqual([ev[0].tech, ev[0].len, ev[0].notes[0].to - ev[0].notes[0].midi], ['bend', 6, 2]);
  assert.strictEqual(ev.filter(e => e.tech === 'tapping').length, 4);
  const ch = P.eventsFromSteps([{ notes: [{ string: 0, fret: 5 }, { string: 1, fret: 5 }] }]);
  assert.strictEqual(ch[0].tech, 'double_stop'); assert.strictEqual(ch[0].notes.length, 2);
  // sequenza nello spazio: sempre in avanti, distanza = tempo, dentro la tela
  for (const [n, bar] of [[6, 16], [20, 16], [128, 16], [144, 12], [5000, 16]]) {
    const L = P.layoutFor(n, bar);
    assert.ok(L.width >= P.VIEW && L.width <= 5000, 'larghezza ' + n);
    for (let i = 1; i < L.cols; i++) assert.ok(Math.abs(P.placeX(i, L) - P.placeX(i - 1, L) - L.px) < 1e-6);
    assert.ok(P.placeX(L.cols - 1, L) < L.width - 60);
  }
  assert.ok(P.placeY(0.5) < P.placeY(-0.5) && P.placeY(0.5) >= 80 && P.placeY(-0.5) <= 720);
  assert.ok(P.touchSize(6, true) > P.touchSize(2, true) && P.touchSize(2, true) > P.touchSize(1, false));
  // shuffle: 12 battute da 12 passi, bicordi letti come un solo evento a due note
  const sh = S.SOLOS.find(x => x.id === 'solo:shuffle');
  sh.tab.split('|').forEach((b, i) => assert.strictEqual(S.parseSolo(b).length, 12, 'battuta ' + (i + 1)));
  const shv = P.eventsFromSteps(E.markHow(S.parseSolo(sh.tab), { cat: 'solo' }));
  assert.ok(shv.filter(e => e.tech === 'double_stop').length >= 10);
  assert.strictEqual(shv.reduce((a, e) => a + e.len, 0), 144);
  // una plettrata = una pennellata: le note legate restano nello stesso gesto
  const kS = shv.findIndex(e => e.tech === 'slide') - 1, gS = P.gestureOf(shv, kS, 0.13);
  assert.ok(kS >= 0 && gS.ev.length >= 2 && gS.ev.slice(1).every(e => e.joined));
  assert.strictEqual(P.gestureOf(shv, shv.findIndex((e, i) => !e.joined && e.tech !== 'bend' && shv[i + 1] && !shv[i + 1].joined), 0.13), null);
  const nS = gS.ev[1];
  assert.strictEqual(gS.at(gS.start).midi, gS.ev[0].notes[0].midi);
  assert.ok(Math.abs(gS.at(nS.i - 1e-6).midi - nS.notes[0].midi) < 0.01);      // arriva in tempo
  const mid = gS.at(nS.i - P.slideSteps(gS.ev[0].len, 0.13) / 2); assert.ok(mid.mix > 0.3 && mid.mix < 0.7);
  // bend: altezza e colore salgono con la corda, poi restano sulla nota d'arrivo
  const kB = shv.findIndex((e, i) => e.tech === 'bend' && !(shv[i + 1] || {}).joined), nB = shv[kB].notes[0], gB = P.gestureOf(shv, kB, 0.13);
  const b0 = gB.at(gB.start), b1 = gB.at(gB.start + 0.8), b2 = gB.at(gB.end - 0.1);
  assert.ok(b0.midi === nB.midi && b0.mix === 0 && b0.from === nB.midi && b0.to === nB.to);
  assert.ok(b1.mix > 0.3 && b1.mix < 0.7 && b1.midi > nB.midi && b1.midi < nB.to);
  assert.ok(b2.midi === nB.to && b2.from === nB.to);
  // la pennellata avanza sempre, non torna indietro e si compie con la nota
  for (const rise of [0, 0.27, 0.8]) {
    let prev = 0;
    for (let t = 0; t <= 1.0001; t += 0.01) { const v = P.progress(t, rise); assert.ok(v >= prev && v <= 1); prev = v; }
    assert.strictEqual(P.progress(1, rise), 1);
  }
  assert.ok(P.progress(0, 0) > 0.1);                  // all'attacco il segno c'è già
  assert.ok(P.progress(0.27, 0.27) >= 0.75);          // bend: curva compiuta quando la corda è salita
  // assolo pentatonico: 8 battute esatte, una sola nota fuori scala, fondamentali tutte in scala
  const pe = S.SOLOS.find(x => x.id === 'solo:penta');
  pe.tab.split('|').forEach((b, i) => assert.strictEqual(S.parseSolo(b).length, 16, 'battuta ' + (i + 1)));
  const pev = P.eventsFromSteps(E.markHow(S.parseSolo(pe.tab), { cat: 'solo' }));
  assert.strictEqual(pev.filter(e => !P.inPentatonic(e.notes[0].midi - 9)).length, 1);
  pev.filter(e => e.notes[0].to).forEach(e => assert.ok(P.inPentatonic(e.notes[0].to - 9)));
  pe.backing.forEach(c => assert.ok(P.inPentatonic(P.tonicOf({ backing: [c] }) - 9)));
  fs.rmSync(dir, { recursive: true });
  console.log('paint: ok');
})().catch(e => { console.error(e); process.exit(1); });
