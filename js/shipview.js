// Vue 3D du vaisseau : poutre, modules, points d'ancrage, panaches des moteurs.
import * as THREE from 'three';
import { K, MODULES } from './data.js';
import { sockets, corePos } from './sim.js';
import { NOISE, radialTex } from './space.js';

// ---------- Textures procédurales ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function panels(g, w, h, base, line) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { const v = Math.floor(rnd(-14, 14)); g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 100})`; g.fillRect(Math.floor(rnd(0, 8)) * w / 8, Math.floor(rnd(0, 8)) * h / 8, w / 8 * Math.ceil(rnd(0, 2)), h / 8); }
  g.strokeStyle = line; g.lineWidth = 2;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, i * h / 8); g.lineTo(w, i * h / 8); g.stroke(); g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 160; i++) g.fillRect(rnd(0, w), rnd(0, h), 2, 2);
}
let TEX = null, MAT = null, GLOW = null;
function init() {
  if (MAT) return;
  GLOW = radialTex();
  TEX = {
    hull: canvasTex(256, 256, (g, w, h) => panels(g, w, h, '#b9bcc0', 'rgba(40,44,52,.55)'), [2, 2]),
    dark: canvasTex(256, 256, (g, w, h) => panels(g, w, h, '#3a3d44', 'rgba(0,0,0,.6)'), [2, 2]),
    foil: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#c89b3c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,235,170' : '90,60,10'},${rnd(0.05, 0.3)})`; g.beginPath(); g.moveTo(rnd(0, w), rnd(0, h)); g.lineTo(rnd(0, w), rnd(0, h)); g.lineTo(rnd(0, w), rnd(0, h)); g.fill(); } }, [2, 2]),
    cells: canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#0b1c3e'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(170,190,230,.5)'; g.lineWidth = 1.5; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); } for (let j = 0; j <= 16; j++) { g.beginPath(); g.moveTo(0, j * h / 16); g.lineTo(w, j * h / 16); g.stroke(); } }),
    windows: canvasTex(256, 32, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) if (Math.random() < 0.75) { g.fillStyle = Math.random() < 0.8 ? '#ffd9a0' : '#a8d8ff'; g.fillRect(i * 8 + 1.5, 9, 5, 14); } }, [3, 1]),
    plants: canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#062808'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = `hsl(${rnd(85, 140)},70%,${rnd(22, 55)}%)`; g.fillRect(rnd(0, w), rnd(0, h), rnd(2, 6), rnd(2, 6)); } }, [3, 2]),
  };
  const std = o => new THREE.MeshStandardMaterial(o);
  MAT = {
    hull: std({ map: TEX.hull, bumpMap: TEX.hull, bumpScale: 0.6, roughness: 0.55, metalness: 0.35 }),
    dark: std({ map: TEX.dark, bumpMap: TEX.dark, bumpScale: 0.6, roughness: 0.6, metalness: 0.7 }),
    truss: std({ color: 0x8c9199, roughness: 0.45, metalness: 0.85 }),
    foil: std({ map: TEX.foil, bumpMap: TEX.foil, bumpScale: 1.2, roughness: 0.32, metalness: 1 }),
    cells: std({ map: TEX.cells, roughness: 0.25, metalness: 0.6, emissive: 0x0a1c50, emissiveIntensity: 0.25 }),
    windows: std({ color: 0x111111, emissiveMap: TEX.windows, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 0.4 }),
    glass: std({ color: 0xbfe8d0, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }),
    plants: std({ map: TEX.plants, emissiveMap: TEX.plants, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.9 }),
    blue: std({ color: 0x3f6f9c, roughness: 0.35, metalness: 0.8 }),
    ice: std({ color: 0xcfe9f5, roughness: 0.2, metalness: 0.3, emissive: 0x2ab6d8, emissiveIntensity: 0.35 }),
    cyan: std({ color: 0x000000, emissive: 0x39d6ff, emissiveIntensity: 3 }),
    nozzle: std({ color: 0x2a2623, roughness: 0.4, metalness: 0.95, side: THREE.DoubleSide }),
    shield: std({ color: 0x24262b, roughness: 0.85, metalness: 0.3 }),
    sail: std({ color: 0xf4ead2, roughness: 0.2, metalness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.38, depthWrite: false }),
    ghost: new THREE.MeshBasicMaterial({ color: 0x6fd8ff, wireframe: true, transparent: true, opacity: 0.28, depthWrite: false }),
  };
}
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const zCyl = (r1, r2, len, seg = 24, open = false) => new THREE.CylinderGeometry(r1, r2, len, seg, 1, open).rotateX(Math.PI / 2);   // axe le long de Z
const arm = len => mesh(new THREE.CylinderGeometry(0.35, 0.35, len, 10), MAT.truss, 0, len / 2, 0);

