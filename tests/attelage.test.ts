import { BROUETTE } from '../src/simulation/donnees/attelage';
import { describe, expect, it, vi } from 'vitest';
import type { Climat } from '../src/carte/contrat';
import { RESSOURCES } from '../src/donnees/ressources';
import { enregistrerOmbre } from '../src/jeu/moteur/enregistreur';
import type { ObjetScene } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import {
  ESPECES, ETATS_BETE, FICHES_BETES, LONGE, type NomRobe, PALIERS, repartirCharge, ROBES, cleBete, cleBrouette, cleCharrette, creerAraire, creerAraireAuRepos, PLACE_POUSSEUR, creerBrouette, creerBete, creerBeteAuPiquet, creerCharretteAttelee, creerChariot, creerLabour, creerLonge,
  PLACE_LABOUREUR, PLACE_MENEE, dessinerBete, licolDe, poseBete, positionAuPiquet, robeDe,
} from '../src/rendu/attelage';
import { creerChargement } from '../src/rendu/attelage/chargement';
import { CHARPENTES, placerMembres } from '../src/rendu/attelage/membres';
import { dessinerAne } from '../src/rendu/nature/animaux';
import { POSE_REPOS } from '../src/rendu/nature/deplacement';
import { ATTACHES } from '../src/rendu/personnages';

// Beaucoup de dessins par test : sur une machine chargée, cinq secondes ne suffisent pas.
vi.setConfig({ testTimeout: 60_000 });

let journal: string[] = [];
const noter = (cle: string, args: unknown[]): void => {
  if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) throw new Error(`${cle} : nombre invalide`);
  if (cle === 'arc' && (args[2] as number) < 0) throw new Error('arc : rayon négatif');
  journal.push(`${cle} ${args.map((a) => (typeof a === 'number' ? a.toFixed(5) : '')).join()}`);
};
function contexte(): CanvasRenderingContext2D {
  const px = 48;
  const base: Record<string, unknown> = {
    canvas: { width: 512, height: 512 }, globalAlpha: 1,
    getTransform: () => ({ a: px, b: 0, c: 0, d: px, e: 0, f: 0, inverse: () => ({ a: 1 / px, b: 0, c: 0, d: 1 / px, e: 0, f: 0 }) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }), createRadialGradient: () => ({ addColorStop: () => undefined }), createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
  };
  return new Proxy(base, {
    get: (o, cle: string) => (cle in o ? o[cle] : (...a: unknown[]) => noter(cle, a)),
    set: (o, cle: string, v) => {
      if (typeof v === 'string') journal.push(`${cle}=${v}`);
      return ((o[cle] = v), true);
    },
  }) as unknown as CanvasRenderingContext2D;
}
vi.stubGlobal('document', { createElement: () => ({ getContext: () => contexte() }) });
vi.stubGlobal('DOMMatrix', class {});
vi.stubGlobal('Path2D', class { constructor() { return new Proxy(this, { get: () => () => undefined }); } });

const HIVER: Climat = { saison: 'hiver', jourDeSaison: 5, annee: 1, poids: { printemps: 0, ete: 0, automne: 0.2, hiver: 0.8 }, neige: 0.7, gel: 0.6 };
const tracer = (objets: readonly ObjetScene[], climat?: Climat): number => {
  journal = [];
  const ctx = contexte();
  for (const o of objets) o.dessiner(ctx, envPourHeure(climat ? 23 : 13, { pxParM: 48, ...(climat && { climat }) }));
  return journal.length;
};
/** Le moteur rejoue les ombres au soleil du moment : il refuse celles qui ne le suivent pas. */
const ombre = (objets: readonly ObjetScene[]): number => {
  const { maillage, tampons } = enregistrerOmbre(objets, envPourHeure(15));
  return (maillage?.sommets.length ?? 0) + tampons.length;
};
const verifier = (objets: readonly ObjetScene[], ombree = true): void => {
  expect(tracer(objets)).toBeGreaterThan(5);
  expect(tracer(objets, HIVER)).toBeGreaterThan(5);
  if (ombree) expect(ombre(objets)).toBeGreaterThan(0);
};

