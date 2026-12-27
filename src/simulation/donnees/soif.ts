import type { Saison } from '../../carte/contrat';
import type { Contenu } from '../contrat';

/**
 * L'eau à boire. Aucune logique ici. Sa gêne et son signe : `GENE.soif`, `SIGNES.soif` (`donnees/besoins.ts`). Une gorgée, c'est ce qu'une
 * personne boit en un jour. Allumée par `activerSoif`.
 */
export const SOIF = {
  /** Sans boire, au calme et par temps doux, la soif est au plus haut en tant d'heures. */
  heures: 60,
  /** Plus vite à l'ouvrage, moins vite en dormant, et selon la saison. */
  ouvrage: 1.2,
  sommeil: 0.6,
  saison: { printemps: 1, ete: 1.2, automne: 1, hiver: 0.9 } satisfies Record<Saison, number>,
  /** Une journée d'ouvrage donne à peu près 0,4 de soif, 0,5 en été : le repas du jour suffit donc à qui a de l'eau chez lui, sans un pas de plus.
   * On boit à table, si l'eau est à côté ; en passant tout près d'une eau, sans s'arrêter ; on quitte son ouvrage pour boire, même sous un ordre. */
  repas: 0.3,
  passage: 0.25,
  boire: 0.6,
  /** Pendant un long retour, il n'attend pas : la prochaine eau peut être loin. */
  retour: 0.35,
  /** À ce point, on va aussi chercher l'eau très loin, et même la nuit. */
  loin: 0.7,
  /** Jours pour que la santé tombe de 1 à 0, une fois la soif à bout (`SANTE.bout`). La faim : 5. */
  jours: 12,
  /** Un pays déjà commencé : jours tranquilles, pendant lesquels la soif ne dépasse pas ce plafond. */
  repit: 10,
  /** Il creuse son puits dans les derniers jours de ce délai : le bâtir prend deux jours, et la soif n'attend pas. */
  avance: 3,
  plafond: 0.55,
  /** Durée pour boire (heures) : à l'eau ou à la cruche, et à son outre. */
  duree: 0.1,
  gourde: 0.05,
};
export const POINTS_DEAU = {
  /** On va boire jusque-là (m) sans hésiter ; jusque-là quand la soif presse. */
  portee: 80,
  secours: 200,
  /** « À côté », pour boire à table ; « tout près », en passant ; et assez près pour y aller la nuit. */
  table: 10,
  passage: 3,
  nuit: 15,
  /** L'eau sans fin vaut ce détour (m) plutôt que d'entamer une réserve. */
  detour: 8,
  /** Au-delà de cette distance de chez soi, une cruche s'impose. */
  cruche: 40,
};
/**
 * Gorgées que tient une cruche, une outre, et le tonnelet de la caravane ; et ce que ce tonnelet a au départ dans un pays sans eau à portée.
 * Vingt jours : le temps qu'un maladroit couvre sa maison sans une seule corvée d'eau. À douze, deux pays sur vingt avaient leur toit une semaine plus tard.
 */
export const GORGEES = { cruche: 8, outre: 4, caravane: 20, caravaneSansEau: 30 };
/**
 * On va remplir une cruche ou le tonnelet dès qu'il n'y reste que cette part : assez tôt pour choisir un moment creux, sans quoi le trajet
 * prend sur la moisson. Une réserve à court : jours d'eau sous lesquels on prévient ;
 * ceux sous lesquels le puits commandé passe avant le reste (mesuré : à 14, il retarde parfois le toit d'une semaine) ; et ceux sous lesquels on cherche de soi-même les pierres qui lui manquent.
 */
export const RESERVE = { remplir: 0.5, prevenir: 5, presser: 9, chercher: 20 };
/** Meubles qui gardent l'eau à boire. */
export const CRUCHES: readonly string[] = ['cruche_bols'];
/** L'outre : une peau ou une pièce de cuir, et des heures d'ouvrage. La cruche et le puits de fortune ont leur recette dans `src/donnees/recettes.ts`. */
export const OUTRE = { recettes: [{ peaux: 1 }, { cuir: 1 }] as readonly Contenu[], heures: 3 };
/** Entrain d'un verre de bière ou de vin bu au tonneau, faute d'eau : comme aux pichets. */
export const VERRE = { entrain: 0.02 };
/** Où l'on essaie de creuser le puits de fortune, autour de chez soi (m) : ni contre la maison, ni au bout du terrain. `mur` : à cette distance au moins d'un mur ou d'un chantier. `pierres` : ce qu'on en cherche au plus d'un coup. */
export const PUITS = { type: 'puits_fortune', pres: 3, loin: 18, mur: 1.8, pierres: 30 };
/**
 * De quoi creuser ce puits dès le premier jour (décision du créateur), au départ d'un pays neuf, en plus du baluchon : ce que demande la recette
 * `puits_fortune`, un essai le vérifie. La corde et le seau ne sont pas des ressources : ils se montrent dans le chargement, et servent au dessin.
 */
export const EQUIPEMENT_PUITS = { materiaux: { pierre: 20, bois: 6 } as Contenu, objets: [{ id: 'corde_puits', nom: 'Corde' }, { id: 'seau_puits', nom: 'Seau' }] as const };
