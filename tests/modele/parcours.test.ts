import { expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { ok, p } from './outils';

/** Les enchaînements de src/modele/GUIDE.md, tels quels : si ce test casse, la notice est à revoir. */
it('la notice dit vrai : une partie jouée du premier mur à l’annulation', () => {
  const aimant: M.OptionsAimant = { aimant: true, distance: 0.3 };
  let h = M.creerHistorique(M.etatInitial(1));
  /** Un geste : chaque mouvement repart de `base`. */
  const geste = (n: number, faire: (base: EtatJeu, t: number) => M.ResultatDetaille): Extract<M.ResultatDetaille, { ok: true }> => {
    const base = h.present;
    let dernier: M.ResultatDetaille = { ok: false, raison: '' };
    for (let i = 1; i <= n; i++) dernier = faire(base, i / n);
    const r = ok(dernier);
    h = M.pousser(h, r.etat);
    return r;
  };

  const tracer = (a0: { x: number; y: number }, b0: { x: number; y: number }) => geste(10, (base, t) => {
    const angle = M.angleDeTrace(base, a0);
    const a = M.aimanterPoint(base, a0, { ...aimant, angle }).point;
    const b = M.aimanterPoint(base, p(a0.x + (b0.x - a0.x) * t, a0.y + (b0.y - a0.y) * t), { ...aimant, angle }).point;
    return M.creerPiece(base, a, b, { angle });
  });
  const salle = tracer(p(3.1, 3.05), p(8.1, 6.9)).cible!;
  if (salle.genre !== 'piece') throw new Error('cible');
  tracer(p(8.15, 3.1), p(11.05, 6.1));
  expect(h.present.maisons).toHaveLength(1);

  geste(10, (base, t) => {
    const { point } = M.aimanterSommet(base, salle.maisonId, salle.pieceId, 3, p(3 - t, 7 + t * 0.9), aimant);
    return M.deplacerSommet(base, salle.maisonId, salle.pieceId, 3, point);
  });
  const porte = geste(1, (base) => M.poserOuvertureAuPoint(base, 'porte', p(8.1, 4.8), 0.6)).cible!;
  expect(porte.genre).toBe('ouverture');

  const coffre = geste(5, (base, t) => {
    const a = M.aimanterMeuble(base, { type: 'coffre' }, p(5, 5 - 1.6 * t), 0, { aimant: true, distance: 0.4 });
    return M.poserMeuble(base, { type: 'coffre', point: a.point, angle: a.angle });
  }).cible!;
  if (coffre.genre !== 'meuble') throw new Error('cible');
  geste(5, (base, t) => M.tournerMeuble(base, coffre.meubleId, t));
  geste(5, (base, t) => M.tournerMaison(base, salle.maisonId, 0.4 * t));
  geste(1, (base) => M.creerTraceObjet(base, { type: 'cloture_piquets', points: Array.from({ length: 80 }, (_, i) => p(2 + i / 5, 15 + 0.02 * Math.sin(i * 3))) }));
  expect(h.present.traces[0]!.trace).toHaveLength(2);

  expect(h.passe).toHaveLength(8);
  while (M.peutAnnuler(h)) h = M.annuler(h);
  expect(h.present.maisons).toHaveLength(0);
  while (M.peutRefaire(h)) h = M.refaire(h);
  expect(h.present.traces).toHaveLength(1);
});
