import { describe, expect, it, vi } from 'vitest';
import type { Climat } from '../src/carte/contrat';
import { enregistrerOmbre } from '../src/jeu/moteur/enregistreur';
import type { ObjetScene, Vec } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { creerClotureCouchee, creerExterieur, creerTrace, palierUsure } from '../src/rendu/exterieur';

let journal: string[] = [];
function contexte(): CanvasRenderingContext2D {
  const px = 40;
  const noter = (cle: string, args: unknown[]): void => {
    if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) throw new Error(`${cle} : nombre invalide`);
    journal.push(`${cle} ${args.map((a) => (typeof a === 'number' ? a.toFixed(4) : '')).join()}`);
  };
  const base: Record<string, unknown> = {
    canvas: { width: 900, height: 900 }, globalAlpha: 1,
    getTransform: () => ({ a: px, b: 0, c: 0, d: px, e: 200, f: 200, inverse: () => ({ a: 1 / px, b: 0, c: 0, d: 1 / px, e: -200 / px, f: -200 / px }) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }), createRadialGradient: () => ({ addColorStop: () => undefined }), createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
  };
  return new Proxy(base, { get: (o, cle: string) => (cle in o ? o[cle] : (...a: unknown[]) => noter(cle, a)), set: (o, cle: string, v) => ((o[cle] = v), true) }) as unknown as CanvasRenderingContext2D;
}
vi.stubGlobal('document', { createElement: () => ({ getContext: () => contexte() }) });
vi.stubGlobal('DOMMatrix', class {});
vi.stubGlobal('Path2D', class { constructor() { return new Proxy(this, { get: () => () => undefined }); } });

const HIVER: Climat = { saison: 'hiver', jourDeSaison: 5, annee: 1, poids: { printemps: 0, ete: 0, automne: 0.2, hiver: 0.8 }, neige: 0.7, gel: 0.6 };
const dessin = (objets: readonly ObjetScene[], climat?: Climat): string => {
  const ctx = contexte();
  for (let i = 0; i < 2; i++) {
    journal = [];
    for (const o of objets) o.dessiner(ctx, envPourHeure(climat ? 23 : 13, { pxParM: 40, ...(climat && { climat }) }));
  }
  return journal.join('\n');
};
const ombre = (objets: readonly ObjetScene[]): number => enregistrerOmbre(objets, envPourHeure(15)).maillage?.sommets.length ?? 0;
const LIGNE: Vec[] = [{ x: 0, y: 0 }, { x: 9, y: 0 }];
const BOUT = [{ a: { x: 3, y: 0 }, b: { x: 6, y: 0 } }];
const LEGERES = [['cloture_piquets', 0], ['cloture_piquets', 1], ['cloture_tressee', 0], ['cloture_tressee', 1]] as const;

describe('clôtures usées et couchées', () => {
  it('quatre paliers, aux seuils des toits', () => {
    expect([0, 0.2, 0.3, 0.6, 0.8, 1].map((u) => palierUsure(u))).toEqual([0, 0, 1, 2, 3, 3]);
  });
  it('neuve et debout, le dessin est celui de toujours', () => {
    for (const type of ['cloture_piquets', 'cloture_tressee', 'palissade', 'muret_pierre', 'haie', 'grille_fer']) {
      const nue = dessin(creerTrace(type, LIGNE, { graine: 4, modele: 0 }));
      expect(dessin(creerTrace(type, LIGNE, { graine: 4, modele: 0, usure: 0.2, couche: [] })) === nue, type).toBe(true);
      // Les autres clôtures ne s'usent pas et ne tombent pas ; un dégât d'ailleurs ne touche pas celle-ci.
      if (!type.startsWith('cloture')) expect(dessin(creerTrace(type, LIGNE, { graine: 4, modele: 0, usure: 1, couche: BOUT })) === nue, type).toBe(true);
      expect(dessin(creerTrace(type, LIGNE, { graine: 4, modele: 0, couche: [{ a: { x: 3, y: 5 }, b: { x: 6, y: 5 } }] })) === nue, type).toBe(true);
    }
  });
  it('chaque palier se dessine, été comme hiver, et un piquet manque dès le deuxième', () => {
    for (const [type, modele] of LEGERES) {
      const o = [0, 0.4, 0.6, 0.9].map((usure) => creerTrace(type, LIGNE, { graine: 4, modele, usure }));
      for (const q of o) dessin(q, HIVER);
      expect(new Set(o.map((q) => dessin(q))).size).toBe(4);
      if (type === 'cloture_piquets') expect(ombre(o[2]!)).toBeLessThan(ombre(o[1]!));
    }
  });
  it('un bout couché ouvre la clôture, dans les deux sens, avec un portail et en boucle', () => {
    const boucle = [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 5 }, { x: 0, y: 5 }];
    for (const [type, modele] of LEGERES) {
      const entiere = creerTrace(type, LIGNE, { graine: 4, modele });
      for (const couche of [BOUT, [{ a: BOUT[0]!.b, b: BOUT[0]!.a }]]) {
        const o = creerTrace(type, LIGNE, { graine: 4, modele, couche, usure: 0.6 });
        expect(o.length).toBeGreaterThan(entiere.length);
        dessin(o);
        dessin(o, HIVER);
        expect(ombre(o)).toBeGreaterThan(0);
      }
      const p = creerTrace(type, boucle, { graine: 4, modele, ferme: true, portails: [{ ou: 3, largeur: 1.4, modele: 0 }], couche: [{ a: { x: 0, y: 4 }, b: { x: 0, y: 1 } }] });
      dessin(p);
      expect(ombre(p)).toBeGreaterThan(0);
    }
    expect(creerClotureCouchee('palissade', { x: 0, y: 0 }, { x: 3, y: 0 })).toEqual([]);
  });
});

describe('épouvantail', () => {
  it('se couche dans ses trois allures', () => {
    for (const modele of [0, 1, 2]) {
      const o = creerExterieur('epouvantail', 2, 3, 0.4, { graine: 7, modele, couche: true });
      expect(dessin(o)).not.toBe(dessin(creerExterieur('epouvantail', 2, 3, 0.4, { graine: 7, modele })));
      dessin(o, HIVER);
      expect(ombre(o)).toBeGreaterThan(0);
    }
  });
});
