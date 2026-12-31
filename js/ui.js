// Interface : bandeau de ressources, panneaux, fiches, écrans de fin. Ne modifie jamais l'état.
import { K, MODULES, BUILD_ORDER, DESTS, TASKS, SPINE } from './data.js';
import * as S from './sim.js';

const $ = id => document.getElementById(id);
const n0 = x => Math.round(x).toLocaleString('fr-FR');
const n1 = x => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const sign = x => (x >= 0 ? '+' : '−') + n1(Math.abs(x));
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cost = c => [c.alloy ? `${c.alloy} alliage` : '', c.ice ? `${c.ice} glace` : ''].filter(Boolean).join(' · ');
function set(el, html) { if (el._h !== html) { el._h = html; el.innerHTML = html; } }
// Tant qu'un doigt est posé sur le panneau, on ne le redessine pas : le bouton visé doit rester en place.
let holding = false;
addEventListener('pointerdown', e => { if (e.target.closest?.('#panel')) holding = true; }, true);
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => setTimeout(() => { holding = false; }, 80), true);

export function gain(type) {
  const d = MODULES[type];
  if (d.beds) return `${d.beds} couchettes`; if (d.food) return `vivres ${d.food}`; if (d.air) return `air ${d.air}`;
  if (d.fuelCap) return `${d.fuelCap} t`; if (d.thrust) return `${d.thrust} MN`; if (d.power > 0) return `+${d.power} MW`;
  if (d.solar) return `+${d.solar} MW`; if (d.radArea) return `${d.radArea} m²`; if (d.cryoBeds) return `${d.cryoBeds} dormeurs`;
  if (type === 'shield') return 'protection'; if (type === 'antenna') return 'écoute'; if (type === 'sail') return 'freinage'; return '';
}

export function renderTop(s, st, r) {
  const left = Math.max(0, K.END_DAY - s.day);
  set($('sun'), `<div class="sun-num"><b>${n0(s.L * 100)} %</b><span>Soleil</span></div>
    <div class="sun-bar"><i style="width:${((s.L - 0.25) / 0.75 * 100).toFixed(1)}%"></i></div>
    <div class="sun-day"><b>Jour ${Math.floor(s.day) + 1}</b><span>${s.flags.final ? 'Le Voile est là' : `Voile dans ${n0(left)} j`}</span></div>`);
  const chip = (cls, label, val, sub, bad) => `<div class="chip ${cls}${bad ? ' bad' : ''}"><span>${label}</span><b>${val}</b><em>${sub}</em></div>`;
  set($('res'),
    chip('c-alloy', 'Alliage', n0(s.alloy), `${sign(r.earthAlloy + r.mine)}/j`) +
    chip('c-ice', 'Glace', n0(s.ice), `${sign(r.earthIce + r.ice)}/j`) +
    chip('c-fuel', 'Noctiles', n0(st.fuel), st.fuelCap ? `sur ${n0(st.fuelCap)} t` : 'aucun réservoir', !st.fuelCap) +
    chip('c-pow', 'Énergie', `${sign(st.net)}`, 'MW', st.net < 0) +
    chip('c-crew', 'À bord', n0(s.crew), `sur ${n0(st.capacity)}`));
  set($('advice'), `<span>MIRA</span>${esc(S.advice(s))}`);
}

