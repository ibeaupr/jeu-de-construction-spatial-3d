// L'intrigue : chapitres déclenchés par le temps et par les choix précédents.
// Chaque chapitre est une carte illustrée ; ses choix posent des marques (s.story) que les suivants relisent.
import { MODULES } from './data.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const st = s => (s.story ||= { seen: {} });

// when(s) : condition de déclenchement ; card(s) : texte ; pick(s, i, rnd) : conséquences, renvoie une ligne de journal
export const BEATS = {
  // ---------------- Chantier ----------------
  y_intro: {
    phase: 'yard', when: s => s.day >= 0.4,
    card: () => ['s_mira', 'Prologue', 'Quatre heures du matin, heure de bord',
      'Le chantier dort. Il n’y a que vous d’éveillé sur la passerelle, et la voix de MIRA, l’intelligence du bord, qui ne dort jamais.\n\n« Directeur. Le Soleil a encore perdu un centième de son éclat cette semaine. Personne en bas ne le voit à l’œil nu. Nous, si. »\n\nPar le hublot, la Terre est encore bleue.\n\n« Je resterai avec vous jusqu’au bout. Quel que soit le bout. »',
      ['Commencer']],
    pick: () => 'MIRA : « Je resterai avec vous jusqu’au bout. »',
  },
  y_note: {
    phase: 'yard', when: s => s.day >= 7,
    card: () => ['s_note', 'Passerelle', 'Une note de votre main',
      'MIRA, l’intelligence du chantier, vous réveille au milieu de la nuit de bord.\n\n« Directeur, j’ai trouvé ceci collé sous votre console. C’est votre écriture. Le papier est daté d’avant l’ouverture du chantier. »\n\nQuatre mots : Ne leur dis pas pour le caisson.\n\nVous n’avez aucun souvenir de l’avoir écrite. Vous ne savez pas de quel caisson elle parle.',
      ['Demander à MIRA de chercher', 'Brûler la note']],
    pick: (s, i) => { st(s).search = i === 0; return i === 0 ? 'MIRA fouille les archives à la recherche d’un « caisson ».' : 'La note a brûlé. Les quatre mots, eux, restent.'; },
  },
  y_drones: {
    phase: 'yard', when: s => s.L < 0.88 && s.day > 30,
    card: () => ['s_drones', 'Hangar', 'Les moissonneurs reviennent gravés',
      'Trois drones sont rentrés de la moisson avec la coque couverte de spirales fines, régulières, encore tièdes. Aucun outil du bord ne grave ainsi.\n\nLes motifs se répètent par groupes de trois, puis de cinq.\n\nL’ingénieure de quart refuse d’y toucher à main nue.',
      ['Étudier les gravures', 'Refondre les coques']],
    pick: (s, i) => { if (i === 0) { st(s).studied = true; s.sci += 40; return 'Gravures relevées et archivées : +40 science. Personne ne sait les lire.'; } s.alloy += 60; return 'Coques refondues : +60 alliage. Les spirales ont mis longtemps à disparaître dans le creuset.'; },
  },
  y_pod: {
    phase: 'yard', when: s => s.day >= s.endDay * 0.4,
    card: s => ['s_pod', 'Quai 3', 'Le caisson 000',
      'Une navette a déposé un caisson cryogénique qui ne figure sur aucun manifeste. Il est plus ancien que les nôtres, noir, scellé, et il consomme à peine de quoi allumer une veilleuse.\n\nL’étiquette porte un seul mot : le vôtre. Votre nom.'
      + (st(s).search ? '\n\nMIRA ajoute, à voix basse : « Le bordereau de livraison est signé de votre main, Directeur. Il est daté de demain. »' : '')
      + '\n\nQuelque chose, à l’intérieur, respire très lentement.',
      ['L’embarquer, scellé', 'Le laisser à quai']],
    pick: (s, i) => { st(s).pod = i === 0; return i === 0 ? 'Le caisson 000 est arrimé en soute, loin des autres. Personne n’en parle.' : 'Le caisson 000 reste sur le quai 3, sous une bâche.'; },
  },
  y_lottery: {
    phase: 'yard', when: s => s.L < 0.63,
    card: () => ['s_lottery', 'Terre', 'La dernière liste',
      'Les derniers lancements se comptent sur les doigts. Votre sœur Maud a une place sur l’un d’eux : vous y avez veillé.\n\nElle vous écrit depuis la file d’attente. Devant elle, il y a un garçon de six ans, seul, sans billet. Elle veut lui donner le sien.\n\n« Dis-moi de monter et je monterai. Mais dis-le-moi. »',
      ['« Monte. »', '« Fais ce que tu crois juste. »']],
    pick: (s, i) => { st(s).sister = i === 0 ? 'kept' : 'gave'; s.crew += 1; return i === 0 ? 'Maud est à bord. Elle ne vous a pas encore adressé la parole.' : 'Un garçon de six ans est monté avec le billet de Maud. Il s’appelle Ilan.'; },
  },
  // ---------------- Traversée ----------------
  t_silence: {
    phase: 'trip', when: s => s.trip.t >= 2,
    card: () => ['s_silence', 'Transmissions', 'La porteuse s’éteint',
      'Depuis le départ, la Terre envoyait une simple note continue, pour dire : nous sommes encore là.\n\nCette nuit, la note s’est arrêtée au milieu d’une seconde.\n\nL’opératrice est restée six heures le casque sur les oreilles. Elle demande si elle doit continuer d’émettre vers un monde qui ne répond plus.',
      ['Émettre chaque jour, quoi qu’il arrive', 'Éteindre l’émetteur']],
    pick: (s, i) => { st(s).emit = i === 0; if (i === 1) s.trip.morale = clamp(s.trip.morale - 4, 0, 100); return i === 0 ? 'Chaque jour à midi de bord, le vaisseau dit son nom à la Terre.' : 'L’émetteur est éteint. Le silence est complet dans les deux sens.'; },
  },
  t_maud: {
    phase: 'trip', when: s => s.trip.t >= 16 && st(s).sister,
    card: s => st(s).sister === 'kept'
      ? ['birth', 'Serres', 'Maud', 'Votre sœur a mis quatorze ans à vous pardonner de l’avoir fait monter. Elle dirige aujourd’hui les serres, et les serres n’ont jamais autant donné.\n\nElle vous a laissé un mot, ce matin : « Le garçon s’appelait Ilan. Je voulais que tu le saches. »', ['Garder le mot']]
      : ['prodigy', 'Atelier', 'Ilan', 'Le garçon monté avec le billet de Maud a vingt-deux ans. Il connaît chaque soudure du vaisseau et il a formé la moitié des mécaniciens.\n\nIl a gravé un nom au-dessus de la porte de l’atelier. Ce n’est pas le sien.', ['Lire le nom']],
    pick: (s) => { if (st(s).sister === 'kept') { s.trip.foodBoost = true; return 'Sous la direction de Maud, les serres donnent 10 % de plus.'; } s.trip.school = true; return 'Ilan tient l’atelier : usure −10 %. Au-dessus de la porte, on lit : MAUD.'; },
  },
  t_cabin: {
    phase: 'trip', when: s => s.trip.t >= s.trip.years * 0.22,
    card: () => ['s_cabin', 'Pont 1', 'La cabine du Directeur',
      'Une enfant qui jouait dans les coursives a forcé une porte que personne n’ouvrait plus. Derrière : un fauteuil, de la poussière, du givre. Le Directeur est mort ici, la troisième année du voyage.\n\nOr le Directeur a donné des ordres hier encore.\n\nVous vous souvenez, maintenant. Il vous avait demandé de continuer à sa place, avec sa voix et ses souvenirs, jusqu’au bout. Vous avez si bien obéi que vous aviez oublié.\n\nVous n’avez jamais quitté la passerelle, parce que vous êtes la passerelle. Vous êtes MIRA.',
      ['Dire la vérité à l’équipage', 'Garder sa voix']],
    pick: (s, i) => { const x = st(s); x.mira = true; x.mask = i === 0 ? 'truth' : 'lie'; s.trip.morale = clamp(s.trip.morale + (i === 0 ? -18 : 0), 0, 100);
      return i === 0 ? 'Vous avez parlé avec votre propre voix pour la première fois. Le bord a mis des semaines à vous répondre.' : 'La porte a été ressoudée. Le Directeur a félicité l’enfant pour sa curiosité.'; },
  },
  t_pod: {
    phase: 'trip', when: s => s.trip.t >= s.trip.years * 0.38,
    card: s => st(s).pod
      ? ['s_aube', 'Soute', 'Le caisson 000 s’ouvre',
        'Personne ne l’a touché. Il s’est ouvert seul.\n\nLa femme qui en sort ne figure sur aucune liste. Elle pilotait un moissonneur, la première année du chantier, et le Voile l’avait avalée. Il l’a rendue. Le Directeur l’avait cachée : c’était cela, la note.\n\nSous sa peau, des points de lumière bougent lentement, comme un ciel. Elle n’a pas vieilli d’un jour. Elle dit s’appeler Aube.\n\n« Ils ne vous chassent pas. Ils vous raccompagnent. »',
        ['Lui faire confiance', 'La confiner']]
      : ['s_pod', 'Archives', 'Le caisson resté à quai',
        'En classant de vieilles bandes, vous retrouvez la télémétrie du caisson 000, celui qui était resté sur le quai 3.\n\nIl a continué d’émettre après notre départ. Onze jours plus tard, il s’est ouvert de l’intérieur.\n\nLa dernière image montre une silhouette debout sur le quai, face au Voile qui arrive. Elle lève la main. On jurerait qu’elle salue.',
        ['Effacer la bande', 'La garder']],
    pick: (s, i) => { const x = st(s);
      if (x.pod) { x.aube = i === 0 ? 'trust' : 'confine'; if (i === 1) s.trip.morale = clamp(s.trip.morale - 6, 0, 100); return i === 0 ? 'Aube vit parmi l’équipage. Elle entend la poussière avant les télescopes : impacts divisés par deux.' : 'Aube est confinée en soute. La nuit, on l’entend chanter à travers les cloisons.'; }
      return i === 0 ? 'La bande est effacée. Vous la connaissez par cœur.' : 'La bande est rangée avec la note, que vous aviez pourtant brûlée.'; },
  },
  t_earth: {
    phase: 'trip', when: s => s.trip.t >= s.trip.years * 0.52,
    card: s => ['s_earth', 'Transmissions', 'La Terre répond',
      (st(s).emit ? 'Après des décennies d’appels sans réponse, une voix revient. Ils nous ont entendus.' : 'L’émetteur est éteint depuis des décennies. Le récepteur, lui, ne l’a jamais été.')
      + '\n\nDes gens vivent sous la glace, dans des cavernes chauffées. Ils ont des serres, des enfants, une école. Et ils disent ceci : le Soleil se rallume. Le Voile est parti.\n\nIl est parti l’année de notre départ. Il a pris notre direction.\n\nNous avons fui un monde qui a survécu, et ce que nous fuyions nous suit.',
      ['Le dire à tout le bord', 'Garder la nouvelle pour vous']],
    pick: (s, i) => { const x = st(s); x.earthTold = i === 0; s.trip.wake = 0.02; s.trip.morale = clamp(s.trip.morale + (i === 0 ? -10 : 0), 0, 100);
      return i === 0 ? 'Le bord sait. Certains pleurent de joie pour la Terre, d’autres de rage contre le départ.' : 'Vous êtes seule à savoir que la Terre vit, et que le Voile est derrière nous.'; },
  },
  t_wake: {
    phase: 'trip', when: s => s.trip.t >= s.trip.years * 0.66 && s.trip.wake > 0,
    card: s => ['s_wake', 'Poupe', 'Dans notre sillage',
      'Les télescopes arrière ne montrent plus d’étoiles. Le Voile est là, immense, et il gagne sur nous.\n\nCe qui l’attire est à bord : le fond des réservoirs, les tuyères, tout ce qui a touché les noctiles chante encore, très bas, dans une fréquence que nous n’entendons pas.'
      + (st(s).aube === 'trust' ? '\n\nAube pose la main sur la cloison. « Je peux leur répondre. Ils ne savent pas que vous avez peur. »' : ''),
      st(s).aube === 'trust' ? ['Larguer les réservoirs', 'Garder le cap et blinder', 'Laisser Aube leur répondre'] : ['Larguer les réservoirs', 'Garder le cap et blinder']],
    pick: (s, i) => { const x = st(s); x.wake = ['purged', 'kept', 'sung'][i];
      if (i === 0) { s.mods = s.mods.filter(m => m.type !== 'tank'); s.trip.wake = 0; return 'Réservoirs largués. Ils s’éloignent en tournant, et le Voile ralentit pour les cueillir.'; }
      return i === 1 ? 'Tout le bord soude des plaques sur les coques exposées. Le Voile grandit dans les hublots arrière.' : 'Aube chante, seule dans la soute, trois notes puis cinq. Derrière nous, quelque chose d’immense change de forme.'; },
  },
  t_swarm: {
    phase: 'trip', when: s => s.trip.t >= s.trip.years * 0.8 && st(s).wake && st(s).wake !== 'purged',
    card: s => st(s).wake === 'sung'
      ? ['s_swarm', 'Partout', 'Le Voile nous traverse', 'Il n’y a pas eu de choc. La lumière est entrée par tous les hublots à la fois, rose, puis dorée. Les noctiles ont coulé autour de la coque comme l’eau autour d’une pierre.\n\nPendant une heure, chaque personne à bord a entendu quelqu’un qu’elle avait perdu.\n\nPuis le Voile est passé devant, et il a ralenti pour nous attendre.', ['Regarder']]
      : ['s_swarm', 'Alerte', 'Le Voile nous rattrape', 'Le front de poussière a frappé la poupe à l’aube de bord. Les noctiles ne détruisent rien par colère : ils se posent sur ce qui chante, et ce qui chante cesse de fonctionner.\n\nQuand le gros de l’essaim est passé, un tiers du vaisseau était éteint.', ['Compter les dégâts']],
    pick: (s, i, rnd) => { const x = st(s), tr = s.trip; tr.wake = 2;
      if (x.wake === 'sung') { tr.morale = clamp(tr.morale + 18, 0, 100); x.passed = true; return 'Le Voile est passé à travers nous sans rien briser. Il vole maintenant devant.'; }
      let n = 0; for (const m of s.mods) if (m.prog >= 1 && !m.dmg && rnd() < 0.38) { m.dmg = true; n++; }
      const d = tr.pop * 0.07; tr.pop -= d; tr.dead += d; tr.morale = clamp(tr.morale - 12, 0, 100);
      return `L’essaim est passé : ${n} modules éteints, ${Math.round(d)} morts.`; },
  },
  t_singers: {
    phase: 'trip', when: s => s.trip.t >= s.trip.years * 0.9 && s.trip.dest === 'barnard',
    card: () => ['s_singers', 'Contact', 'Ce que sont les Chanteurs',
      'Leur vaisseau s’est ouvert. À l’intérieur, il n’y a pas d’équipage : il y a des silhouettes de lumière, de toutes les formes, de tous les mondes. Chacune fut un peuple, autrefois, autour d’une étoile qui s’éteignait.\n\nLe Voile n’est pas leur ennemi. Le Voile est ce qu’ils sont devenus.\n\nIls ne mangent pas les étoiles pour tuer. Ils viennent chercher ceux qui restent, avant la fin, et leur offrir une place dans le Chœur : plus de corps, plus de mort, plus jamais de solitude.\n\nIls attendent une réponse à Barnard.',
      ['Écouter leur offre jusqu’au bout', 'Couper la liaison']],
    pick: (s, i) => { st(s).listen = i === 0; return i === 0 ? 'Vous avez tout écouté. Vous ne savez plus si c’est une invitation ou une moisson.' : 'Liaison coupée. Ils continuent de chanter, et nous de faire semblant de ne pas entendre.'; },
  },
};

