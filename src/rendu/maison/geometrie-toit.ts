import { type Piece, type SegmentMur, arete, estConvexe } from '../../modele/plan';
import type { Vec } from '../contrat';
import { aire } from '../formes';

/**
 * Géométrie du toit automatique, sans dessin.
 *
 * Chaque pièce porte un toit en croupe : l'altitude d'un point est sa distance à l'égout le plus
 * proche. Le toit de la maison est le PLUS HAUT de tous : les noues sont là où deux toits se croisent.
 * Une arête entièrement commune à deux pièces ne porte pas de pan : le faîtage la traverse, et une
 * aile étroite se prolonge jusque dans le pan de sa voisine.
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
  /** Emprise de chaque pièce, débord compris (les ailes entrent sous leur voisine). */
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

/** Intervalle de t (0..1 sur [a, b]) où toutes les contraintes sont vraies. */
function intervalle(a: Vec, b: Vec, zone: readonly Affine[]): [number, number] | null {
  let t0 = 0;
  let t1 = 1;
  for (const f of zone) {
    const va = valeur(f, a);
    const vb = valeur(f, b);
    if (va < -EPS && vb < -EPS) return null;
    // Droite posée sur la limite : le bruit de calcul ne doit pas la couper.
    if (va >= -EPS && vb >= -EPS) continue;
    if (va < 0 && vb > va) t0 = Math.max(t0, va / (va - vb));
    else if (vb < 0 && va > vb) t1 = Math.min(t1, va / (va - vb));
  }
  return t1 - t0 > 1e-6 ? [t0, t1] : null;
}

