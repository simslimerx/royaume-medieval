import { SOLS, type Carte } from '../carte/contrat';
import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, TracePose } from '../jeu/contrat';
import { contoursMonde, segmentsMur, placerOuvertures, versMonde, carteDe, estRoute, empriseObjet, sauvagesDuBloc, type PlanMaison } from '../modele';
import { boiteMaison } from '../modele/etat';
import { contient, projeter } from '../modele/geometrie';
import { maisonsAutour, objetsAutour, tracesAutour } from '../modele/index-spatial';
import { rayonSauvage, sauvagesPres } from '../modele/monde';
import { segmentsTrace } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import { estDebout, estFait } from './bati';
import { MARCHE } from './donnees/travaux';
import type { Porte } from './portes';

/**
 * Où l'on peut marcher : une grille de 1 m, calculée par tuiles de 32 m à la première visite et gardée tant que rien n'y change.
 * Chaque case a un coût (0 : infranchissable) et un point de passage, d'ordinaire son centre, écarté des murs s'il le faut.
 * Les murs ne sont pas dans les cases : ce sont des traits, à n'importe quel angle, qu'aucun pas ne coupe.
 */
const T = 32;
/** Finesse des coûts rangés sur un octet. */
const FIN = 20;
/** Écart voulu entre un point de passage et un mur (m). */
const ECART_MUR = 0.25;
const PONT_LARGEUR_MIN = 0.75;
const COUT_SOL = SOLS.map((s) => Math.round(MARCHE[s] * FIN));

export type Mur = readonly [Vec, Vec];
/** Passage par une porte, d'une case à l'autre. */
export interface Lien {
  vers: number;
  points: readonly Vec[];
  longueur: number;
  porte: Porte;
}
interface Tuile {
  couts: Uint8Array;
  murs: readonly Mur[];
  /** Embrasures des portes : on ne les franchit que par leur passage (`liensDe`). */
  seuils: readonly Mur[];
  /** 1 : un mur passe assez près pour gêner un pas. */
  pres: Uint8Array | null;
  /** Points de passage écartés de leur centre, par indice dans la tuile. */
  points: Map<number, Vec>;
  de: readonly unknown[];
}
export interface Grille {
  etat: EtatJeu;
  carte: Carte;
  cote: number;
  nb: number;
  tuiles: (Tuile | undefined)[];
  anciennes: readonly (Tuile | undefined)[];
  liens: Map<number, Lien[]> | null;
  /** Régions réunies par les ponts. */
  unions: Map<number, number> | null;
}

const regions = new WeakMap<Carte, Int32Array>();
/** Régions de la carte où l'on circule à pied sans pont : un numéro par case, 0 pour l'eau et la montagne. Calculé une fois par carte. */
function regionsDe(carte: Carte): Int32Array {
  let r = regions.get(carte);
  if (r) return r;
  const { cote, sols } = carte;
  r = new Int32Array(cote * cote);
  const pile = new Int32Array(cote * cote);
  let n = 0;
  for (let i = 0; i < r.length; i++) {
    if (r[i] || !COUT_SOL[sols[i]!]) continue;
    r[i] = ++n;
    let haut = 0;
    pile[haut++] = i;
    while (haut) {
      const k = pile[--haut]!;
      const x = k % cote;
      const voir = (v: number): void => {
        if (r![v] || !COUT_SOL[sols[v]!]) return;
        r![v] = n;
        pile[haut++] = v;
      };
      if (x > 0) voir(k - 1);
      if (x < cote - 1) voir(k + 1);
      if (k >= cote) voir(k - cote);
      if (k < r.length - cote) voir(k + cote);
    }
  }
  regions.set(carte, r);
  return r;
}
/** Faux si l'eau ou la montagne séparent à coup sûr deux cases, ponts compris. Vrai ne promet rien : un mur ou un rocher peuvent encore gêner. */
export function peutEtreRelie(g: Grille, a: number, b: number): boolean {
  const r = regionsDe(g.carte);
  if (!r[a] || !r[b]) return true; // sur un pont
  if (!g.unions) {
    // Chaque pont réunit les régions de ses deux rives.
    const unions = (g.unions = new Map<number, number>());
    for (const t of g.etat.traces) {
      if (!t.ponts?.length || !estFait(g.etat, t.id)) continue;
      let premiere = 0;
      // Une route est d'un seul tenant, ponts compris : tout ce qu'elle touche communique.
      for (const [p, q] of segmentsTrace(t)) {
        const l = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y)));
        for (let i = 0; i <= l; i++) {
          const [x, y] = [Math.floor(p.x + ((q.x - p.x) * i) / l), Math.floor(p.y + ((q.y - p.y) * i) / l)];
          const n = dedans(g, x, y) ? r[y * g.cote + x]! : 0;
          if (!n) continue;
          if (!premiere) premiere = racine(unions, n);
          else if (racine(unions, n) !== racine(unions, premiere)) unions.set(racine(unions, n), racine(unions, premiere));
        }
      }
    }
  }
  return racine(g.unions, r[a]!) === racine(g.unions, r[b]!);
}
const racine = (u: ReadonlyMap<number, number>, n: number): number => {
  while (u.has(n)) n = u.get(n)!;
  return n;
};

