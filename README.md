# Dernière lumière

Jeu 3D de construction, de gestion et de survie, jouable au doigt sur iPhone et iPad (et à la souris sur ordinateur).

Une poussière vivante, le Voile, dévore le Soleil. Vous dirigez le dernier chantier orbital : assemblez le vaisseau module par module avant que le Voile n'atteigne la Terre, puis menez-le, génération après génération, jusqu'à une autre étoile.

## Le jeu

- **Acte I, le chantier** : 480 jours pour construire. Dix-neuf types de modules, améliorables jusqu'au niveau 3, drones à répartir, dix recherches.
- **Acte II, la traversée** : des décennies de route à gérer. Usure et pannes, pièces en soute, rations, naissances, moral.
- **L'intrigue** : treize chapitres illustrés, du prologue à l'orbite d'arrivée. Une note de votre main, un caisson sans manifeste, une voix qui n'est pas celle qu'on croit, et quelque chose dans le sillage. Les choix ouvrent ou ferment six fins.
- **Héritage** : chaque traversée rapporte des points à dépenser en avantages permanents. Trois difficultés, treize défis.
- **Sauvegarde** : automatique sur l'appareil, plus un code à copier pour transférer la partie.

## Jouer

Le jeu est un site statique : aucune installation, aucune compilation.

- **En ligne** : https://ibeaupr.github.io/jeu-de-construction-spatial-3d/
- **En local** : servir le dossier avec n'importe quel serveur web, par exemple `python3 -m http.server`, puis ouvrir `http://localhost:8000`.

Une connexion est nécessaire : three.js et les polices sont chargées depuis des CDN publics.

## Organisation

| Fichier | Rôle |
| --- | --- |
| `index.html`, `css/style.css` | Page, structure de l'interface, styles |
| `js/data.js` | Modules, recherches, destinations, héritage, constantes physiques |
| `js/sim.js` | Simulation : économie, physique du vaisseau, traversée, événements (sans DOM ni 3D) |
| `js/story.js` | Intrigue : chapitres, choix, dernier choix, pensées de bord |
| `js/meta.js` | Héritage : points, avantages, défis |
| `js/space.js` | Décor : ciel, Soleil, Terre, Voile, drones |
| `js/shipview.js` | Vaisseau en 3D, chargement des modèles, points d'ancrage |
| `js/fx.js` | Effets : reflets d'objectif, étincelles, ondes de choc, traînées, passe finale |
| `js/props.js` | Décor 3D : cale sèche, station, astéroïdes, navettes et drones |
| `js/ambient.js` | Fonds vivants : nébuleuses, comète, étoiles filantes, le Voile dans le sillage |
| `js/ui.js` | Bandeau, panneaux, fiches, écrans de fin |
| `js/audio.js` | Son procédural |
| `js/main.js` | Rendu, caméra tactile, actions, lancement, traversée, arrivée |
| `models/*.glb` | Modèles 3D des modules (générés avec Higgsfield, compressés meshopt + WebP) |
| `env/*.jpg` | Ciels à 360° du chantier, de la traversée et de l'arrivée (générés avec Higgsfield) |
| `img/*.jpg` | Illustrations des événements et des fins (générées avec Higgsfield) |

## Physique

- Équation de Tsiolkovski : Δv = vₑ · ln(m₀ / m₁)
- Équilibre thermique des radiateurs : P = ε σ A T⁴
- Centre de masse et ligne de poussée : au-delà du débattement des tuyères, le vaisseau part en vrille
