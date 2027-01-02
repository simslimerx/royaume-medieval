import { expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { Personne, Simulation } from '../../src/simulation/contrat';
import { lenteur, portage } from '../../src/simulation/attelage';
import { habileteCuisine } from '../../src/simulation/cuisine';
import { nouvellePersonne } from '../../src/simulation/gens';
import { ouvrir, situer } from '../../src/simulation/monde';
import { conserver } from '../../src/simulation/rangement';
import { brancher, depart, ok, pret, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Les aides que d'autres fichiers appliquent : attelage, saloir, fête, cuisine du joueur, charrette du charron. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 60_000 });
const avecSim = (e: EtatJeu, s: Partial<Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...s } });
const avec = (e: EtatJeu, x: IdMetier): EtatJeu => {
  const [j, { pas }] = [e.simulation!.personnes[0]!, e.simulation!];
  const q: Personne = { ...nouvellePersonne({ id: 'aubin', nom: 'Aubin', statut: 'solde', vocation: x, metiers: { paysan: 1, [x]: 1 }, x: j.x + 1, y: j.y }), contrat: { salaire: 0, payeJusqua: pas, depuis: pas, abrite: pas } };
  return ok(S.activerMetiers(avecSim(e, { personnes: [...e.simulation!.personnes, q] }))).etat;
};
const attele = (): EtatJeu => {
  const e = ok(S.activerAttelage(ok(S.activerCultures(depart(1))).etat)).etat;
  const a = e.simulation!.attelage!;
  return avecSim(e, { attelage: { ...a, betes: [{ ...a.betes[0]!, espece: 'cheval' }] } });
};
const donner = (e: EtatJeu, contenu: Record<string, number>): EtatJeu => {
  const [s, j] = [e.simulation!, e.simulation!.personnes[0]!];
  const recolte: Record<string, number> = { ...s.bilan.recolte };
  for (const [r, q] of Object.entries(contenu)) recolte[r] = (recolte[r] ?? 0) + q;
  return avecSim(e, { stocks: [...s.stocks, { id: 'don', genre: 'sol', x: j.x + 3, y: j.y, contenu }], bilan: { ...s.bilan, recolte } });
};
it('charretier et maréchal-ferrant', () => {
  const mesure = (x: IdMetier): [number, number] => {
    const m = ouvrir(avec(attele(), x));
    const p: Personne = { ...m.sim.personnes.at(-1)!, mene: { bete: m.sim.attelage!.betes[0]!.id, avec: 'charrette' } };
    return [portage(m, p), lenteur(m.sim, p, 1)];
  };
  const [[c0, l0], [c1], [, l2]] = [mesure('paysan'), mesure('charretier'), mesure('marechal_ferrant')];
  expect([c1 / c0, l2 / l0]).toEqual([expect.closeTo(16 / 15, 9), expect.closeTo(0.9, 9)]);
});
it('saunier', () => {
  const perdu = (x: IdMetier): number => {
    const d = M.carteDe(attele())!.depart;
    const e = pret(ok(M.poserMeuble(attele(), { type: 'saloir', point: { x: d.x + 14, y: d.y + 14 } })).etat);
    const m = ouvrir(avec(e, x));
    situer(m, 1440 * 8);
    m.sim.stocks = m.sim.stocks.map((s) => (s.objetId === e.meubles.at(-1)!.id ? { ...s, contenu: { viande: 10 } } : { ...s, contenu: {} }));
    conserver(m);
    return m.sim.bilan.perdu.viande!;
  };
  expect(perdu('paysan') / perdu('saunier')).toBeCloseTo(1.25, 6);
});
it('ménestrel', () => {
  const entrain = (x: IdMetier): number => {
    const e = ok(S.activerNiveaux(donner(depart(1), { pain: 50 }))).etat;
    const f = avec(avecSim(e, { richesse: { ...e.simulation!.richesse!, fetes: [1] }, personnes: e.simulation!.personnes.map((p) => ({ ...p, moral: 0.2 })) }), x);
    return ok(S.lancerFete(f)).etat.simulation!.personnes[0]!.moral - 0.2;
  };
  expect(entrain('menestrel') / entrain('paysan')).toBeCloseTo(2, 6);
});
it('le joueur qui a pris la leçon cuisine en cuisinier, sans qu’on le mette au fourneau chaque jour', () => {
  const e = avec(attele(), 'paysan');
  const f = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, metiers: { ...p.metiers, cuisinier: 0.8 } } : p)) });
  expect([habileteCuisine(ouvrir(e), S.ID_JOUEUR), habileteCuisine(ouvrir(f), S.ID_JOUEUR)]).toEqual([undefined, 0.8]);
  expect(f.simulation!.cuisine!.cuisiniers).toEqual({});
});
it('charron : une vraie charrette, faite chez soi', () => {
  expect(refus(S.fabriquerEquipement(donner(avec(attele(), 'paysan'), { planches: 16, fer: 4 }), 'charrette'))).toMatch(/charron/);
  expect(refus(S.fabriquerEquipement(avec(attele(), 'charron'), 'charrette'))).toMatch(/seize planches/);
  let e = ok(S.fabriquerEquipement(donner(avec(attele(), 'charron'), { planches: 16, fer: 4, pain: 40 }), 'charrette')).etat;
  const relue = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
  expect(relue.simulation).toEqual(e.simulation);
  for (let h = 0; h < 24 * 10 && e.simulation!.attelage!.ouvrage; h++) e = S.avancer(e, 1);
  expect(e.simulation!.attelage!.charrettes).toHaveLength(2);
  expect(e.simulation!.bilan.utilise).toMatchObject({ planches: 16, fer: 4 });
  verifierComptes(e);
});
it('bourrelier : l’outre se remplit de six gorgées', () => {
  const pleine = (x: IdMetier): number => S.lireSoif(avec(ok(S.activerSoif(attele())).etat, x))!.outrePleine;
  expect([pleine('paysan'), pleine('bourrelier')]).toEqual([4, 6]);
});
