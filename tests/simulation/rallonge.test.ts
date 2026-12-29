import { describe, expect, it } from 'vitest';
import { type EtatJeu, VERSION_ETAT } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import type { PlanMaison } from '../../src/modele/plan';
import { segmentsMur } from '../../src/modele/plan';
import { calculerToit } from '../../src/rendu/maison/geometrie-toit';
import { Vie } from '../../src/jeu/moteur/vie';
import * as S from '../../src/simulation';
import { planDe } from '../../src/simulation/chantiers';
import { maisonOu } from '../../src/simulation/gens';
import { grilleDe, voieLibre } from '../../src/simulation/grille';
import { lieuDuStock } from '../../src/simulation/rangement';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { tirerCote, tracerPiece } from '../modele/outils';
import { avec, brancher, ok, pret } from './joueur';
import { verifierComptes } from './verifier';

brancher();
type Pt = { x: number; y: number };
const riche = (e: EtatJeu, c: Record<string, number>): EtatJeu => {
  const s = e.simulation!;
  const somme = (a: object, b: object): Record<string, number> => Object.entries(b).reduce((r, [k, q]) => ({ ...r, [k]: (r[k] ?? 0) + q }), { ...a } as Record<string, number>);
  return { ...e, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: somme(s.stocks[0]!.contenu, c) }, ...s.stocks.slice(1)], bilan: { ...s.bilan, depart: somme(s.bilan.depart, c) } } };
};
const TOUT = { bois: 700, pierre: 300, planches: 200, clous: 100, pain: 120, paille: 700, tuiles: 200 };
/** Une maison de bois finie de 5 × 4 m, une porte au sud, dans un pays où tout se bâtit, murs libres compris. */
function maison(stock: Record<string, number> = TOUT): { e: EtatJeu; x: number; y: number; h: PlanMaison } {
  const { e: e0, d } = avec();
  const [x, y] = [d.x + 12, d.y + 14];
  let e = ok(tracerPiece(ok(S.activerOuvrages(e0)).etat, { x, y }, { x: x + 5, y: y + 4 })).etat;
  e = riche(pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: x + 2.5, y: y + 4 }, 1)).etat), stock);
  return { e, x, y, h: e.maisons[0]! };
}
const plan = (e: EtatJeu): PlanMaison => e.maisons[0]!;
const finir = (e: EtatJeu, max = 60): EtatJeu => {
  e = S.avancer(e, 0.5);
  for (let i = 0; i < max * 4 && e.simulation!.chantiers.length; i++) e = S.avancer(e, 6);
  expect(e.simulation!.chantiers).toEqual([]);
  return e;
};
/** Ce que le nouveau plan demande de plus que l'ancien. */
function supplement(neuf: PlanMaison, vieux: PlanMaison): Record<string, number> {
  const r: Record<string, number> = {};
  for (const p of planDe(neuf).values()) for (const [k, q] of Object.entries(p.materiaux)) {
    const n = Math.max(0, p.quantite - (planDe(vieux).get(p.cle)?.quantite ?? 0)) * q;
    if (n > 1e-6) r[k] = (r[k] ?? 0) + n;
  }
  return r;
}
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
const m = (etat: EtatJeu) => ({ etat });
const dessinee = (e: EtatJeu): PlanMaison => S.pourDessin(e).maisons[0]!;
const surface = (h: PlanMaison): number => h.pieces.reduce((s, p) => s + Math.abs(p.contour.reduce((t, a, i) => { const b = p.contour[(i + 1) % p.contour.length]!; return t + a.x * b.y - b.x * a.y; }, 0)) / 2, 0);

const nord = (e: EtatJeu, { x, y }: Pt): EtatJeu => ok(tracerPiece(e, { x, y: y - 3 }, { x: x + 5, y })).etat;
const murParMur = (e: EtatJeu, { x, y }: Pt): EtatJeu => {
  for (const [a, b] of [[{ x, y }, { x, y: y - 3 }], [{ x, y: y - 3 }, { x: x + 5, y: y - 3 }], [{ x: x + 5, y: y - 3 }, { x: x + 5, y }]] as const) e = ok(M.poserMur(e, a, b, { mur: 'bois' })).etat;
  return e;
};
const tire = (e: EtatJeu): EtatJeu => ok(tirerCote(e, plan(e).id, plan(e).pieces[0]!.id, 0, 3)).etat;

