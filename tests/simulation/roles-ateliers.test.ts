import { describe, expect, it, vi } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import type { IdMetier } from '../../src/donnees/metiers';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { RECETTES_FOUR, type RecetteFour } from '../../src/simulation/donnees/fours';
import { coutRessource } from '../../src/economie';
import { unVillage } from '../../src/jeu/banc/village';
import { OFFRIR } from '../../src/simulation/donnees/village';
import { selsDe } from '../../src/simulation/lieux';
import { brancher, depart, ok, pret, refus } from './joueur';
import { avecSim, donner, ferme, nourrir } from './ferme';
import { verifierComptes } from './verifier';

/** Clous, marbre poli, tissu de fil, tapisserie ; et le sel du bord de mer. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
type Contenu = Partial<Record<IdRessource, number>>;
function lieu(): { e: EtatJeu; c: { x: number; y: number } } {
  const f = ferme({ graine: 1 });
  const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
  let e = f.e;
  for (const [type, x, y, angle] of [['metier_tapisserie', 1.4, 3.2, 0], ['metier_tisser', 4, 4, 0], ['enclume', 2.4, 1.2, 0]] as const) e = ok(M.poserMeuble(e, { type, point: { x: c.x + x, y: c.y + y }, angle })).etat;
  e = ok(M.poserExterieur(e, { type: 'banc_polisseur', point: { x: f.o.x + f.l + 10, y: f.o.y + 21 } })).etat;
  return { e: ok(S.activerRoles(ok(S.activerMobilier(nourrir(f, pret(e)))).etat)).etat, c };
}
const l = lieu();
const objet = (e: EtatJeu, type: string): string => [...e.exterieurs, ...e.meubles].find((x) => x.type === type)!.id;
const metier = (e: EtatJeu, m: IdMetier): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, [m]: 1 } })) });
const donnerTout = (e: EtatJeu, c: Contenu): EtatJeu => (Object.entries(c) as [IdRessource, number][]).reduce((x, [r, q], i) => donner(x, r, q, { x: l.c.x + 7 + (i % 3), y: l.c.y + 3 + i }), e);
function jusqua(e: EtatJeu, fin: (e: EtatJeu) => boolean, max = 24 * 14): EtatJeu {
  for (let i = 0; i < max; i++) { if (fin(e)) return e; e = S.avancer(e, 1); verifierComptes(e); }
  throw new Error(`jamais fini : ${JSON.stringify(S.lireFours(e)!.fours.map((x) => [x.type, x.fournee?.phrase, x.fournee?.raison]))}`);
}

describe('les ateliers', () => {
  it('ils suivent la recette qui fixe le prix, et ne créent pas de richesse gratuite', () => {
    const valeur = (c: Contenu): number => (Object.entries(c) as [IdRessource, number][]).reduce((s, [r, q]) => s + q * coutRessource(r), 0);
    for (const id of ['clous', 'marbre_poli', 'tissu_fil'] as const) {
      const r: RecetteFour = RECETTES_FOUR[id];
      const entre = valeur(r.materiaux) + r.chaleur * coutRessource('charbon_bois');
      expect(r.produit.quantite * coutRessource(r.produit.ressource) / entre, id).toBeGreaterThan(1);
    }
  });
  it.each([
    ['enclume', 'clous', { fer: 2, charbon_bois: 4 }, 'clous', 'forgeron', 12, 9], ['banc_polisseur', 'marbre_poli', { marbre: 2 }, 'marbre_poli', 'marbrier', 4, 3], ['metier_tisser', 'tissu_fil', { fil: 4 }, 'tissu', 'tisserand', 4, 3],
  ] as const)('%s : %s', (type, recette, met, donne, m, avec, sans) => {
    for (const [connait, attendu] of [[true, avec], [false, sans]] as const) {
      const e0 = donnerTout(connait ? metier(l.e, m) : l.e, met);
      const e = ok(S.lancerFournee(e0, { objetId: objet(e0, type), recette })).etat;
      const fini = jusqua(ok(S.menerFournee(e, S.lireFours(e)!.fours.find((x) => x.type === type)!.fournee!.id)).etat, (x) => (x.simulation!.bilan.fabrique[donne] ?? 0) > 0);
      expect(fini.simulation!.bilan.fabrique[donne]).toBe(attendu);
    }
  });
  it('la tapisserie devient un meuble, sous le toit : elle se pose, et vaut son prix ; elle ne se commande pas', () => {
    const e0 = donnerTout(metier(l.e, 'tapissier'), { fil: 10, teinture: 2 });
    const e = ok(S.lancerFournee(e0, { objetId: objet(e0, 'metier_tapisserie'), recette: 'tapisserie' })).etat;
    const fini = jusqua(e, (x) => !!S.reserveDeMeubles(x)?.meubles.length);
    const [t] = S.reserveDeMeubles(fini)!.meubles;
    expect(t).toMatchObject({ type: 'tapisserie', nom: 'Tapisserie', qualite: 1 });
    expect(t!.prix).toBeGreaterThan(40);
    expect(S.lireFours(fini)!.fours.find((x) => x.type === 'metier_tapisserie')!.fournee).toBeUndefined();
    const relu = M.deserialiser(M.serialiser(fini));
    expect(relu.ok && relu.etat.simulation!.ranges).toEqual(fini.simulation!.ranges);
    verifierComptes(fini);
  });
  it('rien ne commence sans un ordre à l’enclume ni au métier à tapisser : le fer et le fil restent à qui les gardait', () => {
    const e = S.avancer(donnerTout(l.e, { fer: 20, fil: 30, teinture: 10, charbon: 10 }), 30);
    expect(S.lireFours(e)!.fours.filter((x) => (x.type === 'enclume' || x.type === 'metier_tapisserie') && x.fournee)).toEqual([]);
  });
});

describe('le sel du bord de mer', () => {
  // Un des pays où la mer laisse du sel ; ses dépôts viennent de la carte, qui ne change pas.
  const pays = (): EtatJeu => { for (let g = 1; g < 6; g++) { const e = depart(g, g === 1 ? 'petite' : 'moyenne'); if (selsDe(e).length) return e; } throw new Error('aucun sel'); };
  const e0 = pays();
  const ici = (): { e: EtatJeu; p: { x: number; y: number } } => {
    const e = { ...e0, carte: { ...e0.carte!, decouvert: { ...e0.carte!.decouvert, lignes: e0.carte!.decouvert.lignes.map(() => [0, e0.carte!.decouvert.largeur]) } } };
    const [p] = S.croutesDeSel(e);
    return { e, p: p! };
  };
  it('la rive blanchit là où l’on peut en ramasser, et nulle part ailleurs', () => {
    const { e, p } = ici();
    expect(S.croutesDeSel(e0).length).toBeLessThanOrEqual(S.croutesDeSel(e).length);
    const a = S.actionsSur(e, { point: p }).find((x) => x.id === 'sel')!;
    expect(a).toMatchObject({ nom: 'Ramasser du sel', possible: true, donne: [['sel', 3]] });
    expect(refus(S.designer(e, { genre: 'glaner', ressource: 'sel', point: { x: M.carteDe(e)!.depart.x + 20, y: M.carteDe(e)!.depart.y + 20 } }))).toMatch(/sel/);
  });
  it('trois sacs, puis il faut attendre que la mer en laisse d’autre', () => {
    const { e, p } = ici();
    const la = avecSim(e, { personnes: e.simulation!.personnes.map((x) => ({ ...x, x: p.x, y: p.y })) });
    let r = ok(S.ordonner(la, S.ID_JOUEUR, { genre: 'glaner', ressource: 'sel', point: { x: p.x, y: p.y }, quantite: 3 })).etat;
    for (let i = 0; i < 40 && (r.simulation!.bilan.recolte.sel ?? 0) < 3; i++) r = S.avancer(r, 1);
    expect(r.simulation!.bilan.recolte.sel).toBe(3);
    expect(S.actionsSur(r, { point: p }).find((x) => x.id === 'sel')).toMatchObject({ possible: false, revient: expect.any(Number) });
    expect(S.croutesDeSel(r).length).toBeLessThan(S.croutesDeSel(e).length);
    verifierComptes(r);
  });
});

describe('offrir une tapisserie', () => {
  it('à une famille, quand on n’a pas ce qu’elle aime : elle est à son goût, et quitte la réserve', () => {
    const e0 = ok(S.activerRoles(ok(S.activerMobilier(unVillage(2))).etat)).etat;
    const f = e0.simulation!.familles!.familles[0]!;
    const { ressource } = OFFRIR[f.gouts.aime];
    // Rien de ce qu'elle aime, nulle part.
    const vide = avecSim(e0, { stocks: e0.simulation!.stocks.map((s) => { const { [ressource]: _r, ...contenu } = s.contenu; return { ...s, contenu }; }) });
    expect(refus(S.offrirCadeau(vide, f.id))).toMatch(/Il te faut/);
    const e = avecSim(vide, { ranges: [{ id: 'occasion-99', type: 'tapisserie', modele: 0, graine: 1, finition: 'sculpte', qualite: 1, maisonId: vide.maisons[0]!.id, depuis: 0 }] });
    const r = ok(S.offrirCadeau(e, f.id));
    expect(r.avis).toMatch(/une tapisserie.*leur goût/);
    expect(r.etat.simulation!.ranges).toEqual([]);
    // Ce qu'elle aime est là, mais mis de côté pour un ouvrage : cela ne s'offre pas.
    const plein = donner(vide, ressource, 200, vide.simulation!.personnes[0]!);
    expect(S.offrirCadeau(plein, f.id).ok).toBe(true);
    const avecFour: EtatJeu = { ...plein, exterieurs: [...plein.exterieurs, { id: 'ailleurs', type: 'four_fondeur', x: plein.simulation!.personnes[0]!.x + 60, y: plein.simulation!.personnes[0]!.y, angle: 0 } as unknown as EtatJeu['exterieurs'][number]] };
    expect(S.offrirCadeau(avecFour, f.id).ok).toBe(true);
    expect(refus(S.offrirCadeau(avecSim(avecFour, { fours: { fournees: [], file: [{ id: 'ouvrage-900', objetId: 'ailleurs', recette: 'acier', combien: 1, acquis: { [ressource]: 200 } }] } }), f.id))).toMatch(/Il te faut/);
    // Sans les rôles, comme avant.
    const { roles: _roles, ...s } = e.simulation!;
    expect(refus(S.offrirCadeau({ ...e, simulation: s }, f.id))).toMatch(/Il te faut/);
  });
});
