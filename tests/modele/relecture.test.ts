import { describe, expect, it } from 'vitest';
import { type Cible, type EtatJeu, VERSION_ETAT } from '../../src/jeu/contrat';
import {
  type OptionsAimant, PORTEES, aimanterArete, aimanterDeplacement, aimanterPoint, annuler, avancer, changerToit, contourCible, contoursMonde, couperCoin, creerHistorique, creerPiece, creerTraceObjet,
  deplacerArete, deplacerExterieur, deplacerMaison, deplacerMeuble, deplacerOuverture, deplacerPiece, deplacerSommet, deplacerTrace, deserialiser, detacherPiece, etatDeDemonstration, etatInitial, lisserTrace,
  magasinPartie, peutRefaire, poseMonde, poserExterieur, poserMeuble, poserOuverture, poserOuvertureAuPoint, pousser, quoiSous, serialiser, supportMemoire, supprimerPiece, tousLesIds, tournerMaison,
  tournerMeuble, versMonde,
} from '../../src/modele';
import { placerOuvertures } from '../../src/modele/plan';
import { creerAlea } from '../../src/rendu/alea';
import { avecPieces, cloisons, maison, monde, ok, p, refus, verifierInvariants } from './outils';

/** Un cas par point de la relecture indépendante. */
const avecMeuble = (e: EtatJeu, type: string, x: number, y: number, angle = 0): EtatJeu => ok(poserMeuble(e, { type, point: p(x, y), angle })).etat;
const PIECE = ['maison-1', 'piece-2'] as const;

describe('B1, M6 : jamais un meuble en travers d’un mur', () => {
  it('un lit de jardin s’écarte du mur qu’on trace', () => {
    const r = ok(creerPiece(avecMeuble(etatInitial(), 'lit_bois', 10, 10), p(5, 5), p(9.8, 12), { angle: 0 }));
    expect(r.avis).toContain('rangé');
    expect(r.etat.meubles[0]).toMatchObject({ maisonId: null, x: expect.closeTo(10.35, 1) });
    verifierInvariants(r.etat);
  });
  it('un lit d’intérieur arrête le mur quand la pièce devient trop étroite', () => {
    const e = avecMeuble(avecPieces([2, 2, 6, 6]), 'lit_bois', 4, 4, Math.PI / 2);
    const r = ok(deplacerArete(e, ...PIECE, 1, -2.8));
    expect(r).toMatchObject({ bloque: true, avis: expect.stringContaining('meuble') });
    expect(monde(r.etat)[1]!.x).toBeCloseTo(3.9, 2);
    expect(r.etat.meubles[0]!.maisonId).toBe('maison-1');
    verifierInvariants(r.etat);
    refus(deplacerArete(e, ...PIECE, 1, -2.8, { bloquer: false }));
  });
  it('un mur qui pousse un meuble le dit', () => {
    const r = ok(deplacerArete(avecMeuble(avecPieces([2, 2, 6, 6]), 'coffre', 5.4, 4), ...PIECE, 1, -2));
    expect(r.avis).toContain('rangé');
    expect(r.bloque).toBeUndefined();
    verifierInvariants(r.etat);
  });
  it('une maison déplacée range ou avale les meubles du jardin, et le dit', () => {
    const e = avecMeuble(avecPieces([2, 2, 6, 6]), 'coffre', 12, 4);
    const avale = ok(deplacerMaison(e, 'maison-1', p(8, 0)));
    expect(avale.avis).toContain('dans la maison');
    expect(avale.etat.meubles[0]!.maisonId).toBe('maison-1');
    const cheval = ok(deplacerMaison(e, 'maison-1', p(6.1, 0)));
    expect(cheval.avis).toContain('rangé');
    for (const r of [avale, cheval, ok(tournerMaison(avecMeuble(avecPieces([2, 2, 12, 5]), 'coffre', 7, 8), 'maison-1', 1.2))]) verifierInvariants(r.etat);
  });
  it('coin coupé, coin tiré : même règle', () => {
    const e = avecMeuble(avecPieces([2, 2, 6, 6]), 'coffre', 5.4, 2.4);
    const r = ok(couperCoin(e, ...PIECE, 1, 1.5));
    expect(r.avis).toContain('rangé');
    verifierInvariants(r.etat);
    verifierInvariants(ok(deplacerSommet(e, ...PIECE, 1, p(4.5, 3))).etat);
  });
  it('une sauvegarde avec un meuble en travers est réparée', () => {
    const b = JSON.parse(serialiser(avecMeuble(avecPieces([2, 2, 6, 6]), 'lit_bois', 4, 4)));
    b.meubles[0].x = 0.1;
    const r = deserialiser(JSON.stringify(b));
    if (!r.ok) throw new Error(r.raison);
    expect(r.reparations).toHaveLength(1);
    verifierInvariants(r.etat);
  });
});

