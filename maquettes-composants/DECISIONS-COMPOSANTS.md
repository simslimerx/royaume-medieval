# Des composants faits puis repris dans un atelier : la maquette

**Rien n'est encore décidé.** La page `composants.html` (un seul fichier, sans réseau) montre l'écran d'aujourd'hui à gauche et trois versions à droite. On la refait avec `python3 maquettes-composants/source/assembler.py`.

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

## Mon conseil

**C d'abord.** C'est la seule version qui sert dès le début de la partie, et elle n'ajoute aucune matière à surveiller. **A ensuite**, si le créateur veut voir le bijou se construire : elle est petite, et le même bouton « Le tout » lui sert. **B est à éviter pour l'instant** : elle ajoute beaucoup d'étapes pour cinq meubles.

## Ce qui change des décisions déjà prises (`DECISIONS-ATELIER.md`)

- A et B reviennent sur le point 9 : « Pas de pièce nouvelle (pas de monture pour l'instant) ».
- B, si les pièces partent sans demander, revient aussi sur le point 9 : « Jamais automatique sans demander ».
- C revient sur le point 10 : le chevalet garde son petit menu.
- A et C élargissent la règle R7. Aujourd'hui, une seule matière manquante, faite au même atelier. A en accepte plusieurs ; C accepte aussi un autre atelier.

## Les questions posées au créateur

1. Quelle version ? (conseil : C)
2. Une pièce manque : le jeu la propose, la fait sans demander, ou rien ? (conseil : il la propose)
3. Les pièces ont-elles « Toujours en garder » ? (conseil : oui)
4. Le marchand en vend-il, en achète-t-il ? (conseil : ni l'un ni l'autre)
5. Peut-on encore faire d'un trait ? (conseil : non, sauf ce qui est déjà commencé ou commandé)
6. Scier et tailler sans atelier ? (conseil : toujours possible)

Dans la page, la réponse conseillée est déjà cochée ; « Mes choix » réunit tout et dit ce que le créateur a choisi lui-même. Une réponse marquée « (recommandé) » dans le texte copié n’a pas été touchée.

Réponses : aucune pour le moment.

## Ce qui toucherait les règles et les sauvegardes

`VERSION_ETAT` reste à 6 et `VERSION_GENERATEUR` ne change pas : tout s'ajoute, rien ne se convertit. Vérificateur indépendant avant la mise en ligne, car chaque version touche `src/simulation` ou `src/donnees`.

- **A** : quatre matières de plus (`RESSOURCES`, images, rangement au coffre ou à l'écrin) ; quatre recettes à l'établi ; les sept bijoux à pierre changent de recette. `BIJOUX` fixe aussi les prix : garder ces quantités pour les prix, et une recette à part pour l'établi. La taille des pierres passe de « à terre » à l'établi, ou garde les deux.
- **B** : en plus, un meuble-atelier, trois matières, et cinq meubles faits à l'établi puis placés (comme R5 pour les chefs-d'œuvre). C'est le plus gros morceau.
- **C** : un objet du dehors (banc de taille), et deux recettes dans `RECETTES_FOUR` qui remplacent des travaux à part (`scier`, `tailler`). **À regarder de près** : les chantiers font scier tout seuls, et `production.ts` compte la scie et la taille à part. Il ne faut pas compter deux fois les mêmes planches.
- **Anciennes parties** : un ouvrage commencé ou en file garde sa recette d'un trait et se finit ainsi. Un meuble déjà en chantier s'y finit. Rien n'est repris ni converti. Les planches et la pierre taillée déjà en réserve servent telles quelles.
- **À vérifier avant de construire** : ce que fait une version plus ancienne du jeu en ouvrant une partie qui contient une matière qu'elle ne connaît pas.

## Ce que la maquette simplifie

- Exemple au niveau 25. Le nom des gens et les quantités sont inventés.
- Le même artisan fait tous les beaux meubles ; dans le jeu, certains veulent un menuisier, d'autres un ébéniste.
- L'établi de menuisier emprunte le dessin de la table de couture ; le banc de taille n'a pas de dessin. Les dessins des sept pièces sont neufs, faits avec les outils de dessin du jeu ; ils ne sont pas dans le jeu.
- Un avis cloué fait venir quelqu'un en dix heures. Dans le jeu, c'est plus long et moins sûr.
- Dans le menu du chevalet d'aujourd'hui, les quantités sont celles de ton personnage seul (3 planches en 3 heures).

## Remarqué en chemin

En réunissant dans un dossier d'essai (non envoyé) la fenêtre des ateliers et les productions du chapitre 6, tous les bijoux se rangent sous un seul titre, « Bijoux », au lieu de Tête, Cou, Poignet, Doigt. `SECTIONS` (`src/jeu/interface/atelier.ts`) attend `bijoux_couronne`, alors que la recette s'appelle `bijou_couronne`. La maquette montre les quatre titres décidés.
