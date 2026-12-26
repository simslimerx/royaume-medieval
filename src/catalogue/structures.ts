import { MURS } from '../donnees/materiaux';
import { PART_POTEAUX, nombre } from '../economie';
import { type Catalogue, type EntreeCatalogue, ajouterAuGroupe } from './index';

/**
 * Ce que l'outil Mur fait d'autre qu'un mur plein : muret, rangée de poteaux, passage sans porte. Ce ne sont pas des matériaux
 * et ils n'ont pas de fiche dans les données ; la page les range à côté des murs. Le jeu les propose dans ses propres outils.
 */
export type Structure = 'muret' | 'poteaux' | 'passage';
/** Matériaux dont la fiche des poteaux donne la recette. */
export const POTEAUX = ['bois', 'pierre'] as const;
/** Matériaux montrés pour le muret. */
export const MURETS = ['bois', 'pierre', 'brique'] as const;

const TEXTES: Readonly<Record<Structure, string>> = {
  muret: 'Un mur bas qui clôt un jardin ou une cour, sans créer de pièce ni de toit. Un portillon le ferme.',
  poteaux: `Des poteaux au lieu d’un mur : on entre de partout. Un toit posé dessus fait une halle, une galerie ou un porche. Une rangée coûte ${PART_POTEAUX === 0.25 ? 'le quart' : `${nombre(PART_POTEAUX * 100)} %`} d’un mur plein.`,
  passage: 'Une ouverture libre dans un mur, sans battant : entre deux pièces, ou vers le dehors. On y passe toujours.',
};
const entree = (id: Structure, nom: string, modeles: string[]): EntreeCatalogue => ({ cle: `structure-${id}`, ancre: `structure-${id}`, id, source: 'structure', nom, modeles, eclaireLaNuit: false, contreMur: false });

const STRUCTURES = [
  entree('muret', 'Muret', MURETS.map((id) => MURS[id]!.nom.replace(/^Murs /, 'Muret '))),
  entree('poteaux', 'Rangée de poteaux et halle', ['Halle, toit ouvert', 'Halle sous son toit']),
  entree('passage', 'Passage sans porte', ['Vers le dehors', 'Entre deux pièces']),
];
export const texteStructure = (e: EntreeCatalogue): string | undefined => (e.source === 'structure' ? TEXTES[e.id as Structure] : undefined);
export const ajouterStructures = (c: Catalogue): Catalogue => ajouterAuGroupe(c, 'murs', { premier: 'Murs pleins', titre: 'Muret, poteaux et passage', entrees: STRUCTURES });
