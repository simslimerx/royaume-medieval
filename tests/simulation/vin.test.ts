import { describe, expect, it, vi } from 'vitest';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import type { IdMetier } from '../../src/donnees/metiers';
import type { IdRessource } from '../../src/donnees/ressources';
import { TRANSFORMATIONS } from '../../src/donnees/recettes';
import { coutRessource } from '../../src/economie';
import { auRang, regler, unVillage } from '../../src/jeu/banc/village';
import { ficheDe } from '../../src/jeu/interface/fiches';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { compter } from '../../src/simulation/commerce';
import type { Personne } from '../../src/simulation/contrat';
import { VIGNE } from '../../src/simulation/donnees/vigne';
import { RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { VIN, VIN_FAMILLES } from '../../src/simulation/donnees/vin';
import { type Alentours, causesBonheur, versOuVa } from '../../src/simulation/familles-compte';
import { type Monde, fermer, ouvrir } from '../../src/simulation/monde';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { avoirDe } from '../../src/simulation/avoir';
import { tousLesTravaux } from '../../src/simulation/travaux';
import { rangAuRepos, rangDuVigneron } from '../../src/simulation/treilles';
import { ardeurAuVin, eauBue, joursEntreVerres, ouvrirVin, qualiteDe, seMetAuVin, tenirVin, vendreVin, vinATable, vinDeFete, vinFauteDEau } from '../../src/simulation/vin';
import { brancher, ok, pret } from './joueur';
import { type Ferme, auJour, avecSim, donner, engager, ferme, nourrir, remplir } from './ferme';
import { verifierComptes } from './verifier';

/** Le vin (chapitre 6) : les rangs de vigne sur plusieurs années, le pressoir, le tonneau, la table, la soif, la fête, le marchand et les familles. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 240_000 });

const a = (e: EtatJeu, r: IdRessource): number => S.quantiteDe(e, r);
const fait = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.fabrique[r] ?? 0;
const recolte = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.recolte[r] ?? 0;
const metier = (e: EtatJeu, m: IdMetier): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, [m]: 1 } })) });
const moi = (m: Pick<Monde, 'sim'>): Personne => m.sim.personnes.find((p) => p.id === S.ID_JOUEUR)!;
/** La ferme, avec ce qu'on y pose de plus, tout bâti ; du pain et du bois. */
function lieu(types: readonly string[] = []): { f: Ferme; e: EtatJeu; c: { x: number; y: number } } {
  const f = ferme({ graine: 1 });
  let { e } = f;
  types.forEach((type, i) => { e = ok(M.poserExterieur(e, { type, point: { x: f.o.x + 3 + 5 * i, y: f.o.y + f.h + 4 } })).etat; });
  return { f, e: nourrir(f, pret(e)), c: { x: f.o.x + f.l + 7, y: f.o.y + 9 } };
}
/** Un tonneau dans le logis, avec tant de vin, et le pays mis au vin. */
function cave(q: number, sansVin = false): { e: EtatJeu; m: Monde } {
  const { f, e: e0, c } = lieu();
  let e = pret(ok(M.poserMeuble(e0, { type: 'tonneau', point: { x: f.o.x + f.l + 7.8, y: f.o.y + 4.9 }, angle: 0 })).etat);
  void c;
  e = q ? remplir(e, 'tonneau', 'vin', q) : e;
  const m = ouvrir(e);
  if (!sansVin) { ouvrirVin(m); tenirVin(m); }
  e = fermer(m);
  return { e, m: ouvrir(e) };
}
describe('les tables', () => {
  it('seize paniers font huit tonnelets ; la recette qui fixe le prix dit la même chose, et le vin vaut ce qu’il valait', () => {
    const r = RECETTES_FOUR.vin;
    const prix = TRANSFORMATIONS.vin;
    const k = r.produit.quantite / prix.produit;
    expect(Object.fromEntries(Object.entries(prix.materiaux).map(([x, q]) => [x, q * k]))).toEqual(r.materiaux);
    expect(r.ouvrage + r.visites * r.visite + r.sortir).toBe(20);
    expect(coutRessource('vin')).toBe(12);
    expect(coutRessource('raisin')).toBe(4);
  });
  it('plus la maison est riche, plus on boit souvent', () => {
    for (let i = 1; i < VIN.tousLes.length; i++) expect(VIN.tousLes[i]!).toBeLessThanOrEqual(VIN.tousLes[i - 1]!);
    expect(VIN.ouvrier).toBeGreaterThan(VIN.tousLes[0]!);
  });
});

describe('le pressoir', () => {
  it.each([[true, 8], [false, 6]] as const)('un vigneron : %s ; seize paniers donnent %i tonnelets, et le pays se met au vin', (sait, attendu) => {
    const { e: e0, c } = lieu(['pressoir']);
    let e = donner(e0, 'raisin', 16, { x: c.x, y: c.y + 4 });
    if (sait) e = metier(e, 'vigneron');
    expect(e.simulation!.vin).toBeUndefined();
    const id = e.exterieurs.find((x) => x.type === 'pressoir')!.id;
    e = ok(S.lancerFournee(e, { objetId: id, recette: 'vin' })).etat;
    for (let h = 0; h < 24 * 14 && !(a(e, 'vin') > 0 && !e.simulation!.fours!.fournees.length); h++) { e = S.avancer(e, 1); verifierComptes(e); }
    expect(fait(e, 'vin')).toBeCloseTo(attendu, 6);
    expect(e.simulation!.bilan.utilise.raisin).toBeCloseTo(16, 6);
    expect(e.simulation!.vin).toBeDefined();
  });
});

describe('au tonneau', () => {
  it('un dixième de valeur de plus par an, le double au plus ; par terre, rien', () => {
    expect([0, 1, 5, 10, 30].map(qualiteDe)).toEqual([1, 1.1, 1.5, 2, 2]);
    const { m } = cave(10);
    m.sim.personnes = [];
    for (let h = 0; h < 24 * JOURS_ANNEE; h++) tenirVin(m);
    expect(S.lireVin(fermer(m))!.qualite).toBeCloseTo(1.1, 3);
    expect(S.direLeVin(fermer(m), fermer(m).meubles.find((x) => x.type === 'tonneau')!.id)).toBe('Le vin s’y bonifie : déjà 10 % de valeur en plus.');
    const sol = ouvrir(donner(lieu().e, 'vin', 10, { x: 5, y: 5 }));
    ouvrirVin(sol);
    for (let h = 0; h < 24 * JOURS_ANNEE; h++) tenirVin(sol);
    expect(S.lireVin(fermer(sol))!.qualite).toBe(1);
  });
  it('le vrai temps qui passe n’en perd pas une goutte au tonneau, et ne perd aucun compte', () => {
    const { e } = cave(10);
    const f = S.avancer(avecSim(e, { personnes: [] }), 24 * 60);
    expect(a(f, 'vin')).toBeCloseTo(10, 6);
    expect(S.lireVin(f)!.qualite).toBeGreaterThan(1.1);
  });
  it('on boit le plus jeune, on vend un peu de chaque ; le marchand paie l’âge', () => {
    const { m } = cave(10);
    m.sim.vin = { ...m.sim.vin!, millesimes: [{ an: 0, quantite: 6, age: 10 }, { an: 9, quantite: 4, age: 0 }] };
    vendreVin(m, 5);
    expect(m.sim.vin!.millesimes.map((x) => x.quantite)).toEqual([3, 2]);
    expect(compter({ vin: 2 }, {}, {}, { achat: 1, vente: 1, vin: 2 }).recu).toBe(2 * compter({ vin: 2 }, {}).recu);
    const n = cave(10).m;
    n.sim.vin = { ...n.sim.vin!, millesimes: [{ an: 0, quantite: 6, age: 10 }, { an: 9, quantite: 4, age: 0 }] };
    n.sim.stocks = n.sim.stocks.map((s) => (s.contenu.vin ? { ...s, contenu: { vin: 7 } } : s));
    tenirVin(n);
    expect(n.sim.vin!.millesimes[0]!.quantite).toBeCloseTo(6, 6);
    expect(n.sim.vin!.millesimes[1]!.quantite).toBeCloseTo(1, 6);
  });
  it('il se relit ; une sauvegarde abîmée ne casse rien ; une vieille partie n’en a pas', () => {
    const { e } = cave(10);
    expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))!.vin).toEqual(e.simulation!.vin);
    const lu = (vin: unknown) => lireSimulation({ ...(JSON.parse(JSON.stringify(e.simulation)) as object), vin })!.vin;
    expect(lu(undefined)).toBeUndefined();
    expect(lu('vin')).toBeUndefined();
    expect(lu({ depuis: 'x', millesimes: [{ an: 1 }, null], verres: { a: 3 } })).toEqual({ depuis: 0, millesimes: [], verres: {} });
  });
});

