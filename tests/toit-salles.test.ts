import { describe, expect, it } from 'vitest';
import { type Piece, type PlanMurs, segmentsMur } from '../src/modele/plan';
import { accorder } from '../src/modele/pont';
import { creerAlea } from '../src/rendu/alea';
import type { Vec } from '../src/rendu/contrat';
import { aire, boite } from '../src/rendu/formes';
import { type LigneToit, type Toit, calculerToit } from '../src/rendu/maison/geometrie-toit';

/**
 * Toit d'une salle quelconque, tracée mur par mur. Le modèle la découpe en morceaux convexes : le toit ne doit rien savoir de
 * cette découpe, et rester une seule surface sans falaise, avec un trait à chaque pli.
 */
type Contour = [number, number][];
const DEBORD = 0.42;
/** L'égout s'écarte un peu des murs presque alignés : il reste toujours au moins cette hauteur de toit au-dessus d'un mur. */
const AU_MUR = 0.15;
const v = (c: Contour): Vec[] => c.map(([x, y]) => ({ x, y }));

const FORMES: Record<string, Contour> = {
  L: [[0, 0], [9, 0], [9, 4], [4, 4], [4, 9], [0, 9]],
  T: [[0, 0], [11, 0], [11, 4], [7.5, 4], [7.5, 9], [3.5, 9], [3.5, 4], [0, 4]],
  U: [[0, 0], [12, 0], [12, 9], [8, 9], [8, 4], [4, 4], [4, 8], [0, 8]],
  croix: [[4, 0], [8, 0], [8, 4], [12, 4], [12, 8], [8, 8], [8, 11], [4, 11], [4, 8], [0, 8], [0, 4], [4, 4]],
  Z: [[0, 0], [7, 0], [7, 5], [12, 5], [12, 9], [4, 9], [4, 4], [0, 4]],
  'coude de biais': [[0, 0], [7, 0], [11, 5], [8, 7.4], [5.4, 4], [0, 4]],
  'L aux murs non parallèles': [[0, 0], [9, 0.8], [8.4, 4.6], [4.2, 4], [4.8, 9], [0.6, 8.4]],
  'T de travers': [[0, 0.5], [11, 0], [10.4, 4], [7.6, 4.4], [8.2, 9], [3.8, 9.4], [3.6, 4.2], [0.4, 4.6]],
  'angle rentrant très ouvert': [[0, 0], [10, 0], [10, 4], [5, 3.4], [0, 4]],
  'angle rentrant très fermé': [[0, 0], [10, 0], [10, 8], [5, 1.8], [4, 8], [0, 8]],
  chevron: [[0, 3], [6, 0], [12, 3], [12, 7], [6, 4], [0, 7]],
  'longue et fine en L': [[0, 0], [16, 0], [16, 5], [14, 5], [14, 2], [0, 2]],
  étoile: [[6, 0], [7.6, 4], [12, 4.4], [8.6, 7], [9.8, 11.4], [6, 8.8], [2.2, 11.4], [3.4, 7], [0, 4.4], [4.4, 4]],
  spirale: [[0, 0], [12, 0], [12, 10], [3.5, 10], [3.5, 5], [7, 5], [7, 7.5], [9, 7.5], [9, 2.8], [0, 2.8]],
};

