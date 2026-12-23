import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MEUBLES, listerMeubles } from '../src/donnees/meubles';
import { envPourHeure } from '../src/rendu/env';
import { creerMeuble } from '../src/rendu/meubles';

/** Contexte canvas factice : accepte tout, compte les remplissages, refuse les nombres invalides. */
function fauxContexte() {
  let remplissages = 0;
  const matrice = { a: 80, b: 0, c: 0, d: 80, e: 100, f: 100, inverse: () => ({ a: 1 / 80, b: 0, c: 0, d: 1 / 80, e: -1.25, f: -1.25 }) };
  const base: Record<string, unknown> = {
    canvas: { width: 400, height: 400 },
    globalAlpha: 1,
    getTransform: () => matrice,
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
    fill: () => void remplissages++,
  };
  const ctx = new Proxy(base, {
    get: (cible, cle: string) =>
      cle in cible
        ? cible[cle]
        : (...args: unknown[]) => {
            for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : nombre invalide`);
          },
    set: (cible, cle: string, valeur) => {
      cible[cle] = valeur;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, remplissages: () => remplissages };
}

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => fauxContexte().ctx }) });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} quadraticCurveTo() {} });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe('meubles', () => {
  const nuit = envPourHeure(23, { pxParM: 80 });

  for (const fiche of listerMeubles()) {
    fiche.modeles.forEach((nom, modele) => {
      it(`${fiche.nom}, ${nom} : se construit et se dessine`, () => {
        for (const graine of [1, 12, 377]) {
          const objets = creerMeuble(fiche.id, 2, 3, 0.4, { modele, graine });
          expect(objets.length).toBeGreaterThan(0);
          const { ctx, remplissages } = fauxContexte();
          for (const o of objets) {
            expect(o.couche).toBe(fiche.id === 'tapis' ? 'tapis' : 'meuble');
            o.dessiner(ctx, nuit);
            o.dessinerOmbre?.(ctx, nuit);
          }
          expect(remplissages()).toBeGreaterThan(5);
          expect(objets.some((o) => (o.lumieres?.(nuit).length ?? 0) > 0)).toBe(fiche.lumiere);
        }
      });
    });
  }

  it('a une fiche cohérente pour chaque meuble', () => {
    for (const [id, f] of Object.entries(MEUBLES)) {
      expect(f.id).toBe(id);
      expect(f.modeles.length).toBeGreaterThanOrEqual(2);
      expect(new Set(f.modeles).size).toBe(f.modeles.length);
      expect(f.niveau).toBeGreaterThanOrEqual(1);
      expect(f.niveau).toBeLessThanOrEqual(7);
    }
    expect(listerMeubles('lit').map((f) => f.id)).toEqual(['paillasse', 'lit_bois']);
  });

  it('accepte un modèle hors limites, une taille de tapis libre, et refuse un type inconnu', () => {
    for (const modele of [-1, 7, 2.6]) expect(creerMeuble('chaise', 0, 0, 0, { modele })).toHaveLength(1);
    for (const modele of [0, 1, 2]) {
      for (const [l, h] of [[0.6, 0.4], [6, 1], [1, 5]] as const) {
        const { ctx } = fauxContexte();
        creerMeuble('tapis', 0, 0, 0, { modele, l, h, teinte: '#336699' }).forEach((o) => o.dessiner(ctx, nuit));
      }
    }
    expect(() => creerMeuble('licorne', 0, 0, 0)).toThrow('inconnu');
  });
});
