import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { rendreOutils } from '../../src/modele/balcon-pose';
import * as C from '../../src/modele/chantier-etages';
import type { ResultatDetaille } from '../../src/modele/resultat';
import { surfaceSol } from '../../src/modele/sols-dedans';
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
    expect(non(C.ajouterNiveau(e, id(e), -2))).toBe(C.RAISONS_ETAGE.dabordSous);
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
    e = fait(rendreOutils(e, 2, vue));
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
  it('le double ne se prend que du niveau 5 ; hors d’une maison, on refuse en une phrase', () => {
    const e = etage(maison());
    expect(fait(C.poserLiaison(e, 0, { forme: 'droit', richesse: 4, double: true, point: p(5, 6) })).maisons[0]!.liaisons![0]!.double).toBeUndefined();
    expect(fait(C.poserLiaison(e, 0, { forme: 'droit', richesse: 5, double: true, point: p(5, 6) })).maisons[0]!.liaisons![0]!.double).toBe(true);
    expect(non(C.poserLiaison(maison(), 0, { forme: 'echelle', richesse: 1, point: p(1, 1) }))).toBe(C.RAISONS_ETAGE.seul);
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
  const plancher = (e: EtatJeu, x0 = 3, x1 = 11, y1 = 12): ReturnType<typeof rendreOutils> => {
    const cases = Array.from({ length: (x1 - x0) * 2 * (y1 - 9) * 2 }, (_, i) => ({ x: x0 * 2 + (i % ((x1 - x0) * 2)), y: 18 + Math.floor(i / ((x1 - x0) * 2)) }));
    return rendreOutils(e, 1, ok(M.peindreSol(C.vueOutils(e, 1), cases, 'bois')).etat);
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
    expect(fait(rendreOutils(b, 1, C.vueOutils(b, 1))).maisons).toEqual(b.maisons);
    const r = M.deserialiser(M.serialiser(b));
    expect(r.ok && r.etat.maisons).toEqual(b.maisons);
  });
  it('tout entier hors des poteaux, on refuse ; un banc tient sur le balcon ; l’escalier du dehors y monte', () => {
    const e = etage(galerie());
    expect(non(plancher(e, 13, 15))).toBe(C.RAISONS_ETAGE.poteaux);
    // Un trait qui dépasse de moins d’un mètre garde ce qui est sur les poteaux.
    expect(C.balconsDe(fait(plancher(e, 3, 11, 12.5)).maisons[0]!)[0]!.cases).toHaveLength(96);
    let b = fait(plancher(e));
    b = fait(rendreOutils(b, 1, ok(M.poserMeuble(C.vueOutils(b, 1), { type: 'tabouret', point: p(5, 10.5) })).etat));
    expect(b.meubles).toMatchObject([{ auNiveau: 1, maisonId: id(b) }]);
    b = fait(C.poserLiaison(b, 0, { forme: 'droit', richesse: 3, point: p(7, 13.6) }));
    expect(b.maisons[0]!.liaisons).toMatchObject([{ dehors: true, de: 0, vers: 1 }]);
    expect(non(C.poserLiaison(e, 0, { forme: 'droit', richesse: 3, point: p(7, 2) }))).toBe(C.RAISONS_ETAGE.sortie);
  });
});