/** Contour en étoile tiré au sort autour d'un point : murs quelconques, angles rentrants au hasard. */
function auHasard(graine: number): Contour {
  const alea = creerAlea(graine * 77);
  const n = 5 + (graine % 7);
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + alea.entre(-0.3, 0.3)) / n) * Math.PI * 2;
    const r = alea.entre(2.2, 6.5);
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}
const estRentrant = (c: readonly Vec[], i: number): boolean => {
  const [a, p, b] = [c[(i - 1 + c.length) % c.length]!, c[i]!, c[(i + 1) % c.length]!];
  return ((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) * Math.sign(aire(c)) < -1e-7;
};
for (let g = 1, k = 0; k < 30; g++) {
  const c = auHasard(g);
  if (!v(c).some((_, i) => estRentrant(v(c), i))) continue;
  FORMES[`au hasard n° ${g}`] = c;
  k++;
}

/** Coupe à chaque angle rentrant, dans une direction tirée au sort entre les prolongements de ses deux murs. */
function decouperAuHasard(c: Vec[], graine: number): Vec[][] {
  const alea = creerAlea(graine);
  const rentrants = c.flatMap((_, i) => (estRentrant(c, i) ? [i] : []));
  if (!rentrants.length) return [c];
  const i = alea.choix(rentrants);
  const n = c.length;
  const [a, p, b] = [c[(i - 1 + n) % n]!, c[i]!, c[(i + 1) % n]!];
  const dir = (q: Vec, r: Vec): Vec => ({ x: (r.x - q.x) / Math.hypot(r.x - q.x, r.y - q.y), y: (r.y - q.y) / Math.hypot(r.x - q.x, r.y - q.y) });
  const [u, w] = [dir(a, p), dir(b, p)];
  const t = alea.choix([0, 1, alea.suivant()]);
  const d = { x: u.x * (1 - t) + w.x * t, y: u.y * (1 - t) + w.y * t };
  let mieux: { t: number; k: number; h: Vec } | null = null;
  for (let k = 0; k < n; k++) {
    if (k === i || (k + 1) % n === i) continue;
    const [q, r] = [c[k]!, c[(k + 1) % n]!];
    const e = { x: r.x - q.x, y: r.y - q.y };
    const det = d.x * e.y - d.y * e.x;
    if (Math.abs(det) < 1e-9) continue;
    const s = ((q.x - p.x) * e.y - (q.y - p.y) * e.x) / det;
    const m = ((q.x - p.x) * d.y - (q.y - p.y) * d.x) / det;
    if (s > 1e-6 && m >= -1e-9 && m <= 1 + 1e-9 && (!mieux || s < mieux.t)) mieux = { t: s, k, h: { x: p.x + d.x * s, y: p.y + d.y * s } };
  }
  const { k, h } = mieux!;
  const suite = (de: number, vers: number): Vec[] => Array.from({ length: ((vers - de + n) % n) + 1 }, (_, j) => c[(de + j) % n]!);
  const net = (x: Vec[]): Vec[] => x.filter((q, j) => Math.hypot(q.x - x[(j + 1) % x.length]!.x, q.y - x[(j + 1) % x.length]!.y) > 1e-6);
  return [net([...suite(i, k), h]), net([h, ...suite((k + 1) % n, i)])]
    .filter((x) => x.length > 2 && Math.abs(aire(x)) > 1e-6)
    .flatMap((x, j) => decouperAuHasard(x, graine * 3 + j + 1));
}

/** Une salle, telle que le modèle la donne quand elle est tracée mur par mur. */
function tracer(contours: Contour[], materiau = 'pierre'): PlanMurs {
  const coins = new Map<string, { id: string; x: number; y: number }>();
  const coin = ([x, y]: [number, number]): string => {
    const cle = `${x},${y}`;
    if (!coins.has(cle)) coins.set(cle, { id: `coin-${coins.size + 1}`, x, y });
    return coins.get(cle)!.id;
  };
  const murs = contours.flatMap((c) => c.map((p, i) => ({ a: coin(p), b: coin(c[(i + 1) % c.length]!) }))).map((m, i) => ({ ...m, id: `mur-${i + 1}`, materiau }));
  let n = 1000;
  return accorder({ id: 'm', x: 0, y: 0, angle: 0, toit: 'ardoise', graine: 1, pieces: [], ouvertures: [], coins: [...coins.values()], murs, salles: [] }, (g) => `${g}-${++n}`, null);
}
const toitDuPlan = (p: PlanMurs, forme?: 'croupe' | 'pignons'): Toit => calculerToit(p.pieces, segmentsMur(p), DEBORD, forme);

/** Même forme, coupée autrement, sans murs entre ses morceaux. `murs` : les vrais murs ; sinon ils sont relus sur les morceaux. */
function toitDecoupe(c: Contour, graine: number, murs?: PlanMurs): Toit {
  const pieces = decouperAuHasard(v(c), graine).map((contour, i): Piece => ({ id: i ? `s~${i}` : 's', sol: 'bois', mur: 'bois', salle: 's', contour }));
  return calculerToit(pieces, segmentsMur(murs ?? { pieces }), DEBORD);
}
function ecart(a: Toit, b: Toit): number {
  const e = boite(a.emprises.flat());
  let max = 0;
  for (let x = e.x0 - 0.1; x < e.x1 + 0.1; x += 0.13) for (let y = e.y0 - 0.1; y < e.y1 + 0.1; y += 0.13) max = Math.max(max, Math.abs(a.altitude({ x, y }) - b.altitude({ x, y })));
  return max;
}
const dans = (p: readonly Vec[], q: Vec): boolean => {
  let oui = false;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]!;
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) oui = !oui;
  });
  return oui;
};
const auMur = (p: readonly Vec[], q: Vec): number => Math.min(...p.map((a, i) => {
  const b = p[(i + 1) % p.length]!;
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2)));
  return Math.hypot(a.x + (b.x - a.x) * t - q.x, a.y + (b.y - a.y) * t - q.y);
}));