describe('G1, G3 : gestes nuls ou collés à une limite', () => {
  let e = avecPieces([0, 5, 4, 9]);
  e = avecMeuble(e, 'coffre', 2, 7);
  e = ok(poserOuverture(e, { type: 'porte', maisonId: 'maison-1', pieceId: 'piece-2', cote: 1, ou: 0.5 })).etat;
  e = ok(poserExterieur(e, { type: 'buisson', point: p(15, 15) })).etat;
  e = ok(creerTraceObjet(e, { type: 'haie', points: [p(8, 0), p(14, 0)] })).etat;
  const porte = maison(e).ouvertures[0]!;
  const nuls = {
    sommet: deplacerSommet(e, ...PIECE, 2, p(4, 9)), arete: deplacerArete(e, ...PIECE, 1, 0), piece: deplacerPiece(e, ...PIECE, p(0, 0)), maison: deplacerMaison(e, 'maison-1', p(0, 0)),
    rotation: tournerMaison(e, 'maison-1', 0), meuble: deplacerMeuble(e, e.meubles[0]!.id, p(2, 7)), tour: tournerMeuble(e, e.meubles[0]!.id, 0),
    objet: deplacerExterieur(e, e.exterieurs[0]!.id, p(15, 15)), trace: deplacerTrace(e, e.traces[0]!.id, p(0, 0)), porte: deplacerOuverture(e, 'maison-1', porte.id, p(4, 7)),
  };
  it.each(Object.entries(nuls))('%s : sans mouvement, l’état d’origine lui-même', (_n, r) => {
    expect(ok(r).etat).toBe(e);
    expect(ok(r).bloque).toBeUndefined();
  });
  it('un toucher sans bouger ne vide pas « refaire »', () => {
    const h = annuler(pousser(creerHistorique(e), ok(deplacerMaison(e, 'maison-1', p(3, 0))).etat));
    const apres = pousser(h, ok(deplacerMaison(h.present, 'maison-1', p(0, 0))).etat);
    expect(apres).toBe(h);
    expect(peutRefaire(pousser(apres, avancer(apres.present, 1)))).toBe(true);
  });
  it.each([
    ['maison', deplacerMaison(e, 'maison-1', p(-1, 0))], ['pièce', deplacerPiece(e, ...PIECE, p(-0.2, 0))], ['mur', deplacerArete(e, ...PIECE, 3, 2)], ['coin', deplacerSommet(e, ...PIECE, 0, p(-2, 5))],
    ['tracé', deplacerTrace(e, e.traces[0]!.id, p(0, -3))],
  ])('%s collé au bord : bloqué sur place, pas refusé', (_n, r) => {
    expect(ok(r)).toMatchObject({ bloque: true, avis: expect.any(String), cible: expect.any(Object) });
    expect(ok(r).etat).toBe(e);
  });
});

describe('G2 : les ouvertures restent où elles sont', () => {
  const x = (e: EtatJeu, i = 0): number => versMonde(maison(e), placerOuvertures(maison(e))[i]!.centre).x;
  it('étirer ou raccourcir le mur ne déplace pas la porte', () => {
    const e = ok(poserOuverture(avecPieces([2, 2, 8, 6]), { type: 'porte', maisonId: 'maison-1', pieceId: 'piece-2', cote: 0, ou: p(4, 2) })).etat;
    for (const d of [-3, -1, 2, 5]) expect(x(ok(deplacerArete(e, ...PIECE, 1, d)).etat), `droite ${d}`).toBeCloseTo(4);
    for (const d of [-1, 1, 2]) expect(x(ok(deplacerArete(e, ...PIECE, 3, d)).etat), `gauche ${d}`).toBeCloseTo(4);
    expect(x(ok(deplacerSommet(e, ...PIECE, 1, p(10, 2))).etat)).toBeCloseTo(4);
  });
  it('une porte d’entrée reste dehors quand sa façade s’allonge', () => {
    let e = avecPieces([4, 4, 8, 8], [8, 6.5, 11, 8]);
    e = ok(poserOuverture(e, { type: 'porte', maisonId: 'maison-1', pieceId: 'piece-2', cote: 1, ou: p(8, 5.6) })).etat;
    const o = placerOuvertures(maison(ok(deplacerArete(e, ...PIECE, 2, 3)).etat))[0]!;
    expect(o.segment.type).toBe('exterieur');
    expect(o.centre.y + 4).toBeCloseTo(5.6);
  });
  it('une pièce accolée sur une porte la fait glisser dehors, ou le dit', () => {
    const e = ok(poserOuverture(avecPieces([2, 2, 7, 8]), { type: 'porte', maisonId: 'maison-1', pieceId: 'piece-2', cote: 1, ou: p(7, 5) })).etat;
    const glisse = ok(creerPiece(e, p(7, 4), p(10, 8)));
    expect(placerOuvertures(maison(glisse.etat))[0]!.segment.type).toBe('exterieur');
    expect(glisse.avis).toContain('glissé');
    const cloison = ok(creerPiece(e, p(7, 2), p(10, 8)));
    expect(cloison.avis).toContain('donne maintenant sur une autre pièce');
    const seconde = maison(cloison.etat).pieces[1]!.id;
    expect(ok(supprimerPiece(cloison.etat, 'maison-1', seconde)).avis).toContain('dehors');
  });
});

