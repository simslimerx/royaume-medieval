import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { type PlanMaison, type PlanMurs, estEnMurs, placerOuvertures, segmentsMur } from '../../src/modele/plan';
import { creerAlea } from '../../src/rendu/alea';
import { creerMaison } from '../../src/rendu/maison';
import { geler, ok, p, refus, tracerPiece } from './outils';

type Reussi = Extract<M.ResultatMur, { ok: true }>;
const bien = (r: M.ResultatMur): Reussi => {
  if (!r.ok) throw new Error(`refusé : ${r.raison}`);
  geler(r.etat);
  return r;
};
const chaine = (e: EtatJeu, pts: readonly [number, number][], o: M.OptionsMur = {}): Reussi => pts.slice(1).reduce<Reussi>((s, q, i) => bien(M.poserMur(s.etat, p(...pts[i]!), p(...q), o)), { ok: true, etat: e });
const tracer = (e: EtatJeu, pts: readonly [number, number][], o: M.OptionsMur = {}): EtatJeu => chaine(e, pts, o).etat;
const carre = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const L: [number, number][] = [[2, 2], [6, 2], [6, 7], [11, 7], [11, 11], [2, 11], [2, 2]];
const vide = (): EtatJeu => geler(M.etatInitial());
const murEn = (e: EtatJeu, x: number, y: number): { maisonId: string; murId: string } => {
  const tous = M.batis(e).flatMap((m) => segmentsMur(m).map((s) => {
    const [a, b] = [M.versMonde(m, s.a), M.versMonde(m, s.b)];
    const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2)));
    return { maisonId: m.id, murId: s.murId!, d: Math.hypot(a.x + (b.x - a.x) * t - x, a.y + (b.y - a.y) * t - y) };
  }));
  const { d: _d, ...r } = tous.sort((q, r2) => q.d - r2.d)[0]!;
  return r;
};
const idDe = (r: M.ResultatDetaille): string => (ok(r).cible as { ouvertureId: string }).ouvertureId;
const placeDe = (e: EtatJeu, id: string) => {
  for (const m of M.batis(e)) for (const o of placerOuvertures(m)) if (o.ouverture.id === id) return { m, o, c: M.versMonde(m, o.centre), largeur: o.largeur };
  throw new Error(`${id} n’est nulle part`);
};
const relire = (e: EtatJeu, contexte = ''): void => expect(M.deserialiser(M.serialiser(e)), contexte).toEqual({ ok: true, etat: e, reparations: [] });

describe('poser sur n’importe quel mur', () => {
  it('pièce en L, cloison, mur libre, muret', () => {
    let e = tracer(vide(), L);
    e = tracer(e, [[2, 7], [6, 7]]);
    e = tracer(e, [[11, 8], [16, 8]]);
    e = tracer(e, [[16, 8], [16, 14]], { genre: 'muret' });
    for (const [x, y] of [[6, 5], [4, 7], [13, 8], [16, 11]] as const) {
      const r = ok(M.poserOuverture(e, { type: 'porte', ...murEn(e, x, y), ou: p(x, y), style: 'porte_planches' }));
      const { c, largeur } = placeDe(r.etat, idDe(r));
      expect(Math.hypot(c.x - x, c.y - y)).toBeLessThan(1e-6);
      expect(largeur).toBeCloseTo(0.85);
      e = geler(r.etat);
      relire(e);
    }
    expect(refus(M.poserOuverture(e, { type: 'fenetre', ...murEn(e, 16, 13), ou: 0.8 })).raison).toBe(M.RAISONS_OUVERTURE.muret);
    ok(M.poserOuvertureAuPoint(e, 'fenetre', p(11, 9.5), 0.3));
    refus(M.poserOuvertureAuPoint(e, 'porte', p(18, 18), 0.5));
    refus(M.poserOuverture(e, { type: 'porte', ...murEn(e, 6, 5), ou: 0.5, style: 'vitrail' }));
    refus(M.poserOuverture(e, { type: 'porte', ...murEn(e, 6, 5), murId: 'mur-perdu', ou: 0.5 }));
    refus(M.poserOuverture(e, { type: 'porte', ...murEn(e, 6, 5), ou: NaN }));
  });

  it('au droit d’une cloison, elle se met du côté le plus proche', () => {
    const e = tracer(tracer(vide(), carre(4, 4, 12, 8)), [[8, 4], [8, 8]]);
    const r = ok(M.poserOuverture(e, { type: 'porte', ...murEn(e, 6, 4), ou: p(8.1, 4) }));
    expect(placeDe(r.etat, idDe(r)).c.x).toBeGreaterThan(8.5);
  });

  it('trop de portes : refus clair', () => {
    let e = tracer(vide(), carre(4, 4, 7, 8));
    e = ok(M.poserOuverture(e, { type: 'porte', ...murEn(e, 5.5, 4), ou: 0.5 })).etat;
    expect(refus(M.poserOuverture(e, { type: 'porte', ...murEn(e, 5.5, 4), ou: 0.5 })).raison).toBe('Il n’y a pas assez de place sur ce mur pour une porte.');
  });
});

