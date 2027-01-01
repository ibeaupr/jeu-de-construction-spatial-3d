// Données du jeu : modules, recherches, destinations, héritage, constantes physiques.
// Unités : masse en tonnes, puissance et chaleur en MW, poussée en MN.

export const K = {
  SEG_LEN: 10,          // longueur d'un segment de poutre (unités de scène)
  MAX_SEGS: 9,
  VE: 0.1,              // vitesse d'éjection du moteur à noctiles, en fraction de c
  C_MS: 299792458,      // m/s
  GIMBAL_MAX: 6,        // débattement maximal des tuyères, en degrés
  SIGMA: 5.670e-8,      // constante de Stefan-Boltzmann
  EMISSIVITY: 0.9,
  T_MAX: 750,           // température maximale des radiateurs, K
  DAY_SECONDS: 2.5,     // durée d'un jour de chantier à vitesse x1
  YEAR_SECONDS: 22,     // durée d'une année de traversée à vitesse x1
  END_DAY: 480,
  CREW_MASS: 0.5,
  CARGO_BASE: 150,      // soute intégrée au module de commandement, en tonnes
  BUILD_YEARS: 1 / 20,  // en route, un jour de chantier vaut un vingtième d'année
};

export const CORE = { mass: 150, power: 5, heat: 2, beds: 20, food: 20, air: 20, radArea: 150, sci: 0.3 };
export const SPINE = { mass: 40, cost: { alloy: 60 } };

export const MODULES = {
  hab:     { name: 'Habitat', slot: 'radial', mass: 120, cost: { alloy: 150, ice: 40 }, build: 7, power: -2, heat: 1, beds: 80,
             desc: '80 couchettes. Chaque passager éveillé doit aussi être nourri et respirer.' },
  farm:    { name: 'Serre', slot: 'radial', mass: 90, cost: { alloy: 100, ice: 80 }, build: 6, power: -3, heat: 1, food: 120, wear: 1.2,
             desc: 'Nourrit 120 personnes. Fonctionne sous lampes, donc gourmande en énergie.' },
  recyc:   { name: 'Recycleur', slot: 'radial', mass: 60, cost: { alloy: 90, ice: 30 }, build: 5, power: -2, heat: 0.5, air: 160, wear: 1.2,
             desc: 'Boucle fermée air et eau pour 160 personnes.' },
  tank:    { name: 'Réservoir', slot: 'radial', mass: 30, cost: { alloy: 70 }, build: 4, fuelCap: 500, wear: 0.3,
             desc: 'Stocke 500 t de noctiles. Plus de carburant, plus de vitesse, moins d’années de voyage.' },
  engine:  { name: 'Moteur à noctiles', slot: 'tail', mass: 80, cost: { alloy: 200 }, build: 9, thrust: 2, heatBurn: 8, wear: 0.5,
             desc: 'Poussée de 2 MN. Un montage asymétrique fait tourner le vaisseau.' },
  reactor: { name: 'Réacteur', slot: 'radial', mass: 100, cost: { alloy: 180, ice: 20 }, build: 8, power: 12, heat: 10, wear: 1.3,
             desc: '+12 MW, même loin du Soleil. Dégage 10 MW de chaleur à évacuer.' },
  solar:   { name: 'Panneaux solaires', slot: 'radial', mass: 20, cost: { alloy: 50 }, build: 3, solar: 6, wear: 0.3,
             desc: '+6 MW en plein Soleil. Leur rendement baisse avec lui, et tombe à zéro en route.' },
  rad:     { name: 'Radiateur', slot: 'radial', mass: 25, cost: { alloy: 60 }, build: 3, radArea: 800, wear: 0.8,
             desc: '800 m² rayonnants. Dans le vide, la chaleur ne part que par rayonnement.' },
  lab:     { name: 'Laboratoire', slot: 'radial', mass: 60, cost: { alloy: 120, ice: 20 }, build: 6, power: -3, heat: 0.5, sci: 1,
             desc: '+1 point de science par jour. La recherche continue pendant la traversée.' },
  workshop:{ name: 'Atelier', slot: 'radial', mass: 70, cost: { alloy: 140 }, build: 6, power: -2, heat: 0.5,
             desc: 'En route : usure réduite de 30 %, réparations automatiques et construction de modules avec les pièces en soute.' },
  hold:    { name: 'Soute', slot: 'radial', mass: 20, cost: { alloy: 50 }, build: 3, cargo: 400, wear: 0.3,
             desc: '+400 t d’alliage et de glace emportés. En route, c’est la seule réserve de pièces et d’eau.' },
  obs:     { name: 'Observatoire', slot: 'radial', mass: 40, cost: { alloy: 110, ice: 10 }, build: 5, power: -1, sci: 0.5, wear: 0.7,
             desc: 'Voit venir la poussière : impacts divisés par deux en route. +0,5 science par jour.' },
  garden:  { name: 'Jardin', slot: 'radial', mass: 80, cost: { alloy: 120, ice: 100 }, build: 7, power: -2, heat: 0.5, food: 40,
             desc: 'Des arbres sous un dôme. Nourrit 40 personnes et soutient le moral pendant la traversée.' },
  hangar:  { name: 'Hangar à navettes', slot: 'radial', mass: 90, cost: { alloy: 170 }, build: 8, power: -1, wear: 0.6,
             desc: 'Embarquement deux fois plus rapide au chantier, escales deux fois plus riches en route.' },
  laser:   { name: 'Déflecteur', slot: 'radial', mass: 50, cost: { alloy: 150 }, build: 7, power: -4, heat: 1,
             desc: 'Vaporise les grains de poussière avant l’impact : deux tiers des impacts évités.' },
  shield:  { name: 'Bouclier', slot: 'nose', mass: 150, cost: { alloy: 220, ice: 100 }, build: 10, wear: 0.4,
             desc: 'À 5 % de la vitesse de la lumière, un grain de poussière frappe comme un obus.' },
  antenna: { name: 'Antenne', slot: 'radial', mass: 30, cost: { alloy: 80 }, build: 4, power: -1, wear: 0.6,
             desc: 'Grande parabole d’écoute. Quelque chose module la lumière du Voile.' },
  cryo:    { name: 'Dortoir cryogénique', slot: 'radial', mass: 70, cost: { alloy: 160, ice: 60 }, build: 8, power: -4, heat: 1, cryoBeds: 200, locked: true,
             desc: '200 dormeurs. Ni vivres ni air, seulement du froid et du courant.' },
  sail:    { name: 'Voile-miroir', slot: 'collar', mass: 40, cost: { alloy: 250 }, build: 12, locked: true, wear: 0.4,
             desc: 'Freine sur la lumière de l’étoile d’arrivée : tout le carburant sert à accélérer.' },
};
export const BUILD_ORDER = ['tank', 'engine', 'hab', 'farm', 'recyc', 'reactor', 'solar', 'rad', 'lab', 'workshop', 'hold', 'obs', 'garden', 'hangar', 'laser', 'shield', 'antenna', 'cryo', 'sail'];

