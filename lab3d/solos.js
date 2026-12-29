// Assoli per il manico 3D, scritti in una tab compatta. Ogni gettone è un sedicesimo:
//   (due note unite da «+» suonano insieme: e5+B5:3 = bicordo di 3 passi)
//   [T]<corda><tasto>[b<arrivo>][h|p|/|~][:durata]
//   corda: e B G D A E · T = tapping · b15 = bend fino al 15 · h/p = hammer-on/pull-off
//   verso la nota dopo · / = slide verso la nota dopo · ~ = vibrato · :6 = la nota dura 6 sedicesimi (le altre 1)
// Le battute sono separate da «|». La base (accordi) va avanti di una battuta ogni 16 sedicesimi.

const SM = { e: 0, B: 1, G: 2, D: 3, A: 4, E: 5 };

export function parseSolo(text) {
  const steps = [];
  text.split('|').forEach(bar => bar.trim().split(/\s+/).filter(Boolean).forEach(tok => {
    if (tok.includes('+')) {                 // bicordo: le note durano uguale
      const [body, len] = tok.split(':');
      const notes = body.split('+').map(t => {
        const q = /^([eBGDAE])(\d{1,2})$/.exec(t);
        if (!q) throw new Error('Bicordo non valido nella tab: ' + tok);
        return { string: SM[q[1]], fret: +q[2] };
      });
      steps.push({ notes });
      for (let k = 1; k < (+len || 1); k++) steps.push({ notes: notes.map(n => ({ ...n, sustain: true })) });
      return;
    }
    const m = /^(T?)([eBGDAE])(\d{1,2})(?:b(\d{1,2}))?([hp~/])?(?::(\d+))?$/.exec(tok);
    if (!m) throw new Error('Gettone non valido nella tab: ' + tok);
    const note = { string: SM[m[2]], fret: +m[3] };
    if (m[1]) note.tap = true;
    if (m[4]) { note.bendTo = +m[4]; note.tech = 'b'; }
    if (m[5]) note.tech = m[5];
    const len = m[6] ? +m[6] : 1;
    steps.push({ notes: [note] });
    // la nota tenuta: passi senza nuova plettrata, la corda resta (anche piegata, nel bend)
    for (let k = 1; k < len; k++) steps.push({ notes: [{ string: note.string, fret: note.fret, sustain: true, bendHeld: note.bendTo }] });
  }));
  return steps;
}

// Assolo ORIGINALE in stile neoclassico anni '80 (re minore armonica: Re Mi Fa Sol La Sib Do#),
// scritto per questo progetto: non riprende frasi di brani esistenti.
// Base: Rem – Sib – Do – La, due giri, 8 battute in 4/4.
export const SOLOS = [
  {
    id: 'solo:neo',
    title: 'Assolo neoclassico in Re minore (originale)',
    bpmMid: 100,
    subdiv: 2,                         // sedicesimi
    backing: ['Dm', 'Bb', 'C', 'A', 'Dm', 'Bb', 'C', 'A'],
    tab: [
      // Rem: bend tenuto, discesa in legato
      'B13b15:6 e13p e12p e10 B13p B11p B10 G12p G10 D12:2',
      // Sib: arpeggio in sweep su cinque corde e ritorno, poi nota lunga col vibrato
      'A13 D12 G10 B11 e10h e13p e10 B11 G10 D12 A13~:6',
      // Do: tapping sul si (Do Sol Mi), l'ultimo giro sale al Mi
      'TB13p B8p B5h B8 TB13p B8p B5h B8 TB13p B8p B5h B8 TB17p B8p B5h B8',
      // La: discesa in frigio dominante (con il Do#), chiusa sul La
      'e17p e15p e13p e12 B15p B14 B11p B10 G12p G10p G9 D12p D11 A12~:3',
      // Rem: arpeggio in sweep su sei corde, su e giù, poi Re col vibrato
      'A17 D15 G14 B15 e13 e17 e13 B15 G14 D15 A17 B15~:5',
      // Sib: pedale sul Sib (si 11), note alternate plettrate
      'B18 B11 B15 B11 B13 B11 B15 B11 B18 B11 B20 B11 B18 B11 B15 B11',
      // Do: salita a tre note per corda in legato e ridiscesa
      'D10h D12h D14 G10h G12h G14 B11h B13h B15 e12h e13h e15 e17p e15p e13p e12',
      // La: Do# acuto, pull-off al La, bend dal Re al Mi, La finale col vibrato
      'e21p:4 e17:4 B15b17:4 e17~:4',
    ].join(' | '),
  },
  {
    // ORIGINALE, scritto per il quadro: solo le cinque note della pentatonica di La minore
    // (La Do Re Mi Sol) più una «blue note» di passaggio (Mib, battuta 7). Anche le fondamentali
    // della base sono quelle cinque note: ogni accordo ha il suo pigmento della tavolozza di Zorn.
    id: 'solo:penta',
    title: 'Cinque note, quattro colori · La minore pentatonica (originale)',
    bpmMid: 84,
    subdiv: 2,
    mono: true,                        // una nota alla volta: la nuova ferma la precedente, anche su un'altra corda
    backing: ['Am', 'C', 'G', 'D', 'Am', 'C', 'Em', 'Am'],
    tab: [
      'G7b9:6 B5:2 G7p G5 D7~:6',
      'D5h D7 G5:2 G7b9:4 B5:2 B8~:6',
      'B8b10:4 B8:2 B5:2 G7:2 G5h G7 B5~:4',
      'G7:3 G5 D7:2 D5h D7 G5:2 G7~:6',
      'e5:2 e8p e5 B8b10:6 e5:2 B8p B5 G7:2',
      'e8h e10:3 e8:2 B10:2 B8:2 e8~:6',
      'B15h B16h B17:2 e15:2 e17~:4 e15p e12 B15:2 B13:2',
      'B15b17:5 e15 e17~:10',
    ].join(' | '),
  },
  {
    // ORIGINALE nel linguaggio del rock'n'roll anni '50 (shuffle, bicordi, blues in La di 12
    // battute): non riprende l'introduzione di nessun brano. 12 passi a battuta = terzine.
    id: 'solo:shuffle',
    title: "Shuffle rock'n'roll in La (originale)",
    bpmMid: 152,
    subdiv: 1.5,
    bar: 12,
    feel: 'shuffle',
    mono: true,
    backing: ['A', 'A', 'A', 'A', 'D', 'D', 'A', 'A', 'E', 'D', 'A', 'A'],
    tab: [
      'A7:2 D5 D7:3 G5/:2 G7 e5+B5:3',
      'e8p:2 e5 B8:2 B5 G7b9:3 B5:3',
      'e5+B5:2 B8 e5+B5:2 B8 e8p:2 e5 B8:3',
      'G7p:2 G5 D5h:2 D7 D7~:6',
      'B8+G7:3 B8+G7:2 B5 G7p:2 G5 D7:3',
      'G5/:2 G7 B5:2 B8/ B10~:6',
      'e5+B5:2 e5+B5 e8+B8:3 e5+B5:6',
      'e8b10:6 e5:2 B8 B5:3',
      'B8/:2 B10 e8:2 e10/ e12~:6',
      'e10:2 e8 B10:2 B8 G9:2 G7 B8:3',
      'e5+B5:3 G7:2 G5 B5:3 e5+B5:3',
      'G7:2 G5 D7:2 G5 e5+B5:6',
    ].join(' | '),
  },
];