describe('l’avoir', () => {
  it('le vin y compte à son prix ordinaire : le laisser vieillir ne fait pas monter de niveau, le vendre si', () => {
    const { e } = cave(40);
    const vieux = avecSim(e, { vin: { ...e.simulation!.vin!, millesimes: [{ an: 0, quantite: 40, age: 10 }] } });
    expect(avoirDe(vieux).total).toBe(avoirDe(e).total);
  });
});

/** Un rang de vigne de tant de mètres, déjà debout. */
function rang(long = 10): { e: EtatJeu; id: string; f: Ferme } {
  const { f, e: e0 } = lieu();
  const e = pret(ok(M.creerTraceObjet(e0, { type: 'rang_vigne', points: [{ x: f.o.x + 3, y: f.o.y + 6 }, { x: f.o.x + 3 + long, y: f.o.y + 6 }] })).etat);
  return { e, id: e.traces.at(-1)!.id, f };
}
/** Ce que donne ce rang, bien taillé, sur sa terre. */
const plein = (e: EtatJeu, id: string): number => S.lireRang(auJour(e, 1), id)!.paniers;
const soigner = (e: EtatJeu, id: string): S.ResultatTache => S.ordonner(e, S.ID_JOUEUR, { genre: 'cueillir', exterieurId: id });

