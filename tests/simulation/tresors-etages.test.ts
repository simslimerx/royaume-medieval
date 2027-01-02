import { beforeAll, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { allumer } from '../../src/jeu/banc/reserves-pleines';
import { domaine } from '../../src/jeu/banc/domaine';
import { avecSim, batiTout } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { venantDe } from '../../src/simulation/monde';
import { lireOr, reservesVues } from '../../src/simulation/tresors';

/** Le piège de la réunion : l'or se lit sur la partie entière. La vue d'un étage ne connaît que ses coffres, et y mettrait tout l'or. */
beforeAll(() => M.brancherCarte(generateur, climatPour));
it('une cassette en bas, un coffre en haut : chaque pièce n’est montrée qu’une fois, à quelque étage que l’on regarde', () => {
  const d = domaine(); let e = allumer(d.e);
  const ids = ['cassette', 'coffre_serrure'].map((type, i) => {
    const r = M.poserMeuble(e, { type, point: { x: d.o.x + 3.5 + 2 * i, y: d.o.y + 5 }, angle: 0 }); if (!r.ok) throw new Error(r.raison);
    e = r.etat; return e.meubles.at(-1)!.id;
  }) as [string, string];
  e = S.avancer(batiTout(e), 0.02);
  const maison = M.maisonDe(e, d.maison) as M.PlanMurs;
  const { coins, murs, salles, pieces, ouvertures } = maison;
  e = { ...avecSim(e, { pieces: 600 }), maisons: e.maisons.map((m) => (m.id === maison.id ? { ...m, etages: [{ n: 1 as const, coins, murs, salles, pieces, ouvertures }] } : m)), meubles: e.meubles.map((m) => (m.id === ids[1] ? { ...m, auNiveau: 1 } : m)) };
  const { par, surSoi } = lireOr(e);
  expect([par.get(ids[0]), par.get(ids[1]), surSoi]).toEqual([500, 100, 0]);
  expect(S.lireCoffre(e, ids[1])!.pieces).toBe(100);
  // Ce que l'on ne doit jamais faire, et pourquoi : la vue du haut croit que tout l'or est dans son coffre.
  const haut = M.vueDuNiveau(e, 1);
  expect(haut.meubles.map((m) => m.id)).toEqual([ids[1]]);
  expect(lireOr(haut).par.get(ids[1])).toBe(600);
  // Une vue qui dit d'où elle vient (`venantDe`, comme le moteur des étages) se lit juste.
  const dite = venantDe({ ...haut }, e);
  expect([lireOr(dite).par.get(ids[1]), reservesVues(dite).has(ids[0])]).toEqual([100, true]);
  // Ouvrir depuis la vue du haut : seul le couvercle bouge, et rendu à la partie, rien d'autre n'a changé.
  const o = S.ouvrirCoffre(haut, ids[1]); if (!o.ok) throw new Error(o.raison);
  expect(o.etat.simulation).toBe(haut.simulation);
  const rendu = M.rendreNiveau(e, 1, o.etat); if (!rendu.ok) throw new Error(rendu.raison);
  expect(S.lireCoffre(rendu.etat, ids[1])).toMatchObject({ ouvert: true, pieces: 100 });
  expect([rendu.etat.simulation, rendu.etat.meubles.find((m) => m.id === ids[0])]).toEqual([e.simulation, e.meubles.find((m) => m.id === ids[0])]);
});
