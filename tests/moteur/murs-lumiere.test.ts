import { describe, expect, it } from 'vitest';
import { FLOTTANTS_LUMIERE } from '../../src/jeu/moteur/gl';
import { FORMES, type LumierePosee, ecrireLumiere } from '../../src/jeu/moteur/lumieres-gl';
import { type Murs, couper, ecransDe, feuParOuvertures, obstaclesDe, regarder, voir } from '../../src/jeu/moteur/murs-lumiere';
import { contient } from '../../src/jeu/moteur/placement';
import { toitDe } from '../../src/jeu/moteur/moteur';
import type { PlanMaison } from '../../src/modele/plan';
import type { Vec } from '../../src/rendu/contrat';
import { lumiereFlamme, lumiereOuverture } from '../../src/rendu/lumieres';
import { bati, maison, porte } from './maison-lumiere';

const M = maison();
const murs = (plans: readonly PlanMaison[] = [M], ouvertes: readonly string[] = [], toit = 0): Murs => ({ plans, ouverte: (_, o) => (ouvertes.includes(o) ? 1 : 0), toit: () => toit });
const flamme = (x: number, y: number, r = 6): LumierePosee => ({ l: lumiereFlamme(x, y, r), part: 1 });
/** Part de lumière reçue en ce point, sans compter la distance. */
const recue = (l: readonly LumierePosee[], x: number, y: number): number => l.reduce((s, q) => s + (!q.l.decoupe || contient(q.l.decoupe, { x, y }) ? (q.trous?.some((t) => contient(t, { x, y })) ? 0 : q.part) : 0), 0);
/** Une grille de points dans une pièce, loin des murs. */
const dans = (x0: number, y0: number, x1: number, y1: number): Vec[] => Array.from({ length: 64 }, (_, k) => ({ x: x0 + ((x1 - x0) * ((k % 8) + 0.5)) / 8, y: y0 + ((y1 - y0) * (Math.floor(k / 8) + 0.5)) / 8 }));
const GAUCHE = dans(6.3, 6.3, 9.7, 10.7);
const DROITE = dans(10.3, 6.3, 13.7, 10.7);

