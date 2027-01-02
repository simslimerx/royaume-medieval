import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { RAISONS_BALCON, rendreOutils } from '../../src/modele/balcon-pose';
import { BALCON_OCCUPE } from '../../src/modele/balcon-suivi';
import * as C from '../../src/modele/chantier-etages';
import { balconDe, longueurBalustrade } from '../../src/modele/balustrade';
import type { ResultatDetaille } from '../../src/modele/resultat';
import { avecPieces, geler, ok, p, tracerPiece } from './outils';

const fait = (r: ResultatDetaille): EtatJeu => geler(ok(r).etat);
const non = (r: ResultatDetaille): string => { if (r.ok) throw new Error('Aurait dû être refusé'); return r.raison; };
const plan = (e: EtatJeu): M.PlanMaison => e.maisons[0]!;
/** 8 × 6 m (de 3, 3 à 11, 9), de pierre, avec son étage. */
const maison = (n = 1): EtatJeu => {
  let e = geler(avecPieces([3, 3, 11, 9]));
  e = fait(M.changerMateriauMur(e, plan(e).id, 'pierre'));
  for (let k = 1; k <= n; k++) e = fait(C.ajouterNiveau(e, plan(e).id, k as M.Niveau));
  return e;
};
const peindre = (e: EtatJeu, x0: number, y0: number, x1: number, y1: number, n: M.Niveau = 1, sol = 'bois'): ResultatDetaille => {
  const l = Math.round((x1 - x0) * 2);
  return rendreOutils(e, n, ok(M.peindreSol(C.vueOutils(e, n), Array.from({ length: l * Math.round((y1 - y0) * 2) }, (_, i) => ({ x: Math.round(x0 * 2) + (i % l), y: Math.round(y0 * 2) + Math.floor(i / l) })), sol)).etat);
};
const poteaux = (e: EtatJeu, n = 0): number => M.segmentsMur(M.planDuNiveau(plan(e), n)!).filter((s) => s.genre === 'poteaux').reduce((t, s) => t + Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y), 0);
const surface = (e: EtatJeu, n = 1): number => C.balconsDe(plan(e), n).reduce((t, b) => t + b.cases.length / 4, 0);
const cases = (x0: number, y0: number, x1: number, y1: number) => { const l = Math.round((x1 - x0) * 2); return Array.from({ length: l * Math.round((y1 - y0) * 2) }, (_, i) => ({ x: Math.round(x0 * 2) + (i % l), y: Math.round(y0 * 2) + Math.floor(i / l) })); };
/** La balustrade court le long des poteaux, un à chaque angle et au plus tous les trois mètres. */
const tour = (e: EtatJeu): void => {
  const b = balconDe(plan(e), 1);
  expect(b?.bords.reduce((t, [x, y]) => t + Math.hypot(x.x - y.x, x.y - y.y), 0) ?? 0).toBeCloseTo(poteaux(e), 1);
  for (const q of b?.pans ?? []) expect(Math.hypot(q.a.x - q.b.x, q.a.y - q.b.y)).toBeLessThanOrEqual(3.07);
  for (const [x, y] of b?.bords ?? []) for (const q of [x, y]) expect(b!.poteaux.some((z) => Math.hypot(z.x - q.x, z.y - q.y) < 0.05)).toBe(true);
};
const rendu = (e: EtatJeu): void => { const r = M.deserialiser(M.serialiser(e)); expect(r.ok && [r.etat.maisons, r.reparations]).toEqual([e.maisons, []]); };

