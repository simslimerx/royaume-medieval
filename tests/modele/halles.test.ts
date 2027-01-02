import { afterAll, describe, expect, it } from 'vitest';
import { PART_POTEAUX, devisMaison } from '../../src/economie/couts';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { type PlanMaison, type PlanMurs, SANS_SOL, estConvexe, estEnMurs, placerOuvertures, segmentsMur } from '../../src/modele/plan';
import { accorder } from '../../src/modele/pont';
import { creerAlea } from '../../src/rendu/alea';
import { chemin, geler, ok, p, refus } from './outils';

type Reussi = Extract<M.ResultatMur, { ok: true }>;
const bien = (r: M.ResultatMur): Reussi => ok(r) as Reussi;
const P = { genre: 'poteaux' as const };
const vide = (): EtatJeu => geler(M.etatInitial());
const tracer = (e: EtatJeu, pts: [number, number][], o: M.OptionsMur = {}): Reussi =>
  pts.slice(1).reduce<Reussi>((r, [x, y], i) => bien(M.poserMur(r.etat, p(...pts[i]!), p(x, y), o)), { ok: true, etat: e });
const carre = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const murs = (m: PlanMaison | undefined): PlanMurs => { if (!m || !estEnMurs(m)) throw new Error('pas en murs'); return m; };
const murEn = (e: EtatJeu, x: number, y: number): [string, string] => {
  const tous = M.batis(e).flatMap((m) => segmentsMur(m).map((s) => ({ m: m.id, id: s.murId!, c: M.versMonde(m, p((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2)) })));
  const { m, id } = tous.sort((a, b) => Math.hypot(a.c.x - x, a.c.y - y) - Math.hypot(b.c.x - x, b.c.y - y))[0]!;
  return [m, id];
};
const pieceEn = (e: EtatJeu, x: number, y: number) => M.pieceSous(e, p(x, y))!.piece;
const genre = (e: EtatJeu, x: number, y: number, g: M.GenreMur | null) => M.changerGenreMur(e, ...murEn(e, x, y), g);
const relue = (e: EtatJeu) => expect(M.deserialiser(M.serialiser(e))).toEqual({ ok: true, etat: e, reparations: [] });
/** Une pièce (2..8) et, à sa droite, un appentis sur poteaux (8..11). */
const PORCHE: [number, number][] = [[8, 2], [11, 2], [11, 6], [8, 6]];
const maison = (): EtatJeu => tracer(vide(), carre(2, 2, 8, 6), { sol: 'bois' }).etat;
const avecPorche = (): EtatJeu => geler(tracer(maison(), PORCHE, P).etat);
const halle = (): EtatJeu => geler(tracer(vide(), carre(2, 2, 10, 7), P).etat);

describe('tracer une halle', () => {
  it('quatre rangées de poteaux : un toit, pas de sol, pas de question d’entrée', () => {
    const r = tracer(vide(), carre(2, 2, 10, 7), { ...P, sol: 'bois', toit: 'tuiles' });
    expect(r.etat.maisons).toHaveLength(1);
    expect(r.etat.maisons[0]!.toit).toBe('tuiles');
    expect(pieceEn(r.etat, 5, 5).sol).toBe(SANS_SOL);
    expect([r.sansEntree, r.avis, r.fermees?.length]).toEqual([undefined, undefined, 1]);
    expect(M.piecesSansEntree(r.etat, r.maisonId!)).toEqual([]);
    expect([p(5, 5), p(1, 1)].map((q) => M.lieuSous(r.etat, q))).toEqual(['halle', 'dehors']);
    relue(r.etat);
  });
  it('en chaîne, comme un mur', () => {
    let chaine = M.nouvelleChaine({ genre: 'mur', options: P });
    let e = vide();
    for (const q of carre(2, 2, 8, 6)) {
      const r = M.avancerChaine(e, chaine, p(...q));
      if (!r.ok) throw new Error(r.raison);
      e = r.etat;
      if (r.chaine) chaine = r.chaine;
    }
    expect(M.lieuSous(e, p(5, 4))).toBe('halle');
  });
  it('un appentis part du mur d’une maison ; le mur commun est une façade, sans que le segment change', () => {
    const e = avecPorche();
    const m = murs(e.maisons[0]);
    expect([pieceEn(e, 5, 4).sol, pieceEn(e, 9, 4).sol]).toEqual(['bois', SANS_SOL]);
    const [, id] = murEn(e, 8, 4);
    const s = segmentsMur(m).find((x) => x.murId === id)!;
    expect(s.type).toBe('cloison');
    const f = M.facade(m, s)!;
    expect(f).toMatchObject({ type: 'exterieur', piece: pieceEn(e, 5, 4).id, autre: pieceEn(e, 9, 4).id });
    // La normale sort de la pièce, vers la halle.
    const c = M.versMonde(m, p((f.a.x + f.b.x) / 2 + f.normale.x * 0.5, (f.a.y + f.b.y) / 2 + f.normale.y * 0.5));
    expect(M.pieceSous(e, c)!.piece.id).toBe(f.autre);
    relue(e);
  });
  it('des poteaux au milieu d’une pièce fermée font une salle à colonnes, pas une halle', () => {
    const e = bien(M.poserMur(maison(), p(5, 2), p(5, 6), P)).etat;
    expect([p(3, 4), p(7, 4)].map((q) => [M.lieuSous(e, q), pieceEn(e, q.x, q.y).sol])).toEqual([['dedans', 'bois'], ['dedans', 'bois']]);
    const id = e.maisons[0]!.id;
    expect(M.piecesSansEntree(e, id)).toHaveLength(2);
    // Une seule porte suffit pour les deux parts, et le froid qu'elle laisse entrer aussi se partage.
    const [, mur] = murEn(e, 2, 4);
    const r = ok(M.poserOuverture(e, { type: 'porte', maisonId: id, murId: mur, ou: 0.5, libre: true })).etat;
    expect(M.piecesSansEntree(r, id)).toEqual([]);
    expect(M.ouvertSurDehors(r, id, pieceEn(r, 7, 4).id).passages.nombre).toBe(1);
  });
  it('un arbre au milieu en fait une cour', () => {
    const e = ok(M.poserExterieur(vide(), { type: 'chene', point: p(6, 4.5) })).etat;
    const r = tracer(e, carre(2, 2, 10, 7), P);
    expect(r.avis).toBe('Un arbre pousse au milieu : c’est une cour, sans toit.');
    expect(r.etat.maisons).toHaveLength(0);
  });
});

describe('sous la halle', () => {
  it('objets, clôtures, chemins et meubles y tiennent ; un arbre aussi peu que dans une maison', () => {
    let e = halle();
    e = ok(M.poserExterieur(e, { type: 'puits', point: p(6, 4.5) })).etat;
    expect(e.exterieurs[0]).toMatchObject(p(6, 4.5));
    e = ok(M.poserMeuble(e, { type: 'table_bois', point: p(4, 4) })).etat;
    expect(e.meubles[0]!.maisonId).toBe(e.maisons[0]!.id);
    e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [p(1, 6), p(12, 6)] })).etat;
    e = chemin(e, [p(1, 3), p(12, 3)], 'terre_battue', 1);
    expect(M.solPeintEn(e, p(6, 3))).toBe('terre_battue');
    relue(e);
    // Un arbre, lui, s'écarte ; un objet aussi, d'une pièce fermée.
    for (const [ici, type] of [[halle(), 'chene'], [maison(), 'puits']] as const) {
      const r = M.poserExterieur(ici, { type, point: p(5, 4) });
      if (r.ok) expect(M.lieuSous(r.etat, r.etat.exterieurs[0]!)).toBe('dehors');
    }
  });
  it('on couvre un puits et une clôture déjà là', () => {
    let e = ok(M.poserExterieur(vide(), { type: 'puits', point: p(6, 4.5) })).etat;
    e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [p(1, 6.2), p(12, 6.2)] })).etat;
    const r = tracer(e, carre(2, 2, 10, 7), P);
    expect(r.avis).toBeUndefined();
    expect(M.lieuSous(r.etat, p(6, 4.5))).toBe('halle');
    relue(r.etat);
    // La fermer enfermerait le puits, ou couperait la clôture.
    refus(genre(r.etat, 10, 4.5, null));
    let s = r.etat;
    s = ok(genre(s, 6, 2, null)).etat;
    s = ok(genre(s, 6, 7, null)).etat;
    refus(genre(s, 10, 4.5, null));
  });
  it('fermer tous les côtés autour d’un puits se refuse : la halle ne perd pas son toit', () => {
    let e = ok(M.poserExterieur(halle(), { type: 'puits', point: p(6, 4.5) })).etat;
    for (const [x, y] of [[6, 2], [6, 7], [2, 4.5]] as const) e = ok(genre(e, x, y, null)).etat;
    refus(genre(e, 10, 4.5, null));
  });
  it('une clôture ne traverse pas un côté plein', () => {
    const e = ok(genre(halle(), 10, 4.5, null)).etat;
    expect(refus(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [p(4, 5), p(14, 5)] })).raison).toBe('Le tracé traverse un mur.');
  });
  it('le sol : aucun, puis un, puis aucun', () => {
    const e = halle();
    const [id, piece] = [e.maisons[0]!.id, pieceEn(e, 5, 5).id];
    const r = ok(M.changerSol(e, id, piece, 'pierre')).etat;
    expect(pieceEn(r, 5, 5).sol).toBe('pierre');
    expect([M.lieuSous(r, p(5, 5)), M.piecesSansEntree(r, id).length]).toEqual(['halle', 0]);
    ok(M.poserExterieur(r, { type: 'puits', point: p(6, 4.5) }));
    relue(r);
    expect(pieceEn(ok(M.changerSol(r, id, piece, SANS_SOL)).etat, 5, 5).sol).toBe(SANS_SOL);
    const m = avecPorche();
    expect(refus(M.changerSol(m, m.maisons[0]!.id, pieceEn(m, 5, 4).id, SANS_SOL)).raison).toBe('Seul un toit sur poteaux peut se passer de sol.');
  });
});

