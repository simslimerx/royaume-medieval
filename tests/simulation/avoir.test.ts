import { CHEFS_D_OEUVRE } from '../../src/donnees/recettes';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { MURS, SOLS, TOITS } from '../../src/donnees/materiaux';
import { METIERS } from '../../src/donnees/metiers';
import { MEUBLES } from '../../src/donnees/meubles';
import { MOBILIER } from '../../src/donnees/mobilier';
import { EXTERIEUR } from '../../src/donnees/exterieur';
import { FINITIONS } from '../../src/donnees/finitions';
import { OUVERTURES } from '../../src/donnees/ouvertures';
import { coutMeuble, coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { Contenu, Simulation } from '../../src/simulation/contrat';
import { NIVEAUX_OBJETS } from '../../src/simulation/donnees/niveaux-objets';
import { tracerPiece } from '../modele/outils';
import { brancher, depart, jours, ok, pret, rect } from './joueur';

beforeAll(brancher);
const pays = (graine = 7): EtatJeu => ok(S.activerNiveaux(peupler(depart(graine)))).etat;
const sim = (e: EtatJeu, plus: Partial<Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...plus } });
const tas = (e: EtatJeu, contenu: Contenu): EtatJeu => { const d = M.carteDe(e)!.depart; return sim(e, { stocks: [...e.simulation!.stocks, { id: 'sol-999', genre: 'sol', x: d.x + 20, y: d.y + 20, contenu }] }); };
const total = (e: EtatJeu): number => S.avoirDe(e).total;
/** Des cases à acheter, qui touchent le terrain de départ. */
function acheter(e: EtatJeu, n: number, dy = 0): { e: EtatJeu; devis: S.DevisAchat } {
  const d = M.carteDe(e)!.depart;
  for (const cases of [rect(d.x + 40, d.y + dy, n, 5), rect(d.x - n, d.y + dy, n, 5), rect(d.x + dy, d.y - n, 5, n), rect(d.x + dy, d.y + 40, 5, n)]) {
    const devis = S.devisAchat(e, cases);
    if (devis.acceptees.length > n && devis.assez) { const r = S.acheterTerrain(e, cases); if (r.ok) return { e: r.etat, devis }; }
  }
  throw new Error('pas de terre à acheter');
}

