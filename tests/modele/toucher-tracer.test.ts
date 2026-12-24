import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import type { Vec } from '../../src/rendu/contrat';
import { creerAlea } from '../../src/rendu/alea';
import { geler, ok, p, refus } from './outils';

const vide = (): EtatJeu => geler(M.etatInitial());
const MUR: M.OutilChaine = { genre: 'mur', options: { mur: 'pierre', toit: 'tuiles', sol: 'brique' } };
type Avance = Extract<M.ResultatChaine, { ok: true }>;
const bien = (r: M.ResultatChaine): Avance => {
  if (!r.ok) throw new Error(`refusé : ${r.raison}`);
  geler(r.etat);
  return r;
};
/** Suit une chaîne de coins exacts. */
const suivre = (e: EtatJeu, outil: M.OutilChaine, pts: readonly [number, number][]): Avance =>
  pts.reduce<Avance>((r, [x, y]) => bien(M.avancerChaine(r.etat, r.chaine, p(x, y))), { ok: true, etat: e, chaine: M.nouvelleChaine(outil), finie: false });
/** Un doigt qui vise à peu près ces points, aimant allumé. */
const auDoigt = (e: EtatJeu, outil: M.OutilChaine, pts: readonly [number, number][], o = { aimant: true, distance: 0.35 }): Avance =>
  pts.reduce<Avance>((r, [x, y]) => bien(M.avancerChaine(r.etat, r.chaine, M.viserChaine(r.etat, r.chaine, p(x, y), o).point)), { ok: true, etat: e, chaine: M.nouvelleChaine(outil), finie: false });
const carre = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const maison = (): EtatJeu => suivre(vide(), MUR, carre(4, 4, 12, 8)).etat;
const O = { aimant: true, distance: 0.35 };
const sens = (r: M.TraitAimante) => r.aimants.map((a) => a.sens);
const viser = (chaine: Vec[], x: number, y: number, e = vide(), o: Partial<typeof O> = {}) => M.aimanterTrait(e, p(x, y), { ...O, ...o, chaine });
const proche = (a: Vec, x: number, y: number) => { expect(a.x).toBeCloseTo(x, 6); expect(a.y).toBeCloseTo(y, 6); };

describe('aimants du tracé', () => {
  it('premier coin : la grille', () => {
    const r = viser([], 3.1, 4.93);
    proche(r.point, 3, 5);
    expect(r).toMatchObject({ ferme: false, longueur: 0 });
  });

  it('angle droit et longueur ronde, avec un trait de biais', () => {
    const [a, b] = [p(3, 3), p(7, 6)]; // direction 3-4-5
    const r = viser([a, b], 7 - 1.8 + 0.08, 6 + 2.4 + 0.04);
    proche(r.point, 7 - 1.8, 6 + 2.4);
    expect(sens(r)).toEqual(['equerre', 'longueur']);
    expect(r.longueur).toBeCloseTo(3);
    for (const x of r.aimants) expect(x.points.length).toBeGreaterThan(0);
  });

  it('45° et tout droit', () => {
    const biais = viser([p(3, 3), p(8, 3)], 10.1, 5.05);
    expect(sens(biais)[0]).toBe('biais');
    expect(biais.point.x - 8).toBeCloseTo(biais.point.y - 3, 6);
    const droit = viser([p(3, 3), p(8, 3)], 11.05, 3.1);
    proche(droit.point, 11, 3);
    expect(sens(droit)).toEqual(['prolongement', 'longueur']);
  });

  it('s’aligne sur le premier coin : un rectangle se ferme d’équerre', () => {
    const r = viser([p(3, 3), p(8.3, 3), p(8.3, 7)], 3.12, 7.1);
    proche(r.point, 3, 7);
    expect(new Set(sens(r))).toEqual(new Set(['equerre', 'aligne']));
  });

  it('le premier coin ferme, même de loin et même aimant coupé', () => {
    const chaine = [p(3, 3), p(8, 3), p(8, 7), p(3, 7)];
    for (const aimant of [true, false]) {
      const r = viser(chaine, 3.15, 3.12, vide(), { aimant });
      expect(r).toMatchObject({ ferme: true, point: { x: 3, y: 3 } });
      expect(sens(r)).toEqual(['premier']);
    }
    // À deux coins, revenir au départ ne ferme rien.
    expect(viser(chaine.slice(0, 2), 3.1, 3.1).ferme).toBe(false);
  });

  it('coins et murs déjà là, parallèle et prolongement d’un mur voisin', () => {
    const e = maison();
    expect(sens(viser([p(15, 5)], 12.1, 7.9, e))).toEqual(['coin']);
    const contre = viser([p(15, 6)], 12.15, 6.1, e);
    proche(contre.point, 12, 6);
    expect(sens(contre)[0]).toBe('mur');
    // Une maison tournée : le trait se met dans son sens.
    const tourne = ok(M.tournerMaison(e, e.maisons[0]!.id, 0.3)).etat;
    const par = viser([p(4, 13)], 4 + 5 * Math.cos(0.3) + 0.05, 13 + 5 * Math.sin(0.3) - 0.1, tourne);
    expect(Math.atan2(par.point.y - 13, par.point.x - 4)).toBeCloseTo(0.3, 6);
    expect(sens(par)[0]).toBe('parallele');
    const suite = viser([], 14.7, 8.13, e, { distance: 0.35 });
    expect(suite.point.y).toBeCloseTo(8, 6);
  });

  it('un trait qui part d’un mur ne reste pas collé à lui', () => {
    const e = maison();
    const r = viser([p(8, 8)], 8.1, 11.05, e);
    proche(r.point, 8, 11);
    expect(sens(r)).toContain('equerre');
  });

  it('aimant coupé : angle et longueur libres, mais on rejoint encore un mur', () => {
    const q = viser([p(3, 14), p(8, 14)], 11.03, 14.11, vide(), { aimant: false });
    expect([q.point, q.aimants]).toEqual([p(11.03, 14.11), []]);
    proche(viser([p(15, 6.3)], 12.1, 6.2, maison(), { aimant: false }).point, 12, 6.2);
  });
});

