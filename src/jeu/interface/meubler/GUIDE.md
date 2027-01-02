# Ce que Construire sait des meubles et des matières

Le tiroir lui-même est dans `../construire/` (voir son guide). Ici, rien ne se touche : on range, on lit, on explique.

- `rubriques.ts` : où est rangée chaque chose. Un meuble ajouté dans `src/donnees/meubles.ts`, un objet du dehors ou une matière doit y entrer : un test le réclame. En attendant, il paraît sous « Autres », dans Décorer.
- `donnees.ts` : ce qui est offert, « Possible » ou ce qui manque (`etatCarte`, donc `faisable`), l'amélioration d'un meuble posé.
- `lecture.ts` et `panneau.ts` : le petit « i ». Tout vient des fiches et des règles ; `corpsInfos` le dessine.
- `place.ts` : où poser un petit menu sans cacher ce que l'on a touché.

`../tiroirs/offre.ts` est la seule porte vers `estOffert` : listes, loupe, plans et catalogue y passent. Sans `simulation.richesse`, tout passe et l'ordre ne change pas.
