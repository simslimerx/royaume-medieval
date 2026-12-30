import { describe, expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import { TRANSFORMATIONS } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { type P, auJour, avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheFour } from '../../src/jeu/interface/fours';
import { Vie, ouvrageDe } from '../../src/jeu/moteur/vie';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { essayerRecette } from '../../src/simulation/cuisine';
import { type IdRecetteFour, RECETTES_FOUR, type RecetteFour } from '../../src/simulation/donnees/fours';
import { gardeDe } from '../../src/simulation/garde-manger';
import { ouvrir } from '../../src/simulation/monde';
import { seFabrique } from '../../src/simulation/production';
import { brancher, ok } from './joueur';
import { verifierComptes } from './verifier';

/** Les serres (chapitre 6) : des légumes et des herbes en toute saison, avec ou sans feu, et jamais sans un ordre. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
type Contenu = Partial<Record<IdRessource, number>>;
const D = domaine();
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
/** Le cœur de l'hiver : il gèle, et rien ne pousse aux champs. */
const HIVER = 41;
function lieu(type: string, gens: readonly IdMetier[], terre: Contenu, jour = HIVER): EtatJeu {
  let e = sansSouci(vider(auJour(D.e, jour, 7)));
  e = ok(M.poserExterieur(e, { type, point: p(32, 20) })).etat;
  e = donner(batiTout(e), 'outils', 6, p(10, 13));
  gens.forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  (Object.entries(terre) as [IdRessource, number][]).forEach(([r, q], i) => { e = epandre(e, r, q, p(17, 15 + i * 3), 24); });
  return e;
}
const serre = (e: EtatJeu): S.VueFour => S.lireFours(e)!.fours.find((f) => f.type.endsWith('_serre'))!;
const fait = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.fabrique[r] ?? 0;
/** Une culture menée jusqu'au bout ; jours qu'elle a pris. */
function cultiver(recette: IdRecetteFour, gens: readonly IdMetier[]): { e: EtatJeu; jours: number } {
  const r: RecetteFour = RECETTES_FOUR[recette];
  const e0 = lieu(r.atelier, gens, { ...r.materiaux, ...(r.chaleur && { charbon: r.chaleur / 2 }) });
  expect(M.climatDe(e0).gel).toBeGreaterThan(0.5);
  let e = ok(S.lancerFournee(e0, { objetId: serre(e0).objetId, recette })).etat;
  for (let h = 0; h < 24 * 20; h++) { if (!serre(e).fournee) return { e, jours: h / 24 }; e = S.avancer(e, 1); verifierComptes(e); }
  throw new Error(JSON.stringify(serre(e).fournee));
}

describe('sous la serre', () => {
  it('les légumes chauffés suivent la recette qui fixe leur prix ; la grande donne trois fois plus, pour deux fois et demie l’ouvrage', () => {
    const prix = TRANSFORMATIONS.legumes_serre;
    const heures = (r: RecetteFour): number => r.ouvrage + r.visites * r.visite + r.sortir;
    const petite: RecetteFour = RECETTES_FOUR.serre_legumes_feu;
    const k = petite.produit.quantite / prix.produit;
    expect([petite.materiaux.graines_plants, petite.chaleur, heures(petite)]).toEqual([prix.materiaux.graines_plants! * k, prix.materiaux.charbon! * k * 2, prix.jours * k * 10]);
    for (const quoi of ['legumes', 'legumes_feu', 'herbes'] as const) {
      const [a, b]: RecetteFour[] = [RECETTES_FOUR[`serre_${quoi}`], RECETTES_FOUR[`grande_${quoi}`]];
      expect([b!.produit.quantite, b!.materiaux.graines_plants, b!.chaleur, heures(b!), b!.cuisson]).toEqual([a!.produit.quantite * 3, a!.materiaux.graines_plants! * 3, a!.chaleur * 3, heures(a!) * 2.5, a!.cuisson]);
    }
  });
  it.each([['serre_legumes', 'legumes_serre', 8, 6, 12], ['serre_legumes_feu', 'legumes_serre', 8, 6, 8], ['serre_herbes', 'legumes', 4, 3, 12], ['grande_legumes_feu', 'legumes_serre', 24, 18, 8]] as const)('« %s », au cœur de l’hiver : le gel n’y prend rien', (recette, produit, avecLui, sansLui, attente) => {
    const { e, jours } = cultiver(recette, ['jardinier']);
    expect(fait(e, produit)).toBe(avecLui);
    expect(jours).toBeGreaterThan(attente);
    expect(jours).toBeLessThan(attente + 4);
    expect(fait(cultiver(recette, ['paysan']).e, produit)).toBe(sansLui);
  });
  it('les herbes sont reconnues au garde-manger, et servent au ragoût', () => {
    const { e } = cultiver('serre_herbes', ['jardinier']);
    expect(gardeDe(ouvrir(e)).herbes).toBeCloseTo(S.quantiteDe(e, 'legumes'), 6);
  });
  it('rien n’y commence sans un ordre, même avec un jardinier : une serre posée pour le décor ne prend ni graines ni charbon', () => {
    let e = lieu('petite_serre', ['jardinier'], { graines_plants: 20, charbon: 10 }, 60);
    for (let i = 0; i < 12; i++) e = S.avancer(e, 6);
    expect(serre(e).fournee).toBeUndefined();
    const { utilise, brule } = e.simulation!.bilan;
    expect([utilise.graines_plants, brule.charbon, S.quantiteDe(e, 'charbon')]).toEqual([undefined, undefined, 10]);
  });
  it('« garder des légumes » ne fait jamais pousser d’herbes ; « garder des légumes de serre » en fait pousser', () => {
    expect([seFabrique('legumes'), seFabrique('legumes_serre')]).toEqual([false, true]);
  });
  it('la fiche se lit avec les mots d’un jardin', () => {
    let e = lieu('petite_serre', ['jardinier'], { graines_plants: 4 });
    expect(ficheFour(e, serre(e).objetId)!.lignes.map((l) => l.nom)).toEqual(['Légumes', 'Légumes, serre chauffée', 'Herbes', 'Aller à côté']);
    e = ok(S.lancerFournee(e, { objetId: serre(e).objetId, recette: 'serre_legumes' })).etat;
    for (let i = 0; i < 60 && serre(e).etat !== 'cuire'; i++) e = S.avancer(e, 1);
    expect(serre(e).fournee!.phrase).toBe('Ça pousse : encore 12 jours.');
  });
  it('une ancienne serre de décor garde son jardin jusqu’au premier semis ; ensuite, vide, elle montre sa terre, et la partie relue s’en souvient', () => {
    // Bâtie avant que l'on cultive : rien n'est inscrit.
    const e0 = lieu('petite_serre', ['jardinier'], { graines_plants: 4 });
    const ancien = avecSim(e0, { fours: { fournees: [] } });
    const id = serre(ancien).objetId;
    const dessin = (e: EtatJeu): string | undefined => { const v = new Vie(); v.suivre(e, 0, 0); return v.ouvrages.get(id)?.atelier; };
    expect([serre(ancien).cultivee, dessin(ancien)]).toEqual([undefined, undefined]);
    // On y porte des graines, puis on renonce : toujours le même jardin.
    const lance = ok(S.lancerFournee(ancien, { objetId: id, recette: 'serre_legumes' })).etat;
    expect(dessin(lance)).toBeUndefined();
    let e = lance;
    for (let i = 0; i < 60 && serre(e).etat !== 'cuire'; i++) e = S.avancer(e, 1);
    expect([serre(e).cultivee, dessin(e)]).toEqual([true, 'cuire']);
    for (let i = 0; i < 24 * 16 && serre(e).fournee; i++) e = S.avancer(e, 1);
    expect([serre(e).etat, dessin(e)]).toEqual(['vide', 'vide']);
    const relu = M.deserialiser(M.serialiser(e));
    expect(relu.ok && relu.etat.simulation!.fours).toEqual(e.simulation!.fours);
  });
  it('une serre neuve montre sa terre dès qu’elle est bâtie ; un autre ouvrage n’inscrit rien', () => {
    let e = sansSouci(vider(auJour(D.e, 60, 7)));
    e = ok(M.poserExterieur(e, { type: 'petite_serre', point: p(32, 20) })).etat;
    e = engagerA(donner(e, 'outils', 6, p(10, 13)), 'charpentier', p(30, 24), 0);
    e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
    for (const [i, [r, q]] of ([['verre', 9], ['planches', 16], ['pierre', 10], ['clous', 3], ['graines_plants', 4]] as const).entries()) e = epandre(e, r, q, p(28 + i * 2, 25), 24);
    expect(e.simulation!.fours!.cultivees).toBeUndefined();
    for (let i = 0; i < 24 * 20 && !S.estFait(e, e.exterieurs.at(-1)!.id); i++) e = S.avancer(e, 1);
    expect(e.simulation!.fours!.cultivees).toEqual([e.exterieurs.at(-1)!.id]);
  });
  it('à l’écran : la terre nue, puis cela pousse, et la serre chauffée luit', () => {
    const vue = (etape: string, avancement: number, recette = 'serre_legumes'): unknown => ouvrageDe({ type: 'petite_serre', etat: etape, fournee: { recette, etape, avancement, matieres: [], sort: { ressource: 'legumes_serre' } } });
    expect(vue('cuire', 0.1)).toEqual({ atelier: 'cuire', avance: 0.25, contenu: 'legumes_serre' });
    expect(vue('cuire', 0.8, 'serre_legumes_feu')).toEqual({ atelier: 'cuire', avance: 0.75, contenu: 'feu' });
    expect(vue('charger', 1)).toMatchObject({ atelier: 'charger' });
  });
});

describe('à table', () => {
  it('le cuisinier fait sa soupe avec des légumes de serre, et les prend avant les autres', () => {
    const { e: brut } = { e: lieu('petite_serre', ['cuisinier'], {}) };
    let e = ok(M.poserMeuble(brut, { type: 'foyer', point: p(9, 6), angle: 0 })).etat;
    e = batiTout(e);
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.genre === 'foyer' ? { ...s, contenu: { bois: 8 } } : s)) });
    const plat = (terre: Contenu): unknown => {
      let x = e;
      for (const [r, q] of Object.entries(terre) as [IdRessource, number][]) x = donner(x, r, q, p(9, 13));
      const m = ouvrir(x);
      const y = essayerRecette(m, m.sim.personnes[0]!, 'soupe', 2);
      return 'raison' in y ? y.raison : y.prises.map((z) => z.ingredient);
    };
    expect(plat({ legumes_serre: 10 })).toEqual(['legumes_serre']);
    expect(plat({ legumes_serre: 10, legumes: 10 })).toEqual(['legumes_serre']);
    expect(plat({ legumes: 10 })).toEqual(['legume']);
    expect(plat({})).toMatch(/Il manque des légumes près du feu/);
  });
});
