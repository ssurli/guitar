// Manico 3D in prospettiva: tutto generato in codice (nessun modello esterno).
// Coordinate: il manico corre lungo +x (capotasto in x=0), le corde lungo z
// (corda 0 = mi cantino sul lato lontano, così l'ordine a schermo è quello della tab),
// y verso l'alto.
import * as THREE from 'three';

export const STRING_COLORS = ['#c084fc', '#22d3ee', '#4ade80', '#facc15', '#fb923c', '#f472b6'];
const SCALE = 60;               // lunghezza della corda (unità arbitrarie)
const FRETS = 22;
const W_NUT = 4.0, W_END = 5.3;
const STRING_Y = 0.42;          // altezza delle corde sopra la tastiera

export const fretX = n => SCALE * (1 - Math.pow(2, -n / 12));
const X_END = fretX(FRETS) + 1.6;
const widthAt = x => W_NUT + (W_END - W_NUT) * Math.max(0, x) / X_END;
// dove si appoggia il dito: poco prima del tasto metallico
export const noteX = f => f === 0 ? -0.9 : fretX(f) - (fretX(f) - fretX(f - 1)) * 0.38;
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

function skyTexture() {
  return canvasTex(512, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2a1b3d');
    gr.addColorStop(0.35, '#6b3a5c');
    gr.addColorStop(0.6, '#e0795a');
    gr.addColorStop(0.75, '#f6b26b');
    gr.addColorStop(1, '#3b2430');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // sole basso e nuvole morbide
    const sun = g.createRadialGradient(w * 0.7, h * 0.7, 0, w * 0.7, h * 0.7, w * 0.5);
    sun.addColorStop(0, 'rgba(255,236,170,0.95)');
    sun.addColorStop(0.15, 'rgba(255,200,120,0.5)');
    sun.addColorStop(1, 'rgba(255,170,100,0)');
    g.fillStyle = sun; g.fillRect(0, 0, w, h);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 38; i++) {
      const x = rnd() * w, y = h * (0.2 + rnd() * 0.55), rx = 60 + rnd() * 160, ry = 10 + rnd() * 26;
      const cg = g.createRadialGradient(x, y, 0, x, y, rx);
      const warm = y > h * 0.5;
      cg.addColorStop(0, warm ? 'rgba(255,190,150,0.35)' : 'rgba(150,110,160,0.35)');
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y);
      g.fillStyle = cg; g.beginPath(); g.arc(x, y, rx, 0, Math.PI * 2); g.fill(); g.restore();
    }
  });
}

