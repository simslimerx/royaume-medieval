import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { type PlanMaison, type PlanMurs, estConvexe, estEnMurs, placerOuvertures, segmentsMur } from '../../src/modele/plan';
import { accorder } from '../../src/modele/pont';
import { contourSalle, dansPolygone } from '../../src/modele/segments-graphe';
import { segmentDans } from '../../src/modele/geometrie';
import { mursMonde } from '../../src/modele/murs-monde';
import { noyau } from '../../src/modele/regles';
import { creerAlea } from '../../src/rendu/alea';
import { brancher } from './fausse-carte';
import { geler, ok, p, refus, tracerPiece } from './outils';

type Reussi = Extract<M.ResultatMur, { ok: true }>;
const bien = (r: M.ResultatMur): Reussi => {
  if (!r.ok) throw new Error(`refusé : ${r.raison}`);
  for (const a of [r.avis, ...(r.autresAvis ?? [])]) if (a) expect(a).toMatch(/^[A-ZÀ-Ü0-9].*\.$/);
  geler(r.etat);
  return r;
};
const tracer = (e: EtatJeu, pts: readonly [number, number][], o: M.OptionsMur = {}): EtatJeu => pts.slice(1).reduce((s, q, i) => bien(M.poserMur(s, p(...pts[i]!), p(...q), o)).etat, e);
const carre = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const L: [number, number][] = [[2, 2], [6, 2], [6, 7], [11, 7], [11, 11], [2, 11], [2, 2]];
const vide = (graine = 1): EtatJeu => geler(M.etatInitial(graine));
const murs = (m: PlanMaison | undefined): PlanMurs => {
  if (!m || !estEnMurs(m)) throw new Error('pas une maison faite de murs');
  return m;
};
const coinEn = (e: EtatJeu, x: number, y: number): [string, string] => {
  for (const m of M.batis(e)) for (const c of m.coins ?? []) if (Math.hypot(M.versMonde(m, c).x - x, M.versMonde(m, c).y - y) < 0.02) return [m.id, c.id];
  throw new Error(`pas de coin en ${x}, ${y}`);
};
const murEn = (e: EtatJeu, x: number, y: number): [string, string] => {
  const d = (m: PlanMaison, s: { a: { x: number; y: number }; b: { x: number; y: number } }) => {
    const [a, b] = [M.versMonde(m, s.a), M.versMonde(m, s.b)];
    const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2)));
    return Math.hypot(a.x + (b.x - a.x) * t - x, a.y + (b.y - a.y) * t - y);
  };
  const tous = M.batis(e).flatMap((m) => segmentsMur(m).map((s) => ({ m: m.id, id: s.murId!, d: d(m, s) }))).sort((a, b) => a.d - b.d);
  return [tous[0]!.m, tous[0]!.id];
};
/** Tire le mur qui passe par (x, y) jusqu'à (x2, y2). */
const tirerMur = (e: EtatJeu, x: number, y: number, x2: number, y2: number, o = {}) => {
  const [m, id] = murEn(e, x, y);
  return M.deplacerPan(e, m, id, M.distanceMur(e, m, id, p(x2, y2)), o);
};
const pieceEn = (e: EtatJeu, x: number, y: number) => M.pieceSous(e, p(x, y))?.piece;
const surface = (m: PlanMaison): number => m.pieces.reduce((s, q) => s + Math.abs(q.contour.reduce((t, a, i) => t + (a.x * q.contour[(i + 1) % q.contour.length]!.y - q.contour[(i + 1) % q.contour.length]!.x * a.y) / 2, 0)), 0);
const enTravers = (e: EtatJeu): string[] => e.meubles.filter((m) => {
  const pose = M.poseMonde(e, m);
  const { l, h } = M.tailleMeuble(m);
  const c = noyau(pose, pose.angle, l, h);
  return M.batis(e).flatMap(mursMonde).some(([a, b]) => segmentDans(c, a, b, 1e-4));
}).map((m) => m.id);