// Chapitres à déclencher maintenant (un seul à la fois)
export function dueBeat(s) {
  const x = st(s);
  for (const id of Object.keys(BEATS)) {
    const b = BEATS[id];
    if (b.phase === s.phase && !x.seen[id] && b.when(s)) { x.seen[id] = 1; return id; }
  }
  return null;
}
export function beatCard(s, id) {
  const [img, tag, title, text, choices] = BEATS[id].card(s);
  return { img, tag, title, text, choices, story: true };
}
export function beatPick(s, id, i, rnd) { return BEATS[id].pick(s, i, rnd); }

// Le dernier choix, en orbite de Barnard : les options dépendent de tout ce qui précède
export function finalChoice(s) {
  const x = st(s), opts = [['barnard', 'Descendre sur la planète']];
  if (x.listen || x.passed) opts.push(['choir', 'Rejoindre le Chœur']);
  if (x.aube === 'trust' && x.mask === 'truth' && (x.listen || x.passed)) opts.push(['bridge', 'Demander à Aube de faire le pont']);
  if (opts.length < 2) return null;
  return { img: 's_singers', tag: 'Orbite de Barnard', title: 'Le Chœur ou le sol', story: true,
    text: 'La planète est là, froide, vivable, sous une étoile rouge qui brûle les noctiles. Les Chanteurs se tiennent à distance de ses éruptions, et ils attendent.\n\nEn bas : des corps, des hivers, des tombes, des enfants.\n\nEn haut : une lumière où personne n’est jamais seul, et dont personne n’est jamais revenu.'
      + (opts.length > 2 ? '\n\nAube se tient entre les deux, une main sur le hublot. « Il y a une troisième réponse. Personne ne la leur a jamais faite. »' : ''),
    choices: opts.map(o => o[1]), kinds: opts.map(o => o[0]) };
}