describe('la vigne, en rangs', () => {
  it('un mètre donne un panier sur une terre ordinaire, davantage sur un coteau', () => {
    const { e, id } = rang(16);
    expect(plein(e, id) / 16).toBeGreaterThanOrEqual(VIGNE.sinon - 1e-6);
    expect(plein(e, id) / 16).toBeLessThanOrEqual(1.2 + 1e-6);
    expect(VIGNE.sols.coteau!).toBeGreaterThan(VIGNE.sols.plaine!);
    expect(S.TOUTES_CULTURES).not.toHaveProperty('vigne');
  });
  it('déjà là dans une ancienne partie, ils donnent dès l’automne ; ni besoin de vin, ni vin chez le marchand, et rien ne s’écrit avant qu’on y mette la main', () => {
    const { e, id } = rang();
    expect(S.lireRang(e, id)).toMatchObject({ travail: 'tailler_vigne', vendange: false });
    expect(e.simulation!.treilles).toBeUndefined();
    expect(e.simulation!.vin).toBeUndefined();
    expect(seMetAuVin(ouvrir(e))).toBe(false);
    expect(S.lireRang(auJour(e, 30), id)).toMatchObject({ travail: 'vendanger' });
    expect(S.lireRang(auJour(e, 30), id)!.paniers).toBeCloseTo(plein(e, id) * VIGNE.sansTaille, 6);
    expect(S.lireRang(auJour(e, 20), id)).toMatchObject({ travail: null });
    expect(S.lireRang(e, 'inconnu')).toBeNull();
  });
  it('sur ordre : taillés puis vendangés, tout leur raisin, une fois l’an, plusieurs années de suite ; les comptes sont bons', () => {
    const { e: e0, id } = rang();
    let e = e0;
    const tout = plein(e, id);
    for (const an of [0, 1]) {
      const avant = recolte(e, 'raisin');
      for (const jour of [1, 27]) {
        e = nourrir(rang().f, auJour(e, an * JOURS_ANNEE + jour));
        e = S.avancer(ok(soigner(e, id)).etat, 30);
        verifierComptes(e);
      }
      expect(recolte(e, 'raisin') - avant).toBeCloseTo(tout, 6);
      expect(e.simulation!.treilles).toEqual([{ id, an, taille: 1, vendange: 1 }]);
      expect(soigner(e, id).ok).toBe(false);
      expect(S.lireRang(e, id)).toMatchObject({ travail: null, paniers: 0, vendange: true });
      expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))!.treilles).toEqual(e.simulation!.treilles);
    }
  });
  it('à moitié taillé, entre les deux ; à moitié vendangé, l’hiver ne prend que le reste, et l’année d’après repart de rien', () => {
    const { e, id } = rang();
    const a = (treille: object, jour: number): S.VueRang => S.lireRang(auJour(avecSim(e, { treilles: [{ id, ...treille }] }), jour), id)!;
    expect(a({ an: 0, taille: 0.5 }, 30).paniers).toBeCloseTo(plein(e, id) * 0.8, 6);
    expect(a({ an: 0, taille: 1, vendange: 0.25 }, 30)).toMatchObject({ travail: 'vendanger', avancement: 0.25 });
    expect(a({ an: 0, taille: 1, vendange: 0.25 }, 30).paniers).toBeCloseTo(plein(e, id) * 0.75, 6);
    expect(a({ an: 0, taille: 1, vendange: 1 }, 40)).toMatchObject({ travail: 'tailler_vigne', avancement: 0, vendange: false });
  });
  it('le vigneron les soigne de lui-même ; les autres, seulement faute de mieux ; ils ne sont dans aucune liste de travail', () => {
    const { e, id, f } = rang();
    const m = ouvrir(auJour(e, 30));
    expect(tousLesTravaux(m).some((t) => t.cle === `f:${id}`)).toBe(false);
    const la = { x: f.o.x + 5, y: f.o.y + 8 };
    expect(rangAuRepos(m, { ...moi(m), ...la, autonome: false })).toBeNull();
    expect(rangDuVigneron(m, { ...moi(m), ...la, autonome: true })).toBeNull();
    expect(rangAuRepos(m, { ...moi(m), ...la, autonome: true })?.cle).toBe(`f:${id}`);
    let x = engager(auJour(e, 27), 'vigneron', la);
    x = S.avancer(avecSim(x, { personnes: x.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, autonome: false } : p)) }), 30);
    verifierComptes(x);
    expect(recolte(x, 'raisin')).toBeGreaterThan(5);
    expect(x.simulation!.personnes.reduce((n, p) => n + p.ordres.length, 0)).toBe(0);
  });
  /** Un jardinier et de quoi planter ; `e` : la partie où les ouvrages se bâtissent. */
  const chantier = (long: number): { e: EtatJeu; id: string; o: { x: number; y: number } } => {
    const { f, e: e0, c } = lieu();
    const o = { x: f.o.x + 3, y: f.o.y + 6 };
    let e = donner(donner(donner(engager(ok(S.activerOuvrages(e0)).etat, 'jardinier', c), 'graines_plants', 60, c), 'bois', 40, c), 'outils', 3, c);
    e = ok(M.creerTraceObjet(e, { type: 'rang_vigne', points: [o, { x: o.x + long, y: o.y }] })).etat;
    return { e, id: e.traces.at(-1)!.id, o };
  };
  const planter = (e0: EtatJeu): EtatJeu => { let e = S.avancer(e0, 1); expect(e.simulation!.chantiers).toHaveLength(1); for (let j = 0; j < 20 && e.simulation!.chantiers.length; j++) e = S.avancer(e, 24); expect(e.simulation!.chantiers).toEqual([]); return e; };
  /** Un an passe, sans personne : seul l'âge des ceps change. */
  const unAn = (e: EtatJeu): EtatJeu => ({ ...S.avancer(avecSim(e, { personnes: [] }), 24 * JOURS_ANNEE), simulation: { ...S.avancer(avecSim(e, { personnes: [] }), 24 * JOURS_ANNEE).simulation!, personnes: e.simulation!.personnes } });
  /** À la vendange de cette année-là, si personne ne l'a taillé. */
  const longueurQuiDonne = (e: EtatJeu, id: string, an = 1): number => S.lireRang(auJour(avecSim(e, { treilles: [] }), an * JOURS_ANNEE + 30), id)!.paniers;
  it('planté pour de bon par les gens, il est tout neuf et attend un hiver ; le marchand sait qu’on se met au vin', () => {
    const { e: e0, id } = chantier(4);
    expect(S.lireRang(e0, id)).toBeNull();
    const e = planter(e0);
    verifierComptes(e);
    expect(S.lireRang(e, id)).toMatchObject({ travail: null, paniers: 0 });
    expect(S.lireRang(e, id)!.dit).toMatch(/Tout jeune/);
    expect(seMetAuVin(ouvrir(e))).toBe(true);
    expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))!.ouvrages!.bouts.map((b) => b.plante)).toEqual(e.simulation!.ouvrages!.bouts.map((b) => b.plante));
    expect(S.lireRang(unAn(e), id)!.paniers).toBeGreaterThan(4 * VIGNE.sinon * VIGNE.sansTaille - 1e-6);
  });
  it('allongé, le vieux bout continue de donner et seuls les mètres ajoutés sont jeunes ; raccourci, il garde son âge', () => {
    const { e: e0, id, o } = chantier(4);
    const vieux = unAn(planter(e0));
    const quatre = longueurQuiDonne(vieux, id);
    expect(quatre).toBeGreaterThan(0);
    // Le geste du jeu : un trait de plus, tiré du bout du rang.
    const r = M.avancerChaine(vieux, { outil: { genre: 'trace', type: 'rang_vigne' }, points: [{ x: o.x + 4, y: o.y }] } as never, { x: o.x + 10, y: o.y });
    let long = ok(r as { ok: true; etat: EtatJeu }).etat;
    expect(long.traces.filter((t) => t.type === 'rang_vigne')).toHaveLength(1);
    // Pas encore planté, puis planté : les quatre mètres donnent toujours, et eux seuls.
    expect(longueurQuiDonne(long, id)).toBeCloseTo(quatre, 6);
    long = planter(S.avancer(nourrir(rang().f, long), 1));
    expect(longueurQuiDonne(long, id)).toBeCloseTo(quatre, 6);
    expect(S.lireRang(auJour(long, JOURS_ANNEE + 30), id)!.dit).toMatch(/Les mètres ajoutés donneront après l’hiver/);
    expect(longueurQuiDonne(long, id, 2)).toBeCloseTo(quatre * 2.5, 1);
    const court = { ...long, traces: long.traces.map((t) => (t.id === id ? { ...t, trace: [o, { x: o.x + 3, y: o.y }] } : t)) };
    expect(longueurQuiDonne(court, id)).toBeCloseTo(quatre * 0.75, 6);
  });
  it('ne se déplace pas : on le refuse, avec la raison ; arraché puis replanté ailleurs, il recommence', () => {
    const { e: e0, id, o } = chantier(4);
    const vieux = unAn(planter(e0));
    const r = M.deplacerTrace(vieux, id, { x: 0, y: 3 });
    expect(r).toMatchObject({ ok: false, raison: 'Une vigne ne se déplace pas : arrache-la et replante-la.' });
    let e = ok(M.supprimerTrace(vieux, id)).etat;
    e = ok(M.creerTraceObjet(e, { type: 'rang_vigne', points: [{ x: o.x, y: o.y + 3 }, { x: o.x + 4, y: o.y + 3 }] })).etat;
    e = planter(S.avancer(nourrir(rang().f, e), 1));
    expect(S.lireRang(e, e.traces.at(-1)!.id)).toMatchObject({ paniers: 0, travail: null });
  });
  it('un jeune rang arraché et retracé au même endroit ne vieillit pas d’un coup', () => {
    const { e: e0, id, o } = chantier(4);
    let e = ok(M.supprimerTrace(planter(e0), id)).etat;
    e = S.avancer(ok(M.creerTraceObjet(e, { type: 'rang_vigne', points: [o, { x: o.x + 4, y: o.y }] })).etat, 2);
    expect(S.lireRang(e, e.traces.at(-1)!.id)).toMatchObject({ paniers: 0 });
  });
  it('un très long rang se trace d’un trait', () => {
    const { f, e } = lieu();
    expect(M.creerTraceObjet(e, { type: 'rang_vigne', points: [{ x: f.o.x - 4, y: f.o.y + 14 }, { x: f.o.x + 34, y: f.o.y + 14 }] }).ok).toBe(true);
  });
  it('sa fiche le dit, et propose de tailler ou de vendanger', () => {
    const { e, id } = rang();
    const t = e.traces.find((x) => x.id === id)!;
    const fiche = JSON.stringify(ficheDe(auJour(e, 30), { chose: { genre: 'trace', traceId: id } } as never, { ici: t.trace[0]! } as never));
    expect(fiche).toMatch(/Raisin mûr : environ \d+ paniers/);
    expect(fiche).toMatch(/Vendanger ce rang/);
  });
});

