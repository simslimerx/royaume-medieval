# La vue en biais dans le jeu : le plan proposé

Proposé le 2 janvier, pas encore accepté par le créateur. Ses choix : `docs/DECISIONS-VUE-EN-BIAIS.md`. La maquette : `docs/maquettes/vue-en-biais/`.

## Règles pour toutes les étapes
- La vue du dessus reste, et reste celle par défaut. La vue en biais s'ajoute, derrière un bouton.
- Seul l'affichage change : ni `src/simulation`, ni `src/modele`, ni la sauvegarde. `VERSION_ETAT` et `VERSION_GENERATEUR` ne bougent pas.
- Ce qui n'est pas encore refait se montre quand même, avec son dessin du dessus mis en hauteur (premier tour de la maquette). Rien ne manque jamais à l'écran.
- Chaque étape : maquette si l'écran change, essais, GitHub vert, vérificateur, son accord, puis la session principale met en ligne.

## Ce qu'il y a à refaire (compté dans le code)
| | Dans le jeu | Refait dans la maquette |
|---|---|---|
| Meubles | 174 sortes, 411 modèles | 14 sortes |
| Arbres et plantes | 24 | 3 (chêne, arbre bleu, buisson) |
| Mobilier urbain | 57 | 0 |
| Clôtures et portails | 16 | 3 |
| Murs / toits / portes et fenêtres | 10 / 10 / 14 | 2 / 2 / 2 |
| Métiers des gens | 80 tenues, 79 gestes | 2 tenues, 2 gestes |
| Bêtes d'élevage | 15 | 2 |
| Animaux sauvages, lieux, rochers | 18 | 0 |

## Les étapes
1. **L'essai de force.** Dans la maquette, un grand village et beaucoup de gens, pour mesurer sur son téléphone. Si ça rame et qu'on ne sait pas l'alléger, on s'arrête là.
2. **Regarder.** Sa vraie partie en biais, pour regarder seulement : se promener, tourner, ouvrir les toits, jour et nuit. Terrain, eau, montagnes, murs, toits et arbres. De loin, on revient à la vue du dessus. Gens et bêtes posés avec deux ou trois corps simples.
3. **Les gens et les bêtes.** Un corps commun, puis les tenues, puis les gestes les plus fréquents d'abord.
4. **Les objets, par lots.** Les plus courants d'abord, un lot par maquette. Peut avancer en même temps que l'étape 3.
5. **Toucher.** Toucher une personne, un meuble ou une maison en biais ouvre sa fiche.
6. **Le reste du monde.** Saisons, neige, pluie, brouillard, champs, chantiers, mine et étages.
7. **Construire en biais.** Seulement s'il le veut encore : la vue du dessus restera plus précise pour tracer.

On peut s'arrêter après chaque étape à partir de la 2 : ce qui est fait sert déjà.

## Les risques
- La vitesse et la chaleur du téléphone : inconnues, d'où l'étape 1.
- Deux vues à entretenir : chaque nouvel objet du jeu devra être dessiné deux fois.
- Le moteur d'aujourd'hui range des images plates ; la vue en biais aura le sien, à côté, sans le modifier.
