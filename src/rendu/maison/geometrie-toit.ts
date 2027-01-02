import { type Piece, type SegmentMur, TOLERANCE, contoursExterieurs } from '../../modele/plan';
import type { Vec } from '../contrat';
import { aire } from '../formes';

/**
 * Géométrie du toit automatique, sans dessin.
 *
 * Un corps de toit est une croupe COMPLÈTE posée sur un polygone convexe : l'altitude d'un point est sa
 * distance à l'égout le plus proche, donc nulle sur tout le bord. Il y a un corps par pièce, et un par
 * réunion convexe de pièces accolées (`reunions`) : c'est lui qui fait traverser le faîtage d'une pièce
 * à l'autre et entrer une aile dans le toit de sa voisine.
 * Le toit de la maison est le PLUS HAUT de tous. Comme chaque corps descend à zéro sur son bord, cette
 * surface est continue : deux pans voisins se rejoignent toujours sur une noue, un arêtier ou un faîtage.
 * Une maison dont une salle n'est pas convexe (murs tracés un à un) prend ses corps dans le contour de ses murs
 * extérieurs, sans regarder les morceaux ni les cloisons (`grandsConvexes`) : son toit ne dépend pas de leur découpe.
 * Ne jamais couper un corps en pleine hauteur à l'intérieur de la maison : cela ferait une falaise sans trait.
 */

/** Fonction affine a·x + b·y + c. */
export interface Affine {
  a: number;
  b: number;
  c: number;
}

const valeur = (f: Affine, p: Vec): number => f.a * p.x + f.b * p.y + f.c;
const moins = (f: Affine, g: Affine): Affine => ({ a: f.a - g.a, b: f.b - g.b, c: f.c - g.c });
const EPS = 1e-6;

/** Partie du polygone convexe où f >= 0. */
export function couper(poly: readonly Vec[], f: Affine): Vec[] {
  const res: Vec[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    const vp = valeur(f, p);
    const vq = valeur(f, q);
    if (vp >= -EPS) res.push(p);
    if ((vp > EPS && vq < -EPS) || (vp < -EPS && vq > EPS)) {
      const t = vp / (vp - vq);
      res.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return res.length >= 3 ? res : [];
}

/** Déplace chaque arête i de d[i] mètres vers l'extérieur (négatif : vers l'intérieur). */
export function decalerCotes(contour: readonly Vec[], d: readonly number[]): Vec[] {
  const n = contour.length;
  const s = aire(contour) > 0 ? 1 : -1;
  const droites = contour.map((p, i) => {
    const q = contour[(i + 1) % n]!;
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const nx = ((q.y - p.y) / l) * s;
    const ny = (-(q.x - p.x) / l) * s;
    return { nx, ny, c: nx * p.x + ny * p.y + d[i]! };
  });
  return contour.map((p, i) => {
    const u = droites[(i - 1 + n) % n]!;
    const v = droites[i]!;
    const det = u.nx * v.ny - u.ny * v.nx;
    if (Math.abs(det) < 0.05) return { x: p.x + (v.nx * (d[i]! + d[(i - 1 + n) % n]!)) / 2, y: p.y + (v.ny * (d[i]! + d[(i - 1 + n) % n]!)) / 2 };
    return { x: (u.c * v.ny - v.c * u.ny) / det, y: (u.nx * v.c - v.nx * u.c) / det };
  });
}

export interface Pan {
  pieceId: string;
  cote: number;
  /** Pan complet, avant recouvrement par les toits voisins. */
  poly: Vec[];
  /** Morceaux convexes réellement visibles. */
  visibles: Vec[][];
  /** Direction de la descente. */
  angle: number;
  /** Un point de l'égout : les rangs de tuiles s'y alignent. */
  egout: Vec;
  altitude: Affine;
}

export interface LigneToit {
  type: 'faitage' | 'aretier' | 'noue' | 'egout' | 'rive';
  a: Vec;
  b: Vec;
}

export interface Toit {
  pans: Pan[];
  lignes: LigneToit[];
  /** Emprise de chaque corps, débord compris. Elles se recouvrent ; ensemble, elles couvrent toute la maison. */
  emprises: Vec[][];
  /** Hauteur du toit au-dessus de l'égout (m, pente 1), 0 hors du toit. */
  altitude(p: Vec): number;
}

interface Corps {
  emprise: Vec[];
  bords: Affine[];
  pans: Pan[];
}

/** Un demi-plan par arête, positif à l'intérieur. */
export const bordsDe = (poly: readonly Vec[]): Affine[] => {
  const s = aire(poly) > 0 ? 1 : -1;
  return poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const nx = ((q.y - p.y) / l) * s;
    const ny = (-(q.x - p.x) / l) * s;
    return { a: -nx, b: -ny, c: nx * p.x + ny * p.y };
  });
};

/** Pans d'un seul polygone convexe. `ouverts` : arêtes sans pan (pignon ou jonction). */
export function pansDePolygone(emprise: readonly Vec[], pieceId = '', ouverts: ReadonlySet<number> = new Set(), bords: readonly Affine[] = bordsDe(emprise)): Pan[] {
  const pans: Pan[] = [];
  bords.forEach((f, i) => {
    if (ouverts.has(i)) return;
    let poly = [...emprise];
    bords.forEach((g, j) => {
      if (j === i || ouverts.has(j)) return;
      poly = couper(poly, moins(g, f));
    });
    if (poly.length < 3 || Math.abs(aire(poly)) < 1e-4) return;
    const p = emprise[i]!;
    const q = emprise[(i + 1) % emprise.length]!;
    pans.push({ pieceId, cote: i, poly, visibles: [poly], angle: Math.atan2(-f.b, -f.a), egout: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, altitude: f });
  });
  return pans;
}

