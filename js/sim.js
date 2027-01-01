// Simulation : état du jeu, économie, physique du vaisseau, traversée, événements.
// Aucun accès au DOM ni à three.js : tout l'état est du JSON simple.
import { K, CORE, SPINE, MODULES, DESTS, TECHS, DIFFS, UPGRADABLE, MAX_LEVEL } from './data.js';
import { dueBeat, beatCard, beatPick } from './story.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const has = (s, t) => !!s.tech[t];

export function newState(opts = {}) {
  const diff = DIFFS[opts.diff] ? opts.diff : 'normal', perks = opts.perks || {};
  const s = {
    v: 2, phase: 'yard', day: 0, L: 1, diff, perks,
    endDay: Math.round(K.END_DAY * DIFFS[diff].days) + (perks.sursis ? 40 : 0),
    alloy: 280 + (perks.stock ? 200 : 0), ice: 140 + (perks.stock ? 100 : 0), fuel: 0, crew: 12, lost: 0,
    sci: perks.savoir ? 60 : 0, tech: {},
    drones: 6 + (perks.drones ? 3 : 0), assign: { mine: 3 + (perks.drones ? 3 : 0), ice: 2, harvest: 1 },
    segs: 1, nextId: 1, mods: [],
    flags: { signal: false, decoded: false, decode: 0, earth: true, stormUntil: 0, stormHarvest: false, final: false },
    nextEvent: 18, queue: [], log: [], dest: 'alpha', trip: null, story: { seen: {} },
  };
  addMod(s, 'solar', 'r0_0', 1); addMod(s, 'solar', 'r0_2', 1);
  logMsg(s, 'Chantier orbital ouvert. Le Soleil a déjà perdu 1 % de son éclat.', 'info');
  return s;
}
// Les parties enregistrées avec la première version restent jouables
export function migrate(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.mods)) return null;
  if (s.v === 1) { s.v = 2; s.endDay = 330; s.diff = 'normal'; s.perks = {}; s.sci = 0; s.tech = {}; s.trip = null; }
  if (s.v !== 2) return null;
  for (const m of s.mods) if (m.hp === undefined) m.hp = 1;
  s.story ||= { seen: {} };
  return s.phase === 'yard' || s.phase === 'trip' ? s : null;
}

function addMod(s, type, socket, prog = 0) {
  const m = { id: s.nextId++, type, socket, prog, dmg: false, hp: 1 };
  s.mods.push(m); return m;
}
export function logMsg(s, text, kind = 'info') {
  const when = s.phase === 'trip' && s.trip ? `An ${Math.floor(s.trip.t) + 1}` : `J${Math.floor(s.day) + 1}`;
  s.log.unshift({ when, text, kind });
  if (s.log.length > 80) s.log.length = 80;
}

export function lum(s, day) { return Math.max(0.2, 1 - 0.75 * Math.pow(day / s.endDay, 1.25)); }

// ---------- Géométrie des points d'ancrage ----------
export function sockets(segs) {
  const out = [], z0 = (segs - 1) / 2 * K.SEG_LEN;
  for (let k = 0; k < segs; k++) {
    const z = z0 - k * K.SEG_LEN;
    for (let d = 0; d < 4; d++) {
      const a = d * Math.PI / 2 + (k % 2 ? Math.PI / 4 : 0);
      out.push({ id: `r${k}_${d}`, kind: 'radial', seg: k, pos: [Math.cos(a) * 1.7, Math.sin(a) * 1.7, z], dir: [Math.cos(a), Math.sin(a), 0], cm: 6.5 });
    }
  }
  const front = z0 + K.SEG_LEN / 2, back = z0 - (segs - 1) * K.SEG_LEN - K.SEG_LEN / 2;
  out.push({ id: 'collar', kind: 'collar', pos: [0, 0, front + 0.4], dir: [0, 0, 1], cm: 0 });
  out.push({ id: 'nose', kind: 'nose', pos: [0, 0, front + 7.2], dir: [0, 0, 1], cm: 1 });
  const t = [[0, 0], [3.6, 0], [-3.6, 0], [0, 3.6], [0, -3.6]];
  t.forEach((p, i) => out.push({ id: `t${i}`, kind: 'tail', pos: [p[0], p[1], back - 0.6], dir: [0, 0, -1], cm: 2.5 }));
  return out;
}
export function corePos(segs) { return [0, 0, (segs - 1) / 2 * K.SEG_LEN + K.SEG_LEN / 2 + 3.4]; }
const center = so => [so.pos[0] + so.dir[0] * so.cm, so.pos[1] + so.dir[1] * so.cm, so.pos[2] + so.dir[2] * so.cm];

