# Bande des ressources et page Royaume

Tout s'importe de `./royaume` (`index.ts`, qui charge aussi la feuille de style). Rien ici ne modifie l'état : les données viennent de `donnees.ts`, lues dans la simulation.

## Bande

```ts
const bande = creerBande(peintre, { ouvrir: () => ouvrirRoyaume('Réserves') });
vitesse.after(bande.element);              // dans `.haut`, juste après l'heure et la vitesse
haut.classList.toggle('avec-bande', !bande.element.hidden);
haut.classList.toggle('sans-annuler', s.outil === 'regarder' && !s.peutAnnuler && !s.peutRefaire);
bande.suivre(s.partie.etat);               // à chaque image (dans `battre`)
```
- Branchée dans `../application.ts`. Elle se cache seule dans l'Atelier et tant que `recolteActive(etat)` est faux : refaire le premier `toggle` après `suivre`.
- Sur un téléphone debout, Annuler et Refaire passent sous la bande. Quand `sans-annuler` change, la barre change de hauteur : appeler `mesurer()`.

## Page

```ts
const page = creerPageRoyaume(peintre, { ferme: fermerRoyaume, montrer: (ou) => /* centrer la carte sur ou {x, y} */, lire: (id) => ouvrirLettre(id) });
racine.append(page.element);               // après la barre du bas, comme le catalogue
page.ouvrir(s.partie.etat, onglet?);       // bouton Royaume ; puis empiler(couche) pour le retour du téléphone
page.suivre(s.partie.etat);                // à chaque image : ne lit qu'une fois par seconde, et rien si la page est fermée
page.reculer() || fermerRoyaume();         // Échap et retour du téléphone
```
- `fermerRoyaume` appelle `page.fermer()` et dépile la couche. « Voir » appelle `ferme`, puis `montrer`.
- Le bouton : `icone('royaume')`, entre Construire et Carte ; commande `royaume`, touche 7.
- Tant que `besoinsActifs(etat)` est faux (`vue.vit`), ni jauges, ni santé, ni lits à compter.
- Le temps continue quand la page est ouverte (décision du créateur) : ne pas le mettre en pause.

## Lettre (pas encore branchée : aucune lettre n'arrive avant l'étape des visites)

```ts
const lettre = creerVueLettre({
  lue: (id) => /* pousser lireLettre(etat, id), sans pas d'annulation */,
  choisirTerrain: () => { fermerRoyaume(); s.changerOutil('terrain'); },
  ferme: fermerLettre,                     // appelle lettre.fermer() et dépile la couche
});
racine.append(lettre.element);             // après la page Royaume, qui reste ouverte dessous
lettre.ouvrir(s.partie.etat, id?);         // sans `id` : la première non lue ; faux s'il n'y a rien à lire. Puis empiler(couche)
```
- **Accepter** : rien à créditer. La simulation donne les mètres carrés à la remise (`terrainOffert`) ; ouvrir la lettre appelle `lireLettre`, et « Choisir ma terre » ouvre le pinceau du terrain.
- Le bon se dépense dans ce pinceau : `devisAchat(etat, cases)` pendant que le doigt peint et `acheterTerrain(etat, cases)` au lever, à la place de `devisTerrain` et `agrandirTerrain`. Sans ce branchement, le bon ne sert à rien.
- On y arrive par la page Royaume (« Lire », « Relire »). Pour l'ouvrir aussi dès l'arrivée du messager ou en le touchant, appeler `lettre.ouvrir(etat)`.
- Une lettre sans `surface` (première moisson, première maison) s'affiche avec son texte et « Refermer la lettre ».

## Essayer

`npm run dev`, puis `/src/jeu/interface/royaume/essai.html` (options en tête d'`essai.ts`). Captures et contrôles : `node src/jeu/interface/royaume/capture.mjs <dossier>`. `exemple.ts` fabrique les états d'essai ; le jeu ne doit pas l'importer.
