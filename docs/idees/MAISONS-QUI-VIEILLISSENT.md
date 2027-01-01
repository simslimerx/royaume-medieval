# Idée à développer : les maisons qui se dégradent, et les ruines

**État : idée demandée par le créateur, rien n'est construit, un seul détail est choisi (la maison du joueur peut tomber en ruine).**
**Place : après la fin du chapitre 6.** Elle peut se préparer dès maintenant (fiche, maquette, questions), mais n'entre pas dans le bloc « employés, zones et propriété », qui part seul.

## Ses mots

- « Oui on garde les ruines et ajouté avec cela des états de décrépitude des maisons en fonction des matériaux si les gens ne l'entretien pas »
- « Tu pourrais meme envoyer le tout a la session principale comme prochain idée a développer maintenant mais qu'elle irait apres la fin du chapitre 6 »
- Juste avant, pour un locataire chassé : « la maison peut etre endommager et peut mettre la maison a terre donc tout est permis »

Compris ainsi : (1) une maison à terre laisse une ruine que l'on voit ; (2) une maison que personne n'entretient se dégrade par étapes ; (3) la vitesse et l'aspect dépendent des matériaux.

## Ce que le jeu fait déjà

- **Le toit seul vieillit** (`src/simulation/usure.ts`, `donnees/usure.ts`) : quatre états dessinés (neuf, patiné, vieilli, troué ; `src/rendu/maison/toit-use.ts`). Une année compte 48 jours. À refaire au bout de : chaume 120 jours, bardeaux 144, tuiles 576, tuiles vernissées 720, lauzes et ardoise 960, plomb, cuivre et toit doré 1 200. Un toit à bout laisse passer le froid, sans jamais plus. On le répare avec sa matière.
- **Les murs, les sols, les portes et les meubles ne vieillissent pas.** Chaque mur a bien un nombre `usure` dans `donnees/materiaux.ts` (torchis 0,8 ; bois 0,6 ; colombages 0,45 ; pierre 0,4 ; brique 0,35 ; pierre de taille 0,2 ; marbre 0,1) : il figure parmi les réglages de dessin.
- **Les maisons des familles** : une famille pauvre ne peut plus entretenir son toit, il fuit, elle est moins heureuse, puis elle s'en va (`familles-compte.ts`).
- **La maison laissée par une famille** (`village.ts`, `LAISSEE`) : elle perd de la valeur, de 1 à 0,4 en un an, puis 0,2. Sa fiche dit « En bon état », « Elle s'abîme », « En mauvais état », « Presque en ruine ».
- **Dans le bloc du chapitre 6, pas encore en ligne** (branche `claude/essai-employes-zones`) : un locataire chassé emporte ses biens ; la maison reste comme elle est (45 %), est abîmée (40 %) ou mise à terre (15 %). Mise à terre, elle **disparaît** aujourd'hui sans laisser de trace. Une maison bâtie par le joueur n'est jamais mise à terre : seul son toit s'abîme.
- Des ruines se dessinent déjà, mais comme lieux à découvrir sur la carte (`src/rendu/nature/lieux-pierre.ts`).

## Décidé par le créateur (1er janvier)

**Sa propre maison peut tomber en ruine s'il ne l'entretient pas.** Question posée : « Ta propre maison peut-elle tomber en ruine si tu ne l'entretiens pas ? » Réponse : « Oui ». On lui avait rappelé sa décision du 25 décembre (PROMPT.md : « on répare, on ne reperd pas sa maison ») et conseillé de la garder : pour le manque d'entretien, sa réponse la remplace. Le reste de cette décision tient : rien n'est détruit d'un coup.

Reste à lui demander : ce que deviennent ses meubles et ses réserves quand sa maison tombe, et si la règle « une maison bâtie par le joueur n'est jamais mise à terre par un locataire chassé » (choix de construction du chapitre 6, pas de lui) doit changer aussi.

## Proposition à lui montrer (rien de décidé)

Cinq états pour toute la maison : **neuve → patinée → usée → délabrée → ruine**. Les seuils et durées sont à régler ensuite.

| Matériau des murs | Ce qu'on verrait | Vitesse proposée |
|---|---|---|
| Torchis | fissures, plaques tombées, clayonnage à nu | la plus rapide |
| Bois | planches grises, puis disjointes ou manquantes | rapide |
| Colombages | torchis qui tombe entre les poutres | moyenne |
| Pierre, brique | joints creusés, mousse, pierres tombées du haut | lente |
| Pierre de taille, marbre | ternis, lierre ; presque jamais en ruine | très lente |

- Un toit troué ferait vieillir les murs plus vite : réparer le toit à temps suffirait le plus souvent.
- La ruine : bas de murs et gravats de **ses** matériaux. On la déblaie et l'on récupère une part des matières, ou l'on rebâtit dessus.
- Le jeu prévient bien avant chaque étape, avec la cause et le remède.

## Questions à lui poser, une à la fois, dans la maquette

1. **Ta maison tombe : que deviennent tes meubles et tes réserves ?** Recommandé : ils restent par terre, à ramasser ; rien n'est perdu.
2. **Qui entretient ?** Recommandé : le propriétaire de la maison. Une famille chez elle paie et répare ; la maison que le joueur loue est à sa charge.
3. **Que perd-on dans une maison délabrée ?** Recommandé : froid, bonheur, prix de vente et loyer ; jamais sa vie.
4. **La ruine disparaît-elle seule ?** Recommandé : non, l'herbe la gagne, et elle reste jusqu'à ce qu'on la déblaie.
5. **Combien de matériaux y récupère-t-on ?** Recommandé : environ un tiers, davantage pour la pierre que pour le bois.

## À respecter en la construisant

- Maquette interactive à deux téléphones d'abord, acceptée par lui, avant toute construction (CLAUDE.md).
- `VERSION_ETAT` et `VERSION_GENERATEUR` ne changent pas. Dans une ancienne partie, toutes les maisons sont neuves le jour où la règle s'allume : rien ne tombe à l'ouverture.
- Réparer existe déjà (travail `reparer`, catégorie « Réparer » des employés) : l'étendre aux murs plutôt que d'ajouter un autre travail.
- Le dessin est placé par la graine, comme pour le toit : le même état donne toujours la même maison.
- Une ruine occupe sa place : la compter pour les chemins, les zones, la valeur de la terre et la vente.
- Toutes les données et règles nouvelles passent par un vérificateur indépendant.
