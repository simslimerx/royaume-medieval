import type { IdMetier } from '../../donnees/metiers';
import { vigueur } from '../../simulation/gens';
import { lire } from '../../simulation/lecture';
import { outilPour, vitesseOutil } from '../../simulation/outils';
import { type Travail, habilete } from '../../simulation/travaux';
import type { EtatJeu } from '../contrat';
import { ID_JOUEUR } from './lectures';

/** Le temps que prendra un ouvrage à celui qui ira : la règle de la simulation (`actions.ts`, `gens.ts`), son métier, sa forme et son outil. Rien n'est changé ici. */

type Ouvrage = Pick<Travail, 'genre' | 'metier'> & { cle?: string };
/** Des heures d'ouvrage de la table, en heures de ce personnage-là. */
export function heuresPour(etat: EtatJeu, t: Ouvrage, heures: number, qui: string = ID_JOUEUR): number {
  try {
    const m = lire(etat);
    const p = m?.sim.personnes.find((x) => x.id === qui);
    if (!m || !p) return heures;
    const travail = { ...t, cle: t.cle ?? '-' } as Travail;
    return heures / Math.max(0.05, habilete(p, travail) * vigueur(p) * (m.sim.outils ? vitesseOutil(m, outilPour(m, p, travail), travail) : 1));
  } catch {
    return heures;
  }
}
/** Celui de tes gens qui connaît le mieux un de ces métiers ; à défaut, ton personnage. Et le métier qu'il y mettra. */
export function quiSait(etat: EtatJeu, metiers: readonly IdMetier[]): { id: string; metier: IdMetier } {
  const la = (etat.simulation?.personnes ?? []).filter((p) => p.statut !== 'libre').flatMap((p) => metiers.flatMap((metier) => (p.metiers[metier] === undefined ? [] : [{ id: p.id, metier, h: p.metiers[metier] }])));
  return la.sort((a, b) => b.h - a.h)[0] ?? { id: ID_JOUEUR, metier: metiers[0]! };
}
/** « 40 minutes », « 6 h 46 ». */
export const enTemps = (heures: number): string => {
  const n = Math.max(1, Math.round(heures * 60));
  // Au-delà de deux heures, au quart d'heure : la forme du personnage change en route.
  const minutes = n < 120 ? n : Math.round(n / 15) * 15;
  return minutes < 60 ? `${minutes} minute${minutes > 1 ? 's' : ''}` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, '0')}` : ''}`;
};
