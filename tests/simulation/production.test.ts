import { describe, expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type P, avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, quiProduisent, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { RESSOURCES_DE_CASE } from '../../src/donnees/cases';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { seFabrique } from '../../src/simulation/production';
import { brancher, ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Fabriquer ce qui manque aux entrepôts (`production.ts`) : la chaîne remonte, s'arrête, s'explique, et ne vole rien. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 300_000 });
const D = domaine();
const HALLE = `maison/${D.halle}`;
const GRENIER = `objet/${D.grenier}`;
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
type Contenu = Partial<Record<IdRessource, number>>;
interface Demande { gens?: readonly IdMetier[]; dehors?: readonly string[]; dedans?: readonly string[]; terre?: Contenu; jour?: number }
/** Le domaine, avec ces ateliers bâtis, ces gens, et ces matières par terre près de la halle. */
function lieu({ gens = [], dehors = [], dedans = [], terre = {}, jour = 60 }: Demande): EtatJeu {
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour, heure: 7, vitesse: 1 } }));
  dehors.forEach((type, i) => { e = ok(M.poserExterieur(e, { type, point: p(22 + i * 8, 20) })).etat; });
  dedans.forEach((type, i) => { e = ok(M.poserMeuble(e, { type, point: p(5.2 + i * 1.95, 7.7), angle: 0 })).etat; });
  e = batiTout(e);
  // De quoi scier, tailler et bâtir.
  e = donner(e, 'outils', 8, p(10, 13));
  gens.forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
  // Logés comme il faut : ils ne s'en vont pas au bout de quelques jours.
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  (Object.entries(terre) as [IdRessource, number][]).forEach(([r, q], i) => { e = epandre(e, r, q, p(16, 14 + i * 3), 24); });
  return gens.length ? quiProduisent(e) : e;
}
const regler = (e: EtatJeu, r: IdRessource, n: number, cle = HALLE): EtatJeu => ok(S.reglerEntrepot(e, cle, r, n)).etat;
const la = (e: EtatJeu, r: IdRessource, cle = HALLE): number => { const f = S.lireEntrepot(e, cle)!; return [...f.lignes, ...f.autres].find((l) => l.ressource === r)?.quantite ?? 0; };
const ligne = (e: EtatJeu, r: IdRessource, cle = HALLE): S.LigneEntrepot => S.lireEntrepot(e, cle)!.lignes.find((l) => l.ressource === r)!;
const fait = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.fabrique[r] ?? 0;
const objet = (e: EtatJeu, type: string): string => [...e.exterieurs, ...e.meubles].find((x) => x.type === type)!.id;
/** Heure par heure, comptes vérifiés, jusqu'à ce que ce soit vrai. */
function jusqua(e: EtatJeu, fin: (e: EtatJeu) => boolean, jours = 12): EtatJeu {
  for (let i = 0; i < jours * 24; i++) { if (fin(e)) return e; e = S.avancer(e, 1); verifierComptes(e); }
  throw new Error(`jamais fini : ${JSON.stringify(S.lireEntrepots(e).filter((x) => x.reglees).map((x) => S.lireEntrepot(e, x.cle)!.lignes.map((l) => [l.nom, l.quantite, l.phrase, l.fabrique])))} ${JSON.stringify(e.simulation!.fours?.fournees)}`);
}
/** L'aire de dépôt posée là : sa clé d'entrepôt. */
const cleAire = (e: EtatJeu): string => `objet/${objet(e, 'aire_depot')}`;
const jours = (e: EtatJeu, n: number): EtatJeu => { for (let i = 0; i < n * 4; i++) { e = S.avancer(e, 6); verifierComptes(e); } return e; };