// Chaque module est construit avec +Y vers l'extérieur et Z le long du vaisseau.
const BUILD = {
  hab(g) {
    g.add(arm(3.2));
    const pod = mesh(new THREE.CapsuleGeometry(2.3, 4.6, 8, 28).rotateX(Math.PI / 2), MAT.hull, 0, 5.4, 0); g.add(pod);
    for (const z of [-1.7, 0, 1.7]) g.add(mesh(zCyl(2.34, 2.34, 0.55, 40, true), MAT.windows, 0, 5.4, z));
    g.add(mesh(new THREE.TorusGeometry(2.36, 0.09, 8, 40), MAT.truss, 0, 5.4, 2.6), mesh(new THREE.TorusGeometry(2.36, 0.09, 8, 40), MAT.truss, 0, 5.4, -2.6));
  },
  farm(g) {
    g.add(arm(3.2));
    g.add(mesh(zCyl(1.5, 1.5, 7.4, 20), MAT.plants, 0, 5.4, 0));
    const gl = mesh(zCyl(2.4, 2.4, 7.6, 28), MAT.glass, 0, 5.4, 0); gl.castShadow = false; g.add(gl);
    for (const z of [-3.9, 0, 3.9]) g.add(mesh(new THREE.TorusGeometry(2.42, 0.14, 8, 36), MAT.truss, 0, 5.4, z));
    g.add(mesh(zCyl(2.42, 2.42, 0.4, 28), MAT.hull, 0, 5.4, 4.0), mesh(zCyl(2.42, 2.42, 0.4, 28), MAT.hull, 0, 5.4, -4.0));
  },
  recyc(g) {
    g.add(arm(3));
    for (const z of [-2.4, 0, 2.4]) g.add(mesh(new THREE.SphereGeometry(1.45, 24, 16), MAT.blue, 0, 4.6, z));
    g.add(mesh(zCyl(0.5, 0.5, 7, 12), MAT.truss, 0, 6.2, 0), mesh(new THREE.TorusGeometry(1.9, 0.16, 8, 30).rotateY(Math.PI / 2), MAT.hull, 0, 4.6, 0));
    g.add(mesh(new THREE.BoxGeometry(2.2, 0.8, 5.5), MAT.hull, 0, 6.9, 0));
  },
  tank(g, u) {
    g.add(arm(2.6));
    g.add(mesh(new THREE.SphereGeometry(3.1, 36, 24), MAT.foil, 0, 5.6, 0));
    u.fuelMat = new THREE.MeshStandardMaterial({ color: 0x120308, emissive: 0xff2f66, emissiveIntensity: 0 });
    g.add(mesh(new THREE.TorusGeometry(3.12, 0.2, 10, 48).rotateY(Math.PI / 2), u.fuelMat, 0, 5.6, 0), mesh(new THREE.TorusGeometry(3.12, 0.2, 10, 48), u.fuelMat, 0, 5.6, 0));
    g.add(mesh(new THREE.TorusGeometry(3.14, 0.1, 8, 48).rotateX(Math.PI / 2), MAT.truss, 0, 5.6, 0));
  },
  reactor(g) {
    g.add(arm(4.6));
    g.add(mesh(zCyl(1.5, 1.5, 5, 20), MAT.dark, 0, 6.6, 0));
    for (let i = 0; i < 8; i++) { const f = mesh(new THREE.BoxGeometry(0.12, 1.5, 4.4), MAT.truss, 0, 6.6, 0); f.rotation.z = i * Math.PI / 4; f.translateY(2.1); g.add(f); }
    g.add(mesh(new THREE.TorusGeometry(1.56, 0.14, 8, 30), MAT.cyan, 0, 6.6, 1.6), mesh(new THREE.TorusGeometry(1.56, 0.14, 8, 30), MAT.cyan, 0, 6.6, -1.6));
    g.add(mesh(new THREE.SphereGeometry(1.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), MAT.hull, 0, 6.6, 2.5));
  },
  solar(g) {
    g.add(arm(15.5));
    for (const z of [-3.1, 3.1]) g.add(mesh(new THREE.BoxGeometry(0.1, 12.5, 5.2), MAT.cells, 0, 9, z));
  },
  rad(g, u) {
    g.add(arm(12));
    u.radMat = new THREE.MeshStandardMaterial({ map: TEX.dark, roughness: 0.6, metalness: 0.5, emissive: 0xff5a10, emissiveMap: TEX.hull, emissiveIntensity: 0 });
    g.add(mesh(new THREE.BoxGeometry(0.14, 9.5, 8.4), u.radMat, 0, 7, 0));
    for (const z of [-3.2, -1.1, 1.1, 3.2]) g.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 9.5, 8), MAT.truss, 0.14, 7, z));
  },
  antenna(g) {
    g.add(arm(4.4));
    const pts = []; for (let i = 0; i <= 14; i++) { const r = i / 14 * 3.6; pts.push(new THREE.Vector2(r, r * r * 0.11)); }
    const dish = mesh(new THREE.LatheGeometry(pts, 40), new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide }), 0, 4.4, 0); g.add(dish);
    g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), MAT.truss, 0, 5.7, 0), mesh(new THREE.SphereGeometry(0.28, 12, 8), MAT.cyan, 0, 7.0, 0));
  },
  cryo(g) {
    g.add(arm(3));
    g.add(mesh(zCyl(2.4, 2.4, 7, 6), MAT.ice, 0, 5.3, 0));
    for (const z of [-2.2, 0, 2.2]) g.add(mesh(zCyl(2.46, 2.46, 0.3, 6, true), MAT.cyan, 0, 5.3, z));
    g.add(mesh(zCyl(1.2, 2.4, 1, 6), MAT.dark, 0, 5.3, 4), mesh(zCyl(2.4, 1.2, 1, 6), MAT.dark, 0, 5.3, -4));
  },
  engine(g, u) {       // tuyère vers -Z
    g.add(mesh(zCyl(1.1, 1.1, 2.2, 20), MAT.dark, 0, 0, -1.1), mesh(new THREE.SphereGeometry(1.25, 20, 14), MAT.foil, 0, 0, -1.2));
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(0.55 + 1.9 * Math.pow(t, 0.62), t * 5)); }
    g.add(mesh(new THREE.LatheGeometry(pts, 36).rotateX(-Math.PI / 2), MAT.nozzle, 0, 0, -2.2));
    addPlume(g, u, -7.2);
  },
  shield(g) {          // face vers +Z
    g.add(mesh(new THREE.ConeGeometry(8.5, 3.2, 48, 1, true).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.85, metalness: 0.3, side: THREE.DoubleSide }), 0, 0, 1.6));
    g.add(mesh(zCyl(8.6, 8.6, 0.3, 48), MAT.dark, 0, 0, -0.4), mesh(zCyl(6.5, 6.5, 0.25, 48), MAT.foil, 0, 0, -1.4));
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, s = mesh(new THREE.CylinderGeometry(0.12, 0.12, 3, 6).rotateX(Math.PI / 2), MAT.truss, Math.cos(a) * 3, Math.sin(a) * 3, -1.6); g.add(s); }
  },
  sail(g) {
    const ring = mesh(new THREE.RingGeometry(4, 21, 72, 1), MAT.sail, 0, 0, 0); ring.castShadow = false; g.add(ring);
    g.add(mesh(new THREE.TorusGeometry(21, 0.16, 8, 90), MAT.truss), mesh(new THREE.TorusGeometry(4, 0.2, 8, 40), MAT.truss));
    for (let i = 0; i < 8; i++) { const s = mesh(new THREE.CylinderGeometry(0.07, 0.07, 17, 6), MAT.truss); s.rotation.z = i * Math.PI / 4; s.translateY(12.5); g.add(s); }
  },
};

