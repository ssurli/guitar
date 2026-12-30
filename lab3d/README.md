# Manico 3D (prototipo)

Vista verticale (9:16) degli esercizi di **Tecnica**: manico in prospettiva che scende da sinistra
verso destra e segue le note, nota corrente in giallo e prossime note scure, pallina con scia bianca,
tasto corrente evidenziato, corda suonata che si accende in arancio, tab scorrevole in alto con bend e vibrato.

- Apri `lab3d/` dallo stesso server dell'app (`python3 -m http.server`, poi http://localhost:8000/lab3d/).
- `?ex=legato:1` apre direttamente un esercizio (categoria:indice, come in `TECH_EXERCISES`). `?ex=sweep:2&key=4` apre uno sweep (forma di `SWEEP_SHAPES`, tonalità 0–11).
- Vista «Video» o «Seduto» e interruttore «Regia» nei controlli. Nel tapping un dito scende sulla nota T; le note in legato (h/p) sono verdi e il plettro resta fermo.
- `?seq=1` mostra la sequenza registrata da un Play qualsiasi dell'app (pulsante «🎸 3D» aggiunto da `js/play3d.js`, passata in `localStorage['lab3d.seq']`).
- Nessuna build: moduli ES nativi e una import map.
- `&cam={"pos":[17,24,12],"look":[-4,0,0],"off":[0.13,0.04]}` prova un'altra inquadratura (valori di `CAM` in `neck3d.js`).

## File

| File | Cosa fa |
|---|---|
| `index.html` | palco 9:16 e controlli |
| `main.js` | tempo, scheduler audio, collegamento fra vista 3D e tab |
| `neck3d.js` | scena three.js (tone mapping ACES, riflessi da environment map, ombre delle corde, regia della telecamera): manico elettrico generato in codice (tastiera scura con filetto, tasti jumbo, intarsi a pinna di squalo), cerchi (ombra sul tasto, indicatore sopra la corda), plettro, telecamera |
| `tabstrip.js` | tab scorrevole (canvas 2D) |
| `lucca-sky.js` | sfondo: tramonto su Lucca stilizzata (Mura, Duomo, Torre delle Ore, San Michele, Torre Guinigi) |
| `exercises.js` | legge `TECH_EXERCISES` e `techTabParse` da `../index.html` |
| `audio.js` | versione ridotta della corda Karplus-Strong dell'app |
| `vendor/three.min.js` | three.js r187 (MIT), unico file minificato con esbuild da `build/three.module.js` |

## Ponti provvisori

`exercises.js` estrae due blocchi di sorgente da `index.html`: se si rinominano
`const TECH_EXERCISES = {` o `function techTabParse(tab) {`, il prototipo smette di caricare gli esercizi.
Se il prototipo entra nell'app, quei due blocchi vanno spostati in un modulo in `js/` e `audio.js`
lascia il posto al motore audio dell'app.

## Suono
- Note da campioni di chitarra elettrica pulita in `samples/guitar-electric/` (16 file MP3, ~1,7 MB): pacchetto npm `tonejs-instrument-guitar-electric-mp3` 1.1.1, licenza MIT dichiarata, dal progetto tonejs-instruments. Se i campioni non si caricano si usa la sintesi Karplus-Strong.
- Ampli simulato in `audio.js` (Pulito / Crunch / Lead): taglio bassi e spinta sui medi prima della saturazione, due stadi valvolari asimmetrici, tone stack, cassa 4x12 simulata, raddoppio stereo ed eco sul Lead.
- Una voce per corda: una nota nuova sulla stessa corda ferma la precedente. I bend sono una sola nota che sale.
- Sfondi in `backgrounds.js`: Palco (predefinito), Studio scuro, Tramonto, Lucca.
- Corde a vuoto: mostrate poco oltre la nota tastata più alta vicina (`showAt`, calcolato in `markHow`), mai sul capotasto.
- A ogni rilascio aumentare il numero `?v=` nell'import map di `index.html`.

## Assoli con base e clip per i social

- `solos.js`: assoli scritti in una tab compatta (un gettone per sedicesimo, `TB13p` = tapping sul si
  al 13 con pull-off, `B13b15:6` = bend tenuto 6 sedicesimi, `~` vibrato). Il primo è un assolo
  **originale** in stile neoclassico (Re minore armonica) su Rem–Sib–Do–La: non trascrive brani esistenti.