let derniere: Grille | null = null;
/** La grille d'un état. Elle ne dépend que de l'état : la garder en mémoire ne change aucun résultat. */
export function grilleDe(etat: EtatJeu): Grille {
  const carte = carteDe(etat);
  if (!carte) throw new Error('La simulation ne marche que sur la carte.');
  const d = derniere;
  if (d && d.carte === carte && d.etat.maisons === etat.maisons && d.etat.exterieurs === etat.exterieurs && d.etat.traces === etat.traces && d.etat.carte!.sauvages === etat.carte!.sauvages && d.etat.simulation?.faits === etat.simulation?.faits && d.etat.simulation?.batis === etat.simulation?.batis) return d;
  const nb = Math.ceil(carte.cote / T);
  const meme = d?.carte === carte ? d : null;
  derniere = {
    etat, carte, cote: carte.cote, nb, tuiles: new Array<Tuile | undefined>(nb * nb), liens: null, unions: null,
    anciennes: meme ? meme.tuiles.map((t, i) => t ?? meme.anciennes[i]) : [],
  };
  return derniere;
}

/** Murs d'une maison dans le monde, portes ouvertes ; et ses portes. */
interface Bati {
  murs: readonly Mur[];
  seuils: readonly Mur[];
  /** Porte de chaque embrasure. */
  seuilsDe: readonly string[];
  portes: readonly { id: string; centre: Vec; normale: Vec }[];
}
const batis = new WeakMap<PlanMaison, Bati>();
export function batiDe(maison: PlanMaison): Bati {
  let b = batis.get(maison);
  if (b) return b;
  const segments = segmentsMur(maison);
  const portes = placerOuvertures(maison, segments).filter((o) => o.ouverture.type === 'porte');
  const murs: Mur[] = [];
  const seuils: Mur[] = [];
  const seuilsDe: string[] = [];
  for (const s of segments) {
    const l = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const en = (t: number): Vec => versMonde(maison, { x: s.a.x + ((s.b.x - s.a.x) * t) / l, y: s.a.y + ((s.b.y - s.a.y) * t) / l });
    // Un peu plus long que le mur : deux murs qui se rejoignent ne laissent pas de jour.
    let t = -0.05;
    for (const o of portes.filter((x) => x.segment === s).sort((x, y) => x.s - y.s)) {
      if (o.s - o.largeur / 2 > t) murs.push([en(t), en(o.s - o.largeur / 2)]);
      seuils.push([en(o.s - o.largeur / 2), en(o.s + o.largeur / 2)]);
      seuilsDe.push(o.ouverture.id);
      t = Math.max(t, o.s + o.largeur / 2);
    }
    if (l + 0.05 > t) murs.push([en(t), en(l + 0.05)]);
  }
  const o = versMonde(maison, { x: 0, y: 0 });
  b = {
    murs,
    seuils,
    seuilsDe,
    portes: portes.map((x) => {
      const n = versMonde(maison, x.segment.normale);
      return { id: x.ouverture.id, centre: versMonde(maison, x.centre), normale: { x: n.x - o.x, y: n.y - o.y } };
    }),
  };
  batis.set(maison, b);
  return b;
}
/** Peut-on entrer ? */
export const aUnePorte = (maison: PlanMaison): boolean => batiDe(maison).portes.length > 0;

