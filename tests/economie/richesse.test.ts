import { describe, expect, it } from 'vitest';
import { FINITIONS, type IdFinition } from '../../src/donnees/finitions';
import { MURS, SOLS, TOITS } from '../../src/donnees/materiaux';
import { MEUBLES } from '../../src/donnees/meubles';
import { OUVERTURES } from '../../src/donnees/ouvertures';
import { RECETTES_FINITIONS, RECETTES_GARNITURES, RECETTES_MURS, RECETTES_OUVERTURES, RECETTES_SOLS, RECETTES_TOITS, type Recette, TRANSFORMATIONS } from '../../src/donnees/recettes';
import { RESSOURCES, type IdRessource } from '../../src/donnees/ressources';
import { PALIERS, materiauCaracteristique } from '../../src/donnees/richesse';
import { coutExterieur, coutMeuble, coutRecette, coutRessource, recetteMeuble } from '../../src/economie';
import { niveauRequis } from './outils';

/** Prix d'avant la variété des minerais, en pièces : ce qu'un joueur seul bâtit la première année ne bouge pas. */
const FIGES: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  ressources: { bois: 2, pierre: 2, argile: 2, sable: 1, charbon: 3, fer: 8, ble: 2, riz: 5, legumes: 3, fruits: 4, laine: 5, lait: 3.167, poisson: 5, peaux: 7.83, fourrage: 1, graines_plants: 2, paille: 0.5, osier: 1, teinture: 6, sel: 3, planches: 2.125, briques: 5, tuiles: 6, verre: 10, pierre_taillee: 5.333, clous: 3.5, chaux: 5.75, farine: 11.5, pain: 2.05, fromage: 12.25, biere: 7.75, viande: 7.83, poisson_fume: 8.125, miel: 2.5, outils: 23, tissu: 9, vetements: 36, tapis: 26.667, meubles: 43.25, poterie: 3.5, bougies: 2.15, suif: 2.175, cire: 5 },
  meubles: { paillasse: 27, lit_bois: 215.5, coffre: 54.75, etagere: 79.25, foyer: 21, atre_pierre: 105, souche: 7, table_bois: 82.25, chaise: 35.5, bougie: 5, lanterne: 35.15, tapis: 79.147, tonneau: 47.75, banc: 25.5, baquet: 82.25, plante_pot: 15, lit_planches: 86.25, panier: 10, four_pain: 167.25, treteaux: 34.25, buche: 3.2, tabouret: 13.25, tablette: 9, ecritoire: 34.5, bureau_simple: 86.75, seau: 13, bassine: 30, torche: 17.175, pot_cache: 8, bourse_cuir: 25.54, cassette: 59.5, sacs_grain: 10, jarre: 15.6, caisse: 25.5, huche_pain: 34.25, saloir: 61.8, ratelier_outils: 67.25, billot: 8.2, table_cuisine: 34.25, etabli_cuisine: 85.75, balai_seau: 13.2, cruche_bols: 10.1, chat: 6.6, chien: 12.1, peau_bete: 40.49, vase_fleurs: 22 },
  dehors: { chene: 20, buisson: 6.2, massif_fleurs: 16, lampadaire: 46.15, cloture_piquets: 5.7, muret_pierre: 16.3, haie: 7, bouleau: 18, sapin: 18, saule: 23, pommier: 28, cerisier: 36, olivier: 51, fougere: 3.8, herbes_hautes: 3.2, roseaux: 3.8, rocher: 14.5, potager: 24, bac_fleurs: 22, marguerites: 4.4, coquelicots: 4.4, roses: 15, lavande: 7.6, tulipes: 10.8, tournesols: 6, bordure_fleurs: 7, rang_vigne: 9.6, hetre: 20, pin: 18, route_terre: 4.5, route_gravier: 17.8, banc_jardin: 30, puits: 208.75, abreuvoir: 52, tonneaux_caisses: 68.5, charrette: 184.5, etal: 112.25, panneau: 13, enseigne: 40.25, pancarte_piquet: 19.5, pancarte_poteaux: 50.5, ecriteau_suspendu: 77.125, ardoise_chevalet: 45.875, ruche_paille: 22, ruche_tronc: 25, babillard: 23.5, epouvantail: 8.5, hutte_branches: 31, bucher: 48.5, meule_foin: 15.5, tas_pierres: 9, tas_sable: 11, grenier_pilotis: 330.75, torche_jardin: 7.5, brasero: 50, lanterne_jardin: 31.15, lanterne_murale: 38.15, fanions: 8.7, banderole: 18.4, palissade: 13.4, cloture_tressee: 7 },
  murs: { bois: 17.2, torchis: 16.4, colombages: 26.3, pierre: 45.917 },
  sols: { terre_battue: 1, gravier: 4, bois: 13.85, pierre: 20.708 },
  toits: { chaume: 7.6, bardeaux: 13.85, lauzes: 19.4, tuiles: 19.375 },
  ouvertures: { portillon_lattes: 15, porte_planches: 21.5, porte_cloutee: 45.75, volet_bois: 11.2, toile_ciree: 20, fenetre_croisillons: 29.875 },
};
const CHIFFRER: Readonly<Record<string, (id: string) => number>> = {
  ressources: (id) => coutRessource(id as IdRessource), meubles: (id) => coutMeuble(id).total, dehors: (id) => coutExterieur(id).total,
  murs: (id) => coutRecette(RECETTES_MURS[id]!.exterieur).total, sols: (id) => coutRecette(RECETTES_SOLS[id]!).total, toits: (id) => coutRecette(RECETTES_TOITS[id]!).total, ouvertures: (id) => coutRecette(RECETTES_OUVERTURES[id]!).total,
};