describe('le sol d’un balcon plante ses poteaux', () => {
  it('contre la maison : un rectangle, ses poteaux dessous, en un seul geste', () => {
    const e = fait(peindre(maison(), 5, 9, 9, 11));
    expect([surface(e), poteaux(e)]).toEqual([8, 8]);
    expect(M.tientDessus(plan(e), 1)).toBe(true);
    expect(e.maisons).toHaveLength(1);
    rendu(e);
    const ids = M.tousLesIds(e);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('la forme peinte se garde, à la case : en L, en escalier, autour d’un coin, avec un creux', () => {
    const plusieurs = (...l: [number, number, number, number][]): EtatJeu => { let v = C.vueOutils(maison(), 1); for (const [a, b, c, d] of l) v = ok(M.peindreSol(v, cases(a, b, c, d), 'bois')).etat; return fait(rendreOutils(maison(), 1, v)); };
    const L = plusieurs([5, 9, 7, 13], [7, 11, 10, 13]);
    expect([surface(L), poteaux(L), L.maisons.length]).toEqual([14, 16, 1]);
    const marches = plusieurs([5, 9, 10, 10], [5, 10, 8, 11], [5, 11, 6.5, 12]);
    expect(surface(marches)).toBe(9.5);
    // Autour de l'angle sud-est : il longe deux murs, et rien ne se plante dans la maison.
    const angle = plusieurs([8, 9, 13, 11], [11, 6, 13, 9]);
    expect([surface(angle), poteaux(angle)]).toEqual([16, 14]);
    const creux = plusieurs([4, 9, 6, 12], [6, 11, 9, 12], [9, 9, 11, 12]);
    expect(surface(creux)).toBe(15);
    for (const e of [L, marches, angle, creux]) { expect([M.tientDessus(plan(e), 1), e.maisons.length]).toEqual([true, 1]); rendu(e); tour(e); }
  });
  it('trop petit : une dent d’une case, un bras de moins d’un mètre s’en vont ; un trait parti tout près du mur va jusqu’à lui', () => {
    const v = ok(M.peindreSol(C.vueOutils(maison(), 1), [...cases(5, 9, 9, 11), ...cases(6, 11, 6.5, 11.5), ...cases(8, 11, 8.5, 14)], 'bois')).etat;
    expect(surface(fait(rendreOutils(maison(), 1, v)))).toBe(8);
    expect(surface(fait(peindre(maison(), 5, 9.5, 9, 11)))).toBe(8);
    expect(non(peindre(maison(), 5, 9, 5.5, 9.5))).toBe(RAISONS_BALCON.petit);
  });
  it('on ajoute un bout à un balcon, on en gomme un : poteaux et balustrade se refont ; tout gommé, il n’en reste rien', () => {
    const e = fait(peindre(maison(), 5, 9, 9, 11));
    const plus = fait(peindre(e, 7, 11, 9, 13, 1, 'pierre'));
    expect([surface(plus), poteaux(plus)]).toEqual([12, 12]);
    expect([...C.balconsDe(plan(plus), 1)[0]!.sols]).toEqual([['bois', 8], ['pierre', 4]]);
    const gomme = (x: EtatJeu, ...r: [number, number, number, number]): EtatJeu => fait(rendreOutils(x, 1, ok(M.gommerSol(C.vueOutils(x, 1), cases(...r))).etat));
    const moins = gomme(plus, 5, 9, 7, 11);
    expect([surface(moins), poteaux(moins)]).toEqual([8, 10]);
    const rien = gomme(e, 5, 9, 9, 11);
    expect([surface(rien), poteaux(rien), plan(rien).pieces.length, plan(rien).souvenirs, M.etageDe(plan(rien), 1)!.dalles]).toEqual([0, 0, 1, undefined, undefined]);
    for (const x of [plus, moins, rien]) { rendu(x); tour(x); }
  });
  it('une maison de travers, ou à des mesures qui ne tombent pas juste : les poteaux vont jusqu’au mur', () => {
    let e = fait(M.deplacerPan(maison(0), plan(maison(0)).id, plan(maison(0)).murs!.find((m) => { const c = plan(maison(0)).coins!; const [a, b] = [m.a, m.b].map((i) => c.find((x) => x.id === i)!); return a!.y === b!.y && a!.y > 3; })!.id, 0.2) as ResultatDetaille);
    e = fait(C.ajouterNiveau(e, plan(e).id, 1));
    for (const x of [fait(peindre(e, 5, 8, 9, 11)), ...[0.3, 1].map((a) => { const r = ok(M.tournerMaison(maison(0), plan(maison(0)).id, a)).etat; const y = fait(C.ajouterNiveau(r, plan(r).id, 1)); const c = M.versMonde(plan(y), { x: 4, y: 6.9 }); return fait(rendreOutils(y, 1, ok(M.peindreSol(C.vueOutils(y, 1), M.casesPinceauSol(C.vueOutils(y, 1), [c, M.versMonde(plan(y), { x: 6.5, y: 6.9 })], 2), 'bois')).etat)); })]) {
      expect(surface(x)).toBeGreaterThan(3);
      expect(x.maisons).toHaveLength(1);
      rendu(x);
      tour(x);
    }
  });
  it('loin de la maison, sur son toit, ou avant d’avoir fermé l’étage : une phrase, la vraie raison', () => {
    expect(non(peindre(maison(), 5, 12, 9, 14))).toBe(C.RAISONS_ETAGE.poteaux);
    let e = geler(avecPieces([3, 3, 11, 9]));
    e = fait(C.poserLiaison(e, 0, { forme: 'echelle', richesse: 3, point: p(5, 6), mene: 'etage' }));
    expect(non(peindre(e, 5, 9, 9, 11))).toBe(C.RAISONS_ETAGE.ferme);
  });
  it('un étage commencé : ce qui dépasse tombe, quelle que soit la longueur, même à côté d’une maison dont l’étage est fini', () => {
    let e = maison();
    e = geler(ok(tracerPiece(e, p(14, 3), p(19, 9))).etat);
    const b = e.maisons.find((h) => h.id !== plan(maison()).id)!;
    e = fait(C.poserLiaison(e, 0, { forme: 'echelle', richesse: 1, point: p(16, 6), mene: 'etage' }));
    const la = (x: EtatJeu): M.PlanMaison => x.maisons.find((h) => h.id === b.id)!;
    const autre = e.maisons.find((h) => h.id !== b.id)!;
    for (const bout of [13.5, 12.5, 11]) {
      const x = fait(peindre(e, bout, 4, 18, 8));
      expect([C.balconsDe(la(x), 1).length, la(x).murs, x.maisons.find((h) => h.id === autre.id)]).toEqual([0, la(e).murs, autre]);
      expect(M.etageDe(la(x), 1)!.dalles).toEqual(M.etageDe(la(fait(peindre(e, 14, 4, 18, 8))), 1)!.dalles);
    }
    expect(non(peindre(e, 15, 9.5, 18, 12))).toBe(C.RAISONS_ETAGE.ferme);
  });
  it('entre deux maisons à étage : le balcon est à celle contre laquelle on l’a peint, sans combler l’écart', () => {
    for (const [ecart, profond] of [[2, 1], [2, 1.5], [3, 2], [1.5, 1]] as const) {
      let e = geler(ok(tracerPiece(maison(), p(3, 9 + ecart), p(11, 14 + ecart))).etat);
      const moi = plan(maison()).id;
      const face = e.maisons.find((h) => h.id !== moi)!.id;
      e = fait(C.ajouterNiveau(e, face, 1));
      const aire = (x: EtatJeu, id: string): number => C.balconsDe(x.maisons.find((h) => h.id === id)!, 1).reduce((t, b) => t + b.cases.length / 4, 0);
      const mien = fait(peindre(e, 4, 9, 9, 9 + profond));
      expect([aire(mien, moi), aire(mien, face)]).toEqual([5 * profond, 0]);
      const sien = fait(peindre(e, 4, 9 + ecart - profond, 9, 9 + ecart));
      expect([aire(sien, moi), aire(sien, face)]).toEqual([0, 5 * profond]);
      rendu(mien);
    }
  });
  it('un balcon ne mord pas sur la galerie de la maison voisine : ce qui y entrerait tombe', () => {
    let e = geler(ok(tracerPiece(maison(), p(13, 3), p(18, 9))).etat);
    for (const [a, b] of [[p(13, 9), p(13, 12)], [p(13, 12), p(18, 12)], [p(18, 12), p(18, 9)]] as const) e = geler(ok(M.poserMur(e, a, b, { genre: 'poteaux' }) as ResultatDetaille).etat);
    const x = fait(peindre(e, 9, 9, 15, 11));
    expect(C.balconsDe(x.maisons.find((h) => M.etageDe(h, 1))!, 1).length).toBe(1);
    expect(x.maisons).toHaveLength(2);
    rendu(x);
  });
  it('un arbre à la place des poteaux : on le dit, et rien n’est posé', () => {
    const e = fait(M.poserExterieur(maison(), { type: 'pommier', point: p(7, 10) }));
    const r = non(peindre(e, 5, 9, 9, 11));
    expect(r).toMatch(/arbre|pommier/i);
    expect(r).not.toContain('poteaux');
  });
  it('au deuxième étage, il faut un balcon ou des poteaux juste dessous', () => {
    const e = maison(2);
    expect(non(peindre(e, 5, 9, 9, 11, 2))).toBe(RAISONS_BALCON.sous);
    const un = fait(peindre(e, 5, 9, 9, 11));
    const deux = fait(peindre(un, 5, 9, 9, 11, 2));
    expect([surface(deux, 1), surface(deux, 2), poteaux(deux, 1)]).toEqual([8, 8, 8]);
    rendu(deux);
  });
});

describe('les poteaux se tirent, et le balcon suit', () => {
  const rangee = (e: EtatJeu): string => { const m = plan(e); return M.segmentsMur(m).filter((s) => s.genre === 'poteaux').map((s) => ({ s, y: M.versMonde(m, { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }).y })).sort((a, b) => b.y - a.y)[0]!.s.murId!; };
  const tirer = (e: EtatJeu, d: number): ResultatDetaille => { const r = M.deplacerPan(e, plan(e).id, rangee(e), d); const q = M.deplacerPan(e, plan(e).id, rangee(e), -d); const bas = (x: ResultatDetaille): number => (x.ok ? surface(x.etat) : NaN); return d > 0 === bas(r) > bas(q) ? r : q; };
  it('la rangée du bout, d’un mètre : le plancher et la balustrade suivent ; et l’on peut le raccourcir', () => {
    const e = fait(peindre(maison(), 5, 9, 9, 11));
    const grand = fait(tirer(e, 1));
    expect([surface(grand), longueurBalustrade(plan(grand), 1)]).toEqual([12, longueurBalustrade(plan(e), 1) + 2]);
    const petit = fait(tirer(e, -1));
    expect([surface(petit), M.tientDessus(plan(petit), 1)]).toEqual([4, true]);
    rendu(grand);
    rendu(petit);
  });
  it('un banc sur le bout que l’on ôterait arrête le geste', () => {
    let e = fait(peindre(maison(), 5, 9, 9, 12));
    e = fait(rendreOutils(e, 1, ok(M.poserExterieur(C.vueOutils(e, 1), { type: 'banc_jardin', point: p(7, 11.4) })).etat));
    const m = plan(e);
    const essais = [1.5, -1.5].map((d) => M.deplacerPan(e, m.id, rangee(e), d, { bloquer: false }));
    expect(essais.filter((r) => !r.ok).map((r) => !r.ok && r.raison)).toContain(BALCON_OCCUPE);
    // Le même geste, au doigt : il s'arrête avant le banc.
    for (const d of [1.5, -1.5]) { const r = M.deplacerPan(e, m.id, rangee(e), d); if (r.ok) expect(M.etageDe(plan(r.etat), 1)!.dehors).toHaveLength(1); }
  });
  it('un angle tiré donne un biais : plancher, poteaux et balustrade le suivent ; le balcon garde ce biais quand on lui ajoute un bout', () => {
    const e = fait(peindre(maison(), 5, 9, 9, 11));
    const m = plan(e);
    const c = m.coins!.find((x) => { const q = M.versMonde(m, x); return Math.abs(q.x - 9) < 0.01 && Math.abs(q.y - 11) < 0.01; })!;
    const b = fait(M.deplacerCoin(e, m.id, c.id, p(10.5, 12.5)) as ResultatDetaille);
    const aire = (x: EtatJeu): number => C.balconsDe(plan(x), 1).reduce((t, q) => t + q.surface, 0);
    expect(aire(b)).toBeCloseTo(12.5, 1);
    expect(longueurBalustrade(plan(b), 1)).toBeCloseTo(poteaux(b), 1);
    tour(b);
    rendu(b);
    const plus = fait(peindre(b, 3, 9, 5, 11));
    expect(M.segmentsMur(plan(plus)).some((s) => s.genre === 'poteaux' && Math.abs(s.a.x - s.b.x) > 0.3 && Math.abs(s.a.y - s.b.y) > 0.3)).toBe(true);
    tour(plus);
  });
});