function verifier(e: EtatJeu, contexte = ''): void {
  const ids = M.tousLesIds(e);
  expect(new Set(ids).size, `identifiants ${contexte}`).toBe(ids.length);
  for (const m of e.maisons) expect(m.pieces.length, contexte).toBeGreaterThan(0);
  for (const m of e.enceintes ?? []) expect(m.pieces.length, contexte).toBe(0);
  for (const m of M.batis(e)) {
    if (!estEnMurs(m)) continue;
    for (const q of m.pieces) expect(estConvexe(q.contour), contexte).toBe(true);
    expect(placerOuvertures(m).length, `ouvertures ${contexte}`).toBe(m.ouvertures.length);
    expect(accorder(m, () => { throw new Error('identifiant neuf inutile'); }).pieces, contexte).toEqual(m.pieces);
  }
  for (const m of e.meubles) expect(m.maisonId, `meuble ${contexte}`).toBe(M.pieceSous(e, M.poseMonde(e, m))?.maison.id ?? null);
  expect(enTravers(e), `meubles en travers ${contexte}`).toEqual([]);
  expect(M.deserialiser(M.serialiser(e)), contexte).toEqual({ ok: true, etat: e, reparations: [] });
}

describe('tirer un coin', () => {
  it('les deux murs suivent, la pièce garde son identité', () => {
    const e = tracer(vide(), carre(4, 4, 10, 8), { sol: 'brique' });
    const r = bien(M.deplacerCoin(e, ...coinEn(e, 10, 8), p(12, 9)));
    expect(r.etat.maisons[0]!.pieces).toMatchObject([{ id: e.maisons[0]!.pieces[0]!.id, sol: 'brique' }]);
    expect(r.arrivee!.point).toEqual(p(12, 9));
    expect(r.bloque).toBeUndefined();
    expect(coinEn(r.etat, 12, 9)).toEqual(coinEn(e, 10, 8));
    verifier(r.etat);
  });

  it('une cloison appuyée sur le mur tourné reste droite et le suit', () => {
    let e = tracer(vide(), carre(4, 4, 12, 8));
    e = tracer(e, [[8, 4], [8, 8]]);
    const r = bien(M.deplacerCoin(e, ...coinEn(e, 12, 8), p(12, 10)));
    // Le mur du bas descend de 8 à 10 : au milieu, il est à 9.
    coinEn(r.etat, 8, 9);
    coinEn(r.etat, 8, 4);
    expect(murs(r.etat.maisons[0]).salles).toHaveLength(2);
    verifier(r.etat);
  });

  it('le bout d’une cloison glisse le long de son mur, sans le plier', () => {
    let e = tracer(vide(), carre(4, 4, 12, 8));
    e = tracer(e, [[8, 4], [8, 8]]);
    const r = bien(M.deplacerCoin(e, ...coinEn(e, 8, 8), p(9.5, 11)));
    coinEn(r.etat, 9.5, 8);
    expect(surface(r.etat.maisons[0]!)).toBeCloseTo(32);
    expect(murs(r.etat.maisons[0]).murs).toHaveLength(7);
    verifier(r.etat);
  });

  it('s’arrête avant de passer de l’autre côté d’un mur, ou refuse avec bloquer : false', () => {
    const e = tracer(vide(), carre(4, 4, 10, 8));
    const r = bien(M.deplacerCoin(e, ...coinEn(e, 10, 8), p(1, 1)));
    expect(r.bloque).toBe(true);
    expect(r.avis).toBe(M.RAISONS_MUR.traverse);
    verifier(r.etat);
    expect(refus(M.deplacerCoin(e, ...coinEn(e, 10, 8), p(1, 1), { bloquer: false })).raison).toBe(M.RAISONS_MUR.traverse);
    expect(M.deplacerCoin(e, ...coinEn(e, 10, 8), p(10, 8))).toMatchObject({ ok: true, etat: e });
    refus(M.deplacerCoin(e, e.maisons[0]!.id, 'coin-perdu', p(1, 1)));
  });

  it('un arbre arrête la pièce qu’on agrandit : elle ne devient pas une cour', () => {
    const e = ok(M.poserExterieur(tracer(vide(), carre(4, 4, 8, 8)), { type: 'chene', point: p(12, 7) })).etat;
    const r = bien(tirerMur(e, 8, 6, 16, 6));
    expect(r.bloque).toBe(true);
    expect(r.etat.maisons).toHaveLength(1);
    expect(M.versMonde(r.etat.maisons[0]!, r.etat.maisons[0]!.pieces[0]!.contour[1]!).x).toBeGreaterThan(8.5);
    verifier(r.etat);
  });

  it('un bout de mur libre tiré jusqu’au premier coin ferme la forme', () => {
    const e = tracer(vide(), [[4, 4], [10, 4], [10, 8], [4, 8], [4, 5]]);
    const r = bien(M.deplacerCoin(e, ...coinEn(e, 4, 5), p(4, 4)));
    expect(r.etat.maisons).toHaveLength(1);
    expect(r.fermees).toHaveLength(1);
    verifier(r.etat);
  });
});