describe('G4, G8 : réunir et détacher', () => {
  it('une fusion s’annonce et rend la maison résultante', () => {
    const e = ok(changerToit(avecPieces([2, 2, 6, 6], [12, 2, 16, 6]), 'maison-1', 'ardoise')).etat;
    const r = ok(deplacerMaison(e, 'maison-1', p(6, 0)));
    expect(r.avis).toBe('Les deux maisons n’en font plus qu’une, sous le même toit.');
    expect(r.cible).toEqual({ genre: 'maison', maisonId: 'maison-3' });
    expect(maison(r.etat)).toMatchObject({ id: 'maison-3', toit: 'chaume' });
    expect(ok(creerPiece(avecPieces([2, 2, 6, 6]), p(6, 2), p(9, 5))).avis).toBeUndefined();
  });
  it('détacher une pièce, d’une commande ou en la tirant', () => {
    const e = avecMeuble(avecPieces([2, 2, 6, 6], [6, 2, 9, 6]), 'coffre', 7.5, 4);
    const id = maison(e).pieces[1]!.id;
    for (const r of [ok(detacherPiece(e, 'maison-1', id)), ok(deplacerPiece(e, 'maison-1', id, p(1.5, 0)))]) {
      expect(r.etat.maisons).toHaveLength(2);
      expect(r.avis).toBe('Cette pièce ne touche plus la maison : elle devient une maison à part.');
      const cible = r.cible as Extract<Cible, { genre: 'piece' }>;
      expect(r.etat.maisons.find((m) => m.id === cible.maisonId)!.pieces).toHaveLength(1);
      expect(r.etat.meubles[0]!.maisonId).toBe(cible.maisonId);
      verifierInvariants(r.etat);
    }
    refus(detacherPiece(avecPieces([2, 2, 6, 6]), ...PIECE));
  });
  it('un coin tiré qui coupe la maison en deux le dit clairement', () => {
    const r = ok(deplacerSommet(avecPieces([4, 4, 8, 8], [8, 5, 11, 7]), ...PIECE, 1, p(7.6, 4)));
    expect(r.etat.maisons).toHaveLength(2);
    expect(r.avis).toBe('Cette pièce ne touche plus la maison : elle devient une maison à part.');
  });
});

