import { describe, expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import { BIJOUX, type IdBijou, IDS_BIJOUX, SORTES_BIJOUX } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutBijou, coutRessource } from '../../src/economie';
import { ALIX, unFoyer, uneVieilleFamille } from '../../src/jeu/banc/domaine';
import { auRang, regler, unVillage, village } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { sorteDuGage } from '../../src/simulation/prets-etat';
import { MARCHAND } from '../../src/simulation/donnees/commerce';
import { RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { COUR } from '../../src/simulation/donnees/lignee';
import { BIJOUX_CHEZ_SOI } from '../../src/simulation/donnees/roles';
import { BONHEUR } from '../../src/simulation/donnees/village';
import { ouvrir } from '../../src/simulation/monde';
import { estimeDesBijoux } from '../../src/simulation/roles';
import { avecSim, donner, ferme, nourrir } from './ferme';
import { brancher, ok, pret, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Les bijoux (chapitre 6) : l'établi de l'orfèvre, l'estime, les cadeaux, la dot, les garanties, la succession et la vente. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
const f = ferme({ graine: 1 });
const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
const poses = [['etabli_orfevre', 1.4, 3.2], ['coffre', 4, 4], ['foyer', 3, 1.8]] as const;
const base = ok(S.activerRoles(ok(S.activerMobilier(nourrir(f, pret(poses.reduce((e, [type, x, y]) => ok(M.poserMeuble(e, { type, point: { x: c.x + x, y: c.y + y }, angle: 0 })).etat, f.e))))).etat)).etat;
const objet = (e: EtatJeu, type: string): string => e.meubles.find((x) => x.type === type)!.id;
const sait = (e: EtatJeu, m: IdMetier): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, [m]: 1 } })) });
const parTerre = (e: EtatJeu, r: IdRessource, q: number): EtatJeu => donner(e, r, q, { x: c.x + 7, y: c.y + 3 });
const auCoffre = (e: EtatJeu, contenu: S.Contenu): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === objet(e, 'coffre') ? { ...s, contenu: { ...s.contenu, ...contenu } } : s)) });
/** Près de celui qui joue, dans n'importe quel pays. */
const jai = (e: EtatJeu, r: IdRessource, q: number): EtatJeu => { const p = e.simulation!.personnes[0]!; return donner(e, r, q, { x: Math.round(p.x) + 2, y: Math.round(p.y) + 1 }); };
const enTout = (e: EtatJeu, r: IdRessource): number => [...e.simulation!.stocks.map((s) => s.contenu), ...e.simulation!.personnes.map((p) => p.porte)].reduce((n, x) => n + (x[r] ?? 0), 0);
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
const RECETTES = { bijoux_argent: 'anneau_argent', bijoux: 'bijou_lapis', bijoux_emeraude: 'bijou_emeraude', bijoux_diamant: 'bijou_diamant' } as const satisfies Record<IdBijou, S.IdRecetteFour>;

describe('faire un bijou', () => {
  it('l’atelier suit la recette qui fixe le prix, à dix heures par jour ; ni mithril ni runite', () => {
    for (const r of IDS_BIJOUX) {
      const [four, prix] = [RECETTES_FOUR[RECETTES[r]], BIJOUX[r]];
      expect([four.materiaux, four.produit, four.ouvrage]).toEqual([prix.materiaux, { ressource: r, quantite: prix.produit }, prix.jours * 10]);
      expect(Object.keys(four.materiaux).some((x) => /mithril|runite/.test(x))).toBe(false);
    }
    expect(IDS_BIJOUX.map((r) => Math.round(coutRessource(r)))).toEqual([85, 290, 420, 670]);
    expect((Object.keys(SORTES_BIJOUX) as (keyof typeof SORTES_BIJOUX)[]).map((s) => Math.round(coutBijou(s).total))).toEqual([85, 290, 420, 670]);
  });
  it.each(IDS_BIJOUX)('sur ordre d’un orfèvre : %s, qui se range au coffre', (r) => {
    const four = RECETTES_FOUR[RECETTES[r]];
    let e = sait(base, 'orfevre');
    for (const [x, q] of Object.entries(four.materiaux)) e = parTerre(e, x as IdRessource, q);
    e = ok(S.lancerFournee(e, { objetId: objet(e, 'etabli_orfevre'), recette: RECETTES[r] })).etat;
    e = ok(S.menerFournee(e, S.lireFours(e)!.fours[0]!.fournee!.id)).etat;
    for (let h = 0; h < 24 * 14 && !S.lireBijoux(e).length; h++) { e = S.avancer(e, 1); verifierComptes(e); }
    expect(e.simulation!.bilan.fabrique[r]).toBe(1);
    for (const [x, q] of Object.entries(four.materiaux)) expect(e.simulation!.bilan.utilise[x as IdRessource]).toBe(q);
    for (let h = 0; h < 72 && !(e.simulation!.stocks.find((s) => s.objetId === objet(e, 'coffre'))?.contenu[r]); h++) e = S.avancer(e, 1);
    expect(e.simulation!.stocks.find((s) => s.objetId === objet(e, 'coffre'))!.contenu[r]).toBe(1);
  });
  it('il faut un orfèvre ; et rien ne commence sans un ordre', () => {
    const e = parTerre(parTerre(base, 'argent', 3), 'or', 3);
    expect(refus(S.lancerFournee(e, { objetId: objet(e, 'etabli_orfevre'), recette: 'anneau_argent' }))).toBe('Il faut un orfèvre pour cet ouvrage : engage-en un, ou prends une leçon.');
    const x = S.avancer(sait(e, 'orfevre'), 24 * 3);
    expect([enTout(x, 'argent'), enTout(x, 'or'), S.lireBijoux(x)]).toEqual([3, 3, []]);
  });
});

