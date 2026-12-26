# Chapitre 4, premier lot : le plan

> Préparé le 26 décembre, sans écrire de code. La partie A est pour le créateur. Le reste est pour ceux qui construisent.
> `docs/REPONSES-CREATEUR.md` fait foi. Les chiffres marqués **(proposé)** sont un premier jet, à régler en jouant.

---

## A. Résumé pour le créateur

### Ce que le lot apporte

| | Ce que tu verras |
|---|---|
| **Niveaux et rangs** | Ton avoir compte tout : maisons, meubles, terres, bêtes, outils, réserves, pièces. Il te place sur l'échelle, du Quêteux au Prince. La page Royaume dit les pièces qu'il manque. On ne te montre que ce qui est à trois niveaux au-dessus de toi, ou moins. |
| **Royaume en cinq rubriques** | Aujourd'hui, Mon rang, Gens, Biens, Argent, comme sur tes maquettes. |
| **La mine à étages** | Cinq étages, de −1 à −5, avec des flèches au bord de l'écran. On descend par un puits et son échelle. Plus bas, c'est plus long et bien plus riche. Une mine finie s'effondre sur ordre, et la roche redevient neuve. |
| **Les fours** | Le bas fourneau, puis le four de fondeur. Le minerai devient des barres, avec du charbon de bois ou de la mine. |
| **La soif** | Une sixième jauge. On boit une fois par jour, au puits, à la rivière, à la cruche ou à l'outre. |
| **Les métiers** | Trente-huit de plus. Ton personnage prend le tablier du métier qu'il exerce. |
| **Les sentiers** | L'herbe se couche, s'éclaircit, puis laisse la terre nue là où les gens passent souvent. |

### Ce qui reste grisé

- **Les impôts, l'estime, la réputation et la zone commune** : prêts, mais sans effet tant qu'il n'y a pas de familles. Le bouton ne répond pas.
- **Familles, Ma famille, Emprunts, Chronique** : la place est faite dans les menus.
- **Dix-sept métiers** qui n'ont encore rien à faire, comme le banquier ou le curé (partie C.iii).

### Dans ton pays déjà commencé

- Rien n'est retiré, ni meuble, ni mur, ni galerie.
- Tu reçois directement le niveau et le rang que ton avoir vaut, avec une seule annonce.
- Ta mine d'aujourd'hui devient l'étage −1, avec des filons pleins.
- Tu as dix jours tranquilles avant que la soif compte.

### Ce qui attend tes ordres

Les familles, le mariage et la succession, la chasse, l'élevage, l'argent et les prêts, la météo. Après ce lot, on s'arrête.

### Trois choses à savoir

1. **Le diamant pourrait tout casser.** Avec 2 000 diamants par poche et dix coups par jour, un seul mineur gagnerait 168 000 pièces par an. Je garde tes quantités, mais un coup donne un morceau de **minerai brut**, et il en faut plusieurs pour une barre ou une pierre (question 1).
2. **L'eau peut être loin.** Ton personnage marche 30 mètres par heure de jeu. Une rivière à 80 mètres lui prend plus de cinq heures aller et retour. La cruche à la maison est donc la vraie solution.
3. **Personne ne sait encore cuire de briques.** Le four de fondeur en demande. Je propose de les cuire dans la même meule que le charbon (question 2).

---

## B. État des lieux

Tout ce qui suit a été lu dans le code, sauf mention « non vérifié ».

### 1. Niveaux et rangs

