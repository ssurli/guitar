/* Test di Play3D (sequenze per il manico 3D) — node:assert, zero dipendenze.
 * Esecuzione: node test/play3d.test.js
 */
'use strict';
const assert = require('node:assert');
const P = require('../js/play3d.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.error('  ✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
}
const OPEN = [64, 59, 55, 50, 45, 40];
const pitch = n => OPEN[n.string] + n.fret;

test('candidates: La 440 (69) sta su 4 corde', () => {
  const c = P.candidates(69);
  assert.ok(c.some(x => x.string === 0 && x.fret === 5));
  c.forEach(x => assert.strictEqual(pitch(x), 69));
});

test('seqFromEvents: corda e tasto dell\'app hanno la precedenza', () => {
  const ev = [{ t: 0, midi: 45 }, { t: 0.25, midi: 47 }];
  const fl = [{ t: 0, string: 5, fret: 5 }, { t: 0.25, string: 5, fret: 7 }];
  const r = P.seqFromEvents(ev, fl);
  assert.deepStrictEqual(r.steps.map(s => s.notes[0]), [{ string: 5, fret: 5 }, { string: 5, fret: 7 }]);
  assert.ok(Math.abs(r.stepSec - 0.25) < 1e-9);
});

test('seqFromEvents: note insieme = un passo (accordo) su corde diverse', () => {
  const r = P.seqFromEvents([{ t: 0, midi: 40 }, { t: 0.01, midi: 47 }, { t: 0.02, midi: 52 }, { t: 0.5, midi: 55 }]);
  assert.strictEqual(r.steps.length, 2);
  const ch = r.steps[0].notes;
  assert.strictEqual(ch.length, 3);
  assert.strictEqual(new Set(ch.map(n => n.string)).size, 3);
  assert.deepStrictEqual(ch.map(pitch), [40, 47, 52]);
});

test('fingerSequence: scala di La minore pentatonica resta in posizione', () => {
  const midi = [45, 48, 50, 52, 55, 57, 60, 62, 64, 67, 69];
  const path = P.fingerSequence(midi.map(m => [m]));
  path.forEach((p, i) => assert.strictEqual(pitch(p[0]), midi[i]));
  const frets = path.map(p => p[0].fret);
  assert.ok(Math.max(...frets) - Math.min(...frets) <= 4, 'tasti: ' + frets.join(','));
});

test('seqFromEvents: nessuna nota = nessun passo', () => {
  assert.strictEqual(P.seqFromEvents([]).steps.length, 0);
});

console.log(passed + ' test passati');
