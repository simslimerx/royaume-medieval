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
| Le coffre | `sourceDe`, `reservePour` (`travaux.ts`), entrepôts, chantiers, cuisine | les autres n'y rangent rien ; les réserves du domaine posées là restent à tous |
| Le feu | `foyersUtiles`, `foyersFermes` (`travaux.ts`), `lieuChaud` | qui s'y chauffe, et qui le garnit |
| Il part, il meurt | `sEnAller` (`embauche.ts`), `lignee.ts` | la zone redevient libre, et le jeu le dit |
| Phrases | `alertes.ts` | « Aubin dort par terre chez lui : pose-lui un lit », dès le soir ; un foyer par grand froid |

## Les écrans (`src/jeu/interface`)

- Construire, Zones : la case « Chez quelqu'un ». Fiche : « Son lit » devient « Chez lui », avec Peindre.
- Le pinceau de la zone, une couleur par personne, les cases qu'il refuse et pourquoi.
- Toucher une zone : son nom, « À qui ? », Repeindre. Le nom sur la carte.

## Ce qui est à trancher ou à surveiller

1. **Le coffre plein de vivres du domaine : tranché.** Ses mots : « Tu peux pas le prendre. Les meubles doivent être vides et doit avoir un chemin pour y accéder. » Lecture (à confirmer) : la zone est refusée d'avance tant qu'un meuble de rangement y contient quelque chose, et tant que son propriétaire ne peut pas l'atteindre ; rien n'est vidé d'office. Ce que cela demande :
   - un seul essai avant de valider (cases, contenus, chemin), qui dit la première raison, et entoure le meuble en cause ;
   - « un chemin pour y accéder » peut aussi se lire « jusqu'à chaque meuble » : vérifier les deux, la zone puis chaque meuble qu'elle prend, avec `horsDAtteinte` (`atteindre.ts`) et la tournure de `direFerme` ;
   - un foyer garni ou une cruche pleine ne sont pas des réserves rangées : proposition, ils ne bloquent pas. À lui montrer ;
   - un coffre vide que l'on donne sort des rangements du domaine. Or personne n'a de biens à soi dans le jeu : il resterait vide. À lui dire avant de construire.
   - **Une zone peut-elle enfermer un meuble ou un lieu commun derrière elle ?** Non : on traverse sa zone, donc elle ne barre aucun chemin. Le cas ne viendrait que d'une porte barrée, qui a déjà sa règle (`portes.ts`). Rien à refuser pour cela, mais un essai doit le tenir.
2. **Le seul feu, la seule table.** Donner la pièce du seul foyer laisserait les autres sans feu l'hiver. Le jeu doit le dire avant de valider.
3. **« Pas de pancarte, pas de nom ».** « Chambre d'Aubin » est un nom sans pancarte : à accorder avec les lieux nommés.
4. **Conservation et trajets** : ce lot change qui prend et qui range. Suites de conservation, trajets dans plusieurs pays, et vérificateur indépendant avant la mise en ligne.
