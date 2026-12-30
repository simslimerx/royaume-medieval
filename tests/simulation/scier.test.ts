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
  const { bois: _bois, ...avant } = s.stocks[0]!.contenu;
  const contenu = { ...avant, pain: 60, ...(bois && { bois }), ...plus };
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
      ['scier-3', 'proposee', '2 bûches, 3 h de travail.'], ['scier-6', 'proposee', '4 bûches, 6 h de travail.'], ['scier-12', 'proposee', '8 bûches, 11 h de travail.'],
      ['scier-tout', 'proposee', 'Il garde le bois de ton feu et celui de tes chantiers.'],
    ]);
    const donne = ok(f.lignes[0]!.ordre!(r) as { ok: true; etat: EtatJeu }).etat;
    // Le temps annoncé est celui qu'il y met vraiment : deux heures d'un menuisier, près de trois pour lui.
    let [x, minutes] = [donne, 0];
    for (let i = 0; i < 60 * 24 && moi(x).ordres.length; i++) { x = S.avancer(x, 1 / 60); const a = moi(x).activite; if (a.genre === 'travailler' && a.etape === 'faire') minutes++; }
    expect(Math.round(minutes / 60)).toBe(3);
    const fini = jusqua(donne, sansOrdre);
    // Il a pris le tas que l'on a touché.
    expect(fini.simulation!.stocks.find((x) => x.id === 'tas-9')?.contenu.bois ?? 0).toBeCloseTo(3, 6);
    const pauvre = ficheDe(pays(0).e, { scier: null })!;
    expect(pauvre.infos![0]!.texte).toBe('Il faut deux bûches pour scier des planches : abats un arbre.');
    expect(pauvre.lignes.every((l) => l.sorte === 'refusee')).toBe(true);
  }, 60_000);
});

