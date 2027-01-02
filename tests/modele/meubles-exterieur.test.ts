import { describe, expect, it } from 'vitest';
import {
  type Chaine, avancerChaine, changerExterieur, changerMeuble, changerTrace, creerTraceObjet, deplacerExterieur, deplacerMeuble, deplacerTrace, dupliquerExterieur, dupliquerMeuble, dupliquerTrace, lisserTrace,
  pieceDuMeuble, poserExterieur, poserMeuble, poseMonde, supprimerExterieur, supprimerMeuble, supprimerTrace, tournerExterieur, tournerMaison, tournerMeuble } from '../../src/modele';
import type { EtatJeu } from '../../src/jeu/contrat';
import { distance } from '../../src/modele/geometrie';
import { creerAlea } from '../../src/rendu/alea';
import type { Vec } from '../../src/rendu/contrat';
import { troncons } from '../../src/rendu/exterieur/parcours';
import { avecPieces, geler, maison, ok, p, refus, verifierInvariants } from './outils';

const base = (): EtatJeu => geler(avecPieces([2, 2, 7, 6], [7, 2, 10, 6]));
const dernier = (e: EtatJeu) => e.meubles[e.meubles.length - 1]!;

describe('meubles', () => {
  it('lâché dans une maison de biais, il s’y rattache dans son repère', () => {
    const e0 = ok(tournerMaison(base(), 'maison-1', 0.5)).etat;
    const e = ok(poserMeuble(e0, { type: 'table_bois', modele: 1, point: p(5.2, 3.6), angle: 0.8 })).etat;
    const m = dernier(e);
    expect(m).toMatchObject({ maisonId: 'maison-1', modele: 1, angle: expect.closeTo(0.3) });
    expect(poseMonde(e, m)).toEqual({ x: expect.closeTo(5.2), y: expect.closeTo(3.6), angle: expect.closeTo(0.8) });
    expect(pieceDuMeuble(e, m.id)).toMatchObject({ maisonId: 'maison-1' });
  });
  it('passe d’une pièce à l’autre, puis dehors', () => {
    let e = ok(poserMeuble(base(), { type: 'souche', point: p(4, 4) })).etat;
    const { id } = dernier(e);
    const [a, b] = maison(e).pieces;
    expect(pieceDuMeuble(e, id)!.pieceId).toBe(a!.id);
    e = ok(deplacerMeuble(e, id, p(8.5, 4))).etat;
    expect(pieceDuMeuble(e, id)!.pieceId).toBe(b!.id);
    e = ok(deplacerMeuble(e, id, p(15, 15))).etat;
    expect(dernier(e)).toMatchObject({ maisonId: null, x: 15, y: 15 });
    expect(pieceDuMeuble(e, id)).toBeNull();
    verifierInvariants(e);
  });
  it('ne traverse ni un mur ni le bord du terrain : il se range au plus près', () => {
    let e = ok(poserMeuble(base(), { type: 'table_bois', point: p(2.1, 4) })).etat;
    expect(poseMonde(e, dernier(e)).x).toBeCloseTo(2.85);
    e = ok(deplacerMeuble(e, dernier(e).id, p(1.9, 4))).etat;
    expect(dernier(e)).toMatchObject({ maisonId: null, x: expect.closeTo(1.15, 3) });
    e = ok(deplacerMeuble(e, dernier(e).id, p(25, 19.9))).etat;
    expect(dernier(e)).toMatchObject({ x: expect.closeTo(19.1), y: expect.closeTo(19.55) });
  });
  it('refuse un meuble trop grand pour la pièce', () => {
    const e = avecPieces([2, 2, 3.2, 6]);
    expect(refus(poserMeuble(e, { type: 'baquet', point: p(2.6, 4), angle: Math.PI / 4 })).raison).toContain('mur');
    ok(poserMeuble(e, { type: 'baquet', point: p(2.6, 4) }));
  });
  it('tourne librement, et s’écarte du mur s’il le faut', () => {
    let e = ok(poserMeuble(base(), { type: 'table_bois', point: p(4, 2.4) })).etat;
    e = ok(tournerMeuble(e, dernier(e).id, Math.PI / 2)).etat;
    expect(poseMonde(e, dernier(e))).toMatchObject({ y: expect.closeTo(2.85), angle: expect.closeTo(Math.PI / 2) });
  });
  it('deux meubles peuvent se chevaucher', () => {
    let e = ok(poserMeuble(base(), { type: 'tapis', point: p(4, 4) })).etat;
    e = ok(poserMeuble(e, { type: 'table_bois', point: p(4, 4) })).etat;
    e = ok(poserMeuble(e, { type: 'bougie', point: p(4, 4) })).etat;
    expect(e.meubles).toHaveLength(3);
  });
  it('change de modèle ; seuls les tapis changent de taille et de couleur', () => {
    let e = ok(poserMeuble(base(), { type: 'tapis', point: p(4, 4), l: 3, h: 2, teinte: '#a33' })).etat;
    e = ok(changerMeuble(e, dernier(e).id, { l: 2.5, teinte: '#33a', modele: 2 })).etat;
    expect(dernier(e)).toMatchObject({ l: 2.5, h: 2, teinte: '#33a', modele: 2 });
    e = ok(poserMeuble(e, { type: 'coffre', point: p(4, 4) })).etat;
    expect(refus(changerMeuble(e, dernier(e).id, { l: 2 })).raison).toContain('tapis');
    refus(changerMeuble(e, dernier(e).id, { modele: 7 }));
    refus(poserMeuble(e, { type: 'meuble_inconnu', point: p(4, 4) }));
    refus(poserMeuble(e, { type: 'coffre', point: p(NaN, 4) }));
  });
  it('se duplique et se supprime', () => {
    let e = ok(poserMeuble(base(), { type: 'coffre', point: p(4, 4) })).etat;
    const { id } = dernier(e);
    e = ok(dupliquerMeuble(e, id)).etat;
    expect(distance(e.meubles[0]!, e.meubles[1]!)).toBeCloseTo(1);
    e = ok(dupliquerMeuble(e, id, p(0, 1))).etat;
    expect(new Set(e.meubles.map((m) => m.id)).size).toBe(3);
    expect(ok(supprimerMeuble(e, id)).etat.meubles).toHaveLength(2);
    refus(supprimerMeuble(e, 'x'));
  });
});

