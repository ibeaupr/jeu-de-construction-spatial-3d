// Boucle principale : rendu, caméra tactile, actions du joueur, lancement et voyage.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FX, FinalShader } from './fx.js';
import { Ambient } from './ambient.js';
import { Props } from './props.js';
import { finalChoice, whisper } from './story.js';
import { K, MODULES } from './data.js';
import { loadMeta, saveMeta, buyPerk, award } from './meta.js';
import * as S from './sim.js';
import * as UI from './ui.js';
import { Space, SUN_DIR } from './space.js';
import { ShipView, singerShip, loadModels } from './shipview.js';
import { initAudio, setSound, soundOn, setRumble, sfx } from './audio.js';

const $ = id => document.getElementById(id);
const SAVE_KEY = 'derniere-lumiere.save.v1';
const store = {
  load() { try { return S.migrate(JSON.parse(localStorage.getItem(SAVE_KEY))); } catch (e) { return null; } },
  save(s) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { /* stockage indisponible */ } },
  clear() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* idem */ } },
};

// ---------- Rendu ----------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const small = Math.min(innerWidth, innerHeight) < 500;
let pixelRatio = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 12000);
const space = new Space(renderer, scene, false);
const ship = new ShipView(scene);
ship.root.rotation.y = -0.5;

const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.7, 1.45);
composer.addPass(bloom); composer.addPass(new OutputPass());
const finalPass = new ShaderPass(FinalShader); composer.addPass(finalPass);
const fx = new FX(scene, camera, ship, space);
const ambient = new Ambient(scene, ship, space, fx);
const props = new Props(scene, ship, space);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pixelRatio); renderer.setSize(w, h, false);
  composer.setPixelRatio(pixelRatio); composer.setSize(w, h);
  camera.aspect = w / h; camera.fov = w < h ? 58 : 42; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
// Décale le centre de l'image pour que le vaisseau reste visible à côté des panneaux
function frameShip() {
  const w = innerWidth, h = innerHeight, wide = w >= 760;
  const titleUp = !$('title').hidden, panel = !$('hud').hidden && !$('panel').classList.contains('closed');
  let ox = 0, oy = 0;
  if (wide) ox = titleUp ? -w * 0.2 : panel ? -186 : 0;
  else oy = titleUp ? h * 0.24 : panel && $('place').hidden ? h * 0.16 : 0;
  if (ox || oy) camera.setViewOffset(w, h, ox, oy, w, h); else camera.clearViewOffset();
}

// ---------- Caméra : un doigt pour tourner, deux pour zoomer ----------
const cam = { theta: -0.49, phi: 0.98, r: 78, tr: 78, vt: 0, vp: 0, auto: true, shake: 0, look: new THREE.Vector3() };
const ptr = new Map(); let pinch = 0, moved = 0, downAt = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture?.(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 1) { moved = 0; downAt = performance.now(); } pinch = 0; cam.auto = false; });
canvas.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (ptr.size === 1) { moved += Math.abs(dx) + Math.abs(dy); cam.vt = -dx * 0.006; cam.vp = -dy * 0.006; cam.theta += cam.vt; cam.phi += cam.vp; }
  else if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) cam.tr *= pinch / d; pinch = d; moved = 99; }
});
const up = e => { if (!ptr.has(e.pointerId)) return; ptr.delete(e.pointerId); pinch = 0; if (!ptr.size && moved < 10 && performance.now() - downAt < 500 && e.type === 'pointerup') tap(e.clientX, e.clientY); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); cam.tr *= Math.exp(e.deltaY * 0.001); cam.auto = false; }, { passive: false });
function updateCamera(dt) {
  if (cam.auto) cam.theta += dt * 0.04;
  if (!ptr.size) { cam.theta += cam.vt; cam.phi += cam.vp; cam.vt *= 0.9; cam.vp *= 0.9; }
  cam.phi = THREE.MathUtils.clamp(cam.phi, 0.15, Math.PI - 0.15);
  const min = ship.radius * 0.6, max = ship.radius * 5;
  if (game.phase === 'yard' || game.phase === 'trip' || game.phase === 'title') cam.tr = THREE.MathUtils.clamp(cam.tr, min, max);
  cam.r += (cam.tr - cam.r) * Math.min(1, dt * 6);
  camera.position.setFromSphericalCoords(cam.r, cam.phi, cam.theta).add(cam.look);
  if (cam.shake) camera.position.add(new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(cam.shake));
  camera.lookAt(cam.look);
}

