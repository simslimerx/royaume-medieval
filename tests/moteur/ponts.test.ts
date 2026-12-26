import { describe, expect, it } from 'vitest';
import { posePont, posePortail, posesTraces } from '../../src/jeu/moteur/sujets';
import { portailsPlaces } from '../../src/modele';
import type { TracePose } from '../../src/jeu/contrat';

const cloture: TracePose = { id: 'c', type: 'cloture_piquets', modele: 0, graine: 3, ferme: false, trace: [{ x: 2, y: 3 }, { x: 12, y: 3 }] };
const percee: TracePose = { ...cloture, portails: [{ id: 'g1', ou: 5, largeur: 1.6, modele: 0 }] };
const pont = { id: 'p1', a: { x: 10, y: 10 }, b: { x: 18, y: 10 }, largeur: 3, sol: 'paves', graine: 4 };

describe('ponts et portails', () => {
  it('un portail change le dessin de sa clôture ; ouvrir son battant, non', () => {
    const cle = (t: TracePose) => posesTraces([t])[0]!.pose.cle;
    expect(cle(percee)).not.toBe(cle(cloture));
    const [q] = portailsPlaces(percee);
    const [f, o] = [0, 1].map((ouverture) => posePortail(percee, q!, { ouverture, barree: false }));
    expect(f!.pose.cle).not.toBe(o!.pose.cle);
    // Même famille que sa clôture : ils paraissent ensemble.
    expect(f!.pose.id.split('/')[0]).toBe(posesTraces([percee])[0]!.pose.id);
    expect(f!.pose.x).toBeCloseTo(2 + 5 - 0.8);
  });
  it('un pont porte la graine du chemin, et change avec elle', () => {
    const cases = { largeur: 1, hauteur: 1, lignes: [[]] };
    const seul = posePont(pont);
    const relie = posePont(pont, [{ id: 'd', sol: 'paves', graine: 77, cases }]);
    expect(relie.pose.sujet).toMatchObject({ genre: 'pont', graineSol: 77, origine: pont.a });
    expect(relie.pose.cle).not.toBe(seul.pose.cle);
    expect(relie.place.x0).toBeLessThan(10);
  });
});