const longueur = (a: Vec, b: Vec): number => Math.hypot(b.x - a.x, b.y - a.y);

/** Contraintes qui décrivent où le corps `c` passe au-dessus du plan `f` (null = jamais). `gagne` : départage les égalités. */
function auDessus(c: Corps, f: Affine, gagne: boolean): Affine[] | null {
  const res = [...c.bords.map((b) => ({ ...b, c: b.c + (gagne ? 1e-4 : -1e-4) }))];
  for (const p of c.pans) {
    const d = moins(p.altitude, f);
    if (Math.hypot(d.a, d.b) < 1e-4) {
      if (d.c > 1e-4 || (d.c > -1e-4 && gagne)) continue;
      return null;
    }
    res.push(d);
  }
  return res;
}

/** Retire d'un polygone convexe la zone convexe où toutes les contraintes sont vraies. */
export function retirer(poly: Vec[], zone: readonly Affine[]): Vec[][] {
  let commun = poly;
  for (const f of zone) commun = couper(commun, f);
  if (commun.length < 3 || Math.abs(aire(commun)) < 1e-4) return [poly];
  const res: Vec[][] = [];
  let reste = poly;
  for (const f of zone) {
    // Seules les contraintes qui bordent vraiment la zone commune découpent.
    if (commun.filter((p) => Math.abs(valeur(f, p)) < 1e-3).length < 2) continue;
    const dehors = couper(reste, { a: -f.a, b: -f.b, c: -f.c });
    if (dehors.length && Math.abs(aire(dehors)) > 1e-4) res.push(dehors);
    reste = couper(reste, f);
  }
  return res;
}

/** Enveloppe convexe, sans points alignés, dans le sens horaire à l'écran. */
function enveloppe(points: readonly Vec[]): Vec[] {
  // Au micron près : sur un côté vertical, le bruit de calcul rangerait mal les points et l'on perdrait un angle.
  const fin = (n: number): number => Math.round(n * 1e6);
  const tri = [...points].sort((p, q) => fin(p.x) - fin(q.x) || p.y - q.y);
  const moitie = (pts: readonly Vec[]): Vec[] => {
    const res: Vec[] = [];
    for (const p of pts) {
      while (res.length > 1) {
        const a = res[res.length - 2]!;
        const b = res[res.length - 1]!;
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 1e-3 * longueur(a, p)) break;
        res.pop();
      }
      res.push(p);
    }
    return res.slice(0, -1);
  };
  return [...moitie(tri), ...moitie([...tri].reverse())];
}

/** Largeur de passage (m) à partir de laquelle deux pièces accolées partagent un même toit. */
const PASSAGE = 0.6;
/** Au-delà, le toit se lit sur les murs extérieurs : des pièces toutes de biais auraient trop de réunions à essayer. */
const CORPS_MAX = 60;

/**
 * Plus grands polygones convexes à cheval sur le mur commun de `p` et `q` (aucun s'ils ne se touchent pas).
 * À chaque bout du passage, l'un des deux est rogné dans le prolongement du côté de l'autre.
 */
function fusionner(p: readonly Vec[], q: readonly Vec[]): Vec[][] {
  const res: Vec[][] = [];
  const bp = bordsDe(p);
  const bq = bordsDe(q);
  bp.forEach((f, i) => {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    const l = longueur(a, b);
    if (l < PASSAGE) return;
    const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    const t = (v: Vec): number => (v.x - a.x) * u.x + (v.y - a.y) * u.y;
    bq.forEach((g, j) => {
      const c = q[j]!;
      const d = q[(j + 1) % q.length]!;
      if (f.a * g.a + f.b * g.b > -0.999 || Math.abs(valeur(f, c)) > TOLERANCE || Math.abs(valeur(f, d)) > TOLERANCE) return;
      const [t0, t1] = [Math.max(0, t(d)), Math.min(l, t(c))];
      if (t1 - t0 < PASSAGE) return;
      // Côtés qui partent du passage : ceux de `p` si son mur s'arrête là, ceux de `q` si c'est le sien.
      const n = bp.length;
      const m = bq.length;
      const debut = [...(t0 < TOLERANCE ? [bp[(i + n - 1) % n]!] : []), ...(t(d) > -TOLERANCE ? [bq[(j + 1) % m]!] : [])];
      const fin = [...(t1 > l - TOLERANCE ? [bp[(i + 1) % n]!] : []), ...(t(c) < l + TOLERANCE ? [bq[(j + m - 1) % m]!] : [])];
      for (const x of debut) {
        for (const y of fin) {
          const p2 = couper(couper(p, x), y);
          const q2 = couper(couper(q, x), y);
          if (p2.length < 3 || q2.length < 3) continue;
          const tout = enveloppe([...p2, ...q2]);
          // L'enveloppe ne doit rien ajouter, sinon la réunion n'est pas convexe.
          if (tout.length >= 3 && Math.abs(aire(tout)) - Math.abs(aire(p2)) - Math.abs(aire(q2)) < 0.01 + TOLERANCE * (t1 - t0)) res.push(tout);
        }
      }
    });
  });
  return res;
}

/** Les contours donnés, puis toutes leurs réunions convexes, de proche en proche. */
function reunions(contours: readonly (readonly Vec[])[]): Vec[][] {
  const res = contours.map((c) => (aire(c) > 0 ? [...c] : [...c].reverse()));
  const cle = (c: readonly Vec[]): string => c.map((v) => `${Math.round(v.x * 50)},${Math.round(v.y * 50)}`).sort().join(' ');
  const vus = new Set(res.map(cle));
  for (let i = 1; i < res.length; i++) {
    for (let j = 0; j < i; j++) {
      for (const c of fusionner(res[i]!, res[j]!)) {
        if (res.length >= CORPS_MAX) return res;
        const k = cle(c);
        if (vus.has(k)) continue;
        vus.add(k);
        res.push(c);
      }
    }
  }
  return res;
}

