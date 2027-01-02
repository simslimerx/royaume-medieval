import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Env } from '../src/rendu/contrat';
import { Animaux, type GroupeVu } from '../src/jeu/moteur/animaux';
import { ETAPES } from '../src/jeu/moteur/etapes';
import { FUITE } from '../src/jeu/moteur/fuite';
import type { Atelier3D } from '../src/jeu/moteur/gl';

/** Une carte graphique et une toile qui acceptent tout : seules les places comptent ici. */
const muet = (): unknown => new Proxy(() => {}, { get: (_c, k) => (k === Symbol.toPrimitive ? () => 1 : muet()), apply: () => muet(), set: () => true });
const outils = { gl: muet(), surface: () => muet(), viser: () => {} } as unknown as Atelier3D;
const lapins: GroupeVu = { id: 'a:4:4:0', espece: 'lapin', x: 200, y: 200, nombre: 3, domaine: 6, gibier: 'lapin' };
const zone = { x0: 100, y0: 100, x1: 300, y1: 300 };
const env = { heure: 12, nuit: 0, ombre: { dx: 0.3, dy: 0.3, force: 0.5 } } as Env;

/** De combien le groupe s'est écarté après quelques secondes près d'un marcheur ; `echelle` : px par mètre. */
function ecartApres(echelle: number, gens: readonly { id: string; x: number; y: number }[]): { ecart: number; montrees: number } {
  const a = new Animaux(outils);
  let montrees = 0;
  for (let i = 1; i < 80; i++) {
    a.avancer([lapins], () => true, zone, echelle, 1, i * 0.1, i * 100, env, ETAPES[0]!, false, undefined, () => ({ gens: () => gens, sol: () => true, tir: null }));
    montrees = Math.max(montrees, a.nombre);
  }
  const e = a.ecartDe(lapins.id, 8);
  return { ecart: Math.hypot(e.x, e.y), montrees };
}

describe('vu de loin, le gibier a peur aussi', () => {
  const g = globalThis as { document?: unknown };
  const avant = g.document;
  beforeAll(() => { g.document = { createElement: () => ({ getContext: muet, width: 0, height: 0 }) }; });
  afterAll(() => { g.document = avant; });
  const lui = [{ id: 'a', x: 200, y: 200 }];
  it('de près, les lapins se voient et détalent', () => {
    const r = ecartApres(40, lui);
    expect(r.montrees).toBe(3);
    expect(r.ecart).toBeGreaterThan(FUITE.peur);
  });
  it('trop petits pour être dessinés, ils détalent tout autant', () => {
    const r = ecartApres(8, lui);
    expect(r.montrees).toBe(0);
    expect(r.ecart).toBeGreaterThan(FUITE.peur);
  });
  it('sans personne, ils restent chez eux', () => expect(ecartApres(8, []).ecart).toBe(0));
});
