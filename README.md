# Dernière lumière

Jeu 3D de construction, de gestion et de survie, jouable au doigt sur iPhone et iPad (et à la souris sur ordinateur).

Une poussière vivante, le Voile, dévore le Soleil. Vous avez 330 jours pour assembler en orbite, module par module, le vaisseau qui emportera ce qui peut l'être vers une autre étoile.

## Jouer

Le jeu est un site statique : aucune installation, aucune compilation.

- **En ligne** : activer GitHub Pages (Settings → Pages → branche `main`, dossier racine), puis ouvrir l'adresse indiquée.
- **En local** : servir le dossier avec n'importe quel serveur web, par exemple `python3 -m http.server`, puis ouvrir `http://localhost:8000`.

Une connexion est nécessaire : three.js et les polices sont chargées depuis des CDN publics.

## Organisation

| Fichier | Rôle |
| --- | --- |
| `index.html` | Page et structure de l'interface |
| `css/style.css` | Styles |
| `js/data.js` | Modules, destinations, constantes physiques |
| `js/sim.js` | Simulation : économie, physique du vaisseau, événements (sans DOM ni 3D) |
| `js/space.js` | Décor : ciel, Soleil, Terre, Voile, drones |
| `js/shipview.js` | Modèles 3D du vaisseau et points d'ancrage |
| `js/ui.js` | Bandeau, panneaux, fiches, écrans de fin |
| `js/audio.js` | Son procédural |
| `js/main.js` | Rendu, caméra tactile, actions, lancement et voyage |

## Physique

- Équation de Tsiolkovski : Δv = vₑ · ln(m₀ / m₁)
- Équilibre thermique des radiateurs : P = ε σ A T⁴
- Centre de masse et ligne de poussée : au-delà de 6° de cardan, le vaisseau part en vrille
