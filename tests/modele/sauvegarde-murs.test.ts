import parties from './anciennes-parties.json';
import { describe, expect, it } from 'vitest';
import { devisMaison } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import { creerVillage } from '../../src/jeu/interface/essai/village';
import { climatPour, generateur } from '../../src/carte';
import * as M from '../../src/modele';
import { panDe } from '../../src/modele/graphe';
import { type PlanMaison, type PlanMurs, estEnMurs, placerOuvertures, segmentsMur } from '../../src/modele/plan';
import { accorder } from '../../src/modele/pont';
import { creerAlea } from '../../src/rendu/alea';
import { geler, ok, p, refus, tracerPiece } from './outils';

const bien = (r: M.ResultatMur): Extract<M.ResultatMur, { ok: true }> => {
  if (!r.ok) throw new Error(`refusé : ${r.raison}`);
  return r;
};
const tracer = (e: EtatJeu, pts: readonly [number, number][], o: M.OptionsMur = {}): EtatJeu =>
  pts.slice(1).reduce((s, q, i) => bien(M.poserMur(s, p(...pts[i]!), p(...q), o)).etat, e);
const lire = (texte: string): { etat: EtatJeu; reparations: string[] } => {
  const r = M.deserialiser(texte);
  if (!r.ok) throw new Error(r.raison);
  return r;
};
const L: [number, number][] = [[2, 2], [6, 2], [6, 7], [12, 7], [12, 12], [2, 12], [2, 2]];
/** Une partie riche : un L coupé par une cloison, un muret, une demi-cloison, une cour, une maison rouverte, un enclos. */
function riche(): EtatJeu {
  let e = tracer(M.etatInitial(3), L, { mur: 'pierre', toit: 'tuiles', sol: 'brique' });
  e = tracer(e, [[8, 7], [8, 12]]);
  e = tracer(e, [[2, 5], [4, 5]]);
  e = tracer(e, [[12, 8], [15, 8], [15, 11], [12, 11]], { genre: 'muret', mur: 'pierre' });
  e = ok(M.poserExterieur(e, { type: 'chene', point: p(16.5, 3.5) })).etat;
  e = tracer(e, [[14, 1], [19, 1], [19, 6], [14, 6], [14, 1]]);
  e = tracer(e, [[8, 1], [11, 1], [11, 4], [8, 4], [8, 1]], { sol: 'bois', toit: 'ardoise' });
  const maison = M.pieceSous(e, p(9, 2))!.maison as PlanMurs;
  const est = segmentsMur(maison).find((s) => M.versMonde(maison, s.a).x === 11 && M.versMonde(maison, s.b).x === 11)!;
  e = bien(M.supprimerMur(e, maison.id, est.murId!)).etat;
  e = ok(M.poserMeuble(e, { type: 'table_bois', point: p(4, 9) })).etat;
  return geler(e);
}
const enVersion2 = (e: EtatJeu): string => M.serialiser(e).replace('"version":3', '"version":2');
const brut = (e: EtatJeu) => JSON.parse(M.serialiser(e)) as { maisons: Record<string, unknown>[]; enceintes: Record<string, unknown>[]; [k: string]: unknown };

describe('une partie d’avant les murs', () => {
  it('se convertit sans rien perdre, et se relit ensuite à l’identique', { timeout: 60000 }, async () => {
    M.brancherCarte(generateur, climatPour);
    const e = await creerVillage();
    expect(e.maisons.length).toBeGreaterThan(5);
    const { etat, reparations } = lire(enVersion2(e));
    expect(reparations).toEqual([]);
    expect(etat.maisons.every((m) => estEnMurs(m))).toBe(true);
    expect(etat.maisons.map((m) => [m.id, m.x, m.y, m.angle, m.toit, m.graine])).toEqual(e.maisons.map((m) => [m.id, m.x, m.y, m.angle, m.toit, m.graine]));
    etat.maisons.forEach((m, i) => {
      const vieux = e.maisons[i]!;
      expect(m.pieces.map((q) => [q.id, q.sol, q.mur])).toEqual(vieux.pieces.map((q) => [q.id, q.sol, q.mur]));
      expect(placerOuvertures(m).map((o) => [o.ouverture.id, o.ouverture.style])).toEqual(placerOuvertures(vieux).map((o) => [o.ouverture.id, o.ouverture.style]));
      expect(devisMaison(m).surface).toBeCloseTo(devisMaison(vieux).surface, 6);
    });
    expect([etat.meubles, etat.exterieurs, etat.traces, etat.carte]).toEqual([e.meubles, e.exterieurs, e.traces, e.carte]);
    expect(lire(M.serialiser(etat))).toEqual({ ok: true, etat, reparations: [] });
  });

  it('une partie d’aujourd’hui se relit telle quelle, maisons en pièces comprises', () => {
    const e = ok(tracerPiece(M.etatInitial(), p(2, 2), p(6, 6))).etat;
    expect(lire(M.serialiser(e)).etat).toEqual(e);
    expect(M.mettreEnMurs(e).maisons.every((m) => estEnMurs(m))).toBe(true);
    const m = M.mettreEnMurs(e);
    expect(M.mettreEnMurs(m)).toBe(m);
  });
});