describe('agrandir une maison finie ouvre un chantier', () => {
  it.each([['une pièce accolée d’un coup', nord], ['la même, mur par mur', murParMur], ['un mur tiré', tire]] as const)('%s : rien n’est debout avant d’être bâti, et seule la différence se paie', (_nom, geste) => {
    const { e, x, y, h } = maison();
    const [chezLui, laBas] = [{ x: x + 2.5, y: y + 2 }, { x: x + 2.5, y: y - 1.5 }];
    let r = geste(e, { x, y });
    // Temps arrêté déjà, la rallonge n'est qu'un projet.
    expect(surface(dessinee(r))).toBeCloseTo(20, 6);
    expect(S.etapeMaison(S.pourDessin(r), h.id)!.dessin).toMatchObject({ fondations: 0, murs: 0, charpente: 0, toit: 0, sols: 0 });
    r = S.avancer(r, 0.1);
    expect(S.chantierDe(r, h.id)).toMatchObject({ genre: 'maison', etape: 'piquets', transforme: true });
    expect(r.simulation!.bilan.utilise).toEqual({});
    expect(voieLibre(grilleDe(r), { x: x + 2.5, y: y - 4 }, { x: x + 2.5, y: y - 2 })).toBe(true);
    expect(voieLibre(grilleDe(r), { x: x + 2.5, y: y - 1 }, { x: x + 2.5, y: y + 1 })).toBe(false);
    // L'ancienne partie abrite toujours, la rallonge pas encore.
    expect(maisonOu(m(r), chezLui)?.id).toBe(h.id);
    expect(maisonOu(m(r), laBas)).toBeNull();
    const voulu = supplement(plan(r), h);
    expect(voulu['bois']).toBeGreaterThan(20);
    expect(voulu['paille']).toBeGreaterThan(0);
    const devis = Object.fromEntries(S.devisChantier(r, h.id)!.materiaux.map((l) => [l.ressource, l.reste]));
    for (const [k, q] of Object.entries(voulu)) expect(devis[k]).toBeCloseTo(q, 4);
    r = finir(r);
    for (const [k, q] of Object.entries(voulu)) expect(r.simulation!.bilan.utilise[k as 'bois']).toBeCloseTo(q, 4);
    expect(Object.keys(r.simulation!.bilan.utilise).sort()).toEqual(Object.keys(voulu).sort());
    expect(r.simulation!.bilan.rendu).toEqual({});
    verifierComptes(r);
    // Finie, la rallonge est de la maison : sous le même toit, au chaud, au sec.
    expect(dessinee(r)).toBe(plan(r));
    expect(surface(plan(r))).toBeCloseTo(35, 6);
    expect(maisonOu(m(r), laBas)?.id).toBe(h.id);
    expect(voieLibre(grilleDe(r), { x: x + 2.5, y: y - 4 }, { x: x + 2.5, y: y - 2 })).toBe(false);
  }, 120_000);

  it('sans matériaux, rien n’avance et rien n’apparaît', () => {
    const { e, x, y, h } = maison({ pain: 120 });
    const r = S.avancer(nord(e, { x, y }), 24 * 5);
    expect(S.chantierDe(r, h.id)).not.toBeNull();
    expect(surface(dessinee(r))).toBeCloseTo(20, 6);
    expect(maisonOu(m(r), { x: x + 2.5, y: y - 1.5 })).toBeNull();
  }, 60_000);

  it('on y dort et le feu y chauffe pendant les travaux ; un lit de la rallonge attend qu’elle soit finie', () => {
    const { e, x, y, h } = maison();
    let r = ok(M.poserMeuble(e, { type: 'lit_bois', point: { x: x + 1, y: y + 1.5 } })).etat;
    r = pret(ok(M.poserMeuble(r, { type: 'foyer', point: { x: x + 3.8, y: y + 1.5 } })).etat);
    const lits = r.meubles.map((f) => f.id);
    r = S.avancer(ok(M.poserOuvertureAuPoint(nord(r, { x, y }), 'porte', { x: x + 3.5, y: y - 3 }, 1)).etat, 0.1);
    r = ok(M.poserMeuble(r, { type: 'paillasse', point: { x: x + 1.2, y: y - 1.5 } })).etat;
    const lit = r.meubles.find((f) => !lits.includes(f.id))!;
    let nuits = 0;
    for (let i = 0; i < 400 && S.chantierDe(r, h.id); i++) {
      r = S.avancer(r, 1);
      const p = r.simulation!.personnes[0]!;
      if (p.activite.genre === 'dormir' && p.activite.etape === 'faire') { nuits++; expect(maisonOu(m(r), p)?.id).toBe(h.id); }
      if (S.chantierDe(r, h.id)) expect(S.estFait(r, lit.id)).toBe(false);
    }
    expect(S.chantierDe(r, h.id)).toBeNull();
    expect(nuits).toBeGreaterThan(3);
    expect(r.simulation!.stocks.some((s) => s.genre === 'foyer')).toBe(true);
    expect(S.estFait(finir(r), lit.id)).toBe(true);
  }, 120_000);

  it('un tas posé dans la rallonge n’est au sec qu’une fois le toit fait', () => {
    const { e, x, y } = maison();
    const r = S.avancer(nord(e, { x, y }), 0.1);
    const tas = { ...r.simulation!.stocks[0]!, genre: 'sol' as const, baluchon: undefined, x: x + 2.5, y: y - 1.5 };
    expect(lieuDuStock(m(r), tas as never)).toBe('dehors');
    expect(lieuDuStock(m(finir(r)), tas as never)).toBe('abri');
  }, 120_000);

  it('une porte, une fenêtre, un autre toit, un autre sol : l’ancien reste jusqu’au bout', () => {
    const { e, x, y, h } = maison();
    const cas: [EtatJeu, string][] = [
      [ok(M.poserOuvertureAuPoint(e, 'porte', { x: x + 2.5, y }, 1)).etat, 'portes'],
      [ok(M.poserOuvertureAuPoint(e, 'fenetre', { x: x + 2.5, y }, 1)).etat, 'fenetres'],
      [ok(M.changerToit(e, h.id, 'tuiles')).etat, 'charpente'],
      [ok(M.changerSol(e, h.id, h.pieces[0]!.id, 'gravier')).etat, 'sols'],
    ];
    for (const [voulu, etape] of cas) {
      const r = S.avancer(voulu, 0.1);
      expect(S.chantierDe(r, h.id)).toMatchObject({ etape, transforme: true });
      const la = dessinee(r);
      expect([la.toit, la.ouvertures.length, la.pieces[0]!.sol]).toEqual([h.toit, 1, h.pieces[0]!.sol]);
      expect(voieLibre(grilleDe(r), { x: x + 2.5, y: y - 1 }, { x: x + 2.5, y: y + 1 })).toBe(false);
    }
    const finie = finir(cas[0]![0]);
    expect(dessinee(finie).ouvertures).toHaveLength(2);
    expect(voieLibre(grilleDe(finie), { x: x + 2.5, y: y - 1 }, { x: x + 2.5, y: y + 1 }, true)).toBe(true);
  }, 120_000);

  it('la première porte d’une maison qui n’en a pas délivre tout de suite, et se paie quand même', () => {
    const { e, d } = avec();
    const [x, y] = [d.x + 12, d.y + 14];
    const close = riche(pret(ok(tracerPiece(e, { x, y }, { x: x + 5, y: y + 4 })).etat), TOUT);
    const r = S.avancer(ok(M.poserOuvertureAuPoint(close, 'porte', { x: x + 2.5, y }, 1)).etat, 0.1);
    expect(S.chantierDe(r, plan(r).id)).toMatchObject({ etape: 'portes', transforme: true });
    expect(voieLibre(grilleDe(r), { x: x + 2.5, y: y - 1 }, { x: x + 2.5, y: y + 1 }, true)).toBe(true);
    expect(dessinee(r).ouvertures).toHaveLength(0);
    expect(Object.keys(finir(r).simulation!.bilan.utilise)).not.toEqual([]);
  }, 60_000);

  it('réunir deux maisons finies par un passage : les deux tiennent debout pendant les travaux', () => {
    const { e, x, y } = maison();
    let r = pret(ok(tracerPiece(e, { x: x + 8, y }, { x: x + 12, y: y + 4 })).etat);
    expect(r.maisons).toHaveLength(2);
    r = S.avancer(ok(tracerPiece(r, { x: x + 5, y }, { x: x + 8, y: y + 4 })).etat, 0.1);
    expect(r.maisons).toHaveLength(1);
    expect(surface(dessinee(r))).toBeCloseTo(36, 6);
    for (const [px, la] of [[x + 2, true], [x + 6.5, false], [x + 10, true]] as const) expect(!!maisonOu(m(r), { x: px, y: y + 2 })).toBe(la);
    expect(surface(dessinee(relue(S.avancer(r, 12))))).toBeCloseTo(36, 6);
  }, 60_000);
});

