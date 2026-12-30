import type { ArbreEntame, Simulation, Tache } from './contrat';
import { ABATTAGE } from './donnees/travaux';
import { quantite } from './monde';

/**
 * Un arbre donne son bois en trois temps : quand il tombe, une fois ébranché, une fois débité. Ce qu'il a déjà donné se retient sur L'ARBRE et non
 * sur la tâche : arrêter puis redemander reprend où l'on en était, et ne redonne rien.
 */
type Vise = Pick<Tache, 'sauvageId' | 'exterieurId'>;
const TEMPS = [ABATTAGE.debout, ABATTAGE.ebranche, 1] as const;
const RIEN = 1e-9;

/** Bûches données en tout, une fois faite cette part du travail (0..1). À 1, le total exact. */
export const boisDonne = (total: number, part: number): number => Math.floor((total * TEMPS.filter((x) => part >= x - RIEN).length) / TEMPS.length + RIEN);
/** En combien de fois viendra ce qu'il reste à donner. */
export const foisRestantes = (total: number, donne: number): number => new Set(TEMPS.map((x) => boisDonne(total, x)).filter((n) => n > donne)).size;

export const entameDe = (sim: Pick<Simulation, 'entames'>, t: Vise): ArbreEntame | undefined => {
  const id = t.sauvageId ?? t.exterieurId;
  return id === undefined ? undefined : sim.entames?.find((x) => x.id === id);
};
const sans = (sim: Pick<Simulation, 'entames'>, id: string): readonly ArbreEntame[] => (sim.entames ?? []).filter((x) => x.id !== id);

/** Bois que cette tâche donnera encore. */
export const boisAVenir = (sim: Pick<Simulation, 'entames'>, t: Vise & Pick<Tache, 'genre' | 'produit'>): number =>
  quantite(t.produit, 'bois') - (t.genre === 'abattre' ? entameDe(sim, t)?.donne ?? 0 : 0);

/** Le travail en est à `fait` heures : retient ce que l'arbre a donné, et rend les bûches à poser maintenant. */
export function donnerSonBois(sim: Simulation, t: Tache, fait: number): number {
  const id = (t.sauvageId ?? t.exterieurId)!;
  const [bois, deja] = [quantite(t.produit, 'bois'), entameDe(sim, t)?.donne ?? 0];
  const donne = boisDonne(bois, fait / t.heures);
  if (donne > deja) sim.entames = [...sans(sim, id), { id, heures: t.heures, fait, bois, donne }];
  return Math.max(0, donne - deja);
}
/** On arrête : l'arbre déjà tombé reste couché là, et garde l'ouvrage fait. Encore debout, il se remet comme avant. */
export function laisserLArbre(sim: Simulation, t: Tache): void {
  const e = t.genre === 'abattre' ? entameDe(sim, t) : undefined;
  if (e) sim.entames = [...sans(sim, e.id), { ...e, fait: Math.max(e.fait, t.fait) }];
}
/** Débité jusqu'au bout. */
export function oublierLArbre(sim: Simulation, t: Vise): void {
  const e = entameDe(sim, t);
  if (!e) return;
  const reste = sans(sim, e.id);
  if (reste.length) sim.entames = reste;
  else delete sim.entames;
}
