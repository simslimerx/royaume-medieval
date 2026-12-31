# Construire

Un seul tiroir : « À faire » et la loupe, la rangée des sections, deux rangées de cases. Une case ouvre la liste de ses modèles ; le bouton rouge met en main. Ce que l'on touche de bâti a son petit menu, à côté de lui.

| Fichier | Rôle |
| --- | --- |
| `sections.ts` | Les 17 sections, leurs cases, l'outil derrière chacune (`outilDe`). Sans DOM. |
| `enReserve.ts` | Les meubles déjà faits (`aPlacer`, `mobilier.ts`) : la pastille de la case, leur ligne en tête de liste, « Rien à payer ». Sans DOM. |
| `modeles.ts` | Les lignes d'une case (`modelesDe`) et le prix de celle que l'on regarde (`detailDe`). Sans DOM. |
| `changer.ts` | La même liste, pour une chose déjà bâtie : murs, sol, toit, modèle, percer un mur, améliorer. |
| `etat.ts` | `s.construire` : section, liste, « i », ouvrage en cours, récents. |
| `aFaire.ts` | Ce qui presse, et où mènent les boutons de Royaume (`menerVers`). |
| `ligne.ts`, `vueLigne.ts` | La ligne du prix, au-dessus de la barre. |
| `petitMenu.ts` | Dessine et place `petitMenu(s)`, écrit dans `../actions.ts`. |
| `tiroir.ts`, `dessins.ts`, `construire.css` | Le tiroir et ses images. |

## Un ouvrage

`commencer()` retient où en est l'historique. Ensuite, chaque pose, coin ou coup de pinceau est un pas ordinaire : Annuler, en haut, les reprend un à un. En bas, « Effacer le tracé » ou « Retour » (`renoncer()`) revient au début de l'ouvrage, et le bouton rouge (`terminer()`) garde tout. La première pose se montre avant « Bâtir » ; ensuite la chose reste en main, un toucher par pose, et « Terminer » rend la liste d'où elle vient. Pour mettre quelque chose en main depuis l'interface : `s.placer(main)`, jamais `s.prendre(main)`, qui ne montre pas la chose avant de la bâtir.

Ce qui se trace, se peint ou se tire est un **brouillon** (`Partie.ouvrirBrouillon`, `confirmer`, `effacer` ; `../brouillon.ts`) : `partie.etat` le montre, mais le monde vit sans lui. Ni chantier, ni livraison, ni sauvegarde avant « Bâtir », même si le temps court. Seul `terminer()` confirme ; partir de toute autre façon l'efface, on le dit, et Refaire le rend d'un seul pas. `tests/interface/brouillon.test.ts` le vérifie pour chaque sorte de tracé : y ajouter toute sorte nouvelle.

Le retour du téléphone et Échap quittent l'ouvrage, comme le bouton de gauche. Un gros tracé (`grosTrace` : une pièce fermée, trois murs, vingt mètres de clôture ou vingt mètres carrés de sol) demande d'abord « Retirer ce tracé ? » ; Échap encore, ou toucher à côté, y renonce. Un Échap ne fait qu'une chose : celui qui dit non à la porte ne retire rien.

## Ajouter

- Un meuble, un objet du dehors, une matière : le ranger dans `../meubler/rubriques.ts` (un test le réclame). Sa case et sa ligne viennent toutes seules.
- Une section : `NOMS` dans `sections.ts`, son icône dans `tiroir.ts`.
- Un bouton de Royaume qui mène ici : `o.mener(section, phrase, type)` ; `type` ouvre la liste sur ce modèle.

Au bout de chaque ligne d'une liste : « Niv. 3 » (l'échelle des 30 niveaux) et un point (`signeDe`). Plein et vert, coché : tout est là. À moitié, jaune : il en manque une partie. Vide, rouge : une matière manque en entier, ou un métier, une découverte. Le point se compte sur les lignes du bas du tiroir, qui disent, elles, ce qui manque. « Celui-ci », « Déjà à toi » gardent leur mot, sans point. Niveau, point et « i » sont trois colonnes, de même largeur partout. La vignette choisie en ouvrant est la plus à gauche (`vignettesDe`).

Une matière qui manque à un ouvrage : le nombre que l'on a en rouge (`--manque`, le même de jour et de nuit), ce qu'il faut pâle : « **12** / 35 ». Partout : petit menu et « Détails » d'un chantier, prix du tiroir et de la ligne au-dessus de la barre, fiche d'un modèle, Réserves. C'est une exception demandée par le créateur, le rouge étant sinon pour ce qui est grave. Jamais la couleur seule : la jauge reste, et la voix dit « il en manque 23 ». Ni les ateliers (« 0 / 16 » pâle), ni Commerce.

Les niveaux ne se lisent pas ici : `../tiroirs/offre.ts` cache ce qui est trop haut. Les prix viennent toujours de `../devis.ts`.

## Le brouillon : ce qui est tracé n'est pas encore dans la partie

`Partie` garde deux états tant qu'un tracé attend « Bâtir » : `etat`, ce que l'on voit, et le monde, qui vit sans le tracé et qui est seul enregistré.