| Existe déjà | Où |
|---|---|
| Neuf niveaux, avec leur nom | `src/donnees/niveaux.ts`, `NIVEAUX` |
| Une valeur du domaine : pièces, meubles faits et rangés, maisons couvertes | `src/simulation/mobilier.ts`, `richesseDe(etat)` |
| Le niveau des meubles du marchand, d'après cette valeur | même fichier, `niveauDuMarchand`, `meublesDuMarchand` ; seuils dans `donnees/commerce.ts`, `MOBILIER.richesse` (400 à 120 000) |
| Le prix de tout | `src/economie/couts.ts` : `coutRessource`, `coutMeuble`, `coutAmelioration`, `devisMaison` |
| Le prix d'une case de terre, et l'achat | `src/modele/prix-terrain.ts`, `prixCase`, `prixZone` ; `src/simulation/visites.ts`, `devisAchat`, `acheterTerrain` |
| La page Royaume, en cinq onglets **différents** de la maquette | `src/jeu/interface/royaume/page.ts`, `ONGLETS_ROYAUME` (Aujourd'hui, Réserves, Gens, Logements, Commerce) |
| Le petit menu des meubles, ouvert sur son niveau | `src/jeu/interface/application.ts`, `sourceMeubler.niveau` |
| Les lettres, avec un parchemin | `src/simulation/visites.ts`, `lettres` ; `royaume/lettre.ts` |

| Manque | Remarque |
|---|---|
| L'avoir complet | Terres, bêtes, charrettes, outils, réserves, clôtures, puits, ponts, usure des toits : rien de cela n'est compté |
| Le prix payé pour les terres | `acheterTerrain` retire les pièces et n'en garde **aucune trace** |
| Le niveau de 1 à 30 de chaque chose | La table est dans l'annexe de `CONCEPTION-RICHESSE.md` (365 lignes). Il y manque l'enclume et le soufflet de forge, ajoutés depuis |
| Le filtre « trois niveaux » | Aucun filtre par richesse. `ajouts.ts` ne cache que ce qui n'est pas allumé |
| Rang, refus, fête, alerte de baisse | Rien |

### 2. Étages sous la montagne

| Existe déjà | Où |
|---|---|
| Creuser case par case : galerie, carrière, demeure | `src/simulation/montagne.ts` : `trierRoche`, `creuser`, `ouvrirCase`, `annulerCreusement` |
| Ce que donne une case | `src/simulation/roche.ts` : `extrait`, `gisementEn`, `pocheEn`, `profondeursDe` |
| Réglages | `src/simulation/donnees/montagne.ts` : `ROCHE`, `FILON`, `POCHES`, `PAR_PROFONDEUR`, `PROFONDEUR` (40 m) |
| Dessin des galeries, étais, lumières, bouches | `src/rendu/terrain/roche.ts` (`dessinerSousRoche`, `lumieresRoche`), `terrain/mine.ts` |
| Montrer ou cacher l'intérieur | `src/jeu/moteur/fouilles.ts`, `Fouille.suivre` et `cache` |
| Forge à la main | `src/simulation/outils.ts`, `maForge`, `forgerOutil` ; recettes `FACONS` dans `donnees/outils.ts` |
| Modèle d'un four spécial, éteint | `src/simulation/legendes.ts`, `src/donnees/legendes.ts` (`FONTES`) |

| Manque | Remarque |
|---|---|
| Un étage pour les gens, les tas, les cases | `Personne`, `Stock` et `CaseCreusee` n'ont que `x` et `y` ; la grille de marche est à plat |
| Un filon qui dure | Aujourd'hui, une case s'ouvre **une fois** et donne tout d'un coup. « Un coup donne 1 » n'existe pas |
| Le minerai | La mine donne directement des « barres » de fer ou de cuivre |
| Une fabrique qui tourne | Les recettes `TRANSFORMATIONS` (briques, tuiles, chaux, clous, bronze, acier) ne servent qu'à **calculer des prix**. Aucun fichier de `src/simulation` ne les lit |
| Effondrer | `montagne.creusees` ne fait que grandir |

### 3. Soif et métiers

| Existe déjà | Où |
|---|---|
| Quatre besoins et leurs effets | `simulation/contrat.ts`, `Besoins` ; `gens.ts` : `subir`, `decider`, `vigueur` ; `donnees/besoins.ts` : `GENE`, `SANTE`, `SIGNES`, `SEUILS` |
| Trouver le puits ou la rive | `src/simulation/eau.ts`, `pointDEau` (80 m au plus) |
| Un verre de bière ou de vin au repas | `src/simulation/cuisine.ts`, `boire` |
| Les petites jauges (Repas, Sommeil, Chaleur, Repos, Santé) | `src/jeu/interface/fiches.ts`, `jaugesDuJoueur` ; `vie.ts` |
| **32** métiers (les documents disent 33) | `src/donnees/metiers.ts` |
| Les leçons, pour n'importe quel métier | `src/simulation/lecons.ts`, `prendreLecon`, `ardeurDApprenti` |
| Les journaliers, à tour de rôle | `src/simulation/embauche.ts`, `accueillir` ; `METIERS_JOURNALIERS` |
| Le métier vers la tenue | `src/simulation/dessin.ts`, table `ROLES` et `apparence` (d'après `vocation`) |
| Soixante tenues | `src/rendu/personnages/roles.ts` |
| Une charge de cuisinier, à part des métiers | `cuisine.cuisiniers` dans `cuisine-etat.ts` |

Manquent : la jauge, l'outre, la cruche comme réserve d'eau, les 38 métiers, le compte des heures par métier, le tablier qui change.

### 4. Impôts, estime, lieux communs

| Existe déjà | Où |
|---|---|
| Déclarer commun un **objet** | `src/simulation/cultures.ts`, `declarerCommun`, `estCommun` ; `cuisine.communs` |
| Tracer un rond de travail au doigt | `src/jeu/interface/dictee.ts` |

Manque tout le reste. La réponse la plus récente veut une **zone tracée**, et non des objets déclarés : `communs` reste lisible, mais la zone le remplace.

### 5. Sentiers dans l'herbe

| Existe déjà | Où | Peut servir ? |
|---|---|---|
| Compter les trajets | `src/simulation/pistes.ts`, `compterTrajet`, `tracerSillage` | **Non tel quel** : tout s'arrête sans neige, 60 trajets au plus, et le dégel efface tout |
| Dessiner un sentier | `src/rendu/nature/traces.ts`, `peindreSentier` | La géométrie seulement : sa largeur dépend de la neige |
| Tuiles de traces | `src/jeu/moteur/empreintes.ts`, `Empreintes.suivre` | Oui, en levant le « rien sans neige » |
| Terre nue que l'herbe regagne par les bords | `src/rendu/terrain/repousse.ts`, `peindreRepousse` | **Oui** : dessinée, essayée, jamais branchée |
| Vitesse de marche par case | `src/simulation/grille.ts`, `fabriquer` ; `MARCHE` | Oui |

La météo n'est **pas** dans ce lot : `Orage.montree` (`src/jeu/moteur/orage.ts`) reste faux.

---

## C. Les trois conceptions

### C.i La soif

**La jauge (proposé)**

| Réglage | Valeur | Pourquoi |
|---|---:|---|
| Montée | 1 en 48 heures | Boire une fois par jour suffit largement |
| Il boit au repas, si l'eau est là | dès 0,4 (environ 19 h) | Une fois par jour, sans aucun geste |
| Il quitte son ouvrage pour boire | 0,45 (environ 22 h) | Avant toute gêne |
| Signe et alerte | 0,6 (environ 29 h) | « Alerte bien avant » |
| Il travaille moins bien | dès 0,7 ; à 1, il garde 70 % de ses moyens | Même forme que `GENE` |
| La santé baisse | dès 0,97 ; douze jours pour tomber à zéro | Plus doux que la faim (cinq jours). Personne ne meurt |

**Où l'on boit**, du plus simple au plus long :

| Source | Contenance | Effet |
|---|---|---|
| Bière ou vin au repas | 0,05 tonnelet, comme aujourd'hui | Soif à zéro |
| Son outre | 4 gorgées | Boit sur place, n'importe où |
| La cruche de la maison | 8 gorgées | Boit au repas |
| Puits, fontaine, rivière, lac, mer, canal | Sans fin | Il s'y rend, six minutes |
| En passant à moins de 3 m d'une eau, si la soif dépasse 0,25 | — | Boit sans détour |

Une gorgée vaut une journée pour une personne. Toute eau est bonne.

**Pourquoi la cruche compte.** `ALLURE` vaut 30 mètres par heure de jeu.

| Distance de l'eau | Aller et retour | Seul, avec une cruche |
|---:|---:|---:|
| 15 m | 1 h | 8 min par jour |
| 40 m | 2 h 40 | 20 min par jour |
| 80 m | 5 h 20 | 40 min par jour |

**Recettes (proposé)**, avec des ressources existantes :

| Objet | Matériaux | Travail | Remarque |
|---|---|---|---|
| Cruche | 2 argile, 1 paille | 3 h, seul | C'est le meuble **« Cruche et bols »** déjà au catalogue (`cruche_bols`, même recette) : il devient utile, sans nouveau dessin |
| Outre | 1 peau | 3 h, seul | Objet à part, comme la ligne de pêche. Un collet donne un quart de peau : quatre prises |
| Puits de fortune | 20 pierres, 6 bûches | 2,5 jours, seul | Le puits actuel demande 40 pierres, 6 planches, 1 fer et six jours de maçon : trop pour un débutant loin de l'eau (question 3) |

- **Remplir la cruche** : un travail, comme garnir le feu. Le personnage et ses gens s'en chargent seuls.
- **Remplir l'outre** : tout seul en buvant ; ou par « Remplir l'outre » au puits (maquette b21).
- **Ce n'est pas une ressource.** L'eau se compte en gorgées dans son propre état : ni stock, ni prix, ni ligne au marché.

**Alertes**

| Quand | Phrase |
|---|---|
| À l'allumage, dans un pays ancien | « Il te faut maintenant boire chaque jour. L'eau la plus proche est par ici. » |
| Soif de 0,6 | « Tu as soif : envoie-toi boire au puits. » |
| Eau à plus de 40 m, sans cruche | « L'eau est loin : fais une cruche, avec deux paniers d'argile et de la paille. » |
| Aucune eau à moins de 200 m | « Il n'y a pas d'eau près de chez toi : bâtis un puits. » |

**Répit** : dix jours pour un pays ancien, sur le modèle de `REPIT`. Pour un pays neuf, la première journée part à zéro.
**À mesurer** : `tests/simulation/premiere-annee.test.ts` et `equilibre.test.ts` jouent déjà des années entières. Ils doivent rester verts **sans** baisser leurs seuils.

### C.ii Les étages

**Quel étage est la mine d'aujourd'hui ?** L'étage **−1**. La maquette A le montre ainsi : on entre de plain-pied au pied de la montagne, et le premier puits mène de −1 à −2. Rien de déjà creusé ne change donc de place. L'étage 0 est la surface, montagne fermée. Les demeures et les carrières restent où elles sont.

**Les cinq étages (proposé, sauf les poches, validées)**

| Étage | On y trouve | Poche | Heures par case | Étais, pour 2 cases | Lumière | Coups par jour | Une poche dure, seul |
|---:|---|---:|---:|---:|---|---:|---:|
| −1 | charbon, fer | 60 | 4,5 | 2 bûches | aucune à fournir | 10 | 6 jours |
| −2 | cuivre, étain, plomb, et au-dessus | 120 | 5,5 | 3 | 1 torche pour 4 cases | 8 | 15 jours |
| −3 | argent, et au-dessus | 300 | 7 | 4 | 1 torche pour 3 | 6 | 50 jours |
| −4 | or, et au-dessus | 800 | 9 | 5 | 1 lanterne pour 3 | 5 | 160 jours |
| −5 | lapis, émeraude, diamant, et au-dessus | 2 000 | 12 | 6 | 1 lanterne pour 3 | 4 | 500 jours |

- Une torche : 1 bûche, 1 paille. Une lanterne : 1 fer, 1 bougie. Posées une fois, elles ne s'éteignent pas.
- La ligne −1 garde les réglages du chapitre 3.
- Un étage ne s'étend **que sous la montagne**, à 40 m au plus de son terrain, comme aujourd'hui.
- Mithril et runite : veines de −4 et −5, écrites, éteintes avec `activerLegendes`.

**Pourquoi le minerai doit être brut**

| | Valeur d'une unité finie | À dix par jour, un mineur gagne | Poche entière |
|---|---:|---:|---:|
| Règle d'aujourd'hui (`FILON.journee`) | — | 15 par jour, quel que soit le métal | — |
| Fer, à 1 barre par coup | 8 | 80 par jour | 480 |
| Or, à 1 pépite par coup | 120 | 1 200 par jour | 96 000 |
| Diamant, à 1 par coup | 350 | **3 500 par jour, 168 000 par an** | **700 000** |

Le niveau 25 demande 915 500 pièces. Il faut donc une parade :

| Un coup donne 1 | Valeur | Pour une unité finie | Un mineur produit par jour | Poche entière |
|---|---:|---|---:|---:|
| Minerai de fer | 1,5 | 3 pour une barre | 15 | 90 |
| Charbon de mine | 3 | prêt à brûler | 30 | 180 |
| Minerai de cuivre ou d'étain | 2,5 | 4 pour une barre | 20 | 300 |
| Minerai de plomb | 2 | 4 pour une barre | 16 | 240 |
| Minerai d'argent | 5 | 8 pour une barre | 30 | 1 500 |
| Minerai d'or | 9 | 12 pour une pépite | 45 | 7 200 |
| Pierre brute, au fond | 15 | lapis 6, émeraude 12, diamant 23 | 60 | 30 000 |

Un bon mineur au fond rapporte alors environ 2 900 pièces par an : c'est l'ordre de grandeur que `CONCEPTION-RICHESSE.md` prévoit pour une mine. **Le prix des barres ne change pas.** Les nouvelles recettes des fours vont dans une table à part ; `fer`, `cuivre` et les autres gardent leur `valeur` écrite.

**Un filon qui dure**

1. La roche est découpée en blocs de 3 × 3 m, comme `POCHES` aujourd'hui. Un tirage dit si un bloc est une poche, et de quoi.
2. Une galerie qui entre dans le bloc **ouvre** le filon. La case creusée donne de la pierre, comme les autres.
3. Le mineur reste dans la galerie et frappe la paroi : travail « Exploiter ce filon », un minerai par coup.
4. Vide, le filon disparaît du mur. La galerie reste.
5. Seuls les filons **ouverts** sont enregistrés, avec ce qu'il reste.

**La sauvegarde**

| Champ | Contenu | Absent veut dire |
|---|---|---|
| `CaseCreusee.etage` | −2 à −5 | −1 |
| `ProjetRoche.etage` | idem | −1 |
| `montagne.puits` | `{ x, y, de }` : du plancher de `de` à l'étage d'en dessous | aucun |
| `montagne.filons` | `{ bloc, etage, ressource, reste }` | rien d'ouvert |
| `montagne.tirages` | par bloc effondré, combien de fois | premier tirage |
| `Personne.etage` | −1 à −5 | à la surface, **ou** à −1 si sa case y est creusée |
| `Stock.etage` | −2 à −5 | surface ou −1 |

**Passer d'un étage à l'autre**

- `rejoindre` (`gens.ts`) est le **seul** endroit où une personne choisit son chemin pour travailler, manger ou dormir. C'est là qu'on ajoute la règle : si le but est à un autre étage, il va d'abord au puits le plus proche qui y mène, monte ou descend (six minutes par étage), puis repart.
- `grilleDe(etat, etage)` rend une grille par étage profond : tout est roche, sauf les cases ouvertes de cet étage. La surface et −1 gardent la grille actuelle, commune, sans changement.
- `degager` et `coince` lisent la grille : sans l'étage, quelqu'un à −3 serait « dans la roche » et **poussé dehors à la surface**. Même piège pour `demeureEn`, `maisonOu`, `couche` et la portée de voix (`entend`).
- Refusé : ranger les étages à côté de la carte, avec un `x` décalé. Toutes les recherches « au plus proche » et tous les contrôles de bord seraient faux.
- Le minerai tombe en tas sur place, avec son étage. On le remonte à la main, quatre charges par voyage.

**Ce que voit le moteur**

- `Affichage.etage?: { lieu: string; n: number }`. `lieu` vaut `montagne` ici, et l'identifiant d'une maison plus tard : c'est ce qui rend l'outil réutilisable.
- 0 : montagne fermée. −1 : ce que montre aujourd'hui la montagne ouverte. −2 et plus bas : noir, l'étage choisi éclairé, celui du dessus très pâle.
- Les gens et les tas d'un autre étage ne se dessinent pas.
- Le sélecteur paraît quand une mine est à l'écran. Il ne propose que les étages creusés, plus le suivant quand on trace un puits. Le bouton « Moi » amène au bon étage.

**Les fours**

| | Meule | Bas fourneau | Four de fondeur |
|---|---|---|---|
| Se pose | Dehors, à 4 m de tout toit | Dehors | Dehors ou sous une halle |
| Se bâtit avec | 2 heures ; refaite à chaque fois | 20 argile, 12 pierres, 2 jours, seul | 24 briques, 10 argile, 8 pierres, 1 cuir, 5 jours de maçon |
| Fait | Charbon de bois ; briques, tuiles, chaux | Fer, cuivre, étain, plomb | Tout, avec bronze, acier, argent, or |
| Durée | 2 jours, sans personne après l'allumage | 1 jour par fournée | Une demi-journée |
| Rendement | 6 bûches donnent 10 charbons de bois ; 13 avec un charbonnier | 4 minerais de fer pour une barre | 3 pour une barre |
| Sans le métier | Oui | Oui, plus lentement | Il faut un fondeur |

- **Le charbon** : deux ressources. Un charbon de mine (3 pièces) chauffe comme **deux** charbons de bois (1,5 chacun). Une seule fonction `prendreCharbon` sert aux fours et à la forge ; sinon `FACONS` refuserait le charbon de bois.
- Les pierres brutes se dégrossissent à terre, comme on taille la pierre (`taillerPierre`), par un orfèvre ou un tailleur de pierre.
- Le fer déjà en réserve reste du fer en barres.

**Faire effondrer**

1. On touche la bouche d'une mine : « Faire effondrer ». Le bouton n'agit que si **tous ses filons ouverts sont vides** ; sinon il dit ce qu'il reste.
2. Une question confirme. Puis c'est un travail de quatre heures à l'entrée.
3. Le jeu attend que tout le monde soit sorti et pose les tas restants devant la bouche.
4. Il retire les galeries reliées à cette bouche, à tous les étages, et leurs puits. Il rend la moitié des étais et des lanternes.
5. Chaque bloc touché passe au **tirage suivant** : `hacher(graine, étage, bloc, tirage)`. De nouveaux minerais, toujours les mêmes pour la même partie.
6. Une demeure ou une carrière reliée ne bouge pas. La galerie s'arrête à son mur.

> **Piège vérifié :** `grilleDe` reconnaît les galeries à leur **nombre** (`montagne.creusees.length`, `grille.ts`). Effondrer dix cases puis en creuser dix laisserait de vieux trajets en mémoire. Il faut un numéro de révision.

**La mine du chapitre 3, déjà creusée**

| Dans la sauvegarde | Devient |
|---|---|
| Cases creusées | Les mêmes, à −1 |
| Un filon entamé | Une poche **pleine** : le joueur y gagne |
| Projets en cours, avec leurs matériaux | Continuent sans changement |
| Filons connus (`connus`) | Restent connus |
| Filons rares que la carte place à −1 | Restent, avec une poche de 60 (question 4) |
| Poches cachées jamais vues | Retirées au sort selon le nouveau tableau : le joueur ne les connaissait pas |
| Meubles d'une demeure | Inchangés (`montagne.meubles`) |

### C.iii Les métiers

**Trois règles**

1. **Aucun métier n'est obligatoire pour vivre.** Il rend une chose plus rapide, meilleure ou possible.
2. **On ne change jamais le métier d'une recette existante.** Son salaire entre dans le prix : un couvreur à la place du charpentier changerait le prix de tous les toits, et l'essai qui fige les prix tomberait. L'aide d'un métier va dans une table à part, `AIDES`.
3. **Un métier qui n'a rien à faire ne se présente pas.** Il figure en grisé dans la liste des métiers.

**Les 21 qui servent dès ce lot (salaires proposés)**

| Métier | Salaire | Ce qu'il change maintenant | Tenue déjà dessinée ? |
|---|---:|---|---|
| Cuisinier | 14 | Remplace la charge actuelle : plats 4 et 5, plus de rations | `cuisiniere` ; version homme à faire |
| Couvreur | 18 | Toits et réparations un tiers plus vite ; ils vieillissent moins vite | Oui, `couvreur` |
| Charbonnier | 12 | 13 charbons de bois au lieu de 10 | Oui, `charbonnier` |
| Chaufournier | 14 | Chaux : un quart de plus par fournée | À faire |
| Tuilier-briquetier | 15 | Briques et tuiles : un quart de plus | `potier`, à retoucher |
| Terrassier | 12 | Fossés, canaux, remblais, fondations un tiers plus vite | `manoeuvre`, à retoucher |
| Puisatier | 16 | Puits d'eau et puits de mine deux fois plus vite | À faire |
| Charretier | 13 | Charge et décharge deux fois plus vite, une charge de plus | À faire |
| Maréchal-ferrant | 19 | Le cheval ferré va un dixième plus vite | `forgeron`, à retoucher |
| Charron | 18 | Fabrique une charrette au lieu de l'acheter ; araire deux fois plus vite | `charpentier`, à retoucher |
| Bourrelier-sellier | 16 | Outre de 6 gorgées ; bête attelée moins vite fatiguée | `tanneur`, à retoucher |
| Tonnelier | 17 | Tonneau, baquet, bassine, seau deux fois plus vite | Oui, `tonnelier` |
| Boucher | 14 | Un tiers de viande en plus sur les prises | Oui, `boucher` |
| Saunier | 12 | Viande et poisson salés se gardent un quart plus longtemps | À faire |
| Cordier | 13 | Collets et lignes durent deux fois plus ; échelle de puits plus vite | À faire |
| Fileuse | 12 | Un quart de tissu en plus sur le lin | À faire |
| Herboriste | 14 | Herbes : un tiers de plus ; chacun guérit un quart plus vite | À faire |
| Soigneur | 20 | Un malade guérit deux fois plus vite | `medecin`, à simplifier |
| Ménestrel | 16 | La fête donne deux fois plus d'entrain | Oui, `menestrel` |
| Intendant | 24 | Tient le babillard sans que le joueur s'y rende, et dit ce qui manque | À faire |
| Armurier | 26 | Outils d'acier et de bronze : un quart de durée en plus | `forgeron`, à retoucher |

**Les 17 qui attendent**

| Métier | Salaire | Attend | Tenue déjà dessinée ? |
|---|---:|---|---|
| Berger | 11 | l'élevage | Oui, `berger` |
| Fromager | 13 | l'élevage | `vachere`, version homme à faire |
| Cordonnier | 16 | les habits qui s'usent | À faire |
| Barbier | 15 | les familles | À faire |
| Sage-femme | 16 | les naissances | À faire |
| Maître d'école | 20 | les enfants | `scribe` |
| Curé | 18 | l'église | Oui, `pretre` |
| Aubergiste | 18 | les visiteurs et l'auberge | Oui, `tavernier` |
| Boutiquier | 18 | les familles et le marché | `marchand` |
| Colporteur | 13 | les autres villages | Oui, `colporteur` |
| Banquier | 30 | les prêts | `bourgeois` |
| Garde | 16 | les vols, puis la noblesse | Oui, `garde` |
| Prévôt | 28 | la justice | À faire |
| Chasseur | 14 | la chasse | Oui, `chasseur` |
| Veneur | 20 | la chasse et la noblesse | À faire |
| Fauconnier | 22 | la chasse et la noblesse | À faire |
| Héraut | 18 | la noblesse | `messager` |

**Arrivée, spécialité, tablier**

- **Journaliers.** Ils viennent à tour de rôle, un tous les quatre jours au plus. Avec vingt et un noms de plus dans la même liste, un charpentier ne passerait presque jamais. Donc : **une fois sur deux** la liste d'aujourd'hui, une fois sur deux un métier **utile à ce que tu as** (un bas fourneau appelle un fondeur, un cheval un maréchal-ferrant).
- **Les 32 anciens** restent. Fondeur et orfèvre trouvent enfin un ouvrage.
- **Leçons** : `lecons.ts` marche déjà pour tous. Il faut seulement une phrase par métier dans `OUVRE`.
- **Spécialité** : on compte les heures par métier (`Personne.heures`). La plus longue, dès 40 heures, est écrite dans la fiche.
- **Tablier** : `Personne.tenue`, le métier du dernier ouvrage tenu une heure. Sans cette heure, il se changerait sans cesse. Le joueur garde son chapeau et son foulard rouges.
- **Cuisinier** : `cuisine.cuisiniers[id]` se recopie une fois dans `metiers.cuisinier`.

---

## D. Les seuils dans un pays existant

### Comment l'avoir se calcule

Une fonction neuve, `avoirDe(etat)`, dans `src/simulation/avoir.ts`. **Ne pas agrandir `richesseDe`** : ses seuils partent de 400. Avec les terres, un débutant à 7 500 pièces ferait venir au marchand des meubles de l'ancien niveau 5. Le marchand passera, lui aussi, à la règle des trois niveaux.

| Famille montrée au joueur | Compte pour | S'appuie sur |
|---|---|---|
| Pièces | tout | `simulation.pieces` |
| Maisons | tout ; le toit, de tout à la moitié selon son usure | `devisMaison`, `simulation.usure` |
| Meubles, posés et rangés | tout | `coutMeuble`, `coutAmelioration` (la fonction `valeur` de `mobilier.ts`, privée, à rendre publique) |
| Terres | départ : 1 600 m² à 3,90 ; achetées : prix payé ; reçues : un quart par an | à écrire |
| Dehors : clôtures, puits, ponts, sols, canaux, fours | tout ; le bois selon son âge | recettes du dehors ; canaux : heures de travail |
| Bêtes et charrettes | selon l'état | `ACHATS.prix` (âne 180, cheval 600, charrette 160) |
| Outils | selon l'usure | `FACONS`, `outils.liste` |
| Métaux finis, pierres, bijoux | tout | `coutRessource` |
| Matériaux et minerais bruts | trois quarts | `coutRessource` |
| Vivres qui se gardent | la moitié | `coutRessource`, `RANGEMENT` |
| Frais, récoltes au champ, paille, graines | rien | — |

Garde-fou de `CONCEPTION-RICHESSE.md` : matériaux et vivres ensemble ne dépassent jamais un cinquième de l'avoir hors terres. Calcul **une fois par heure de jeu**, gardé en mémoire. Jamais à chaque image.

### Les terres d'une partie en cours

Le prix payé n'a jamais été noté. On le reconstitue une seule fois, à l'allumage :

1. Les 1 600 m² du départ : le forfait.
2. Le nombre de m² reçus par lettre : surfaces des lettres remises, moins `terrainOffert`. Date : `Lettre.recue`.
3. Tout le reste est tenu pour **acheté**, au prix du jour (`prixCase`). Le doute profite au joueur.

### Où arrive un joueur (ordre de grandeur, non mesuré)

| Situation | Avoir environ | Niveau |
|---|---:|---|
| Premier jour | 7 500 | 1, Quêteux |
| Après un an, seul, une chaumière et ses champs | 7 500 + 400 de travail + 550 de terres reçues = 8 450 | 3, Glaneur (8 300) |
| Après deux ans, seul | 9 400 à 9 600 | 4, Journalier (9 100) |
| Après deux ans, avec un ouvrier | 9 900 à 10 300 | 5, Manouvrier (9 900) |
| Deux maisons d'artisan meublées en plus du départ | 17 500 | 6, Métayer (13 500) : presque Paysan (17 700) |
| Vieux pays bâti quand tout était gratuit, avec un palais | plus de 200 000 | 17, bourgeoisie |

La maison d'artisan meublée vaut 5 014 pièces (`COUTS.md`). Les gains par an viennent de `CONCEPTION-RICHESSE.md`, partie 4.

### L'état des rangs

- **Monter** : dès que le seuil est atteint. **Descendre** : après une saison entière sous le seuil, d'un seul niveau. **Le rang** ne se perd jamais.
- **Rang refusé** : le nom reste celui du dernier niveau du rang. Le catalogue, lui, suit l'avoir. Le suzerain repropose après 48 jours.
- **Pays ancien** : rang donné d'office, une seule annonce, une seule fête en attente. Pas une par niveau.
- **Les annonces ne promettent rien.** Les textes de `CONCEPTION-RICHESSE.md` parlent de familles, d'ateliers et de fortifications : à réécrire sans ces droits.

### La règle des trois niveaux

`visible(chose) = niveau30(chose) ≤ niveau + 3`, ou libre dès le départ, ou déjà possédée. Une seule fonction, `estOffert`, lue par les tiroirs, le petit menu des meubles, les finitions, le catalogue et le marchand. L'Atelier montre tout. Un essai échoue si une chose des données n'a pas de niveau.

---

## E. Le plan de découpage

### Faut-il monter `VERSION_ETAT` ?

**Oui, de 4 à 5, une seule fois, dans le socle.** Tous les champs nouveaux sont facultatifs, et la conversion ne change rien au fichier (`4: (brut) => brut`, comme pour les versions 2 et 3). Mais une page restée sur l'ancienne version **effacerait en silence** les étages, et ferait de chaque charbonnier un paysan : `lireSimulation` ne garde que ce qu'il connaît. Avec le numéro 5, elle refuse d'ouvrir et le dit. `VERSION_GENERATEUR` reste à 3 : tout se tire du numéro du pays, sans toucher à la carte.

### Le socle : un seul bloc, un seul agent, avant tout le reste

| Fichier | Changement |
|---|---|
| `src/jeu/contrat.ts` | `VERSION_ETAT = 5` ; `Affichage.etage?` |
| `src/modele/sauvegarde.ts` | Migration 4 |
| `src/simulation/contrat.ts` | `Besoins.soif` ; `Personne.etage?`, `heures?`, `tenue?` ; `Stock.etage?` ; champs de `montagne` (C.ii) ; `Simulation.richesse?`, `soif?`, `fours?`, `sentiers?`, `metiersNouveaux?` ; nouveaux `GenreTravail` : `puiser`, `extraire`, `fondre`, `effondrer`, `trier` |
| `src/simulation/*-etat.ts` (neufs) | Un par morceau, avec sa relecture : `richesse`, `soif`, `fours`, `etages`, `sentiers` |
| `src/simulation/sauvegarde.ts` | Lire chaque champ |
| `src/donnees/metiers.ts`, `ressources.ts` | 38 métiers, avec `attend?` ; 9 minerais ou pierres brutes, et `charbon_bois` |
| `src/simulation/temps.ts`, `travaux.ts`, `gens.ts`, `alertes.ts`, `lectures.ts`, `index.ts` | Les **prises** : des appels à des fonctions vides, que chaque morceau remplira chez lui |
| `src/jeu/interface/ajouts.ts`, `morceaux.ts` | Les drapeaux, tous **éteints** |

> **Prises vérifiées.** Les travaux se reconnaissent à la première lettre de leur clé, et presque toutes sont prises. Il reste `d` et `r`. Tous les travaux du lot passent par `d:<sorte>/…`.
> **Essais à changer en connaissance de cause** : `tests/economie/donnees.test.ts` exige 65 ressources et refuse un métier sans recette ; `tests/catalogue-couts.test.ts` veut voir chaque métier dans une recette. Ils devront accepter un métier de la table `AIDES`, ou marqué `attend`.

Preuve du socle : tout est vert, drapeaux éteints, et les parties de `tests/interface/parties-v3-038.json` s'ouvrent sans réparation.

### Les vagues

Un fichier n'a qu'un seul agent par vague. « + » : fichiers neufs.

**Vague 1 — quatre agents, après le socle**

| Morceau | Écrit dans | Drapeau | Sauvegarde | Essais |
|---|---|---|---|---|
| **1. Avoir et rangs** | + `simulation/avoir.ts`, `richesse.ts`, `donnees/richesse.ts` ; + `donnees/niveaux-objets.ts` (l'annexe) ; `mobilier.ts`, `visites.ts` | `NIVEAUX_BRANCHES` | `richesse` : niveau, rang, refus, sous le seuil depuis, terres, fêtes dues | Pays neuf à 7 500, à 1 % près ; acheter une terre ne change rien ; une seule annonce |
| **2. Étages, règles** | + `simulation/etages.ts`, `filons.ts` ; `montagne.ts`, `roche.ts`, `donnees/montagne.ts`, `grille.ts`, `chemin.ts`, `gens.ts`, `stocks.ts`, `tas.ts`, `promenade.ts`, `ordres.ts` | `ETAGES_BRANCHES` | champs de `montagne`, `Personne.etage`, `Stock.etage` | Descendre, piocher, remonter, dormir ; personne poussé dehors ; effondrer puis recreuser ; mine du chapitre 3 |
| **3. Fours et meule** | + `simulation/fours.ts`, `donnees/fours.ts` ; `outils.ts`, `donnees/outils.ts`, `recettes.ts`, `mobilier.ts` de `src/donnees` | `FOURS_BRANCHES` | `fours` : fournées en cours | Rien ne se crée ni ne se perd (`bilan`) ; prix des barres inchangés ; forge au charbon de bois |
| **4. Dessins** | `rendu/terrain/roche.ts`, `mine.ts` ; + `rendu/mobilier/fours.ts` ; `rendu/ressources/` | aucun | rien | Planche, de jour et de nuit |

**Vague 2 — quatre agents**

| Morceau | Écrit dans | Dépend de | Drapeau | Sauvegarde | Essais |
|---|---|---|---|---|---|
| **5. Soif, règles** | + `simulation/soif.ts`, `donnees/soif.ts` ; `gens.ts`, `eau.ts`, `cuisine.ts`, `alertes.ts` | 2 | `SOIF_BRANCHEE` | `soif` : cruches, outres, depuis | Première année ; pays sans eau proche ; répit |
| **6. Métiers** | + `simulation/metiers.ts`, `donnees/metiers.ts` (`AIDES`) ; `embauche.ts`, `lecons.ts`, `dessin.ts` et leurs données ; `rendu/personnages/` | 3 | `METIERS_BRANCHES` | `heures`, `tenue` | Chaque aide change un nombre ; les journaliers utiles viennent ; le cuisinier se convertit |
| **7. Étages, moteur** | `moteur/fouilles.ts`, `fouilles-dessin.ts`, `pavage.ts`, `foule.ts`, `moteur.ts` | 2, 4 | suit 2 | rien | Image de chaque étage ; gens cachés ; images par seconde |
| **8. Royaume, cinq rubriques** | tout `interface/royaume/` | 1 | `NIVEAUX_BRANCHES` | rien | Chaque ancien contenu retrouvé ; grisés sans réponse ; retour du téléphone |

**Vague 3 — cinq agents**

| Morceau | Écrit dans | Dépend de | Drapeau |
|---|---|---|---|
| **9. Trois niveaux partout** | `interface/tiroirs/`, `meubler/`, `catalogue.ts`, `src/catalogue/`, `src/simulation/mobilier.ts` (le marchand) | 1, 8 | `NIVEAUX_BRANCHES` |
| **10. Étages et fours, à l'écran** | + `interface/etages.ts` (le sélecteur), `fours.ts` ; `mine.ts`, `recolte.ts`, `actions.ts`, `outils/pinceau.ts`, `application.ts`, `session.ts` | 3, 7 | `ETAGES_BRANCHES`, `FOURS_BRANCHES` |
| **11. Soif, à l'écran** | `fiches.ts`, `vie.ts`, `vivres.ts`, `roulette.ts`, `styles/barres.css` | 5 | `SOIF_BRANCHEE` |
| **12. Sentiers** | + `simulation/sentiers.ts`, `donnees/sentiers.ts` ; `pistes.ts`, `grille.ts` ; `moteur/empreintes.ts`, `moteur.ts` ; + `rendu/terrain/sentiers.ts` | 2, 7 | `SENTIERS_BRANCHES` |
| **13. Impôts, estime, zone commune** | + `simulation/impots.ts`, `estime.ts`, `communs.ts` et leurs données | 1 | aucun : règles pures, essayées avec de fausses familles, rien dans la sauvegarde |

**Vague 4 — un ou deux agents** : pages grisées de l'impôt et de l'estime dans `royaume/` ; fête ; allumage des drapeaux ; années d'essai ; `GUIDE.md`, `COUTS.md`, `CHAPITRES.md`. **Puis** le vérificateur indépendant, les corrections, et l'envoi.

**Trois raccords à prévoir** : les aides des métiers (6) passent par une prise de `gens.ts`, tenu par l'agent 5 ; la reprise du cuisinier touche `cuisine.ts`, que l'agent 5 fait pour lui ; la ligne `niveau` du petit menu des meubles est dans `application.ts`, tenu par l'agent 10.

### Les sentiers, en bref (proposé)

| | |
|---|---|
| On compte | Les passages par case de 1 m, sur l'herbe seulement. Ni sol peint, ni maison, ni champ, ni roche. Ni celui qui mène une bête |
| Oubli | 7 % par jour |
| États | couchée dès 6 passages, clairsemée dès 20, terre battue dès 45 |
| Usage | Un passage par jour tient l'herbe couchée ; deux, clairsemée ; quatre, terre battue en trois semaines |
| Délaissé | Terre battue : tout est refermé en 28 jours environ, soit deux saisons |
| Marche | 0,97, puis 0,92, puis 0,85. L'herbe vaut 1, la terre battue peinte 0,8, les pavés 0,6 |
| Mise à jour | **Une fois par nuit**, jamais en marchant : sinon chaque pas ferait recalculer la grille et les trajets |
| Sauvegarde | Au plus 4 000 cases, une liste courte de nombres |
| Hiver | Les sentiers dans la neige restent, sans changement, par-dessus |

---

## F. Les dessins à commander

Tout doit suivre `src/rendu/GUIDE_STYLE.md` : vue du dessus, de jour et de nuit.

| Objet | Dossier de `src/rendu` | Taille | États |
|---|---|---|---|
| Meule de charbonnier | `mobilier/` | 2,4 m de diamètre | bois empilé ; couverte de terre, qui fume ; ouverte |
| Meule à briques | `mobilier/` | 2 × 2 m | montée ; en cuisson ; ouverte |
| Bas fourneau | `mobilier/` | 1,4 m de diamètre | en chantier ; éteint ; allumé, avec halo |
| Four de fondeur | `mobilier/` | 2,2 × 1,8 m, soufflet compris | en chantier ; éteint ; allumé, avec halo |
| Puits de fortune | `mobilier/` | 1,2 m de diamètre | seul, sous la neige |
| Puits de mine, vu d'en haut | `terrain/mine.ts` | 1 × 1 m | ouvert, cadre de bois et échelle |
| Pied d'échelle, vu d'en bas | `terrain/mine.ts` | 1 × 1 m | un seul |
| Torche et lanterne de mine | `terrain/mine.ts` | 0,2 m | allumées |
| Étage du dessus, très pâle ; roche noire | `terrain/roche.ts` | — | un seul |
| Filon dans la paroi | `terrain/roche.ts` | bloc de 3 m | plein, aux trois quarts, à moitié, presque vide ; 10 minerais |
| Entrée effondrée | `terrain/mine.ts` | 2 × 1,5 m | fraîche ; reprise par l'herbe |
| Sentier dans l'herbe | `terrain/`, avec `repousse.ts` | 0,5 à 0,8 m de large | couché, clairsemé, terre battue ; quatre saisons |
| Outre | `personnages/objets.ts` | 0,25 m | à la ceinture |
| Personnage qui boit | `personnages/poses.ts` | — | au puits ; à la rive ; à l'outre |
| Personnage à l'échelle, de dessus | `personnages/poses.ts` | — | la pose `grimper_echelle` existe : à essayer d'abord |
| Images de ressources | `ressources/` | vignette | 6 minerais, 3 pierres brutes, charbon de bois |

**Tenues** (`personnages/roles.ts`, trois variantes chacune)

- **Pour ce lot, neuves** : chaufournier, puisatier, charretier, saunier, cordier, fileuse, herboriste, intendant, cuisinier homme.
- **Pour ce lot, à retoucher** : tuilier, terrassier, maréchal-ferrant, charron, bourrelier, armurier, soigneur.
- **Peuvent attendre leur chapitre** : cordonnier, barbier, sage-femme, prévôt, veneur, fauconnier, fromager homme.

**Icônes** (`interface/icones.ts`) : étage haut, étage bas, four, effondrer, boire, outre. La goutte existe déjà.

---

## G. Les risques, et la vérification

### Les cinq plus sérieux

| N° | Risque | Parade |
|---:|---|---|
| 1 | **Les étages cassent la marche.** Une vingtaine de fichiers lisent la grille. Quelqu'un « disparaît » ou se retrouve en surface | L'étage n'entre que par `rejoindre` et `grilleDe`. La grille de la surface ne change pas d'un octet, avec un essai qui le prouve. Un seul agent sur ces fichiers |
| 2 | **La mine devient le seul chemin vers la fortune** | Minerai brut ; coups plus lents au fond ; une table de réglage unique ; des années d'essai avec 0, 1 et 3 mineurs. Cible : un mineur au plus deux fois le gain d'un autre homme de métier jusqu'à −3 |
| 3 | **La soif tue la première année** | Boire au repas et en passant, cruche tôt, puits de fortune. Les essais de première année, sur les mêmes pays, sans baisser leurs seuils. Sinon, on ralentit la montée |
| 4 | **Un meuble disparaît des menus, ou un pays ancien saute mal** | Rien de posé n'est touché ; ce que l'on possède reste visible ; un essai parcourt toutes les données ; pays anciens rejoués un par un |
| 5 | **Trop de morceaux à la fois** : fichiers partagés, téléphone plus lent | Socle d'abord ; un agent par fichier ; chaque drapeau s'éteint seul. Avant l'envoi, un morceau qui résiste part éteint, et on le dit au créateur |

À surveiller aussi : le calcul de l'avoir (une fois par heure), le poids de la sauvegarde, et les textes qui promettraient des familles.

### Ce que joue le vérificateur indépendant

**1. Anciennes parties.** Chacune s'ouvre sans réparation, garde tout, se réenregistre à l'identique et vit deux jours de plus.

| Partie | Ce qu'on regarde |
|---|---|
| `tests/modele/anciennes-parties.json` | Atelier et premières versions |
| `tests/interface/parties-v3-038.json` | Le chapitre 3 en cours |
| **À fabriquer dès que la grosse version est en ligne** | Une mine creusée et un projet en cours ; une demeure meublée ; un cuisinier nommé ; un vieux pays bâti gratuitement ; un champ et une bête |
| La même, enregistrée **pendant** que quelqu'un est à −3 | Il y est encore |

**2. Première année d'un débutant**, à l'écran, sans aide : la soif se comprend-elle ? Que voit-on au niveau 1 ? Aucun meuble trop riche, rien de vide, aucune phrase qui parle de familles ?

**3. La mine de bout en bout** : creuser, poser le puits, descendre, vider une poche, remonter, fondre, forger une hache, effondrer, recreuser au même endroit.

**4. Rangs** : monter, refuser, attendre un an, accepter ; perdre un niveau après une saison ; lancer la fête seul, puis à trois.

**5. Téléphone**, debout et couché, en clair et en sombre :

| Mesure | Attendu |
|---|---|
| Images par seconde, étage −3 et ses lumières | jamais moins de 30, 50 visées |
| Changer d'étage | sans damier, une seconde au plus |
| Sélecteur | boutons de 44 px, ne couvre ni la barre ni les jauges |
| Six jauges et quatre ressources | tiennent sur un écran de 360 px |
| Cinq rubriques, au pouce | libellés entiers |

**6. Éteindre chaque drapeau** l'un après l'autre : le jeu tourne encore.

---

## H. Les questions qui restent

La recommandation est la première.

1. **Le minerai.** « Un coup donne 1 » : un morceau de quoi ?
   - **a. De minerai brut.** Il en faut 3 pour une barre de fer, 12 pour une pépite d'or, 23 pour un diamant. La mine reste un bon métier.
   - b. De métal ou de pierre finie, mais au fond un coup prend plusieurs jours.
   - c. De métal ou de pierre finie, dix par jour partout : on devient comte avec quelques mineurs.
2. **Les briques.** Le four de fondeur en demande, et personne n'en fabrique.
   - **a. On les cuit en meule, comme le charbon,** avec les tuiles et la chaux. Tuilier et chaufournier y trouvent leur ouvrage.
   - b. Le marchand en vend.
   - c. Le four de fondeur se bâtit en pierre, sans brique.
3. **L'eau pour un débutant** installé loin de la rivière.
   - **a. Un petit puits de fortune,** en pierre et en bois, faisable seul en deux jours et demi.
   - b. Seulement le vrai puits, avec quelques jours d'eau dans la caravane.
4. **L'or ou les diamants que la carte place déjà au premier étage.**
   - **a. On les laisse,** en petites poches de 60 : une chance pour qui les trouve, et rien ne se perd.
   - b. On garde seulement ceux que tu as déjà trouvés.
5. **Les métiers qui n'ont encore rien à faire** (banquier, curé, chasseur…).
   - **a. Visibles en grisé,** et personne ne se présente avant que son ouvrage existe.
   - b. Ils viennent déjà, et travaillent comme de simples journaliers.
6. **Le fanion et tes couleurs,** prévus en devenant paysan libre.
   - **a. Plus tard, avec les familles :** ce lot est déjà gros.
   - b. Tout de suite, avec le rang.