describe('tirer un mur', () => {
  it('garde sa direction, allonge ses voisins, emmène les cloisons, même dans un L', () => {
    let e = tracer(vide(), L);
    e = tracer(e, [[8, 7], [8, 11]]);
    const r = bien(tirerMur(e, 9, 11, 9, 13));
    coinEn(r.etat, 2, 13);
    coinEn(r.etat, 8, 13);
    coinEn(r.etat, 11, 13);
    expect(surface(r.etat.maisons[0]!)).toBeCloseTo(surface(e.maisons[0]!) + 18);
    verifier(r.etat);
  });

  it('tirée, une cloison glisse entre ses deux murs', () => {
    const e = tracer(tracer(vide(), carre(4, 4, 12, 8)), [[8, 4], [8, 8]]);
    const r = bien(tirerMur(e, 8, 6, 10, 6));
    coinEn(r.etat, 10, 4);
    coinEn(r.etat, 10, 8);
    expect(murs(r.etat.maisons[0]).murs).toHaveLength(7);
    // Elle ne sort pas de la maison.
    const s = bien(tirerMur(e, 8, 6, 18, 6));
    expect(s.bloque).toBe(true);
    expect(murs(s.etat.maisons[0]).salles).toHaveLength(2);
    verifier(s.etat);
  });

  it('un mur coupé en deux : une moitié avance, avec un mur de raccord', () => {
    let e = tracer(vide(), carre(4, 4, 12, 8));
    e = bien(M.couperMur(e, ...murEn(e, 8, 8), 0.5)).etat;
    const r = bien(tirerMur(e, 10, 8, 10, 10));
    expect(surface(r.etat.maisons[0]!)).toBeCloseTo(40);
    coinEn(r.etat, 8, 8);
    coinEn(r.etat, 8, 10);
    expect(murs(r.etat.maisons[0]).salles).toHaveLength(1);
    verifier(r.etat);
  });

  it('à un angle où d’autres murs se rejoignent, ils restent en place', () => {
    const e = tracer(tracer(vide(), carre(4, 4, 10, 8)), [[10, 8], [13, 11]], { genre: 'muret' });
    const r = bien(tirerMur(e, 7, 8, 7, 9.5));
    coinEn(r.etat, 10, 8);
    coinEn(r.etat, 10, 9.5);
    coinEn(r.etat, 13, 11);
    expect(surface(r.etat.maisons[0]!)).toBeCloseTo(33);
    verifier(r.etat);
  });

  it('une porte reste à sa place quand son mur s’allonge, un meuble dépassé revient dans sa pièce', () => {
    let e = tracer(vide(), carre(4, 4, 12, 8));
    e = ok(M.poserOuvertureAuPoint(e, 'porte', p(6, 4), 0.3)).etat;
    e = ok(M.poserMeuble(e, { type: 'coffre', point: p(11, 6) })).etat;
    const r = bien(tirerMur(e, 12, 6, 9, 6));
    const m = r.etat.maisons[0]!;
    expect(M.versMonde(m, placerOuvertures(m)[0]!.centre).x).toBeCloseTo(6);
    expect(m.ouvertures[0]!.id).toBe(e.maisons[0]!.ouvertures[0]!.id);
    expect(M.poseMonde(r.etat, r.etat.meubles[0]!).x).toBeLessThan(9);
    expect(r.etat.meubles[0]!.maisonId).toBe(m.id);
    verifier(r.etat);
  });

  it('tiré contre la maison voisine, il s’y relie ; il ne la traverse pas', () => {
    let e = tracer(vide(), carre(2, 4, 6, 8), { toit: 'tuiles' });
    e = tracer(e, carre(9, 3, 16, 9));
    const r = bien(tirerMur(e, 6, 6, 9, 6));
    expect(r.etat.maisons).toHaveLength(1);
    expect(murs(r.etat.maisons[0]).salles).toHaveLength(2);
    verifier(r.etat);
    expect(refus(tirerMur(e, 6, 6, 12, 6, { bloquer: false })).raison).toMatch(/chevaucherait/);
  });
});

