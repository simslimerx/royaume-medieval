import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { listerMeubles } from '../src/donnees/meubles';
import { envPourHeure } from '../src/rendu/env';
import type { ObjetScene } from '../src/rendu/contrat';
import { creerExterieur } from '../src/rendu/exterieur';
import { creerMeuble } from '../src/rendu/meubles';
import { reserveConseillee } from '../src/simulation/stocks';

/** Suite des gestes d'un dessin : deux dessins pareils donnent la même. */
function gestes(objets: readonly ObjetScene[], heure = 14): string {
  const env = envPourHeure(heure, { pxParM: 80 });
  const journal: string[] = [];
  const cible: Record<string, unknown> = { canvas: { width: 200, height: 200 }, globalAlpha: 1, getTransform: () => ({ a: 80, b: 0, c: 0, d: 80, e: 0, f: 0, inverse: () => ({ a: 1 / 80, b: 0, c: 0, d: 1 / 80, e: 0, f: 0 }) }) };
  const objet = { addColorStop: () => undefined, setTransform: () => undefined };
  const ctx = new Proxy(cible, {
    get: (c, cle: string) => cle in c ? c[cle] : (...a: unknown[]) => {
      for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${cle} : nombre invalide`);
      if (cle === 'getImageData') return { data: new Uint8ClampedArray((a[2] as number) * (a[3] as number) * 4) };
      if (/create/.test(cle)) return objet;
      journal.push(cle + a.map((v) => (typeof v === 'number' ? v.toFixed(3) : '')).join());
      return undefined;
    },
    set: (c, cle: string, v) => { c[cle] = v; if (typeof v === 'string') journal.push(v); return true; },
  }) as unknown as CanvasRenderingContext2D;
  for (const o of objets) { o.dessinerOmbre?.(ctx, env); o.dessiner(ctx, env); }
  return journal.join('|');
}
class Toile {
  constructor(public width: number, public height: number) {}
  getContext(): unknown {
    return new Proxy({ canvas: this } as Record<string, unknown>, { get: (c, cle: string) => cle in c ? c[cle] : () => (/ImageData/.test(cle) ? { data: new Uint8ClampedArray(this.width * this.height * 4) } : { addColorStop: () => undefined }), set: () => true });
  }
}
beforeAll(() => {
  vi.stubGlobal('OffscreenCanvas', Toile);
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} quadraticCurveTo() {} closePath() {} rect() {} addPath() {} });
});
afterAll(() => void vi.unstubAllGlobals());

describe('réserves de la maison plus ou moins pleines', () => {
  for (const f of listerMeubles('reserve')) it(`${f.nom} : se vide par paliers, et plein ne change rien`, () => {
    f.modeles.forEach((_, modele) => {
      const vue = (plein?: number): string => gestes(creerMeuble(f.id, 0, 0, 0, { graine: 3, modele, plein }));
      const plein = vue();
      expect(vue(1)).toBe(plein);
      expect(vue(7)).toBe(plein);
      const vides = [0, 0.25, 0.5, 0.75].map(vue);
      expect(new Set([...vides, plein]).size, `modèle ${modele}`).toBeGreaterThanOrEqual(4);
      // Un reste, même infime, se voit ; presque plein n'est pas plein.
      expect(vue(0.01)).toBe(vue(0.125));
      expect(vue(0.01)).not.toBe(vides[0]);
      expect(vue(0.99)).toBe(vue(0.875));
    });
  }, 60_000);

  it('l’option est sans effet sur les autres meubles', () => {
    for (const id of ['coffre', 'table_bois', 'foyer']) expect(gestes(creerMeuble(id, 0, 0, 0, { plein: 0 }))).toBe(gestes(creerMeuble(id, 0, 0, 0)));
  });
});

describe('le fumoir', () => {
  const vue = (o: { plein?: number; fume?: boolean }, modele = 0): ObjetScene[] => creerExterieur('fumoir', 0, 0, 0, { graine: 3, modele, ...o });
  it('se garnit pièce à pièce', () => {
    for (const modele of [0, 1]) {
      expect(new Set([0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => gestes(vue({ plein: k / 8 }, modele)))).size).toBe(9);
      expect(gestes(vue({}, modele))).toBe(gestes(vue({ plein: 1 }, modele)));
    }
  });
  it('ne fume que si on le demande, garni ou non', () => {
    expect(vue({}).map((o) => o.couche)).toEqual(['exterieurBas']);
    for (const plein of [0, 1]) expect(vue({ plein, fume: true }).map((o) => o.couche)).toEqual(['exterieurBas', 'exterieurHaut']);
    expect(gestes(vue({ fume: true }), 23)).not.toBe(gestes(vue({}), 23));
  });
});

it('les conseils d’avant ne changent pas : aucun objet encore caché n’y est proposé', () => {
  expect(reserveConseillee('viande')).toBe('un saloir');
  expect(reserveConseillee('poisson')).toBe('un saloir');
  expect(reserveConseillee('poisson_fume')).toBe('un saloir');
  expect(reserveConseillee('legumes')).toBe('une jarre');
  expect(reserveConseillee('fromage')).toBe('un garde-manger');
  expect(reserveConseillee('vin')).toBe('un garde-manger');
  expect(reserveConseillee('paille')).toBe('une meule de foin');
});
