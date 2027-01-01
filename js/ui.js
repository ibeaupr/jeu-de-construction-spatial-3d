// Interface : bandeau de ressources, panneaux, fiches, écrans de fin. Ne modifie jamais l'état.
import { K, MODULES, BUILD_ORDER, DESTS, TASKS, SPINE, TECHS, DIFFS, PERKS, FEATS } from './data.js';
import * as S from './sim.js';

const $ = id => document.getElementById(id);
const n0 = x => Math.round(x).toLocaleString('fr-FR');
const n1 = x => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const sign = x => (x >= 0 ? '+' : '−') + n1(Math.abs(x));
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cost = c => [c.alloy ? `${c.alloy} alliage` : '', c.ice ? `${c.ice} glace` : ''].filter(Boolean).join(' · ');
const art = id => id ? `<img class="art" src="img/${id}.jpg" alt="" width="1280" height="720">` : '';
function set(el, html) { if (el._h !== html) { el._h = html; el.innerHTML = html; } }
// Tant qu'un doigt est posé sur le panneau, on ne le redessine pas : le bouton visé doit rester en place.
let holding = false;
addEventListener('pointerdown', e => { if (e.target.closest?.('#panel')) holding = true; }, true);
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => setTimeout(() => { holding = false; }, 80), true);

export const TABS = {
  yard: [['build', 'Bâtir'], ['drones', 'Drones'], ['lab', 'Labo'], ['ship', 'Vaisseau'], ['log', 'Journal']],
  trip: [['board', 'Bord'], ['systems', 'Systèmes'], ['build', 'Bâtir'], ['lab', 'Labo'], ['log', 'Journal']],
};
export function renderTabs(phase, tab, closed) {
  set($('tabs'), TABS[phase].map(([id, label]) => `<button type="button" data-tab="${id}" class="${id === tab && !closed ? 'on' : ''}">${label}</button>`).join(''));
}

export function gain(type) {
  const d = MODULES[type];
  if (d.beds) return `${d.beds} couchettes`; if (d.food) return `vivres ${d.food}`; if (d.air) return `air ${d.air}`;
  if (d.fuelCap) return `${d.fuelCap} t`; if (d.thrust) return `${d.thrust} MN`; if (d.power > 0) return `+${d.power} MW`;
  if (d.solar) return `+${d.solar} MW`; if (d.radArea) return `${d.radArea} m²`; if (d.cryoBeds) return `${d.cryoBeds} dormeurs`;
  if (d.sci >= 1) return '+1 science/j'; if (d.cargo) return `+${d.cargo} t de soute`;
  return { shield: 'protection', antenna: 'écoute', sail: 'freinage', workshop: 'entretien', hangar: 'navettes', laser: 'défense', obs: 'veille' }[type] || '';
}
const chip = (cls, label, val, sub, bad) => `<div class="chip ${cls}${bad ? ' bad' : ''}"><span>${label}</span><b>${val}</b><em>${sub}</em></div>`;