const sens = (a: Vec, b: Vec, c: Vec): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const croise = (a: Vec, b: Vec, [c, d]: Mur): boolean => {
  if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) return false;
  return sens(a, b, c) * sens(a, b, d) <= 0 && sens(c, d, a) * sens(c, d, b) <= 0;
};

const bordTrace = (t: TracePose, p: Vec): number => Math.min(...segmentsTrace(t).map(([a, b]) => projeter(p, a, b).d));
/** Distance du point à la partie d'une route qui est un pont (Infinity sinon). */
function distancePont(t: TracePose, p: Vec): number {
  let s = 0;
  let d = Infinity;
  for (const [a, b] of segmentsTrace(t)) {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    for (const pont of t.ponts ?? []) {
      const [u, v] = [Math.max(0, pont.debut - 0.5 - s), Math.min(l, pont.fin + 0.5 - s)];
      if (l === 0 || u >= v) continue;
      const en = (k: number): Vec => ({ x: a.x + ((b.x - a.x) * k) / l, y: a.y + ((b.y - a.y) * k) / l });
      d = Math.min(d, projeter(p, en(u), en(v)).d);
    }
    s += l;
  }
  return d;
}

function dependances(g: Grille, tx: number, ty: number): unknown[] {
  const { etat } = g;
  const r: unknown[] = [etat.maisons, etat.exterieurs, etat.traces, etat.simulation?.faits, etat.simulation?.batis];
  for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) r.push(x < 0 || y < 0 ? null : sauvagesDuBloc(etat, x, y));
  // Hors de la carte, le modèle rend chaque fois une liste neuve et vide.
  return r.map((v, i) => (i > 4 && Array.isArray(v) && !v.length ? null : v));
}

function tuile(g: Grille, tx: number, ty: number): Tuile {
  const k = ty * g.nb + tx;
  const connue = g.tuiles[k];
  if (connue) return connue;
  const de = dependances(g, tx, ty);
  const avant = g.anciennes[k];
  const t = avant && avant.de.every((v, i) => v === de[i]) ? avant : fabriquer(g, tx, ty, de);
  g.tuiles[k] = t;
  return t;
}

function fabriquer(g: Grille, tx: number, ty: number, de: readonly unknown[]): Tuile {
  const { etat, carte, cote } = g;
  const [x0, y0] = [tx * T, ty * T];
  const b = { x0, y0, x1: x0 + T, y1: y0 + T };
  const couts = new Uint8Array(T * T);
  for (let j = 0; j < T && y0 + j < cote; j++) for (let i = 0; i < T && x0 + i < cote; i++) couts[j * T + i] = COUT_SOL[carte.sols[(y0 + j) * cote + x0 + i]!]!;
  const autour = (p: { x0: number; y0: number; x1: number; y1: number }, f: (i: number, c: Vec) => void): void => {
    for (let y = Math.max(y0, Math.floor(p.y0)); y < Math.min(y0 + T, cote, Math.ceil(p.y1)); y++) for (let x = Math.max(x0, Math.floor(p.x0)); x < Math.min(x0 + T, cote, Math.ceil(p.x1)); x++) f((y - y0) * T + x - x0, { x: x + 0.5, y: y + 0.5 });
  };
  const boiteDe = (pts: readonly Vec[], m: number): { x0: number; y0: number; x1: number; y1: number } => ({
    x0: Math.min(...pts.map((p) => p.x)) - m, y0: Math.min(...pts.map((p) => p.y)) - m, x1: Math.max(...pts.map((p) => p.x)) + m, y1: Math.max(...pts.map((p) => p.y)) + m,
  });
  const traces = tracesAutour(etat, b).filter((t) => estFait(etat, t.id));
  for (const t of traces) {
    const f = ficheExterieur(t.type);
    if (f?.mode !== 'trace' || f.categorie !== 'cloture') continue;
    autour(boiteDe(t.trace, 1), (i, c) => { if (bordTrace(t, c) < 0.5) couts[i] = Math.min(255, couts[i]! * MARCHE.cloture); });
  }
  for (const t of traces) {
    const f = ficheExterieur(t.type);
    if (f?.mode !== 'trace' || !estRoute(t.type)) continue;
    const demi = Math.max(PONT_LARGEUR_MIN, f.largeur / 2);
    autour(boiteDe(t.trace, demi), (i, c) => {
      if (couts[i] ? bordTrace(t, c) <= demi : distancePont(t, c) <= demi) couts[i] = Math.round(MARCHE.route * FIN);
    });
  }
  for (const s of sauvagesPres(etat, b, 4)) {
    if (s.sorte !== 'rocher') continue;
    const r = rayonSauvage(s);
    autour({ x0: s.x - r, y0: s.y - r, x1: s.x + r, y1: s.y + r }, (i, c) => { if (Math.hypot(c.x - s.x, c.y - s.y) < r) couts[i] = 0; });
  }
  for (const e of objetsAutour(etat, b)) {
    if (!estFait(etat, e.id)) continue;
    const forme = empriseObjet(e);
    if (forme) autour(boiteDe(forme, 0), (i, c) => { if (contient(forme, c)) couts[i] = 0; });
  }
  const maisons = maisonsAutour(etat, b, 2).filter((m) => {
    const k = boiteMaison(m);
    return estDebout(etat, m) && k.x0 < b.x1 + 2 && k.x1 > b.x0 - 2 && k.y0 < b.y1 + 2 && k.y1 > b.y0 - 2;
  });
  const murs = maisons.flatMap((m) => batiDe(m).murs);
  const seuils = maisons.flatMap((m) => batiDe(m).seuils);
  const points = new Map<number, Vec>();
  if (!murs.length) return { couts, murs, seuils, pres: null, points, de };
  for (const m of maisons) {
    for (const c of contoursMonde(m)) autour(boiteDe(c, 0), (i, p) => { if (couts[i] && contient(c, p)) couts[i] = MARCHE.dedans * FIN; });
  }
  const pres = new Uint8Array(T * T);
  const tous = [...murs, ...seuils];
  autour(b, (i, c) => {
    const voisins = tous.filter(([p, q]) => projeter(c, p, q).d < 1.6);
    if (!voisins.length) return;
    pres[i] = 1;
    const ecart = (p: Vec): number => Math.min(...voisins.map(([u, v]) => projeter(p, u, v).d));
    let mieux = ecart(c);
    if (mieux >= ECART_MUR) return;
    let choix = c;
    for (const [dx, dy] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]] as const) {
      const p = { x: c.x + dx, y: c.y + dy };
      const e = ecart(p);
      if (e > mieux + 1e-9) [mieux, choix] = [e, p];
    }
    points.set(i, choix);
  });
  return { couts, murs, seuils, pres, points, de };
}