it('le moteur dessine la maison d’avant, et la rallonge à part, en chantier', () => {
  const { e, x, y, h } = maison();
  const vie = new Vie();
  vie.suivre(S.pourDessin(e), 0, 0);
  expect(vie.rallonges.size).toBe(0);
  const r = S.avancer(nord(e, { x, y }), 12);
  vie.suivre(S.pourDessin(r), 10_000, 0);
  expect(vie.maisons.size).toBe(0);
  expect(surface(vie.rallonges.get(h.id)!.debout)).toBeCloseTo(20, 6);
  expect(surface(vie.rallonges.get(h.id)!.plan)).toBeCloseTo(35, 6);
  expect(vie.rallonges.get(h.id)!.dessin.toit).toBe(0);
  // Pendant un geste, la maison qu'on retouche se voit comme on la veut.
  const geste = tire(e);
  expect(surface(S.apercuPourDessin(geste, e).maisons[0]!)).toBeCloseTo(35, 6);
});

describe('le toit suit la rallonge', () => {
  /** Le toit que dessine le jeu : ses pans couvrent-ils toute l'emprise ? */
  const couvert = (h: PlanMaison): void => {
    const toit = calculerToit(h.pieces, segmentsMur(h), 0.4)!;
    for (const p of h.pieces) {
      const c = { x: p.contour.reduce((s, q) => s + q.x, 0) / p.contour.length, y: p.contour.reduce((s, q) => s + q.y, 0) / p.contour.length };
      expect(toit.altitude(c)).toBeGreaterThan(0.2);
    }
  };
  const toits = (h: PlanMaison): [string, number][] => [...planDe(h).values()].filter((p) => p.etape === 'toit').map((p) => [p.cle, p.quantite]);

  it.each([
    ['un rectangle agrandi', (e: EtatJeu, p: Pt) => nord(e, p), 35],
    ['une forme en L', (e: EtatJeu, { x, y }: Pt) => ok(tracerPiece(e, { x, y: y - 3 }, { x: x + 3, y })).etat, 29],
    ['deux rallonges l’une après l’autre', (e: EtatJeu, { x, y }: Pt) => ok(tracerPiece(finir(nord(e, { x, y })), { x: x - 3, y }, { x, y: y + 4 })).etat, 47],
  ] as const)('%s', (_nom, geste, m2) => {
    const { e, x, y, h } = maison();
    const enCours = S.avancer(geste(e, { x, y }), 0.1);
    const avant = dessinee(enCours);
    expect(surface(avant)).toBeLessThan(m2 - 5);
    couvert(avant);
    const r = finir(enCours);
    expect(plan(r).toit).toBe(h.toit);
    expect(toits(plan(r))).toEqual([['toit/toit/chaume', expect.closeTo(m2, 6)]]);
    expect(r.simulation!.batis![0]!.postes['toit/toit/chaume']).toBeCloseTo(m2, 6);
    expect(S.estCouverte(r, plan(r))).toBe(true);
    couvert(dessinee(r));
    for (const c of M.contoursMonde(plan(r))) expect(maisonOu(m(r), { x: c.reduce((s, q) => s + q.x, 0) / c.length, y: c.reduce((s, q) => s + q.y, 0) / c.length })?.id).toBe(h.id);
  }, 240_000);
});