export function renderTop(s, st, r) {
  if (s.phase === 'trip') {
    const tr = s.trip, cap = Math.min(st.food, st.air);
    set($('sun'), `<div class="sun-num"><b>An ${Math.floor(tr.t) + 1}</b><span>sur ${n0(tr.years)}</span></div>
      <div class="sun-bar trip"><i style="width:${(tr.t / tr.years * 100).toFixed(1)}%"></i></div>
      <div class="sun-day"><b>${DESTS[tr.dest].name}</b><span>${n1(tr.v * 100)} % de c</span></div>`);
    set($('res'),
      chip('c-alloy', 'Pièces', n0(s.alloy), 'alliage en soute', s.alloy < 30) +
      chip('c-ice', 'Glace', n0(s.ice), `−${n1(tr.pop * 0.012)}/an`, s.ice < 10) +
      chip('c-pow', 'Énergie', sign(st.deepNet), 'MW', st.deepNet < 0) +
      chip('c-crew', 'Éveillés', n0(tr.pop), tr.sleepers >= 1 ? `+ ${n0(tr.sleepers)} dormeurs` : `vivres pour ${n0(cap)}`, tr.pop > cap / tr.ration) +
      chip('c-mor', 'Moral', `${n0(tr.morale)} %`, tr.morale < 35 ? 'tendu' : tr.morale > 70 ? 'confiant' : 'stable', tr.morale < 35));
  } else {
    const left = Math.max(0, s.endDay - s.day);
    set($('sun'), `<div class="sun-num"><b>${n0(s.L * 100)} %</b><span>Soleil</span></div>
      <div class="sun-bar"><i style="width:${((s.L - 0.25) / 0.75 * 100).toFixed(1)}%"></i></div>
      <div class="sun-day"><b>Jour ${Math.floor(s.day) + 1}</b><span>${s.flags.final ? 'Le Voile est là' : `Voile dans ${n0(left)} j`}</span></div>`);
    set($('res'),
      chip('c-alloy', 'Alliage', n0(s.alloy), `${sign(r.earthAlloy + r.mine)}/j`) +
      chip('c-ice', 'Glace', n0(s.ice), `${sign(r.earthIce + r.ice)}/j`) +
      chip('c-fuel', 'Noctiles', n0(st.fuel), st.fuelCap ? `sur ${n0(st.fuelCap)} t` : 'aucun réservoir', !st.fuelCap) +
      chip('c-pow', 'Énergie', `${sign(st.net)}`, 'MW', st.net < 0) +
      chip('c-crew', 'À bord', n0(s.crew), `sur ${n0(st.capacity)}`));
  }
  set($('advice'), `<span>${s.story && s.story.mira ? 'MOI' : 'MIRA'}</span>${esc(S.advice(s))}`);
}

const row = (label, val, state = '', hint = '') => `<div class="stat ${state}"><span>${label}</span><b>${val}</b>${hint ? `<em>${hint}</em>` : ''}</div>`;
const seg = (act, cur, opts) => `<div class="seg">${opts.map(([v, label]) => `<button data-act="${act}" data-v="${v}" class="${String(cur) === String(v) ? 'sel' : ''}">${label}</button>`).join('')}</div>`;

