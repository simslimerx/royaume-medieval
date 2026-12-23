import { describe, expect, it } from 'vitest';
import { type Cible, DUREE_JOUR_S, type EtatJeu } from '../../src/jeu/contrat';
import {
  annuler, annulerGeste, avancer, centreCible, contourCible, creerHistorique, creerPiece, debutGeste, etatDeDemonstration, etatInitial, finGeste, mesuresPiece, peutAnnuler, peutRefaire, poignees,
  poserExterieur, poserMeuble, poserOuverture, pousser, quoiSous, refaire, reglerHeure, reglerVitesse, creerTraceObjet,
} from '../../src/modele';
import { avecPieces, ok, p, refus } from './outils';

describe('quoiSous', () => {
  let e = avecPieces([2, 2, 7, 6], [7, 2, 10, 6]);
  e = ok(poserOuverture(e, { type: 'porte', maisonId: 'maison-1', pieceId: 'piece-2', cote: 2, ou: 0.5 })).etat;
  for (const type of ['tapis', 'table_bois', 'bougie']) e = ok(poserMeuble(e, { type, point: p(4, 4) })).etat;
  e = ok(poserExterieur(e, { type: 'buisson', point: p(15, 15) })).etat;
  e = ok(creerTraceObjet(e, { type: 'haie', points: [p(12, 18), p(18, 18)] })).etat;
  const genres = (x: number, y: number, plus = {}): string[] => quoiSous(e, p(x, y), { tolerance: 0.4, ...plus }).map((c) => c.genre);

  it('va du plus précis au plus large', () => {
    expect(genres(4, 4)).toEqual(['meuble', 'meuble', 'meuble', 'piece', 'maison']);
    const types = quoiSous(e, p(4, 4), { tolerance: 0.4, genres: ['meuble'] }).map((c) => e.meubles.find((m) => c.genre === 'meuble' && m.id === c.meubleId)!.type);
    expect(types).toEqual(['bougie', 'table_bois', 'tapis']);
    expect(genres(2.15, 2.15).slice(0, 2)).toEqual(['sommet', 'mur']);
    expect(genres(3.2, 2.1)).toEqual(['mur', 'piece', 'maison']);
    expect(genres(4.5, 6.05)[0]).toBe('ouverture');
  });
  it('un mur commun : la pièce du côté du doigt d’abord', () => {
    const murs = (x: number): string[] => quoiSous(e, p(x, 4), { tolerance: 0.4, genres: ['mur'] }).map((c) => (c as Extract<Cible, { genre: 'mur' }>).pieceId);
    expect(murs(6.95)[0]).toBe('piece-2');
    expect(murs(7.05)[0]).not.toBe('piece-2');
    expect(murs(7.05)).toHaveLength(2);
  });
  it('sous un toit fermé, on ne touche que la maison', () => {
    expect(genres(4, 4, { toitsOuverts: [] })).toEqual(['maison']);
    expect(genres(4, 4, { toitsOuverts: ['maison-1'] })).toHaveLength(5);
  });
  it('dehors : objets, tracés, ou rien', () => {
    expect(genres(15.2, 15)).toEqual(['exterieur']);
    expect(genres(15, 18.5)).toEqual(['trace']);
    expect(genres(12, 12)).toEqual([]);
  });
  it('attrape un coin de l’extérieur avec un gros doigt', () => {
    expect(genres(1.7, 1.8)[0]).toBe('sommet');
    expect(quoiSous(e, p(1.7, 1.8), { tolerance: 0.1 })).toEqual([]);
  });
  it('contours, centres et poignées de chaque genre', () => {
    const cibles: Cible[] = [
      { genre: 'maison', maisonId: 'maison-1' }, { genre: 'piece', maisonId: 'maison-1', pieceId: 'piece-2' }, { genre: 'sommet', maisonId: 'maison-1', pieceId: 'piece-2', index: 0 },
      { genre: 'mur', maisonId: 'maison-1', pieceId: 'piece-2', cote: 0 }, { genre: 'ouverture', maisonId: 'maison-1', ouvertureId: e.maisons[0]!.ouvertures[0]!.id },
      { genre: 'meuble', meubleId: e.meubles[0]!.id }, { genre: 'exterieur', exterieurId: e.exterieurs[0]!.id }, { genre: 'trace', traceId: e.traces[0]!.id },
    ];
    for (const c of cibles) {
      expect(contourCible(e, c), c.genre).not.toBeNull();
      expect(centreCible(e, c), c.genre).not.toBeNull();
      expect(contourCible(etatInitial(), c)).toBeNull();
      expect(poignees(etatInitial(), c)).toEqual([]);
    }
    const n = (c: Cible): string => poignees(e, c).map((x) => x.genre[0]).join('');
    expect(cibles.map(n)).toEqual(['r', 'ssssaaaa', 'ssssaaaa', 'ssssaaaa', '', 'r', 'r', '']);
    expect(mesuresPiece(e, 'maison-1', 'piece-2')).toMatchObject({ surface: expect.closeTo(20), cotes: [{ longueur: 5 }, { longueur: 4 }, {}, {}] });
  });
});