/** Un mur extérieur : son demi-plan, positif du côté de la maison, et ses deux bouts. */
interface Paroi { f: Affine; a: Vec; b: Vec }
/** Polygone convexe et le demi-plan exact de chacun de ses côtés. */
interface Convexe { poly: Vec[]; bords: Affine[] }

/** Écart (m) sous lequel un mur touche une forme sans y entrer. */
const EFFLEURE = 2e-3;

/** Polygone où tous les demi-plans sont positifs ; null s'il est trop petit pour porter un toit. */
function croiser(fs: readonly Affine[], etendue: readonly Vec[]): Convexe | null {
  let poly = [...etendue];
  for (const f of fs) poly = couper(poly, f);
  poly = poly.filter((p, i) => longueur(p, poly[(i + 1) % poly.length]!) > EFFLEURE);
  if (poly.length < 3 || Math.abs(aire(poly)) < 1e-3) return null;
  const bords = poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const ecart = (f: Affine): number => Math.abs(valeur(f, p)) + Math.abs(valeur(f, q));
    return fs.reduce((m, f) => (ecart(f) < ecart(m) - 1e-9 ? f : m));
  });
  return { poly, bords };
}

/** Les murs extérieurs, dans un ordre qui ne dépend que de la forme : ni du premier mur, ni de l'ordre des salles. */
function paroisDe(boucles: readonly (readonly Vec[])[], pente: (f: Affine) => number = () => 1): Paroi[] {
  const avant = (p: Vec, q: Vec): number => (Math.abs(p.x - q.x) > 1e-4 ? p.x - q.x : Math.abs(p.y - q.y) > 1e-4 ? p.y - q.y : 0);
  const res: Paroi[] = [];
  const rangees = boucles.map((b) => {
    const k = b.reduce((m, p, i) => (avant(p, b[m]!) < 0 ? i : m), 0);
    return [...b.slice(k), ...b.slice(0, k)];
  });
  for (const boucle of rangees.sort((p, q) => avant(p[0]!, q[0]!))) {
    boucle.forEach((a, i) => {
      const b = boucle[(i + 1) % boucle.length]!;
      const l = longueur(a, b);
      if (l < 1e-6) return;
      const f = { a: -(b.y - a.y) / l, b: (b.x - a.x) / l, c: 0 };
      f.c = -f.a * a.x - f.b * a.y;
      // Deux murs du même alignement portent le même pan.
      res.push({ f: res.find((p) => memePlan(p.f, f))?.f ?? f, a, b });
    });
  }
  const plans = new Map([...new Set(res.map((p) => p.f))].map((f) => [f, fois(f, pente(f))]));
  return res.map((p) => ({ ...p, f: plans.get(p.f)! }));
}
const fois = (f: Affine, k: number): Affine => (k === 1 ? f : { a: f.a * k, b: f.b * k, c: f.c * k });

/** Distance d'un point au segment [a, b]. */
function auSegment(p: Vec, a: Vec, b: Vec): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2));
  return Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y);
}

/**
 * Le contour que suit l'égout : des murs presque alignés ont le même égout, et un pan coupé minuscule n'en a pas à lui. Sinon le
 * toit se casserait en petits pans et en faîtages décalés. L'égout s'écarte des murs de `jeu` au plus : le débord le cache.
 */
