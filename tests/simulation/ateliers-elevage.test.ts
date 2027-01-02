import { describe, expect, it, vi } from 'vitest';
import { MOBILIER } from '../../src/donnees/mobilier';
import { RECETTES_EXTERIEUR, RECETTES_MEUBLES } from '../../src/donnees/recettes';
import { type IdRessource, RESSOURCES } from '../../src/donnees/ressources';
import type { IdMetier } from '../../src/donnees/metiers';
import { coutMeuble, coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { attendues, quittees } from '../../src/simulation/commerce';
import { COFFRE_ATTENDU } from '../../src/simulation/donnees/commerce';
import { FLEURS, RUCHES } from '../../src/simulation/donnees/elevage';
import { IDS_RECETTES_FOUR, RECETTES_FOUR, type RecetteFour, SEULS } from '../../src/simulation/donnees/fours';
import { cireParAn } from '../../src/simulation/ruches';
import { ouvrir } from '../../src/simulation/monde';
import { brancher, ok, phrases, pret, refus } from './joueur';
import { type Ferme, auJour, avecSim, donner, el, engager, ferme, nourrir, regler, troupe } from './ferme';
import { verifierComptes } from './verifier';

/** Les ateliers de l'élevage (chapitre 5, lot 3) : cuve, rouet, égouttoir, chandelles et ruches ; et les matières qui quittent l'étal. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 600_000 });

type Contenu = Partial<Record<IdRessource, number>>;
const NEUVES = ['cuir', 'fil', 'fromage', 'chandelles_suif', 'chandelles_cire'] as const;
const recette = (id: string): RecetteFour => RECETTES_FOUR[id as keyof typeof RECETTES_FOUR];
const a = (e: EtatJeu, r: IdRessource): number => S.quantiteDe(e, r);
interface Lieu { f: Ferme; e: EtatJeu; c: { x: number; y: number } }
/** Le logis de la ferme, avec le rouet, l'égouttoir et le moule ; la cuve dehors, un puits à côté. Tout est bâti. Des vivres et du bois. */
function lieu(graine = 1): Lieu {
  const f = ferme({ graine });
  const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
  let e = f.e;
  for (const [type, x, y, angle] of [['rouet', 1.4, 3.2, 0], ['egouttoir', 4, 4.5, Math.PI], ['moule_chandelles', 4, 3.1, 0]] as const) e = ok(M.poserMeuble(e, { type, point: { x: c.x + x, y: c.y + y }, angle })).etat;
  e = ok(M.poserExterieur(e, { type: 'cuve_tanneur', point: { x: f.o.x + f.l + 8, y: f.o.y + 21 } })).etat;
  e = ok(M.poserExterieur(e, { type: 'puits', point: { x: f.o.x + f.l + 12, y: f.o.y + 21 } })).etat;
  return { f, e: nourrir(f, pret(e)), c };
}
const objetDe = (e: EtatJeu, type: string): string => [...e.exterieurs, ...e.meubles].find((x) => x.type === type)!.id;
const vue = (e: EtatJeu, type: string): S.VueFour => S.lireFours(e)!.fours.find((x) => x.type === type)!;
const metier = (e: EtatJeu, m: IdMetier): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, [m]: 1 } })) });
/** Heure par heure, comptes vérifiés à chacune. */
function jusqua(e: EtatJeu, fin: (e: EtatJeu) => boolean, max = 24 * 12): EtatJeu {
  for (let i = 0; i < max; i++) { if (fin(e)) return e; e = S.avancer(e, 1); verifierComptes(e); }
  throw new Error(`jamais fini : ${JSON.stringify(S.lireFours(e)!.fours.map((x) => [x.type, x.fournee?.phrase, x.fournee?.raison]))}`);
}
const donnerTout = (l: Lieu, e: EtatJeu, c: Contenu): EtatJeu => (Object.entries(c) as [IdRessource, number][]).reduce((x, [r, q], i) => donner(x, r, q, { x: l.c.x + 7 + (i % 3), y: l.c.y + 3 + i }), e);