describe('passage sans porte', () => {
  it('toujours ouvert, sans battant, et il laisse entrer le froid', () => {
    const e = tracer(vide(), carre(4, 4, 12, 8));
    const r = ok(M.poserOuverture(e, { type: 'porte', libre: true, ...murEn(e, 8, 4), ou: 0.5 }));
    const id = idDe(r);
    const m = r.etat.maisons[0]!;
    expect(m.ouvertures[0]).toMatchObject({ libre: true, largeur: 1.1 });
    expect(M.battantDe(r.etat, id)).toBeNull();
    expect(M.battantSous(r.etat, p(8, 4), { tolerance: 0.4 })).toBeNull();
    expect(refus(M.basculerBattant(r.etat, id)).raison).toBe('Un passage n’a pas de porte.');
    refus(M.barrerPorte(r.etat, id));
    expect(M.peutPasser(r.etat, id, { id: 'inconnu' }, { heure: 23 })).toBe(true);
    expect(M.ouvertSurDehors(r.etat, m.id, m.pieces[0]!.id)).toMatchObject({ nombre: 1, passages: { nombre: 1 }, portes: { nombre: 0 } });
    expect(M.REGLES_PORTES.ouvertesDehors(r.etat, p(8, 6))).toBe(1);
    expect(() => creerMaison(m, { opaciteToit: 0 })).not.toThrow();
    relire(r.etat);
    ok(M.poserOuvertureAuPoint(e, 'porte', p(6, 8), 0.3, 2, undefined, true));
  });

  it('une porte devient passage et l’inverse ; son état s’oublie avec le battant', () => {
    const e = tracer(vide(), carre(4, 4, 12, 8));
    const r = ok(M.poserOuverture(e, { type: 'porte', ...murEn(e, 8, 4), ou: 0.5, style: 'porte_cloutee' }));
    const id = idDe(r);
    const maisonId = r.etat.maisons[0]!.id;
    const ouverte = ok(M.ouvrirBattant(r.etat, id)).etat;
    const passage = ok(M.changerOuverture(ouverte, maisonId, id, { libre: true })).etat;
    expect(passage.maisons[0]!.ouvertures[0]).toMatchObject({ id, libre: true });
    expect(passage.maisons[0]!.ouvertures[0]!.style).toBeUndefined();
    expect(passage.portes).toEqual({});
    const porte = ok(M.changerStyleOuverture(passage, { genre: 'ouverture', maisonId, ouvertureId: id }, 'porte_chene')).etat;
    expect(porte.maisons[0]!.ouvertures[0]).toMatchObject({ id, style: 'porte_chene' });
    expect(porte.maisons[0]!.ouvertures[0]!.libre).toBeUndefined();
  });

  it('compte comme une ouverture de toute la pièce, même en L', () => {
    let e = tracer(vide(), L);
    e = ok(M.poserOuverture(e, { type: 'porte', libre: true, ...murEn(e, 11, 9), ou: 0.5 })).etat;
    e = ok(M.poserOuverture(e, { type: 'porte', libre: true, ...murEn(e, 4, 2), ou: 0.5 })).etat;
    for (const q of e.maisons[0]!.pieces) expect(M.ouvertSurDehors(e, e.maisons[0]!.id, q.id).nombre).toBe(2);
  });
});

