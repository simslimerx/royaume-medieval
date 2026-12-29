import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe, fichePour } from '../../src/jeu/interface/fiches';
import { lireFile } from '../../src/jeu/interface/file';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { SCIAGE } from '../../src/simulation/donnees/chantiers';
import { tracerPiece } from '../modele/outils';
import { avec, brancher, ok, pret, refus } from './joueur';
import { verifierComptes } from './verifier';

brancher();
/** Un pays où il n'a que ces bûches (et de quoi manger), sans chantier. */
function pays(bois: number, plus: Record<string, number> = {}): { e: EtatJeu; d: { x: number; y: number } } {
  const { e, d } = avec();
  const s = e.simulation!;
  const contenu = { ...s.stocks[0]!.contenu, pain: 60, bois, ...plus };
  return { d, e: { ...e, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu }, ...s.stocks.slice(1).map((x) => ({ ...x, contenu: Object.fromEntries(Object.entries(x.contenu).filter(([k]) => k !== 'bois')) }))], bilan: { ...s.bilan, depart: totaux([contenu, ...s.stocks.slice(1).map((x) => Object.fromEntries(Object.entries(x.contenu).filter(([k]) => k !== 'bois')))]) } } } };
}
const totaux = (l: object[]): Record<string, number> => l.reduce((r: Record<string, number>, c) => { for (const [k, q] of Object.entries(c)) r[k] = (r[k] ?? 0) + q; return r; }, {});
const scier = (e: EtatJeu, quantite?: number, plus: object = {}): EtatJeu => ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'scier', ...(quantite && { quantite }), ...plus })).etat;
const moi = (e: EtatJeu) => e.simulation!.personnes[0]!;
const partout = (e: EtatJeu, r: 'bois' | 'planches'): number => S.quantiteDe(e, r) + (moi(e).porte[r] ?? 0);
const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean, heures = 200): EtatJeu => { for (let i = 0; i < heures * 4 && !fini(e); i++) e = S.avancer(e, 0.25); return e; };
const sansOrdre = (e: EtatJeu): boolean => !moi(e).ordres.length;
/** Le temps passé au chevalet, minute par minute, jusqu'aux premières planches. */
function minutesAuChevalet(e: EtatJeu): number {
  let n = 0;
  for (let i = 0; i < 6000 && partout(e, 'planches') < 0.5; i++) { e = S.avancer(e, 1 / 60); if (moi(e).activite.genre === 'travailler' && moi(e).activite.etape === 'faire' && moi(e).activite.cle?.startsWith('q:')) n++; }
  return n;
}
/** Une maison à plancher de bois, à laquelle il ne manque que des planches. */
const plancher = (e: EtatJeu, d: { x: number; y: number }): EtatJeu => ok(tracerPiece(e, { x: d.x + 14, y: d.y + 14 }, { x: d.x + 17, y: d.y + 17 }, { sol: 'bois' })).etat;