describe('le chevalet de sciage', () => {
  const poser = (e: EtatJeu, x: number, y: number, angle = 0): { e: EtatJeu; id: string } => { const r = ok(M.poserExterieur(e, { type: 'chevalet_sciage', point: { x, y }, angle })); return { e: r.etat, id: r.etat.exterieurs.at(-1)!.id }; };
  const tasDe = (e: EtatJeu, id: string, x: number, y: number, bois: number): EtatJeu => { const s = e.simulation!; return { ...e, simulation: { ...s, stocks: [...s.stocks, { id, genre: 'sol', x, y, contenu: { bois } } as never], bilan: { ...s.bilan, depart: { ...s.bilan.depart, bois: (s.bilan.depart.bois ?? 0) + bois } } } }; };
  const seTientA = (e: EtatJeu, c: { x: number; y: number }): number => Math.hypot(moi(e).x - c.x, moi(e).y - c.y);
  const enTrain = (e: EtatJeu): boolean => moi(e).activite.etape === 'faire' && !!moi(e).activite.cle?.startsWith('q:');

  it('se pose dès le début, pour quatre bûches, sans métier', () => {
    const { e, d } = pays(30);
    expect(S.estOffert(e, 'exterieur/chevalet_sciage')).toMatchObject({ permis: true });
    const p = poser(e, d.x + 20, d.y + 20);
    let r = S.avancer(p.e, 0.25);
    expect(ficheDe(r, { exterieurId: p.id })!.titre).not.toBe('Scier des planches');
    r = jusqua(r, (x) => !x.simulation!.chantiers.length, 60);
    expect(r.simulation!.chantiers).toHaveLength(0);
    expect(partout(r, 'bois')).toBeCloseTo(26, 6);
    verifierComptes(r);
  }, 60_000);

  it('on y scie : il se tient devant, prend les bûches à côté, et les planches tombent au bout', () => {
    const { e, d } = pays(0);
    const p = poser(tasDe(e, 'tas-9', d.x + 24, d.y + 20, 6), d.x + 18, d.y + 20);
    const r0 = pret(p.e);
    const c = r0.exterieurs.find((x) => x.id === p.id)!;
    const f = ficheDe(r0, { exterieurId: p.id })!;
    expect(f.titre).toBe('Chevalet de sciage');
    expect(f.lignes.map((l) => [l.id, l.sorte])).toEqual([['scier-3', 'proposee'], ['scier-6', 'proposee'], ['scier-12', 'proposee'], ['scier-tout', 'proposee']]);
    let r = ok(f.lignes[1]!.ordre!(r0) as { ok: true; etat: EtatJeu }).etat;
    r = jusqua(r, enTrain, 20);
    expect(seTientA(r, c)).toBeCloseTo(0.45, 1);
    expect(moi(r).y).toBeGreaterThan(c.y);
    expect(ficheDe(r, { exterieurId: p.id })!.infos![0]!.texte).toBe('Scie des planches (0 sur 6).');
    expect(S.gens(r).find((g) => g.id === S.ID_JOUEUR)!.dessin).toMatchObject({ pose: 'scier', auChevalet: true });
    r = jusqua(r, sansOrdre);
    expect(partout(r, 'planches')).toBeCloseTo(6, 6);
    expect(r.simulation!.stocks.find((x) => x.id === 'tas-9')?.contenu.bois ?? 0).toBeCloseTo(2, 6);
  }, 60_000);

  it('de deux chevalets, celui qui est près des bûches montrées ; il les y porte dans ses bras', () => {
    const { e, d } = pays(0);
    const pres = poser(tasDe(e, 'tas-9', d.x + 24, d.y + 20, 7), d.x + 14, d.y + 24);
    const loin = poser(pres.e, d.x + 4, d.y + 8);
    let r = scier(pret(loin.e), 6, { de: 'tas-9' });
    r = jusqua(r, (x) => (moi(x).porte.bois ?? 0) > 0, 20);
    // De quoi faire six planches d'un seul voyage ; tout est compté.
    expect([moi(r).porte.bois, r.simulation!.stocks.find((x) => x.id === 'tas-9')!.contenu.bois]).toEqual([4, 3]);
    verifierComptes(r);
    r = jusqua(r, enTrain, 20);
    expect(seTientA(r, r.exterieurs.find((x) => x.id === pres.id)!)).toBeLessThan(1);
    r = jusqua(r, sansOrdre);
    expect(partout(r, 'planches')).toBeCloseTo(6, 6);
    expect(partout(r, 'bois')).toBeCloseTo(3, 6);
    verifierComptes(r);
  }, 60_000);

  it('les deux dernières bûches du pays : une fois dans ses bras, l’ordre va jusqu’au bout', () => {
    const { e, d } = pays(0);
    const p = poser(tasDe(e, 'tas-9', d.x + 24, d.y + 20, 2), d.x + 14, d.y + 20);
    const r = jusqua(scier(pret(p.e), 3, { de: p.id }), sansOrdre);
    expect([partout(r, 'planches'), partout(r, 'bois')]).toEqual([3, 0]);
    verifierComptes(r);
  }, 60_000);

  it('un chevalet très loin sert quand même : il marche', () => {
    const { e, d } = pays(0);
    const p = poser(tasDe(e, 'tas-9', d.x + 36, d.y + 36, 4), d.x + 3, d.y + 3);
    let r = jusqua(scier(pret(p.e), 3, { de: 'tas-9' }), enTrain, 40);
    expect(seTientA(r, r.exterieurs.find((x) => x.id === p.id)!)).toBeLessThan(1);
    r = jusqua(r, sansOrdre);
    expect(partout(r, 'planches')).toBeCloseTo(3, 6);
    verifierComptes(r);
  }, 60_000);

  it('interrompu en route, rien ne se perd ; puis il s’y remet', () => {
    const { e, d } = pays(0);
    const p = poser(tasDe(e, 'tas-9', d.x + 30, d.y + 30, 6), d.x + 4, d.y + 4);
    const enRoute = jusqua(scier(pret(p.e), 6, { de: 'tas-9' }), (x) => (moi(x).porte.bois ?? 0) > 0 && !enTrain(x), 20);
    let r = ok(S.annulerOrdres(enRoute, S.ID_JOUEUR)).etat;
    r = jusqua(r, (x) => !(moi(x).porte.bois ?? 0), 24);
    expect(S.quantiteDe(r, 'bois')).toBeCloseTo(6, 6);
    verifierComptes(r);
    r = jusqua(scier(r, 6, { de: p.id }), sansOrdre);
    expect([partout(r, 'planches'), partout(r, 'bois')]).toEqual([6, 2]);
    verifierComptes(r);
    // La partie se relit au milieu du chemin.
    const lu = M.deserialiser(M.serialiser(enRoute));
    if (!lu.ok) throw new Error(lu.raison);
    expect(lu.reparations).toEqual([]);
    const fini = jusqua(lu.etat, sansOrdre);
    expect([partout(fini, 'planches'), partout(fini, 'bois')]).toEqual([6, 2]);
  }, 120_000);

  it('le chevalet enlevé en route : il scie au bord du tas, comme avant', () => {
    const { e, d } = pays(0);
    const p = poser(tasDe(e, 'tas-9', d.x + 24, d.y + 20, 6), d.x + 4, d.y + 4);
    let r = jusqua(scier(pret(p.e), 3, { de: 'tas-9' }), (x) => (moi(x).porte.bois ?? 0) > 0 && !enTrain(x), 20);
    r = { ...r, exterieurs: r.exterieurs.filter((x) => x.id !== p.id) };
    r = jusqua(r, sansOrdre);
    expect([partout(r, 'planches'), partout(r, 'bois')]).toEqual([3, 4]);
    verifierComptes(r);
  }, 60_000);

  it('le bois du feu et celui des chantiers restent où ils sont', () => {
    const { e, d } = pays(0);
    const p = poser(tasDe(e, 'tas-9', d.x + 24, d.y + 20, 3), d.x + 14, d.y + 20);
    // Une hutte attend huit bûches : il n'y en a que trois.
    const promis = ok(M.poserExterieur(pret(p.e), { type: 'hutte_branches', point: { x: d.x + 8, y: d.y + 30 } })).etat;
    expect(refus(S.ordonner(promis, S.ID_JOUEUR, { genre: 'scier', quantite: 3, de: p.id }))).toMatch(/promis à tes chantiers/);
  }, 60_000);

  it('un chantier qui demande des planches les fait scier au chevalet', () => {
    const { e, d } = pays(400, { pierre: 100, paille: 200 });
    const p = poser(e, d.x + 8, d.y + 20);
    let r = plancher(pret(p.e), d);
    const c = r.exterieurs.find((x) => x.id === p.id)!;
    r = jusqua(r, (x) => moi(x).activite.cle === 'q:1' && enTrain(x), 500);
    expect(moi(r).activite.cle).toBe('q:1');
    expect(seTientA(r, c)).toBeLessThan(1);
    expect(moi(r).porte.bois).toBeGreaterThanOrEqual(2);
    r = jusqua(r, (x) => !x.simulation!.chantiers.length, 800);
    expect(r.simulation!.chantiers).toEqual([]);
    verifierComptes(r);
  }, 240_000);

  it('il se garde dans la sauvegarde, et l’ordre avec lui', () => {
    const { e, d } = pays(0);
    const p = poser(tasDe(e, 'tas-9', d.x + 24, d.y + 20, 6), d.x + 18, d.y + 20);
    const r = scier(pret(p.e), 6, { de: p.id });
    const lu = M.deserialiser(M.serialiser(r));
    if (!lu.ok) throw new Error(lu.raison);
    expect(lu.reparations).toEqual([]);
    const relu = lu.etat;
    expect(relu.simulation!.personnes[0]!.ordres).toEqual(moi(r).ordres);
    expect(relu.exterieurs.some((x) => x.id === p.id)).toBe(true);
  });
});
