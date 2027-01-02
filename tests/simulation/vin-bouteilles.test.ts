import { describe, expect, it, vi } from 'vitest';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import { TRANSFORMATIONS } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutRessource } from '../../src/economie';
import { RESSOURCES_DE_CASE } from '../../src/donnees/cases';
import { direCommande, lireAtelier, lireGarde, reglerGarde } from '../../src/jeu/interface/atelier';
import { ficheDe } from '../../src/jeu/interface/fiches';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { compter } from '../../src/simulation/commerce';
import type { Personne } from '../../src/simulation/contrat';
import { FETE } from '../../src/simulation/donnees/richesse';
import { RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { VIN } from '../../src/simulation/donnees/vin';
import { tenirFours } from '../../src/simulation/fours';
import { type Monde, fermer, ouvrir } from '../../src/simulation/monde';
import { attraitDuRangement } from '../../src/simulation/rangement';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { mettreEnBouteilles, ouvrirVin, qualiteDe, tenirVin, vendreVin, vinATable, vinDeFete, vinFauteDEau } from '../../src/simulation/vin';
import { avecSim, donner, engager, ferme, nourrir, remplir } from './ferme';
import { brancher, ok, pret, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Le vin en bouteilles (chapitre 6) : au pressoir, à côté de la cuve ; au casier, deux fois plus vite ; à table, après le tonneau ; et le vin que l'on choisit pour une fête. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 240_000 });

const a = (e: EtatJeu, r: IdRessource): number => S.quantiteDe(e, r);
const fait = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.fabrique[r] ?? 0;
const moi = (m: Pick<Monde, 'sim'>): Personne => m.sim.personnes.find((p) => p.id === S.ID_JOUEUR)!;
/** La ferme, un tonneau et un casier dans le logis, un pressoir dehors, tout bâti ; le pays mis au vin. */
function cave(vin: number, bouteilles = 0): { e: EtatJeu; c: { x: number; y: number }; pressoir: string } {
  const f = ferme({ graine: 1 });
  const c = { x: f.o.x + f.l + 7, y: f.o.y + 9 };
  let { e } = f;
  e = ok(M.poserExterieur(e, { type: 'pressoir', point: { x: f.o.x + 5, y: f.o.y + f.h + 4 } })).etat;
  e = nourrir(f, pret(e));
  const feu = M.poseMonde(e, e.meubles.find((x) => x.type === 'foyer')!);
  e = ok(M.poserMeuble(e, { type: 'tonneau', point: { x: feu.x - 1.7, y: feu.y + 3 }, angle: 0 })).etat;
  e = pret(ok(M.poserMeuble(e, { type: 'casier_vin', point: { x: feu.x + 0.9, y: feu.y + 3.2 }, angle: 0 })).etat);
  if (vin) e = remplir(e, 'tonneau', 'vin', vin);
  if (bouteilles) e = remplir(e, 'casier_vin', 'vin_bouteille', bouteilles);
  const m = ouvrir(e);
  ouvrirVin(m);
  tenirVin(m);
  return { e: fermer(m), c, pressoir: e.exterieurs.find((x) => x.type === 'pressoir')!.id };
}
const pres = (m: Monde): Personne => { const s = m.sim.stocks.find((x) => x.contenu.vin || x.contenu.vin_bouteille)!; return { ...moi(m), x: s.x, y: s.y }; };
const four = (e: EtatJeu, id: string) => S.lireFours(e)!.fours.find((x) => x.objetId === id)!;
const jusqua = (e: EtatJeu, si: (e: EtatJeu) => boolean, heures = 24 * 8): EtatJeu => { for (let h = 0; h < heures && !si(e); h++) { e = S.avancer(e, 1); verifierComptes(e); } expect(si(e)).toBe(true); return e; };

describe('les tables', () => {
  it('un tonnelet et quatre bouteilles en donnent quatre ; la recette du prix dit la même chose, et rien ne change au prix du vin', () => {
    const r = RECETTES_FOUR.vin_bouteille;
    expect(r.materiaux).toEqual(TRANSFORMATIONS.vin_bouteille.materiaux);
    expect(r.materiaux).toEqual({ vin: 1, bouteilles: VIN.bouteille.parTonnelet });
    expect([r.produit.quantite, TRANSFORMATIONS.vin_bouteille.produit]).toEqual([4, 4]);
    expect([coutRessource('vin'), coutRessource('bouteilles')]).toEqual([12, 2.5]);
    // L'ouvrage est payé : on ne perd rien à mettre en bouteilles, et l'on n'y gagne pas une fortune le jour même.
    const [avant, apres] = [12 + 4 * 2.5, 4 * coutRessource('vin_bouteille')];
    expect(apres).toBeGreaterThanOrEqual(avant);
    expect(apres).toBeLessThan(avant * 1.2);
  });
  it('rien de liquide dans une case, même en bouteille (décision du créateur)', () => {
    expect(RESSOURCES_DE_CASE).not.toContain('vin_bouteille');
    expect(RESSOURCES_DE_CASE).toContain('bouteilles');
  });
});

describe('au pressoir', () => {
  it.each([[true, 4], [false, 3]] as const)('sur ordre ; un vigneron : %s ; un tonnelet donne %i bouteilles, les vides et le vin sont partis', (sait, attendu) => {
    const { e: e0, c, pressoir } = cave(5);
    let e = donner(e0, 'bouteilles', 6, c);
    if (sait) e = engager(e, 'vigneron', c);
    // De lui-même, personne n'y touche.
    e = S.avancer(e, 30);
    expect(fait(e, 'vin_bouteille')).toBe(0);
    e = jusqua(ok(S.commanderOuvrage(e, { objetId: pressoir, recette: 'vin_bouteille' })).etat, (x) => fait(x, 'vin_bouteille') > 0);
    expect(fait(e, 'vin_bouteille')).toBe(attendu);
    expect([e.simulation!.bilan.utilise.vin, e.simulation!.bilan.utilise.bouteilles, a(e, 'bouteilles')]).toEqual([1, 4, 2]);
  });
  it('à côté de la cuve : ni le raisin qui attend, ni le vin qui se fait ne l’arrêtent, et la fenêtre dit les deux', () => {
    const { e: e0, c, pressoir } = cave(5);
    let e = engager(donner(donner(e0, 'bouteilles', 8, c), 'raisin', 6, c), 'vigneron', c);
    e = jusqua(e, (x) => x.simulation!.fours!.fournees.some((f) => f.recette === 'vin' && (f.apporte.raisin ?? 0) > 5));
    const avant = e.simulation!.fours!.fournees.find((f) => f.recette === 'vin')!;
    const vue = lireAtelier(e, pressoir)!;
    e = ok(S.commanderOuvrage(e, { objetId: pressoir, recette: 'vin_bouteille', combien: 2 })).etat;
    expect(direCommande(vue, lireAtelier(e, pressoir)!, vue.sections.flatMap((s) => s.choses).find((x) => x.recette === 'vin_bouteille')!, 2)).toMatch(/s’y met, 2 fois\.$/);
    expect(four(e, pressoir).fournee).toMatchObject({ recette: 'vin_bouteille', fois: 2 });
    expect(four(e, pressoir).etat).toBe('charger');
    expect(lireAtelier(e, pressoir)!.note).toMatch(/^Pendant ce temps, /);
    e = jusqua(e, (x) => fait(x, 'vin_bouteille') >= 8 && x.simulation!.fours!.fournees.length === 1);
    expect(e.simulation!.fours!.fournees.find((f) => f.id === avant.id)!.apporte.raisin).toBeGreaterThanOrEqual(avant.apporte.raisin!);
    // Et pendant les quatre jours de cuve.
    e = donner(donner(e, 'raisin', 12, c), 'bouteilles', 4, c);
    e = jusqua(e, (x) => x.simulation!.fours!.fournees.some((f) => f.etape === 'cuire'));
    e = ok(S.commanderOuvrage(e, { objetId: pressoir, recette: 'vin_bouteille' })).etat;
    expect(four(e, pressoir).etat).toBe('cuire');
    e = jusqua(e, (x) => fait(x, 'vin_bouteille') >= 12);
    expect(e.simulation!.fours!.fournees.some((f) => f.etape === 'cuire')).toBe(true);
  });
  it('« Les deux » : la cuvée d’abord, dans le pressoir, puis les bouteilles à côté', () => {
    const { e: e0, c, pressoir } = cave(0);
    const e1 = engager(donner(donner(e0, 'bouteilles', 4, c), 'raisin', 16, { x: c.x + 2, y: c.y }), 'vigneron', { x: c.x + 3, y: c.y });
    expect(S.lireDabord(e1, { recette: 'vin_bouteille' })).toMatchObject({ recette: 'vin', fois: 1, manque: 1 });
    const e = ok(S.commanderAvecDabord(e1, { objetId: pressoir, recette: 'vin_bouteille' })).etat;
    expect([e.simulation!.fours!.fournees.map((f) => f.recette), e.simulation!.fours!.file!.map((o) => o.recette)]).toEqual([['vin'], ['vin_bouteille']]);
    const x = jusqua(e, (y) => fait(y, 'vin_bouteille') === 4, 24 * 16);
    expect([fait(x, 'vin'), x.simulation!.bilan.utilise.bouteilles, x.simulation!.fours!.file]).toEqual([8, 4, undefined]);
  });
  it('une file d’avant, neuf tours et deux cuvées : les bouteilles commencent dès la première cuvée, même si le raisin de la seconde s’est gâté', () => {
    const { e: e0, c, pressoir } = cave(0);
    let e = engager(donner(donner(e0, 'bouteilles', 40, c), 'raisin', 32, { x: c.x + 2, y: c.y }), 'vigneron', { x: c.x + 3, y: c.y });
    // On n'en promet plus autant : voici la file telle qu'une partie a pu l'écrire avant.
    e = avecSim(e, { fours: { ...e.simulation!.fours!, file: [{ id: 'ouvrage-901', objetId: pressoir, recette: 'vin', combien: 2, afin: 'ouvrage-902' }, { id: 'ouvrage-902', objetId: pressoir, recette: 'vin_bouteille', combien: 9 }] } });
    e = jusqua(e, (y) => fait(y, 'vin_bouteille') >= 24, 24 * 20);
    for (let h = 0; h < 24 * 6; h++) e = S.avancer(e, 1);
    verifierComptes(e);
    // Ni une troisième cuvée commandée toute seule, ni une bouteille de trop.
    const { fournees, file = [] } = e.simulation!.fours!;
    expect([...fournees, ...file].filter((x) => x.recette === 'vin').length).toBeLessThanOrEqual(1);
    expect(fait(e, 'vin_bouteille')).toBeLessThanOrEqual(36);
  });
  it('une mise en bouteilles arrêtée n’empêche pas de presser', () => {
    const { e: e0, c, pressoir } = cave(0);
    let e = ok(S.lancerFournee(e0, { objetId: pressoir, recette: 'vin_bouteille' })).etat;
    e = engager(donner(e, 'raisin', 16, c), 'vigneron', c);
    e = jusqua(e, (x) => x.simulation!.fours!.fournees.some((f) => f.recette === 'vin' && f.etape === 'cuire'));
    expect(e.simulation!.fours!.fournees.some((f) => f.recette === 'vin_bouteille')).toBe(true);
  });
  it('sans bouteilles vides, la commande attend et dit d’où elles viennent ; y renoncer rend le vin', () => {
    const { e: e0, pressoir } = cave(5);
    let e = ok(S.commanderOuvrage(e0, { objetId: pressoir, recette: 'vin_bouteille' })).etat;
    expect(four(e, pressoir).file).toMatchObject([{ attend: 'matiere', manque: 'bouteilles' }]);
    expect(S.alertes(e).map((x) => x.phrase).join(' ')).toMatch(/bouteilles.*four de verrier/);
    e = ok(S.lancerFournee(e0, { objetId: pressoir, recette: 'vin_bouteille' })).etat;
    e = jusqua(e, (x) => !!x.simulation!.fours!.fournees[0]?.apporte.vin);
    expect(S.lireVin(e)!.quantite).toBeCloseTo(a(e, 'vin') + 1, 6);
    e = ok(S.annulerFournee(e, e.simulation!.fours!.fournees[0]!.id)).etat;
    expect(e.simulation!.fours!.fournees).toEqual([]);
    verifierComptes(e);
  });
});

describe('le rangement', () => {
  it('elle ne perd rien, la table des durées n’en invente pas ; on la porte là où elle vieillit plutôt qu’au garde-manger', () => {
    expect(S.tableRangement().some((l) => l.ressource === 'vin_bouteille')).toBe(false);
    const { e } = cave(0);
    const garde = { genre: 'reserve', contenu: {} };
    const m = ouvrir(e);
    const casier = m.sim.stocks.find((x) => x.objetId === e.meubles.find((y) => y.type === 'casier_vin')!.id)!;
    expect(attraitDuRangement(m, casier, 'vin_bouteille')).toBe(0.4);
    expect(attraitDuRangement(m, { ...casier, ...garde, id: 'k:ailleurs' } as typeof casier, 'vin_bouteille')).toBe(3);
  });
});

describe('« Les deux » : presser, puis mettre en bouteilles', () => {
  const plein = (sait: boolean): { e: EtatJeu; pressoir: string } => { const { e, c, pressoir } = cave(0); const x = donner(donner(e, 'raisin', 34, { x: c.x, y: c.y + 4 }), 'bouteilles', 40, c); return { e: sait ? engager(x, 'vigneron', c) : x, pressoir }; };
  it.each([[true, 8], [false, 6]] as const)('un vigneron : %s ; jamais plus que ce que donne une cuvée, et on le dit', (sait, max) => {
    const { e, pressoir } = plein(sait);
    for (let n = 1; n <= max; n++) { expect(S.lireDabord(e, { recette: 'vin_bouteille', combien: n }), String(n)).toMatchObject({ recette: 'vin', fois: 1 }); expect(S.direUneCuvee(e, { recette: 'vin_bouteille', combien: n })).toBeNull(); }
    for (let n = max + 1; n <= 9; n++) {
      expect(S.lireDabord(e, { recette: 'vin_bouteille', combien: n }), String(n)).toBeNull();
      expect(refus(S.commanderAvecDabord(e, { objetId: pressoir, recette: 'vin_bouteille', combien: n }))).toBe(`Une seule cuvée à la fois : avec ce que tu as, demande-le ${max} fois au plus pour presser d’abord.`);
    }
  });
  it('sans assez de raisin ou de bouteilles vides, ce n’est pas la cuvée que l’on accuse', () => {
    const { e, c } = cave(0);
    expect(S.direUneCuvee(donner(e, 'bouteilles', 40, c), { recette: 'vin_bouteille', combien: 9 })).toBeNull();
    expect(S.direUneCuvee(donner(donner(e, 'raisin', 34, c), 'bouteilles', 8, c), { recette: 'vin_bouteille', combien: 9 })).toBeNull();
  });
  it('deux porteurs partis pour le même tonnelet : celui qui revient chargé ne fait pas rayer ce qui est mis de côté ; un tonnelet vraiment disparu, si', () => {
    const { e, pressoir } = cave(5);
    const cas = (porte: number): number => {
      const { pas } = e.simulation!;
      const m = ouvrir(avecSim(e, {
        fours: { ...e.simulation!.fours!, fournees: [{ id: 'fournee-900', objetId: pressoir, recette: 'vin_bouteille', etape: 'charger', priorite: 2, apporte: { vin: 1 }, fait: 0, commande: 'ouvrage-900', acquis: { vin: 1 }, depuis: pas }], file: [{ id: 'ouvrage-900', objetId: pressoir, recette: 'vin_bouteille', combien: 6, acquis: { vin: 6 }, depuis: pas }] },
        personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, porte: porte ? { vin: porte } : {}, activite: { ...p.activite, genre: 'porter' as const, vers: 'fournee-900' } } : p)),
      }));
      tenirFours(m);
      return m.sim.fours!.file!.find((o) => o.id === 'ouvrage-900')!.acquis!.vin!;
    };
    expect(cas(1)).toBe(6);
    expect(cas(0)).toBe(5);
  });
  it.each([[true, 8, 32], [false, 6, 18]] as const)('un vigneron : %s ; la promesse est tenue jusqu’au bout, personne ne boit le vin mis de côté (%i tours, %i bouteilles)', (sait, n, attendu) => {
    const { e: e0, pressoir } = plein(sait);
    let e = ok(S.commanderAvecDabord(e0, { objetId: pressoir, recette: 'vin_bouteille', combien: n })).etat;
    e = jusqua(e, (x) => fait(x, 'vin_bouteille') >= attendu, 24 * 16);
    expect(fait(e, 'vin_bouteille')).toBe(attendu);
    expect(e.simulation!.fours!.file ?? []).toEqual([]);
  });
});