describe('les tables', () => {
  it('les quantités de la conception, et les heures d’ouvrage en tout', () => {
    const dit = (id: string): unknown[] => { const r = recette(id); return [r.materiaux, r.produit.quantite, r.ouvrage + r.visites * r.visite + r.sortir, r.cuisson / 24]; };
    expect(dit('cuir')).toEqual([{ peaux: 4, bois: 2 }, 4, 5, 4]);
    expect(dit('fil')).toEqual([{ laine: 8 }, 10, 6, 0]);
    expect(dit('fromage')).toEqual([{ lait: 6 }, 2, 3, 2]);
    expect(dit('chandelles_suif')).toEqual([{ suif: 4, laine: 1 }, 8, 1.5, 0]);
    expect(NEUVES.map((id) => { const r = recette(id); return Math.round(Math.floor((r.produit.quantite * (1 - r.casse)) / (r.pas ?? 1) + 1e-6) * (r.pas ?? 1) * 10) / 10; })).toEqual([3, 8, 1.6, 6, 6]);
    expect([RECETTES_EXTERIEUR.cuve_tanneur!.materiaux, RECETTES_MEUBLES.rouet!.materiaux, RECETTES_MEUBLES.egouttoir!.materiaux, RECETTES_MEUBLES.moule_chandelles!.materiaux]).toEqual([{ planches: 12, fer: 2 }, { planches: 6, clous: 1 }, { planches: 5, osier: 1 }, { planches: 2, fer: 1 }]);
  });
  it('chaque atelier suit la recette qui fixe le prix : même part de matière, et aucune richesse gratuite', () => {
    const valeur = (c: Contenu): number => (Object.entries(c) as [IdRessource, number][]).reduce((s, [r, q]) => s + q * coutRessource(r), 0);
    for (const id of NEUVES) {
      const r = recette(id);
      const [entre, sort] = [valeur(r.materiaux), r.produit.quantite * coutRessource(r.produit.ressource)];
      expect(sort / entre, id).toBeGreaterThan(1);
      // Ce qui s'ajoute, c'est le travail et l'attente : jamais plus de la moitié de la matière.
      expect(sort / entre, id).toBeLessThan(1.5);
    }
  });
  it('aucun prix n’a bougé : les nombres d’avant ce lot', () => {
    const prix = Object.fromEntries((['laine', 'lait', 'suif', 'peaux', 'cire', 'miel', 'plumes', 'cuir', 'fromage', 'bougies', 'tissu', 'tapis', 'fil'] as const).map((r) => [r, Math.round(coutRessource(r) * 1000) / 1000]));
    expect(prix).toEqual({ laine: 5, lait: 3.167, suif: 2.175, peaux: 7.83, cire: 5, miel: 2.5, plumes: 5.75, cuir: 11.33, fromage: 12.25, bougies: 2.15, tissu: 9, tapis: 26.667, fil: 5 });
    expect([coutMeuble('lit_bois'), coutMeuble('lanterne'), coutMeuble('chaise_haut_dossier')].map((x) => Math.round((x as unknown as { total?: number }).total ?? (x as unknown as number)))).toEqual(LITS);
  });
});
const LITS = [216, 35, 176];

