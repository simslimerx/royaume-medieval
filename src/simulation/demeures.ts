import type { EtatJeu } from '../jeu/contrat';
import { type EtatMaison, type MatiereMaison, MATIERE_DU_MUR, MATIERES_MAISON, etatSelon } from './donnees/demeures';
import type { PlanMaison } from '../modele/plan';
import { type ResultatTache, commander } from './taches';

/**
 * La mise à jour des maisons : étages, sous-sols, vieillissement, ruines. Ce fichier n'en tient que l'interrupteur et la lecture ; chaque
 * lot a le sien. Tant que `Simulation.demeures` est absent, RIEN n'existe de tout cela, et la partie est la même au bit près.
 */
export const activerDemeures = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.demeures ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: 'Les maisons ne vieillissent pas encore ici.' };
    m.sim.demeures = { depuis: m.jour, soins: [], ruines: [] };
    return undefined;
  });
export const demeuresActives = (etat: EtatJeu): boolean => !!etat.simulation?.demeures;

/** Part de sa vie déjà passée. Jamais soignée ni regardée : 0, elle est neuve. */
export const usureDeMaison = (etat: EtatJeu, id: string): number => etat.simulation?.demeures?.soins.find((s) => s.id === id)?.usure ?? 0;
export const etatDeMaison = (etat: EtatJeu, id: string): EtatMaison => etatSelon(usureDeMaison(etat, id));

/** La matière qui fait vivre cette maison : celle de la plus grande longueur de ses murs du bas ; à égalité, la plus fragile. */
export function matiereDe(plan: Pick<PlanMaison, 'pieces' | 'murs' | 'coins'>): MatiereMaison {
  const longueurs = new Map<MatiereMaison, number>();
  const ajouter = (mur: string, l: number): void => { const k = MATIERE_DU_MUR[mur] ?? 'bois'; longueurs.set(k, (longueurs.get(k) ?? 0) + l); };
  const ecart = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
  const coins = new Map((plan.coins ?? []).map((c) => [c.id, c]));
  if (plan.murs?.length) for (const m of plan.murs) ajouter(m.materiau, ecart(coins.get(m.a)!, coins.get(m.b)!));
  else for (const p of plan.pieces) p.contour.forEach((c, i) => ajouter(p.mur, ecart(c, p.contour[(i + 1) % p.contour.length]!)));
  return MATIERES_MAISON.reduce((a, b) => ((longueurs.get(b) ?? 0) > (longueurs.get(a) ?? 0) + 1e-6 ? b : a));
}
