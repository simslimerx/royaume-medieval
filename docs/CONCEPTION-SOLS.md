# Plus de routes, seulement des sols

Décisions du créateur : PROMPT.md, « Plus de routes, seulement des sols ». Les points marqués **?** attendent une réponse ; ma proposition y est écrite.

**État** : fait dans le modèle. Les routes sont converties à la lecture, toujours : il n'y a plus de drapeau. Mode d'emploi : `src/modele/GUIDE.md`, « Chemins, ponts et portails ».

## 1. Le principe

Un chemin est un sol peint dehors (`etat.dallages`). L'outil Route, les fiches `route_*` et `TracePose.ponts` disparaissent. Clôtures, haies, vignes et banderoles restent des tracés. Une seule chose s'ajoute à l'état : les ponts.

## 2. Tracer

- **À main levée** : `casesPinceauSol` puis `peindreSol`, comme aujourd'hui.
- **De point en point** : `nouvelleChaine({ genre: 'sol', sol, largeur })`, puis `viserChaine`, `avancerChaine`, `reculerChaine`, comme les murs. Mêmes aimants, angles arrondis, un pas d'annulation par trait. Le trait se peint sur la grille d'un demi-mètre ; le rendu adoucit déjà les biais. Il s'arrête aux murs, comme le pinceau.
- **Largeurs** : 0,5 · 1 · 2 · **3** · 4 m. J'ajoute 3 m, la largeur des anciens chemins de terre.
- On perd une chose : une route se déplaçait d'un bloc. Un sol se gomme et se repeint.

## 3. Les ponts : un objet à part

`etat.ponts?: readonly PontPose[]`, avec `PontPose = { id, a, b, largeur, sol, graine }` : deux points de rive dans le monde, et un tablier droit entre eux. Je ne marque pas des cases « sur l'eau » : un trait tremblé donnerait un pont tordu, et le dessin actuel (`dessinerPont`) demande justement deux points et une largeur. L'eau ne se possède pas : aucune case de `dallages` n'est jamais sur l'eau.

- **Bâti tout seul** quand le trait (main levée ou point en point) quitte une rive à soi et en retrouve une autre. Il faut le chemin du doigt, pas seulement les cases : `peindreSol(etat, cases, sol, { trait, largeur })`. Sans `trait`, pas de pont.
- **Règle d'aujourd'hui gardée** : les deux rives sont à moi, 30 m au plus (`PONT_MAX`), mesurés de rive à rive, en rivière comme sur un lac étroit. Sinon le sol se peint jusqu'à la rive, et un avis dit pourquoi il n'y a pas de pont.
- **Largeur** : celle du pinceau, 1 m au moins.
- **Tablier** : bois pour la terre battue et les planchers, pierre pour le reste.
- **Il disparaît** quand on le gomme, quand il n'y a plus de sol peint à l'une de ses deux têtes, ou quand on rend une de ses rives. Repeint d'une rive à l'autre avec un autre sol, il en change.
- **Prix** : comme aujourd'hui, celui du sol sur sa surface. **?** Un vrai prix de pont est à équilibrer plus tard.

## 4. Bords

Confirmé : rien à enregistrer. Le rendu décide par matière : terre et gravier fondus dans l'herbe, le reste à bordure nette, deux sols qui se touchent fondus entre eux. Les masques suffisent, il n'a qu'à lire les sols voisins.

## 5. Marcher

Un champ `marche` dans chaque fiche de `SOLS`, et `coutMarche(etat, point)` : le coût du sol ou du pont, null ailleurs. Herbe = 1.

| Sol | Coût | |
|---|---|---|
| Pavés, dalles de pierre, brique | 0,6 | comme la route d'aujourd'hui |
| Carreaux, damier, marbres, mosaïque, dalles à cabochons | 0,65 | durs, mais glissants |
| Gravier | 0,7 | |
| Bois et parquets | 0,75 | |
| Terre battue | 0,8 | comme le sol peint d'aujourd'hui |

Un pont a le coût de son sol. Un chemin de terre ralentit donc un peu : il valait 0,6 comme toute route. La neige continue de compter tous ces sols comme durs (seuil actuel : 0,8).

## 6. Traverser une clôture

Un sol peint n'ouvre rien : une cour pavée des deux côtés d'une clôture ferait un trou que personne n'a voulu. À la place, un **vrai portail** :

- `TracePose.portails?: readonly { id; ou; largeur; modele; habitude? }[]`, `ou` en mètres le long de la clôture. Il suit la clôture qu'on déplace. Commandes : `poserPortail`, `glisserPortail`, `supprimerPortail`.
- **Posé tout seul**, avec l'avis « Un portail est posé dans la clôture. », dans trois cas : un chemin tracé de point en point traverse la clôture ; un chemin peint à main levée passe pour de bon de l'autre côté (60 cm) ; une clôture est posée après coup en travers d'un chemin. Rien si l'on longe la clôture, ni pour une cour (4,5 m et plus d'un bord à l'autre).
- À la conversion, chaque endroit où une route traversait une clôture reçoit son portail : aucun passage ne se ferme.
- **C'est une porte** : son identifiant vit dans `etat.portes` ; on l'ouvre, on le ferme, on le barre. Ouvert au départ. Habitudes : « Toujours ouvert » (par défaut), « Fermé la nuit », « Toujours fermé ». **?** Le client peut encore préférer un simple passage : il suffit de ne pas proposer ces boutons.
- **Muret** tracé avec l'outil Mur : même règle, mais c'est un passage libre qui s'ouvre, de 3 m au plus. Le « muret de pierre » du Jardin est une clôture : il reçoit un portail.