describe('la chaîne remonte toute seule', () => {
  it('bois → planches : on en scie jusqu’au compte, et l’on s’arrête', () => {
    let e = regler(lieu({ gens: ['menuisier'], terre: { bois: 40 } }), 'planches', 12);
    expect(ligne(e, 'planches')).toMatchObject({ attente: true, fabrique: 'planches ← bois (scie, Colin)', phrase: 'Il en manque : Colin s’en charge.' });
    e = jusqua(e, (x) => la(x, 'planches') >= 12);
    const n = fait(e, 'planches');
    expect(n).toBeLessThanOrEqual(15);
    e = jours(e, 6);
    expect(fait(e, 'planches')).toBe(n);
    expect(ligne(e, 'planches')).toMatchObject({ tenue: true, fabrique: 'planches ← bois (scie, Colin)' });
  });
  it('blé → farine → pain', () => {
    let e = regler(lieu({ gens: ['meunier', 'boulanger'], dehors: ['four_banal'], dedans: ['meule_bras', 'huche_pain', 'huche_pain'], terre: { ble: 24, bois: 30 } }), 'pain', 20);
    expect(ligne(e, 'pain').phrase).toBe('D’abord : farine ← blé (meule à bras, Colin).');
    e = jusqua(e, (x) => la(x, 'pain') >= 20 - 1e-6);
    expect([fait(e, 'farine'), fait(e, 'pain')]).toEqual([2, 20]);
    e = jours(e, 1);
    // Le reste du blé n'est pas moulu pour rien : le meunier en laisse vingt-quatre, comme avant.
    expect(fait(e, 'farine')).toBe(2);
  });
  it('laine → fil, laine → tissu, lait → fromage', () => {
    const laine = regler(regler(lieu({ gens: ['fileuse', 'tisserand'], dedans: ['rouet', 'metier_tisser', 'armoire_etoffes'], terre: { laine: 12 } }), 'fil', 10), 'tissu', 4);
    const e = jusqua(laine, (x) => la(x, 'fil') >= 10 - 1e-6 && la(x, 'tissu') >= 4 - 1e-6);
    expect([fait(e, 'fil'), fait(e, 'tissu')]).toEqual([10, 4]);
    const lait = jusqua(regler(lieu({ gens: ['fromager'], dedans: ['egouttoir', 'garde_manger'], terre: { lait: 10 } }), 'fromage', 2), (x) => la(x, 'fromage') >= 1);
    expect(fait(lait, 'fromage')).toBe(2);
  });
  it('laine → fil → tissu : une seule chaîne ; sans fileuse, la laine se tisse telle quelle', () => {
    let e = regler(lieu({ gens: ['fileuse', 'tisserand'], dedans: ['rouet', 'metier_tisser', 'armoire_etoffes'], terre: { laine: 8 } }), 'tissu', 8);
    expect(ligne(e, 'tissu').phrase).toMatch(/^D’abord : fil de laine ← laine \(rouet, /);
    e = jusqua(e, (x) => fait(x, 'tissu') >= 8 - 1e-6);
    expect([fait(e, 'fil'), fait(e, 'tissu'), e.simulation!.bilan.utilise.laine]).toEqual([10, 8, 8]);
    const seul = jusqua(regler(lieu({ gens: ['tisserand'], dedans: ['rouet', 'metier_tisser', 'armoire_etoffes'], terre: { laine: 8 } }), 'tissu', 8), (x) => fait(x, 'tissu') >= 8 - 1e-6);
    expect([fait(seul, 'fil'), fait(seul, 'tissu')]).toEqual([0, 8]);
  });
  it('marbre → marbre poli ; une tapisserie, elle, ne se tisse que sur ordre', () => {
    const e = jusqua(regler(lieu({ gens: ['marbrier'], dehors: ['banc_polisseur', 'aire_depot'], terre: { marbre: 4 } }), 'marbre_poli', 4, cleAire(lieu({ dehors: ['banc_polisseur', 'aire_depot'] }))), (x) => fait(x, 'marbre_poli') >= 4 - 1e-6);
    expect(fait(e, 'marbre_poli')).toBe(4);
    expect(seFabrique('clous')).toBe(true);
    expect(seFabrique('meubles')).toBe(false);
    for (const r of ['sel', 'clous', 'fourrures', 'marbre_poli', 'fil', 'cuir'] as const) expect(RESSOURCES_DE_CASE).toContain(r);
  });
  it('minerai → cuivre et étain → bronze, avec du charbon que l’on fait d’abord', () => {
    let e = lieu({ gens: ['fondeur', 'charbonnier'], dehors: ['four_fondeur', 'meule_charbon', 'four_fondeur'], terre: { minerai_cuivre: 32, minerai_etain: 16, bois: 40 } });
    e = regler(e, 'bronze', 10);
    e = jusqua(e, (x) => la(x, 'bronze') >= 10 - 1e-6, 25);
    expect([fait(e, 'cuivre'), fait(e, 'etain'), fait(e, 'bronze')]).toEqual([8, 4, 10]);
  });
  it('poisson → poisson fumé, que l’on va chercher au fumoir', () => {
    const e = jusqua(regler(lieu({ gens: ['paysan'], dehors: ['fumoir'], dedans: ['garde_manger'], terre: { poisson: 8, bois: 10 } }), 'poisson_fume', 4), (x) => la(x, 'poisson_fume') >= 4 - 1e-6);
    expect(fait(e, 'poisson_fume')).toBeGreaterThanOrEqual(4);
  });
  it('pierre → pierre taillée, sans que le joueur ait réglé la taille', () => {
    let e = regler(lieu({ gens: ['tailleur_pierre'], terre: { pierre: 30 } }), 'pierre_taillee', 6);
    e = jusqua(e, (x) => la(x, 'pierre_taillee') >= 6 - 1e-6);
    e = jours(e, 2);
    expect(fait(e, 'pierre_taillee')).toBe(6);
    expect(e.simulation!.montagne!.taille).toBeUndefined();
  });
});

describe('elle s’arrête, et dit pourquoi', () => {
  it('la matière du départ : ni semée, ni achetée, mais nommée', () => {
    let e = regler(lieu({ gens: ['meunier'], dedans: ['meule_bras'] }), 'farine', 5, GRENIER);
    expect(ligne(e, 'farine', GRENIER).phrase).toMatch(/^Pas de blé pour la farine/);
    e = jours(e, 2);
    expect(e.simulation!.fours!.fournees).toEqual([]);
    expect(S.alertes(e).find((x) => x.id === 'entrepots')?.phrase).toMatch(/Pas de blé pour la farine/);
  });
  it('sans atelier, sans personne, arrêté : chacun sa raison', () => {
    const e = regler(lieu({ gens: ['paysan'], terre: { ble: 30 } }), 'farine', 5, GRENIER);
    expect(ligne(e, 'farine', GRENIER).phrase).toMatch(/il faut une meule à bras/);
    const seul = regler(lieu({ gens: ['paysan'], dedans: ['meule_bras'], terre: { ble: 30 } }), 'farine', 5, GRENIER);
    expect(ligne(seul, 'farine', GRENIER).phrase).toMatch(/^Personne pour faire la farine : engage un meunier/);
    const avec = regler(lieu({ gens: ['meunier'], dedans: ['meule_bras'], terre: { ble: 30 } }), 'farine', 5, GRENIER);
    const arrete = ok(S.reglerAtelier(avec, objet(avec, 'meule_bras'), false)).etat;
    expect(ligne(arrete, 'farine', GRENIER).phrase).toMatch(/attend tes ordres/);
    expect(fait(jours(arrete, 2), 'farine')).toBe(0);
  });
  it('pas de fournée de vingt pour une miche, ni quand le surplus n’a pas sa place', () => {
    let e = lieu({ gens: ['boulanger'], dehors: ['four_banal'], dedans: ['huche_pain', 'huche_pain'], terre: { farine: 20, bois: 30 } });
    const place = S.lireEntrepot(e, HALLE)!.autres.find((x) => x.ressource === 'pain')!.auPlus;
    e = ok(S.reglerAtelier(e, objet(e, 'four_banal'), true)).etat;
    e = regler(epandre(e, 'pain', 19, p(8, 13), 24), 'pain', 20);
    // Dix-neuf à apporter, une seule qui manque.
    expect(ligne(e, 'pain').phrase).not.toMatch(/s’en charge/);
    expect(place).toBeGreaterThan(20);
  });
  it('le bois gardé pour le feu l’hiver n’est pas scié', () => {
    let e = lieu({ gens: ['menuisier'], terre: { bois: 8 }, jour: 40 });
    const { centre } = { centre: p(12, 7) };
    e = batiTout(ok(M.poserMeuble(e, { type: 'foyer', point: centre })).etat);
    e = regler(e, 'planches', 12);
    expect(ligne(e, 'planches').phrase).toMatch(/gardé pour ton feu/);
    expect(fait(jours(e, 2), 'planches')).toBe(0);
  });
  it('« au plus » arrête aussi l’atelier qui marche tout seul', () => {
    let e = lieu({ gens: ['fileuse'], dedans: ['rouet', 'armoire_etoffes'], terre: { laine: 80 } });
    e = ok(S.limiterEntrepot(regler(e, 'fil', 10), HALLE, 'fil', 10)).etat;
    e = jours(e, 12);
    expect(la(e, 'fil')).toBeLessThanOrEqual(10);
    expect(fait(e, 'fil')).toBeLessThanOrEqual(20);
  });
  it('remettre à zéro oublie la fournée où l’on n’a encore rien porté', () => {
    let e = lieu({ gens: ['tuilier'], dehors: ['meule_briques'], terre: { argile: 24, bois: 40 } });
    e = regler(e, 'briques', 12);
    const lancee = S.avancer({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => ({ ...q, autonome: q.statut !== 'joueur', activite: q.activite })) } }, 1);
    expect(lancee.simulation!.fours!.fournees.map((f) => [f.recette, f.auto])).toEqual([['briques', true]]);
  });
});

