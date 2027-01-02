import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Empreintes } from '../../src/jeu/moteur/empreintes';
import { type Figure, Foule, type Passant } from '../../src/jeu/moteur/foule';
import type { Atelier3D } from '../../src/jeu/moteur/gl';
import { coucher } from '../../src/jeu/moteur/dormeurs';
import type { EtatJeu } from '../../src/jeu/contrat';
import type { Env } from '../../src/rendu/contrat';

vi.mock('../../src/rendu/nature/traces', async (vrai) => ({ ...(await vrai<object>()), milieuDuTerrain: () => () => ({ neige: 1, glace: 0 }) }));

/** Une carte graphique et un canevas qui acceptent tout. */
const tout = (): unknown => new Proxy(function () {}, { get: (_, c) => (c === 'canvas' ? { width: 0, height: 0 } : c === Symbol.toPrimitive ? () => 0 : tout()), apply: () => tout(), set: () => true });
let envois = 0;
const outils = { gl: new Proxy({}, { get: (_, c) => (c === 'texSubImage2D' ? () => { envois++; } : () => ({})) }), surface: () => ({ fbo: {}, tex: {}, l: 0, h: 0 }), viser: (s: { l: number }) => { s.l = 256; }, liberer() {} } as unknown as Atelier3D;
beforeEach(() => {
  envois = 0;
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => tout() }) });
  vi.stubGlobal('Path2D', class { constructor() { return tout() as object; } });
});
afterEach(() => vi.unstubAllGlobals());

const paysan = { graine: 5, role: 'paysan', joueur: true } as Passant['personne'];
const passant = (x: number, plus: Partial<Passant> = {}): Passant => ({ id: 'joueur', x, y: 5, personne: paysan, dessin: { angle: 0, pose: 'marcher', phase: (x / 1.6) % 1 }, lieu: 'dehors', ...plus });
const vue = { x0: 0, y0: 0, x1: 20, y1: 20 };
const suivre = (f: Foule, l: Passant[], echelle = 40, cache = () => false): void => f.suivre(l, vue, echelle, 1, 0, 0, 0, { dx: 0.3, dy: 0.4 }, cache);

describe('les gens', () => {
  it('une marche droite se peint une fois, puis se rejoue', () => {
    const f = new Foule(outils);
    const marcher = (): void => { for (let i = 0; i < 160; i++) suivre(f, [passant(2 + i * 0.1)]); };
    marcher();
    const premiers = envois;
    // Seize attitudes, l’aura et le point.
    expect(premiers).toBeLessThanOrEqual(18);
    marcher();
    expect(envois).toBe(premiers);
    expect(f.marche).toBe(true);
  });
  it('à l’arrêt, rien ne réveille l’écran ; caché sous un toit ou hors de l’écran, il n’est pas dessiné', () => {
    const f = new Foule(outils);
    const debout = passant(5, { dessin: { angle: 0, pose: 'debout', phase: 0.1 } });
    suivre(f, [debout]);
    f.anime = false;
    suivre(f, [debout]);
    expect([f.marche, f.anime, f.vus.length]).toEqual([false, false, 1]);
    suivre(f, [debout], 40, () => true);
    expect(f.vus).toHaveLength(0);
    suivre(f, [passant(60)]);
    expect(f.vus).toHaveLength(0);
  });
  it('quelqu’un paraît ou s’en va, jeu en pause : c’est à montrer tant que l’écran ne l’a pas été, même si des images sont sautées', () => {
    const f = new Foule(outils);
    const debout = passant(5, { dessin: { angle: 0, pose: 'debout', phase: 0.1 } });
    const autre = passant(8, { id: 'autre', dessin: { angle: 0, pose: 'debout', phase: 0.1 } });
    suivre(f, [debout, autre]);
    f.anime = false;
    suivre(f, [debout]);
    // Le moteur n'a pas dessiné cette image-là : la suivante doit encore le demander.
    for (let i = 0; i < 5; i++) suivre(f, [debout]);
    expect(f.anime).toBe(true);
    f.anime = false;
    suivre(f, [debout]);
    expect(f.anime).toBe(false);
  });
  it('faute de temps, une corde montre son image d’avant, mais à sa vraie longueur : ses bouts ne quittent ni la main ni le licol', () => {
    const f = new Foule(outils);
    const corde = (long: number): Figure => ({ id: 'corde/b', x: 5, y: 5, angle: 0, demi: Math.max(1.08, long / 2 + 0.1), long, hauts: [0.7], cle: `corde|${long}`, peindre: () => {} });
    const montrer = (q: Figure): number => { f.suivre([], vue, 40, 1, 0, 0, 0, { dx: 0.3, dy: 0.4 }, () => false, undefined, undefined, [q], {} as Env); const v = f.vus[0]!; return (v.figure!.demi / v.attitude.de!.demi) * v.attitude.de!.long!; };
    // Le deuxième appel agrandit la réserve d'images, et repart de rien.
    montrer(corde(0.75));
    expect(montrer(corde(0.75))).toBeCloseTo(0.75);
    const { attitude } = f.vus[0]!;
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (t += 50));
    for (const long of [1.1, 0.4, 3]) {
      expect(montrer(corde(long))).toBeCloseTo(long);
      expect(f.vus[0]!.attitude).toBe(attitude);
    }
    vi.restoreAllMocks();
    expect(montrer(corde(3))).toBeCloseTo(3);
    expect(f.vus[0]!.attitude).not.toBe(attitude);
  });
  it('de loin, il garde une taille lisible, et la place à repeindre grandit avec lui', () => {
    const f = new Foule(outils);
    suivre(f, [passant(5)], 40);
    const pres = f.vus[0]!;
    suivre(f, [passant(5)], 6);
    expect(f.vus[0]!.k).toBeGreaterThan(pres.k);
    expect(f.vus[0]!.zone.x1 - f.vus[0]!.zone.x0).toBeGreaterThan(pres.zone.x1 - pres.zone.x0);
  });
  it('dit quels portails sont tenus, et garde la même liste tant que rien ne change', () => {
    const f = new Foule(outils);
    suivre(f, [passant(5, { passage: 'g1' })]);
    const { tenus } = f;
    expect([...tenus]).toEqual(['g1']);
    suivre(f, [passant(5.1, { passage: 'g1' })]);
    expect(f.tenus).toBe(tenus);
    suivre(f, [passant(5.2)]);
    expect(f.tenus.size).toBe(0);
  });
});