export function renderPanel(tab, s, st, r, sel) {
  const el = $('panel-body');
  if (holding) return;
  const trip = s.phase === 'trip';
  if (tab === 'build') {
    if (trip && !st.workshop) { set(el, '<p class="lead">Il faut un Atelier en état de marche pour construire pendant la traversée. Démonter un module rend la moitié de ses matériaux.</p>'); return; }
    let h = `<button class="row-btn" data-act="segment" ${s.segs >= K.MAX_SEGS || !S.canAfford(s, SPINE.cost) ? 'disabled' : ''}>
      <b>Prolonger la poutre</b><span>${s.segs >= K.MAX_SEGS ? 'longueur maximale' : `${cost(SPINE.cost)} · 4 emplacements de plus`}</span></button><div class="cards">`;
    for (const t of BUILD_ORDER) {
      const d = MODULES[t], open = S.unlocked(s, t), ok = open && S.canAfford(s, d.cost), free = S.freeSockets(s, t).length;
      const count = s.mods.filter(m => m.type === t).length;
      h += open
        ? `<button class="card${sel === t ? ' sel' : ''}${ok ? '' : ' poor'}" data-act="pick" data-type="${t}">
            <b>${d.name}${count ? `<i>${count}</i>` : ''}</b><span class="gain">${gain(t)}</span>
            <span class="cost">${cost(d.cost)}</span><span class="meta">${trip ? `${n1(d.build * K.BUILD_YEARS)} an` : `${d.build} j`}${free ? '' : ' · aucun emplacement'}</span></button>`
        : `<div class="card locked"><b>Plan inconnu</b><span class="meta">Le signal du Voile le contient peut-être.</span></div>`;
    }
    set(el, h + '</div>');
  } else if (tab === 'drones') {
    const idle = s.drones - s.assign.mine - s.assign.ice - s.assign.harvest;
    const y = { mine: `${sign(r.mine)} alliage/j`, ice: `${sign(r.ice)} glace/j`, harvest: st.fuelCap ? `${sign(r.harvest)} t/j · pertes ${n1(r.loss * 100)} %/j` : 'aucun réservoir pour stocker' };
    let h = `<p class="lead">${s.drones} drones, dont ${idle} au repos.${s.day < s.flags.stormUntil ? ' Tempête de noctiles en cours.' : ''}</p>`;
    for (const k of Object.keys(TASKS)) h += `<div class="task t-${k}"><div><b>${TASKS[k].name}</b><span>${y[k]}</span></div>
      <div class="step"><button data-act="drone" data-task="${k}" data-d="-1" aria-label="Retirer un drone" ${s.assign[k] ? '' : 'disabled'}>−</button><b>${s.assign[k]}</b><button data-act="drone" data-task="${k}" data-d="1" aria-label="Ajouter un drone" ${idle ? '' : 'disabled'}>+</button></div></div>`;
    h += `<button class="row-btn" data-act="buy-drone" ${s.alloy < S.DRONE_COST ? 'disabled' : ''}><b>Construire un drone</b><span>${S.DRONE_COST} alliage</span></button>
      <p class="note">${s.flags.earth ? `La Terre envoie encore ${sign(r.earthAlloy)} alliage, ${sign(r.earthIce)} glace et ${n0(r.earthCrew)} passagers par jour. Les lancements cesseront quand le Soleil passera sous 55 %.` : 'La Terre ne lance plus rien.'}</p>`;
    set(el, h);
  } else if (tab === 'lab') {
    const rate = trip ? st.sci * 0.15 / K.BUILD_YEARS : st.sci, off = (trip ? st.deepNet : st.net) < 0;
    let h = `<p class="lead"><b class="sci">${n0(s.sci)}</b> points de science · ${off ? 'laboratoires à l’arrêt, énergie insuffisante' : `${sign(rate)} par ${trip ? 'an' : 'jour'}`}</p><div class="cards">`;
    for (const id of Object.keys(TECHS)) {
      const t = TECHS[id], done = s.tech[id];
      h += done ? `<div class="card done"><b>${t.name}</b><span class="meta">${t.desc}</span><span class="gain">acquis</span></div>`
        : `<button class="card${s.sci >= t.cost ? '' : ' poor'}" data-act="tech" data-id="${id}" ${s.sci >= t.cost ? '' : 'disabled'}><b>${t.name}</b><span class="meta">${t.desc}</span><span class="cost">${t.cost} science</span></button>`;
    }
    set(el, h + '</div>');
  } else if (tab === 'ship') {
    const v = S.voyage(s), chk = S.launchCheck(s);
    let h = '<div class="dest">';
    for (const id of Object.keys(DESTS)) {
      const d = DESTS[id], open = !d.locked || s.flags.decoded;
      h += `<button data-act="dest" data-dest="${id}" class="${s.dest === id ? 'sel' : ''}" ${open ? '' : 'disabled'}><b>${open ? d.name : 'Destination inconnue'}</b><span>${open ? `${n1(d.ly)} années-lumière` : 'à décoder'}</span></button>`;
    }
    h += '</div><div class="stats">';
    h += row('Durée du voyage', isFinite(v.years) ? `${n0(v.years)} ans` : 'impossible', isFinite(v.years) ? (v.years > 120 ? 'warn' : 'good') : 'crit', isFinite(v.years) ? `croisière à ${n1(v.v * 100)} % de c${st.sail ? ', freinage à la voile' : ', moitié du Δv pour freiner'}` : 'il faut un moteur et du carburant');
    h += row('Δv', `${n0(st.dv * 299792)} km/s`, '', `masse ${n0(st.dry)} t à sec, ${n0(st.fuel)} t de noctiles`);
    h += row('Poussée', st.engines ? `${n1(st.accel)} m/s²` : 'aucune', st.engines ? '' : 'crit', st.engines ? `${st.engines} moteur${st.engines > 1 ? 's' : ''}, ${n0(st.burnDays)} jours de combustion` : '');
    h += row('Cardan requis', st.engines ? `${n1(st.gimbal)}°` : '—', st.gimbal > st.gimbalMax ? 'crit' : st.gimbal > st.gimbalMax / 2 ? 'warn' : 'good', `limite ${st.gimbalMax}° · centre de masse en jaune dans la vue`);
    h += row('Énergie en route', `${sign(st.deepNet)} MW`, st.deepNet < 0 ? 'crit' : 'good', 'sans panneaux solaires');
    h += row('Radiateurs', `${n0(st.tempBurn)} K`, st.tempBurn > K.T_MAX ? (st.tempBurn > 850 ? 'crit' : 'warn') : 'good', `moteurs allumés · ${n0(st.temp)} K au repos · limite ${K.T_MAX} K`);
    h += row('Passagers éveillés', `${n0(v.awake)}`, v.fLife < 1 ? 'crit' : 'good', `couchettes ${st.beds} · vivres ${st.food} · air ${st.air}`);
    h += row('Dormeurs', `${n0(v.sleepers)}`, '', st.cryoBeds ? `sur ${st.cryoBeds} caissons` : 'aucun caisson');
    h += row('Soute', `${n0(st.cargo)} t`, st.cargo < 150 ? 'warn' : 'good', `sur ${n0(st.cargoCap)} t · pièces et eau pour la route`);
    h += row('Bouclier', st.shield ? 'en place' : 'absent', st.shield ? 'good' : 'warn');
    h += row('Atelier', st.workshop ? 'en place' : 'absent', st.workshop ? 'good' : 'warn', 'réparer et construire en route');
    h += `</div><button class="launch" data-act="launch" ${chk.ok ? '' : 'disabled'}>${chk.ok ? 'Quitter le système solaire' : esc(chk.reasons[0])}</button>`;
    if (s.flags.final && !chk.ok) h += '<button class="row-btn" data-act="giveup"><b>Rester</b><span>Le vaisseau ne peut pas partir.</span></button>';
    set(el, h);
  } else if (tab === 'board') {
    const tr = s.trip, cap = Math.min(st.food, st.air), w = S.wearRate(s, st);
    let h = `<div class="ctl"><b>Rations</b>${seg('ration', tr.ration, [[1.2, 'Généreuses'], [1, 'Normales'], [0.8, 'Maigres']])}<span>${tr.ration > 1 ? 'Moral en hausse, mais les serres nourrissent moins de monde.' : tr.ration < 1 ? 'Les serres nourrissent plus de monde, le moral s’use.' : 'Équilibre.'}</span></div>
      <div class="ctl"><b>Naissances</b>${seg('births', tr.births, [[0, 'Freinées'], [1, 'Équilibrées'], [2, 'Encouragées']])}<span>${['La population vieillit et décline lentement.', 'La population se renouvelle.', 'La population croît jusqu’à remplir les couchettes.'][tr.births]}</span></div>
      <div class="ctl"><b>Réparations automatiques</b>${seg('auto', tr.auto ? 1 : 0, [[1, 'Oui'], [0, 'Non']])}<span>${st.workshop ? 'L’Atelier remplace les pièces usées, 16 alliage à chaque fois.' : 'Indisponible sans Atelier en état de marche.'}</span></div><div class="stats">`;
    h += row('Arrivée', `dans ${n0(tr.years - tr.t)} ans`, '', tr.sail ? 'freinage à la voile-miroir : elle doit être en état' : 'freinage aux moteurs : il en faut un en état');
    h += row('Vivres et air', `${n0(cap / tr.ration)} places`, tr.pop > cap / tr.ration ? 'crit' : 'good', `vivres ${st.food} · air ${st.air} · couchettes ${st.beds}`);
    h += row('Population', `${n0(tr.pop)} éveillés`, '', `${n0(tr.born)} naissances · ${n0(tr.dead)} morts depuis le départ`);
    if (tr.start - tr.startAwake > 0) h += row('Dormeurs', `${n0(tr.sleepers)}`, tr.sleepers > st.cryoBeds ? 'crit' : 'good', `${st.cryoBeds} caissons alimentés`);
    h += row('Usure', `${n1(w * 100)} % par an`, '', 'un module lâche sous 30 %');
    set(el, h + '</div>');
  } else if (tab === 'systems') {
    const list = s.mods.filter(m => m.prog >= 1).sort((a, b) => (a.dmg ? -1 : a.hp) - (b.dmg ? -1 : b.hp));
    let h = `<p class="lead">${list.filter(m => m.dmg).length} en panne sur ${list.length} modules · ${n0(s.alloy)} alliage en soute.</p>`;
    for (const m of list) {
      const c = S.serviceCost(s, m), can = S.canService(m);
      h += `<div class="sys ${m.dmg ? 'crit' : m.hp < 0.5 ? 'warn' : ''}"><div><b>${MODULES[m.type].name}</b><span class="bar"><i style="width:${Math.max(0, m.hp * 100).toFixed(0)}%"></i></span></div>
        <em>${m.dmg ? 'en panne' : n0(m.hp * 100) + ' %'}</em>
        <button data-act="service" data-id="${m.id}" ${can && s.alloy >= c ? '' : 'disabled'}>${m.dmg ? 'Réparer' : 'Entretenir'} ${can ? c : ''}</button></div>`;
    }
    set(el, h);
  } else {
    set(el, '<button class="row-btn" data-act="save"><b>Code de sauvegarde</b><span>transférer la partie sur un autre appareil</span></button><ul class="log">' + s.log.map(l => `<li class="${l.kind}"><span>${l.when || 'J' + ((l.day ?? 0) + 1)}</span>${esc(l.text)}</li>`).join('') + '</ul>');
  }
}