describe('matériau et hauteur', () => {
  it('un seul mur, ou toute la maison', () => {
    const e = tracer(tracer(vide(), carre(4, 4, 12, 8)), [[8, 4], [8, 8]]);
    const r = bien(M.changerMateriauMur(e, e.maisons[0]!.id, 'pierre', murEn(e, 6, 4)[1]));
    // Le mur entier, par-dessus la cloison.
    expect(murs(r.etat.maisons[0]).murs.filter((m) => m.materiau === 'pierre')).toHaveLength(2);
    verifier(r.etat);
    const s = bien(M.changerMateriauMur(r.etat, e.maisons[0]!.id, 'pierre'));
    expect(murs(s.etat.maisons[0]).murs.every((m) => m.materiau === 'pierre')).toBe(true);
    expect(M.changerMateriauMur(s.etat, e.maisons[0]!.id, 'pierre')).toMatchObject({ ok: true, etat: s.etat });
    refus(M.changerMateriauMur(e, e.maisons[0]!.id, 'papier'));
  });

  it('un mur devenu muret ouvre la pièce, et la referme ; il perd ses fenêtres et garde sa porte', () => {
    let e = tracer(vide(), carre(4, 4, 12, 8), { sol: 'brique' });
    e = ok(M.poserOuvertureAuPoint(e, 'fenetre', p(6, 4), 0.3)).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', p(10, 4), 0.3)).etat;
    const r = bien(M.changerGenreMur(e, ...murEn(e, 8, 4), 'muret'));
    expect(r.avis).toBe('Cette maison n’est plus fermée.');
    expect(r.autresAvis).toEqual(['Une fenêtre n’avait plus de place, elle est retirée.']);
    expect(r.etat.enceintes![0]!.ouvertures.map((o) => o.type)).toEqual(['porte']);
    const s = bien(M.changerGenreMur(r.etat, ...murEn(r.etat, 8, 4), null));
    expect(s.etat.maisons[0]!.pieces).toMatchObject([{ id: e.maisons[0]!.pieces[0]!.id, sol: 'brique' }]);
    verifier(s.etat);
  });

  it('le sol d’une pièce en L, par n’importe lequel de ses morceaux', () => {
    const e = tracer(vide(), L);
    const [, morceau] = e.maisons[0]!.pieces;
    const r = ok(M.changerSol(e, e.maisons[0]!.id, morceau!.id, 'marbre'));
    expect(r.etat.maisons[0]!.pieces.every((q) => q.sol === 'marbre')).toBe(true);
    const s = ok(M.changerMur(r.etat, e.maisons[0]!.id, morceau!.id, 'pierre'));
    expect(murs(s.etat.maisons[0]).murs.every((m) => m.materiau === 'pierre')).toBe(true);
    verifier(s.etat);
  });
});