// ---------- Bilan du vaisseau ----------
export function shipStats(s) {
  const socks = Object.fromEntries(sockets(s.segs).map(o => [o.id, o]));
  const trip = s.phase === 'trip', storm = !trip && s.day < s.flags.stormUntil;
  const sun = trip ? 0 : s.L * (storm ? 0.5 : 1);
  const light = has(s, 'alliages') ? 0.85 : 1, eco = (has(s, 'ecologie') ? 1.4 : 1) * (s.trip?.foodBoost ? 1.1 : 1);
  const st = { mass: 0, gen: CORE.power, deepGen: CORE.power, load: 0, heat: CORE.heat, heatBurn: 0, radArea: CORE.radArea,
    beds: CORE.beds, cryoBeds: 0, food: CORE.food, air: CORE.air, fuelCap: 0, thrust: 0, engines: 0, sci: CORE.sci, cargoCap: K.CARGO_BASE,
    shield: false, sail: false, antenna: false, workshop: false, obs: false, laser: false, hangar: false, gardens: 0, building: 0, damaged: 0,
    gimbalMax: has(s, 'cardan') ? 10 : K.GIMBAL_MAX, ve: K.VE * (has(s, 'tuyeres') ? 1.2 : 1) };
  let mx = 0, my = 0, mz = 0, M = 0;
  const add = (m, p) => { M += m; mx += m * p[0]; my += m * p[1]; mz += m * p[2]; };
  for (const m of s.mods) if (m.prog >= 1 && !m.dmg && MODULES[m.type].cargo) st.cargoCap += MODULES[m.type].cargo * levelMult(m);
  st.cargo = Math.min(s.alloy + s.ice, st.cargoCap);
  add(CORE.mass + s.crew * K.CREW_MASS + st.cargo, corePos(s.segs));
  add(s.segs * SPINE.mass * light, [0, 0, 0]);
  const tanks = [], eng = [];
  for (const m of s.mods) {
    const d = MODULES[m.type], so = socks[m.socket];
    if (!so) continue;
    if (m.prog < 1) { st.building++; continue; }
    const k = levelMult(m);
    add(d.mass * light * (1 + 0.25 * ((m.lvl || 1) - 1)), center(so));
    if (m.dmg) { st.damaged++; continue; }
    if (d.power > 0) { const p = d.power * k * (has(s, 'fusion') ? 1.5 : 1); st.gen += p; st.deepGen += p; }
    if (d.power < 0) st.load -= d.power;
    if (d.solar) st.gen += d.solar * k * sun;
    st.heat += d.heat || 0; st.heatBurn += d.heatBurn || 0;
    st.radArea += (d.radArea || 0) * k * (has(s, 'gouttes') ? 1.5 : 1);
    st.beds += (d.beds || 0) * k; st.cryoBeds += (d.cryoBeds || 0) * k;
    st.food += (d.food || 0) * k * eco; st.air += (d.air || 0) * k * eco; st.fuelCap += (d.fuelCap || 0) * k; st.sci += (d.sci || 0) * k;
    if (d.thrust) { st.thrust += d.thrust; st.engines++; eng.push(so.pos); }
    if (d.fuelCap) tanks.push(center(so));
    if (m.type === 'shield') st.shield = true;
    if (m.type === 'sail') st.sail = true;
    if (m.type === 'antenna') st.antenna = true;
    if (m.type === 'workshop') st.workshop = true;
    if (m.type === 'obs') st.obs = true;
    if (m.type === 'laser') st.laser = true;
    if (m.type === 'hangar') st.hangar = true;
    if (m.type === 'garden') st.gardens++;
  }
  st.food = Math.round(st.food); st.air = Math.round(st.air);
  st.dry = M;
  const fuel = Math.min(s.fuel, st.fuelCap);
  for (const p of tanks) add(fuel / tanks.length, p);
  st.mass = M; st.fuel = fuel;
  st.com = [mx / M, my / M, mz / M];
  st.net = st.gen - st.load;
  st.deepNet = st.deepGen - st.load;
  // Équilibre thermique d'un corps rayonnant : P = ε σ A T⁴
  const temp = q => Math.pow(q * 1e6 / (K.EMISSIVITY * K.SIGMA * st.radArea), 0.25);
  st.temp = temp(st.heat); st.tempBurn = temp(st.heat + st.heatBurn);
  // Poussée : la ligne de poussée doit passer par le centre de masse
  st.gimbal = 0; st.thrustPos = null;
  if (eng.length) {
    const e = [0, 0, 0]; eng.forEach(p => { e[0] += p[0] / eng.length; e[1] += p[1] / eng.length; e[2] += p[2] / eng.length; });
    st.thrustPos = e;
    const lat = Math.hypot(st.com[0] - e[0], st.com[1] - e[1]), ax = Math.max(0.1, st.com[2] - e[2]);
    st.gimbal = Math.atan2(lat, ax) * 180 / Math.PI;
  }
  const eff = Math.cos(Math.min(st.gimbal, 60) * Math.PI / 180);
  // Tsiolkovski : Δv = ve · ln(m0 / m1)
  st.dv = st.engines && fuel > 0 ? st.ve * Math.log(st.mass / st.dry) * eff : 0;
  st.accel = st.thrust * 1e6 / (st.mass * 1000);
  const mdot = st.thrust * 1e6 / (st.ve * K.C_MS);          // kg/s
  st.burnDays = mdot ? fuel * 1000 / mdot / 86400 : 0;
  st.supported = Math.floor(Math.min(st.beds, st.food, st.air));
  st.capacity = st.supported + st.cryoBeds;
  return st;
}

// Améliorations : niveau 1 à 3
export function levelMult(m) { return 1 + 0.5 * ((m.lvl || 1) - 1); }
export function canUpgrade(s, m) { return m.prog >= 1 && !m.dmg && UPGRADABLE.includes(m.type) && (m.lvl || 1) < MAX_LEVEL && canBuildNow(s); }
export function upgradeCost(m) { const c = MODULES[m.type].cost, k = 0.6 * (m.lvl || 1); return { alloy: Math.round((c.alloy || 0) * k), ice: Math.round((c.ice || 0) * k) }; }
export function upgrade(s, id) {
  const m = s.mods.find(m => m.id === id);
  if (!m || !canUpgrade(s, m) || !canAfford(s, upgradeCost(m))) return false;
  pay(s, upgradeCost(m)); m.lvl = (m.lvl || 1) + 1; logMsg(s, `${MODULES[m.type].name} amélioré au niveau ${m.lvl}.`, 'good'); return true;
}