export function calculerToit(pieces: readonly Piece[], segments: readonly SegmentMur[], debord = 0.42, forme: 'croupe' | 'pignons' = 'croupe'): Toit {
  const l = (s: SegmentMur): number => longueur(s.a, s.b);
  /** Voisine qui couvre toute l'arête, s'il y en a une. */
  const voisine = (p: Piece, cote: number): string | null => {
    const e = arete(p, cote);
    for (const q of pieces) {
      if (q === p) continue;
      let couvert = 0;
      for (const s of segments) {
        const lies = (s.piece === p.id && s.autre === q.id) || (s.piece === q.id && s.autre === p.id);
        const ecart = (v: Vec): number => Math.abs((v.x - e.a.x) * e.normale.x + (v.y - e.a.y) * e.normale.y);
        if (s.type === 'cloison' && lies && ecart(s.a) < 0.08 && ecart(s.b) < 0.08) couvert += l(s);
      }
      if (couvert > e.longueur - 0.15) return q.id;
    }
    return null;
  };
  const jonctions = pieces.map((p) => p.contour.map((_, k) => voisine(p, k)));

  const corps: Corps[] = pieces.map((p, i) => {
    const jonction = jonctions[i]!;
    const ouverts = new Set<number>();
    jonction.forEach((v, k) => v && ouverts.add(k));
    const cotes = p.contour.map((_, k) => arete(p, k).longueur);
    if (forme === 'pignons' && p.contour.length === 4 && ouverts.size < 2) {
      // Pignons sur les deux petits côtés d'une pièce allongée.
      const k = cotes[0]! + cotes[2]! < cotes[1]! + cotes[3]! ? 0 : 1;
      if ([k + 1, (k + 3) % 4].every((c) => !ouverts.has(c))) [k, k + 2].forEach((c) => ouverts.add(c));
    }
    // Garder toujours au moins deux pans.
    if (ouverts.size > p.contour.length - 2) ouverts.clear();
    const saillies = cotes.map((_, k) => (jonction[k] && ouverts.has(k) ? 0 : debord));
    let emprise = decalerCotes(p.contour, saillies);
    const haut = Math.max(0, ...pansDePolygone(emprise, p.id, ouverts).flatMap((pan) => pan.poly.map((v) => valeur(pan.altitude, v))));
    jonction.forEach((id, k) => {
      if (!id || !ouverts.has(k)) return;
      const j = pieces.findIndex((q) => q.id === id);
      // Même largeur des deux côtés : le faîtage continue tout droit, rien à prolonger.
      if (jonctions[j]!.includes(p.id)) return;
      const e = arete(p, k);
      const q = pieces[j]!;
      const profondeur = Math.max(...q.contour.map((v) => (v.x - e.a.x) * e.normale.x + (v.y - e.a.y) * e.normale.y));
      saillies[k] = Math.min(haut, profondeur / 2 + 0.01);
    });
    emprise = decalerCotes(p.contour, saillies);
    if (!estConvexe(emprise)) emprise = decalerCotes(p.contour, cotes.map(() => debord));
    return { emprise, bords: bordsDe(emprise), pans: pansDePolygone(emprise, p.id, ouverts) };
  });

  const lignes: LigneToit[] = [];
  const ajouter = (type: LigneToit['type'], a: Vec, b: Vec, f: Affine, moi: readonly number[]): void => {
    let restes: [number, number][] = [[0, 1]];
    corps.forEach((c, j) => {
      if (moi.includes(j)) return;
      const zone = auDessus(c, f, j < moi[0]!);
      const cache = zone && intervalle(a, b, zone);
      if (!cache) return;
      restes = restes.flatMap(([t0, t1]): [number, number][] => [[t0, Math.min(t1, cache[0])], [Math.max(t0, cache[1]), t1]]).filter(([t0, t1]) => t1 > t0);
    });
    const p = (t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    for (const [t0, t1] of restes) if ((t1 - t0) * longueur(a, b) > 0.03) lignes.push({ type, a: p(t0), b: p(t1) });
  };
  /** Droite f = 0 réduite à ce que permettent les contraintes. */
  const croisement = (f: Affine, zone: readonly Affine[]): [Vec, Vec] | null => {
    const n = Math.hypot(f.a, f.b);
    if (n < 1e-4) return null;
    const p = { x: (-f.a * f.c) / (n * n), y: (-f.b * f.c) / (n * n) };
    const a = { x: p.x - (f.b / n) * 500, y: p.y + (f.a / n) * 500 };
    const b = { x: p.x + (f.b / n) * 500, y: p.y - (f.a / n) * 500 };
    const t = intervalle(a, b, zone);
    if (!t) return null;
    const q = (u: number): Vec => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
    return [q(t[0]), q(t[1])];
  };
  const domaine = (c: Corps, pan: Pan): Affine[] => [...c.bords, ...c.pans.filter((q) => q !== pan).map((q) => moins(q.altitude, pan.altitude))];

  corps.forEach((c, i) => {
    c.pans.forEach((pan, u) => {
      corps.forEach((autre, j) => {
        if (j === i) return;
        const zone = auDessus(autre, pan.altitude, j < i);
        if (zone) pan.visibles = pan.visibles.flatMap((v) => retirer(v, zone));
        if (j < i) return;
        for (const q of autre.pans) {
          const s = croisement(moins(pan.altitude, q.altitude), [...domaine(c, pan), ...domaine(autre, q)]);
          if (s) ajouter('noue', s[0], s[1], pan.altitude, [i, j]);
        }
      });
      for (const q of c.pans.slice(u + 1)) {
        const s = croisement(moins(pan.altitude, q.altitude), domaine(c, pan));
        if (!s) continue;
        const oppose = pan.altitude.a * q.altitude.a + pan.altitude.b * q.altitude.b < -0.94;
        ajouter(oppose ? 'faitage' : 'aretier', s[0], s[1], pan.altitude, [i]);
      }
      pan.poly.forEach((a, k) => {
        const b = pan.poly[(k + 1) % pan.poly.length]!;
        const bord = c.bords.findIndex((f) => Math.abs(valeur(f, a)) < 1e-3 && Math.abs(valeur(f, b)) < 1e-3);
        if (bord < 0 || longueur(a, b) < 1e-3) return;
        if (bord === pan.cote) ajouter('egout', a, b, pan.altitude, [i]);
        else if (!jonctions[i]![bord]) ajouter('rive', a, b, pan.altitude, [i]);
      });
    });
  });

  const altitude = (p: Vec): number =>
    Math.max(0, ...corps.map((c) => (c.bords.every((f) => valeur(f, p) >= 0) ? Math.min(...c.pans.map((q) => valeur(q.altitude, p))) : 0)));

  return {
    pans: corps.flatMap((c) => c.pans),
    lignes: relier(lignes.flatMap((l) => (l.type === 'noue' ? vraieNoue(l, altitude) : [l]))),
    emprises: corps.map((c) => c.emprise),
    altitude,
  };
}

/**
 * Deux plans peuvent se croiser sous un troisième qui les prolonge sans pli (deux pièces alignées) :
 * on ne garde que la portion où la surface forme vraiment un creux.
 */
function vraieNoue(l: LigneToit, altitude: (p: Vec) => number): LigneToit[] {
  const n = 60;
  const t = longueur(l.a, l.b);
  const d = { x: ((l.b.y - l.a.y) / t) * 0.03, y: (-(l.b.x - l.a.x) / t) * 0.03 };
  const p = (i: number): Vec => ({ x: l.a.x + ((l.b.x - l.a.x) * i) / n, y: l.a.y + ((l.b.y - l.a.y) * i) / n });
  const creux = (i: number): boolean => {
    const m = p(i + 0.5);
    return altitude({ x: m.x + d.x, y: m.y + d.y }) + altitude({ x: m.x - d.x, y: m.y - d.y }) - 2 * altitude(m) > 0.004;
  };
  const res: LigneToit[] = [];
  for (let i = 0; i < n; ) {
    if (!creux(i)) {
      i++;
      continue;
    }
    const debut = i;
    while (i < n && creux(i)) i++;
    if (i - debut > 1) res.push({ ...l, a: p(debut), b: p(i) });
  }
  return res;
}

/** Recolle les morceaux alignés et de même nature : un seul long trait au lieu de deux. */
function relier(lignes: LigneToit[]): LigneToit[] {
  const res = [...lignes];
  for (let i = 0; i < res.length; i++) {
    for (let j = i + 1; j < res.length; j++) {
      const p = res[i]!;
      const q = res[j]!;
      if (p.type !== q.type) continue;
      for (const [a, b, c, d] of [[p.a, p.b, q.a, q.b], [p.a, p.b, q.b, q.a], [p.b, p.a, q.a, q.b], [p.b, p.a, q.b, q.a]] as const) {
        const aligne = ((b.x - a.x) * (d.x - c.x) + (b.y - a.y) * (d.y - c.y)) / (longueur(a, b) * longueur(c, d));
        if (longueur(b, c) > 0.02 || aligne < 0.999) continue;
        res[i] = { type: p.type, a, b: d };
        res.splice(j, 1);
        j = i;
        break;
      }
    }
  }
  return res;
}