describe('changer d’avis, et la sauvegarde', () => {
  it('annuler la rallonge rend tout ce qui était apporté, et la maison d’avant n’a rien perdu', () => {
    const { e, x, y, h } = maison();
    const enCours = S.avancer(nord(e, { x, y }), 3);
    const r = S.avancer({ ...enCours, maisons: e.maisons }, 12);
    expect(S.chantiers(r)).toEqual([]);
    expect(dessinee(r)).toBe(e.maisons[0]);
    expect(r.simulation!.batis![0]!.postes['toit/toit/chaume']).toBeCloseTo(20, 6);
    expect(S.estCouverte(r, plan(r))).toBe(true);
    expect(plan(r).id).toBe(h.id);
    verifierComptes(r);
  });

  it('enlever une pièce jamais bâtie ne rend rien ; à demi bâtie, la moitié de ce qui fut employé', () => {
    const { e, x, y } = maison();
    const jamais = S.avancer({ ...S.avancer(nord(e, { x, y }), 0.1), maisons: e.maisons }, 12);
    expect(jamais.simulation!.bilan.rendu).toEqual({});
    let r = S.avancer(nord(e, { x, y }), 0.1);
    for (let i = 0; i < 200 && S.chantierDe(r, plan(r).id)?.etape !== 'charpente'; i++) r = S.avancer(r, 2);
    const paye = r.simulation!.bilan.utilise;
    r = S.avancer({ ...r, maisons: e.maisons }, 12);
    for (const [k, q] of Object.entries(r.simulation!.bilan.rendu)) expect(q).toBeLessThanOrEqual(paye[k as 'bois']! / 2 + 0.01);
    verifierComptes(r);
  }, 60_000);

  it('une maison agrandie gratuitement avant la correction, puis réduite, ne rend rien non plus', () => {
    const { e, x, y } = maison();
    const vieille = sansDebout(S.avancer(nord(e, { x, y }), 0.1));
    const r = S.avancer({ ...vieille, maisons: e.maisons }, 12);
    expect(r.simulation!.bilan.rendu).toEqual({});
    verifierComptes(r);
  });

  it('en plein chantier, la partie se relit et continue pareil ; finie, la sauvegarde ne grossit pas', () => {
    const { e, x, y } = maison();
    expect(M.serialiser(e)).not.toContain('"debout":{');
    const enCours = S.avancer(nord(e, { x, y }), 10);
    const lue = relue(enCours);
    expect(lue.simulation!.batis).toEqual(enCours.simulation!.batis);
    expect(lireSimulation(JSON.parse(JSON.stringify(enCours.simulation)))!.batis).toEqual(enCours.simulation!.batis);
    expect(dessinee(lue)).toEqual(dessinee(enCours));
    expect(S.avancer(lue, 20).simulation).toEqual(S.avancer(enCours, 20).simulation);
    expect(VERSION_ETAT).toBe(6);
  });

  it('une partie d’avant : la maison finie s’agrandit par un chantier, celle déjà agrandie reste telle quelle', () => {
    const { e, x, y, h } = maison();
    const finie = relue(sansDebout(e));
    expect(surface(dessinee(nord(finie, { x, y })))).toBeCloseTo(20, 6);
    const agrandie = relue(sansDebout(S.avancer(nord(e, { x, y }), 0.1)));
    expect(surface(dessinee(agrandie))).toBeCloseTo(35, 6);
    const plusTard = S.avancer(agrandie, 1);
    expect(surface(dessinee(plusTard))).toBeCloseTo(35, 6);
    expect(maisonOu(m(plusTard), { x: x + 2.5, y: y - 1.5 })?.id).toBe(h.id);
  });

  it('un plan debout illisible est oublié sans casser la partie', () => {
    const { e, x, y } = maison();
    const brut = JSON.parse(M.serialiser(S.avancer(nord(e, { x, y }), 0.1)));
    for (const debout of [null, 4, {}, { ...brut.simulation.batis[0].debout, murs: [] }, { ...brut.simulation.batis[0].debout, coins: [{ id: 'coin-1', x: 'a', y: 0 }] }]) {
      brut.simulation.batis[0].debout = debout;
      const r = ok(M.deserialiser(JSON.stringify(brut)) as { ok: true; etat: EtatJeu }).etat;
      expect(r.simulation!.batis![0]!.debout).toBeUndefined();
      S.avancer(r, 1);
    }
  });
});
/** La même partie, telle que l'ancienne version l'enregistrait. */
function sansDebout(e: EtatJeu): EtatJeu {
  return { ...e, simulation: { ...e.simulation!, batis: e.simulation!.batis!.map(({ debout: _debout, ...b }) => b) } };
}