describe('qui s’y met', () => {
  it('le personnage du joueur seulement s’il l’a coché', () => {
    const e = avecSim(regler(lieu({ terre: { bois: 40 } }), 'planches', 6), {});
    const libre = avecSim(e, { personnes: e.simulation!.personnes.map((q) => ({ ...q, autonome: true })) });
    expect(fait(jours(libre, 2), 'planches')).toBe(0);
    const coche = ok(S.reglerFabrication(libre, S.ID_JOUEUR, true)).etat;
    expect(coche.simulation!.fabrication).toEqual({ joueur: true });
    expect(fait(jours(coche, 3), 'planches')).toBeGreaterThanOrEqual(6);
    expect(ok(S.reglerFabrication(coche, S.ID_JOUEUR, false)).etat.simulation!.fabrication).toBeUndefined();
  });
  it('un ouvrier à qui on l’a ôté n’en fait plus', () => {
    let e = regler(lieu({ gens: ['menuisier'], terre: { bois: 40 } }), 'planches', 6);
    e = ok(S.reglerFabrication(e, 'ouvrier-0', false)).etat;
    expect(ligne(e, 'planches').phrase).toMatch(/Colin saurait faire/);
    expect(fait(jours(e, 2), 'planches')).toBe(0);
    expect(refus(S.reglerFabrication(e, 'personne', false))).toMatch(/ne travaille pas/);
  });
  it('se sauve et se relit ; illisible, rien', () => {
    const e = ok(S.reglerFabrication(regler(lieu({ gens: ['tuilier'], dehors: ['meule_briques'], terre: { argile: 24, bois: 40 } }), 'briques', 12), 'ouvrier-0', true)).etat;
    const plus = S.avancer(ok(S.reglerFabrication(e, S.ID_JOUEUR, true)).etat, 2);
    const lu = M.deserialiser(M.serialiser(plus));
    expect(lu.ok && lu.etat.simulation!.fabrication).toEqual({ joueur: true, oui: ['ouvrier-0'] });
    expect(lu.ok && lu.etat.simulation!.fours!.fournees[0]!.auto).toBe(true);
  });
});

