import { ficheExterieur } from '../../donnees/exterieur';
import { hacher } from '../alea';
import { creerCanevas } from '../canevas';
import type { Vec } from '../contrat';
import { ajouter } from '../encre';
import { type Boite, boite, rectangle } from '../formes';
import { PALETTE, alpha, melanger } from '../palette';
import { motifNeige, neigeSur } from './neige';
import type { DemandeTrace } from './registre';
import { type Axe, axeDe, bordChaussee, bout, decale } from './routes-geometrie';
import { DALLAGE, GRAINE, type Galet, PAS_GALETS, type Route, type Touffe, decrireRoute, formeGalet, galet, peindreFond, peindreGalets, peindrePassage, peindrePaves, peindreTouffes, trainer } from './routes-matieres';
import type { Etat } from './saisons';

/**
 * Croisements et raccords de routes : les matières se mêlent peu à peu, pierre par pierre.
 *
 * Chaque route voisine a, en tout point, un POIDS qui faiblit avec la distance à son axe. Rapportés les uns aux autres,
 * ces poids donnent la part de chaque matière. Un pavé, un caillou, une touffe est gardé entier ou pas du tout, selon
 * cette part et son propre tirage ; seuls les fonds de terre, les ornières et la neige se fondent en douceur.
 *
 * L'image d'un point ne dépend que des routes qui passent là, jamais de celle qu'on est en train de peindre : deux
 * routes qui se croisent peignent toutes deux LE MÊME carrefour, et l'ordre des tracés ne change rien. Pour cela, chaque
 * matière reste ancrée sur l'origine de sa propre route (`ancre`), et les routes sont rangées par un ordre à elles.
 */

type Ctx = CanvasRenderingContext2D;

/** Une route n'agit plus au-delà de cette part de sa largeur, comptée depuis son axe. */
const ETENDUE = 1.6;
/** Distance (m) à laquelle une autre route peut encore changer le dessin : à donner dans `voisins`. */
export const PORTEE_CARREFOUR = 10;
/** Débord de la chaussée aux coins d'un carrefour. */
const EVASEMENT = 0.38;
const PAS_MASQUE = 0.16;

