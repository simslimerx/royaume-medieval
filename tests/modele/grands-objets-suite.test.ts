import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { MOBILIER } from '../../src/donnees/mobilier';
import {
  changerExterieur, changerMeuble, contourCible, deplacerExterieur, deplacerMaison, deplacerMeuble, deserialiser, dupliquerExterieur, dupliquerMeuble, empriseObjet, etatInitial, poseMonde, poserExterieur,
  poserMeuble, quoiSous, serialiser, supprimerMaison, tournerExterieur, tournerMeuble,
} from '../../src/modele';
import { boite, penetration, versMonde } from '../../src/modele/geometrie';
import { avecPieces, ok, p, refus, verifierInvariants } from './outils';

const deg = (d: number): number => (d * Math.PI) / 180;
const poser = (e: EtatJeu, type: string, x: number, y: number, angle = 0, modele = 0) => poserExterieur(e, { type, point: p(x, y), angle, modele });
const avec = (e: EtatJeu, type: string, x: number, y: number, angle = 0): EtatJeu => ok(poser(e, type, x, y, angle)).etat;
const dernier = (e: EtatJeu) => e.exterieurs[e.exterieurs.length - 1]!;

describe('dupliquer un grand objet', () => {
  it('trouve une place à tous les angles, sans toucher l’original', () => {
    for (const type of ['grande_serre', 'petite_serre', 'charrette', 'kiosque']) {
      for (let a = 0; a < 180; a += 15) {
        const e = avec(etatInitial(), type, 10, 10, deg(a));
        const r = ok(dupliquerExterieur(e, dernier(e).id)).etat;
        verifierInvariants(r);
        const [o, c] = r.exterieurs.map((x) => empriseObjet(x)!);
        expect(penetration(o!, c!).profondeur, `${type} ${a}°`).toBeLessThanOrEqual(1e-6);
        expect(dernier(r).angle).toBeCloseTo(deg(a));
      }
    }
  });
  it('avec trois serres et la moitié du terrain libre', () => {
    let e = etatInitial();
    for (const [x, y] of [[3.2, 2], [3.2, 6], [3.2, 10]] as const) e = avec(e, 'grande_serre', x, y);
    for (let i = 0; i < 3; i++) verifierInvariants(ok(dupliquerExterieur(e, e.exterieurs[i]!.id)).etat);
  });
  it('remplit le terrain, puis le dit d’une phrase juste', () => {
    let e = avec(etatInitial(), 'grande_serre', 3.1, 1.9);
    let n = 1;
    let fin = '';
    while (n < 40) {
      const r = dupliquerExterieur(e, e.exterieurs[0]!.id);
      if (!r.ok) { fin = refus(r).raison; break; }
      e = r.etat;
      n++;
    }
    verifierInvariants(e);
    expect(n).toBeGreaterThanOrEqual(9);
    expect(fin).toBe('Pas de place libre pour la copie.');
  });
  it('un petit objet se copie toujours tout près', () => {
    const e = avec(etatInitial(), 'buisson', 10, 10);
    const c = dernier(ok(dupliquerExterieur(e, dernier(e).id)).etat);
    expect(Math.hypot(c.x - 10, c.y - 10)).toBeLessThan(1.5);
  });
});

describe('toucher et entourer un grand objet', () => {
  const e = avec(etatInitial(), 'grande_serre', 10, 10, deg(30));
  const serre = dernier(e);
  const cible = { genre: 'exterieur', exterieurId: serre.id } as const;
  const en = (x: number, y: number) => versMonde(serre, p(x, y));
  const touche = (x: number, y: number, tolerance = 1.1) => quoiSous(e, en(x, y), { tolerance }).length > 0;
  it('le contour est son rectangle tourné', () => {
    expect(contourCible(e, cible)).toEqual({ points: empriseObjet(serre), ferme: true });
  });
  it('ses coins répondent, l’herbe à côté non, même en vue large', () => {
    for (const [x, y] of [[-2.95, -1.75], [2.95, 1.75], [2.95, -1.75], [0, 0], [3.2, 0], [0, 2]] as const) expect(touche(x, y), `${x},${y}`).toBe(true);
    for (const [x, y] of [[0, 2.6], [0, -2.6], [3.5, 0], [3.4, 2.2]] as const) expect(touche(x, y, 5), `${x},${y}`).toBe(false);
  });
  it('une lanterne posée dedans passe devant', () => {
    const f = avec(e, 'lanterne_jardin', 10.5, 10);
    expect(quoiSous(f, p(10.45, 10), { tolerance: 0.5 })[0]).toEqual({ genre: 'exterieur', exterieurId: dernier(f).id });
    expect(quoiSous(f, en(-2.5, 1), { tolerance: 0.5 })[0]).toEqual(cible);
  });
  it('petits objets et arbres gardent leur rond', () => {
    for (const type of ['chene', 'buisson', 'panneau']) {
      const f = avec(etatInitial(), type, 10, 10);
      expect(contourCible(f, { genre: 'exterieur', exterieurId: dernier(f).id })!.points).toHaveLength(28);
    }
  });
});

