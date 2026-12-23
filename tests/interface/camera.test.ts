import { describe, expect, it } from 'vitest';
import { CameraJeu, ECHELLE_MAX } from '../../src/jeu/interface/camera';

const creer = (): CameraJeu => {
  const c = new CameraJeu({ largeur: 20, hauteur: 20 });
  c.tailler(390, 844, { haut: 50, bas: 70, gauche: 0, droite: 0 });
  c.recadrerTerrain(false);
  return c;
};

describe('caméra', () => {
  it('montre tout le terrain entre les barres', () => {
    const c = creer();
    const [a, b] = [c.versEcran({ x: 0, y: 0 }), c.versEcran({ x: 20, y: 20 })];
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.y).toBeGreaterThanOrEqual(50);
    expect(b.x).toBeLessThanOrEqual(390);
    expect(b.y).toBeLessThanOrEqual(774);
    // Centré dans la zone libre, pas dans l'écran.
    expect((a.y + b.y) / 2).toBeCloseTo((50 + 774) / 2, 5);
  });

  it('zoome autour du point tenu', () => {
    const c = creer();
    const doigt = { x: 150, y: 420 };
    const avant = c.versMonde(doigt);
    c.zoomer(doigt, 2.5);
    expect(c.versMonde(doigt).x).toBeCloseTo(avant.x, 6);
    expect(c.versMonde(doigt).y).toBeCloseTo(avant.y, 6);
    c.pincer(doigt, { x: 180, y: 400 }, 1.2);
    expect(c.versMonde({ x: 180, y: 400 }).x).toBeCloseTo(avant.x, 6);
  });

  it('reste entre le terrain entier et 120 px par mètre, sans jamais perdre le terrain', () => {
    const c = creer();
    c.zoomer({ x: 200, y: 400 }, 1000);
    expect(c.vue.echelle).toBe(ECHELLE_MAX);
    c.zoomer({ x: 200, y: 400 }, 1e-6);
    expect(c.vue.echelle).toBeCloseTo(c.echelleMin, 9);
    c.deplacer(1e6, -1e6);
    const centre = c.versMonde({ x: 195, y: (50 + 774) / 2 });
    expect(centre.x).toBeCloseTo(0, 6);
    expect(centre.y).toBeCloseTo(20, 6);
  });

  it('recadre en douceur, et sort une chose de derrière un tiroir', () => {
    const c = creer();
    c.recadrer({ x0: 4, y0: 4, x1: 8, y1: 8 });
    expect(c.vue.cx).toBeCloseTo(10, 5);
    for (let i = 0; i < 30; i++) c.avancer(1 / 60);
    expect(c.vue.cx).toBeCloseTo(6, 5);
    c.masque = { haut: 0, bas: 300, gauche: 0, droite: 0 };
    c.zoomer({ x: 195, y: 400 }, 0.5);
    c.montrer({ x0: 5, y0: 14, x1: 7, y1: 16 });
    for (let i = 0; i < 30; i++) c.avancer(1 / 60);
    expect(c.versEcran({ x: 6, y: 16 }).y).toBeLessThanOrEqual(474 - 11);
  });
});
