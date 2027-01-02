import type { EtatJeu, ExterieurPose, MeublePose, TracePose } from '../jeu/contrat';
import { type Boite, boite } from '../rendu/formes';
import { type PlanMaison } from './plan';
import { boiteMaison } from './etat';
import { meublesEnBas } from './etages-maison';

/**
 * Index par blocs : « qu'y a-t-il près d'ici ? » sans parcourir toute la carte. Chaque liste de l'état a le sien, fabriqué à la
 * première question et gardé tant que la liste garde sa référence. Les réponses sont dans l'ordre de la liste.
 */
const COTE = 16;

interface Index<T> {
  liste: readonly T[];
  blocs: Map<number, number[]>;
}
const cle = (x: number, y: number): number => (y + 512) * 65536 + (x + 512);
const bloc = (v: number): number => Math.floor(v / COTE);

function creer<T>(liste: readonly T[], boiteDe: (t: T) => Boite | null): Index<T> {
  const blocs = new Map<number, number[]>();
  liste.forEach((t, i) => {
    const b = boiteDe(t);
    if (!b) return;
    for (let y = bloc(b.y0); y <= bloc(b.y1); y++) {
      for (let x = bloc(b.x0); x <= bloc(b.x1); x++) {
        const k = cle(x, y);
        const l = blocs.get(k);
        if (l) l.push(i);
        else blocs.set(k, [i]);
      }
    }
  });
  return { liste, blocs };
}

function chercher<T>(index: Index<T>, b: Boite): T[] {
  const trouves = new Set<number>();
  for (let y = bloc(b.y0); y <= bloc(b.y1); y++) for (let x = bloc(b.x0); x <= bloc(b.x1); x++) for (const i of index.blocs.get(cle(x, y)) ?? []) trouves.add(i);
  return [...trouves].sort((p, q) => p - q).map((i) => index.liste[i]!);
}

/** En dessous, parcourir toute la liste est plus rapide que de l'indexer. */
const PETITE = 64;
function faire<T>(boiteDe: (t: T) => Boite | null): (liste: readonly T[], b: Boite) => readonly T[] {
  const memoire = new WeakMap<readonly T[], Index<T>>();
  return (liste, b) => {
    if (liste.length <= PETITE) return liste;
    // Une question plus large que la carte ne gagne rien à passer par les blocs.
    if (!(b.x1 - b.x0 < 400 && b.y1 - b.y0 < 400)) return liste;
    let index = memoire.get(liste);
    if (!index) memoire.set(liste, (index = creer(liste, boiteDe)));
    return chercher(index, b);
  };
}

/** La plus grande chose posée dehors (couronne, serre) tient dans ce rayon (m) : on interroge avec cette marge. */
export const RAYON_MAX = 12;
const autour = (x: number, y: number, r: number): Boite => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });

const maisons = faire<PlanMaison>(boiteMaison);
const enceintes = faire<PlanMaison>(boiteMaison);
const meublesDehors = faire<MeublePose>((m) => (m.maisonId === null ? autour(m.x, m.y, 0) : null));
const objets = faire<ExterieurPose>((e) => autour(e.x, e.y, 0));
const boitesTraces = new WeakMap<TracePose, Boite>();
export function boiteTrace(t: TracePose): Boite {
  let b = boitesTraces.get(t);
  if (!b) boitesTraces.set(t, (b = boite(t.trace)));
  return b;
}
const traces = faire<TracePose>(boiteTrace);
export const boitePoint = (p: { x: number; y: number }): Boite => ({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
export const elargir = (b: Boite, m: number): Boite => ({ x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m });

/** Sur-ensembles : ce qui PEUT toucher la boîte. À l'appelant de vérifier précisément. Une petite liste est rendue telle quelle. */
export const maisonsAutour = (etat: EtatJeu, b: Boite, marge = 0): readonly PlanMaison[] => maisons(etat.maisons, elargir(b, marge));
/** Maisons et enceintes. */
export const batisAutour = (etat: EtatJeu, b: Boite, marge = 0): readonly PlanMaison[] =>
  etat.enceintes?.length ? [...maisonsAutour(etat, b, marge), ...enceintes(etat.enceintes, elargir(b, marge))] : maisonsAutour(etat, b, marge);
export const objetsAutour = (etat: EtatJeu, b: Boite): readonly ExterieurPose[] => objets(etat.exterieurs, elargir(b, RAYON_MAX));
export const meublesDehorsAutour = (etat: EtatJeu, b: Boite): readonly MeublePose[] => meublesDehors(etat.meubles, elargir(b, RAYON_MAX));
export const tracesAutour = (etat: EtatJeu, b: Boite): readonly TracePose[] => traces(etat.traces, elargir(b, 2));

const ensembles = new WeakMap<readonly PlanMaison[], { ids: Map<string, PlanMaison>; refs: Set<PlanMaison> }>();
/** Maisons d'une liste, par identifiant et par référence (gardé en mémoire). */
export function registre(liste: readonly PlanMaison[]): { ids: Map<string, PlanMaison>; refs: Set<PlanMaison> } {
  let r = ensembles.get(liste);
  if (!r) ensembles.set(liste, (r = { ids: new Map(liste.map((m) => [m.id, m])), refs: new Set(liste) }));
  return r;
}

const identifiants = new WeakMap<readonly { id: string }[], Map<string, unknown>>();
/** Les choses d'une liste de l'état, par identifiant ; la première, s'il y en avait deux (gardé en mémoire). */
export function parIdentifiant<T extends { id: string }>(liste: readonly T[]): ReadonlyMap<string, T> {
  let r = identifiants.get(liste) as Map<string, T> | undefined;
  if (!r) {
    identifiants.set(liste, (r = new Map()));
    for (const x of liste) if (!r.has(x.id)) r.set(x.id, x);
  }
  return r;
}
const parMaison = new WeakMap<readonly MeublePose[], Map<string, MeublePose[]>>();
/** Meubles d'une maison, à tous ses niveaux, dans l'ordre de la liste. */
export function meublesDeMaison(etat: Pick<EtatJeu, 'meubles'>, maisonId: string): readonly MeublePose[] {
  let m = parMaison.get(etat.meubles);
  if (!m) {
    m = new Map();
    for (const x of etat.meubles) {
      if (x.maisonId === null) continue;
      const l = m.get(x.maisonId);
      if (l) l.push(x);
      else m.set(x.maisonId, [x]);
    }
    parMaison.set(etat.meubles, m);
  }
  return m.get(maisonId) ?? [];
}
/** Ceux du bas : les seuls que gênent les murs, les pas et les doigts posés sur le rez-de-chaussée. */
export const meublesDuBas = (etat: Pick<EtatJeu, 'meubles'>, maisonId: string): readonly MeublePose[] => meublesDeMaison({ meubles: meublesEnBas(etat.meubles) }, maisonId);