// ---------- Plan de vol ----------
export function voyage(s, destId = s.dest) {
  const st = shipStats(s), d = DESTS[destId];
  const v = st.sail ? st.dv * 0.92 : st.dv / 2;         // sans voile, la moitié du Δv sert à freiner
  const years = v > 0 ? d.ly / v + st.burnDays / 365 : Infinity;
  const sleepers = Math.min(st.cryoBeds, Math.round(s.crew)), awake = Math.round(s.crew) - sleepers;
  const fLife = awake > 0 ? clamp(Math.min(st.food, st.air, st.beds) / awake, 0, 1) : 1;
  return { st, dest: d, destId, v, years, awake, sleepers, fLife };
}
export function launchCheck(s) {
  const st = shipStats(s), r = [];
  if (!st.engines) r.push('Aucun moteur opérationnel.');
  if (st.fuel <= 0) r.push('Aucun carburant dans les réservoirs.');
  if (s.crew <= 0) r.push('Personne à bord.');
  return { ok: r.length === 0, reasons: r };
}

// ---------- Actions du joueur ----------
export function canAfford(s, cost) { return (cost.alloy || 0) <= s.alloy && (cost.ice || 0) <= s.ice; }
function pay(s, cost) { s.alloy -= cost.alloy || 0; s.ice -= cost.ice || 0; }
export function unlocked(s, type) { return !MODULES[type].locked || s.flags.decoded; }
export function freeSockets(s, type) {
  const used = new Set(s.mods.map(m => m.socket));
  return sockets(s.segs).filter(o => o.kind === MODULES[type].slot && !used.has(o.id));
}
export function canBuildNow(s) { return s.phase === 'yard' || (s.phase === 'trip' && shipStats(s).workshop); }
export function startBuild(s, type, socket) {
  const d = MODULES[type];
  if (!canBuildNow(s) || !unlocked(s, type) || !canAfford(s, d.cost)) return null;
  if (!freeSockets(s, type).some(o => o.id === socket)) return null;
  pay(s, d.cost); return addMod(s, type, socket, 0);
}
export function addSegment(s) {
  if (!canBuildNow(s) || s.segs >= K.MAX_SEGS || !canAfford(s, SPINE.cost)) return false;
  pay(s, SPINE.cost); s.segs++; return true;
}
export function demolish(s, id) {
  const i = s.mods.findIndex(m => m.id === id); if (i < 0) return;
  const d = MODULES[s.mods[i].type];
  s.alloy += Math.round((d.cost.alloy || 0) * 0.5); s.ice += Math.round((d.cost.ice || 0) * 0.5);
  s.mods.splice(i, 1);
}
// Réparer un module en panne, ou l'entretenir avant qu'il ne lâche
export function serviceCost(s, m) { return s.phase === 'trip' ? (m.dmg ? 16 : 8) : 40; }
export function canService(m) { return m.prog >= 1 && (m.dmg || m.hp < 0.8); }
export function service(s, id) {
  const m = s.mods.find(m => m.id === id);
  if (!m || !canService(m) || s.alloy < serviceCost(s, m)) return false;
  s.alloy -= serviceCost(s, m); m.dmg = false; m.hp = 1; return true;
}
export const DRONE_COST = 35;
export function buyDrone(s) {
  if (s.alloy < DRONE_COST || s.drones >= 40) return false;
  s.alloy -= DRONE_COST; s.drones++; s.assign.mine++; return true;
}
export function moveDrone(s, task, delta) {
  const idle = s.drones - s.assign.mine - s.assign.ice - s.assign.harvest;
  if (delta > 0 && idle <= 0) return false;
  if (delta < 0 && s.assign[task] <= 0) return false;
  s.assign[task] += delta; return true;
}
export function research(s, id) {
  const t = TECHS[id]; if (!t || s.tech[id] || s.sci < t.cost) return false;
  s.sci -= t.cost; s.tech[id] = 1; logMsg(s, `Recherche aboutie : ${t.name}.`, 'good'); return true;
}
export function rates(s) {
  const e = s.flags.earth ? clamp((s.L - 0.55) / 0.45, 0, 1) : 0;
  const storm = s.day < s.flags.stormUntil;
  const hv = storm ? (s.flags.stormHarvest ? 2 : 0) : 1, y = has(s, 'drones2') ? 1.3 : 1;
  return {
    earthAlloy: s.flags.earth ? 3 + 6 * e : 0, earthIce: s.flags.earth ? 1 + 2.5 * e : 0, earthCrew: s.flags.earth ? (s.mods.some(m => m.type === 'hangar' && m.prog >= 1 && !m.dmg) ? 6.4 : 3.2) : 0,
    mine: s.assign.mine * 2.1 * y, ice: s.assign.ice * 2.8 * y,
    harvest: s.assign.harvest * 4 * (1 + 2.5 * (1 - s.L)) * hv * y,
    loss: (storm && s.flags.stormHarvest ? 0.05 : 0.005) / (has(s, 'blindage') ? 2.5 : 1),
  };
}