describe('les pas dans la neige', () => {
  const climat = (neige: number) => ({ neige, gel: 0 }) as never;
  const carte = { cote: 100 } as never;
  const piste = (...xs: number[]) => ({ graine: 1, qui: 'personne' as const, chemin: xs.map((x) => ({ x, y: 4 })), age: xs.map(() => 0), allure: 'marche' as const, taille: 1, depart: 0 });
  it('sans neige, rien ; quand la piste s’allonge, seul son bout est à repeindre', () => {
    const e = new Empreintes(outils);
    const zone = { x0: 0, y0: 0, x1: 8, y1: 8 };
    expect(e.suivre({ pistes: [piste(1, 2)], sentiers: [] }, zone, 32, carte, climat(0), 'a', 0)).toEqual([]);
    expect(e.suivre({ pistes: [piste(1, 2)], sentiers: [] }, zone, 32, carte, climat(1), 'a', 0)).toHaveLength(1);
    expect(e.suivre({ pistes: [piste(1, 2)], sentiers: [] }, zone, 32, carte, climat(1), 'a', 1000)).toEqual([]);
    const [bout] = e.suivre({ pistes: [piste(1, 2, 6)], sentiers: [] }, zone, 32, carte, climat(1), 'a', 2000);
    expect(bout).toEqual({ x0: 1, y0: 3, x1: 7, y1: 5 });
    // La neige fond : la place revient au terrain.
    expect(e.suivre({ pistes: [], sentiers: [] }, zone, 32, carte, climat(0), 'a', 3000)).toHaveLength(1);
    expect(e.poses).toHaveLength(0);
  });
});

describe('ceux qui sont montés', () => {
  it('sur l’échelle ou le toit, posés par-dessus tout, l’ombre jetée jusqu’au sol', () => {
    const f = new Foule(outils);
    suivre(f, [passant(5)]);
    const bas = f.vus[0]!;
    expect(bas.direct).toBe(false);
    suivre(f, [passant(5, { perche: 'echelle', chute: 2 })]);
    const haut = f.vus[0]!;
    expect(haut).toMatchObject({ direct: true, ombre: 0, chute: 2 });
    expect(haut.zone.y1).toBeGreaterThan(bas.zone.y1 + 0.7);
    // De très loin, c'est son point qu'on montre : il suit alors le chemin ordinaire.
    suivre(f, [passant(5, { perche: 'toit' })], 8);
    expect(f.vus[0]!.direct).toBe(false);
  });
});

describe('ceux qui dorment', () => {
  const dort = (id: string, plus: object = {}) => ({ id, x: 10, y: 8, angle: 0, personne: paysan, dessin: { angle: 0, pose: 'dormir_lit' as const, phase: 0.1 }, lieu: 'dedans' as const, maisonId: 'h', meubleId: 'lit1', ...plus });
  const etat = { meubles: [{ id: 'lit1', type: 'baldaquin', modele: 0, graine: 1, maisonId: 'h', x: 0, y: 0, angle: 0 }] } as unknown as EtatJeu;
  it('au lit : le lit reste où il est, chacun a sa place dedans', () => {
    const [a, b] = coucher(etat, [dort('a'), dort('b')]);
    expect([a!.x, a!.y]).toEqual([10, 8]);
    expect(a!.lit!.x).toBeLessThan(0);
    expect(b!.lit!.x).toBeGreaterThan(0);
    expect(a!.lit!.tous).toHaveLength(2);
    const f = new Foule(outils);
    f.suivre([a!], vue, 40, 1, 0, 0, 0, { dx: 0.3, dy: 0.4 }, () => false);
    expect(f.vus).toHaveLength(1);
    // La place à repeindre tient tout le lit.
    expect(f.vus[0]!.zone.x1 - f.vus[0]!.zone.x0).toBeGreaterThan(Math.hypot(1.85, 2.3));
    expect(f.parts.ombres[1]).toBe(0);
  });
  it('sous une hutte : la tête au fond, et le joueur se devine à travers les branches', () => {
    const [a] = coucher(etat, [dort('a', { abri: 'objet1', meubleId: 'objet1', lieu: 'dehors', angle: Math.PI / 2, dessin: { angle: Math.PI / 2, pose: 'dormir', phase: 0 } })]);
    expect(a!.dessin.angle).toBeCloseTo(0);
    const f = new Foule(outils);
    suivre(f, [a!]);
    expect(f.vus[0]).toMatchObject({ couvert: 1, direct: false });
  });
  it('laisse les autres tels quels', () => {
    const l = [passant(5)];
    expect(coucher(etat, l)).toBe(l);
  });
});
