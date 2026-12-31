# Lot 2, la zone peinte : ce qu'il touche

Rien n'est commencé. À faire après les zones nommées (branche `claude/essai-ch6-zones`), en partant de leur code.

## Ce qui existe et sert tel quel

- **Le geste** : l'outil Sol (`src/jeu/interface/outils/brosse.ts`, barre dans `actions.ts`) a déjà Retour, largeur, Gomme, Remplir et Bâtir, et s'arrête aux murs.
- **Le lit** : `litReserve`, `aQuiEstLeLit`, `donnerLeLit` (`src/simulation/lits.ts`), la liste « À qui ? » et la pastille (`src/jeu/interface/lits.ts`).
- **Les lieux nommés** : maisons, halles, ateliers dehors, enclos, champs, zones communes. Pas les pièces, ni une zone peinte.

## Les règles à changer (`src/simulation`)

| Sujet | Où | Ce qui change |
|---|---|---|
| Garder la zone | `contrat.ts`, `sauvegarde.ts` | un champ facultatif, des cases et leur propriétaire ; `VERSION_ETAT` inchangée |
| Où dormir | `lieuDeSommeil`, `coucher` (`gens.ts`) | chez lui d'abord, même par terre ; les autres n'y dorment pas |
| Grand froid | `lieuDeSommeil`, `lieuChaud`, `garnirAvantDeDormir` (`gens.ts`) | sans feu garni chez lui, la nuit près d'un feu ailleurs, puis retour |
| Son lit d'abord | `litsAttendus` (`travaux.ts`) | le lit de sa zone passe en tête le lendemain |
| À table | `siegeLibre`, `sAttabler` (`roles.ts`), `repas` (`gens.ts`) | les autres ne s'y assoient pas |
| Les rangements | l'essai avant de valider, seulement | refus si l'un d'eux n'est pas vide ; vide, il reste au domaine (à confirmer). Le coffre à soi attend le chapitre 7 : `sourceDe` et `reservePour` ne changent pas |
| Le feu | `foyersUtiles`, `foyersFermes` (`travaux.ts`), `lieuChaud` | qui s'y chauffe, et qui le garnit |
| Il part, il meurt | `sEnAller` (`embauche.ts`), `lignee.ts` | la zone redevient libre, et le jeu le dit |
| Phrases | `alertes.ts` | « Aubin dort par terre chez lui : pose-lui un lit », dès le soir ; un foyer par grand froid |

## Les écrans (`src/jeu/interface`)

- Construire, Zones : la case « Chez quelqu'un ». Fiche : « Son lit » devient « Chez lui », avec Peindre.
- Le pinceau de la zone, une couleur par personne, les cases qu'il refuse et pourquoi.
- Toucher une zone : son nom, « À qui ? », Repeindre. Le nom sur la carte.

## Ce qui est à trancher ou à surveiller

0. **Un coffre vide dans une zone donnée.** Proposition : il reste au domaine. Mais alors tes gens le remplissent de nouveau dès que la zone est donnée : le refus d'un coffre plein ne protège plus rien et n'oblige qu'à le vider pour rien. À montrer au créateur : garder ce refus, ou l'attendre avec le coffre à soi.

1. **Les meubles de rangement : tranché.** Ses mots : « Tu peux pas le prendre. Les meubles doivent être vides et doit avoir un chemin pour y accéder. » Puis : « Ils peuvent avoir leur coffre mais il doit etre vide et ensuite ils peuvent le remplir. Seul les coffre qui contient de quoi ne peuvent etre associer a nouveaux sil est deja associer ». Le chemin se vérifie jusqu'à la zone et jusqu'à chaque meuble ; un foyer garni ou une cruche pleine ne comptent pas. Un essai avant de valider dit la première raison et entoure le meuble en cause. Une zone n'enferme rien derrière elle, puisqu'on la traverse : un essai doit le tenir.
2. **Le seul feu, la seule table.** Donner la pièce du seul foyer laisserait les autres sans feu l'hiver. Le jeu doit le dire avant de valider.
3. **« Pas de pancarte, pas de nom ».** « Chambre d'Aubin » est un nom sans pancarte : à accorder avec les lieux nommés.
4. **Conservation et trajets** : ce lot change qui prend et qui range. Suites de conservation, trajets dans plusieurs pays, et vérificateur indépendant avant la mise en ligne.

## Le coffre à soi : pour le chapitre 7, pas dans ce lot

Les mots du créateur : « Mets-le de côté et shoot-le dans le prochain chapitre. » La proposition reste ici telle quelle, pour ce jour-là.

Ce que le jeu fait aujourd'hui, et qui compte ici :

- Personne n'a de biens à soi, et il n'y a pas de part distribuée : chacun mange à la réserve la plus proche qui a de quoi faire un repas (`repas`, `gens.ts`).
- **Un coffre ne garde aucun vivre** : seulement des étoffes et des choses de prix (`MEUBLES.coffre`). Les vivres vont dans la huche, le buffet, le panier, le garde-manger, les casiers.
- Tes gens rangent tout seuls dans un meuble vide : un coffre que l'on vide se remplit de nouveau. Et il n'existe pas de geste « Vider ».

Le plus petit premier pas, vivres seulement :

- **Donner** : le meuble est vide. Il sort des rangements du domaine ; les autres n'y mettent et n'y prennent rien.
- **Remplir** : son propriétaire y porte lui-même, une fois par jour, de quoi manger trois jours au plus, pris aux réserves. Seulement si le domaine a plus de douze jours de vivres pour tous (`PREVOYANCE`).
- **Manger** : il se sert d'abord là, puis aux réserves comme aujourd'hui.
- **Disette** : si les réserves ne nourrissent plus tout le monde, le coffre s'ouvre à tous. Personne n'a faim à côté d'un coffre plein.
- **Reprendre** : un geste « Le vider » : il rapporte tout aux réserves et ne le remplit plus ; vide, le coffre peut changer de mains. Sans ce geste, un coffre donné se remplirait toujours et ne pourrait plus jamais être réassocié.
- **Il part** : le contenu reste au domaine, le meuble redevient commun, le jeu le dit.
- **À l'écran** : « Coffre, à Aubin », ce qu'il contient, « 2 jours de vivres », « Le vider ».
- **Anciennes parties** : rien ne change tant qu'aucun meuble n'est donné.

Bois et eau : non. Le bois va au feu et l'eau dans l'outre et la cruche ; un coffre n'y ajouterait rien.

À trancher par le créateur : un coffre donné peut-il garder des vivres, alors qu'un coffre du domaine ne le peut pas ? Proposition : oui, seulement une fois donné. Sinon, le meuble à soi devrait être une huche, un buffet ou un panier.
