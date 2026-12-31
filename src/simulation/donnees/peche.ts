import type { Saison } from '../../carte/contrat';
import type { Contenu } from '../contrat';

/**
 * Réglages de la pêche à la ligne et des collets. Aucune logique ici. Repère : une ration nourrit une personne un jour ; un panier de poisson
 * cuit en vaut 1,5, un quartier de viande 2,2. Les deux fonds bornent tout : quoi qu'on fasse, on ne tire pas plus d'un tiers de ration par jour.
 */
export const PECHE = {
  /** Une ligne : une branche et un brin d'osier, ou du fil. Heures pour la faire, puis d'usage avant qu'elle casse. */
  recettes: [{ bois: 1, osier: 1 }, { bois: 1, tissu: 0.25 }] as readonly Contenu[],
  facon: 0.5,
  duree: 40,
  /** Heures d'une partie de pêche ; on tire au sort une prise par heure. */
  heures: 2,
  chance: 0.5,
  /** Un pêcheur de métier prend un tiers de mieux, comme le chasseur. Le poisson du pays, lui, ne se multiplie pas. */
  metier: 4 / 3,
  /** Paniers par poisson, du plus petit au plus gros. */
  prise: [0.15, 0.25] as const,
  /** On touche la berge, ou l'eau à tant de mètres d'elle. */
  berge: 4,
  /** Au-delà de ce gel, l'eau est prise. */
  gel: 0.3,
  /** Part de la chance selon l'heure ; `autour` : heures avant et après le lever et le coucher. */
  moment: { aube: 1.8, midi: 0.7, nuit: 0.8, autre: 1.1 },
  autour: 1.5,
  /** Poissons qui mordent, dans tout le pays : au plus, et combien il en revient par jour. */
  fonds: { plein: 2, parJour: 0.45 },
  /** Où l'on vient d'en prendre un (rayon, m), la chance baisse d'autant pendant tant de jours. */
  coin: { rayon: 12, jours: 3, part: 0.6 },
};
export const COLLETS = {
  /** Un fagot d'osier en fait deux. */
  recettes: [{ osier: 1 }, { tissu: 0.25 }] as readonly Contenu[],
  lot: 2,
  facon: 0.4,
  /** Heures pour le tendre, le relever. */
  poser: 0.3,
  relever: 0.2,
  /** Collets tendus en même temps, au plus, et mètres entre deux. */
  max: 6,
  ecart: 3,
  /** Prises qu'il fait avant de casser. */
  duree: 4,
  /** La bête se prend au petit matin, au plus tôt tant d'heures après la pose. */
  heure: 5,
  attente: 12,
  chance: 0.5,
  /** Chance, chaque matin, qu'il se détende à vide. */
  vide: 0.1,
  /** Chaque autre collet à moins de `rayon` m ôte cette part de la chance : au cinquième, plus rien. */
  foule: { rayon: 25, part: 0.25 },
  coin: { rayon: 25, jours: 6, part: 0.5 },
  /** Des lapins vivent tout près (m). */
  voisins: { rayon: 40, part: 1.4 },
  saisons: { printemps: 1, ete: 1, automne: 1, hiver: 0.6 } satisfies Record<Saison, number>,
  fonds: { plein: 1, parJour: 0.22 },
  /** Ce que donne un lapin. */
  donne: { viande: 0.25, peaux: 0.25 } as Contenu,
  /** Jours avant qu'un renard ne vole une prise oubliée. */
  renard: 3,
  /** Lisière : le bois et le pré à moins de tant de mètres l'un de l'autre. */
  lisiere: 4,
  /** Le groupe de lapins du décor en compte un de moins pendant tant de jours. */
  decor: 10,
};
/** Part perdue chaque jour, où que ce soit ; par grand froid, un quart seulement. */
export const FRAIS = { perte: { poisson: 0.2, viande: 0.1 }, gel: 0.25, miettes: 0.02 } as const;
/** Jusqu'où l'on conseille d'aller pêcher, depuis chez soi (m), et finesse de la recherche. */
export const CONSEIL_PECHE = { rayon: 120, pas: 2 };
