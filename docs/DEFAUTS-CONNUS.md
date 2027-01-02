# Les petits défauts connus

Écrit le 1er janvier 2027, sur la v6.043. Repris le 2 janvier 2027, sur la v6.045 : chaque défaut encore ouvert a été rejoué sur la version en ligne, puis corrigé, ou laissé avec sa raison. Le numéro 15 était corrigé entre-temps, dans la v6.046. Relu ensuite par un vérificateur indépendant : il a fait compléter les numéros 2, 7 et 9, et ajouter le 17.

« Corrigé » : un essai le montrait, il passe maintenant. « Reporté » : il reste, et on dit pourquoi. Les essais sont dans `tests/simulation/defauts-connus.test.ts`, sauf mention.

**Aucun n'empêche de jouer. Aucun n'abîme une partie en temps normal.** Il en reste trois : les numéros 4, 5 et 17. Le numéro 10 ne s'est plus montré, sans que l'on y ait touché.

- **Moyen** : on peut le rencontrer en jouant, et il gêne.
- **Petit** : rare, ou sans vraie conséquence.

## En résumé

| N° | Le défaut | Gravité | Où on en est |
|---|---|---|---|
| 1 | Un ordre s'efface quand l'outil est déjà pris | Moyen | **Corrigé**, déjà en ligne (essai) |
| 2 | Le tissu laissé à terre s'use, et bloque le dernier habit | Moyen | **Corrigé** (essai : « le tissu d'un ouvrage commandé ») |
| 3 | « Revenir à la dernière version saine » peut ramener à l'accueil | Moyen | **Corrigé** (essai au navigateur : vue `secours`) |
| 4 | Une ancienne version du jeu efface sans le dire les ressources nouvelles | Moyen | **Reporté** : traité avec la mise à jour des maisons |
| 5 | Jamais vérifié par nous sur un vrai téléphone, ni Safari, ni l'application installée | Moyen | **Reporté** : il faut de vrais appareils |
| 6 | Un atelier ne relit sa file qu'une fois par heure | Petit | **Corrigé** (essai : « relit sa file ») |
| 7 | La fenêtre d'un atelier peut nommer le mauvais ouvrier | Petit | **Corrigé** (essai : « nomme celui qui s'y est mis ») |
| 8 | La barre du haut est trop serrée sur un très petit téléphone couché | Petit | **Corrigé** (essai d'écran : vue `montures`, 568 × 320) |
| 9 | Un employé enfermé avec ses jeunes arbres perd 36 minutes par jour | Petit | **Corrigé** (essai : `arbres-soif.test.ts`) |
| 10 | L'âne s'arrête parfois quelques minutes au bord des tas | Petit | **Ne se montre plus** : 0 minute à la mesure refaite |
| 11 | Une phrase dit encore « au prochain chapitre » | Petit | **Corrigé** (essai : `carte.test.ts`) |
| 12 | Un artisan enfermé dans son atelier n'est pas signalé aussitôt | Petit | **Corrigé** (essai : « atelier sans issue ») |
| 13 | On peut gagner des pièces en renvoyant une famille | Petit | **Corrigé**, déjà en ligne ; rejoué par chaque voie (essai) |
| 14 | La page d'accueil du projet est périmée | Petit | **Corrigé** |
| 15 | Un avis du babillard avec une zone « Ramasser » ne fait rien | Petit | **Corrigé**, déjà en ligne (essai : `babillard-ramasser.test.ts`) |
| 16 | La nuit, une ligne de sa liste dit encore « Attend son tour » | Petit | **Corrigé** (essai : `ramasser-zone.test.ts`) |
| 17 | De très grands nombres se chevauchent dans la barre du haut, petit téléphone couché, fenêtre ouverte | Petit | **Reporté** : il faut une maquette |

## Le détail

### 1. Un ordre s'efface quand l'outil est déjà pris

- **Ce qui se passe :** deux employés, une seule hache. Tu donnes des arbres à couper aux deux. Le second perd ses ordres et ne coupe rien.
- **Vérifié par un essai :** deux ordres donnés au second. Cinq minutes de jeu plus tard, il n'en a plus aucun, et il dit « La hache est déjà prise. ». Huit heures plus tard, il n'a rien coupé.
- **Corrigé** avec le morceau « employés et zones » : l'ordre attend son outil, et un employé sans hache s'en taille une en bois.

### 2. Le tissu laissé à terre s'use

- **Ce qui se passe :** on commande plusieurs habits avec juste assez de tissu. Le tissu posé à terre perd un peu chaque jour. Le dernier habit attend alors « tissu » pour un tout petit manque.
- **Vérifié par un essai :** six coupons à terre, trois vêtements commandés. Deux sont faits. Le troisième attend encore vingt jours plus tard. Avec quatre coupons et deux vêtements, tout se fait.
- **Corrigé le 2 janvier :** le tissu que demandent les ouvrages commandés ne s'use plus en les attendant. Ce que l'on a en trop s'use comme avant. Quatre, six ou dix coupons à terre : tous les vêtements se font, même s'il y a aussi des coupons gardés au coffre, ou sur une terre à toi.
- **Sans limite de temps :** tant qu'un ouvrage est commandé, son tissu tient, même si personne ne peut le faire (cinq habits commandés sans laine : dix coupons ne s'usent pas). C'est voulu : sinon il se bloquerait de nouveau en attendant sa laine.
- **Ce qui reste :** du tissu usé AVANT la commande manque toujours un peu. Le ranger dans un coffre reste utile.

