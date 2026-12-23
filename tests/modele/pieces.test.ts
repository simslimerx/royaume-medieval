import { describe, expect, it } from 'vitest';
import {
  type EtatModele, changerMur, changerSol, contoursMonde, couperCoin, creerPiece, deplacerArete, deplacerMaison, deplacerPiece, deplacerSommet, dupliquerPiece, etatInitial, insererSommet,
  poserExterieur, creerTraceObjet, poserMeuble, poserOuverture, supprimerPiece, supprimerSommet, tournerMaison, tournerPiece,
} from '../../src/modele';
import { aire } from '../../src/modele/geometrie';
import { segmentsMur } from '../../src/modele/plan';
import { avecPieces, cloisons, geler, maison, monde, ok, p, refus, verifierInvariants } from './outils';

const base = () => geler(avecPieces([2, 2, 7, 6]));
const ids = (e: ReturnType<typeof base>, i = 0, j = 0): [string, string] => [e.maisons[i]!.id, e.maisons[i]!.pieces[j]!.id];
const surface = (e: ReturnType<typeof base>, i = 0, j = 0): number => Math.abs(aire(monde(e, i, j)));

describe('créer une pièce', () => {
  it('fonde une maison, avec les matériaux par défaut', () => {
    const e = base();
    expect(maison(e)).toMatchObject({ toit: 'chaume', angle: 0, pieces: [{ sol: 'terre_battue', mur: 'bois' }] });
    expect(surface(e)).toBeCloseTo(20);
  });
  it('se trace dans les quatre sens', () => {
    for (const [a, b] of [[p(7, 6), p(2, 2)], [p(7, 2), p(2, 6)], [p(2, 6), p(7, 2)]] as const) {
      const e = ok(creerPiece(etatInitial(), a, b)).etat;
      expect(surface(e)).toBeCloseTo(20);
      expect(aire(monde(e))).toBeGreaterThan(0);
    }
  });
  it('accolée, elle rejoint la maison et partage son mur', () => {
    const e0 = base();
    const r = ok(creerPiece(e0, p(7, 3), p(10, 5), { sol: 'bois', mur: 'pierre' }));
    expect(r.etat.maisons).toHaveLength(1);
    expect(maison(r.etat).id).toBe(maison(e0).id);
    expect(cloisons(maison(r.etat))).toBeCloseTo(2);
    expect(r.cible).toMatchObject({ genre: 'piece', maisonId: maison(e0).id });
    expect(maison(r.etat).pieces[0]).toBe(maison(e0).pieces[0]);
  });
  it('ailleurs, elle fonde une autre maison sans toucher la première', () => {
    const e0 = base();
    const e = ok(creerPiece(e0, p(12, 12), p(15, 15))).etat;
    expect(e.maisons).toHaveLength(2);
    expect(e.maisons[0]).toBe(e0.maisons[0]);
    expect(e.meubles).toBe(e0.meubles);
  });
  it('relie deux maisons en une seule', () => {
    const e = ok(creerPiece(avecPieces([2, 2, 6, 6], [9, 2, 13, 6]), p(6, 3), p(9, 5))).etat;
    expect(e.maisons).toHaveLength(1);
    expect(maison(e).pieces).toHaveLength(3);
    expect(cloisons(maison(e))).toBeCloseTo(4);
    verifierInvariants(e);
  });
  it('prend l’orientation de la maison de biais qu’elle touche', () => {
    let e = ok(tournerMaison(avecPieces([6, 6, 11, 10]), 'maison-1', 0.4)).etat;
    const [, b, c] = monde(e);
    const a = p((b!.x + c!.x) / 2, (b!.y + c!.y) / 2);
    e = ok(creerPiece(e, a, p(a.x + 1.5, a.y + 3))).etat;
    expect(e.maisons).toHaveLength(1);
    expect(cloisons(maison(e))).toBeGreaterThan(0.5);
    verifierInvariants(e);
  });
  it('refuse ce qui est trop petit, ce qui chevauche, un matériau inconnu', () => {
    const e = base();
    expect(refus(creerPiece(e, p(10, 10), p(10.5, 15))).raison).toContain('1 m');
    expect(refus(creerPiece(e, p(10, 10), p(11.2, 11.2))).raison).toContain('2 m²');
    const r = refus(creerPiece(e, p(6, 5), p(9, 9)));
    expect(r.raison).toContain('chevaucherait');
    expect(Math.abs(aire(r.zone!))).toBeCloseTo(1);
    refus(creerPiece(e, p(10, 10), p(14, 14), { sol: 'or' }));
    refus(creerPiece(e, p(NaN, 10), p(14, 14)));
  });
  it('s’arrête au bord du terrain', () => {
    const e = ok(creerPiece(etatInitial(), p(15, 15), p(25, 30))).etat;
    expect(monde(e)[2]).toEqual(p(20, 20));
  });
  it('un geste rejoué depuis le même état donne les mêmes identifiants', () => {
    const e = etatInitial();
    const a = ok(creerPiece(e, p(1, 1), p(5, 5)));
    const b = ok(creerPiece(e, p(1, 1), p(6, 5)));
    expect(b.cible).toEqual(a.cible);
  });
  it('refuse une pièce sur un arbre ou une clôture, accepte à côté', () => {
    let e = ok(poserExterieur(etatInitial(), { type: 'chene', point: p(5, 5) })).etat;
    e = ok(creerTraceObjet(e, { type: 'cloture_piquets', points: [p(12, 2), p(12, 18)] })).etat;
    expect(refus(creerPiece(e, p(3, 3), p(7, 7))).raison).toContain('arbre');
    expect(refus(creerPiece(e, p(10, 10), p(14, 14))).raison).toContain('clôture');
    ok(creerPiece(e, p(6, 3), p(12, 7)));
  });
});