describe('ancienne partie : une serre qui mord sur une maison', () => {
  const b = JSON.parse(serialiser(avec(avecPieces([2, 2, 6, 6]), 'grande_serre', 13, 5)));
  b.exterieurs[0].x = 7.8;
  b.exterieurs[0].y = 4;
  const r = deserialiser(JSON.stringify(b));
  if (!r.ok) throw new Error(r.raison);
  const e = r.etat;
  const cible = { genre: 'exterieur', exterieurId: e.exterieurs[0]!.id } as const;
  it('se saisit, toit ouvert ou fermé, et se sort pas à pas', () => {
    for (const toitsOuverts of [[], ['maison-1']]) expect(quoiSous(e, p(9, 4), { tolerance: 0.5, toitsOuverts })[0]).toEqual(cible);
    expect(quoiSous(e, p(5.2, 4), { tolerance: 0.3, toitsOuverts: ['maison-1'] })[0]).toEqual(cible);
    expect(quoiSous(e, p(5.2, 4), { tolerance: 0.3, toitsOuverts: [] })).toContainEqual(cible);
    for (const x of [8, 8.4, 9, 12]) {
      const s = ok(deplacerExterieur(e, cible.exterieurId, p(x, 4)));
      expect(s.bloque).toBeUndefined();
      expect(s.etat.exterieurs[0]!.x).toBe(x);
    }
  });
});

describe('objets muraux', () => {
  const maison = avecPieces([4, 4, 10, 10]);
  const meuble = (e: EtatJeu, type: string, x: number, y: number, modele = 0) => poserMeuble(e, { type, modele, point: p(x, y), angle: 1 });
  it('trophée et torche murale : au mur, ou refusés', () => {
    const table = ok(meuble(maison, 'table_bois', 7, 7)).etat;
    for (const [type, modele] of [['trophee_chasse', 0], ['trophee_chasse', 2], ['torche', 1]] as const) {
      expect(refus(meuble(table, type, 7, 7, modele)).raison).toBe('Ce meuble s’accroche à un mur : approche-le d’un mur.');
      refus(meuble(etatInitial(), type, 7, 7, modele));
      const e = ok(meuble(maison, type, 7, 4.7, modele)).etat;
      expect(Math.sin(e.meubles[0]!.angle)).toBeCloseTo(0); // dos au mur du haut
      expect(poseMonde(e, e.meubles[0]!).y).toBeLessThan(4.5);
    }
    ok(meuble(maison, 'torche', 7, 7, 0)); // sur pied : libre
    ok(meuble(maison, 'coffre', 7, 7));
  });
  it('se déplacent de mur en mur, ne tournent pas, se copient le long du mur', () => {
    const e = ok(meuble(maison, 'trophee_chasse', 7, 4.5)).etat;
    const { id } = e.meubles[0]!;
    expect(ok(deplacerMeuble(e, id, p(7, 7)))).toMatchObject({ etat: e, bloque: true, avis: expect.stringContaining('mur') });
    expect(ok(deplacerMeuble(e, id, p(9.6, 7))).etat.meubles[0]!.angle).toBeCloseTo(Math.PI / 2);
    expect(ok(tournerMeuble(e, id, 1))).toMatchObject({ etat: e, bloque: true, avis: 'Cet objet est accroché au mur : il ne tourne pas.' });
    const copie = ok(dupliquerMeuble(e, id)).etat.meubles;
    expect(copie[1]!.y).toBeCloseTo(copie[0]!.y);
    expect(Math.abs(copie[1]!.x - copie[0]!.x)).toBeGreaterThan(0.89);
    const pied = ok(meuble(maison, 'torche', 7, 7, 0)).etat;
    refus(changerMeuble(pied, pied.meubles[0]!.id, { modele: 1 }));
  });
  it('tous les objets du dehors `contreMur` exigent une façade', () => {
    const types = Object.entries(MOBILIER).filter(([, f]) => 'contreMur' in f && f.contreMur).map(([k]) => k);
    expect(types.length).toBeGreaterThan(1);
    for (const type of types) {
      for (const [x, y] of [[7, 7], [15, 15]] as const) expect(refus(poser(maison, type, x, y)).raison).toContain('façade');
      const e = avec(maison, type, 7, 3.7);
      const o = dernier(e);
      expect(o.y).toBeCloseTo(4 - 0.135);
      expect(ok(deplacerExterieur(e, o.id, p(15, 15)))).toMatchObject({ etat: e, bloque: true });
      expect(ok(tournerExterieur(e, o.id, 1))).toMatchObject({ etat: e, bloque: true });
      const copie = dernier(ok(dupliquerExterieur(e, o.id)).etat);
      expect(Math.hypot(copie.x - o.x, copie.y - o.y)).toBeGreaterThan(0.4);
      // Sa maison partie, l'enseigne reste modifiable et se raccroche ailleurs.
      const seule = ok(supprimerMaison(e, 'maison-1')).etat;
      expect(dernier(ok(changerExterieur(seule, o.id, { modele: 1 })).etat)).toMatchObject({ x: o.x, modele: 1 });
      expect(deserialiser(serialiser(seule))).toEqual({ ok: true, etat: seule, reparations: [] });
      const partie = ok(deplacerMaison(e, 'maison-1', p(4, 4))).etat;
      // Déplacée, elle emmène l'enseigne avec sa façade.
      expect(dernier(partie)).toMatchObject({ x: expect.closeTo(o.x + 4), y: expect.closeTo(o.y + 4) });
      expect(dernier(ok(deplacerExterieur(partie, o.id, p(12, 7.8))).etat).y).toBeCloseTo(8 - 0.135);
    }
  });
});

it('la boîte d’une serre tournée reste sur le terrain après copie', () => {
  const e = avec(etatInitial(), 'grande_serre', 4, 16, deg(45));
  const b = boite(empriseObjet(dernier(ok(dupliquerExterieur(e, dernier(e).id)).etat))!);
  expect(Math.min(b.x0, b.y0, 20 - b.x1, 20 - b.y1)).toBeGreaterThan(-1e-6);
});