describe('bouger, tourner, copier un bâti entier', () => {
  const meuble = (): EtatJeu => ok(M.poserMeuble(tracer(vide(), L, { toit: 'tuiles' }), { type: 'table_bois', point: p(4, 9) })).etat;

  it('une maison en L, avec ses meubles', () => {
    const e = meuble();
    const id = e.maisons[0]!.id;
    const r = ok(M.deplacerMaison(e, id, p(3, 4)));
    expect(r.cible).toEqual({ genre: 'maison', maisonId: id });
    expect(M.poseMonde(r.etat, r.etat.meubles[0]!)).toMatchObject({ x: 7, y: 13 });
    expect(r.etat.meubles).toBe(e.meubles);
    verifier(r.etat);
    const loin = ok(M.deplacerMaison(e, id, p(50, 0)));
    expect([loin.bloque, loin.avis]).toEqual([true, 'La pièce sort du terrain.']);
    expect(M.versMonde(loin.etat.maisons[0]!, p(0, 0)).x).toBeGreaterThan(10);
    const t = ok(M.tournerMaison(e, id, 0.5));
    expect(t.etat.maisons[0]!.angle).toBeCloseTo(0.5);
    expect(M.centreMaison(t.etat.maisons[0]!).x).toBeCloseTo(M.centreMaison(e.maisons[0]!).x);
    verifier(t.etat);
  });

  it('une copie porte ses meubles, avec des identifiants neufs', () => {
    const e = ok(M.deplacerMaison({ ...meuble(), terrain: { largeur: 60, hauteur: 60, graine: 1 } }, 'maison-1', p(1, 1))).etat;
    const r = ok(M.dupliquerMaison(e, e.maisons[0]!.id));
    expect(r.etat.maisons).toHaveLength(2);
    expect(r.etat.meubles[1]!.maisonId).toBe(r.etat.maisons[1]!.id);
    expect(surface(r.etat.maisons[1]!)).toBeCloseTo(surface(e.maisons[0]!));
    verifier(r.etat);
  });

  it('une enceinte se bouge, se tourne, se copie et se supprime', () => {
    const e = tracer(vide(), carre(3, 3, 8, 7), { genre: 'muret' });
    const id = e.enceintes![0]!.id;
    const r = ok(M.deplacerMaison(e, id, p(2, 2)));
    coinEn(r.etat, 5, 5);
    const t = ok(M.tournerMaison(r.etat, id, Math.PI / 2));
    coinEn(t.etat, 5.5, 4.5);
    const c = ok(M.dupliquerMaison(t.etat, id));
    expect(c.etat.enceintes).toHaveLength(2);
    verifier(c.etat);
    expect(ok(M.supprimerMaison(ok(M.supprimerMaison(c.etat, id)).etat, c.etat.enceintes![1]!.id)).etat.enceintes).toBeUndefined();
  });

  it('une maison rouverte emmène ses meubles, et reste telle quelle', () => {
    const e = meuble();
    const o = bien(M.supprimerMur(e, ...murEn(e, 2, 6))).etat;
    const id = o.enceintes![0]!.id;
    const r = ok(M.deplacerMaison(o, id, p(3, 4)));
    expect(r.etat.meubles[0]).toMatchObject({ maisonId: null, x: 7, y: 13 });
    expect(r.etat.enceintes![0]!.souvenirs).toEqual(o.enceintes![0]!.souvenirs);
    verifier(r.etat);
    expect(ok(M.changerToit(r.etat, id, 'ardoise')).etat.enceintes![0]!.toit).toBe('ardoise');
  });

  it('contre une voisine, mur contre mur, elles se réunissent ; par-dessus, non', () => {
    let e: EtatJeu = { ...vide(), terrain: { largeur: 40, hauteur: 40, graine: 1 } };
    e = tracer(e, L, { toit: 'tuiles' });
    e = tracer(e, carre(20, 3, 24, 7));
    const [l, c] = e.maisons as [PlanMaison, PlanMaison];
    const r = ok(M.deplacerMaison(e, c.id, p(-14, -1)));
    expect(r.etat.maisons).toMatchObject([{ id: l.id, toit: 'tuiles' }]);
    expect(r.avis).toBe('Les deux maisons n’en font plus qu’une, sous le même toit.');
    expect(murs(r.etat.maisons[0]).salles).toHaveLength(2);
    verifier(r.etat);
    expect(refus(M.deplacerMaison(e, c.id, p(-17, 0), { bloquer: false })).raison).toMatch(/chevaucherait/);
    refus(M.deplacerMaison(e, c.id, p(-10, 5), { bloquer: false }));
  });

  it('un meuble du jardin s’écarte, un arbre arrête', () => {
    let e = tracer({ ...vide(), terrain: { largeur: 40, hauteur: 40, graine: 1 } }, L);
    e = ok(M.poserMeuble(e, { type: 'banc', point: p(16.2, 9) })).etat;
    const r = ok(M.deplacerMaison(e, e.maisons[0]!.id, p(5, 0)));
    expect(r.avis).toMatch(/rangé juste à côté/);
    verifier(r.etat);
    e = ok(M.poserExterieur(e, { type: 'chene', point: p(18, 9) })).etat;
    expect(ok(M.deplacerMaison(e, e.maisons[0]!.id, p(12, 0))).bloque).toBe(true);
  });

  it('une maison d’avant les murs ne traverse pas une enceinte', () => {
    const e = ok(tracerPiece(tracer(vide(), [[10, 2], [10, 18]]), p(3, 5), p(7, 9))).etat;
    const r = ok(M.deplacerMaison(e, e.maisons[0]!.id, p(5, 0)));
    expect(r.bloque).toBe(true);
    expect(refus(tracerPiece(e, p(8, 12), p(13, 16))).raison).toBe('Cette maison chevaucherait la maison voisine.');
  });
});