describe('aller-retour', () => {
  it('garde tout : pièce en L, muret, cour, maison rouverte, meubles, portes', () => {
    let e = riche();
    expect(e.enceintes!.length).toBeGreaterThan(1);
    expect(M.batis(e).some((m) => m.souvenirs)).toBe(true);
    expect(M.batis(e).some((m) => m.salles!.some((s) => s.cour))).toBe(true);
    // Une porte dans un enclos, ouverte.
    const m = e.enceintes!.find((x) => x.souvenirs) as PlanMurs;
    const porte = { id: 'ouverture-900', type: 'porte' as const, pieceId: '', cote: 0, position: 0.5, largeur: 1, murId: m.murs[0]!.id, surMur: 0.5, libre: true as const };
    e = { ...e, compteur: 900, enceintes: e.enceintes!.map((x) => (x === m ? accorder({ ...m, ouvertures: [porte] }, () => 'x') : x)), portes: {} };
    expect(lire(M.serialiser(e))).toEqual({ ok: true, etat: e, reparations: [] });
  });

  it('n’écrit que ce qui fait foi', () => {
    const b = brut(riche());
    expect(b.version).toBe(3);
    for (const m of [...b.maisons, ...b.enceintes]) expect([m['pieces'], Array.isArray(m['murs'])]).toEqual([undefined, true]);
  });

  it('un meuble à cheval sur la découpe d’une pièce en L ne bouge pas à la relecture', () => {
    const e = tracer(M.etatInitial(), L);
    const [m] = e.maisons as [PlanMaison];
    const [q, r] = m.pieces;
    // Le milieu du bord commun aux deux morceaux.
    const commun = q!.contour.filter((c) => r!.contour.some((x) => Math.hypot(c.x - x.x, c.y - x.y) < 1e-6));
    const c = p((commun[0]!.x + commun[1]!.x) / 2, (commun[0]!.y + commun[1]!.y) / 2);
    const avec: EtatJeu = { ...e, compteur: 900, meubles: [{ id: 'meuble-900', type: 'table_bois', modele: 0, graine: 1, maisonId: m.id, ...c, angle: 0.3 }] };
    expect(lire(M.serialiser(avec))).toEqual({ ok: true, etat: avec, reparations: [] });
  });

  it.each([1, 2, 3, 4, 5, 6])('des murs au hasard (graine %i)', { timeout: 60000 }, (graine) => {
    const a = creerAlea(graine);
    let e = M.etatInitial(graine);
    const demi = (): number => Math.round(a.entre(0, 20) * 2) / 2;
    let relues = 0;
    for (let k = 0; k < 120; k++) {
      const batis = M.batis(e) as readonly PlanMurs[];
      const m = batis.length ? a.choix(batis) : null;
      const coin = () => (m && a.chance(0.6) ? M.versMonde(m, a.choix(m.coins)) : p(a.chance(0.7) ? demi() : a.entre(0, 20), demi()));
      const t = a.suivant();
      const r = !m || t < 0.7 ? M.poserMur(e, coin(), coin(), { mur: a.choix(['bois', 'pierre']), ...(a.chance(0.1) && { genre: 'muret' as const }) })
        : t < 0.8 ? M.supprimerMur(e, m.id, a.choix(m.murs).id)
          : t < 0.85 ? M.couperMur(e, m.id, a.choix(m.murs).id, a.suivant())
            : t < 0.93 ? M.poserMeuble(e, { type: a.choix(['table_bois', 'chaise', 'coffre']), point: p(demi(), demi()) })
              : M.poserOuvertureAuPoint(e, a.choix(['porte', 'fenetre']), p(demi(), demi()), 1);
      if (!r.ok || r.etat === e) continue;
      // Un meuble du jardin posé en travers d'un mur libre n'est pas encore refusé (M8).
      if (r.etat.meubles.length > e.meubles.length && r.etat.meubles[r.etat.meubles.length - 1]!.maisonId === null) continue;
      e = geler(r.etat);
      relues++;
      expect(lire(M.serialiser(e)), `graine ${graine}, pas ${k}`).toEqual({ ok: true, etat: e, reparations: [] });
    }
    expect(relues).toBeGreaterThan(15);
  });
});