// ---------- Chantier : avance du temps ----------
export function tick(s, dt, rnd = Math.random) {
  if (s.phase !== 'yard' || s.queue.length || s.flags.final) return;
  s.day += dt; s.L = lum(s, s.day);
  const st = shipStats(s), r = rates(s);
  s.alloy += (r.earthAlloy + r.mine) * dt;
  s.ice += (r.earthIce + r.ice) * dt;
  s.fuel = Math.min(st.fuelCap, s.fuel + r.harvest * dt);
  if (st.net >= 0) s.sci += st.sci * dt;
  // Pertes de drones près du Soleil
  if (s.assign.harvest > 0 && r.harvest > 0 && rnd() < r.loss * s.assign.harvest * dt) {
    s.assign.harvest--; s.drones--; s.lost++;
    logMsg(s, 'Un drone moissonneur ne répond plus. Englouti par le Voile.', 'warn');
  }
  progressBuilds(s, dt, st.net >= 0 ? 1 : 0.5);
  // Embarquement
  if (s.crew < st.capacity && r.earthCrew) s.crew = Math.min(st.capacity, s.crew + r.earthCrew * dt);
  if (s.crew > st.capacity + 0.5) s.crew = Math.max(st.capacity, s.crew - 2 * dt);
  // Décodage du signal
  if (s.flags.signal && !s.flags.decoded && st.antenna && st.net >= 0) {
    s.flags.decode = Math.min(1, s.flags.decode + dt / (s.perks.ecoute ? 12 : 24));
    if (s.flags.decode >= 1) { s.flags.decoded = true; s.dest = 'barnard'; s.queue.push({ id: 'decoded' }); }
  }
  scripted(s, rnd);
}
function progressBuilds(s, days, speed) {
  for (const m of s.mods) if (m.prog < 1) {
    m.prog = Math.min(1, m.prog + days * speed / MODULES[m.type].build);
    if (m.prog >= 1) { logMsg(s, `${MODULES[m.type].name} : construction terminée.`, 'good'); s.queue.push({ id: 'built', silent: true, mod: m.id }); }
  }
}

function scripted(s, rnd) {
  const f = s.flags;
  if (!s.queue.length) { const b = dueBeat(s); if (b) { s.queue.push({ id: 'story', beat: b }); return; } }
  if (!f.signal && s.L < 0.93) { f.signal = true; s.queue.push({ id: 'signal' }); }
  if (f.earth && s.L < 0.55) { f.earth = false; s.queue.push({ id: 'freeze' }); }
  if (!f.final && s.L <= 0.2501) { f.final = true; s.queue.push({ id: 'final' }); }
  if (f.stormUntil && s.day >= f.stormUntil) { f.stormUntil = 0; f.stormHarvest = false; logMsg(s, 'La tempête de noctiles s’éloigne.', 'info'); }
  if (s.day >= s.nextEvent && !f.final) {
    s.nextEvent = s.day + 24 + rnd() * 16;
    const pool = ['storm'];
    if (s.day > 60) pool.push('meteor');
    if (f.earth) pool.push('gift', 'gift');
    const id = f.firstGift ? pool[Math.floor(rnd() * pool.length)] : 'gift';
    f.firstGift = true;
    if (id === 'meteor') {
      const c = s.mods.filter(m => m.prog >= 1 && !m.dmg);
      if (!c.length) return;
      const m = c[Math.floor(rnd() * c.length)]; m.dmg = true;
      s.queue.push({ id: 'meteor', mod: m.id, name: MODULES[m.type].name });
    } else s.queue.push({ id });
  }
}