describe('rien ne se crée ni ne se perd', () => {
  const cas = NEUVES.flatMap((id) => [[id, true], [id, false]] as const);
  it.each(cas)('« %s », homme du métier : %s ; comptes vérifiés heure par heure', (id, sait) => {
    const l = lieu();
    const r = recette(id);
    const x0 = a(l.e, r.produit.ressource);
    let e = donnerTout(l, l.e, r.materiaux);
    if (sait) e = metier(e, r.metiers[0]!);
    const avant = Object.fromEntries((Object.keys(r.materiaux) as IdRessource[]).map((x) => [x, [a(e, x), e.simulation!.bilan.utilise[x] ?? 0]])) as Record<IdRessource, [number, number]>;
    e = ok(S.lancerFournee(e, { objetId: objetDe(e, r.atelier), recette: id })).etat;
    const voulu = sait ? r.produit.quantite : { cuir: 3, fil: 8, fromage: 1.6, chandelles_suif: 6, chandelles_cire: 6 }[id];
    const debut = e.simulation!.pas;
    const etapes = new Set<string>();
    e = jusqua(e, (x) => { etapes.add(vue(x, r.atelier).etat); return vue(x, r.atelier).etat === 'vide'; });
    const heures = (e.simulation!.pas - debut) / 60;
    console.info(id, sait ? 'avec le métier' : 'sans', { donne: a(e, r.produit.ressource) - x0, heures });
    expect(e.simulation!.bilan.fabrique[r.produit.ressource]).toBeCloseTo(voulu, 6);
    // Le fromage se mange : ce que l'on a, plus ce qui est mangé.
    expect(a(e, r.produit.ressource) - x0 + (e.simulation!.bilan.mange[r.produit.ressource] ?? 0)).toBeCloseTo(voulu, 6);
    for (const [x, q] of Object.entries(r.materiaux) as [IdRessource, number][]) {
      expect((e.simulation!.bilan.utilise[x] ?? 0) - avant[x][1], x).toBeCloseTo(q, 6);
      if (x !== 'bois') expect(a(e, x), x).toBeCloseTo(avant[x][0] - q, 6);
    }
    expect(etapes.has('cuire')).toBe(r.cuisson > 0);
    expect(heures).toBeGreaterThanOrEqual(r.cuisson);
  });
  it('y renoncer rend tout ce qu’on y avait porté', () => {
    const l = lieu();
    let e = donnerTout(l, l.e, { peaux: 3 });
    e = ok(S.lancerFournee(e, { objetId: objetDe(e, 'cuve_tanneur'), recette: 'cuir' })).etat;
    e = jusqua(e, (x) => (x.simulation!.fours!.fournees[0]!.apporte.peaux ?? 0) >= 3);
    e = ok(S.annulerFournee(e, e.simulation!.fours!.fournees[0]!.id)).etat;
    verifierComptes(e);
    expect([a(e, 'peaux'), e.simulation!.bilan.utilise.peaux]).toEqual([3, undefined]);
  });
  it('démolir la cuve rend aussi ce qu’elle attendait', () => {
    const l = lieu();
    let e = donnerTout(l, l.e, { peaux: 3 });
    const id = objetDe(e, 'cuve_tanneur');
    e = ok(S.lancerFournee(e, { objetId: id, recette: 'cuir' })).etat;
    e = jusqua(e, (x) => (x.simulation!.fours!.fournees[0]!.apporte.peaux ?? 0) >= 3);
    e = S.avancer({ ...e, exterieurs: e.exterieurs.filter((x) => x.id !== id) }, 12);
    verifierComptes(e);
    expect([a(e, 'peaux'), e.simulation!.fours!.fournees.length]).toEqual([3, 0]);
  });
});

describe('qui a le métier s’y met sans un ordre', () => {
  it.each([['tanneur', 'cuve_tanneur', { peaux: 6 }, 'cuir', 4], ['fileuse', 'rouet', { laine: 16 }, 'fil', 10], ['eleveur', 'egouttoir', { lait: 6 }, 'fromage', 2], ['cirier', 'moule_chandelles', { suif: 5, laine: 9 }, 'bougies', 8]] as const)('un %s : %s', (qui, type, matiere, produit, q) => {
    const l = lieu();
    let e = donnerTout(l, engager(l.e, qui, { x: l.c.x + 2.5, y: l.c.y + 7 }), matiere);
    e = jusqua(e, (x) => (x.simulation!.bilan.fabrique[produit] ?? 0) > 0);
    expect(e.simulation!.bilan.fabrique[produit]).toBeCloseTo(q, 6);
    expect(e.simulation!.personnes.reduce((n, p) => n + p.ordres.length, 0)).toBe(0);
    expect(vue(e, type).seul).toBe('oui');
    // Il laisse de quoi faire un meuble : jamais la dernière laine.
    if (matiere && 'laine' in matiere) expect(a(e, 'laine')).toBeGreaterThanOrEqual(SEULS.garde.laine!);
  });
  it('sans personne du métier, rien ne commence ; et le joueur peut dire non', () => {
    const l = lieu();
    let e = donnerTout(l, l.e, { laine: 30 });
    expect(vue(e, 'rouet').seul).toBe('attend');
    e = S.avancer(e, 48);
    expect(e.simulation!.fours!.fournees).toEqual([]);
    e = ok(S.reglerAtelier(engager(e, 'fileuse', { x: l.c.x + 2.5, y: l.c.y + 7 }), objetDe(e, 'rouet'), false)).etat;
    expect(vue(e, 'rouet').seul).toBe('non');
    e = S.avancer(e, 48);
    expect([e.simulation!.bilan.fabrique.fil, a(e, 'laine')]).toEqual([undefined, 30]);
    e = ok(S.reglerAtelier(e, objetDe(e, 'rouet'), true)).etat;
    expect(e.simulation!.fours!.arretes).toBeUndefined();
    e = jusqua(e, (x) => (x.simulation!.bilan.fabrique.fil ?? 0) >= 20);
    e = S.avancer(e, 48);
    // 30 − 8 − 8 = 14 : un tour de plus entamerait la réserve de 8.
    expect([e.simulation!.bilan.fabrique.fil, a(e, 'laine')]).toEqual([20, 14]);
  });
  it('la laine qu’un lit attend n’est pas filée', () => {
    const l = lieu();
    let e = ok(M.poserMeuble(l.e, { type: 'lit_bois', point: { x: l.c.x + 4.2, y: l.c.y + 1.6 }, angle: 0 }));
    if (!('etat' in e)) throw new Error('lit');
    let x = donnerTout(l, engager(e.etat, 'fileuse', { x: l.c.x + 2.5, y: l.c.y + 7 }), { laine: 15 });
    x = S.avancer(x, 72);
    expect(x.simulation!.bilan.fabrique.fil).toBeUndefined();
  });
});