// ---------- État du jeu ----------
const meta = loadMeta();
const game = { phase: 'title', state: null, tab: 'build', placing: null, speed: 1, event: null, t: 0, seq: null, uiClock: 0, saveClock: 0, frames: [], singers: null, meta };
window.__game = game; game.dbg = { ship, camera, cam, space, S };     // pour les tests

const playing = () => game.phase === 'yard' || game.phase === 'trip';
function stats() { return S.shipStats(game.state); }
function refresh() {
  const s = game.state; if (!s || !playing()) return;
  const st = stats(), r = S.rates(s), closed = $('panel').classList.contains('closed');
  const r0 = ship.radius; ship.sync(s, st);
  if (ship.radius > r0) cam.tr *= ship.radius / r0;     // la caméra recule quand le vaisseau grandit
  if (s.phase === 'yard') space.setYard(s.L, s.assign, s.flags.earth, s.day < s.flags.stormUntil);
  UI.renderTop(s, st, r);
  UI.renderTabs(s.phase, game.tab, closed);
  UI.renderPanel(game.tab, s, st, r, game.placing);
  ship.showEngineering(game.tab === 'ship' && !closed);
  const sp = $('speed'); sp.textContent = game.speed ? `×${game.speed}` : 'Pause'; sp.classList.toggle('paused', !game.speed);
  $('mute').classList.toggle('off', !soundOn());
}
function setPlacing(type) {
  game.placing = type;
  if (type) {
    const free = S.freeSockets(game.state, type);
    if (!free.length) { UI.toast(MODULES[type].slot === 'radial' ? 'Aucun emplacement libre. Prolongez la poutre.' : 'Cet emplacement est déjà occupé.', 'warn'); sfx.deny(); game.placing = null; }
    else { ship.showSockets(free); $('place-text').textContent = `${MODULES[type].name} : touchez un emplacement orange`; }
  }
  if (!game.placing) ship.showSockets([]);
  $('place').hidden = !game.placing;
  refresh();
}
function start(state) {
  const trip = state.phase === 'trip';
  game.state = state; game.phase = state.phase; game.tab = trip ? 'board' : 'build'; game.speed = 1; game.event = null; game.placing = null;
  $('title').hidden = true; $('hud').hidden = false; $('caption').hidden = true; $('place').hidden = true;
  UI.closeModal(); $('modal').classList.remove('clear');
  $('panel').classList.remove('closed');
  ship.root.rotation.set(0, -0.5, 0); ship.root.position.set(0, 0, 0); ship.setThrust(0); ship.showSockets([]);
  if (game.singers) { scene.remove(game.singers); game.singers = null; }
  ambient.restore(); endCine(); game.final = null; game.whisperAt = game.t + 40;
  resetSpace();
  if (trip) { loadModels(['singer']); space.setYard(0.3, { mine: 0, ice: 0, harvest: 0 }, false, false); space.setCruise(1); space.setSky('trip'); cam.auto = true; }
  cam.look.set(0, 0, 0); cam.shake = 0;
  refresh(); cam.tr = ship.radius * 2.6;
}
function resetSpace() {
  space.setSky('yard'); space.setCruise(0); space.earth.visible = space.moon.visible = space.veil.visible = true;
  space.sun.scale.setScalar(1); space.earthU.uAlien.value = 0; space.earthLight.color.setHex(0x4f7fd0);
}
// Écran-titre : un vaisseau déjà avancé en décor, pour donner envie
function showTitle() {
  game.phase = 'title'; game.state = null;
  $('hud').hidden = true; $('title').hidden = false; UI.closeModal(); $('modal').classList.remove('clear'); ambient.restore(); endCine(); game.final = null;
  if (game.singers) { scene.remove(game.singers); game.singers = null; }
  const demo = S.newState(); demo.segs = 3; demo.day = 120; demo.L = S.lum(demo, 120); demo.fuel = 700;
  [['tank', 'r0_1'], ['tank', 'r0_3'], ['hab', 'r1_0'], ['hab', 'r1_2'], ['farm', 'r1_1'], ['reactor', 'r1_3'], ['rad', 'r2_0'], ['rad', 'r2_2'], ['recyc', 'r2_1'], ['antenna', 'r2_3'], ['engine', 't0'], ['engine', 't1'], ['engine', 't2'], ['shield', 'nose']]
    .forEach(([type, socket], i) => demo.mods.push({ id: 100 + i, type, socket, prog: 1, dmg: false, hp: 1 }));
  resetSpace(); ship.root.rotation.set(0, -0.5, 0); ship.setThrust(0); ship.showSockets([]); ship.showEngineering(false);
  game.demo = demo; ship.sync(demo, S.shipStats(demo)); space.setYard(demo.L, demo.assign, true, false);
  cam.r = cam.tr = ship.radius * 2.5; cam.look.set(0, 0, 0); cam.auto = true; cam.shake = 0;
  $('btn-continue').hidden = !store.load();
  $('btn-legacy').textContent = `Héritage${meta.points ? ` (${meta.points})` : ''}`;
}