/** Balaie la surface : aucune falaise, et un trait partout où l'on passe d'un pan à l'autre. */
function fautes(t: Toit): string[] {
  const PAS = 0.07;
  const pres = (l: LigneToit, x: number, y: number): boolean => {
    const n = Math.max(1e-9, (l.b.x - l.a.x) ** 2 + (l.b.y - l.a.y) ** 2);
    const s = Math.max(0, Math.min(1, ((x - l.a.x) * (l.b.x - l.a.x) + (y - l.a.y) * (l.b.y - l.a.y)) / n));
    return Math.hypot(l.a.x + (l.b.x - l.a.x) * s - x, l.a.y + (l.b.y - l.a.y) * s - y) < PAS * 1.6;
  };
  const res: string[] = [];
  const morceaux = t.pans.flatMap((pan) => pan.visibles.map((poly) => ({ poly, pan })));
  const e = boite(t.emprises.flat());
  let dessus: (typeof morceaux[number] | undefined)[] = [];
  for (let y = e.y0 + 0.017; y < e.y1; y += PAS) {
    const ligne: typeof dessus = [];
    for (let x = e.x0 + 0.013, k = 0; x < e.x1; x += PAS, k++) {
      const ici = morceaux.find((m) => dans(m.poly, { x, y }));
      for (const [autre, q] of [[ligne[k - 1], { x: x - PAS, y }], [dessus[k], { x, y: y - PAS }]] as const) {
        // Au bord du toit : un égout ou une rive.
        if (!ici !== !autre && k && dessus.length && !t.lignes.some((l) => (l.type === 'egout' || l.type === 'rive') && pres(l, x, y))) res.push(`bord sans trait (${x.toFixed(2)}, ${y.toFixed(2)})`);
        if (!ici || !autre || ici.pan === autre.pan) continue;
        const [f, g] = [ici.pan.altitude, autre.pan.altitude];
        const ou = `(${x.toFixed(2)}, ${y.toFixed(2)})`;
        if (Math.abs(f.a * x + f.b * y + f.c - g.a * q.x - g.b * q.y - g.c) > PAS * Math.max(1, Math.hypot(f.a, f.b), Math.hypot(g.a, g.b)) + 2e-3) res.push(`falaise ${ou}`);
        // Deux murs presque alignés font un pli que l'œil ne voit pas.
        if (Math.hypot(f.a - g.a, f.b - g.b) < 0.05) continue;
        const trait = t.lignes.some((l) => pres(l, x, y));
        if (!trait) res.push(`pas de trait ${ou}`);
      }
      ligne.push(ici);
    }
    dessus = ligne;
  }
  return res;
}