describe('étirer', () => {
  it('déplace un coin', () => {
    const e0 = base();
    const e = ok(deplacerSommet(e0, ...ids(e0), 2, p(8, 7))).etat;
    expect(monde(e)[2]).toEqual(p(8, 7));
    expect(monde(e0)[2]).toEqual(p(7, 6));
  });
  it('bloque un coin avant que la pièce ne se creuse', () => {
    const e0 = base();
    const r = ok(deplacerSommet(e0, ...ids(e0), 2, p(3, 3)));
    expect(r).toMatchObject({ bloque: true, avis: expect.stringContaining('n’a pas de creux') });
    verifierInvariants(r.etat);
    expect(refus(deplacerSommet(e0, ...ids(e0), 2, p(3, 3), { bloquer: false })).zone).toBeDefined();
  });
  it('bloque un coin au bord du terrain, en glissant le long', () => {
    const e0 = avecPieces([14, 14, 18, 18]);
    const r = ok(deplacerSommet(e0, ...ids(e0), 2, p(23, 19)));
    expect(monde(r.etat)[2]!.x).toBeCloseTo(20, 2);
    expect(monde(r.etat)[2]!.y).toBeCloseTo(19, 2);
  });
  it('le coin commun de deux pièces accolées suit', () => {
    const e0 = avecPieces([2, 2, 6, 6], [6, 2, 10, 6]);
    const e = ok(deplacerSommet(e0, ...ids(e0), 2, p(6.5, 7))).etat;
    expect(maison(e).pieces).toHaveLength(2);
    expect(cloisons(maison(e))).toBeCloseTo(Math.hypot(0.5, 5));
    const seul = ok(deplacerSommet(e0, ...ids(e0), 2, p(5, 6), { lie: false })).etat;
    expect(monde(seul, 0, 0).length).toBe(4);
  });
  it('pousse un mur, des deux côtés s’il est commun', () => {
    const e0 = avecPieces([2, 2, 6, 6], [6, 2, 10, 6]);
    const e = ok(deplacerArete(e0, ...ids(e0), 1, 1)).etat;
    expect([surface(e, 0, 0), surface(e, 0, 1)]).toEqual([20, 12].map((x) => expect.closeTo(x)));
    expect(cloisons(maison(e))).toBeCloseTo(4);
  });
  it('un long mur entraîne toutes les pièces posées contre lui', () => {
    const e0 = avecPieces([2, 6, 10, 9], [2, 2, 6, 6], [6, 2, 10, 6]);
    const e = ok(deplacerArete(e0, ...ids(e0), 0, 0.5)).etat;
    expect(maison(e).pieces.map((_, i) => surface(e, 0, i))).toEqual([28, 14, 14].map((x) => expect.closeTo(x)));
  });
  it('un mur glisse entre ses voisins : les angles ne changent pas', () => {
    let e = ok(couperCoin(base(), 'maison-1', 'piece-2', 2, 1)).etat;
    e = ok(deplacerArete(e, 'maison-1', 'piece-2', 2, 0.3)).etat;
    const c = monde(e);
    expect(c[2]!.x).toBeCloseTo(7);
    expect(c[3]!.y).toBeCloseTo(6);
    expect((c[3]!.y - c[2]!.y) / (c[3]!.x - c[2]!.x)).toBeCloseTo(-1);
  });
  it('un mur poussé trop loin s’arrête : pièce minimale, voisine, terrain', () => {
    const e0 = avecPieces([2, 2, 6, 6], [8, 2, 12, 6]);
    const dedans = ok(deplacerArete(e0, ...ids(e0), 1, -10));
    expect(dedans.bloque).toBe(true);
    expect(surface(dedans.etat)).toBeCloseTo(4, 1);
    const voisine = ok(deplacerArete(e0, ...ids(e0), 1, 5));
    expect(voisine).toMatchObject({ bloque: true, avis: 'Les deux maisons n’en font plus qu’une, sous le même toit.', autresAvis: ['Cette pièce chevaucherait la pièce voisine.'] });
    expect(voisine.etat.maisons).toHaveLength(1); // arrêtée contre l'autre maison, elle la rejoint
    const etiree = maison(voisine.etat).pieces.findIndex((x) => x.id === 'piece-2');
    expect(monde(voisine.etat, 0, etiree)[1]!.x).toBeCloseTo(8, 2);
    expect(monde(ok(deplacerArete(e0, ...ids(e0), 3, 9)).etat)[0]!.x).toBeCloseTo(0, 2);
  });
  it('refuse une pièce ou un coin inconnus', () => {
    const e = base();
    refus(deplacerSommet(e, 'x', 'y', 0, p(1, 1)));
    refus(deplacerSommet(e, ...ids(e), 9, p(1, 1)));
    refus(deplacerArete(e, ...ids(e), 1, NaN));
  });
});