## 7. Convertir les parties

`VERSION_ETAT` est à 4, dès maintenant, car ponts et portails s'enregistrent déjà : une page restée sur l'ancienne version refuse la partie au lieu de l'abîmer.

- `route_terre` devient terre battue, `route_gravier` gravier, `route_pavee` pavés. Largeurs gardées : 3, 3,5 et 4 m. Ponts convertis en `PontPose`, portails ajoutés aux clôtures traversées.
- Là où une route passait sur un sol peint, c'est elle qu'on voyait : elle l'emporte. Entre deux routes, la dernière tracée.
- **Aucun sol ne manque**, et je ne propose pas de « terre de chemin ». Trois variantes se perdent : bande herbeuse au milieu, gravier gris, pavés gris à bordure de granit. **?** À recréer plus tard comme sols de plus si le client y tient.
- Largeur arrondie au demi-mètre le plus proche : 3,5 m restent 3,5 m. Les pavés prennent la teinte blonde de l'ancienne route pavée (`PALETTE.pave`).
- Là où une route croisait un vieux pont, elle s'y raccorde au lieu d'en bâtir un second par-dessus.
- Le bord d'une route pouvait dépasser du terrain : ce morceau, 2 m au plus, n'est pas repris, car un sol se peint chez soi.
- Plans personnels : ils ne contiennent pas de routes. Pays copiés : convertis comme les autres à l'ouverture. Le village d'essai, bâti par du code, doit peindre ses rues (interface).

## 8. Ce qui dépendait des routes

| Sujet | Désormais |
|---|---|
| Terrain possédé | Pareil : on ne peint que chez soi, seul un pont passe au-dessus de l'eau |
| Maison sur une route | Permise : elle cache le sol sans l'effacer. « Une route passe au milieu : c'est une cour » disparaît |
| Mur en travers d'un chemin | Permis, le sol reste dessous |
| Lieu à découvrir | Une route pouvait le traverser, un sol non : je lève ce refus pour les sols |
| Arbres et rochers | Le sol les contourne, comme aujourd'hui |
| Lampadaires et objets « au bord de la route » | Aucune règle ne les y attache : rien à changer |
| Devis | Au mètre carré. Pavés un peu plus chers, gravier un peu moins ; la terre ne demande plus de pierre |
| Chantier | Une route se bâtissait par les gens, un sol peint apparaît d'un coup. **?** À la simulation d'en faire un travail au chapitre 3 |

## 9. Qui change quoi

- **Modèle (moi, R1)** : `dallage.ts`, `ponts.ts`, `chaine.ts`, `murs.ts`, `regles.ts`, `sauvegarde.ts`, `territoire.ts`, `historique.ts`, `donnees/materiaux.ts` (`marche`), `jeu/contrat.ts` (`ponts`, `portails`, version 4).
- **Rendu** : `exterieur/dallages.ts` (bords et fondus) ; portail dans les dessins de clôture et de haie ; `dessinerPont` gardé. `routes.ts`, `routes-geometrie.ts`, `routes-matieres.ts` et `carrefours.ts` partent quand l'aperçu et la planche n'en ont plus besoin.
- **Moteur** : peindre `etat.dallages` lui-même et `etat.ponts` ; retirer les tronçons, `voisins` et `largeurRoute` de `sujets.ts`, le cas `pont` d'`atelier.ts` ; chemins vus de très loin (`symboles`, dans `moteur.ts`) d'après les dallages.
- **Interface** : retirer l'onglet et le rayon Routes ; dans l'outil Sol, choix « pinceau » ou « de point en point », largeur 3 m, `trait` transmis, avis de pont et de portail ; carte et aide ; `essai/village.ts` et ses quatre rues. Retirer le peintre de sols provisoire (`dallages.ts`) quand le moteur est prêt.
- **Simulation** : `grille.ts` lit `coutMarche` et les ponts ; `pieux` lit `portails` au lieu des routes ; `MARCHE.route` et `MARCHE.pave` partent ; `chantiers.ts` sans `ponts`.
- **Catalogue** : la rubrique Routes part ; pont et portail à montrer. `recettes.ts` : trois recettes de route à retirer.
- **Générateur de carte** : il ne trace ni route ni pont praticable, seulement le « vieux pont », un lieu à découvrir. Rien à changer.
- **Aperçu, planche, bancs** (`src/apercu`, `src/planche`, `jeu/banc/scene-carte.ts`) : ils dessinent des routes à la main, à refaire en sols.

**Ordre** : le modèle garde l'ancien type de tracé lisible jusqu'à ce que rendu et moteur dessinent bords, ponts et portails. La conversion ne s'allume qu'à ce moment : sinon les ponts du joueur deviendraient invisibles.
