# Atelier de la maquette

Rien ici n'est dans le jeu. `python3 assembler.py` refait `../menus.html` à partir de :

- `donnees.json` (non gardé dans le dépôt : à défaut, il est relu dans `../menus.html`) : les écrans du vrai jeu, relevés bouton par bouton (contenu, images dessinées par le jeu, et où mène chaque bouton) ;
- `jeu.css` : la feuille de style du jeu, telle que construite ;
- `ecran.js`, `ecran.css` : ce qui fait vivre l'écran du téléphone ;
- `variantes.js` : les propositions B, C… de chaque menu ;
- `decisions.json` : le carnet montré dans la page, et le nom des variantes ;
- `gabarit.html` : la page autour du téléphone.

`releve/` : les scripts Playwright qui refont le relevé (serveur de développement du jeu sur le port 7412).

Règle du créateur : dans la vue côte à côte, la gauche (« Actuel ») ne prend une nouvelle présentation (`choisi` dans `decisions.json`) qu'après son autorisation finale, pas dès qu'il en préfère une.