const dedans = (g: Grille, x: number, y: number): boolean => x >= 0 && y >= 0 && x < g.cote && y < g.cote;
/** Coût de marche d'une case, 0 si on n'y passe pas. */
export function coutCase(g: Grille, x: number, y: number): number {
  if (!dedans(g, x, y)) return 0;
  const t = g.tuiles[(y >> 5) * g.nb + (x >> 5)] ?? tuile(g, x >> 5, y >> 5);
  return t.couts[((y & 31) << 5) | (x & 31)]! / FIN;
}
export const coutEn = (g: Grille, p: Vec): number => coutCase(g, Math.floor(p.x), Math.floor(p.y));
export function pointCase(g: Grille, x: number, y: number): Vec {
  return tuile(g, x >> 5, y >> 5).points.get(((y & 31) << 5) | (x & 31)) ?? { x: x + 0.5, y: y + 0.5 };
}
export function presDunMur(g: Grille, x: number, y: number): boolean {
  return dedans(g, x, y) && tuile(g, x >> 5, y >> 5).pres?.[((y & 31) << 5) | (x & 31)] === 1;
}
/** Aucun mur ni porte entre deux points proches ? `parPorte` : une porte ne compte pas (on est en train de la franchir). */
export function voieLibre(g: Grille, a: Vec, b: Vec, parPorte = false): boolean {
  if (!g.etat.maisons.length) return true;
  const borne = (v: number): number => Math.max(0, Math.min(g.nb - 1, Math.floor(v / T)));
  for (let y = borne(Math.min(a.y, b.y)); y <= borne(Math.max(a.y, b.y)); y++) {
    for (let x = borne(Math.min(a.x, b.x)); x <= borne(Math.max(a.x, b.x)); x++) {
      const t = tuile(g, x, y);
      if (t.murs.some((m) => croise(a, b, m)) || (!parPorte && t.seuils.some((m) => croise(a, b, m)))) return false;
    }
  }
  return true;
}

