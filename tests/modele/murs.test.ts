import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { panDe } from '../../src/modele/graphe';
import { type PlanMaison, type PlanMurs, estConvexe, estEnMurs, placerOuvertures, segmentsMur } from '../../src/modele/plan';
import { accorder, versMurs } from '../../src/modele/pont';
import { creerAlea } from '../../src/rendu/alea';
import { brancher } from './fausse-carte';
import { geler, ok, p, refus } from './outils';

type Reussi = Extract<M.ResultatMur, { ok: true }>;
const bien = (r: M.ResultatMur): Reussi => {
  if (!r.ok) throw new Error(`refusé : ${r.raison}`);
  if (r.avis) expect(r.avis).toMatch(/^[A-ZÀ-Ü0-9].*\.$/);
  geler(r.etat);
  return r;
};
/** Trace une chaîne de murs, de coin en coin. */
const tracer = (e: EtatJeu, pts: readonly [number, number][], o: M.OptionsMur = {}): Reussi =>
  pts.slice(1).reduce<Reussi>((r, [x, y], i) => bien(M.poserMur(r.etat, r.arrivee?.point ?? p(...pts[i]!), p(x, y), o)), { ok: true, etat: e });
const carre = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const vide = (): EtatJeu => geler(M.etatInitial());
const murs = (m: PlanMaison | undefined): PlanMurs => {
  if (!m || !estEnMurs(m)) throw new Error('pas une maison faite de murs');
  return m;
};
/** Mur dont le milieu est le plus près de ce point. */
const murEn = (e: EtatJeu, x: number, y: number): [string, string] => {
  const tous = M.batis(e).flatMap((m) => segmentsMur(m).map((s) => ({ m: m.id, id: s.murId!, c: M.versMonde(m, p((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2)) })));
  const { m, id } = tous.sort((a, b) => Math.hypot(a.c.x - x, a.c.y - y) - Math.hypot(b.c.x - x, b.c.y - y))[0]!;
  return [m, id];
};
const pieceEn = (e: EtatJeu, x: number, y: number) => M.pieceSous(e, p(x, y))?.piece;
const surface = (e: EtatJeu): number => e.maisons.flatMap((m) => m.pieces).reduce((s, q) => s + Math.abs(q.contour.reduce((t, a, i) => t + (a.x * q.contour[(i + 1) % q.contour.length]!.y - q.contour[(i + 1) % q.contour.length]!.x * a.y) / 2, 0)), 0);

/** Ce qui doit rester vrai dans tout l'état. */
function verifier(e: EtatJeu, contexte = ''): void {
  const ids = M.tousLesIds(e);
  expect(new Set(ids).size, `identifiants ${contexte}`).toBe(ids.length);
  for (const m of e.maisons) expect(m.pieces.length, contexte).toBeGreaterThan(0);
  if (e.enceintes) expect(e.enceintes.length, contexte).toBeGreaterThan(0);
  for (const m of e.enceintes ?? []) expect(m.pieces.length, contexte).toBe(0);
  for (const m of M.batis(e)) {
    if (!estEnMurs(m)) continue;
    for (const q of m.pieces) expect(estConvexe(q.contour), contexte).toBe(true);
    expect(placerOuvertures(m).length, `ouvertures ${contexte}`).toBe(m.ouvertures.length);
    const refait = accorder(m, () => { throw new Error('identifiant neuf inutile'); });
    expect(refait.pieces, contexte).toEqual(m.pieces);
  }
  for (const m of e.meubles) {
    const lieu = M.pieceSous(e, M.poseMonde(e, m));
    expect(m.maisonId, `meuble ${contexte}`).toBe(lieu?.maison.id ?? null);
  }
}

describe('tracer des murs', () => {
  it('trois murs : une enceinte, sans pièce ni toit', () => {
    const r = tracer(vide(), carre(2, 2, 7, 6).slice(0, 4));
    expect([r.etat.maisons.length, r.etat.enceintes!.length]).toEqual([0, 1]);
    expect(r.fermees).toBeUndefined();
    expect(M.murExiste(r.etat, r.mur!)).toBe(true);
    expect(r.arrivee!.point).toEqual(p(2, 6));
    verifier(r.etat);
  });

  it('le dernier mur ferme : une maison, avec le même identifiant, son toit et son sol', () => {
    const o = { mur: 'pierre', toit: 'ardoise', sol: 'bois' };
    const avant = tracer(vide(), carre(2, 2, 7, 6).slice(0, 4), o);
    const r = bien(M.fermerMurs(avant.etat, p(2, 6), p(2, 2), o));
    expect(r.etat.enceintes).toBeUndefined();
    const m = murs(r.etat.maisons[0]);
    expect(m).toMatchObject({ id: avant.etat.enceintes![0]!.id, toit: 'ardoise' });
    expect(m.pieces).toMatchObject([{ id: r.fermees![0], sol: 'bois', mur: 'pierre' }]);
    expect(r.cible).toEqual({ genre: 'maison', maisonId: m.id });
    expect(surface(r.etat)).toBeCloseTo(20);
    verifier(r.etat);
  });

  it('une forme en L ou de biais est une seule pièce pour le joueur', () => {
    const r = tracer(vide(), [[2, 2], [6, 2], [7, 7], [11, 8], [11, 12], [2, 11], [2, 2]]);
    const m = murs(r.etat.maisons[0]);
    expect(m.salles).toHaveLength(1);
    expect(m.pieces.length).toBeGreaterThan(1);
    verifier(r.etat);
  });

  it('une cloison coupe la pièce, chacune avec le même sol ; elle peut dépasser de quelques centimètres', () => {
    const e = tracer(vide(), carre(2, 2, 10, 6), { sol: 'bois' }).etat;
    const grande = pieceEn(e, 9, 4)!.id;
    const r = bien(M.poserMur(e, p(5, 1.97), p(5, 6.02)));
    expect(murs(r.etat.maisons[0]).salles.map((s) => s.sol)).toEqual(['bois', 'bois']);
    expect(pieceEn(r.etat, 9, 4)!.id).toBe(grande);
    expect(r.fermees).toBeUndefined();
    verifier(r.etat);
  });

  it('on agrandit depuis la maison, sans qu’il faille être parallèle', () => {
    const e = tracer(vide(), carre(2, 2, 7, 6), { toit: 'tuiles' }).etat;
    const r = tracer(e, [[7, 3], [11, 4], [10, 9], [6, 6]]);
    expect(r.etat.maisons).toHaveLength(1);
    expect(r.etat.maisons[0]!.toit).toBe('tuiles');
    expect(murs(r.etat.maisons[0]).salles).toHaveLength(2);
    expect(r.fermees).toHaveLength(1);
    verifier(r.etat);
  });

  it('un muret ferme un jardin, jamais une pièce', () => {
    const r = tracer(vide(), carre(2, 2, 7, 6), { genre: 'muret' });
    expect([r.etat.maisons.length, r.etat.enceintes!.length]).toEqual([0, 1]);
    // Contre une maison aussi.
    const m = tracer(tracer(vide(), carre(2, 2, 7, 6)).etat, [[7, 2], [11, 2], [11, 6], [7, 6]], { genre: 'muret' });
    expect(murs(m.etat.maisons[0]).salles).toHaveLength(1);
    expect(m.etat.enceintes).toBeUndefined();
  });

  it('un mur relie deux maisons : elles n’en font plus qu’une, la plus grande donne son toit', () => {
    let e = tracer(vide(), carre(1, 1, 4, 4), { toit: 'chaume' }).etat;
    e = tracer(e, carre(9, 1, 15, 7), { toit: 'ardoise' }).etat;
    const grande = M.pieceSous(e, p(12, 4))!.maison.id;
    const r = bien(M.poserMur(e, p(4, 2), p(9, 2)));
    expect(r.etat.maisons).toMatchObject([{ id: grande, toit: 'ardoise' }]);
    expect(r.avis).toBe('Les deux maisons n’en font plus qu’une, sous le même toit.');
    verifier(r.etat);
  });

  it('accepte une vieille maison faite de pièces', () => {
    const e = geler(ok(M.creerPiece(M.etatInitial(), p(2, 2), p(8, 6))).etat);
    const r = bien(M.poserMur(e, p(5, 2), p(5, 6)));
    expect(r.etat.maisons).toHaveLength(1);
    expect(r.etat.maisons[0]!.id).toBe(e.maisons[0]!.id);
    expect(murs(r.etat.maisons[0]).salles).toHaveLength(2);
    verifier(r.etat);
  });
});

describe('limites', () => {
  const maison = (): EtatJeu => tracer(vide(), carre(4, 4, 10, 8)).etat;
  it.each<[string, () => M.ResultatMur, string]>([
    ['trop court', () => M.poserMur(vide(), p(2, 2), p(2.3, 2)), M.RAISONS_MUR.court],
    ['hors du terrain', () => M.poserMur(vide(), p(2, 2), p(-1, 2)), M.RAISONS_MUR.terrain],
    ['déjà là', () => M.poserMur(maison(), p(5, 4), p(8, 4)), M.RAISONS_MUR.deja],
    ['trop serré', () => M.poserMur(maison(), p(4, 4), p(10, 5.5)), M.RAISONS_MUR.serre],
    ['au ras d’un coin', () => M.poserMur(maison(), p(4.2, 4), p(4.2, 8)), M.RAISONS_MUR.coin],
    ['pièce minuscule', () => M.poserMur(maison(), p(4.8, 4), p(4.8, 8)), M.RAISONS_MUR.petite],
    ['mur seul dans une pièce', () => M.poserMur(maison(), p(6, 6), p(8, 6)), M.RAISONS_MUR.isole],
    ['matériau inconnu', () => M.poserMur(vide(), p(2, 2), p(5, 2), { mur: 'papier' }), 'Ce mur n’existe pas.'],
    ['point illisible', () => M.poserMur(vide(), p(NaN, 2), p(5, 2)), 'On ne peut rien placer à cet endroit.'],
  ])('%s', (_, essai, raison) => {
    expect(refus(essai()).raison).toBe(raison);
  });

  it('la maison d’une autre famille', () => {
    const e = maison();
    const autre = { ...e, maisons: [{ ...e.maisons[0]!, proprietaire: 'famille-1' }] };
    expect(refus(M.poserMur(autre, p(7, 4), p(7, 8))).raison).toBe(M.RAISONS_MUR.autrui);
    expect(refus(M.supprimerMur(autre, ...murEn(autre, 7, 4))).raison).toBe(M.RAISONS_MUR.autrui);
  });

  it('un arbre, une clôture, une route sur le trajet', () => {
    const arbre = ok(M.poserExterieur(vide(), { type: 'chene', point: p(6, 4) })).etat;
    refus(M.poserMur(arbre, p(3, 4), p(9, 4)));
    for (const type of ['cloture_piquets', 'route_terre']) {
      const e = ok(M.creerTraceObjet(vide(), { type, points: [p(6, 1), p(6, 8)] })).etat;
      expect(refus(M.poserMur(e, p(3, 4), p(9, 4))).raison).toMatch(/passe à cet endroit/);
      // Le long, ou jusqu'à elle, rien ne gêne.
      bien(M.poserMur(e, p(3, 4), p(6, 4)));
    }
  });

  it('sur la carte : pas hors de chez soi', () => {
    brancher();
    const e = M.nouvellePartieCarte({ taille: 'petite', graine: 5 });
    const r = M.poserMur(e, p(75, 100), p(85, 100));
    expect(refus(r).raison).toBe(M.RAISONS_MUR.chezSoi);
  });
});

describe('ce que la forme enferme', () => {
  it('un arbre : c’est une cour, sans toit, et on le dit', () => {
    const e = ok(M.poserExterieur(vide(), { type: 'chene', point: p(8, 8) })).etat;
    const r = tracer(e, carre(4, 4, 12, 12));
    expect(r.avis).toBe('Un arbre pousse au milieu : c’est une cour, sans toit.');
    expect([r.etat.maisons.length, r.etat.enceintes!.length, r.fermees]).toEqual([0, 1, undefined]);
    // Un bâtiment contre la cour a son toit ; la cour reste une cour.
    const s = tracer(r.etat, [[12, 5], [16, 5], [16, 9], [12, 9]]);
    expect(murs(s.etat.maisons[0]).salles.map((x) => !!x.cour).sort()).toEqual([false, true]);
    expect(s.etat.maisons[0]!.id).toBe(r.etat.enceintes![0]!.id);
    verifier(s.etat);
  });

  it('une route, une autre maison', () => {
    const route = ok(M.creerTraceObjet(vide(), { type: 'route_terre', points: [p(6, 6), p(10, 10)] })).etat;
    expect(tracer(route, carre(4, 4, 12, 12)).avis).toMatch(/^Une route/);
    const maison = tracer(vide(), carre(6, 6, 10, 10)).etat;
    const r = tracer(maison, carre(4, 4, 12, 12));
    expect(r.avis).toMatch(/^Une maison/);
    expect([r.etat.maisons.length, r.etat.enceintes!.length]).toEqual([1, 1]);
    verifier(r.etat);
  });
});

describe('supprimer, rouvrir, refermer', () => {
  const o = { toit: 'tuiles', sol: 'brique' };
  const meublee = (): EtatJeu => ok(M.poserMeuble(tracer(vide(), carre(4, 4, 10, 8), o).etat, { type: 'table_bois', point: p(7, 6) })).etat;

  it('un mur retiré : plus de toit, le sol attend, le meuble reste à sa place', () => {
    const e = geler(meublee());
    const piece = pieceEn(e, 7, 6)!.id;
    const r = bien(M.supprimerMur(e, ...murEn(e, 10, 6)));
    expect(r.avis).toBe('Cette maison n’est plus fermée.');
    expect([r.etat.maisons.length, r.etat.enceintes!.length]).toEqual([0, 1]);
    const [m] = r.etat.enceintes!;
    expect(m).toMatchObject({ id: e.maisons[0]!.id, toit: 'tuiles', souvenirs: [{ id: piece, sol: 'brique' }] });
    expect(m!.souvenirs![0]!.contour).toHaveLength(4);
    expect(r.etat.meubles[0]).toMatchObject({ maisonId: null, x: 7, y: 6 });
    verifier(r.etat);
    // Refermée autrement, plus grande : la même maison, le même sol, et le meuble rentre.
    const s = tracer(r.etat, [[10, 4], [12, 6], [10, 8]], { toit: 'chaume', sol: 'bois' });
    expect(s.etat.maisons[0]).toMatchObject({ id: e.maisons[0]!.id, toit: 'tuiles', pieces: [{ id: piece, sol: 'brique' }] });
    expect(s.etat.maisons[0]!.souvenirs).toBeUndefined();
    expect(s.etat.meubles[0]!.maisonId).toBe(e.maisons[0]!.id);
    expect(s.avis).toBe('Un meuble du jardin est maintenant dans la maison.');
    verifier(s.etat);
  });

  it('une seule pièce rouverte : l’autre garde son toit', () => {
    const e = bien(M.poserMur(meublee(), p(8.5, 4), p(8.5, 8))).etat;
    const r = bien(M.supprimerMur(e, ...murEn(e, 10, 6)));
    expect(r.avis).toBe('Une pièce n’est plus fermée.');
    expect(r.etat.maisons[0]!.pieces).toHaveLength(1);
    expect(r.etat.maisons[0]!.souvenirs).toHaveLength(1);
    verifier(r.etat);
  });

  it('une cloison retirée : le sol de la plus grande pièce reste, et rien n’attend', () => {
    let e = bien(M.poserMur(meublee(), p(8.5, 4), p(8.5, 8))).etat;
    e = ok(M.changerSol(e, e.maisons[0]!.id, pieceEn(e, 9, 6)!.id, 'marbre')).etat;
    const grande = pieceEn(e, 5, 6)!.id;
    const r = bien(M.supprimerMur(e, ...murEn(e, 8.5, 6)));
    expect(r.etat.maisons[0]!.pieces).toMatchObject([{ id: grande, sol: 'brique' }]);
    expect(r.etat.maisons[0]!.souvenirs).toBeUndefined();
    expect(r.avis).toBeUndefined();
    verifier(r.etat);
  });

  it('retire tout le mur d’un angle à l’autre, avec ses portes', () => {
    let e = bien(M.poserMur(meublee(), p(8.5, 4), p(8.5, 8))).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', p(6, 4), 0.3)).etat;
    const porte = e.maisons[0]!.ouvertures[0]!.id;
    e = ok(M.ouvrirBattant(e, porte)).etat;
    const r = bien(M.supprimerMur(e, ...murEn(e, 9.2, 4)));
    expect(r.ouverturesRetirees).toEqual([porte]);
    expect(r.etat.portes).toEqual({});
    expect(r.etat.enceintes![0]!.murs!.some((m) => m.id === murEn(e, 6, 4)[1])).toBe(false);
    verifier(r.etat);
  });

  it('retirer le mur qui relie deux corps en fait deux maisons', () => {
    let e = tracer(vide(), carre(1, 1, 4, 4), o).etat;
    e = tracer(e, carre(9, 1, 15, 7), o).etat;
    e = bien(M.poserMur(e, p(4, 2), p(9, 2))).etat;
    const r = bien(M.supprimerMur(e, ...murEn(e, 6.5, 2)));
    expect(r.etat.maisons).toHaveLength(2);
    expect(M.pieceSous(r.etat, p(12, 4))!.maison.id).toBe(e.maisons[0]!.id);
    expect(r.etat.maisons.map((m) => m.toit)).toEqual(['tuiles', 'tuiles']);
    verifier(r.etat);
  });

  it('le dernier mur parti, il ne reste rien', () => {
    const e = bien(M.poserMur(vide(), p(2, 2), p(6, 2))).etat;
    const r = bien(M.supprimerMur(e, ...murEn(e, 4, 2)));
    expect([r.etat.maisons, r.etat.enceintes, r.maisonId]).toEqual([[], undefined, undefined]);
    refus(M.supprimerMur(r.etat, 'maison-1', 'mur-4'));
  });

  it('couper un mur ajoute un coin qui reste, loin des portes et des bouts', () => {
    let e = meublee();
    const r = bien(M.couperMur(e, ...murEn(e, 7, 4), 0.5));
    const m = murs(r.etat.maisons[0]);
    expect(m.coins.find((c) => c.id === r.arrivee!.coinId)).toMatchObject({ voulu: true });
    expect(m.pieces[0]!.contour).toHaveLength(5);
    expect(segmentsMur(m)).toHaveLength(5);
    verifier(r.etat);
    e = ok(M.poserOuvertureAuPoint(e, 'porte', p(7, 4), 0.3)).etat;
    expect(refus(M.couperMur(e, ...murEn(e, 7, 4), 0.5)).raison).toBe(M.RAISONS_MUR.ouverture);
  });
});

describe('meubles et ouvertures sur le passage', () => {
  it('un meuble en travers est rangé du côté le plus proche', () => {
    const e = ok(M.poserMeuble(tracer(vide(), carre(2, 2, 12, 8)).etat, { type: 'table_bois', point: p(7.2, 5) })).etat;
    const r = bien(M.poserMur(e, p(7, 2), p(7, 8)));
    expect(r.avis).toBe('Un meuble gênait le mur, il est rangé juste à côté.');
    const { x } = M.poseMonde(r.etat, r.etat.meubles[0]!);
    expect(x).toBeGreaterThan(7.2);
    verifier(r.etat);
  });

  it('une porte coupée par une cloison glisse à côté ; sans place, elle est retirée et on le dit', () => {
    const e = ok(M.poserOuvertureAuPoint(tracer(vide(), carre(2, 2, 12, 8)).etat, 'porte', p(7, 2), 0.3)).etat;
    const r = bien(M.poserMur(e, p(7, 2), p(7, 8)));
    expect(r.etat.maisons[0]!.ouvertures).toHaveLength(1);
    const [o] = placerOuvertures(r.etat.maisons[0]!);
    expect(Math.abs(M.versMonde(r.etat.maisons[0]!, o!.centre).x - 7)).toBeGreaterThan(0.6);
    verifier(r.etat);
    const petit = ok(M.poserOuvertureAuPoint(tracer(vide(), carre(2, 2, 4.4, 8)).etat, 'porte', p(3.2, 2), 0.3)).etat;
    const s = bien(M.poserMur(petit, p(3.2, 2), p(3.2, 8)));
    expect(s.avis).toBe('Une porte n’avait plus de place, elle est retirée.');
    verifier(s.etat);
  });
});

describe('historique et recherche', () => {
  it('chaque mur est un pas ; annuler et refaire retrouvent tout', () => {
    let h = M.creerHistorique(vide());
    const pts = carre(4, 4, 10, 8);
    pts.slice(1).forEach(([x, y], i) => { h = M.pousser(h, bien(M.poserMur(h.present, p(...pts[i]!), p(x, y))).etat); });
    expect(h.passe).toHaveLength(4);
    const fini = h.present;
    h = M.annuler(h);
    expect([h.present.maisons.length, h.present.enceintes!.length]).toEqual([0, 1]);
    for (let k = 0; k < 3; k++) h = M.annuler(h);
    expect([h.present.maisons.length, h.present.enceintes]).toEqual([0, undefined]);
    for (let k = 0; k < 4; k++) h = M.refaire(h);
    expect([h.present.maisons, h.present.enceintes]).toEqual([fini.maisons, undefined]);
  });

  it('la porte d’un mur libre s’ouvre, et ne se barre pas toute seule', () => {
    const e = tracer(vide(), carre(4, 4, 10, 8).slice(0, 4)).etat;
    const [m] = e.enceintes as PlanMurs[];
    const porte = { id: 'ouverture-900', type: 'porte' as const, pieceId: '', cote: 0, position: 0.5, largeur: 1, murId: m!.murs[0]!.id, surMur: 0.5 };
    const avec: EtatJeu = { ...e, compteur: 900, enceintes: [accorder({ ...m!, ouvertures: [porte] }, () => 'x')] };
    expect(M.battantSous(avec, p(7, 4), { tolerance: 0.3, toitsOuverts: [] })).toMatchObject({ ouvertureId: porte.id });
    expect(M.battantDe(avec, porte.id, { heure: 23 })).toMatchObject({ ouverte: false, barree: false, exterieure: false });
    const ouvert = ok(M.basculerBattant(avec, porte.id)).etat;
    // Refermer la maison ne referme pas la porte.
    expect(M.battantDe(bien(M.poserMur(ouvert, p(4, 8), p(4, 4))).etat, porte.id)).toMatchObject({ ouverte: true, exterieure: true });
  });
});

describe('les anciennes commandes, sur une maison faite de murs', () => {
  it('donnent le même résultat que sur la maison en pièces, et la rendent faite de murs', { timeout: 60000 }, () => {
    let faites = 0;
    for (let g = 1; g <= 40; g++) {
      const a = creerAlea(g);
      let e = ok(M.poserPlan(M.etatInitial(g), a.choix(M.PLANS), p(10, 10), a.entre(-1, 1))).etat;
      for (let k = 0; k < 8; k++) {
        const [m] = e.maisons as [PlanMaison];
        const q = a.choix(m.pieces);
        const i = a.entier(0, q.contour.length - 1);
        const [u, v, w] = [a.entre(-1.5, 1.5), a.entre(-1.5, 1.5), a.suivant()];
        const faire = [
          (x: EtatJeu) => M.deplacerArete(x, m.id, q.id, i, u),
          (x: EtatJeu) => M.deplacerMaison(x, m.id, p(u, v)),
          (x: EtatJeu) => M.tournerMaison(x, m.id, u),
          (x: EtatJeu) => M.changerPiece(x, m.id, q.id, { sol: 'brique', mur: 'pierre' }),
          (x: EtatJeu) => M.poserOuverture(x, { type: 'porte', maisonId: m.id, pieceId: q.id, cote: i, ou: w }),
          (x: EtatJeu) => M.supprimerPiece(x, m.id, q.id),
          (x: EtatJeu) => M.dupliquerMaison(x, m.id),
        ][a.entier(0, 6)]!;
        let c = 100000;
        const mure = geler({ ...e, maisons: e.maisons.map((x) => versMurs(x, (genre) => `${genre}-${++c}`)!), compteur: e.compteur! });
        const [r, s] = [faire(e), faire(mure)];
        const contexte = `graine ${g}, pas ${k}`;
        expect(s.ok, contexte).toBe(r.ok);
        if (!r.ok || !s.ok || !r.etat.maisons.length) break;
        faites++;
        expect(s.etat.maisons[0]!.murs, contexte).toBeDefined();
        const dire = (x: EtatJeu) => x.maisons.map((y) => [y.id, y.pieces.map((z) => [z.id, z.sol, z.contour.map((t) => [t.x.toFixed(2), t.y.toFixed(2)])]), y.ouvertures.map((z) => z.id)]);
        if (r.etat.maisons.length === s.etat.maisons.length && r.etat.maisons.every((x) => versMurs(x, (() => { let z = 0; return (genre) => `${genre}-${++z}`; })())!.pieces.every((y, j) => y.contour.length === x.pieces[j]!.contour.length))) {
          expect(dire(s.etat), contexte).toEqual(dire(r.etat));
        }
        e = geler(r.etat);
      }
    }
    expect(faites).toBeGreaterThan(100);
  });

  it('refusent ce qu’elles ne savent pas dire en pièces', () => {
    const e = tracer(vide(), [[2, 2], [6, 2], [6, 7], [11, 7], [11, 11], [2, 11], [2, 2]]).etat;
    expect(refus(M.deplacerArete(e, e.maisons[0]!.id, e.maisons[0]!.pieces[0]!.id, 0, 0.5)).raison).toBe('Cette maison se modifie mur par mur.');
    // Une autre maison à côté se bouge sans gêne.
    const deux = ok(M.creerPiece(e, p(14, 14), p(18, 18))).etat;
    ok(M.deplacerMaison(deux, deux.maisons[1]!.id, p(0.5, 0)));
  });
});

describe('au hasard', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('150 murs posés, coupés et retirés, avec des meubles et des arbres (graine %i)', { timeout: 60000 }, (graine) => {
    const a = creerAlea(graine);
    let e = geler(M.etatInitial(graine));
    let [poses, fermetures, ouvertures] = [0, 0, 0];
    const demi = (): number => Math.round(a.entre(0, 20) * 2) / 2;
    for (let k = 0; k < 150; k++) {
      const contexte = `graine ${graine}, pas ${k}`;
      const t = a.suivant();
      const batis = M.batis(e);
      const m = batis.length ? murs(a.choix(batis)) : null;
      if (t < 0.12) {
        const r = a.chance(0.8) ? M.poserMeuble(e, { type: a.choix(['table_bois', 'chaise', 'coffre', 'lit_bois']), point: p(demi(), demi()) }) : M.poserExterieur(e, { type: 'chene', point: p(demi(), demi()) });
        // Poser un arbre au travers d'un mur libre n'est pas encore refusé (M8).
        if (r.ok && (r.etat.meubles !== e.meubles || !e.enceintes)) e = geler(r.etat);
        continue;
      }
      let r: M.ResultatMur;
      if (!m || t < 0.75) {
        // On part souvent d'un coin déjà là, et l'on va souvent à un autre.
        const coin = () => (m && a.chance(0.6) ? M.versMonde(m, a.choix(m.coins)) : p(demi(), demi()));
        const [d, f] = [coin(), coin()];
        r = M.poserMur(e, d, f, { mur: a.choix(['bois', 'pierre']), ...(a.chance(0.1) && { genre: 'muret' as const }) });
      } else if (t < 0.9) r = M.supprimerMur(e, m.id, a.choix(m.murs).id);
      else r = M.couperMur(e, m.id, a.choix(m.murs).id, a.suivant());
      if (!r.ok) {
        expect(r.raison, contexte).toMatch(/\.$/);
        continue;
      }
      bien(r);
      poses++;
      if (r.fermees) fermetures++;
      if (r.etat.maisons.some((x) => x.souvenirs) || r.etat.enceintes?.some((x) => x.souvenirs)) ouvertures++;
      verifier(r.etat, contexte);
      if (r.mur) expect(panDe(murs(M.batiDe(r.etat, r.mur.maisonId)), (r.mur as { murId: string }).murId).length, contexte).toBeGreaterThan(0);
      e = r.etat;
    }
    expect(poses).toBeGreaterThan(15);
    expect(fermetures + ouvertures).toBeGreaterThan(0);
  });
});
