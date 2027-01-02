import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as C from '../../src/modele/chantier-etages';
import type { ResultatDetaille } from '../../src/modele/resultat';
import { avecPieces, geler, ok, p } from './outils';

const fait = (r: ResultatDetaille): EtatJeu => geler(ok(r).etat);
const non = (r: ResultatDetaille): string => { if (r.ok) throw new Error('Aurait dû être refusé'); return r.raison; };
const murs = (e: EtatJeu, mur: string): EtatJeu => geler({ ...e, maisons: e.maisons.map((m) => M.changerMateriauMur(e, m.id, mur)).map((r) => ok(r).etat.maisons[0]!) });
/** 8 × 6, de torchis ou de pierre. */
const maison = (mur = 'pierre'): EtatJeu => murs(geler(avecPieces([3, 3, 11, 9])), mur);
const id = (e: EtatJeu): string => e.maisons[0]!.id;
const etage = (e: EtatJeu, n: M.Niveau = 1): EtatJeu => fait(C.ajouterNiveau(e, id(e), n));

describe('ajouter un niveau', () => {
  it('un étage est aussi grand que le bas ; un grenier tient sans étage ; des noms tous neufs', () => {
    const e = etage(maison());
    expect(M.niveauxDe(e.maisons[0]!)).toEqual([0, 1]);
    expect(M.tientDessus(e.maisons[0]!, 1)).toBe(true);
    const ids = M.tousLesIds(e);
    expect(new Set(ids).size).toBe(ids.length);
    expect(M.niveauxDe(etage(maison(), M.GRENIER).maisons[0]!)).toEqual([0, 3]);
    expect(M.niveauxDe(etage(etage(e, 2), M.GRENIER).maisons[0]!)).toEqual([0, 1, 2, 3]);
  });
  it('torchis, bois et colombage ne portent qu’un étage ; la pierre, deux ; pas de troisième sans deuxième', () => {
    for (const mur of ['torchis', 'bois', 'colombages']) { const e = etage(maison(mur)); expect(non(C.ajouterNiveau(e, id(e), 2))).toBe(C.RAISONS_ETAGE.leger); etage(e, M.GRENIER); }
    for (const mur of ['pierre', 'brique', 'pierre_taille', 'marbre']) etage(etage(maison(mur)), 2);
    const e = maison();
    expect(non(C.ajouterNiveau(e, id(e), 2))).toBe(C.RAISONS_ETAGE.dabord);
    expect(non(C.ajouterNiveau(etage(e), id(e), 1))).toBe(C.RAISONS_ETAGE.deja);
    expect(non(C.ajouterNiveau(e, id(e), -1))).toContain('sous-sol');
  });
  it('l’enregistrement garde tout, et la relecture ne répare rien', () => {
    let e = etage(etage(maison()), M.GRENIER);
    e = fait(C.poserLiaison(e, 0, { forme: 'echelle', richesse: 2, point: p(5, 5) }));
    e = fait(C.poserLucarne(e, p(7, 8)));
    const r = M.deserialiser(M.serialiser(e));
    expect(r.ok && r.etat.maisons).toEqual(e.maisons);
  });
  it('on n’ôte pas un niveau meublé, ni celui qui en porte un autre', () => {
    let e = etage(etage(maison()), 2);
    expect(non(C.retirerNiveau(e, id(e), 1))).toBe(C.RAISONS_ETAGE.dessus);
    const vue = ok(M.poserMeuble(C.vueOutils(e, 2), { type: 'lit_planches', point: p(5, 5) })).etat;
    e = fait(C.rendreOutils(e, 2, vue));
    expect(non(C.retirerNiveau(e, id(e), 2))).toBe(C.RAISONS_ETAGE.meubles);
    e = geler({ ...e, meubles: [] });
    e = fait(C.retirerNiveau(fait(C.retirerNiveau(e, id(e), 2)), id(e), 1));
    expect(e.maisons[0]!.etages).toBeUndefined();
  });
});

describe('échelles et escaliers', () => {
  it('une échelle traverse tous les niveaux au même endroit, et suit ceux que l’on ajoute ou que l’on ôte', () => {
    let e = fait(C.poserLiaison(etage(maison()), 0, { forme: 'echelle', richesse: 1, point: p(5, 5) }));
    expect(e.maisons[0]!.liaisons).toMatchObject([{ de: 0, vers: 1 }]);
    e = etage(e, M.GRENIER);
    expect(e.maisons[0]!.liaisons).toMatchObject([{ de: 0, vers: 3 }]);
    expect(C.niveauxDeLiaison(e.maisons[0]!, e.maisons[0]!.liaisons![0]!)).toEqual([0, 1, 3]);
    e = fait(C.retirerNiveau(e, id(e), M.GRENIER));
    expect(e.maisons[0]!.liaisons).toMatchObject([{ de: 0, vers: 1 }]);
  });
  it('deux escaliers ne se superposent jamais, même à des niveaux différents', () => {
    let e = etage(etage(maison()), 2);
    e = fait(C.poserLiaison(e, 0, { forme: 'droit', richesse: 3, point: p(5, 6), angle: 0 }));
    expect(non(C.poserLiaison(e, 1, { forme: 'droit', richesse: 3, point: p(5, 6), angle: 0 }).ok ? { ok: false, raison: C.fauteLiaison(e, e.maisons[0]!, { ...e.maisons[0]!.liaisons![0]!, id: 'x', de: 1, vers: 2 })! } : { ok: false, raison: '' })).toBe(C.RAISONS_ETAGE.superpose);
    for (const x of fait(C.poserLiaison(e, 1, { forme: 'rond', richesse: 5, double: true, point: p(5, 6) })).maisons[0]!.liaisons!) expect(C.fauteLiaison(e, e.maisons[0]!, x, x.id)).toBeNull();
  });
  it('le double ne se prend que du niveau 5 ; sans étage, on refuse en une phrase', () => {
    const e = etage(maison());
    expect(fait(C.poserLiaison(e, 0, { forme: 'droit', richesse: 4, double: true, point: p(5, 6) })).maisons[0]!.liaisons![0]!.double).toBeUndefined();
    expect(fait(C.poserLiaison(e, 0, { forme: 'droit', richesse: 5, double: true, point: p(5, 6) })).maisons[0]!.liaisons![0]!.double).toBe(true);
    expect(non(C.poserLiaison(maison(), 0, { forme: 'echelle', richesse: 1, point: p(5, 5) }))).toBe(C.RAISONS_ETAGE.seul);
  });
  it('un meuble, en haut ou en bas, garde sa place', () => {
    const e = etage(ok(M.poserMeuble(maison(), { type: 'lit_planches', point: p(5, 6) })).etat);
    const x = fait(C.poserLiaison(e, 0, { forme: 'echelle', richesse: 1, point: p(5, 6) })).maisons[0]!.liaisons![0]!;
    expect(Math.hypot(x.x - (5 - e.maisons[0]!.x), x.y - (6 - e.maisons[0]!.y))).toBeGreaterThan(0.2);
  });
});