// ---------- Traversée ----------
export function depart(s) {
  const v = voyage(s), st = v.st;
  const k = s.alloy + s.ice > st.cargoCap ? st.cargoCap / (s.alloy + s.ice) : 1;      // ce qui ne tient pas en soute reste à quai
  s.alloy *= k; s.ice *= k;
  s.trip = { t: 0, years: v.years, v: v.v, dest: v.destId, sail: st.sail, pop: v.awake, sleepers: v.sleepers, start: v.awake + v.sleepers, startAwake: v.awake,
    wake: 0, morale: 70, ration: 1, births: 1, auto: st.workshop, dead: 0, born: 0, nextEvent: 2 + 3 * Math.random(), seen: {}, dustAt: 0, foodBoost: false, school: false, departDay: Math.floor(s.day) + 1 };
  s.phase = 'trip'; s.queue = []; s.fuel = 0;
  logMsg(s, `Départ pour ${v.dest.name}. ${Math.round(v.years)} ans de route.`, 'signal');
}
export function wearRate(s, st) {
  return 0.036 * DIFFS[s.diff].wear * (has(s, 'automates') ? 0.6 : 1) * (st.workshop ? 0.7 : 1) * (s.perks.coque ? 0.8 : 1) * (s.trip.school ? 0.9 : 1);
}
export function tripTick(s, dt, rnd = Math.random) {
  if (s.phase !== 'trip' || s.queue.length) return;
  const tr = s.trip; let st = shipStats(s);
  // Usure et pannes
  const w = wearRate(s, st);
  for (const m of s.mods) if (m.prog >= 1 && !m.dmg) {
    m.hp -= w * (MODULES[m.type].wear ?? 1) * dt * (0.6 + 0.8 * rnd());
    if (m.hp <= 0.3) {
      if (tr.auto && st.workshop && m.type !== 'workshop' && s.alloy >= 16) { s.alloy -= 16; m.hp = 1; }
      else { m.dmg = true; logMsg(s, `Panne : ${MODULES[m.type].name}.`, 'warn'); s.queue.push({ id: 'broke', silent: true, name: MODULES[m.type].name }); }
    }
  }
  st = shipStats(s);
  progressBuilds(s, dt / K.BUILD_YEARS, st.deepNet >= 0 ? 1 : 0.5);
  if (st.deepNet >= 0) s.sci += st.sci * dt / K.BUILD_YEARS * 0.15;
  // Énergie, vivres, air, eau
  const pr = st.load > 0 ? clamp(st.deepGen / st.load, 0, 1) : 1;
  s.ice = Math.max(0, s.ice - tr.pop * 0.012 * dt);
  const dry = s.ice <= 0 ? 0.7 : 1;
  const cap = Math.min(st.food, st.air) * pr * dry / tr.ration;
  let died = 0;
  if (tr.pop > cap) died += (tr.pop - cap) * Math.min(1, 0.5 * dt);
  // Démographie
  const base = [-0.008, 0.004, 0.016][tr.births] - (has(s, 'medecine') ? 0 : 0.002);
  const grow = tr.pop * (tr.pop >= st.beds && base > 0 ? 0 : base) * dt * (0.5 + tr.morale / 100);
  if (grow > 0) tr.born += grow; else died -= grow;
  tr.pop = Math.max(0, tr.pop + Math.max(0, grow) - died); tr.dead += died;
  // Dormeurs
  if (tr.sleepers > st.cryoBeds * pr) { const l = (tr.sleepers - st.cryoBeds * pr) * Math.min(1, 0.3 * dt); tr.sleepers -= l; tr.dead += l; }
  // Moral
  const target = 62 + Math.min(2, st.gardens) * 6 + (tr.ration - 1) * 60 - (tr.pop > st.beds ? 15 : 0) - (tr.births === 0 ? 6 : 0) - st.damaged * 2 - (died > 0.02 * tr.pop * dt ? 20 : 0) - (s.ice <= 0 ? 10 : 0);
  tr.morale = clamp(tr.morale + (target - tr.morale) * Math.min(1, 0.25 * dt), 0, 100);
  // Poussière interstellaire
  if (rnd() < 0.22 * Math.pow(tr.v / 0.05, 2) * dt * (st.obs ? 0.5 : 1) * (st.laser ? 0.34 : 1) * (s.story.aube === 'trust' ? 0.5 : 1)) dust(s, rnd);
  // Le Voile gagne du terrain une fois qu'on sait qu'il suit
  if (tr.wake > 0 && tr.wake < 1) tr.wake = Math.min(1, tr.wake + dt / (tr.years * 0.3));
  if (tr.wake >= 2) tr.wake = Math.min(3, tr.wake + dt * 0.25);
  // Événements
  tr.t += dt;
  if (tr.t >= tr.years) { s.queue.push({ id: 'arrive' }); return; }
  { const b = dueBeat(s); if (b) { s.queue.push({ id: 'story', beat: b }); return; } }
  if (tr.morale < 25 && !tr.seen.mutiny && tr.t > 4) { tr.seen.mutiny = 1; s.queue.push({ id: 'mutiny' }); }
  else if (tr.t >= tr.nextEvent && tr.years - tr.t > 2) {
    tr.nextEvent = tr.t + 3.5 + rnd() * 4;
    const st2 = shipStats(s);
    const pool = ['rogue', 'plague', 'birth', 'cult', 'prodigy', 'derelict', 'mutiny'].filter(e => !tr.seen[e]);
    if (!tr.seen.leak && s.mods.some(m => m.type === 'reactor' && m.prog >= 1)) pool.push('leak');
    if (!tr.seen.cryofail && tr.sleepers > 60) pool.push('cryofail');
    if (!tr.seen.contact && s.flags.decoded && tr.t > tr.years * 0.35) pool.push('contact', 'contact');
    if (!pool.length) tr.nextEvent += 5;       // les grands événements sont passés : la route devient plus calme
    pool.push('dustcloud');
    const id = pool[Math.floor(rnd() * pool.length)];
    tr.seen[id] = 1; s.queue.push({ id, shield: st2.shield });
  }
}
function dust(s, rnd) {
  const sh = s.mods.find(m => m.type === 'shield' && m.prog >= 1 && !m.dmg);
  if (sh) { sh.hp -= 0.1; s.queue.push({ id: 'dust', silent: true }); return; }
  const c = s.mods.filter(m => m.prog >= 1 && !m.dmg); if (!c.length) return;
  const m = c[Math.floor(rnd() * c.length)]; m.dmg = true;
  const d = s.trip.pop * 0.02; s.trip.pop -= d; s.trip.dead += d;
  logMsg(s, `Impact de poussière : ${MODULES[m.type].name} perforé, ${Math.round(d)} morts.`, 'warn');
  s.queue.push({ id: 'broke', silent: true, name: MODULES[m.type].name });
}
// Bilan à l'arrivée
export function arrival(s) {
  const tr = s.trip, st = shipStats(s);
  let pop = tr.pop, note = '';
  if (tr.sail && !st.sail) { pop *= 0.75; note = 'La voile-miroir était hors service : freinage de fortune, un quart des éveillés n’y a pas survécu.'; }
  if (!tr.sail && !st.engines) { pop *= 0.6; note = 'Aucun moteur en état pour freiner : mise en orbite violente.'; }
  return { destId: tr.dest, years: tr.years, survivors: Math.round(pop + tr.sleepers), awake: Math.round(pop), sleepers: Math.round(tr.sleepers),
    start: tr.start, startAwake: tr.startAwake, dead: Math.round(tr.dead), born: Math.round(tr.born), note, sailUsed: tr.sail };
}

