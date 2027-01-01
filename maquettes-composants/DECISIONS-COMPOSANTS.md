# Des composants faits puis repris dans un atelier : la maquette

**Version A retenue** : les montures et les pierres taillées, à l'établi d'orfèvre. Réponses du créateur copiées depuis la page et transmises par la session principale le 31 décembre. Pour construire, lire « Cahier de construction », en bas.

La page `composants.html` (un seul fichier, sans réseau) montre l'écran d'aujourd'hui à gauche et trois versions à droite. On la refait avec `python3 maquettes-composants/source/assembler.py`.

L'idée du créateur : « des composantes ou des matériaux qui peuvent être construits par eux autres et par la suite… réutilisés dans le même atelier ».

## L'inventaire, vérifié dans le code

Lu dans `RECETTES_FOUR` et `PIERRES` (`src/simulation/donnees/fours.ts`), `BIJOUX` et `RECETTES_MEUBLES` (`src/donnees/recettes.ts`), sur `claude/essai-ch6-reunis-productions-3`.

L'inventaire de départ est juste, sauf cinq points :

1. **Trois matières sont déjà reprises dans leur propre atelier** : le tissu pour le tapis (métier à tisser), le cuivre et l'étain pour le bronze, le fer pour l'acier (four de fondeur). La règle « Le faire d'abord » a été écrite pour elles.
2. **Les pierres fines se taillent déjà** : 6 lapis bruts, 12 émeraudes brutes ou 23 diamants bruts donnent une pierre, en 4 heures. Cela se fait à terre, par un orfèvre ou un tailleur de pierre. La « pierre taillée » de la version A n'est donc pas une matière nouvelle. Seule la monture l'est.
3. **Aucun établi de menuisier n'existe.** Un meuble est un chantier, à sa place dans la maison.
4. **Le chevalet de sciage existe** (dès le niveau 1), avec un petit menu. On scie aussi sans lui.
5. **La pierre taillée ne se commande pas depuis la carte** : elle se fait pour un chantier, ou pour une quantité à garder (`tailleVoulue`). `reglerTaille` existe dans les règles ; je n'ai pas trouvé de bouton qui l'appelle.

Les bijoux à pierre s'ouvrent aux niveaux 22 (diadème au lapis), 23, 25, 27, 28, 29 et 30.

## Les trois versions

| | A, les bijoux seulement | B, bijoux et beaux meubles | C, les matériaux de base |
|---|---|---|---|
| Pièces nouvelles | monture d'anneau, chaîne d'or, cercle d'argent, cercle d'or | celles de A, panneau, pied tourné, ferrure | aucune |
| Objet nouveau | aucun | établi de menuisier | banc de taille |
| Où on les voit | deux sections, « Montures » et « Pierres à tailler » | sous l'ouvrage déplié (« Ses pièces ») et dans « Pièces d'avance » | la matière touchée dit son atelier, avec « En faire » |
| S'il en manque | proposé : « Les deux », « Le tout » | fait d'abord, sans demander (« Oui » dès 100 pièces) | proposé, même dans un autre atelier |
| Réserves | famille « Montures » | famille « Pièces d'atelier », et « Meubles à placer » | rien de nouveau |
| Niveau | 22 | 12 (meubles), 22 (bijoux) | début de partie |
| Pour le joueur | on voit le bijou se construire | l'orfèvre, l'ébéniste et le forgeron travaillent ensemble | on sait d'où vient chaque chose, et on la commande sans chercher |
| Ce que ça coûte | rien avant le niveau 22 ; au niveau 25, quatre lignes de plus pour trois bijoux | un établi à bâtir, jusqu'à sept matières par ligne, trois artisans | un banc et un tailleur de pierre ; ce n'est pas tout à fait l'idée de départ |

