import { describe, expect, it, vi } from 'vitest';
import { SOLS } from '../src/donnees/materiaux';
import type { Dallage, Masque } from '../src/jeu/contrat';
import { type PlanMaison, type PlanMurs, SANS_SOL } from '../src/modele/plan';
import { cleCase, ecrireCarreaux } from '../src/modele/sols-dedans';
import { accorder } from '../src/modele/pont';
import type { ObjetScene } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { adoucir, contoursMasque, creerDallages } from '../src/rendu/exterieur/dallages';
import { creerMaison } from '../src/rendu/maison';
import { creerMeuble } from '../src/rendu/meubles';

function espion(px = 48, decal = 0) {
  const journal: string[] = [];
  const noter = (cle: string, args: unknown[]): void => {
    if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) throw new Error(`${cle} : nombre invalide`);
    journal.push(`${cle} ${args.filter((a) => typeof a === 'number').join()}`);
  };
  const base: Record<string, unknown> = {
    canvas: { width: 512, height: 512 }, globalAlpha: 1,
    getTransform: () => ({ a: px, b: 0, c: 0, d: px, e: -decal * px, f: 0, inverse: () => ({ a: 1 / px, b: 0, c: 0, d: 1 / px, e: decal, f: 0 }) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }), createRadialGradient: () => ({ addColorStop: () => undefined }),
    createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
  };
  const ctx = new Proxy(base, { get: (o, cle: string) => (cle in o ? o[cle] : (...a: unknown[]) => noter(cle, a)), set: (o, cle: string, v) => ((o[cle] = v), true) }) as unknown as CanvasRenderingContext2D;
  return { ctx, journal };
}
vi.stubGlobal('document', { createElement: () => ({ getContext: () => espion().ctx }) });
vi.stubGlobal('DOMMatrix', class {});
vi.stubGlobal('Path2D', class { constructor() { return new Proxy(this, { get: () => () => undefined }); } });

/** « # » : case peinte. */
const masque = (...lignes: string[]): Masque => ({
  largeur: lignes[0]!.length, hauteur: lignes.length,
  lignes: lignes.map((l) => [...l].reduce<number[]>((p, c, x) => (c !== '#' ? p : p[p.length - 1] === x ? [...p.slice(0, -1), x + 1] : [...p, x, x + 1]), [])),
});
const CLIMAT = { saison: 'hiver', jourDeSaison: 5, annee: 1, poids: { printemps: 0, ete: 0, automne: 0, hiver: 1 }, neige: 0.8, gel: 1 } as const;
const sol = (nom: string, cases: Masque): Pick<Dallage, 'sol' | 'graine' | 'cases'> => ({ sol: nom, graine: 4, cases });
const COUDE = masque('..........', '.#######..', '.#######..', '.###.##...', '.#####....', '.####.....', '..........');

describe('contours d’un masque', () => {
  it('un rectangle : quatre angles, l’intérieur à droite', () => {
    expect(contoursMasque(masque('....', '.##.', '.##.'))).toEqual([[{ x: 1, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 3 }, { x: 1, y: 3 }]]);
  });
  it('un trou tourne dans l’autre sens ; deux cases en pointe restent séparées', () => {
    const aire = (p: { x: number; y: number }[]): number => p.reduce((s, a, i) => s + a.x * p[(i + 1) % p.length]!.y - p[(i + 1) % p.length]!.x * a.y, 0) / 2;
    expect(contoursMasque(masque('###', '#.#', '###')).map(aire).sort((a, b) => a - b)).toEqual([-1, 9]);
    expect(contoursMasque(masque('#.', '.#')).map(aire)).toEqual([1, 1]);
  });
  it('la surface des contours est celle des cases, sur des masques au hasard', () => {
    for (let g = 0; g < 60; g++) {
      const lignes = Array.from({ length: 9 }, (_, y) => Array.from({ length: 11 }, (_x, x) => (((x * 7349 + y * 9151 + g * 31337) * 2654435761) >>> 9) % 100 < 58 ? '#' : '.').join(''));
      const m = masque(...lignes);
      const total = contoursMasque(m).reduce((s, p) => s + p.reduce((t, a, i) => t + a.x * p[(i + 1) % p.length]!.y - p[(i + 1) % p.length]!.x * a.y, 0) / 2, 0);
      expect(total).toBe(lignes.join('').split('#').length - 1);
    }
  });
});