describe('lucarnes et balcon', () => {
  it('le jeu en met si le joueur n’en pose pas ; aucune sans étage', () => {
    expect(C.lucarnesVues(maison().maisons[0]!)).toEqual([]);
    expect(non(C.poserLucarne(maison(), p(7, 8)))).toBe(C.RAISONS_ETAGE.lucarne);
    const e = etage(maison(), M.GRENIER);
    expect(C.lucarnesVues(e.maisons[0]!).length).toBeGreaterThan(1);
    const f = fait(C.poserLucarne(e, p(7, 8)));
    expect(C.lucarnesVues(f.maisons[0]!)).toBe(f.maisons[0]!.lucarnes);
    expect(non(C.poserLucarne(f, p(7.3, 8)))).toBe(C.RAISONS_ETAGE.lucarnes);
  });
  /** Une galerie à poteaux de 8 × 3 au sud de la maison. */
  const galerie = (): EtatJeu => {
    let e = maison();
    for (const [a, b] of [[p(3, 9), p(3, 12)], [p(3, 12), p(11, 12)], [p(11, 12), p(11, 9)]] as const) e = ok(M.poserMur(e, a, b, { genre: 'poteaux' })).etat;
    return geler(e);
  };
  const plancher = (e: EtatJeu, x0 = 3, x1 = 11, y1 = 12): ReturnType<typeof C.rendreOutils> => {
    const cases = Array.from({ length: (x1 - x0) * 2 * (y1 - 9) * 2 }, (_, i) => ({ x: x0 * 2 + (i % ((x1 - x0) * 2)), y: 18 + Math.floor(i / ((x1 - x0) * 2)) }));
    return C.rendreOutils(e, 1, ok(M.peindreSol(C.vueOutils(e, 1), cases, 'bois')).etat);
  };
  it('des poteaux, puis un sol par-dessus : c’est un balcon ; l’étage, lui, ne couvre pas la galerie', () => {
    const e = etage(galerie());
    expect(e.maisons).toHaveLength(1);
    expect(M.etageDe(e.maisons[0]!, 1)!.pieces.map((q) => q.contour.length)).toEqual([4]);
    expect(C.partCouverte(e.maisons[0]!, 0)).toBeCloseTo(48 / 72, 6);
    const b = fait(plancher(e));
    expect(C.balconsDe(b.maisons[0]!)[0]!.cases).toHaveLength(96);
    expect(C.partCouverte(b.maisons[0]!, 0)).toBeCloseTo(1, 6);
    // Un aller et retour par les outils ne change rien.
    expect(fait(C.rendreOutils(b, 1, C.vueOutils(b, 1))).maisons).toEqual(b.maisons);
    const r = M.deserialiser(M.serialiser(b));
    expect(r.ok && r.etat.maisons).toEqual(b.maisons);
  });
  it('tout entier hors des poteaux, on refuse ; un banc tient sur le balcon ; l’escalier du dehors y monte', () => {
    const e = etage(galerie());
    expect(non(plancher(e, 13, 15))).toBe(C.RAISONS_ETAGE.poteaux);
    // Un trait qui dépasse garde ce qui est sur les poteaux.
    expect(C.balconsDe(fait(plancher(e, 3, 11, 13)).maisons[0]!)[0]!.cases).toHaveLength(96);
    let b = fait(plancher(e));
    b = fait(C.rendreOutils(b, 1, ok(M.poserMeuble(C.vueOutils(b, 1), { type: 'tabouret', point: p(5, 10.5) })).etat));
    expect(b.meubles).toMatchObject([{ auNiveau: 1, maisonId: id(b) }]);
    b = fait(C.poserLiaison(b, 0, { forme: 'droit', richesse: 3, point: p(7, 13.6) }));
    expect(b.maisons[0]!.liaisons).toMatchObject([{ dehors: true, de: 0, vers: 1 }]);
    expect(non(C.poserLiaison(e, 0, { forme: 'droit', richesse: 3, point: p(7, 2) }))).toBe(C.RAISONS_ETAGE.sortie);
  });
});