**Même total partout.** Matières et heures d'un ouvrage ne changent pas : on les partage entre les pièces et l'assemblage. Le collier de lapis : 2 chaînes (1 pépite et 10 h chacune), puis 2 lapis et 10 h ; soit 2 pépites, 2 lapis et 30 h, comme aujourd'hui. La commode : 4 panneaux (6 planches, 8 h), 4 pieds (1 planche, 4 h), 3 ferrures (1 cuivre, 5 h), puis 2 planches, 1 argent, 5 clous, 3 cires et 77 h ; soit 30 planches, 3 cuivres et 140 h. Seule la taille des pierres brutes s'ajoute, comme aujourd'hui. Les prix n'ont donc pas à bouger.

Le découpage en heures est une proposition. Les cinq meubles de B : armoire, buffet, table ronde, commode, secrétaire. Les meubles simples restent d'un trait.

## Le conseil donné, non suivi

J'avais conseillé C d'abord, puis A. Le créateur a choisi A. B et C ne se construisent pas.

## Les choix du créateur

| Question | Réponse |
|---|---|
| Quelle version ? | **A, les bijoux seulement** |
| Une pièce manque. Que fait le jeu ? | Il me le propose : un bouton commande les deux |
| Les pièces ont-elles « Toujours en garder » ? | Oui, comme tout le reste |
| Et le marchand ? | Il n'en vend pas et n'en achète pas |
| Peut-on encore faire un bijou ou un meuble d'un trait ? | Non, sauf ce qui est déjà commencé ou commandé |
| Scier et tailler sans atelier ? | Toujours possible, comme aujourd'hui |

Une réponse laissée sur le conseil se copie avec « (recommandé) ». Le texte transmis n'en porte aucune, et il a la forme de la page à réponses cochées d'avance : les six ont donc été touchées par lui.

« Un meuble d'un trait » ne concernait que la version B : avec A, tous les meubles se font comme aujourd'hui.

### Ce que cela change dans `DECISIONS-ATELIER.md`