const borne = (x: number): number => Math.max(0, Math.min(1, x));
const rampe = (a: number, b: number, x: number): number => {
  const t = borne((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

interface Passante {
  r: Route;
  /** Origine de son repère, dans celui de la route peinte. */
  o: Vec;
  /** Son axe, dans le repère de la route peinte. */
  pts: Vec[];
  portee: number;
  /** Bouts (début, fin) qui rejoignent une autre route. */
  joints: [boolean, boolean];
  moi: boolean;
}

/** Distance à un axe ; `horsBout` : le point est au-delà d'une extrémité. */
function distance(pts: readonly Vec[], p: Vec, de = 0, a = pts.length - 1): { d: number; horsBout: boolean } {
  let mieux = Infinity;
  let horsBout = false;
  for (let i = de; i < a; i++) {
    const [u, v] = [pts[i]!, pts[i + 1]!];
    const [dx, dy] = [v.x - u.x, v.y - u.y];
    const t = ((p.x - u.x) * dx + (p.y - u.y) * dy) / (dx * dx + dy * dy || 1);
    const k = borne(t);
    const q = (u.x + dx * k - p.x) ** 2 + (u.y + dy * k - p.y) ** 2;
    if (q < mieux) {
      mieux = q;
      horsBout = (i === 0 && t < 0) || (i === pts.length - 2 && t > 1);
    }
  }
  return { d: Math.sqrt(mieux), horsBout };
}

/** Ordre propre aux routes, le même vu de chacune : la matière la plus noble en dernier, donc par-dessus. */
function comparer(a: Passante, b: Passante): number {
  const ecart = (x: number, y: number): number => (Math.abs(x - y) < 0.004 ? 0 : x - y);
  const [p, q] = [a.pts[0]!, b.pts[0]!];
  return a.r.rang - b.r.rang || a.r.modele - b.r.modele || a.r.graine - b.r.graine || ecart(p.x, q.x) || ecart(p.y, q.y) || a.pts.length - b.pts.length;
}

/** Direction d'une route à l'un de ses bouts, vers le dehors. */
function sortie(pts: readonly Vec[], fin: boolean): Vec {
  const [a, b] = fin ? [pts[pts.length - 2]!, pts[pts.length - 1]!] : [pts[1]!, pts[0]!];
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
}

export interface Carrefour {
  route: Route;
  /** Plages de points de l'axe peintes comme une route seule. */
  libres: [number, number][];
  /** Retire les bords de cette route de l'autre côté d'un raccord bout à bout : chacune garde sa moitié. */
  couper(ctx: Ctx): void;
  /** Peint les carrefours ; `troncon` : seulement ceux qui touchent ces points de l'axe. */
  peindre(ctx: Ctx, etat: Etat | null, nuit: number, troncon: readonly [number, number] | null): void;
}

interface Parts {
  /** Part de chaque route, somme 1 ; et distance à son axe. */
  part: number[];
  d: number[];
}

export function creerCarrefour(demande: DemandeTrace, axe: Axe): Carrefour | null {
  const cadre = boite(axe.pts);
  const pres = (b: Boite): boolean => b.x0 - PORTEE_CARREFOUR < cadre.x1 && b.x1 + PORTEE_CARREFOUR > cadre.x0 && b.y0 - PORTEE_CARREFOUR < cadre.y1 && b.y1 + PORTEE_CARREFOUR > cadre.y0;
  const passante = (type: string, a: Axe, o: Vec, largeur: number, graine: number, modele: number, moi: boolean): Passante => ({
    r: decrireRoute(type, a, largeur, graine, modele), o, pts: moi ? a.pts : a.pts.map((p) => ({ x: p.x + o.x, y: p.y + o.y })), portee: largeur * ETENDUE, joints: [false, false], moi,
  });
  const routes = [passante(demande.type, axe, { x: 0, y: 0 }, demande.fiche.largeur, demande.graine, demande.modele, true)];
  for (const v of demande.voisins ?? []) {
    const fiche = ficheExterieur(v.type);
    if (fiche?.mode !== 'trace' || !fiche.route || v.trace.length < 2 || !pres(boite(v.trace))) continue;
    const o = v.ancre ?? v.trace[0]!;
    const propre = v.trace.map((p) => ({ x: p.x - o.x, y: p.y - o.y })).filter((p, i, t) => i === 0 || Math.hypot(p.x - t[i - 1]!.x, p.y - t[i - 1]!.y) > 0.01);
    const ferme = !!v.ferme && propre.length > 2;
    if (ferme && Math.hypot(propre[0]!.x - propre[propre.length - 1]!.x, propre[0]!.y - propre[propre.length - 1]!.y) < 0.01) propre.pop();
    if (propre.length > 1) routes.push(passante(v.type, axeDe({ trace: propre, ferme }, fiche.largeur), o, fiche.largeur, v.graine, v.modele, false));
  }
  if (routes.length < 2) return null;
  routes.sort(comparer);
  const n = routes.length;
  const moi = routes.findIndex((r) => r.moi);

  // Où les routes se touchent, deux à deux.
  const contacts = new Map<number, Vec[]>();
  const paire = (i: number, j: number): number => Math.min(i, j) * n + Math.max(i, j);
  const abouts = new Set<number>();
  const coupes: Vec[][] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const [a, b] = [routes[i]!, routes[j]!];
      const seuil = a.r.w + b.r.w - 0.3;
      const [ba, bb] = [boite(a.pts), boite(b.pts)];
      if (ba.x0 - seuil > bb.x1 || ba.x1 + seuil < bb.x0 || ba.y0 - seuil > bb.y1 || ba.y1 + seuil < bb.y0) continue;
      const c = a.pts.filter((p) => distance(b.pts, p).d < seuil);
      if (c.length) contacts.set(paire(i, j), c);
    }
  }
  if (![...contacts.keys()].some((k) => Math.floor(k / n) === moi || k % n === moi)) return null;

  // Bouts qui rejoignent une route : arrondi effacé, et largeur commune si les deux routes se suivent.
  routes.forEach((a, i) => {
    if (a.r.axe.ferme) return;
    const { axe: ax, w } = a.r;
    const N = ax.pts.length - 1;
    for (const [k, fin] of [[0, false], [1, true]] as const) {
      const e = a.pts[fin ? N : 0]!;
      const larges: number[] = [];
      routes.forEach((b, j) => {
        if (i === j || !contacts.has(paire(i, j)) || distance(b.pts, e).d > b.r.w + 0.2) return;
        a.joints[k] = true;
        if (!b.r.axe.ferme && Math.min(...[b.pts[0]!, b.pts[b.pts.length - 1]!].map((q) => Math.hypot(q.x - e.x, q.y - e.y))) < 1.2) {
          larges.push(b.r.w);
          abouts.add(paire(i, j));
          if (i !== moi) return;
          // Bissectrice des deux routes, au milieu de leurs bouts.
          const finB = Math.hypot(b.pts[0]!.x - e.x, b.pts[0]!.y - e.y) > Math.hypot(b.pts[b.pts.length - 1]!.x - e.x, b.pts[b.pts.length - 1]!.y - e.y);
          const [u, v] = [sortie(a.pts, fin), sortie(b.pts, finB)];
          const eB = b.pts[finB ? b.pts.length - 1 : 0]!;
          const l = Math.hypot(u.x - v.x, u.y - v.y);
          if (l < 0.2) return;
          const [nx, ny] = [(u.x - v.x) / l, (u.y - v.y) / l];
          const [cx, cy] = [(e.x + eB.x) / 2 + nx * 0.01, (e.y + eB.y) / 2 + ny * 0.01];
          coupes.push([[0, -4], [4, -4], [4, 4], [0, 4]].map(([s, t]) => ({ x: cx + nx * s! - ny * t!, y: cy + ny * s! + nx * t! })));
        }
      });
      if (!a.joints[k]) continue;
      ax.bouts ??= [0.8, 0.8];
      ax.bouts[k] = larges.length ? 1 : 0.35;
      if (!larges.length) continue;
      const vise = (w + larges.reduce((t, l) => t + l, 0)) / (larges.length + 1) - w;
      ax.ecart ??= ax.pts.map(() => 0);
      let s = 0;
      for (let q = 0; q <= N; q++) {
        const u = fin ? N - q : q;
        if (q) s += Math.hypot(a.pts[u]!.x - a.pts[fin ? u + 1 : u - 1]!.x, a.pts[u]!.y - a.pts[fin ? u + 1 : u - 1]!.y);
        ax.ecart[u]! += vise * (1 - rampe(0, 4.5, s));
      }
    }
    // Les pavés gardent leurs caniveaux au bord : ils suivent la nouvelle largeur.
    if (ax.ecart) a.r = { ...decrireRoute(a.r.type, ax, w * 2, a.r.graine, a.r.modele) };
  });

  // Chez soi : la chaussée s'évase aux coins, côté par côté, pour couvrir les bords des deux routes.
  const ma = routes[moi]!;
  const A = ma.r.axe;
  const N = A.pts.length - 1;
  A.evase = [1, -1].map((s) => decale(A, () => s * ma.r.w).map((p) =>
    routes.reduce((max, b, j) => {
      if (j === moi || !contacts.has(paire(moi, j)) || abouts.has(paire(moi, j))) return max;
      const { d, horsBout } = distance(b.pts, p);
      return Math.max(max, (1 - rampe(b.r.w, b.r.w + 0.95, horsBout ? d * 1.7 : d)) * (ma.r.retrait + EVASEMENT));
    }, 0),
  )) as [number[], number[]];

  /** Segments de chaque axe utiles autour d'une boîte. */
  const utiles = (b: Boite): ({ de: number; a: number }[] | null)[] => routes.map((r) => {
    const m = r.portee + 0.5;
    const res: { de: number; a: number }[] = [];
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const [u, v] = [r.pts[i]!, r.pts[i + 1]!];
      if (Math.max(u.x, v.x) < b.x0 - m || Math.min(u.x, v.x) > b.x1 + m || Math.max(u.y, v.y) < b.y0 - m || Math.min(u.y, v.y) > b.y1 + m) continue;
      const der = res[res.length - 1];
      if (der?.a === i) der.a = i + 1;
      else res.push({ de: i, a: i + 1 });
    }
    return res.length ? res : null;
  });

  /** Part de chaque matière en un point. Ne dépend que des routes, pas de celle qu'on peint. */
  const partsEn = (p: Vec, segs: ReturnType<typeof utiles>): Parts => {
    const d = routes.map((r, i) => (segs[i] ? Math.min(...segs[i]!.map((s) => distance(r.pts, p, s.de, s.a).d)) : Infinity));
    let ici = d.flatMap((x, i) => (x < routes[i]!.r.w ? [i] : []));
    if (!ici.length) {
      let m = 0;
      for (let i = 1; i < n; i++) if (d[i]! - routes[i]!.r.w < d[m]! - routes[m]!.r.w) m = i;
      ici = [m];
    }
    const part = d.map((x, j) => {
      if (x >= routes[j]!.portee) return 0;
      const force = (1 - rampe(0, 1, x / routes[j]!.portee)) ** 1.3;
      if (ici.includes(j)) return force;
      let pres = 0;
      for (const i of ici) for (const c of contacts.get(paire(i, j)) ?? []) pres = Math.max(pres, 1 - rampe(6, 9.5, Math.hypot(c.x - p.x, c.y - p.y)));
      return force * pres;
    });
    // Un point perdu dans l'évasement, loin de tout axe, reste à la route la plus proche.
    const somme = part.reduce((t, x) => t + x, 0);
    return somme > 1e-6 ? { part: part.map((x) => x / somme), d } : { part: part.map((_, i) => (i === ici[0] ? 1 : 0)), d };
  };

  // Morceaux de l'axe où une autre matière se montre.
  const melee: boolean[] = Array.from({ length: N }, () => false);
  const segsTout = utiles(cadre);
  for (let i = 0; i <= N; i++) {
    const [p, m] = [A.pts[i]!, A.normales[i]!];
    if (!routes.some((b, j) => j !== moi && contacts.has(paire(moi, j)) && distance(b.pts, p).d < b.portee + ma.r.w + 0.6)) continue;
    const mele = [-1, -0.5, 0, 0.5, 1].some((k) => partsEn({ x: p.x + m.x * k * ma.r.w, y: p.y + m.y * k * ma.r.w }, segsTout).part[moi]! < 0.9985);
    if (mele) for (let k = Math.max(0, i - 2); k < Math.min(N, i + 2); k++) melee[k] = true;
  }
  const plages = (vrai: boolean): [number, number][] => {
    const res: [number, number][] = [];
    for (let i = 0; i < N; i++) {
      if (melee[i] !== vrai) continue;
      const der = res[res.length - 1];
      if (der?.[1] === i) der[1] = i + 1;
      else res.push([i, i + 1]);
    }
    return res;
  };
  // Là où les deux dessins se relaient, ils sont identiques : ils se recouvrent d'un cran.
  const libres = plages(false).map(([a, b]): [number, number] => [Math.max(0, a - 1), Math.min(N, b + 1)]);
  const zones = plages(true).flatMap(([a, b]) => {
    const res: [number, number][] = [];
    for (let i = a; i < b; i += 10) {
      const j = b - i < 14 ? b : i + 10;
      res.push([i, Math.min(b, j + (j < b ? 1 : 0))]);
      if (j === b) break;
    }
    return res;
  }).map(([a, b]) => {
    const bord = bordChaussee(A, ma.r.w - ma.r.retrait, ma.r.ondule);
    const [g, d] = [bord(1), bord(-1)];
    const G = (i: number): number => g(i) + A.evase![0][i]!;
    const D = (i: number): number => d(i) - A.evase![1][i]!;
    const forme = [
      ...decale(A, G, a, b), ...(b === N && !A.ferme ? bout(A, true, G(N)) : []),
      ...decale(A, D, a, b).reverse(), ...(a === 0 && !A.ferme ? bout(A, false, G(0)) : []),
    ];
    const bf = boite(forme);
    return { a, b, forme, boite: { x0: bf.x0 - 0.05, y0: bf.y0 - 0.05, x1: bf.x1 + 0.05, y1: bf.y1 + 0.05 } };
  });

  /** Ce qui reste, dans une zone : calculé une fois, repeint à chaque image. */
  type Reste = ReturnType<typeof trier>;
  const restes = new Map<number, Reste>();
  function trier(b: Boite) {
    const segs = utiles(b);
    const presentes = routes.flatMap((r, i) => (segs[i] ? [{ r, i }] : []));
    // Parts sur une grille, pour les fonds, les ornières et la neige.
    const X0 = Math.floor(b.x0 / PAS_MASQUE) - 1;
    const Y0 = Math.floor(b.y0 / PAS_MASQUE) - 1;
    const l = Math.ceil(b.x1 / PAS_MASQUE) + 1 - X0;
    const h = Math.ceil(b.y1 / PAS_MASQUE) + 1 - Y0;
    const grille = Array.from({ length: l * h }, (_, k) => partsEn({ x: (X0 + (k % l) + 0.5) * PAS_MASQUE, y: (Y0 + Math.floor(k / l) + 0.5) * PAS_MASQUE }, segs).part);

    /** Cet élément de la route `i` est-il là ? `t` : son tirage ; `r` : son rayon s'il ne doit pas être coupé par un bord. */
    const garder = (i: number, p: Vec, t: number, r = 0): boolean => {
      const { part, d } = partsEn(p, segs);
      const s = part[i]!;
      if (s > 0.999) return true;
      if (s <= 0.004) return false;
      if (r && d[i]! > routes[i]!.r.w && !routes.some((q, j) => d[j]! + r < q.r.w - 0.2)) return false;
      // Entre deux routes de même matière, l'une prend la place exacte que l'autre laisse ; sinon les pierres s'espacent.
      const meme = part.flatMap((x, j) => (x > 0.004 && routes[j]!.r.rang === routes[i]!.r.rang ? [j] : []));
      const autre = part.reduce((q, x, j) => (routes[j]!.r.rang === routes[i]!.r.rang ? q : q + x), 0);
      const h2 = meme.indexOf(i) & 1 ? 1 - t : t;
      return s * (1 + 0.18 * borne(autre * 3)) > 0.5 + (h2 - 0.5) * (meme.length > 1 ? 0.3 + 0.7 * autre : 1);
    };

    const galets = presentes.flatMap(({ r, i }) => {
      if (r.r.rang !== 1) return [];
      const liste: Galet[] = [];
      for (let u = Math.floor((b.x0 - r.o.x) / PAS_GALETS) - 1; u * PAS_GALETS < b.x1 - r.o.x + 0.1; u++) {
        for (let v = Math.floor((b.y0 - r.o.y) / PAS_GALETS) - 1; v * PAS_GALETS < b.y1 - r.o.y + 0.1; v++) {
          const q = galet(u, v);
          if (garder(i, { x: q.x + r.o.x, y: q.y + r.o.y }, hacher(u, v, 911))) liste.push(formeGalet(u, v, q));
        }
      }
      return [{ r, liste }];
    });
    const touffes = presentes.flatMap(({ r, i }) => {
      const liste: Touffe[] = r.r.touffes.filter((q, k) => {
        const p = { x: q.x + r.o.x, y: q.y + r.o.y };
        return p.x > b.x0 - 0.1 && p.x < b.x1 + 0.1 && p.y > b.y0 - 0.1 && p.y < b.y1 + 0.1 && garder(i, p, 0.35 + 0.65 * hacher(k, r.r.graine, 912));
      });
      return liste.length ? [{ r, liste }] : [];
    });
    // Pavés : les plus nobles d'abord, et jamais deux pierres l'une sur l'autre.
    const posees: Vec[] = [];
    const paves = [...presentes].reverse().flatMap(({ r, i }) => {
      if (r.r.rang !== 2) return [];
      const T = DALLAGE.taille;
      const cellules: Vec[][] = [];
      const miennes: Vec[] = [];
      for (let u = Math.floor((b.x0 - r.o.x - 1) / T); u * T < b.x1 - r.o.x + 1; u++) {
        for (let v = Math.floor((b.y0 - r.o.y - 1) / T); v * T < b.y1 - r.o.y + 1; v++) {
          const pts = cellule(u, v);
          if (!pts) continue;
          const c = pts.reduce((q, p) => ({ x: q.x + (p.x * T) / pts.length, y: q.y + (p.y * T) / pts.length }), { x: r.o.x, y: r.o.y });
          if (!garder(i, c, hacher(u, v, 913), 0.2) || posees.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < 0.29)) continue;
          cellules.push(pts.map((p) => ({ x: p.x * T, y: p.y * T })));
          miennes.push(c);
        }
      }
      posees.push(...miennes);
      return cellules.length ? [{ r, cellules }] : [];
    }).reverse();
    return { presentes, grille, X0, Y0, l, h, galets, touffes, paves };
  }

  const peindreZone = (ctx: Ctx, k: number, etat: Etat | null, nuit: number): void => {
    const { forme, boite: b } = zones[k]!;
    const m = ctx.getTransform();
    const coins = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(([x, y]) => [m.a * x! + m.c * y! + m.e, m.b * x! + m.d * y! + m.f] as const);
    const px = Math.max(0, Math.floor(Math.min(...coins.map((c) => c[0]))));
    const py = Math.max(0, Math.floor(Math.min(...coins.map((c) => c[1]))));
    const larg = Math.min(ctx.canvas.width, Math.ceil(Math.max(...coins.map((c) => c[0])))) - px;
    const haut = Math.min(ctx.canvas.height, Math.ceil(Math.max(...coins.map((c) => c[1])))) - py;
    if (larg <= 0 || haut <= 0) return;
    let z = restes.get(k);
    if (!z) restes.set(k, (z = trier(b)));
    const { presentes, grille, X0, Y0, l, h } = z;
    const ouvrir = (nom: number): Ctx => {
      const c = brouillon(nom, larg, haut);
      c.setTransform(m.a, m.b, m.c, m.d, m.e - px, m.f - py);
      c.lineCap = c.lineJoin = 'round';
      return c;
    };
    const carre = rectangle((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.x1 - b.x0, b.y1 - b.y0);
    const K = ouvrir(0);
    /** Peint dans le repère d'une route. */
    const chez = (c: Ctx, r: Passante, f: (poly: Vec[]) => void): void => {
      c.save();
      c.translate(r.o.x, r.o.y);
      f(carre.map((p) => ({ x: p.x - r.o.x, y: p.y - r.o.y })));
      c.restore();
    };
    /** Peint à part, ne garde que ce que dit `force` sur la grille, et pose le tout. */
    const fondre = (r: Passante, force: (part: number[], k: number) => number, f: (c: Ctx, poly: Vec[]) => void): void => {
      const valeurs = grille.map((q, i) => borne(force(q, i)));
      if (!valeurs.some((v) => v > 0.004)) return;
      if (valeurs.every((v) => v > 0.997)) return chez(K, r, (poly) => f(K, poly));
      const T = ouvrir(1);
      chez(T, r, (poly) => f(T, poly));
      const M = brouillon(2, l, h);
      const image = M.getImageData(0, 0, l, h);
      valeurs.forEach((v, i) => (image.data[i * 4 + 3] = v * 255));
      M.putImageData(image, 0, 0);
      T.globalCompositeOperation = 'destination-in';
      T.imageSmoothingEnabled = true;
      T.drawImage(M.canvas, 0, 0, l, h, X0 * PAS_MASQUE, Y0 * PAS_MASQUE, l * PAS_MASQUE, h * PAS_MASQUE);
      K.save();
      K.setTransform(1, 0, 0, 1, 0, 0);
      K.drawImage(T.canvas, 0, 0, larg, haut, 0, 0, larg, haut);
      K.restore();
    };
    const milieu = (i: number): Vec => ({ x: (X0 + (i % l) + 0.5) * PAS_MASQUE, y: (Y0 + Math.floor(i / l) + 0.5) * PAS_MASQUE });
    /** Les ornières d'une route s'éteignent avant son bout, quand il en rejoint une autre. */
    const avantBout = (r: Passante, i: number): number => {
      const p = milieu(i);
      return ([0, 1] as const).reduce<number>((t, e) => {
        if (!r.joints[e]) return t;
        const q = r.pts[e ? r.pts.length - 1 : 0]!;
        return t * rampe(0.4, 3, Math.hypot(p.x - q.x, p.y - q.y));
      }, 1);
    };

    let dessous: number[] = [];
    for (const { r, i } of presentes) {
      const avant = [...dessous];
      // Chaque fond couvre sa part de ce qui est déjà peint : le résultat est la moyenne pondérée des fonds.
      fondre(r, (part) => {
        const cumul = avant.reduce((t, j) => t + part[j]!, 0) + part[i]!;
        return cumul > 1e-4 ? part[i]! / cumul : 0;
      }, (c, poly) => peindreFond(c, poly, r.r.rang === 2 ? { ...r.r, rang: 1, teinte: melanger(r.r.teinte, PALETTE.terre, 0.42) } : r.r));
      dessous = [...avant, i];
    }
    for (const { r, liste } of z.galets) chez(K, r, () => peindreGalets(K, liste, r.r.teinte));
    for (const { r, i } of presentes) if (r.r.rang < 2) fondre(r, (part, q) => part[i]! * avantBout(r, q), (c) => peindrePassage(c, r.r));
    for (const { r, liste } of z.touffes) chez(K, r, () => peindreTouffes(K, liste, etat));
    for (const { r, cellules } of z.paves) {
      chez(K, r, (poly) => {
        K.beginPath();
        for (const c of cellules) ajouter(K, c);
        K.strokeStyle = alpha(PALETTE.fondOmbre, 0.3);
        K.lineWidth = 0.07;
        K.stroke();
        K.clip();
        peindrePaves(K, poly, r.r);
      });
    }
    for (const { r, i } of presentes) if (r.r.rang === 2) fondre(r, (part, q) => part[i]! * avantBout(r, q), (c) => peindrePassage(c, r.r));
    const neige = etat?.neige ?? 0;
    if (neige > 0.002) {
      for (const { r, i } of presentes) {
        // Au milieu, les plaques de la route la plus présente ; à égalité, celles des deux.
        fondre(r, (part) => rampe(0.6, 0.95, part[i]! / Math.max(...part)), (c, poly) => {
          for (const [taille, q] of [[0.83, 0], [1.37, 9]] as const) neigeSur(c, [poly], neige * 0.2, nuit, { graine: GRAINE + q, taille });
        });
        fondre(r, (part, q) => rampe(0.6, 0.95, part[i]!) * avantBout(r, q), (c) => trainer(c, r.r.nids, motifNeige(c, neige * 0.84, nuit, GRAINE + 1, 0.55), r.r.epNids * (0.4 + 0.6 * neige)));
      }
    }

    ctx.save();
    ctx.beginPath();
    ajouter(ctx, forme);
    ctx.clip();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(K.canvas, 0, 0, larg, haut, px, py, larg, haut);
    ctx.restore();
  };

  return {
    route: ma.r,
    libres,
    couper(ctx) {
      for (const c of coupes) {
        ctx.beginPath();
        ctx.rect(cadre.x0 - 20, cadre.y0 - 20, cadre.x1 - cadre.x0 + 40, cadre.y1 - cadre.y0 + 40);
        ajouter(ctx, c);
        ctx.clip('evenodd');
      }
    },
    peindre(ctx, etat, nuit, troncon) {
      zones.forEach(({ a, b }, k) => {
        if (!troncon || (b >= troncon[0] && a <= troncon[1])) peindreZone(ctx, k, etat, nuit);
      });
    },
  };
}