function redresser(boucles: readonly (readonly Vec[])[], jeu: number): readonly (readonly Vec[])[] {
  if (jeu < 0.02) return boucles;
  const parois = paroisDe(boucles);
  const n = parois.length;
  // Les boucles, en rangs de murs : chacune suit l'ordre de `paroisDe`.
  const tours: number[][] = [];
  parois.forEach((p, i) => {
    const avant = parois[i - 1];
    if (avant && longueur(avant.b, p.a) < 1e-9 && tours.at(-1)!.length) tours.at(-1)!.push(i);
    else tours.push([i]);
  });
  let droites: Affine[] = parois.map((p) => p.f);
  let otes = new Set<number>();

  /** Contour obtenu en croisant les droites successives ; null s'il s'écarte trop des vrais murs. */
  const contourner = (ds: readonly Affine[], sans: ReadonlySet<number>): Vec[][] | null => {
    const res: Vec[][] = [];
    for (const tour of tours) {
      let suite = tour.filter((i) => !sans.has(i));
      for (;;) {
        suite = suite.filter((i, k) => ds[i] !== ds[suite[(k + 1) % suite.length]!] || suite.length === 1);
        if (suite.length < 3) return null;
        const pts: Vec[] = [];
        for (let k = 0; k < suite.length; k++) {
          const [i, j] = [suite[(k - 1 + suite.length) % suite.length]!, suite[k]!];
          const [f, g] = [ds[i]!, ds[j]!];
          // Deux murs qu'on n'a pas touchés gardent leur coin, au bit près.
          if (f === parois[i]!.f && g === parois[j]!.f && longueur(parois[i]!.b, parois[j]!.a) < 1e-9) {
            pts.push(parois[j]!.a);
            continue;
          }
          const det = f.a * g.b - f.b * g.a;
          if (Math.abs(det) < 0.05) return null;
          pts.push({ x: (f.b * g.c - g.b * f.c) / det, y: (g.a * f.c - f.a * g.c) / det });
        }
        const nul = suite.findIndex((_, k) => longueur(pts[k]!, pts[(k + 1) % pts.length]!) < 1e-3);
        if (nul >= 0) {
          suite.splice(nul, 1);
          continue;
        }
        // Un mur ne se retourne pas, et aucun coin ne part au loin.
        const juste = suite.every((i, k) => {
          const [p, q] = [pts[k]!, pts[(k + 1) % pts.length]!];
          const { a, b } = parois[i]!;
          return (q.x - p.x) * (b.x - a.x) + (q.y - p.y) * (b.y - a.y) > 0;
        });
        const proche = (p: Vec, c: readonly Vec[]): boolean => c.some((a, k) => auSegment(p, a, c[(k + 1) % c.length]!) <= jeu + 1e-6);
        const vrai = tour.map((i) => parois[i]!.a);
        if (!juste || !vrai.every((p) => proche(p, pts)) || !pts.every((p) => proche(p, vrai))) return null;
        res.push(pts);
        break;
      }
    }
    return res;
  };

  /** Droite commune à des murs, et son plus grand écart à leurs bouts. */
  const ajuster = (rangs: readonly number[]): { f: Affine; ecart: number } => {
    const f0 = parois[rangs[0]!]!.f;
    const pts = rangs.flatMap((i) => [parois[i]!.a, parois[i]!.b].map((p) => ({ p, k: longueur(parois[i]!.a, parois[i]!.b) })));
    const ecartDe = (f: Affine): number => Math.max(...pts.map(({ p }) => Math.abs(valeur(f, p))));
    if (ecartDe(f0) < 1e-6) return { f: f0, ecart: 0 };
    // Des murs parallèles gardent leur direction : une maison d'équerre n'a pas de faîtage de travers.
    const paralleles = rangs.every((i) => parois[i]!.f.a * f0.a + parois[i]!.f.b * f0.b > 0.99996);
    if (paralleles) {
      const cs = pts.map((x) => -(f0.a * x.p.x + f0.b * x.p.y));
      const [bas, haut] = [Math.min(...cs), Math.max(...cs)];
      return { f: { ...f0, c: (bas + haut) / 2 }, ecart: (haut - bas) / 2 };
    }
    // Moindre écart : la bonne droite est parallèle à celle qui joint deux bouts, au milieu des extrêmes.
    let mieux = { f: f0, ecart: Infinity };
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const [p, q] = [pts[i]!.p, pts[j]!.p];
        const l = longueur(p, q);
        if (l < 0.5) continue;
        let [a, b] = [-(q.y - p.y) / l, (q.x - p.x) / l];
        if (a * f0.a + b * f0.b < 0) [a, b] = [-a, -b];
        const cs = pts.map((x) => -(a * x.p.x + b * x.p.y));
        const [bas, haut] = [Math.min(...cs), Math.max(...cs)];
        if ((haut - bas) / 2 < mieux.ecart - 1e-9) mieux = { f: { a, b, c: (bas + haut) / 2 }, ecart: (haut - bas) / 2 };
      }
    }
    return mieux;
  };

  const paires: { i: number; j: number; ecart: number }[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const [f, g] = [droites[i]!, droites[j]!];
      if (f === g || f.a * g.a + f.b * g.b < 0.96) continue;
      const { ecart } = ajuster([i, j]);
      if (ecart <= jeu) paires.push({ i, j, ecart });
    }
  }
  paires.sort((p, q) => Math.round((p.ecart - q.ecart) * 1e5) || p.i - q.i || p.j - q.j);
  let res = boucles;
  for (const { i, j } of paires) {
    if (droites[i] === droites[j]) continue;
    const groupe = droites.flatMap((f, k) => (f === droites[i] || f === droites[j] ? [k] : []));
    const { f, ecart } = ajuster(groupe);
    if (ecart > jeu) continue;
    const essai = droites.map((d, k) => (groupe.includes(k) ? f : d));
    const contour = contourner(essai, otes);
    if (!contour) continue;
    droites = essai;
    res = contour;
  }
  // Petits pans coupés : les deux murs voisins se rejoignent.
  parois.forEach((p, i) => {
    if (longueur(p.a, p.b) > 2.5 * jeu) return;
    const essai = new Set([...otes, i]);
    const contour = contourner(droites, essai);
    if (!contour) return;
    otes = essai;
    res = contour;
  });
  return res;
}

/**
 * Formes convexes bordées par des murs, sans sortir de la maison, dont les croupes font le toit. L'altitude voulue en un point
 * est la plus grande `h` telle que les murs à plus de `h` suffisent à le retenir dans la maison. Tous les murs qui font
 * face au point le retiennent toujours : la maison entière est donc couverte.
 * Les formes sont trouvées point par point ; `ajouter` complète la liste si un point peut encore monter.
 */
