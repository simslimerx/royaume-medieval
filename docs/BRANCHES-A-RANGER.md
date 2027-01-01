# Les branches à ranger

Écrit le 1er janvier 2027, sur la v6.043, commit `03a84616` : les classements ci-dessous datent d'avant la mise en ligne du morceau « employés et zones ».

## Comment supprimer les 41 branches

Tu as dit de les supprimer. Notre accès à GitHub ne le permet pas : c'est à toi de le faire. Une dizaine de minutes suffit, et tu peux t'arrêter quand tu veux.

1. Ouvre cette page, en étant connecté à ton compte : <https://github.com/simslimerx/royaume-medieval/branches/all>
2. Garde ce document ouvert à côté, à la liste « **Entièrement dans la version en ligne : peut être supprimée** ».
3. Écris ou colle le nom d'une branche de cette liste dans la case de recherche.
4. Vérifie que le nom est **exactement le même**. Certains se ressemblent : `claude/essai-ch6-zones` part, `claude/essai-ch6-zones-maquette` reste.
5. Touche la petite corbeille, à droite de la ligne. La branche est supprimée.
6. Passe à la suivante.

**Ne supprime rien qui n'est pas dans cette liste.** Surtout pas `claude/admiring-turing-w5sqaq` : c'est elle qui met le jeu en ligne.

**Tu t'es trompé ?** Tant que tu restes sur la page, un bouton « Restore » remplace la corbeille : touche-le, et la branche revient.

## En bref

Une branche est une copie de travail. Quand son travail est en ligne, elle ne sert plus. **Rien n'a encore été supprimé.**

Il y a 72 branches `claude/…` sur GitHub, sans compter celle de ce document.

| Classement | Combien |
|---|---|
| Entièrement dans la version en ligne : peut être supprimée | 41 |
| Contient du travail hors ligne : à garder | 27 |
| Ne pas toucher | 4 |

## Ne pas toucher

| Branche | Pourquoi |
|---|---|
| `claude/admiring-turing-w5sqaq` | La version en ligne. |
| `claude/maquette-menus` | Le carnet `DECISIONS-MENUS.md` et la maquette des menus. |
| `claude/essai-employes-zones` | Le morceau « employés et zones », mis en ligne le 1er janvier. À revérifier avant de la ranger. |
| `claude/essai-scenarios-listes` | Trois scénarios pour rejouer une vraie partie avec des listes. Ne se réunit pas. |

## Entièrement dans la version en ligne : peut être supprimée

**La preuve :** pour chacune, `git merge-base --is-ancestor` répond oui. Cela veut dire que son dernier commit fait déjà partie de l'histoire de la version en ligne. La supprimer ne perd rien.

Le numéro est celui du dernier commit vérifié. S'il a changé depuis, il faut refaire la vérification.

| Branche | Dernier commit vérifié |
|---|---|
| `claude/essai-ch6-abattage` | `ec52f12a` |
| `claude/essai-ch6-alerte` | `0c7dd762` |
| `claude/essai-ch6-atelier` | `3a47d93b` |
| `claude/essai-ch6-cartes` | `68652e27` |
| `claude/essai-ch6-chantier-ouvertures` | `fd9164f5` |
| `claude/essai-ch6-collets` | `7155668d` |
| `claude/essai-ch6-composants` | `03a84616` |
| `claude/essai-ch6-construire` | `6f5842f5` |
| `claude/essai-ch6-couture` | `ef0929aa` |
| `claude/essai-ch6-enclume` | `9fd2e3ae` |
| `claude/essai-ch6-equipement` | `7860a2b6` |
| `claude/essai-ch6-hutte` | `3027c1e3` |
| `claude/essai-ch6-livres` | `faca3f07` |
| `claude/essai-ch6-menuisier-brodeur` | `c27ada2d` |
| `claude/essai-ch6-petits-menus` | `e759ec1b` |
| `claude/essai-ch6-raccourcis` | `24854282` |
| `claude/essai-ch6-reunis-affichage-3` | `de6dbf81` |
| `claude/essai-ch6-reunis-productions` | `4cc1dbc3` |
| `claude/essai-ch6-reunis-productions-2` | `d275396d` |
| `claude/essai-ch6-verre` | `54ba2474` |
| `claude/essai-ch6-vin` | `278040aa` |
| `claude/essai-ch6-vin-bouteilles` | `57b72b77` |
| `claude/essai-ch6-zones` | `9aa17e01` |
| `claude/essai-champs` | `72833ebf` |
| `claude/essai-chapitre5` | `6f9237c2` |
| `claude/essai-correctif` | `98578793` |
| `claude/essai-familles` | `ce823498` |
| `claude/essai-fluidite` | `0d84ea76` |
| `claude/essai-menus-reunis` | `88fc4cea` |
| `claude/essai-menus-reunis-2` | `ade0648d` |
| `claude/essai-menus-reunis-3` | `fcf7dc7e` |
| `claude/essai-menus-reunis-4` | `01239134` |
| `claude/essai-menus-reunis-5` | `8307768b` |
| `claude/essai-menus-reunis-6` | `f4aee975` |
| `claude/essai-menus-reunis-7` | `5ed12ca1` |
| `claude/essai-menus-reunis-8` | `ade8c50b` |
| `claude/essai-ordinateur` | `87f1340c` |
| `claude/essai-production` | `2e6c7495` |
| `claude/essai-solidite-affichage` | `1c752f39` |
| `claude/essai-solidite-atelier-ferme` | `642ab5c3` |
| `claude/essai-solidite-regles` | `860d3669` |

## Contient du travail hors ligne : à garder

