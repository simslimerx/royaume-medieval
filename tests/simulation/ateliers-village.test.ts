import { describe, expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { sauvagesPres } from '../../src/modele/monde';
import * as S from '../../src/simulation';
import { moissonner } from '../../src/simulation/champs';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { IDS_RECETTES_FOUR, RECETTES_FOUR, type RecetteFour } from '../../src/simulation/donnees/fours';
import { TRANSFORMATIONS } from '../../src/donnees/recettes';
import { brancher, ok, pret, refus } from './joueur';
import { type Ferme, avecSim, donner, engager, ferme, nourrir } from './ferme';
import { verifierComptes } from './verifier';

/** Les ateliers du village (chapitre 5, lot A6) : meule à bras, moulins, four, cuve à bière, métier à tisser, four de potier. Chacun avec et sans son métier ; l'hiver ; et l'on arrête en route. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 600_000 });
type Contenu = Partial<Record<IdRessource, number>>;
const NEUVES = ['farine_bras', 'farine_eau', 'farine_vent', 'pain', 'biere', 'tissu_laine', 'tissu_lin', 'poterie'] as const;
const recette = (id: string): RecetteFour => RECETTES_FOUR[id as keyof typeof RECETTES_FOUR];
const a = (e: EtatJeu, r: IdRessource): number => S.quantiteDe(e, r);
const metier = (e: EtatJeu, m: IdMetier): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, [m]: 1 } })) });
const objetDe = (e: EtatJeu, type: string): string => [...e.exterieurs, ...e.meubles].find((x) => x.type === type)!.id;
const vue = (e: EtatJeu, type: string): S.VueFour => S.lireFours(e)!.fours.find((x) => x.type === type)!;
interface Lieu { f: Ferme; e: EtatJeu; c: { x: number; y: number } }
const DEDANS = ['meule_bras', 'cuve_biere', 'metier_tisser'];
/** La ferme et un seul atelier, bâti : dans le logis, ou dehors. Rien n'y pousse : les arbres autour sont coupés. */
function lieu(type: string, gener: (e: EtatJeu, p: { x: number; y: number }) => EtatJeu = (e) => e): Lieu {
  const f = ferme({ graine: 1 });
  const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
  const p = { x: f.o.x + f.l + 9, y: f.o.y + 24 };
  let e = f.e;
  if (DEDANS.includes(type)) e = ok(M.poserMeuble(e, { type, point: { x: c.x + 3.6, y: c.y + 3.6 }, angle: 0 })).etat;
  else {
    e = ok(M.poserExterieur(sansArbres(e, p), { type, point: p })).etat;
  }
  return { f, e: nourrir(f, pret(gener(e, p))), c };
}
const garnir = (l: Lieu, e: EtatJeu, c: Contenu): EtatJeu => (Object.entries(c) as [IdRessource, number][]).reduce((x, [r, q], i) => donner(x, r, q, { x: l.c.x + 7 + (i % 3), y: l.c.y + 3 + i }), e);
function jusqua(e: EtatJeu, fin: (e: EtatJeu) => boolean, max = 24 * 14): EtatJeu {
  for (let i = 0; i < max; i++) { if (fin(e)) return e; e = S.avancer(e, 1); verifierComptes(e); }
  throw new Error(`jamais fini : ${JSON.stringify(S.lireFours(e)!.fours.map((x) => [x.type, x.fournee?.phrase, x.fournee?.raison]))}`);
}

describe('les tables', () => {
  it('les quantités de la conception, qui sont celles des recettes qui fixent les prix', () => {
    const dit = (id: string): unknown[] => { const r = recette(id); return [r.materiaux, r.produit.quantite, r.ouvrage + r.visites * r.visite + r.sortir, r.cuisson]; };
    expect(dit('farine_bras')).toEqual([{ ble: 4 }, 1, 3, 0]);
    expect(dit('farine_eau')).toEqual([{ ble: 16 }, 4, 2, 20]);
    expect(dit('pain')).toEqual([{ farine: 2, bois: 2 }, 20, 7, 8]);
    expect(dit('biere')).toEqual([{ ble: 12, bois: 4 }, 8, 20, 96]);
    expect(dit('tissu_laine')).toEqual([{ laine: 4 }, 4, 10, 0]);
    expect(dit('poterie')).toEqual([{ argile: 8, bois: 4 }, 16, 20, 24]);
    for (const id of NEUVES) if (id !== 'tissu_lin') {
      const r = recette(id);
      const prix = TRANSFORMATIONS[r.produit.ressource as keyof typeof TRANSFORMATIONS] as { materiaux: Contenu; produit: number };
      const k = r.produit.quantite / prix.produit;
      expect(Object.fromEntries(Object.entries(prix.materiaux).map(([x, q]) => [x, q! * k])), id).toEqual(r.materiaux);
    }
    expect(IDS_RECETTES_FOUR.filter((id) => (NEUVES as readonly string[]).includes(id))).toEqual([...NEUVES]);
  });
  it('aucune richesse gratuite : ce qui s’ajoute à la matière est le travail', () => {
    const valeur = (c: Contenu): number => (Object.entries(c) as [IdRessource, number][]).reduce((s, [r, q]) => s + q * coutRessource(r), 0);
    for (const id of NEUVES) { const r = recette(id); expect(valeur({ [r.produit.ressource]: r.produit.quantite }) / valeur(r.materiaux), id).toBeGreaterThan(1); }
  });
});

describe('chaque atelier, avec et sans son métier', () => {
  const cas = NEUVES.filter((id) => id !== 'farine_eau').flatMap((id) => [[id, true], [id, false]] as const);
  it.each(cas)('« %s », homme du métier : %s ; comptes vérifiés heure par heure', (id, sait) => {
    const r = recette(id);
    const l = lieu(r.atelier);
    let e = garnir(l, l.e, r.materiaux);
    if (sait) e = metier(e, r.metiers[0]!);
    e = ok(S.lancerFournee(e, { objetId: objetDe(e, r.atelier), recette: id })).etat;
    const debut = e.simulation!.pas;
    const [fab, use] = [e.simulation!.bilan.fabrique[r.produit.ressource] ?? 0, Object.fromEntries((Object.keys(r.materiaux) as IdRessource[]).map((x) => [x, e.simulation!.bilan.utilise[x] ?? 0]))];
    e = jusqua(e, (x) => vue(x, r.atelier).etat === 'vide');
    const attendu = sait || !r.casse ? r.produit.quantite : Math.floor(r.produit.quantite * 0.8 + 1e-6);
    expect((e.simulation!.bilan.fabrique[r.produit.ressource] ?? 0) - fab).toBeCloseTo(attendu, 6);
    for (const [x, q] of Object.entries(r.materiaux)) expect((e.simulation!.bilan.utilise[x as IdRessource] ?? 0) - use[x]!, x).toBeCloseTo(q!, 6);
    console.info(id, sait ? 'avec' : 'sans', attendu, `${((e.simulation!.pas - debut) / 60).toFixed(0)} h`);
  });
  it('arrêter en route rend tout ; au four, il faut attendre', () => {
    const l = lieu('cuve_biere');
    let e = garnir(l, l.e, { ble: 12, bois: 4 });
    const avant = a(e, 'ble');
    e = ok(S.lancerFournee(e, { objetId: objetDe(e, 'cuve_biere'), recette: 'biere' })).etat;
    e = jusqua(e, (x) => (x.simulation!.fours!.fournees[0]!.apporte.ble ?? 0) > 0);
    e = ok(S.annulerFournee(e, e.simulation!.fours!.fournees[0]!.id)).etat;
    verifierComptes(e);
    expect(a(e, 'ble')).toBeCloseTo(avant, 6);
  });
  it.each([['meunier', 'meule_bras', { ble: 60 }, 'farine'], ['potier', 'four_potier', { argile: 12, bois: 30 }, 'poterie'], ['tisserand', 'metier_tisser', { laine: 14 }, 'tissu']] as const)('un %s s’y met sans un ordre : %s', (qui, type, matiere, produit) => {
    const l = lieu(type);
    let e = garnir(l, engager(l.e, qui, { x: l.c.x + 2.5, y: l.c.y + 7 }), matiere);
    e = jusqua(e, (x) => (x.simulation!.bilan.fabrique[produit] ?? 0) > 0);
    expect(e.simulation!.personnes.reduce((n, p) => n + p.ordres.length, 0)).toBe(0);
  });
});
/** Coupe tout ce qui prendrait le vent. */
function sansArbres(e: EtatJeu, p: { x: number; y: number }): EtatJeu {
  const l = sauvagesPres(e, { x0: p.x - 17, y0: p.y - 17, x1: p.x + 17, y1: p.y + 17 }).map((s) => ({ id: s.id }));
  return { ...e, carte: { ...e.carte!, sauvages: [...e.carte!.sauvages.filter((x) => !l.some((y) => y.id === x.id)), ...l] }, exterieurs: e.exterieurs.filter((x) => !/chene|bouleau|sapin|hetre|pin|saule|pommier|cerisier|olivier|arbre/.test(x.type)) };
}

describe('le lin à filer', () => {
  it('un métier à tisser bâti : le lin se moissonne à filer, et donne un tiers de toile de plus ; sans lui, comme avant', () => {
    const moisson = (type: string): EtatJeu['simulation'] => {
      const l = lieu(type);
      const p = l.e.simulation!.personnes[0]!;
      const cases = Array.from({ length: 50 }, (_, i) => ({ x: Math.floor(p.x) + (i % 10), y: Math.floor(p.y) + Math.floor(i / 10) }));
      const m = ouvrir(l.e);
      const champ = { id: 'champ-essai', culture: 'lin', cases, surface: 50, sol: 1, soin: 1, x: p.x, y: p.y } as unknown as Parameters<typeof moissonner>[1];
      moissonner(m, champ, 1);
      return fermer(m).simulation!;
    };
    const [avec, sans] = [moisson('metier_tisser'), moisson('meule_bras')];
    expect(sans!.bilan.recolte.lin).toBeUndefined();
    expect(avec!.bilan.recolte.tissu).toBeUndefined();
    expect(avec!.bilan.recolte.lin! / sans!.bilan.recolte.tissu!).toBeCloseTo(4 / 3, 6);
  });
});

describe('les moulins', () => {
  const canal = (e: EtatJeu, p: { x: number; y: number }): EtatJeu =>
    avecSim(e, { terrassement: { ...(e.simulation!.terrassement ?? { canaux: [], fosses: [], remblais: [], projets: [], deblais: 0 }), canaux: Array.from({ length: 7 }, (_, i) => ({ x: Math.floor(p.x + 2.2), y: Math.floor(p.y) - 3 + i, depuis: 0 })) } } as Partial<S.Simulation>);
  it('la roue doit toucher l’eau ; elle s’arrête quand l’eau gèle, et repart', () => {
    const sec = lieu('moulin_eau');
    expect(refus(S.lancerFournee(sec.e, { objetId: objetDe(sec.e, 'moulin_eau'), recette: 'farine_eau' }))).toMatch(/ne touche pas l’eau/);
    const l = lieu('moulin_eau', canal);
    let e = garnir(l, l.e, { ble: 32 });
    const lance = (x: EtatJeu): ReturnType<typeof S.lancerFournee> => S.lancerFournee(x, { objetId: objetDe(x, 'moulin_eau'), recette: 'farine_eau' });
    e = jusqua(ok(lance(e)).etat, (x) => vue(x, 'moulin_eau').etat === 'vide');
    expect(e.simulation!.bilan.fabrique.farine).toBeCloseTo(3, 6);
    // Au cœur de l'hiver, puis au printemps.
    const au = (jour: number): EtatJeu => ({ ...avecSim(l.e, { pas: jour * 1440 + 600 }), horloge: { ...l.e.horloge, jour, heure: 10 } });
    const geles = [...Array(48).keys()].filter((j) => M.climatDe(au(j)).gel > 0.5);
    expect(geles.length).toBeGreaterThan(3);
    expect(refus(lance(au(geles[2]!)))).toMatch(/gelée/);
    expect(lance(au(50)).ok).toBe(true);
  });
  it('un arbre à moins de quinze mètres prend le vent', () => {
    const l = lieu('moulin_vent');
    const id = objetDe(l.e, 'moulin_vent');
    const p = l.e.exterieurs.find((x) => x.id === id)!;
    expect(S.lancerFournee(l.e, { objetId: id, recette: 'farine_vent' }).ok).toBe(true);
    const plante: EtatJeu = { ...l.e, exterieurs: [...l.e.exterieurs, { id: 'arbre-essai', type: 'chene', modele: 0, graine: 1, x: p.x - 12, y: p.y, angle: 0 }] };
    expect(refus(S.lancerFournee(plante, { objetId: id, recette: 'farine_vent' }))).toMatch(/Un arbre prend le vent/);
    // Planté hier, il est encore trop bas ; à sa troisième taille, il prend le vent.
    const depuis = (jours: number): EtatJeu => avecSim({ ...plante, horloge: { ...plante.horloge, jour: 200 } }, { faits: [...plante.simulation!.faits!, { id: 'arbre-essai', genre: 'exterieur', type: 'chene', x: p.x - 12, y: p.y, qualite: 1, plante: (200 - jours) * 1440 }] });
    expect([1, 60, 100].map((j) => S.lancerFournee(depuis(j), { objetId: id, recette: 'farine_vent' }).ok)).toEqual([true, true, false]);
  });
});