describe('scier des planches sur ordre', () => {
  it('six planches : quatre bûches, en deux fois, posées en tas à côté ; rien de perdu', () => {
    const { e } = pays(30);
    let r = S.avancer(scier(e, 6), 0.05);
    expect(S.gens(r)[0]!.phrase).toMatch(/^(Va scier des planches|Scie des planches \(0 sur 6\))$/);
    r = jusqua(r, (x) => partout(x, 'planches') > 0);
    expect(partout(r, 'planches')).toBeCloseTo(3, 6);
    r = jusqua(r, (x) => moi(x).activite.cle?.startsWith('q:') === true && moi(x).activite.etape === 'faire');
    expect(S.gens(r)[0]!.phrase).toBe('Scie des planches (3 sur 6)');
    expect(lireFile(r)!.maintenant.suivi!.nom).toBe('Planches : 3 sur 6');
    r = jusqua(r, sansOrdre);
    expect(r.simulation!.bilan.fabrique.planches).toBe(6);
    expect(r.simulation!.bilan.utilise.bois).toBe(4);
    expect(partout(r, 'planches')).toBeCloseTo(6, 6);
    expect(moi(r).refus).toBeUndefined();
    verifierComptes(r);
    // L'ordre rempli, il n'en scie pas une de plus.
    expect(S.avancer(r, 48).simulation!.bilan.fabrique.planches).toBe(6);
  }, 60_000);

  it('même rendement et même durée que pour un chantier, un menuisier compris', () => {
    for (const menuisier of [false, true]) {
      const { e: e0, d } = pays(400, { pierre: 100, paille: 200 });
      const s = e0.simulation!;
      const e = menuisier ? { ...e0, simulation: { ...s, personnes: s.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, menuisier: 0.8 } })) } } : e0;
      expect(S.tarifSciage(e)).toEqual({ bois: SCIAGE.bois, planches: menuisier ? SCIAGE.planches : SCIAGE.sansMetier, heures: SCIAGE.heures });
      const ordre = scier(e, 1);
      const [a, b] = [jusqua(ordre, (x) => partout(x, 'planches') > 0), jusqua(plancher(e, d), (x) => partout(x, 'planches') > 0, 500)];
      expect(a.simulation!.bilan.fabrique.planches).toBe(menuisier ? 4 : 3);
      expect(b.simulation!.bilan.fabrique.planches).toBe(a.simulation!.bilan.fabrique.planches);
      // Deux heures d'ouvrage, à l'habileté près : un quart d'heure d'écart au plus, selon la fatigue du moment.
      const seul = minutesAuChevalet(ordre);
      expect(seul).toBeGreaterThan(menuisier ? 90 : 120);
      let auto = plancher(e, d);
      auto = jusqua(auto, (x) => moi(x).activite.cle === 'q:1', 500);
      expect(Math.abs(minutesAuChevalet(auto) - seul)).toBeLessThan(40);
    }
  }, 120_000);

  it('le sciage automatique reste comme il était : un chantier demande des planches, il les scie sans aucun ordre', () => {
    const { e, d } = pays(400, { pierre: 100, paille: 200 });
    let r = jusqua(plancher(e, d), (x) => moi(x).activite.cle === 'q:1', 500);
    expect(moi(r).activite.cle).toBe('q:1');
    expect(moi(r).ordres).toEqual([]);
    r = jusqua(r, (x) => !x.simulation!.chantiers.length, 800);
    expect(r.simulation!.chantiers).toEqual([]);
    expect(r.simulation!.bilan.fabrique.planches).toBeGreaterThan(0);
    verifierComptes(r);
    // Et l'ordre à la main s'y ajoute sans le remplacer : ses planches servent au chantier.
    const avecOrdre = jusqua(scier(plancher(e, d), 6), (x) => !x.simulation!.chantiers.length, 800);
    expect(avecOrdre.simulation!.chantiers).toEqual([]);
    expect(avecOrdre.simulation!.bilan.fabrique.planches).toBeGreaterThanOrEqual(r.simulation!.bilan.fabrique.planches!);
    verifierComptes(avecOrdre);
  }, 240_000);

  it('« tant qu’il y a du bois » : il s’arrête sans reproche quand il n’en reste plus', () => {
    const { e } = pays(7);
    const r = jusqua(scier(e), sansOrdre);
    expect(r.simulation!.bilan.utilise.bois).toBe(6);
    expect(r.simulation!.bilan.fabrique.planches).toBe(9);
    expect(moi(r).refus).toBeUndefined();
    verifierComptes(r);
  }, 60_000);

  it('sans deux bûches, ou pour un nombre qui n’en est pas un, l’ordre se refuse', () => {
    expect(refus(S.ordonner(pays(1).e, S.ID_JOUEUR, { genre: 'scier', quantite: 3 }))).toBe('Il faut deux bûches pour scier des planches : abats un arbre.');
    for (const q of [0, -3, 2.5, 5000]) expect(refus(S.ordonner(pays(20).e, S.ID_JOUEUR, { genre: 'scier', quantite: q }))).toMatch(/^Choisis de 1 à/);
  });

  it('le bois du feu reste au feu', () => {
    const { e: e0, d } = pays(12);
    let e = pret(ok(M.poserMeuble(e0, { type: 'foyer', point: { x: d.x + 24, y: d.y + 24 } })).etat);
    expect(S.ordonner(e, S.ID_JOUEUR, { genre: 'scier', quantite: 3 }).ok).toBe(true);
    e = { ...e, horloge: { ...e.horloge, jour: 40 } };
    expect(refus(S.ordonner(e, S.ID_JOUEUR, { genre: 'scier', quantite: 3 }))).toBe('Le bois qui reste est gardé pour ton feu : abats un arbre.');
  }, 60_000);

  it('le bois promis à un chantier aussi', () => {
    const { e, d } = pays(20, { pierre: 100, paille: 200 });
    const r = jusqua(ok(tracerPiece(e, { x: d.x + 14, y: d.y + 14 }, { x: d.x + 17, y: d.y + 17 })).etat, (x) => x.simulation!.chantiers[0]?.etape === 'murs_bas');
    expect(refus(S.ordonner(r, S.ID_JOUEUR, { genre: 'scier', quantite: 3 }))).toBe('Le bois qui reste est promis à tes chantiers : abats un arbre.');
  }, 60_000);

  it('interrompu par un autre ordre, il garde son ouvrage ; la partie se relit au milieu', () => {
    const { e, d } = pays(30);
    let r = jusqua(scier(e, 6), (x) => (x.simulation!.outillage.sciage ?? 0) > 0.5);
    const entame = r.simulation!.outillage.sciage!;
    const lue = ok(M.deserialiser(M.serialiser(r)) as { ok: true; etat: EtatJeu }).etat;
    expect(moi(lue).ordres).toEqual(moi(r).ordres);
    expect(S.avancer(lue, 8).simulation).toEqual(S.avancer(r, 8).simulation);
    // Aller voir ailleurs, puis il y revient.
    r = S.avancer(ok(S.ordonner(r, S.ID_JOUEUR, { genre: 'aller', vers: { x: d.x + 30, y: d.y + 20 } })).etat, 0.02);
    expect(moi(r).activite.genre).toBe('se_deplacer');
    expect(r.simulation!.outillage.sciage).toBeCloseTo(entame, 1);
    expect(partout(r, 'bois')).toBe(30);
    expect(jusqua(r, sansOrdre).simulation!.bilan.fabrique.planches).toBe(6);
    // Tout oublier : aucune bûche n'est partie.
    r = ok(S.annulerOrdres(r, S.ID_JOUEUR)).etat;
    expect(partout(S.avancer(r, 0.1), 'bois')).toBe(30);
    verifierComptes(r);
  }, 60_000);

  it('un ouvrier le fait aussi, pour lui seul', () => {
    const { e } = pays(30);
    const s = e.simulation!;
    const aubin: S.Personne = { ...s.personnes[0]!, id: 'journalier-900', nom: 'Aubin', statut: 'solde', vocation: 'menuisier', x: s.personnes[0]!.x + 2, metiers: { menuisier: 0.9 }, ordres: [], contrat: { salaire: 2, payeJusqua: s.pas, depuis: s.pas, abrite: s.pas } };
    let r: EtatJeu = { ...e, simulation: { ...s, numero: 900, personnes: [...s.personnes, aubin] } };
    const f = fichePour(r, ficheDe(r, { scier: null })!, aubin.id)!;
    r = ok(f.lignes.find((l) => l.id === 'scier-6')!.ordre!(r) as { ok: true; etat: EtatJeu }).etat;
    expect(moi(r).ordres).toEqual([]);
    r = jusqua(r, (x) => !x.simulation!.personnes[1]!.ordres.length);
    // Un menuisier en tire quatre : deux fois quatre pour en avoir six.
    expect(r.simulation!.bilan.fabrique.planches).toBe(8);
    expect(r.simulation!.bilan.utilise.bois).toBe(4);
    verifierComptes(r);
  }, 60_000);
});

