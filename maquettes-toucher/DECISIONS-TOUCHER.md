# Toucher quelqu'un en Construire : la maquette et ses décisions

La page : https://claude.ai/artifact/C1XuV8571zag8uBxFfRrBo (privée). **Rien n'est encore choisi par le créateur.** Rien n'a changé dans le jeu.

La question : en mode Construire, que fait un toucher sur une chose qui n'est pas « de Construire » ?

## L'inventaire, joué dans le jeu en ligne (`8623d45`)

De vrais doigts (CDP), Chromium, 412 × 860, temps en pause. Pour le refaire : `source/inventaire.mjs`. « tiroir » : le tiroir reste ouvert, rien d'autre ne se passe. « l'objet vient là » : l'aperçu se déplace sous le doigt, rien n'est bâti.

| Chose | Rien en main, toucher | Rien en main, tenir | Meuble en main, toucher | En série (fleurs), toucher | Tracé de mur, toucher | En Agir, toucher | En Agir, tenir |
|---|---|---|---|---|---|---|---|
| Toi | **Agir** : rien | tiroir | l’objet vient là | posé | un coin de plus | dit « Toi. » | tiroir recolte |
| Le marchand | **Agir** : rien | tiroir | l’objet vient là | posé | un coin de plus | dit « Le marchand ambulant. » | menu d’Agir « Le marchand ambulant » |
| Un mouton dans son enclos | **Agir** : rien | tiroir | l’objet vient là | posé | dit « Une clôture passe à cet endroit. » | dit « Enclos des moutons. » | menu d’Agir « Enclos des moutons » |
| Arbre sauvage, dehors | **Agir** : rien | tiroir | l’objet vient là (en rouge) ; dit « Ce meuble sort de ton terrain. » | dit « Cet objet sort de ton terrain. » | dit « Ce mur sort de ton terrain. » | dit « Bouleau. » | menu d’Agir « Bouleau » |
| Arbre planté | menu de Construire « Pommier aux pommes rouges » (Déplacer, Modèle, Copier, Enlever) | menu de Construire « Pommier aux pommes rouges » (Déplacer, Modèle, Copier, Enlever) | l’objet vient là | posé | dit « Un arbre ou un objet se trouve à cet endroit. » | dit « Pommier. » | menu d’Agir « Pommier » |
| Mur | menu de Construire « Maison » (Murs, Sol, Toit, Volets, Agrandir, Copier, Plan, Démolir) | menu de Construire « Maison » (Murs, Sol, Toit, Volets, Agrandir, Copier, Plan, Démolir) | l’objet vient là | dit « Cet objet se pose dehors, pas dans une maison. » | dit « C’est la terre des Noël : tu ne peux pas y bâtir. » | rien | menu d’Agir « Maison » |
| Étal | menu de Construire « Étal de marché · Légumes, auvent jaune rayé » (Déplacer, Modèle, Copier, Enlever) | menu de Construire « Étal de marché · Légumes, auvent jaune rayé » (Déplacer, Modèle, Copier, Enlever) | l’objet vient là | posé | dit « Un arbre ou un objet se trouve à cet endroit. » | dit « Le temps est arrêté : il partira quand tu le relanceras. » | menu d’Agir « Étal de marché » |
| Clôture | menu de Construire « Clôture de piquets · Piquets et lisses fendues » (Modèle, Portail, Déplacer, Copier, Enlever) | menu de Construire « Clôture de piquets · Piquets et lisses fendues » (Modèle, Portail, Déplacer, Copier, Enlever) | l’objet vient là | posé | dit « Ces deux murs sont trop serrés. » | dit « Enclos des moutons. » | menu d’Agir « Enclos des moutons » |
| Un de tes gens, sur l’herbe | **Agir** : rien | tiroir | l’objet vient là | posé | un coin de plus | dit « Aubin. » | menu d’Agir « Aubin » |
| Un journalier | **Agir** : rien | tiroir | l’objet vient là | posé | un coin de plus | dit « Mahé. » | menu d’Agir « Mahé » |
| L’herbe de l’enclos | **Agir** : rien | tiroir | l’objet vient là | posé | dit « Une clôture passe à cet endroit. » | dit « Enclos des moutons. » | menu d’Agir « Enclos des moutons » |
| Rocher sauvage, chez soi | menu de Construire « Rocher sauvage » (Casser) ; dit « En Agir, tiens le doigt sur ce rocher pour savoir quoi en faire. » | tiroir | l’objet vient là (en rouge) ; dit « Ce rocher ne peut être déplacé que par des carriers : ils arriveront au prochain chapitre. » | dit « Ce rocher ne peut être déplacé que par des carriers : ils arriveront au prochain chapitre. » | dit « Ce rocher ne peut être déplacé que par des carriers : ils arriveront au prochain chapitre. » | dit « Rocher sauvage. » | menu d’Agir « Rocher sauvage » |
| Champ | menu de Construire « Champ de blé » (Continuer, Enlever) | tiroir | l’objet vient là | posé | dit « Un arbre ou un objet se trouve à cet endroit. » | dit « Champ de blé. » | menu d’Agir « Champ de blé » |
| Chantier (hutte) | menu de Construire « Hutte de branches · Fougères et feuillage » (Déplacer, Modèle, Copier, Enlever) | menu de Construire « Hutte de branches · Fougères et feuillage » (Déplacer, Modèle, Copier, Enlever) | l’objet vient là | posé | dit « Un arbre ou un objet se trouve à cet endroit. » | dit « Hutte de branches en chantier. » | menu d’Agir « Hutte de branches » |
| Babillard | menu de Construire « Babillard · Auvent de bardeaux » (Déplacer, Modèle, Copier, Enlever) | menu de Construire « Babillard · Auvent de bardeaux » (Déplacer, Modèle, Copier, Enlever) | l’objet vient là | posé | dit « Un arbre ou un objet se trouve à cet endroit. » | dit « Babillard. » | menu d’Agir « Babillard » |
| Chemin | menu de Construire « Terre battue » (Continuer, Enlever) | tiroir | l’objet vient là | posé | dit « Un arbre ou un objet se trouve à cet endroit. » | dit « Le temps est arrêté : il partira quand tu le relanceras. » | menu d’Agir « Herbe » |
| Un de tes gens, sur un chemin | menu de Construire « Terre battue » (Continuer, Enlever) | tiroir | l’objet vient là | posé | dit « Ces deux murs sont trop serrés. » | dit « Colin. » | menu d’Agir « Colin » |
| Un messager | **Agir** : rien | tiroir | l’objet vient là | posé | un coin de plus | dit « Le messager. » | menu d’Agir « Le messager » |
| Rocher sauvage, dehors | **Agir** : rien | tiroir | l’objet vient là (en rouge) ; dit « Ce meuble sort de ton terrain. » | dit « Cet objet sort de ton terrain. » | dit « Ce mur sort de ton terrain. » | dit « Rocher sauvage. » | menu d’Agir « Rocher sauvage » |
| Objet posé (banc) | menu de Construire « Banc de jardin · Planche sur rondins » (Déplacer, Modèle, Copier, Enlever) | menu de Construire « Banc de jardin · Planche sur rondins » (Déplacer, Modèle, Copier, Enlever) | l’objet vient là | posé | dit « Un arbre ou un objet se trouve à cet endroit. » | dit « Le temps est arrêté : il partira quand tu le relanceras. » | menu d’Agir « Banc de jardin » |
| Atelier (four de potier) | menu de Construire « Four de potier · Tour à gauche » (Déplacer, Modèle, Copier, Enlever) | menu de Construire « Four de potier · Tour à gauche » (Déplacer, Modèle, Copier, Enlever) | l’objet vient là | posé | dit « Un arbre ou un objet se trouve à cet endroit. » | tiroir recolte | menu d’Agir « Four de potier » |
| Tas à terre | **Agir** : rien | tiroir | l’objet vient là | posé | un coin de plus | dit « Bois, à terre. » | menu d’Agir « Bois, à terre » |
| Herbe nue | **Agir** : rien | tiroir | l’objet vient là | posé | un coin de plus | dit « Le temps est arrêté : il partira quand tu le relanceras. » | menu d’Agir « Herbe » |
| Un voisin (sur sa terre) | **Agir** : rien | tiroir | l’objet vient là | dit « C’est la terre des Noël : tu ne peux pas y bâtir. » | un coin de plus ; dit « C’est la terre des Noël : tu ne peux pas y bâtir. » | carte de la famille | menu d’Agir « Herbe » |
| Ton âne (au piquet) | **Agir** : rien | tiroir | l’objet vient là | posé | dit « Un arbre ou un objet se trouve à cet endroit. » | dit « Basile. » | menu d’Agir « Basile » |
| Arbre sauvage, chez soi | menu de Construire « Hêtre » (Couper) ; dit « En Agir, tiens le doigt sur cet arbre pour savoir quoi en faire. » | tiroir | l’objet vient là (en rouge) ; dit « Cet arbre ne peut être abattu que par un bûcheron : il arrivera au prochain chapitre. » | dit « Cet arbre ne peut être abattu que par un bûcheron : il arrivera au prochain chapitre. » | dit « Une clôture passe à cet endroit. » | dit « Hêtre. » | menu d’Agir « Hêtre » |
| Meuble (foyer, toit fermé) | menu de Construire « Maison » (Murs, Sol, Toit, Volets, Agrandir, Copier, Plan, Démolir) | menu de Construire « Maison » (Murs, Sol, Toit, Volets, Agrandir, Copier, Plan, Démolir) | l’objet vient là | dit « Cet objet se pose dehors, pas dans une maison. » | un coin de plus ; dit « C’est la terre des Noël : tu ne peux pas y bâtir. » | rien | menu d’Agir « Maison » |
| Puits | menu de Construire « Puits · Margelle ronde et treuil » (Déplacer, Modèle, Copier, Enlever) | menu de Construire « Puits · Margelle ronde et treuil » (Déplacer, Modèle, Copier, Enlever) | l’objet vient là | posé | dit « Un arbre ou un objet se trouve à cet endroit. » | dit « Puits. » | menu d’Agir « Puits » |
| Collet | **Agir** : menu d’Agir « Collet » | tiroir | l’objet vient là | posé | un coin de plus | menu d’Agir « Collet » | menu d’Agir « Collet » |
| Eau | **Agir** : rien | tiroir | l’objet vient là (en rouge) ; dit « Ce meuble sort de ton terrain. » | dit « Cet objet sort de ton terrain. » | dit « Ce mur sort de ton terrain. » | dit « Bord de l’eau. » | menu d’Agir « Bord de l’eau » |
| Une bête sauvage | **Agir** : rien | tiroir | l’objet vient là (en rouge) ; dit « Ce meuble sort de ton terrain. » | dit « Cet objet sort de ton terrain. » | dit « Ce mur sort de ton terrain. » | non vu | non vu |