// Code de sauvegarde : partie en cours et héritage, en texte à copier
function exportCode() {
  const data = { k: 'dl1', game: game.state && playing() ? game.state : store.load(), meta };
  return btoa(unescape(encodeURIComponent(JSON.stringify(data))));
}
function importCode(code) {
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(code.trim().replace(/\s+/g, '')))));
    if (!d || d.k !== 'dl1' || !d.meta) return null;
    Object.assign(meta, { points: 0, perks: {}, feats: {}, runs: 0, best: 0 }, d.meta); saveMeta(meta);
    const g = d.game ? S.migrate(d.game) : null;
    if (g) store.save(g);
    return { game: !!g };
  } catch (e) { return null; }
}

// Mise en scène des chapitres : bandes noires, caméra qui s'approche lentement
function beginCine() { if (game.cine) return; game.cine = { tr: cam.tr, auto: cam.auto }; document.body.classList.add('cine'); cam.tr *= 0.72; cam.auto = true; }
function endCine() { if (!game.cine) return; cam.tr = game.cine.tr; cam.auto = game.cine.auto; game.cine = null; document.body.classList.remove('cine'); }
// Les Chanteurs escortent le vaisseau une fois le contact établi
function escort() {
  const tr = game.state && game.state.trip;
  if (game.phase !== 'trip' || !tr || game.singers || !(tr.seen.contact || (game.state.story && game.state.story.seen.t_singers))) return;
  game.singers = singerShip(); game.singers.rotation.y = -0.5; game.singers.userData.fixed = new THREE.Vector3(-95, 42, -70); game.singers.position.set(-400, 160, -500); scene.add(game.singers);
}

// ---------- Toucher la scène ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function tap(x, y) {
  if (!playing() || UI.modalOpen()) return;
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ship.pick(ray); if (!hit) return;
  const s = game.state;
  if (hit.socket && game.placing) {
    const type = game.placing;
    if (S.startBuild(s, type, hit.socket)) { sfx.place(); UI.toast(`${MODULES[type].name} : chantier lancé.`); setPlacing(null); store.save(s); }
    else { sfx.deny(); UI.toast('Ressources insuffisantes.', 'warn'); setPlacing(null); }
  } else if (hit.modId) {
    const m = s.mods.find(m => m.id === hit.modId); if (m) { sfx.tap(); UI.moduleModal(s, m); }
  }
}

