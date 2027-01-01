import type { IdMetier } from '../../donnees/metiers';
import type { GenreTravail } from '../contrat';

/** Les ouvriers : qui se présente, à quelles conditions, et ce qui les fait partir. Aucune logique ici. */

/**
 * Des journaliers de passage, tant que les familles ne sont pas là (étape 4). Il en vient un quand on peut le loger et le nourrir : tant de
 * jours de vivres pour toutes les bouches, lui compris ; passé le jour `tard` de l'année, il en faut jusqu'aux premières récoltes du printemps (`soudure` jours après l'hiver) :
 * personne ne vient se faire engager pour mourir de faim en janvier. `ecart` : jours au moins entre deux ; `ecartAvis` : avec un avis au babillard ; `refus` : jours de plus chaque fois qu'on en laisse repartir un, jusqu'à trois fois.
 */
export const ACCUEIL = { jour: 3, vivres: 4, tard: 20, soudure: 14, ecart: 4, ecartAvis: 2, refus: 4, heures: [7, 14] as const, attente: 40, rayon: 5 };
/** Les métiers des journaliers de toujours, à tour de rôle. */
export const METIERS_JOURNALIERS: readonly IdMetier[] = ['paysan', 'bucheron', 'paysan', 'charpentier', 'carrier', 'paysan', 'macon'];
/** Ceux qui ne se présentaient jamais d'eux-mêmes. */
export const METIERS_A_LEUR_TOUR: readonly IdMetier[] = ['menuisier', 'vannier', 'ebeniste', 'brodeur', 'doreur'];
/** Ce que l'on peut choisir pour eux. À la suite des premiers : ceux d'un pays neuf restent ceux dont on a besoin. */
export const TOURS = {
  /** À leur tour, même sans ouvrage ; chacun revient moins souvent, le paysan compris. */
  garder: [...METIERS_JOURNALIERS, ...METIERS_A_LEUR_TOUR],
  /** Seulement quand un chantier les attend, comme le tonnelier (`metiersUtiles`). */
  ouvrage: METIERS_JOURNALIERS,
  /** À leur tour, et le paysan revient aussi souvent qu'avant : un passage sur deux ou trois ; les autres attendent davantage. */
  paysan: [...METIERS_JOURNALIERS, 'menuisier', 'paysan', 'vannier', 'ebeniste', 'paysan', 'brodeur', 'doreur', 'paysan'],
} as const satisfies Readonly<Record<string, readonly IdMetier[]>>;
/** LE RÉGLAGE, un seul mot à changer : `garder`, `ouvrage` (choix du créateur, 1er janvier) ou `paysan`. */
export const TOUR: { voie: keyof typeof TOURS } = { voie: 'ouvrage' };
/** Habileté d'un journalier dans son métier, et à la terre. */
export const HABILETE_JOURNALIER = { metier: 1.05, terre: 0.85 };
export const NOMS_JOURNALIERS = ['Aubin', 'Perrin', 'Colas', 'Thibaut', 'Guillot', 'Renaud', 'Martin', 'Josse', 'Lubin', 'Raoul', 'Simon', 'Hugues', 'Evrard', 'Denis', 'Gautier', 'Mahieu', 'Robin', 'Ancel', 'Bertin', 'Lambert'] as const;
/** Pour les métiers que le jeu nomme au féminin. */
export const NOMS_JOURNALIERES = ['Alix', 'Perrine', 'Margot', 'Colette', 'Jeanne', 'Guillemette'] as const;

/**
 * Le contrat. Au début on n'a rien à vendre : nourri et logé suffit (0 pièce). Un salaire en pièces se paie chaque jour à l'aube et le met de bonne humeur.
 * `retard` : jours sans paie avant qu'il s'en plaigne ; `sansToit` : nuits dehors ; `depart` : jours entre sa plainte et son départ ;
 * `ouvrage` : ce qu'il reste de son ardeur quand il se plaint.
 */
export const CONTRAT = { salaireMax: 50, retard: 1, sansToit: 2, faim: 0.85, froid: 0.97, sante: 0.4, depart: 3, ouvrage: 0.5, moralPaye: 0.04 };
export const PLAINTES = {
  impaye: { ouvrier: 'n’est pas payé', remede: 'paie-le', depart: 'il n’était pas payé', elle: { ouvrier: 'n’est pas payée', remede: 'paie-la', depart: 'elle n’était pas payée' } },
  faim: { ouvrier: 'a faim', remede: 'il lui faut à manger', depart: 'il avait faim', elle: { depart: 'elle avait faim' } },
  froid: { ouvrier: 'a trop froid', remede: 'il lui faut un feu', depart: 'il avait froid', elle: { depart: 'elle avait froid' } },
  sans_toit: { ouvrier: 'dort dehors', remede: 'il lui faut un lit sous un toit, ou une hutte', depart: 'il dormait dehors', elle: { depart: 'elle dormait dehors' } },
  epuise: { ouvrier: 'est à bout de forces', remede: 'laisse-le manger et se reposer', depart: 'il était à bout de forces', elle: { remede: 'laisse-la manger et se reposer', depart: 'elle était à bout de forces' } },
} as const;

/** Heures pour clouer ou retirer une feuille, et pour lire un avis. */
export const FEUILLE = { clouer: 0.1, lire: 0.1 };
/** Rond d'un ordre permanent, tracé au doigt (m). */
export const ZONE = { min: 5, max: 60 };
/** Avis au plus sur un panneau. */
export const AVIS_MAX = 12;
/** Ce que l'on peut confier à quelqu'un, par ordre permanent ou par avis, dans l'ordre où le proposer. */
export const TRAVAUX_A_CONFIER: readonly GenreTravail[] = ['abattre', 'enlever_rocher', 'becher', 'semer', 'apporter_graines', 'desherber', 'recolter', 'cueillir', 'batir', 'apporter_materiaux', 'ranger', 'garnir_feu', 'glaner', 'debroussailler', 'arracher_souche'];
/** À y ajouter quand on creuse la montagne (`activerMontagne`). */
export const TRAVAUX_ROCHE: readonly GenreTravail[] = ['creuser', 'prospecter', 'tailler'];
/** À y ajouter quand on creuse la terre (`activerTerrassement`). */
export const TRAVAUX_TERRE: readonly GenreTravail[] = ['creuser_terre', 'remblayer'];
/** Des bouquets tout prêts, pour l'écran. */
export const BOUQUETS: readonly { id: string; nom: string; travaux: readonly GenreTravail[] }[] = [
  { id: 'bois', nom: 'Couper du bois', travaux: ['abattre', 'ranger'] },
  { id: 'champs', nom: 'Tenir les champs', travaux: ['recolter', 'semer', 'apporter_graines', 'becher', 'desherber', 'ranger'] },
  { id: 'chantiers', nom: 'Bâtir', travaux: ['batir', 'apporter_materiaux', 'poser'] },
  { id: 'pierre', nom: 'Casser des rochers', travaux: ['enlever_rocher', 'ranger'] },
  { id: 'feux', nom: 'Garnir le feu et ranger', travaux: ['garnir_feu', 'ranger'] },
];