describe('où les poser', () => {
  it('la cuve veut de l’eau et de la place ; le rouet, un toit ; le moule, un feu', () => {
    const l = lieu();
    const lancer = (e: EtatJeu, id: string, r: string): string => refus(S.lancerFournee(e, { objetId: id, recette: r }));
    const pres = pret(ok(M.poserExterieur(l.e, { type: 'cuve_tanneur', point: { x: l.c.x + 9, y: l.c.y + 1 } })).etat);
    expect(lancer(pres, pres.exterieurs.at(-1)!.id, 'cuir')).toMatch(/trop près d’un toit : il faut 12 mètres, à cause de l’odeur/);
    const nu = pret(ok(M.poserMeuble(l.e, { type: 'rouet', point: { x: l.c.x + 7, y: l.c.y + 1 }, angle: 0 })).etat);
    expect(lancer(nu, nu.meubles.at(-1)!.id, 'fil')).toMatch(/dans une maison couverte/);
    const froid = S.avancer({ ...l.e, meubles: l.e.meubles.filter((x) => x.type !== 'foyer') }, 1);
    expect(lancer(froid, objetDe(froid, 'moule_chandelles'), 'chandelles_suif')).toMatch(/trop loin d’un feu/);
    expect(lancer(l.e, objetDe(l.e, 'rouet'), 'cuir')).toMatch(/ne sait pas faire cela ici/);
  });
});

/** Trois ruches de planches et une de paille, au milieu des marguerites ou non ; elles sont là depuis le premier jour. */
function rucher(fleurs = true, types: readonly string[] = ['ruche_paille', 'rucher_planches']): Lieu {
  const l = lieu();
  let e = l.e;
  types.forEach((type, i) => { e = ok(M.poserExterieur(e, { type, point: { x: l.f.o.x + l.f.l + 5 + i * 4, y: l.f.o.y + 14 } })).etat; });
  if (fleurs) e = ok(M.poserExterieur(e, { type: 'marguerites', point: { x: l.f.o.x + l.f.l + 6, y: l.f.o.y + 17 } })).etat;
  return { ...l, e: S.avancer(pret(e), 1) };
}
const FIN_ETE = 24;
describe('les ruches', () => {
  it('rien avant la fin de l’été ; puis la cire et le miel, une seule fois l’an', () => {
    const { e: e0 } = rucher();
    expect(el(e0).ruches).toHaveLength(2);
    const id = objetDe(e0, 'rucher_planches');
    expect(S.lireRuche(auJour(e0, 5), id)!.etat).toBe('neuve');
    expect(S.lireRuche(auJour(e0, 15), id)!.etat).toBe('attend');
    let e = auJour(e0, FIN_ETE);
    const v = S.lireRuche(e, id)!;
    expect([v.etat, v.donne, v.avecLeMetier]).toEqual(['pleine', { cire: 3, miel: 6 }, { cire: 4, miel: 8 }]);
    expect(phrases(e).join()).toMatch(/Tes 2 ruches sont pleines/);
    // Le personnage du joueur n'y touche pas sans un ordre.
    const seul = S.avancer(e, 24);
    expect(seul.simulation!.bilan.recolte.cire).toBeUndefined();
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'reprendre', cle: v.cle! })).etat;
    e = jusqua(e, (x) => (x.simulation!.bilan.recolte.cire ?? 0) > 0, 24 * 3);
    expect([e.simulation!.bilan.recolte.cire, e.simulation!.bilan.recolte.miel, a(e, 'cire')]).toEqual([3, 6, 3]);
    expect(S.lireRuche(e, id)!.etat).toBe('faite');
    verifierComptes(e);
  });
  it('un apiculteur les fait toutes, seul, et en tire tout', () => {
    const l = rucher();
    let e = auJour(engager(l.e, 'apiculteur', { x: l.c.x + 2.5, y: l.c.y + 7 }), FIN_ETE);
    e = jusqua(e, (x) => (x.simulation!.bilan.recolte.cire ?? 0) >= 5, 24 * 4);
    e = S.avancer(e, 72);
    expect([e.simulation!.bilan.recolte.cire, e.simulation!.bilan.recolte.miel]).toEqual([5, 10]);
    expect(cireParAn(ouvrir(e))).toBe(5);
  });
  it('sans fleurs à trente mètres, rien ; et le jeu le dit au printemps', () => {
    const { e } = rucher(false);
    const autour = e.exterieurs.some((x) => FLEURS.has(x.type));
    expect(autour).toBe(false);
    expect(S.lireRuche(auJour(e, FIN_ETE), objetDe(e, 'ruche_paille'))!.etat).toBe('nue');
    expect(phrases(auJour(e, 5)).join()).toMatch(/2 ruches n’ont pas de fleurs/);
  });
  it('un pays sans ruche ne retient rien', () => {
    expect(el(S.avancer(ferme().e, 30))).not.toHaveProperty('ruches');
    for (const id of Object.keys(RUCHES)) expect(Object.hasOwn(MOBILIER, id)).toBe(true);
  });
});

