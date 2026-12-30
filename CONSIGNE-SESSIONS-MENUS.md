# Consigne commune des sessions « menus de la maquette »

Tu reprends un chantier en cours sur un jeu web médiéval de gestion (TypeScript strict, Vite, Vitest, Playwright, identifiants en français). Tu es une session déléguée par la « session principale » qui construit le jeu ; cinq autres sessions travaillent en parallèle sur d'autres pages.

## Contexte
Le créateur (non développeur ; téléphone ~360 px surtout, ordinateur parfois) redessine tous les menus du jeu dans une autre conversation, sur une maquette interactive ; ses décisions sont dans un carnet. On construit le vrai jeu à mesure, à partir d'un SOCLE commun (commits 327bca7 puis d0ef773 : le standard des pages de Royaume, la bulle des boutons du bas, les nouveaux noms, « 9 / 21 » pour ce qui manque, deux pages modèles Chasse et Maisons).

## Références (à relire avant chaque commit, elles bougent encore)
Sur la branche `claude/maquette-menus` du dépôt, que tu ne modifies JAMAIS : `git fetch origin claude/maquette-menus`, puis
- `git show FETCH_HEAD:maquettes/DECISIONS-MENUS.md` : le carnet. Lis-le EN ENTIER : « Le standard de toutes les pages de Royaume », « Les nouveaux noms », « Menus arrêtés », « Réponses à la session principale ».
- `git show FETCH_HEAD:maquettes/menus.html > /tmp/menus.html` : la maquette (~14 Mo). NE LA LIS PAS comme du texte ; ouvre-la dans le navigateur avec Playwright (`require('playwright')`, `chromium.launch()` sans option, viewport 480×1000 puis 1400×900) et navigue jusqu'à tes écrans pour des captures de référence.
Dans le dépôt : `src/jeu/interface/royaume/GUIDE.md`, « Bâtir une page au standard » ; exemples `maisons.ts`, `chasse.ts` ; noms des rubriques et pages seulement dans `rubriques.ts` (`nomDePage`, `cheminDe`) ; point rouge : une page qui a « À faire » donne `presse(etat)` et retire sa ligne de `points.ts` ; ce qui manque : case `quantite: { a, faut }`, ligne `std.quantite(nom, q)`, détail `std.manque(q, …, [voir])`, voix `direQuantite(nom, q)` ; dans les essais d'écran, `versPage(o, 'Domaine', 'Chasse')` (ne touche plus toi-même le bouton de la rubrique ouverte : le retoucher ferme Royaume).

## Règles de construction
- N'applique QUE les pages qui te sont confiées et qui sont sous « Menus arrêtés ». Suis le carnet à la lettre : ordre, libellés exacts avec les nouveaux noms, boutons 76×32 avec zone tactile ≥ 44 px, tailles et marges, ce qui disparaît, ordinateur (deux colonnes ; à la souris pas de bouton « Plus »). Le carnet prime sur la maquette ; carnet muet → la maquette ; les deux muets ou contraires à une règle du jeu → garde le comportement actuel et pose la question.
- Tu changes la PRÉSENTATION et les raccourcis, pas les règles : `VERSION_ETAT` reste 6, `VERSION_GENERATEUR` 3, aucune règle de simulation ne change, les essais d'identité restent verts sans être refaits. La voix (aria-label) garde la phrase entière là où le texte visible est raccourci.
- Chaque page dans son propre fichier ; ne modifie les fichiers communs (`page.ts`, `rubriques.ts`, `points.ts`, styles du standard, `GUIDE.md`, `scripts/essai-jeu.mjs`) que par de petits ajouts ciblés, pour limiter les conflits à la réunion. Si le socle a un manque, corrige-le au plus petit et signale-le.
- Mets à jour l'Aide et les essais (`tests/interface/**`, étapes de `scripts/essai-jeu.mjs`) sans affaiblir ce qu'ils vérifient.
- N'ajoute aucune image au dépôt ; aucun nom ni apparence d'un autre jeu. Les informations personnelles du créateur sont privées.

## Relecture critique
Demande du créateur : « voir si nous n'avons pas fait des oublis ou de futurs problèmes de fonctionnement ». Pour chacune de tes pages, confronte le carnet au vrai jeu et rédige des QUESTIONS courtes, numérotées, en français simple, avec ta réponse recommandée en premier, une ou deux autres possibles, « pourquoi ça compte » et « en attendant » (ce que tu construis d'ici la réponse) : ce que la page actuelle permet et que la nouvelle ne permet plus ; ce qui existe dans le jeu et que la maquette ne montre pas ; cas limites (ville de 35 familles et 300 personnes, noms longs à 360 px, zéro élément, partie débutante, paysage, ordinateur) ; contradictions avec une autre section, le standard ou `docs/REPONSES-CREATEUR.md` ; boutons sans destination ; ce qui demanderait une règle nouvelle (à signaler, pas à construire). Pas de question dont la réponse est déjà dans le carnet ou le jeu. Envoie-les à la session principale avec l'outil send_message (session_id « @parent »), groupées par page : elle les fera poser au créateur et te renverra les réponses.

## Vérifier sans faire la queue
Six sessions travaillent en même temps, et les machines de GitHub sont lentes à servir tout le monde.
- Vérifie SUR TA MACHINE : `npm ci` une fois, puis `npx tsc --noEmit`, `npm run build`, les tests d'interface touchés (`npx vitest run <fichiers>`), et les essais d'écran de TES pages seulement, un à la fois : `npm run essai -- --vue=<nom>` (les noms sont dans la liste `SPECIALES` de `scripts/essai-jeu.mjs` ; ex. `rangs`, `familles`, `mafamille`, `impots`, `prets`, `commerce`, `elevage`, `troupeaux`, `chasse`, `entrepots`, `apparence`, `alertes`, plus `portrait`, `paysage`, `ordinateur`). Captures à 360×780 et 1366×768 : AVANT, APRÈS et la maquette côte à côte ; compare-les toi-même.
- N'UTILISE PAS la vérification complète de GitHub : écris `[skip ci]` dans le CORPS de chaque message de commit (GitHub ne lance alors rien). La session principale lancera UN passage complet sur l'ensemble réuni.
- Commits en français, un par page, poussés sur TA branche seulement (jamais `claude/admiring-turing-w5sqaq`, ni `main`, ni la branche d'une autre session ; aucune pull request). Chaque message se termine EXACTEMENT par ces deux lignes (règle du propriétaire ; aucun autre nom de modèle ni autre lien de session) :

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01K2LS9RaquZ85kdEvpgPQC6

- Préviens la session principale (send_message, « @parent ») : tout de suite pour une question qui BLOQUE ; à chaque page finie et vérifiée ici (identifiant du commit, vues passées, ce qui n'est pas vérifié) ; à la fin, un court rapport. Messages courts.

## Le commit de relais
Le dernier commit de ta branche s'appelle « En cours (relais vers une autre session) » : c'est le travail NON TERMINÉ et NON VÉRIFIÉ du chantier précédent, enregistré tel quel. Commence par le lire (`git show --stat HEAD`, puis les fichiers), garde ce qui est bon, corrige ou refais le reste.
