# De vrais outils

Cinq outils et des objets à part, à la place de la seule ressource « Outils ». Décisions du créateur : la hache pour tout le bois, la pelle pour creuser, la faux pour les terres, la pioche pour la roche, le marteau pour construire. Tout est dans le jeu, derrière un réglage **éteint par défaut** : `activerOutils(etat)`.

Fichiers : `src/simulation/outils.ts` (règles et lectures), `outils-etat.ts` (état et relecture), `donnees/outils.ts` (chiffres), `tests/simulation/outils.test.ts`.

## L'idée

La ressource `outils` reste ce qui est rangé, porté, vendu et acheté. Un registre (`simulation.outils.liste`) dit lesquels ce sont : sorte, qualité, usure, réparations. Un outil réel compte pour un dans les réserves ; `accorderOutils` remet les deux d'accord à chaque minute. Ainsi le râtelier, le marchand, la caravane, les prix et la page Réserves marchent sans changement.

## Les cinq outils

| Outil | Sert à | Mieux que le fer |
|---|---|---|
| Hache | tout le bois : abattre, scier, tailler, faire les meubles | acier : il tient le tranchant |
| Pelle | creuser la terre : bêcher, fondations, fossés, remblais, souches | bronze : il ne rouille pas dans la terre |
| Faux | les terres : moissonner, débroussailler, désherber | acier |
| Pioche | la roche : rochers, carrière, mine, pierre à tailler | acier |
| Marteau | construire : monter, clouer, couvrir, réparer | bronze : pas d'éclat sous le coup |

**Tranché : on bêche à la pelle.** Retourner la terre est un geste de bêche, et la faux reste occupée le jour où l'on moissonne.

## Geste → outil

« Demandé » : on ne s'y met pas sans lui, et il s'use. « Aide » : la personne le prend s'il est libre, il ne s'use pas et ne bloque jamais ; cela ne se voit qu'au dessin. Un travail qui se faisait à mains nues n'en demande toujours pas.

| Travail | Outil | |
|---|---|---|
| `abattre` (ébrancher, débiter compris), `scier` | hache | demandé |
| `batir`, un meuble (sauf un foyer) | hache | demandé |
| `fabriquer_outil` | hache | aide |
| `becher`, `arracher_souche`, `creuser_terre`, `remblayer` | pelle | demandé |
| `batir`, étape des fondations ; planter un arbre, une haie, des fleurs, de la vigne | pelle | demandé |
| `recolter`, `debroussailler` | faux | demandé |
| `desherber` | faux | aide |
| `enlever_rocher`, `creuser` (montagne), `tailler`, `prospecter` | pioche, use double | demandé |
| `deplacer_rocher` | pioche (levier) | demandé |
| `batir`, tout le reste : piquets, murs, charpente, toit, portes, fenêtres, sols, foyers, clôtures, ponts | marteau | demandé |
| `forger` (four à soufflets) | marteau | demandé |
| `reparer`, `afficher`, `forger_outil`, `entretenir_outil` | marteau | aide |
| `glaner`, `semer`, `cueillir`, `pecher`, `poser_collet`, `relever_collet`, `arroser`, `cuisiner`, `ranger`, `garnir_feu`, `apporter_…`, `poser`, `lire_avis` | aucun | |

Un travail nouveau dont `TRAVAUX[…].outil` vaut `true` et qui n'est pas dans la table prend la pelle ; un essai demande de l'y inscrire.

## Qualités