describe('ajouter et retirer des coins', () => {
  it('coupe un coin', () => {
    const e = ok(couperCoin(base(), 'maison-1', 'piece-2', 1, 1.5)).etat;
    expect(monde(e)).toHaveLength(5);
    expect(surface(e)).toBeCloseTo(20 - 1.125);
  });
  it('limite la coupe à la longueur des murs, et n’en fait pas une trop petite', () => {
    const r = ok(couperCoin(base(), 'maison-1', 'piece-2', 1, 50));
    expect(r.bloque).toBe(true);
    const c = monde(r.etat);
    expect(Math.hypot(c[3]!.x - c[2]!.x, c[3]!.y - c[2]!.y)).toBeCloseTo(0.4, 1);
    const petite = monde(ok(couperCoin(base(), 'maison-1', 'piece-2', 1, 0.01)).etat);
    expect(Math.hypot(petite[2]!.x - petite[1]!.x, petite[2]!.y - petite[1]!.y)).toBeCloseTo(0.4, 2);
  });
  it('insère un coin aligné, qu’on peut ensuite tirer ou supprimer', () => {
    const r = ok(insererSommet(base(), 'maison-1', 'piece-2', 3));
    expect(r.cible).toMatchObject({ genre: 'sommet', index: 4 });
    expect(monde(r.etat)[4]).toEqual(p(2, 4));
    const tire = ok(deplacerSommet(r.etat, 'maison-1', 'piece-2', 4, p(1, 4))).etat;
    expect(surface(tire)).toBeCloseTo(22);
    expect(surface(ok(supprimerSommet(tire, 'maison-1', 'piece-2', 4)).etat)).toBeCloseTo(20);
    refus(couperCoin(r.etat, 'maison-1', 'piece-2', 4));
  });
  it('garde au moins trois côtés', () => {
    let e = ok(supprimerSommet(base(), 'maison-1', 'piece-2', 0)).etat;
    expect(monde(e)).toHaveLength(3);
    expect(refus(supprimerSommet(e, 'maison-1', 'piece-2', 0)).raison).toContain('trois murs');
  });
  it('les ouvertures gardent leur place dans le monde', () => {
    for (const cote of [0, 1, 2, 3]) {
      const e0 = ok(poserOuverture(base(), { type: 'porte', maisonId: 'maison-1', pieceId: 'piece-2', cote, ou: 0.6 })).etat;
      const ou = (e: typeof e0): { x: number; y: number } => {
        const o = maison(e).ouvertures[0]!;
        const c = monde(e);
        const [a, b] = [c[o.cote]!, c[(o.cote + 1) % c.length]!];
        return p(a.x + (b.x - a.x) * o.position, a.y + (b.y - a.y) * o.position);
      };
      const depart = ou(e0);
      for (const index of [0, 1, 2, 3]) {
        const e1 = ok(insererSommet(e0, 'maison-1', 'piece-2', index, 0.3)).etat;
        expect(ou(e1)).toMatchObject({ x: expect.closeTo(depart.x), y: expect.closeTo(depart.y) });
        const e2 = ok(supprimerSommet(e1, 'maison-1', 'piece-2', index + 1)).etat;
        expect(ou(e2)).toMatchObject({ x: expect.closeTo(depart.x), y: expect.closeTo(depart.y) });
        const e3 = ok(couperCoin(e0, 'maison-1', 'piece-2', index, 0.5)).etat;
        expect(ou(e3)).toMatchObject({ x: expect.closeTo(depart.x), y: expect.closeTo(depart.y) });
      }
    }
  });
  it('les limites refusent un coin trop pointu', () => {
    const r = refus(supprimerSommet(avecPieces([2, 2, 12, 6]), 'maison-1', 'piece-2', 0));
    expect(r.raison).toContain('pointu');
    expect(r.zone).toHaveLength(1);
  });
});

