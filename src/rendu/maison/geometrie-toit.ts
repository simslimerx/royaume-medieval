import { type Piece, type SegmentMur, TOLERANCE } from '../../modele/plan';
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
export function pansDePolygone(emprise: readonly Vec[], pieceId = '', ouverts: ReadonlySet<number> = new Set()): Pan[] {
  const bords = bordsDe(emprise);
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
  const tri = [...points].sort((p, q) => p.x - q.x || p.y - q.y);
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
/** Garde-fou : au-delà, les corps déjà trouvés suffisent (le toit reste continu dans tous les cas). */
const CORPS_MAX = 120;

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

export function calculerToit(pieces: readonly Piece[], segments: readonly SegmentMur[], debord = 0.42, forme: 'croupe' | 'pignons' = 'croupe'): Toit {
  const cloisons = segments.some((s) => s.type === 'cloison');
  const contours = cloisons ? reunions(pieces.map((p) => p.contour)) : pieces.map((p) => p.contour);
  const deborder = (c: readonly Vec[]): Vec[] => decalerCotes(c, c.map(() => debord));
  const pourtours = pieces.map((p) => bordsDe(deborder(p.contour)));

  /** Arêtes sans pan : les petits côtés d'un rectangle allongé, s'ils sont un mur entier d'une pièce et donnent dehors. */
  const pignons = (c: readonly Vec[], emprise: readonly Vec[]): Set<number> => {
    if (forme !== 'pignons' || c.length !== 4) return new Set();
    const cotes = c.map((v, k) => longueur(v, c[(k + 1) % 4]!));
    const k = cotes[0]! + cotes[2]! < cotes[1]! + cotes[3]! ? 0 : 1;
    return new Set([k, k + 2].filter((i) => {
      const [a, b] = [c[i]!, c[(i + 1) % 4]!];
      const proche = (p: Vec, q: Vec): boolean => longueur(p, q) < TOLERANCE;
      const entier = pieces.some((p) => p.contour.some((v, n) => {
        const w = p.contour[(n + 1) % p.contour.length]!;
        return (proche(v, a) && proche(w, b)) || (proche(v, b) && proche(w, a));
      }));
      const [p, q] = [emprise[i]!, emprise[(i + 1) % 4]!];
      const f = bordsDe(emprise)[i]!;
      const libre = [0.02, 0.2, 0.4, 0.6, 0.8, 0.98].every((t) => {
        const v = { x: p.x + (q.x - p.x) * t - f.a * 0.03, y: p.y + (q.y - p.y) * t - f.b * 0.03 };
        return !pourtours.some((bords) => contient(bords, v));
      });
      return entier && libre;
    }));
  };

  // Un corps entièrement sous un autre ne se voit pas : on l'oublie. Les plus vastes d'abord.
  const candidats = contours
    .map((c, i) => ({ c, emprise: deborder(c), id: pieces[i]?.id ?? '' }))
    .sort((p, q) => (cloisons ? Math.abs(aire(q.emprise)) - Math.abs(aire(p.emprise)) : 0));
  const gardes: (typeof candidats)[number][] = [];
  for (const k of candidats) {
    if (!cloisons || !gardes.some((g) => k.emprise.every((v) => contient(bordsDe(g.emprise), v, 0.01)))) gardes.push(k);
  }
  const corps: Corps[] = gardes.map(({ c, emprise, id }) => ({ emprise, bords: bordsDe(emprise), pans: pansDePolygone(emprise, id, pignons(c, emprise)) }));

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
  /** Distance (m) à laquelle on regarde la surface de part et d'autre d'un trait. */
  const D = 0.01;

  /** Parcourt la droite f = 0 ; `reperes` s'annulent là où le trait peut changer de nature. */
  const suivre = (f: Affine, reperes: readonly Affine[], sens: 1 | -1, nature: (m: Vec, plus: Vec, moins: Vec) => LigneToit['type'] | null): void => {
    const n = Math.hypot(f.a, f.b);
    const o = { x: (-f.a * f.c) / (n * n), y: (-f.b * f.c) / (n * n) };
    const u = { x: (f.b / n) * sens, y: (-f.a / n) * sens };
    const v = { x: (f.a / n) * D, y: (f.b / n) * D };
    const point = (t: number): Vec => ({ x: o.x + u.x * t, y: o.y + u.y * t });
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
      const m = point((t0 + t1) / 2);
      const type = nature(m, { x: m.x + v.x, y: m.y + v.y }, { x: m.x - v.x, y: m.y - v.y });
      const dernier = traits[traits.length - 1];
      if (ouvert && dernier && dernier.type === type) dernier.t1 = t1;
      else if (type) traits.push({ type, t0, t1 });
      ouvert = type !== null;
    }
    for (const t of traits) if (t.t1 - t.t0 > 0.03) lignes.push({ type: t.type, a: point(t.t0), b: point(t.t1) });
  };

  plans.forEach((p, i) => {
    for (const q of plans.slice(i + 1)) {
      const f = moins(p, q);
      // Presque la même pente : l'œil ne voit pas de pli.
      if (Math.hypot(f.a, f.b) < 0.03) continue;
      suivre(f, [...bords, ...plans.filter((g) => g !== p).map((g) => moins(g, p))], 1, (m, plus, autre) => {
        const h = valeur(p, m);
        if (Math.abs(surface(m) - h) > 1e-4) return null;
        const [hp, hq] = [surface(plus), surface(autre)];
        const porte = (g: Affine, v: Vec, s: number): boolean => Math.abs(valeur(g, v) - s) < 1e-4;
        // Du côté où f > 0, `p` est le plus haut des deux : en creux c'est lui qu'on voit, en bosse c'est `q`.
        if (porte(p, plus, hp) && porte(q, autre, hq)) return 'noue';
        if (porte(q, plus, hp) && porte(p, autre, hq)) return p.a * q.a + p.b * q.b < -0.94 ? 'faitage' : 'aretier';
        return null;
      });
    }
  });
  for (const f of bords) {
    const c = corps.find((k) => k.bords.includes(f))!;
    suivre(f, [...bords.filter((g) => g !== f), ...plans.flatMap((p, i) => [p, ...plans.slice(i + 1).map((q) => moins(p, q))])], aire(c.emprise) > 0 ? 1 : -1, (_m, dedans, dehors) => {
      const [h, h2] = [surface(dedans), surface(dehors)];
      if (h < 0) return null;
      if (h2 < 0) return h < 3 * D ? 'egout' : 'rive';
      // Un pignon qui dépasse du toit voisin.
      return Math.abs(h - h2) > 5 * D ? 'rive' : null;
    });
  }
  return lignes;
}
