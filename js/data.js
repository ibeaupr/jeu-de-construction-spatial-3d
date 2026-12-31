// Données du jeu : modules, destinations, constantes physiques.
// Unités : masse en tonnes, puissance et chaleur en MW, poussée en MN.

export const K = {
  SEG_LEN: 10,          // longueur d'un segment de poutre (unités de scène)
  MAX_SEGS: 6,
  VE: 0.1,              // vitesse d'éjection du moteur à noctiles, en fraction de c
  C_MS: 299792458,      // m/s
  GIMBAL_MAX: 6,        // débattement maximal des tuyères, en degrés
  SIGMA: 5.670e-8,      // constante de Stefan-Boltzmann
  EMISSIVITY: 0.9,
  T_MAX: 750,           // température maximale des radiateurs, K
  DAY_SECONDS: 2,       // durée d'un jour à vitesse x1
  END_DAY: 330,
  CREW_MASS: 0.5,
};

export const CORE = { mass: 150, power: 5, heat: 2, beds: 20, food: 20, air: 20, radArea: 150 };
export const SPINE = { mass: 40, cost: { alloy: 60 } };

export const MODULES = {
  hab:     { name: 'Habitat', slot: 'radial', mass: 120, cost: { alloy: 150, ice: 40 }, build: 7, power: -2, heat: 1, beds: 80,
             desc: '80 couchettes. Chaque passager éveillé doit aussi être nourri et respirer.' },
  farm:    { name: 'Serre', slot: 'radial', mass: 90, cost: { alloy: 100, ice: 80 }, build: 6, power: -3, heat: 1, food: 120,
             desc: 'Nourrit 120 personnes. Fonctionne sous lampes, donc gourmande en énergie.' },
  recyc:   { name: 'Recycleur', slot: 'radial', mass: 60, cost: { alloy: 90, ice: 30 }, build: 5, power: -2, heat: 0.5, air: 160,
             desc: 'Boucle fermée air et eau pour 160 personnes.' },
  tank:    { name: 'Réservoir', slot: 'radial', mass: 30, cost: { alloy: 70 }, build: 4, fuelCap: 500,
             desc: 'Stocke 500 t de noctiles. Plus de carburant, plus de vitesse, moins d’années de voyage.' },
  engine:  { name: 'Moteur à noctiles', slot: 'tail', mass: 80, cost: { alloy: 200 }, build: 9, thrust: 2, heatBurn: 8,
             desc: 'Poussée de 2 MN. Un montage asymétrique fait tourner le vaisseau.' },
  reactor: { name: 'Réacteur', slot: 'radial', mass: 100, cost: { alloy: 180, ice: 20 }, build: 8, power: 12, heat: 10,
             desc: '+12 MW, même loin du Soleil. Dégage 10 MW de chaleur à évacuer.' },
  solar:   { name: 'Panneaux solaires', slot: 'radial', mass: 20, cost: { alloy: 50 }, build: 3, solar: 6,
             desc: '+6 MW en plein Soleil. Leur rendement baisse avec lui, et tombe à zéro en route.' },
  rad:     { name: 'Radiateur', slot: 'radial', mass: 25, cost: { alloy: 60 }, build: 3, radArea: 800,
             desc: '800 m² rayonnants. Dans le vide, la chaleur ne part que par rayonnement.' },
  shield:  { name: 'Bouclier', slot: 'nose', mass: 150, cost: { alloy: 220, ice: 100 }, build: 10,
             desc: 'À 5 % de la vitesse de la lumière, un grain de poussière frappe comme un obus.' },
  antenna: { name: 'Antenne', slot: 'radial', mass: 30, cost: { alloy: 80 }, build: 4, power: -1,
             desc: 'Grande parabole d’écoute. Quelque chose module la lumière du Voile.' },
  cryo:    { name: 'Dortoir cryogénique', slot: 'radial', mass: 70, cost: { alloy: 160, ice: 60 }, build: 8, power: -4, heat: 1, cryoBeds: 200, locked: true,
             desc: '200 dormeurs. Ni vivres ni air, seulement du froid et du courant.' },
  sail:    { name: 'Voile-miroir', slot: 'collar', mass: 40, cost: { alloy: 250 }, build: 12, locked: true,
             desc: 'Freine sur la lumière de l’étoile d’arrivée : tout le carburant sert à accélérer.' },
};
export const BUILD_ORDER = ['tank', 'engine', 'hab', 'farm', 'recyc', 'reactor', 'solar', 'rad', 'shield', 'antenna', 'cryo', 'sail'];

export const DESTS = {
  alpha:   { name: 'Alpha du Centaure', ly: 4.37, note: 'La plus proche. Étoile jumelle du Soleil.' },
  barnard: { name: 'Étoile de Barnard', ly: 5.96, note: 'Naine rouge. Ses éruptions brûlent les noctiles.', locked: true },
};

export const TASKS = {
  mine:    { name: 'Mines d’astéroïdes', unit: 'alliage' },
  ice:     { name: 'Comètes', unit: 'glace' },
  harvest: { name: 'Moisson du Voile', unit: 'noctiles' },
};