describe('glisser et régler la largeur', () => {
  const base = () => {
    const e = tracer(tracer(vide(), carre(4, 4, 14, 8)), [[9, 4], [9, 8]]);
    const r = ok(M.poserOuverture(e, { type: 'porte', ...murEn(e, 6, 4), ou: p(6, 4), style: 'porte_planches' }));
    return { e: geler(r.etat), id: idDe(r), m: r.etat.maisons[0]!.id };
  };

  it('glisse d’un angle à l’autre, par-dessus la cloison, sans changer de largeur', () => {
    const { e, id, m } = base();
    for (const [x, attendu] of [[7, 7], [9.1, 9 + 0.32 + 0.425], [12, 12], [30, 14 - 0.32 - 0.425], [-5, 4 + 0.32 + 0.425]] as const) {
      const r = ok(M.glisserOuverture(e, m, id, p(x, 6)));
      expect(placeDe(r.etat, id).c.x).toBeCloseTo(attendu, 5);
      expect(placeDe(r.etat, id).c.y).toBeCloseTo(4);
      expect(placeDe(r.etat, id).largeur).toBeCloseTo(0.85);
      relire(r.etat);
    }
    expect(ok(M.glisserOuverture(e, m, id, p(6, 4))).etat).toBe(e);
  });

  it('contourne une voisine', () => {
    const { e, id, m } = base();
    const f = ok(M.poserOuverture(e, { type: 'fenetre', ...murEn(e, 6, 4), ou: p(7.8, 4) }));
    const x = placeDe(ok(M.glisserOuverture(f.etat, m, id, p(7.7, 4))).etat, id).c.x;
    expect(Math.abs(x - 7.8)).toBeGreaterThan(0.4 + 0.425);
  });

  it('un bord se tire, l’autre ne bouge pas ; le modèle a ses bornes', () => {
    const { e, id, m } = base();
    const bords = M.bordsOuverture(e, m, id)!;
    const gauche = bords.a.x < bords.b.x ? 'a' : 'b';
    const droite = gauche === 'a' ? 'b' : 'a';
    expect([bords[gauche].x, bords[droite].x].map((v) => Math.round(v * 1000))).toEqual([5575, 6425]);
    const r = ok(M.reglerLargeur(e, m, id, droite, p(6.7, 5)));
    expect(r.bloque).toBeUndefined();
    expect(M.bordsOuverture(r.etat, m, id)![gauche].x).toBeCloseTo(5.575);
    expect(M.bordsOuverture(r.etat, m, id)![droite].x).toBeCloseTo(6.7);
    relire(r.etat);
    const { min, max } = M.bornesLargeur({ type: 'porte', style: 'porte_planches' });
    const large = ok(M.reglerLargeur(e, m, id, droite, p(13, 4)));
    expect([large.bloque, large.avis, placeDe(large.etat, id).largeur]).toEqual([true, M.RAISONS_OUVERTURE.large, expect.closeTo(max, 6)]);
    const etroite = ok(M.reglerLargeur(e, m, id, gauche, p(9, 4)));
    expect([etroite.avis, placeDe(etroite.etat, id).largeur]).toEqual([M.RAISONS_OUVERTURE.etroit, expect.closeTo(min, 6)]);
    expect(M.bordsOuverture(etroite.etat, m, id)![droite].x).toBeCloseTo(6.425);
  });

  it('s’arrête à l’angle et à la voisine', () => {
    const { e, id, m } = base();
    const pres = ok(M.glisserOuverture(e, m, id, p(4.8, 4))).etat;
    const b = M.bordsOuverture(pres, m, id)!;
    const gauche = b.a.x < b.b.x ? 'a' : 'b';
    const r = ok(M.reglerLargeur(pres, m, id, gauche, p(2, 4)));
    expect(M.bordsOuverture(r.etat, m, id)![gauche].x).toBeGreaterThan(4.319);
    expect(r.avis).toBe(M.RAISONS_OUVERTURE.place);
  });

  it('les bornes de tous les modèles encadrent leur largeur conseillée', () => {
    for (const style of ['porte_planches', 'porte_double', 'porte_ferree', 'volet_bois', 'fenetre_saillie', 'vitrail']) {
      const type = M.typeDuStyle(style)!;
      const { min, max } = M.bornesLargeur({ type, style });
      expect(min).toBeLessThan(max);
      const e = tracer(vide(), carre(2, 2, 12, 8));
      const r = ok(M.poserOuverture(e, { type, style, ...murEn(e, 7, 2), ou: 0.5 }));
      const l = placeDe(r.etat, idDe(r)).largeur;
      expect(l).toBeGreaterThanOrEqual(min);
      expect(l).toBeLessThanOrEqual(max);
    }
  });

  it('se déplace sur un autre mur ou une autre maison en gardant son état', () => {
    let e = tracer(tracer(vide(), carre(2, 2, 7, 7)), carre(10, 2, 16, 8));
    const r = ok(M.poserOuverture(e, { type: 'porte', ...murEn(e, 4, 2), ou: 0.5 }));
    const id = idDe(r);
    const m = r.etat.maisons[0]!.id;
    e = geler(ok(M.barrerPorte(r.etat, id)).etat);
    const s = ok(M.deplacerOuverture(e, m, id, p(16, 5)));
    expect(s.cible).toMatchObject({ maisonId: e.maisons[1]!.id, ouvertureId: id });
    expect(placeDe(s.etat, id).c.x).toBeCloseTo(16);
    expect(M.battantDe(s.etat, id)).toMatchObject({ barree: true });
    relire(s.etat);
  });
});

