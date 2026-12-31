# La fenêtre d'un atelier : les choix du créateur

Les décisions du 30 décembre (une seule fenêtre, des lignes, la file, les deux d'un coup, l'avis au babillard) sont dans `maquettes-atelier/DECISIONS-ATELIER.md`, sur la branche `claude/essai-ch6-atelier-maquette`. Voici celles du 31 décembre, copiées depuis la page « Les ateliers à toucher ».

1. **Comment écrire une ligne** : trois petites lignes. Le nom ; les matières ; la durée et qui le fera.
2. **La durée** : un seul chiffre, tout compris (« 15 h », « 2 jours et demi »). Le détail se lit dans la ligne dépliée.
3. **Une matière qui manque** : « 0 / 16 », en pâle.
4. **Le titre au-dessus des lignes** : un mot par atelier, et non « À faire » partout. Toujours la même forme, « À » et un verbe : `TITRES`, dans `src/jeu/interface/atelier.ts`.
5. **Le mot du bouton** : « Commander ». C'est le seul mot du jeu pour demander un ouvrage ; « Lancer » ne se dit plus.
6. **La quantité** : l'icône avec « ×4 ». Sous l'image de ce qui sort (« ×4 »), à côté de l'image de chaque matière (« ×12 », ou « 0 / 16 » en pâle). « 4 barres de fer », en toutes lettres, se lit dans la ligne dépliée et se dit à la voix.

Tous les ateliers ont la même fenêtre, bloc par bloc : le gabarit est décrit dans `src/jeu/interface/royaume/GUIDE.md`, et `tests/interface/atelier-gabarit.test.ts` ouvre chacun d'eux pour le vérifier.

## Reste à faire

- Un meuble fait à un atelier (lot 5) attend « En réserve », sous le toit. Aucun écran ne permet encore de l'en sortir pour le placer : la règle existe (`ressortirMeuble`), pas son bouton. À dessiner et à faire choisir avant de mettre en ligne la première recette de meuble d'atelier.
- Dans Construire, ce qui se fait à un atelier se lit dans la liste de sa case : « Se fait à l'atelier », sans prix, bouton gris.
