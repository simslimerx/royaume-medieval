import { type EtatJeu, type MeublePose, VERSION_ETAT } from '../jeu/contrat';
import { graineTexte } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { type Boite, boite } from '../rendu/formes';
import { MEUBLES } from '../donnees/meubles';
import { contient, versLocal, versMonde } from './geometrie';
import type { Piece, PlanMaison } from './plan';

/** Tout ce qui a des murs : les maisons, puis les enceintes. */
export const batis = (etat: Pick<EtatJeu, 'maisons' | 'enceintes'>): readonly PlanMaison[] => (etat.enceintes?.length ? [...etat.maisons, ...etat.enceintes] : etat.maisons);
/** Maison ou enceinte de cet identifiant. */
export const batiDe = (etat: Pick<EtatJeu, 'maisons' | 'enceintes'>, id: string): PlanMaison | undefined => batis(etat).find((m) => m.id === id);

/** Oublie l'état des portes et des volets qui n'existent plus. À appeler quand des ouvertures ont pu disparaître. */
export function oublierBattants(etat: EtatJeu): EtatJeu {
  if (!etat.portes && !etat.volets) return etat;
  const types = new Map(batis(etat).flatMap((m) => [...m.ouvertures, ...(m.etages ?? []).flatMap((e) => e.ouvertures)]).filter((o) => !o.libre).map((o): [string, 'porte' | 'fenetre'] => [o.id, o.type]));
  for (const t of etat.traces) for (const p of t.portails ?? []) types.set(p.id, 'porte');
  const garder = <T>(table: Readonly<Record<string, T>> | undefined, type: 'porte' | 'fenetre'): Readonly<Record<string, T>> | undefined => {
    const reste = Object.entries(table ?? {}).filter(([id]) => types.get(id) === type);
    return !table || reste.length === Object.keys(table).length ? table : Object.fromEntries(reste);
  };
  const [portes, volets] = [garder(etat.portes, 'porte'), garder(etat.volets, 'fenetre')];
  return portes === etat.portes && volets === etat.volets ? etat : { ...etat, ...(portes && { portes }), ...(volets && { volets }) };
}

/** Ancien nom de l'état avec compteur : `EtatJeu` le porte maintenant lui-même. */
export type EtatModele = EtatJeu;

/** Le terrain de l'étape 1 : 20 × 20 m, vide, à 10 h du matin. */
export function etatInitial(graine = 1): EtatJeu {
  const etat: EtatModele = {
    version: VERSION_ETAT,
    terrain: { largeur: 20, hauteur: 20, graine },
    maisons: [],
    meubles: [],
    exterieurs: [],
    traces: [],
    horloge: { heure: 10, vitesse: 1 },
    compteur: 0,
  };
  return etat;
}

/** Tous les identifiants de l'état (maisons, enceintes, pièces, murs, coins, ouvertures, meubles, objets, tracés). */
export function tousLesIds(etat: EtatJeu): string[] {
  return [
    ...batis(etat).flatMap((m) => [
      m.id, ...m.pieces.map((p) => p.id), ...m.ouvertures.map((o) => o.id), ...(m.coins ?? []).map((c) => c.id), ...(m.murs ?? []).map((x) => x.id),
      ...(m.salles ?? []).filter((s) => s.cour).map((s) => s.id), ...(m.souvenirs ?? []).map((s) => s.id),
      ...(m.etages ?? []).flatMap((e) => [e.coins, e.murs, e.salles.filter((s) => s.cour), e.pieces, e.ouvertures, e.souvenirs ?? [], e.dehors ?? []].flatMap((l) => l.map((x) => x.id))), ...[...(m.liaisons ?? []), ...(m.lucarnes ?? [])].map((x) => x.id),
    ]),
    ...etat.meubles.map((m) => m.id),
    ...etat.exterieurs.map((e) => e.id),
    ...etat.traces.map((t) => t.id),
    ...(etat.dallages ?? []).map((d) => d.id),
    ...(etat.ponts ?? []).map((p) => p.id),
    ...etat.traces.flatMap((t) => (t.portails ?? []).map((p) => p.id)),
  ];
}

