// Manico 3D in prospettiva: tutto generato in codice (nessun modello esterno).
// Coordinate: il manico corre lungo +x (capotasto in x=0), le corde lungo z
// (corda 0 = mi cantino sul lato lontano, così l'ordine a schermo è quello della tab),
// y verso l'alto.
import * as THREE from 'three';
import { BACKGROUNDS } from './backgrounds.js';
export { BACKGROUNDS };

export const STRING_COLORS = ['#c084fc', '#22d3ee', '#4ade80', '#facc15', '#fb923c', '#f472b6'];
const SCALE = 60;               // lunghezza della corda (unità arbitrarie)
const FRETS = 22;
const W_NUT = 4.0, W_END = 5.3;
const STRING_Y = 0.42;          // altezza delle corde sopra la tastiera
const HOT = new THREE.Color('#ff7a1a');   // colore della corda appena suonata

export const fretX = n => SCALE * (1 - Math.pow(2, -n / 12));
const X_END = fretX(FRETS) + 1.6;
const widthAt = x => W_NUT + (W_END - W_NUT) * Math.max(0, x) / X_END;
// dove si appoggia il dito: poco prima del tasto metallico
export const noteX = f => f === 0 ? -0.9 : fretX(f) - (fretX(f) - fretX(f - 1)) * 0.38;
// x di una nota sul manico. Le corde a vuoto non si disegnano sul capotasto (lì la mano non
// va): si mostrano sulla corda poco oltre la nota più alta lì vicino, verso i pickup (showAt).
const NX = nn => noteX(nn.fret === 0 && nn.showAt != null ? nn.showAt : nn.fret);
export function stringZ(s, x) {
  const spread = widthAt(x) - 0.75;
  return -spread / 2 + s * spread / 5;
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// palissandro: venature lunghe e irregolari, bruno scuro con riflessi rossicci, pori in fila
function woodTexture() {
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const draw = (g, w, h, bump) => {
    g.fillStyle = bump ? '#808080' : '#22130f'; g.fillRect(0, 0, w, h);
    seed = 3;
    for (let i = 0; i < 420; i++) {
      const y = rnd() * h, a = 0.06 + rnd() * 0.16, dark = rnd() > 0.45;
      g.strokeStyle = bump ? (dark ? `rgba(40,40,40,${a})` : `rgba(200,200,200,${a * 0.6})`)
        : dark ? `rgba(6,3,2,${a})` : `rgba(${110 + rnd() * 40 | 0},${55 + rnd() * 25 | 0},${35 + rnd() * 15 | 0},${a})`;
      g.lineWidth = 0.6 + rnd() * 3.2;
      g.beginPath(); g.moveTo(0, y);
      const ph = rnd() * 6, amp = 2 + rnd() * 5;
      for (let x = 0; x <= w; x += 48) g.lineTo(x, y + Math.sin(x / (260 + i % 7 * 40) + ph) * amp);
      g.stroke();
    }
    // pori: trattini scuri allineati alla venatura
    for (let i = 0; i < 5200; i++) {
      const x = rnd() * w, y = rnd() * h, l = 3 + rnd() * 9;
      g.fillStyle = bump ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.5)';
      g.fillRect(x, y, l, 0.9 + rnd() * 0.8);
    }
  };
  const t = canvasTex(4096, 512, (g, w, h) => draw(g, w, h, false));
  t.wrapS = THREE.RepeatWrapping;
  const bump = canvasTex(4096, 512, (g, w, h) => draw(g, w, h, true));
  bump.colorSpace = THREE.NoColorSpace; bump.wrapS = THREE.RepeatWrapping;
  return { map: t, bump };
}

