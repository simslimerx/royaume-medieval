# Royaume médiéval

Jeu de gestion médiéval vu du dessus, en français, jouable au téléphone. On commence paysan avec un seul terrain et on devient roi en faisant prospérer son économie. Le cœur du jeu : dessiner, construire et personnaliser ses maisons.

- Cahier des charges : [PROMPT.md](PROMPT.md)
- Description des images de référence : [REFERENCES.md](REFERENCES.md)

## Où en est le projet

Le jeu est en ligne : <https://simslimerx.github.io/royaume-medieval/>

| Chapitre | État |
|---|---|
| 1. Construire une maison | terminé |
| 2. La carte | terminé |
| 3. L'économie de base | terminé |
| 4. La richesse, les rangs et la montagne | terminé |
| 5. Les familles | terminé |
| 6. La vie du village | tout est en ligne, derniers réglages |
| 7 et 8. Vers le trône, puis plus tard | à venir |

Le détail, chapitre par chapitre : [docs/CHAPITRES.md](docs/CHAPITRES.md). Ce que l'on sait ne pas aller : [docs/DEFAUTS-CONNUS.md](docs/DEFAUTS-CONNUS.md).

## La planche de référence

Tous les dessins sont faits par du code original. Aucune image des cartes de référence n'est dans ce dépôt.

### De jour

![Maisons et meubles, de jour](docs/apercus/planche-jour-1.jpg)
![Feux, tapis et extérieur, de jour](docs/apercus/planche-jour-2.jpg)

### De nuit

La clarté d'une pièce vient des objets lumineux qu'elle contient : âtre, foyer, lanterne, bougie.

![Maisons et meubles, de nuit](docs/apercus/planche-nuit-1.jpg)
![Feux, tapis et extérieur, de nuit](docs/apercus/planche-nuit-2.jpg)

### Derniers meubles ajoutés

![Tonneaux et bancs](docs/apercus/meubles-tonneaux-bancs.jpg)
![Baquets et plantes en pot](docs/apercus/meubles-baquets-plantes.jpg)

## Le catalogue

| De jour | De nuit |
|---|---|
| ![Catalogue de jour](docs/apercus/catalogue-jour.jpg) | ![Catalogue de nuit](docs/apercus/catalogue-nuit.jpg) |

## Pour les développeurs

```
npm install
npm run dev         # ouvre le site en local
npm run build       # construit le site
npm test            # tests automatiques
npm run essai       # joue au jeu dans un vrai navigateur
npm run planche     # refait les captures de la planche
npm run catalogue   # refait les captures du catalogue
```