describe('une pièce sans entrée se signale', () => {
  it('la maison qui se ferme, puis la cloison ; la porte proposée se pose telle quelle', () => {
    const r = chaine(vide(), carre(4, 4, 12, 8));
    expect(r.sansEntree).toHaveLength(1);
    const e = ok(M.poserOuverture(r.etat, r.sansEntree![0]!.proposition!)).etat;
    expect(M.piecesSansEntree(e, e.maisons[0]!.id)).toEqual([]);
    const s = bien(M.poserMur(e, p(9.5, 4), p(9.5, 8)));
    expect(s.sansEntree).toHaveLength(1);
    const [sans] = s.sansEntree!;
    const cloison = segmentsMur(s.etat.maisons[0]!).find((x) => x.type === 'cloison')!;
    expect(sans!.proposition).toMatchObject({ murId: cloison.murId });
    const fin = ok(M.poserOuverture(s.etat, sans!.proposition!)).etat;
    expect(M.piecesSansEntree(fin, fin.maisons[0]!.id)).toEqual([]);
  });

  it('un passage suffit, une fenêtre non ; ce qui n’a pas changé ne se répète pas', () => {
    let e = tracer(vide(), carre(4, 4, 12, 8));
    e = ok(M.poserOuvertureAuPoint(e, 'fenetre', p(6, 4), 0.3)).etat;
    const id = e.maisons[0]!.id;
    expect(M.piecesSansEntree(e, id)).toHaveLength(1);
    expect(bien(M.changerMateriauMur(e, id, 'pierre')).sansEntree).toBeUndefined();
    const { maisonId, murId } = murEn(e, 12, 6);
    expect(bien(M.deplacerPan(e, maisonId, murId, 1)).sansEntree).toBeUndefined();
    e = ok(M.poserOuverture(e, { type: 'porte', libre: true, ...murEn(e, 8, 8), ou: 0.5 })).etat;
    expect(M.piecesSansEntree(e, id)).toEqual([]);
  });

  it('retirer le mur qui portait la seule porte le dit', () => {
    let e = tracer(tracer(vide(), carre(4, 4, 12, 8)), [[7, 4], [7, 8]]);
    e = tracer(e, [[9.5, 4], [9.5, 8]]);
    e = ok(M.poserOuverture(e, { type: 'porte', ...murEn(e, 7, 6), ou: 0.5 })).etat;
    const { maisonId, murId } = murEn(e, 7, 6);
    expect(bien(M.supprimerMur(e, maisonId, murId)).sansEntree).toHaveLength(1);
  });
});

