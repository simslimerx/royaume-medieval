import type { RecetteFour } from './donnees/fours';
import { RECETTES_FOUR } from './donnees/fours';
import { type IdRessource, PIECES_DU_LINGOT, RESSOURCES } from '../donnees/ressources';
import { nombre } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import type { Contenu, Simulation } from './contrat';
import type { Monde } from './monde';

/**
 * Le lingot d'or (mise à jour des maisons) : mille pièces, ou huit pépites, fondues au four de fondeur (`donnees/fours.ts`, `lingot_pieces` et `lingot_pepites`).
 * L'ARGENT NE SE CRÉE PAS : on sort mille pièces de la bourse, le marchand en rend mille, ni plus ni moins, pour UN lingot à chaque passage, quoi que l'on pense du joueur (`commerce.ts`). Le charbon et
 * l'ouvrage sont perdus. Les pièces quittent la bourse À LA COMMANDE : le prix dit est le prix pris, et l'ouvrage n'attend jamais après elles. Jusqu'au bout de la cuisson elles sont écrites
 * sur l'ouvrage (`pieces`, `fours-etat.ts`) : y renoncer, l'oublier ou perdre le four les rend, et elles comptent toujours dans l'avoir.
 * Un lingot est une vraie chose : il se porte, se pose en pile ou se range dans un coffre, et ne paie rien tant qu'il n'est pas vendu.
 */
export const LINGOT = 'lingot_or' as const satisfies IdRessource;
/** Ce que donne le marchand pour `n` lingots : toujours le même prix, hors de sa bourse. */
export const prixDesLingots = (n: number): number => n * PIECES_DU_LINGOT;

const recetteDe = (id: string): RecetteFour | undefined => (Object.hasOwn(RECETTES_FOUR, id) ? RECETTES_FOUR[id as keyof typeof RECETTES_FOUR] : undefined);

/** Sort de la bourse de quoi faire `n` tours ; rend ce qui a été pris, ou ce qui l'empêche. */
export function prendrePieces(m: Pick<Monde, 'sim'>, r: RecetteFour, n: number): { pieces: number } | { raison: string } {
  const pieces = (r.pieces ?? 0) * n;
  const manque = Math.ceil(pieces - m.sim.pieces - 1e-9);
  if (pieces && manque > 0) return { raison: `Il te manque ${nombre(manque)} pièce${manque > 1 ? 's' : ''}.` };
  if (pieces) m.sim.pieces -= pieces;
  return { pieces };
}
/** Les remet dans la bourse. */
export const rendrePieces = (m: Pick<Monde, 'sim'>, x: { readonly pieces?: number } | undefined): void => { if (x?.pieces) m.sim.pieces += x.pieces; };

/** Pièces sorties de la bourse et pas encore devenues des lingots : elles sont toujours au joueur. */
export const piecesAuFour = (sim: Pick<Simulation, 'fours'>): number => [...(sim.fours?.fournees ?? []), ...(sim.fours?.file ?? [])].reduce((n, x) => n + (x.pieces ?? 0), 0);
/** La matière qui cuit et que l'on retrouverait : les pépites d'un lingot. Elle aussi est toujours au joueur. */
export const matiereAuFeu = (sim: Pick<Simulation, 'fours'>): Contenu[] => (sim.fours?.fournees ?? []).flatMap((f) => { const r = f.etape === 'cuire' ? recetteDe(f.recette) : undefined; return r?.rendue && Object.keys(r.materiaux).length ? [r.materiaux as Contenu] : []; });

/** Toutes les ressources dont ce pays peut parler : le lingot seulement quand les maisons sont allumées. */
export const ressourcesDuPays = (etat: Pick<EtatJeu, 'simulation'>): IdRessource[] => [...(Object.keys(RESSOURCES) as IdRessource[]), ...(etat.simulation?.demeures ? [LINGOT] : [])];
