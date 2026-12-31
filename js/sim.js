// Simulation : état du jeu, économie, physique du vaisseau, événements.
// Aucun accès au DOM ni à three.js : tout l'état est du JSON simple.
import { K, CORE, SPINE, MODULES, DESTS } from './data.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function newState() {
  const s = {
    v: 1, phase: 'yard', day: 0, L: 1,
    alloy: 280, ice: 140, fuel: 0, crew: 12, lost: 0,
    drones: 6, assign: { mine: 3, ice: 2, harvest: 1 },
    segs: 1, nextId: 1, mods: [],
    flags: { signal: false, decoded: false, decode: 0, earth: true, stormUntil: 0, stormHarvest: false, final: false },
    nextEvent: 18, queue: [], log: [], dest: 'alpha',
  };
  addMod(s, 'solar', 'r0_0', 1); addMod(s, 'solar', 'r0_2', 1);
  logMsg(s, 'Chantier orbital ouvert. Le Soleil a déjà perdu 1 % de son éclat.', 'info');
  return s;
}

function addMod(s, type, socket, prog = 0) {
  const m = { id: s.nextId++, type, socket, prog, dmg: false };
  s.mods.push(m); return m;
}
export function logMsg(s, text, kind = 'info') {
  s.log.unshift({ day: Math.floor(s.day), text, kind });
  if (s.log.length > 60) s.log.length = 60;
}

export function lum(day) { return Math.max(0.2, 1 - 0.75 * Math.pow(day / K.END_DAY, 1.25)); }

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
  const storm = s.day < s.flags.stormUntil;
  const st = { mass: 0, gen: CORE.power, deepGen: CORE.power, load: 0, heat: CORE.heat, heatBurn: 0, radArea: CORE.radArea,
    beds: CORE.beds, cryoBeds: 0, food: CORE.food, air: CORE.air, fuelCap: 0, thrust: 0, engines: 0,
    shield: false, sail: false, antenna: false, building: 0, damaged: 0 };
  let mx = 0, my = 0, mz = 0, M = 0;
  const add = (m, p) => { M += m; mx += m * p[0]; my += m * p[1]; mz += m * p[2]; };
  add(CORE.mass + s.crew * K.CREW_MASS, corePos(s.segs));
  add(s.segs * SPINE.mass, [0, 0, 0]);
  const tanks = [], eng = [];
  for (const m of s.mods) {
    const d = MODULES[m.type], so = socks[m.socket];
    if (!so) continue;
    if (m.prog < 1) { st.building++; continue; }
    add(d.mass, center(so));
    if (m.dmg) { st.damaged++; continue; }
    if (d.power > 0) { st.gen += d.power; st.deepGen += d.power; }
    if (d.power < 0) st.load -= d.power;
    if (d.solar) st.gen += d.solar * s.L * (storm ? 0.5 : 1);
    st.heat += d.heat || 0; st.heatBurn += d.heatBurn || 0;
    st.radArea += d.radArea || 0; st.beds += d.beds || 0; st.cryoBeds += d.cryoBeds || 0;
    st.food += d.food || 0; st.air += d.air || 0; st.fuelCap += d.fuelCap || 0;
    if (d.thrust) { st.thrust += d.thrust; st.engines++; eng.push(so.pos); }
    if (d.fuelCap) tanks.push(center(so));
    if (m.type === 'shield') st.shield = true;
    if (m.type === 'sail') st.sail = true;
    if (m.type === 'antenna') st.antenna = true;
  }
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
  st.dv = st.engines && fuel > 0 ? K.VE * Math.log(st.mass / st.dry) * eff : 0;
  st.accel = st.thrust * 1e6 / (st.mass * 1000);
  const mdot = st.thrust * 1e6 / (K.VE * K.C_MS);          // kg/s
  st.burnDays = mdot ? fuel * 1000 / mdot / 86400 : 0;
  st.supported = Math.floor(Math.min(st.beds, st.food, st.air));
  st.capacity = st.supported + st.cryoBeds;
  return st;
}

