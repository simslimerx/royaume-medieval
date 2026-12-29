import type { IdMetier } from '../../donnees/metiers';
import type { Contenu } from '../contrat';

/** Le début de partie (décision du créateur) : seul, avec un petit baluchon. */
export const BALUCHON: Contenu = {
  outils: 3,
  // Vingt-cinq rations (le double d'avant, décision du créateur), qui se mangent sans feu, dans un sac qui les garde au sec.
  pain: 28,
  fromage: 4,
  legumes: 6,
  // Un sachet : de quoi semer un premier carré de légumes et un petit champ de blé.
  graines_plants: 8,
  // Presque tout pour une cabane de 2 m sur 2,50 m et son foyer : il manque du bois, surtout si l'on se fait d'abord une hutte.
  bois: 40,
  pierre: 15,
  paille: 32,
};
/**
 * Bûches de plus, pour qui arrive seulement : sa récolte, doublée, cuit plus longtemps, et les bûches manquaient au cœur de l'hiver à qui ne
 * coupe jamais de bois. Trois, mesurées sur les pays sans eau (deux laissaient encore la santé à 72 %). Elles ne sont pas dans `BALUCHON` :
 * ses 40 bûches restent ce que l'on garde pour l'hiver avant de creuser un puits de soi-même (`soif.ts`), dans toutes les parties.
 */
export const BUCHES_EN_PLUS = 3;
export const PIECES_DEPART = 30;
/** Le premier bon de terrain : le messager entre à cette heure, le lendemain du jour où la première maison est couverte, ou au plus tard après tant de jours ; dans un pays d'avant la caravane, au premier matin. Mètres carrés offerts. */
export const PREMIER_BON = { auPlusTard: 10, sansCaravane: 1, heure: 8, surface: 400 };
/** Les lettres d'après : jours au moins entre deux lettres, et mètres carrés offerts avec chacune . */
export const LETTRES_SUIVANTES = { ecart: 2, moisson: 100, maison: 100 };
/** Le messager vient du bord du pays connu, à cette distance (m) au plus ; s'il n'a pas pu joindre le joueur après tant d'heures, il laisse la lettre. `remise` : minutes de jeu du face-à-face, le temps du geste (2 s à ×1). */
export const MESSAGER = { nom: 'Le messager', distance: 180, patience: 30, remise: 6 };
/** Le personnage du joueur porte toujours cet identifiant ; le modèle le connaît comme propriétaire des maisons. */
export const ID_JOUEUR = 'joueur';
export const NOM_JOUEUR = 'Toi';
export const HABILETES_DEPART: Readonly<Partial<Record<IdMetier, number>>> = { paysan: 1, bucheron: 0.8, carrier: 0.7, jardinier: 1 };