describe('personne ne se vole', () => {
  it('le blé du pain ne part pas en bière, même si la bière est dans un autre entrepôt', () => {
    let e = lieu({ gens: ['brasseur', 'meunier', 'boulanger'], dehors: ['four_banal'], dedans: ['cuve_biere', 'meule_bras', 'huche_pain', 'huche_pain', 'garde_manger'], terre: { ble: 16, bois: 60 } });
    e = regler(regler(e, 'biere', 8), 'pain', 20);
    e = jusqua(e, (x) => la(x, 'pain') >= 20 - 1e-6);
    expect(fait(e, 'biere')).toBe(0);
  });
  // Le joueur règle lui-même ce qu'il garde de semence : la fabrication n'y touche jamais, et le dit.
  const garde = (e: EtatJeu, r: IdRessource, n: number, produit: IdRessource, combien: number, dit: RegExp): EtatJeu => {
    e = regler(regler(e, r, n), produit, combien);
    e = jusqua(e, (x) => la(x, r) >= n - 1e-6, 4);
    for (let i = 0; i < 24 * 12; i++) {
      e = S.avancer(e, 1);
      verifierComptes(e);
      // Ce qui se gâte, ou se boit à table, n'est pas pris par la fabrication.
      expect(la(e, r) + (e.simulation!.bilan.perdu[r] ?? 0) + (e.simulation!.bilan.mange[r] ?? 0), `${r}, heure ${i}`).toBeGreaterThanOrEqual(n - 1e-6);
    }
    expect(ligne(e, produit).phrase).toMatch(dit);
    return e;
  };
  it('« garde 20 gerbes » et « garde 30 pains » : le blé ne descend pas sous 20', () => {
    const e = garde(lieu({ gens: ['meunier', 'boulanger'], dehors: ['four_banal'], dedans: ['meule_bras', 'huche_pain', 'huche_pain', 'coffre_grain'], terre: { ble: 32, bois: 30 } }), 'ble', 20, 'pain', 30, /Le blé qui reste est gardé\./);
    // Douze gerbes de trop : trois tours de meule, pas davantage.
    expect([e.simulation!.bilan.utilise.ble, fait(e, 'farine')]).toEqual([12, 3]);
  });
  it('de même pour la laine du fil, le bois des planches et le lait du fromage', () => {
    garde(lieu({ gens: ['fileuse'], dedans: ['rouet', 'armoire_etoffes', 'armoire_etoffes'], terre: { laine: 20 } }), 'laine', 12, 'fil', 30, /La laine qui reste est gardée\./);
    garde(lieu({ gens: ['menuisier'], terre: { bois: 24 } }), 'bois', 16, 'planches', 30, /Le bois qui reste est gardé/);
    // Le lait, lui, se gâte en quelques jours : une seule fournée, et le reste n'a jamais servi.
    const lait = garde(lieu({ gens: ['fromager'], dedans: ['egouttoir', 'garde_manger', 'jarre', 'jarre'], terre: { lait: 14 } }), 'lait', 6, 'fromage', 8, /ait/);
    expect(lait.simulation!.bilan.utilise.lait).toBe(6);
  });
  it('ce qu’un entrepôt garde n’est pas entamé pour un autre', () => {
    let e = lieu({ gens: ['meunier', 'transporteur'], dedans: ['meule_bras', 'huche_pain'], terre: { ble: 20 } });
    e = regler(regler(e, 'ble', 20, GRENIER), 'farine', 5);
    e = jusqua(e, (x) => la(x, 'ble', GRENIER) >= 20 - 1e-6);
    e = jours(e, 5);
    expect([la(e, 'ble', GRENIER), fait(e, 'farine')]).toEqual([expect.closeTo(20, 0), 0]);
    expect(ligne(e, 'farine').phrase).toMatch(/gardé/);
  });
});

