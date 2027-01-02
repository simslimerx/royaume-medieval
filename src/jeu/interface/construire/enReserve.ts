import type { EtatJeu } from '../../contrat';
import type { MeubleRange } from '../../../simulation';
import type { EnSerie } from '../outils/types';
import { aPlacer } from '../lectures';
import { entreeMeuble } from '../meubler/rubriques';
import { offre } from '../tiroirs/offre';

/**
 * Les meubles déjà faits qui attendent sous un toit : tissés, taillés, pris à la chasse, achetés ou rangés. On les place depuis Construire, sans rien payer. Sans DOM.
 * Choix du créateur (`docs/DECISIONS-ATELIER.md`) : une pastille sur la case du meuble, et une seule ligne dans la page Réserves.
 */
export interface EnReserve {
  /** Celui que l'on prend, le dernier rentré ; les autres sont pareils. */
  id: string;
  type: string;
  nom: string;
  modele: number;
  combien: number;
  range: MeubleRange;
}
export const RIEN_A_PAYER = 'Rien à payer';

let lus: { ranges: unknown; faits: unknown; meubles: unknown; portees: string; l: EnReserve[] } | null = null;
/** Un par sorte de meuble, de dessin et de finition. Un meuble que l'on porte déjà à sa place n'y est plus. */
export function enReserve(etat: EtatJeu): EnReserve[] {
  const { ranges, faits } = etat.simulation ?? {};
  if (!ranges) return [];
  const portees = etat.simulation!.personnes.map((p) => p.lumiere ?? '').join('/');
  if (lus && lus.portees === portees && lus.ranges === ranges && lus.faits === faits && lus.meubles === etat.meubles) return lus.l;
  const l = new Map<string, EnReserve>();
  for (const r of aPlacer(etat)) {
    const nom = entreeMeuble(r.type)?.nom;
    if (nom === undefined) continue;
    const cle = [r.type, r.modele, r.finition, r.teinte, r.l, r.h, ...(r.richesse ? [r.richesse] : [])].join('/');
    const la = l.get(cle);
    // Le dernier rentré d'abord : enlever son lit puis en reposer un remet le sien.
    if (la) [la.combien, la.id, la.range] = [la.combien + 1, r.id, r];
    else l.set(cle, { id: r.id, type: r.type, nom, modele: r.modele, combien: 1, range: r });
  }
  lus = { ranges, faits, meubles: etat.meubles, portees, l: [...l.values()] };
  return lus.l;
}
/** Ceux de ces sortes-là. */
export const gardesDe = (etat: EtatJeu, types: readonly string[]): EnReserve[] => enReserve(etat).filter((x) => types.includes(x.type));
export const compterGardes = (l: readonly EnReserve[]): number => l.reduce((n, x) => n + x.combien, 0);
/** En main, prêt à être placé. */
export const enMainDepuisLaReserve = ({ range: r }: EnReserve): EnSerie => ({ genre: 'meuble', type: r.type, modele: r.modele, fixe: true, reserve: r.id, ...(r.l !== undefined && { l: r.l }), ...(r.h !== undefined && { h: r.h }) });
/** On n'en fait pas de neuf depuis Construire : pris à la chasse, fait à son atelier, ou déjà à soi. */
export const seulementEnReserve = (etat: EtatJeu, type: string): boolean => { const e = entreeMeuble(type); return !e || !offre(etat, e).permis; };