describe('objets d’extérieur', () => {
  it('se posent, tournent, changent, se copient, se suppriment', () => {
    let e = ok(poserExterieur(base(), { type: 'chene', point: p(15, 15) })).etat;
    const { id } = e.exterieurs[0]!;
    e = ok(deplacerExterieur(e, id, p(14, 12))).etat;
    e = ok(tournerExterieur(e, id, 1)).etat;
    e = ok(changerExterieur(e, id, { modele: 2, echelle: 9 })).etat;
    expect(e.exterieurs[0]).toMatchObject({ x: 14, y: 12, angle: 1, modele: 2, echelle: 1.5 });
    e = ok(dupliquerExterieur(e, id)).etat;
    expect(e.exterieurs).toHaveLength(2);
    expect(ok(supprimerExterieur(e, id)).etat.exterieurs).toHaveLength(1);
    refus(poserExterieur(e, { type: 'haie', point: p(5, 5) }));
    refus(changerExterieur(e, id, { modele: 8 }));
  });
  it('un arbre lâché dans une maison se range dehors, contre elle', () => {
    const e = ok(poserExterieur(base(), { type: 'chene', point: p(2.5, 4) })).etat;
    expect(e.exterieurs[0]!.x).toBeLessThan(1.7);
    const bord = ok(poserExterieur(base(), { type: 'lampadaire', point: p(30, -4) })).etat.exterieurs[0]!;
    expect(bord.x).toBeLessThan(20);
    expect(bord.y).toBeGreaterThan(0);
  });
});

