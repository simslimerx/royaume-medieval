import { describe, expect, it, vi } from 'vitest';
import { MURS, SOLS } from '../src/donnees/materiaux';
import { PORTILLONS } from '../src/donnees/ouvertures';
import { type GenreMur, type Ouverture, type PlanMurs, noeudsMur, placerOuvertures, segmentsMur } from '../src/modele/plan';
import { accorder } from '../src/modele/pont';
import type { ObjetScene, Vec } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { aire } from '../src/rendu/formes';
import { creerMaison } from '../src/rendu/maison';
import { emprisesMur, poteaux, tracerMurs } from '../src/rendu/maison/murs';
import { convexe, mesurer, rentrer } from '../src/rendu/maison/textures-riches';
import { creerMeuble } from '../src/rendu/meubles';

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
const boucle = (...p: [number, number][]): [number, number][] => [...p, p[0]!];
const L = boucle([0, 0], [7, 0], [7, 3.4], [3.6, 3.4], [3.6, 6.4], [0, 6.4]);
const T = boucle([0, 0], [8, 0], [8, 3], [5.6, 3], [5.6, 6.4], [2.4, 6.4], [2.4, 3], [0, 3]);
const BIAIS = boucle([0, 1], [4.6, 0], [8, 2.6], [6.4, 6.2], [4.4, 3.9], [0.8, 5.6]);
const FORMES = { L, T, BIAIS };
const NUIT = envPourHeure(23, { pxParM: 48 });
const couche = (o: ObjetScene[], nom: string): ObjetScene => o.find((x) => x.couche === nom)!;
const dessiner = (o: ObjetScene): string[] => {
  const { ctx, journal } = espion();
  o.dessiner(ctx, NUIT);
  o.dessinerOmbre?.(ctx, NUIT);
  return journal;
};
const vecs = (p: [number, number][]): Vec[] => p.slice(0, -1).map(([x, y]) => ({ x, y }));
const traces = (p: PlanMurs) => {
  const segments = segmentsMur(p);
  const noeuds = noeudsMur(segments);
  const murs = tracerMurs(segments, noeuds, placerOuvertures(p, segments));
  return { segments, murs, piliers: poteaux(noeuds, murs) };
};

describe('sols d’une salle non convexe', () => {
  for (const [nom, forme] of Object.entries(FORMES)) {
    it.each(Object.keys(SOLS))(`${nom}, sol %s : un seul sol, sur le contour entier`, (sol) => {
      const p = bati([[forme, 'pierre']], sol);
      expect(p.salles).toHaveLength(1);
      expect(p.pieces.length).toBeGreaterThan(1);
      expect(dessiner(couche(creerMaison(p, { opaciteToit: 0 }), 'plancher')).length).toBeGreaterThan(20);
    });
    it(`${nom} : la bordure garde la même distance à tous les murs`, () => {
      const poly = vecs(forme);
      expect(convexe(poly)).toBe(false);
      const dedans = rentrer(poly, 0.4);
      expect(dedans).toHaveLength(poly.length);
      dedans.forEach((q, i) => {
        const [a, b] = [poly[i]!, poly[(i + 1) % poly.length]!];
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        expect(Math.abs((q.x - a.x) * (b.y - a.y) - (q.y - a.y) * (b.x - a.x)) / l).toBeCloseTo(0.4, 6);
      });
      expect(Math.abs(aire(dedans))).toBeLessThan(Math.abs(aire(poly)));
    });
  }
  it('le motif se cale sur la plus grande partie droite, et la bordure s’amincit dans un passage étroit', () => {
    const m = mesurer(vecs(L), 0);
    expect(m.c.x + m.utile.x0).toBeCloseTo(0, 6);
    expect(m.c.x + m.utile.x1).toBeCloseTo(7, 6);
    expect(m.c.y + m.utile.y1).toBeCloseTo(3.4, 6);
    const etroite = mesurer(vecs(boucle([0, 0], [4, 0], [4, 1.5], [6, 1.5], [6, 0], [10, 0], [10, 4], [6, 4], [6, 2.5], [4, 2.5], [4, 4], [0, 4])), 0);
    expect(etroite.etroit).toBeLessThan(etroite.r / 2);
    expect(rentrer(vecs(boucle([0, 0], [4, 0], [4, 1.5], [6, 1.5], [6, 0], [10, 0], [10, 4], [6, 4], [6, 2.5], [4, 2.5], [4, 4], [0, 4])), 0.6)).toEqual([]);
  });
  it('la lumière remplit toute la salle, quel que soit le morceau où se trouve la lampe', () => {
    const p = bati([[L, 'pierre']]);
    const clartes = p.pieces.map((q) => {
      const o = creerMaison(p, { opaciteToit: 0, piecesEclairees: p.pieces.map((x) => x.id), meubles: { [q.id]: creerMeuble('lanterne', 1.5, 1.5, 0, { graine: 1 }) } });
      const ambiance = couche(o, 'mur').lumieres!(NUIT).filter((l) => l.remplit);
      expect(ambiance).toHaveLength(1);
      expect(ambiance[0]!.decoupe).toHaveLength(6);
      return ambiance[0]!.intensite;
    });
    expect(new Set(clartes).size).toBe(1);
  });
});