describe('historique', () => {
  const a = etatInitial();
  const b = ok(creerPiece(a, p(1, 1), p(5, 5))).etat;
  const c = ok(creerPiece(b, p(8, 8), p(12, 12))).etat;
  it('annule et refait', () => {
    let h = pousser(pousser(creerHistorique(a), b), c);
    expect([peutAnnuler(h), peutRefaire(h)]).toEqual([true, false]);
    h = annuler(annuler(h));
    expect(h.present.maisons).toBe(a.maisons);
    expect(peutAnnuler(h)).toBe(false);
    expect(annuler(h)).toBe(h);
    h = refaire(h);
    expect(h.present.maisons).toBe(b.maisons);
    expect(pousser(h, ok(creerPiece(h.present, p(14, 1), p(17, 4))).etat).futur).toHaveLength(0);
  });
  it('ne remonte pas le temps, et l’heure ne fait pas de pas', () => {
    let h = pousser(creerHistorique(a), b);
    h = pousser(h, avancer(h.present, 10));
    expect(h.passe).toHaveLength(1);
    const { horloge } = h.present;
    h = annuler(h);
    expect(h.present.horloge).toBe(horloge);
    expect(refaire(h).present.horloge).toBe(horloge);
  });
  it('un geste ne fait qu’un pas, même si l’heure avance', () => {
    let h = debutGeste(creerHistorique(a));
    for (let i = 0; i < 10; i++) h = pousser(h, avancer(ok(creerPiece(a, p(1, 1), p(4 + i / 10, 5))).etat, i));
    h = finGeste(h);
    expect(h.passe).toHaveLength(1);
    expect(annuler(h).present.maisons).toHaveLength(0);
    const vide = finGeste(debutGeste(h));
    expect(vide.passe).toHaveLength(1);
    expect(annulerGeste(pousser(debutGeste(h), c)).present.maisons).toBe(h.present.maisons);
  });
  it('après une annulation, les identifiants ne resservent pas', () => {
    const h = annuler(pousser(creerHistorique(a), b));
    expect(ok(creerPiece(h.present, p(1, 1), p(5, 5))).etat.maisons[0]!.id).not.toBe(b.maisons[0]!.id);
  });
  it('garde cent pas', () => {
    let h = creerHistorique(a);
    let e: EtatJeu = a;
    for (let i = 0; i < 130; i++) h = pousser(h, (e = ok(poserMeuble(e, { type: 'bougie', point: p(1 + i / 10, 3) })).etat));
    expect(h.passe).toHaveLength(100);
  });
});

describe('horloge', () => {
  it('une journée dure DUREE_JOUR_S secondes, et passe minuit', () => {
    const e = etatInitial();
    expect(avancer(e, DUREE_JOUR_S / 2).horloge.heure).toBeCloseTo(22);
    expect(avancer(e, DUREE_JOUR_S).horloge.heure).toBeCloseTo(10);
    expect(avancer(e, DUREE_JOUR_S * 0.75).horloge.heure).toBeCloseTo(4);
    expect(avancer(e, 1).maisons).toBe(e.maisons);
  });
  it('pause, vitesses, valeurs absurdes', () => {
    const e = etatInitial();
    const pause = ok(reglerVitesse(e, 0)).etat;
    expect(avancer(pause, 10)).toBe(pause);
    const h = [1, 2, 3].map((v) => avancer(ok(reglerVitesse(e, v)).etat, 1).horloge.heure);
    expect(h[0]! < h[1]! && h[1]! < h[2]!).toBe(true);
    refus(reglerVitesse(e, 4));
    refus(reglerHeure(e, NaN));
    expect(ok(reglerHeure(e, -1)).etat.horloge.heure).toBe(23);
    for (const dt of [NaN, -5, Infinity]) expect(avancer(e, dt)).toBe(e);
  });
});

it('la démonstration est complète et valable', () => {
  const e = etatDeDemonstration();
  expect(e.maisons).toHaveLength(1);
  expect(e.meubles.every((m) => m.maisonId === e.maisons[0]!.id)).toBe(true);
  expect(e.exterieurs.length).toBeGreaterThan(3);
  expect(e.traces).toHaveLength(1);
  expect(etatDeDemonstration()).toEqual(e);
});