| Qualité | Durée (heures d'usage) | Vitesse | À la roche | Réparations | Façon |
|---|---|---|---|---|---|
| Bois | 100 | 1 | 1 | 2 | 2 bûches, 0,4 jour, seul |
| Fer | 200 | 1,15 | 1,15 | 3 | 1 bûche, 1 fer, 1 charbon, 0,5 jour, forgeron |
| Bronze ou acier | 400 | 1,25 | 1,25 | 4 | 1 bûche, 1 barre, 1 charbon, 0,75 jour, forgeron |
| Mithril | 4 000 | 1,27 | 1,27 | 6 | 1 lingot, 1 bûche, 2 jours, maître forgeron, four à soufflets |
| Runite | 6 000 | 1,15 | 1,44 | 6 | 1 lingot, 1 bûche, 3 jours, maître forgeron, four à soufflets |

1 est la vitesse des « outils » d'avant. On commence avec des outils de bois : s'ils allaient moins vite, le début serait plus dur (voir Équilibre). C'est donc le fer qui va plus vite, et non le bois qui ralentit. Mithril et runite viennent de `src/donnees/legendes.ts`, où ils se comparent au fer : sans `activerLegendes`, aucune offre, aucune phrase ne les montre.

## Usure et réparation

- À 80 % d'usure, il l'affûte ou le remmanche **de lui-même**, sans matière : une demi-heure à la meule à affûter, une heure sans elle. Cela rend la moitié de sa vie ; un forgeron le remet à neuf.
- Quand il ne supporte plus de réparation, une alerte prévient dès 80 % : « Ta hache ne se répare plus et va bientôt casser : garde deux bûches pour en tailler une en bois. »
- La roche use deux fois plus vite, sauf le mithril et la runite. Casser un rocher et sonder comptent désormais comme de la roche.

## La meule à affûter

Un petit objet à poser près de chez soi (`meule_affuter`) : 4 bûches, 3 pierres, un jour, seul. Bâtie, on y va réparer, deux fois plus vite. La règle et la recette sont là ; pour qu'elle se pose, il manque trois lignes, à ajouter ensemble (TypeScript les exige toutes) :

- `src/donnees/mobilier.ts`, après `epouvantail` : `meule_affuter: { nom: 'Meule à affûter', categorie: 'mobilier', niveau: 1, mode: 'pose', rayon: 0.7, l: 1.1, h: 0.75, hauteur: 0.85, modeles: [{ nom: 'Meule de grès' }], notice: 'Tes outils s’y réparent deux fois plus vite.' }` ;
- `src/donnees/recettes.ts`, après `epouvantail` : `meule_affuter: { par: 'objet', ...RECETTES_OBJETS.meule_affuter! }` ;
- `src/rendu/mobilier/index.ts`, dans `POSES` : `meule_affuter: (d) => creerMeuleAffuter({ graine: d.graine })`, dessin de `src/rendu/outils`.

## Équilibre, mesuré

Vingt pays, avec la caravane, réglage éteint (trois « outils » d'avant) puis allumé (les cinq en bois). Joueurs `passif` (48 jours) et `maladroit` (72 jours) de `tests/simulation/joueur.ts`.

| | Passif, avant | Passif, bois | Maladroit, avant | Maladroit, bois |
|---|---|---|---|---|
| Santé la plus basse (pire pays) | 0,923 | 0,923 | 1,000 | 0,999 |
| Toit posé, jour moyen | 2 | 2 | 23,6 | 23,6 |
| Maison finie, jour moyen (au plus tard) | 2 (2) | 2 (2) | 55,7 (60) | 56,2 (70) |
| Jours de vivres à la fin | 50,7 | 50,7 | 36,8 | 36,8 |
| Outils cassés, en tout | 0 | 0 | 20 | 3 |

Essayé et écarté, sur le pays 1 : un bois à 0,9 de la vitesse d'avant fait manquer au passif sa seconde récolte (5,6 jours de vivres au lieu de 50,8) ; à 0,7, le maladroit n'a pas fini sa maison en 60 jours.

## Le métier

Le forgeron fait le fer, le bronze et l'acier, près d'un feu. Il n'y a pas encore de forge à poser : un foyer suffit. Quand un outil de métal est commandé et que les visiteurs sont allumés, un forgeron se joint aux journaliers. Seul, on taille le bois et on répare.

## Seul, rien ne se complique

- La trousse du baluchon : **les cinq outils, en bois et neufs** (décision du créateur), à la place des trois « outils ».
- S'il en manque un et qu'un travail le réclame, il s'en taille un en bois tout seul. On ne taille jamais un outil dont personne n'a besoin.
- Le premier outil de métal s'annonce pendant un jour : « Ta première hache de fer : elle travaille 15 % plus vite que le bois et dure 2 fois plus longtemps. »
- À plusieurs, chacun prend le sien ; les meilleurs vont aux premiers servis. Quand tous sont pris, celui qui attend s'en taille un, jusqu'à un par personne.

## Parties existantes

`activerOutils` les convertit une fois ; `VERSION_ETAT` ne change pas (`simulation.outils` est facultatif). Rien n'est dégradé : les outils de fer restent de fer et deviennent, dans l'ordre, hache, marteau, pelle, faux, pioche, puis on recommence ; ceux de bois prennent la suite. L'usure entamée est gardée. Les sortes qui manquent pour en avoir cinq sont **données en bois**, pour que personne ne perde un geste qu'il savait faire. Les outils de légende déjà forgés deviennent de vrais outils : pioche d'abord pour la runite.

## Commerce

Le marchand vend toujours « un outil » : il est de fer, et c'est celui qui manque le plus. `outils(etat).prochainAchat` dit lequel, à écrire à côté du prix. Quand on en vend un, c'est le moins bon de ceux qu'on a en double. Il ne prend pas les outils de bois.

## Objets à part

Ni qualité, ni place au râtelier (`OBJETS_A_PART`).

| Objet | État |
|---|---|
| `ligne_peche`, `collet` | tenus par la pêche (`simulation.peche`) ; `outils(etat).objets` les montre avec les outils |
| `seau` | acquis dès qu'on peut arroser, ne s'use pas |
| `araire`, `selle`, `harnais` | noms et recettes prêts, sans effet : ils attendent l'âne et le cheval |

## Points de branchement (faits)

| Fichier | Endroit |
|---|---|
| `contrat.ts` | `Simulation.outils`, travaux `forger_outil` et `entretenir_outil` |
| `donnees/travaux.ts`, `dessin.ts` | leurs fiches et leurs gestes |
| `travaux.ts` | `travailDe` (`o:` tailler, `n:` réparer, `j:` commande), `tousLesTravaux`, `raisonBlocage`, `ouvrer` |
| `gens.ts` | `travailler` : outil pris, vitesse, soin, usure |
| `actions.ts` | durée annoncée d'une récolte |
| `ordres.ts` | `travailAffiche` : attendre un outil libre |
| `alertes.ts` | alerte `outil` |
| `temps.ts` | `accorder` et `unPas` appellent `accorderOutils` |
| `sauvegarde.ts` | `relireOutils` |
| `lecture.ts`, `lectures.ts`, `index.ts` | `gens(etat)[i].outil`, `outils`, `trousse`, `outilTenu` |
| `donnees/chantiers.ts` | recette de la meule |
| `commerce.ts` | vente : le métal seulement |
| `embauche.ts` | un forgeron parmi les journaliers |

Reste à faire : l'écran, le dessin, et une fiche des cinq outils dans le catalogue, une fois les dessins là.

## Dessins

Faits, dans `src/rendu/outils`, avec les mêmes identifiants que les règles :

- `creerOutil(type, qualite, { presentation: 'pose' | 'appuye', usure })` : les cinq outils et les objets à part, en six qualités. `usure` = `1 - etat` d'une `VueOutil`.
- `iconeOutil(type, qualite)` : l'icône.
- `garnirRatelier(liste)` : ce qui est rangé au râtelier ; `liste` se tire de `outils(etat).familles`.
- `creerTrousse({ outils })` : la trousse du départ, et celle d'une personne (`trousse`).
- `creerMeuleAffuter({ graine })`.

À faire : la qualité dans la main. `dessinerPersonne` choisit la forme selon la pose (`OUTIL_DE`, `src/rendu/personnages/dessin.ts`) ; il lui faut la matière de `gens(etat)[i].outil.qualite`. Les gestes gardent leurs images variées : scie, maillet, bêche.