describe('la chaîne', () => {
  it('au doigt approximatif, une maison d’équerre ; un pas d’annulation par mur', () => {
    let h = M.creerHistorique(vide());
    let chaine = M.nouvelleChaine(MUR);
    let finie = false;
    for (const [x, y] of [[4.1, 4.05], [12.07, 4.2], [11.9, 8.12], [4.13, 7.9], [4.2, 4.1]] as const) {
      const r = bien(M.avancerChaine(h.present, chaine, M.viserChaine(h.present, chaine, p(x, y), O).point));
      h = M.pousser(h, r.etat);
      ({ chaine, finie } = r);
    }
    expect(finie).toBe(true);
    expect(h.passe).toHaveLength(4);
    expect(h.present.maisons[0]!.pieces[0]).toMatchObject({ sol: 'brique', mur: 'pierre' });
    expect(Object.values(M.solsDedans(h.present.maisons[0]!)[0]!.surfaces)[0]).toBeCloseTo(32);
    // Annuler le dernier mur, et repartir du coin d'avant.
    h = M.annuler(h);
    const recule = M.reculerChaine(chaine)!;
    expect(recule.points).toHaveLength(4);
    const r = bien(M.avancerChaine(h.present, recule, p(4, 6)));
    expect(r.etat.enceintes).toHaveLength(1);
    expect(M.reculerChaine(M.reculerChaine(suivre(vide(), MUR, [[2, 2], [5, 2]]).chaine)!)).toBeNull();
  });

  it('finit en rejoignant un mur : cloison, agrandissement', () => {
    const e = maison();
    const cloison = suivre(e, MUR, [[8, 4], [8, 8]]);
    expect([cloison.finie, cloison.sansEntree?.length]).toEqual([true, 1]);
    const r = suivre(e, MUR, [[12, 5], [15, 5], [15, 8]]);
    expect(r.finie).toBe(false);
    const s = bien(M.avancerChaine(r.etat, r.chaine, p(12, 8)));
    expect([s.finie, s.fermees?.length]).toEqual([true, 1]);
  });

  it('un refus ne casse pas la chaîne', () => {
    const r = suivre(vide(), MUR, [[4, 4], [8, 4]]);
    expect(refus(M.avancerChaine(r.etat, r.chaine, p(4, 4.3))).raison).toBe(M.RAISONS_MUR.serre);
    refus(M.avancerChaine(r.etat, r.chaine, p(NaN, 0)));
    bien(M.avancerChaine(r.etat, r.chaine, p(8, 8)));
  });

  it('même geste pour un muret, une clôture, une haie', () => {
    const muret = suivre(vide(), { genre: 'mur', options: { genre: 'muret' } }, carre(3, 3, 9, 8));
    expect([muret.finie, muret.etat.maisons.length, muret.etat.enceintes!.length]).toEqual([true, 0, 1]);
    for (const type of ['cloture_piquets', 'haie']) {
      const r = suivre(vide(), { genre: 'trace', type }, carre(3, 3, 9, 8));
      expect(r.finie).toBe(true);
      expect(r.etat.traces).toHaveLength(1);
      expect(r.etat.traces[0]).toMatchObject({ type, ferme: true, trace: carre(3, 3, 9, 8).slice(0, 4).map(([x, y]) => p(x, y)) });
      expect(M.deserialiser(M.serialiser(r.etat))).toEqual({ ok: true, etat: r.etat, reparations: [] });
    }
    expect(refus(M.avancerChaine(vide(), { outil: { genre: 'trace', type: 'route_terre' }, points: [p(1, 1)] }, p(5, 5))).raison).toMatch(/outil Sol/);
    refus(M.avancerChaine(vide(), { outil: { genre: 'trace', type: 'chene' }, points: [p(1, 1)] }, p(5, 5)));
  });

  it('une clôture reprend celle qui finit là, par un bout ou par l’autre ; Annuler ramène au trait d’avant', () => {
    const cloture = { genre: 'trace', type: 'cloture_piquets' } as const;
    const e = suivre(vide(), cloture, [[3, 3], [9, 3]]).etat;
    const fin = suivre(e, cloture, [[9, 3], [9, 7]]).etat;
    expect(fin.traces).toMatchObject([{ id: e.traces[0]!.id, trace: [p(3, 3), p(9, 3), p(9, 7)] }]);
    expect(suivre(e, cloture, [[3, 3], [3, 7]]).etat.traces).toMatchObject([{ trace: [p(9, 3), p(3, 3), p(3, 7)] }]);
    expect(suivre(e, { genre: 'trace', type: 'haie' }, [[9, 3], [9, 7]]).etat.traces).toHaveLength(2);
    const r = suivre(vide(), cloture, [[3, 3], [9, 3], [9, 7]]);
    const recule = M.reculerChaine(M.reculerChaine(r.chaine)!)!;
    expect(recule.traceId).toBeUndefined();
    // Elle s'aimante au bout d'une autre et ne traverse pas une maison.
    expect(sens(M.viserChaine(e, { outil: cloture, points: [p(12, 6)] }, p(9.1, 3.1), O))).toEqual(['coin']);
    refus(M.avancerChaine(maison(), { outil: cloture, points: [p(8, 2)] }, p(8, 12)));
  });
});

