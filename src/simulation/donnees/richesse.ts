import { IDS_BIJOUX, IDS_MONTURES } from '../../donnees/recettes';
import type { IdRessource } from '../../donnees/ressources';

/** L'avoir, les trente niveaux et les six rangs (`docs/CONCEPTION-RICHESSE.md`). Aucune logique ici. */

export interface FicheNiveau {
  /** 1 à 30. */
  readonly niveau: number;
  readonly nom: string;
  /** Avoir total à atteindre, en pièces. */
  readonly seuil: number;
}
const LISTE: readonly (readonly [nom: string, seuil: number])[] = [
  ['Quêteux', 7_500], ['Vagabond', 7_900], ['Glaneur', 8_300], ['Journalier', 9_100], ['Manouvrier', 9_900],
  ['Métayer', 13_500], ['Paysan', 17_700], ['Fermier', 23_100], ['Laboureur', 29_500], ['Franc-tenancier', 37_500],
  ['Compagnon', 47_500], ['Artisan', 59_500], ['Maître artisan', 75_500], ['Juré', 95_500], ['Doyen de guilde', 119_500],
  ['Boutiquier', 157_500], ['Marchand', 201_500], ['Négociant', 253_500], ['Échevin', 313_500], ['Patricien', 383_500],
  ['Écuyer', 463_500], ['Chevalier', 555_500], ['Châtelain', 659_500], ['Baron', 779_500], ['Vicomte', 915_500],
  ['Comte', 2_135_500], ['Marquis', 2_495_500], ['Duc', 2_907_500], ['Grand-duc', 3_407_500], ['Prince', 4_007_500],
];
export const NIVEAUX_RICHESSE: readonly FicheNiveau[] = LISTE.map(([nom, seuil], i) => ({ niveau: i + 1, nom, seuil }));
export const PAR_RANG = 5;

export interface FicheRang {
  readonly rang: number;
  readonly nom: string;
  /** La lettre qui le propose. Elle ne promet rien qui n'existe pas encore : ni familles, ni impôts, ni château. */
  readonly lettre: readonly string[];
}
export const RANGS: readonly FicheRang[] = [
  { rang: 1, nom: 'Gens de peu', lettre: [] },
  { rang: 2, nom: 'Paysans libres', lettre: ['À toi qui vis de ta terre, salut.', 'Tu es arrivé avec une charrette, et te voilà maître d’un vrai bien. Si tu le veux, je te compte désormais parmi les paysans libres.'] },
  { rang: 3, nom: 'Gens de métier', lettre: ['À toi dont on vante l’ouvrage, salut.', 'Ce que tu as bâti vaut celui des maîtres. Si tu le veux, je te compte désormais parmi les gens de métier.'] },
  { rang: 4, nom: 'Bourgeoisie', lettre: ['À toi dont le nom se dit jusqu’à la ville, salut.', 'Peu de gens possèdent autant que toi. Si tu le veux, je te compte désormais parmi les bourgeois.'] },
  { rang: 5, nom: 'Petite noblesse', lettre: ['À toi qui tiens si bien tes terres, salut.', 'Ton bien égale celui de mes chevaliers. Si tu le veux, je reçois ton hommage : te voilà écuyer.'] },
  { rang: 6, nom: 'Haute noblesse', lettre: ['À toi, dont la maison est l’honneur du pays, salut.', 'La couronne a lu mes lettres, et les approuve. Si tu le veux, te voilà comte.'] },
];

/** Ce que l'on montre, et ce que l'on permet, au-dessus de son niveau (décision du créateur : tout ce qui se voit peut se poser, si l'on a de quoi le payer). */
export const AVANCE = { visible: 3, permis: 3 } as const;

/**
 * Un seigneur sait lire, et veut des livres chez toi avant de proposer ces rangs. Il en manque : sa lettre vient quand même, `attente` jours plus tard. Un rang déjà tenu, une lettre
 * déjà partie ou un rang déjà refusé une fois ne demandent rien.
 */
export const LIVRES_DU_RANG: { readonly rangs: Readonly<Partial<Record<number, number>>>; readonly attente: number } = { rangs: { 5: 6, 6: 12 }, attente: 24 };

export const RYTHME_RICHESSE = {
  /** Jours sous le seuil avant de perdre un niveau : une saison, la même toute l'année. */
  chute: 12,
  /** Jours entre deux niveaux que l'on rattrape, après avoir refusé un rang puis l'avoir accepté. */
  rattrapage: 12,
  /** Jours avant que le seigneur repropose un rang refusé : un an. */
  refus: 48,
  /** Jours pendant lesquels on rappelle un niveau gagné ou perdu. */
  annonce: 2,
  /** Jours pendant lesquels on rappelle une fête à donner. Ensuite, elle attend dans la page Royaume. */
  fete: 4,
} as const;
export const FETE = {
  /** Rations par personne. */
  rations: 1,
  /** Ce que l'entrain y gagne (0..1). */
  entrain: 0.3,
} as const;

/** Pour combien chaque chose compte. */
export const COMPTE = {
  /** Mètres carrés du départ, au forfait : le même dans tous les pays. */
  depart: 1600,
  forfait: 3.9,
  /** Années pour qu'une terre reçue compte tout entière. */
  recue: 4,
  materiaux: 0.75,
  vivres: 0.5,
  /** Un toit ou une clôture à bout vaut encore cette part de son prix ; une bête épuisée, celle-ci. */
  toitUse: 0.5,
  clotureUsee: 0.5,
  beteUsee: 0.25,
  /** Matériaux et vivres ensemble : au plus cette part de l'avoir, terres du départ et terres reçues non comprises. */
  reserves: 0.2,
} as const;
/** Barres, or, argent et pierres fines, puis minerais et pierres bruts : rien ne s'y gâte, ils comptent tout entiers, où qu'ils soient (décision du créateur). Tout ce qui n'est nommé ni ici ni plus bas est un matériau. */
export const DURABLES: ReadonlySet<IdRessource> = new Set<IdRessource>(['lingot_or', 'fer', 'cuivre', 'etain', 'plomb', 'bronze', 'acier', 'argent', 'or', 'lapis_lazuli', 'emeraude', 'diamant', ...IDS_BIJOUX, ...IDS_MONTURES, 'mithril', 'runite',
  'minerai_fer', 'minerai_cuivre', 'minerai_etain', 'minerai_plomb', 'minerai_argent', 'minerai_or', 'lapis_brut', 'emeraude_brute', 'diamant_brut', 'minerai_mithril', 'minerai_runite']);
/** Les vivres qui se gardent. */
export const SE_GARDENT: ReadonlySet<IdRessource> = new Set<IdRessource>(['ble', 'riz', 'farine', 'fromage', 'miel', 'biere', 'vin', 'vin_bouteille', 'poisson_fume']);
/** Le frais, et ce qui sera bientôt mangé, semé ou brûlé : rien. La viande ou le poisson au sel comptent comme des vivres qui se gardent (`SALE`). */
export const SANS_VALEUR: ReadonlySet<IdRessource> = new Set<IdRessource>(['pain', 'lait', 'legumes', 'legumes_serre', 'fruits', 'viande', 'poisson', 'paille', 'fourrage', 'graines_plants', 'oeufs', 'raisin']);
