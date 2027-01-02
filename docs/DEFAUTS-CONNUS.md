# Les petits défauts connus

Écrit le 1er janvier 2027, sur la v6.043. Mis à jour le même jour avec le morceau « employés et zones » : il corrige les numéros 1 et 13. Les autres n'ont pas été rejoués depuis.

Ce sont les défauts que l'on connaît et que l'on n'a pas encore corrigés. Chacun a été revérifié ce jour-là. « Essai » : on l'a rejoué. « Lecture » : on l'a seulement lu dans le code ou dans un document.

**Aucun n'empêche de jouer. Aucun n'abîme une partie en temps normal.** Le seul qui touchait vraiment le jeu de tous les jours, le numéro 1, est corrigé.

- **Moyen** : on peut le rencontrer en jouant, et il gêne.
- **Petit** : rare, ou sans vraie conséquence.

## En résumé

| N° | Le défaut | Gravité | Encore là ? |
|---|---|---|---|
| 1 | Un ordre s'efface quand l'outil est déjà pris | Moyen | **Corrigé**, essai |
| 2 | Le tissu laissé à terre s'use, et bloque le dernier habit | Moyen | Oui, essai |
| 3 | « Revenir à la dernière version saine » peut ramener à l'accueil | Moyen | Oui, dans un cas précis, essai |
| 4 | Une ancienne version du jeu efface sans le dire les ressources nouvelles | Moyen | Oui, essai |
| 5 | Jamais vérifié par nous sur un vrai téléphone, ni Safari, ni l'application installée | Moyen | Oui, lecture |
| 6 | Un atelier ne relit sa file qu'une fois par heure | Petit | Oui, essai |
| 7 | La fenêtre d'un atelier peut nommer le mauvais ouvrier | Petit | Oui, essai |
| 8 | La barre du haut est trop serrée sur un très petit téléphone couché | Petit | Oui, essai |
| 9 | Un employé enfermé avec ses jeunes arbres perd 36 minutes par jour | Petit | Oui, essai |
| 10 | L'âne s'arrête parfois quelques minutes au bord des tas | Petit | Oui, lecture |
| 11 | Une phrase dit encore « au prochain chapitre » | Petit | Oui, lecture |
| 12 | Un artisan enfermé dans son atelier n'est pas signalé aussitôt | Petit | Oui, lecture |
| 13 | On peut gagner des pièces en renvoyant une famille | Petit | **Corrigé**, essai |
| 14 | La page d'accueil du projet est périmée | Petit | Oui, lecture |
| 15 | Un avis du babillard avec une zone « Ramasser » ne fait rien | Petit | **Corrigé**, essai |

## Le détail

### 1. Un ordre s'efface quand l'outil est déjà pris

- **Ce qui se passe :** deux employés, une seule hache. Tu donnes des arbres à couper aux deux. Le second perd ses ordres et ne coupe rien.
- **Vérifié par un essai :** deux ordres donnés au second. Cinq minutes de jeu plus tard, il n'en a plus aucun, et il dit « La hache est déjà prise. ». Huit heures plus tard, il n'a rien coupé.
- **Corrigé** avec le morceau « employés et zones » : l'ordre attend son outil, et un employé sans hache s'en taille une en bois.

### 2. Le tissu laissé à terre s'use

- **Ce qui se passe :** on commande plusieurs habits avec juste assez de tissu. Le tissu posé à terre perd un peu chaque jour. Le dernier habit attend alors « tissu » pour un tout petit manque.
- **Vérifié par un essai :** six coupons à terre, trois vêtements commandés. Deux sont faits. Le troisième attend encore vingt jours plus tard. Avec quatre coupons et deux vêtements, tout se fait.
- **En attendant :** ranger le tissu dans un coffre ou une armoire, et en prévoir un peu plus.

### 3. « Revenir à la dernière version saine » peut ramener à l'accueil

- **Ce qui se passe :** il faut deux ennuis en même temps. Le jeu tombe en panne pendant que l'on joue, et la sauvegarde ordinaire est illisible. Le bouton ramène alors à l'accueil, avec « La sauvegarde est abîmée : elle est illisible. ».
- **Vérifié par trois essais dans un navigateur :**
  - panne en jouant, sauvegarde lisible : le bouton rend le pays ;
  - sauvegarde illisible, ouverte depuis l'accueil : le bouton rend le pays ;
  - les deux à la fois : retour à l'accueil.
- **Rien n'est perdu :** la copie de secours est toujours là. Depuis l'accueil, on touche de nouveau le pays, puis le même bouton.

### 4. Une ancienne version efface les ressources nouvelles

- **Ce qui se passe :** une partie récente est rouverte par une version plus ancienne du jeu, par exemple sur un autre appareil resté sur l'ancienne page. Ce que cette version ne connaît pas disparaît, sans message : des montures, des bouteilles de vin.
- **Vérifié par un essai :** une ressource inconnue, ajoutée dans une sauvegarde, disparaît à l'ouverture sans un mot.
- **Ce qui protège déjà :** dans un même navigateur, une page restée en arrière propose de se recharger avant d'ouvrir un pays. Entre deux appareils, rien ne protège.
- **En attendant :** recharger la page sur les deux appareils avant de copier une partie.

### 5. Ce que nous n'avons jamais essayé