describe('toucher', () => {
  const premier = (e: EtatJeu, x: number, y: number, o: Partial<M.OptionsToucheMur> = {}) => M.mursSous(e, p(x, y), { tolerance: 0.6, ...o })[0];
  const porte = () => {
    const e = maison();
    const r = ok(M.poserOuvertureAuPoint(e, 'porte', p(8, 4), 0.3, 1));
    return { e: geler(r.etat), c: r.cible as Extract<M.ToucheMur, { genre: 'ouverture' }> };
  };

  it('coin, mur, ouverture, chacun dans sa zone', () => {
    const { e, c } = porte();
    expect(premier(e, 4.2, 4.3)).toMatchObject({ genre: 'coin' });
    expect(premier(e, 6, 4.2)).toMatchObject({ genre: 'pan' });
    expect(premier(e, 8.3, 4.3)).toEqual(c);
    expect(premier(e, 8, 6)).toBeUndefined();
    expect(premier(e, 6, 8.3, { toitsOuverts: [] })).toBeUndefined();
  });

  it('un petit mur entre deux coins garde son milieu', () => {
    const e = suivre(vide(), MUR, [[4, 4], [10, 4], [10, 8], [9, 9], [4, 9], [4, 4]]).etat;
    expect(premier(e, 9.5, 8.5)).toMatchObject({ genre: 'pan' });
    expect(premier(e, 9.95, 8.05)).toMatchObject({ genre: 'coin' });
  });

  it('les poignées de largeur, une fois l’ouverture sélectionnée ; son milieu la fait glisser', () => {
    const { e, c } = porte();
    expect(M.mursSous(e, p(8.5, 4.1), { tolerance: 0.6 }).some((t) => t.genre === 'bord')).toBe(false);
    const [g, d] = [premier(e, 7.45, 4.1, { preferer: c }), premier(e, 8.55, 4.1, { preferer: c })];
    expect([g, d]).toMatchObject([{ genre: 'bord', ouvertureId: c.ouvertureId }, { genre: 'bord', ouvertureId: c.ouvertureId }]);
    expect((g as M.CibleBord).bord).not.toBe((d as M.CibleBord).bord);
    expect(premier(e, 8.02, 4.05, { preferer: c })).toEqual(c);
    expect(premier(e, 8.55, 4.1, { preferer: g })).toEqual(d);
    expect(M.contourMur(e, d!)!.points[0]!.x).toBeCloseTo(8.5);
    const r = ok(M.reglerLargeur(e, c.maisonId, c.ouvertureId, (d as M.CibleBord).bord, p(8.8, 4)));
    expect(M.contourMur(r.etat, c)!.longueur).toBeCloseTo(1.3);
  });

  it('un mur coupé par une cloison reste un seul mur', () => {
    const e = suivre(maison(), MUR, [[8, 4], [8, 8]]).etat;
    const [a, b] = [premier(e, 6, 4)!, premier(e, 10, 4)!];
    expect(a).not.toEqual(b);
    expect(M.memeTouche(e, a, b)).toBe(true);
    expect(M.contourMur(e, a)!.longueur).toBeCloseTo(8);
    const poignees = M.poigneesMurs(e, e.maisons[0]!.id);
    expect([poignees.filter((x) => x.cible.genre === 'coin').length, poignees.filter((x) => x.cible.genre === 'pan').length]).toEqual([6, 5]);
    // La sélection passe devant à distance presque égale.
    expect(premier(e, 6, 4, { preferer: b })).toEqual(a);
  });

  it('un enclos se touche, se sélectionne, et sa porte aussi', () => {
    let e = suivre(vide(), { genre: 'mur', options: { genre: 'muret' } }, carre(3, 3, 9, 8)).etat;
    const id = e.enceintes![0]!.id;
    expect(premier(e, 6, 3.2, { toitsOuverts: [] })).toMatchObject({ genre: 'pan', maisonId: id });
    expect(M.quoiSous(e, p(6, 3.1), { tolerance: 0.6 })).toContainEqual({ genre: 'maison', maisonId: id });
    expect(M.contourCible(e, { genre: 'maison', maisonId: id })!.points).toHaveLength(4);
    expect(M.poignees(e, { genre: 'maison', maisonId: id })).toMatchObject([{ genre: 'rotation' }]);
    e = ok(M.poserOuvertureAuPoint(e, 'porte', p(6, 3), 0.3)).etat;
    expect(M.quoiSous(e, p(6, 3.1), { tolerance: 0.6 })[0]).toMatchObject({ genre: 'ouverture' });
  });

  it('une pièce en L est une seule pièce : contour, mesures, sélection', () => {
    const e = suivre(vide(), MUR, [[2, 2], [6, 2], [6, 7], [11, 7], [11, 11], [2, 11], [2, 2]]).etat;
    const m = e.maisons[0]!;
    const cibles = [p(4, 3), p(9, 9)].map((q) => M.quoiSous(e, q, { tolerance: 0.4 }).find((c) => c.genre === 'piece'));
    expect(cibles[0]).toEqual(cibles[1]);
    expect(M.contourCible(e, cibles[0]!)!.points).toHaveLength(6);
    expect(Object.values(M.solsDedans(m)[0]!.surfaces)).toEqual([expect.closeTo(56, 6)]);
    // Ni coin ni mur sur la découpe intérieure.
    expect(M.quoiSous(e, p(4, 7), { tolerance: 0.4 }).map((c) => c.genre)).toEqual(['piece', 'maison']);
  });
});