/** Au-delà, compter de un en un ne serait plus exact : un tel nombre ne peut venir que d'une sauvegarde abîmée. */
const COMPTEUR_MAX = Number.MAX_SAFE_INTEGER / 2;
export const compteurValable = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) < COMPTEUR_MAX;

/** Numéro à la fin d'un identifiant (« piece-12 » → 12), ou 0. */
export function numeroDe(id: string): number {
  const n = Number(/-(\d+)$/.exec(id)?.[1] ?? 0);
  return compteurValable(n) ? n : 0;
}

export function compteurDe(etat: EtatJeu): number {
  if (compteurValable(etat.compteur)) return etat.compteur;
  return Math.max(0, ...tousLesIds(etat).map(numeroDe));
}

/** Distributeur d'identifiants : mêmes entrées, mêmes identifiants (un geste rejoué donne le même résultat). */
export interface Numeros {
  id(genre: string): string;
  graine(id: string): number;
  compteur: number;
}

export function numeros(etat: EtatJeu, depart = compteurDe(etat)): Numeros {
  const n: Numeros = {
    compteur: depart,
    id: (genre) => `${genre}-${++n.compteur}`,
    graine: (id) => graineTexte(`${id}/${etat.terrain.graine}`) % 100000,
  };
  return n;
}

export const maisonDe = (etat: EtatJeu, id: string): PlanMaison | undefined => etat.maisons.find((m) => m.id === id);
export const pieceDe = (etat: EtatJeu, maisonId: string, pieceId: string): Piece | undefined => maisonDe(etat, maisonId)?.pieces.find((p) => p.id === pieceId);

const memoire = new WeakMap<PlanMaison, Vec[][]>();

/** Contours des pièces d'une maison dans le monde, dans l'ordre de `maison.pieces` (gardés en mémoire : l'état est immuable). */
export function contoursMonde(maison: PlanMaison): readonly Vec[][] {
  let res = memoire.get(maison);
  if (!res) memoire.set(maison, (res = maison.pieces.map((p) => p.contour.map((v) => versMonde(maison, v)))));
  return res;
}

const boitesMaisons = new WeakMap<PlanMaison, Boite>();
/** Boîte d'une maison dans le monde (gardée en mémoire) : de quoi écarter vite celles qui sont loin. */
export function boiteMaison(maison: PlanMaison): Boite {
  let b = boitesMaisons.get(maison);
  if (!b) boitesMaisons.set(maison, (b = boite([...contoursMonde(maison).flat(), ...(maison.coins ?? []).map((c) => versMonde(maison, c))])));
  return b;
}

/** Côté des carreaux du plan (m). */
const CARREAU = 8;
const AUCUNE: readonly PlanMaison[] = [];
const carreaux = new WeakMap<readonly PlanMaison[], Map<number, PlanMaison[]>>();
const cleCarreau = (x: number, y: number): number => (y + 4096) * 16384 + x + 4096;
/** Les maisons dont la boîte touche le carreau de ce point, dans l'ordre de la liste. Gardées tant que la liste est la même. */
function maisonsDuCarreau(maisons: readonly PlanMaison[], point: Vec): readonly PlanMaison[] {
  if (maisons.length < 4) return maisons;
  let r = carreaux.get(maisons);
  if (!r) {
    carreaux.set(maisons, (r = new Map()));
    for (const m of maisons) {
      const b = boiteMaison(m);
      // Une maison sans mesure (pas une pièce) ne contient aucun point.
      if (!(b.x1 - b.x0 < 4096 && b.y1 - b.y0 < 4096)) { if (b.x1 >= b.x0) return carreaux.delete(maisons), maisons; continue; }
      for (let y = Math.floor((b.y0 - 0.01) / CARREAU); y <= Math.floor((b.y1 + 0.01) / CARREAU); y++) for (let x = Math.floor((b.x0 - 0.01) / CARREAU); x <= Math.floor((b.x1 + 0.01) / CARREAU); x++) {
        const l = r.get(cleCarreau(x, y));
        if (l) l.push(m);
        else r.set(cleCarreau(x, y), [m]);
      }
    }
  }
  return r.get(cleCarreau(Math.floor(point.x / CARREAU), Math.floor(point.y / CARREAU))) ?? AUCUNE;
}
/** Maison et pièce sous un point du monde. */
export function pieceSous(etat: EtatJeu, point: Vec): { maison: PlanMaison; piece: Piece; index: number } | null {
  for (const maison of maisonsDuCarreau(etat.maisons, point)) {
    const b = boiteMaison(maison);
    if (point.x < b.x0 - 1e-6 || point.y < b.y0 - 1e-6 || point.x > b.x1 + 1e-6 || point.y > b.y1 + 1e-6) continue;
    const index = contoursMonde(maison).findIndex((c) => contient(c, point));
    if (index >= 0) return { maison, piece: maison.pieces[index]!, index };
  }
  return null;
}