function grandsConvexes(boucles: readonly (readonly Vec[])[], debord: number, pente?: (f: Affine) => number): { formes: (Convexe & { nu: Vec[] })[]; ajouter(p: Vec): boolean } {
  const parois = paroisDe(boucles, pente);
  const plans = [...new Set(parois.map((p) => p.f))];
  const n = plans.length;
  const m = parois.length;
  const va = plans.map((f) => parois.map((p) => valeur(f, p.a)));
  const vb = plans.map((f) => parois.map((p) => valeur(f, p.b)));
  /** Les demi-plans `s` enferment-ils une forme où n'entre aucun mur ? */
  const retient = (s: readonly number[]): boolean => {
    for (let w = 0; w < m; w++) {
      let t0 = 0;
      let t1 = 1;
      for (const i of s) {
        const a = va[i]![w]! - EFFLEURE;
        const b = vb[i]![w]! - EFFLEURE;
        if (a <= 0 && b <= 0) {
          t1 = -1;
          break;
        }
        if (a < 0) t0 = Math.max(t0, a / (a - b));
        else if (b < 0) t1 = Math.min(t1, a / (a - b));
        if (t1 - t0 < 1e-9) break;
      }
      if (t1 - t0 >= 1e-9) return false;
    }
    return true;
  };
  const xs = boucles.flat().map((p) => p.x);
  const ys = boucles.flat().map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const L = x1 - x0 + y1 - y0 + 10;
  const etendue = [{ x: x0 - L, y: y0 - L }, { x: x1 + L, y: y0 - L }, { x: x1 + L, y: y1 + L }, { x: x0 - L, y: y1 + L }];
  const dedans = (p: Vec): boolean => {
    let oui = false;
    for (const { a, b } of parois) if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) oui = !oui;
    return oui;
  };

  const formes: (Convexe & { nu: Vec[] })[] = [];
  const choix: number[][] = [];
  const d = new Float64Array(n);
  const ajouter = (p: Vec): boolean => {
    for (let i = 0; i < n; i++) d[i] = valeur(plans[i]!, p);
    let h = 0;
    for (const s of choix) {
      let bas = Infinity;
      for (const i of s) bas = Math.min(bas, d[i]!);
      h = Math.max(h, bas);
    }
    const face: number[] = [];
    for (let i = 0; i < n; i++) if (d[i]! > h + 1e-3) face.push(i);
    if (!face.length || !retient(face) || !dedans(p)) return false;
    // Du plus proche au plus lointain ; à égalité, l'ordre des murs.
    face.sort((i, j) => Math.round((d[i]! - d[j]!) * 1e5) || i - j);
    let [bas, haut] = [0, face.length];
    while (haut - bas > 1) {
      const k = (bas + haut) >> 1;
      if (retient(face.slice(k))) bas = k;
      else haut = k;
    }
    let garde = face.slice(bas);
    for (const i of [...garde]) {
      const sans = garde.filter((k) => k !== i);
      if (retient(sans)) garde = sans;
    }
    const nu = croiser(garde.map((i) => plans[i]!), etendue);
    if (!nu) return false;
    choix.push(garde);
    // Un mur que la forme touche du coin l'arrête aussi : sans lui, le débord d'un coin pointu le traverserait.
    const touche = parois.filter(({ f, a, b }) => {
      if (nu.poly.some((v) => valeur(f, v) < -EFFLEURE)) return false;
      const l = longueur(a, b);
      return nu.poly.some((v) => {
        const t = ((v.x - a.x) * (b.x - a.x) + (v.y - a.y) * (b.y - a.y)) / l;
        return valeur(f, v) < EFFLEURE && t > -EFFLEURE && t < l + EFFLEURE;
      });
    });
    const large = croiser([...new Set([...garde.map((i) => plans[i]!), ...touche.map((t) => t.f)])].map((f) => ({ ...f, c: f.c + debord * Math.hypot(f.a, f.b) })), etendue);
    if (large) formes.push({ ...large, nu: nu.poly });
    return true;
  };

  const PAS = 0.45;
  for (let y = y0 + PAS / 2; y < y1; y += PAS) for (let x = x0 + PAS / 2; x < x1; x += PAS) ajouter({ x, y });
  // Au pied de chaque mur : la forme qui porte son égout, d'un bout à l'autre.
  for (const { f, a, b } of parois) {
    const k = Math.max(2, Math.ceil(longueur(a, b) / PAS));
    for (let i = 0; i <= k; i++) {
      const t = i === 0 ? 0.01 : i === k ? 0.99 : i / k;
      ajouter({ x: a.x + (b.x - a.x) * t + f.a * 0.01, y: a.y + (b.y - a.y) * t + f.b * 0.01 });
    }
  }
  return { formes, ajouter };
}

const contient = (bords: readonly Affine[], p: Vec, marge = 0): boolean => bords.every((f) => valeur(f, p) >= -marge);
const memePlan = (f: Affine, g: Affine): boolean => Math.hypot(f.a - g.a, f.b - g.b) < 1e-3 && Math.abs(f.c - g.c) < 1e-3;

/** Fait des morceaux d'un même plan le moins de polygones convexes possible, rangés dans le premier pan. */
function regrouper(pans: readonly Pan[]): void {
  const faits = new Set<Pan>();
  for (const pan of pans) {
    if (faits.has(pan) || !pan.visibles.length) continue;
    const groupe = pans.filter((q) => memePlan(q.altitude, pan.altitude));
    const morceaux = groupe.flatMap((q) => q.visibles);
    for (const q of groupe) {
      faits.add(q);
      q.visibles = [];
    }
    for (let i = 0; i < morceaux.length; i++) {
      for (let j = i + 1; j < morceaux.length; j++) {
        const p = morceaux[i]!;
        const q = morceaux[j]!;
        const tout = enveloppe([...p, ...q]);
        if (Math.abs(aire(tout)) - Math.abs(aire(p)) - Math.abs(aire(q)) > 1e-3) continue;
        morceaux[i] = tout;
        morceaux.splice(j, 1);
        // Le nouveau morceau peut en rejoindre un autre, déjà écarté.
        i = -1;
        break;
      }
    }
    pan.visibles = morceaux;
  }
}