// ---------- Boutons ----------
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  initAudio();
  const s = game.state, a = b.dataset.act, d = b.dataset;
  if (d.tab) {
    const p = $('panel'), same = game.tab === d.tab && !p.classList.contains('closed');
    game.tab = d.tab; p.classList.toggle('closed', same); if (game.placing) setPlacing(null);
    sfx.tap(); refresh(); return;
  }
  switch (a) {
    case 'new': UI.newGameModal(meta); break;
    case 'start': meta.diff = d.diff; store.clear(); start(S.newState({ diff: d.diff, perks: { ...meta.perks } })); sfx.done(); break;
    case 'continue': { const sv = store.load(); if (sv) start(sv); else UI.newGameModal(meta); break; }
    case 'legacy': UI.legacyModal(meta); break;
    case 'save': UI.saveModal(exportCode()); break;
    case 'save-copy': { const t = $('save-out'); t.select(); (navigator.clipboard?.writeText(t.value) || Promise.reject()).then(() => UI.toast('Code copié.', 'good'), () => UI.toast('Copie refusée : sélectionnez le code et copiez-le à la main.', 'warn')); break; }
    case 'save-load': {
      const r = importCode($('save-in').value);
      if (!r) { UI.saveModal(exportCode(), 'Ce code n’est pas reconnu. Vérifiez qu’il est complet.'); break; }
      UI.closeModal(); showTitle(); UI.toast(r.game ? 'Sauvegarde chargée. Touchez Reprendre la partie.' : 'Héritage chargé.', 'good'); break;
    }
    case 'perk': if (buyPerk(meta, d.id)) sfx.done(); UI.legacyModal(meta); $('btn-legacy').textContent = `Héritage${meta.points ? ` (${meta.points})` : ''}`; break;
    case 'restart': $('fade').classList.add('on'); setTimeout(() => { showTitle(); $('fade').classList.remove('on'); }, 1200); break;
    case 'view': UI.closeModal(); break;
    case 'speed': game.speed = { 0: 1, 1: 3, 3: 8, 8: 0 }[game.speed]; sfx.tap(); refresh(); break;
    case 'mute': setSound(!soundOn()); refresh(); break;
    case 'segment': if (S.addSegment(s)) { sfx.place(); UI.toast('Poutre prolongée : 4 emplacements de plus.'); } refresh(); break;
    case 'pick': {
      const t = d.type;
      if (!S.canAfford(s, MODULES[t].cost)) { sfx.deny(); UI.toast(`Il manque des ressources pour : ${MODULES[t].name}.`, 'warn'); break; }
      sfx.tap(); setPlacing(game.placing === t ? null : t); break;
    }
    case 'cancel-place': setPlacing(null); break;
    case 'drone': if (S.moveDrone(s, d.task, +d.d)) sfx.tap(); refresh(); break;
    case 'buy-drone': if (S.buyDrone(s)) sfx.place(); refresh(); break;
    case 'tech': if (S.research(s, d.id)) { sfx.done(); UI.toast('Recherche aboutie.', 'good'); } refresh(); break;
    case 'ration': s.trip.ration = +d.v; sfx.tap(); refresh(); break;
    case 'births': s.trip.births = +d.v; sfx.tap(); refresh(); break;
    case 'auto': s.trip.auto = d.v === '1'; sfx.tap(); refresh(); break;
    case 'dest': s.dest = d.dest; sfx.tap(); refresh(); break;
    case 'launch': UI.launchModal(s); break;
    case 'giveup': finish('frozen', null); break;
    case 'go': UI.closeModal(); beginLaunch(); break;
    case 'close': UI.closeModal(); break;
    case 'upgrade': if (S.upgrade(s, +d.id)) { sfx.done(); UI.toast('Module amélioré.', 'good'); const v = ship.mods.get(+d.id); if (v) { const p = new THREE.Vector3(0, 5, 0); v.g.localToWorld(p); fx.built(p); } } else sfx.deny(); UI.closeModal(); refresh(); break;
    case 'service': if (S.service(s, +d.id)) { sfx.done(); UI.toast('Module remis en état.', 'good'); } else sfx.deny(); if (UI.modalOpen()) UI.closeModal(); refresh(); break;
    case 'demolish': S.demolish(s, +d.id); UI.closeModal(); refresh(); break;
    case 'choice': {
      if (game.final) {      // le dernier choix, en orbite
        const { fc, res } = game.final, kind = fc.kinds[+d.i]; game.final = null; UI.closeModal(); endCine();
        if (kind === 'choir') { ambient.dissolve(); sfx.song(); cam.tr *= 1.25; setTimeout(() => finish('choir', res), 9000); }
        else if (kind === 'bridge') { sfx.song(); setTimeout(() => finish('bridge', res), 2500); }
        else finish('barnard', res);
        break;
      }
      const ev = game.event; game.event = null; UI.closeModal(); endCine();
      if (ev) { S.resolve(s, ev, +d.i); if (ev.id === 'dustcloud' && +d.i === 0) { for (let i = 0; i < 4; i++) setTimeout(() => fx.impact(), i * 260); cam.shake = 0.8; } if (ev.id === 'final') { game.tab = 'ship'; $('panel').classList.remove('closed'); } }
      refresh(); break;
    }
  }
  if (s && playing() && game.state === s) store.save(s);
});

