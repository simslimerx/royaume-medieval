import { describe, expect, it, vi } from 'vitest';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import type { IdMetier } from '../../src/donnees/metiers';
import type { IdRessource } from '../../src/donnees/ressources';
import { TRANSFORMATIONS } from '../../src/donnees/recettes';
import { coutRessource } from '../../src/economie';
import { auRang, regler, unVillage } from '../../src/jeu/banc/village';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { lireAtelier } from '../../src/jeu/interface/atelier';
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
import { ouvrer, tousLesTravaux, travailDe } from '../../src/simulation/travaux';
import { rangAuRepos, rangDuVigneron } from '../../src/simulation/treilles';
import { monterLaSoif } from '../../src/simulation/soif';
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
  it('la vigne : environ quatre pièces par heure, nettement mieux que toute autre culture, pas trois fois ; et presser rapporte encore', () => {
    const parHeure = VIGNE.paniers * coutRessource('raisin') / (VIGNE.heures.tailler_vigne + VIGNE.heures.vendanger);
    expect(parHeure).toBeCloseTo(4, 1);
    const cultures = Object.values(S.TOUTES_CULTURES).map((f) => Object.entries(f.recolte).filter(([r]) => r !== 'graines_plants').reduce((s, [r, q]) => s + q! * coutRessource(r as IdRessource), 0) / (f.heures.becher + f.heures.semer + f.heures.desherber + f.heures.recolter));
    const mieux = Math.max(...cultures);
    expect(parHeure / mieux).toBeGreaterThan(1.3);
    expect(parHeure / mieux).toBeLessThan(2);
    // Ne pas tailler n'est jamais plus malin.
    expect((VIGNE.sansTaille * VIGNE.paniers * coutRessource('raisin')) / VIGNE.heures.vendanger).toBeLessThanOrEqual(parHeure + 1e-9);
    const r = RECETTES_FOUR.vin;
    expect(r.produit.quantite * coutRessource('vin')).toBeGreaterThan(r.materiaux.raisin * coutRessource('raisin'));
  });
  it('plus la maison est riche, plus on boit souvent', () => {
    for (let i = 1; i < VIN.tousLes.length; i++) expect(VIN.tousLes[i]!).toBeLessThanOrEqual(VIN.tousLes[i - 1]!);
    expect(VIN.ouvrier).toBeGreaterThan(VIN.tousLes[0]!);
  });
});

