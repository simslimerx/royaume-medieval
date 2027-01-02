import type { EtatJeu } from '../jeu/contrat';
import { type EtatMaison, type MatiereMaison, MATIERE_DU_MUR, MATIERES_MAISON, etatSelon } from './donnees/demeures';
import type { EtatDemeures } from './demeures-etat';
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

/** Une maison a changé de numéro (rachetée à une famille) : elle garde son âge. */
export function suivreSoin(sim: { demeures?: EtatDemeures }, de: string, maison: Pick<PlanMaison, 'id' | 'pieces'>): void {
  const s = sim.demeures?.soins.find((x) => x.id === de);
  if (!s || de === maison.id) return;
  sim.demeures = { ...sim.demeures!, soins: [...sim.demeures!.soins.filter((x) => x !== s && x.id !== maison.id), { ...s, id: maison.id, pieces: maison.pieces.map((p) => p.id) }] };
}
/**
 * Coupée, rouverte puis refermée, réunie : une maison du joueur peut changer de numéro. Ses pièces la font reconnaître, et elle garde son âge ; ses
 * soins ne sont jamais oubliés ici, car elle peut revenir (« Annuler »). Deux maisons réunies : celle qui a donné son numéro donne aussi son âge.
 */
export function accorderSoins(sim: { demeures?: EtatDemeures }, maisons: readonly PlanMaison[]): void {
  const d = sim.demeures;
  if (!d?.soins.length) return;
  const [ids, connus] = [new Map(maisons.map((h) => [h.id, h])), new Set(d.soins.map((s) => s.id))];
  const neuves = maisons.filter((h) => !connus.has(h.id));
  const ajouts = neuves.flatMap((h) => { const s = d.soins.find((x) => x.pieces?.some((p) => h.pieces.some((q) => q.id === p))); return s ? [{ ...s, id: h.id }] : []; });
  let change = ajouts.length > 0;
  const soins = [...d.soins, ...ajouts].map((s) => {
    const pieces = ids.get(s.id)?.pieces.map((p) => p.id);
    if (!pieces || (s.pieces?.length === pieces.length && pieces.every((p, i) => p === s.pieces![i]))) return s;
    change = true;
    return { ...s, pieces };
  });
  if (change) sim.demeures = { ...d, soins };
}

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
