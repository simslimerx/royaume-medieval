import { expect, it, vi } from 'vitest';
import { unAtelier } from '../../src/jeu/banc/ateliers';
import { avecSim, batiTout } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok } from './joueur';
import { verifierComptes } from './verifier';

/** Deux gros tas dehors, une aire presque pleine, un ouvrier et son âne : il livre ce qu'il porte, au lieu d'aller d'un tas à l'autre sans rien y prendre. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
it('l’âne chargé, la réserve bientôt pleine : il va poser, jamais d’un tas à l’autre sans fin', () => {
  const u = unAtelier('table_couture');
  let e = ok(S.reglerTriche(u.e, { allumee: true, sansBesoins: true, gensSansBesoins: true })).etat;
  e = { ...avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, autonome: false } : p.contrat ? { ...p, contrat: { ...p.contrat, abrite: 1e9 } } : p)) }), horloge: { ...e.horloge, heure: 7 } };
  e = batiTout(ok(M.poserExterieur(e, { type: 'aire_couverte', point: { x: u.p.x + 5.3, y: u.p.y + 2.9 }, angle: 0 })).etat);
  e = ok(S.reglerEntrepot(e, `objet/${e.exterieurs.at(-1)!.id}`, 'manteaux', 2)).etat;
  let [avant, charge, suite, pire, menees] = ['', '', 0, 0, 0];
  for (let i = 0; i < 6 * 1440; i++) {
    e = S.avancer(e, 1 / 60);
    const p = e.simulation!.personnes.find((x) => x.contrat)!;
    const cle = p.activite.genre === 'porter' && p.activite.etape === 'aller' ? p.activite.cle ?? '' : '';
    const porte = JSON.stringify(p.porte);
    if (p.mene) menees++;
    // Un changement de tas sans rien avoir pris de plus.
    if (porte !== charge || !cle) suite = 0;
    else if (cle !== avant && Object.keys(p.porte).length) pire = Math.max(pire, ++suite);
    [avant, charge] = [cle, porte];
  }
  expect(menees).toBeGreaterThan(60);
  expect(pire).toBeLessThanOrEqual(1);
  verifierComptes(e);
});