function addPlume(g, u, z) {      // z : sortie de tuyère
  u.plumeU = { uTime: { value: 0 }, uPow: { value: 0 } };
  u.plume = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 0.4, 46, 28, 20, true).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: u.plumeU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `precision highp float; uniform float uTime,uPow; varying vec2 vUv; varying vec3 vP; ${NOISE}
      void main(){ float t=1.0-vUv.y; float n=snoise(vec3(vP.x*0.5,vP.y*0.5,vP.z*0.25+uTime*14.0))*0.5+0.5;
        float a=pow(1.0-t,2.2)*(0.55+0.45*n)*uPow; vec3 c=mix(vec3(1.0,0.2,0.45),vec3(1.0,0.85,0.75),pow(1.0-t,6.0));
        gl_FragColor=vec4(c*a*3.2,1.0); }`,
  }));
  u.plume.position.z = z - 23; u.plume.visible = false; g.add(u.plume);
  u.flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xff7aa0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  u.flare.position.z = z + 0.2; u.flare.scale.set(16, 16, 1); g.add(u.flare);
}

// Formes simples pour les modules dont le modèle détaillé n'est pas (encore) chargé
BUILD.lab = g => { g.add(arm(3), mesh(new THREE.BoxGeometry(4, 4, 6.5), MAT.hull, 0, 5, 0), mesh(zCyl(0.7, 0.7, 3, 14), MAT.dark, 1.2, 6.4, 4), mesh(new THREE.SphereGeometry(1.1, 16, 10), MAT.glass, 0, 7.2, -1.5)); };
BUILD.workshop = g => { g.add(arm(3), mesh(new THREE.BoxGeometry(4.4, 3.6, 7), MAT.dark, 0, 4.8, 0), mesh(new THREE.BoxGeometry(0.5, 2.6, 0.5), MAT.truss, 1, 7.6, 2), mesh(new THREE.BoxGeometry(3, 0.4, 0.4), MAT.truss, 0, 8.8, 2)); };
BUILD.hold = g => { g.add(arm(2.6)); for (const [y, z] of [[4, -1.7], [4, 1.7], [6.6, -1.7], [6.6, 1.7]]) g.add(mesh(new THREE.BoxGeometry(3.6, 2.4, 3.2), MAT.hull, 0, y, z)); };

