import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour } from '../src/carte/saisons';
import { ficheExterieur } from '../src/donnees/exterieur';
import { SOLS } from '../src/donnees/materiaux';
import type { TracePose } from '../src/jeu/contrat';
import { enregistrerOmbre } from '../src/jeu/moteur/enregistreur';
import { MODELES_PORTAIL, acceptePortail, morceauxCloture, portailsPlaces } from '../src/modele/portails';
import type { ObjetScene, Vec } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { creerBattant, creerPont, creerTrace, emprisePont } from '../src/rendu/exterieur';
import { percer } from '../src/rendu/exterieur/portails';

/** Journal des ordres reçus par un canevas factice ; refuse les nombres invalides et les rayons négatifs. */
let journal: string[] = [];
const noter = (cle: string, args: unknown[]): void => {
  for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : nombre invalide`);
  if (cle === 'arc' && (args[2] as number) < 0) throw new Error('arc : rayon négatif');
  journal.push(`${cle}(${args.map((a) => (typeof a === 'number' ? a.toFixed(4) : typeof a === 'string' ? a : '·')).join()})`);
};
class Chemin {
  constructor() {
    return new Proxy(this, { get: (_, cle: string) => (...args: unknown[]) => noter(cle, args) });
  }
}
function contexte(): CanvasRenderingContext2D {
  const px = 40;
  const base: Record<string, unknown> = {
    canvas: { width: 600, height: 600 },
    globalAlpha: 1,
    getTransform: () => ({ a: px, b: 0, c: 0, d: px, e: 300, f: 300, inverse: () => ({ a: 1 / px, b: 0, c: 0, d: 1 / px, e: -300 / px, f: -300 / px }) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
  };
  return new Proxy(base, {
    get: (c, cle: string) => (cle in c ? c[cle] : (...args: unknown[]) => noter(cle, args)),
    set: (c, cle: string, v) => {
      c[cle] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}
const HIVER = climatPour(41);
const dessin = (objets: readonly ObjetScene[], hiver = false, heure = 14): string[] => {
  journal = [];
  const ctx = contexte();
  const env = envPourHeure(heure, { pxParM: 40, ...(hiver ? { climat: HIVER } : {}) });
  for (const o of objets) o.dessiner(ctx, env);
  return journal;
};
/** L'ombre se rejoue au soleil du moment : le moteur refuse tout ce qui ne s'y prête pas. */
const ombre = (objets: readonly ObjetScene[]): number => {
  const { maillage, tampons } = enregistrerOmbre(objets, envPourHeure(15));
  expect(maillage?.sommets.every(Number.isFinite) ?? true).toBe(true);
  return (maillage?.sommets.length ?? 0) + tampons.length;
};

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => contexte() }) });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', Chemin);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe('ponts', () => {
  it('portent chaque sol, de la passerelle au grand pont, été comme hiver', () => {
    for (const sol of Object.keys(SOLS)) for (const [largeur, b] of [[0.5, { x: 3, y: 0 }], [4, { x: 18, y: 24 }]] as const) {
      const o = creerPont({ a: { x: 0, y: 0 }, b, largeur, sol, graine: 7 }, { origine: { x: 120.5, y: 88 }, graineSol: 3 });
      expect(o.map((q) => q.couche)).toEqual(['plancher', 'exterieurBas']);
      expect(dessin(o).length).toBeGreaterThan(200);
      dessin(o, true, 23);
      expect(ombre(o)).toBeGreaterThan(0);
    }
  }, 60_000);

  it('tiennent dans leur emprise, et ne naissent pas sans longueur', () => {
    expect(emprisePont({ a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, largeur: 2 })).toEqual({ x0: -3.1, y0: -3.1, x1: 13.1, y1: 3.1 });
    expect(creerPont({ a: { x: 1, y: 1 }, b: { x: 1, y: 1 }, largeur: 2, sol: 'bois', graine: 1 })).toEqual([]);
  });
});

describe('portails', () => {
  const TYPES = ['cloture_piquets', 'muret_pierre', 'haie', 'palissade', 'cloture_tressee', 'grille_fer'];
  const CARRE: Vec[] = [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 6 }, { x: 0, y: 6 }];

  it('ont un dessin pour toute clôture qui en accepte', () => {
    for (const type of TYPES) expect(acceptePortail(type), type).toBe(true);
    for (const type of TYPES) for (let m = 0; m < (ficheExterieur(type)?.modeles.length ?? 0); m++) for (let p = 0; p < MODELES_PORTAIL; p++) {
      const portails = [{ ou: 4, largeur: 1.2, modele: p }, { ou: 17, largeur: 2.4, modele: p }];
      const o = creerTrace(type, CARRE, { graine: 5, modele: m, ferme: true, portails });
      dessin(o);
      dessin(o, true, 23);
      expect(ombre(o), type).toBeGreaterThan(0);
      for (const ouverture of [0, 0.4, 1]) {
        const b = creerBattant({ type, modele: m, graine: 5 }, p, { x: 3.4, y: 0 }, { x: 4.6, y: 0 }, { ouverture, barree: true });
        dessin([b], ouverture > 0);
        expect(ombre([b]), type).toBeGreaterThan(0);
      }
    }
  }, 90_000);

  it('laissent la clôture intacte sans portail, ou si aucun ne tient', () => {
    for (const type of TYPES) {
      const nue = creerTrace(type, CARRE, { graine: 5, modele: 0, ferme: true });
      dessin(nue);
      const avant = dessin(nue);
      for (const portails of [[], [{ ou: 90, largeur: 1, modele: 0 }]]) {
        const o = creerTrace(type, CARRE, { graine: 5, modele: 0, ferme: true, portails });
        // Les feuillages préparent leurs chemins au premier dessin.
        dessin(o);
        expect(dessin(o).join('\n') === avant.join('\n'), type).toBe(true);
      }
    }
  }, 60_000);

  it('percent la clôture aux mêmes endroits que le modèle', () => {
    const portails = [{ id: 'a', ou: 4, largeur: 1.6, modele: 0 }, { id: 'b', ou: 15, largeur: 1, modele: 1 }];
    for (const ferme of [true, false]) {
      const t: TracePose = { id: 't', type: 'palissade', trace: CARRE, modele: 0, graine: 1, ferme, portails };
      const { morceaux, passages } = percer('palissade', 0.36, CARRE, ferme, portails);
      expect(passages.map(({ a, b }) => ({ a, b }))).toEqual(portailsPlaces(t).map(({ a, b }) => ({ a, b })));
      // Une boucle percée n'a pas de couture à son départ : un morceau de moins que le modèle.
      expect(morceaux.length).toBe(morceauxCloture(t).length - (ferme ? 1 : 0));
    }
  });

  it('bougent sans à-coup de fermé à grand ouvert', () => {
    const bout = (v: number): number[] => {
      const { maillage } = enregistrerOmbre([creerBattant({ type: 'palissade', modele: 0, graine: 5 }, 0, { x: 0, y: 0 }, { x: 1.2, y: 0 }, { ouverture: v })], envPourHeure(15));
      return [...maillage!.sommets];
    };
    let avant = bout(0);
    for (let i = 1; i <= 40; i++) {
      const s = bout(i / 40);
      expect(Math.max(...s.map((x, k) => Math.abs(x - avant[k]!)))).toBeLessThan(0.1);
      avant = s;
    }
  });
});
