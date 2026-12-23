import { describe, expect, it } from 'vitest';
import {
  centreMaison, changerOuverture, changerToit, creerPiece, deplacerArete, deplacerMaison, deplacerOuverture, dupliquerMaison, murSous, poserMeuble, poserOuverture, poserOuvertureAuPoint, poseMonde,
  supprimerMaison, supprimerOuverture, tournerMaison, etatInitial,
} from '../../src/modele';
import { placerOuvertures } from '../../src/modele/plan';
import { avecPieces, cloisons, geler, maison, monde, ok, p, refus, verifierInvariants } from './outils';

describe('maison entière', () => {
  it('se déplace avec ses meubles, sans rien recopier d’autre', () => {
    const e0 = geler(ok(poserMeuble(avecPieces([2, 2, 6, 6], [12, 12, 16, 16]), { type: 'coffre', point: p(4, 4) })).etat);
    const e = ok(deplacerMaison(e0, 'maison-1', p(1, 2))).etat;
    expect(maison(e)).toMatchObject({ x: 3, y: 4 });
    expect(maison(e).pieces).toBe(maison(e0).pieces);
    expect(e.meubles).toBe(e0.meubles);
    expect(e.maisons[1]).toBe(e0.maisons[1]);
    expect(poseMonde(e, e.meubles[0]!)).toMatchObject({ x: 5, y: 6 });
  });
  it('s’arrête au bord du terrain et contre les autres maisons', () => {
    const e0 = avecPieces([2, 2, 6, 6], [10, 2, 14, 6]);
    const bord = ok(deplacerMaison(e0, 'maison-1', p(-9, 1)));
    expect(bord.bloque).toBe(true);
    expect(maison(bord.etat).x).toBeCloseTo(0, 2);
    expect(maison(bord.etat).y).toBeCloseTo(3, 2);
    expect(refus(deplacerMaison(e0, 'maison-1', p(6, 0), { bloquer: false })).raison).toContain('voisine');
  });
  it('peut sauter par-dessus une autre maison', () => {
    const e = ok(deplacerMaison(avecPieces([1, 2, 5, 6], [7, 2, 11, 6]), 'maison-1', p(12, 0)));
    expect(e.bloque).toBeUndefined();
  });
  it('mur contre mur, deux maisons n’en font plus qu’une', () => {
    let e = avecPieces([2, 2, 6, 6], [10, 2, 14, 6]);
    e = ok(poserMeuble(e, { type: 'coffre', point: p(4, 4) })).etat;
    const r = ok(deplacerMaison(e, 'maison-1', p(4, 0)));
    expect(r.etat.maisons).toHaveLength(1);
    expect(r.cible).toEqual({ genre: 'maison', maisonId: maison(r.etat).id });
    expect(cloisons(maison(r.etat))).toBeCloseTo(4);
    expect(poseMonde(r.etat, r.etat.meubles[0]!)).toMatchObject({ x: 8, y: 4 });
    verifierInvariants(r.etat);
  });
  it('tourne autour de son centre, meubles compris', () => {
    const e0 = ok(poserMeuble(avecPieces([6, 6, 12, 10]), { type: 'coffre', point: p(7, 8), angle: 0.2 })).etat;
    const e = ok(tournerMaison(e0, 'maison-1', Math.PI / 2)).etat;
    expect(centreMaison(maison(e))).toMatchObject({ x: expect.closeTo(9), y: expect.closeTo(8) });
    expect(e.meubles).toBe(e0.meubles);
    expect(poseMonde(e, e.meubles[0]!)).toMatchObject({ x: expect.closeTo(9), y: expect.closeTo(6), angle: expect.closeTo(0.2 + Math.PI / 2) });
  });
  it('cent petits tours ramènent au même endroit', () => {
    let e = avecPieces([6, 6, 12, 10]);
    const depart = monde(e);
    for (let i = 0; i < 100; i++) e = ok(tournerMaison(e, 'maison-1', (2 * Math.PI) / 100)).etat;
    monde(e).forEach((v, i) => expect(Math.hypot(v.x - depart[i]!.x, v.y - depart[i]!.y)).toBeLessThan(1e-9));
  });
  it('se bloque en tournant près du bord', () => {
    const r = ok(tournerMaison(avecPieces([4, 0.2, 14, 3.2]), 'maison-1', Math.PI / 2));
    expect(r.bloque).toBe(true);
    verifierInvariants(r.etat);
  });
  it('change de toit, se supprime, se duplique', () => {
    let e = ok(poserMeuble(avecPieces([2, 2, 6, 6], [6, 2, 8, 5]), { type: 'coffre', point: p(4, 4) })).etat;
    e = ok(poserOuverture(e, { type: 'porte', maisonId: 'maison-1', pieceId: 'piece-2', cote: 2, ou: 0.5 })).etat;
    refus(changerToit(e, 'maison-1', 'or'));
    e = ok(changerToit(e, 'maison-1', 'tuiles')).etat;
    const r = ok(dupliquerMaison(e, 'maison-1', p(0, 8)));
    expect(r.etat.maisons).toHaveLength(2);
    expect(r.etat.maisons[1]).toMatchObject({ toit: 'tuiles', ouvertures: [{ type: 'porte' }] });
    expect(r.etat.meubles).toHaveLength(2);
    verifierInvariants(r.etat);
    expect(ok(dupliquerMaison(e, 'maison-1')).etat.maisons).toHaveLength(2);
    const vide = ok(supprimerMaison(e, 'maison-1')).etat;
    expect([vide.maisons.length, vide.meubles.length]).toEqual([0, 0]);
    refus(supprimerMaison(vide, 'maison-1'));
  });
});