BUILD.obs = g => { g.add(arm(3), mesh(zCyl(1.5, 1.5, 7, 20), MAT.hull, 0, 5, 0), mesh(zCyl(1.7, 1.7, 1.4, 20), MAT.foil, 0, 5, -1)); };
BUILD.garden = g => { g.add(arm(2.4), mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.9, 28), MAT.hull, 0, 2.9, 0), mesh(new THREE.SphereGeometry(3.4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), MAT.glass, 0, 3.3, 0), mesh(new THREE.SphereGeometry(2.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.plants, 0, 3.3, 0)); };
BUILD.hangar = g => { g.add(arm(3), mesh(new THREE.BoxGeometry(5, 3.6, 8), MAT.hull, 0, 5, 0), mesh(new THREE.BoxGeometry(3.6, 2.4, 0.3), MAT.dark, 0, 5, 4.05)); };
BUILD.laser = g => { g.add(arm(2.2), mesh(new THREE.CylinderGeometry(2, 2.3, 1.2, 20), MAT.dark, 0, 3, 0), mesh(zCyl(0.4, 0.5, 5, 12), MAT.truss, 0.7, 4.4, 1.5), mesh(zCyl(0.4, 0.5, 5, 12), MAT.truss, -0.7, 4.4, 1.5)); };

