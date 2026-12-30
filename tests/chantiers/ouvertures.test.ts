import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Climat } from '../../src/carte/contrat';
import { PLANS } from '../../src/donnees/plans';
import type { PlanMaison } from '../../src/modele/plan';
import { creerMaisonEnChantier } from '../../src/rendu/chantiers';
import { REPERE_FENETRE, REPERE_PORTE } from '../../src/rendu/chantiers/maison';
import type { ObjetScene } from '../../src/rendu/contrat';
import { envPourHeure } from '../../src/rendu/env';
import { direAPoser } from '../../src/jeu/interface/fiches';

/** Contexte canvas factice : accepte tout, et note les couleurs dont on remplit. */
function fauxContexte(px = 24): { ctx: CanvasRenderingContext2D; couleurs: string[] } {
  const couleurs: string[] = [];
  const degrade = { addColorStop: () => undefined };
  const base: Record<string, unknown> = {
    canvas: { width: 900, height: 900 }, globalAlpha: 1,
    getTransform: () => ({ a: px, b: 0, c: 0, d: px, e: 0, f: 0, inverse: () => ({ a: 1 / px, b: 0, c: 0, d: 1 / px, e: 0, f: 0 }) }),
    createLinearGradient: () => degrade, createRadialGradient: () => degrade, createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
    fill: () => void couleurs.push(String(base['fillStyle'])),
  };
  const ctx = new Proxy(base, { get: (c, cle: string) => (cle in c ? c[cle] : () => undefined), set: (c, cle: string, v) => ((c[cle] = v), true) });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, couleurs };
}
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => fauxContexte().ctx }) });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', class { constructor() { return new Proxy(this, { get: () => () => undefined }); } });
});
afterAll(() => vi.unstubAllGlobals());

const plan = (id: string, mur?: string): PlanMaison => {
  const m = PLANS.find((p) => p.id === id)!.maison;
  return { id, x: 0, y: 0, angle: 0.3, graine: 8, ...m, ...(mur && { pieces: m.pieces.map((q) => ({ ...q, mur })) }) } as PlanMaison;
};
const rien = { fondations: 0, murs: 0, charpente: 0, toit: 0, ouvertures: 0, sols: 0, portes: 0, fenetres: 0 };
/** Repères de portes et de fenêtres peints par ces objets, couche par couche. */
function compter(objets: ObjetScene[], couches: readonly string[], climat?: Climat): [number, number] {
  const { ctx, couleurs } = fauxContexte();
  for (const o of objets) if (couches.includes(o.couche)) o.dessiner(ctx, envPourHeure(20, { pxParM: 24, climat }));
  return [REPERE_PORTE, REPERE_FENETRE].map((c) => couleurs.filter((x) => x === c).length) as [number, number];
}

describe('où seront les portes et les fenêtres d’un chantier', () => {
  for (const mur of ['bois', 'pierre', 'torchis']) {
    const p = plan('maison_artisan', mur);
    const n = (type: string): number => p.ouvertures.filter((o) => o.type === type).length;
    const tout: [number, number] = [n('porte'), n('fenetre')];
    it(`${mur} : elles se voient toutes, du tracé au dernier mur`, () => {
      expect(tout[0] * tout[1]).toBeGreaterThan(0);
      for (const a of [{}, { fondations: 0.5 }, { fondations: 1 }]) expect(compter(creerMaisonEnChantier(p, { ...rien, ...a }), ['sol', 'mur'])).toEqual(tout);
      for (const murs of [0.05, 0.3, 0.5, 0.75, 0.95, 1]) expect(compter(creerMaisonEnChantier(p, { ...rien, fondations: 1, murs }), ['sol', 'mur'])).toEqual(tout);
    });
    it(`${mur} : la charpente et le toit ne les cachent pas`, () => {
      const base = { ...rien, fondations: 1, murs: 1 };
      for (const a of [{ charpente: 0.5 }, { charpente: 1, toit: 0.5 }, { charpente: 1, toit: 1 }]) expect(compter(creerMaisonEnChantier(p, { ...base, ...a }), ['toit'])).toEqual(tout);
    });
    it(`${mur} : chaque repère s’en va quand l’ouverture est posée`, () => {
      const base = { ...rien, fondations: 1, murs: 1, charpente: 1, toit: 1 };
      expect(compter(creerMaisonEnChantier(p, { ...base, portes: 1, ouvertures: 0.5 }), ['toit'])).toEqual([0, tout[1]]);
      expect(compter(creerMaisonEnChantier(p, { ...base, portes: 1, fenetres: 1, ouvertures: 1 }), ['toit'])).toEqual([0, 0]);
    });
  }
  it('dans une rallonge, on ne marque pas ce qui tient déjà debout', () => {
    const p = plan('chaumiere_double');
    const debout = { ...p, pieces: p.pieces.slice(0, 1), ouvertures: p.ouvertures.filter((o) => o.pieceId === 'salle') };
    expect(compter(creerMaisonEnChantier(p, rien, { debout }), ['sol'])[1]).toBe(p.ouvertures.filter((o) => o.type === 'fenetre' && o.pieceId === 'chambre').length);
  });
});

describe('ce qu’il reste à poser, dans le petit menu', () => {
  const o = (id: string, type: 'porte' | 'fenetre', plus = {}): PlanMaison['ouvertures'][number] => ({ id, type, pieceId: 's', cote: 0, position: 0.5, largeur: 1, ...plus });
  const dire = (ouvertures: PlanMaison['ouvertures'], portes = 0, fenetres = 0, debout?: PlanMaison['ouvertures']): string =>
    direAPoser({ ouvertures }, { dessin: { ...rien, portes, fenetres }, ...(debout && { rallonge: { plan: { ouvertures } as PlanMaison, debout: { ouvertures: debout } as PlanMaison } }) }).replace('\u00a0', ' ');
  const [p, q, f, g] = [o('p', 'porte'), o('q', 'porte'), o('f', 'fenetre'), o('g', 'fenetre')];
  it('compte, accorde, et se tait quand tout est posé', () => {
    expect(dire([p, f, g])).toBe('1 porte et 2 fenêtres à poser');
    expect(dire([p, q, f])).toBe('2 portes et 1 fenêtre à poser');
    expect(dire([p])).toBe('1 porte à poser');
    expect(dire([p, f, g], 1, 0)).toBe('2 fenêtres à poser');
    expect(dire([p, f, g], 1, 0.6)).toBe('1 fenêtre à poser');
    expect(dire([p, f, g], 1, 1)).toBe('');
    expect(dire([])).toBe('');
  });
  it('ne compte ni un passage sans battant, ni ce qui était là avant d’agrandir', () => {
    expect(dire([p, o('x', 'porte', { libre: true })])).toBe('1 porte à poser');
    expect(dire([p, q, f, g], 0, 0, [p, f])).toBe('1 porte et 1 fenêtre à poser');
    expect(dire([p, { ...f, style: 'vitrail' }], 1, 0, [p, f])).toBe('1 fenêtre à poser');
  });
});