describe('les bêtes', () => {
  it('l’âne est, trait pour trait, celui de la caravane', () => {
    const env = envPourHeure(13, { pxParM: 48 });
    for (const graine of [1, 5, 12]) for (const pose of [{ ...POSE_REPOS, t: 3 }, { ...POSE_REPOS, broute: 1, regard: 0.2, t: 8 }]) {
      const dessin = (f: (ctx: CanvasRenderingContext2D) => void): string => {
        journal = [];
        f(contexte());
        return journal.join('\n');
      };
      expect(dessin((c) => dessinerBete(c, env, 'ane', 'broute', pose, { graine })) === dessin((c) => dessinerAne(c, env, graine, pose))).toBe(true);
    }
  });
  it('dans tous les états et toutes les robes', () => {
    for (const e of ESPECES) for (const etat of ETATS_BETE) for (const robe of Object.keys(ROBES[e]) as NomRobe[]) verifier(creerBete(e, etat, { robe, graine: 4, temps: 1.3, charge: 3 }));
  });
  it('un âne trotte au pas ; une robe inconnue pour l’espèce retombe sur la sienne', () => {
    expect(poseBete('ane', 'trot', { temps: 2 })).toEqual(poseBete('ane', 'marche', { temps: 2 }));
    expect(robeDe('ane', 9)).toBe('gris');
    expect(robeDe('ane', 9, 'bai')).toBe('gris');
    expect(new Set(Array.from({ length: 40 }, (_, g) => robeDe('cheval', g))).size).toBe(3);
  });
  it('la charge du bât se voit, de zéro à trois, pour toute ressource', () => {
    const n = [0, 1, 2, 3].map((charge) => tracer(creerBete('ane', 'bate', { charge })));
    expect([...n].sort((a, b) => a - b)).toEqual(n);
    for (const ressource of Object.keys(RESSOURCES)) tracer(creerBete('ane', 'bate', { charge: 3, ressource }));
  });
  it('au pas, deux pieds au moins portent toujours et ne glissent pas ; au trot, un temps en l’air', () => {
    const f = FICHES_BETES.cheval;
    for (const [trot, foulee] of [[false, f.foulee.marche], [true, f.foulee.trot]] as const) {
      const appuis: number[] = [];
      for (let i = 0; i < 400; i++) {
        const [a, b] = [i / 400, (i + 0.2) / 400].map((phase) => placerMembres(CHARPENTES.cheval, { marche: 1, phase }, trot));
        const poses = a!.filter((m, k) => m.leve === 0 && b![k]!.leve === 0);
        appuis.push(poses.length);
        // Un sabot à terre recule d'autant que la bête avance.
        for (const m of poses) {
          const k = a!.indexOf(m);
          expect((m.sabot.x - b![k]!.sabot.x) * f.longueur).toBeCloseTo((0.2 / 400) * foulee, 4);
        }
        // Jamais un pied loin du corps.
        for (const m of a!) expect(Math.abs(m.sabot.y)).toBeLessThan(0.09);
      }
      if (trot) expect(appuis).toContain(0);
      else expect(Math.min(...appuis)).toBeGreaterThanOrEqual(2);
      expect(Math.max(...appuis)).toBeLessThanOrEqual(trot ? 2 : 3);
    }
  });
  it('un cycle de marche repasse par la même image, en une douzaine de clés', () => {
    const cle = (phase: number): string => cleBete('cheval', 'marche', poseBete('cheval', 'marche', { phase }));
    expect(cle(0.3)).toBe(cle(1.3));
    expect(new Set(Array.from({ length: 200 }, (_, i) => cle(i / 200))).size).toBeLessThanOrEqual(48);
  });
});