describe('les années', () => {
  it('deux fois plus vite qu’au tonneau, jusqu’à trois fois sa valeur ; par terre, rien ne se perd ni ne se gagne', () => {
    expect([0, 1, 10, 20, 40].map((x) => qualiteDe(x, 'vin_bouteille'))).toEqual([1, 1.1, 2, 3, 3]);
    const m = ouvrir(cave(8, 8).e);
    m.sim.personnes = [];
    for (let h = 0; h < 24 * JOURS_ANNEE; h++) tenirVin(m);
    const v = S.lireVin(fermer(m))!;
    expect(v.qualite).toBeCloseTo(1.1, 3);
    expect(v.bouteilles.qualite).toBeCloseTo(1.2, 3);
    const casier = fermer(m).meubles.find((x) => x.type === 'casier_vin')!.id;
    expect(S.direLeVin(fermer(m), casier)).toBe('En bouteilles, il se bonifie deux fois plus vite : déjà 20 % de valeur en plus.');
    expect(ficheDe(fermer(m), { type: 'meuble', id: casier } as never)).toBeDefined();
    const { e, c } = cave(0);
    const sol = S.avancer(avecSim(donner(e, 'vin_bouteille', 8, c), { personnes: [] }), 24 * 60);
    expect(a(sol, 'vin_bouteille')).toBe(8);
    expect(S.lireVin(sol)!.bouteilles.qualite).toBe(1);
  });
  it('on y met le plus vieux vin du tonneau, avec son âge ; ce qu’il a pris au-delà du double ne compte pas', () => {
    const m = ouvrir(cave(10).e);
    m.sim.vin = { ...m.sim.vin!, millesimes: [{ an: 0, quantite: 2, age: 14 }, { an: 9, quantite: 8, age: 1 }] };
    // Un tonnelet attend au pressoir : il compte encore.
    mettreEnBouteilles(m, 1, 4);
    expect(m.sim.vin!.millesimes).toEqual([{ an: 0, quantite: 1, age: 14 }, { an: 9, quantite: 8, age: 1 }]);
    expect(m.sim.vin!.bouteilles).toEqual([{ an: 0, quantite: 4, age: 10 }]);
    expect(qualiteDe(10, 'vin_bouteille')).toBe(qualiteDe(14));
  });
  it('mêler deux mises en bouteilles ne crée pas de valeur : ce qui dépasse le triple ne compte pas', () => {
    const m = ouvrir(cave(10, 4).e);
    const valeur = (): number => m.sim.vin!.bouteilles!.reduce((n, x) => n + x.quantite * qualiteDe(x.age, 'vin_bouteille'), 0);
    m.sim.vin = { ...m.sim.vin!, millesimes: [{ an: 0, quantite: 10, age: 10 }], bouteilles: [{ an: 0, quantite: 4, age: 60 }] };
    mettreEnBouteilles(m, 1, 4);
    expect(m.sim.vin!.bouteilles).toHaveLength(1);
    expect(valeur()).toBeCloseTo(4 * 3 + 4 * 2, 9);
  });
  it('le marchand les paie à leur âge, un peu de chaque année ; le prix affiché est le prix pris', () => {
    const m = ouvrir(cave(0, 10).e);
    m.sim.vin = { ...m.sim.vin!, bouteilles: [{ an: 0, quantite: 6, age: 20 }, { an: 9, quantite: 4, age: 0 }] };
    vendreVin(m, 5, 'vin_bouteille');
    expect(m.sim.vin!.bouteilles!.map((x) => x.quantite)).toEqual([3, 2]);
    expect(compter({ vin_bouteille: 10 }, {}, {}, { achat: 1, vente: 1, bouteilles: 3, vin: 1 }).recu).toBe(Math.floor(3 * 10 * S.prixAchat('vin_bouteille') + 1e-6));
  });
  it('il se relit ; une partie d’avant garde son vin en tonnelets, tel quel', () => {
    const { e } = cave(8, 8);
    expect(lireSimulation(JSON.parse(JSON.stringify(e.simulation)))!.vin).toEqual(e.simulation!.vin);
    const { bouteilles: _b, ...avant } = e.simulation!.vin!;
    expect(lireSimulation({ ...(JSON.parse(JSON.stringify(e.simulation)) as object), vin: avant })!.vin).toEqual(avant);
    expect(lireSimulation({ ...(JSON.parse(JSON.stringify(e.simulation)) as object), vin: { ...avant, bouteilles: [{ an: 1 }, 3, null] } })!.vin).toEqual(avant);
  });
});

