# La mise à jour des maisons : plan de construction proposé

Les décisions du créateur, mot à mot : `docs/DECISIONS-MAISONS.md` (la ligne la plus récente l’emporte). Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/`. Ici, seulement l’ordre et le découpage.

**Il a choisi, le 2 janvier : en ligne PAR PARTIES**, chaque partie une fois acceptée et vérifiée (voir la fin). Cela remplace la mise en ligne unique.

## Ce qui vaut pour tous les lots

- `VERSION_ETAT` reste 6 et `VERSION_GENERATEUR` 3 : champs nouveaux facultatifs, leur absence dit « comme avant ». Une ancienne partie s’ouvre sans rien perdre, et ses maisons partent neuves au jour de l’ouverture, jamais d’un coup en mauvais état.
- Un manque ralentit, ne tue jamais. Rien ne se perd sans avoir été annoncé ; seule exception voulue par le créateur : les vivres d’une maison abandonnée se gâtent sans avertissement.
- Tout se dessine vu d’en haut, avec les pinceaux du jeu. Aucun nom ni apparence pris à un autre jeu.
- Les dessins de la maquette servent de départ (`*-dessin.ts`, `meubles-neufs.ts`, `presentoirs-dessin.ts`) ; ses nombres marqués « exemple » et ses règles factices, non.
- Partir de la tête en ligne (v6.045 ou plus récente).

## Les lots

| Lot | Contenu | Dépend de |
|---|---|---|
| 0. Socle | Le modèle : étages, grenier, sous-sols (−1, −2), état et âge d’une maison, richesse d’un meuble ; ouverture d’une ancienne partie et ses essais | rien |
| 1. Étages | Bâtir étage, grenier, sous-sol dans Construire ; échelles, escaliers, trappes, lucarnes, balcon ; boutons d’étage sur la carte ; aller et venir des gens ; prix et temps en plus | 0 |
| 2. Sous-sol | Creuser pièce par pièce ; la pierre qui sort, portée à l’entrepôt ou en tas dehors ; limites du terrain ; −2 tout noir et deux fois plus long | 0, 1 |
| 3. Lumière | Toute lumière de flamme arrêtée par les murs, dehors comme dedans (corrige le lampadaire et la lueur du personnage qui traversent les murs aujourd’hui) ; noir du sous-sol ; lanternes en quatre qualités ; torche et lanterne portées | 0 |
| 4. Chaleur | Température par étage et par pièce, foin au grenier, mots Glacial à Trop chaud, couleurs sur le plan | 0, 1 |
| 5. Vieillir | Cinq états par matière, entretien (du temps seulement), réparation (un quart, la moitié, le plein prix ; 1, 2, 4 jours), incidents du toit, meubles abîmés puis brisés, ruine (ramasser, déblayer, laisser), effondrement des étages | 0, 1 |
| 6. Réserves visibles | Casier à vin, viande pendue, trois tonneaux, maie, caisse, table à fromages, coffres ouverts ou fermés ; l’or en tas, lingots et sacs ; les bijoux du coffre sont les vrais | 0 |
| 7. Meubles neufs | Sept meubles, quatre richesses chacun, niveaux de 3 à 20 ; une richesse de plus demande un meuble neuf ; poêle à quatre ouvertures ; paravent qui coupe la lumière ; quatre présentoirs | 0, 3 |
| 8. Lingot | Recettes au four de fondeur : 1 000 pièces ou 8 pépites, avec 2 paniers de charbon ; pour en ravoir l’argent, vente à un marchand | 6 |
| 9. Fiche | « Gérer » dans Royaume, Domaine, Maisons, avec `royaume/standard.ts` : toit à réparer, étages, plan qui se grossit, chaleur cachée ou montrée, habitants, rangé ici, agrandir, nom par la pancarte, entretien, voir sur la carte | 1, 4, 5, 6 |
| 11. Familles à l’étage | Louer un étage qui a son entrée ; les familles qui s’enrichissent bâtissent le leur | 1 |
| 12. Ce qui se déplace | Une fois bâti : porte, mur, sol et escalier se rebâtissent, l’ancien démoli après ; meubles lourds démontés, légers portés ; clôtures, ponts, chemins et murs seuls coûtent | 1, 7 |
| 10. Réunion | Aide et phrases, équilibre des prix, ancienne partie, téléphone modeste (images par seconde la nuit et pendant que l’or monte), contre-vérification | tous |

## L’ordre

1. Le lot 0 seul, vérifié par un vérificateur indépendant. Il est bâti et éteint ; ses essais : `tests/modele/etages-maison.test.ts` et `tests/simulation/demeures-socle.test.ts`. La suite (425 fichiers) et la vue `village` ont passé sur la machine de travail avant l’envoi final. Relu par un vérificateur indépendant : dix points corrigés (`tests/modele/etages-tenue.test.ts`, `tests/simulation/demeures-defauts.test.ts`), puis OUI ; la suite entière (428 fichiers) repasse.
2. En parallèle : 1, 3 et 6.
3. En parallèle : 2, 4, 5, 7, 8 et 11.
4. Le lot 9, puis le 10.

Les lots 0, 1, 2, 5, 6, 7, 8 et 11 touchent aux règles ou aux ressources : GitHub vert ET vérificateur indépendant avant la mise en ligne.

## Réglé le 2 janvier

Prix des richesses 2, 4 et 8 fois le simple ; effet 5, 10 et 15 % ; un lingot se reprend 1 000 pièces ; les présentoirs reçoivent ce qui existe déjà (outils, bijoux, nourriture, tissus), sans armes ni armures avant le chapitre des commerçants.

Une incompatibilité entre une décision et le jeu se pose AU CRÉATEUR, en question, avec une recommandation : ne pas trancher seul.

## Mettre en ligne par parties (demandé par le créateur)

Ordre proposé : étages et réserves ; puis lumière et meubles neufs ; puis le reste, lot par lot. Conditions de la séance principale :

1. Jamais un morceau pas fini allumé : la tête d'une partie ne contient QUE le code des lots prêts, et `MAISONS_BRANCHEES` les allume tous. Éteint, identique à l'octet.
2. Dès la première partie, `VERSION_DEMEURES` = 7, et un champ ajouté par un lot ULTÉRIEUR doit survivre à une page restée sur la première partie : `VERSION_DEMEURES` monte d'un à CHAQUE partie (7, puis 8…), et une page plus vieille refuse d'ouvrir au lieu d'effacer. Le vérificateur de la réunion l'attaque.
3. Chaque partie est une tête réunie avec celle en ligne ; GitHub entièrement vert ; un vérificateur indépendant de la réunion, et ceux des lots d'accord.
4. Avant la première : les trois défauts ouverts du lot 6, et l'or lu sur la vue d'un seul étage (600 au lieu de 100). Avant d'allumer la lumière : sa vitesse de nuit.
5. Le « oui » du créateur pour chaque mise en ligne se donne dans la conversation principale. Depuis le 2 janvier, c'est « Royaume médiéval — session principale (2) », `session_01K2LS9QR5GMSE2PtVho7Bkg` : tout envoi final, blocage ou tête à vérifier va à ELLE, plus à « @parent ».
6. La publication prend déjà 58 minutes sur 80 : découper la suite dans `pages.yml` si la réunion ajoute beaucoup d'essais.

### À faire à la réunion de la deuxième partie (lumière 275d00af, meubles neufs 08b7ecae)

- Le lot 3 raccorde lui-même la lumière aux étages, sur sa branche, à partir de la tête de la première partie.
- `monteeDeCharge` (la poulie) est prêt mais appelé nulle part : le brancher au lot 1, ou ne rien promettre dans sa notice. `gardeParLeChat` (le panier) attend le lot 5 : même règle.
- Montrer au créateur ce qui a changé depuis son accord sur les meubles neufs (4dd0cd44) : l'éclairage du poêle et du paravent, le petit menu et une pastille sur petit écran.