describe('sols peints dehors', () => {
  it.each(Object.keys(SOLS))('%s se dessine de jour, de nuit et sous la neige', (nom) => {
    const [o] = creerDallages([sol(nom, COUDE), sol('terre_battue', masque('..........', '..........', '..........', '....#.....'))].slice(0, nom === 'terre_battue' ? 1 : 2));
    expect(o!.couche).toBe('sol');
    expect(o!.dessinerOmbre).toBeUndefined();
    for (const env of [envPourHeure(13), envPourHeure(23), envPourHeure(13, { climat: CLIMAT } as never)]) {
      const { ctx, journal } = espion();
      o!.dessiner(ctx, env);
      expect(journal.length).toBeGreaterThan(20);
    }
  });
  it('hors de vue, rien n’est peint ; sans case ou de matière inconnue, il n’y a pas d’objet', () => {
    const { ctx, journal } = espion(48, 100);
    creerDallages([sol('pierre', COUDE)])[0]!.dessiner(ctx, envPourHeure(13));
    expect(journal).toEqual([]);
    expect(creerDallages([])).toEqual([]);
    expect(creerDallages([sol('perdu', COUDE)])).toEqual([]);
  });
});

describe('toits sur poteaux', () => {
  /** Une maison de 6 × 4 et, contre sa façade, une galerie de 2 m. `envers` : la galerie est tracée la première. */
  const plan = (envers = false): PlanMurs => {
    let n = 0;
    const id = (g: string): string => `${g}-${++n}`;
    const coins = [[0, 0], [6, 0], [6, 4], [0, 4], [6, 6], [0, 6]].map(([x, y]) => ({ id: id('coin'), x: x!, y: y! }));
    const mur = (a: number, b: number, poteaux = false) => ({ id: id('mur'), a: coins[a]!.id, b: coins[b]!.id, materiau: 'pierre', ...(poteaux && { genre: 'poteaux' as const }) });
    const corps = (): ReturnType<typeof mur>[] => [mur(0, 1), mur(1, 2), mur(2, 3), mur(3, 0)];
    const galerie = (): ReturnType<typeof mur>[] => [mur(2, 4, true), mur(4, 5, true), mur(5, 3, true)];
    const murs = envers ? [...galerie(), ...corps()] : [...corps(), ...galerie()];
    const vide: PlanMurs = { id: 'm', x: 0, y: 0, angle: 0, graine: 5, toit: 'chaume', pieces: [], ouvertures: [], coins, murs, salles: [] };
    const p = accorder(vide, id, null);
    const facade = p.murs.find((m) => [m.a, m.b].every((c) => [coins[2]!.id, coins[3]!.id].includes(c)))!;
    return accorder({ ...p, ouvertures: [{ id: 'o', type: 'fenetre', pieceId: '', cote: 0, position: 0.5, largeur: 1, murId: facade.id, surMur: 0.5 }] }, id, p);
  };
  const NUIT = envPourHeure(23);
  const mur = (o: ObjetScene[]): ObjetScene => o.find((x) => x.couche === 'mur')!;
  it.each([false, true])('le mur commun est un mur du dehors : la pièce éclaire la galerie (galerie tracée d’abord : %s)', (envers) => {
    const p = plan(envers);
    const piece = p.salles.find((s) => s.sol !== SANS_SOL)!;
    expect(p.salles).toHaveLength(2);
    const objets = creerMaison(p, { opaciteToit: 0, piecesEclairees: p.pieces.map((x) => x.id), meubles: { [piece.id]: creerMeuble('atre_pierre', 3, 1, 0, { graine: 1 }) } });
    const lueurs = mur(objets).lumieres!(NUIT).filter((l) => !l.remplit);
    expect(lueurs.length).toBeGreaterThan(0);
    for (const l of lueurs) expect(l.decoupe!.every((q) => q.y > 4)).toBe(true);
    for (const o of objets) for (const env of [envPourHeure(13), NUIT]) {
      const { ctx } = espion();
      o.dessiner(ctx, env);
      o.dessinerOmbre?.(ctx, env);
    }
  });
  it('sous une halle, une lanterne n’est pas enfermée', () => {
    const p = plan();
    const halle = p.salles.find((s) => s.sol === SANS_SOL)!;
    const objets = creerMaison(p, { opaciteToit: 0, piecesEclairees: [halle.id], meubles: { [halle.id]: creerMeuble('lanterne', 3, 5, 0, { graine: 1 }) } });
    const lumieres = objets.flatMap((o) => o.lumieres?.(NUIT) ?? []);
    expect(lumieres.length).toBeGreaterThan(0);
    expect(lumieres.every((l) => !l.decoupe)).toBe(true);
  });
  it('toit fermé, la lanterne d’une halle éclaire l’herbe au-delà du toit, et rien dessous ; celle d’une pièce ne sort pas', () => {
    const p = plan();
    const halle = p.salles.find((s) => s.sol === SANS_SOL)!;
    const piece = p.salles.find((s) => s.sol !== SANS_SOL)!;
    const lumieres = (id: string, y: number, opaciteToit: number) => creerMaison(p, { opaciteToit, piecesEclairees: [id], meubles: { [id]: creerMeuble('lanterne', 3, y, 0, { graine: 1 }) } }).filter((o) => o.couche === 'meuble').flatMap((o) => o.lumieres?.(NUIT) ?? []);
    const [dehors, ...reste] = lumieres(halle.id, 5, 1);
    expect(reste).toEqual([]);
    expect(dehors!.scintille).toBe(false);
    const aire = (c: { x: number; y: number }[]): number => c.reduce((t, a, i) => t + a.x * c[(i + 1) % c.length]!.y - c[(i + 1) % c.length]!.x * a.y, 0) / 2;
    const xs = dehors!.decoupe!.map((q) => q.x);
    const ys = dehors!.decoupe!.map((q) => q.y);
    const plein = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    // Le carré, moins le toit : 6 × 6 m et son débord tout autour.
    expect(plein - Math.abs(aire(dehors!.decoupe!))).toBeGreaterThan(36);
    expect(dehors!.rayon).toBeGreaterThan(3);
    expect(lumieres(piece.id, 2, 1)).toEqual([]);
    expect(lumieres(halle.id, 5, 0.5)).toHaveLength(2);
    expect(lumieres(halle.id, 5, 0)).toHaveLength(1);
  });
  it('une salle à colonnes a partout la même clarté, d’où que vienne la lampe', () => {
    let n = 0;
    const id = (g: string): string => `${g}-${++n}`;
    const coins = [[0, 0], [4, 0], [9, 0], [9, 5], [4, 5], [0, 5]].map(([x, y]) => ({ id: id('coin'), x: x!, y: y! }));
    const faire = (genre?: 'poteaux'): PlanMurs => accorder({
      id: 'm', x: 0, y: 0, angle: 0, graine: 5, toit: 'chaume', pieces: [], ouvertures: [], coins, salles: [],
      murs: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [1, 4]].map(([a, b], i) => ({ id: id('mur'), a: coins[a!]!.id, b: coins[b!]!.id, materiau: 'pierre', ...(i === 6 && genre && { genre }) })),
    }, id, null, 'pierre');
    const lire = (p: PlanMurs, i: number) => {
      const s = p.salles[i]!;
      const o = creerMaison(p, { opaciteToit: 0, piecesEclairees: [s.id], meubles: { [s.id]: creerMeuble('lanterne', i ? 6 : 2, 2, 0, { graine: 1 }) } });
      return { ambiance: mur(o).lumieres!(NUIT).filter((l) => l.remplit).map((l) => l.intensite), lampe: o.filter((x) => x.couche === 'meuble').flatMap((x) => x.lumieres?.(NUIT) ?? []) };
    };
    const [a, b] = [lire(faire('poteaux'), 0), lire(faire('poteaux'), 1)];
    expect(a.ambiance).toHaveLength(2);
    expect(new Set([...a.ambiance, ...b.ambiance].map((x) => x.toFixed(9))).size).toBe(1);
    expect(a.lampe).toHaveLength(2);
    // Avec un vrai mur, rien ne passe.
    expect(lire(faire(), 0).ambiance).toHaveLength(1);
    expect(lire(faire(), 0).lampe).toHaveLength(1);
  });
  it('une halle peut avoir un sol : toujours une halle, avec un sol de dehors et sans cadre de pièce', () => {
    const p = plan();
    for (const nom of ['pierre', 'gravier', 'parquet_royal', 'mosaique_lapis']) {
      const dallee = { ...p, salles: p.salles.map((s) => (s.sol === SANS_SOL ? { ...s, sol: nom } : s)), pieces: p.pieces.map((q) => (q.sol === SANS_SOL ? { ...q, sol: nom } : q)) };
      const halle = p.salles.find((s) => s.sol === SANS_SOL)!;
      const objets = creerMaison(dallee, { opaciteToit: 0, piecesEclairees: [halle.id], meubles: { [halle.id]: creerMeuble('lanterne', 3, 5, 0, { graine: 1 }) } });
      expect(objets.flatMap((o) => o.lumieres?.(NUIT) ?? []).every((l) => !l.decoupe), nom).toBe(true);
      const nu = creerMaison(p, { opaciteToit: 0 });
      const traits = (o: ObjetScene[], env = NUIT): number => {
        const { ctx, journal } = espion();
        o.find((x) => x.couche === 'plancher')!.dessiner(ctx, env);
        return journal.length;
      };
      expect(traits(objets), nom).toBeGreaterThan(traits(nu) + 20);
      expect(traits(objets, envPourHeure(13, { climat: CLIMAT } as never)), nom).toBeGreaterThan(0);
    }
  });
});

