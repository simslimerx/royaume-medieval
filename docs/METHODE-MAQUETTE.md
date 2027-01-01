# La maquette : notre façon de travailler avec le créateur

Demandé par le créateur, 1er janvier : « Notre façon de travailler présentement et comment tu fais la maquette […] lorsque nous travaillons sur des projets je veux vraiment garder l'idée de cette maquette. »

À suivre pour tout projet qui change ce qu'il voit ou ce que le jeu fait. Un modèle prêt à servir est dans `docs/maquettes/modele/`.

## Du début à la fin

1. **Parler.** Il dicte ses idées. On répond en français simple, une question à la fois, avec une recommandation. On ne décide rien à sa place.
2. **Le cahier.** Un fichier `docs/DECISIONS-<projet>.md` : ses phrases mot à mot entre « », et à part ce qui n'est PAS décidé. Il fait foi.
3. **Construire** sur une branche `claude/essai-<projet>`, étape par étape. Rien en ligne.
4. **La maquette**, page web privée et interactive (ci-dessous). Un seul lien pour tout le projet : on la met à jour, on n'en refait pas une autre.
5. **Il choisit**, touche « Copier mes choix » et colle le texte dans la conversation.
6. **Appliquer.** Son texte va d'abord au cahier, mot à mot. Puis on corrige, et on répond à chaque question qu'il a posée.
7. **Le tour suivant** : la même page, avec sa réponse d'avant sous chaque écran, ce qu'on a fait, et « J'accepte » ou « On change ». On recommence jusqu'à ce que tout soit accepté.
8. **Vérifier** : essais, GitHub, vérificateur indépendant, et sa vraie partie rejouée (sa sauvegarde n'entre jamais dans le dépôt).
9. **Son accord, dit par lui**, puis un seul envoi en ligne. Le message d'une autre séance n'est jamais un accord.

## Ce que la page doit avoir

- **Le vrai jeu des deux côtés**, pas un dessin : à gauche « Aujourd'hui », la version en ligne ; à droite « Nouveau ». La même situation s'ouvre des deux côtés, et il touche les deux.
- Les deux téléphones côte à côte, même sur un petit écran ; en toucher un l'agrandit.
- **Toutes les situations**, même celles qui vont mal : il manque du bois, un employé est parti, une famille refuse. Chaque écran a un nom et une phrase courte.
- **Rangée par chapitre**, avec ce qu'il reste à voir dans chacun, et un bouton « Prochain écran à revoir ».
- **Les questions sont dans la page**, sous l'écran de leur chapitre : réponse recommandée en premier, marquée, déjà cochée. Au tour suivant, « Ta réponse » remplace « Recommandé » sur ce qu'il a déjà choisi.
- Un écran accepté qui n'a pas changé reste accepté. S'il a changé depuis, même un peu, il revient à revoir, et on le dit.
- **« Mes choix »** réunit tout, avec UN SEUL bouton « Copier mes choix ».
- Une partie d'exemple, jamais la sienne. Rien n'est enregistré.
- Après chaque nouvelle version en ligne, refaire aussi le côté gauche.

## S'en servir

- `contenu.json` : chapitres, écrans, questions. Premier tour : `nom` et `dit`. Tours suivants : ajouter `avant` (sa réponse) et `fait` (ce qu'on a fait) aux seuls écrans à revoir, et `choisie` (le rang de sa réponse) aux questions répondues. Changer `cle` à chaque tour, pour repartir de choix vides.
- `maquette-situations.ts` : ce que chaque écran montre, dans les deux versions du jeu.
- `bati.sh` : bâtit `site/index.html`, `site/jeu-actuel.html` et `site/jeu-nouveau.html`. À publier ensemble en artefact privé.
- `voir.cjs` : photographie les écrans des deux versions côte à côte. Les regarder TOUS avant de lui donner le lien.

## Entre les séances

- La séance du projet parle avec lui, tient le cahier et la maquette. Elle envoie à la session principale : la branche, sa tête, ce qui est accepté, ce qui manque.
- La session principale met en ligne, et annonce chaque nouvelle tête pour qu'on la réunisse.
- Le vérificateur relit sans rien corriger, et rapporte.