/** Arêtes sans pan : les petits côtés d'un rectangle allongé, s'ils sont un mur entier et donnent dehors. */
function pignonsDe(c: readonly Vec[], emprise: readonly Vec[], murs: readonly (readonly [Vec, Vec])[], pourtours: readonly (readonly Affine[])[]): Set<number> {
  const cotes = c.map((v, k) => longueur(v, c[(k + 1) % 4]!));
  const k = cotes[0]! + cotes[2]! < cotes[1]! + cotes[3]! ? 0 : 1;
  const proche = (p: Vec, q: Vec): boolean => longueur(p, q) < TOLERANCE;
  return new Set([k, k + 2].filter((i) => {
    const [a, b] = [c[i]!, c[(i + 1) % 4]!];
    if (!murs.some(([v, w]) => (proche(v, a) && proche(w, b)) || (proche(v, b) && proche(w, a)))) return false;
    const [p, q] = [emprise[i]!, emprise[(i + 1) % 4]!];
    const f = bordsDe(emprise)[i]!;
    return [0.02, 0.2, 0.4, 0.6, 0.8, 0.98].every((t) => {
      const v = { x: p.x + (q.x - p.x) * t - f.a * 0.03, y: p.y + (q.y - p.y) * t - f.b * 0.03 };
      return !pourtours.some((bords) => contient(bords, v));
    });
  }));
}

export function calculerToit(pieces: readonly Piece[], segments: readonly SegmentMur[], debord = 0.42, forme: 'croupe' | 'pignons' = 'croupe'): Toit {
  // Le toit ne dépend que des murs extérieurs. Des pièces convexes dont les réunions donnent les mêmes corps gardent leur
  // ancien calcul, au trait près ; sinon une cloison entre deux murs de travers déplacerait le toit.
  const parMurs = formesDe(contoursExterieurs(segments), debord);
  if (parMurs && pieces.some((p) => p.salle !== undefined)) return toitDeForme(parMurs, forme);
  const cloisons = segments.some((s) => s.type === 'cloison');
  const contours = cloisons ? reunions(pieces.map((p) => p.contour)) : pieces.map((p) => p.contour);
  if (parMurs && contours.length >= CORPS_MAX) return toitDeForme(parMurs, forme);
  const deborder = (c: readonly Vec[]): Vec[] => decalerCotes(c, c.map(() => debord));
  const pourtours = pieces.map((p) => bordsDe(deborder(p.contour)));

  const murs = pieces.flatMap((p) => p.contour.map((v, n) => [v, p.contour[(n + 1) % p.contour.length]!] as const));
  const pignons = (c: readonly Vec[], emprise: readonly Vec[]): Set<number> => (forme === 'pignons' && c.length === 4 ? pignonsDe(c, emprise, murs, pourtours) : new Set());

  // Un corps entièrement sous un autre ne se voit pas : on l'oublie. Les plus vastes d'abord.
  const candidats = contours
    .map((c, i) => ({ c, emprise: deborder(c), id: pieces[i]?.id ?? '' }))
    .sort((p, q) => (cloisons ? Math.abs(aire(q.emprise)) - Math.abs(aire(p.emprise)) : 0));
  const gardes: (typeof candidats)[number][] = [];
  for (const k of candidats) {
    if (!cloisons || !gardes.some((g) => k.emprise.every((v) => contient(bordsDe(g.emprise), v, 0.01)))) gardes.push(k);
  }
  if (parMurs) {
    const [neuves, anciennes] = [visibles(parMurs.formes), gardes.map((g) => ({ poly: g.emprise, bords: bordsDe(g.emprise) }))];
    const dans = (p: Pick<Forme, 'poly'>, q: Pick<Forme, 'bords'>): boolean => p.poly.every((v) => contient(q.bords, v, 2e-3));
    const memes = !parMurs.pente && neuves.every((p) => anciennes.some((q) => dans(p, q))) && anciennes.every((p) => neuves.some((q) => dans(p, q)));
    if (!memes) return toitDeForme(parMurs, forme);
  }
  const corps: Corps[] = gardes.map(({ c, emprise, id }) => ({ emprise, bords: bordsDe(emprise), pans: pansDePolygone(emprise, id, pignons(c, emprise)) }));

  return assembler(corps);
}

type Forme = ReturnType<typeof grandsConvexes>['formes'][number];

/** Les formes qui se voient, les plus vastes d'abord. */
function visibles(formes: readonly Forme[]): Forme[] {
  const res: Forme[] = [];
  for (const k of [...formes].sort((p, q) => Math.round((aire(q.poly) - aire(p.poly)) * 1e4))) {
    if (!res.some((g) => k.poly.every((v) => contient(g.bords, v, 1e-3)))) res.push(k);
  }
  return res;
}

/** Écart (m) entre deux faîtages parallèles et voisins sous lequel ils n'en font qu'un. */
const MEME_FAITE = 0.6;

/**
 * Pentes qui mettent d'accord les faîtages voisins. Deux ailes à la file, l'une un peu plus profonde que l'autre, auraient deux
 * faîtages côte à côte : on incline un peu leurs pans du côté qui change, pour qu'ils arrivent sur la même ligne.
 */
