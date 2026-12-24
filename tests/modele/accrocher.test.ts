import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { geler, ok, p, refus } from './outils';

const mur = (e: EtatJeu, pts: readonly [number, number][]): EtatJeu => pts.slice(1).reduce((s, q, i) => { const r = M.poserMur(s, p(...pts[i]!), p(...q)); if (!r.ok) throw new Error(r.raison); return r.etat; }, e);
const maison = geler(mur(M.etatInitial(), [[4, 4], [12, 4], [12, 9], [4, 9], [4, 4]]));
const torche = (e: EtatJeu, x: number, y: number) => M.poserMeuble(e, { type: 'torche', modele: 1, point: p(x, y) });
const porte = (e: EtatJeu, x: number, y: number, libre = false) => { const r = M.poserOuvertureAuPoint(e, 'porte', p(x, y), 1, undefined, undefined, libre); if (!r.ok) throw new Error(r.raison); return r; };

describe('ce qui s’accroche à un mur', () => {
  it.each([false, true])('pas sur une porte ni dans un passage (passage : %s), mais juste à côté', (libre) => {
    const e = geler(porte(maison, 8, 4, libre).etat);
    expect(refus(torche(e, 8, 4.3)).raison).toMatch(/porte.*\.$/);
    ok(torche(e, 9.6, 4.3));
    expect(refus(M.poserExterieur(e, { type: 'lanterne_murale', point: p(8, 3.8) })).raison).toMatch(/porte/);
    ok(M.poserExterieur(e, { type: 'enseigne', point: p(8, 3.8) }));
  });
  it('pas deux au même endroit, ni en glissant ; dos à dos, si', () => {
    const e = ok(torche(ok(torche(maison, 8, 4.3)).etat, 10, 4.3)).etat;
    expect(refus(torche(e, 8, 4.3)).raison).toBe('Un autre objet est déjà à cette place.');
    expect(ok(M.deplacerMeuble(e, e.meubles[1]!.id, p(8, 4.3)))).toMatchObject({ etat: e, bloque: true });
    ok(M.deplacerMeuble(e, e.meubles[1]!.id, p(10.05, 4.3)));
    const f = ok(M.poserExterieur(e, { type: 'lanterne_murale', point: p(8, 3.8) })).etat;
    expect(refus(M.poserExterieur(f, { type: 'lanterne_murale', point: p(8, 3.8) })).raison).toBe('Un autre objet est déjà à cette place.');
    expect(M.objetsDecroches(f).size).toBe(0);
  });
  it('une torche sur pied non plus', () => {
    const pied = (e: EtatJeu, x: number) => M.poserMeuble(e, { type: 'torche', modele: 0, point: p(x, 4.25) });
    const e = porte(maison, 8, 4).etat;
    expect(refus(pied(e, 8)).raison).toMatch(/porte/);
    expect(refus(pied(ok(pied(e, 10)).etat, 10)).raison).toBe('Un autre objet est déjà à cette place.');
  });
  it('une porte percée sur une torche sur pied la range à côté, ou se refuse', () => {
    const pied = ok(M.poserMeuble(maison, { type: 'torche', modele: 0, point: p(8, 4.25) })).etat;
    const r = porte(pied, 8, 4);
    expect(r.avis).toBe('Une torche gênait, elle est rangée juste à côté.');
    const q = M.poseMonde(r.etat, r.etat.meubles[0]!);
    expect([Math.abs(q.x - 8) > 0.5, Math.abs(q.x - 8) < 1, Math.abs(q.y - M.poseMonde(pied, pied.meubles[0]!).y) < 1e-6, r.etat.meubles[0]!.maisonId]).toEqual([true, true, true, maison.maisons[0]!.id]);
    expect(M.deserialiser(M.serialiser(r.etat))).toEqual({ ok: true, etat: r.etat, reparations: [] });
    // Cabane d'un mètre et demi : nulle part où la mettre.
    const petite = mur(M.etatInitial(), [[4, 4], [5.6, 4], [5.6, 6], [4, 6], [4, 4]]);
    const e = ok(M.poserMeuble(petite, { type: 'torche', modele: 0, point: p(4.8, 4.25) })).etat;
    expect(refus(M.poserOuverture(e, { type: 'porte', maisonId: e.maisons[0]!.id, murId: e.maisons[0]!.murs!.find((x) => [x.a, x.b].every((c) => Math.abs(M.versMonde(e.maisons[0]!, e.maisons[0]!.coins!.find((k) => k.id === c)!).y - 4) < 1e-6))!.id, ou: 0.5 })).raison).toMatch(/Une torche gêne ici/);
    const glisse = porte(pied, 10.5, 4).etat;
    const m = glisse.maisons[0]!;
    expect(ok(M.glisserOuverture(glisse, m.id, m.ouvertures[0]!.id, p(8, 4))).avis).toMatch(/rangée/);
  });
  it('une porte percée derrière une torche la décroche, et le dit', () => {
    const e = ok(torche(maison, 8, 4.3)).etat;
    const r = porte(e, 8, 4);
    expect(r.avis).toBe('Une torche n’a plus de mur : elle est posée par terre.');
    expect([...M.objetsDecroches(r.etat)]).toEqual([e.meubles[0]!.id]);
    expect(M.deserialiser(M.serialiser(r.etat))).toEqual({ ok: true, etat: r.etat, reparations: [] });
  });
  it('les plans fournis n’ont rien de décroché', () => {
    for (const plan of M.PLANS) {
      const r = M.poserPlan({ ...M.etatInitial(), terrain: { largeur: 80, hauteur: 80, graine: 1 } }, plan, p(40, 40));
      expect(r.ok && M.objetsDecroches(r.etat).size, plan.nom).toBe(0);
    }
  });
});

it('couper un mur là où on le touche ; sur la porte, juste à côté', () => {
  const e = porte(maison, 8, 4).etat;
  const m = e.maisons[0]!;
  const haut = m.murs!.find((x) => [x.a, x.b].every((c) => Math.abs(M.versMonde(m, m.coins!.find((k) => k.id === c)!).y - 4) < 1e-6))!;
  const ou = (x: number): number => { const r = M.couperMur(e, m.id, haut.id, p(x, 4.2)); if (!r.ok) throw new Error(r.raison); return r.arrivee!.point.x; };
  expect(ou(5.7)).toBeCloseTo(5.7);
  expect(Math.abs(ou(8.1) - 8)).toBeLessThan(1);
  expect(Math.abs(ou(8.1) - 8)).toBeGreaterThan(0.5);
  expect(ou(4.01)).toBeGreaterThan(4.3);
  expect(refus(M.couperMur(e, m.id, haut.id, 0.5)).raison).toBe(M.RAISONS_MUR.ouverture);
});