// Modèles détaillés (GLB) : orientation, taille et position de chacun dans le repère du module
const H = Math.PI / 2;
const MODELS = {
  hab:      { rot: [0, H, 0], size: 9.2, pos: [0, 5.5, 0], arm: 3.2 },
  recyc:    { rot: [0, H, 0], size: 8, pos: [0, 5.3, 0], arm: 3 },
  tank:     { rot: [0, 0, 0], size: 6.6, pos: [0, 5.8, 0], arm: 2.6 },
  reactor:  { rot: [0, H, 0], size: 7, pos: [0, 6.4, 0], arm: 4.6 },
  cryo:     { rot: [0, H, 0], size: 8.8, pos: [0, 5.1, 0], arm: 3 },
  lab:      { rot: [0, H, 0], size: 7, pos: [0, 5.4, 0], arm: 3 },
  workshop: { rot: [0, H, 0], size: 8, pos: [0, 5.2, 0], arm: 3 },
  hold:     { rot: [0, 0, 0], size: 6.4, pos: [0, 5.6, 0], arm: 2.6 },
  antenna:  { rot: [0, 0, 0], size: 8, pos: [0, 5.2, 0], arm: 1.5 },
  obs:      { rot: [0, H, 0], size: 8.4, pos: [0, 5.6, 0], arm: 2.6 },
  garden:   { rot: [0, 0, 0], size: 8, pos: [0, 4.4, 0], arm: 2.4 },
  hangar:   { rot: [0, H, 0], size: 8.6, pos: [0, 5, 0], arm: 3 },
  laser:    { rot: [0, 0, 0], size: 6.6, pos: [0, 4.6, 0], arm: 2.2 },
  farm:     { rot: [0, 0, 0], size: 9.2, pos: [0, 5.5, 0], arm: 3.2 },
  shield:   { rot: [0, 0, 0], size: 17.5, pos: [0, 0, 3.4] },
  truss:    { rot: [0, H, 0], size: 10.2, pos: [0, 0, 0] },
  solar:    { rot: [0, 0, -H], size: 15, pos: [0, 8, 0] },
  rad:      { rot: [0, 0, -H], size: 11.5, pos: [0, 7.6, 0], arm: 2 },
  sail:     { rot: [0, 0, 0], size: 42, pos: [0, 0, 0] },
  // Décor
  dock:     { rot: [0, H, 0], size: 64, pos: [0, 0, 0] },
  station:  { rot: [0, 0, 0], size: 170, pos: [0, 0, 0] },
  asteroid: { rot: [0, 0, 0], size: 1, pos: [0, 0, 0] },
  shuttle:  { rot: [0, H, 0], size: 6.5, pos: [0, 0, 0] },
  drone:    { rot: [0, H, 0], size: 3.8, pos: [0, 0, 0] },
  singer:   { rot: [0, H, 0], size: 78, pos: [0, 0, 0] },
  engine:   { rot: [H, 0, 0], size: 8.4, pos: [0, 0, -4.2] },
  core:     { rot: [0, H, 0], size: 9.4, pos: [0, 0, 0.5] },
};
const LIB = {};
// Chargement à la demande : un modèle n'occupe la mémoire graphique que s'il sert.
// Sur grand écran, les modules du vaisseau sont pris en haute définition.
let LOADER = null; const PENDING = {}, FRESH = new Set();
const HD = new Set(['hab', 'recyc', 'tank', 'reactor', 'engine', 'cryo', 'core', 'antenna', 'lab', 'workshop', 'hold', 'obs', 'garden', 'hangar', 'laser', 'truss', 'farm', 'shield', 'singer', 'solar', 'rad', 'sail']);
export const QUALITY = { hd: Math.min(screen.width, screen.height) >= 700 };
function fetchModel(t) {
  if (LIB[t]) return Promise.resolve(true);
  if (!LOADER || !MODELS[t]) return Promise.resolve(false);
  return PENDING[t] ||= LOADER.loadAsync(`models/${QUALITY.hd && HD.has(t) ? 'hd/' : ''}${t}.glb`).then(g => { LIB[t] = normalize(g.scene, MODELS[t]); FRESH.add(t); return true; }, () => false);
}
export function loadModels(names) { return Promise.all(names.map(fetchModel)); }
function normalize(scene, cfg) {
  const box = new THREE.Box3().setFromObject(scene), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  scene.position.sub(c);
  const h = new THREE.Group(); h.add(scene); h.rotation.set(...cfg.rot); h.scale.setScalar(cfg.size / Math.max(sz.x, sz.y, sz.z)); h.position.set(...cfg.pos);
  const o = new THREE.Group(); o.add(h);
  o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m.material[k]) m.material[k].anisotropy = 8; } });
  return o;
}
export function getModel(name) { return LIB[name] ? LIB[name].clone() : null; }
function buildModule(type, g, u) {
  const cfg = MODELS[type];
  fetchModel(type);
  if (!LIB[type]) return BUILD[type](g, u);
  if (cfg.arm) g.add(arm(cfg.arm));
  u.model = LIB[type].clone(); g.add(u.model);
  if (type === 'engine') addPlume(g, u, -8.4);
  if (type === 'rad') {       // le radiateur rougit avec la température
    u.radMats = [];
    u.model.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xff3200); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 0; u.radMats.push(o.material); } });
  }
  if (type === 'sail') u.model.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.side = THREE.DoubleSide; o.userData.noShadow = true; } });
  if (type === 'tank') {
    u.fuelGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xff3a78, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    u.fuelGlow.position.set(0, 5.8, 0); u.fuelGlow.scale.set(13, 13, 1); g.add(u.fuelGlow);
  }
}