const brouillons: Ctx[] = [];

/** Canevas de travail réutilisé, agrandi au besoin, peint par le processeur comme les images du moteur. */
function brouillon(k: number, l: number, h: number): Ctx {
  let c = brouillons[k];
  if (!c) brouillons[k] = c = creerCanevas(l, h).getContext('2d', { willReadFrequently: true }) as Ctx;
  if (c.canvas.width < l || c.canvas.height < h) {
    c.canvas.width = Math.max(l, c.canvas.width);
    c.canvas.height = Math.max(h, c.canvas.height);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, l, h);
  return c;
}

const cellules = new Map<string, Vec[] | null>();

/**
 * Contour du pavé (i, j) de `dallesIrregulieres`, joint compris, en unités de case. Même calcul que `dalle` dans
 * `textures.ts` : il faut savoir QUEL pavé on garde. Les deux doivent rester identiques.
 */
function cellule(i: number, j: number): Vec[] | null {
  const cle = `${i},${j}`;
  const connue = cellules.get(cle);
  if (connue !== undefined) return connue;
  const irr = DALLAGE.irregularite;
  const germe = (a: number, b: number): { x: number; y: number; p: number } => ({
    x: a + 0.5 + (hacher(a, b, GRAINE, 71) - 0.5) * irr,
    y: b + 0.5 + (hacher(a, b, GRAINE, 72) - 0.5) * irr,
    p: hacher(a, b, GRAINE, 73) ** 3 * 0.75 * irr,
  });
  const g = germe(i, j);
  let pts: Vec[] = [{ x: g.x - 2, y: g.y - 2 }, { x: g.x + 2, y: g.y - 2 }, { x: g.x + 2, y: g.y + 2 }, { x: g.x - 2, y: g.y + 2 }];
  for (let a = i - 2; a <= i + 2 && pts.length; a++) {
    for (let b = j - 2; b <= j + 2 && pts.length; b++) {
      if (a === i && b === j) continue;
      const q = germe(a, b);
      const seuil = (q.x * q.x + q.y * q.y - q.p - (g.x * g.x + g.y * g.y - g.p)) / 2;
      const cote = (p: Vec): number => p.x * (q.x - g.x) + p.y * (q.y - g.y) - seuil;
      pts = pts.flatMap((p, k) => {
        const s = pts[(k + 1) % pts.length]!;
        const [cp, cs] = [cote(p), cote(s)];
        const t = cp / (cp - cs);
        return [...(cp <= 0 ? [p] : []), ...(cp * cs < 0 ? [{ x: p.x + (s.x - p.x) * t, y: p.y + (s.y - p.y) * t }] : [])];
      });
    }
  }
  const b = pts.length >= 3 ? boite(pts) : null;
  const res = b && Math.min(b.x1 - b.x0, b.y1 - b.y0) > 0.16 ? pts : null;
  if (cellules.size > 20000) cellules.clear();
  cellules.set(cle, res);
  return res;
}