describe('G5, G6 : toucher ce qu’on vise', () => {
  const e = avecPieces([4, 4, 8, 8], [8, 4, 11, 8]);
  const voisine = maison(e).pieces[1]!.id;
  it('en vue large, le milieu d’une pièce reste touchable', () => {
    for (const plus of [{}, { toleranceSommet: 3, toleranceMur: 3 }]) {
      expect(quoiSous(e, p(6, 6), { tolerance: 5, ...plus })[0]!.genre).toBe('piece');
      expect(quoiSous(e, p(4.5, 4.5), { tolerance: 5, ...plus })[0]!.genre).toBe('piece');
      expect(quoiSous(e, p(4.2, 4.2), { tolerance: 5, ...plus })[0]!.genre).toBe('sommet');
    }
  });
  it('un meuble sous le doigt passe avant le coin et le mur', () => {
    const f = avecMeuble(e, 'coffre', 4.6, 4.4);
    expect(quoiSous(f, p(4.3, 4.3), { tolerance: 1 })[0]!.genre).toBe('meuble');
  });
  it('un coin commun va à la pièce du côté du doigt', () => {
    expect(quoiSous(e, p(8.2, 4.2), { tolerance: 0.5 })[0]).toMatchObject({ genre: 'sommet', pieceId: voisine });
    expect(quoiSous(e, p(7.8, 4.2), { tolerance: 0.5 })[0]).toMatchObject({ genre: 'sommet', pieceId: 'piece-2' });
  });
  it('la chose déjà sélectionnée passe devant', () => {
    const f = avecMeuble(avecMeuble(e, 'tapis', 6, 6), 'bougie', 6, 6);
    const tapis: Cible = { genre: 'meuble', meubleId: f.meubles[0]!.id };
    expect(quoiSous(f, p(6, 6), { tolerance: 0.5, preferer: tapis })[0]).toEqual(tapis);
    expect(quoiSous(f, p(9, 6), { tolerance: 0.5, preferer: tapis })).not.toContainEqual(tapis);
    const piece: Cible = { genre: 'piece', maisonId: 'maison-1', pieceId: voisine };
    expect(quoiSous(e, p(7.8, 4.2), { tolerance: 0.5, preferer: piece })[0]).toMatchObject({ genre: 'sommet', pieceId: voisine });
    expect(quoiSous(e, p(7.9, 6), { tolerance: 0.5, preferer: piece })[0]).toMatchObject({ genre: 'mur', pieceId: voisine });
  });
});

describe('G7, M3 : portée des aimants, jours et morsures', () => {
  const large: OptionsAimant = { aimant: true, distance: 5 };
  it('même en vue large, il reste des positions libres et rien n’est attiré de loin', () => {
    expect(aimanterPoint(etatInitial(), p(3.25, 4.25), large).aimants).toEqual([]);
    const e = avecPieces([4, 4, 8, 8]);
    const a = creerAlea(3);
    for (let i = 0; i < 500; i++) {
      const q = p(a.entre(2, 12), a.entre(2, 12));
      const r = aimanterPoint(e, q, large).point;
      expect(Math.hypot(r.x - q.x, r.y - q.y)).toBeLessThanOrEqual(PORTEES.sommet + 1e-9);
    }
  });
  it('un jour étroit se comble, même avec un aimant très fin', () => {
    const fin: OptionsAimant = { aimant: true, distance: 0.03 };
    const e = avecPieces([2, 2, 6, 6], [8.17, 2, 12, 6]);
    expect(aimanterPoint(e, p(6.15, 3.3), fin).point.x).toBeCloseTo(6);
    expect(aimanterArete(e, ...PIECE, 1, 2.02, fin).distance).toBeCloseTo(2.17);
    expect(aimanterDeplacement(e, { maisonId: 'maison-1' }, p(2, 0.7), fin).d.x).toBeCloseTo(2.17);
  });
  it('creerPiece comble le jour, sauf aimant coupé', () => {
    const e = avecPieces([4, 4, 8, 8]);
    const colle = ok(creerPiece(e, p(8.15, 4), p(11, 7))).etat;
    expect(colle.maisons).toHaveLength(1);
    expect(cloisons(maison(colle))).toBeCloseTo(3);
    expect(ok(creerPiece(e, p(8.15, 4), p(11, 7), { aimant: false })).etat.maisons).toHaveLength(2);
    expect(ok(creerPiece(e, p(8.3, 4), p(11, 7))).etat.maisons).toHaveLength(2);
  });
  it('une pièce commencée chez la voisine se range contre elle', () => {
    for (const angle of [0, 0.5, -1.1]) {
      const e = ok(tournerMaison(avecPieces([7, 7, 11, 11]), 'maison-1', angle)).etat;
      const m = maison(e);
      for (const [a, b] of [[p(3.5, 1), p(7, 3)], [p(3.94, 0), p(7, 3)], [p(1, 0.4), p(3, -3)]] as const) {
        const r = ok(creerPiece(e, versMonde(m, a), versMonde(m, b))).etat;
        expect(r.maisons).toHaveLength(1);
        expect(cloisons(maison(r))).toBeCloseTo(Math.abs(b.x > 4 ? b.y - a.y : b.x - a.x), 5);
        verifierInvariants(r);
      }
      expect(refus(creerPiece(e, versMonde(m, p(2, 1)), versMonde(m, p(7, 3)))).raison).toContain('chevaucherait');
    }
  });
});