describe('ce qui quitte l’étal', () => {
  const recolte = (e: EtatJeu, c: Contenu): EtatJeu => avecSim(e, { bilan: { ...e.simulation!.bilan, recolte: { ...e.simulation!.bilan.recolte, ...c } } });
  const parties = (e: EtatJeu, niveau?: number): string[] => [...quittees(ouvrir(e), niveau)].sort();
  const TOUT = { laine: 6, lait: 3, suif: 3, plumes: 2 };
  it('les cinq, quand le pays les donne vraiment', () => {
    const { e } = rucher();
    const plein = regler(recolte(e, TOUT), { troupes: [troupe('oie', 32), troupe('mouton', 6), troupe('cochon', 2), troupe('vache', 1)] });
    expect(parties(plein)).toEqual(['laine', 'lait', 'plumes', 'suif']);
    const ruches = avecSim(plein, { elevage: { ...el(plein), ruches: el(plein).ruches!.map((r) => ({ ...r, annee: 1 })) } });
    // 3,7 pains par an sans apiculteur : assez jusqu'au niveau 7 (3 pains à l'étal), pas au-delà (8, puis 14).
    expect(cireParAn(ouvrir(ruches))).toBeCloseTo(3.7, 6);
    expect(parties(ruches, 7)).toContain('cire');
    expect(parties(ruches, 8)).not.toContain('cire');
  });
  it('des bêtes sans récolte, ou une récolte sans plus de bêtes : le marchand en apporte toujours', () => {
    const { e } = ferme();
    expect(parties(regler(e, { troupes: [troupe('mouton', 6), troupe('vache', 2)] }))).toEqual([]);
    expect(parties(recolte(e, TOUT))).toEqual([]);
    expect(parties(regler(recolte(e, TOUT), { troupes: [troupe('chevre', 1)] }))).toEqual(['lait']);
    // Vingt poules à la marmite donnent un sac de plumes, pas de quoi faire un lit.
    expect(parties(regler(recolte(e, TOUT), { troupes: [troupe('poule', 8)] }))).toEqual([]);
  });
  it('vendues ou perdues, la matière revient à l’étal avant un an', () => {
    const passages = Array.from({ length: 48 }, (_, j) => j).filter((j) => S.prochainPassage(j).dans === 0);
    const { e } = ferme();
    const avec = regler(recolte(e, TOUT), { troupes: [troupe('mouton', 6), troupe('cochon', 2), troupe('vache', 1), troupe('oie', 32)] });
    const vus = (x: EtatJeu): Set<string> => new Set(passages.flatMap((j) => Object.keys(attendues(j, 20, new Set(), quittees(ouvrir(x), 20)))));
    for (const r of ['laine', 'lait', 'suif', 'plumes']) { expect(vus(avec).has(r), r).toBe(false); expect(vus(regler(avec, { troupes: [] })).has(r), r).toBe(true); }
  });
});

