import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import {
  JEU_OBJET, PLANS, changerExterieur, deplacerExterieur, deplacerMaison, deserialiser, dupliquerExterieur, dupliquerMaison, empriseObjet, etatInitial,
  poserExterieur, poserPlan, serialiser, tournerExterieur, tournerMaison,
} from '../../src/modele';
import { avecPieces, maison, monde, ok, p, refus, tirerCoin, tirerCote, tracerPiece, verifierInvariants } from './outils';

const PIECE = ['maison-1', 'piece-2'] as const;
const OBJET = 'Un arbre ou un objet se trouve à cet endroit.';
const poser = (e: EtatJeu, type: string, x: number, y: number, angle = 0) => poserExterieur(e, { type, point: p(x, y), angle });
const avec = (e: EtatJeu, type: string, x: number, y: number, angle = 0): EtatJeu => ok(poser(e, type, x, y, angle)).etat;
const dernier = (e: EtatJeu) => e.exterieurs[e.exterieurs.length - 1]!;
/** Serre de 6 × 3,6 m centrée en (13, 5) : elle va de x = 10 à 16, y = 3,2 à 6,8. */
const serre = avec(avecPieces([2, 2, 6, 6]), 'grande_serre', 13, 5);

describe('la serre et le terrain', () => {
  it('rentre entière, quel que soit son angle', () => {
    for (const angle of [0, 0.5, Math.PI / 2]) {
      for (const q of [p(0, 0), p(20, 20), p(30, 10), p(10, -3)]) {
        const e = avec(etatInitial(), 'grande_serre', q.x, q.y, angle);
        for (const v of empriseObjet(dernier(e))!) expect(Math.min(v.x, v.y, 20 - v.x, 20 - v.y)).toBeGreaterThan(-1e-6);
      }
    }
  });
  it('tournée contre le bord : refusée, sans bouger', () => {
    const e = avec(etatInitial(), 'grande_serre', 10, 1.8);
    expect(refus(tournerExterieur(e, dernier(e).id, Math.PI / 2))).toMatchObject({ raison: 'Cet objet sort du terrain.', zone: { length: 4 } });
    const loin = ok(tournerExterieur(serre, dernier(serre).id, Math.PI / 2)).etat;
    expect(dernier(loin)).toMatchObject({ x: 13, y: 5, angle: Math.PI / 2 });
  });
});

describe('la serre et les maisons', () => {
  const e = avecPieces([2, 2, 6, 6]);
  it('posée dessus : refusée, avec la phrase et son emprise', () => {
    const r = refus(poser(e, 'grande_serre', 4, 4));
    expect(r.raison).toBe('Il y a une maison à cet endroit.');
    expect(r.zone).toHaveLength(4);
  });
  it('posée contre elle : 35 cm de jeu, pas plus', () => {
    expect(dernier(avec(e, 'grande_serre', 9 - JEU_OBJET + 0.01, 4)).x).toBeCloseTo(8.66);
    refus(poser(e, 'grande_serre', 9 - JEU_OBJET - 0.01, 4));
  });
  it('poussée contre une maison : arrêtée à la limite, jamais refusée', () => {
    const r = ok(deplacerExterieur(serre, dernier(serre).id, p(5, 5)));
    verifierInvariants(r.etat);
    expect(r).toMatchObject({ bloque: true, avis: 'Il y a une maison à cet endroit.' });
    expect(dernier(r.etat).x).toBeCloseTo(8.65, 1);
    expect(dernier(ok(deplacerExterieur(serre, dernier(serre).id, p(4, 14))).etat)).toMatchObject({ x: 4, y: 14 });
  });
  it('tournée contre une maison : refusée', () => {
    const f = avec(e, 'grande_serre', 7.9, 4, Math.PI / 2);
    expect(refus(tournerExterieur(f, dernier(f).id, 0)).raison).toBe('Il y a une maison à cet endroit.');
  });
});

