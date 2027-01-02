import { chantierDe, etapeMaison } from '../../simulation';
import { pieceDe } from '../../simulation/caravane';
import { type ChargeCaravane, cleCaravane } from '../../rendu/chantiers';
import type { EtatJeu } from '../contrat';

/**
 * La caravane du départ : un chariot chargé d'une maison en pièces, dessiné à la place de l'objet posé qui la porte. Une pièce y reste
 * jusqu'à ce qu'elle soit montée : tracer la maison la réserve, mais rien ne quitte le chariot avant qu'on y travaille ; puis il se vide panneau après panneau.
 */
export interface ChargeVue {
  /** L'objet posé qui la porte ; absent, ses pièces sont à terre. */
  objetId?: string;
  x: number;
  y: number;
  /** Pièces visibles, telles que `cleCaravane` les compte. */
  charge: string;
}

const SORTES = { mur: 'murs', plancher: 'plancher', toit: 'toit', porte: 'portes', fenetre: 'fenetres' } as const;
type Sorte = keyof typeof SORTES;
/** L'étape où chaque sorte est toute montée. */
const FINIES: Readonly<Record<Sorte, string>> = { mur: 'murs', plancher: 'sols', toit: 'toit', porte: 'portes', fenetre: 'fenetres' };

/** Ce qu'il en reste à montrer ; null si ce pays n'en a pas eu, ou s'il n'y a ni chariot ni pièce. */
export function chargeDe(etat: EtatJeu): ChargeVue | null {
  const c = etat.simulation?.caravane;
  if (!c) return null;
  const chariot = etat.exterieurs.find((e) => e.id === c.objetId);
  const plein: ChargeCaravane = { murs: c.lot.mur, plancher: c.lot.plancher, toit: c.lot.toit, portes: c.lot.porte, fenetres: c.lot.fenetre, lits: c.lot.lit };
  const reste = { ...plein, lits: plein.lits - c.lits.filter((id) => !chantierDe(etat, id)).length };
  for (const { id, pris, montes } of c.maisons) {
    // Panneau après panneau, comme le dessin du chantier les montre posés.
    const la = etapeMaison(etat, id)?.dessin;
    const fait = la && { mur: la.murs, plancher: la.sols, toit: la.toit, porte: la.portes ?? la.ouvertures, fenetre: la.fenetres ?? la.ouvertures };
    for (const [sorte, nom] of Object.entries(SORTES) as [Sorte, (typeof SORTES)[Sorte]][]) {
      // Une étape finie est acquise, même si l'on agrandit ensuite.
      const acquis = Object.entries(montes).reduce((t, [cle, q]) => (cle.startsWith(`${FINIES[sorte]}/`) && pieceDe(cle) === sorte ? t + q : t), 0);
      reste[nom] -= Math.max(acquis, (pris[sorte] ?? 0) * (fait?.[sorte] ?? 0));
    }
  }
  // Une sorte finie de monter vide sa place, même si le lot avait un peu de marge ou d'arrondi.
  for (const k of Object.keys(reste) as (keyof ChargeCaravane)[]) if (reste[k] < 0.01) reste[k] = 0;
  const charge = cleCaravane(reste, plein);
  if (!chariot && !/[1-9]/.test(charge)) return null;
  return { ...(chariot && { objetId: chariot.id }), x: chariot?.x ?? c.x, y: chariot?.y ?? c.y, charge };
}