describe('le lit en bois : 16 planches, 3 clous, 4 tissus, 6 laines, 1 teinture', () => {
  const besoin = RECETTES_MEUBLES.lit_bois!.materiaux.laine!;
  it('sans mouton : une seule venue du marchand en apporte assez', () => {
    const { e } = ferme();
    const q = COFFRE_ATTENDU.find(([r]) => r === 'laine')![1][0]!;
    expect([besoin, q]).toEqual([6, [7, 6]]);
    const passages = Array.from({ length: 48 }, (_, j) => j).filter((j) => S.prochainPassage(j).dans === 0);
    // Un chantier l'attend : elle passe devant, et vient au premier passage.
    expect(attendues(passages[0]!, 10, new Set(['laine']), quittees(ouvrir(e), 10)).laine).toBe(6);
  });
  /** Tout le reste sous la main ; la laine, elle, vient de `source`. Le lit doit être bâti. */
  function bati(e: EtatJeu, l: Lieu, max: number): EtatJeu {
    e = ok(M.poserMeuble(e, { type: 'lit_bois', point: { x: l.c.x + 1.9, y: l.c.y + 9 }, angle: 0 })).etat;
    const id = e.meubles.at(-1)!.id;
    e = engager(metier(e, 'menuisier'), 'menuisier', { x: l.c.x + 2.5, y: l.c.y + 7 });
    return jusqua(e, (x) => S.estFait(x, id), max);
  }
  it('sans mouton, en vrai : la laine de l’étal suffit, le lit se finit', () => {
    const l = lieu();
    const e = bati(donnerTout(l, l.e, { planches: 16, clous: 3, tissu: 4, laine: 6, teinture: 1 }), l, 24 * 14);
    expect([e.simulation!.bilan.utilise.laine, a(e, 'laine')]).toEqual([6, 0]);
  });
  it('avec trois moutons, en vrai : une tonte, six toisons, et la fileuse n’y touche pas ; le lit se finit', () => {
    const l = lieu();
    let e = regler(l.e, { troupes: [troupe('mouton', 3)], pature: 100 });
    e = auJour(engager(engager(e, 'eleveur', { x: l.f.milieu.x, y: l.f.milieu.y + 3 }), 'fileuse', { x: l.c.x + 3.5, y: l.c.y + 7 }), 8);
    e = jusqua(donnerTout(l, e, { planches: 16, clous: 3, tissu: 4, teinture: 1 }), (x) => (x.simulation!.bilan.recolte.laine ?? 0) >= 6, 24 * 5);
    // Six toisons par an : ce que le marchand apporte à la fois jusqu'au niveau 14, la moitié de ce qu'il apporte ensuite.
    expect([[...quittees(ouvrir(e), 10)], [...quittees(ouvrir(e), 15)]]).toEqual([['laine'], []]);
    e = bati(e, l, 24 * 14);
    expect([e.simulation!.bilan.recolte.laine, e.simulation!.bilan.utilise.laine, e.simulation!.bilan.fabrique.fil]).toEqual([6, 6, undefined]);
  });
});

describe('la sauvegarde', () => {
  it('format 6 : tout se relit ; une partie d’avant, sans ces champs, s’ouvre avec leurs valeurs par défaut', () => {
    const l = rucher();
    let e = ok(S.reglerAtelier(l.e, objetDe(l.e, 'rouet'), false)).etat;
    e = ok(S.lancerFournee(e, { objetId: objetDe(e, 'cuve_tanneur'), recette: 'cuir' })).etat;
    const texte = M.serialiser(e);
    const relue = (t: string): EtatJeu => ok(M.deserialiser(t) as { ok: true; etat: EtatJeu }).etat;
    expect(relue(texte).simulation!.fours).toEqual(e.simulation!.fours);
    expect(el(relue(texte)).ruches).toEqual(el(e).ruches);
    const b = JSON.parse(texte) as { version: number; simulation: { fours: Record<string, unknown>; elevage: Record<string, unknown> } };
    expect(b.version).toBe(6);
    delete b.simulation.fours['arretes'];
    delete b.simulation.elevage['ruches'];
    const vieille = relue(JSON.stringify(b));
    expect([vieille.simulation!.fours!.arretes, el(vieille).ruches]).toEqual([undefined, undefined]);
    expect(el(S.avancer(vieille, 1)).ruches).toHaveLength(2);
    b.simulation.fours['arretes'] = 7;
    b.simulation.elevage['ruches'] = [{ id: 'x' }, 3, { id: 'x' }];
    expect(el(relue(JSON.stringify(b))).ruches).toEqual([{ id: 'x', depuis: 0 }]);
  });
  it('les clés des recettes ne changent plus', () => {
    expect(IDS_RECETTES_FOUR.slice(16, 21)).toEqual([...NEUVES]);
    expect(RESSOURCES.fil.attend).toBeUndefined();
  });
});
