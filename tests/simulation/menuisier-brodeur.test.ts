import { describe, expect, it, vi } from 'vitest';
import { paysDAteliers } from '../../src/jeu/banc/ateliers';
import { avecSim } from '../../src/jeu/banc/ferme';
import { avecChasse, chasseDe, equiper, legroupe, paysDeChasse, poserLeJoueur } from '../../src/jeu/banc/chasse';
import { familles } from '../../src/jeu/banc/domaine';
import { auDebutDe, regler, unVillage } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import { allumer } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import { hacher } from '../../src/rendu/alea';
import * as S from '../../src/simulation';
import { METIERS_FAMILLES } from '../../src/simulation/donnees/familles';
import type { Gibier } from '../../src/carte/gibier';
import { FICHES_GIBIER } from '../../src/simulation/donnees/chasse';
import { encombrement } from '../../src/simulation/mobilier';
import { verifierComptes } from './verifier';
import { brancher, ok } from './joueur';

/** LE MENUISIER ET LE BRODEUR : ils viennent d'eux-mêmes ; un meuble se commande au village. Écrits avant le code. */
brancher();
vi.setConfig({ testTimeout: 300_000 });
/** Le pays tel que le jeu l'ouvre, par le même chemin que l'interface. */
const ouvert = (): EtatJeu => avecSim(allumer(regler(auDebutDe(unVillage(6), 'ordinaire'), { grenier: 900 })), { pieces: 5000 });
// Comme dans `chasse.test.ts` : le joueur devant un groupe, puis toute la sortie.
function devant(e: EtatJeu, g: Gibier): { e: EtatJeu; id: string } {
  const la = legroupe(e, g)!;
  expect(la, g).not.toBeNull();
  const f = S.lireGibier(e, la.id)!;
  // À pied sec, à une dizaine de mètres : là où l'ordre l'enverrait.
  const r = S.ordonner(avecChasse(equiper(e, 'arc_long', 'arc', 'pointes', 'filet', 'epieu', 'epieu_acier', 'fronde'), {}), S.ID_JOUEUR, { genre: 'chasser', groupe: la.id, moyen: Object.keys(FICHES_GIBIER[f.gibier].moyens).at(-1) as S.Moyen });
  const ou = r.ok ? r.etat.simulation!.chasse!.sorties.at(-1)! : la;
  return { e: poserLeJoueur(e, ou), id: la.id };
}
const chasser = (e: EtatJeu, groupe: string, moyen: S.Moyen, gens = 1): EtatJeu => ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'chasser', groupe, moyen, gens })).etat;
/** Jusqu'à la fin de la partie, un jour au plus. */
function jusquAuBout(e: EtatJeu): EtatJeu {
  for (let h = 0; h < 24 && chasseDe(e).sorties.length; h++) e = S.avancer(e, 1);
  return e;
}

