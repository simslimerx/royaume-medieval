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

  /** Des coins touchés un à un : chaque mur est un geste. */
  const tracer = (...doigts: [number, number][]): void => {
    let chaine = M.nouvelleChaine({ genre: 'mur' });
    for (const [x, y] of doigts) {
      const r = M.avancerChaine(h.present, chaine, M.viserChaine(h.present, chaine, p(x, y), aimant).point);
      if (!r.ok) throw new Error(r.raison);
      h = M.pousser(h, r.etat);
      chaine = r.chaine;
    }
  };
  tracer([3.1, 3.05], [8.1, 2.95], [7.95, 7.1], [2.9, 6.9], [3.05, 3.1]);
  tracer([8.05, 3.1], [11.05, 3.05], [10.9, 7.05], [8.1, 6.95]);
  expect(h.present.maisons).toHaveLength(1);
  const [{ id: maisonId }] = h.present.maisons as [M.PlanMaison];
  const coin = M.mursSous(h.present, p(3.1, 6.9), { tolerance: 0.4 }).find((c) => c.genre === 'coin')!;
  if (coin.genre !== 'coin') throw new Error('coin');
  geste(10, (base, t) => M.deplacerCoin(base, maisonId, coin.coinId, M.aimanterCoin(base, maisonId, coin.coinId, p(3 - t, 7 + t * 0.9), aimant).point));
  const porte = geste(1, (base) => M.poserOuvertureAuPoint(base, 'porte', p(8.1, 4.8), 0.6)).cible!;
  expect(porte.genre).toBe('ouverture');

  const coffre = geste(5, (base, t) => {
    const a = M.aimanterMeuble(base, { type: 'coffre' }, p(5, 5 - 1.6 * t), 0, { aimant: true, distance: 0.4 });
    return M.poserMeuble(base, { type: 'coffre', point: a.point, angle: a.angle });
  }).cible!;
  if (coffre.genre !== 'meuble') throw new Error('cible');
  geste(5, (base, t) => M.tournerMeuble(base, coffre.meubleId, t));
  geste(5, (base, t) => M.tournerMaison(base, maisonId, 0.4 * t));
  geste(1, (base) => M.creerTraceObjet(base, { type: 'cloture_piquets', points: Array.from({ length: 80 }, (_, i) => p(2 + i / 5, 15 + 0.02 * Math.sin(i * 3))) }));
  expect(h.present.traces[0]!.trace).toHaveLength(2);

  expect(h.passe).toHaveLength(4 + 3 + 6);
  while (M.peutAnnuler(h)) h = M.annuler(h);
  expect(h.present.maisons).toHaveLength(0);
  while (M.peutRefaire(h)) h = M.refaire(h);
  expect(h.present.traces).toHaveLength(1);
});