describe('portes, froid et gens', () => {
  it('une porte entre la pièce et l’appentis donne dehors, et se barre', () => {
    const e = avecPorche();
    const [id, mur] = murEn(e, 8, 4);
    const r = ok(M.poserOuverture(e, { type: 'porte', maisonId: id, murId: mur, ou: 0.5 })).etat;
    const m = r.maisons[0]!;
    expect(M.battantsDe(r, m, { heure: 23 })).toMatchObject([{ exterieure: true, barree: true, pieceId: pieceEn(r, 5, 4).id }]);
    const o = ok(M.ouvrirBattant(ok(M.debarrerPorte(r, m.ouvertures[0]!.id)).etat, m.ouvertures[0]!.id)).etat;
    expect(M.ouvertSurDehors(o, id, pieceEn(o, 5, 4).id).portes.nombre).toBe(1);
    // Toit fermé, elle se touche quand même : elle est sur la façade.
    expect(M.battantSous(r, M.versMonde(m, placerOuvertures(m)[0]!.centre), { tolerance: 0.3, toitsOuverts: [] })).not.toBeNull();
    relue(o);
  });
  it('une halle est toujours ouverte au froid', () => {
    const e = avecPorche();
    expect(M.ouvertSurDehors(e, e.maisons[0]!.id, pieceEn(e, 9, 4).id).passages).toEqual({ nombre: 3, surface: 20 });
    expect(M.REGLES_PORTES.ouvertesDehors(e, p(9, 4))).toBe(3);
    expect(M.REGLES_PORTES.ouvertesDehors(e, p(5, 4))).toBe(0);
  });
  it('quelqu’un sous l’appentis n’occupe pas la maison', () => {
    const e = avecPorche();
    const avec = (x: number): EtatJeu => ({ ...e, simulation: { personnes: [{ id: 'a', x, y: 4, activite: { genre: 'flaner' } }] } as unknown as EtatJeu['simulation'] });
    expect([5, 9].map((x) => M.maisonOccupee(avec(x), e.maisons[0]!))).toEqual([true, false]);
  });
  it('ni porte ni fenêtre entre des poteaux', () => {
    const e = halle();
    const [maisonId, murId] = murEn(e, 10, 4.5);
    expect(refus(M.poserOuverture(e, { type: 'porte', maisonId, murId, ou: 0.5 })).raison).toBe('On passe déjà entre les poteaux.');
  });
});