function woodTexture() {
  const t = canvasTex(2048, 256, (g, w, h) => {
    g.fillStyle = '#2b1810'; g.fillRect(0, 0, w, h);
    let seed = 3;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) {
      const y = rnd() * h, a = 0.05 + rnd() * 0.12;
      g.strokeStyle = rnd() > 0.5 ? `rgba(80,45,25,${a})` : `rgba(10,5,3,${a})`;
      g.lineWidth = 0.5 + rnd() * 2.5;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x / 300 + i) * 3 * rnd());
      g.stroke();
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

const numTexCache = new Map();
function numberTexture(text, { ring = false, fg = '#111', bg = '#fff' } = {}) {
  const key = text + ring + fg + bg;
  if (numTexCache.has(key)) return numTexCache.get(key);
  const t = canvasTex(256, 256, (g, w, h) => {
    if (ring) {
      g.fillStyle = '#f97316'; g.beginPath(); g.arc(w / 2, h / 2, 124, 0, Math.PI * 2); g.fill();
      g.fillStyle = bg; g.beginPath(); g.arc(w / 2, h / 2, 96, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = fg;
    g.font = `bold ${text.length > 1 ? 118 : 140}px "Space Mono", ui-monospace, monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 8);
  });
  numTexCache.set(key, t);
  return t;
}

export class Neck3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.background = skyTexture();
    this.scene.fog = new THREE.Fog(0x6b3a5c, 30, 70);
    this.camera = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 200);
    this.camX = 6; this.lookX = 10;
    this.stringGlow = [0, 0, 0, 0, 0, 0];
    this.buildLights();
    this.buildNeck();
    this.buildFretNumbers();
    this.buildMarkers();
    this.buildBall();
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xffd8b0, 0x2a1830, 1.1));
    const sun = new THREE.DirectionalLight(0xffc48a, 2.2);
    sun.position.set(20, 30, 25);
    this.scene.add(sun);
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
    g.add(new THREE.Mesh(boardGeo, new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85 })));
    // retro del manico, più chiaro (acero)
    const backGeo = boardGeo.clone();
    backGeo.scale(1, 2.6, 1.02);
    backGeo.translate(0, -0.55, 0);
    g.add(new THREE.Mesh(backGeo, new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.6 })));
    // capotasto
    const nut = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.5, W_NUT + 0.1),
      new THREE.MeshStandardMaterial({ color: 0xede3cf, roughness: 0.4 }));
    nut.position.set(-0.18, 0.1, 0);
    g.add(nut);
    // tasti metallici
    const fretMat = new THREE.MeshStandardMaterial({ color: 0xd8d8de, metalness: 0.9, roughness: 0.25 });
    for (let n = 1; n <= FRETS; n++) {
      const x = fretX(n), w = widthAt(x);
      const fret = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, w, 10), fretMat);
      fret.rotation.x = Math.PI / 2;
      fret.position.set(x, 0.03, 0);
      g.add(fret);
    }
    // segnatasti in madreperla
    const inlayMat = new THREE.MeshStandardMaterial({ color: 0xf1ece4, roughness: 0.3, emissive: 0x2a2620 });
    const inlayGeo = new THREE.CircleGeometry(0.42, 32);
    [3, 5, 7, 9, 12, 15, 17, 19, 21].forEach(n => {
      const x = (fretX(n) + fretX(n - 1)) / 2;
      const zs = n === 12 ? [-widthAt(x) * 0.22, widthAt(x) * 0.22] : [0];
      zs.forEach(z => {
        const m = new THREE.Mesh(inlayGeo, inlayMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(x, 0.005, z);
        g.add(m);
      });
    });
    // corde: un cilindro per corda, dal capotasto alla fine del manico
    this.strings = [];
    const thick = [0.035, 0.045, 0.06, 0.075, 0.09, 0.105];
    for (let s = 0; s < 6; s++) {
      const a = new THREE.Vector3(-0.2, STRING_Y, stringZ(s, -0.2));
      const b = new THREE.Vector3(X_END + 6, STRING_Y, stringZ(s, X_END + 6));
      const len = a.distanceTo(b);
      const geo = new THREE.CylinderGeometry(thick[s], thick[s], len, 8);
      geo.rotateZ(Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({
        color: s < 2 ? 0xe8e8ee : 0xc9a46a, metalness: 0.85, roughness: 0.3,
        emissive: new THREE.Color(STRING_COLORS[s]), emissiveIntensity: 0.15,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      g.add(m);
      this.strings.push(m);
    }
    this.scene.add(g);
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
    const geo = new THREE.CircleGeometry(0.56, 40);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
      const m = new THREE.Mesh(geo, mat);
      m.rotation.order = 'YXZ';
      m.visible = false;
      m.renderOrder = 2;
      this.scene.add(m);
      this.markers.push(m);
    }
  }

  buildBall() {
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3 }));
    this.ball.renderOrder = 3;
    this.scene.add(this.ball);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadow);
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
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

    // pallina: salta dalla nota corrente alla successiva con un arco
    const a = new THREE.Vector3(noteX(cur.fret), STRING_Y + 0.5, stringZ(cur.string, noteX(cur.fret)));
    const b = new THREE.Vector3(noteX(nxt.fret), STRING_Y + 0.5, stringZ(nxt.string, noteX(nxt.fret)));
    const t = before ? 0 : u;
    const ease = t * t * (3 - 2 * t);
    const p = a.clone().lerp(b, ease);
    const hop = 0.5 + a.distanceTo(b) * 0.12;
    p.y += hop * 4 * t * (1 - t);
    this.ball.position.copy(p);
    this.shadow.position.set(p.x, 0.02, p.z);
    this.shadow.material.opacity = 0.35 - 0.2 * Math.min(1, (p.y - STRING_Y) / 3);

    // telecamera: segue le note che arrivano (media delle prossime), con inerzia
    let sum = 0, cnt = 0;
    for (let k = i; k < Math.min(n, i + 6); k++) { sum += noteX(steps[k].notes[0].fret); cnt++; }
    const focus = cnt ? sum / cnt : 10;
    const k = 1 - Math.pow(0.02, dt);
    this.lookX += (focus - this.lookX) * k;
    const lx = this.lookX;
    this.camera.position.set(lx - 8.5, 10.5, 10.5);
    this.camera.up.set(0.35, 1, 0).normalize();
    this.camera.lookAt(lx + 1, 0, -0.4);
    // i cerchi stanno sulle corde ma ruotati verso chi guarda, così il numero si legge
    const dx = lx + 1 - this.camera.position.x, dz = -0.4 - this.camera.position.z;
    const yaw = Math.atan2(-dx, -dz);

    // cerchi: la nota corrente e le prossime, la passata svanisce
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
        mk.material.map = numberTexture(String(note.fret), { ring: true, bg: isCur ? '#fff7ed' : '#ffffff' });
        mk.material.opacity = rel < -0.5 ? Math.max(0, 1 + (rel + 0.5) * 2) : Math.max(0.35, 1 - Math.max(0, rel) * 0.08);
        const x = noteX(note.fret);
        mk.position.set(x, STRING_Y + 0.06, stringZ(note.string, x));
        mk.rotation.set(-Math.PI / 2 + 0.35, yaw, 0);
        const s = isCur ? 1.25 + 0.15 * Math.sin(u * Math.PI) : 1;
        mk.scale.setScalar(s);
        mk.visible = true;
      }
    }
    for (; m < this.markers.length; m++) this.markers[m].visible = false;

    // numeri dei tasti: più visibili vicino al punto osservato
    this.fretNums.forEach((sp, f) => {
      const d = Math.abs(noteX(f) - lx);
      sp.material.opacity = Math.max(0.12, 0.85 - d / 14);
    });

    // corde che si illuminano quando vengono suonate
    this.strings.forEach((st, s) => {
      this.stringGlow[s] = Math.max(0, this.stringGlow[s] - dt * 2.5);
      st.material.emissiveIntensity = 0.15 + this.stringGlow[s] * 1.6;
    });

    this.renderer.render(this.scene, this.camera);
  }
}
