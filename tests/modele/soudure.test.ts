import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { creerAlea } from '../../src/rendu/alea';
import { geler, p, verifierInvariants } from './outils';

const murs = (e: EtatJeu, pts: readonly [number, number][]): EtatJeu => pts.slice(1).reduce((s, q, i) => { const r = M.poserMur(s, p(...pts[i]!), p(...q)); if (!r.ok) throw new Error(r.raison); return r.etat; }, e);

describe('une maison qu’on pousse contre un mur s’y soude', () => {
  it('son coin peut bouger de quelques centimètres, jamais jusqu’à mordre sur un objet posé contre elle', { timeout: 60000 }, () => {
    let soudees = 0;
    for (let graine = 1; graine <= 400; graine++) {
      const a = creerAlea(graine);
      // Un mur libre en biais, qui frôle son futur coin, et une plaque de pierre dont le coin mord presque trop sur la place de la maison.
      let e = murs(M.etatInitial(), [[4, 6], [7, 6], [7, 9], [4, 9], [4, 6]]);
      const x = 12 + a.entre(-0.06, 0.06);
      e = murs(e, [[x + 3, 6], [x - 0.9, 9.9]]);
      const plaque = M.poserExterieur(e, { type: 'plaque_bronze', angle: Math.PI / 4, point: p(10.5, 9 + (1.76 * Math.SQRT1_2) / 2 - 0.35 + a.entre(-0.005, 0.03)) });
      if (!plaque.ok) continue;
      e = geler(plaque.etat);
      const r = M.deplacerMaison(e, e.maisons[0]!.id, p(5 + a.entre(-0.045, 0.045), 0));
      if (!r.ok) continue;
      if (r.etat.enceintes === undefined) soudees++;
      verifierInvariants(r.etat, `graine ${graine}`);
      expect(M.deserialiser(M.serialiser(r.etat)), `graine ${graine}`).toEqual({ ok: true, etat: r.etat, reparations: [] });
    }
    expect(soudees).toBeGreaterThan(20);
  });
});