describe('retouches', () => {
  it('mur plein, poteaux, muret, et retour', () => {
    let e = maison();
    const [id, mur] = murEn(e, 5, 2);
    e = ok(M.poserOuverture(e, { type: 'fenetre', maisonId: id, murId: mur, ou: 0.5 })).etat;
    const r = bien(genre(e, 5, 2, 'poteaux'));
    // La pièce devient une halle ; elle garde son sol et perd sa fenêtre.
    expect([pieceEn(r.etat, 5, 4).sol, r.etat.maisons[0]!.ouvertures.length, r.ouverturesRetirees?.length]).toEqual(['bois', 0, 1]);
    expect([r.avis, ...(r.autresAvis ?? [])]).toContain('Cette pièce est maintenant ouverte sur le dehors.');
    expect(M.lieuSous(r.etat, p(5, 4))).toBe('halle');
    relue(r.etat);
    const s = bien(genre(r.etat, 5, 2, 'muret'));
    expect([s.etat.maisons.length, s.etat.enceintes!.length]).toEqual([0, 1]);
    const t = bien(genre(s.etat, 5, 2, 'poteaux'));
    expect([M.lieuSous(t.etat, p(5, 4)), pieceEn(t.etat, 5, 4).sol]).toEqual(['halle', 'bois']);
    expect(M.lieuSous(bien(genre(t.etat, 5, 2, null)).etat, p(5, 4))).toBe('dedans');
  });
  it('une halle qu’on ferme reçoit un sol, et demande une porte', () => {
    let e = halle();
    let r: Reussi | null = null;
    for (const [x, y] of [[6, 2], [6, 7], [2, 4.5], [10, 4.5]] as const) e = (r = bien(genre(e, x, y, null))).etat;
    expect([M.lieuSous(e, p(5, 5)), pieceEn(e, 5, 5).sol, r!.sansEntree?.length]).toEqual(['dedans', 'terre_battue', 1]);
    relue(e);
  });
  it('tirer un coin, ôter une rangée, la remettre', () => {
    const e = halle();
    const m = murs(e.maisons[0]);
    const coin = m.coins.find((c) => { const w = M.versMonde(m, c); return Math.hypot(w.x - 10, w.y - 7) < 0.1; })!;
    const r = bien(M.deplacerCoin(e, m.id, coin.id, p(12, 9))).etat;
    expect(M.lieuSous(r, p(11, 8))).toBe('halle');
    relue(r);
    const s = bien(M.supprimerMur(r, ...murEn(r, 6, 2))).etat;
    expect(s.enceintes).toHaveLength(1);
    relue(s);
    expect(pieceEn(bien(M.poserMur(s, p(2, 2), p(10, 2), P)).etat, 5, 5).sol).toBe(SANS_SOL);
  });
  it('bouger, tourner, copier avec ce qu’elle abrite', () => {
    const e = ok(M.poserMeuble(avecPorche(), { type: 'table_bois', point: p(9.5, 4) })).etat;
    const id = e.maisons[0]!.id;
    for (const r of [M.deplacerMaison(e, id, p(3, 4)), M.tournerMaison(e, id, 0.5), M.dupliquerMaison(e, id)]) {
      const s = ok(r).etat;
      const t = s.meubles[s.meubles.length - 1]!;
      expect(M.lieuSous(s, M.poseMonde(s, t))).toBe('halle');
      relue(s);
    }
  });
});

