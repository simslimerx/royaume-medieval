import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu } from '../jeu/contrat';
import { parIdentifiant } from '../modele/index-spatial';
import type { ArbreEntame, Simulation, Tache } from './contrat';
import { ABATTAGE } from './donnees/travaux';
import { type Monde, quantite, retirer } from './monde';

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

/** Le travail en est à `fait` heures : retient ce que l'arbre a donné, et rend les bûches à poser maintenant. `jeune` : l'instant présent, si l'arbre grandissait encore. */
export function donnerSonBois(sim: Simulation, t: Tache, fait: number, jeune?: number): number {
  const id = (t.sauvageId ?? t.exterieurId)!;
  const tombe = entameDe(sim, t)?.tombe ?? jeune;
  const [bois, deja] = [quantite(t.produit, 'bois'), entameDe(sim, t)?.donne ?? 0];
  const donne = boisDonne(bois, fait / t.heures);
  if (donne > deja) sim.entames = [...sans(sim, id), { id, heures: t.heures, fait, bois, donne, ...(tombe !== undefined && { tombe }) }];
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
/**
 * Le joueur a enlevé un arbre planté pendant qu'on l'abattait : l'abattage s'arrête avec lui. Le bois déjà donné reste, le reste n'arrive pas.
 * Ce que l'arbre a donné se retient encore : « Annuler » peut le ramener, et il ne doit pas le redonner.
 */
export function arreterLesDisparus(m: Monde): void {
  const partis = m.sim.taches.filter((t) => t.genre === 'abattre' && t.exterieurId !== undefined && !parIdentifiant(m.etat.exterieurs).has(t.exterieurId));
  for (const t of partis) {
    laisserLArbre(m.sim, t);
    retirer(m.sim.taches, t.id);
  }
}
/** À l'ouverture d'une partie, plus rien ne s'annule : on oublie les arbres plantés qui ne sont plus là. Un arbre sauvage garde un identifiant « s:… ». */
export function oublierLesDisparus(etat: EtatJeu): EtatJeu {
  const { simulation } = etat;
  if (!simulation) return etat;
  const la = parIdentifiant(etat.exterieurs);
  // Les seuls faits gardés sans leur objet qui ne s'effacent pas d'eux-mêmes : ceux des arbres arrachés (`accorderObjets`).
  const faits = simulation.faits?.filter((f) => f.enTrop === undefined || la.has(f.id) || ficheExterieur(f.type)?.categorie !== 'arbre');
  const entames = simulation.entames?.filter((x) => x.id.startsWith('s:') || la.has(x.id));
  if (entames?.length === simulation.entames?.length && faits?.length === simulation.faits?.length) return etat;
  const { entames: _avant, ...reste } = simulation;
  return { ...etat, simulation: { ...reste, ...(faits && { faits }), ...(entames?.length && { entames }) } };
}