describe('petites corrections', () => {
  it('M1 : un trait plat est trop petit, pas creux', () => {
    for (const b of [p(8, 5), p(5, 5), p(5, 9)]) expect(refus(creerPiece(etatInitial(), p(5, 5), b, { angle: 0 })).raison).toBe('Une pièce doit faire au moins 1 m de large.');
  });
  it('M2 : aller-retour et gribouillis', () => {
    const a = creerAlea(5);
    const ligne = (x0: number, x1: number) => Array.from({ length: 80 }, (_, i) => p(x0 + ((x1 - x0) * i) / 79 + a.entre(-0.04, 0.04), 5 + a.entre(-0.04, 0.04)));
    for (const retour of [2, 2.2, 5]) {
      const r = lisserTrace([...ligne(2, 9), ...ligne(9, retour)]);
      expect(r.ferme).toBe(false);
      expect(r.trace).toHaveLength(2);
      expect(Math.abs(r.trace[1]!.x - r.trace[0]!.x)).toBeCloseTo(7, 0);
    }
    const gribouillis = lisserTrace(Array.from({ length: 120 }, () => p(5 + a.suivant() * 0.8, 5 + a.suivant() * 0.8)));
    expect(gribouillis).toMatchObject({ ferme: false });
    expect(gribouillis.trace).toHaveLength(2);
    expect(lisserTrace([p(2, 2), p(9, 2), p(2, 2.1)], { ferme: true }).ferme).toBe(false);
    expect(lisserTrace([p(2, 2), p(6, 2), p(6, 5), p(2, 5), p(2, 2.2)]).ferme).toBe(true);
  });
  it('M4 : une sauvegarde récente illisible se signale, même si une ancienne la remplace', async () => {
    const [a, b] = [supportMemoire(), supportMemoire()];
    const bonne = serialiser(etatDeDemonstration());
    await b.ecrire('partie', JSON.stringify({ date: 100, contenu: bonne }));
    for (const texte of [JSON.stringify({ date: 200, contenu: bonne.replace(`"version":${VERSION_ETAT}`, '"version":9') }), 'abîmé', 'null']) {
      await a.ecrire('partie', texte);
      const r = await magasinPartie({ supports: [a, b] }).charger();
      expect(r.valeur).toEqual(etatDeDemonstration());
      expect(r.erreur).toContain('plus ancienne');
    }
    await a.supprimer('partie');
    expect((await magasinPartie({ supports: [a, b] }).charger()).erreur).toBeUndefined();
  });
  it('M5 : un compteur fou ne casse pas les identifiants', () => {
    for (const compteur of [1e20, -5, 1.5, 3, null, Number.MAX_SAFE_INTEGER]) {
      const r = deserialiser(JSON.stringify({ ...JSON.parse(serialiser(etatDeDemonstration())), compteur }));
      if (!r.ok) throw new Error(r.raison);
      let e = r.etat;
      for (let i = 0; i < 3; i++) e = avecMeuble(e, 'bougie', 1 + i, 1);
      expect(new Set(tousLesIds(e)).size, String(compteur)).toBe(tousLesIds(e).length);
    }
  });
  it('M7 : si le mur touché est trop court, la porte va sur le mur voisin', () => {
    const e = ok(couperCoin(avecPieces([2, 2, 7, 6]), ...PIECE, 1, 0.5)).etat;
    const c = contourCible(e, { genre: 'mur', maisonId: 'maison-1', pieceId: 'piece-2', cote: 1 })!.points;
    const r = ok(poserOuvertureAuPoint(e, 'porte', p((c[0]!.x + c[1]!.x) / 2, (c[0]!.y + c[1]!.y) / 2), 0.3));
    expect([0, 2]).toContain(maison(r.etat).ouvertures[0]!.cote);
    refus(poserOuvertureAuPoint(e, 'porte', p(4.5, 4), 0.3));
  });
});

it('un meuble de la maison voisine n’est jamais bousculé', () => {
  const e = avecMeuble(avecPieces([2, 2, 6, 6], [10, 2, 14, 6]), 'coffre', 12, 4);
  const r = ok(deplacerMaison(e, 'maison-1', p(1, 1)));
  expect(r.etat.meubles).toBe(e.meubles);
  expect(contoursMonde(r.etat.maisons[1]!)).toBe(contoursMonde(e.maisons[1]!));
  expect(poseMonde(r.etat, r.etat.meubles[0]!)).toMatchObject({ x: 12, y: 4 });
});