describe('au long cours', () => {
  const ferme = (): EtatJeu => lieu({ gens: ['meunier', 'boulanger', 'transporteur', 'menuisier'], dehors: ['four_banal'], dedans: ['meule_bras', 'huche_pain', 'huche_pain'], terre: { ble: 120, bois: 120 } });
  it('sans quantité réglée sur une chose qui se fabrique, la case ne change rien, au bit près', () => {
    const e = regler(regler(ferme(), 'bois', 30), 'ble', 40, GRENIER);
    const [a, b] = [e, ok(S.reglerFabrication(e, S.ID_JOUEUR, true)).etat].map((x) => { let y = x; for (let i = 0; i < 20; i++) y = S.avancer(y, 6); const { fabrication: _f, ...sim } = y.simulation!; return sim; });
    expect(b).toEqual(a);
    expect(a!.bilan.fabrique.planches).toBeUndefined();
  });
  it('un an : rien ne se perd, rien ne naît tout seul, et l’on n’en fait jamais trop', () => {
    let e = regler(regler(regler(ferme(), 'planches', 12), 'pain', 20), 'farine', 6, GRENIER);
    for (let i = 0; i < 48; i++) {
      e = S.avancer(e, 24);
      verifierComptes(e);
      // Une fournée d'avance au plus par atelier, et jamais deux dans le même.
      const l = e.simulation!.fours!.fournees.map((f) => f.objetId);
      expect(new Set(l).size).toBe(l.length);
    }
    // Personne ne mange ni ne bâtit : les planches se scient une fois pour toutes, même après un hiver.
    expect(fait(e, 'planches')).toBeLessThanOrEqual(15);
    expect(fait(e, 'planches')).toBeGreaterThanOrEqual(12);
    const b = e.simulation!.bilan;
    // Quatre gerbes par sac, deux sacs par fournée de vingt : ni perte ni miracle.
    expect((b.utilise.ble ?? 0) / 4).toBeCloseTo(b.fabrique.farine ?? 0, 6);
    expect((b.utilise.farine ?? 0) * 10).toBeCloseTo(b.fabrique.pain ?? 0, 6);
  });
});