describe('sauvegarde abîmée', () => {
  /** Abîme la sauvegarde, la relit, et vérifie que ce qui en sort est sain. */
  const abimer = (f: (m: Record<string, unknown> & { coins: Record<string, unknown>[]; murs: Record<string, unknown>[]; salles: Record<string, unknown>[] }) => void) => {
    const b = brut(geler(tracer(M.etatInitial(), [[2, 2], [8, 2], [8, 6], [2, 6], [2, 2]], { sol: 'brique' })));
    f(b.maisons[0] as never);
    const r = lire(JSON.stringify(b));
    expect(r.reparations.length).toBeGreaterThan(0);
    expect(lire(M.serialiser(r.etat))).toEqual({ ok: true, etat: r.etat, reparations: [] });
    return r.etat;
  };
  it('un mur sans coin, un coin illisible ou hors du terrain : la maison s’ouvre, le reste est gardé', () => {
    expect(abimer((m) => { m.murs[0]!['a'] = 'coin-perdu'; }).enceintes).toHaveLength(1);
    expect(abimer((m) => { m.coins[0]!['x'] = null; }).enceintes![0]!.murs!.length).toBeLessThan(4);
    expect(abimer((m) => { m.coins[0]!['x'] = 5000; }).enceintes).toHaveLength(1);
  });
  it('des salles perdues ou fausses se refont depuis les murs', () => {
    expect(abimer((m) => { m.salles[0]!['murs'] = ['x', 'y', 'z']; }).maisons[0]!.pieces).toHaveLength(1);
    expect(abimer((m) => { delete (m as Record<string, unknown>)['salles']; }).maisons[0]!.pieces).toMatchObject([{ sol: 'terre_battue' }]);
  });
  it('matériaux inconnus, identifiants en double, plus aucun mur', () => {
    expect(abimer((m) => { m.murs[1]!['materiau'] = 'papier'; m.salles[0]!['sol'] = 'nuage'; }).maisons[0]!.pieces).toMatchObject([{ sol: 'terre_battue', mur: 'bois' }]);
    abimer((m) => { m.murs[1]!['id'] = m.murs[0]!['id']; });
    const e = abimer((m) => { m.murs.splice(0); });
    expect([e.maisons, e.enceintes]).toEqual([[], undefined]);
  });
  it('deux maisons au même endroit : la seconde est retirée', () => {
    const b = brut(tracer(M.etatInitial(), L));
    b.maisons.push({ ...b.maisons[0]!, id: 'maison-99' });
    expect(lire(JSON.stringify(b)).etat.maisons).toHaveLength(1);
  });
});

describe('plans personnels', () => {
  const garder = (e: EtatJeu, maisonId: string) => {
    const r = M.enregistrerPlan([], e, maisonId, 'Ma maison');
    if (!r.ok) throw new Error(r.raison);
    const lus = M.deserialiserPlans(M.serialiserPlans(r.plans));
    expect(lus).toEqual({ ok: true, valeur: r.plans });
    return r.plans[0]!;
  };
  it('une maison en L aux murs mêlés se garde, se relit et se repose avec ses meubles', () => {
    let e = tracer(M.etatInitial(), L, { toit: 'tuiles', sol: 'brique' });
    e = tracer(e, [[8, 7], [8, 12]], { mur: 'pierre' });
    e = ok(M.poserMeuble(e, { type: 'table_bois', point: p(4, 9) })).etat;
    const plan = garder(e, e.maisons[0]!.id);
    const r = ok(M.poserPlan(M.etatInitial(8), plan, p(10, 10), 0.4));
    const [m] = r.etat.maisons as [PlanMurs];
    expect(m.toit).toBe('tuiles');
    expect(m.salles).toHaveLength(2);
    expect(m.pieces.map((q) => q.sol)).toEqual(e.maisons[0]!.pieces.map((q) => q.sol));
    expect(m.murs.map((x) => x.materiau)).toEqual(e.maisons[0]!.murs!.map((x) => x.materiau));
    expect(r.etat.meubles).toMatchObject([{ maisonId: m.id, type: 'table_bois' }]);
    const ids = M.tousLesIds(r.etat);
    expect(new Set(ids).size).toBe(ids.length);
    expect(lire(M.serialiser(r.etat)).etat).toEqual(r.etat);
    // Ni par-dessus une autre maison, ni hors du terrain.
    refus(M.poserPlan(r.etat, plan, p(10, 10)));
    expect(ok(M.poserPlan(M.etatInitial(8), plan, p(0, 0))).etat.maisons).toHaveLength(1);
  });
  it('une maison simple se repose comme avant ; un plan d’avant les murs se lit toujours', () => {
    const e = tracer(M.etatInitial(), [[2, 2], [8, 2], [8, 6], [2, 6], [2, 2]]);
    const plan = garder(e, e.maisons[0]!.id);
    const pose = ok(M.poserPlan(M.etatInitial(), plan, p(10, 10))).etat;
    expect(pose.maisons[0]!.pieces).toHaveLength(1);
    const vieux = JSON.stringify({ version: 1, plans: [{ ...M.PLANS[0], id: 'perso-1' }] });
    expect(M.deserialiserPlans(vieux)).toMatchObject({ ok: true, valeur: [{ id: 'perso-1' }] });
  });
  it('un plan de murs abîmé est écarté, les autres restent', () => {
    const e = tracer(M.etatInitial(), L);
    const plan = garder(e, e.maisons[0]!.id);
    const b = JSON.parse(M.serialiserPlans([plan, { ...plan, id: 'perso-2' }])) as { plans: { maison: { murs: { a: string }[] } }[] };
    b.plans[0]!.maison.murs[0]!.a = 'rien';
    expect(M.deserialiserPlans(JSON.stringify(b))).toMatchObject({ ok: true, valeur: [{ id: 'perso-2' }], reparations: ['Un plan abîmé a été écarté.'] });
  });
});