describe('plans', () => {
  const garder = (e: EtatJeu, id: string) => {
    const r = M.enregistrerPlan([], e, id, 'Mon plan');
    if (!r.ok) throw new Error(r.raison);
    expect(M.deserialiserPlans(M.serialiserPlans(r.plans))).toEqual({ ok: true, valeur: r.plans });
    return r.plans[0]!;
  };
  it('une enceinte se garde comme plan et se repose', () => {
    const e = tracer(vide(), carre(3, 3, 9, 7), { genre: 'muret', mur: 'pierre' });
    const plan = garder(e, e.enceintes![0]!.id);
    expect(plan.maison.pieces).toEqual([]);
    expect(M.contoursPlan(plan, p(10, 10))[0]).toEqual([p(7, 8), p(13, 8), p(13, 12), p(7, 12)]);
    const r = ok(M.poserPlan(vide(), plan, p(10, 10)));
    expect(r.etat.enceintes).toHaveLength(1);
    coinEn(r.etat, 7, 8);
    verifier(r.etat);
  });
  it('un plan en L se colle à une maison voisine', () => {
    const plan = garder(tracer(vide(), L), 'maison-1');
    const e = tracer({ ...vide(), terrain: { largeur: 40, hauteur: 40, graine: 1 } }, carre(2, 2, 10, 14));
    // Le plan fait 9 × 9 : son bord gauche vient sur le mur de droite de la maison.
    const r = ok(M.poserPlan(e, plan, p(14.5, 8)));
    expect(r.etat.maisons).toHaveLength(1);
    verifier(r.etat);
  });
});