export function renderPanel(tab, s, st, r, sel) {
  const el = $('panel-body');
  if (holding) return;
  if (tab === 'build') {
    let h = `<button class="row-btn" data-act="segment" ${s.segs >= K.MAX_SEGS || !S.canAfford(s, SPINE.cost) ? 'disabled' : ''}>
      <b>Prolonger la poutre</b><span>${s.segs >= K.MAX_SEGS ? 'longueur maximale' : `${cost(SPINE.cost)} · 4 emplacements de plus`}</span></button><div class="cards">`;
    for (const t of BUILD_ORDER) {
      const d = MODULES[t], open = S.unlocked(s, t), ok = open && S.canAfford(s, d.cost), free = S.freeSockets(s, t).length;
      const count = s.mods.filter(m => m.type === t).length;
      h += open
        ? `<button class="card${sel === t ? ' sel' : ''}${ok ? '' : ' poor'}" data-act="pick" data-type="${t}">
            <b>${d.name}${count ? `<i>${count}</i>` : ''}</b><span class="gain">${gain(t)}</span>
            <span class="cost">${cost(d.cost)}</span><span class="meta">${d.build} j${free ? '' : ' · aucun emplacement'}</span></button>`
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
  } else if (tab === 'ship') {
    const v = S.voyage(s), chk = S.launchCheck(s);
    const row = (label, val, state = '', hint = '') => `<div class="stat ${state}"><span>${label}</span><b>${val}</b>${hint ? `<em>${hint}</em>` : ''}</div>`;
    let h = '<div class="dest">';
    for (const id of Object.keys(DESTS)) {
      const d = DESTS[id], open = !d.locked || s.flags.decoded;
      h += `<button data-act="dest" data-dest="${id}" class="${s.dest === id ? 'sel' : ''}" ${open ? '' : 'disabled'}><b>${open ? d.name : 'Destination inconnue'}</b><span>${open ? `${n1(d.ly)} années-lumière` : 'à décoder'}</span></button>`;
    }
    h += '</div><div class="stats">';
    h += row('Durée du voyage', isFinite(v.years) ? `${n0(v.years)} ans` : 'impossible', isFinite(v.years) ? (v.years > 150 ? 'warn' : 'good') : 'crit', isFinite(v.years) ? `croisière à ${n1(v.v * 100)} % de c${st.sail ? ', freinage à la voile' : ', moitié du Δv pour freiner'}` : 'il faut un moteur et du carburant');
    h += row('Δv', `${n0(st.dv * 299792)} km/s`, '', `masse ${n0(st.dry)} t à sec, ${n0(st.fuel)} t de noctiles`);
    h += row('Poussée', st.engines ? `${n1(st.accel)} m/s²` : 'aucune', st.engines ? '' : 'crit', st.engines ? `${st.engines} moteur${st.engines > 1 ? 's' : ''}, ${n0(st.burnDays)} jours de combustion` : '');
    h += row('Cardan requis', st.engines ? `${n1(st.gimbal)}°` : '—', st.gimbal > K.GIMBAL_MAX ? 'crit' : st.gimbal > 3 ? 'warn' : 'good', `limite ${K.GIMBAL_MAX}° · centre de masse en jaune dans la vue`);
    h += row('Énergie en route', `${sign(st.deepNet)} MW`, st.deepNet < 0 ? 'crit' : 'good', 'sans panneaux solaires');
    h += row('Radiateurs', `${n0(st.tempBurn)} K`, st.tempBurn > K.T_MAX ? (st.tempBurn > 850 ? 'crit' : 'warn') : 'good', `moteurs allumés · ${n0(st.temp)} K au repos · limite ${K.T_MAX} K`);
    h += row('Passagers éveillés', `${n0(v.awake)}`, v.fLife < 1 ? 'crit' : 'good', `couchettes ${st.beds} · vivres ${st.food} · air ${st.air}`);
    h += row('Dormeurs', `${n0(v.sleepers)}`, '', st.cryoBeds ? `sur ${st.cryoBeds} caissons` : 'aucun caisson');
    h += row('Bouclier', st.shield ? 'en place' : 'absent', st.shield ? 'good' : 'warn');
    h += `</div><button class="launch" data-act="launch" ${chk.ok ? '' : 'disabled'}>${chk.ok ? 'Quitter le système solaire' : esc(chk.reasons[0])}</button>`;
    if (s.flags.final && !chk.ok) h += '<button class="row-btn" data-act="giveup"><b>Rester</b><span>Le vaisseau ne peut pas partir.</span></button>';
    set(el, h);
  } else {
    set(el, '<ul class="log">' + s.log.map(l => `<li class="${l.kind}"><span>J${l.day + 1}</span>${esc(l.text)}</li>`).join('') + '</ul>');
  }
}

export function modal(html) { const m = $('modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; }
export function closeModal() { $('modal').hidden = true; $('modal').innerHTML = ''; }
export function modalOpen() { return !$('modal').hidden; }

export function eventModal(card) {
  modal(`<span class="tag">${card.tag}</span><h2>${card.title}</h2>${card.text.split('\n\n').map(p => `<p>${esc(p)}</p>`).join('')}
    <div class="choices">${card.choices.map((c, i) => `<button data-act="choice" data-i="${i}" class="${i ? '' : 'primary'}">${c}</button>`).join('')}</div>`);
}
export function moduleModal(s, m) {
  const d = MODULES[m.type], state = m.dmg ? 'Endommagé' : m.prog < 1 ? `En construction, ${n0(m.prog * 100)} %` : 'Opérationnel';
  modal(`<span class="tag ${m.dmg ? 'crit' : ''}">${state}</span><h2>${d.name}</h2><p>${d.desc}</p>
    <p class="note">${d.mass} t${d.power < 0 ? ` · consomme ${-d.power} MW` : ''}${d.heat ? ` · ${d.heat} MW de chaleur` : ''}</p>
    <div class="choices">${m.dmg ? `<button class="primary" data-act="repair" data-id="${m.id}" ${s.alloy < S.REPAIR_COST ? 'disabled' : ''}>Réparer (${S.REPAIR_COST} alliage)</button>` : ''}
    <button data-act="demolish" data-id="${m.id}">Démonter (moitié remboursée)</button><button data-act="close">Fermer</button></div>`);
}
export function launchModal(s) {
  const v = S.voyage(s), w = [];
  if (v.st.gimbal > K.GIMBAL_MAX) w.push('La poussée ne passe pas par le centre de masse. Le vaisseau risque de partir en vrille.');
  if (!v.st.shield) w.push('Aucun bouclier contre la poussière interstellaire.');
  if (v.st.deepNet < 0) w.push('Déficit d’énergie dès que le Soleil sera loin.');
  if (v.st.tempBurn > K.T_MAX) w.push('Radiateurs saturés pendant la poussée.');
  if (v.fLife < 1) w.push('Trop de passagers éveillés pour les vivres ou l’air.');
  if (v.st.fuel < v.st.fuelCap * 0.6) w.push('Réservoirs loin d’être pleins.');
  if (s.flags.decoded && s.dest === 'alpha') w.push('Le message disait de ne pas aller vers Alpha du Centaure.');
  modal(`<span class="tag">Plan de vol</span><h2>${v.dest.name}</h2>
    <p>${n0(s.crew)} personnes à bord. ${n1(v.dest.ly)} années-lumière, ${n0(v.years)} ans de route. Personne à bord aujourd’hui ne verra l’arrivée${v.sleepers ? ', sauf les dormeurs' : ''}.</p>
    ${w.length ? `<ul class="warns">${w.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="note">Aucune alerte. Le vaisseau est prêt.</p>'}
    <div class="choices"><button class="primary" data-act="go">Allumer les moteurs</button><button data-act="close">Pas encore</button></div>`);
}

export function toast(text, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = text; $('toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3200);
}

// Journal de bord du voyage, écrit à partir de l'issue calculée
export function voyageLog(s, v) {
  const y = v.years, L = [], yr = f => Math.max(1, Math.round(y * f));
  L.push(['Jour 1', `Allumage. ${n1(v.st.accel)} m/s² dans le dos, pendant ${n0(v.st.burnDays)} jours. Derrière nous, la Terre est une bille blanche.`]);
  L.push([`An ${Math.max(1, Math.round(v.st.burnDays / 365))}`, `Extinction des moteurs. Croisière à ${n1(v.v * 100)} % de la vitesse de la lumière. Le Soleil n’est plus qu’une étoile terne parmi les autres.`]);
  if (v.fHeat < 1) L.push([`An ${yr(0.03)}`, 'Les radiateurs ont viré au blanc pendant la poussée. Deux ponts évacués trop tard.']);
  if (v.fPower < 1) L.push([`An ${yr(0.08)}`, 'Les panneaux solaires ne captent plus rien. Il manque de l’énergie pour tout le monde. On a tiré au sort les ponts à éteindre.']);
  if (v.fLife < 1) L.push([`An ${yr(0.12)}`, 'Trop de bouches pour les serres. Rationnement, puis pire.']);
  L.push([`An ${yr(0.3)}`, 'Première génération née en route. Aucun de ces enfants n’a vu de ciel bleu. Ils demandent ce qu’était la pluie.']);
  if (v.fShield < 0.85) L.push([`An ${yr(0.45)}`, 'Un grain de poussière, à cette vitesse, c’est une bombe. Il a traversé la coque de part en part.']);
  else if (v.st.shield) L.push([`An ${yr(0.45)}`, 'Le bouclier encaisse un impact par semaine. Il tient.']);
  if (v.fWear < 0.8) L.push([`An ${yr(0.6)}`, 'Les pièces de rechange manquent. Chaque panne coûte un peu plus que la précédente.']);
  else L.push([`An ${yr(0.6)}`, 'Les marges prévues au chantier font la différence. On répare, on recycle, on tient.']);
  if (v.sleepers) L.push([`An ${yr(0.8)}`, `Les ${n0(v.sleepers)} dormeurs rêvent toujours. Les éveillés se relaient pour veiller sur eux depuis trois générations.`]);
  L.push([`An ${yr(0.97)}`, v.st.sail ? 'Déploiement de la voile-miroir. La lumière de l’étoile nous freine, en silence.' : 'Retournement. Les moteurs brûlent la dernière moitié du carburant pour freiner.']);
  return L;
}

export function ending(s, v, kind) {
  const total = Math.round(s.crew), surv = v ? v.survivors : 0;
  let tag, title, text;
  if (kind === 'frozen') { tag = 'Fin'; title = 'Le Grand Gel'; text = 'Le vaisseau n’a jamais quitté son chantier. Le Voile a recouvert l’orbite, puis le silence.'; }
  else if (surv <= 0) { tag = 'Fin'; title = 'Vaisseau fantôme'; text = 'Le vaisseau est arrivé. Plus personne à bord pour le savoir.'; }
  else if (kind === 'alpha') { tag = 'Fin amère'; title = 'Le Voile était déjà là'; text = `${n0(surv)} survivants se mettent en orbite autour d’une étoile rouge sombre, striée de filaments. Les noctiles sont arrivés avant eux.${s.flags.decoded ? ' Le message avait prévenu.' : ' Quelque chose, dans la lumière du Voile, essayait peut-être de prévenir.'}`; }
  else { tag = 'Nouvelle aube'; title = 'Vous n’êtes pas seuls'; text = `${n0(surv)} humains s’éveillent sous une étoile rouge et vivante. En orbite les attend un autre vaisseau, venu de 61 du Cygne. Il émet trois notes, une pause, cinq notes. Cette fois, quelqu’un peut répondre.`; }
  const rank = kind === 'frozen' || surv <= 0 ? '' : surv >= 500 ? 'Arche légendaire' : surv >= 300 ? 'Grande traversée' : surv >= 120 ? 'Traversée réussie' : 'Poignée de rescapés';
  return `<span class="tag">${tag}</span><h2>${title}</h2><p>${text}</p>
    ${v ? `<div class="stats end"><div class="stat"><span>Embarqués</span><b>${n0(total)}</b></div><div class="stat"><span>Arrivés</span><b>${n0(surv)}</b></div><div class="stat"><span>Voyage</span><b>${isFinite(v.years) ? n0(v.years) + ' ans' : '—'}</b></div><div class="stat"><span>Départ</span><b>jour ${Math.floor(s.day) + 1}</b></div></div>` : ''}
    ${rank ? `<p class="rank">${rank}</p>` : ''}
    <div class="choices"><button class="primary" data-act="restart">Rejouer</button><button data-act="view">Regarder la scène</button></div>`;
}