describe('sols peints dans les pièces', () => {
  const piece = (contour: [number, number][], sol: string): PlanMaison => ({ id: 'm', x: 0, y: 0, angle: 0, graine: 5, toit: 'chaume', ouvertures: [], pieces: [{ id: 's', contour: contour.map(([x, y]) => ({ x, y })), sol, mur: 'bois' }] });
  const carre: [number, number][] = [[0, 0], [5, 0], [5, 4], [0, 4]];
  const peindre = (m: PlanMaison, ...regles: [string, (x: number, y: number) => boolean][]): PlanMaison => {
    const cases = new Map<number, string>();
    for (let x = -1; x < 12; x++) for (let y = -1; y < 12; y++) for (const [sol, dans] of regles) if (dans(x, y)) cases.set(cleCase(x, y), sol);
    return { ...m, dalles: ecrireCarreaux(cases) };
  };
  const plancher = (m: PlanMaison, env = envPourHeure(13)): string[] => {
    const { ctx, journal } = espion();
    creerMaison(m, { opaciteToit: 0 }).find((o) => o.couche === 'plancher')!.dessiner(ctx, env);
    return journal;
  };
  it.each(Object.keys(SOLS))('%s se peint en morceau, de jour et de nuit, à côté d’un autre', (nom) => {
    const base = piece(carre, nom === 'bois' ? 'pierre' : 'bois');
    const nu = plancher(base).length;
    for (const env of [envPourHeure(13), envPourHeure(23)]) {
      expect(plancher(peindre(base, [nom, (x, y) => x + y < 9]), env).length).toBeGreaterThan(nu);
      expect(plancher(peindre(base, [nom, (x) => x < 5], [nom === 'gravier' ? 'paves' : 'gravier', (x) => x >= 5]), env).length).toBeGreaterThan(nu);
    }
  });
  it('sans rien de peint, ou avec des cases hors de la pièce, le sol est exactement celui d’avant', () => {
    const base = piece(carre, 'parquet');
    expect(plancher({ ...base, dalles: [] })).toEqual(plancher(base));
    expect(plancher({ ...base, dalles: ecrireCarreaux(new Map([[cleCase(40, 40), 'pierre']])) })).toEqual(plancher(base));
  });
  it('un morceau ne change pas le sol de la pièce voisine', () => {
    const deux: PlanMaison = { ...piece(carre, 'bois'), pieces: [...piece(carre, 'bois').pieces, { id: 't', contour: [{ x: 5, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 4 }, { x: 5, y: 4 }], sol: 'pierre', mur: 'bois' }] };
    const avant = plancher(deux);
    const apres = plancher(peindre(deux, ['paves', (x) => x < 4]));
    // Tout le dessin d'avant est là, dans l'ordre : seuls les morceaux s'y ajoutent.
    let i = 0;
    for (const t of apres) if (t === avant[i]) i++;
    expect(i).toBe(avant.length);
    expect(apres.length).toBeGreaterThan(avant.length);
  });
});

