/* Test del lettore di tab ASCII del manico 3D (lab3d/asciitab.js) — node:assert, zero dipendenze.
 * Esecuzione: node test/asciitab.test.js
 * Gli esempi sono frasi scritte apposta per il test.
 */
'use strict';
const assert = require('node:assert');

(async () => {
  const { parseAsciiTab } = await import('../lab3d/asciitab.js');
  let passed = 0;
  const test = (name, fn) => {
    try { fn(); passed++; console.log('  ✓ ' + name); }
    catch (e) { console.error('  ✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
  };
  const real = r => r.steps.filter(s => !s.notes[0].sustain);

  test('corde, ordine e spaziatura regolare', () => {
    const r = parseAsciiTab([
      'e|-----------5--|',
      'B|--------6-----|',
      'G|-----5--------|',
      'D|--7-----------|',
      'A|--------------|',
      'E|--------------|',
    ].join('\n'));
    const n = real(r).map(s => s.notes[0]);
    assert.deepStrictEqual(n.map(x => [x.string, x.fret]), [[3, 7], [2, 5], [1, 6], [0, 5]]);
    assert.strictEqual(r.steps.length, 4 + 1);      // ultima nota: due passi
  });

  test('due cifre, legato, bend con arrivo e vibrato', () => {
    const r = parseAsciiTab([
      'e|--17p13-12h13--|',
      'B|-------------15b17~--|',
      'G|----------------|', 'D|----------------|', 'A|----------------|', 'E|----------------|',
    ].join('\n'));
    const n = real(r).map(s => s.notes[0]);
    assert.deepStrictEqual(n.map(x => x.fret), [17, 13, 12, 13, 15]);
    assert.strictEqual(n[0].tech, 'p');
    assert.strictEqual(n[2].tech, 'h');
    assert.strictEqual(n[4].bendTo, 17);
  });

  test('accordo: note nella stessa colonna insieme', () => {
    const r = parseAsciiTab(['e|--0--|', 'B|--1--|', 'G|--0--|', 'D|--2--|', 'A|--3--|', 'E|-----|'].join('\n'));
    assert.strictEqual(real(r)[0].notes.length, 5);
  });

  test('stanghette e ripetizione «repeat 3x»', () => {
    const r = parseAsciiTab([
      'Riff di prova (repeat 3x)',
      'e|-----|-----|', 'B|-----|-----|', 'G|-----|-----|',
      'D|--5--|--7--|', 'A|-----|-----|', 'E|-----|-----|',
    ].join('\n'));
    assert.strictEqual(real(r).length, 6);
  });

  test('spazi più larghi = note più lunghe', () => {
    const r = parseAsciiTab(['e|-5-5-5-----5-|', 'B|-------------|', 'G|-------------|', 'D|-------------|', 'A|-------------|', 'E|-------------|'].join('\n'));
    // unità 2 colonne; la terza nota è seguita da 6 colonne: 3 passi
    assert.strictEqual(r.steps.length, 1 + 1 + 3 + 2);
  });

  test('tapping e slide', () => {
    const r = parseAsciiTab(['e|--t12p5h8--5/7--|', 'B|-----------------|', 'G|-----------------|', 'D|-----------------|', 'A|-----------------|', 'E|-----------------|'].join('\n'));
    const n = real(r).map(s => s.notes[0]);
    assert.ok(n[0].tap);
    assert.deepStrictEqual(n.map(x => x.fret), [12, 5, 8, 5, 7]);
    assert.strictEqual(n[3].tech, '/');
  });

  test('testo senza tab: messaggio chiaro', () => {
    const r = parseAsciiTab('ciao\nnon è una tab');
    assert.strictEqual(r.steps.length, 0);
    assert.ok(r.warnings.length);
  });

  console.log(passed + ' test passati');
})();