describe('l’estime', () => {
  it('seuls les bijoux rangés chez soi comptent, chacun selon sa sorte, jusqu’à un dixième de point par jour', () => {
    const de = (e: EtatJeu): number => estimeDesBijoux(ouvrir(e));
    expect([de(base), de(parTerre(base, 'bijoux_diamant', 1))]).toEqual([0, 0]);
    for (const r of IDS_BIJOUX) expect(de(auCoffre(base, { [r]: 1 }))).toBeCloseTo(BIJOUX_CHEZ_SOI.par[r], 9);
    expect(de(auCoffre(base, { bijoux: 2, bijoux_argent: 1 }))).toBeCloseTo(0.05, 9);
    expect(de(auCoffre(base, { bijoux_diamant: 5 }))).toBe(BIJOUX_CHEZ_SOI.max);
  });
});

describe('offrir à une famille', () => {
  const v = regler(unVillage(1), { bonheur: 20, toit: 0 });
  const id = v.simulation!.familles!.familles.find((x) => x.compte)!.id;
  const compte = (e: EtatJeu): S.CompteFamille => e.simulation!.familles!.familles.find((x) => x.id === id)!.compte!;
  const sans = avecSim(v, { stocks: v.simulation!.stocks.map((s) => ({ ...s, contenu: s.genre === 'foyer' ? s.contenu : {} })) });
  it('sans rien choisir : l’anneau d’argent part quand on n’a pas ce qu’ils aiment ; jamais un bijou plus cher', () => {
    expect(refus(S.offrirCadeau(jai(sans, 'bijoux_diamant', 1), id))).toMatch(/^Il te faut /);
    const e = jai(jai(sans, 'bijoux_argent', 1), 'bijoux_diamant', 1);
    expect(S.lireFamilles(e)!.familles.find((x) => x.id === id)!.compte!.cadeau).toEqual({ quoi: 'un anneau d’argent' });
    const x = ok(S.offrirCadeau(e, id)).etat;
    expect([enTout(x, 'bijoux_argent'), enTout(x, 'bijoux_diamant')]).toEqual([0, 1]);
    expect(compte(x)).toMatchObject({ bonheur: 20 + 2 * BONHEUR.cadeau, aime: true });
    expect(compte(x).fois).toBeUndefined();
  });
  it.each([['bijoux_argent', 2], ['bijoux', 3], ['bijoux_emeraude', 4], ['bijoux_diamant', 5]] as const)('au choix, %s compte %i fois, au cœur et au village', (r, fois) => {
    const e = jai(sans, r, 1);
    const x = ok(S.offrirCadeau(e, id, r)).etat;
    expect(compte(x).bonheur).toBe(20 + fois * BONHEUR.cadeau);
    expect(village(x).estime).toBeGreaterThan(village(e).estime);
    expect(village(x).livre.recu - village(e).livre.recu).toBeCloseTo(coutRessource(r), 6);
    expect(S.lireFamilles(x)!.familles.find((y) => y.id === id)!.compte!.causes.find((y) => y.quoi.startsWith('Ton cadeau'))!.points).toBe(fois * BONHEUR.cadeau);
    expect(relu(x).simulation!.familles).toEqual(x.simulation!.familles);
    expect(refus(S.offrirCadeau(jai(x, r, 1), id, r))).toMatch(/dernier cadeau/);
    expect(refus(S.offrirCadeau(sans, id, r))).toMatch(/^Tu n’as pas d/);
    expect([enTout(x, r), x.simulation!.bilan.vendu[r]]).toEqual([0, 1]);
  });
});