### 3. « Revenir à la dernière version saine » peut ramener à l'accueil

- **Ce qui se passe :** il faut deux ennuis en même temps. Le jeu tombe en panne pendant que l'on joue, et la sauvegarde ordinaire est illisible. Le bouton ramène alors à l'accueil, avec « La sauvegarde est abîmée : elle est illisible. ».
- **Vérifié par trois essais dans un navigateur :**
  - panne en jouant, sauvegarde lisible : le bouton rend le pays ;
  - sauvegarde illisible, ouverte depuis l'accueil : le bouton rend le pays ;
  - les deux à la fois : retour à l'accueil.
- **Rien n'est perdu :** la copie de secours est toujours là. Depuis l'accueil, on touche de nouveau le pays, puis le même bouton.
- **Corrigé le 2 janvier :** dans ce cas aussi, le bouton ouvre la version saine. Elle devient un pays à côté, et celui qui est abîmé reste dans la liste, comme quand on l'ouvre depuis l'accueil.

### 4. Une ancienne version efface les ressources nouvelles

- **Ce qui se passe :** une partie récente est rouverte par une version plus ancienne du jeu, par exemple sur un autre appareil resté sur l'ancienne page. Ce que cette version ne connaît pas disparaît, sans message : des montures, des bouteilles de vin.
- **Vérifié par un essai :** une ressource inconnue, ajoutée dans une sauvegarde, disparaît à l'ouverture sans un mot.
- **Ce qui protège déjà :** dans un même navigateur, une page restée en arrière propose de se recharger avant d'ouvrir un pays. Entre deux appareils, rien ne protège.
- **Reporté :** traité ailleurs, avec la mise à jour des maisons. En attendant, recharger la page sur les deux appareils avant de copier une partie.

### 5. Ce que nous n'avons jamais essayé

- **Un vrai téléphone.** Nos essais se font dans Chromium, qui imite un téléphone. Toi, tu as joué sur le tien, et c'est toi qui as trouvé plusieurs défauts. Mais aucune de nos vérifications n'y passe.
- **Safari**, donc l'iPhone et l'iPad.
- **L'application installée** sur l'écran d'accueil d'un vrai appareil. Le site installé, hors ligne et mis à jour, n'est vérifié que dans Chromium.
- **Vérifié par lecture** des outils d'essai et des vérifications de GitHub : ils n'utilisent que Chromium.
- **Reporté :** nos machines n'ont que Chromium. Conseil : une demi-heure sur un iPhone et sur l'application installée, avec une courte liste de gestes à suivre.

### 6. Un atelier ne relit sa file qu'une fois par heure

- **Ce qui se passe :** un ouvrage attend sa matière. Elle arrive. L'atelier ne s'en aperçoit qu'à l'heure suivante.
- **Vérifié par six essais au four de potier :** de 1 à 59 minutes avant qu'il commence. La première charge part de 15 à 75 minutes après l'arrivée de la matière.
- **Conséquence :** un peu de retard, jamais un ouvrage perdu.
- **Corrigé le 2 janvier :** un atelier libre relit sa file toutes les cinq minutes de jeu. Si un ouvrage plus ancien attend la même matière, le partage se fait toujours à l'heure, pour que le plus ancien soit servi d'abord.

### 7. La fenêtre d'un atelier peut nommer le mauvais ouvrier