// ---------- Plan de vol et issue du voyage ----------
export function voyage(s, destId = s.dest) {
  const st = shipStats(s), d = DESTS[destId];
  const v = st.sail ? st.dv * 0.92 : st.dv / 2;         // sans voile, la moitié du Δv sert à freiner
  const years = v > 0 ? d.ly / v + st.burnDays / 365 : Infinity;
  const sleepers = Math.min(st.cryoBeds, s.crew), awake = s.crew - sleepers;
  const ratio = st.load > 0 ? st.deepGen / st.load : 2;
  const fPower = clamp(ratio, 0, 1);
  const fLife = awake > 0 ? clamp(Math.min(st.food, st.air, st.beds) / awake, 0, 1) : 1;
  const tCruise = st.tempBurn;            // le pire cas : moteurs allumés
  const fHeat = tCruise <= K.T_MAX ? 1 : clamp(1 - (tCruise - K.T_MAX) / 250, 0, 1);
  const hazard = Math.pow(v / 0.05, 2) * (years / 100) * (st.shield ? 0.04 : 0.5);
  const fShield = Math.exp(-hazard);
  const margin = awake > 0 ? clamp(Math.min(st.food / awake, st.air / awake, ratio) - 1, 0, 0.5) : 0.5;
  const fWear = Math.exp(-years / (500 * (1 + 2 * margin)));
  const fCryo = Math.exp(-years / 1500);
  const surv = isFinite(years) ? Math.round(awake * fPower * fLife * fHeat * fShield * fWear + sleepers * fPower * fShield * fCryo) : 0;
  return { st, dest: d, destId, v, years, awake, sleepers, survivors: surv, fPower, fLife, fHeat, fShield, fWear, margin };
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
export function startBuild(s, type, socket) {
  const d = MODULES[type];
  if (!unlocked(s, type) || !canAfford(s, d.cost)) return null;
  if (!freeSockets(s, type).some(o => o.id === socket)) return null;
  pay(s, d.cost); return addMod(s, type, socket, 0);
}
export function addSegment(s) {
  if (s.segs >= K.MAX_SEGS || !canAfford(s, SPINE.cost)) return false;
  pay(s, SPINE.cost); s.segs++; return true;
}
export function demolish(s, id) {
  const i = s.mods.findIndex(m => m.id === id); if (i < 0) return;
  const d = MODULES[s.mods[i].type];
  s.alloy += Math.round((d.cost.alloy || 0) * 0.5); s.ice += Math.round((d.cost.ice || 0) * 0.5);
  s.mods.splice(i, 1);
}
export const REPAIR_COST = 40;
export function repair(s, id) {
  const m = s.mods.find(m => m.id === id);
  if (!m || !m.dmg || s.alloy < REPAIR_COST) return false;
  s.alloy -= REPAIR_COST; m.dmg = false; return true;
}
export const DRONE_COST = 35;
export function buyDrone(s) {
  if (s.alloy < DRONE_COST || s.drones >= 30) return false;
  s.alloy -= DRONE_COST; s.drones++; s.assign.mine++; return true;
}
export function moveDrone(s, task, delta) {
  const idle = s.drones - s.assign.mine - s.assign.ice - s.assign.harvest;
  if (delta > 0 && idle <= 0) return false;
  if (delta < 0 && s.assign[task] <= 0) return false;
  s.assign[task] += delta; return true;
}
export function rates(s) {
  const e = s.flags.earth ? clamp((s.L - 0.55) / 0.45, 0, 1) : 0;
  const storm = s.day < s.flags.stormUntil;
  const hv = storm ? (s.flags.stormHarvest ? 2 : 0) : 1;
  return {
    earthAlloy: s.flags.earth ? 4 + 10 * e : 0, earthIce: s.flags.earth ? 1 + 3 * e : 0, earthCrew: s.flags.earth ? 3.2 : 0,
    mine: s.assign.mine * 3.2, ice: s.assign.ice * 3.5,
    harvest: s.assign.harvest * 4 * (1 + 2.5 * (1 - s.L)) * hv,
    loss: (storm && s.flags.stormHarvest ? 0.05 : 0.005),
  };
}

// ---------- Avance du temps ----------
export function tick(s, dt, rnd = Math.random) {
  if (s.phase !== 'yard' || s.queue.length) return;
  s.day += dt; s.L = lum(s.day);
  const st = shipStats(s), r = rates(s);
  s.alloy += (r.earthAlloy + r.mine) * dt;
  s.ice += (r.earthIce + r.ice) * dt;
  s.fuel = Math.min(st.fuelCap, s.fuel + r.harvest * dt);
  // Pertes de drones près du Soleil
  if (s.assign.harvest > 0 && r.harvest > 0 && rnd() < r.loss * s.assign.harvest * dt) {
    s.assign.harvest--; s.drones--; s.lost++;
    logMsg(s, 'Un drone moissonneur ne répond plus. Englouti par le Voile.', 'warn');
  }
  // Chantiers : ralentis de moitié si l'énergie manque
  const speed = st.net >= 0 ? 1 : 0.5;
  for (const m of s.mods) if (m.prog < 1) {
    m.prog = Math.min(1, m.prog + dt * speed / MODULES[m.type].build);
    if (m.prog >= 1) { logMsg(s, `${MODULES[m.type].name} : construction terminée.`, 'good'); s.queue.push({ id: 'built', silent: true, mod: m.id }); }
  }
  // Embarquement
  if (s.crew < st.capacity && r.earthCrew) s.crew = Math.min(st.capacity, s.crew + r.earthCrew * dt);
  if (s.crew > st.capacity + 0.5) s.crew = Math.max(st.capacity, s.crew - 2 * dt);
  // Décodage du signal
  if (s.flags.signal && !s.flags.decoded && st.antenna && st.net >= 0) {
    s.flags.decode = Math.min(1, s.flags.decode + dt / 24);
    if (s.flags.decode >= 1) { s.flags.decoded = true; s.dest = 'barnard'; s.queue.push({ id: 'decoded' }); }
  }
  scripted(s, rnd);
}

function scripted(s, rnd) {
  const f = s.flags;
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

// Textes et choix des événements. Chaque choix renvoie vers resolve().
export function eventCard(s, ev) {
  switch (ev.id) {
    case 'signal': return { tag: 'Anomalie', title: 'Le Voile chante', text: 'Les capteurs relèvent une modulation régulière dans la lumière que renvoient les noctiles. Trois notes, une pause, cinq notes. Aucun phénomène naturel ne compte ainsi.\n\nConstruisez une Antenne pour écouter.', choices: ['Compris'] };
    case 'decoded': return { tag: 'Signal décodé', title: 'N’allez pas vers Alpha', text: 'Le message vient de 61 du Cygne. D’autres que nous ont vu leur étoile s’éteindre, et ils nous ont précédés.\n\nIls disent trois choses. Alpha du Centaure est déjà voilée. Les éruptions de l’étoile de Barnard brûlent les noctiles. Et voici comment tisser une voile qui freine sur la lumière.\n\nNouveaux plans : Voile-miroir et Dortoir cryogénique. Destination conseillée : étoile de Barnard.', choices: ['Changer de cap'] };
    case 'freeze': return { tag: 'Terre', title: 'Le dernier lancement', text: 'Les pas de tir sont pris par la glace. Plus aucune navette ne montera : ni alliage, ni glace, ni passagers.\n\nLe chantier ne peut plus compter que sur ses drones.', choices: ['Continuer'] };
    case 'final': return { tag: 'Alerte', title: 'Le Voile atteint l’orbite', text: 'Le front des noctiles sera sur nous dans quelques heures. Tout ce qui reste ici sera dévoré.\n\nIl faut partir maintenant, avec ce qui est prêt.', choices: ['Ouvrir le plan de vol'] };
    case 'gift': return { tag: 'Terre', title: 'Un dernier lanceur', text: 'Les ingénieurs de Kourou ont remis en état une fusée lourde. Une seule cargaison. À vous de choisir ce qu’elle emporte.', choices: ['150 t d’alliage', '110 t de glace', '3 drones'] };
    case 'storm': return { tag: 'Voile', title: 'Tempête de noctiles', text: 'Un bras dense du Voile va balayer l’orbite pendant dix jours. Les panneaux solaires perdront la moitié de leur rendement.\n\nLa moisson y serait deux fois plus riche, et bien plus dangereuse pour les drones.', choices: ['Rappeler les moissonneurs', 'Moissonner dans la tempête'] };
    case 'meteor': return { tag: 'Impact', title: 'Micrométéorite', text: `Un éclat a traversé : ${ev.name}. Le module est hors service tant qu’il n’est pas réparé. Touchez-le dans la vue 3D pour envoyer une équipe.`, choices: ['Compris'] };
  }
  return null;
}
export function resolve(s, ev, choice) {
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
  }
}

// Prochain conseil affiché au joueur
export function advice(s) {
  const st = shipStats(s), has = t => s.mods.some(m => m.type === t);
  if (st.damaged) return 'Un module est endommagé. Touchez-le dans la vue 3D pour le réparer.';
  if (!has('tank')) return 'Construisez un Réservoir : sans lui, la moisson de noctiles est perdue.';
  if (!has('engine')) return 'Posez un Moteur à l’arrière du vaisseau.';
  if (st.net < 0) return 'Énergie insuffisante : les chantiers tournent au ralenti. Ajoutez un Réacteur ou des panneaux.';
  if (st.temp > K.T_MAX) return 'Les radiateurs saturent. Ajoutez un Radiateur.';
  if (s.flags.signal && !has('antenna')) return 'Construisez une Antenne pour écouter le signal du Voile.';
  if (st.gimbal > K.GIMBAL_MAX) return 'Le vaisseau est déséquilibré : répartissez les masses autour de la poutre.';
  if (st.capacity <= s.crew + 1 && s.flags.earth) return 'Plus de place à bord. Habitat, Serre et Recycleur vont ensemble.';
  if (!has('shield')) return 'Sans Bouclier à l’avant, la poussière interstellaire fera des morts.';
  if (st.deepNet < 0) return 'Loin du Soleil, les panneaux ne donnent rien. Prévoyez des Réacteurs pour le voyage.';
  if (st.fuel < st.fuelCap * 0.9) return 'Remplissez les réservoirs : affectez des drones à la moisson du Voile.';
  return 'Le vaisseau peut partir. Plus de carburant et plus de marges allongent les chances.';
}