Pour celles-ci, la même commande répond non.

### Elles ont quelque chose que la version en ligne n'a pas

| Branche | Dernier commit | Ce qu'elle contient |
|---|---|---|
| `claude/essai-ch6-arbres-grandissent` | `c271b620` | Un essai de plus : un arbre à arroser de l’autre côté d’une rivière. Rejoué sur la version en ligne : il passe. À réunir un jour. |
| `claude/essai-ch6-atelier-maquette` | `d7d44641` | La maquette de la fenêtre d’un atelier, et tes décisions du 30 décembre. `docs/DECISIONS-ATELIER.md` y renvoie. |
| `claude/essai-ch6-barre-ordi-maquette` | `80171fb6` | La maquette des cinq boutons sur ordinateur. |
| `claude/essai-ch6-carte-fabrications` | `bce030fa` | La carte des fabrications : une page qui montre ce que chaque matière sert à faire, et de quoi la refaire. |
| `claude/essai-ch6-composants-maquette` | `9170942f` | La maquette des montures de bijoux, avec ses images. |
| `claude/essai-ch6-consigne` | `4bd8a6a6` | La consigne donnée aux séances des nouvelles productions. Un seul fichier. |
| `claude/essai-ch6-equipement-maquette` | `accae95f` | La maquette de la page Équipement. |
| `claude/essai-ch6-reunis-productions-4` | `aa29a007` | Le travail est en ligne. Sa seule ligne en plus, une de tes réponses, est recopiée dans `docs/REPONSES-CREATEUR.md`. Elle pourra partir quand ce document sera en ligne. |
| `claude/essai-ch6-toucher-construire-maquette` | `efa1dda2` | La maquette « toucher quelqu’un en Construire ». Le jeu répond déjà « passe en Agir pour lui parler ». |
| `claude/essai-ch6-verif-rapide` | `9e90bf62` | Une vérification GitHub en 15 tâches au lieu de 46. Jamais mise en service. |
| `claude/essai-ch6-zones-maquette` | `8fa0d858` | La maquette des noms et des pancartes, et tes décisions mot pour mot. |
| `claude/essai-consigne` | `fd65b574` | La consigne donnée aux séances des menus. Un seul fichier ; le reste est en ligne. |
| `claude/essai-jauge-familles` | `3c1267fa` | Une étape du morceau en cours. Tout est déjà dans `claude/essai-employes-zones`. À supprimer quand celui-ci sera en ligne. |
| `claude/essai-louer-vendre` | `99ea1324` | Une étape du morceau en cours. Tout est déjà dans `claude/essai-employes-zones`. À supprimer quand celui-ci sera en ligne. |
| `claude/essai-meubles` | `4447d029` | Une règle abandonnée : un prêteur qui ne prendrait pas de marchandises. Tu as ensuite gardé l’autre règle. |
| `claude/essai-solidite-champ` | `7814fab0` | Une étape du morceau en cours. Tout est déjà dans `claude/essai-employes-zones`. À supprimer quand celui-ci sera en ligne. |

### Leur travail semble déjà en ligne, sans preuve complète

Ces 11 branches ont été recopiées, pas réunies. Je n'y ai rien trouvé d'utile qui manque au jeu, mais je n'ai pas relu chaque retouche. **Par prudence, à garder.** Ce sont les premières à revoir si tu veux faire de la place.

| Branche | Dernier commit | Ce que l'on sait |
|---|---|---|
| `claude/essai-ch6-barre-ordi` | `101ae1ea` | Réunie à la version en ligne, elle ne change aucun fichier (essayé). |
| `claude/essai-ch6-reunis-affichage-2` | `d2605b8d` | Aucun travail à elle : seulement des réunions. |
| `claude/essai-ch6-reunis-productions-3` | `608e18b6` | Aucun travail à elle : seulement des réunions. |
| `claude/essai-menus` | `f0a28902` | 14 commits recopiés en ligne sous le même titre, avec des retouches ; les 2 autres ont leur double exact. |
| `claude/essai-menus-argent` | `f6d41800` | Ses 16 commits ont chacun leur double exact en ligne. |
| `claude/essai-menus-biens` | `2d1233e0` | Ses 7 commits ont chacun leur double exact en ligne. |
| `claude/essai-menus-carte` | `c1f056e9` | 25 commits recopiés en ligne sous le même titre, avec des retouches ; un de plus (l’écriture de la date) y est sous un autre titre ; les 10 autres ont leur double exact. |
| `claude/essai-menus-gens` | `683fe924` | Ses 19 commits ont chacun leur double exact en ligne. |
| `claude/essai-menus-menu` | `b30dd70b` | 16 commits recopiés en ligne sous le même titre, avec des retouches ; l’autre a son double exact. |
| `claude/essai-menus-rang` | `17765502` | Ses 10 commits ont chacun leur double exact en ligne. |
| `claude/essai-tests-5` | `0da73683` | Un commit recopié en ligne sous le même titre, avec des retouches ; les 6 autres ont leur double exact. |

## À part

- `main` n'est pas une branche `claude/…`. Elle date du 22 décembre et ne contient que le tout début du projet. Elle est entièrement dans la version en ligne. Le réglage de mise en ligne surveille aussi cette branche : mieux vaut ne pas y toucher.
- `claude/essai-ch6-cloture` est la branche de ce document. Elle pourra partir une fois les quatre fichiers réunis.

## Pour refaire la vérification

```
git fetch origin
git merge-base --is-ancestor origin/NOM-DE-LA-BRANCHE origin/claude/admiring-turing-w5sqaq && echo "dedans"
```