describe('ce qu’une lumière voit', () => {
  it('un lampadaire contre une maison : rien dans aucune pièce, tout son côté éclairé, et le mur aussi', () => {
    const r = couper(flamme(14.9, 8.5), murs());
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ dehors: true, etoile: true });
    for (const p of [...GAUCHE, ...DROITE]) expect(recue(r, p.x, p.y)).toBe(0);
    for (const p of dans(14.3, 4, 20, 13)) expect(recue(r, p.x, p.y)).toBe(1);
    expect(recue(r, 14, 8.5)).toBe(1);
    // Derrière la maison, l'ombre ; derrière le coin aussi.
    expect(recue(r, 5, 8.5)).toBe(0);
  });
  it('loin de tout mur, c’est la même lumière, au bit près', () => {
    const q = flamme(40, 40);
    expect(couper(q, murs())).toEqual([q]);
    expect(couper(q, murs())[0]).toBe(q);
  });
  it.each(Array.from({ length: 24 }, (_, i) => i))('autour de la maison, sous tous les angles, rien n’entre (%i)', (i) => {
    const a = (i / 24) * 2 * Math.PI;
    const r = couper(flamme(10 + Math.cos(a) * 6.1, 8.5 + Math.sin(a) * 4.7, 14), murs());
    for (const p of [...GAUCHE, ...DROITE]) expect(recue(r, p.x, p.y)).toBe(0);
  });
  it('de chaque point d’une pièce fermée, rien ne sort et rien ne passe la cloison', () => {
    for (const p of GAUCHE) {
      const r = couper(flamme(p.x, p.y, 9), murs());
      for (const q of GAUCHE) expect(recue(r, q.x, q.y)).toBe(1);
      for (const q of [...DROITE, { x: 5.5, y: 8 }, { x: 8, y: 5.4 }, { x: 8, y: 11.6 }, { x: 5.5, y: 5.5 }]) expect(recue(r, q.x, q.y)).toBe(0);
    }
  });
  it.each([30, 45, 70, 90, 120, 150])('un coin de %i° ne laisse rien fuir, du dedans ni du dehors', (degres) => {
    const a = (degres * Math.PI) / 180;
    const T = bati('t', 0, 0, [[0, 0], [7, 0], [7 * Math.cos(a), 7 * Math.sin(a)]], [[0, 1], [1, 2], [2, 0]]);
    const g = { x: (7 + 7 * Math.cos(a)) / 3, y: (7 * Math.sin(a)) / 3 };
    const c = T.coins;
    const ecart = (p: Vec): number => Math.min(...c.map((q, i) => { const r = c[(i + 1) % 3]!; const [vx, vy] = [r.x - q.x, r.y - q.y]; const t = Math.max(0, Math.min(1, ((p.x - q.x) * vx + (p.y - q.y) * vy) / (vx * vx + vy * vy))); return Math.hypot(q.x + vx * t - p.x, q.y + vy * t - p.y); }));
    const grille = Array.from({ length: 3600 }, (_, k) => ({ x: -9 + (k % 60) * 0.35 + 0.013, y: -5 + Math.floor(k / 60) * 0.3 + 0.017 }));
    const dedans = couper(flamme(g.x, g.y, 14), murs([T]));
    // La pointe du mur lui-même est éclairée : on regarde au-delà.
    const bout = 0.4 / Math.sin(Math.min(a, (Math.PI - a) / 2) / 2);
    for (const p of grille) if (!contient(c, p) && ecart(p) > 0.3 && !c.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < bout)) expect(recue(dedans, p.x, p.y)).toBe(0);
    for (let k = 0; k < 16; k++) { const d = couper(flamme(g.x + 9 * Math.cos(k * 0.393), g.y + 9 * Math.sin(k * 0.393), 20), murs([T])); for (const p of grille) if (contient(c, p) && ecart(p) > 0.3) expect(recue(d, p.x, p.y)).toBe(0); }
  });
  it('porte ouverte : un faisceau passe, et lui seul ; entrouverte, un filet plus étroit', () => {
    const source = flamme(8, 8.5);
    const r = couper(source, murs([M], ['maison-1-dedans']));
    expect(r).toHaveLength(2);
    expect(recue(r, 12, 8.5)).toBe(1);
    expect(recue(r, 10.6, 6.5)).toBe(0);
    const aire = (k: number): number => dans(10.2, 6.2, 13.8, 10.8).filter((p) => recue(couper(source, { ...murs(), ouverte: () => k }), p.x, p.y)).length;
    expect(aire(1)).toBeGreaterThan(aire(0.5));
    expect(aire(0.5)).toBeGreaterThan(0);
    expect(aire(0)).toBe(0);
  });
  it.each([[10, 8.52], [10.03, 8.1], [9.2, 7.4], [11.5, 9.9], [8, 8.5]])('porte ouverte, lampe en (%f ; %f) : le bout du mur l’arrête aussi', (x, y) => {
    const PIERRE: PlanMaison = { ...M, id: 'pierre', murs: M.murs!.map((m) => ({ ...m, materiau: 'pierre' as const })) };
    const e = obstaclesDe(PIERRE).find((o) => o.porte?.id === 'maison-1-dedans')!.e;
    expect(e).toBeGreaterThan(0.04);
    const r = couper(flamme(x, y, 9), murs([PIERRE], ['maison-1-dedans']));
    // La vérité, pas à pas : le rayon touche-t-il le mur, de part et d'autre de la baie (8 à 9) ?
    const cache = (q: Vec, marge: number): boolean => Array.from({ length: 2000 }, (_, k) => k / 2000).some((t) => { const [u, v] = [x + (q.x - x) * t, y + (q.y - y) * t]; return Math.abs(u - 10) < e + marge && (v < 8 + marge || v > 9 - marge); });
    const fins = [...dans(6.3, 6.3, 9.6, 10.7), ...dans(10.4, 6.3, 13.7, 10.7), ...dans(9.3, 6.3, 9.7, 10.7), ...dans(10.3, 6.3, 10.7, 10.7)];
    let vus = 0;
    for (const q of fins) {
      if (cache(q, 0.01) !== cache(q, -0.01)) continue; // juste au bord
      vus++;
      expect([q, recue(r, q.x, q.y)]).toEqual([q, cache(q, 0) ? 0 : 1]);
    }
    expect(vus).toBeGreaterThan(200);
  });
  it('sous un toit fermé, ce qui passe par la porte ne se voit pas ; à demi levé, à demi', () => {
    const torche = flamme(8, 11.8, 5);
    expect(recue(couper(torche, murs([M], ['maison-1-dehors'])), 8, 10)).toBe(1);
    expect(recue(couper(torche, murs([M], ['maison-1-dehors'], 1)), 8, 10)).toBe(0);
    expect(recue(couper(torche, murs([M], ['maison-1-dehors'], 0.4)), 8, 10)).toBeCloseTo(0.6);
  });
  it('un toit fermé garde la lumière au sol, sauf pour la lampe pendue sous son bord', () => {
    const m = { ...murs([M], [], 1), egouts: toitDe };
    expect(recue(couper(flamme(15.5, 8.5), m), 14.2, 8.5)).toBe(0);
    expect(recue(couper(flamme(15.5, 8.5), m), 16.5, 8.5)).toBe(1);
    expect(recue(couper(flamme(14.25, 8.5), m), 14.3, 9)).toBe(1);
  });
  it('une fenêtre l’arrête', () => expect(recue(couper(flamme(7, 8.5), murs([M], ['maison-1-fenetre'])), 5, 8.5)).toBe(0));
  it('un muret et des poteaux ne l’arrêtent pas ; un passage sans battant non plus', () => {
    const carre = (genre?: 'muret' | 'poteaux'): PlanMaison => bati('m', 0, 0, [[0, 0], [4, 0], [4, 4], [0, 4]], [[0, 1, genre], [1, 2, genre], [2, 3, genre], [3, 0, genre]]);
    for (const g of ['muret', 'poteaux'] as const) { const q = flamme(-1, 2); expect(couper(q, murs([carre(g)]))[0]).toBe(q); }
    const libre = bati('m', 0, 0, [[0, 0], [4, 0], [4, 4], [0, 4]], [[0, 1], [1, 2], [2, 3], [3, 0]], [{ ...porte('p', 'm-m3', 0.5), libre: true }]);
    expect(recue(couper(flamme(-1, 2), murs([libre])), 2, 2)).toBe(1);
  });
  it('la lueur d’une fenêtre n’entre pas chez le voisin', () => {
    const l = lumiereOuverture(5.8, 8.5, Math.PI, 1, 2.2);
    const voisin = maison('maison-2', -4, 6);
    const r = couper({ l, part: 1 }, murs([M, voisin]));
    expect(recue([{ l, part: 1 }], 3.7, 8.5)).toBe(1);
    expect(recue(r, 3.7, 8.5)).toBe(0);
    expect(recue(r, 5, 8.5)).toBe(1);
  });
  it('une lampe sous le toit fermé d’une halle éclaire l’herbe, ni le toit, ni la maison d’à côté', () => {
    const toit = [{ x: 16, y: 6 }, { x: 20, y: 6 }, { x: 20, y: 11 }, { x: 16, y: 11 }];
    const r = couper({ ...flamme(18, 8.5, 8), trous: [toit] }, murs());
    expect(recue(r, 17, 8)).toBe(0);
    expect(recue(r, 15, 8.5)).toBe(1);
    expect(recue(r, 21, 8.5)).toBe(1);
    for (const p of DROITE) expect(recue(r, p.x, p.y)).toBe(0);
  });
  it('l’aura du personnage : coupée au mur', () => {
    expect(voir({ x: 9.5, y: 7 }, 1.2, murs())!.some((t) => contient(t, { x: 10.4, y: 7 }))).toBe(false);
    expect(voir({ x: 8, y: 8 }, 1.2, murs())).toBeNull();
  });
});