Tenir le doigt avec un meuble en main, en série ou pendant un tracé : **rien**, pour toutes les choses.

### Ce que cela confirme ou corrige

- **Confirmé** : personne, bête, arbre ou rocher hors de sa terre → Agir, rien ne s'ouvre ; collet → Agir et son menu ; arbre ou rocher sur sa terre → « Couper », « Casser » ; herbe → Agir.
- **Corrigé** : `toucherBati` (`src/jeu/interface/session.ts`) ne cherche jamais de personne ni de bête. Elles comptent comme ce qui est dessous. Quelqu'un **debout sur un chemin** ouvre donc le menu du chemin ; de même pour un champ ou un sol de maison (lu dans le code).
- **Corrigé** : avec un objet en main ou un tracé en cours, on ne se retrouve **pas** dans un menu aujourd'hui. `toucherAvec` passe avant tout : on pose, on trace par-dessus les gens. Le cas qui fâche n'existe que si l'on choisit « Son menu s'ouvre ».
- **En Agir, un simple toucher sur une personne ou une bête dit seulement son nom.** Son menu demande de tenir le doigt. Un voisin et un collet s'ouvrent, eux, d'un simple toucher.
- Un tas à terre et l'eau comptent comme de l'herbe en Construire.
- L'enclos entier répond en Agir ; en Construire, son herbe est de l'herbe nue, moutons compris.