describe('le reste du jeu respecte les murs libres', () => {
  const enclos = (): EtatJeu => tracer(vide(), [[10, 2], [10, 18]]);
  it('objets et clôtures', () => {
    const e = enclos();
    const r = ok(M.poserExterieur(e, { type: 'chene', point: p(10.1, 8) }));
    expect(Math.abs(r.etat.exterieurs[0]!.x - 10)).toBeGreaterThan(0.2);
    expect(refus(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [p(5, 5), p(15, 5)] })).raison).toBe('Le tracé traverse un mur.');
    ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [p(5, 5), p(10, 5)] }));
  });
  it('un meuble se cale à côté du mur, du côté où on le pose', () => {
    for (const x of [9.9, 10.1]) {
      const r = ok(M.poserMeuble(enclos(), { type: 'table_bois', point: p(x, 8) })).etat;
      expect(Math.sign(r.meubles[0]!.x - 10)).toBe(Math.sign(x - 10));
      verifier(r);
    }
  });
  it('un meuble tient à cheval sur la découpe d’une pièce en L', () => {
    const e = tracer(vide(), L);
    const [q, r] = e.maisons[0]!.pieces;
    const commun = q!.contour.filter((c) => r!.contour.some((x) => Math.hypot(c.x - x.x, c.y - x.y) < 1e-6));
    const c = M.versMonde(e.maisons[0]!, p((commun[0]!.x + commun[1]!.x) / 2, (commun[0]!.y + commun[1]!.y) / 2));
    const s = ok(M.poserMeuble(e, { type: 'table_bois', point: c })).etat;
    expect(M.poseMonde(s, s.meubles[0]!)).toMatchObject(c);
    verifier(s);
    // Mais pas à cheval sur un mur.
    const t = ok(M.poserMeuble(e, { type: 'table_bois', point: p(5.9, 4) })).etat;
    expect(M.poseMonde(t, t.meubles[0]!).x).toBeLessThan(5.6);
  });
  it('on ne rend pas le terrain sous une enceinte', () => {
    brancher();
    const neuve = M.nouvellePartieCarte({ taille: 'petite', graine: 5 });
    const libre = (() => {
      for (let y = 82; y < 116; y++) for (let x = 82; x < 112; x++) {
        const r = M.poserMur(neuve, p(x, y), p(x + 5, y));
        if (r.ok) return { e: r.etat, x, y };
      }
      throw new Error('rien de libre');
    })();
    const cases = [{ x: 80, y: libre.y }, { x: 81, y: libre.y }];
    ok(M.rendreTerrain(libre.e, cases));
    const jusque = Array.from({ length: libre.x + 3 - 80 }, (_, i) => [{ x: 80 + i, y: libre.y }, { x: 80 + i, y: libre.y - 1 }]).flat();
    expect(refus(M.rendreTerrain(libre.e, jusque)).raison).toBe('Quelque chose est posé sur cette partie du terrain.');
  });
});