// ---------- Cartes d'événements ----------
// img : illustration ; chaque choix renvoie vers resolve().
export function eventCard(s, ev) {
  if (ev.id === 'story') return beatCard(s, ev.beat);
  const C = (img, tag, title, text, choices) => ({ img, tag, title, text, choices });
  switch (ev.id) {
    case 'signal': return C('signal', 'Anomalie', 'Le Voile chante', 'Les capteurs relèvent une modulation régulière dans la lumière que renvoient les noctiles. Trois notes, une pause, cinq notes. Aucun phénomène naturel ne compte ainsi.\n\nConstruisez une Antenne pour écouter.', ['Compris']);
    case 'decoded': return C('decoded', 'Signal décodé', 'N’allez pas vers Alpha', 'Le message vient de 61 du Cygne. D’autres que nous ont vu leur étoile s’éteindre, et ils nous ont précédés.\n\nIls disent trois choses. Alpha du Centaure est déjà voilée. Les éruptions de l’étoile de Barnard brûlent les noctiles. Et voici comment tisser une voile qui freine sur la lumière.\n\nNouveaux plans : Voile-miroir et Dortoir cryogénique. Destination conseillée : étoile de Barnard.', ['Changer de cap']);
    case 'freeze': return C('freeze', 'Terre', 'Le dernier lancement', 'Les pas de tir sont pris par la glace. Plus aucune navette ne montera : ni alliage, ni glace, ni passagers.\n\nLe chantier ne peut plus compter que sur ses drones.', ['Continuer']);
    case 'final': return C('final', 'Alerte', 'Le Voile atteint l’orbite', 'Le front des noctiles sera sur nous dans quelques heures. Tout ce qui reste ici sera dévoré.\n\nIl faut partir maintenant, avec ce qui est prêt.', ['Ouvrir le plan de vol']);
    case 'gift': return C('gift', 'Terre', 'Un dernier lanceur', 'Les ingénieurs de Kourou ont remis en état une fusée lourde. Une seule cargaison. À vous de choisir ce qu’elle emporte.', ['150 t d’alliage', '110 t de glace', '3 drones']);
    case 'storm': return C('storm', 'Voile', 'Tempête de noctiles', 'Un bras dense du Voile va balayer l’orbite pendant dix jours. Les panneaux solaires perdront la moitié de leur rendement.\n\nLa moisson y serait deux fois plus riche, et bien plus dangereuse pour les drones.', ['Rappeler les moissonneurs', 'Moissonner dans la tempête']);
    case 'meteor': return C('meteor', 'Impact', 'Micrométéorite', `Un éclat a traversé : ${ev.name}. Le module est hors service tant qu’il n’est pas réparé. Touchez-le dans la vue 3D pour envoyer une équipe.`, ['Compris']);
    // --- Traversée
    case 'rogue': return C('rogue', 'Détection', 'Une planète errante', 'Un monde de glace sans étoile croise notre route. Freiner pour y envoyer les navettes coûterait trois ans de voyage, mais ses glaces et ses métaux sont à portée.', ['Freiner et miner (+3 ans)', 'Poursuivre']);
    case 'mutiny': return C('mutiny', 'Coursives', 'Les ponts inférieurs se soulèvent', 'Des années de rationnement et de pannes ont eu raison de la patience. Une foule bloque l’accès à la passerelle et exige de meilleures rations.', ['Céder : rations généreuses', 'Tenir bon']);
    case 'plague': return C('plague', 'Infirmerie', 'La fièvre des coursives', 'Un virus a muté dans l’air recyclé. Il se propage de pont en pont.', ['Quarantaine stricte', 'Laisser circuler, soigner au mieux']);
    case 'birth': return C('birth', 'Générations', 'Ceux qui n’ont jamais vu la Terre', 'La première génération née en route arrive à l’âge d’apprendre. Ils demandent ce qu’était la pluie. Que leur enseigner d’abord ?', ['La Terre, pour se souvenir', 'Le vaisseau, pour tenir']);
    case 'leak': return C('leak', 'Salle des machines', 'Fuite au réacteur', 'Une conduite de refroidissement a cédé. On peut purger le circuit en sacrifiant de la glace, ou envoyer une équipe colmater à chaud.', ['Purger (60 t de glace)', 'Colmater à chaud']);
    case 'cult': return C('cult', 'Soute', 'Les Nostalgiques', 'Un mouvement grandit autour d’une fresque de la Terre bleue. Ils veulent faire demi-tour. La Terre n’existe plus, mais le leur dire de front les briserait.', ['Ouvrir un grand débat (+1 an)', 'Interdire les rassemblements']);
    case 'contact': return C('contact', 'Contact', 'Les Chanteurs nous escortent', 'Un vaisseau de cristal vole à notre hauteur depuis des semaines. Il émet trois notes, une pause, cinq notes, puis autre chose : un flux de données, et une mélodie. Nous ne pouvons recevoir les deux.', ['Recevoir leurs plans de réparation', 'Écouter leur chant']);
    case 'cryofail': return C('cryofail', 'Dortoirs', 'Les caissons faiblissent', 'Une rangée de caissons perd son froid. On peut réveiller cinquante dormeurs avant qu’il ne soit trop tard, s’il y a de quoi les nourrir, ou détourner de l’énergie des ponts habités.', ['Réveiller 50 dormeurs', 'Détourner l’énergie']);
    case 'prodigy': return C('prodigy', 'Atelier', 'Une idée de seize ans', 'Une apprentie a repris les plans d’origine et y a trouvé deux améliorations. L’équipe n’a le temps d’en mener qu’une.', ['Serres plus denses (vivres +10 %)', 'Trajectoire affinée (−4 ans)']);
    case 'derelict': return C('dust', 'Détection', 'Une épave sur la route', 'Un objet métallique dérive devant nous : une sonde terrestre lancée il y a des siècles, muette depuis longtemps. Elle porte un disque doré.', ['La récupérer (+120 alliage)', 'La laisser poursuivre sa route']);
    case 'dustcloud': return C('dust', 'Route', 'Nuage de poussière dense', ev.shield ? 'Les télescopes voient un banc de poussière droit devant. Le bouclier peut encaisser, mais il en sortira abîmé.' : 'Les télescopes voient un banc de poussière droit devant. Sans bouclier, la traversée sera meurtrière.', ['Traverser', 'Contourner (+2 ans)']);
  }
  return null;
}
export function resolve(s, ev, choice, rnd = Math.random) {
  const tr = s.trip, kill = f => { const d = tr.pop * f; tr.pop -= d; tr.dead += d; return Math.round(d); };
  const mor = d => { tr.morale = clamp(tr.morale + d, 0, 100); };
  const breakOne = () => { const c = s.mods.filter(m => m.prog >= 1 && !m.dmg); if (c.length) c[Math.floor(rnd() * c.length)].dmg = true; };
  if (ev.id === 'story') { logMsg(s, beatPick(s, ev.beat, choice, rnd), 'signal'); return; }
  switch (ev.id) {
    case 'signal': logMsg(s, 'Une modulation artificielle détectée dans le Voile.', 'signal'); break;
    case 'decoded': logMsg(s, 'Signal décodé. Cap sur l’étoile de Barnard. Nouveaux plans disponibles.', 'signal'); break;
    case 'freeze': logMsg(s, 'La Terre ne lance plus rien. Le chantier est seul.', 'warn'); break;
    case 'final': logMsg(s, 'Le Voile atteint l’orbite terrestre.', 'warn'); break;
    case 'gift':
      if (choice === 0) s.alloy += 150; else if (choice === 1) s.ice += 110; else { s.drones += 3; s.assign.mine += 3; }
      logMsg(s, 'Cargaison de Kourou réceptionnée.', 'good'); break;
    case 'storm':
      s.flags.stormUntil = s.day + 10; s.flags.stormHarvest = choice === 1;
      logMsg(s, choice === 1 ? 'Les moissonneurs plongent dans la tempête.' : 'Moissonneurs rappelés pour dix jours.', 'warn'); break;
    case 'meteor': logMsg(s, `Impact sur ${ev.name}. Réparation nécessaire.`, 'warn'); break;
    case 'rogue':
      if (choice === 0) { const h = shipStats(s).hangar ? 2 : 1; tr.years += 3; s.ice += 250 * h; s.alloy += 150 * h; logMsg(s, `Escale sur la planète errante : +${250 * h} glace, +${150 * h} alliage, trois ans perdus.`, 'good'); }
      else logMsg(s, 'La planète errante s’éloigne dans le noir.', 'info'); break;
    case 'mutiny':
      if (choice === 0) { tr.ration = 1.2; mor(22); logMsg(s, 'Rations généreuses accordées. Le calme revient.', 'info'); }
      else if (rnd() < 0.5) { mor(8); logMsg(s, 'La passerelle a tenu bon. La foule s’est dispersée.', 'info'); }
      else { const d = kill(0.04); breakOne(); mor(-8); logMsg(s, `Émeute : ${d} morts, un module saccagé.`, 'warn'); } break;
    case 'plague': {
      const k = has(s, 'medecine') ? 0.5 : 1;
      if (choice === 0) { const d = kill(0.02 * k); mor(-15); logMsg(s, `Quarantaine : ${d} morts, des mois d’enfermement.`, 'warn'); }
      else { const d = kill(0.08 * k); logMsg(s, `L’épidémie a fait ${d} morts avant de s’éteindre.`, 'warn'); } break;
    }
    case 'birth':
      if (choice === 0) { mor(12); logMsg(s, 'Les enfants apprennent la pluie, les forêts, les villes.', 'good'); }
      else { tr.school = true; logMsg(s, 'Chaque enfant apprend un métier du bord. Usure −10 %.', 'good'); } break;
    case 'leak':
      if (choice === 0 && s.ice >= 60) { s.ice -= 60; logMsg(s, 'Circuit purgé. Le réacteur repart.', 'info'); }
      else { const d = Math.min(Math.round(tr.pop), 6); tr.pop -= d; tr.dead += d; mor(-6); logMsg(s, `Colmatage à chaud : ${d} techniciens irradiés.`, 'warn'); } break;
    case 'cult':
      if (choice === 0) { tr.years += 1; mor(10); logMsg(s, 'Le débat a duré des mois. Le cap est maintenu, d’un commun accord.', 'good'); }
      else { mor(-14); logMsg(s, 'Rassemblements interdits. La fresque a été recouverte.', 'warn'); } break;
    case 'contact':
      tr.answered = true;
      if (choice === 0) { for (const m of s.mods) if (m.prog >= 1) { m.hp = 1; m.dmg = false; } logMsg(s, 'Plans des Chanteurs appliqués : tous les modules remis à neuf.', 'signal'); }
      else { mor(30); logMsg(s, 'Le chant a été diffusé sur tous les ponts. Personne n’a parlé pendant une heure.', 'signal'); } break;
    case 'cryofail':
      if (choice === 0) { const n = Math.min(50, tr.sleepers); tr.sleepers -= n; tr.pop += n; logMsg(s, `${Math.round(n)} dormeurs réveillés.`, 'info'); }
      else { mor(-10); logMsg(s, 'Énergie détournée vers les dortoirs. Les ponts habités ont froid.', 'info'); } break;
    case 'prodigy':
      if (choice === 0) { tr.foodBoost = true; logMsg(s, 'Serres réaménagées : vivres +10 %.', 'good'); }
      else { tr.years = Math.max(tr.t + 1, tr.years - 4); logMsg(s, 'Trajectoire affinée : quatre ans gagnés.', 'good'); } break;
    case 'derelict':
      if (choice === 0) { s.alloy += 120; logMsg(s, 'La vieille sonde a été démontée. Le disque doré est exposé au réfectoire.', 'good'); }
      else { mor(6); logMsg(s, 'La sonde continue son voyage. Tout le bord l’a regardée passer.', 'info'); } break;
    case 'dustcloud':
      if (choice === 1) { tr.years += 2; logMsg(s, 'Nuage contourné : deux ans de plus.', 'info'); }
      else {
        const sh = s.mods.find(m => m.type === 'shield' && m.prog >= 1 && !m.dmg);
        if (sh) { sh.hp -= 0.4; if (sh.hp <= 0.3) sh.dmg = true; logMsg(s, 'Le bouclier a encaissé le nuage. Il est criblé.', 'warn'); }
        else { breakOne(); breakOne(); const d = kill(0.06); logMsg(s, `Traversée du nuage sans bouclier : ${d} morts, deux modules perforés.`, 'warn'); }
      } break;
  }
}

