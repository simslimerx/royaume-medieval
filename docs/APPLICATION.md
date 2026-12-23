# Mode d'emploi de l'application

Le jeu est un site qu'on installe sur le téléphone comme une application. Adresse :

**https://simslimerx.github.io/royaume-medieval/**

## Installer sur Android

1. Ouvre l'adresse dans **Chrome**.
2. Descends jusqu'à « Le jeu sur ton téléphone » et touche **Installer l'application**.
3. Pas de bouton ? Ouvre le menu **⋮** de Chrome, en haut à droite, puis **Ajouter à l'écran d'accueil**.

Une petite maison au toit rouge apparaît parmi tes applications. Après la première ouverture avec du réseau, le jeu marche aussi sans réseau.

Tes parties sont gardées **dans ton téléphone**, pour cette adresse. Celles commencées ailleurs (dans une page de claude.ai, par exemple) n'y sont pas : dans l'ancienne partie, ouvre **Menu**, **Copier ou reprendre**, copie le texte, puis colle-le dans l'application. Effacer les données du site ou de Chrome efface aussi les parties.

## Les mises à jour

- À chaque modification envoyée, GitHub vérifie le jeu et le met en ligne, en quelques minutes.
- À l'ouverture avec du réseau, tu as directement la dernière version.
- Si une version arrive pendant que tu joues, un bandeau le dit. **Mettre à jour** enregistre ta partie, puis recharge. **Plus tard** te laisse jouer. Rien ne se recharge sans toi.

## Voir sa version

Tout en bas de la page d'accueil : « Version du 23 décembre 2026 à 11 h 10 · ab12cd3 ». Donne cette ligne quand tu signales un problème.

## Essayer le jeu pour nous aider

Tu as reçu le lien d'un ami ? Bienvenue. Rien à créer, aucun compte : ouvre l'adresse et touche **Jouer**. L'installation est facultative.

Tes parties restent **sur ton appareil**. Personne d'autre ne les voit, et tu ne vois pas celles des autres. Tu peux tout essayer sans rien abîmer.

Pour mesurer si le jeu est fluide chez toi :

1. Touche **Jouer**, puis **Nouveau pays**.
2. Tout en bas, touche **Pays d'essai avec un village**.
3. Une fois dans le village, ouvre **Menu** et touche **Mesurer la fluidité**. Un petit compteur s'affiche.
4. Glisse la carte, zoome et dézoome pendant une minute, dans le village puis en forêt.

Envoie ensuite à la personne qui t'a donné le lien :

- la **version**, écrite tout en bas de la page d'accueil ;
- le **modèle de ton appareil** (par exemple « Galaxy A54 ») et le navigateur utilisé ;
- une **capture d'écran avec le compteur** visible, prise pendant ou juste après un geste ;
- ce qui t'a gêné, avec tes mots.

## À faire une seule fois dans GitHub

Pour le propriétaire du projet seulement. C'est déjà fait si le jeu s'ouvre à l'adresse ci-dessus.

Dans le dépôt `royaume-medieval`, onglet **Settings** :

1. **Rendre le dépôt public** : *General*, tout en bas, *Danger Zone*, *Change repository visibility*, *Change to public*. Tout le contenu et tout l'historique deviennent visibles.
2. **Activer la mise en ligne** : *Pages*, *Build and deployment*, *Source* : choisir **GitHub Actions**.
3. **Autoriser la branche de travail** : *Environments*, **github-pages**, *Deployment branches and tags*, *Add deployment branch or tag rule*, écrire `claude/admiring-turing-w5sqaq`. Par défaut, seule la branche principale a le droit de mettre en ligne. Si `github-pages` n'est pas dans la liste, le créer avec *New environment*, sous ce nom exact.

Ensuite : onglet **Actions**, ouvrir la dernière « Mise en ligne du jeu », puis *Re-run all jobs*.

## Quand la mise en ligne échoue

L'onglet **Actions** montre une croix rouge. La version précédente reste en ligne et le jeu installé continue de marcher.

- Échec à la construction ou aux tests : le jeu a une erreur, à corriger dans le code. Rien n'est publié tant que ce n'est pas réparé.
- Échec à `configure-pages` : le réglage 2 manque.
- « Branch is not allowed to deploy to github-pages » : le réglage 3 manque.

## Pour les développeurs

- `src/application/` : bandeau de mise à jour, page d'accueil, service worker, dessin de l'icône.
- `scripts/application.ts` : ajoute le manifeste, la version et `sw.js` à la construction du site. Ni `npm run dev` ni les pages en un seul fichier ne les reçoivent.
- `scripts/pages-texte.ts` : fabrique « Mode d'emploi », « Cahier des charges » et « Où en est le jeu » à partir de `docs/APPLICATION.md`, `PROMPT.md` et `docs/CHAPITRES.md`. Modifier ces textes suffit : la mise en ligne repart toute seule.
- `npm run icones` repeint `public/icones/`. Les images sont versionnées : la mise en ligne n'a pas besoin de navigateur.
- `npm run application:essai` vérifie installation, hors ligne et mise à jour sous `/royaume-medieval/`.
- Avant de recharger, la page envoie un `pagehide` au jeu, qui range alors la partie (voir `src/modele/GUIDE.md`), et lui laisse une demi-seconde.