describe('un étage commencé par son escalier', () => {
  const monter = (e: EtatJeu, n = 0, forme: 'echelle' | 'droit' = 'echelle', mene?: C.Destination): EtatJeu => fait(C.poserLiaison(e, n, { forme, richesse: 3, point: p(5, 6), angle: 0, ...(mene && { mene }) }));
  const plan = (e: EtatJeu): M.PlanMaison => e.maisons[0]!;
  const etageChoisi = (): EtatJeu => monter(maison());
  const grenierChoisi = (e = maison()): EtatJeu => monter(e, 0, 'echelle', 'grenier');
  const rendu = (e: EtatJeu): void => { const r = M.deserialiser(M.serialiser(e)); expect(r.ok && [r.etat.maisons, r.reparations]).toEqual([e.maisons, []]); };
  /** Trace ces murs, de coin en coin, et les rend. */
  const tracer = (e: EtatJeu, n: M.Niveau, l: readonly (readonly [number, number])[]): ResultatDetaille => {
    let v = C.vueOutils(e, n);
    for (let i = 1; i < l.length; i++) { const r = M.poserMur(v, p(...l[i - 1]!), p(...l[i]!), { mur: 'pierre', sol: 'bois' }); if (!r.ok) return r; v = r.etat; }
    return rendreOutils(e, n, v);
  };
  const peindre = (e: EtatJeu, n: M.Niveau, x0: number, y0: number, x1: number, y1: number): ResultatDetaille => rendreOutils(e, n, ok(M.peindreSol(C.vueOutils(e, n), Array.from({ length: (x1 - x0) * (y1 - y0) * 4 }, (_, i) => ({ x: x0 * 2 + (i % ((x1 - x0) * 2)), y: y0 * 2 + Math.floor(i / ((x1 - x0) * 2)) })), 'pierre')).etat);

  it('l’escalier qui monte commence le niveau ; rien n’y compte encore, et tout se garde', () => {
    for (const forme of ['echelle', 'droit'] as const) {
      const e = monter(maison(), 0, forme);
      expect(plan(e).etages).toEqual([M.etageCommence(1, 'etage')]);
      expect(plan(e).liaisons).toMatchObject([{ de: 0, vers: 1 }]);
      expect([M.estCommence(plan(e), 1), C.sommetDe(plan(e)), C.partCouverte(plan(e), 0), C.lucarnesVues(plan(e))]).toEqual([true, 0, 0, []]);
      rendu(e);
      // Un tour par les outils, en haut comme en bas, n'y change rien.
      for (const n of [1] as const) expect(fait(rendreOutils(e, n, C.vueOutils(e, n))).maisons).toEqual(e.maisons);
      // L'escalier ôté, il ne reste rien du niveau vide.
      expect(plan(fait(C.retirerLiaison(e, id(e), plan(e).liaisons![0]!.id)))).toEqual(plan(maison()));
    }
  });
  it('étage : le sol d’abord, puis les murs ; la pièce fermée, il compte, et le sol peint est le sien', () => {
    let e = etageChoisi();
    e = fait(peindre(e, 1, 3, 3, 11, 9));
    expect([M.estCommence(plan(e), 1), M.tientDessus(plan(e), 1), C.partCouverte(plan(e), 0)]).toEqual([true, true, 0]);
    rendu(e);
    e = fait(tracer(e, 1, [[3, 3], [8, 3], [8, 9]]));
    expect([M.estCommence(plan(e), 1), M.etageDe(plan(e), 1)!.murs.length, M.etageDe(plan(e), 1)!.dalles!.length]).toEqual([true, 2, 1]);
    rendu(e);
    expect(fait(rendreOutils(e, 1, C.vueOutils(e, 1))).maisons).toEqual(e.maisons);
    e = fait(tracer(e, 1, [[8, 9], [3, 9], [3, 3]]));
    const haut = M.etageDe(plan(e), 1)!;
    expect([M.estCommence(plan(e), 1), haut.commence, haut.pieces.length]).toEqual([false, undefined, 1]);
    // Cinq mètres sur six de pierre ; pas de terrasse sur le reste.
    expect(surfaceSol(M.planDuNiveau(plan(e), 1)!, 'pierre')).toBeCloseTo(30, 6);
    expect(C.partCouverte(plan(e), 0)).toBeCloseTo(30 / 48, 6);
    expect(plan(e).liaisons).toHaveLength(1);
    rendu(e);
  });
  it('la première pièce doit contenir l’escalier ; hors de la maison, ni mur ni sol', () => {
    const e = etageChoisi();
    expect(non(tracer(e, 1, [[8, 3], [11, 3], [11, 9], [8, 9], [8, 3]]))).toBe(C.RAISONS_ETAGE.arrivee);
    expect(non(tracer(e, 1, [[3, 3], [13, 3]]))).toContain('ne dépasse pas');
    expect(peindre(e, 1, 13, 3, 15, 5).ok).toBe(false);
  });
  it('« Comme en bas » : les murs et les fenêtres du dessous, et le sol déjà peint', () => {
    let e = fait(peindre(etageChoisi(), 1, 3, 3, 5, 5));
    e = fait(C.commeEnBas(e, id(e), 1));
    const haut = M.etageDe(plan(e), 1)!;
    expect([haut.commence, haut.pieces.length, haut.murs.map((m) => m.materiau)]).toEqual([undefined, 1, ['pierre', 'pierre', 'pierre', 'pierre']]);
    expect(surfaceSol(M.planDuNiveau(plan(e), 1)!, 'pierre')).toBeCloseTo(4, 6);
    expect(plan(e).liaisons).toHaveLength(1);
    const ids = M.tousLesIds(e);
    expect(new Set(ids).size).toBe(ids.length);
    rendu(e);
  });
  it('grenier : poser le sol, c’est tout ; un seul espace sous le toit, sans mur à tracer, et le toit du bas reste', () => {
    let e = grenierChoisi(murs(geler(avecPieces([3, 3, 8, 9], [8, 3, 11, 9])), 'pierre'));
    expect(plan(e).etages).toEqual([M.etageCommence(M.GRENIER, 'grenier')]);
    expect(plan(e).liaisons).toMatchObject([{ de: 0, vers: M.GRENIER }]);
    rendu(e);
    const avant = new Set(M.tousLesIds(e));
    e = fait(peindre(e, 3, 3, 3, 4, 4));
    expect([M.estCommence(plan(e), 3), C.partCouverte(plan(e), 0), M.etageDe(plan(e), 3)!.pieces.length]).toEqual([false, 0, 1]);
    expect(surfaceSol(M.planDuNiveau(plan(e), 3)!, 'pierre')).toBeCloseTo(48, 6);
    expect(plan(e).liaisons).toHaveLength(1);
    const ids = M.tousLesIds(e);
    expect([new Set(ids).size, [...avant].every((x) => ids.includes(x))]).toEqual([ids.length, true]);
    expect(rendreOutils(e, 3, ok(M.poserMeuble(C.vueOutils(e, 3), { type: 'tabouret', point: p(9, 4) })).etat).ok).toBe(true);
    rendu(e);
    expect(peindre(grenierChoisi(), 3, 13, 3, 15, 5).ok).toBe(false);
  });
  it('« Il mène où ? » : chaque réponse impossible a sa raison ; un niveau qui existe déjà, l’escalier y mène, tout simplement', () => {
    const R = C.RAISONS_ETAGE;
    const ou = (e: EtatJeu, n: number): (string | null)[] => { const d = C.destinations(plan(e), n); return [d.etage, d.grenier]; };
    expect(ou(maison(), 0)).toEqual([null, null]);
    const bois = etage(maison('torchis'));
    expect([ou(bois, 0), ou(bois, 1)]).toEqual([[null, R.plusHaut], [R.leger, null]]);
    expect(M.niveauxDe(plan(monter(bois, 1)))).toEqual([0, 1, 3]);
    expect(non(C.poserLiaison(bois, 1, { forme: 'echelle', richesse: 3, point: p(5, 6), mene: 'etage' }))).toBe(R.leger);
    const pierre = etage(maison());
    expect(plan(monter(pierre, 1, 'droit', 'etage')).etages!.at(-1)).toEqual(M.etageCommence(2, 'etage'));
    expect(ou(etage(pierre, 2), 2)).toEqual([R.deux, null]);
    const combles = etage(maison(), M.GRENIER);
    expect([ou(combles, 0), ou(combles, 3)]).toEqual([[null, null], [R.haut, R.haut]]);
    expect(plan(monter(combles, 0, 'echelle', 'grenier')).etages).toEqual(plan(combles).etages);
    expect(ou(etageChoisi(), 1)).toEqual([R.ferme, R.ferme]);
    expect(plan(monter(pierre)).liaisons).toMatchObject([{ de: 0, vers: 1 }]);
  });
  it('deux maisons réunies, une maison copiée : l’étage commencé suit', () => {
    const e = fait(peindre(etageChoisi(), 1, 3, 3, 5, 5));
    const c = ok(M.dupliquerMaison(e, id(e), p(0, 7))).etat;
    expect(c.maisons.map((m) => [m.etages![0]!.commence, m.etages![0]!.dalles?.length, m.liaisons!.length])).toEqual([['etage', 1, 1], ['etage', 1, 1]]);
    // Un mur ôté en bas : l'étage ne tiendrait plus.
    const mur = plan(e).murs![0]!.id;
    expect(M.supprimerMur(e, id(e), mur).ok).toBe(false);
  });
  it('deux maisons que l’on réunit : l’étage de l’une, celui que l’autre commence ; rien ne tombe, l’escalier reste', () => {
    let e = geler(avecPieces([3, 3, 8, 9], [10, 3, 15, 9]));
    const [a, b] = e.maisons.map((m) => m.id) as [string, string];
    const relier = (x: EtatJeu): EtatJeu => fait(M.poserMur(x, p(8, 4), p(10, 4)) as ResultatDetaille);
    e = fait(C.poserLiaison(e, 0, { forme: 'echelle', richesse: 3, point: p(12, 6) }));
    e = fait(peindre(e, 1, 10, 3, 12, 5));
    // Les deux commencés, ou l'une finie : dans les deux cas l'état se garde.
    for (const x of [relier(e), relier(fait(C.ajouterNiveau(e, a, 1)))]) {
      expect(x.maisons).toHaveLength(1);
      expect([M.tientDessus(plan(x), 1), plan(x).liaisons!.length]).toEqual([true, 1]);
      rendu(x);
    }
    expect(M.etageDe(plan(relier(e)), 1)!.commence).toBe('etage');
    expect(M.etageDe(plan(relier(fait(C.ajouterNiveau(e, a, 1)))), 1)).not.toHaveProperty('commence');
    expect(b).not.toBe(a);
  });
  it('un étage sous un grenier : le grenier reste où il est tant que l’étage ne le porte pas tout entier, puis monte avec le toit', () => {
    let e = grenierChoisi();
    e = fait(peindre(e, 3, 3, 3, 4, 4));
    e = fait(rendreOutils(e, 3, ok(M.poserMeuble(C.vueOutils(e, 3), { type: 'coffre', point: p(9, 4) })).etat));
    const vieux = M.etageDe(plan(e), 3);
    e = fait(C.poserLiaison(e, 0, { forme: 'droit', richesse: 3, point: p(9, 7), mene: 'etage' }));
    expect(M.niveauxDe(plan(e))).toEqual([0, 1, 3]);
    expect(plan(e).liaisons!.map((x) => [x.forme, x.de, x.vers])).toEqual([['echelle', 0, 3], ['droit', 0, 1]]);
    expect([M.appuiDe(plan(e), 3), M.tientDessus(plan(e), 3)]).toEqual([0, true]);
    rendu(e);
    // Une pièce trop petite : l'étage reste commencé, rien ne bouge.
    const petit = fait(tracer(e, 1, [[3, 3], [11, 3], [11, 8], [3, 8], [3, 3]]));
    expect([M.estCommence(plan(petit), 1), M.etageDe(plan(petit), 1)!.pieces.length, C.partCouverte(plan(petit), 0), M.appuiDe(plan(petit), 3)]).toEqual([true, 1, 0, 0]);
    rendu(petit);
    expect(fait(rendreOutils(petit, 1, C.vueOutils(petit, 1))).maisons).toEqual(petit.maisons);
    const grand = fait(C.commeEnBas(e, id(e), 1));
    expect([M.estCommence(plan(grand), 1), M.appuiDe(plan(grand), 3), M.tientDessus(plan(grand), 3), C.partCouverte(plan(grand), 0)]).toEqual([false, 1, true, 1]);
    // L'échelle traverse jusqu'au grenier ; ce qu'il garde n'a pas bougé.
    expect(plan(grand).liaisons!.map((x) => [x.forme, x.de, x.vers])).toEqual([['echelle', 0, 3], ['droit', 0, 1]]);
    expect([M.etageDe(plan(grand), 3), grand.meubles]).toEqual([vieux, e.meubles]);
    rendu(grand);
  });
});