describe('aimants des retouches', () => {
  it('un coin tiré se remet d’équerre, un mur s’arrête à une longueur ronde ou à hauteur d’un coin', () => {
    const e = maison();
    const id = e.maisons[0]!.id;
    const coin = M.mursSous(e, p(12, 8), { tolerance: 0.5 })[0] as Extract<M.ToucheMur, { genre: 'coin' }>;
    const a = M.aimanterCoin(e, id, coin.coinId, p(14.1, 8.12), O);
    expect(a.point.y).toBeCloseTo(8);
    expect(M.aimanterCoin(e, id, coin.coinId, p(14.1, 8.12), { ...O, aimant: false }).point).toEqual(p(14.1, 8.12));
    const pan = M.mursSous(e, p(12, 6), { tolerance: 0.5 })[0] as Extract<M.ToucheMur, { genre: 'pan' }>;
    const b = M.aimanterPan(e, id, pan.murId, M.distanceMur(e, id, pan.murId, p(13.6, 6)), O);
    const r = M.deplacerPan(e, id, pan.murId, b.distance);
    expect(M.contourMur(ok(r).etat, pan)!.points[0]!.x).toBeCloseTo(13.5);
    expect(b.aimants[0]!.sens).toBe('longueur');
    expect(M.aimanterPan(e, id, pan.murId, 1.33, { ...O, aimant: false }).distance).toBe(1.33);
  });

  it('une maison en L s’aimante par ses vrais murs, et un meuble ne se colle pas à la découpe', () => {
    let e = suivre({ ...vide(), terrain: { largeur: 40, hauteur: 40, graine: 1 } }, MUR, [[2, 2], [6, 2], [6, 7], [11, 7], [11, 11], [2, 11], [2, 2]]).etat;
    e = suivre(e, MUR, carre(20, 2, 26, 11)).etat;
    const a = M.aimanterDeplacement(e, { maisonId: e.maisons[1]!.id }, p(-8.8, 0.03), O);
    expect(a.d.x).toBeCloseTo(-9);
    const r = ok(M.deplacerMaison(e, e.maisons[1]!.id, a.d));
    expect(r.etat.maisons).toHaveLength(1);
    const meuble = { type: 'etagere' };
    expect(M.aimanterMeuble(e, meuble, p(4, 7.3), 0, { aimant: true, distance: 0.4 }).aimants).toEqual([]);
    expect(M.aimanterMeuble(e, meuble, p(2.6, 6), 0, { aimant: true, distance: 0.4 }).aimants).toHaveLength(1);
  });
});

