import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour } from '../src/carte';
import { TAILLES_ARBRE } from '../src/donnees/croissance';
import { EXTERIEUR } from '../src/donnees/exterieur';
import { poseExterieur } from '../src/jeu/moteur/sujets';
import { envPourHeure } from '../src/rendu/env';
import { creerExterieur } from '../src/rendu/exterieur';
import { type Journal, fauxContexte } from './dessins/faux-contexte';

/** Les six tailles sont les dessins de toujours, demandés plus petits ; adulte, l'arbre est exactement celui d'avant. */
const ARBRES = Object.entries(EXTERIEUR).filter(([, f]) => f.categorie === 'arbre').map(([type, f]) => [type, f.modeles.length] as const);
class Toile {
  constructor(public width: number, public height: number) {}
  getContext(): unknown {
    return new Proxy({ canvas: this } as Record<string, unknown>, { get: (c, cle: string) => cle in c ? c[cle] : () => (/ImageData/.test(cle) ? { data: new Uint8ClampedArray(this.width * this.height * 4) } : { addColorStop: () => undefined }), set: () => true });
  }
}
beforeAll(() => {
  // Les feuillages rangent leurs formes dans des chemins du navigateur : ici, de quoi les accepter.
  vi.stubGlobal('OffscreenCanvas', Toile);
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} quadraticCurveTo() {} closePath() {} rect() {} addPath() {} });
});
afterAll(() => void vi.unstubAllGlobals());
describe('un arbre qui grandit', () => {
  it.each(ARBRES)('%s : chaque taille se peint, du printemps à l’automne, dans chaque modèle', (type, modeles) => {
    for (let modele = 0; modele < modeles; modele++) for (const [i, t] of TAILLES_ARBRE.slice(0, 5).entries()) for (const jour of [54, 67, 81]) {
      // La neige demande un vrai canevas : l'hiver se regarde dans le navigateur.
      const objets = creerExterieur(type, 1, 2, 0.4, { graine: 5, modele, jeune: { taille: i + 1, couronne: t.couronne } });
      expect(objets.length).toBeGreaterThan(1);
      const env = { ...envPourHeure(14), climat: climatPour(jour), pxParM: 40 };
      const j: Journal = { gestes: [], points: [] };
      for (const o of objets) { const ctx = fauxContexte(j); o.dessiner(ctx, env); o.dessinerOmbre?.(ctx, env); }
      expect(j.gestes.length).toBeGreaterThan(5);
    }
  });
  it('le tuteur ne tient que les deux premières', () => {
    const n = (taille?: number): number => creerExterieur('chene', 0, 0, 0, { graine: 5, modele: 0, ...(taille && { jeune: { taille, couronne: 0.5 } }) }).length;
    expect([1, 2, 3, 4, 5].map(n)).toEqual([n() + 2, n() + 2, n(), n(), n()]);
  });
  it('sans croissance, ni l’image ni sa clé ne changent ; en grandissant, l’ancienne image attend la neuve', () => {
    const e = { id: 'a', type: 'chene', modele: 0, graine: 3, x: 0, y: 0, angle: 0 };
    const [adulte, petit, moyen] = [undefined, { taille: 1, couronne: 0.17 }, { taille: 3, couronne: 0.5 }].map((j) => poseExterieur(e, 12, false, undefined, undefined, false, undefined, undefined, j));
    expect(adulte!.cle).toBe('e|chene|0|3|1|0.0000');
    expect(adulte!.sujet).not.toHaveProperty('jeune');
    expect(new Set([adulte!.cle, petit!.cle, moyen!.cle]).size).toBe(3);
    expect(petit!.fixe).toBe(moyen!.fixe);
  });
});
