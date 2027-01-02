import type { Carte } from '../carte/contrat';
import { SOLS } from '../donnees/materiaux';
import type { EtatJeu, PontPose } from '../jeu/contrat';
import { COTE_DALLE } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { numeros } from './etat';
import { distance, estPoint, projeter } from './geometrie';
import { type Case, contientCase } from './masque';
import { carteDe, estEau, pointChezSoi } from './monde';
import { JEU, PONT_MAX } from './ponts';

/**
 * Ponts bâtis en peignant un sol d'une rive à l'autre : un tablier droit entre deux points de son terrain (`etat.ponts`). Aucune case de
 * sol n'est jamais sur l'eau. Un pont vit tant qu'il y a un sol peint à ses deux têtes.
 */

export const LARGEUR_PONT = { min: 1, max: 4 } as const;
/** En dessous (m), on regarde si le trait n'a pas seulement coupé un coin de la rive. */
const COURT = 3;
const PAS = 0.25;
export const RAISONS_PONT = {
  long: `Ce pont serait trop long : ${PONT_MAX} m au plus.`,
  rive: 'Un pont part d’une rive de ton terrain et arrive sur une autre.',
} as const;

const mouille = (etat: EtatJeu, p: Vec): boolean => { const c = carteDe(etat); return !!c && p.x >= 0 && p.y >= 0 && p.x < c.cote && p.y < c.cote && estEau(c, p.x, p.y); };
export const caseMouillee = (etat: EtatJeu, c: Case): boolean => mouille(etat, { x: (c.x + 0.5) * COTE_DALLE, y: (c.y + 0.5) * COTE_DALLE });

const auSec = (etat: EtatJeu, x: number, y: number): boolean => pointChezSoi(etat, { x: x + 0.5, y: y + 0.5 });
/** Peut-on aller de `a` à `b` à pied sec, chez soi, sans s'éloigner de plus de deux mètres ? */
function parLaRive(etat: EtatJeu, a: Vec, b: Vec): boolean {
  const [x0, y0, x1, y1] = [Math.floor(Math.min(a.x, b.x)) - 2, Math.floor(Math.min(a.y, b.y)) - 2, Math.floor(Math.max(a.x, b.x)) + 2, Math.floor(Math.max(a.y, b.y)) + 2];
  /** La case sèche la plus proche : un bout peut être juste sur la ligne. */
  const caseDe = (p: Vec): [number, number] => [[0, 0], [-1e-3, 0], [0, -1e-3], [-1e-3, -1e-3]].map(([u, v]): [number, number] => [Math.floor(p.x + u!), Math.floor(p.y + v!)]).find(([x, y]) => auSec(etat, x, y)) ?? [Math.floor(p.x), Math.floor(p.y)];
  const but = caseDe(b);
  const file = [caseDe(a)];
  const vues = new Set(file.map(String));
  for (let i = 0; i < file.length; i++) {
    const [x, y] = file[i]!;
    if (x === but[0] && y === but[1]) return true;
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const c: [number, number] = [x + u, y + v];
      if (c[0] < x0 || c[0] > x1 || c[1] < y0 || c[1] > y1 || vues.has(String(c)) || !auSec(etat, ...c)) continue;
      vues.add(String(c));
      file.push(c);
    }
  }
  return false;
}
/** Un tablier droit de `a` à `b` passerait-il vraiment au-dessus de l'eau, d'une rive à une autre ? Non : on est revenu sur la même. */
export function franchit(etat: EtatJeu, a: Vec, b: Vec): boolean {
  const d = distance(a, b);
  const n = Math.max(1, Math.ceil(d / PAS));
  const pas = Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
  const surEau = pas.filter((q) => !pointChezSoi(etat, q));
  return surEau.length >= n / 2 && surEau.every((q) => mouille(etat, q)) && (d >= COURT || !parLaRive(etat, a, b));
}

/** Traversées de l'eau le long d'un trait, ou la raison pour laquelle l'une d'elles ne donne pas de pont. */
export function traversees(etat: EtatJeu, trait: readonly Vec[], jeu = 1e-6): { ponts: { a: Vec; b: Vec }[]; raison?: string; zone?: Vec[] } {
  const ponts: { a: Vec; b: Vec }[] = [];
  if (!carteDe(etat)) return { ponts };
  let faute: { raison: string; zone: Vec[] } | null = null;
  let terre: Vec | null = null;
  let eau: Vec | null = null;
  const visiter = (p: Vec): void => {
    if (!pointChezSoi(etat, p, jeu)) {
      if (mouille(etat, p)) eau ??= p;
      // Une rive qui n'est pas à soi : la traversée ne compte plus.
      else [terre, eau] = [null, null];
      return;
    }
    if (eau) {
      if (!terre) faute ??= { raison: RAISONS_PONT.rive, zone: [p] };
      else {
        const d = distance(terre, p);
        if (d > PONT_MAX) faute ??= { raison: RAISONS_PONT.long, zone: [terre, p] };
        else if (franchit(etat, terre, p)) ponts.push({ a: { ...terre }, b: { ...p } });
      }
    }
    [terre, eau] = [{ x: p.x, y: p.y }, null];
  };
  trait.forEach((p, i) => {
    if (!estPoint(p)) return;
    const o = trait[i - 1] ?? p;
    const n = estPoint(o) ? Math.max(1, Math.ceil(distance(o, p) / PAS)) : 1;
    for (let k = i ? 1 : n; k <= n; k++) visiter({ x: o.x + ((p.x - o.x) * k) / n, y: o.y + ((p.y - o.y) * k) / n });
  });
  if (eau && terre) faute ??= { raison: RAISONS_PONT.rive, zone: [eau] };
  return { ponts, ...(faute as { raison: string; zone: Vec[] } | null) };
}