- **Point 9, « Pas de pièce nouvelle (pas de monture pour l'instant) » : levé, pour les bijoux seulement.**
- Point 9, « Jamais automatique sans demander » : confirmé.
- Point 10, le chevalet garde son petit menu : inchangé.
- **R7 s'élargit** : un bijou peut manquer de deux choses à la fois, sa monture et sa pierre. Aujourd'hui, `dabordPour` n'en accepte qu'une.

## Cahier de construction

À faire après la fenêtre d'atelier et les productions du chapitre 6. Lu sur `claude/essai-ch6-reunis-productions-3` et `claude/essai-ch6-atelier`, réunies seulement dans un dossier d'essai. Les noms, les heures par pièce et les niveaux des pièces sont **ma proposition** : le créateur a vu ceux du niveau 25, pas le cercle d'or.

### 1. Les pièces

| Pièce | Identifiant proposé | Matières | Heures | Visible au niveau | Clé `ouvre` |
|---|---|---|---|---|---|
| Cercle d'argent | `monture_cercle_argent` | 2 barres d'argent | 8 | 22 | `bijou/bijoux_diademe_lapis` |
| Monture d'anneau | `monture_anneau` | 1 pépite d'or | 8 | 23 | `bijou/bijoux` |
| Chaîne d'or | `monture_chaine` | 1 pépite d'or | 10 | 25 | `bijou/bijoux_collier_lapis` |
| Cercle d'or | `monture_cercle_or` | 1 pépite d'or | 8 | 27 | `bijou/bijoux_bracelet_emeraude` |
| Lapis-lazuli | `lapis_lazuli` (existe) | 6 lapis bruts | 4 | 22 | `matiere/lapis_lazuli` |
| Émeraude | `emeraude` (existe) | 12 émeraudes brutes | 4 | 22 | `matiere/emeraude` |
| Diamant | `diamant` (existe) | 23 diamants bruts | 4 | 23 | `matiere/diamant` |

Une pièce de monture paraît avec le premier bijou qui s'en sert : aucun niveau nouveau à écrire. Quatre ressources nouvelles, pas une de plus.

### 2. Les quatorze bijoux

Dix heures par jour d'ouvrage. Le total, en gras, est celui d'aujourd'hui (`BIJOUX`).

| Bijou | Niveau | Aujourd'hui | Pièces | Heures des pièces | Assemblage | Total |
|---|---|---|---|---|---|---|
| Anneau de cuivre | 10 | 1 cuivre | d'un trait | 0 | 5 | **5** |
| Bracelet de cuivre | 12 | 2 cuivre | d'un trait | 0 | 10 | **10** |
| Anneau d'argent | 18 | 1 argent | d'un trait | 0 | 10 | **10** |
| Bracelet d'argent | 18 | 2 argent | d'un trait | 0 | 15 | **15** |
| Collier d'argent | 19 | 3 argent | d'un trait | 0 | 20 | **20** |
| Anneau d'or | 20 | 1 or | d'un trait | 0 | 10 | **10** |
| Bracelet d'or | 21 | 2 or | d'un trait | 0 | 20 | **20** |
| Diadème au lapis-lazuli | 22 | 2 argent, 1 lapis | 1 cercle d'argent, 1 lapis | 8 | 17 | **25** |
| Anneau au lapis-lazuli | 23 | 1 or, 1 lapis | 1 monture d'anneau, 1 lapis | 8 | 12 | **20** |
| Collier de lapis-lazuli | 25 | 2 or, 2 lapis | 2 chaînes, 2 lapis | 20 | 10 | **30** |
| Bracelet à l'émeraude | 27 | 2 or, 1 émeraude | 2 cercles d'or, 1 émeraude | 16 | 14 | **30** |
| Collier à l'émeraude | 28 | 1 or, 1 émeraude | 1 chaîne, 1 émeraude | 10 | 20 | **30** |
| Couronne à l'émeraude | 29 | 3 or, 2 émeraudes | 3 cercles d'or, 2 émeraudes | 24 | 36 | **60** |
| Diadème au diamant | 30 | 1 or, 1 diamant | 1 cercle d'or, 1 diamant | 8 | 42 | **50** |

**Ni les matières ni les heures d'un bijou ne changent.** Tailler la pierre brute prend 4 heures de plus par pierre ; c'est déjà vrai aujourd'hui, et ce n'est pas compté dans le bijou.

Sept bijoux restent d'un trait : un métal, sans pierre. « Plus d'un trait » vaut pour les sept autres.

### 3. Les ressources nouvelles

- **`src/donnees/ressources.ts`** : groupe « bien », `niveau: 7` (6 pour le cercle d'argent), une unité entière. `AVEC_ARTICLE` et les images (`DESSINS`) sont obligatoires pour chaque ressource : le compilateur le dira. Regarder aussi `src/catalogue/mots.ts`.
- **Prix** : `BIJOUX` fixe les prix et **ne bouge pas**. Les quatre pièces ont leur propre entrée dans `TRANSFORMATIONS` (matières ci-dessus, jours = heures ÷ 10, métier orfèvre). Une pièce vaut alors son métal et son travail.
- **Avoir** : les ajouter à `DURABLES` (`donnees/richesse.ts`). Sinon, changer une pépite en chaîne la ferait compter comme un simple matériau, et l'avoir baisserait.
- **Entières** : les ajouter à `ENTIERES` (`stocks.ts`). Jamais une demi-chaîne.
- **Rangement** : partout où vont les bijoux (`BIJOUX_GARDES` : coffre, cabinet à tiroirs, armoire à joyaux…), et dans l'écrin à gemmes, qui garde déjà l'or et les pierres. Attention : `BIJOUX_GARDES` sert aussi au miroir d'argent et à la nef ; faire une liste à part, `MONTURES_GARDEES`.
- **Ce ne sont pas des bijoux** : jamais dans `BIJOUX` ni `IDS_BIJOUX`. On ne les porte pas, on ne les offre pas, on ne les met pas en gage, elles ne comptent pas dans l'estime.
- **« Toujours en garder »** : oui. `seFabrique` les prend dès qu'elles ont une recette. Elles apparaissent aussi dans « Quantités à garder ».
- **Marchand** : il n'en vend pas (ne rien ajouter aux `COFFRE…`) et n'en achète pas. `ilAchete` les refuse déjà par leur niveau (au-dessus de 3) ; un essai doit le tenir.
- **Réserves** : une famille « Montures », après « Matériaux ». Les pierres fines restent où elles sont.
- **Images** : quatre dessins dans `src/rendu/ressources/biens.ts`, avec les outils des bijoux (`bague`, `forme`, `rond`). Le code de ceux de la maquette est prêt à reprendre : `source/dessins-montures.ts.txt`.

### 4. L'établi

Dans `RECETTES_FOUR`, à l'atelier `etabli_orfevre`, orfèvre obligatoire, aucune perte :

- quatre recettes de montures, trois recettes de pierres ;
- sept recettes nouvelles pour les bijoux à pierre, sous de **nouvelles clés** (`bijou_lapis_monte`, `bijou_couronne_montee`…), avec les matières et les heures d'assemblage du tableau ;
- **les sept anciennes clés restent dans la table**, inchangées, marquées `ancienne: true`.

Une recette `ancienne` se finit, mais ne se propose plus : absente des lignes de la fenêtre, refusée par `commanderOuvrage`, `commanderAvecDabord`, `lancerFournee` et une demande d'« Une de plus », et écartée des voies de `production.ts`.

Les sections de la fenêtre : Tête, Cou, Poignet, Doigt, puis **Montures** et **Pierres à tailler**. Ajouter les nouvelles clés à `SECTIONS` (voir « Remarqué en chemin » : les clés actuelles n'y correspondent déjà pas).

### 5. Le bouton « Les deux »

- Une seule chose manque, monture ou pierre : « Il faut 2 chaînes d'or : les faire d'abord », bouton **Les deux**.
- Les deux manquent : « Il faut 2 chaînes d'or et 1 lapis : les faire d'abord », bouton **Le tout**. Le créateur l'a vu dans la maquette.
- Rien ne part sans ce bouton. « Oui » dès 100 pièces, comme aujourd'hui : c'est le cas de tous les bijoux à pierre.
- Le métal ou les pierres brutes manquent aussi : pas de bouton. Le bijou se commande seul et attend.
- **Dans les règles** : `dabordPour` rend une liste au lieu d'un seul composant, et `commanderAvecDabord` met une ligne par composant, toutes avec le même `afin`. `attendSonComposant` et `acquis` acceptent déjà plusieurs composants, à la lecture ; à confirmer par un essai. Il faut autant de lignes libres que d'ouvrages : trois pour « Le tout ».
- Neuf de chaque au plus : sans chaîne d'avance, on ne commande que quatre colliers de lapis à la fois (huit chaînes). Le compteur doit s'arrêter là, ou la phrase le dire. La maquette, elle, laisse passer plus : ne pas la copier sur ce point.
- « Toujours en garder » sur un bijou enchaîne seul ses pièces, comme pour le reste (`production.ts`). C'est déjà la règle.

### 6. Les pierres : à terre, et maintenant à l'établi

- **À l'établi, par un orfèvre** : comme les montures, dans la file.
- **À terre, comme aujourd'hui** : cela reste possible, par un orfèvre ou un tailleur de pierre, sans établi (réponse 6). `PIERRES`, `reglerTri` et l'écrin à gemmes ne changent pas.
- Mêmes quantités et mêmes heures des deux côtés. La recette de l'établi doit lire `PIERRES`, pas recopier les nombres.
- **Le point délicat** : `production.ts` aura deux voies pour la même pierre. Une seule à la fois : l'établi s'il est bâti et qu'un orfèvre est là, sinon à terre. Sans quoi on taillerait deux pierres pour une demandée.
- **Qui en a déjà** : les pierres taillées servent telles quelles, les brutes aussi. Un nombre à garder (`tri.voulus`) et les heures déjà faites sur une pierre (`tri.fait`) restent, et continuent à terre.

### 7. Une ancienne partie

`VERSION_ETAT` reste 6, `VERSION_GENERATEUR` ne change pas. Rien ne se convertit.

- **Un bijou commencé** : sa fournée garde son ancienne clé. L'or et la pierre déjà apportés servent, et il se finit d'un trait. Y renoncer rend ce qui a été apporté.
- **Un bijou commandé** (`file`, ou `encore` sur une fournée) : ses tours restants se font d'un trait aussi, tous.
- **Ensuite** : une nouvelle commande passe par les pièces.
- **« Toujours en garder » 2 colliers**, déjà réglé : le réglage reste. Les prochains passent par les chaînes, puisque rien n'est commencé.
- L'or, l'argent et les pierres en réserve ne deviennent pas des pièces.
- Supprimer une ancienne clé serait une faute : les règles écartent une fournée dont la recette est inconnue. Les garder pour toujours.

### 8. Une partie neuve ouverte par une version plus ancienne du jeu

Lu dans le code, pas essayé. `sauvegarde.ts` ne relit que les ressources qu'il connaît : **les montures en réserve disparaîtraient, sans message**, et l'or qu'elles contiennent avec. Une fournée ou une ligne de file avec une clé nouvelle serait écartée ; ce qui y était apporté et connu devrait revenir à terre.

C'est déjà vrai de chaque ressource ajoutée au jeu (les habits, par exemple). Cela n'arrive que si une version plus ancienne rouvre une sauvegarde plus récente : un appareil resté sur l'ancienne page. Rien à corriger dans l'ancienne version, déjà partie. **À dire à la session principale avant la mise en ligne.**

### 9. Les essais à écrire

1. **Total** : pour chacun des 14 bijoux, matières et heures des pièces et de l'assemblage = `BIJOUX`. Calculé depuis les tables, pas recopié.
2. **Prix** : le prix des 14 bijoux est le même qu'avant ; les pièces et l'assemblage ne dépassent pas ce prix.
3. **Conservation** (`conservation.test.ts`) : commander, renoncer à chaque étape, oublier la pièce ou le bijou, démolir l'établi. Aucun or perdu ni créé.
4. **Ancienne partie** : une sauvegarde avec un collier commencé, un autre en file deux fois, et un `encore`. Relue, tout se finit d'un trait ; la commande suivante demande des chaînes.
5. **File** : « Les deux », « Le tout », trois colliers avec une seule chaîne en réserve, file presque pleine, neuf au plus.
6. **Mise de côté** : deux colliers en file ; les chaînes de l'un ne partent pas dans l'autre, ni dans une quantité à garder.
7. **Pierre, une seule voie** : un établi, des brutes à terre, « garder 1 lapis » : une seule pierre taillée. Puis sans établi, puis avec un tailleur de pierre seulement.
8. **Marchand** : il ne propose ni n'achète les quatre pièces.
9. **Avoir** : changer une pépite en chaîne ne fait pas baisser l'avoir.
10. **Niveaux** : à 21, ni monture ni bijou à pierre ; à 22, le cercle d'argent seul ; et ainsi de suite.
11. **Pas un bijou** : une chaîne ne se porte pas, ne s'offre pas, ne se met pas en gage.
12. **Écran** : la fenêtre au téléphone et à 320 pixels, les deux sections, la famille « Montures » dans Réserves.

Vérificateur indépendant avant la mise en ligne : cela touche `src/simulation` et `src/donnees`.

## Ce que la maquette simplifie

- Exemple au niveau 25. Le nom des gens et les quantités sont inventés.
- Le même artisan fait tous les beaux meubles ; dans le jeu, certains veulent un menuisier, d'autres un ébéniste.
- L'établi de menuisier emprunte le dessin de la table de couture ; le banc de taille n'a pas de dessin. Les dessins des sept pièces sont neufs, faits avec les outils de dessin du jeu ; ils ne sont pas dans le jeu.
- Un avis cloué fait venir quelqu'un en dix heures. Dans le jeu, c'est plus long et moins sûr.
- Au niveau 25, la maquette ne montre ni le cercle d'or, ni les bijoux à l'émeraude et au diamant.
- Dans le menu du chevalet d'aujourd'hui, les quantités sont celles de ton personnage seul (3 planches en 3 heures).

## Remarqué en chemin

En réunissant dans un dossier d'essai (non envoyé) la fenêtre des ateliers et les productions du chapitre 6, tous les bijoux se rangent sous un seul titre, « Bijoux », au lieu de Tête, Cou, Poignet, Doigt. `SECTIONS` (`src/jeu/interface/atelier.ts`) attend `bijoux_couronne`, alors que la recette s'appelle `bijou_couronne`. La maquette montre les quatre titres décidés.

## Corrections au cahier (1er janvier, relu sur la version en ligne)

- **Les niveaux** : un objet se voit et se fait trois niveaux en avance (`AVANCE`, `estOffert`), bijoux compris. Vérifié dans le vrai jeu. Les quatre montures paraissent donc à 19 (cercle d'argent), 20 (monture d'anneau), 22 (chaîne d'or) et 24 (cercle d'or). Les nombres 22, 23, 25 et 27 du cahier sont les niveaux des objets ; les clés `ouvre` proposées restent justes. La première maquette cachait à tort, au niveau 25, le cercle d'or, le bracelet et le collier à l'émeraude.
- **Les sections Tête, Cou, Poignet, Doigt** : réparées depuis (`sectionDe`, d'après la forme). Il reste à ranger les montures et les pierres.
- **Le compteur** s'arrête à neuf pièces à la fois : quatre colliers de lapis, quatre bracelets à l'émeraude, trois couronnes.
- **« Les deux »** additionne aujourd'hui la valeur de l'ouvrage et celle de son composant (`lesDeux`, `tiroirs/atelier.ts`) : avec des montures, l'or serait compté deux fois dans la question « Oui ».

La page `niveaux/niveaux.html` (refaite par `python3 maquettes-composants/niveaux/assembler.py`) montre ces quatre niveaux et le cercle d'or. **Réponses du créateur (1er janvier)** : tous les choix conseillés ; une par une (19, 20, 22, 24), un seul « Cercle d'or » pour trois bijoux, et un vrai cercle ouvert pour l'or et l'argent. Construit.

## Construit (1er janvier) : ce qui diffère du cahier

- **« Le tout » est réservé aux bijoux à pierre** (`RecetteFour.ensemble`). Le bronze, à qui manquent le cuivre et l'étain, ne propose toujours rien : c'est la règle d'avant.
- **Oublier une des deux pièces** laisse l'autre se finir pour elle-même, et le bijou attend. Sans cela, la pièce oubliée se serait refaite toute seule.
- **L'établi occupé**, une pierre à garder peut se tailler à terre : un tailleur de pierre n'attend pas six jours la fin d'une couronne. Une seule des deux voies à la fois.
- **Les pierres brutes** peuvent être mises de côté pour l'établi ; la taille à terre les laisse alors tranquilles.
- **La question « Oui »** ne compte plus deux fois la matière d'un composant, pour tous les ateliers.
- **Couché, à 568 × 320**, la fenêtre de tous les ateliers se serre comme à 320 : des noms passaient sous « Commander ».
- **Les brutes promises à l'établi** (commandées, ou qu'il fait apporter) ne se taillent plus à terre, et une pierre qu'il taille ne se taille pas aussi à terre : sans cela, un collier restait bloqué, ou l'on faisait deux pierres pour une.
- **Au pressoir**, les bouteilles, faites à côté, commencent dès la première cuvée ; « Les deux » n'en promet qu'une. Réuni avec le lot du vin en bouteilles, et relu par le vérificateur.