// Prochain conseil affiché au joueur
export function advice(s) {
  const st = shipStats(s), hasM = t => s.mods.some(m => m.type === t);
  if (s.phase === 'trip') {
    const tr = s.trip;
    if (st.damaged) return 'Un module est en panne. Touchez-le dans la vue 3D ou ouvrez Systèmes pour le réparer.';
    if (tr.pop > Math.min(st.food, st.air)) return 'Trop de bouches pour les serres ou les recycleurs. Réparez, rationnez ou freinez les naissances.';
    if (st.deepNet < 0) return 'Déficit d’énergie : vivres et air s’en ressentent. Réparez un réacteur ou démontez un module gourmand.';
    if (tr.morale < 35) return 'Le moral s’effondre. Des rations plus généreuses aideraient, si les serres suivent.';
    if (s.alloy < 40) return 'Presque plus de pièces en soute. Démonter un module inutile en rend la moitié.';
    if (s.ice < 20) return 'La glace s’épuise : sans eau d’appoint, l’air et les vivres baisseront.';
    return 'Le vaisseau tient son cap. Entretenez les modules avant qu’ils ne lâchent.';
  }
  if (st.damaged) return 'Un module est endommagé. Touchez-le dans la vue 3D pour le réparer.';
  if (!hasM('tank')) return 'Construisez un Réservoir : sans lui, la moisson de noctiles est perdue.';
  if (!hasM('engine')) return 'Posez un Moteur à l’arrière du vaisseau.';
  if (st.net < 0) return 'Énergie insuffisante : chantiers et laboratoires tournent au ralenti. Ajoutez un Réacteur ou des panneaux.';
  if (st.temp > K.T_MAX) return 'Les radiateurs saturent. Ajoutez un Radiateur.';
  if (s.flags.signal && !hasM('antenna')) return 'Construisez une Antenne pour écouter le signal du Voile.';
  if (st.gimbal > st.gimbalMax) return 'Le vaisseau est déséquilibré : répartissez les masses autour de la poutre.';
  if (!hasM('lab')) return 'Un Laboratoire ouvre la recherche : moteurs, réacteurs, drones, tout peut être amélioré.';
  if (Object.keys(TECHS).some(t => !s.tech[t] && TECHS[t].cost <= s.sci)) return 'Une recherche est finançable. Ouvrez l’onglet Labo.';
  if (st.capacity <= s.crew + 1 && s.flags.earth) return 'Plus de place à bord. Habitat, Serre et Recycleur vont ensemble.';
  if (!hasM('shield')) return 'Sans Bouclier à l’avant, la poussière interstellaire fera des morts.';
  if (st.deepNet < 0) return 'Loin du Soleil, les panneaux ne donnent rien. Prévoyez des Réacteurs pour le voyage.';
  if (!hasM('workshop')) return 'Un Atelier réduit l’usure en route et permet de réparer et de construire pendant la traversée.';
  if (st.cargo < 200) return 'Les pièces et la glace en soute seront vos seules réserves en route. Une Soute en emporte 400 t.';
  if (st.fuel < st.fuelCap * 0.9) return 'Remplissez les réservoirs : affectez des drones à la moisson du Voile.';
  return 'Le vaisseau peut partir. Plus de carburant et plus de marges allongent les chances.';
}