// acero: chiaro, venatura fitta e un leggero marezzato (flame) sotto la vernice
function mapleTexture() {
  const t = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#e3bf88'; g.fillRect(0, 0, w, h);
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 320; i++) {
      const y = rnd() * h;
      g.strokeStyle = rnd() > 0.5 ? `rgba(160,110,55,${0.05 + rnd() * 0.12})` : `rgba(255,236,200,${0.05 + rnd() * 0.1})`;
      g.lineWidth = 0.5 + rnd() * 2;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 180 + i) * 2);
      g.stroke();
    }
    for (let x = -h; x < w; x += 9 + rnd() * 14) {            // bande del marezzato
      g.strokeStyle = `rgba(150,95,40,${0.04 + rnd() * 0.07})`;
      g.lineWidth = 3 + rnd() * 6;
      g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 40, h * 0.3, x - 30, h * 0.7, x + 20, h); g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function woundTexture() {
  const t = canvasTex(8, 64, (g, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = Math.round(128 + 127 * Math.cos(y / h * Math.PI * 2));
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, w, 1);
    }
  });
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const numTexCache = new Map();
function numberTexture(text, { ring = false, fg = '#111', bg = '#fff', ringColor = '#f97316' } = {}) {
  const key = text + ring + fg + bg + ringColor;
  if (numTexCache.has(key)) return numTexCache.get(key);
  const t = canvasTex(256, 256, (g, w, h) => {
    if (ring) {
      g.fillStyle = ringColor; g.beginPath(); g.arc(w / 2, h / 2, 124, 0, Math.PI * 2); g.fill();
      g.fillStyle = bg; g.beginPath(); g.arc(w / 2, h / 2, 104, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = fg;
    g.font = `bold ${text.length > 2 ? 92 : text.length > 1 ? 118 : 140}px "Space Mono", ui-monospace, monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 8);
  });
  numTexCache.set(key, t);
  return t;
}

// inquadratura: posizione e punto osservato relativi al punto seguito sul manico
const CAM = { pos: [17, 24, 12], look: [-4, 0, 0], up: [0, 1, 0], off: [0.13, 0.04] };
// viste: «Video» (diagonale ripida, come i video social) e «Seduto» (manico più disteso
// e appena inclinato, come guardarlo dalla posizione di chi suona; l'ordine delle corde resta quello della tab)
export const VIEWS = {
  // wide: la stessa vista su uno schermo orizzontale (PC), con il manico che riempie la larghezza
  video: { label: 'Video', pos: [17, 24, 12], look: [-4, 0, 0], up: [0, 1, 0], off: [0.13, 0.04],
    wide: { pos: [12, 17, 15], look: [0, 0, 0], up: [0, 1, 0], off: [0.05, 0.06] } },
  seduto: { label: 'Seduto', pos: [22, 18, 15], look: [-5, 0, 0], up: [0.2, 1, 0], off: [0.12, 0.05],
    wide: { pos: [9, 15, 15], look: [2, 0, 0], up: [0.1, 1, 0], off: [0, 0.06] } },
};
const CAM_FROM_URL = !!new URLSearchParams(location.search).get('cam');
try { Object.assign(CAM, JSON.parse(new URLSearchParams(location.search).get('cam') || '{}')); } catch (e) { /* default */ }

export class Neck3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.environment = this.buildEnv(BACKGROUNDS.palco.env);
    // lo sfondo è largo il doppio della vista: scorre con la telecamera (parallasse)
    this.scene.fog = new THREE.Fog(0x0f0c12, 34, 80);
    this.bgName = null;
    this.camera = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 200);
    this.camX = 6; this.lookX = 10;
    this.zoom = 1;                  // <1 più vicino, >1 più lontano
    this.regia = true;              // telecamera «da regia»: segue, gira e si allontana nei salti
    this.lookV = 0;                 // velocità del punto osservato (per la regia)
    this.time = 0;
    this.stringGlow = [0, 0, 0, 0, 0, 0];
    this.baseGlow = STRING_COLORS.map(c => new THREE.Color(c));
    this.buildLights();
    this.buildNeck();
    this.buildFretNumbers();
    this.buildMarkers();
    this.buildLift();
    this.buildBall();
    this.buildHands();
    this.setBackground('palco');
  }

  // riflessi per metalli e legno: una piccola «stanza» al tramonto (cielo caldo, due finestre di luce)
  buildEnv(cols) {
    const env = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({
      side: THREE.BackSide, map: canvasTex(16, 256, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, cols[0]); gr.addColorStop(0.45, cols[1]); gr.addColorStop(0.55, cols[2]); gr.addColorStop(1, cols[3]);
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }) }));
    env.add(sky);
    const panel = (c, x, y, z, w, h) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
    };
    panel(0xffe0b0, 20, 30, 25, 18, 10);       // luce principale (come il sole della scena)
    panel(0x9fb8ff, -25, 18, -20, 14, 8);      // controluce freddo
    panel(0xffffff, 0, 45, 0, 20, 20);         // luce dall'alto
    const pm = new THREE.PMREMGenerator(this.renderer);
    const tex = pm.fromScene(env, 0.02).texture;
    pm.dispose();
    return tex;
  }

  // sfondo: disegno, nebbia, riflessi e luce ambiente cambiano insieme
  setBackground(name) {
    const bgd = BACKGROUNDS[name] || BACKGROUNDS.palco;
    if (this.bgName === name) return;
    this.bgName = name;
    if (this.sky) this.sky.dispose();
    this.sky = canvasTex(1536, 1536, bgd.draw);
    this.sky.repeat.set(0.5, 1);
    this.scene.background = this.sky;
    this.scene.fog.color.setHex(bgd.fog);
    if (this.scene.environment) this.scene.environment.dispose();
    this.scene.environment = this.buildEnv(bgd.env);
    this.hemi.color.setHex(bgd.hemi[0]); this.hemi.groundColor.setHex(bgd.hemi[1]);
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xffd8b0, 0x2a1830, 0.7);
    this.scene.add(this.hemi);
    // sole: fa cadere l'ombra delle corde e dei tasti sulla tastiera; segue la telecamera
    const sun = new THREE.DirectionalLight(0xffc48a, 2.4);
    sun.position.set(20, 30, 25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 2.5;
    const sc = sun.shadow.camera;
    sc.left = -14; sc.right = 14; sc.top = 10; sc.bottom = -10; sc.near = 5; sc.far = 80;
    this.scene.add(sun, sun.target);
    this.sun = sun;
    // luce di taglio dal lato dei cantini: stacca il bordo del manico dallo sfondo
    const rim = new THREE.DirectionalLight(0xb0c4ff, 0.9);
    rim.position.set(-10, 8, -30);
    this.scene.add(rim);
  }

  buildNeck() {
    const g = new THREE.Group();
    // tastiera: un parallelepipedo che si allarga verso il corpo
    const boardGeo = new THREE.BoxGeometry(X_END + 1, 0.3, 1, 60, 1, 1);
    boardGeo.translate((X_END + 1) / 2 - 1, -0.15, 0);
    const p = boardGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * widthAt(p.getX(i)));
    boardGeo.computeVertexNormals();
    const wood = woodTexture();
    const board = new THREE.Mesh(boardGeo, new THREE.MeshStandardMaterial({
      map: wood.map, bumpMap: wood.bump, bumpScale: 0.8, roughness: 0.68, envMapIntensity: 0.45 }));
    board.receiveShadow = true;
    g.add(board);
    // retro del manico, più chiaro (acero)
    const backGeo = boardGeo.clone();
    backGeo.scale(1, 2.6, 1.02);
    backGeo.translate(0, -0.55, 0);
    // acero verniciato lucido: riflette il tramonto
    const mapleTex = mapleTexture();
    this.mapleTex = mapleTex;
    const backTex = mapleTex.clone(); backTex.repeat.set(4, 1); backTex.needsUpdate = true;
    g.add(new THREE.Mesh(backGeo, new THREE.MeshPhysicalMaterial({ map: backTex, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.12 })));
    // segnatasti laterali sul bordo dei bassi (quelli che si guardano suonando)
    const sideDot = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.35 });
    [3, 5, 7, 9, 12, 15, 17, 19, 21].forEach(nf => {
      const xm = (fretX(nf - 1) + fretX(nf)) / 2;
      (nf === 12 ? [-0.35, 0.35] : [0]).forEach(dx => {
        const d = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12), sideDot);
        d.rotation.x = Math.PI / 2;
        d.position.set(xm + dx, -0.15, widthAt(xm) / 2 + 0.15);
        g.add(d);
      });
    });
    // capotasto
    const nut = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.5, W_NUT + 0.1),
      new THREE.MeshStandardMaterial({ color: 0xede3cf, roughness: 0.4 }));
    nut.position.set(-0.18, 0.1, 0);
    g.add(nut);
    // tasti metallici
    const fretMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 1, roughness: 0.2 });
    for (let n = 1; n <= FRETS; n++) {
      const x = fretX(n), w = widthAt(x);
      const fret = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, w, 16), fretMat);
      fret.castShadow = true;
      fret.rotation.x = Math.PI / 2;
      fret.position.set(x, 0.03, 0);
      g.add(fret);
    }
    // intarsi a pinna di squalo (stile superstrat anni '80): base sul lato dei bassi,
    // lato dritto verso il corpo, profilo curvo che scende verso il capotasto
    const pearl = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.3, metalness: 0.15, emissive: 0x15130f });
    [3, 5, 7, 9, 12, 15, 17, 19, 21].forEach(n => {
      const x0 = fretX(n - 1), x1 = fretX(n), cell = x1 - x0;
      const xa = x0 + cell * (n === 12 ? 0.1 : 0.16), xb = x1 - cell * 0.12;
      const zb = widthAt(xb) / 2 - 0.22, zt = -widthAt(xb) / 2 + 0.55;
      const sh = new THREE.Shape();             // coordinate (x, -z) del piano
      sh.moveTo(xa, -widthAt(xa) / 2 + 0.22);   // punta sul bordo dei bassi, verso il capotasto
      sh.lineTo(xb, -zb);                       // base lungo il bordo dei bassi
      sh.lineTo(xb, -zt);                       // lato dritto verso il corpo, fino ai cantini
      sh.quadraticCurveTo(xa + (xb - xa) * 0.8, -zb * 0.55, xa, -widthAt(xa) / 2 + 0.22);   // profilo concavo, come una pinna
      const fin = new THREE.Mesh(new THREE.ShapeGeometry(sh, 12), pearl);
      fin.rotation.x = -Math.PI / 2;            // il piano xy diventa xz (y del piano = -z)
      fin.position.y = 0.006;
      g.add(fin);
    });
    // filetto bianco sui bordi della tastiera
    const bindMat = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.4 });
    [-1, 1].forEach(side => {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const x = -0.1 + (X_END - 0.1) * i / 40;
        pts.push(new THREE.Vector3(x, -0.02, side * (widthAt(x) / 2 + 0.04)));
      }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.1, 6, false);
      g.add(new THREE.Mesh(tube, bindMat));
    });
    // corde: un cilindro per corda, dal capotasto alla fine del manico
    this.strings = [];
    const thick = [0.035, 0.045, 0.06, 0.075, 0.09, 0.105];
    for (let s = 0; s < 6; s++) {
      const a = new THREE.Vector3(-0.2, STRING_Y, stringZ(s, -0.2));
      const b = new THREE.Vector3(SCALE + 0.4, STRING_Y, stringZ(s, SCALE + 0.4));   // fino al ponte
      const len = a.distanceTo(b);
      // molti segmenti in lunghezza: servono per piegare la corda durante i bend
      const geo = new THREE.CylinderGeometry(thick[s], thick[s], len, 8, 160);
      geo.rotateZ(Math.PI / 2);
      geo.userData.base = geo.attributes.position.array.slice();
      const mat = new THREE.MeshStandardMaterial({
        color: s >= 3 ? 0xc9c2b4 : 0xe8e8ee, metalness: 1, roughness: s >= 3 ? 0.42 : 0.22,
        emissive: new THREE.Color(STRING_COLORS[s]), emissiveIntensity: 0.03,   // acciaio: il colore si accende quando suona
      });
      if (s >= 3) {                               // corde rivestite (Re, La, Mi): spirale di filo
        const wound = woundTexture();
        mat.bumpMap = wound; mat.bumpScale = 0.6;
        wound.repeat.set(1, len / 0.09);
      }
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      g.add(m);
      this.strings.push(m);
    }
    this.buildHeadstock(g);
    this.buildBody(g);
    this.scene.add(g);
  }

  // corpo superstrat: rosso metallizzato lucido, un humbucker al ponte, ponte cromato, manopola del volume.
  // Si vede quando si suona sui tasti alti e dà la misura della chitarra intera.
  buildBody(g) {
    const TOP = -0.95, DEPTH = 2.9;      // spessore ~45 mm con la smussatura
    const sh = new THREE.Shape();                 // piano (x, y) con y = -z: y > 0 è il lato dei cantini
    // misure reali in scala (60 unità = 648 mm, 25,5"): corpo lungo ~41 cm e largo ~32 cm,
    // manico che entra nel corpo al 16° tasto; corno dei bassi fino al 13° circa, cantini al 15°
    sh.moveTo(37.4, 2.9);
    sh.bezierCurveTo(37.2, 5.6, 36.2, 7.4, 35.2, 8.6);      // spalla mancante dei cantini
    sh.bezierCurveTo(34.4, 9.6, 34.8, 10.8, 36.4, 11.2);    // punta del corno dei cantini
    sh.bezierCurveTo(39.5, 12.2, 43, 12.8, 46.5, 12.0);     // fianco superiore
    sh.bezierCurveTo(49.5, 11.3, 51.5, 11.4, 54, 12.8);     // vita
    sh.bezierCurveTo(57, 14.6, 62, 15.6, 66, 14.2);         // fianco inferiore
    sh.bezierCurveTo(68.6, 12.8, 69.7, 6, 69.7, 0);         // coda
    sh.bezierCurveTo(69.7, -6, 68.6, -12.8, 66, -14.4);
    sh.bezierCurveTo(62, -15.8, 57, -14.8, 54, -13.2);
    sh.bezierCurveTo(51.5, -11.9, 49.5, -11.8, 46.5, -12.6); // vita dal lato dei bassi
    sh.bezierCurveTo(42, -13.6, 35, -13.4, 32.2, -12.0);    // fianco superiore verso il corno
    sh.bezierCurveTo(30.6, -11.2, 30.8, -9.4, 32.4, -8.6);  // punta del corno dei bassi
    sh.bezierCurveTo(35, -7.2, 37.3, -5.8, 37.4, -2.9);     // spalla dei bassi
    sh.lineTo(37.4, 2.9);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.65, bevelSize: 0.65, bevelSegments: 5, curveSegments: 40 });
    geo.rotateX(-Math.PI / 2);                    // (x, y, z) -> (x, z, -y): piano xy -> xz, estrusione verso l'alto
    geo.translate(0, TOP - DEPTH - 0.65, 0);
    const paint = new THREE.MeshPhysicalMaterial({ color: 0xa0101c, metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 });
    const body = new THREE.Mesh(geo, paint);
    body.receiveShadow = true;
    g.add(body);
    const top = TOP + 0.02;
    const black = new THREE.MeshStandardMaterial({ color: 0x0c0b0d, roughness: 0.45 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe8e8ee, metalness: 1, roughness: 0.15 });
    // humbucker al ponte: cornice, due bobine, poli
    const ring = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 8.2), black);
    ring.position.set(55.5, top + 0.15, 0); g.add(ring);
    [-0.7, 0.7].forEach(dx => {
      const coil = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.5, 7), new THREE.MeshStandardMaterial({ color: 0x18161a, roughness: 0.35 }));
      coil.position.set(55.5 + dx, top + 0.42, 0); coil.castShadow = true; g.add(coil);
      for (let k = 0; k < 6; k++) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 10), chrome);
        pole.position.set(55.5 + dx, top + 0.7, stringZ(k, 55.5)); g.add(pole);
      }
    });
    // ponte: piastra e sellette, le corde finiscono qui
    const plate = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 8.4), chrome);
    plate.position.set(SCALE + 1.6, top + 0.18, 0); plate.receiveShadow = true; g.add(plate);
    for (let k = 0; k < 6; k++) {
      const sad = new THREE.Mesh(new THREE.BoxGeometry(1.3, STRING_Y - top - 0.3, 0.62), chrome);
      sad.position.set(SCALE + 0.2, (STRING_Y + top) / 2 - 0.05, stringZ(k, SCALE)); sad.castShadow = true; g.add(sad);
    }
    // manopola del volume, sul lato dei cantini
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.9, 24), black);
    knob.position.set(64.5, top + 0.45, -9.5); knob.castShadow = true; g.add(knob);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 20), chrome);
    cap.position.set(64.5, top + 0.92, -9.5); g.add(cap);
  }

  // paletta 6 in linea (stile superstrat): acero, meccaniche sul lato dei bassi,
  // corde che proseguono dal capotasto ai piroli; scritta surlis71
  buildHeadstock(g) {
    const TOP = -0.12, THICK = 0.55;
    // contorno nel piano (x, -z): x < 0 è oltre il capotasto; -z > 0 è il lato dei cantini
    const sh = new THREE.Shape();
    const zT = W_NUT / 2, zB = -W_NUT / 2;      // lato cantini (+) e lato bassi (-) nel piano
    sh.moveTo(0.2, zT);
    sh.bezierCurveTo(-1.5, zT, -2.5, zT + 1.4, -5.5, zT + 1.5);     // spalla sul lato dei cantini
    sh.bezierCurveTo(-10, zT + 1.6, -14.5, zT + 1.2, -17, zT + 0.2);
    sh.bezierCurveTo(-19.2, zT - 0.6, -19.4, zB - 0.4, -17.6, zB - 1.4); // punta arrotondata
    sh.bezierCurveTo(-16.6, zB - 1.9, -15.6, zB - 1.6, -14.8, zB - 1.1); // uncino
    sh.bezierCurveTo(-11, zB - 0.6, -7, zB - 0.5, -4.5, zB - 0.9);
    sh.bezierCurveTo(-2.5, zB - 1.2, -1.2, zB, 0.2, zB);
    sh.lineTo(0.2, zT);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: THICK, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: 24 });
    geo.rotateX(Math.PI / 2);                   // piano xy -> xz, estrusione verso il basso
    geo.translate(0, TOP, 0);
    const headTex = this.mapleTex.clone(); headTex.repeat.set(1 / 20, 1 / 20); headTex.needsUpdate = true;
    const maple = new THREE.MeshPhysicalMaterial({ map: headTex, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.12 });
    g.add(new THREE.Mesh(geo, maple));

    // scritta sulla paletta
    const label = canvasTex(1024, 256, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#1b1410';
      c.font = 'italic 800 150px Inter, system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('surlis71', w / 2, h / 2 + 8);
    });
    const lp = new THREE.Mesh(new THREE.PlaneGeometry(8, 2),
      new THREE.MeshBasicMaterial({ map: label, transparent: true, depthWrite: false }));
    lp.rotation.set(-Math.PI / 2, 0, Math.PI);   // girata: si legge guardando verso il capotasto
    lp.position.set(-11, TOP + 0.09, -0.2);
    g.add(lp);

    // meccaniche: piroli sul piano, chiavette che sporgono dal lato dei bassi
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe6e6ec, metalness: 0.95, roughness: 0.18 });
    const postGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.7, 14);
    const bushGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.12, 20);
    const keyGeo = new THREE.BoxGeometry(0.9, 0.18, 0.75);
    const stemGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8);
    this.posts = [];
    for (let s = 5; s >= 0; s--) {
      const k = 5 - s;                          // 0 = MI grave, il più vicino al capotasto
      const px = -3.6 - k * 2.25;
      const pz = W_NUT / 2 - 0.15 + k * 0.08;    // in linea, lato dei bassi
      const bush = new THREE.Mesh(bushGeo, chrome); bush.position.set(px, TOP + 0.08, pz); g.add(bush);
      const post = new THREE.Mesh(postGeo, chrome); post.position.set(px, TOP + 0.45, pz); g.add(post);
      const stem = new THREE.Mesh(stemGeo, chrome); stem.rotation.x = Math.PI / 2;
      stem.position.set(px, TOP - THICK / 2, pz + 1.3); g.add(stem);
      const key = new THREE.Mesh(keyGeo, chrome); key.position.set(px, TOP - THICK / 2, pz + 2.1); g.add(key);
      this.posts[s] = new THREE.Vector3(px, TOP + 0.62, pz);
    }

    // corde sulla paletta: dal capotasto al pirolo (in leggera discesa)
    const thick = [0.035, 0.045, 0.06, 0.075, 0.09, 0.105];
    const steel = new THREE.MeshStandardMaterial({ color: 0xe4e4ea, metalness: 0.9, roughness: 0.25 });
    for (let s = 0; s < 6; s++) {
      const a = new THREE.Vector3(-0.2, STRING_Y, stringZ(s, -0.2));
      const b = this.posts[s].clone().setX(this.posts[s].x + 0.18);
      const len = a.distanceTo(b);
      const geo2 = new THREE.CylinderGeometry(thick[s], thick[s], len, 8);
      geo2.translate(0, len / 2, 0);
      const m = new THREE.Mesh(geo2, steel);
      m.position.copy(a);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      g.add(m);
    }
    // ferma-corde (string tree) per mi e si
    const tree = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 10), chrome);
    tree.position.set(-7.5, TOP + 0.25, stringZ(0.5, -0.2) - 0.1);
    g.add(tree);
  }

  buildFretNumbers() {
    this.fretNums = [];
    for (let n = 0; n <= FRETS; n++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: numberTexture(String(n), { fg: '#ffffff' }), transparent: true, depthWrite: false, opacity: 0.6,
      }));
      const x = noteX(n);
      sp.position.set(x, 2.2, stringZ(0, x) - 2.2);
      sp.scale.setScalar(1.5);
      this.scene.add(sp);
      this.fretNums.push(sp);
    }
  }

  buildMarkers() {
    // pool di cerchi per le note in arrivo; ognuno porta il numero del tasto
    this.markers = [];
    const geo = new THREE.CircleGeometry(0.66, 40);
    for (let i = 0; i < 24; i++) {
      // il cerchio sta appoggiato sulla tastiera, come un segnatasto: le corde gli passano sopra
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const m = new THREE.Mesh(geo, mat);
      m.rotation.order = 'YXZ';
      m.visible = false;
      m.renderOrder = 5;
      this.scene.add(m);
      this.markers.push(m);
    }
  }

  buildLift() {
    // indicatore della nota che suona: sta sopra la corda (e la segue nel bend);
    // sul tasto sotto resta il cerchio piatto come un'ombra
    this.lift = [];
    const geo = new THREE.CircleGeometry(0.66, 40);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false }));
      m.rotation.order = 'YXZ';
      m.visible = false;
      m.renderOrder = 6.5;
      this.scene.add(m);
      this.lift.push(m);
    }
  }

  buildBall() {
    // plettro (forma classica a goccia) al posto della pallina: la punta tocca la nota
    const pk = new THREE.Shape();
    pk.moveTo(0, 0);                                   // punta
    pk.bezierCurveTo(-0.18, 0.12, -0.62, 0.62, -0.6, 1.02);
    pk.bezierCurveTo(-0.58, 1.32, -0.25, 1.42, 0, 1.42);
    pk.bezierCurveTo(0.25, 1.42, 0.58, 1.32, 0.6, 1.02);
    pk.bezierCurveTo(0.62, 0.62, 0.18, 0.12, 0, 0);
    const pkGeo = new THREE.ExtrudeGeometry(pk, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 20 });
    pkGeo.translate(0, 0, -0.03);
    this.ball = new THREE.Group();                    // si muove come la pallina di prima
    const pick = new THREE.Mesh(pkGeo, new THREE.MeshStandardMaterial({
      color: 0xff8a1f, emissive: 0xff7a1a, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.05,
      depthTest: false, transparent: true }));
    pick.renderOrder = 7;
    pick.scale.setScalar(0.62);
    this.pick = pick;
    this.ball.add(pick);
    this.scene.add(this.ball);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadow);
    // scia bianca: sfere sempre più piccole lungo l'arco appena percorso
    this.trail = [];
    const tg = new THREE.SphereGeometry(1, 16, 8);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, depthTest: false }));
      m.renderOrder = 6;
      this.scene.add(m);
      this.trail.push(m);
    }
  }

  // tapping e legato: un dito della mano destra (scende sulla nota T e la «strappa» nel pull-off)
  // e un arco sopra la corda fra le due note legate
  buildHands() {
    // indice della mano destra: si vede solo la falangetta con l'unghia (il resto distraeva).
    // Arriva dal lato del corpo (inclinato verso il ponte), la punta è l'origine del gruppo.
    const skin = new THREE.MeshStandardMaterial({ color: 0xe2a885, roughness: 0.6, transparent: true, depthTest: false });
    const finger = new THREE.Group();
    const seg = (r, len) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), skin);
    const tipJ = new THREE.Group();                                   // falangetta
    const d = seg(0.27, 0.5); d.position.y = 0.52; tipJ.add(d);
    const nail = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 10), new THREE.MeshStandardMaterial({
      color: 0xf3d3c4, roughness: 0.25, transparent: true, depthTest: false }));
    nail.scale.set(0.9, 1.5, 0.35); nail.position.set(0, 0.55, -0.2); tipJ.add(nail);
    const midJ = new THREE.Group(); midJ.position.y = 1.0; midJ.rotation.z = 0.28;   // nocca: leggera curva
    const m = seg(0.3, 0.7); m.position.y = 0.55; midJ.add(m);
    const proxJ = new THREE.Group(); proxJ.position.y = 1.1; proxJ.rotation.z = 0.32;
    const pr = seg(0.33, 1.0); pr.position.y = 0.7; proxJ.add(pr);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin);       // dorso della mano
    hand.scale.set(1.2, 0.7, 0.9); hand.position.set(0.5, 1.75, 0.1); proxJ.add(hand);
    void midJ; void proxJ;                            // solo la falangetta (richiesta dell'utente)
    finger.add(tipJ);
    finger.traverse(c => { if (c.isMesh) c.renderOrder = 8; });
    finger.rotation.set(0, 0, -0.45);                 // inclinato verso il ponte: la mano viene dal corpo
    finger.scale.setScalar(1.3);
    finger.visible = false;
    this.finger = finger;
    this.scene.add(finger);
    this.slur = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
      color: 0xa3e635, transparent: true, depthTest: false, depthWrite: false }));
    this.slur.renderOrder = 6;
    this.slur.visible = false;
    this.scene.add(this.slur);
    this.slurKey = '';
  }

  // sposta la corda s di 'amount' unità di lato, con il punto più lontano in xFinger
  bendString(s, xFinger, amount, dirOverride) {
    const st = this.strings[s];
    if (!st) return;
    const key = xFinger.toFixed(2) + ':' + amount.toFixed(3) + ':' + (dirOverride || 0);
    if (st.userData.bendKey === key) return;
    st.userData.bendKey = key;
    const pos = st.geometry.attributes.position;
    const base = st.geometry.userData.base;
    const dir = dirOverride || (s <= 3 ? 1 : -1);    // +z = lato dei bassi
    const xBridge = SCALE;
    for (let k = 0; k < pos.count; k++) {
      const lx = base[k * 3], wx = st.position.x + lx;
      let d = 0;
      if (amount > 0) d = wx < xFinger ? Math.max(0, wx / xFinger) : Math.max(0, (xBridge - wx) / (xBridge - xFinger));
      pos.array[k * 3 + 2] = base[k * 3 + 2] + dir * amount * d;
    }
    pos.needsUpdate = true;
  }

  resize(w, h) {
    this.w = w; this.h = h;
    this.applyView();
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // sposta l'inquadratura: il manico sale a sinistra e lascia libero il basso a destra,
    // dove si vede la città
    this.camera.setViewOffset(w, h, w * CAM.off[0], h * CAM.off[1], w, h);
    this.camera.updateProjectionMatrix();
  }

  setView(name) {
    this.view = name;
    if (this.w) this.resize(this.w, this.h);
  }

  applyView() {
    if (CAM_FROM_URL) return;
    const base = VIEWS[this.view] || VIEWS.video;
    const v = this.w > this.h * 1.1 && base.wide ? base.wide : base;
    CAM.pos = v.pos; CAM.look = v.look; CAM.up = v.up; CAM.off = v.off;
  }

  pluckString(s) { this.stringGlow[s] = 1; }

  // steps: [{notes:[{string,fret}]}]; pos: posizione corrente in passi (frazionaria)
  update(steps, pos, dt) {
    const n = steps.length;
    const i = Math.max(0, Math.min(n - 1, Math.floor(pos)));
    const u = Math.max(0, Math.min(1, pos - Math.floor(pos)));
    const cur = steps[i] ? steps[i].notes[0] : { string: 2, fret: 5 };
    const nxt = steps[Math.min(n - 1, i + 1)] ? steps[Math.min(n - 1, i + 1)].notes[0] : cur;
    const before = pos < 0;

    // plettro: va solo sulle note plettrate; nel legato e nel tapping resta fermo (e sbiadito)
    // sull'ultima nota plettrata, poi salta alla prossima. Negli sweep scivola senza saltare.
    const how = k => (steps[k] && steps[k].notes[0].how) || 'pick';
    const picked = k => /pick|sweep/.test(how(k)) && !steps[k].notes[0].sustain;
    let pa = -1;
    for (let k = i; k >= 0; k--) if (picked(k)) { pa = k; break; }
    const nextPicked = i + 1 < n && picked(i + 1);
    const anyPick = steps.some((s2, k) => picked(k));
    const at = k => {
      const nn = steps[k].notes[0];
      return new THREE.Vector3(NX(nn), STRING_Y + 0.5, stringZ(nn.string, NX(nn)));
    };
    const park = new THREE.Vector3(noteX(20) + 4, STRING_Y + 2.2, stringZ(3, noteX(20)));   // a riposo verso il corpo
    const a = pa >= 0 ? at(pa) : park;
    const b = nextPicked ? at(i + 1) : a;
    const t = before ? 0 : u;
    const glide = how(i) === 'sweep' && nextPicked && how(i + 1) === 'sweep' &&
      Math.abs(steps[i].notes[0].string - steps[i + 1].notes[0].string) === 1;
    const hop = glide ? 0.12 : 0.5 + a.distanceTo(b) * 0.12;
    const arcAt = tt => {
      const e = glide ? tt : tt * tt * (3 - 2 * tt);   // sweep: moto continuo, senza fermate
      const q = a.clone().lerp(b, e);
      q.y += hop * 4 * tt * (1 - tt);
      return q;
    };
    const p = arcAt(t);
    const resting = !anyPick || (!picked(i) && !nextPicked) || pa < 0 && !nextPicked;
    if (resting) p.y += 0.8;
    this.ball.position.copy(p);
    this.pick.material.opacity += ((resting ? 0.35 : 1) - this.pick.material.opacity) * Math.min(1, dt * 8);
    // il plettro guarda verso la telecamera, punta in giù, inclinato nel verso del movimento
    this.ball.quaternion.copy(this.camera.quaternion);
    const lean = (b.x - a.x) * (t > 0 && t < 1 ? 0.06 : 0);
    this.pick.rotation.set(0, 0, Math.max(-0.5, Math.min(0.5, -0.25 - lean)));
    this.trail.forEach((m, j) => {
      const tt = t - (j + 1) * 0.035;
      m.visible = !glide && tt > 0 && a.distanceTo(b) > 0.01;
      if (!m.visible) return;
      m.position.copy(arcAt(tt));
      const f = 1 - j / this.trail.length;
      m.scale.setScalar(0.27 * f);
      m.material.opacity = 0.85 * f;
    });

    // dito del tapping: si prepara sopra la nota T, la batte, poi si alza strappando la corda (pull-off)
    const tapAt = k => steps[k] && steps[k].notes.find(nn => nn.how === 'tap');
    const tNow = !before && tapAt(i), tNext = tapAt(i + 1) || (before && tapAt(0));
    if (tNow || tNext) {
      const nn = tNow || tNext;
      const x = NX(nn), zS = stringZ(nn.string, x);
      let h, side = 0;
      if (tNow) {
        h = u < 0.12 ? (1 - u / 0.12) * 0.9 : 0;                  // colpo
        if (u > 0.7) { const r = (u - 0.7) / 0.3; h = r * 1.2; side = r * 0.35; }   // pull-off: verso il pavimento
      } else h = 0.9 + (1 - (before ? 1 : u)) * 1.6;              // in arrivo
      this.finger.position.set(x, STRING_Y + 0.12 + h, zS + side);
      this.finger.visible = true;
    } else this.finger.visible = false;

    // arco fra due note legate (hammer-on, pull-off, tap) sulla stessa corda
    const cn = !before && steps[i] && steps[i].notes[0];
    const pn = cn && i > 0 && steps[i - 1].notes[0];
    if (cn && pn && pn.string === cn.string && (cn.how === 'legato' || (pn.how === 'tap' && cn.how !== 'tap') || cn.how === 'tap')) {
      const key = i + ':' + pn.fret + '>' + cn.fret + ':' + cn.string;
      if (key !== this.slurKey) {
        this.slurKey = key;
        const x0 = NX(pn), x1 = NX(cn);
        const p0 = new THREE.Vector3(x0, STRING_Y + 0.35, stringZ(cn.string, x0));
        const p2 = new THREE.Vector3(x1, STRING_Y + 0.35, stringZ(cn.string, x1));
        const p1 = p0.clone().lerp(p2, 0.5); p1.y += 0.6 + Math.abs(x1 - x0) * 0.12;
        this.slur.geometry.dispose();
        this.slur.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, p1, p2), 24, 0.06, 6, false);
        this.slur.material.color.set(cn.how === 'tap' ? 0x22d3ee : 0xa3e635);
      }
      this.slur.material.opacity = Math.max(0, 1 - u * 0.8);
      this.slur.visible = true;
    } else this.slur.visible = false;

    this.shadow.position.set(p.x, 0.02, p.z);
    this.shadow.material.opacity = 0.35 - 0.2 * Math.min(1, (p.y - STRING_Y) / 3);

    // telecamera: segue le note che arrivano (media delle prossime), con inerzia
    let sum = 0, cnt = 0;
    for (let k = i; k < Math.min(n, i + 4); k++) { sum += NX(steps[k].notes[0]); cnt++; }
    let focus = cnt ? 0.5 * NX(cur) + 0.5 * sum / cnt : 10;
    // se le note vicine sono lontane fra loro (es. tap al 12 e legato al 5) l'inquadratura
    // si allarga e si centra sull'intervallo, così restano tutte visibili
    let lo = Infinity, hi = -Infinity;
    for (let k = i - 1; k < i + 6 && n; k++) steps[((k % n) + n) % n].notes.forEach(nn => {   // l'esercizio gira in loop
      const xx = NX(nn); lo = Math.min(lo, xx); hi = Math.max(hi, xx);
    });
    // anche di lato: si guarda verso le corde su cui stanno le note (il cantino è sul bordo lontano)
    let zs = 0, zc = 0;
    for (let k = i; k < i + 4 && n; k++) steps[k % n].notes.forEach(nn => { zs += stringZ(nn.string, NX(nn)); zc++; });
    const zWant = zc ? 0.7 * zs / zc : 0;
    this.lookZ = (this.lookZ || 0) + (zWant - (this.lookZ || 0)) * Math.min(1, dt * 0.8);
    let spanWant = hi > lo ? Math.min(1.45, Math.max(1, (hi - lo) / 12)) : 1;
    if (spanWant > 1.05) focus = (lo + hi) / 2;     // note lontane: si centra tutto l'intervallo
    // l'inquadratura cambia solo quando serve: finché le note restano vicine al centro
    // la telecamera sta ferma (niente movimenti a ogni nota)
    if (this.camTarget == null || Math.abs(focus - this.camTarget) > 3.5) this.camTarget = focus;
    if (this.spanTarget == null || Math.abs(spanWant - this.spanTarget) > 0.12) this.spanTarget = spanWant;
    spanWant = this.spanTarget;
    this.spanK = (this.spanK || 1) + (spanWant - (this.spanK || 1)) * Math.min(1, dt * 0.6);
    this.time += dt;
    if (this.regia) {
      // molla smorzata lenta: parte e si ferma con dolcezza, come un carrello da ripresa
      const W = 1.8;
      this.lookV += ((this.camTarget - this.lookX) * W * W - 2 * W * this.lookV) * dt;
      this.lookX += this.lookV * dt;
    } else {
      this.lookX += (this.camTarget - this.lookX) * Math.min(1, dt * 1.6);
      this.lookV = 0;
    }
    const lx = this.lookX;
    if (this.sky) this.sky.offset.x = 0.5 * Math.min(1, Math.max(0, (lx - 3) / 30));
    // regia: la telecamera gira attorno al punto osservato secondo la zona del manico
    // (verso i tasti alti si avvicina e si porta più di lato), nei salti si allontana
    // e si inclina nel verso del movimento; da ferma «respira» appena
    let orbit = 0, dist = 1, lift = 0, roll = 0;
    if (this.regia) {
      const zone = Math.min(1, Math.max(0, (lx - 4) / 30));     // 0 = prime posizioni, 1 = tasti alti
      const v = Math.max(-1, Math.min(1, this.lookV / 18));      // velocità dello spostamento
      orbit = -0.04 - 0.04 * zone - 0.06 * v + 0.012 * Math.sin(this.time * 0.21);
      dist = 1.04 - 0.05 * zone + 0.07 * Math.abs(v) + 0.008 * Math.sin(this.time * 0.29);
      lift = 0.03 * Math.abs(v);
      roll = 0.01 * v;
    }
    const z = this.zoom * dist * this.spanK * (this.fitK || 1);
    const look = new THREE.Vector3(lx + CAM.look[0], CAM.look[1], CAM.look[2] + this.lookZ);
    const off = new THREE.Vector3(CAM.pos[0] - CAM.look[0], CAM.pos[1] - CAM.look[1], CAM.pos[2] - CAM.look[2])
      .multiplyScalar(z).applyAxisAngle(new THREE.Vector3(0, 1, 0), orbit);
    off.y *= 1 + lift;
    this.camera.position.copy(look).add(off);
    this.camera.up.set(...CAM.up).normalize();
    this.camera.lookAt(look);
    if (roll) this.camera.rotateZ(roll);
    // controllo finale: le note vicine (passata, corrente, prossime) devono stare nell'inquadratura.
    // Se una esce dai bordi la telecamera si allontana piano; quando c'è spazio torna vicina.
    this.camera.updateMatrixWorld();
    let edge = 0;
    const pv = new THREE.Vector3();
    for (let k = i - 1; k < i + 4 && n; k++) steps[((k % n) + n) % n].notes.forEach(nn => {
      pv.set(NX(nn), STRING_Y, stringZ(nn.string, NX(nn))).project(this.camera);
      edge = Math.max(edge, Math.abs(pv.x), pv.y > 0 ? pv.y / 0.55 : Math.abs(pv.y));   // in alto c'è la tab
    });
    const fk = this.fitK || 1;
    this.fitK = Math.min(1.8, Math.max(1, fk + (edge > 0.85 ? dt * 0.9 : edge < 0.6 ? -dt * 0.25 : 0)));
    // il sole e la sua ombra seguono la zona inquadrata
    this.sun.position.set(look.x + 20, 30, 25);
    this.sun.target.position.copy(look);
    // i cerchi stanno sulle corde ma ruotati verso chi guarda, così il numero si legge
    const dx = lx + CAM.look[0] - this.camera.position.x, dz = CAM.look[2] - this.camera.position.z;
    const yaw = Math.atan2(-dx, -dz);

    // spostamento laterale della corda in bend sotto il dito (stessa curva di bendString più giù)
    const bendOff = nn => {
      if (before) return 0;
      if (nn.bendHeld != null) return (nn.string <= 3 ? 1 : -1) * (nn.bendHeld - nn.fret) * 0.42;
      if (nn.bendTo == null) return 0;
      const amt = Math.min(1, u / 0.45);
      return (nn.string <= 3 ? 1 : -1) * (nn.bendTo - nn.fret) * 0.42 * amt * amt * (3 - 2 * amt);
    };
    let L = 0;
    const SHADOW = { ring: true, bg: 'rgba(0,0,0,0.5)', fg: 'rgba(251,191,36,0.85)', ringColor: 'rgba(251,191,36,0.7)' };

    // cerchi: la nota corrente e le prossime, la passata resta come ombra e svanisce
    let m = 0;
    const seen = new Set();
    for (let k2 = i - 1; k2 < Math.min(n, i + 10) && m < this.markers.length; k2++) {
      if (k2 < 0) continue;
      for (const note of steps[k2].notes) {
        const key = note.string + ':' + note.fret;
        if (seen.has(key) || m >= this.markers.length) continue;
        seen.add(key);
        const mk = this.markers[m++];
        const rel = k2 - pos;              // <0 passata, 0..1 corrente
        const isCur = k2 === i && !before;
        // corrente: disco giallo; prossime: disco scuro con anello chiaro
        // corrente e passate: ombra sul tasto; prossime: disco scuro con anello chiaro
        mk.material.map = (isCur || rel < 0)
          ? numberTexture(String(note.fret), SHADOW)
          : numberTexture(String(note.fret), { ring: true, bg: 'rgba(20,16,20,0.85)', fg: '#ffffff', ringColor: 'rgba(255,255,255,0.75)' });
        if (isCur && L < this.lift.length) {
          const lf = this.lift[L++];
          const xl = NX(note);
          // colore secondo la tecnica: giallo plettrata, azzurro tap (T), verde legato (h / p)
          lf.material.map = note.paint      // col quadro: la tinta della pennellata, con la tecnica in lettera
            ? numberTexture((note.how === 'tap' ? 'T' : note.how === 'legato' ? note.legato : '') + note.fret, { ring: true, bg: note.paint.bg, fg: note.paint.fg, ringColor: note.paint.ring })
            : note.how === 'tap'
            ? numberTexture('T' + note.fret, { ring: true, bg: '#22d3ee', fg: '#05202a', ringColor: '#0e5b6b' })
            : note.how === 'legato'
              ? numberTexture(note.legato + note.fret, { ring: true, bg: '#a3e635', fg: '#142004', ringColor: '#3f6212' })
              : numberTexture(String(note.fret), { ring: true, bg: '#fbbf24', fg: '#1a1208', ringColor: '#7c4a03' });
          lf.position.set(xl, STRING_Y + 0.3, stringZ(note.string, xl) + bendOff(note));
          lf.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
          lf.scale.setScalar(0.9 + 0.12 * Math.sin(u * Math.PI));
          lf.material.opacity = 1;
          lf.visible = true;
        }
        mk.material.opacity = rel < -0.5 ? Math.max(0, 1 + (rel + 0.5) * 2) : Math.max(0.3, 1 - Math.max(0, rel) * 0.1);
        const x = NX(note);
        mk.position.set(x, 0.012, stringZ(note.string, x));
        mk.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
        const s = isCur ? 1.25 : 1;
        mk.scale.setScalar(s);
        mk.renderOrder = isCur ? 5.5 : 5;   // la nota corrente sopra le altre
        mk.visible = true;
      }
    }
    for (; m < this.markers.length; m++) this.markers[m].visible = false;
    for (; L < this.lift.length; L++) this.lift[L].visible = false;

    // numeri dei tasti: più visibili vicino al punto osservato
    const curFrets = before ? new Set() : new Set(steps[i].notes.filter(nn => nn.fret > 0).map(nn => nn.fret));
    this.fretNums.forEach((sp, f) => {
      const hot = curFrets.has(f);
      sp.material.map = numberTexture(String(f), { fg: hot ? '#fbbf24' : '#ffffff' });
      const d = Math.abs(noteX(f) - lx);
      sp.material.opacity = hot ? 1 : Math.max(0.15, 0.85 - d / 16);
      sp.scale.setScalar(hot ? 2.1 : 1.5);
    });

    // bend: la corda si sposta di lato (cantini verso i bassi, bassi verso i cantini),
    // al massimo sotto il dito e a zero al capotasto e al ponte; poi torna giù
    for (let s2 = 0; s2 < 6; s2++) this.bendString(s2, 0, 0);
    if (!before && steps[i]) {
      const prev = steps[i - 1];
      steps[i].notes.forEach(nn => {
        if (nn.bendHeld != null) {                   // bend tenuto: la corda resta su
          const hamt = (nn.bendHeld - nn.fret) * 0.42, hdir = nn.string <= 3 ? 1 : -1;
          this.bendString(nn.string, NX(nn), hamt);
          this.bendString(nn.string + hdir, NX(nn), hamt * 0.45, hdir);
          this.bendString(nn.string + 2 * hdir, NX(nn), hamt * 0.15, hdir);
          return;
        }
        if (nn.bendTo == null) return;
        const amt = Math.min(1, u / 0.45);           // sale nella prima metà del passo
        const bamt = (nn.bendTo - nn.fret) * 0.42 * amt * amt * (3 - 2 * amt);
        this.bendString(nn.string, NX(nn), bamt);
        // il dito che spinge la corda trascina un po' anche le vicine nella stessa direzione
        const bdir = nn.string <= 3 ? 1 : -1;
        this.bendString(nn.string + bdir, NX(nn), bamt * 0.45, bdir);
        this.bendString(nn.string + 2 * bdir, NX(nn), bamt * 0.15, bdir);
      });
      if (prev) prev.notes.forEach(nn => {
        const bt = nn.bendTo != null ? nn.bendTo : nn.bendHeld;
        if (bt == null || steps[i].notes.some(c => c.string === nn.string)) return;
        const rel = Math.max(0, 1 - u / 0.35);       // rilascio all'inizio del passo dopo
        if (rel > 0) {
          const ramt = (bt - nn.fret) * 0.42 * rel, rdir = nn.string <= 3 ? 1 : -1;
          this.bendString(nn.string, NX(nn), ramt);
          this.bendString(nn.string + rdir, NX(nn), ramt * 0.45, rdir);
          this.bendString(nn.string + 2 * rdir, NX(nn), ramt * 0.15, rdir);
        }
      });
    }

    // corde che si illuminano quando vengono suonate
    this.strings.forEach((st, s) => {
      this.stringGlow[s] = Math.max(0, this.stringGlow[s] - dt * 2.5);
      const gl = this.stringGlow[s];
      st.material.emissive.copy(this.baseGlow[s]).lerp(HOT, gl);   // la corda suonata si accende in arancio
      st.material.emissiveIntensity = 0.03 + gl * 2.2;
    });

    this.renderer.render(this.scene, this.camera);
  }
}