describe('les meubles du lot 7', () => {
  it('un paravent arrête la lumière', () => {
    const ecran = ecransDe({ x: 8, y: 8, angle: Math.PI / 2 }, [[{ x: -0.8, y: 0 }, { x: 0.8, y: 0 }]]);
    const r = couper(flamme(7, 8), { ...murs(), ecrans: ecran });
    expect(recue(r, 9, 8)).toBe(0);
    expect(recue(r, 7, 10)).toBe(1);
  });
  it('un feu dans un poêle sort par quatre ouvertures, en éventail', () => {
    const l = feuParOuvertures({ x: 8, y: 8.5, angle: 0 }, lumiereFlamme(0, 0, 3), { x: 0.6, y: 0.54 }, 0.23);
    expect(l).toHaveLength(4);
    const vu = (x: number, y: number): number => l.filter((q) => contient(q.decoupe!, { x, y })).length;
    for (const [x, y] of [[8, 10], [8, 7], [6.7, 8.5], [9.4, 8.5]] as const) expect(vu(x, y)).toBe(1);
    // Ni sur lui, ni devant ses coins.
    expect([vu(8, 8.5), vu(8.68, 9.12)]).toEqual([0, 0]);
    for (const q of l) for (const p of DROITE) expect(recue(couper({ l: q, part: 1 }, murs()), p.x, p.y)).toBe(0);
  });
});