describe('déplacer et tourner', () => {
  it('une pièce qui s’éloigne quitte la maison, et la rejoint en revenant', () => {
    const e0 = avecPieces([2, 2, 6, 6], [6, 2, 9, 6]);
    const [m, q] = ids(e0, 0, 1);
    const r = ok(deplacerPiece(e0, m, q, p(3, 0)));
    expect(r.etat.maisons).toHaveLength(2);
    expect(r.cible).toMatchObject({ genre: 'piece', pieceId: q });
    const cible = r.cible as { maisonId: string };
    expect(ok(deplacerPiece(r.etat, cible.maisonId, q, p(-3, 0))).etat.maisons).toHaveLength(1);
  });
  it('emporte ses meubles et ses ouvertures', () => {
    let e = avecPieces([2, 2, 6, 6], [6, 2, 9, 6]);
    e = ok(poserMeuble(e, { type: 'coffre', point: p(7.5, 4) })).etat;
    const [m, q] = ids(e, 0, 1);
    e = ok(poserOuverture(e, { type: 'porte', maisonId: m, pieceId: q, cote: 1, ou: 0.5 })).etat;
    const r = ok(deplacerPiece(e, m, q, p(5, 5))).etat;
    const nouvelle = r.maisons.find((x) => x.pieces[0]!.id === q)!;
    expect(nouvelle.ouvertures).toHaveLength(1);
    expect(r.meubles[0]!.maisonId).toBe(nouvelle.id);
    verifierInvariants(r);
  });
  it('se bloque contre une voisine', () => {
    const e0 = avecPieces([2, 2, 6, 6], [9, 2, 13, 6]);
    const r = ok(deplacerPiece(e0, ...ids(e0), p(4, 1)));
    expect(r.bloque).toBe(true);
    const c = contoursMonde(r.etat.maisons.find((m) => m.pieces.some((x) => x.id === 'piece-2'))!);
    const x = Math.max(...c.flat().map((v) => v.x));
    expect(x).toBeGreaterThan(8.9);
    verifierInvariants(r.etat);
  });
  it('tourne seule, mais pas si elle est accolée', () => {
    const e0 = base();
    const r = ok(tournerPiece(e0, ...ids(e0), 0.3));
    expect(r.cible).toMatchObject({ genre: 'piece' });
    expect(maison(r.etat).angle).toBeCloseTo(0.3);
    const e1 = avecPieces([2, 2, 6, 6], [6, 2, 9, 6]);
    expect(refus(tournerPiece(e1, ...ids(e1), 0.3)).raison).toContain('toute la maison');
  });
});