describe.each(Object.entries(FORMES))('salle : %s', (_, c) => {
  const plan = tracer([c]);
  const t = toitDuPlan(plan);
  it('même toit quelle que soit la découpe', () => {
    for (const graine of [1, 2, 3, 4, 5, 6]) {
      expect(ecart(t, toitDecoupe(c, graine, plan)), `découpe ${graine}`).toBeLessThan(0.003);
      // Sans les vrais murs, `segmentsMur` avale les bouts de moins de 5 cm : le contour lui-même bouge d'autant.
      expect(ecart(t, toitDecoupe(c, graine)), `découpe ${graine}, murs relus`).toBeLessThan(0.06);
    }
  });
  it('même toit si le tracé part d’un autre coin, ou tourne dans l’autre sens', () => {
    expect(ecart(t, toitDuPlan(tracer([[...c.slice(2), ...c.slice(0, 2)]])))).toBeLessThan(0.003);
    expect(ecart(t, toitDuPlan(tracer([[...c].reverse()])))).toBeLessThan(0.003);
  });
  it('ni trou, ni falaise, ni pli sans trait', () => {
    expect(fautes(t).slice(0, 5)).toEqual([]);
    const contour = v(c);
    const b = boite(contour);
    for (let x = b.x0 + 0.013; x < b.x1; x += 0.17) for (let y = b.y0 + 0.031; y < b.y1; y += 0.17) {
      if (!dans(contour, { x, y })) continue;
      const ici = t.pans.flatMap((q) => q.visibles).filter((q) => dans(q, { x, y }));
      expect(ici.length, `(${x}, ${y}) couvert`).toBeGreaterThan(0);
      // Deux morceaux voisins peuvent se recouvrir d'un dixième de millimètre sur leur bord commun.
      expect(ici.filter((q) => auMur(q, { x, y }) > 1e-3).length, `(${x}, ${y}) couvert une seule fois`).toBeLessThan(2);
      const h = t.altitude({ x, y });
      const d = auMur(contour, { x, y });
      // Le toit monte dès le mur, même dans un angle rentrant.
      expect(h, `(${x}, ${y})`).toBeGreaterThan(AU_MUR + Math.min(d, 0.05) * 0.7);
    }
  });
  it('l’égout suit chaque mur, et le couvre', () => {
    const contour = v(c);
    contour.forEach((a, i) => {
      const e = contour[(i + 1) % contour.length]!;
      for (const k of [0.3, 0.5, 0.7]) expect(t.altitude({ x: a.x + (e.x - a.x) * k, y: a.y + (e.y - a.y) * k })).toBeGreaterThanOrEqual(AU_MUR);
    });
  });
});