describe('la cour', () => {
  it('sans rien choisir, l’anneau ne part qu’en dernier, après le panier de vivres, et l’on sait d’avance ce qui partira', () => {
    const e = unFoyer();
    const vide = avecSim(e, { stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: s.genre === 'foyer' ? s.contenu : {} })) });
    expect(S.lirePromis(jai(vide, 'bijoux_diamant', 1), ALIX)!.offrir.possible).toBe(false);
    const anneau = jai(vide, 'bijoux_argent', 1);
    expect(S.lirePromis(anneau, ALIX)!.offrir).toEqual({ possible: true, dit: 'un anneau d’argent' });
    const vivres = jai(anneau, 'pain', 30);
    expect(S.lirePromis(vivres, ALIX)!.offrir).toEqual({ possible: true, dit: 'un panier de vivres' });
    expect(enTout(ok(S.offrirA(vivres, ALIX)).etat, 'bijoux_argent')).toBe(1);
  });
  it('un bijou choisi plaît plus que ce qu’elle aime, selon sa sorte, et il n’en part qu’un', () => {
    const e = unFoyer();
    const b = S.lirePromis(e, ALIX)!.barre;
    for (const r of IDS_BIJOUX) {
      const avec = jai(e, r, 2);
      const x = ok(S.offrirA(avec, ALIX, r)).etat;
      expect(S.lirePromis(x, ALIX)!.barre).toBe(Math.min(100, b + COUR.bijoux[r]));
      expect([enTout(x, r), (x.simulation!.bilan.utilise[r] ?? 0)]).toEqual([1, 1]);
      expect(refus(S.offrirA(x, ALIX, r))).toMatch(/dernier cadeau/);
    }
    expect(refus(S.offrirA(e, ALIX, 'bijoux'))).toBe('Tu n’as pas de bijou au lapis-lazuli à donner.');
    expect(S.lireBijoux(jai(e, 'bijoux_diamant', 2))).toEqual([{ ressource: 'bijoux_diamant', nom: 'un bijou au diamant', libres: 2, engages: 0, valeur: 670, bonheur: 50, cour: 30 }]);
  });
});

describe('la dot et la succession', () => {
  it('un bijou seul, ou avec des pièces ; la chronique s’en souvient', () => {
    const e = jai(uneVieilleFamille(), 'bijoux_emeraude', 1);
    const r = ok(S.doter(e, 'enfant-2', 0, 'bijoux_emeraude'));
    expect(r.avis).toMatch(/part se marier dans un autre pays, avec un bijou à l’émeraude\.$/);
    expect([r.etat.simulation!.pieces, enTout(r.etat, 'bijoux_emeraude'), r.etat.simulation!.bilan.utilise.bijoux_emeraude]).toEqual([e.simulation!.pieces, 0, 1]);
    const deux = ok(S.doter(e, 'enfant-2', 50, 'bijoux_emeraude')).etat;
    expect(e.simulation!.pieces - deux.simulation!.pieces).toBe(50);
    expect(JSON.stringify(S.lireChronique(relu(deux)))).toContain('part se marier, avec 50 pièces et un bijou à l’émeraude.');
    expect(refus(S.doter(e, 'enfant-2', 0, 'bijoux_diamant'))).toBe('Tu n’as pas de bijou au diamant à donner.');
  });
  it('quand un enfant prend la suite, les bijoux restent à la maison', () => {
    const e = jai(jai(uneVieilleFamille(), 'bijoux', 2), 'bijoux_diamant', 1);
    const x = ok(S.passerLaMain(ok(S.choisirHeritier(e, 'enfant-2')).etat)).etat;
    expect([enTout(x, 'bijoux'), enTout(x, 'bijoux_diamant')]).toEqual([2, 1]);
    expect(S.lireBijoux(x).map((b) => b.libres)).toEqual([2, 1]);
  });
});