const sansPonts = (etat: EtatJeu): EtatJeu => { const { ponts: _ponts, ...reste } = etat; return reste; };
export const avecTabliers = (etat: EtatJeu, ponts: readonly PontPose[]): EtatJeu => (ponts.length ? { ...etat, ponts } : sansPonts(etat));
/** Le même endroit : les deux têtes se touchent, dans un sens ou dans l'autre. */
const meme = (p: Pick<PontPose, 'a' | 'b' | 'largeur'>, q: { a: Vec; b: Vec; largeur: number }): boolean => {
  const r = Math.max(1, (p.largeur + q.largeur) / 3);
  return (distance(p.a, q.a) <= r && distance(p.b, q.b) <= r) || (distance(p.a, q.b) <= r && distance(p.b, q.a) <= r);
};
/** Tablier d'un vieux pont, lieu à découvrir (`src/rendu/nature/lieux-pierre.ts`) : demi-longueur et largeur utile (m). */
const VIEUX = { demi: 6.6, largeur: 2.6 } as const;
/** Demi-largeur de ce qu'on en voit, piles comprises. */
const VIEUX_FLANC = 2.3;
const vieux = new WeakMap<Carte, readonly PontPose[]>();
/** Les vieux ponts du pays, même rompus : des planches y passent le trou. On y marche, sans qu'ils soient au joueur ni enregistrés. */
function vieuxPonts(etat: EtatJeu): readonly PontPose[] {
  const c = carteDe(etat);
  if (!c) return [];
  let r = vieux.get(c);
  if (!r) vieux.set(c, (r = c.lieux.filter((l) => l.type === 'vieux_pont').map((l) => {
    const [u, v] = [Math.cos(l.angle) * VIEUX.demi, Math.sin(l.angle) * VIEUX.demi];
    return { id: l.id, a: { x: l.x - u, y: l.y - v }, b: { x: l.x + u, y: l.y + v }, largeur: VIEUX.largeur, sol: 'pierre', graine: 1 };
  })));
  return r;
}
/** Tous les ponts où l'on marche : ceux du joueur et les vieux ponts du pays. */
export function pontsPraticables(etat: EtatJeu): readonly PontPose[] {
  const v = vieuxPonts(etat);
  return !etat.ponts ? v : v.length ? [...etat.ponts, ...v] : etat.ponts;
}
/** Un trait de cette largeur, à ce point, toucherait-il un vieux pont ? */
export const vieuxPontPres = (etat: EtatJeu, p: Vec, largeur: number): boolean => vieuxPonts(etat).some((v) => projeter(p, v.a, v.b).d < VIEUX_FLANC + largeur / 2);
/** Des traversées voulues : celles qui demandent un pont neuf, et, là où un vieux pont est déjà en travers, de quoi rejoindre ses deux têtes. */
export function repartir(etat: EtatJeu, voulus: readonly { a: Vec; b: Vec }[], largeur: number): { neufs: { a: Vec; b: Vec }[]; raccords: { a: Vec; b: Vec }[] } {
  const neufs: { a: Vec; b: Vec }[] = [];
  const raccords: { a: Vec; b: Vec }[] = [];
  for (const p of voulus) {
    const n = Math.ceil(distance(p.a, p.b) / PAS);
    const v = vieuxPonts(etat).find((x) => Array.from({ length: n + 1 }, (_, i) => ({ x: p.a.x + ((p.b.x - p.a.x) * i) / n, y: p.a.y + ((p.b.y - p.a.y) * i) / n })).some((q) => projeter(q, x.a, x.b).d < VIEUX_FLANC + largeur / 2));
    if (!v) neufs.push(p);
    else if (distance(p.a, v.a) + distance(p.b, v.b) <= distance(p.a, v.b) + distance(p.b, v.a)) raccords.push({ a: p.a, b: v.a }, { a: p.b, b: v.b });
    else raccords.push({ a: p.a, b: v.b }, { a: p.b, b: v.a });
  }
  return { neufs, raccords };
}
/** Bâtit ces ponts. Là où il y en a déjà un, il prend le sol et la largeur du nouveau trait. Rend ceux qui sont neufs ou changés. */
export function batirPonts(etat: EtatJeu, voulus: readonly { a: Vec; b: Vec }[], largeurM: number, sol: string): { etat: EtatJeu; faits: PontPose[] } {
  const largeur = Math.max(LARGEUR_PONT.min, Math.min(LARGEUR_PONT.max, largeurM));
  const n = numeros(etat);
  let ponts = [...(etat.ponts ?? [])];
  const faits: PontPose[] = [];
  for (const { a, b } of voulus) {
    const la = ponts.filter((p) => meme(p, { a, b, largeur }));
    const [avant] = la;
    if (avant && la.length === 1 && avant.sol === sol && avant.largeur === largeur) continue;
    let neuf: PontPose;
    if (avant) neuf = { ...avant, sol, largeur };
    else { const id = n.id('pont'); neuf = { id, a, b, largeur, sol, graine: n.graine(id) }; }
    ponts = [...ponts.filter((p) => !la.includes(p)), neuf];
    faits.push(neuf);
  }
  return faits.length ? { etat: { ...etat, ponts, compteur: n.compteur }, faits } : { etat, faits };
}

