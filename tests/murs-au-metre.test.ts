import { describe, expect, it, vi } from 'vitest';
import { MURS } from '../src/donnees/materiaux';
import { type GenreMur, type Ouverture, type PlanMaison, type PlanMurs } from '../src/modele/plan';
import { accorder } from '../src/modele/pont';
import { cleCase, ecrireCarreaux } from '../src/modele/sols-dedans';
import type { ObjetScene } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { type MorceauMur, avecSolsDe, cleMurs, creerMaison, lireMursBatis } from '../src/rendu/maison';
import type { Troncon } from '../src/simulation/ouvrages';
import { familleDe, mursVoulus } from '../src/simulation/troncons';

/** Contexte factice : refuse les nombres invalides et note les appels. */
function espion() {
  const journal: string[] = [];
  const noter = (cle: string, args: unknown[]): void => {
    if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) throw new Error(`${cle} : nombre invalide`);
    journal.push(`${cle} ${args.filter((a) => typeof a === 'number').join()}`);
  };
  const base: Record<string, unknown> = {
    canvas: { width: 1200, height: 1200 },
    globalAlpha: 1,
    getTransform: () => ({ a: 48, b: 0, c: 0, d: 48, e: 0, f: 0, inverse: () => ({ a: 1 / 48, b: 0, c: 0, d: 1 / 48, e: 0, f: 0 }) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
  };
  const ctx = new Proxy(base, { get: (o, cle: string) => (cle in o ? o[cle] : (...a: unknown[]) => noter(cle, a)), set: (o, cle: string, v) => ((o[cle] = v), true) }) as unknown as CanvasRenderingContext2D;
  return { ctx, journal };
}
vi.stubGlobal('document', { createElement: () => ({ getContext: () => espion().ctx }) });
vi.stubGlobal('DOMMatrix', class {});
vi.stubGlobal('Path2D', class { constructor() { return new Proxy(this, { get: () => () => undefined }); } });

type Trace = [points: [number, number][], materiau: string, genre?: GenreMur];
function bati(traces: Trace[], sol = 'bois', ouvertures: Partial<Ouverture>[] = []): PlanMurs {
  let n = 0;
  const id = (g: string): string => `${g}-${++n}`;
  const coins: { id: string; x: number; y: number }[] = [];
  const coin = ([x, y]: [number, number]): string => (coins.find((c) => c.x === x && c.y === y) ?? coins[coins.push({ id: id('coin'), x, y }) - 1]!).id;
  const murs = traces.flatMap(([pts, materiau, genre]) => pts.slice(1).map((p, i) => ({ id: id('mur'), a: coin(pts[i]!), b: coin(p), materiau, ...(genre && { genre }) })));
  const vide: PlanMurs = { id: 'm', x: 0, y: 0, angle: 0, graine: 5, toit: 'chaume', pieces: [], ouvertures: [], coins, murs, salles: [] };
  const plan = accorder(vide, id, null, sol);
  return accorder({ ...plan, ouvertures: ouvertures.map((o, i) => ({ id: `o${i}`, type: 'porte', pieceId: '', cote: 0, position: 0, largeur: 1, surMur: 0.5, ...o, murId: plan.murs[Number(o.murId ?? 0)]!.id })) }, id, plan);
}

const JOUR = envPourHeure(14, { pxParM: 48 });
const dessiner = (objets: readonly ObjetScene[], ombre = true): string[] => {
  const { ctx, journal } = espion();
  for (const o of objets) {
    o.dessiner(ctx, JOUR);
    if (ombre) o.dessinerOmbre?.(ctx, JOUR);
  }
  return journal;
};
const CLOS: [number, number][] = [[0, 0], [6, 0], [6, 4], [0, 4], [0, 0]];
const enclos = (materiau: string, genre?: GenreMur, ouvertures: Partial<Ouverture>[] = [{}], place = {}): PlanMaison => ({ ...bati([[CLOS, materiau, genre]], 'bois', genre === 'poteaux' ? [] : ouvertures), pieces: [], salles: [], ...place });
/** Les `m` premiers mètres sont faits, portes à la fin, comme les règles les rendent. */
const avance = (plan: PlanMaison, m: number): MorceauMur[] => mursVoulus(plan).flatMap((v): Troncon[] => {
  const l = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y);
  const q = Math.max(0, Math.min(l, m));
  m -= l;
  const famille = familleDe(v.cle) as Troncon['famille'];
  if (famille !== 'mur') return [{ famille, type: '', a: v.a, b: v.b, de: 0, etat: q >= l ? 'fait' : q > 0 ? 'en_cours' : 'a_faire', part: q / l }];
  const at = (t: number) => ({ x: v.a.x + ((v.b.x - v.a.x) * t) / l, y: v.a.y + ((v.b.y - v.a.y) * t) / l });
  const n = q >= l ? l : Math.floor(q);
  const fin = Math.min(l, q > n ? n + 1 : n);
  return ([[0, n, 'fait', 1], [n, fin, 'en_cours', q - n], [fin, l, 'a_faire', 0]] as const).filter(([a, b]) => b > a).map(([a, b, etat, part]) => ({ famille, type: '', murId: v.murId!, a: at(a), b: at(b), de: a, etat, part }));
});
const metres = (plan: PlanMaison, m: number): number => Object.values(lireMursBatis(plan, avance(plan, m))!.debout).reduce((s, l) => s + l.reduce((t, p) => t + p.a - p.de, 0), 0);