function pumpEvents() {
  const s = game.state;
  while (s.queue.length && !game.event) {
    const ev = s.queue.shift();
    if (ev.id === 'arrive') { beginArrival(); return; }
    if (ev.id === 'built') {
      sfx.done(); UI.toast('Construction terminée.', 'good');
      const v = ship.mods.get(ev.mod); if (v) { const p = new THREE.Vector3(0, v.type === 'engine' || v.type === 'shield' || v.type === 'sail' ? 0 : 5, 0); v.g.localToWorld(p); fx.built(p); }
      continue;
    }
    if (ev.id === 'dust') { fx.impact(); cam.shake = 0.5; continue; }
    if (ev.id === 'broke') { sfx.alert(); UI.toast(`Panne : ${ev.name}.`, 'warn'); continue; }
    const card = S.eventCard(s, ev); if (!card) continue;
    game.event = ev; if (game.placing) setPlacing(null);
    if (UI.modalOpen()) UI.closeModal();
    UI.eventModal(card);
    if (card.story) { beginCine(); sfx.mystery(); }
    else if (ev.id === 'signal' || ev.id === 'decoded' || ev.id === 'contact') sfx.song(); else sfx.alert();
  }
}

// ---------- Lancement, traversée, arrivée ----------
function caption(t) { const c = $('caption'); c.hidden = !t; c.textContent = t || ''; }
function beginLaunch() {
  const s = game.state, v = S.voyage(s);
  game.phase = 'launch'; game.seq = { t: 0, v, fail: v.st.gimbal > v.st.gimbalMax, step: 0 };
  setPlacing(null); $('hud').hidden = true; ship.showEngineering(false); ship.showSockets([]);
  cam.auto = false; cam.vt = cam.vp = 0;
  caption('Allumage');
}
function updateSequence(dt) {
  dt *= game.dbg.fast || 1;
  const q = game.seq; q.t += dt; const t = q.t;
  const p = THREE.MathUtils.smoothstep(t, 1, 4);
  ship.setThrust(p); setRumble(p); cam.shake = p * 0.25; cam.tr += dt * 6; cam.theta += dt * 0.05;
  if (t > 1 && !q.lit) { q.lit = true; const p = new THREE.Vector3(0, 0, -(ship.radius - 22) - 12); ship.root.localToWorld(p); fx.flash(p, 0xffc0d8, 90, 1500); fx.ring(p, 0xff8fb8, 80); fx.burst(p, 120, 0xffb0d0, 30); }
  if (t > 3.5 && q.step === 0) { q.step = 1; caption(''); }
  if (q.fail) {
    // Couple non compensé : τ = r × F fait basculer le vaisseau
    const w = Math.max(0, t - 3); ship.root.rotation.x += dt * w * w * 0.12 * Math.min(3, q.v.st.gimbal / q.v.st.gimbalMax);
    if (t > 8 && q.step < 2) { q.step = 2; $('fade').classList.add('on'); }
    if (t > 9.6) failLaunch();
  } else {
    space.setCruise(THREE.MathUtils.smoothstep(t, 4, 15) * 0.55);
    if (t > 14 && q.step < 2) { q.step = 2; $('fade').classList.add('on'); }
    if (t > 15.6) {
      const s = game.state; game.seq = null; setRumble(0.1);
      S.depart(s); start(s); store.save(s); $('fade').classList.remove('on');
      UI.toast('La traversée commence. Le vaisseau est entre vos mains.', 'good');
    }
  }
}
const q1 = x => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
function failLaunch() {
  const s = game.state, g = game.seq.v.st; game.seq = null;
  const e = s.mods.find(m => m.type === 'engine' && m.prog >= 1 && !m.dmg); if (e) e.dmg = true;
  s.fuel *= 0.9; S.logMsg(s, 'Mise à feu interrompue : poussée désaxée. Un moteur endommagé, 10 % du carburant perdu.', 'warn');
  setRumble(0); $('fade').classList.remove('on'); caption('');
  start(s); game.speed = 0; refresh();
  UI.modal(`<span class="tag crit">Mise à feu interrompue</span><h2>Le vaisseau part en vrille</h2><p>La ligne de poussée passait à ${q1(g.gimbal)}° du centre de masse, au-delà des ${g.gimbalMax}° que les tuyères savent compenser. Les moteurs ont été coupés à temps.</p><p>Un moteur est endommagé. Rééquilibrez les masses autour de la poutre, ou répartissez les moteurs de façon symétrique, avant de réessayer.</p><div class="choices"><button class="primary" data-act="close">Retour au chantier</button></div>`);
  sfx.alert(); store.save(s);
}
function beginArrival() {
  const s = game.state, res = S.arrival(s), kind = res.destId;
  game.phase = 'arrival'; $('hud').hidden = true; UI.closeModal(); setPlacing(null); $('hud').hidden = true;
  $('fade').classList.add('on'); store.clear();
  setTimeout(() => {
    space.setArrival(kind); space.setSky('end'); ship.setThrust(0); setRumble(0);
    if (game.singers) { scene.remove(game.singers); game.singers = null; }
    if (kind === 'barnard' && res.survivors > 0) { game.singers = singerShip(); game.singers.rotation.y = -0.5; game.singers.visible = false; scene.add(game.singers); sfx.song(); }
    cam.look.set(0, 0, 0); cam.tr = ship.radius * 3.4; cam.auto = false; cam.theta = Math.atan2(-SUN_DIR.x, -SUN_DIR.z) + 0.4; cam.phi = Math.acos(-SUN_DIR.y) - 0.12;
    $('fade').classList.remove('on');
  }, 1500);
  const fc = res.survivors > 0 && kind === 'barnard' ? finalChoice(s) : null;
  if (fc) setTimeout(() => { game.final = { fc, res }; UI.eventModal(fc); beginCine(); sfx.mystery(); }, 6500);
  else setTimeout(() => finish(kind, res), 7000);
}
function finish(kind, res) {
  const s = game.state;
  game.phase = 'end'; $('hud').hidden = true; store.clear();
  if (kind === 'frozen') { space.setYard(0.2, { mine: 0, ice: 0, harvest: 0 }, false, true); }
  const gain = award(meta, s, res, kind);
  $('modal').classList.add('clear'); UI.modal(UI.ending(s, res, kind, gain)); sfx.done();
}