describe('devis', () => {
  const postes = (e: EtatJeu) => Object.fromEntries(devisMaison(e.maisons[0]!).postes.map((x) => [`${x.poste}/${x.materiau}`, Math.round(x.quantite * 100) / 100]));
  it('une halle : un toit, une part de mur, pas de sol', () => {
    expect(postes(halle())).toEqual({ 'mur/bois': 26 * PART_POTEAUX, 'toit/chaume': 40 });
  });
  it('le mur entre la pièce et l’appentis se paie comme une façade', () => {
    expect(postes(avecPorche())).toEqual({ 'mur/bois': 20 + 10 * PART_POTEAUX, 'sol/bois': 24, 'toit/chaume': 36 });
  });
});

describe('au hasard', () => {
  const tous = new Set<string>();
  afterAll(() => expect([...tous].sort()).toEqual(['facade', 'halle', 'piece']));
  it.each([1, 2, 3, 18, 21, 58, 86])('150 gestes avec des poteaux gardent une partie saine (graine %i)', { timeout: 120000 }, (graine) => {
    const a = creerAlea(graine);
    let e: EtatJeu = geler({ ...M.etatInitial(graine), terrain: { largeur: 30, hauteur: 30, graine } });
    const demi = (): number => Math.round(a.entre(0, 30) * 2) / 2;
    const vus = new Set<string>();
    for (let k = 0; k < 150; k++) {
      const batis = M.batis(e);
      const m = batis.length ? murs(a.choix(batis)) : null;
      const coin = () => (m && a.chance(0.6) ? M.versMonde(m, a.choix(m.coins)) : p(demi(), demi()));
      const g = () => a.choix([undefined, 'poteaux' as const, 'poteaux' as const, 'muret' as const]);
      const poser = () => { const d = coin(); const q = g(); return M.poserMur(e, d, a.chance(0.5) ? coin() : p(d.x + Math.round(a.entre(-6, 6)), d.y + Math.round(a.entre(-6, 6))), q ? { genre: q } : {}); };
      const gestes: Record<string, () => M.ResultatDetaille> = {
        poser, poser2: poser, poser3: poser,
        forme: () => {
          const [x, y, l, h] = [demi(), demi(), a.entier(3, 8), a.entier(3, 8)];
          let s: EtatJeu = e;
          for (const [q, r] of [[p(x, y), p(x + l, y)], [p(x + l, y), p(x + l, y + h)], [p(x + l, y + h), p(x, y + h)], [p(x, y + h), p(x, y)]] as const) { const t = M.poserMur(s, q, r, a.chance(0.6) ? P : {}); if (!t.ok) return t; s = t.etat; }
          return { ok: true, etat: s };
        },
        ...(m && {
          coin: () => { const c = a.choix(m.coins); const w = M.versMonde(m, c); return M.deplacerCoin(e, m.id, c.id, p(w.x + a.entre(-3, 3), w.y + a.entre(-3, 3))); },
          pan: () => M.deplacerPan(e, m.id, a.choix(m.murs).id, a.entre(-3, 3)),
          oter: () => M.supprimerMur(e, m.id, a.choix(m.murs).id),
          genre: () => M.changerGenreMur(e, m.id, a.choix(m.murs).id, a.choix(['poteaux' as const, null, null, 'muret' as const])),
          genre2: () => M.changerGenreMur(e, m.id, a.choix(m.murs).id, a.choix(['poteaux' as const, null])),
          sol: () => (m.pieces.length ? M.changerSol(e, m.id, a.choix(m.pieces).id, a.choix(['pierre', SANS_SOL])) : { ok: true, etat: e }),
          bouger: () => M.deplacerMaison(e, m.id, p(a.entre(-6, 6), a.entre(-6, 6))),
          tourner: () => M.tournerMaison(e, m.id, a.entre(-1, 1)),
          copier: () => (batis.length < 6 ? M.dupliquerMaison(e, m.id) : M.supprimerMaison(e, m.id)),
        }),
        meuble: () => M.poserMeuble(e, { type: a.choix(['table_bois', 'coffre']), point: p(demi(), demi()), angle: a.entre(-2, 2) }),
        maison: () => { const [x, y] = [demi(), demi()]; let s: EtatJeu = e; const c = carre(x, y, x + 5, y + 4); for (let i = 0; i < 4; i++) { const t = M.poserMur(s, p(...c[i]!), p(...c[i + 1]!)); if (!t.ok) return t; s = t.etat; } return { ok: true, etat: s }; },
        appentis: () => {
          const s = m && segmentsMur(m).find((x) => x.type === 'exterieur' && !x.genre);
          if (!s) return { ok: true, etat: e };
          const au = (v: { x: number; y: number }, k: number) => M.versMonde(m!, p(v.x + s.normale.x * k, v.y + s.normale.y * k));
          const pts = [au(s.a, 0), au(s.a, 2.5), au(s.b, 2.5), au(s.b, 0)];
          let r: EtatJeu = e;
          for (let i = 0; i < 3; i++) { const t = M.poserMur(r, pts[i]!, pts[i + 1]!, P); if (!t.ok) return t; r = t.etat; }
          return { ok: true, etat: r };
        },
        objet: () => (e.exterieurs.length < 8 ? M.poserExterieur(e, { type: a.choix(['chene', 'puits', 'etal', 'banc_jardin']), point: p(demi(), demi()) }) : M.supprimerExterieur(e, a.choix(e.exterieurs).id)),
        cloture: () => (e.traces.length < 3 ? M.creerTraceObjet(e, { type: 'cloture_piquets', points: [p(demi(), demi()), p(demi(), demi())] }) : M.supprimerTrace(e, a.choix(e.traces).id)),
        porte: () => M.poserOuvertureAuPoint(e, a.choix(['porte', 'fenetre']), p(demi(), demi()), 1),
      };
      const nom = a.choix(Object.keys(gestes));
      const contexte = `graine ${graine}, pas ${k}, ${nom}`;
      const r = gestes[nom]!();
      if (!r.ok) { expect(r.raison, contexte).toMatch(/\.$/); continue; }
      if (r.etat === e) continue;
      e = geler(r.etat);
      for (const x of M.batis(e)) {
        const b = murs(x);
        for (const q of b.pieces) {
          expect(estConvexe(q.contour), contexte).toBe(true);
          const h = M.estHalle(b, q.id);
          vus.add(h ? 'halle' : 'piece');
          if (!h) expect(q.sol, contexte).not.toBe(SANS_SOL);
        }
        for (const o of placerOuvertures(b)) expect(o.segment.genre, contexte).not.toBe('poteaux');
        expect(placerOuvertures(b).length, contexte).toBe(b.ouvertures.length);
        expect(accorder(b, () => { throw new Error('identifiant neuf inutile'); }).pieces, contexte).toEqual(b.pieces);
        for (const s of segmentsMur(b)) {
          const f = M.facade(b, s);
          if (f && f.autre !== undefined) { vus.add('facade'); expect([M.estHalle(b, f.piece), M.estHalle(b, f.autre)], contexte).toEqual([false, true]); }
        }
        if (b.pieces.length) expect(devisMaison(b).total, contexte).toBeGreaterThan(0);
        for (const x2 of M.piecesSansEntree(e, b.id)) expect(M.estHalle(b, x2.pieceId), contexte).toBe(false);
      }
      for (const x of e.meubles) expect(x.maisonId, contexte).toBe(M.pieceSous(e, M.poseMonde(e, x))?.maison.id ?? null);
      for (const x of e.exterieurs) expect(M.lieuSous(e, x), contexte).not.toBe('dedans');
      expect(M.deserialiser(M.serialiser(e)), contexte).toEqual({ ok: true, etat: e, reparations: [] });
    }
    for (const x of vus) tous.add(x);
  });
});
