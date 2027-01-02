import { JOURS_ANNEE } from '../carte/contrat';
import { type IdBijou, estBijou } from '../donnees/recettes';
import { PRET, PRETEURS, type IdPreteur } from './donnees/prets';

/** Ce que l'état retient des prêts, et sa relecture. Rien du modèle ici : `avoir.ts` et `sauvegarde.ts` lisent ce fichier. */
export interface Rect { readonly x: number; readonly y: number; readonly l: number; readonly h: number }
export type Gage = { readonly genre: 'meuble' | 'bete' | 'maison' | 'bijou'; readonly id: string } | { readonly genre: 'terre'; readonly rect: Rect };
/** Un gage par bijou : `bijoux_diamant/2` est le deuxième de sa sorte. Le numéro ne désigne aucun bijou en particulier. */
export const sorteDuGage = (id: string): IdBijou | null => { const [r, n, trop] = id.split('/'); return estBijou(r) && trop === undefined && /^[1-9]\d{0,3}$/.test(n ?? '') ? r : null; };
export interface Pret {
  readonly id: string;
  readonly preteur: IdPreteur;
  /** Ce qui reste à rendre de la somme, et ce qui avait été prêté. */
  readonly capital: number;
  readonly prete: number;
  /** Intérêts et délais déjà dus au pas `maj`. */
  readonly courus: number;
  readonly maj: number;
  /** Pas où il faut avoir rendu. */
  readonly fin: number;
  readonly gages: readonly Gage[];
  /** Combien de fois on a demandé plus de temps. */
  readonly delais: number;
}
export interface DemandePret { readonly id: string; readonly preteur: IdPreteur; readonly somme: number; readonly gages: readonly Gage[]; /** Pas de la réponse. */ readonly pas: number; /** Dû en plus dès le premier jour : l'habit n'était pas au niveau. */ readonly plus?: number }
export interface EtatPrets {
  readonly liste: readonly Pret[];
  readonly demandes: readonly DemandePret[];
  /** Par prêteur : le pas jusqu'auquel il ne prête plus. */
  readonly rancunes?: Readonly<Partial<Record<IdPreteur, number>>>;
  /** Ce qui vient d'arriver, à dire. */
  readonly dit?: { readonly pas: number; readonly quoi: string; readonly grave?: boolean };
  /** Toutes les pièces reçues des prêteurs, et toutes celles qu'on leur a rendues. */
  readonly livre: { readonly recu: number; readonly rendu: number };
}
export const SANS_PRET: EtatPrets = { liste: [], demandes: [], livre: { recu: 0, rendu: 0 } };
/** Ce que l'on doit à cet instant : la somme, les intérêts au jour, les délais. */
export const detteDe = (p: Pick<Pret, 'capital' | 'courus' | 'maj'>, pas: number): number => p.capital + p.courus + (p.capital * PRET.interet * Math.max(0, pas - p.maj)) / (JOURS_ANNEE * 1440);
export const detteTotale = (sim: { readonly pas: number; readonly prets?: EtatPrets }): number => (sim.prets?.liste ?? []).reduce((s, p) => s + detteDe(p, sim.pas), 0);

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const pos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const preteurLu = (v: unknown): IdPreteur | null => (typeof v === 'string' && Object.hasOwn(PRETEURS, v) ? (v as IdPreteur) : null);
const liste = (v: unknown): Brut[] => (Array.isArray(v) ? v.filter(estObjet) : []);
const gagesLus = (v: unknown): Gage[] => liste(v).flatMap((g): Gage[] => {
  const r = g['rect'];
  if (g['genre'] === 'terre') return estObjet(r) && ['x', 'y', 'l', 'h'].every((k) => Number.isSafeInteger(r[k])) && (r['l'] as number) > 0 && (r['h'] as number) > 0 && (r['l'] as number) * (r['h'] as number) <= 4000 ? [{ genre: 'terre', rect: { x: r['x'] as number, y: r['y'] as number, l: r['l'] as number, h: r['h'] as number } }] : [];
  if (g['genre'] === 'bijou') return typeof g['id'] === 'string' && sorteDuGage(g['id']) ? [{ genre: 'bijou', id: g['id'] }] : [];
  return (g['genre'] === 'meuble' || g['genre'] === 'bete' || g['genre'] === 'maison') && typeof g['id'] === 'string' && g['id'] ? [{ genre: g['genre'], id: g['id'] }] : [];
});
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relirePrets(v: unknown): EtatPrets | undefined {
  if (!estObjet(v)) return undefined;
  const { rancunes, dit, livre } = v;
  return {
    liste: liste(v['liste']).flatMap((p): Pret[] => { const q = preteurLu(p['preteur']); return q && typeof p['id'] === 'string' && pos(p['capital']) && pos(p['maj']) && pos(p['fin']) ? [{ id: p['id'], preteur: q, capital: p['capital'], prete: pos(p['prete']) ? p['prete'] : p['capital'], courus: pos(p['courus']) ? p['courus'] : 0, maj: p['maj'], fin: p['fin'], gages: gagesLus(p['gages']), delais: pos(p['delais']) ? Math.floor(p['delais']) : 0 }] : []; }),
    demandes: liste(v['demandes']).flatMap((d): DemandePret[] => { const q = preteurLu(d['preteur']); return q && typeof d['id'] === 'string' && pos(d['somme']) && pos(d['pas']) ? [{ id: d['id'], preteur: q, somme: Math.floor(d['somme']), gages: gagesLus(d['gages']), pas: d['pas'], ...(pos(d['plus']) && { plus: d['plus'] }) }] : []; }),
    ...(estObjet(rancunes) && { rancunes: Object.fromEntries(Object.entries(rancunes).filter(([k, n]) => preteurLu(k) && pos(n))) }),
    ...(estObjet(dit) && pos(dit['pas']) && typeof dit['quoi'] === 'string' && { dit: { pas: dit['pas'], quoi: dit['quoi'], ...(dit['grave'] === true && { grave: true }) } }),
    livre: { recu: estObjet(livre) && pos(livre['recu']) ? livre['recu'] : 0, rendu: estObjet(livre) && pos(livre['rendu']) ? livre['rendu'] : 0 },
  };
}