- **Ce qui se passe :** le haut de la fenêtre nomme l'ouvrier le plus habile, même s'il est occupé ailleurs. Un autre peut y aller.
- **Vérifié par un essai :** deux potiers. La fenêtre dit « Habile, potier » toute la journée. C'est l'autre potier, puis ton personnage, qui apportent l'argile. La ligne de l'ouvrage, elle, dit le bon nom dès que quelqu'un s'y met.
- **Corrigé le 2 janvier :** dès que quelqu'un du métier s'en occupe, même s'il en est encore à porter la matière, c'est lui que le haut de la fenêtre nomme. Ton personnage y est nommé une fois à l'ouvrage. Tant que personne ne s'y est mis, elle nomme toujours le plus habile.

### 8. La barre du haut est trop serrée

- **Ce qui se passe :** sur un écran de 568 × 320, le plus petit téléphone couché, « 113 j » de vivres déborde de sa place dès cent jours.
- **Vérifié par un essai d'écran :** le contrôle du jeu le signale comme coupé. Sur la photo, le nombre se lit encore en entier.
- **Corrigé le 2 janvier :** chaque case de la barre prend la place de son nombre. « 113 j » tient en entier.

### 9. Un employé enfermé avec ses jeunes arbres

- **Ce qui se passe :** il est dans un enclos sans portail, avec des arbres qui ont soif. Il essaie d'aller chercher de l'eau, et recommence toutes les heures.
- **Vérifié par un essai :** 36 minutes perdues par jour, pas un seau rempli. S'il est dehors et les arbres dedans : aucune minute perdue.
- **Corrigé le 2 janvier :** il sait d'avance qu'il ne peut pas sortir, et n'essaie plus : 0 minute perdue, dans un petit enclos comme dans un grand (essayé jusqu'à 30 mètres sur 30). S'il y a un puits avec lui dans l'enclos, il arrose. Donné à ton personnage, l'ordre est refusé avec sa raison : « L'eau est hors d'atteinte : ouvre un passage jusqu'à elle. »

### 10. L'âne au bord des tas

- **Ce qui se passe :** dans une cour très encombrée, l'âne s'arrête parfois au ras des tas au lieu d'attendre à l'écart.
- **Vérifié par lecture :** la mesure est écrite avec la correction. Sur quarante cours, deux jours chacune, il y passait 72 minutes en tout. Il en reste 4. Nous n'avons pas refait cette mesure.
- **Mesure refaite le 2 janvier :** une cour de bûchers serrés, dans trente pays, deux jours chacun : 0 minute arrêté au ras des tas, sur environ 37 000 minutes menées. Avec des tas posés dans la cour même, dans huit pays : 0 aussi. Ce ne sont pas les quarante cours de la première fois : on ne peut pas jurer que les 4 minutes ont disparu. Rien n'a été changé ; quelques minutes en quarante cours ne valent pas de retoucher la marche des bêtes.

### 11. « Au prochain chapitre »

- **Ce qui se passe :** en Construire, si l'on pose quelque chose sur un arbre sauvage ou un rocher, le jeu répond : « Cet arbre ne peut être abattu que par un bûcheron : il arrivera au prochain chapitre. » C'est faux depuis le chapitre 3 : on le coupe en Agir.
- **Vérifié par lecture :** la phrase est toujours dans le jeu.
- **Corrigé le 2 janvier :** « Un arbre gêne : passe en Agir pour le couper. » et « Un rocher gêne : passe en Agir pour le casser. »

### 12. Un artisan enfermé dans son atelier

- **Ce qui se passe :** on mure la porte alors que l'artisan est dedans. Rien ne se fait pendant un jour environ, et l'atelier n'est pas dit fermé. Puis il sort en ouvrant le mur.
- **Vérifié par lecture** de la notice des règles.
- **Corrigé le 2 janvier :** dès que la porte est murée, l'atelier dit « Le métier à tisser est enfermé : perce une porte. », même si l'artisan est dedans et que les autres sont dehors.

### 13. Des pièces gagnées en renvoyant une famille