describe('la charrette et l’araire', () => {
  it('chaque attelage, à l’arrêt et en route', () => {
    for (const bete of [...ESPECES, null]) for (const allure of ['arret', 'marche', 'trot'] as const) {
      const o = creerCharretteAttelee(3, { bete, allure, temps: 2, braquage: 0.3 });
      expect(tracer(o)).toBeGreaterThan(5);
      expect(ombre(o)).toBeGreaterThan(0);
    }
    verifier(creerCharretteAttelee(3, { charge: [{ ressource: 'vin', quantite: 9 }, { ressource: 'ble', quantite: 40 }] }));
  });
  it('un chargement de n’importe quelle ressource', () => {
    // Le premier palier suffit : les autres répètent le même empilage.
    for (const ressource of Object.keys(RESSOURCES)) expect(tracer(creerChargement(repartirCharge({ ressource, quantite: 1 }, 10), 3)), ressource).toBeGreaterThan(20);
  });
  it('une à quatre sortes, chacune à sa place, sans se recouvrir', () => {
    const l = ['bois', 'pierre', 'farine', 'ble', 'vin'].map((ressource) => ({ ressource, quantite: 25 }));
    for (const n of [1, 2, 3, 4, 5]) {
      const e = repartirCharge(l.slice(0, n), 25 * n);
      expect(e).toHaveLength(Math.min(4, n));
      // Pleine : tout le plateau est pris, au moins « plein ».
      expect(e.reduce((s, { zone: z }) => s + (z.x1 - z.x0) * (z.y1 - z.y0), 0)).toBeCloseTo(1.66 * 3.25);
      for (const [i, a] of e.entries()) {
        expect(a.palier).toBeGreaterThanOrEqual(4);
        for (const b of e.slice(i + 1)) expect(a.zone.x0 < b.zone.x1 - 1e-6 && b.zone.x0 < a.zone.x1 - 1e-6 && a.zone.y0 < b.zone.y1 - 1e-6 && b.zone.y0 < a.zone.y1 - 1e-6).toBe(false);
      }
    }
    verifier(creerChariot(3, { charge: l, plein: 125 }));
    expect([0, 10, 40, 60, 80, 100].map((q) => PALIERS[repartirCharge({ ressource: 'bois', quantite: q }, 100)[0]?.palier ?? 0])).toEqual([...PALIERS]);
  });
  it('la clé suit le chargement, et lui seul', () => {
    const cle = (quantite: number, plein?: number): string => cleCharrette({ ressource: 'bois', quantite }, plein);
    expect(cle(0)).toBe('vide');
    expect(cleCharrette(null)).toBe('vide');
    expect(cle(4)).not.toBe(cle(30));
    expect(cle(5, 10)).toBe(cle(50, 100));
    expect(cle(64)).toBe(cle(5000));
    expect(new Set(Array.from({ length: 400 }, (_, i) => cle(i, 400))).size).toBe(PALIERS.length);
  });
  it('la brouette, vide, chargée ou posée ; et tout s’y porte', () => {
    verifier(creerBrouette(3));
    verifier(creerBrouette(3, { posee: true }));
    verifier(creerBrouette(3, { charge: [{ ressource: 'bois', quantite: 8 }, { ressource: 'fruits', quantite: 2 }, { ressource: 'pierre', quantite: 1 }], plein: 12 }));
    for (const ressource of Object.keys(RESSOURCES)) expect(tracer(creerBrouette(3, { charge: [{ ressource, quantite: 12 }], plein: 12 })), ressource).toBeGreaterThan(20);
    const cle = (quantite: number): string => cleBrouette({ charge: [{ ressource: 'bois', quantite }], plein: 12 });
    expect(new Set(Array.from({ length: 12 }, (_, i) => cle(i + 1))).size).toBe(3);
    expect(cleBrouette()).toBe('vide');
    // Les règles et le dessin parlent de la même brouette.
    expect(BROUETTE.devant).toBe(PLACE_POUSSEUR);
  });
  it('l’araire laboure, ou attend', () => {
    for (const bete of ESPECES) verifier(creerLabour(2, { bete, temps: 3 }));
    verifier(creerAraireAuRepos(2));
    expect(creerAraire(2, { sillon: 0 })).toHaveLength(1);
    expect(creerAraire(2).map((o) => o.couche)).toEqual(['sol', 'exterieurBas']);
  });
});

describe('à l’attache', () => {
  it('la bête tourne autour du piquet sans sauter ni tendre la corde', () => {
    for (const e of ESPECES) for (const graine of [1, 2, 3]) {
      const piquet = { x: 5, y: 3 };
      let avant = positionAuPiquet(e, piquet, 0, graine);
      for (let i = 1; i < 1500; i++) {
        const p = positionAuPiquet(e, piquet, i / 10, graine);
        const l = licolDe(e, p);
        expect(Math.hypot(l.x - piquet.x, l.y - piquet.y)).toBeLessThanOrEqual(LONGE);
        expect(Math.hypot(p.x - avant.x, p.y - avant.y)).toBeLessThan(0.12);
        expect(Math.abs(Math.sin((p.angle - avant.angle) / 2))).toBeLessThan(0.06);
        expect(Math.hypot(p.x - piquet.x, p.y - piquet.y)).toBeGreaterThan(FICHES_BETES[e].largeur);
        avant = p;
      }
    }
  });
  it('se dessine, corde molle ou tendue', () => {
    for (const e of ESPECES) verifier(creerBeteAuPiquet(e, { x: 5, y: 3 }, { temps: 12, graine: 2 }));
    verifier(creerLonge({ x: 0, y: 0 }, { x: 9, y: 0 }));
    verifier(creerLonge({ x: 0, y: 0 }, { x: 0, y: 0 }));
  });
});

describe('avec les gens', () => {
  it('la longe tenue arrive au licol, les mains du laboureur aux mancherons', () => {
    for (const e of ESPECES) {
      const p = PLACE_MENEE[e];
      const l = licolDe(e, { ...p, pose: poseBete(e, 'arret', { regard: 0 }) });
      expect(Math.hypot(l.x - ATTACHES.longe.x, l.y - ATTACHES.longe.y)).toBeLessThan(0.01);
    }
    expect(PLACE_LABOUREUR.x + ATTACHES.mancherons.x).toBeCloseTo(-0.98);
  });
  it('monté ou non, le cheval a ses rênes', () => {
    verifier(creerBete('cheval', 'selle', { monte: true, allure: 'trot', temps: 1 }));
    expect(cleBete('cheval', 'selle', POSE_REPOS, { monte: true })).not.toBe(cleBete('cheval', 'selle', POSE_REPOS));
  });
});