describe('en garantie d’un prêt', () => {
  const pays = avecSim(auRang(jai(jai(uneVieilleFamille(), 'bijoux', 2), 'bijoux_argent', 1), 2, 8), { pieces: 100 });
  const gages = (e: EtatJeu): readonly S.VueGage[] => S.lirePrets(e)!.gages.filter((g) => g.genre === 'bijou');
  const engage = ok(S.emprunter(pays, 'suzerain', 250, ['bijou/bijoux/1'])).etat;
  it('un bijou par ligne, à sa valeur ; engagé, il ne se vend, ne s’offre et ne se donne plus', () => {
    expect(gages(pays).map((g) => [g.cle, g.nom, g.valeur])).toEqual([['bijou/bijoux_argent/1', 'Anneau d’argent', 85], ['bijou/bijoux/1', 'Bijou au lapis-lazuli', 290], ['bijou/bijoux/2', 'Bijou au lapis-lazuli', 290]]);
    expect(gages(engage).map((g) => g.cle)).toEqual(['bijou/bijoux_argent/1', 'bijou/bijoux/2']);
    expect(S.lireBijoux(engage).find((b) => b.ressource === 'bijoux')).toMatchObject({ libres: 1, engages: 1 });
    expect(S.lireCommerce(engage)?.vendre.find((o) => o.ressource === 'bijoux')?.quantite ?? 1).toBe(1);
    const tous = ok(S.emprunter(engage, 'suzerain', 250, ['bijou/bijoux/2'])).etat;
    expect(refus(S.doter(tous, 'enfant-2', 0, 'bijoux'))).toBe('Tu n’as pas de bijou au lapis-lazuli à donner.');
    expect(S.toucheAuGage(tous, avecSim(tous, { stocks: tous.simulation!.stocks.map((s) => { const { bijoux: _b, ...reste } = s.contenu; return { ...s, contenu: reste }; }) }))).toMatch(/garantie/);
    expect(S.toucheAuGage(tous, avecSim(tous, { stocks: tous.simulation!.stocks.map((s) => { const { bijoux_argent: _b, ...reste } = s.contenu; return { ...s, contenu: reste }; }) }))).toBeNull();
    expect(relu(tous).simulation!.prets).toEqual(tous.simulation!.prets);
  });
  it('dette non rendue : il prend ce bijou-là, rend la différence, et ne touche pas à celui d’un autre prêt', () => {
    let e = S.avancer(engage, 24 * 3 + 1);
    expect(e.simulation!.prets!.liste).toHaveLength(1);
    e = ok(S.emprunter(e, 'suzerain', 100, ['bijou/bijoux/2'])).etat;
    e = avecSim(e, { pieces: 0, prets: { ...e.simulation!.prets!, liste: e.simulation!.prets!.liste.map((p) => ({ ...p, fin: e.simulation!.pas })) } });
    const x = S.avancer(e, 24);
    expect(x.simulation!.prets!.dit!.quoi).toMatch(/a pris ta garantie, un bijou au lapis-lazuli, et te rend \d+ pièces?\.$/);
    expect(enTout(x, 'bijoux')).toBe(1);
    expect(x.simulation!.bilan.vendu.bijoux).toBe(1);
    expect(x.simulation!.prets!.demandes.length + x.simulation!.prets!.liste.length).toBe(1);
    expect(S.lireBijoux(x).find((b) => b.ressource === 'bijoux')).toMatchObject({ libres: 0, engages: 1 });
  });
  it('une garantie illisible est laissée, sans erreur', () => {
    expect(['bijoux/1', 'bijoux_diamant/12'].map(sorteDuGage)).toEqual(['bijoux', 'bijoux_diamant']);
    expect(['bijoux', 'bijoux/0', 'or/1', 'bijoux/1/2', '', 'toString/1'].map(sorteDuGage)).toEqual([null, null, null, null, null, null]);
  });
});

describe('la vente', () => {
  const quandIlVient = (e: EtatJeu): EtatJeu => { for (let h = 0; h < 24 * 14 && e.simulation!.personnes.find((p) => p.etal)?.etal?.etape !== 'tenir'; h++) e = S.avancer(e, 1); return e; };
  it('la marchandise la plus chère pour son poids ; le marchand vient avec de quoi payer le plus beau', () => {
    for (const r of IDS_BIJOUX) expect(S.ilAchete(r)).toBe(true);
    const visites = ok(S.activerVisiteurs(base)).etat;
    expect(S.lireCommerce(visites)!.bourse).toBe(MARCHAND.bourse);
    const e = quandIlVient(parTerre(visites, 'bijoux_diamant', 2));
    const p = e.simulation!.personnes.find((x) => x.etal)!;
    const prix = Math.floor(coutRessource('bijoux_diamant') * MARCHAND.achat);
    expect(p.etal!.bourse).toBeGreaterThanOrEqual(prix);
    const la = avecSim(e, { personnes: e.simulation!.personnes.map((x, i) => (i ? x : { ...x, x: p.x + 1, y: p.y + 1 })) });
    expect(refus(S.echanger(la, { bijoux_diamant: 2 }, {}))).toMatch(/dans sa bourse/);
    const x = ok(S.echanger(la, { bijoux_diamant: 1 }, {})).etat;
    expect(x.simulation!.pieces - la.simulation!.pieces).toBe(prix);
    expect(quandIlVient(visites).simulation!.personnes.find((q) => q.etal)!.etal!.bourse).toBe(MARCHAND.bourse);
  });
});
