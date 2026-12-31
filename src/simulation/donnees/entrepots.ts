import type { IdRessource } from '../../donnees/ressources';
import type { GenreTravail } from '../contrat';

/** Les entrepôts et les transporteurs : tous les chiffres. Aucune logique ici. */

/** Un entrepôt : un bâtiment entier, halle comprise, ou un meuble de rangement seul dehors, où le joueur a dit combien garder. */
/** Bûches des réserves communes que ce qui se fabrique n'entame jamais (décision du créateur). Le feu, les chantiers et l'outil de secours, eux, peuvent les prendre. */
export const BUCHES_GARDEES = 10;

export const ENTREPOTS = {
  /** On va chercher jusqu'à tant de mètres du rangement, à vol d'oiseau. */
  loin: 250,
  /** On prend par terre avant de prendre dans une réserve, et là avant de prendre l'excédent d'un autre entrepôt ; mais pas s'il faut marcher tant de mètres de plus. */
  detour: 100,
  /** On y retourne dès qu'il manque une charge d'homme, ou cette part de la quantité voulue si c'est moins. */
  part: 0.25,
  /** Une quantité qui manque depuis tant de jours se signale, si le joueur y peut quelque chose. */
  signaler: 1,
  /** En dessous, le compte est bon : on ne fait pas un voyage pour des miettes. */
  miettes: 1,
  /** Crans des boutons moins et plus. Entre deux, le nombre s'écrit. */
  crans: [0, 5, 10, 20, 40, 60, 80, 100, 150, 200, 300, 400, 600, 800, 1000, 1500, 2000] as readonly number[],
};

/** Ramasser ce qui traîne. */
export const RAMASSAGE = {
  /** Tout ce qui est par terre à tant de mètres de ce qu'il charge se ramasse du même voyage, s'il lui reste de la place. */
  surPlace: 9,
  /** En chemin vers la réserve, il s'arrête à un tas si le détour ne passe ni tant de mètres, ni cette part du trajet. */
  detour: 20,
  partDetour: 0.25,
  /** Arrêts en chemin par voyage : il finit donc toujours par arriver. */
  arrets: 3,
  /** Sortes différentes dans les bras. Au bât et en charrette : `ATTELAGE.sortes`. */
  sortes: 3,
  /** On ne s'arrête pas pour moins que cela (charge). */
  arret: 0.25,
  /** Un chantier, une fournée, un champ ou un feu retient ce qu'il attend dans les tas à tant de mètres. */
  retenue: 40,
  /** Un chantier en pause ou en priorité basse ne retient plus rien après tant de jours sans avancer. */
  pause: 1,
  /** Quelqu'un ramasse encore à tant de mètres du tas : on attend une charge pleine, ou la fin de sa récolte. */
  recolte: 6,
};
/** Les ouvrages qui posent leur récolte à terre au fil du travail. */
export const RECOLTES: readonly GenreTravail[] = ['glaner', 'cueillir', 'recolter', 'vendanger', 'botteler', 'tondre', 'recolter_ruche'];
/** Après les vivres, avant le reste : ce que la pluie abîme aussi. */
export const MATIERES_FRAGILES: readonly IdRessource[] = ['paille', 'fourrage', 'graines_plants', 'tissu', 'laine', 'fil', 'vetements', 'habits_paysan', 'habits_chauds', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour', 'manteaux', 'capuchons', 'chapeaux', 'chaperons'];