describe('au hasard', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('portes et volets gardent leur état à travers toutes les retouches (graine %i)', { timeout: 120000 }, (graine) => {
    const a = creerAlea(graine);
    let e: EtatJeu = geler({ ...tracer({ ...M.etatInitial(graine), terrain: { largeur: 30, hauteur: 30, graine } }, L.map(([x, y]): [number, number] => [x + 4, y + 4])) });
    const demi = (): number => Math.round(a.entre(0, 30) * 2) / 2;
    const faits = new Map<string, number>();
    for (let k = 0; k < 220; k++) {
      const batis = M.batis(e) as readonly PlanMurs[];
      const m = batis.length ? a.choix(batis) : null;
      const o = m?.ouvertures.length ? a.choix(m.ouvertures) : null;
      const pres = (q: { x: number; y: number }, n: number) => p(q.x + a.entre(-n, n), q.y + a.entre(-n, n));
      const gestes: Record<string, () => M.ResultatDetaille> = {
        mur: () => { const d = m ? M.versMonde(m, a.choix(m.coins)) : p(demi(), demi()); return M.poserMur(e, d, a.chance(0.5) && m ? M.versMonde(m, a.choix(m.coins)) : p(demi(), demi()), { ...(a.chance(0.1) && { genre: 'muret' as const }) }); },
        ...(m && {
          porte: () => M.poserOuverture(e, { type: a.choix(['porte', 'fenetre']), maisonId: m.id, murId: a.choix(m.murs).id, ou: a.suivant(), libre: a.chance(0.2), style: undefined }),
          volet: () => M.poserOuverture(e, { type: 'fenetre', maisonId: m.id, murId: a.choix(m.murs).id, ou: a.suivant(), style: 'volet_bois' }),
          point: () => M.poserOuvertureAuPoint(e, a.choix(['porte', 'fenetre']), pres(M.versMonde(m, a.choix(m.coins)), 2), 1),
          coin: () => { const c = a.choix(m.coins); return M.deplacerCoin(e, m.id, c.id, pres(M.versMonde(m, c), 2)); },
          pan: () => M.deplacerPan(e, m.id, a.choix(m.murs).id, a.entre(-2, 2)),
          oter: () => (a.chance(0.3) ? M.supprimerMur(e, m.id, a.choix(m.murs).id) : M.couperMur(e, m.id, a.choix(m.murs).id, a.suivant())),
          genre: () => M.changerGenreMur(e, m.id, a.choix(m.murs).id, a.choix(['muret' as const, null, null, null])),
          bouger: () => (a.chance(0.5) ? M.deplacerMaison(e, m.id, pres(p(0, 0), 4)) : M.tournerMaison(e, m.id, a.entre(-1, 1))),
        }),
        ...(m && o && {
          glisser: () => M.glisserOuverture(e, m.id, o.id, pres(placeDe(e, o.id).c, 4)),
          largeur: () => { const b = a.choix(['a', 'b'] as const); return M.reglerLargeur(e, m.id, o.id, b, pres(M.bordsOuverture(e, m.id, o.id)![b], 1)); },
          emmener: () => M.deplacerOuverture(e, m.id, o.id, p(demi(), demi())),
          transformer: () => M.changerOuverture(e, m.id, o.id, a.choix([{ libre: true }, { libre: false }, { largeur: a.entre(0, 3) }, { type: 'porte' as const }])),
          basculer: () => M.basculerBattant(e, o.id), basculer2: () => M.basculerBattant(e, o.id), barrer: () => M.barrerPorte(e, o.id),
        }),
      };
      const nom = a.choix(Object.keys(gestes));
      const contexte = `graine ${graine}, pas ${k}, ${nom}`;
      const r = gestes[nom]!();
      if (!r.ok) {
        expect(r.raison, contexte).toMatch(/\.$/);
        continue;
      }
      if (r.etat === e) continue;
      geler(r.etat);
      faits.set(nom, (faits.get(nom) ?? 0) + 1);
      relire(r.etat, contexte);
      const apres = new Map(M.batis(r.etat).flatMap((x: PlanMaison) => x.ouvertures).map((x) => [x.id, x]));
      if (!['basculer', 'basculer2', 'barrer', 'transformer'].includes(nom)) {
        for (const q of batis.flatMap((x) => x.ouvertures)) {
          if (!apres.has(q.id)) continue;
          expect(r.etat.portes?.[q.id], contexte).toEqual(e.portes?.[q.id]);
          expect(r.etat.volets?.[q.id], contexte).toEqual(e.volets?.[q.id]);
          expect(apres.get(q.id)!.style, contexte).toBe(q.style);
        }
      }
      for (const x of M.batis(r.etat)) {
        expect(estEnMurs(x), contexte).toBe(true);
        const places = placerOuvertures(x);
        expect(places.length, contexte).toBe(x.ouvertures.length);
        for (const q of places) {
          // Loin des angles, sans se marcher dessus, jamais de fenêtre dans un muret.
          const l = Math.hypot(q.segment.b.x - q.segment.a.x, q.segment.b.y - q.segment.a.y);
          expect(Math.min(q.s, l - q.s) - q.largeur / 2, contexte).toBeGreaterThan(0.319);
          if (q.segment.genre === 'muret') expect(q.ouverture.type, contexte).toBe('porte');
          for (const z of places) if (z !== q && z.segment === q.segment) expect(Math.abs(z.s - q.s) - (z.largeur + q.largeur) / 2, contexte).toBeGreaterThan(0.149);
        }
        for (const s of M.piecesSansEntree(r.etat, x.id)) if (s.proposition) ok(M.poserOuverture(r.etat, s.proposition));
      }
      e = r.etat;
    }
    expect(faits.size).toBeGreaterThan(9);
  });
});