describe('le début du jeu reste le même', () => {
  it('jusqu’au niveau 3, aucun prix n’a changé', () => {
    for (const [sorte, prix] of Object.entries(FIGES)) for (const [id, p] of Object.entries(prix)) expect(CHIFFRER[sorte]!(id), `${sorte} ${id}`).toBeCloseTo(p, 2);
  });
  it('jusqu’au niveau 3, rien ne demande un matériau nouveau ou plus rare', () => {
    const recettes: [string, number, Recette][] = [
      ...Object.values(MEUBLES).map((f): [string, number, Recette] => [f.id, f.niveau, recetteMeuble(f.id)]),
      ...Object.values(MURS).map((f): [string, number, Recette] => [f.id, f.niveau, RECETTES_MURS[f.id]!.exterieur]),
      ...Object.values(SOLS).map((f): [string, number, Recette] => [f.id, f.niveau, RECETTES_SOLS[f.id]!]),
      ...Object.values(TOITS).map((f): [string, number, Recette] => [f.id, f.niveau, RECETTES_TOITS[f.id]!]),
      ...Object.values(OUVERTURES).map((f): [string, number, Recette] => [f.id, f.niveau, RECETTES_OUVERTURES[f.id]!]),
    ];
    for (const [id, niveau, r] of recettes) {
      expect(niveauRequis(r.materiaux), id).toBeLessThanOrEqual(niveau);
      if (niveau <= 3) for (const x of ['bronze', 'acier', 'gres', 'calcaire', 'cuivre', 'etain', 'plomb'] as const) expect(r.materiaux[x], `${id} : ${x}`).toBeUndefined();
    }
  });
});

describe('l’échelle des matériaux', () => {
  it('range chaque matériau au palier où il se débloque', () => {
    for (const p of PALIERS) for (const r of p.materiaux) {
      expect(RESSOURCES[r].niveau, r).toBeGreaterThanOrEqual(p.niveaux[0]);
      expect(RESSOURCES[r].niveau, r).toBeLessThanOrEqual(p.niveaux[1]);
    }
    expect(PALIERS.flatMap((p) => Array.from({ length: p.niveaux[1] - p.niveaux[0] + 1 }, (_, i) => p.niveaux[0] + i))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it('un meuble ou une finition ne demande jamais un matériau d’un palier supérieur au sien', () => {
    for (const f of Object.values(MEUBLES)) expect(materiauCaracteristique(recetteMeuble(f.id).materiaux)?.palier.niveaux[0] ?? 1, f.id).toBeLessThanOrEqual(f.niveau);
    for (const [id, r] of Object.entries(RECETTES_FINITIONS)) expect(materiauCaracteristique(r.materiaux)?.palier.niveaux[0] ?? 1, id).toBeLessThanOrEqual(FINITIONS[id as IdFinition].niveau);
    for (const g of Object.values(RECETTES_GARNITURES)) for (const [id, r] of Object.entries(g)) expect(materiauCaracteristique(r.materiaux)?.palier.niveaux[0] ?? 1, r.nom).toBeLessThanOrEqual(FINITIONS[id as IdFinition].niveau);
  });
  it('chaque niveau a au moins trois meubles faits du matériau de son palier', () => {
    for (let n = 1; n <= 9; n++) {
      const propres = Object.values(MEUBLES).filter((f) => f.niveau === n && (materiauCaracteristique(recetteMeuble(f.id).materiaux)?.palier.niveaux ?? [0, 0]).every((x, i) => (i ? n <= x : n >= x)));
      expect(propres.length, `niveau ${n}`).toBeGreaterThanOrEqual(3);
    }
  });
  it('le bois, l’argile et la pierre suffisent pour vivre', () => {
    const seul = ['bois', 'pierre', 'argile', 'paille', 'osier', 'planches'];
    for (const id of ['foyer', 'paillasse', 'souche', 'jarre', 'sacs_grain', 'billot', 'seau']) for (const r of Object.keys(recetteMeuble(id).materiaux)) expect(seul, id).toContain(r);
  });
  it('le bronze vaut plus que ce qu’on y met, l’acier plus que le fer, et la belle pierre se taille', () => {
    expect(TRANSFORMATIONS.bronze).toMatchObject({ materiaux: { cuivre: 4, etain: 1, charbon: 1 }, metier: 'fondeur' });
    expect(coutRessource('bronze')).toBeGreaterThan(coutRessource('cuivre'));
    expect(coutRessource('bronze')).toBeLessThan(coutRessource('argent'));
    expect(coutRessource('acier')).toBeGreaterThan(2 * coutRessource('fer'));
    for (const r of ['gres', 'calcaire'] as const) expect(coutRessource(r)).toBeLessThan(coutRessource('pierre_taillee'));
  });
});