describe('maisons de plusieurs salles', () => {
  const L: Contour = [[0, 0], [9, 0], [9, 4], [4, 4], [4, 9], [0, 9]];
  it('une cloison, d’équerre ou de biais, ne change pas le toit d’une forme', () => {
    const carre: Contour = [[9, 0], [12, 0], [12, 4], [9, 4]];
    const seule = toitDuPlan(tracer([[[0, 0], [12, 0], [12, 4], [4, 4], [4, 9], [0, 9]]]));
    expect(ecart(seule, toitDuPlan(tracer([L, carre])))).toBeLessThan(0.003);
    const biais = toitDuPlan(tracer([[[0, 0], [8, 0], [7, 4], [4, 4], [4, 9], [0, 9]], [[8, 0], [12, 0], [12, 4], [7, 4]]]));
    expect(ecart(seule, biais)).toBeLessThan(0.003);
  });
  it('des murs d’équerre : le même toit que celui des pièces rectangulaires', () => {
    const rects: Contour[] = [[[0, 0], [9, 0], [9, 4], [0, 4]], [[0, 4], [4, 4], [4, 9], [0, 9]], [[9, 0], [12, 0], [12, 4], [9, 4]], [[12, 0.5], [15, 0.5], [15, 3.5], [12, 3.5]]];
    const pieces = rects.map((c, i): Piece => ({ id: `p${i}`, sol: 'bois', mur: 'bois', contour: v(c) }));
    const segments = segmentsMur({ pieces });
    const avant = calculerToit(pieces, segments, DEBORD);
    expect(ecart(avant, calculerToit(pieces.map((p) => ({ ...p, salle: p.id })), segments, DEBORD))).toBeLessThan(0.003);
  });
  it('une cour n’a pas de toit, et le toit de l’anneau descend vers elle', () => {
    const plan = tracer([[[0, 0], [12, 0], [12, 6], [8, 6], [8, 4], [4, 4], [4, 6], [0, 6]], [[0, 6], [4, 6], [4, 8], [8, 8], [8, 6], [12, 6], [12, 12], [0, 12]]]);
    const avecCour = accorder({ ...plan, salles: plan.salles.map((s) => (s.murs.length === 6 ? { ...s, cour: true as const } : s)) }, () => 'x-1');
    expect(avecCour.salles.filter((s) => s.cour)).toHaveLength(1);
    const t = toitDuPlan(avecCour);
    expect(t.altitude({ x: 6, y: 6 })).toBe(0);
    expect(t.altitude({ x: 2, y: 6 })).toBeCloseTo(2 + DEBORD, 2);
    expect(fautes(t).slice(0, 5)).toEqual([]);
  });
  it('des poteaux portent le même toit que des murs, un muret n’en porte pas', () => {
    const plan = tracer([L]);
    const genre = (g: 'poteaux' | 'muret'): PlanMurs => accorder({ ...plan, salles: [], murs: plan.murs.map((m) => ({ ...m, genre: g })) }, ((n) => (k: string) => `${k}-${++n}`)(500), null);
    expect(ecart(toitDuPlan(plan), toitDuPlan(genre('poteaux')))).toBeLessThan(0.003);
    expect(toitDuPlan(genre('muret')).pans).toHaveLength(0);
  });
  it('pignons : toujours une surface juste', () => {
    for (const c of [FORMES['L']!, FORMES['T']!, FORMES['coude de biais']!, FORMES['T de travers']!]) {
      const t = toitDuPlan(tracer([c]), 'pignons');
      expect(fautes(t).slice(0, 5)).toEqual([]);
      if (c === FORMES['L']) expect(t.lignes.some((l) => l.type === 'rive')).toBe(true);
    }
  });
  it('vingt salles de travers : une surface juste, et un calcul borné', () => {
    const alea = creerAlea(3);
    const coins = Array.from({ length: 5 }, (_, j) => Array.from({ length: 6 }, (_, i): [number, number] => [i * 3.4 + alea.entre(-0.4, 0.4), j * 3.6 + alea.entre(-0.4, 0.4)]));
    const cases = Array.from({ length: 20 }, (_, k): Contour => {
      const [i, j] = [k % 5, Math.floor(k / 5)];
      return [coins[j]![i]!, coins[j]![i + 1]!, coins[j + 1]![i + 1]!, coins[j + 1]![i]!];
    });
    const plan = tracer(cases);
    expect(plan.salles).toHaveLength(20);
    const t = toitDuPlan(plan);
    expect(t.emprises.length).toBeLessThan(60);
    expect(fautes(t).slice(0, 5)).toEqual([]);
  });
});