function segmentMesh() {
  if (LIB.truss) return LIB.truss.clone();
  const g = new THREE.Group(), L = K.SEG_LEN, c = 1.15;
  for (const [x, y] of [[c, c], [-c, c], [-c, -c], [c, -c]]) g.add(mesh(zCyl(0.16, 0.16, L, 8), MAT.truss, x, y, 0));
  for (const z of [-L / 2 + 0.2, 0, L / 2 - 0.2]) g.add(mesh(new THREE.TorusGeometry(1.63, 0.14, 6, 4).rotateZ(Math.PI / 4), MAT.truss, 0, 0, z));
  const dl = Math.hypot(L / 2, 2 * c);
  for (let s = 0; s < 4; s++) for (const h of [-1, 1]) {
    const d = mesh(new THREE.CylinderGeometry(0.08, 0.08, dl, 6), MAT.truss); const a = s * Math.PI / 2;
    d.position.set(Math.cos(a) * c, Math.sin(a) * c, h * L / 4); d.rotation.z = a; d.rotateX(h * Math.atan2(2 * c, L / 2) * (s % 2 ? 1 : -1)); d.rotateX(Math.PI / 2); g.add(d);
  }
  g.add(mesh(zCyl(0.55, 0.55, L, 14), MAT.foil), mesh(zCyl(1.75, 1.75, 1.6, 8), MAT.hull));
  return g;
}
function coreMesh() {
  const g = new THREE.Group();
  g.add(mesh(zCyl(2.5, 2.5, 5, 32), MAT.hull, 0, 0, 0), mesh(zCyl(1.6, 2.5, 1.4, 32), MAT.hull, 0, 0, 3.2), mesh(zCyl(2.5, 1.5, 1.2, 32), MAT.dark, 0, 0, -3.1));
  g.add(mesh(zCyl(2.54, 2.54, 0.6, 40, true), MAT.windows, 0, 0, 1.2), mesh(zCyl(2.54, 2.54, 0.6, 40, true), MAT.windows, 0, 0, -0.6));
  g.add(mesh(new THREE.SphereGeometry(1.25, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), MAT.glass, 0, 0, 3.8));
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 5, 6), MAT.truss, 2.2, 3.4, 0), mesh(new THREE.SphereGeometry(0.16, 8, 6), MAT.cyan, 2.2, 5.9, 0));
  return g;
}