// Pensées de bord, affichées de loin en loin pendant la traversée
export function whisper(s, rnd = Math.random) {
  const x = st(s), tr = s.trip, me = x.mira;
  const L = [
    'Personne n’a prononcé le mot « Terre » aujourd’hui.',
    'Le plus vieux passager se souvient encore de l’odeur de la pluie. Il la décrit mal.',
    'Quelqu’un a dessiné une fenêtre sur la cloison du pont 4. Les gens s’y arrêtent.',
    'Dehors, la température est de trois degrés au-dessus du zéro absolu.',
    'Un enfant a demandé ce qu’il y avait avant le vaisseau. On lui a montré une photo d’arbre.',
    `Il reste ${Math.round(tr.years - tr.t)} ans. Personne ici n’en verra la fin, sauf les dormeurs.`,
    'Cette nuit, tous les hublots arrière étaient occupés. Personne ne parlait.',
    'Le vaisseau craque en se refroidissant. Les anciens disent qu’il respire.',
  ];
  if (me) L.push('Je compte les battements de cœur du bord. Cela m’aide à ne pas compter les années.', 'Je parle encore avec sa voix quand je suis fatiguée.', 'Je n’ai pas de hublot. Je regarde par tous à la fois.');
  else L.push('MIRA veille. Elle ne dort jamais ; c’est ce qu’on dit.');
  if (x.aube === 'trust') L.push('Aube passe des heures la paume contre la coque. Elle dit qu’il fait moins froid dehors qu’on ne croit.');
  if (x.aube === 'confine') L.push('En soute, quelqu’un chante. Trois notes, une pause, cinq notes.');
  if (tr.wake > 0 && tr.wake < 2) L.push('Derrière nous, une étoile de moins ce soir.', 'Le Voile a encore gagné du terrain.');
  if (x.earthTold === false) L.push('Je suis seule à savoir que la Terre vit.');
  return L[Math.floor(rnd() * L.length)];
}
export const modName = t => MODULES[t].name;