describe('à table', () => {
  const aCote = (m: Monde): Personne => { const s = m.sim.stocks.find((x) => x.contenu.vin)!; return { ...moi(m), x: s.x, y: s.y, moral: 0.6 }; };
  it('un verre à son jour, un vingtième de tonnelet, un peu d’entrain ; pas un second le même jour, ni avant quinze ans', () => {
    const { m } = cave(5);
    const p = aCote(m);
    const q = vinATable(m, p);
    expect(q.moral - p.moral).toBeCloseTo(VIN.entrain, 4);
    expect(m.sim.stocks.find((s) => s.contenu.vin)!.contenu.vin).toBeCloseTo(4.95, 6);
    expect(m.sim.bilan.mange.vin).toBeCloseTo(0.05, 6);
    expect(vinATable(m, q)).toBe(q);
    const enfant = { ...p, id: 'enfant', vie: { ...p.vie, ne: m.sim.pas - 1440 } } as Personne;
    expect(vinATable(m, enfant)).toBe(enfant);
  });
  it('sans vin dans le pays, personne n’en boit ni n’en réclame : rien ne s’écrit', () => {
    const { m, e } = cave(5, true);
    const p = aCote(m);
    expect(vinATable(m, p)).toBe(p);
    const f = S.avancer(e, 48);
    expect(f.simulation!.vin).toBeUndefined();
    expect(S.lireVin(f)).toBeNull();
    expect(vinDeFete(m, 3)).toBe(1);
  });
  it('en manquer : seulement les maisons aisées, seulement qui y a goûté, jamais sous la moitié ; puis on l’oublie', () => {
    const cas = (rang: number, bu: boolean, jours: number): { moral: number; alerte: boolean } => {
      const { e } = cave(0);
      let x = avecSim(auRang(avecSim(e, { richesse: e.simulation!.richesse ?? { rang: 1, niveau: 1 } as never }), rang), { personnes: e.simulation!.personnes.filter((p) => p.id === S.ID_JOUEUR).map((p) => ({ ...p, moral: 0.6 })), vin: { depuis: 0, millesimes: [], verres: bu ? { [S.ID_JOUEUR]: { pas: 0 } } : {} } });
      x = auJour(x, 8, 20);
      const m = ouvrir(x);
      for (let j = 0; j < jours; j++) { tenirVin(m); m.sim.pas += 1440; }
      return { moral: moi(m).moral, alerte: S.alertes(fermer(m)).some((y) => y.id === 'vin_manque') };
    };
    // Autant l'avoir que le rang : au plus haut rang mais pauvre, on est au quatrième cran ; un rang plus bas, on n'y est plus.
    expect(cas(6, true, 1).moral).toBeCloseTo(0.58, 6);
    expect(cas(6, true, 1).alerte).toBe(true);
    expect(cas(5, true, 5).moral).toBe(0.6);
    expect(cas(6, false, 5).moral).toBe(0.6);
    expect(cas(6, true, 30).moral).toBeCloseTo(VIN.manque.plancher, 6);
    expect(cas(6, true, 60).alerte).toBe(false);
  });
  it('un ouvrier en boit comme un rang plus bas', () => {
    const m = (rang: number) => ({ sim: { richesse: { rang } } }) as unknown as Monde;
    const p = (statut: string) => ({ statut }) as Personne;
    expect([joursEntreVerres(m(4), p('joueur')), joursEntreVerres(m(4), p('solde')), joursEntreVerres(m(1), p('solde'))]).toEqual([VIN.tousLes[3], VIN.tousLes[2], VIN.ouvrier]);
  });
});