const auSec = (g: Grille, a: Vec, b: Vec): boolean => [0, 0.25, 0.5, 0.75].every((t) => coutEn(g, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) > 0);
/** La porte dont un pas franchit l'embrasure, s'il y en a une. */
export function porteFranchie(g: Grille, a: Vec, b: Vec): Porte | null {
  for (const m of maisonsAutour(g.etat, { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) }, 1)) {
    if (!estDebout(g.etat, m)) continue;
    const i = batiDe(m).seuils.findIndex((s) => croise(a, b, s));
    if (i >= 0) return { maisonId: m.id, ouvertureId: batiDe(m).seuilsDe[i]! };
  }
  return null;
}
/** Une porte à portée de main d'un point. */
export function porteProche(g: Grille, p: Vec, rayon = 0.75): { porte: Porte; centre: Vec } | null {
  for (const m of maisonsAutour(g.etat, { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, 1)) {
    if (!estDebout(g.etat, m)) continue;
    const x = batiDe(m).portes.find((o) => Math.hypot(o.centre.x - p.x, o.centre.y - p.y) <= rayon);
    if (x) return { porte: { maisonId: m.id, ouvertureId: x.id }, centre: x.centre };
  }
  return null;
}
/** Les passages de portes, par case de départ. */
export function liensDe(g: Grille): Map<number, Lien[]> {
  if (g.liens) return g.liens;
  const liens = new Map<number, Lien[]>();
  const ajouter = (de: number, l: Lien): void => void (liens.get(de)?.push(l) ?? liens.set(de, [l]));
  for (const m of g.etat.maisons) {
    if (!estDebout(g.etat, m)) continue;
    for (const { id, centre, normale } of batiDe(m).portes) {
      const seuil = (s: number): { p: Vec; k: number; q: Vec } | null => {
        const p = { x: centre.x + normale.x * s, y: centre.y + normale.y * s };
        const c = caseVisible(g, p, 1);
        return c && voieLibre(g, centre, p, true) && auSec(g, p, pointCase(g, c.x, c.y)) ? { p, k: c.y * g.cote + c.x, q: pointCase(g, c.x, c.y) } : null;
      };
      const [a, b] = [seuil(0.45), seuil(-0.45)];
      if (!a || !b || a.k === b.k) continue;
      const porte = { maisonId: m.id, ouvertureId: id };
      const longueur = 0.9 + MARCHE.porte + Math.hypot(a.p.x - a.q.x, a.p.y - a.q.y) + Math.hypot(b.p.x - b.q.x, b.p.y - b.q.y);
      ajouter(a.k, { vers: b.k, points: [a.p, centre, b.p], longueur, porte });
      ajouter(b.k, { vers: a.k, points: [b.p, centre, a.p], longueur, porte });
    }
  }
  return (g.liens = liens);
}

/** Case franchissable la plus proche dont on voit le point de passage depuis `p`, à `rayon` cases au plus. */
export function caseVisible(g: Grille, p: Vec, rayon: number): { x: number; y: number } | null {
  const [cx, cy] = [Math.floor(p.x), Math.floor(p.y)];
  let mieux: { x: number; y: number } | null = null;
  let d = Infinity;
  for (let y = cy - rayon; y <= cy + rayon; y++) {
    for (let x = cx - rayon; x <= cx + rayon; x++) {
      if (!coutCase(g, x, y)) continue;
      const q = pointCase(g, x, y);
      const e = Math.hypot(q.x - p.x, q.y - p.y);
      if (e < d - 1e-9 && voieLibre(g, p, q)) [mieux, d] = [{ x, y }, e];
    }
  }
  return mieux;
}
/** Case franchissable la plus proche, murs ou pas : pour quelqu'un sur qui l'on vient de poser quelque chose. */
export function caseLibre(g: Grille, p: Vec, rayon = 60): Vec | null {
  const [cx, cy] = [Math.floor(p.x), Math.floor(p.y)];
  for (let r = 0; r <= rayon; r++) {
    let mieux: Vec | null = null;
    let d = Infinity;
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x += y === cy - r || y === cy + r ? 1 : Math.max(1, 2 * r)) {
        if (!coutCase(g, x, y)) continue;
        const q = pointCase(g, x, y);
        const e = Math.hypot(q.x - p.x, q.y - p.y);
        if (e < d) [mieux, d] = [q, e];
      }
    }
    if (mieux) return mieux;
  }
  return null;
}