function accorderPentes(formes: readonly Forme[], debord: number): ((f: Affine) => number) | null {
  interface Faite { nord: Affine; sud: Affine; profondeur: number; a: Vec; b: Vec }
  const faites: Faite[] = [];
  for (const k of formes) {
    for (const f of k.bords) {
      for (const g of k.bords) {
        if (f.a * g.a + f.b * g.b > -0.9998) continue;
        const profondeur = f.c + g.c;
        const bouts = pansDePolygone(k.poly, '', new Set(), k.bords)
          .filter((p) => p.altitude === f)
          .flatMap((p) => p.poly.filter((v) => Math.abs(valeur(f, v) - valeur(g, v)) < 1e-3));
        if (bouts.length === 2 && longueur(bouts[0]!, bouts[1]!) > 0.5) faites.push({ nord: f, sud: g, profondeur, a: bouts[0]!, b: bouts[1]! });
      }
    }
  }
  const pentes: { f: Affine; k: number }[] = [];
  const vus: Affine[] = [];
  for (const { nord } of faites) {
    if (vus.some((f) => memePlan(f, nord))) continue;
    vus.push(nord);
    const u = { x: nord.b, y: -nord.a };
    const place = (v: Vec): number => v.x * u.x + v.y * u.y;
    const file = faites
      .filter((x) => memePlan(x.nord, nord))
      .map((x) => ({ ...x, t0: Math.min(place(x.a), place(x.b)), t1: Math.max(place(x.a), place(x.b)) }))
      .sort((p, q) => p.profondeur - q.profondeur);
    for (let i = 0; i < file.length;) {
      let j = i + 1;
      while (j < file.length && (file[j]!.profondeur - file[i]!.profondeur) / 2 <= MEME_FAITE) j++;
      const groupe = file.slice(i, j);
      const voisins = groupe.filter((x) => groupe.some((y) => !memePlan(x.sud, y.sud) && Math.max(x.t0, y.t0) - Math.min(x.t1, y.t1) < 1.5));
      if (voisins.length > 1) {
        const h = (voisins[0]!.profondeur + voisins.at(-1)!.profondeur) / 4;
        const raides = voisins.map((x) => h / (x.profondeur - h));
        // Sur une aile étroite, la pente changerait trop : elle garde son faîtage.
        if (Math.max(...raides) < 1.5 && Math.min(...raides) > 0.65) for (const x of voisins) if (!pentes.some((p) => memePlan(p.f, x.sud))) pentes.push({ f: x.sud, k: h / (x.profondeur - h) });
      }
      i = j;
    }
  }
  if (!pentes.some((p) => Math.abs(p.k - 1) > 0.01)) return null;
  // Les formes portent le débord ; les murs, non.
  return (f) => pentes.find((p) => memePlan(p.f, { ...f, c: f.c + debord }))?.k ?? 1;
}

interface FormesDeMurs { boucles: readonly (readonly Vec[])[]; formes: readonly Forme[]; ajouter(p: Vec): boolean; pente: boolean }

/** Formes d'une maison lues sur ses murs extérieurs : un contour par bâtiment, et un par cour. Null si les murs ne se ferment pas. */
function formesDe(murs: readonly (readonly Vec[])[], debord: number): FormesDeMurs | null {
  if (!murs.some((b) => aire(b) > 0)) return null;
  const boucles = redresser(murs, Math.min(0.22, debord - 0.21));
  const droites = grandsConvexes(boucles, debord);
  if (!droites.formes.length) return null;
  const pente = accorderPentes(visibles(droites.formes), debord);
  return { boucles, ...(pente ? grandsConvexes(boucles, debord, pente) : droites), pente: !!pente };
}

function toitDeForme({ boucles, formes, ajouter }: FormesDeMurs, forme: 'croupe' | 'pignons'): Toit {
  const cotes = boucles.flatMap((b) => b.map((p, i) => [p, b[(i + 1) % b.length]!] as const));
  for (let essai = 0; ; essai++) {
    const gardes = visibles(formes);
    const corps = gardes.map((k): Corps => {
      const autres = gardes.filter((g) => g !== k).map((g) => g.bords);
      const ouverts = forme === 'pignons' && k.nu.length === 4 && k.poly.length === 4 ? pignonsDe(k.nu, k.poly, cotes, autres) : new Set<number>();
      return { emprise: k.poly, bords: k.bords, pans: pansDePolygone(k.poly, '', ouverts, k.bords) };
    });
    const toit = assembler(corps);
    // Un pli dont un point peut encore monter : il manquait une petite forme.
    const manque = essai < 3 && toit.lignes.flatMap(({ a, b }) => [0, 0.5, 1].map((t) => ajouter({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }))).some((v) => v);
    if (!manque) return toit;
  }
}

/** Réunit les corps : le plus haut l'emporte partout. */
function assembler(corps: readonly Corps[]): Toit {
  /** Altitude de la surface, -1 hors du toit. */
  const surface = (p: Vec): number => {
    let h = -1;
    for (const c of corps) {
      if (!contient(c.bords, p)) continue;
      let bas = Infinity;
      for (const q of c.pans) bas = Math.min(bas, valeur(q.altitude, p));
      h = Math.max(h, bas);
    }
    return h;
  };

  corps.forEach((c, i) => {
    for (const pan of c.pans) {
      corps.forEach((autre, j) => {
        const zone = j === i ? null : auDessus(autre, pan.altitude, j < i);
        if (zone) pan.visibles = pan.visibles.flatMap((v) => retirer(v, zone));
      });
    }
  });
  const pans = corps.flatMap((c) => c.pans);
  if (corps.length > 1) regrouper(pans);

  return { pans, lignes: tracerLignes(corps, surface), emprises: corps.map((c) => c.emprise), altitude: (p) => Math.max(0, surface(p)) };
}

/**
 * Tous les traits du toit, lus sur la surface elle-même : chaque droite où deux plans se croisent (ou qui borde un
 * corps) est découpée à tous ses croisements, et l'on garde les tronçons où la surface fait vraiment un pli ou un bord.
 */
