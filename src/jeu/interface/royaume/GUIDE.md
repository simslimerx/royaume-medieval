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

## Gens et Commerce (branchés dans `../application.ts`)

```ts
agir(commande) { … },                      // toutes les commandes passent par ici : `partie.vivre(r.etat)`, sans pas d'annulation. La page affiche `avis` ou `raison`
zoner(travaux, depuis, rendre) { … },      // choisir un coin sur la carte (`../dictee.ts`) : la page se ferme, se rouvre sur Gens, puis `rendre(zone ou null)`
commerce: { lire: lireCommerce, echanger, nourriture: nourritureApres },
page.ouvrir(etat, 'Gens', { ecran: 'travaux' | 'salaire' | 'renvoyer' | 'avis', id }); // droit sur ce qui concerne quelqu'un, ou un babillard
```
- `page.reculer()` quitte aussi un écran intérieur (travaux, salaire, avis) : ne rien changer à Échap ni au retour du téléphone.
- Les champs de nombre arrêtent leurs touches : les raccourcis du jeu ne se déclenchent pas pendant la saisie.
- `passants` : tous les `libre`, dont le journalier et le marchand ; ceux qui cherchent du travail (`candidat`) sont montrés à part.
- En Agir, les mêmes choses se touchent sur la carte : `../fiches.ts` (`ficheOuvrier`, `ficheMarchand`, `ficheBabillard`) ; `fichePour` adresse la carte d'un arbre ou d'un chantier à quelqu'un d'autre.
- La couleur d'un babillard ne se choisit pas encore : il faut une `teinte` sur les objets du dehors.

## Les cinq rubriques (`NIVEAUX_BRANCHES`, éteintes avec `#eteins=niveaux`)

- Où tout se range : la table de `rubriques.ts`. Éteint, les cinq onglets d'avant. Les anciennes adresses (`page.ouvrir(etat, 'Réserves')`) marchent dans les deux cas.
- Les écrans d'une rubrique (`.ecrans-r`, un `tablist`) sont hors du contenu : juste au-dessus des rubriques au téléphone, au-dessus du contenu sur un grand écran. On passe au voisin en glissant de côté (`../glissement.ts`) ou avec ← et → ; on ne sort pas de la rubrique, et ce qui est gris se saute. Chaque écran garde sa hauteur tant qu'on ne change pas de rubrique. Un écran intérieur (`.ecran-r`) ne se glisse pas.
- Une entrée sans `ecran`, ou dans `bientot`, se montre en gris et ne répond pas. Le jour où elle existe : lui donner un écran, et son corps dans `corps()` de `page.ts`.
- `rang.ts` : « Mon rang » et l'échelle, d'après `lireRichesse`. `metiers.ts` : la liste des métiers, si `METIERS_BRANCHES` l'est aussi.
- Dans une rubrique, écrire les nombres avec `outils.nombre` : « 120 k » comme dans la barre du haut.
- La lettre d'un rang montre « Plus tard » et « J'accepte » si `creerVueLettre` reçoit `repondre(commande, dit)` ; sinon elle renvoie à Mon rang.

## Lettre (branchée : `ouvrirLettre` dans `../application.ts`, annonce dans `../vie.ts`)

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
