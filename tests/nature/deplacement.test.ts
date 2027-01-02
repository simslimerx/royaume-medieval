import { describe, expect, it } from 'vitest';
import { type AnimalSauvage, ESPECES } from '../../src/carte/contrat';
import { ANIMAUX } from '../../src/donnees/nature';
import { positionAnimal } from '../../src/rendu/nature/deplacement';

const animal = (espece: AnimalSauvage['espece'], domaine = 12, n = 0): AnimalSauvage => ({ id: `a:3:${n}:1`, espece, x: 100, y: 50, domaine, nombre: 4 });
const ecartAngle = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('positionAnimal', () => {
  for (const espece of ESPECES) {
    it(`${espece} : reste chez lui, avance sans saut et ne pivote pas d'un coup`, () => {
      for (const domaine of [3, 12, 30]) {
        for (let n = 0; n < 3; n++) {
          const a = animal(espece, domaine, n);
          const pas = 0.05;
          let avant = positionAnimal(a, n, 0);
          let chemin = 0;
          for (let t = pas; t < 250; t += pas) {
            const p = positionAnimal(a, n, t);
            const d = Math.hypot(p.x - avant.x, p.y - avant.y);
            expect(Math.hypot(p.x - a.x, p.y - a.y)).toBeLessThanOrEqual(domaine + 1e-6);
            expect(d, `saut à ${t} s`).toBeLessThan(ANIMAUX[espece].vitesse * 2.2 * pas + 1e-6);
            // Un demi-tour serré reste possible, jamais un retournement.
            expect(ecartAngle(p.angle, avant.angle), `pivot à ${t} s`).toBeLessThan(0.9);
            for (const cle of ['marche', 'broute', 'vol'] as const) {
              expect(p.pose[cle]).toBeGreaterThanOrEqual(0);
              expect(p.pose[cle]).toBeLessThanOrEqual(1);
              expect(Math.abs(p.pose[cle] - avant.pose[cle]), cle).toBeLessThan(0.35);
            }
            expect(Math.abs(p.pose.altitude - avant.pose.altitude)).toBeLessThan(0.35);
            chemin += d;
            avant = p;
          }
          expect(chemin).toBeGreaterThan(domaine);
        }
      }
    }, 30000);
  }

  it('est déterministe, et chaque individu a sa place', () => {
    const a = animal('biche');
    expect(positionAnimal(a, 1, 77.3)).toEqual(positionAnimal({ ...a }, 1, 77.3));
    const [p, q] = [positionAnimal(a, 0, 77.3), positionAnimal(a, 1, 77.3)];
    expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(0.2);
  });

  it('fait voler et se poser les oiseaux, et eux seuls', () => {
    const vols = (e: AnimalSauvage['espece']): number[] => Array.from({ length: 900 }, (_, i) => positionAnimal(animal(e, 20), 0, i / 2).pose.vol);
    const o = vols('oiseau');
    expect(Math.max(...o)).toBeGreaterThan(0.95);
    expect(o.filter((v) => v === 0).length).toBeGreaterThan(200);
    expect(Math.max(...vols('cerf'))).toBe(0);
  });
});