describe('bords adoucis', () => {
  const points = (...l: string[]) => contoursMasque(masque(...l)).map(adoucir);
  it('une terrasse garde ses angles, et un décroché d’un mètre aussi', () => {
    for (const l of [['####', '####', '####'], ['######', '######', '######', '######', '####..', '####..', '####..', '####..']]) {
      expect(points(...l)).toEqual([contoursMasque(masque(...l))[0]!.map((p) => ({ p, doux: false }))]);
    }
  });
  it('un biais régulier devient une droite, quelle que soit sa pente', () => {
    for (const palier of [1, 2, 3, 5]) {
      const lignes = Array.from({ length: 12 }, (_, y) => '.'.repeat(y * palier) + '#'.repeat(20) + '.'.repeat((11 - y) * palier));
      const milieu = points(...lignes)[0]!.filter(({ p }) => p.y > 3 && p.y < 9).map(({ p }) => p.x - p.y * palier);
      for (const x of milieu) expect(Math.min(Math.abs(x - milieu[0]!), Math.abs(Math.abs(x - milieu[0]!) - 20))).toBeLessThan(1e-9);
    }
  });
  it('le bout rond d’un chemin n’a plus d’angle, et le bord ne s’écarte jamais de plus d’une demi-case', () => {
    const bout = ['...........', '..########.', '.#########.', '.#########.', '..########.', '...........'];
    const [bord] = points(...bout);
    expect(bord!.filter((q) => !q.doux).map((q) => q.p.x)).toEqual([10, 10]);
    const [angles] = contoursMasque(masque(...bout));
    for (const { p } of bord!) {
      const ecart = Math.min(...angles!.map((a, i) => {
        const b = angles![(i + 1) % angles!.length]!;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2)));
        return Math.hypot(p.x - a.x - (b.x - a.x) * t, p.y - a.y - (b.y - a.y) * t);
      }));
      expect(ecart).toBeLessThanOrEqual(0.5);
    }
  });
  it('un sentier d’une case en biais est d’un seul tenant, deux terrasses en pointe restent séparées', () => {
    const vus: string[] = [];
    const [bord] = contoursMasque(masque('##...', '..##.', '....#'), (p) => { vus.push(`${p.x},${p.y}`); return true; });
    expect(bord).toHaveLength(12);
    expect(new Set(vus)).toEqual(new Set(['2,1', '4,2']));
    // Compte les sols fermés au moment de peindre : un par morceau.
    const morceaux = (...l: string[]): number => {
      const { ctx, journal } = espion();
      creerDallages([sol('terre_battue', masque(...l))])[0]!.dessiner(ctx, envPourHeure(13));
      return journal.slice(0, journal.findIndex((x) => x.startsWith('stroke'))).filter((x) => x.startsWith('closePath')).length;
    };
    expect(morceaux('#...', '.#..', '..#.', '...#')).toBe(1);
    expect(morceaux('##...', '##...', '..#..', '...##')).toBe(1);
    expect(morceaux('##..', '##..', '..##', '..##')).toBe(2);
  });
});