- La simulation ouvre un chantier pour tout ce que porte l'état qu'on lui donne. Un ordre ne se calcule donc jamais sur `etat` pendant un tracé : soit `partie.ordonner(commande)`, qui le donne au monde, soit `s.traceDabord()`, qui le refuse et le dit.
- Ce qui paie ou acquiert (`partie.engage`) n'est jamais un pas de tracé. Le pinceau du terrain n'ouvre pas de brouillon.
- Ce qui n'attend pas (le bouton d'une alerte, une annonce, un visiteur) passe toujours, par `s.sansTrace(f)` : le tracé s'en va d'abord, et on le dit après.
- Royaume, la bande des réserves et les alertes lisent `partie.monde` : un tracé n'est pas un travail en cours.
- Le retour du téléphone et Échap font comme le bouton de gauche, en bas : « Effacer le tracé », ou « Retour », avec une question d'abord si le tracé est gros. Refaire le rend.
- Un pas retiré garde sa marque : Refaire rouvre un brouillon, avec le même outil en main (`construire.reprendre`).
- Annuler et Refaire ne commandent ni ne paient jamais rien d'eux-mêmes. Tant que l'ouvrage tient encore (six heures), ils le rendent bâti. Une fois démoli, ils le rendent en tracé (`Partie.annuleAPayer`, `Partie.refaitAPayer`, `construire.rebatir`), avec son prix, et « Bâtir » le commande. Ce qui serait à refaire se demande à la simulation : `aRepayer` (`../repayer.ts`) fait vivre une minute à une copie et compte ses chantiers. Aucune règle n'y est recopiée. Essais : `tests/interface/repayer.test.ts`, écran `rebatir`.
- **La règle de l'historique : c'est une seule pile, où Annuler et Refaire ne font que glisser ; aucun geste n'en fait disparaître une étape que l'on ne puisse rejouer.** Si l'étape où l'on arrive demande de rebâtir, la partie prend tout de suite ce qu'elle défait, et le reste se montre en tracé (`Partie.glisser`, `brouillon.rendu`). « Effacer le tracé » et Échap laissent l'étape dans la pile : Refaire la rend. « Bâtir » ajoute une étape. Seul un geste neuf (poser, tracer, enlever) oublie ce que Refaire rendait. Le prix montré est celui que l'on prend : il suit la partie d'heure en heure (`construire.suivrePrix`), et « Bâtir » s'arrête et le remontre s'il a changé depuis que le doigt ou la touche s'est appuyé (`construire.appuyer`). Essai au hasard : `tests/interface/pile.test.ts`.
- Un meuble vendu ou emporté quitte aussi les états gardés pour Annuler et Refaire (`oublierPartis`).
- La vigne passe par le même chemin : son chantier n'en montre qu'un morceau à la fois, `aRepayer` compte donc les mètres qui ne sont plus en terre (`metresAPlanter`), au prix du mètre. Arrachée depuis moins de six heures, elle est encore en terre et revient sans rien payer.
- Une nouvelle commande que l'on peut lancer pendant un tracé s'ajoute à la table de `tests/interface/conservation.test.ts`.

## Un geste se valide sur la partie telle qu'elle est

Le temps peut courir pendant que l'on tire un mur ou que l'on écrit sur une pancarte. `Partie.valider(nouveau, base)` reporte ce que le geste a changé depuis `base` sur la partie du moment (`rattraper`, dans `../brouillon.ts`) : un arbre tombé ne revient pas, l'heure ne recule pas. Sans `base`, elle se retrouve par l'heure que porte `nouveau`. Essais : `tests/interface/conservation.test.ts`, écran `pendant`.

Le petit menu n'a pas de croix : toucher à côté, Échap ou le retour du téléphone le referment et rendent le tiroir ; l'herbe encore, et l'on est en Agir.

## Glisser d'une section à l'autre

Au doigt, glisser les cases de côté (40 px, plus de côté que de haut en bas) passe à la section voisine, dans l'ordre de la rangée (`tournerLesPages`, dans `../glissement.ts`). Quand il y a plus de cases que l'écran n'en montre, elles défilent d'abord, et la section change au bout. Dans une liste, glisser de gauche à droite rend les cases. Un glissement ne prend ni ne pose rien. Téléphone couché, une case ne part vers la carte que lorsque le doigt sort du tiroir. Écran : `glisser`.

## L'échelle des retours

Le retour du téléphone et Échap font la même chose. Essai : « l'échelle des retours », dans `tests/interface/construire.test.ts`.

| Où l'on est | Où mène un retour |
|---|---|
| Les sections | En Agir |
| La liste d'une case | Les sections |
| Le « i » d'un modèle | La liste |
| Un objet en main, rien de posé | La liste d'où il vient |
| Un objet déjà posé, le suivant en main | Les sections ; ce qui est posé reste |
| Un petit tracé | Retiré ; la liste d'où il vient |
| Un gros tracé | « Retirer ce tracé ? » ; un retour encore y renonce |
| « Ajouter une porte ici ? » | Non, et rien d'autre |
| Un petit menu | Les sections |

## Ce qui répond à un toucher, rien en main

| Ce que l'on touche | Ce qui se passe |
|---|---|
| Un objet posé, un meuble, un mur, un chantier, un arbre planté | Son petit menu |
| Un arbre, un rocher, un buisson sauvage sur sa terre | Son petit menu : « Couper », « Casser » |
| Un chemin, un sol, un champ, même si quelqu'un est debout dessus | Son petit menu |
| Un collet | On passe en Agir, et son menu s'ouvre |
| Une personne, une bête, un enclos qui a des bêtes | Rien ; une bulle le dit la première fois |
| Un arbre ou un rocher hors de sa terre, un tas à terre, une souche, une charrette | Rien ; une bulle le dit la première fois |
| L'herbe nue, l'eau | Referme le petit menu ouvert ; sinon, ramène en Agir |

Un objet en main ou un tracé en cours se pose à travers tout le monde. Une porte ou une fenêtre touchée loin d'un mur reste en main.

Les sections rangent les choses là où on les cherche, et non selon leur outil : la hutte est dans Maison, les dépôts et les réserves à la suite de Ranger. L'outil suit l'objet que l'on prend (`Session.placer`) : le temps, arrêté dans Maison, repart quand on tient la hutte.
