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
import { peutSemer, resteAMurir } from '../../src/simulation/champs';
import { compter } from '../../src/simulation/commerce';
import type { Parcelle, Personne } from '../../src/simulation/contrat';
import { VIGNE } from '../../src/simulation/donnees/cultures';
import { RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { VIN, VIN_FAMILLES } from '../../src/simulation/donnees/vin';
import { type Alentours, causesBonheur, versOuVa } from '../../src/simulation/familles-compte';
import { type Monde, fermer, ouvrir } from '../../src/simulation/monde';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { avoirDe } from '../../src/simulation/avoir';
import { tousLesTravaux } from '../../src/simulation/travaux';
import { planterRang, rangAuRepos } from '../../src/simulation/treilles';
import { ardeurAuVin, eauBue, joursEntreVerres, ouvrirVin, qualiteDe, seMetAuVin, tenirVin, vendreVin, vinATable, vinDeFete, vinFauteDEau } from '../../src/simulation/vin';
import { aTailler, campagne } from '../../src/simulation/vigne';
import { brancher, ok, pret, rect } from './joueur';
import { type Ferme, auJour, avecSim, donner, engager, ferme, nourrir, remplir } from './ferme';
import { verifierComptes } from './verifier';

/** Le vin (chapitre 6) : la vigne sur plusieurs années, le pressoir, le tonneau, la table, la soif, la fête, le marchand et les familles. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 240_000 });

const a = (e: EtatJeu, r: IdRessource): number => S.quantiteDe(e, r);
const fait = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.fabrique[r] ?? 0;
const recolte = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.recolte[r] ?? 0;
const metier = (e: EtatJeu, m: IdMetier): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, [m]: 1 } })) });
const moi = (m: Pick<Monde, 'sim'>): Personne => m.sim.personnes.find((p) => p.id === S.ID_JOUEUR)!;
const parcelle = (e: EtatJeu): Parcelle => e.simulation!.parcelles.at(-1)!;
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
/** Une vigne de tant de mètres sur tant, plantée d'un coup au printemps : seule sa vie est essayée. */
function vigne(e: EtatJeu, f: Ferme, jour: number, plus: Partial<Parcelle> = {}): EtatJeu {
  e = ok(S.activerCultures(e)).etat;
  e = ok(S.creerChamp(auJour(e, jour), rect(f.o.x + 5, f.o.y + 5, 8, 5), 'vigne')).etat;
  return avecSim(e, { parcelles: e.simulation!.parcelles.map((p) => (p.culture === 'vigne' ? { ...p, sol: 1, ...plus } : p)) });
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

describe('la vigne', () => {
  it('ne se sème pas clair ; la première année ne donne rien, puis du raisin chaque automne, sans replanter', () => {
    const { f, e: e0, c } = lieu();
    let e = vigne(donner(engager(e0, 'vigneron', c), 'graines_plants', 20, c), f, 1);
    const an: number[] = [];
    const p0 = parcelle(e);
    const plein = p0.surface * 0.4;
    const phases = new Set<string>();
    for (let j = 1; j < 3 * JOURS_ANNEE; j++) {
      e = donner(S.avancer(e, 24), 'pain', 2, c);
      if (j % 6 === 0) verifierComptes(e);
      const p = parcelle(e);
      phases.add(`${p.phase}${p.jeune ? ' jeune' : ''}`);
      if (j % JOURS_ANNEE === JOURS_ANNEE - 12) an.push(recolte(e, 'raisin'));
    }
    expect(e.simulation!.bilan.utilise.graines_plants).toBeCloseTo(p0.surface * 0.15, 6);
    // 0,4 panier par m² de bonne terre, moins un peu d'herbe et d'oiseaux.
    expect(an[0]).toBe(0);
    expect(an[1]).toBeGreaterThan(plein * 0.75);
    expect(an[1]).toBeLessThanOrEqual(plein + 1e-6);
    expect(an[2]! - an[1]!).toBeGreaterThan(plein * 0.75);
    expect(phases).toContain('pousse jeune');
    expect(parcelle(e).phase).not.toBe('friche');
    expect(parcelle(e).culture).toBe('vigne');
  });
  it('plantée, elle dit quand viendra son premier raisin : l’automne d’après', () => {
    const n = resteAMurir({ culture: 'vigne', croissance: 0, jeune: true }, 5);
    expect(n).toBeGreaterThan(JOURS_ANNEE);
    expect(n).toBeLessThan(2 * JOURS_ANNEE - 10);
    // Du premier jour du printemps au dernier de l'été ; ni l'automne, ni l'hiver.
    expect([0, 11, 25, 26].map((j) => peutSemer('vigne', j))).toEqual([true, true, true, false]);
    expect(peutSemer('vigne', 40)).toBe(false);
  });
  /** Deux jours entre quatre semaines, sans personne qui travaille : la vie seule de la parcelle. */
  const seule = (plus: Partial<Parcelle>, du: number, au: number): Parcelle => {
    const { f, e } = lieu();
    let x = vigne(e, f, 1);
    x = auJour(avecSim(x, { personnes: [], parcelles: [{ ...parcelle(x), sol: 1, phase: 'pousse', graines: 0, soin: 1, depuis: 0, ...plus }] }), du);
    return parcelle(S.avancer(x, 24 * (au - du)));
  };
  it('pas taillée, elle donne les trois cinquièmes, une seule fois comptés ; elle n’en meurt pas', () => {
    const [oui, non] = [campagne(JOURS_ANNEE), campagne(JOURS_ANNEE) - 1].map((taillee) => seule({ taillee, croissance: 0 }, JOURS_ANNEE - 1, JOURS_ANNEE + VIGNE.tailleAuPrintemps + 6)) as [Parcelle, Parcelle];
    expect(non.soin / oui.soin).toBeCloseTo(VIGNE.sansTaille, 6);
    expect(non.phase).toBe('pousse');
    expect(aTailler({ culture: 'vigne', phase: 'pousse', taillee: 0 }, JOURS_ANNEE - 3)).toBe(true);
    expect(aTailler({ culture: 'vigne', phase: 'pousse', taillee: 0 }, JOURS_ANNEE + 20)).toBe(false);
  });
  it('le gel prend le raisin oublié, jamais les ceps', () => {
    const p = seule({ phase: 'mure', croissance: 1, taillee: 1 }, 2 * JOURS_ANNEE - 20, 2 * JOURS_ANNEE - 2);
    expect(p).toMatchObject({ phase: 'pousse', croissance: 0 });
    expect(p.jeune).toBeUndefined();
  });
  it('sa fiche dit où elle en est ; l’enlever prévient que les ceps sont perdus', () => {
    const { f, e: e0 } = lieu();
    const e = vigne(e0, f, 1, { phase: 'pousse', graines: 0, jeune: true, taillee: 0 });
    const fiche = ficheDe(e, { parcelleId: parcelle(e).id })!;
    expect(fiche.titre).toBe('Champ de vigne');
    expect(fiche.avance!.texte).toMatch(/Jeune vigne/);
    expect(JSON.stringify(fiche)).toMatch(/Les ceps, plantés pour des années, sont perdus/);
    const hiver = auJour(avecSim(e, { parcelles: e.simulation!.parcelles.map(({ jeune: _j, ...p }) => p) }), JOURS_ANNEE - 5);
    expect(ficheDe(hiver, { parcelleId: parcelle(e).id })!.avance!.texte).toMatch(/À tailler/);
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

describe('les rangs de vigne du jardin', () => {
  const rang = (): { e: EtatJeu; id: string; f: Ferme } => {
    const { f, e: e0 } = lieu();
    const e = pret(ok(M.creerTraceObjet(e0, { type: 'rang_vigne', points: [{ x: f.o.x + 4, y: f.o.y + 6 }, { x: f.o.x + 14, y: f.o.y + 6 }] })).etat);
    return { e, id: e.traces.at(-1)!.id, f };
  };
  it('déjà là, ils donnent dès l’automne ; ni besoin de vin, ni vin chez le marchand, et rien ne s’écrit avant qu’on y mette la main', () => {
    const { e, id } = rang();
    expect(S.lireRang(e, id)).toMatchObject({ travail: 'tailler_vigne' });
    expect(e.simulation!.treilles).toBeUndefined();
    expect(e.simulation!.vin).toBeUndefined();
    expect(seMetAuVin(ouvrir(e))).toBe(false);
    expect(S.lireRang(auJour(e, 30), id)).toMatchObject({ travail: 'vendanger' });
    // Dix mètres, 0,4 panier par mètre, pas taillés.
    expect(S.lireRang(auJour(e, 30), id)!.paniers).toBeCloseTo(10 * 0.4 * VIGNE.sansTaille, 1);
    expect(S.lireRang(e, 'inconnu')).toBeNull();
  });
  it('sur ordre : taillés puis vendangés, tout leur raisin, une fois l’an ; les comptes sont bons', () => {
    const { e: e0, id } = rang();
    let e = ok(S.ordonner(e0, S.ID_JOUEUR, { genre: 'cueillir', exterieurId: id })).etat;
    e = S.avancer(e, 24);
    verifierComptes(e);
    expect(e.simulation!.treilles).toEqual([{ id, taillee: 0 }]);
    e = auJour(e, 30);
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'cueillir', exterieurId: id })).etat;
    e = S.avancer(e, 24);
    verifierComptes(e);
    expect(recolte(e, 'raisin')).toBeCloseTo(4, 1);
    expect(S.ordonner(e, S.ID_JOUEUR, { genre: 'cueillir', exterieurId: id }).ok).toBe(false);
    expect(S.lireRang(e, id)).toMatchObject({ travail: null, paniers: 0 });
    expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))!.treilles).toEqual(e.simulation!.treilles);
  });
  it('ils ne sont dans aucune liste de travail ; seul qui n’a plus rien d’autre à faire y va', () => {
    const { e, id } = rang();
    const m = ouvrir(auJour(e, 30));
    expect(tousLesTravaux(m).some((t) => t.cle === `f:${id}`)).toBe(false);
    expect(rangAuRepos(m, { ...moi(m), autonome: false })).toBeNull();
    const la = m.etat.traces.find((t) => t.id === id)!.trace[0]!;
    expect(rangAuRepos(m, { ...moi(m), x: la.x, y: la.y, autonome: true })?.cle).toBe(`f:${id}`);
  });
  it('tout neuf, il attend un hiver', () => {
    const { e, id } = rang();
    const m = ouvrir(e);
    planterRang(m, id);
    expect(S.lireRang(fermer(m), id)).toMatchObject({ travail: null, paniers: 0 });
    expect(S.lireRang(auJour(fermer(m), JOURS_ANNEE + 1), id)).toMatchObject({ travail: 'tailler_vigne' });
    expect(S.lireRang(auJour(fermer(m), JOURS_ANNEE - 5), id)!.travail).toBe('tailler_vigne');
  });
  it('sa fiche le dit, et propose de tailler ou de vendanger', () => {
    const { e, id } = rang();
    const t = e.traces.find((x) => x.id === id)!;
    const fiche = JSON.stringify(ficheDe(auJour(e, 30), { chose: { genre: 'trace', traceId: id } } as never, { ici: t.trace[0]! } as never));
    expect(fiche).toMatch(/Raisin mûr : environ 2 paniers/);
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