describe('au hasard', () => {
  it.each([1, 2, 3, 5, 6, 8, 9, 138, 157, 253, 273])('200 gestes de toutes sortes gardent une partie saine (graine %i)', { timeout: 120000 }, (graine) => {
    const a = creerAlea(graine);
    let e: EtatJeu = geler({ ...M.etatInitial(graine), terrain: { largeur: 30, hauteur: 30, graine } });
    const demi = (): number => Math.round(a.entre(0, 30) * 2) / 2;
    const faits = new Map<string, number>();
    for (let k = 0; k < 200; k++) {
      const batis = M.batis(e);
      const m = batis.length ? murs(a.choix(batis)) : null;
      const coin = () => (m && a.chance(0.6) ? M.versMonde(m, a.choix(m.coins)) : p(demi(), demi()));
      const pas = (n: number) => p(a.entre(-n, n), a.entre(-n, n));
      const poser = () => { const d = coin(); const f = a.chance(0.5) ? coin() : p(d.x + Math.round(a.entre(-6, 6)), d.y + Math.round(a.entre(-6, 6))); return M.poserMur(e, d, f, { mur: a.choix(['bois', 'pierre']), ...(a.chance(0.08) && { genre: 'muret' as const }) }); };
      const gestes: Record<string, () => M.ResultatDetaille> = {
        poser, poser2: poser, poser3: poser, poser4: poser,
        forme: () => { const [x, y, l, h] = [demi(), demi(), a.entier(3, 8), a.entier(3, 8)]; let s: EtatJeu = e; for (const [q, r] of [[p(x, y), p(x + l, y)], [p(x + l, y), p(x + l, y + h)], [p(x + l, y + h), p(x, y + h)], [p(x, y + h), p(x, y)]] as const) { const t = M.poserMur(s, q, r); if (!t.ok) return t; s = t.etat; } return { ok: true, etat: s }; },
        ...(m && {
          coin: () => { const c = a.choix(m.coins); const w = M.versMonde(m, c); const d = pas(3); return M.deplacerCoin(e, m.id, c.id, p(w.x + d.x, w.y + d.y), { bloquer: a.chance(0.7) }); },
          pan: () => M.deplacerPan(e, m.id, a.choix(m.murs).id, a.entre(-3, 3), { bloquer: a.chance(0.7) }),
          oter: () => M.supprimerMur(e, m.id, a.choix(m.murs).id),
          couper: () => M.couperMur(e, m.id, a.choix(m.murs).id, a.suivant()),
          genre: () => M.changerGenreMur(e, m.id, a.choix(m.murs).id, a.choix(['muret' as const, null, null])),
          materiau: () => M.changerMateriauMur(e, m.id, a.choix(['bois', 'pierre', 'marbre']), a.chance(0.6) ? a.choix(m.murs).id : undefined),
          bouger: () => M.deplacerMaison(e, m.id, pas(6), { bloquer: a.chance(0.7) }),
          tourner: () => M.tournerMaison(e, m.id, a.entre(-1, 1), { bloquer: a.chance(0.7) }),
          copier: () => (batis.length < 6 ? M.dupliquerMaison(e, m.id) : M.supprimerMaison(e, m.id)),
        }),
        meuble: () => M.poserMeuble(e, { type: a.choix(['table_bois', 'chaise', 'coffre', 'lit_bois']), point: p(demi(), demi()), angle: a.entre(-2, 2) }),
        arbre: () => (e.exterieurs.length < 6 ? M.poserExterieur(e, { type: 'chene', point: p(demi(), demi()) }) : M.supprimerExterieur(e, a.choix(e.exterieurs).id)),
        porte: () => M.poserOuvertureAuPoint(e, a.choix(['porte', 'fenetre']), p(demi(), demi()), 1),
      };
      const nom = a.choix(Object.keys(gestes));
      const contexte = `graine ${graine}, pas ${k}, ${nom}`;
      let r: M.ResultatDetaille;
      try { r = gestes[nom]!(); } catch (x) { throw new Error(`${contexte} : ${String((x as Error).stack).slice(0, 600)}`); }
      if (!r.ok) {
        expect(r.raison, contexte).toMatch(/\.$/);
        continue;
      }
      if (r.etat === e) continue;
      geler(r.etat);
      verifier(r.etat, contexte);
      // Un geste qui bouge une maison ne perd aucun meuble.
      if (!['meuble', 'copier'].includes(nom)) expect(r.etat.meubles.length, contexte).toBe(e.meubles.length);
      faits.set(nom, (faits.get(nom) ?? 0) + 1);
      e = r.etat;
    }
    expect(faits.size).toBeGreaterThan(9);
  });
});

it('contourSalle et dansPolygone restent d’accord avec les pièces après un geste', () => {
  const e = tracer(vide(), L);
  const r = bien(tirerMur(e, 6, 4, 8, 4)).etat;
  const m = murs(r.maisons[0]);
  expect(dansPolygone(contourSalle(m, m.salles[0]!), M.versLocal(m, p(7, 4)))).toBe(true);
  expect(pieceEn(r, 7, 4)).toBeDefined();
});