describe('faute d’eau', () => {
  it('un verre n’ôte que la moitié de la soif ; trois sans eau alourdissent la tête, une gorgée d’eau l’éclaircit ; la santé n’y perd rien', () => {
    const { e } = cave(5);
    const m = ouvrir(ok(S.activerSoif(e)).etat);
    let p: Personne = { ...moi(m), besoins: { ...moi(m).besoins, soif: 0.9 } };
    const { sante } = p;
    p = vinFauteDEau(m, p);
    expect(p.besoins.soif).toBeCloseTo(0.4, 6);
    vinFauteDEau(m, p);
    expect(ardeurAuVin(m.sim, p.id)).toBe(1);
    p = vinFauteDEau(m, p);
    expect(ardeurAuVin(m.sim, p.id)).toBeCloseTo(0.9, 6);
    expect(p.sante).toBe(sante);
    eauBue(m, p.id);
    expect(ardeurAuVin(m.sim, p.id)).toBe(1);
  });
  it('un verre à table ne compte jamais pour la tête lourde : elle ne vient qu’à qui n’a pas d’eau', () => {
    const { m } = cave(5);
    const s = m.sim.stocks.find((x) => x.contenu.vin)!;
    const p = { ...moi(m), x: s.x, y: s.y };
    for (let i = 0; i < 6; i++) { m.sim.pas += 8 * 1440; vinATable(m, p); }
    expect(m.sim.bilan.mange.vin).toBeCloseTo(0.3, 6);
    expect(ardeurAuVin(m.sim, S.ID_JOUEUR)).toBe(1);
  });
  it('une partie entière, du vin plein la cave et de l’eau à côté : personne n’a jamais la tête lourde', () => {
    let e = ok(S.activerSoif(cave(20).e)).etat;
    e = avecSim(e, { soif: { ...e.simulation!.soif!, depuis: -1e6 } as never });
    for (let i = 0; i < 24; i++) { e = S.avancer(e, 12); for (const p of e.simulation!.personnes) expect(ardeurAuVin(e.simulation!, p.id)).toBe(1); }
  });
});