### Trouvé en passant (à traiter à part)

- **Une fenêtre en main, après en avoir bâti une** : toucher loin d'un mur la lâche sans le dire, et le tiroir revient. `toucherAvec` rend faux, puis `toucher` met `main` à null.
- **Une phrase cachée** : quand un petit menu est ouvert, `.annonces:has(> .messages-vie.replie) > .bulle` (`barres.css`) cache la bulle, donc aussi « Ton tracé n'était pas bâti : il est retiré ».
- Tenir le doigt sur soi en Agir a fini sur la fiche des besoins au lieu de « Ce que je fais ». Le lever du doigt a sans doute touché une ligne du panneau, qui n'a pas la garde de `ignorerLeClicDuDoigtLeve`. À vérifier sur un vrai téléphone.

### Pas vérifié au navigateur

- Une bête **menée** ou **attelée** : pas jouée. Dans le code, `toucherBati` ne les distingue pas : même résultat que l'âne au piquet.
- Une bête sauvage touchée en Agir (elle était couverte par un panneau) ; en Construire, c'est joué.
- Un vrai téléphone Android, et le temps qui court : les gens restaient immobiles.

## Les trois versions

| | Rien en main | Objet en main ou tracé en cours |
|---|---|---|
| **A, comme le collet (recommandé)** | On passe en Agir et son menu s'ouvre du premier coup | On pose quand même |
| **B, sans quitter Construire** | Son menu s'ouvre par-dessus, le tiroir reste ; une action choisie fait passer en Agir ; toucher à côté referme | On pose quand même |
| **C, personne ne répond** | Rien ; une bulle le dit la première fois ; le chemin dessous répond encore | On pose quand même |