function tracerLignes(corps: readonly Corps[], surface: (p: Vec) => number): LigneToit[] {
  const uniques = (fs: readonly Affine[]): Affine[] => fs.filter((f, i) => fs.findIndex((g) => memePlan(f, g)) === i);
  const plans = uniques(corps.flatMap((c) => c.pans.map((p) => p.altitude)));
  const bords = uniques(corps.flatMap((c) => c.bords));
  const lignes: LigneToit[] = [];
  const porteurs = plans.map((f) => corps.filter((c) => c.pans.some((p) => memePlan(p.altitude, f))));
  /** Distance (m) à laquelle on regarde la surface de part et d'autre d'un trait. */
  const D = 0.01;

  /** Parcourt la droite f = 0 ; `reperes` s'annulent là où le trait peut changer de nature. */
  const suivre = (f: Affine, reperes: readonly Affine[], sens: 1 | -1, nature: (m: Vec, plus: Vec, moins: Vec) => LigneToit['type'] | null, porte: readonly (readonly Corps[])[] = []): void => {
    const n = Math.hypot(f.a, f.b);
    const o = { x: (-f.a * f.c) / (n * n), y: (-f.b * f.c) / (n * n) };
    const u = { x: (f.b / n) * sens, y: (-f.a / n) * sens };
    const v = { x: (f.a / n) * D, y: (f.b / n) * D };
    const point = (t: number): Vec => ({ x: o.x + u.x * t, y: o.y + u.y * t });
    // Un pli ne peut être que là où chacun de ses deux plans a un corps sous lui : le reste de la droite est vite écarté.
    let [debut, fin] = [-Infinity, Infinity];
    for (const cs of porte) {
      let [bas, haut] = [Infinity, -Infinity];
      for (const c of cs) {
        let [t0, t1] = [-Infinity, Infinity];
        for (const g of c.bords) {
          const pente = g.a * u.x + g.b * u.y;
          const h = valeur(g, o) + 0.01;
          if (Math.abs(pente) < 1e-9) t1 = h < 0 ? -Infinity : t1;
          else if (pente > 0) t0 = Math.max(t0, -h / pente);
          else t1 = Math.min(t1, -h / pente);
        }
        if (t0 > t1) continue;
        bas = Math.min(bas, t0);
        haut = Math.max(haut, t1);
      }
      debut = Math.max(debut, bas);
      fin = Math.min(fin, haut);
    }
    if (debut >= fin) return;
    const coupes = reperes
      .flatMap((g) => {
        const pente = g.a * u.x + g.b * u.y;
        return Math.abs(pente) < 1e-6 ? [] : [-valeur(g, o) / pente];
      })
      .sort((a, b) => a - b);
    const traits: { type: LigneToit['type']; t0: number; t1: number }[] = [];
    let ouvert = false;
    for (let i = 0; i + 1 < coupes.length; i++) {
      const [t0, t1] = [coupes[i]!, coupes[i + 1]!];
      if (t1 - t0 < 1e-4) continue;
      const milieu = (t0 + t1) / 2;
      const m = point(milieu);
      const type = milieu < debut || milieu > fin ? null : nature(m, { x: m.x + v.x, y: m.y + v.y }, { x: m.x - v.x, y: m.y - v.y });
      const dernier = traits[traits.length - 1];
      if (ouvert && dernier && dernier.type === type) dernier.t1 = t1;
      else if (type) traits.push({ type, t0, t1 });
      ouvert = type !== null;
    }
    for (const t of traits) if (t.t1 - t.t0 > 0.03) lignes.push({ type: t.type, a: point(t.t0), b: point(t.t1) });
  };

  /** Dernier corps qui en cachait un autre : il cache souvent le tronçon suivant aussi. */
  let cache: Corps | undefined;
  const depasse = (c: Corps, m: Vec, h: number): boolean => contient(c.bords, m) && c.pans.every((q) => valeur(q.altitude, m) > h);
  plans.forEach((p, i) => {
    plans.slice(i + 1).forEach((q, k) => {
      const f = moins(p, q);
      // Presque la même pente : l'œil ne voit pas de pli.
      if (Math.hypot(f.a, f.b) < 0.03) return;
      suivre(f, [...bords, ...plans.filter((g) => g !== p).map((g) => moins(g, p))], 1, (m, plus, autre) => {
        const h = valeur(p, m);
        if (cache && depasse(cache, m, h + 1e-4)) return null;
        cache = corps.find((c) => depasse(c, m, h + 1e-4));
        if (cache || surface(m) < h - 1e-4) return null;
        const [hp, hq] = [surface(plus), surface(autre)];
        const porte = (g: Affine, v: Vec, s: number): boolean => Math.abs(valeur(g, v) - s) < 1e-4;
        // Du côté où f > 0, `p` est le plus haut des deux : en creux c'est lui qu'on voit, en bosse c'est `q`.
        if (porte(p, plus, hp) && porte(q, autre, hq)) return 'noue';
        if (porte(q, plus, hp) && porte(p, autre, hq)) return p.a * q.a + p.b * q.b < -0.94 * Math.hypot(p.a, p.b) * Math.hypot(q.a, q.b) ? 'faitage' : 'aretier';
        return null;
      }, [porteurs[i]!, porteurs[i + 1 + k]!]);
    });
  });
  // Sans pignon, un bord ne change de nature qu'en croisant un autre bord : sur une grande maison, on s'épargne les plis.
  const tout = plans.length <= 24 || corps.some((c) => c.pans.length < c.bords.length);
  const plis = tout ? plans.flatMap((p, i) => [p, ...plans.slice(i + 1).map((q) => moins(p, q))]) : plans;
  for (const f of bords) {
    const c = corps.find((k) => k.bords.includes(f))!;
    suivre(f, [...bords.filter((g) => g !== f), ...plis], aire(c.emprise) > 0 ? 1 : -1, (_m, dedans, dehors) => {
      const [h, h2] = [surface(dedans), surface(dehors)];
      if (h < 0) return null;
      if (h2 < 0) return h < 3 * D ? 'egout' : 'rive';
      // Un pignon qui dépasse du toit voisin.
      return Math.abs(h - h2) > 5 * D ? 'rive' : null;
    }, [corps.filter((k) => k.bords.some((g) => memePlan(f, g)))]);
  }
  return lignes;
}