export function modal(html) { const m = $('modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; }
export function closeModal() { $('modal').hidden = true; $('modal').innerHTML = ''; }
export function modalOpen() { return !$('modal').hidden; }

export function eventModal(card) {
  modal(`${art(card.img)}<span class="tag">${card.tag}</span><h2>${card.title}</h2>${card.text.split('\n\n').map(p => `<p>${esc(p)}</p>`).join('')}
    <div class="choices">${card.choices.map((c, i) => `<button data-act="choice" data-i="${i}" class="${i ? '' : 'primary'}">${c}</button>`).join('')}</div>`);
  $('modal').firstElementChild.classList.toggle('story', !!card.story);
}
export function moduleModal(s, m) {
  const d = MODULES[m.type], trip = s.phase === 'trip';
  const state = m.dmg ? (trip ? 'En panne' : 'Endommagé') : m.prog < 1 ? `En construction, ${n0(m.prog * 100)} %` : trip ? `État ${n0(m.hp * 100)} %` : 'Opérationnel';
  const c = S.serviceCost(s, m), lvl = m.lvl || 1, up = S.canUpgrade(s, m), uc = up ? S.upgradeCost(m) : null;
  modal(`<span class="tag ${m.dmg ? 'crit' : ''}">${state}</span><h2>${d.name}${lvl > 1 ? ` · niveau ${lvl}` : ''}</h2><p>${d.desc}</p>
    <p class="note">${d.mass} t${d.power < 0 ? ` · consomme ${-d.power} MW` : ''}${d.heat ? ` · ${d.heat} MW de chaleur` : ''}</p>
    <div class="choices">${S.canService(m) ? `<button class="primary" data-act="service" data-id="${m.id}" ${s.alloy < c ? 'disabled' : ''}>${m.dmg ? 'Réparer' : 'Entretenir'} (${c} alliage)</button>` : ''}
    ${up ? `<button ${m.dmg ? '' : 'class="primary"'} data-act="upgrade" data-id="${m.id}" ${S.canAfford(s, uc) ? '' : 'disabled'}>Améliorer au niveau ${lvl + 1} : +50 % (${cost(uc)})</button>` : ''}
    <button data-act="demolish" data-id="${m.id}">Démonter (moitié remboursée)</button><button data-act="close">Fermer</button></div>`);
}
export function launchModal(s) {
  const v = S.voyage(s), st = v.st, w = [];
  if (st.gimbal > st.gimbalMax) w.push('La poussée ne passe pas par le centre de masse. Le vaisseau risque de partir en vrille.');
  if (!st.shield) w.push('Aucun bouclier contre la poussière interstellaire.');
  if (st.deepNet < 0) w.push('Déficit d’énergie dès que le Soleil sera loin.');
  if (st.tempBurn > K.T_MAX) w.push('Radiateurs saturés pendant la poussée.');
  if (v.fLife < 1) w.push('Trop de passagers éveillés pour les vivres ou l’air.');
  if (st.fuel < st.fuelCap * 0.6) w.push('Réservoirs loin d’être pleins.');
  if (!st.workshop) w.push('Pas d’Atelier : en route, ni réparation automatique ni construction.');
  if (st.cargo < 150) w.push('Soute presque vide : peu de pièces et d’eau pour des décennies de route.');
  if (s.alloy + s.ice > st.cargoCap + 1) w.push(`${n0(s.alloy + s.ice - st.cargoCap)} t de stock ne tiennent pas en soute et resteront à quai.`);
  if (s.flags.decoded && s.dest === 'alpha') w.push('Le message disait de ne pas aller vers Alpha du Centaure.');
  modal(`<span class="tag">Plan de vol</span><h2>${v.dest.name}</h2>
    <p>${n0(s.crew)} personnes à bord. ${n1(v.dest.ly)} années-lumière, ${n0(v.years)} ans de route que vous allez devoir mener à leur terme : pannes, naissances, rations, tout se jouera à bord.</p>
    ${w.length ? `<ul class="warns">${w.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="note">Aucune alerte. Le vaisseau est prêt.</p>'}
    <div class="choices"><button class="primary" data-act="go">Allumer les moteurs</button><button data-act="close">Pas encore</button></div>`);
}
export function newGameModal(meta) {
  const perks = Object.keys(PERKS).filter(p => meta.perks[p]);
  modal(`<span class="tag">Nouvelle traversée</span><h2>Choisissez la difficulté</h2>
    <div class="diffs">${Object.keys(DIFFS).map(d => `<button data-act="start" data-diff="${d}" class="${d === meta.diff ? 'primary' : ''}"><b>${DIFFS[d].name}</b><span>${DIFFS[d].desc}</span></button>`).join('')}</div>
    <p class="note">${perks.length ? 'Héritage actif : ' + perks.map(p => PERKS[p].name).join(', ') + '.' : 'Chaque traversée menée à terme rapporte des points d’héritage, à dépenser en avantages permanents.'}</p>
    <div class="choices"><button data-act="close">Retour</button></div>`);
}
export function legacyModal(meta) {
  modal(`${art('legacy')}<span class="tag">Héritage</span><h2>${meta.points} point${meta.points > 1 ? 's' : ''} à dépenser</h2>
    <p class="note">${meta.runs} traversée${meta.runs > 1 ? 's' : ''} tentée${meta.runs > 1 ? 's' : ''} · record ${n0(meta.best)} arrivés. Les avantages achetés valent pour toutes les parties suivantes.</p>
    <div class="cards">${Object.keys(PERKS).map(id => { const p = PERKS[id]; return meta.perks[id]
      ? `<div class="card done"><b>${p.name}</b><span class="meta">${p.desc}</span><span class="gain">acquis</span></div>`
      : `<button class="card${meta.points >= p.cost ? '' : ' poor'}" data-act="perk" data-id="${id}" ${meta.points >= p.cost ? '' : 'disabled'}><b>${p.name}</b><span class="meta">${p.desc}</span><span class="cost">${p.cost} point${p.cost > 1 ? 's' : ''}</span></button>`; }).join('')}</div>
    <h2 class="sub">Défis</h2>
    <ul class="feats">${Object.keys(FEATS).map(f => `<li class="${meta.feats[f] ? 'ok' : ''}">${FEATS[f]}</li>`).join('')}</ul>
    <div class="choices"><button class="primary" data-act="close">Fermer</button></div>`);
}

// Code de sauvegarde : à copier pour mettre la partie à l'abri ou la transférer sur un autre appareil
export function saveModal(code, msg = '') {
  modal(`<span class="tag">Sauvegarde</span><h2>Transférer ou mettre à l’abri</h2>
    <p>La partie s’enregistre toute seule sur cet appareil. Pour la reprendre ailleurs, copiez ce code et collez-le sur l’autre appareil. Il contient la partie en cours et l’héritage.</p>
    <textarea id="save-out" readonly rows="3" aria-label="Code de sauvegarde">${code}</textarea>
    <div class="choices"><button class="primary" data-act="save-copy">Copier le code</button></div>
    <textarea id="save-in" rows="3" placeholder="Collez ici un code de sauvegarde" aria-label="Code à charger"></textarea>
    ${msg ? `<p class="note">${msg}</p>` : ''}
    <div class="choices"><button data-act="save-load">Charger ce code</button><button data-act="close">Fermer</button></div>`);
}

export function toast(text, kind = '', ms = 2600) {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = text; $('toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), ms); setTimeout(() => t.remove(), ms + 600);
}

export function ending(s, res, kind, gain) {
  const surv = res ? res.survivors : 0;
  let tag, title, text, img;
  if (kind === 'frozen') { tag = 'Fin'; title = 'Le Grand Gel'; img = 'end_frozen'; text = 'Le vaisseau n’a jamais quitté son chantier. Le Voile a recouvert l’orbite, puis le silence.'; }
  else if (surv <= 0) { tag = 'Fin'; title = 'Vaisseau fantôme'; img = 'end_ghost'; text = 'Le vaisseau est arrivé. Plus personne à bord pour le savoir.'; }
  else if (kind === 'choir') { tag = 'Fin'; title = 'Le Chœur'; img = 'end_choir'; text = `${n0(surv)} voix humaines ont rejoint la lumière. Le vaisseau s’est défait, module après module, sans un bruit. Quelque part dans le Voile, on chante désormais une chose nouvelle : trois notes, une pause, cinq notes, et puis une sixième, que personne n’avait encore trouvée.\n\nLa planète, en bas, est restée vide.`; }
  else if (kind === 'bridge') { tag = 'La troisième réponse'; title = 'Ni le Chœur, ni le silence'; img = 'end_bridge'; text = `Aube a parlé aux Chanteurs dans leur langue, et pour la première fois depuis des millions d’années, quelqu’un leur a répondu : non, mais restez.\n\n${n0(surv)} humains vivent, vieillissent et meurent sous l’étoile rouge. Le vaisseau de cristal veille en orbite, comme une seconde lune. Et un message est parti vers la Terre, avec tout ce qu’il faut savoir pour que le Voile n’y revienne que si on l’invite.`; }
  else if (kind === 'alpha') { tag = 'Fin amère'; title = 'Le Voile était déjà là'; img = 'end_alpha'; text = `${n0(surv)} survivants se mettent en orbite autour d’une étoile rouge sombre, striée de filaments. Les noctiles sont arrivés avant eux.${s.flags.decoded ? ' Le message avait prévenu.' : ' Quelque chose, dans la lumière du Voile, essayait peut-être de prévenir.'}`; }
  else { tag = 'Nouvelle aube'; title = 'Vous n’êtes pas seuls'; img = 'end_barnard'; text = `${n0(surv)} humains s’éveillent sous une étoile rouge et vivante. En orbite les attend un autre vaisseau, venu de 61 du Cygne. Il émet trois notes, une pause, cinq notes. Cette fois, quelqu’un peut répondre.`; }
  if (kind === 'barnard' && surv > 0 && s.story && s.story.mask === 'lie') text += ' Sur la planète, on élève une statue au Directeur, qui les a menés jusqu’ici. Vous ne dites rien.';
  if (kind === 'barnard' && surv > 0 && s.story && s.story.mask === 'truth') text += ' La première maison construite en bas n’a pas de murs : c’est un émetteur, pour que vous puissiez encore leur parler.';
  const rank = kind === 'frozen' || surv <= 0 ? '' : surv >= 800 ? 'Arche légendaire' : surv >= 400 ? 'Grande traversée' : surv >= 150 ? 'Traversée réussie' : 'Poignée de rescapés';
  return `${art(img)}<span class="tag">${tag}</span><h2>${title}</h2>${text.split('\n\n').map(p => `<p>${p}</p>`).join('')}${res && res.note ? `<p class="note">${res.note}</p>` : ''}
    ${res ? `<div class="stats end">${row('Embarqués', n0(res.start))}${row('Arrivés', n0(surv))}${row('Voyage', n0(res.years) + ' ans')}${row('Nés en route', n0(res.born))}</div>` : ''}
    ${rank ? `<p class="rank">${rank}</p>` : ''}
    ${gain ? `<p class="note">Héritage : +${gain.gained} point${gain.gained > 1 ? 's' : ''}${gain.feats.length ? ' · défis accomplis : ' + gain.feats.map(f => FEATS[f]).join(', ') : ''}.</p>` : ''}
    <div class="choices"><button class="primary" data-act="restart">Rejouer</button><button data-act="view">Regarder la scène</button></div>`;
}