const doigt = (coins: Vec[], bruit = 0.03, graine = 1): Vec[] => {
  const a = creerAlea(graine);
  return coins.slice(1).flatMap((b, i) => {
    const de = coins[i]!;
    const n = Math.ceil(distance(de, b) / 0.04);
    return Array.from({ length: n }, (_, k) => p(de.x + ((b.x - de.x) * k) / n + a.entre(-bruit, bruit), de.y + ((b.y - de.y) * k) / n + a.entre(-bruit, bruit)));
  });
};

describe('lisser un tracé', () => {
  it('une ligne tremblée redevient droite', () => {
    const { trace, ferme } = lisserTrace(doigt([p(2, 2), p(10, 3)]));
    expect(trace).toHaveLength(2);
    expect(ferme).toBe(false);
  });
  it('garde les coins francs', () => {
    for (let g = 1; g < 20; g++) {
      const coins = [p(2, 2), p(8, 2), p(8, 7), p(3, 9)];
      const { trace } = lisserTrace(doigt(coins, 0.03, g));
      expect(trace, `graine ${g}`).toHaveLength(4);
      trace.forEach((v, i) => expect(distance(v, coins[i]!)).toBeLessThan(0.15));
    }
  });
  it('une courbe reste douce, à points espacés', () => {
    const arc = Array.from({ length: 200 }, (_, i) => p(10 + 5 * Math.cos((i / 199) * 3), 8 + 5 * Math.sin((i / 199) * 3)));
    const brut = arc.map((v, i) => p(v.x + 0.02 * Math.sin(i * 7), v.y + 0.02 * Math.cos(i * 5)));
    const { trace } = lisserTrace(brut);
    expect(trace.length).toBeLessThan(45);
    for (let i = 1; i < trace.length; i++) expect(distance(trace[i]!, trace[i - 1]!)).toBeGreaterThan(0.3);
    for (const v of trace) expect(Math.abs(distance(v, p(10, 8)) - 5)).toBeLessThan(0.08);
    expect(troncons(trace, false)).toHaveLength(1); // aucun coin parasite pour le dessin
  });
  it('se ferme en revenant au départ : carré et cercle', () => {
    const carre = lisserTrace(doigt([p(4, 4), p(9, 4), p(9, 9), p(4, 9), p(4, 4.3)]));
    expect(carre.ferme).toBe(true);
    expect(carre.trace).toHaveLength(4);
    const cercle = lisserTrace(Array.from({ length: 150 }, (_, i) => p(8 + 3 * Math.cos(i / 24), 8 + 3 * Math.sin(i / 24))));
    expect(cercle.ferme).toBe(true);
    expect(troncons(cercle.trace, true)).toHaveLength(1);
    expect(lisserTrace(doigt([p(4, 4), p(9, 4), p(9, 9), p(4, 9), p(4, 4.3)]), { ferme: false }).ferme).toBe(false);
  });
  it('supporte les entrées dégénérées', () => {
    for (const pts of [[], [p(1, 1)], [p(1, 1), p(1, 1)], [p(1, 1), p(NaN, 2)], [p(1, 1), p(1.05, 1), p(1, 1)]]) expect(() => lisserTrace(pts)).not.toThrow();
    const { trace } = lisserTrace([p(1, 1), p(4, 1)]);
    expect(trace).toEqual([p(1, 1), p(4, 1)]);
  });
});