describe('murs bâtis au mètre', () => {
  it('sans rien de spécial, ou tout fini : le dessin de toujours', () => {
    const plan = enclos('pierre');
    expect(lireMursBatis(plan, null)).toBeNull();
    expect(lireMursBatis(plan, avance(plan, 1e6))).toBeNull();
    expect(cleMurs(null)).toBe('');
    expect(dessiner(creerMaison(plan, { bati: null }))).toEqual(dessiner(creerMaison(plan)));
    expect(dessiner(creerMaison(plan, { bati: { debout: {}, ouvertures: {} } }))).toEqual(dessiner(creerMaison(plan)));
  });
  it('retrouve les mètres faits, même quand le tronçon court à l\'envers du mur', () => {
    const plan = enclos('pierre');
    // Le tour a 20 m ; les murs entiers ne sont pas dans la liste.
    expect(metres(plan, 2)).toBeCloseTo(2, 5);
    const [mur] = plan.murs!;
    const [a, b] = [mur!.a, mur!.b].map((c) => plan.coins!.find((q) => q.id === c)!);
    const envers: MorceauMur[] = [{ famille: 'mur', murId: mur!.id, a: { ...b! }, b: { x: b!.x - 2, y: b!.y }, de: 0, etat: 'fait', part: 1 }, { famille: 'mur', murId: mur!.id, a: { x: b!.x - 2, y: b!.y }, b: { ...a! }, de: 2, etat: 'a_faire', part: 0 }];
    expect(lireMursBatis(plan, envers)!.debout[mur!.id]).toEqual([{ de: 4, a: 6 }]);
    expect(lireMursBatis(plan, envers)!.suite).toEqual({ murId: mur!.id, s: 4, sens: -1 });
  });
  it('ne dépend ni de la place ni de l\'angle de l\'enceinte', () => {
    const ici = enclos('bois');
    const la = { ...ici, x: 41.5, y: -7, angle: 1.1 };
    expect(cleMurs(lireMursBatis(la, avance(la, 9.6)))).toBe(cleMurs(lireMursBatis(ici, avance(ici, 9.6))));
  });
  it('ne change qu\'à chaque quart de mètre', () => {
    const plan = enclos('bois');
    const cles = Array.from({ length: 21 }, (_, i) => cleMurs(lireMursBatis(plan, avance(plan, 3 + i * 0.049))));
    expect(new Set(cles).size).toBe(4);
  });
  it('pose les portes à leur tour : rien, le cadre, puis le battant', () => {
    const plan = enclos('pierre', 'muret', [{ style: 'portillon_lattes' }]);
    const o = (m: number) => lireMursBatis(plan, avance(plan, m))?.ouvertures;
    expect(o(12)).toEqual({ o0: 0 });
    expect(o(20.2)).toEqual({ o0: 0 });
    expect(o(20.7)).toEqual({ o0: 0.5 });
    expect(o(21.1)).toBeUndefined();
    const n = [20.2, 20.7, 21.1].map((m) => dessiner(creerMaison(plan, { bati: lireMursBatis(plan, avance(plan, m)) })).length);
    expect(n[0]).toBeLessThan(n[1]!);
    expect(n[1]).toBeLessThan(n[2]!);
  });
  it('dessine sans nombre invalide dans tous les états, matériaux et formes', () => {
    for (const materiau of Object.keys(MURS)) for (const genre of [undefined, 'muret', 'poteaux'] as const) {
      const plan = enclos(materiau, genre);
      for (const m of [0, 0.1, 0.25, 2.8, 6, 13.5, 19.9, 20.6]) expect(dessiner(creerMaison(plan, { bati: lireMursBatis(plan, avance(plan, m)) })).length).toBeGreaterThan(0);
    }
  });
  it('n\'a pas d\'ombre avant le premier quart de mètre, puis elle suit', () => {
    const plan = enclos('pierre');
    const ombre = (m: number): number => {
      const { ctx, journal } = espion();
      creerMaison(plan, { bati: lireMursBatis(plan, avance(plan, m)) }).forEach((o) => o.dessinerOmbre?.(ctx, JOUR));
      return journal.filter((x) => x.startsWith('lineTo')).length;
    };
    expect(ombre(0)).toBe(0);
    expect(ombre(3)).toBeGreaterThan(0);
    expect(ombre(12)).toBeGreaterThan(ombre(3));
  });
  it('garde l\'ancien mur jusqu\'au nouveau', () => {
    const plan = enclos('pierre', undefined, []);
    const t = avance(plan, 7);
    const vieux = t.filter((x) => x.etat !== 'fait').map((x) => ({ cle: 'mur/muret/bois', a: x.a, b: x.b }));
    const b = lireMursBatis(plan, t, vieux)!;
    const la = Object.values(b.anciens!).flat();
    expect(la.every((x) => x.mur === 'bois' && x.genre === 'muret')).toBe(true);
    expect(la.flatMap((x) => x.plages).reduce((s, p) => s + p.a - p.de, 0)).toBeCloseTo(13, 5);
    expect(dessiner(creerMaison(plan, { bati: b })).length).toBeGreaterThan(0);
  });
  it('ne touche pas aux murs de la maison', () => {
    const plan = bati([[CLOS, 'pierre'], [[[6, 0], [11, 0]], 'bois']]);
    const t = avance(plan, 2);
    expect(t.length).toBeGreaterThan(0);
    const b = lireMursBatis(plan, t)!;
    expect(Object.keys(b.debout)).toHaveLength(1);
    for (const opaciteToit of [0, 1]) expect(dessiner(creerMaison(plan, { opaciteToit, bati: b })).length).toBeGreaterThan(0);
  });
});

describe('sol peint dedans, en chantier', () => {
  it('montre l\'ancien sol jusqu\'à la fin', () => {
    const avant = bati([[CLOS, 'pierre']]);
    const dalles = ecrireCarreaux(new Map([[cleCase(1, 1), 'paves'], [cleCase(2, 1), 'paves']]));
    const apres = { ...avant, dalles };
    expect(avecSolsDe(apres, apres)).toBe(apres);
    expect(avecSolsDe(avant, avant)).toBe(avant);
    expect(avecSolsDe(apres, avant).dalles).toBeUndefined();
    expect(dessiner(creerMaison(avecSolsDe(apres, avant), { opaciteToit: 0 }))).toEqual(dessiner(creerMaison(avant, { opaciteToit: 0 })));
    const pierre = { ...avant, pieces: avant.pieces.map((p) => ({ ...p, sol: 'pierre' })), salles: avant.salles.map((s) => ({ ...s, sol: 'pierre' })) };
    expect(dessiner(creerMaison(avecSolsDe(pierre, avant), { opaciteToit: 0 }))).toEqual(dessiner(creerMaison(avant, { opaciteToit: 0 })));
  });
});