describe('le pressoir', () => {
  const avecTonneau = (e: EtatJeu): EtatJeu => { const lit = e.meubles.find((x) => x.type === 'foyer')!; const p = M.poseMonde(e, lit); return pret(ok(M.poserMeuble(e, { type: 'tonneau', point: { x: p.x - 1.7, y: p.y + 3 }, angle: 0 })).etat); };
  it('pas de pressage sans tonneau : il attend, le dit, et rien ne se perd ; un tonneau posé, il presse', () => {
    const { e: e0, c } = lieu(['pressoir']);
    let e = engager(donner(e0, 'raisin', 16, { x: c.x, y: c.y + 4 }), 'vigneron', c);
    const id = e.exterieurs.find((x) => x.type === 'pressoir')!.id;
    e = ok(S.lancerFournee(e, { objetId: id, recette: 'vin' })).etat;
    for (let j = 0; j < 20; j++) { e = S.avancer(e, 24); verifierComptes(e); }
    // Vingt jours : dehors, le raisin serait perdu depuis longtemps.
    const vu = S.lireFours(e)!.fours.find((x) => x.objetId === id)!.fournee!;
    expect(vu).toMatchObject({ etape: 'charger', raison: expect.stringMatching(/^Pose un tonneau pour presser/) });
    expect(vu.matieres).toMatchObject([{ ressource: 'raisin', dedans: 16 }]);
    expect(S.alertes(e).map((x) => x.phrase).join(' ')).toMatch(/Pose un tonneau pour presser/);
    expect(lireAtelier(e, id)!.ouvrage).toMatchObject({ mal: true, etat: expect.stringMatching(/^Pose un tonneau pour presser/) });
    expect(fait(e, 'vin')).toBe(0);
    // Un tonneau plein ne compte pas.
    expect(S.lireFours(remplir(avecTonneau(e), 'tonneau', 'sel', 12))!.fours.find((x) => x.objetId === id)!.fournee!.raison).toMatch(/^Pose un tonneau/);
    e = avecTonneau(e);
    for (let h = 0; h < 24 * 14 && !(fait(e, 'vin') && !e.simulation!.stocks.some((s) => s.genre === 'sol' && s.contenu.vin) && !e.simulation!.fours!.fournees.length); h++) e = S.avancer(e, 1);
    // Les huit tonnelets : au tonneau, dans les bras ou bus ; pas une goutte perdue.
    expect(fait(e, 'vin')).toBe(8);
    expect(e.simulation!.bilan.perdu.vin ?? 0).toBe(0);
    verifierComptes(e);
  });
  it('le tonneau parti pendant la cuvaison, le vin attend dans la cuve', () => {
    const { e: e0, c } = lieu(['pressoir']);
    let e = engager(donner(avecTonneau(e0), 'raisin', 16, { x: c.x, y: c.y + 4 }), 'vigneron', c);
    const id = e.exterieurs.find((x) => x.type === 'pressoir')!.id;
    e = ok(S.lancerFournee(e, { objetId: id, recette: 'vin' })).etat;
    for (let h = 0; h < 24 * 6 && e.simulation!.fours!.fournees[0]!.etape !== 'cuire'; h++) e = S.avancer(e, 1);
    e = ok(M.supprimerMeuble(e, e.meubles.find((x) => x.type === 'tonneau')!.id)).etat;
    e = S.avancer(e, 24 * 12);
    expect(S.lireFours(e)!.fours.find((x) => x.objetId === id)!.fournee).toMatchObject({ etape: 'prete', raison: expect.stringMatching(/^Pose un tonneau pour ranger ce vin/) });
    expect(e.simulation!.bilan.perdu.vin ?? 0).toBe(0);
    verifierComptes(e);
  });
  it.each([[true, 8], [false, 6]] as const)('un vigneron : %s ; seize paniers donnent %i tonnelets, et le pays se met au vin', (sait, attendu) => {
    const { e: e0, c } = lieu(['pressoir']);
    let e = donner(avecTonneau(e0), 'raisin', 16, { x: c.x, y: c.y + 4 });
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

describe('la chaîne entière, avec les réglages d’une partie neuve de joueur', () => {
  it('le rang de vigne et le pressoir s’ouvrent au même niveau, 17, et se voient trois niveaux plus tôt ; un vieux rang reste à qui l’a', () => {
    const au = (e: EtatJeu, niveau: number): EtatJeu => auRang(e, Math.ceil(niveau / 5), niveau);
    const { e } = lieu();
    for (const id of ['nature/rang_vigne', 'dehors/pressoir']) {
      expect(S.niveauObjet(id), id).toBe(17);
      expect(S.estOffert(au(e, 12), id), id).toEqual({ visible: false, permis: false });
      expect(S.estOffert(au(e, 17), id), id).toEqual({ visible: true, permis: true });
    }
    expect(S.estOffert(au(rang().e, 6), 'rang_vigne')).toEqual({ visible: true, permis: false });
  });
  it('planter, attendre un hiver, tailler, vendanger, presser, mettre en tonneau et boire, sans un ordre au vigneron', () => {
    const { f, e: e0, c } = lieu();
    const s0 = e0.simulation!;
    // Ce sont bien les réglages du joueur : bâtir au mètre y est éteint.
    expect([s0.ouvrages, !!s0.richesse, !!s0.soif, !!s0.fours, !!s0.cuisine, !!s0.metiersNouveaux, !!s0.outils]).toEqual([undefined, true, true, true, true, true, true]);
    let e = auJour(auRang(e0, 4, 17), 5);
    // Six pains par jour ne suffisent pas tout à fait à quatre personnes : le reste est là d'avance, sinon l'une d'elles meurt de faim avant la vendange.
    for (const [r, q] of [['graines_plants', 44], ['pain', 60], ['bois', 120], ['planches', 40], ['pierre', 20], ['fer', 6], ['outils', 6]] as const) e = donner(e, r, q, { x: c.x, y: c.y + 2 });
    for (const m of ['jardinier', 'charpentier', 'vigneron'] as const) e = engager(e, m, { x: c.x + 1, y: c.y });
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.contrat ? { ...p, contrat: { ...p.contrat, abrite: 1e9 } } : p)) });
    e = ok(M.creerTraceObjet(e, { type: 'rang_vigne', points: [{ x: f.o.x + 1, y: f.o.y + 6 }, { x: f.o.x + 18, y: f.o.y + 6 }] })).etat;
    const id = e.traces.at(-1)!.id;
    e = ok(M.poserExterieur(e, { type: 'pressoir', point: { x: f.o.x + 5, y: f.o.y + f.h + 4 } })).etat;
    e = ok(M.poserMeuble(e, { type: 'tonneau', point: { x: f.o.x + f.l + 7.8, y: f.o.y + 4.9 }, angle: 0 })).etat;
    // Rien n'est là avant que des gens ne l'aient bâti.
    expect(S.lireRang(S.avancer(e, 0.1), id)).toBeNull();
    let plante = 0;
    for (let j = 5; j < 2 * JOURS_ANNEE - 8 && !(e.simulation!.bilan.mange.vin ?? 0); j++) {
      e = S.avancer(donner(e, 'pain', 6, c), 24);
      if (j % 4 === 0) verifierComptes(e);
      if (!plante && S.lireRang(e, id) && !e.simulation!.chantiers.some((x) => x.id === id)) plante = j;
      if (j < JOURS_ANNEE) expect(recolte(e, 'raisin')).toBe(0);
    }
    expect(plante).toBeGreaterThan(5);
    expect(e.simulation!.bilan.utilise.graines_plants).toBeCloseTo(34, 1);
    // Dix-sept mètres, taillés par le vigneron : tout leur raisin, donc une cuvée au moins, et du vin à table.
    expect(recolte(e, 'raisin')).toBeGreaterThanOrEqual(16);
    expect(fait(e, 'vin')).toBe(8);
    expect(e.simulation!.bilan.mange.vin).toBeGreaterThan(0);
    expect(e.simulation!.personnes.find((p) => p.vocation === 'vigneron')!.ordres).toEqual([]);
    verifierComptes(e);
  });
});