describe('aux repas', () => {
  it('le tonneau d’abord, toujours ; vide, une bouteille, la plus jeune', () => {
    const m = ouvrir(cave(5, 8).e);
    m.sim.vin = { ...m.sim.vin!, bouteilles: [{ an: 0, quantite: 4, age: 20 }, { an: 9, quantite: 4, age: 0 }] };
    vinATable(m, pres(m));
    expect([m.sim.bilan.mange.vin, m.sim.bilan.mange.vin_bouteille]).toEqual([0.05, undefined]);
    const n = ouvrir(cave(0, 8).e);
    n.sim.vin = { ...n.sim.vin!, bouteilles: [{ an: 0, quantite: 4, age: 20 }, { an: 9, quantite: 4, age: 0 }] };
    const p = pres(n);
    expect(vinATable(n, p).moral).toBeGreaterThan(p.moral);
    // Cinq verres dans une bouteille.
    expect(n.sim.bilan.mange.vin_bouteille).toBeCloseTo(0.2, 9);
    tenirVin(n);
    expect(n.sim.vin!.bouteilles!.map((x) => Math.round(x.quantite * 1e6) / 1e6)).toEqual([4, 3.8]);
  });
  it('le vin que l’on garde pour soi : ses gens n’y touchent pas ; commun, ils en boivent', () => {
    const { e } = cave(0, 8);
    const avec = ok(S.activerTerres({ ...e, simulation: { ...e.simulation!, terres: undefined as never, pas: Math.max(60, e.simulation!.pas) } })).etat;
    const seul = ok(S.effacerTerre(avec, S.lesZones(avec)![0]!.id)).etat;
    const bu = (x: EtatJeu, qui: Partial<Personne>): number => { const m = ouvrir(x); vinATable(m, { ...pres(m), ...qui }); return m.sim.bilan.mange.vin_bouteille ?? 0; };
    const ouvrier = { id: 'ouvrier-9', statut: 'solde', contrat: { salaire: 0, payeJusqua: 0, depuis: 0, abrite: 0 } } as Partial<Personne>;
    expect(bu(avec, ouvrier)).toBeCloseTo(0.2, 9);
    expect(bu(seul, ouvrier)).toBe(0);
    expect(bu(seul, {})).toBeCloseTo(0.2, 9);
  });
  it('des fonds de tonneau dont aucun ne fait un verre ne gardent pas les bouteilles fermées', () => {
    const { e, c } = cave(0, 8);
    const fonds = (un: number, deux: number): Monde => ouvrir(donner(donner(e, 'vin', un, c), 'vin', deux, { x: c.x + 6, y: c.y + 6 }));
    const bu = (m: Monde): (number | undefined)[] => { const s = m.sim.stocks.find((x) => x.contenu.vin_bouteille)!; vinATable(m, { ...moi(m), x: s.x, y: s.y }); return [m.sim.bilan.mange.vin, m.sim.bilan.mange.vin_bouteille]; };
    const vus = fonds(0.03, 0.02);
    expect(vus.sim.stocks.filter((s) => s.contenu.vin).map((s) => s.contenu.vin)).toEqual([0.03, 0.02]);
    const [vin, bouteille] = bu(vus);
    expect(vin).toBeUndefined();
    expect(bouteille).toBeCloseTo(0.2, 9);
    // Un seul verre entier quelque part : c'est lui d'abord.
    expect(bu(fonds(0.05, 0.02))[1]).toBeUndefined();
  });
  it('un tonneau encore plein, mais trop loin de la table, garde les bouteilles fermées', () => {
    const m = ouvrir(donner(cave(0, 8).e, 'vin', 3, { x: 3, y: 3 }));
    const s = m.sim.stocks.find((x) => x.contenu.vin_bouteille)!;
    const tas = m.sim.stocks.find((x) => x.contenu.vin)!;
    const loin = Math.hypot(s.x - tas.x, s.y - tas.y) > VIN.portee;
    vinATable(m, { ...moi(m), x: s.x, y: s.y });
    expect(m.sim.bilan.mange.vin_bouteille).toBeUndefined();
    expect(m.sim.bilan.mange.vin ?? 0).toBe(loin ? 0 : 0.05);
  });
  it('« Toujours en garder » les protège des repas ; et la soif n’en ouvre jamais', () => {
    const { e: e0, pressoir, c } = cave(0, 8);
    let e = e0;
    const v = lireAtelier(e, pressoir)!;
    const chose = v.sections.flatMap((s) => s.choses).find((x) => x.recette === 'vin_bouteille')!;
    const g = lireGarde(e, v, chose)!;
    expect(g.ici!.nom).toBeTruthy();
    e = ok(reglerGarde(e, g, 8) as S.ResultatTache).etat;
    const m = ouvrir(e);
    const p = pres(m);
    expect(vinATable(m, p)).toBe(p);
    const boire = ouvrir(donner(e, 'vin_bouteille', 1, c));
    vinATable(boire, pres(boire));
    expect(boire.sim.bilan.mange.vin_bouteille).toBeCloseTo(0.2, 9);
    vinFauteDEau(m, p);
    expect(a(fermer(m), 'vin_bouteille')).toBe(8);
  });
  it('ce qui est mis de côté pour un ouvrage ne se boit pas', () => {
    const { e, pressoir } = cave(1);
    const m = ouvrir(avecSim(e, { fours: { ...e.simulation!.fours!, file: [{ id: 'ouvrage-900', objetId: pressoir, recette: 'vin_bouteille', combien: 1, acquis: { vin: 1 }, depuis: e.simulation!.pas }] } }));
    const p = pres(m);
    expect(vinATable(m, p)).toBe(p);
    expect(vinDeFete(m, 2, 'ordinaire')).toBe(1);
    expect(a(fermer(m), 'vin')).toBe(1);
  });
});