const parNom = new WeakMap<readonly PlanMaison[], Map<string, PlanMaison>>();
/** La première maison de ce nom dans la liste (gardé en mémoire : l'état est immuable). */
function maisonNommee(maisons: readonly PlanMaison[], id: string): PlanMaison | undefined {
  if (maisons.length < 4) return maisons.find((h) => h.id === id);
  let r = parNom.get(maisons);
  if (!r) {
    parNom.set(maisons, (r = new Map()));
    for (const h of maisons) if (!r.has(h.id)) r.set(h.id, h);
  }
  return r.get(id);
}
/** Position d'un meuble dans le monde, qu'il soit dans une maison ou dehors. */
export function poseMonde(etat: Pick<EtatJeu, 'maisons'>, m: MeublePose): { x: number; y: number; angle: number } {
  const maison = m.maisonId === null ? undefined : maisonNommee(etat.maisons, m.maisonId);
  if (!maison) return { x: m.x, y: m.y, angle: m.angle };
  return { ...versMonde(maison, m), angle: m.angle + maison.angle };
}

/** Pièce qui contient un meuble, ou null s'il est dehors. */
export function pieceDuMeuble(etat: EtatJeu, meubleId: string): { maisonId: string; pieceId: string } | null {
  const m = etat.meubles.find((x) => x.id === meubleId);
  const maison = m?.maisonId ? maisonDe(etat, m.maisonId) : undefined;
  if (!m || !maison) return null;
  const pieces = m.auNiveau ? maison.etages?.find((e) => e.n === m.auNiveau)?.pieces : maison.pieces;
  const piece = pieces?.find((p) => contient(p.contour, m, 1e-6));
  return piece ? { maisonId: maison.id, pieceId: piece.id } : null;
}

/** Taille au sol d'un meuble : celle du catalogue, ou la taille libre d'un tapis. */
export function tailleMeuble(m: Pick<MeublePose, 'type' | 'l' | 'h'>): { l: number; h: number } {
  const f = MEUBLES[m.type]!;
  return m.type === 'tapis' ? { l: m.l ?? f.l, h: m.h ?? f.h } : { l: f.l, h: f.h };
}

/** Meuble dont la pose est donnée dans le monde, converti dans le repère de `maison` (null : dehors). */
export function rattacherA(m: MeublePose, maison: PlanMaison | null, pose: { x: number; y: number; angle: number }): MeublePose {
  if (!maison) return { ...m, maisonId: null, x: pose.x, y: pose.y, angle: pose.angle + 0 };
  return { ...m, maisonId: maison.id, ...versLocal(maison, pose), angle: pose.angle - maison.angle + 0 };
}

/** Les maisons de l'état, celle-ci remplacée par sa nouvelle version. */
export const remplacerMaison = (etat: EtatJeu, maison: PlanMaison): PlanMaison[] => etat.maisons.map((m) => (m.id === maison.id ? maison : m));