it('un matériau posé sur une pièce tient quand la maison bouge', () => {
  // Une petite pièce de pierre contre une grande de bois.
  let e = M.mettreEnMurs(ok(tracerPiece(ok(tracerPiece(M.etatInitial(), p(2, 2), p(12, 6))).etat, p(3, 6), p(11, 7.2))).etat);
  const petite = M.pieceSous(e, p(7, 6.6))!;
  e = ok(M.changerMur(e, petite.maison.id, petite.piece.id, 'pierre')).etat;
  e = ok(M.deplacerMaison(e, e.maisons[0]!.id, p(1, 1))).etat;
  const m = e.maisons[0] as PlanMurs;
  expect(m.pieces.find((q) => q.id === petite.piece.id)!.mur).toBe('pierre');
  expect(m.murs.filter((x) => x.materiau === 'pierre')).toHaveLength(m.salles.find((x) => x.id === petite.piece.id)!.murs.length);
  expect(panDe(m, m.murs[0]!.id).length).toBeGreaterThan(0);
});

describe('parties d’avant les murs (versions 1 à 3, maisons écrites en pièces)', () => {
  it.each(parties.map((x, i) => [i, x] as const))('partie %i : tout se relit, en murs, et se réécrit à l’identique', (_i, brute) => {
    const vieille = brute as unknown as EtatJeu;
    const r = M.deserialiser(JSON.stringify(brute));
    if (!r.ok) throw new Error(r.raison);
    expect(r.reparations).toEqual([]);
    expect(r.etat.maisons.every((m) => estEnMurs(m))).toBe(true);
    expect(r.etat.maisons.map((m) => [m.id, m.toit, m.pieces.map((q) => [q.id, q.sol]), m.ouvertures.map((o) => [o.id, o.style])])).toEqual(vieille.maisons.map((m) => [m.id, m.toit, m.pieces.map((q) => [q.id, q.sol]), m.ouvertures.map((o) => [o.id, o.style])]));
    expect(r.etat.meubles).toEqual(vieille.meubles);
    expect(M.deserialiser(M.serialiser(r.etat))).toEqual({ ok: true, etat: r.etat, reparations: [] });
  });
  it('des pièces séparées, ou mal jointes, font chacune leur maison ; rien n’est perdu', () => {
    const [m] = parties[0]!.maisons as unknown as M.PlanMaison[];
    const carre = (id: string, x: number, y: number) => ({ id, sol: 'bois', mur: 'bois', contour: [[0, 0], [4, 0], [4, 4], [0, 4]].map(([u, v]) => ({ x: x + u!, y: y + v! })) });
    const vide = JSON.parse(M.serialiser(M.etatInitial())) as Record<string, unknown>;
    const lire = (pieces: unknown[]) => { const r = M.deserialiser(JSON.stringify({ ...vide, version: 2, maisons: [{ ...m, x: 2, y: 2, angle: 0, ouvertures: [], pieces }] })); if (!r.ok) throw new Error(r.raison); return r.etat; };
    const e = lire([carre('piece-1', 0, 0), carre('piece-2', 8, 0)]);
    expect(e.maisons.map((x) => x.pieces.map((q) => q.id))).toEqual([['piece-1'], ['piece-2']]);
    expect(new Set(M.tousLesIds(e)).size).toBe(M.tousLesIds(e).length);
    expect(lire([carre('piece-1', 0, 0), carre('piece-2', 4, 1)]).maisons).toHaveLength(1);
  });
});