describe('à la fête', () => {
  const due = (e: EtatJeu): EtatJeu => avecSim(donner(e, 'pain', 60, { x: 5, y: 5 }), { richesse: { ...(e.simulation!.richesse ?? ok(S.activerNiveaux(e)).etat.simulation!.richesse!), fetes: [1, 2, 3, 4] }, personnes: e.simulation!.personnes.map((p) => ({ ...p, moral: 0.2 })) });
  const moral = (e: EtatJeu): number => e.simulation!.personnes[0]!.moral - 0.2;
  it('sans rien dire, pas une goutte ; le tonneau, moitié plus ; les bouteilles, le double, les plus vieilles d’abord', () => {
    const e = due(cave(5, 8).e);
    const n = e.simulation!.personnes.filter((p) => p.statut !== 'libre').length;
    const sans = ok(S.lancerFete(e)).etat;
    expect([a(sans, 'vin'), a(sans, 'vin_bouteille')]).toEqual([5, 8]);
    const [, ordinaire, meilleur] = S.lireVinDeFete(e)!;
    expect(ordinaire).toEqual({ choix: 'ordinaire', cout: `${2 * n} verres au tonneau`, apporte: 'Moitié plus d’entrain' });
    const un = ok(S.lancerFete(e, 'ordinaire')).etat;
    expect(a(un, 'vin')).toBeCloseTo(5 - n * 0.1, 6);
    expect(moral(un) / moral(sans)).toBeCloseTo(1.5, 6);
    const vieux = avecSim(e, { vin: { ...e.simulation!.vin!, bouteilles: [{ an: 0, quantite: 4, age: 20 }, { an: 9, quantite: 4, age: 0 }] } });
    const deux = ok(S.lancerFete(vieux, 'meilleur')).etat;
    const q = Math.ceil(n * 0.4 - 1e-6);
    expect(meilleur!.cout).toBe(q > 1 ? `${q} bouteilles, les plus vieilles` : '1 bouteille, la plus vieille');
    expect(a(deux, 'vin_bouteille')).toBe(8 - q);
    expect(deux.simulation!.vin!.bouteilles).toEqual([{ an: 0, quantite: 4 - q, age: 20 }, { an: 9, quantite: 4, age: 0 }]);
    expect(moral(deux) / moral(sans)).toBeCloseTo(2, 6);
    expect(moral(sans)).toBeCloseTo(FETE.entrain, 6);
    for (const x of [sans, un, deux]) verifierComptes(x);
  });
  it('pas assez pour tous : la fête est refusée avec ce vin, rien n’est pris, et on le dit', () => {
    const e = due(cave(0).e);
    expect(refus(S.lancerFete(e, 'ordinaire'))).toMatch(/^Il faut \d+ verres? de vin au tonneau pour tous, et il n’en reste pas\.$/);
    expect(refus(S.lancerFete(e, 'meilleur'))).toMatch(/^Il faut \d+ bouteilles? de vin pour tous, et il n’en reste pas\.$/);
    expect(S.lancerFete(e).ok).toBe(true);
  });
  it('dans un pays sans vin, rien à choisir', () => {
    expect(S.lireVinDeFete(ferme({ graine: 1 }).e)).toBeNull();
  });
});
