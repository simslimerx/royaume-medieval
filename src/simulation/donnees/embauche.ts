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
/** Listes gardées de ceux qui sont partis, au plus. */
export const LISTES_LAISSEES = 5;
/** Zone peinte pour un travail : cases au plus (m²). */
export const ZONE_PEINTE = { max: 6000 };
/** Avis au plus sur un panneau. */
export const AVIS_MAX = 12;
/** Ce que l'on peut confier à quelqu'un, par ordre permanent ou par avis, dans l'ordre où le proposer. */
export const TRAVAUX_A_CONFIER: readonly GenreTravail[] = ['abattre', 'replanter', 'enlever_rocher', 'becher', 'semer', 'apporter_graines', 'desherber', 'recolter', 'cueillir', 'batir', 'apporter_materiaux', 'ranger', 'approvisionner', 'garnir_feu', 'glaner', 'debroussailler', 'arracher_souche', 'scier', 'conserver', 'ouvrager', 'fondre', 'trier', 'cuisiner', 'forger_outil',
  'arroser', 'pailler', 'fumer_champ', 'soigner', 'tondre', 'faucher_foin', 'botteler', 'recolter_ruche', 'tailler_vigne', 'vendanger', 'puiser', 'reparer', 'entretenir_maison', 'entretenir_outil', 'poser',
  'pecher', 'poser_collet', 'relever_collet', 'chasser',
  'creuser', 'extraire', 'prospecter', 'tailler', 'creuser_terre', 'remblayer'];
/** Chaque jour, ces travaux sont l'affaire de quelqu'un du métier (décision du créateur). Un seul suffit parmi ceux-là. Sur un ordre, à un endroit montré, chacun peut encore s'y essayer. */
export const METIER_VOULU: Readonly<Partial<Record<GenreTravail, readonly IdMetier[]>>> = {
  chasser: ['chasseur'], poser_collet: ['chasseur'], relever_collet: ['chasseur'], forger_outil: ['forgeron'], tailler: ['tailleur_pierre'], trier: ['orfevre'],
};
/** Chaque jour, ces travaux se font dans une zone peinte, jamais « partout » (décision du créateur, pour la pêche). */
export const ZONE_VOULUE: ReadonlySet<GenreTravail> = new Set(['pecher']);
/** Ceux-là se font dehors, quelque part : l'écran fait peindre où avant de les ajouter ; « partout » n'est plus un choix (décision du créateur). */
export const SE_PEINT: ReadonlySet<GenreTravail> = new Set(['abattre', 'replanter', 'enlever_rocher', 'arracher_souche', 'debroussailler', 'glaner', 'pecher', 'poser_collet']);
/** Les travaux rangés par catégorie, pour l'écran (demande du créateur). Ce qui n'est nulle part va dans la dernière. */
export const CATEGORIES_TRAVAUX: readonly { id: string; nom: string; travaux: readonly GenreTravail[] }[] = [
  { id: 'bois', nom: 'Bois et forêt', travaux: ['abattre', 'replanter', 'scier', 'glaner', 'debroussailler', 'arracher_souche'] },
  { id: 'champs', nom: 'Champs et récoltes', travaux: ['becher', 'semer', 'apporter_graines', 'desherber', 'recolter', 'cueillir', 'arroser', 'pailler', 'fumer_champ', 'tailler_vigne', 'vendanger'] },
  { id: 'manger', nom: 'Manger et boire', travaux: ['cuisiner', 'conserver', 'pecher', 'poser_collet', 'relever_collet', 'chasser', 'puiser'] },
  { id: 'betes', nom: 'Bêtes', travaux: ['soigner', 'tondre', 'faucher_foin', 'botteler', 'recolter_ruche'] },
  { id: 'ateliers', nom: 'Ateliers et outils', travaux: ['ouvrager', 'fondre', 'trier', 'forger_outil', 'entretenir_outil'] },
  { id: 'batir', nom: 'Bâtir et réparer', travaux: ['batir', 'apporter_materiaux', 'poser', 'reparer', 'entretenir_maison', 'creuser_terre', 'remblayer'] },
  { id: 'pierre', nom: 'Pierre et mine', travaux: ['enlever_rocher', 'tailler', 'creuser', 'extraire', 'prospecter'] },
  { id: 'maison', nom: 'Ranger et chauffer', travaux: ['ranger', 'garnir_feu', 'approvisionner'] },
];
/** Des bouquets tout prêts, pour l'écran. */
export const BOUQUETS: readonly { id: string; nom: string; travaux: readonly GenreTravail[] }[] = [
  { id: 'bois', nom: 'Couper du bois', travaux: ['abattre', 'ranger'] },
  { id: 'champs', nom: 'Tenir les champs', travaux: ['recolter', 'semer', 'apporter_graines', 'becher', 'desherber', 'ranger'] },
  { id: 'planches', nom: 'Scier des planches', travaux: ['scier'] },
  { id: 'ateliers', nom: 'Travailler aux ateliers', travaux: ['ouvrager', 'fondre', 'trier', 'conserver'] },
  { id: 'cuisine', nom: 'Cuisiner', travaux: ['cuisiner'] },
  { id: 'chantiers', nom: 'Bâtir', travaux: ['batir', 'apporter_materiaux', 'poser'] },
  { id: 'pierre', nom: 'Casser des rochers', travaux: ['enlever_rocher', 'ranger'] },
  { id: 'feux', nom: 'Garnir le feu et ranger', travaux: ['garnir_feu', 'ranger'] },
  { id: 'soins', nom: 'Soigner les champs', travaux: ['arroser', 'pailler', 'fumer_champ'] },
  { id: 'betes', nom: 'S’occuper des bêtes', travaux: ['soigner', 'tondre'] },
  { id: 'foin', nom: 'Faire le foin', travaux: ['faucher_foin', 'botteler'] },
  { id: 'vigne', nom: 'Tenir la vigne', travaux: ['tailler_vigne', 'vendanger'] },
  { id: 'collets', nom: 'Piéger les lapins', travaux: ['poser_collet', 'relever_collet'] },
  { id: 'mine', nom: 'Travailler à la mine', travaux: ['creuser', 'extraire', 'prospecter', 'tailler'] },
  { id: 'terre', nom: 'Creuser et remblayer', travaux: ['creuser_terre', 'remblayer'] },
  { id: 'entretien', nom: 'Réparer', travaux: ['reparer', 'entretenir_outil'] },
];