describe('au tonneau', () => {
  it('un dixième de valeur de plus par an, le double au plus ; par terre, rien', () => {
    expect([0, 1, 5, 10, 30].map((x) => qualiteDe(x))).toEqual([1, 1.1, 1.5, 2, 2]);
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
    // Seulement le recensement des vieux ceps ; ni âge, ni taille, ni vendange.
    expect(e.simulation!.treilles).toEqual({ ceps: [expect.not.objectContaining({ an: expect.anything() })] });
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
      expect(e.simulation!.treilles).toMatchObject({ an, taille: [{}], vendange: [{}] });
      expect(soigner(e, id).ok).toBe(false);
      expect(S.lireRang(e, id)).toMatchObject({ travail: null, paniers: 0, vendange: true });
      expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))!.treilles).toEqual(e.simulation!.treilles);
    }
  });
  it('à moitié taillé, entre les deux ; à moitié vendangé, l’hiver ne prend que le reste, et l’année d’après repart de rien', () => {
    const { e, id } = rang();
    const [o] = e.traces.find((t) => t.id === id)!.trace as [{ x: number; y: number }];
    const part = (k = 0): S.EtatTreilles['taille'] => (k ? [{ a: o, b: { x: o.x + 10 * k, y: o.y } }] : []);
    const a = ({ an, taille, vendange }: { an: number; taille?: number; vendange?: number }, jour: number): S.VueRang => S.lireRang(auJour(avecSim(e, { treilles: { an, taille: part(taille), vendange: part(vendange) } }), jour), id)!;
    expect(a({ an: 0, taille: 0.5 }, 30).paniers).toBeCloseTo(plein(e, id) * 0.8, 6);
    expect(a({ an: 0, taille: 1, vendange: 0.25 }, 30)).toMatchObject({ travail: 'vendanger', avancement: expect.closeTo(0.25, 6) });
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
  /** Un jardinier et de quoi planter, dans une partie comme celle du joueur : clôtures et haies y sont gratuites, la vigne non. */
  const chantier = (long: number): { e: EtatJeu; id: string; o: { x: number; y: number } } => {
    const { f, e: e0, c } = lieu();
    const o = { x: f.o.x + 3, y: f.o.y + 6 };
    let e = donner(donner(donner(engager(e0, 'jardinier', c), 'graines_plants', 60, c), 'bois', 40, c), 'outils', 3, c);
    e = ok(M.creerTraceObjet(e, { type: 'rang_vigne', points: [o, { x: o.x + long, y: o.y }] })).etat;
    return { e, id: e.traces.at(-1)!.id, o };
  };
  const planter = (e0: EtatJeu): EtatJeu => { let e = S.avancer(e0, 1); expect(e.simulation!.chantiers).toHaveLength(1); for (let j = 0; j < 20 && e.simulation!.chantiers.length; j++) e = S.avancer(e, 24); expect(e.simulation!.chantiers).toEqual([]); return e; };
  /** Un an passe, sans personne : seul l'âge des ceps change. */
  const unAn = (e: EtatJeu): EtatJeu => ({ ...S.avancer(avecSim(e, { personnes: [] }), 24 * JOURS_ANNEE), simulation: { ...S.avancer(avecSim(e, { personnes: [] }), 24 * JOURS_ANNEE).simulation!, personnes: e.simulation!.personnes } });
  /** À la vendange de cette année-là, si personne ne l'a taillé. */
  const longueurQuiDonne = (e: EtatJeu, id: string, an = 1): number => S.lireRang(auJour(avecSim(e, { treilles: { ...(e.simulation!.treilles?.ceps && { ceps: e.simulation!.treilles.ceps }) } }), an * JOURS_ANNEE + 30), id)!.paniers;
  it('planté pour de bon par les gens, il est tout neuf et attend un hiver ; le marchand sait qu’on se met au vin', () => {
    const { e: e0, id } = chantier(4);
    expect(S.lireRang(e0, id)).toBeNull();
    // Sa fiche est alors celle de son chantier ; rouvrir la partie n'en fait pas un vieux rang.
    const pose = S.avancer(e0, 0.1);
    expect(JSON.stringify(ficheDe(pose, { chose: { genre: 'trace', traceId: id } } as never, { ici: { x: 1, y: 1 } } as never))).toMatch(/graines|plants/i);
    expect(S.lireRang(ok(S.recenserVignes(pose)).etat, id)).toBeNull();
    const e = planter(e0);
    verifierComptes(e);
    expect(S.lireRang(e, id)).toMatchObject({ travail: null, paniers: 0 });
    expect(S.lireRang(e, id)!.dit).toMatch(/Tout jeune/);
    // Pas de vin chez le marchand tant que rien n'est planté ; ensuite, oui.
    expect(seMetAuVin(ouvrir(e0))).toBe(false);
    expect(seMetAuVin(ouvrir(e))).toBe(true);
    // Au prix de la recette : deux plants et une bûche par mètre.
    expect(e.simulation!.bilan.utilise.graines_plants).toBeCloseTo(8, 6);
    expect(e.simulation!.bilan.utilise.bois! - (e0.simulation!.bilan.utilise.bois ?? 0)).toBeGreaterThanOrEqual(4 - 1e-6);
    expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))!.treilles).toEqual(e.simulation!.treilles);
    expect(S.lireRang(unAn(e), id)!.paniers).toBeGreaterThan(4 * VIGNE.sinon * VIGNE.sansTaille - 1e-6);
  });
  it('la fiche annonce le vrai jour du premier raisin, même planté en plein hiver', () => {
    for (const jour of [1, 25, 30, 40]) {
      const { e, id } = rang(4);
      const x = auJour(e, jour);
      const neuf = avecSim(x, { treilles: { ceps: x.simulation!.treilles!.ceps!.map((c) => ({ ...c, an: jour < 38 ? 0 : 1 })) } });
      const n = Number(/dans (\d+) jours/.exec(S.lireRang(neuf, id)!.dit)![1]);
      expect(S.lireRang(auJour(neuf, jour + n - 1), id)!.travail, `planté le jour ${jour}`).not.toBe('vendanger');
      expect(S.lireRang(auJour(neuf, jour + n), id)!.travail, `planté le jour ${jour}`).toBe('vendanger');
    }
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
    expect(S.lireRang(auJour(long, JOURS_ANNEE + 30), id)!.dit).toMatch(/Les mètres ajoutés donneront dans \d+ jours, à l’automne/);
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
  describe('jamais deux fois le même raisin : tout se compte par mètre de terrain', () => {
    const ligne = (e: EtatJeu, a: { x: number; y: number }, b: { x: number; y: number }): EtatJeu => ok(M.creerTraceObjet(e, { type: 'rang_vigne', points: [a, b] })).etat;
    /** Tout ce qu'on peut faire à la vigne aujourd'hui, rang par rang, jusqu'au bout. */
    const toutFaire = (e: EtatJeu): EtatJeu => {
      const m = ouvrir(e);
      for (const { id } of m.etat.traces) for (let i = 0; i < 500; i++) {
        const w = travailDe(m, `f:${id}`);
        if (!w) break;
        ouvrer(m, w, 0.37);
      }
      return fermer(m);
    };
    const relu = (e: EtatJeu): EtatJeu => { const x = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat; return x; };
    const automne = (): { e: EtatJeu; id: string; a: { x: number; y: number }; b: { x: number; y: number }; tout: number } => {
      const { e, id } = rang(6);
      const [a, b] = e.traces.find((t) => t.id === id)!.trace as [{ x: number; y: number }, { x: number; y: number }];
      const x = auJour(e, 30);
      return { e: x, id, a, b, tout: S.lireRang(x, id)!.paniers };
    };
    it('cinq rangs l’un sur l’autre, venus d’une ancienne partie, n’en font qu’un', () => {
      const { e, id, tout } = automne();
      const t = e.traces.find((x) => x.id === id)!;
      const copies = [1, 2, 3, 4].map((i) => ({ ...t, id: `trace-copie-${i}` }));
      const s = e.simulation!;
      const { treilles: _t, ...sans } = s;
      const cinq = { ...e, traces: [...e.traces, ...copies], simulation: { ...sans, faits: [...s.faits!, ...copies.map((c) => ({ ...s.faits!.find((f) => f.id === id)!, id: c.id }))] } };
      for (const x of [cinq, ok(S.recenserVignes(cinq)).etat]) {
        const y = toutFaire(x);
        expect(recolte(y, 'raisin')).toBeCloseTo(tout, 6);
        verifierComptes(y);
      }
    });
    it('une ancienne partie avait serré cinq rangs de décor : ils ne donnent que pour un, restent là, et ne coûtent rien', () => {
      const { e, id, tout } = automne();
      const t = e.traces.find((x) => x.id === id)!;
      const s = e.simulation!;
      const { treilles: _t, ...sans } = s;
      const avec = (ecart: number): EtatJeu => {
        const copies = [1, 2, 3, 4].map((i) => ({ ...t, id: `trace-copie-${i}`, trace: t.trace.map((q) => ({ x: q.x, y: q.y + i * ecart })) }));
        return ok(S.recenserVignes({ ...e, traces: [...e.traces, ...copies], simulation: { ...sans, faits: [...s.faits!, ...copies.map((c) => ({ ...s.faits!.find((f) => f.id === id)!, id: c.id }))] } })).etat;
      };
      const serres = S.avancer(relu(avec(0.1)), 0.1);
      expect(serres.simulation!.chantiers).toEqual([]);
      expect(S.lireRang(serres, 'trace-copie-2')).toMatchObject({ travail: null, paniers: 0, dit: expect.stringMatching(/Trop serré/) });
      expect(recolte(toutFaire(serres), 'raisin')).toBeCloseTo(tout, 6);
      // Cueilli, le premier s'efface : ses voisins ne se mettent pas à donner.
      const apres = S.avancer(ok(M.supprimerTrace(toutFaire(serres), id)).etat, 8);
      expect(recolte(toutFaire(apres), 'raisin')).toBeCloseTo(tout, 6);
      // À trente centimètres, le premier et le quatrième ; à un mètre, tous.
      expect(recolte(toutFaire(avec(0.3)), 'raisin')).toBeCloseTo(tout * 2, 1);
      expect(recolte(toutFaire(avec(1)), 'raisin')).toBeCloseTo(tout * 5, 1);
    });
    it('vendangé, effacé, retracé : plus une grappe, quatre fois de suite, sauvegarde comprise', () => {
      const { e: e0, id: id0, a, b, tout } = automne();
      let e = toutFaire(e0);
      let id = id0;
      expect(recolte(e, 'raisin')).toBeCloseTo(tout, 6);
      for (let i = 0; i < 4; i++) {
        e = S.avancer(ok(M.supprimerTrace(e, id)).etat, i);
        if (i % 2) e = relu(e);
        // Un doigt n'est jamais au centimètre près.
        const d = [0, 0.03, -0.03, 0.05][i]!;
        e = ligne(e, { x: a.x, y: a.y + d }, { x: b.x, y: b.y + d });
        id = e.traces.at(-1)!.id;
        e = toutFaire(relu(S.avancer(e, 1)));
        expect(recolte(e, 'raisin')).toBeCloseTo(tout, 6);
        verifierComptes(e);
      }
    });
    it('effacé plus de six heures, il est perdu : on replante, on paie, et l’on attend un hiver', () => {
      const { e: e0, id, a, b } = automne();
      let e = S.avancer(ok(M.supprimerTrace(e0, id)).etat, 8);
      expect(e.simulation!.treilles!.ceps).toEqual([]);
      e = S.avancer(ligne(e, a, b), 1);
      expect(e.simulation!.chantiers).toMatchObject([{ genre: 'trace', type: 'rang_vigne', mesure: 6 }]);
      expect(S.lireRang(e, e.traces.at(-1)!.id)).toBeNull();
      expect(recolte(toutFaire(e), 'raisin')).toBe(0);
    });
    it('effacé par erreur et rendu par « Annuler » : il n’a rien perdu', () => {
      const { e: e0, id, tout } = automne();
      const e = S.avancer({ ...S.avancer(ok(M.supprimerTrace(e0, id)).etat, 3), traces: e0.traces }, 1);
      expect(e.simulation!.chantiers).toEqual([]);
      expect(S.lireRang(e, id)!.paniers).toBeCloseTo(tout, 6);
    });
    it('raccourci puis rallongé après la vendange : rien de plus', () => {
      const { e: e0, id, a, b, tout } = automne();
      let e = toutFaire(e0);
      const jusqua = (x: number): EtatJeu => ({ ...e, traces: e.traces.map((t) => (t.id === id ? { ...t, trace: [a, { x, y: a.y }] } : t)) });
      e = S.avancer(jusqua(a.x + 2), 1);
      e = toutFaire(S.avancer(jusqua(b.x), 1));
      expect(recolte(e, 'raisin')).toBeCloseTo(tout, 6);
    });
    it('deux rangs qui se recouvrent en partie comptent leur union ; qui se croisent, chacun le sien', () => {
      const { e, a, b, tout } = automne();
      const s = e.simulation!;
      const avec = (trace: { x: number; y: number }[]): EtatJeu => { const { treilles: _t, ...sans } = s; return { ...e, traces: [...e.traces, { ...e.traces.at(-1)!, id: 'trace-autre', trace }], simulation: { ...sans, faits: [...s.faits!, { id: 'trace-autre', genre: 'trace', type: 'rang_vigne', x: a.x, y: a.y, qualite: 1 }] } }; };
      expect(recolte(toutFaire(avec([{ x: a.x + 3, y: a.y }, { x: b.x + 3, y: b.y }])), 'raisin')).toBeCloseTo(tout * 1.5, 1);
      expect(recolte(toutFaire(avec([{ x: a.x + 3, y: a.y - 3 }, { x: a.x + 3, y: a.y + 3 }])), 'raisin')).toBeCloseTo(tout * 2, 1);
    });
    it('les haies, au même mécanisme, ne rendent ni plant ni bois quand on les efface et les retrace', () => {
      const { f, e: e0 } = lieu();
      const o = { x: f.o.x + 9, y: f.o.y + 12 };
      let e = e0;
      const avant = [a(e, 'graines_plants'), a(e, 'bois')];
      for (let i = 0; i < 3; i++) {
        e = S.avancer(ok(M.creerTraceObjet(e, { type: 'haie', points: [{ x: o.x - 6, y: o.y - 6 }, { x: o.x - 1, y: o.y - 6 }] })).etat, 0.1);
        e = S.avancer(ok(M.supprimerTrace(e, e.traces.at(-1)!.id)).etat, 7);
        verifierComptes(e);
      }
      expect(a(e, 'graines_plants')).toBe(avant[0]);
      expect(a(e, 'bois')).toBeLessThanOrEqual(avant[1]!);
    });
  });
  it('le marchand n’apporte jamais de vin sans un rang de vigne debout, pressoir ou pas, vin déjà bu ou pas', () => {
    const { e: sans } = lieu(['pressoir']);
    const m = ouvrir(sans);
    expect(seMetAuVin(m)).toBe(false);
    ouvrirVin(m);
    expect(seMetAuVin(m)).toBe(false);
    const { e } = rang();
    const avec = ouvrir(e);
    expect(seMetAuVin(avec)).toBe(false);
    ouvrirVin(avec);
    expect(seMetAuVin(avec)).toBe(true);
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
    expect(vinDeFete(m, 3, 'ordinaire')).toBe(1);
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
  it('boire en passant près d’un puits éclaircit aussi la tête', () => {
    const { e } = lieu(['puits']);
    const puits = e.exterieurs.find((x) => x.type === 'puits')!;
    const m = ouvrir(ok(S.activerSoif(e)).etat);
    ouvrirVin(m);
    const lourd = (): void => { for (let i = 0; i < 3; i++) vinFauteDEau(m, moi(m)); expect(ardeurAuVin(m.sim, S.ID_JOUEUR)).toBeLessThan(1); };
    const p: Personne = { ...moi(m), x: puits.x + 1, y: puits.y + 1, activite: { genre: 'travailler', etape: 'faire' }, besoins: { ...moi(m).besoins, soif: 0.6 } };
    lourd();
    m.sim.pas -= m.sim.pas % 3;
    expect(monterLaSoif(m, p)).toBe(0);
    expect(ardeurAuVin(m.sim, S.ID_JOUEUR)).toBe(1);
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
    expect(vinDeFete(m, 10, 'aucun')).toBe(1);
    expect(vinDeFete(m, 10, 'ordinaire')).toBe(VIN.fete.ordinaire);
    expect(m.sim.stocks.reduce((s, x) => s + (x.contenu.vin ?? 0), 0)).toBeCloseTo(4, 6);
    expect(vinDeFete(m, 41, 'ordinaire')).toBe(1);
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