describe('un toit sans petits pans', () => {
  const faitages = (t: Toit): LigneToit[] => t.lignes.filter((l) => l.type === 'faitage');
  const long = (l: LigneToit): number => Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
  const surfaces = (t: Toit): number[] => t.pans.filter((p) => p.visibles.length).map((p) => p.visibles.reduce((s, q) => s + Math.abs(aire(q)), 0));

  it('T de travers : un seul long faîtage en haut, un autre pour l’aile', () => {
    const t = toitDuPlan(tracer([[[0, 0.6], [11.4, 0], [10.8, 4.2], [7.6, 4.7], [8.3, 9.2], [3.7, 9.6], [3.6, 4.5], [0.4, 4.8]]]));
    // L'aile coupe le faîtage du haut en deux moitiés au plus, bout à bout et sur la même ligne.
    const haut = faitages(t).filter((l) => Math.abs(l.b.x - l.a.x) > Math.abs(l.b.y - l.a.y));
    expect(haut.reduce((s, l) => s + long(l), 0)).toBeGreaterThan(5);
    const [a, b] = [haut[0]!.a, haut[0]!.b];
    for (const l of haut) for (const p of [l.a, l.b]) expect(Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / long(haut[0]!)).toBeLessThan(0.01);
    expect(t.lignes.filter((l) => l.type !== 'egout').every((l) => long(l) > 0.5)).toBe(true);
    expect(fautes(t).slice(0, 5)).toEqual([]);
  });
  const CINQ: Contour[] = [
    [[0, 0], [5, 0], [5, 4], [3.6, 4], [3.6, 9], [0, 9]], [[5, 0], [9, 0], [9, 5], [5, 5], [5, 4]], [[9, 0], [13, 0], [13, 9.6], [9.6, 9.6], [9.6, 5], [9, 5]],
    [[5, 5], [9, 5], [8.4, 8.6], [5.6, 8.6]], [[0, 9], [3.6, 9], [3.6, 11.4], [0, 11.4]],
  ];
  it('grande maison de cinq salles : le faîtage du haut est droit, et aucun pan n’est minuscule', () => {
    const t = toitDuPlan(tracer(CINQ));
    const haut = faitages(t).filter((l) => Math.abs(l.b.y - l.a.y) < 0.01);
    expect(new Set(haut.map((l) => l.a.y.toFixed(2))).size).toBe(1);
    expect(haut.reduce((s, l) => s + long(l), 0)).toBeGreaterThan(8);
    expect(Math.min(...surfaces(t))).toBeGreaterThan(1.5);
    expect(fautes(t).slice(0, 5)).toEqual([]);
  });
  it('un mur à peine plié, un décrochement de dix centimètres, un coin à peine coupé : le toit d’un rectangle', () => {
    const maisons: Contour[] = [
      [[0, 0], [5, 0.12], [10, 0], [10, 5], [0, 5]],
      [[0, 0], [5, 0], [5, 0.1], [10, 0.1], [10, 5], [0, 5]],
      [[0, 0], [9.8, 0], [10, 0.2], [10, 5], [0, 5]],
    ];
    for (const c of maisons) {
      const t = toitDuPlan(tracer([c]));
      expect(surfaces(t)).toHaveLength(4);
      expect(faitages(t)).toHaveLength(1);
      expect(fautes(t)).toEqual([]);
    }
  });
  it('une cloison ne change jamais le toit, même si toutes les salles deviennent convexes', () => {
    const formes: [Contour, Contour[]][] = [
      // L aux murs non parallèles, coupé d'un angle à l'autre ; puis un quadrilatère quelconque coupé en deux de travers.
      [[[0, 0], [9.4, 0.8], [8.8, 4.8], [4.4, 4.2], [5, 9.2], [0.6, 8.6]], [[[0, 0], [9.4, 0.8], [8.8, 4.8], [4.4, 4.2]], [[0, 0], [4.4, 4.2], [5, 9.2], [0.6, 8.6]]]],
      [[[0, 0], [10, 1], [9, 6], [1, 5]], [[[0, 0], [5, 0.5], [6, 5.625], [1, 5]], [[5, 0.5], [10, 1], [9, 6], [6, 5.625]]]],
    ];
    for (const [seule, coupee] of formes) {
      const deux = tracer(coupee);
      expect(deux.pieces.every((p) => p.salle === undefined)).toBe(true);
      expect(ecart(toitDuPlan(tracer([seule])), toitDuPlan(deux))).toBeLessThan(0.003);
    }
  });
});