describe('la famille de brodeur (les ouvriers : `metiers.test.ts`)', () => {
  /** La prochaine famille se présente, à ce rang d'arrivée ; `seules` : on n'en garde que tant d'installées. */
  const prochaine = (numero: number, seules = 6): S.Famille => {
    const e = auDebutDe(unVillage(6), 'ordinaire');
    const f = e.simulation!.familles!;
    let q = avecSim(e, { richesse: { ...e.simulation!.richesse!, niveau: 30, rang: 6 }, familles: { ...f, familles: familles(e).slice(0, seules), venues: numero - 1, prochaine: e.simulation!.pas } });
    for (let h = 0; h < 48 && q.simulation!.familles!.venues < numero; h++) q = S.avancer(q, 1);
    return familles(q).at(-1)!;
  };
  const graine = M.carteDe(unVillage(6))!.graine;
  const { part, familles: assez } = METIERS_FAMILLES.find((x) => x.metier === 'brodeur')!.rare!;
  const sien = (n: number): boolean => hacher(graine, n, 5021) < part;
  const rang = (oui: boolean): number => { let n = 10; while (sien(n) !== oui) n++; return n; };
  it('vient d’elle-même dans un village déjà formé, pas dans un hameau ; les autres se présentent comme avant', () => {
    expect(prochaine(rang(true)).metier).toBe('brodeur');
    expect(prochaine(rang(true), assez - 1).metier).not.toBe('brodeur');
    expect(prochaine(rang(false)).metier).toBe(prochaine(rang(false), assez - 1).metier);
  });
  it('rarement : une demande sur seize environ, d’un pays à l’autre', () => {
    let n = 0;
    for (let g = 1; g <= 8000; g++) if (hacher(g, 5 + (g % 20), 5021) < part) n++;
    expect(n / 8000).toBeGreaterThan(0.05);
    expect(n / 8000).toBeLessThan(0.075);
  });
  it('par une annonce : 280 pièces, et elle vit de son métier un an sans qu’une pièce se perde', () => {
    const e = ouvert();
    expect(S.lireFamilles(e)!.annonces.find((x) => x.metier === 'brodeur')!.prix).toBe(280);
    const id = familles(e)[0]!.id;
    let q = regler(e, {}, { metier: 'brodeur' }, id);
    for (let j = 0; j < 48; j++) { q = S.avancer(q, 24); verifierComptes(q, `jour ${j}`); }
    const f = familles(q).find((x) => x.id === id);
    expect(f?.metier).toBe('brodeur');
    expect(f!.compte!.faim).toBe(0);
    expect(S.lireAuVillage(q)!.offres.some((x) => x.famille === id && x.ressource === 'tissu')).toBe(true);
    expect(M.deserialiser(M.serialiser(q)).ok).toBe(true);
  });
});
describe('commander un meuble au village, dans un pays ouvert par le jeu', () => {
  const pour = (e: EtatJeu, type: string): S.OffreMeuble => S.lireAuVillage(e)!.meubles.find((x) => x.type === type)!;
  const livre = (e: EtatJeu): boolean => e.simulation!.ranges!.some((r) => r.type === 'table_bois');
  it('le prix affiché est le prix pris, et le meuble arrive une seule fois, dans les jours dits', () => {
    const e = ouvert();
    const o = pour(e, 'table_bois');
    let q = ok(S.commanderMeuble(e, 'table_bois')).etat;
    expect(e.simulation!.pieces - q.simulation!.pieces).toBe(o.prix);
    let j = 0;
    for (; j < 40 && !livre(q); j++) q = S.avancer(q, 24);
    expect(Math.abs(j - o.jours)).toBeLessThanOrEqual(1);
    q = S.avancer(q, 48);
    expect(q.simulation!.ranges!.filter((r) => r.type === 'table_bois').length).toBe(1);
    expect(S.lireAuVillage(q)!.commandes).toEqual([]);
  });
  it('chaque refus dit sa vraie raison, et ne prend rien', () => {
    const e = ouvert();
    const dit = (x: EtatJeu): string => { const r = S.commanderMeuble(x, 'table_bois'); expect(pour(x, 'table_bois').raison).toBe(r.ok ? undefined : r.raison); return r.ok ? '' : r.raison; };
    expect(dit(avecSim(e, { pieces: 1 }))).toMatch(/^Il te manque \d+ pièces\.$/);
    const h = e.maisons.find((x) => !familles(e).some((f) => f.terre?.maisonId === x.id))!;
    const plein = Array.from({ length: 400 }, (_, i): S.MeubleRange => ({ id: `plein-${i}`, type: 'coffre', modele: 0, graine: 1, finition: 'brut', qualite: 1, maisonId: h.id, depuis: 0 }));
    expect(dit(avecSim(e, { ranges: e.maisons.flatMap((m) => plein.map((r) => ({ ...r, id: `${r.id}-${m.id}`, maisonId: m.id }))) }))).toMatch(/plus de place sous ton toit/);
    expect(dit(regler(e, { grenier: 0, cote: 0 }))).toMatch(/trop gros ouvrage/);
  });
  /** Une réserve où il reste juste la place d'une table. */
  const presquePlein = (): EtatJeu => {
    let e = ouvert();
    for (let i = 0; i < 2000; i++) {
      const r = S.reserveDeMeubles(e)!;
      const h = r.maisons.find((m) => m.place - m.pris >= (r.maisons.every((x) => x === m || x.place - x.pris < 1) ? 2 : 1) * table);
      if (!h) return e;
      e = avecSim(e, { ranges: [...e.simulation!.ranges!, { id: `plein-${i}`, type: 'table_bois', modele: 0, graine: 1, finition: 'brut', qualite: 1, maisonId: h.id, depuis: 0 }] });
    }
    throw new Error('Jamais plein.');
  };
  const table = encombrement({ type: 'table_bois' });
  it('la place promise à une commande payée ne se promet pas deux fois', () => {
    const e = presquePlein();
    const un = ok(S.commanderMeuble(e, 'table_bois')).etat;
    const deux = S.commanderMeuble(un, 'table_bois');
    expect(deux.ok ? '' : deux.raison).toBe('La place qui reste sous ton toit est promise à tes autres commandes.');
    expect(pour(un, 'table_bois').raison).toBe(deux.ok ? undefined : deux.raison);
    // Livrée : la réserve est pleine, et on le dit.
    let q = un;
    for (let j = 0; j < 40 && S.lireAuVillage(q)!.commandes.length; j++) q = S.avancer(q, 24);
    expect(pour(q, 'table_bois').raison).toMatch(/plus de place sous ton toit/);
  });
  it('un petit meuble prêt avant un gros ne lui prend pas le seul toit où il tenait', () => {
    const e0 = ouvert();
    const toits = S.reserveDeMeubles(e0)!.maisons;
    expect(toits.length).toBeGreaterThan(1);
    // De la place pour le gros sous le premier toit seulement, et un peu sous le second ; rien ailleurs. Un tapis tient la place que l'on veut.
    const laisser = (libres: readonly number[]): EtatJeu => avecSim(e0, { ranges: toits.map((h, i): S.MeubleRange => ({ id: `tapis-${i}`, type: 'tapis', modele: 0, graine: 1, finition: 'brut', qualite: 1, l: 1, h: h.place - (libres[i] ?? 0), maisonId: h.id, depuis: 0 })) });
    let essayes = 0;
    for (const [gros, petit, a, b] of [['lit_planches', 'caisse', 2.03, 0.57], ['coffre_grain', 'ratelier_barres', 1.45, 0.83]] as const) for (const libres of [[a, b], [b, a]]) {
      let q = laisser(libres);
      if (pour(q, gros)?.raison !== undefined || !pour(q, gros)) continue;
      q = ok(S.commanderMeuble(q, gros)).etat;
      const r = S.commanderMeuble(q, petit);
      if (r.ok) q = r.etat;
      essayes++;
      for (let j = 0; j < 60 && S.lireAuVillage(q)!.commandes.some((c) => !c.attend); j++) q = S.avancer(q, 24);
      expect(S.lireAuVillage(q)!.commandes, `${gros}, ${petit}, ${libres.join(' et ')}`).toEqual([]);
    }
    expect(essayes).toBeGreaterThan(1);
  });
  it('la dernière famille partie, le jeu dit encore que c’est livré, ou qu’il n’y a plus de place', () => {
    const partis = (x: EtatJeu): EtatJeu => avecSim(x, { familles: { ...x.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER, familles: [] } });
    const ids = (x: EtatJeu): string[] => S.alertes(x).map((a) => a.id);
    let q = partis(ok(S.commanderMeuble(ouvert(), 'table_bois')).etat);
    for (let h = 0; h < 48 && !livre(q); h++) q = S.avancer(q, 1);
    expect(ids(q).some((x) => x.startsWith('commande:'))).toBe(true);
    const e = ok(S.commanderMeuble(presquePlein(), 'table_bois')).etat;
    const h = e.maisons.map((m, i): S.MeubleRange => ({ id: `trop-${i}`, type: 'table_bois', modele: 0, graine: 1, finition: 'brut', qualite: 1, maisonId: m.id, depuis: 0 }));
    expect(ids(S.avancer(partis(avecSim(e, { ranges: [...e.simulation!.ranges!, ...h] })), 24))).toContain('commande_attend');
  });
  it('jamais rangé dans une maison à toi où tu loges une famille', () => {
    const e = ouvert();
    const loger = (x: EtatJeu, maisons: readonly string[]): EtatJeu => avecSim(x, { familles: { ...x.simulation!.familles!, familles: familles(x).map((f, i) => (maisons[i] ? { ...f, terre: { ...f.terre!, maisonId: maisons[i]! } } : f)) } });
    const r = S.commanderMeuble(loger(e, e.maisons.map((h) => h.id)), 'table_bois');
    expect(r.ok ? '' : r.raison).toMatch(/maison couverte/);
  });
  it('la dernière famille s’en va : ce qui est payé est livré quand même', () => {
    let q = ok(S.commanderMeuble(ouvert(), 'table_bois')).etat;
    q = avecSim(q, { familles: { ...q.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER, familles: [] } });
    for (let j = 0; j < 3; j++) q = S.avancer(q, 24);
    expect(livre(q)).toBe(true);
  });
});
it('un trophée de chasse attend sous ton toit, dans un pays ouvert par le jeu', { timeout: 300_000 }, () => {
  const { e } = paysDeChasse({ jour: 30, noble: true });
  // La partie d'un joueur : la réserve n'y avait jamais été ouverte.
  const { ranges: _r, ...sim } = e.simulation!;
  const nu = { ...e, simulation: sim } as EtatJeu;
  const prise = (pays: EtatJeu): EtatJeu => {
    const { e: la, id } = devant(equiper(pays, 'arc_long'), 'cerf');
    for (let essais = 0; essais < 60; essais++) {
      const f = jusquAuBout(chasser(avecChasse(la, { essais }), id, 'arc_long'));
      if (chasseDe(f).prises.cerf) return f;
    }
    throw new Error('Aucun cerf pris.');
  };
  const trophees = (x: EtatJeu): number => (x.simulation!.ranges ?? []).filter((r) => r.type === 'bois_cerf').length;
  expect(trophees(prise(nu)), 'avant : perdu').toBe(0);
  expect(trophees(prise(allumer(nu))), 'le jeu l’ouvre : gardé').toBe(1);
});
it('copier une maison ne recommence pas une tapisserie', () => {
  const p = paysDAteliers();
  const base = allumer(p.e);
  const h = base.maisons.find((x) => x.id === p.maison)!;
  let e = avecSim(base, { ranges: [{ id: 't', type: 'tapisserie', modele: 0, graine: 4, finition: 'sculpte', qualite: 1, maisonId: h.id, depuis: 0 }] });
  for (let y = -8; y < 8 && !e.meubles.some((m) => m.id === 't'); y += 0.5) for (let x = -8; x < 8; x += 0.5) {
    const r = S.ressortirMeuble(e, 't', { x: h.x + x, y: h.y + y });
    if (r.ok && r.etat.meubles.find((m) => m.id === 't')!.maisonId === h.id) { e = r.etat; break; }
  }
  expect(e.meubles.some((m) => m.id === 't')).toBe(true);
  for (let r = 15; r < 60; r += 5) for (let a = 0; a < 6.28; a += 0.4) {
    const c = M.dupliquerMaison(e, h.id, { x: r * Math.cos(a), y: r * Math.sin(a) });
    if (c.ok) return expect(c.etat.meubles.filter((m) => m.type === 'tapisserie').length).toBe(1);
  }
  throw new Error('Nulle part où copier.');
});