describe('tracés', () => {
  const cloture = (e: EtatJeu, ...points: Vec[]) => creerTraceObjet(e, { type: 'cloture_piquets', points });
  it('se crée, se déplace, change, se copie, se supprime', () => {
    let e = ok(cloture(base(), p(2, 12), p(8, 12), p(8, 16))).etat;
    const { id } = e.traces[0]!;
    e = ok(deplacerTrace(e, id, p(1, 1))).etat;
    expect(e.traces[0]!.trace[0]).toEqual({ x: expect.closeTo(3), y: expect.closeTo(13) });
    e = ok(changerTrace(e, id, { modele: 1, ferme: true })).etat;
    expect(e.traces[0]).toMatchObject({ modele: 1, ferme: true });
    e = ok(dupliquerTrace(e, id)).etat;
    expect(e.traces).toHaveLength(2);
    expect(ok(supprimerTrace(e, id)).etat.traces).toHaveLength(1);
    refus(changerTrace(e, id, { modele: 5 }));
  });
  it('une vigne ne se déplace pas ; elle se copie et s’arrache', () => {
    const e = ok(creerTraceObjet(base(), { type: 'rang_vigne', points: [p(2, 12), p(8, 12)] })).etat;
    const { id } = e.traces[0]!;
    expect(refus(deplacerTrace(e, id, p(1, 1))).raison).toBe('Une vigne ne se déplace pas : arrache-la et replante-la.');
    ok(dupliquerTrace(e, id));
    expect(ok(supprimerTrace(e, id)).etat.traces).toEqual([]);
  });
  it('deux rangs de vigne ne partagent pas la même terre ; ils se croisent, se suivent et se longent à un mètre', () => {
    const vigne = (e: EtatJeu, ...points: Vec[]) => creerTraceObjet(e, { type: 'rang_vigne', points });
    const e = ok(vigne(base(), p(2, 12), p(8, 12))).etat;
    const non = /Une vigne pousse déjà là/;
    expect(refus(vigne(e, p(2, 12), p(8, 12))).raison).toMatch(non);
    expect(refus(vigne(e, p(8, 12), p(2, 12))).raison).toMatch(non);
    expect(refus(vigne(e, p(5, 12), p(11, 12))).raison).toMatch(non);
    expect(refus(vigne(e, p(2, 12.3), p(8, 12.3))).raison).toMatch(non);
    expect(refus(vigne(e, p(9, 14), p(2, 14), p(2, 14.3), p(9, 14.3))).raison).toMatch(non);
    ok(vigne(e, p(2, 13), p(8, 13)));
    ok(vigne(e, p(5, 10), p(5, 14)));
    ok(vigne(e, p(8, 12), p(11, 12)));
    ok(vigne(ok(supprimerTrace(e, e.traces[0]!.id)).etat, p(2, 12), p(8, 12)));
    // Au doigt, trait par trait : retracer un morceau ou le milieu ne fait pas un second rang ; prolonger, si.
    const trait = (de: Vec, a: Vec) => avancerChaine(e, { outil: { genre: 'trace', type: 'rang_vigne' }, points: [de] } as Chaine, a);
    expect(refus(trait(p(2, 12), p(5, 12))).raison).toMatch(non);
    expect(refus(trait(p(4, 12), p(6, 12))).raison).toMatch(non);
    expect(refus(trait(p(8, 12), p(5, 12))).raison).toMatch(non);
    ok(trait(p(8, 12), p(10, 12)));
    // Une clôture, elle, peut toujours longer une vigne.
    ok(cloture(e, p(2, 12.3), p(8, 12.3)));
  });
  it('ne traverse pas une maison, mais peut s’appuyer sur son mur', () => {
    const r = refus(cloture(base(), p(4, 0.5), p(4, 9)));
    expect(r.raison).toBe('Le tracé traverse une maison.');
    expect(r.zone).toHaveLength(2);
    ok(cloture(base(), p(4, 6), p(4, 12)));
    refus(cloture(base(), p(12, 12), p(12.1, 12)));
  });
  it('se bloque au bord et contre une maison', () => {
    const e = ok(cloture(base(), p(2, 12), p(8, 12))).etat;
    const r = ok(deplacerTrace(e, e.traces[0]!.id, p(0, 20)));
    expect(r.bloque).toBe(true);
    expect(r.etat.traces[0]!.trace[0]!.y).toBeCloseTo(20, 2);
    refus(deplacerTrace(e, e.traces[0]!.id, p(0, -7), { bloquer: false }));
  });
});