describe('matériaux, suppression, copie', () => {
  it('change le sol et le mur, refuse l’inconnu', () => {
    const e0 = avecPieces([2, 2, 6, 6], [6, 2, 9, 6]);
    const e = ok(changerMur(ok(changerSol(e0, ...ids(e0), 'pierre')).etat, ...ids(e0), 'pierre')).etat;
    expect(maison(e).pieces[0]).toMatchObject({ sol: 'pierre', mur: 'pierre' });
    expect(maison(e).pieces[1]).toBe(maison(e0).pieces[1]);
    refus(changerSol(e, ...ids(e), 'toString'));
    refus(changerMur(e, ...ids(e), 'paille'));
  });
  it('supprimer la pièce du milieu coupe la maison en deux', () => {
    let e = avecPieces([2, 2, 5, 6], [5, 2, 8, 6], [8, 2, 11, 6]);
    e = ok(poserMeuble(e, { type: 'souche', point: p(3, 3) })).etat;
    e = ok(poserMeuble(e, { type: 'souche', point: p(6, 3) })).etat;
    e = ok(poserMeuble(e, { type: 'souche', point: p(9, 3) })).etat;
    const r = ok(supprimerPiece(e, ...ids(e, 0, 1)));
    expect(r.etat.maisons).toHaveLength(2);
    expect(r.avis).toContain('séparées');
    expect(r.etat.meubles).toHaveLength(2);
    expect(new Set(r.etat.meubles.map((m) => m.maisonId))).toEqual(new Set(r.etat.maisons.map((m) => m.id)));
    verifierInvariants(r.etat);
  });
  it('supprimer la dernière pièce supprime la maison', () => {
    const e = base();
    expect(ok(supprimerPiece(e, ...ids(e))).etat.maisons).toHaveLength(0);
  });
  it('duplique une pièce au décalage donné, ou à côté', () => {
    const e0 = ok(poserMeuble(base(), { type: 'coffre', point: p(4, 4) })).etat;
    const r = ok(dupliquerPiece(e0, ...ids(e0), p(5, 0)));
    expect(r.etat.maisons).toHaveLength(1);
    expect(cloisons(maison(r.etat))).toBeCloseTo(4);
    expect(r.etat.meubles).toHaveLength(2);
    verifierInvariants(r.etat);
    expect(ok(dupliquerPiece(e0, ...ids(e0))).etat.maisons).toHaveLength(2);
    refus(dupliquerPiece(e0, ...ids(e0), p(1, 0)));
  });
  it('un identifiant ne resert jamais', () => {
    const e = ok(supprimerPiece(base(), 'maison-1', 'piece-2')).etat as EtatModele;
    expect(ok(creerPiece(e, p(1, 1), p(5, 5))).etat.maisons[0]!.id).toBe('maison-3');
  });
});

describe('meubles et murs', () => {
  it('un mur poussé vers un meuble le repousse', () => {
    const e0 = ok(poserMeuble(base(), { type: 'coffre', point: p(6, 4) })).etat;
    const e = ok(deplacerArete(e0, ...ids(e0), 1, -2)).etat;
    expect(e.meubles[0]!.maisonId).toBe('maison-1');
    verifierInvariants(e);
    expect(segmentsMur(maison(e))).toHaveLength(4);
  });
  it('une maison posée sur un meuble de jardin l’adopte, et le garde en se déplaçant', () => {
    let e = ok(poserMeuble(etatInitial(), { type: 'banc', point: p(5, 5) })).etat;
    expect(e.meubles[0]!.maisonId).toBeNull();
    e = ok(creerPiece(e, p(3, 3), p(8, 8))).etat;
    expect(e.meubles[0]!.maisonId).toBe(maison(e).id);
    e = ok(deplacerMaison(e, maison(e).id, p(4, 0))).etat;
    expect(e.meubles[0]).toMatchObject({ x: 2, y: 2 });
  });
});