- **Ce qui se passerait :** une famille a bâti sa maison chez toi. Tu la renvoies, tu rachètes sa maison à moitié prix, tu la revends plus cher.
- **Vérifié par lecture seulement :** le cahier « employés et zones » l'écrit, avec un gain de 676 pièces dans un exemple. Il ajoute que le renvoi ordinaire, déjà en ligne, en donnait autant. À rejouer avant d'y toucher.
- **Corrigé** avec le morceau « employés et zones », selon ta réponse du 1er janvier : la maison d'une famille que tu fais partir se rachète à son plein prix, moins l'usure du toit.
- **Rejoué le 2 janvier sur la v6.045**, pièces comptées avant et après, maison rachetée puis revendue au prix conseillé. Une famille qui a bâti sur une terre peinte :

| Comment elle part | Rachat | Ce que le joueur y gagne |
|---|---|---|
| Renvoyée | 956 (891 si elle est abîmée) | il perd 92 |
| Loyer impossible | 956 | il perd 92 |
| Impôts, terre louée | 1 177 | il perd 130 |
| Impôts, terre vendue | 1 643 | il perd 130 |
| D'elle-même, terre louée | 621, puis 1 242 | il gagnait 490, il perd 131 |
| D'elle-même, terre vendue | 854, puis 1 708 | il gagnait 723, il perd 131 |

- **Partie d'elle-même** (faim, toit, malheur, dettes) : le gain venait de la règle « une maison laissée se rachète à la moitié ». **Fermé le 2 janvier**, selon ta réponse : plein prix là aussi, moins l'usure du toit.
- **Dans une ancienne partie**, une maison déjà laissée garde le prix qu'elle affichait. Les départs suivants sont au plein prix.

### 14. La page d'accueil du projet

- **Ce qui se passe :** `README.md` dit encore que le jeu en est à l'étape 1. Le joueur ne la voit pas.
- **Vérifié par lecture.**
- **Corrigé le 2 janvier.**

### 15. « Ramasser » sur un avis du babillard

- **Ce qui se passe :** un avis cloué avec « Ramasser » et une zone reste au babillard. Personne n'y va.
- **Vérifié par un essai** du vérificateur, le 2 janvier. C'était déjà ainsi avant la correction de « Ramasser ».
- **Corrigé** le 2 janvier, à la demande du créateur : le premier employé libre lit la feuille et ramasse dans cette zone, avec les mêmes règles que dans sa liste.

### 16. « Attend son tour », la nuit

- **Ce qui se passe :** un employé dort. Sa première ligne dit « Reprend à son réveil », et la suivante « Attend son tour ».
- **Vérifié par un essai**, trois jours de suite.
- **Corrigé le 2 janvier :** endormi, toutes les lignes qui l'attendent disent « Reprend à son réveil ». À table ou en route, rien ne change.

### 17. De très grands nombres dans la barre du haut

- **Ce qui se passe :** à 568 × 320, la fenêtre d'un atelier ouverte, il reste une centaine de pixels pour les quatre nombres. Avec 12 649 bûches et 11 385 pierres, ils se chevauchent. Fenêtre fermée, tout se lit.
- **Vérifié par un essai** du vérificateur, le 2 janvier. C'était déjà ainsi en ligne.
- **Reporté :** il faudrait abréger les nombres (« 12 k »), donc changer ce que tu vois : une maquette d'abord. Conseil : le faire avec le prochain travail sur les menus.

### 18. L'escalier d'un grenier commencé, quand deux maisons se réunissent

Seulement avec les maisons à étages (éteintes en ligne). Une maison a son grenier fini ; on amène contre elle une maison dont le grenier est seulement commencé. L'escalier de celle-ci reste et se paie, mais il n'arrive sur aucun plancher, et l'on ne peut pas y peindre le sol. Rien d'autre n'est perdu.

En attendant : enlever cet escalier. À corriger : l'ôter au moment de la réunion, en le disant. Trouvé par le vérificateur du lot 1, le 2 janvier.

## Ce qui n'est pas un défaut

Des limites écrites dans les documents, voulues ou sans gravité :

- Dans un pays sans sable, on ne fait pas de vin en bouteilles, et le marchand ne vend pas de bouteilles vides : c'est ta décision.
- Sans calcaire, pas de chaux : le jeu le dit, c'est ta décision.
- Le marchand ne vend pas de meubles, et l'on ne peut pas ranger soi-même un meuble posé : il manque un écran.
- La pierre taillée ne se commande pas à la main : elle se fait pour un chantier, ou pour une quantité à garder.
- On voit au plus 120 bêtes par enclos à l'écran ; le jeu les compte toutes.
- Les gens passent à travers les bêtes, et à travers la plupart des lieux à découvrir.
- La couleur d'un babillard ne se choisit pas.