describe('à la fête', () => {
  it('assez de vin pour tous : moitié plus d’entrain, et il est bu ; pas assez : on n’en sert pas', () => {
    const { m } = cave(5);
    expect(vinDeFete(m, 10)).toBe(VIN.fete.entrain);
    expect(m.sim.stocks.reduce((s, x) => s + (x.contenu.vin ?? 0), 0)).toBeCloseTo(4, 6);
    expect(vinDeFete(m, 41)).toBe(1);
    expect(m.sim.stocks.reduce((s, x) => s + (x.contenu.vin ?? 0), 0)).toBeCloseTo(4, 6);
  });
});

describe('les familles', () => {
  const autour = (e: EtatJeu): Alentours => ({ communs: [], voisins: [], estime: 50, poids: 1, pas: e.simulation!.pas, jour: 1 });
  const chez = (vin: boolean, compte: object = {}) => {
    let e = regler(unVillage(1), compte);
    if (vin) { const m = ouvrir(e); ouvrirVin(m); e = fermer(m); }
    const f = e.simulation!.familles!.familles.find((x) => x.compte)!;
    return causesBonheur(f as Parameters<typeof causesBonheur>[0], autour(e), e);
  };
  it('contentes du vin de leur table ; dans un pays sans vin, elles n’en disent rien', () => {
    const pas = unVillage(1).simulation!.pas;
    const dit = (l: ReturnType<typeof causesBonheur>) => l.filter((x) => /vin/i.test(x.quoi)).map((x) => x.points);
    expect(dit(chez(true, { vin: pas }))).toEqual([VIN_FAMILLES.bonheur]);
    expect(dit(chez(false, { vin: pas }))).toEqual([]);
    expect(dit(chez(true))).toEqual([]);
    expect(versOuVa(chez(true, { vin: pas - 30 * 1440 }))).toBeGreaterThanOrEqual(Math.min(versOuVa(chez(false)), VIN_FAMILLES.plancher));
  });
});