describe('les menus', () => {
  it('le tas de bûches mène aux quantités, avec leur prix ; refusé, la raison se lit en entier', () => {
    const { e, d } = pays(30);
    const s = e.simulation!;
    const tas = { id: 'tas-9', genre: 'sol' as const, x: d.x + 26, y: d.y + 20, contenu: { bois: 5 } };
    const r: EtatJeu = { ...e, simulation: { ...s, stocks: [...s.stocks, tas as never] } };
    expect(ficheDe(r, { tasId: 'tas-9' })!.lignes.find((l) => l.id === 'scier')!.vers).toEqual({ scier: 'tas-9' });
    const f = ficheDe(r, { scier: 'tas-9' })!;
    expect(f.lignes.map((l) => [l.id, l.sorte, l.detail])).toEqual([
      ['scier-3', 'proposee', '2 bûches, 2 h de travail.'], ['scier-6', 'proposee', '4 bûches, 4 h de travail.'], ['scier-12', 'proposee', '8 bûches, 8 h de travail.'],
      ['scier-tout', 'proposee', 'Il garde le bois de ton feu et celui de tes chantiers.'],
    ]);
    const donne = ok(f.lignes[0]!.ordre!(r) as { ok: true; etat: EtatJeu }).etat;
    const fini = jusqua(donne, sansOrdre);
    // Il a pris le tas que l'on a touché.
    expect(fini.simulation!.stocks.find((x) => x.id === 'tas-9')?.contenu.bois ?? 0).toBeCloseTo(3, 6);
    const pauvre = ficheDe(pays(0).e, { scier: null })!;
    expect(pauvre.infos![0]!.texte).toBe('Il faut deux bûches pour scier des planches : abats un arbre.');
    expect(pauvre.lignes.every((l) => l.sorte === 'refusee')).toBe(true);
  }, 60_000);
});