export class ShipView {
  constructor(scene) {
    init();
    this.root = new THREE.Group(); scene.add(this.root);
    this.segGroup = new THREE.Group(); this.root.add(this.segGroup);
    this.core = coreMesh(); this.root.add(this.core);
    this.mods = new Map(); this.segs = []; this.markers = []; this.markerGroup = new THREE.Group(); this.root.add(this.markerGroup);
    this.markerGeo = new THREE.SphereGeometry(1.5, 16, 12);
    this.com = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true }));
    this.com.renderOrder = 10; this.com.visible = false; this.root.add(this.com);
    this.axis = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), new THREE.LineDashedMaterial({ color: 0x7fd4e8, dashSize: 1.2, gapSize: 0.8, depthTest: false, transparent: true }));
    this.axis.renderOrder = 10; this.axis.visible = false; this.root.add(this.axis);
    this.sparks = []; this.t = 0; this.radius = 30;
  }

  sync(state, stats) {
    if (FRESH.size) {      // des modèles détaillés viennent d'arriver : on remplace les formes simples
      for (const [id, v] of this.mods) if (FRESH.has(v.type)) { this.root.remove(v.g); this.mods.delete(id); }
      if (FRESH.has('truss')) { for (const sg of this.segs) this.segGroup.remove(sg); this.segs = []; }
      if (FRESH.has('core')) { const z = this.core.position.z; this.root.remove(this.core); this.core = LIB.core.clone(); this.core.position.z = z; this.root.add(this.core); }
      FRESH.clear();
    }
    // Segments de poutre
    while (this.segs.length < state.segs) { const s = segmentMesh(); this.segGroup.add(s); this.segs.push(s); }
    while (this.segs.length > state.segs) this.segGroup.remove(this.segs.pop());
    const z0 = (state.segs - 1) / 2 * K.SEG_LEN;
    this.segs.forEach((s, k) => s.userData.tz = z0 - k * K.SEG_LEN);
    this.core.userData.tz = corePos(state.segs)[2];
    this.radius = state.segs * K.SEG_LEN / 2 + 22;
    const socks = Object.fromEntries(sockets(state.segs).map(o => [o.id, o]));
    const seen = new Set();
    for (const m of state.mods) {
      seen.add(m.id); let v = this.mods.get(m.id);
      const so = socks[m.socket]; if (!so) continue;
      if (!v) {
        v = { g: new THREE.Group(), u: {}, built: null, type: m.type };
        buildModule(m.type, v.g, v.u); v.g.userData.modId = m.id;
        v.g.traverse(o => { if (o.isMesh) o.userData.mat = o.material; });
        v.alert = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xff3b2f, blending: THREE.AdditiveBlending, depthTest: false, transparent: true }));
        v.alert.position.set(0, so.kind === 'radial' ? 5.5 : 0, 0); v.alert.scale.set(9, 9, 1); v.alert.visible = false; v.g.add(v.alert);
        v.weld = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xbfe6ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        v.weld.scale.set(2.4, 2.4, 1); v.g.add(v.weld);
        this.place(v.g, so, true); this.root.add(v.g); this.mods.set(m.id, v);
      }
      this.place(v.g, so, false);
      const built = m.prog >= 1;
      if (built !== v.built) {
        v.built = built;
        v.g.traverse(o => { if (o.isMesh) { o.material = built ? o.userData.mat : MAT.ghost; o.castShadow = built && o.userData.mat !== MAT.glass && o.userData.mat !== MAT.sail && !o.userData.noShadow; } });
        v.g.traverse(o => { if (o.isSprite && o !== v.alert && o !== v.weld) o.visible = built; });
        if (v.u.plume) { v.u.plume.material = v.u.plume.userData.mat; v.u.plume.castShadow = false; }
      }
      v.weld.visible = !built; v.prog = m.prog; v.alert.visible = m.dmg;
      v.g.scale.setScalar(1 + 0.1 * ((m.lvl || 1) - 1));
      if (v.u.fuelGlow) v.u.fuelGlow.material.opacity = built && stats.fuelCap ? 0.55 * stats.fuel / stats.fuelCap : 0;
      if (v.u.fuelMat) v.u.fuelMat.emissiveIntensity = built && stats.fuelCap ? 0.1 + 1.8 * stats.fuel / stats.fuelCap : 0;
      if (v.u.radMats) for (const rm of v.u.radMats) rm.emissiveIntensity = built ? THREE.MathUtils.clamp((stats.temp - 450) / 350, 0, 1.4) * 0.28 : 0;
      if (v.u.radMat) v.u.radMat.emissiveIntensity = built ? THREE.MathUtils.clamp((stats.temp - 400) / 350, 0, 1.4) * 0.7 : 0;
    }
    for (const [id, v] of this.mods) if (!seen.has(id)) { this.root.remove(v.g); this.mods.delete(id); }
    // Centre de masse et axe de poussée
    this.com.position.fromArray(stats.com);
    if (stats.thrustPos) {
      const p = this.axis.geometry.attributes.position;
      p.setXYZ(0, ...stats.thrustPos); p.setXYZ(1, stats.thrustPos[0], stats.thrustPos[1], stats.thrustPos[2] + state.segs * K.SEG_LEN + 30);
      p.needsUpdate = true; this.axis.computeLineDistances();
    }
    this.hasEngine = !!stats.thrustPos;
  }

  // Charge les modèles détaillés, puis reconstruit le vaisseau avec eux
  // Prépare le chargeur et charge l'ossature ; les autres modèles arrivent à la demande
  async loadModels() {
    try {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
      LOADER = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      await loadModels(['core', 'truss']);
    } catch (e) { /* on garde les formes simples */ }
  }
  stale() { return FRESH.size > 0; }

  place(g, so, snap) {
    g.userData.tp = new THREE.Vector3().fromArray(so.pos);
    if (so.kind === 'radial') g.rotation.z = Math.atan2(so.dir[1], so.dir[0]) - Math.PI / 2;
    if (snap) g.position.copy(g.userData.tp);
  }

  showEngineering(on) { this.com.visible = on; this.axis.visible = on && this.hasEngine; }

  // Marqueurs des emplacements libres pour un type de module
  showSockets(list) {
    this.markerGroup.clear(); this.markers = [];
    for (const so of list) {
      const m = new THREE.Mesh(this.markerGeo, new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.position.set(so.pos[0] + so.dir[0] * 2.2, so.pos[1] + so.dir[1] * 2.2, so.pos[2] + so.dir[2] * 1.2);
      m.userData.socket = so.id; this.markerGroup.add(m); this.markers.push(m);
    }
  }

  pick(raycaster) {
    if (this.markers.length) {
      const h = raycaster.intersectObjects(this.markers, false)[0];
      if (h) return { socket: h.object.userData.socket };
    }
    const hits = raycaster.intersectObjects([...this.mods.values()].map(v => v.g), true);
    for (const h of hits) { let o = h.object; if (o.isSprite) continue; while (o && !o.userData.modId) o = o.parent; if (o) return { modId: o.userData.modId }; }
    return null;
  }

  setThrust(p) {
    this.thrust = p;
    for (const v of this.mods.values()) if (v.u.plume && v.built) {
      v.u.plume.visible = p > 0.001; v.u.plumeU.uPow.value = p; v.u.flare.material.opacity = Math.min(1, p);
    }
  }

  update(dt) {
    this.t += dt;
    const k = Math.min(1, dt * 5);
    for (const s of this.segs) s.position.z += (s.userData.tz - s.position.z) * k;
    this.core.position.z += (this.core.userData.tz - this.core.position.z) * k;
    for (const v of this.mods.values()) {
      v.g.position.lerp(v.g.userData.tp, k);
      if (!v.built) {
        if (Math.random() < 0.3) v.weld.position.set(rnd(-2, 2), rnd(1, 7) * (v.type === 'engine' || v.type === 'shield' || v.type === 'sail' ? 0.3 : 1), rnd(-3, 3));
        v.weld.material.opacity = Math.random() < 0.6 ? rnd(0.4, 1) : 0;
      }
      if (v.alert.visible) v.alert.material.opacity = 0.45 + 0.4 * Math.sin(this.t * 7);
      if (v.u.plumeU) v.u.plumeU.uTime.value = this.t;
      // Pièces mobiles : antennes, télescopes et tourelles balaient lentement le ciel
      if (v.u.model && v.built && (v.type === 'antenna' || v.type === 'laser' || v.type === 'obs')) v.u.model.rotation.y = Math.sin(this.t * (v.type === 'laser' ? 0.5 : 0.18) + v.g.id) * (v.type === 'obs' ? 0.5 : 1.1);
    }
    const pulse = 0.35 + 0.25 * Math.sin(this.t * 5);
    for (const m of this.markers) { m.material.opacity = pulse; m.scale.setScalar(1 + 0.12 * Math.sin(this.t * 5)); }
    MAT.ghost.opacity = 0.22 + 0.1 * Math.sin(this.t * 3);
  }
}

