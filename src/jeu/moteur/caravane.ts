import { chantierDe } from '../../simulation';
import { pieceDe } from '../../simulation/caravane';
import { type ChargeCaravane, cleCaravane } from '../../rendu/chantiers';
import type { EtatJeu } from '../contrat';

/**
 * La caravane du départ : un chariot chargé d'une maison en pièces, dessiné à la place de l'objet posé qui la porte. Une pièce y reste
 * jusqu'à ce qu'elle soit montée : tracer la maison la réserve, mais rien ne quitte le chariot avant qu'on y travaille.
 */
export interface ChargeVue {
  objetId: string;
  /** Pièces visibles, telles que `cleCaravane` les compte. */
  charge: string;
}

const SORTES = { mur: 'murs', plancher: 'plancher', toit: 'toit', porte: 'portes', fenetre: 'fenetres' } as const;
/** La dernière étape de chaque sorte ; celles d'avant ne montent qu'une moitié. */
const FINIES: Readonly<Record<keyof typeof SORTES, string>> = { mur: 'murs', plancher: 'sols', toit: 'toit', porte: 'portes', fenetre: 'fenetres' };

/** Ce que montre le chariot ; null s'il n'y en a pas, ou s'il a été enlevé. */
export function chargeDe(etat: EtatJeu): ChargeVue | null {
  const c = etat.simulation?.caravane;
  if (!c || !etat.exterieurs.some((e) => e.id === c.objetId)) return null;
  const plein: ChargeCaravane = { murs: c.lot.mur, plancher: c.lot.plancher, toit: c.lot.toit, portes: c.lot.porte, fenetres: c.lot.fenetre, lits: c.lot.lit };
  const reste = { ...plein, lits: plein.lits - c.lits.filter((id) => !chantierDe(etat, id)).length };
  for (const { montes } of c.maisons) for (const [sorte, nom] of Object.entries(SORTES) as [keyof typeof SORTES, (typeof SORTES)[keyof typeof SORTES]][]) {
    let [commence, fini] = [0, 0];
    for (const [cle, q] of Object.entries(montes)) if (pieceDe(cle) === sorte) {
      commence = Math.max(commence, q);
      if (cle.startsWith(`${FINIES[sorte]}/`)) fini += q;
    }
    reste[nom] -= Math.max(fini, commence / 2);
  }
  // Une sorte finie de monter vide sa place, même si le lot avait un peu de marge ou d'arrondi.
  for (const k of Object.keys(reste) as (keyof ChargeCaravane)[]) if (reste[k] < 0.01) reste[k] = 0;
  return { objetId: c.objetId, charge: cleCaravane(reste, plein) };
}