describe('l’avoir total', () => {
  it.each([1, 7, 12])('un pays neuf vaut 7 500 pièces, à un pour cent près (pays %i)', (graine) => {
    const a = S.avoirDe(pays(graine));
    expect(Math.abs(a.total - 7500)).toBeLessThan(75);
    expect(Object.values(a.familles).reduce((s, v) => s + v, 0)).toBeCloseTo(a.total, 6);
    expect(a.familles.terres).toBe(6240);
    expect(a.familles.pieces).toBe(30);
  });
  it('monter la maison de la caravane change sa forme, pas son total', () => {
    const e = pays();
    const d = M.carteDe(e)!.depart;
    const coin = { x: d.x + 24, y: d.y + 14 };
    let t = ok(tracerPiece(e, coin, { x: coin.x + 4, y: coin.y + 3 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
    t = ok(M.poserOuvertureAuPoint(t, 'porte', { x: coin.x + 2, y: coin.y + 3 }, 1, undefined, 'porte_planches')).etat;
    let min = Infinity;
    // Personne ne mange ni n'use rien de mesurable dans la famille « maisons » : elle ne bouge pas, jour après jour.
    for (let i = 0; i < 6; i++) { t = jours(t, 1); min = Math.min(min, S.avoirDe(t).familles.maisons); }
    expect(t.maisons.some((h) => S.estCouverte(t, h))).toBe(true);
    expect(min).toBeGreaterThan(610);
    expect(S.avoirDe(t).familles.maisons).toBeLessThan(625);
  });
  it('acheter une terre ne change rien, même les réserves pleines', () => {
    const e = tas(sim(pays(), { pieces: 5000 }), { bois: 3000 });
    const { e: apres, devis } = acheter(e, 12);
    expect(devis.pieces).toBeGreaterThan(20);
    expect(apres.simulation!.pieces).toBe(5000 - devis.pieces);
    expect(total(apres)).toBeCloseTo(total(e), 6);
    expect(S.avoirDe(apres).familles.terres).toBeCloseTo(6240 + devis.pieces, 6);
    // Et une heure plus tard, le compte des terres est toujours juste.
    expect(S.avancer(apres, 1).simulation!.richesse!.terres).toEqual(apres.simulation!.richesse!.terres);
  });
  it('annuler un achat rend l’avoir d’avant', () => {
    const e = sim(pays(), { pieces: 5000 });
    const { e: apres } = acheter(e, 12);
    // Ce que fait « annuler » : le terrain et la bourse reviennent, la richesse non.
    const annule = sim({ ...apres, carte: e.carte! }, { pieces: 5000 });
    expect(total(annule)).toBeCloseTo(total(e), 6);
    expect(S.avancer(annule, 1).simulation!.richesse!.terres.achetees).toEqual({ surface: 0, payees: 0 });
  });
  it('une terre reçue compte peu à peu, sur quatre ans', () => {
    const e = sim(pays(), { terrainOffert: 400, lettres: [{ id: 'lettre-900', genre: 'bon_terrain', surface: 400, recue: 0 }] });
    const { e: apres, devis } = acheter(e, 12);
    expect(devis.pieces).toBe(0);
    expect(total(apres)).toBeCloseTo(total(e), 6);
    const plusTard = (annees: number): number => total(sim(apres, { pas: apres.simulation!.pas + annees * 48 * 1440 })) - total(apres);
    expect(plusTard(1)).toBeCloseTo((devis.offerts * 3.9) / 4, 6);
    expect(plusTard(4)).toBeCloseTo(devis.offerts * 3.9, 6);
    expect(plusTard(9)).toBeCloseTo(devis.offerts * 3.9, 6);
  });
  it('un pays déjà commencé retrouve ses terres : le départ, les lettres à leur date, le reste au prix du jour', () => {
    const base = sim(peupler(depart(7)), { pieces: 5000, terrainOffert: 20, lettres: [{ id: 'lettre-900', genre: 'bon_terrain', surface: 20, recue: 0 }] });
    const { e, devis } = acheter(base, 12);
    const t = ok(S.activerNiveaux(e)).etat.simulation!.richesse!.terres;
    expect(t.depart).toBe(1600);
    expect(t.recues).toEqual([{ surface: 20, pas: 0 }]);
    expect(t.achetees.surface).toBe(devis.acceptees.length - 20);
    expect(t.achetees.payees / devis.pieces).toBeGreaterThan(0.85);
    expect(t.achetees.payees / devis.pieces).toBeLessThan(1.15);
  });
  it('la nourriture qui se garde compte pour moitié, la fraîche pour rien ; les matériaux aux trois quarts, les métaux en entier', () => {
    const e = sim(pays(), { pieces: 5000 });
    const gagne = (c: Contenu): number => total(tas(e, c)) - total(e);
    expect(gagne({ fromage: 10 })).toBeCloseTo(5 * coutRessource('fromage'), 6);
    expect(gagne({ ble: 10, vin: 1 })).toBeCloseTo(5 * coutRessource('ble') + 0.5 * coutRessource('vin'), 6);
    expect(gagne({ legumes: 50, pain: 50, viande: 5, poisson: 5, lait: 5, fruits: 5, paille: 50, graines_plants: 9 })).toBe(0);
    expect(gagne({ bois: 100 })).toBeCloseTo(150, 6);
    expect(gagne({ or: 10 })).toBeCloseTo(1200, 6);
  });
  it('métaux, pierres fines et minerais bruts comptent en entier, sans plafond, même au fond de la mine', () => {
    const e = pays();
    for (const x of ['fer', 'argent', 'diamant', 'minerai_fer', 'minerai_or', 'lapis_brut', 'diamant_brut'] as const) {
      const au = (etage?: number): number => { const t = tas(e, { [x]: 500 }); return total(sim(t, { stocks: t.simulation!.stocks.map((s) => (s.id === 'sol-999' && etage ? { ...s, etage } : s)) })) - total(e); };
      expect(au(), x).toBeCloseTo(500 * coutRessource(x), 5);
      expect(au(-5), x).toBeCloseTo(500 * coutRessource(x), 5);
    }
  });
  it('une demeure creusée compte comme une maison ; une mine et une carrière, non', () => {
    const e = pays();
    const avec = (forme: 'salle' | 'galerie' | 'carriere'): EtatJeu => sim(e, { montagne: { ...e.simulation!.montagne!, creusees: rect(10, 10, 3, 2).map((c) => ({ ...c, forme, depuis: 0 })) } });
    expect(total(avec('galerie'))).toBeCloseTo(total(e), 6);
    expect(total(avec('carriere'))).toBeCloseTo(total(e), 6);
    // Six cases de six heures, et la porte : quatre heures et six bûches.
    const travail = METIERS.mineur.salaire / 8;
    expect(S.avoirDe(avec('salle')).familles.maisons - S.avoirDe(e).familles.maisons).toBeCloseTo(40 * travail + 12, 6);
  });
  it('les réserves ne font jamais plus d’un cinquième de l’avoir hors terres', () => {
    const e = tas(pays(), { bois: 100_000 });
    const a = S.avoirDe(e);
    const horsTerres = a.total - a.familles.terres;
    expect(horsTerres).toBeLessThan(2000);
    expect(horsTerres).toBeGreaterThan(S.avoirDe(pays()).total - 6240);
  });
  it('un toit usé vaut jusqu’à la moitié, jamais moins ; un meuble fait compte, un meuble seulement voulu, non', () => {
    const e = pays();
    const d = M.carteDe(e)!.depart;
    const coin = { x: d.x + 24, y: d.y + 14 };
    let t = ok(tracerPiece(e, coin, { x: coin.x + 6, y: coin.y + 5 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
    const vide = total(pret(t));
    t = ok(M.poserMeuble(t, { type: 'coffre', point: { x: coin.x + 3, y: coin.y + 2.5 }, angle: 0 })).etat;
    expect(total(t)).toBeCloseTo(total(e), 6);
    const fini = pret(t);
    expect(total(fini) - vide).toBeCloseTo(coutMeuble('coffre').total, 6);
    const u = S.avancer(fini, 1).simulation!.usure!;
    const use = (etat: number): number => S.avoirDe(sim(fini, { usure: { ...u, toits: u.toits.map((x) => ({ ...x, etat })) } })).use.toits;
    expect(use(1)).toBe(0);
    expect(use(0)).toBeCloseTo(30 * 7.6 * 0.5, 0);
  });
  it('le marchand ne voit pas la différence : `richesseDe` ne compte pas les terres', () => {
    expect(S.richesseDe(pays())).toBeLessThan(400);
  });
  it('compter un pays reste rapide', () => {
    const e = pays();
    S.avoirDe(e);
    const t = performance.now();
    for (let i = 0; i < 50; i++) S.avoirDe({ ...e });
    expect((performance.now() - t) / 50).toBeLessThan(10);
  });
});

describe('la table des trente niveaux', () => {
  const de = (f: keyof typeof NIVEAUX_OBJETS): string[] => Object.keys(NIVEAUX_OBJETS[f]);
  it('connaît chaque chose des données, et rien d’autre', () => {
    // Les routes ont laissé la place aux sols peints.
    const meubles = Object.keys(MEUBLES).filter((id) => !de('meuble').includes(id));
    expect(meubles).toEqual([]);
    expect(de('meuble').filter((id) => !Object.hasOwn(MEUBLES, id))).toEqual([]);
    const poses = [...de('dehors'), ...de('nature'), ...de('cloture')];
    const oublies = [...Object.entries(EXTERIEUR), ...Object.entries(MOBILIER)].filter(([id, f]) => f.categorie !== 'route' && !poses.includes(id)).map(([id]) => id);
    expect(oublies).toEqual([]);
    for (const [f, donnees] of [['mur', MURS], ['sol', SOLS], ['toit', TOITS], ['ouverture', OUVERTURES], ['finition', FINITIONS]] as const) expect(de(f).sort(), f).toEqual(Object.keys(donnees).sort());
  });
  it('les meubles vont du niveau 1 au niveau 25, le reste et les chefs-d’œuvre d’orfèvre jusqu’à 30', () => {
    const n = Object.entries(NIVEAUX_OBJETS.meuble).filter(([id, o]) => !o.attend && !(CHEFS_D_OEUVRE as readonly string[]).includes(id)).map(([, o]) => o.niveau);
    expect(new Set(n)).toEqual(new Set(Array.from({ length: 25 }, (_, i) => i + 1)));
    for (const l of Object.values(NIVEAUX_OBJETS)) for (const o of Object.values(l)) expect(Number.isInteger(o.niveau) && o.niveau >= 1 && o.niveau <= 30).toBe(true);
  });
  it('est celle de l’annexe, ligne par ligne', () => {
    const lignes = [...readFileSync(new URL('../../docs/CONCEPTION-RICHESSE.md', import.meta.url), 'utf8').matchAll(/^\| (\w+) \| `([^`]+)` \|.*\| (\d+) \| (oui|non) \|$/gm)];
    expect(lignes).toHaveLength(365);
    for (const [, f, id, n, l] of lignes) expect(NIVEAUX_OBJETS[f as 'meuble'][id!], `${f}/${id}`).toMatchObject({ niveau: Number(n), ...(l === 'oui' && { libre: true }) });
  });
});