// ---------- Boucle ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now; game.t += dt;
  frameShip();
  const s = game.state;
  if (playing() && s) {
    if (!UI.modalOpen() && game.speed) {
      if (game.phase === 'yard') {
        let days = dt * game.speed / K.DAY_SECONDS;
        while (days > 0 && !s.queue.length) { const d = Math.min(0.2, days); S.tick(s, d); days -= d; }
      } else {
        let years = dt * game.speed / K.YEAR_SECONDS;
        while (years > 0 && !s.queue.length) { const d = Math.min(0.02, years); S.tripTick(s, d); years -= d; }
        if (s.trip.pop < 1 && s.trip.sleepers < 1 && !s.queue.some(e => e.id === 'arrive')) s.queue.push({ id: 'arrive' });
      }
    }
    pumpEvents();
    escort();
    // Pensées de bord : la solitude se dit à voix basse
    if (game.phase === 'trip' && game.speed && !UI.modalOpen() && game.t > (game.whisperAt || 0)) { game.whisperAt = game.t + 50 + Math.random() * 50; UI.toast(whisper(s), 'whisper', 7000); sfx.whisper(); }
    game.uiClock += dt; if (game.uiClock > 0.25) { game.uiClock = 0; refresh(); }
    game.saveClock += dt; if (game.saveClock > 6 && playing()) { game.saveClock = 0; store.save(s); }
  } else if (game.seq && game.phase === 'launch') updateSequence(dt);
  else if (game.phase === 'title' && game.demo && ship.stale()) ship.sync(game.demo, S.shipStats(game.demo));
  if (game.phase !== 'launch') ship.root.rotation.z += dt * 0.03;
  space.update(dt, playing() ? game.speed : 1);
  ship.update(dt);
  updateCamera(dt);
  if (cam.shake && game.phase !== 'launch') cam.shake = Math.max(0, cam.shake - dt * 1.2);
  fx.update(dt, { L: space.sunU.uL.value, thrust: ship.thrust || 0, trip: game.phase === 'trip', speed: game.speed });
  ambient.update(dt, { trip: game.phase === 'trip', yard: game.phase === 'yard' || game.phase === 'title', speed: game.speed, wake: game.state && game.state.trip ? game.state.trip.wake : 0 });
  props.update(dt, { yard: game.phase === 'yard' || game.phase === 'title', trip: game.phase === 'trip', speed: game.speed, leaving: game.phase === 'launch' && game.seq ? THREE.MathUtils.smoothstep(game.seq.t, 2.5, 12) + 0.001 : 0 });
  finalPass.uniforms.uTime.value = game.t % 100;
  if (game.singers) {
    const g = game.singers, e = camera.matrixWorld.elements;
    const right = new THREE.Vector3(e[0], e[1], e[2]), upv = new THREE.Vector3(e[4], e[5], e[6]), fwd = new THREE.Vector3(-e[8], -e[9], -e[10]);
    if (g.userData.fixed) { g.position.lerp(g.userData.fixed, dt * 0.08); g.position.y += Math.sin(game.t * 0.4) * 0.02; }
    else if (!g.visible) {      // premier passage : ils arrivent du fond de l'image
      g.userData.tp = right.clone().multiplyScalar(-ship.radius * 1.7).addScaledVector(upv, ship.radius * 0.5);
      g.position.copy(g.userData.tp).addScaledVector(right, -160).addScaledVector(fwd, 260); g.visible = true;
    }
    if (!g.userData.fixed) g.position.lerp(g.userData.tp, dt * 0.3);
    g.children.forEach(c => { if (c.userData.spin) c.rotation.z += dt * c.userData.spin; });
  }
  composer.render(dt);
  adapt(dt);
}
// Qualité adaptative : si l'appareil peine, on réduit la résolution puis les ombres
function adapt(dt) {
  if (game.t < 3) return;
  game.frames.push(dt); if (game.frames.length < 90) return;
  const avg = game.frames.reduce((a, b) => a + b, 0) / game.frames.length; game.frames = [];
  if (avg > 0.03) {
    if (pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); resize(); }
    else if (space.sunLight.castShadow) space.sunLight.castShadow = false;
    else { bloom.enabled = false; finalPass.enabled = false; }
  }
}

// ---------- Démarrage ----------
function boot(data) {
  const saved = S.migrate(data);
  showTitle();
  if (saved) start(saved);
  requestAnimationFrame(frame);
  // Les modèles 3D détaillés arrivent après le premier affichage ; le vaisseau est alors reconstruit avec eux
  ship.loadModels().then(() => { props.build(); if (game.state && playing()) refresh(); else if (game.phase === 'title') showTitle(); });
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => (game.state && playing() ? game.state : {}));
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