export const TECHS = {
  drones2:  { name: 'Essaims autonomes', cost: 60, desc: 'Rendement des drones +30 %.' },
  alliages: { name: 'Alliages légers', cost: 80, desc: 'Masse des modules −15 %.' },
  cardan:   { name: 'Cardans étendus', cost: 70, desc: 'Les tuyères compensent jusqu’à 10° de déséquilibre.' },
  blindage: { name: 'Drones blindés', cost: 90, desc: 'Pertes de moissonneurs divisées par 2,5.' },
  gouttes:  { name: 'Radiateurs à gouttelettes', cost: 90, desc: 'Surface rayonnante des radiateurs +50 %.' },
  ecologie: { name: 'Écologie fermée', cost: 130, desc: 'Serres et recycleurs : capacité +40 %.' },
  medecine: { name: 'Médecine du long cours', cost: 120, desc: 'En route : mortalité naturelle et épidémies réduites.' },
  fusion:   { name: 'Réacteur compact', cost: 140, desc: 'Puissance des réacteurs +50 %, même chaleur.' },
  automates:{ name: 'Automates de réparation', cost: 160, desc: 'En route : usure de tous les modules −40 %.' },
  tuyeres:  { name: 'Tuyères magnétiques', cost: 200, desc: 'Vitesse d’éjection +20 % : plus de Δv pour le même carburant.' },
};

export const DESTS = {
  alpha:   { name: 'Alpha du Centaure', ly: 4.37, note: 'La plus proche. Étoile jumelle du Soleil.' },
  barnard: { name: 'Étoile de Barnard', ly: 5.96, note: 'Naine rouge. Ses éruptions brûlent les noctiles.', locked: true },
};

export const TASKS = {
  mine:    { name: 'Mines d’astéroïdes', unit: 'alliage' },
  ice:     { name: 'Comètes', unit: 'glace' },
  harvest: { name: 'Moisson du Voile', unit: 'noctiles' },
};

// Modules améliorables : chaque niveau ajoute 50 % de rendement et 25 % de masse
export const UPGRADABLE = ['hab', 'farm', 'recyc', 'tank', 'reactor', 'solar', 'rad', 'lab', 'hold', 'cryo', 'garden'];
export const MAX_LEVEL = 3;

export const DIFFS = {
  easy:   { name: 'Apprenti', days: 1.25, wear: 0.8, desc: '600 jours de chantier, usure douce.' },
  normal: { name: 'Ingénieur', days: 1, wear: 1, desc: '480 jours. L’expérience prévue.' },
  hard:   { name: 'Survivant', days: 0.8, wear: 1.3, desc: '384 jours, usure rapide, aucune indulgence.' },
};

// Héritage : avantages permanents achetés avec les points gagnés à chaque traversée
export const PERKS = {
  stock:   { name: 'Entrepôts pleins', cost: 2, desc: 'Départ avec +200 alliage et +100 glace.' },
  drones:  { name: 'Flotte héritée', cost: 2, desc: 'Départ avec 3 drones de plus.' },
  ecoute:  { name: 'Oreille exercée', cost: 2, desc: 'Le signal se décode deux fois plus vite.' },
  savoir:  { name: 'Archives sauvées', cost: 3, desc: 'Départ avec 60 points de science.' },
  coque:   { name: 'Coques éprouvées', cost: 4, desc: 'Usure en route −20 %.' },
  sursis:  { name: 'Sursis', cost: 4, desc: 'Le Voile arrive 40 jours plus tard.' },
};
export const FEATS = {
  arrive:   'Arriver avec des survivants',
  s300:     'Arriver à 300',
  s800:     'Arriver à 800',
  vite:     'Traversée en moins de 60 ans',
  sansvoile:'Arriver sans voile-miroir',
  intacte:  'Perdre moins de 5 % des éveillés en route',
  drones:   'Ne perdre aucun drone',
  savant:   'Terminer toutes les recherches',
  dur:      'Arriver en difficulté Survivant',
  chant:    'Répondre aux Chanteurs',
  verite:   'Dire la vérité au bord',
  choeur:   'Rejoindre le Chœur',
  pont:     'Obtenir la troisième réponse',
};