describe('murs tracés un à un', () => {
  it('aucun mur entre deux morceaux d’une même salle', () => {
    expect(traces(bati([[L, 'pierre']])).segments).toHaveLength(6);
  });
  it.each(Object.keys(MURS))('murs libres en %s : ni sol ni toit, une ombre et des bouts fermés', (materiau) => {
    const p = bati([[[[0, 0], [5, 0], [5, 4], [3, 4]], materiau], [[[2, 0], [2, 2]], materiau]], 'bois', [{}, { murId: '1', type: 'fenetre' }]);
    expect(p.pieces).toEqual([]);
    const o = creerMaison(p);
    expect(o.map((x) => x.couche)).toEqual(['plancher', 'mur']);
    for (const x of o) expect(dessiner(x).length).toBeGreaterThan(10);
    expect(couche(o, 'mur').lumieres!(NUIT)).toEqual([]);
    const { piliers } = traces(p);
    for (const [x, y] of [[0, 0], [3, 4], [2, 2]]) expect(piliers.some((q) => Math.hypot(q.p.x - x!, q.p.y - y!) < 1e-6)).toBe(true);
  });
  it('un enclos accolé reste visible sous le toit fermé, pas les murs de la maison', () => {
    const maison: Trace = [boucle([0, 0], [4, 0], [4, 4], [0, 4]), 'pierre'];
    const seule = couche(creerMaison(bati([maison]), { opaciteToit: 1 }), 'mur');
    const accolee = couche(creerMaison(bati([maison, [[[4, 0], [8, 0], [8, 4]], 'bois']]), { opaciteToit: 1 }), 'mur');
    expect(dessiner({ couche: 'mur', dessiner: seule.dessiner.bind(seule) }).filter((x) => /^(fill|stroke)/.test(x))).toEqual([]);
    expect(dessiner({ couche: 'mur', dessiner: accolee.dessiner.bind(accolee) }).length).toBeGreaterThan(20);
  });
  it('jonctions en T, en croix et en biais : les murs ne se recouvrent pas', () => {
    const cas: Trace[][] = [
      [[[[0, 0], [3, 0], [6, 1.6]], 'brique'], [[[3, 0], [3, 3.6]], 'pierre'], [[[3, 0], [5, 4]], 'torchis']],
      [[[[0, 2], [6, 2]], 'marbre'], [[[3, 0], [3, 4]], 'colombages']],
      [[[[0, 0], [4, 0], [1, 3]], 'bois']],
    ];
    for (const c of cas) {
      const murs = traces(bati(c)).murs.map((m) => ({ poly: emprisesMur(m, true)[0]! }));
      const dans = (poly: Vec[], p: Vec): boolean => {
        let oui = false;
        poly.forEach((a, i) => {
          const b = poly[(i + 1) % poly.length]!;
          if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) oui = !oui;
        });
        return oui;
      };
      let doubles = 0;
      for (let x = -0.5; x < 7; x += 0.043) for (let y = -0.5; y < 4.5; y += 0.041) if (murs.filter((m) => dans(m.poly, { x, y })).length > 1) doubles++;
      expect(doubles).toBe(0);
    }
  });
  it('deux matériaux à un coin : le poteau est celui du mur le plus épais', () => {
    for (const ordre of [['bois', 'marbre'], ['marbre', 'bois']] as const) {
      const { piliers } = traces(bati([[[[0, 0], [4, 0], [4, 4]], ordre[0]], [[[4, 4], [0, 4], [0, 0]], ordre[1]]]));
      for (const [x, y] of [[0, 0], [4, 4]]) expect(piliers.find((q) => Math.hypot(q.p.x - x!, q.p.y - y!) < 1e-6)!.materiau.id).toBe('marbre');
    }
  });
  it('muret : plus mince, ombre courte ; poteaux : rien entre eux', () => {
    const [plein, muret, rangee] = [undefined, 'muret', 'poteaux'].map((g) => traces(bati([[[[0, 0], [7, 0]], 'pierre', g as GenreMur | undefined]])));
    expect(muret!.murs[0]!.epaisseur).toBeLessThan(plein!.murs[0]!.epaisseur * 0.7);
    expect(emprisesMur(rangee!.murs[0]!, true)).toEqual([]);
    expect(rangee!.piliers).toHaveLength(4);
  });
  it('passage libre : ni battant ni effet d’un état de porte', () => {
    const faire = (libre: boolean, ouverture: number): string[] =>
      dessiner(couche(creerMaison(bati([[L, 'pierre']], 'bois', [{ ...(libre && { libre: true }) }]), { opaciteToit: 0, etats: { o0: { ouverture, barree: true } } }), 'mur'));
    expect(faire(true, 0)).toEqual(faire(true, 1));
    expect(faire(false, 0)).not.toEqual(faire(false, 1));
  });
  it.each(Object.keys(PORTILLONS))('portillon %s : dans un muret, son ombre suit le battant', (style) => {
    for (const materiau of Object.keys(MURS)) {
      const p = bati([[[[0, 0], [5, 0], [5, 3]], materiau, 'muret']], 'bois', [{ style, largeur: PORTILLONS[style]!.largeur }]);
      const ombre = (ouverture: number, barree = false): string[] => {
        const o = couche(creerMaison(p, { etats: { o0: { ouverture, barree } } }), 'mur');
        return dessiner({ couche: 'mur', dessiner: () => undefined, dessinerOmbre: o.dessinerOmbre!.bind(o) });
      };
      expect(ombre(0)).not.toEqual(ombre(1));
      for (const etat of [{ ouverture: 0 }, { ouverture: 0, barree: true }, { ouverture: 0.3 }, { ouverture: 1 }]) expect(dessiner(couche(creerMaison(p, { etats: { o0: etat } }), 'mur')).length).toBeGreaterThan(40);
    }
  });
});