it('au hasard : viser puis avancer donne toujours une phrase ou une partie saine', { timeout: 60000 }, () => {
  for (let graine = 1; graine <= 20; graine++) {
    const a = creerAlea(graine);
    let [e, chaine] = [vide(), M.nouvelleChaine(MUR)];
    let faits = 0;
    for (let k = 0; k < 60; k++) {
      const point = p(a.entre(0, 20), a.entre(0, 20));
      const t = M.viserChaine(e, chaine, point, { aimant: a.chance(0.8), distance: 0.35 });
      expect(Math.hypot(t.point.x - point.x, t.point.y - point.y), `graine ${graine}, pas ${k}`).toBeLessThan(0.8);
      const r = M.avancerChaine(e, chaine, t.point);
      if (!r.ok) {
        expect(r.raison).toMatch(/\.$/);
        if (a.chance(0.3)) chaine = M.nouvelleChaine(a.choix<M.OutilChaine>([MUR, { genre: 'trace', type: 'haie' }, { genre: 'mur', options: { genre: 'muret' } }]));
        continue;
      }
      faits++;
      e = geler(r.etat);
      expect(M.deserialiser(M.serialiser(e)), `graine ${graine}, pas ${k}`).toEqual({ ok: true, etat: e, reparations: [] });
      chaine = r.finie ? M.nouvelleChaine(MUR) : r.chaine;
      for (const c of M.mursSous(e, point, { tolerance: 1 })) expect(M.contourMur(e, c)).not.toBeNull();
    }
    expect(faits).toBeGreaterThan(8);
  }
});
