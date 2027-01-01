# Le PDF pour un nouveau joueur

`public/docs/royaume-medieval-mise-a-jour.pdf`, lié depuis « Où en est le jeu » (`docs/CHAPITRES.md`). À refaire quand un écran montré change.

1. Bâtir la maquette du jeu (branche `claude/methode-maquette`, `docs/METHODE-MAQUETTE.md`).
2. `hd.cjs` prend les captures des situations (`node hd.cjs 2500 gens travaux …`), `village.cjs` l'image de couverture. Les enregistrer en `i-<situation>.jpg` et `village.jpg` à côté de `faire.py`.
3. `python3 faire.py` écrit `mise-a-jour.pdf`. Les textes sont dans `faire.py`.

Seulement des images du jeu, jamais une capture envoyée par le créateur.
