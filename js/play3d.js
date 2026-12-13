/* ============================================================================
 * Play3D — un pulsante «🎸 3D» accanto a ogni Play che suona note sul manico.
 *
 * Come funziona: al clic, la funzione del Play viene eseguita «a secco»:
 * playNote e techFlash dell'app sono sostituite per un attimo da registratori,
 * così si raccolgono le note (altezza e tempo) senza suonarle. Dove l'app indica
 * corda e tasto (techFlash) si usano quelli; altrove la diteggiatura si ricava
 * dall'altezza scegliendo il percorso più comodo sul manico. La sequenza va in
 * localStorage e si apre lab3d/?seq=1.
 *
 * Funzioni pure (seqFromEvents, fingerSequence) esportate per i test con node.
 * ========================================================================== */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else root.Play3D = mod;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const OPEN = [64, 59, 55, 50, 45, 40];   // corda 0 = mi cantino … 5 = MI grave
  const MAX_FRET = 22;
  const CHORD_GAP = 0.03;                  // note più vicine di così = suonate insieme

  // Play che hanno già il loro collegamento 3D o che non suonano note sul manico
  const SKIP = /^(playTechExercise|playSweepArp|tunerPlayRef|looperTogglePlay|jamTogglePlay|calibStart|navOpenPlayTab)\b/;
  const NAMES = {
    playScale: 'Scala', playNpsPattern: '3 note per corda', playCagedArpeggio: 'CAGED',
    playMdxMode: 'Modo', playMdxVoicing: 'Voicing', playMdxChord: 'Accordo', playEj: 'Pentatonica dominante', playP5Box: 'Pentatonica',
    playEqBox: 'Equator Trick', playEqEquator: 'Equator Trick', playEqBlendHemi: 'Equator Trick',
    playEqBlendCross: 'Equator Trick',
  };

  // --- diteggiatura: percorso più comodo (programmazione dinamica) -----------
  function candidates(midi) {
    const out = [];
    for (let s = 0; s < 6; s++) {
      const f = midi - OPEN[s];
      if (f >= 0 && f <= MAX_FRET) out.push({ string: s, fret: f });
    }
    return out;
  }
  // La mano sta in una «posizione»: una finestra di 5 tasti [p, p+4] (le corde a vuoto vanno sempre).
  // Si sceglie la sequenza di posizioni con meno spostamenti che copre tutte le note (Viterbi),
  // poi in ogni posizione la diteggiatura più naturale.
  const WIN = 5;
  const inWin = (c, p) => c.fret === 0 || (c.fret >= p && c.fret <= p + WIN);
  function placeIn(sortedMidi, p) {
    // dal grave all'acuto, ogni nota su una corda più acuta della precedente (per gli accordi)
    const pick = [];
    for (const m of sortedMidi) {
      const prev = pick[pick.length - 1];
      const cs = candidates(m).filter(c => inWin(c, p) && (!prev || c.string < prev.string))
        .sort((x, y) => (x.fret === 0) - (y.fret === 0) || Math.abs(x.fret - (p + 1.5)) - Math.abs(y.fret - (p + 1.5)));
      if (!cs.length) return null;
      pick.push(cs[0]);
    }
    return pick;
  }

  // groups: [[midi, midi...], ...] (un gruppo = note insieme). Ritorna [[{string,fret}], ...]
  function fingerSequence(groups) {
    if (!groups.length) return [];
    const sorted = groups.map(g => [...g].sort((a, b) => a - b));
    const P = MAX_FRET - WIN + 1;
    const MISS = 1000;
    const local = sorted.map(g => {
      const row = [];
      for (let p = 0; p < P; p++) row.push(placeIn(g, p) ? p * 0.02 : MISS);
      return row;
    });
    let cost = local[0].slice();
    const back = [];
    for (let i = 1; i < sorted.length; i++) {
      const nc = [], nb = [];
      for (let p = 0; p < P; p++) {
        let best = Infinity, arg = 0;
        for (let q = 0; q < P; q++) {
          const v = cost[q] + (p === q ? 0 : 1 + Math.abs(p - q) * 0.3);
          if (v < best) { best = v; arg = q; }
        }
        nc.push(best + local[i][p]); nb.push(arg);
      }
      cost = nc; back.push(nb);
    }
    let k = cost.indexOf(Math.min(...cost));
    const pos = [k];
    for (let i = back.length - 1; i >= 0; i--) { k = back[i][k]; pos.unshift(k); }
    return sorted.map((g, i) => placeIn(g, pos[i]) ||
      g.map(m => candidates(m)[0]).filter(Boolean));   // nota fuori portata: la prima posizione possibile
  }

  // events: note registrate {t, midi}; flashes: {t, string, fret} (facoltative).
  // Ritorna { steps:[{notes:[{string,fret}]}], stepSec }
  function seqFromEvents(events, flashes) {
    const ev = [...events].sort((a, b) => a.t - b.t);
    if (!ev.length) return { steps: [], stepSec: 0.25 };
    const groups = [];
    ev.forEach(e => {
      const g = groups[groups.length - 1];
      if (g && e.t - g.t0 < CHORD_GAP && !g.midi.includes(e.midi)) g.midi.push(e.midi), g.ts.push(e.t);
      else groups.push({ t0: e.t, midi: [e.midi], ts: [e.t] });
    });
    // corda e tasto dell'app quando ci sono (stessa nota, stesso istante)
    const fl = [...(flashes || [])];
    const fromApp = groups.map(g => g.midi.map(m => {
      const i = fl.findIndex(f => OPEN[f.string] + f.fret === m && Math.abs(f.t - g.t0) < 0.08);
      return i >= 0 ? fl.splice(i, 1)[0] : null;
    }));
    const guessed = fingerSequence(groups.map(g => g.midi));
    const steps = groups.map((g, i) => ({
      notes: g.midi.map((m, k) => {
        const a = fromApp[i][k];
        if (a) return { string: a.string, fret: a.fret };
        const gg = guessed[i].find(c => OPEN[c.string] + c.fret === m) || guessed[i][k] || candidates(m)[0];
        return { string: gg.string, fret: gg.fret };
      }),
    }));
    const gaps = [];
    for (let i = 1; i < groups.length; i++) gaps.push(groups[i].t0 - groups[i - 1].t0);
    gaps.sort((a, b) => a - b);
    const stepSec = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0.25;
    return { steps, stepSec };
  }

  // --- parte browser --------------------------------------------------------
  function record(code) {
    const events = [], flashes = [];
    const origNote = window.playNote, origFlash = window.techFlash;
    const ctxNow = () => { try { return window.getAudioCtx().currentTime; } catch (e) { return 0; } };
    const base = ctxNow();
    window.playNote = function (freq, time) {
      const t = (time || ctxNow()) - base;
      events.push({ t, midi: Math.round(69 + 12 * Math.log2(freq / 440)) });
    };
    window.techFlash = function (rootEl, string, fret, delayMs) {
      flashes.push({ t: (delayMs || 0) / 1000 + (ctxNow() - base), string, fret });
    };
    try {
      // eslint-disable-next-line no-new-func
      new Function(code)();
    } catch (e) {
      console.warn('Play3D: registrazione non riuscita', e);
    } finally {
      window.playNote = origNote;
      window.techFlash = origFlash;
      try { if (window._stopTechPlayback) window._stopTechPlayback(); } catch (e) { /* niente da fermare */ }
    }
    return { events, flashes };
  }

  function open3D(btn) {
    const code = btn.getAttribute('onclick') || '';
    const { events, flashes } = record(code);
    const { steps, stepSec } = seqFromEvents(events, flashes);
    if (!steps.length) { alert('Questo Play non ha note da mostrare sul manico 3D.'); return; }
    const fn = (code.match(/^\s*([a-zA-Z_]\w*)/) || [])[1];
    const label = (btn.textContent || '').replace(/[▶▲▼↑↓🔄]/g, '').trim();
    const title = [NAMES[fn] || 'Sequenza', label].filter(Boolean).join(' · ');
    const bpm = Math.round(Math.min(160, Math.max(40, 30 / stepSec)));
    try {
      localStorage.setItem('lab3d.seq', JSON.stringify({ title, bpm, steps }));
    } catch (e) { alert('Non riesco a passare la sequenza al manico 3D.'); return; }
    location.href = 'lab3d/?seq=1';
  }

  // aggiunge il pulsante accanto a ogni Play che suona note sul manico
  function decorate(rootEl) {
    (rootEl || document).querySelectorAll('button[onclick]').forEach(btn => {
      const code = btn.getAttribute('onclick');
      if (!/^\s*play\w*\(/.test(code) || SKIP.test(code.trim())) return;
      if (btn.nextElementSibling && btn.nextElementSibling.classList.contains('btn-3d')) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = (btn.className || 'play-btn') + ' btn-3d';
      b.textContent = '🎸 3D';
      b.title = 'Guarda queste note sul manico 3D';
      b.style.cssText = (btn.getAttribute('style') || '') + ';background:rgba(168,85,247,0.18)';
      b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); open3D(btn); });
      btn.insertAdjacentElement('afterend', b);
    });
  }

  function start() {
    decorate(document);
    let pending = false;
    new MutationObserver(() => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; decorate(document); });
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }

  return { seqFromEvents, fingerSequence, candidates };
});