describe('les maisons contre une serre déjà posée', () => {
  const zone = empriseObjet(dernier(serre))!;
  it('tracer une pièce', () => {
    expect(refus(tracerPiece(serre, p(8, 2), p(11, 4.5)))).toEqual({ ok: false, raison: OBJET, zone });
    ok(tracerPiece(serre, p(7.5, 2), p(10.3, 6)));
  });
  it('pousser un mur, tirer un coin, déplacer une maison', () => {
    for (const r of [tirerCote(serre, ...PIECE, 1, 6), deplacerMaison(serre, 'maison-1', p(6, 0))]) {
      expect(ok(r)).toMatchObject({ bloque: true, avis: OBJET, zone });
      expect(Math.max(...monde(ok(r).etat).map((v) => v.x))).toBeCloseTo(10 + JEU_OBJET, 1);
    }
    expect(ok(tirerCoin(serre, 'maison-1', monde(serre)[2]!, p(12, 6)))).toMatchObject({ bloque: true, avis: OBJET });
    expect(refus(deplacerMaison(serre, 'maison-1', p(6, 0), { bloquer: false })).raison).toBe(OBJET);
  });
  it('tourner et dupliquer une maison', () => {
    const e = avec(avecPieces([2, 8, 9, 10]), 'grande_serre', 13, 9);
    const serree = avec(avecPieces([2, 8, 10, 10]), 'grande_serre', 6, 13.5);
    expect(ok(tournerMaison(serree, 'maison-1', 1))).toMatchObject({ bloque: true, avis: OBJET });
    expect(refus(dupliquerMaison(e, 'maison-1', p(8, 0))).raison).toBe(OBJET);
    const copie = ok(dupliquerMaison(serre, 'maison-1')).etat;
    verifierInvariants(copie);
  });
  it('poser un plan tout fait', () => {
    for (const plan of PLANS) expect(refus(poserPlan(serre, plan, p(13, 5))).raison).toBe(OBJET);
    ok(poserPlan(serre, PLANS[0]!, p(13, 14)));
  });
});

describe('grands objets entre eux', () => {
  it('ne se chevauchent pas, même par un coin', () => {
    const r = refus(poser(serre, 'grande_serre', 13, 5, 0.4));
    expect(r).toMatchObject({ raison: 'Un autre objet occupe déjà cette place.', zone: expect.any(Array) });
    refus(poser(serre, 'grenier_pilotis', 16.6, 7.5)); // les ronds des pieds ne se touchent pas, les coins si
    verifierInvariants(avec(serre, 'grenier_pilotis', 17.1, 8));
    const f = avec(serre, 'petite_serre', 13, 12);
    const pousse = ok(deplacerExterieur(f, dernier(f).id, p(13, 5)));
    expect(pousse).toMatchObject({ bloque: true, avis: 'Un autre objet occupe déjà cette place.' });
    expect(dernier(pousse.etat).y).toBeCloseTo(6.8 + 1.1 - JEU_OBJET, 1);
  });
  it('dupliquer et agrandir respectent la même règle', () => {
    verifierInvariants(ok(dupliquerExterieur(serre, dernier(serre).id)).etat);
    refus(dupliquerExterieur(serre, dernier(serre).id, p(1, 0)));
    const f = avec(serre, 'petite_serre', 13, 8.1);
    expect(ok(changerExterieur(f, dernier(f).id, { echelle: 1.5 }))).toMatchObject({ bloque: true, etat: f });
  });
  it('les petits objets, les arbres et les objets muraux gardent leur liberté', () => {
    for (const type of ['lanterne_jardin', 'panneau', 'ruche_paille', 'buisson', 'chene']) expect(dernier(avec(serre, type, 13, 5))).toMatchObject({ x: 13, y: 5 });
    const chene = avec(avecPieces([2, 2, 6, 6]), 'chene', 6.5, 4); // la couronne surplombe le toit
    expect(dernier(chene)).toMatchObject({ x: 6.5, y: 4 });
    expect(empriseObjet(dernier(chene))).toBeNull();
    expect(dernier(avec(avecPieces([2, 2, 6, 6]), 'enseigne', 4, 6.135))).toMatchObject({ x: 4, y: 6.135 });
  });
});

describe('ancienne partie où tout se chevauche déjà', () => {
  const b = JSON.parse(serialiser(serre));
  b.exterieurs[0].x = 8; // un mètre dans la maison
  b.exterieurs.push({ ...b.exterieurs[0], id: 'objet-50', x: 9, y: 6 }, { ...b.exterieurs[0], id: 'objet-51', x: 18.2, y: 15 }); // dépasse du terrain de 1,2 m
  const r = deserialiser(JSON.stringify(b));
  if (!r.ok) throw new Error(r.raison);
  const e = r.etat;
  it('se charge telle quelle, sans réparation', () => {
    expect(r.reparations).toEqual([]);
    expect(e.exterieurs).toEqual(b.exterieurs);
  });
  it('on peut encore sortir l’objet, et modifier la maison', () => {
    const [a, , c] = e.exterieurs;
    expect(ok(deplacerExterieur(e, a!.id, p(8.1, 4.8))).etat.exterieurs[0]).toMatchObject({ x: 8.1, y: 4.8 });
    expect(ok(deplacerExterieur(e, a!.id, p(13, 14))).etat.exterieurs[0]).toMatchObject({ x: 13, y: 14 });
    expect(ok(deplacerExterieur(e, c!.id, p(c!.x, c!.y))).etat).toBe(e);
    // Un mur ne s'allonge pas à travers l'objet ; une fois l'objet sorti, si.
    expect(ok(tirerCote(e, ...PIECE, 2, 1)).bloque).toBe(true);
    expect(maison(ok(deplacerMaison(e, 'maison-1', p(-1, 0))).etat).x).toBe(1);
  });
});