// Vaisseau des Chanteurs, pour la rencontre finale
export function singerShip() {
  init();
  if (LIB.singer) {       // vaisseau de cristal détaillé, rendu lumineux de l'intérieur
    const m = LIB.singer.clone();
    m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0x3fe0c0); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 0.55; o.castShadow = false; } });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x4fffd8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35 })); halo.scale.set(120, 120, 1); m.add(halo);
    return m;
  }
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b3a40, roughness: 0.18, metalness: 0.9, emissive: 0x18c9a8, emissiveIntensity: 0.25, flatShading: true });
  const lit = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x6dffd2, emissiveIntensity: 3 });
  for (let i = 0; i < 7; i++) {
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(4.5 - Math.abs(i - 3) * 0.9, 0), mat); s.position.z = (i - 3) * 6.5; s.rotation.z = i * 0.5; s.scale.z = 1.5; g.add(s);
    if (i < 6) { const r = new THREE.Mesh(new THREE.TorusGeometry(6 - Math.abs(i - 2.5) * 0.8, 0.12, 6, 5), lit); r.position.z = (i - 2.5) * 6.5; r.userData.spin = (i % 2 ? 1 : -1) * 0.4; g.add(r); }
  }
  const sail = new THREE.Mesh(new THREE.RingGeometry(6, 19, 6, 1), new THREE.MeshStandardMaterial({ color: 0x9ff5e0, roughness: 0.15, metalness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.2, depthWrite: false, emissive: 0x18c9a8, emissiveIntensity: 0.15 }));
  sail.position.z = 24; g.add(sail);
  for (const r of [19, 6]) { const h = new THREE.Mesh(new THREE.TorusGeometry(r, 0.14, 6, 6), lit); h.position.z = 24; g.add(h); }
  return g;
}