Pourquoi A : c'est la règle déjà choisie pour le collet, et la plus petite à construire. Son défaut : depuis Construire, un toucher ouvre le menu ; depuis Agir, il faut tenir le doigt.

Si le créateur choisit « Son menu s'ouvre » avec un objet en main : en A, le meuble est lâché et le tracé retiré, une phrase le dit devant le menu, et Refaire rend le tracé (joué). En B, le tracé attend dessous ; un ordre est refusé par « Ton tracé attend d'abord » (joué).

Un meuble, un objet, un arbre planté touché en plein garde son petit menu de Construire, même si quelqu'un est devant.

## Les questions posées, et la réponse recommandée

1. La version : A.
2. Meuble en main ou tracé, le doigt tombe sur quelqu'un : on pose quand même (comme aujourd'hui).
3. Quelqu'un debout sur un chemin, un champ, un sol : la personne répond. Question ajoutée après l'inventaire.
4. Arbre et rocher hors de sa terre, tas à terre : la même règle que pour une personne.
5. L'herbe nue : ramène en Agir (comme aujourd'hui, et comme le carnet des menus l'approuve).

## Ce que chaque version change dans le code

Le code d'essai est `source/proposition.ts` ; il se pose par-dessus la session et ne va pas tel quel dans le jeu.

- **Commun** : une fonction « quelqu'un sous le doigt » (`recolte.sous` pour les gens, l'âne et le gibier, `familles.passantSous` pour les voisins). Les moutons demandent en plus que le moteur dise où il les dessine, comme `gibierSous`.
- **A** : dans `toucherBati`, avant le sol et le champ, à côté du collet : `changerOutil('agir')`, puis `familles.ouvrir` ou `recolte.derouler`.
- **B** : le même endroit, sans changer d'outil. `toucher` doit refermer ces menus en Construire, `roulette.lancer` passer en Agir pour une vraie action, et `carteFamille.ts` et `carteFile.ts` se montrer hors de `visite`. C'est la plus lourde.
- **C** : une bulle, retenue par `dejaVu`, et le toucher qui s'arrête là.
- **« Son menu s'ouvre », en A** : la bulle doit rester visible devant le menu (`barres.css`).

Essais à ajouter ou à revoir : `tests/interface/session.test.ts` et `construire.test.ts` (personne, voisin, âne, tas, arbre du dehors, chemin), `reperes.test.ts` (le collet ne change pas), `conservation.test.ts` et `brouillon.test.ts` (aucun tracé perdu), l'écran `collets` de `scripts/essai-jeu.mjs` à doubler pour une personne, et `retours.test.ts` pour B. `construire/GUIDE.md` et `docs/CONSTRUIRE-INVENTAIRE.md` à mettre à jour. Rien ne touche aux règles du jeu.

## La page

- Les deux téléphones font tourner **le vrai jeu** de la branche en ligne : le même fichier deux fois, `#gauche` tel quel, `#droite` avec la proposition. Une seule retouche commune à la construction : deux cartes savent se montrer en Construire si `maquetteB` est vrai, ce qui n'arrive jamais à gauche.
- Le village est préparé par les commandes du jeu (`source/preparer.mjs`). Le temps est en pause, pour que personne ne s'échappe.
- Standards suivis : côte à côte à toutes les largeurs, loupe et « Les deux », réponses recommandées en premier et déjà cochées, « Mes choix » sur un seul écran, un seul bouton pour copier, zones de toucher de 44 px, petits menus sans croix.
- Vérifiée à 360 × 780, 412 × 915, 780 × 360 et 1200 × 800 : aucune erreur, aucun appel au dehors. Aussi jouée dans un cadre isolé.
- La page pèse 6 Mo.

```
node maquettes-toucher/source/preparer.mjs     # le village
node maquettes-toucher/source/construire.mjs   # la page, dans maquettes-toucher/page (non gardée dans git)
node maquettes-toucher/source/inventaire.mjs   # ce que fait le jeu en ligne
node maquettes-toucher/source/reponses.mjs     # chaque version et chaque réponse
node maquettes-toucher/source/verifier.mjs 360x780
```
