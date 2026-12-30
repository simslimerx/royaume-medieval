import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PLANS } from '../../src/donnees/plans';
import type { PlanMaison } from '../../src/modele/plan';
import { creerMaisonEnChantier } from '../../src/rendu/chantiers';
import { REPERES, type Reperes } from '../../src/rendu/chantiers/reperes';
import { enregistrerOmbre } from '../../src/jeu/moteur/enregistreur';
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
/** Nombre de formes peintes au sol et dans les murs. */
function peindre(p: PlanMaison, a: object, reperes: Reperes): number {
  const { ctx, couleurs } = fauxContexte();
  for (const o of creerMaisonEnChantier(p, { ...rien, ...a }, { reperes, abords: false })) if (o.couche !== 'toit') o.dessiner(ctx, envPourHeure(20, { pxParM: 24 }));
  return couleurs.length;
}

describe('ce qui annonce les ouvertures d’un chantier (maquette)', () => {
  const p = plan('maison_artisan', 'bois');
  const plus = (a: object, r: Reperes): number => peindre(p, a, r) - peindre(p, a, 'aucun');
  const moments = [{}, { fondations: 0.5 }, { fondations: 1, murs: 0.3 }, { fondations: 1, murs: 1 }, { fondations: 1, murs: 1, charpente: 1, toit: 0.5 }];
  it('est éteint par défaut : le dessin en ligne ne change pas', () => {
    expect(REPERES).toBe('aucun');
    for (const a of moments) expect(plus(a, REPERES)).toBe(0);
  });
  it('chaque version se voit du tracé au toit, puis s’en va', () => {
    for (const r of ['piquets', 'composantes', 'ensemble'] as const) {
      for (const a of moments) expect(plus(a, r)).toBeGreaterThan(0);
      expect(plus({ fondations: 1, murs: 1, charpente: 1, toit: 1, ouvertures: 1, portes: 1, fenetres: 1 }, r)).toBe(0);
    }
  });
  it('l’ensemble : la menuiserie arrive avec les murs', () => {
    expect(plus({}, 'ensemble')).toBe(plus({}, 'piquets'));
    expect(plus({ fondations: 1, murs: 0.3 }, 'ensemble')).toBeGreaterThan(plus({ fondations: 1, murs: 0.3 }, 'piquets'));
  });
  it('tous les modèles se dessinent, et leur ombre se laisse relever', () => {
    for (const m of PLANS) for (const r of ['piquets', 'composantes', 'ensemble'] as const) {
      const q = plan(m.id);
      expect(peindre(q, { fondations: 1, murs: 0.5 }, r)).toBeGreaterThan(0);
      const { maillage } = enregistrerOmbre(creerMaisonEnChantier(q, { ...rien, fondations: 1, murs: 0.5 }, { reperes: r }), envPourHeure(15));
      expect(maillage?.sommets.every(Number.isFinite)).toBe(true);
    }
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