describe('portillons', () => {
  const HORS = 'Un portillon se pose dans un muret.';
  const STYLES = [['portillon_lattes', 'porte_planches'], ['portillon_barreaux', 'porte_chene'], ['grille_forgee', 'porte_double']] as const;
  /** Une maison, et un muret à côté, de (4, 14) à (12, 14). */
  const decor = () => tracer(tracer(vide(), carre(4, 4, 12, 8)), [[4, 14], [12, 14]], { genre: 'muret' });
  const pose = (style: string = STYLES[0][0]) => {
    const r = ok(M.poserOuverture(decor(), { type: 'porte', ...murEn(decor(), 8, 14), ou: 0.5, style }));
    return { e: geler(r.etat), id: idDe(r), maisonId: r.etat.enceintes![0]!.id };
  };
  const styleDe = (e: EtatJeu, id: string) => M.batis(e).flatMap((m) => m.ouvertures).find((o) => o.id === id)!.style;

  it.each(STYLES)('%s : dans un muret, pas dans un mur plein', (style) => {
    const { e } = pose(style);
    relire(e);
    expect(refus(M.poserOuverture(e, { type: 'porte', ...murEn(e, 8, 4), ou: 0.5, style })).raison).toBe(HORS);
    expect(refus(M.poserOuvertureAuPoint(e, 'porte', p(8, 4), 0.3, undefined, style)).raison).toBe(HORS);
    ok(M.poserOuvertureAuPoint(e, 'porte', p(5.5, 14), 0.3, undefined, style));
    // Une maison encore en pièces n'a que des murs pleins.
    const vieille = ok(tracerPiece(M.etatInitial(), p(2, 2), p(8, 6))).etat;
    expect(refus(M.poserOuvertureAuPoint(vieille, 'porte', p(5, 2), 0.3, undefined, style)).raison).toBe(HORS);
  });

  it('changer de modèle : refusé dans un mur plein, permis dans un muret, dans les deux sens', () => {
    const { e, id, maisonId } = pose();
    const cible = { genre: 'ouverture', maisonId, ouvertureId: id } as const;
    const porte = ok(M.changerStyleOuverture(e, cible, 'porte_cloutee')).etat;
    expect(styleDe(ok(M.changerStyleOuverture(porte, cible, 'grille_forgee')).etat, id)).toBe('grille_forgee');
    const passage = ok(M.changerOuverture(e, maisonId, id, { libre: true })).etat;
    expect(styleDe(passage, id)).toBeUndefined();
    const r = ok(M.poserOuverture(e, { type: 'porte', ...murEn(e, 8, 4), ou: 0.5 }));
    expect(refus(M.changerStyleOuverture(r.etat, r.cible as typeof cible, 'portillon_lattes')).raison).toBe(HORS);
  });

  it('ne quitte pas son muret pour un mur plein, et le dit ; une porte ordinaire, si', () => {
    const { e, id, maisonId } = pose();
    expect(ok(M.deplacerOuverture(e, maisonId, id, p(8, 8)))).toMatchObject({ etat: e, bloque: true, avis: HORS });
    const autre = tracer(e, [[14, 4], [14, 12]], { genre: 'muret' });
    expect(placeDe(ok(M.deplacerOuverture(autre, maisonId, id, p(14, 8))).etat, id).c.x).toBeCloseTo(14);
    const porte = ok(M.changerStyleOuverture(e, { genre: 'ouverture', maisonId, ouvertureId: id }, 'porte_cloutee')).etat;
    expect(placeDe(ok(M.deplacerOuverture(porte, maisonId, id, p(8, 8))).etat, id).c.y).toBeCloseTo(8);
    expect(placeDe(ok(M.glisserOuverture(e, maisonId, id, p(5, 8))).etat, id).c).toMatchObject({ y: 14 });
  });

  it.each(STYLES)('%s devient %s quand le muret devient un mur plein, et garde son état', (style, porte) => {
    const { e, id, maisonId } = pose(style);
    const ouverte = ok(M.ouvrirBattant(e, id)).etat;
    const r = bien(M.changerGenreMur(ouverte, maisonId, murEn(e, 5, 14).murId, null));
    expect([styleDe(r.etat, id), r.avis, r.etat.portes?.[id]]).toEqual([porte, 'Un portillon est devenu une porte.', { ouverte: true }]);
    relire(r.etat);
    // Dans l'autre sens, une porte ordinaire reste ce qu'elle est.
    const s = bien(M.changerGenreMur(r.etat, maisonId, murEn(r.etat, 5, 14).murId, 'muret'));
    expect([styleDe(s.etat, id), s.avis]).toEqual([porte, undefined]);
  });

  it('une sauvegarde qui en met un dans un mur plein est réparée', () => {
    const reparation = 'Un portillon hors d’un muret est devenu une porte.';
    const r = ok(M.poserOuverture(decor(), { type: 'porte', ...murEn(decor(), 8, 4), ou: 0.5, style: 'porte_cloutee' })).etat;
    const vieille = ok(M.poserOuvertureAuPoint(ok(tracerPiece(M.etatInitial(), p(2, 2), p(8, 6))).etat, 'porte', p(5, 2), 0.3, undefined, 'porte_cloutee')).etat;
    for (const e of [r, vieille]) {
      const lu = M.deserialiser(M.serialiser(e).replace('porte_cloutee', 'portillon_barreaux'));
      if (!lu.ok) throw new Error(lu.raison);
      expect(lu.reparations).toEqual([reparation]);
      expect(lu.etat.maisons[0]!.ouvertures[0]!.style).toBe('porte_chene');
    }
  });
});