/** Y a-t-il un sol peint au pied de cette tête de pont ? */
function tete(etat: EtatJeu, p: Vec, largeur: number): boolean {
  if (!pointChezSoi(etat, p, JEU)) return false;
  const r = Math.max(1, largeur / 2 + 0.25);
  const [x0, y0, x1, y1] = [p.x - r, p.y - r, p.x + r, p.y + r].map((v) => Math.floor(v / COTE_DALLE)) as [number, number, number, number];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (Math.hypot((x + 0.5) * COTE_DALLE - p.x, (y + 0.5) * COTE_DALLE - p.y) <= r && etat.dallages?.some((d) => contientCase(d.cases, x, y))) return true;
  }
  return false;
}
/** Sans les ponts qui n'ont plus de sol à l'une de leurs têtes, ou plus de rive à soi. Rend l'état lui-même s'ils tiennent tous. */
export function accorderPonts(etat: EtatJeu): EtatJeu {
  if (!etat.ponts) return etat;
  const bons = etat.ponts.filter((p) => tete(etat, p.a, p.largeur) && tete(etat, p.b, p.largeur));
  return bons.length === etat.ponts.length ? etat : avecTabliers(etat, bons);
}

export const sousTablier = (p: PontPose, q: Vec): boolean => { const x = projeter(q, p.a, p.b); return x.d <= p.largeur / 2 + 1e-9; };
/** Le pont au-dessus de ce point du monde, ou null. */
export const pontSous = (etat: EtatJeu, p: Vec): PontPose | null => (etat.ponts ? ([...etat.ponts].reverse().find((x) => sousTablier(x, p)) ?? null) : null);
/** Ponts que ces cases gomment : celles qui sont au-dessus de l'eau. */
export const pontsGommes = (etat: EtatJeu, cases: readonly Case[]): PontPose[] =>
  (etat.ponts ?? []).filter((p) => cases.some((c) => caseMouillee(etat, c) && sousTablier(p, { x: (c.x + 0.5) * COTE_DALLE, y: (c.y + 0.5) * COTE_DALLE })));
export const surfacePont = (p: Pick<PontPose, 'a' | 'b' | 'largeur'>): number => distance(p.a, p.b) * p.largeur;

/** Les ponts lisibles d'une sauvegarde, sans juger encore de leurs têtes. */
export function lirePonts(etat: EtatJeu, brut: unknown, identifier: (v: unknown) => string): { ponts: PontPose[]; abimes: boolean } {
  const liste = Array.isArray(brut) ? (brut as unknown[]) : [];
  const ponts = liste.flatMap((x): PontPose[] => {
    const p = x as Partial<PontPose> | null;
    if (typeof p !== 'object' || p === null || !estPoint(p.a) || !estPoint(p.b) || typeof p.sol !== 'string' || !Object.hasOwn(SOLS, p.sol) || !Number.isFinite(p.largeur)) return [];
    // Une route pouvait serpenter : son pont droit n'est jamais plus long.
    if (!carteDe(etat) || distance(p.a, p.b) > PONT_MAX + 1) return [];
    return [{ id: identifier(p.id), a: { x: p.a.x, y: p.a.y }, b: { x: p.b.x, y: p.b.y }, largeur: Math.max(LARGEUR_PONT.min, Math.min(LARGEUR_PONT.max, p.largeur!)), sol: p.sol, graine: Number.isFinite(p.graine) ? p.graine! : 1 }];
  });
  return { ponts, abimes: ponts.length !== liste.length || !Array.isArray(brut) };
}
