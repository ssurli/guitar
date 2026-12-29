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
  assert.deepStrictEqual(P.layoutFor(128), { rows: 2, cols: 64 });
  assert.deepStrictEqual(P.layoutFor(20), { rows: 1, cols: 20 });
  fs.rmSync(dir, { recursive: true });
  console.log('paint: ok');
})().catch(e => { console.error(e); process.exit(1); });