describe('ce que la carte graphique reçoit', () => {
  const sommets = (q: LumierePosee): number[][] => { const v: number[][] = []; ecrireLumiere({ ajouter: (...x) => void v.push(x) }, q, 3); return v; };
  it('l’éventail remplit ce qu’elle voit, et une lampe du dehors reste du dehors', () => {
    const [q] = couper(flamme(14.9, 8.5), murs());
    const v = sommets(q!);
    expect(v[0]).toHaveLength(FLOTTANTS_LUMIERE);
    expect(v.length % 3).toBe(0);
    for (const s of v) expect(s[11]).toBe(0);
    const eventail = (forme: number): Vec[][] => Array.from({ length: v.length / 3 }, (_, i) => v.slice(i * 3, i * 3 + 3)).filter((t) => t[0]![5] === forme && t[0]![0] === q!.l.x && t[0]![1] === q!.l.y).map((t) => t.map(([x, y]) => ({ x: x!, y: y! })));
    const tours = eventail(FORMES.tout);
    for (const p of [...DROITE, ...dans(14.3, 4, 20, 13)]) expect(tours.some((t) => contient(t, p))).toBe(contient(q!.l.decoupe!, p));
  });
});

it('le halo et le cœur d’une lampe contre un mur : la même découpe, près d’elle seulement', () => {
  for (const [x, forme, r] of [[14.9, FORMES.voile, 0.6 * 6], [14.3, FORMES.voile, 0.6 * 6], [14.3, FORMES.coeur, 0.55]] as const) {
    const [q] = couper(flamme(x, 8.5), murs());
    const v: number[][] = [];
    ecrireLumiere({ ajouter: (...n) => void v.push(n) }, q!, 0);
    const pres = Array.from({ length: v.length / 3 }, (_, i) => v.slice(i * 3, i * 3 + 3)).filter((t) => t[0]![5] === forme);
    const pleins = pres.filter((t) => t[0]![0] === x && t[0]![1] === 8.5).map((t) => t.map((s) => ({ x: s[0]!, y: s[1]! })));
    for (const p of dans(x - r, 8.5 - r, x + r, 8.5 + r)) if (Math.hypot(p.x - x, p.y - 8.5) < r) expect([x, forme, p, pleins.some((t) => contient(t, p))]).toEqual([x, forme, p, contient(q!.l.decoupe!, p)]);
    for (const t of pres) for (const s of t) expect(Math.max(Math.abs(s[0]! - x), Math.abs(s[1]! - 8.5))).toBeLessThan(r * 1.3);
  }
  // Assez loin du mur, son cœur n'a rien à découper.
  const v: number[][] = [];
  ecrireLumiere({ ajouter: (...n) => void v.push(n) }, couper(flamme(14.9, 8.5), murs())[0]!, 0);
  expect(v.some((s) => s[5] === FORMES.coeur)).toBe(false);
});
it('les murs d’une maison ne se recalculent pas', () => expect(obstaclesDe(M)).toBe(obstaclesDe(M)));
it('un village de trente lampes se coupe en quelques millisecondes', () => {
  const plans = Array.from({ length: 25 }, (_, i) => maison(`v-${i}`, (i % 5) * 12, Math.floor(i / 5) * 9));
  const lampes = Array.from({ length: 30 }, (_, i) => flamme((i % 6) * 10 - 1, Math.floor(i / 6) * 9 - 1.5, 5));
  for (let i = 0; i < 5; i++) lampes.forEach((q) => couper(q, murs(plans)));
  const debut = performance.now();
  for (let i = 0; i < 10; i++) lampes.forEach((q) => couper(q, murs(plans)));
  expect((performance.now() - debut) / 10).toBeLessThan(20);
  expect(regarder({ x: 200, y: 200 }, 5, [], () => 0)).toBeNull();
});