- **Un vrai téléphone.** Nos essais se font dans Chromium, qui imite un téléphone. Toi, tu as joué sur le tien, et c'est toi qui as trouvé plusieurs défauts. Mais aucune de nos vérifications n'y passe.
- **Safari**, donc l'iPhone et l'iPad.
- **L'application installée** sur l'écran d'accueil d'un vrai appareil. Le site installé, hors ligne et mis à jour, n'est vérifié que dans Chromium.
- **Vérifié par lecture** des outils d'essai et des vérifications de GitHub : ils n'utilisent que Chromium.

### 6. Un atelier ne relit sa file qu'une fois par heure

- **Ce qui se passe :** un ouvrage attend sa matière. Elle arrive. L'atelier ne s'en aperçoit qu'à l'heure suivante.
- **Vérifié par six essais au four de potier :** de 1 à 59 minutes avant qu'il commence. La première charge part de 15 à 75 minutes après l'arrivée de la matière.
- **Conséquence :** un peu de retard, jamais un ouvrage perdu.

### 7. La fenêtre d'un atelier peut nommer le mauvais ouvrier

- **Ce qui se passe :** le haut de la fenêtre nomme l'ouvrier le plus habile, même s'il est occupé ailleurs. Un autre peut y aller.
- **Vérifié par un essai :** deux potiers. La fenêtre dit « Habile, potier » toute la journée. C'est l'autre potier, puis ton personnage, qui apportent l'argile. La ligne de l'ouvrage, elle, dit le bon nom dès que quelqu'un s'y met.

### 8. La barre du haut est trop serrée

- **Ce qui se passe :** sur un écran de 568 × 320, le plus petit téléphone couché, « 113 j » de vivres déborde de sa place dès cent jours.
- **Vérifié par un essai d'écran :** le contrôle du jeu le signale comme coupé. Sur la photo, le nombre se lit encore en entier.

### 9. Un employé enfermé avec ses jeunes arbres

- **Ce qui se passe :** il est dans un enclos sans portail, avec des arbres qui ont soif. Il essaie d'aller chercher de l'eau, et recommence toutes les heures.
- **Vérifié par un essai :** 36 minutes perdues par jour, pas un seau rempli. S'il est dehors et les arbres dedans : aucune minute perdue.
- **En attendant :** poser un portail.

### 10. L'âne au bord des tas

- **Ce qui se passe :** dans une cour très encombrée, l'âne s'arrête parfois au ras des tas au lieu d'attendre à l'écart.
- **Vérifié par lecture :** la mesure est écrite avec la correction. Sur quarante cours, deux jours chacune, il y passait 72 minutes en tout. Il en reste 4. Nous n'avons pas refait cette mesure.

### 11. « Au prochain chapitre »

- **Ce qui se passe :** en Construire, si l'on pose quelque chose sur un arbre sauvage ou un rocher, le jeu répond : « Cet arbre ne peut être abattu que par un bûcheron : il arrivera au prochain chapitre. » C'est faux depuis le chapitre 3 : on le coupe en Agir.
- **Vérifié par lecture :** la phrase est toujours dans le jeu.

### 12. Un artisan enfermé dans son atelier

- **Ce qui se passe :** on mure la porte alors que l'artisan est dedans. Rien ne se fait pendant un jour environ, et l'atelier n'est pas dit fermé. Puis il sort en ouvrant le mur.
- **Vérifié par lecture** de la notice des règles.

### 13. Des pièces gagnées en renvoyant une famille

- **Ce qui se passerait :** une famille a bâti sa maison chez toi. Tu la renvoies, tu rachètes sa maison à moitié prix, tu la revends plus cher.
- **Vérifié par lecture seulement :** le cahier « employés et zones » l'écrit, avec un gain de 676 pièces dans un exemple. Il ajoute que le renvoi ordinaire, déjà en ligne, en donnait autant. À rejouer avant d'y toucher.
- **Corrigé** avec le morceau « employés et zones », selon ta réponse du 1er janvier : la maison d'une famille que tu fais partir se rachète à son plein prix, moins l'usure du toit. Partie d'elle-même, sa maison reste à moitié prix.

### 14. La page d'accueil du projet

- **Ce qui se passe :** `README.md` dit encore que le jeu en est à l'étape 1. Le joueur ne la voit pas.
- **Vérifié par lecture.**

### 15. « Ramasser » sur un avis du babillard

- **Ce qui se passe :** un avis cloué avec « Ramasser » et une zone reste au babillard. Personne n'y va.
- **Vérifié par un essai** du vérificateur, le 2 janvier. C'était déjà ainsi avant la correction de « Ramasser ».
- **Corrigé** le 2 janvier, à la demande du créateur : le premier employé libre lit la feuille et ramasse dans cette zone, avec les mêmes règles que dans sa liste.

## Ce qui n'est pas un défaut

Des limites écrites dans les documents, voulues ou sans gravité :

- Dans un pays sans sable, on ne fait pas de vin en bouteilles, et le marchand ne vend pas de bouteilles vides : c'est ta décision.
- Sans calcaire, pas de chaux : le jeu le dit, c'est ta décision.
- Le marchand ne vend pas de meubles, et l'on ne peut pas ranger soi-même un meuble posé : il manque un écran.
- La pierre taillée ne se commande pas à la main : elle se fait pour un chantier, ou pour une quantité à garder.
- On voit au plus 120 bêtes par enclos à l'écran ; le jeu les compte toutes.
- Les gens passent à travers les bêtes, et à travers la plupart des lieux à découvrir.
- La couleur d'un babillard ne se choisit pas.