- La base (batteria, basso, accordi in quinta) è sintetizzata in `audio.js` (`backingStep`), fuori
  dall'ampli; prima dell'assolo c'è una battuta di conteggio, alla fine un accordo di Re.
- **⏺ Clip**: il palco passa a 9:16, ogni fotogramma (manico, tab, scritte) si ricompone su una tela
  1080×1920 e `MediaRecorder` lo registra con l'audio; a fine brano il file si scarica da solo.
  Chrome dà MP4 dove sa farlo, altrimenti WebM (da convertire per Instagram).

## Importa tab

**📋 Importa tab** apre una finestra in cui incollare una tab ASCII. La lettura sta in `asciitab.js` e i suoi test in `test/asciitab.test.js`.

**Cosa legge**
- I righi: 6 righe e B G D A E.
- Le stanghette e i tasti a due cifre (`17p13`).
- I simboli `h p / \ b ^ ~ t x`.
- Le ripetizioni scritte come «repeat 4x».

**Il ritmo**
- La tab ASCII non lo scrive, quindi la spaziatura fa da indicazione.
- Lo spazio più frequente fra due note vale un passo, fino a un massimo di 4 passi.
- Passo (ottavi o sedicesimi) e BPM si scelgono nella finestra.

**Dove resta il testo**
- Il testo incollato resta solo nel `localStorage` del browser.
- Non includere nel repository tab di brani protetti: gli esempi e i test usano frasi originali.

## Quadro a olio (Guitarzorn)

**🎨 Quadro** (o `?quadro=1`) dipinge quello che il manico suona: manico sopra e tela sotto, affiancati su PC. **⏺ Clip** registra tutti e due nello stesso video.

- `paint.js` trasforma i passi dell'esercizio in pennellate. Usa la stessa posizione di manico, tab e audio, quindi non c'è un secondo orologio.
- Il colore dipende dal grado: la tonica è sempre ocra. Si ricava dal primo accordo della base, altrimenti è La; si cambia dal menu «Tonica = ocra».
- Cerchio sul manico, nota corrente nella tab, etichetta sul pennello e legenda hanno la tinta della pennellata.
- Composizione: lo spazio è il tempo. Il pennello va sempre in avanti, da sinistra a destra, e la distanza fra due segni è la distanza fra due note; l'altezza segue l'altezza della nota. La tela è lunga quanto il brano (`layoutFor`) e scorre sotto la finestra; alla fine si vede il quadro intero, a fasce che si leggono come righe. Fondo grigio caldo fatto con i quattro pigmenti; note tenute larghe e passaggi veloci piccoli.
- Una plettrata = una pennellata: le note legate (slide `/`, hammer-on, pull-off) non hanno un tocco proprio. Il pennello resta sulla tela, va in diagonale all'altezza nuova e cambia colore: sfumato nello slide, netto nel legato (`gestureOf`). Anche il bend è un gesto così: altezza e colore salgono con la corda verso la nota d'arrivo. Nello slide anche il suono scivola (`glide`, `slideSteps`).
- Sincronia: all'attacco il segno c'è già (`HIT`) e la pennellata si chiude con la nota; manico, tab e quadro seguono il suono all'uscita (`outLatency`); con `mono` negli assoli una nota nuova ferma quella prima.
- Un attacco = un segno, sempre e in ordine: la base non si dipinge. Bicordo: un tocco solo con due colori, l'acuto sulla metà alta del pennello. Nota fuori dalla pentatonica: un tocco solo con i due pigmenti vicini, senza mescolarli.
- Assolo `solo:penta` (originale, La minore pentatonica): anche le fondamentali della base sono le cinque note della scala.
- `vendor/guitarzorn/` contiene `riff-paint-oil.js` (con una modifica, segnata in testa al file: colore del fondo e larghezza della tela si possono scegliere, una pennellata viva si può guidare e ricaricare) e `codifica.js` (senza modifiche), copiati da ssurli/guitarzorn (`web-oil/`, commit 50ec7ff). Restano sotto **EUPL-1.2** (vedi `LICENSE` nella cartella), non sotto la MIT del resto del repository. La copia evita che una modifica in Guitarzorn cambi questa pagina.
- Test della parte pura: `node test/paint.test.js`.