describe('portes et fenêtres', () => {
  const base = () => avecPieces([2, 2, 7, 6]);
  const poser = (e = base(), cote = 0, ou: number | { x: number; y: number } = 0.5, type: 'porte' | 'fenetre' = 'porte') => poserOuverture(e, { type, maisonId: 'maison-1', pieceId: 'piece-2', cote, ou });

  it('se pose à l’endroit touché', () => {
    const e = ok(poser(base(), 0, p(3.5, 2.2))).etat;
    expect(placerOuvertures(maison(e))[0]!.centre.x + maison(e).x).toBeCloseTo(3.5);
    expect(ok(poserOuvertureAuPoint(base(), 'fenetre', p(6.8, 4), 0.5)).etat.maisons[0]!.ouvertures[0]).toMatchObject({ type: 'fenetre', cote: 1, position: expect.closeTo(0.5) });
    refus(poserOuvertureAuPoint(base(), 'fenetre', p(4.5, 4), 0.5));
  });
  it('s’écarte des angles et des autres ouvertures', () => {
    let e = ok(poser(base(), 0, 0)).etat;
    e = ok(poser(e, 0, 0)).etat;
    const [a, b] = placerOuvertures(maison(e));
    expect(a!.s - a!.largeur / 2).toBeGreaterThanOrEqual(0.319);
    expect(b!.s - b!.largeur / 2).toBeGreaterThanOrEqual(a!.s + a!.largeur / 2 + 0.149);
  });
  it('dit quand il n’y a plus de place', () => {
    let e = base();
    let n = 0;
    for (; n < 20; n++) {
      const r = poser(e, 1);
      if (!r.ok) { expect(r.raison).toBe('Il n’y a pas assez de place sur ce mur pour une porte.'); expect(r.zone).toHaveLength(2); break; }
      e = r.etat;
    }
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThan(6);
    verifierInvariants(e);
  });
  it('se déplace le long du mur, vers un autre mur, vers une autre maison', () => {
    let e = avecPieces([2, 2, 7, 6], [12, 2, 16, 6]);
    e = ok(poser(e)).etat;
    const id = maison(e).ouvertures[0]!.id;
    e = ok(deplacerOuverture(e, 'maison-1', id, p(3, 1.5))).etat;
    expect(maison(e).ouvertures[0]).toMatchObject({ id, cote: 0, position: expect.closeTo(0.2) });
    e = ok(deplacerOuverture(e, 'maison-1', id, p(7.2, 4))).etat;
    expect(maison(e).ouvertures[0]).toMatchObject({ cote: 1 });
    const r = ok(deplacerOuverture(e, 'maison-1', id, p(12, 4)));
    expect(r.cible).toMatchObject({ maisonId: r.etat.maisons[1]!.id });
    expect([maison(r.etat).ouvertures.length, r.etat.maisons[1]!.ouvertures.length]).toEqual([0, 1]);
    expect(ok(deplacerOuverture(e, 'maison-1', id, p(18, 18), 1))).toMatchObject({ bloque: true, etat: e });
  });
  it('change de largeur dans les limites, se supprime', () => {
    let e = ok(poser()).etat;
    const id = maison(e).ouvertures[0]!.id;
    e = ok(changerOuverture(e, 'maison-1', id, { largeur: 1.6 })).etat;
    expect(maison(e).ouvertures[0]!.largeur).toBe(1.6);
    expect(ok(changerOuverture(e, 'maison-1', id, { largeur: 99 })).etat.maisons[0]!.ouvertures[0]!.largeur).toBe(2.4);
    expect(maison(ok(supprimerOuverture(e, 'maison-1', id)).etat).ouvertures).toHaveLength(0);
    refus(supprimerOuverture(e, 'maison-1', 'x'));
  });
  it('suit son mur quand la pièce change', () => {
    const e0 = ok(poser(base(), 1, 0.25)).etat;
    const e = ok(deplacerArete(e0, 'maison-1', 'piece-2', 1, 2)).etat;
    expect(maison(e).ouvertures).toEqual(maison(e0).ouvertures);
    expect(placerOuvertures(maison(e))).toHaveLength(1);
  });
  it('disparaît, et on le dit, quand son mur devient trop court', () => {
    const e0 = ok(poser(base(), 0, 0.5)).etat;
    const r = ok(deplacerArete(e0, 'maison-1', 'piece-2', 1, -4));
    expect(maison(r.etat).ouvertures).toHaveLength(0);
    expect(r.ouverturesRetirees).toHaveLength(1);
    expect(r.avis).toContain('porte');
  });
  it('reste sur une cloison quand une pièce vient s’accoler', () => {
    const e0 = ok(poser(base(), 1, 0.5)).etat;
    const e = ok(creerPiece(e0, p(7, 2), p(10, 6))).etat;
    expect(placerOuvertures(maison(e))[0]!.segment.type).toBe('cloison');
  });
  it('murSous trouve le mur le plus proche', () => {
    expect(murSous(base(), p(4, 2.3), 0.5)).toMatchObject({ cote: 0, distance: expect.closeTo(0.3) });
    expect(murSous(etatInitial(), p(4, 2.3), 5)).toBeNull();
  });
});
