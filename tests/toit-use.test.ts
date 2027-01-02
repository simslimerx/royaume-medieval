import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Climat } from '../src/carte/contrat';
import { TOITS } from '../src/donnees/materiaux';
import { type PlanMaison, segmentsMur } from '../src/modele/plan';
import type { ObjetScene, Vec } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { type EtatDuToit, PERIODE_FEU, cleDuToit, creerFeuDeToit, creerMaison } from '../src/rendu/maison';
import { calculerToit } from '../src/rendu/maison/geometrie-toit';
import { lireUsure } from '../src/rendu/maison/toit-use';

/** Contexte factice qui note chaque ordre reçu, et refuse les nombres invalides. */
let journal: string[] = [];
const noter = (cle: string, args: unknown[], muet = false): void => {
  for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : nombre invalide`);
  if (!muet) journal.push(`${cle} ${args.map((a) => (typeof a === 'number' ? a.toFixed(4) : typeof a === 'string' ? a : '')).join(' ')}`);
};
class Chemin {
  constructor() {
    return new Proxy(this, { get: (_, cle: string) => (...args: unknown[]) => noter(cle, args) });
  }
}
/** `muet` : canevas d'appoint, dont le contenu est gardé d'un dessin à l'autre ; ils ne comptent pas. */
function contexte(muet = false): CanvasRenderingContext2D {
  const base: Record<string, unknown> = {
    canvas: { width: 900, height: 900 }, globalAlpha: 1,
    getTransform: () => ({ a: 48, b: 0, c: 0, d: 48, e: 0, f: 0, inverse: () => ({ a: 1 / 48, b: 0, c: 0, d: 1 / 48, e: 0, f: 0 }) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: (_: number, c: string) => noter('ton', [c]) }),
    createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
  };
  return new Proxy(base, {
    get: (o, cle: string) => (cle in o ? o[cle] : (...args: unknown[]) => noter(cle, args, muet)),
    set: (o, cle: string, v) => {
      o[cle] = v;
      if (typeof v === 'string' && !muet) journal.push(`${cle}=${v}`);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}
const HIVER: Climat = { saison: 'hiver', jourDeSaison: 5, annee: 2, poids: { printemps: 0, ete: 0, automne: 0, hiver: 1 }, neige: 0.8, gel: 1 };
const dessin = (o: ObjetScene, heure = 14, climat?: Climat, temps = 0.4): string[] => {
  journal = [];
  o.dessiner(contexte(), envPourHeure(heure, { pxParM: 48, temps, ...(climat && { climat }) }));
  return journal;
};
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => contexte(true) }) });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', Chemin);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const rect = (x0: number, y0: number, x1: number, y1: number): Vec[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const maison = (toit: string, graine = 5, contours = [rect(0, 0, 6.5, 4), rect(0, 4, 3, 6)]): PlanMaison => ({
  id: 'm', x: 0, y: 0, angle: 0, toit, graine, ouvertures: [], pieces: contours.map((contour, i) => ({ id: `p${i}`, sol: 'bois', mur: 'bois', contour })),
});
const couche = (plan: PlanMaison, nom: string, etatToit?: EtatDuToit | null): ObjetScene => creerMaison(plan, { etatToit }).find((o) => o.couche === nom)!;
const toitDe = (p: PlanMaison) => calculerToit(p.pieces, segmentsMur(p), TOITS[p.toit]!.debord);
const lire = (p: PlanMaison, e: EtatDuToit) => lireUsure(e, TOITS[p.toit]!, toitDe(p), p.graine);

const ETATS: EtatDuToit[] = [
  { palier: 'patine', trous: 0 }, { palier: 'vieilli', trous: 0 }, { palier: 'troue', trous: 1 }, { palier: 'troue', trous: 3 }, { palier: 'patine', trous: 2 },
  { palier: 'patine', trous: 1, brule: true }, { palier: 'vieilli', trous: 3, brule: { x: 2, y: 1.5 }, reparation: 0.5 }, { palier: 'neuf', trous: 2, reparation: 1, frais: 0.4 },
];
const USES = ['chaume', 'bardeaux', 'tuiles', 'tuiles_brunes', 'tuiles_vernissees', 'ardoise'];

describe('toit usé', () => {
  it('un toit neuf se dessine exactement comme avant', () => {
    for (const toit of Object.keys(TOITS)) {
      const p = maison(toit);
      const neuf = dessin(couche(p, 'toit'));
      for (const e of [null, { palier: 'neuf' }, { palier: 'neuf', trous: 0 }, { palier: 'neuf', trous: 2, reparation: 1, frais: 0 }] as const) expect(dessin(couche(p, 'toit', e)), toit).toEqual(neuf);
    }
  });
  it('la pierre et le métal ne vieillissent pas', () => {
    for (const toit of Object.keys(TOITS).filter((t) => !USES.includes(t))) {
      const p = maison(toit);
      expect(dessin(couche(p, 'toit', { palier: 'troue', trous: 3, brule: true })), toit).toEqual(dessin(couche(p, 'toit')));
      expect(creerFeuDeToit(p, { force: 1 })).toBeNull();
    }
    expect(creerFeuDeToit(maison('tuiles'), { force: 1 })).toBeNull();
  });
  it.each(USES)('%s : chaque état a son dessin, toujours le même, de jour, de nuit et sous la neige', (toit) => {
    const p = maison(toit);
    const vus = new Set([dessin(couche(p, 'toit')).join()]);
    for (const e of ETATS) {
      const d = dessin(couche(p, 'toit', e)).join();
      expect(d).toBe(dessin(couche(p, 'toit', e)).join());
      expect(vus.has(d) && !(e.brule && toit !== 'chaume' && toit !== 'bardeaux'), cleDuToit(e)).toBe(false);
      vus.add(d);
      expect(dessin(couche(p, 'toit', e), 23).length).toBeGreaterThan(50);
      expect(dessin(couche(p, 'toit', e), 14, HIVER).length).toBeGreaterThan(50);
      dessin(couche(p, 'plancher', e), 14, HIVER);
    }
  }, 60_000);
  it('les trous demandés, loin du faîte et des bords, et le premier reste à sa place', () => {
    for (const contours of [[rect(0, 0, 6.5, 4), rect(0, 4, 3, 6)], [rect(0, 0, 5, 4)], [rect(0, 0, 9, 5), rect(9, 1, 12, 4)]]) {
      for (let graine = 1; graine <= 25; graine++) for (const toit of ['chaume', 'bardeaux', 'ardoise']) {
        const p = maison(toit, graine, contours);
        const t = toitDe(p);
        const [un, trois] = [1, 3].map((trous) => lire(p, { palier: 'troue', trous })!.lieux);
        expect(un).toHaveLength(1);
        expect(trois).toHaveLength(3);
        expect(trois![0]!.c).toEqual(un![0]!.c);
        for (const l of trois!) {
          for (const x of t.lignes) {
            const [dx, dy] = [x.b.x - x.a.x, x.b.y - x.a.y];
            const k = Math.max(0, Math.min(1, ((l.c.x - x.a.x) * dx + (l.c.y - x.a.y) * dy) / (dx * dx + dy * dy)));
            expect(Math.hypot(x.a.x + dx * k - l.c.x, x.a.y + dy * k - l.c.y)).toBeGreaterThan(l.r);
          }
        }
      }
    }
  });
  it('un trou garde sa place quand le toit vieillit encore', () => {
    const p = maison('chaume');
    const [a, b] = [lire(p, { palier: 'patine', trous: 2 })!, lire(p, { palier: 'troue', trous: 2 })!];
    expect(b.lieux.map((l) => l.c)).toEqual(a.lieux.map((l) => l.c));
    expect([a.lieux[0]!.genre, b.lieux[0]!.genre]).toEqual(['arrache', 'trou']);
    expect([a.niveau, b.niveau]).toEqual([1, 4]);
  });
  it('demande folle ou toute petite maison : jamais de panne', () => {
    for (const contour of [rect(0, 0, 1.4, 1.4), rect(0, 0, 8, 1.2)]) {
      const p = maison('chaume', 3, [contour]);
      for (const e of [...ETATS, { palier: 'troue', trous: 40, brule: { x: 90, y: -40 }, reparation: 7 }] as EtatDuToit[]) {
        expect(lire(p, e)?.lieux.length ?? 0).toBeLessThanOrEqual(4);
        dessin(couche(p, 'toit', e));
      }
    }
  });
  it('la réparation couvre les défauts un à un, et ramasse la paille', () => {
    const p = maison('chaume');
    const refaits = [0, 0.5, 1].map((reparation) => lire(p, { palier: 'vieilli', trous: 2, reparation })!.lieux.map((l) => l.refait));
    expect(refaits).toEqual([[0, 0], [1, 0], [1, 1]]);
    const sol = (e?: EtatDuToit): number => dessin(couche(p, 'plancher', e)).length;
    const seul = sol();
    expect(sol({ palier: 'patine', trous: 2 })).toBeGreaterThan(seul);
    expect(sol({ palier: 'patine', trous: 2, tempete: false })).toBe(seul);
    expect(sol({ palier: 'troue', trous: 2 })).toBe(seul);
    expect(sol({ palier: 'patine', trous: 2, reparation: 1 })).toBe(seul);
  });
  it('le feu est sur sa tache noire, éclaire, s’éteint, et tourne en boucle', () => {
    const p = maison('chaume');
    for (const ou of [undefined, { x: 5, y: 1 }]) {
      const f = creerFeuDeToit(p, { force: 1, ou })!;
      expect(f.ou).toEqual(lire(p, { palier: 'patine', trous: 1, brule: ou ?? true })!.lieux[0]!.c);
      expect(f.lumieres!(envPourHeure(23))).toHaveLength(1);
    }
    const f = creerFeuDeToit(p, { force: 0.7 })!;
    const lu = (t: number): number[] => dessin(f, 14, undefined, t).join(' ').match(/-?\d+\.\d{4}/g)!.map(Number);
    const [a, b] = [lu(0.4), lu(0.4 + PERIODE_FEU)];
    expect(b).toHaveLength(a.length);
    a.forEach((x, i) => expect(Math.abs(x - b[i]!)).toBeLessThan(2e-3));
    expect(lu(1)).not.toEqual(a);
    expect(creerFeuDeToit(p, { force: 0 })!.lumieres!(envPourHeure(23))).toHaveLength(0);
  });
  it('la clé dit tout ce qui change le dessin', () => {
    expect(cleDuToit(null)).toBe('');
    expect(new Set(ETATS.map(cleDuToit)).size).toBe(ETATS.length);
  });
});
