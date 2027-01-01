// Héritage : ce qui survit d'une partie à l'autre (points, avantages, défis, records).
import { PERKS, FEATS, TECHS } from './data.js';

const KEY = 'derniere-lumiere.meta.v1';
const blank = () => ({ points: 0, perks: {}, feats: {}, runs: 0, best: 0, diff: 'normal' });

export function loadMeta() {
  try { return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return blank(); }
}
export function saveMeta(m) { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) { /* stockage indisponible */ } }

export function buyPerk(m, id) {
  const p = PERKS[id]; if (!p || m.perks[id] || m.points < p.cost) return false;
  m.points -= p.cost; m.perks[id] = 1; saveMeta(m); return true;
}

// Fin de partie : défis accomplis et points d'héritage gagnés
export function award(m, s, res, kind) {
  const surv = res ? res.survivors : 0, got = [];
  const test = {
    arrive: surv > 0, s300: surv >= 300, s800: surv >= 800,
    vite: surv > 0 && res.years < 60, sansvoile: surv > 0 && !res.sailUsed,
    intacte: surv > 0 && res.dead < 0.05 * res.start, drones: surv > 0 && s.lost === 0,
    savant: Object.keys(TECHS).every(t => s.tech[t]), dur: surv > 0 && s.diff === 'hard', chant: !!(s.trip && s.trip.answered),
    verite: !!(s.story && s.story.mask === 'truth'), choeur: kind === 'choir', pont: kind === 'bridge',
  };
  for (const f of Object.keys(FEATS)) if (test[f] && !m.feats[f]) { m.feats[f] = 1; got.push(f); }
  const gained = (surv > 0 ? 1 : 0) + Math.floor(surv / 150) + got.length;
  m.points += gained; m.runs++; m.best = Math.max(m.best, surv); saveMeta(m);
  return { gained, feats: got };
}
