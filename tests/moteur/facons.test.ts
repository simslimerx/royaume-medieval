import { describe, expect, it } from 'vitest';
import { ficheExterieur } from '../../src/donnees/exterieur';
import { MEUBLES } from '../../src/donnees/meubles';
import { RECETTES_EXTERIEUR } from '../../src/donnees/recettes';
import { faconDe } from '../../src/jeu/moteur/facons';
import { boiteRecolte, objetsRecolte } from '../../src/jeu/moteur/recolte-dessin';
import { ABRIS, RECETTES_OBJETS } from '../../src/simulation/donnees/chantiers';

const dehors = [...new Set([...Object.keys(RECETTES_EXTERIEUR), ...Object.keys(ABRIS), ...Object.keys(RECETTES_OBJETS)])].filter((t) => ficheExterieur(t)?.mode === 'pose');
const meuble = (t: string): string | undefined => faconDe('meuble', t)?.facon;

describe('chaque chose se fabrique selon sa matière', () => {
  it('lit la façon dans la recette', () => {
    const attendu = {
      menuiserie: ['lit_planches', 'lit_bois', 'lit_courtines', 'baldaquin_dore', 'table_bois', 'coffre', 'armoire', 'ratelier_foin', 'ratelier_outils', 'tabouret', 'baquet', 'tonneau'],
      rondin: ['souche', 'buche', 'billot', 'tablette'],
      maconnerie: Object.keys(MEUBLES).filter((t) => MEUBLES[t]!.categorie === 'cuisson'),
      taille: ['table_marbre', 'bassin_marbre', 'bain_pierre', 'evier_gres', 'buste'],
      forge: ['enclume', 'coffre_fort', 'baignoire_cuivre', 'chandelier', 'armure', 'garde_feu'],
      paille: ['paillasse', 'panier', 'sacs_grain'], poterie: ['jarre', 'pot_cache', 'cruche_bols'], etoffe: ['tapis', 'peau_bete'],
    };
    for (const [facon, types] of Object.entries(attendu)) for (const t of types) expect([t, meuble(t)]).toEqual([t, facon]);
    const d = (t: string): string | undefined => faconDe('exterieur', t)?.facon;
    expect(['puits', 'fontaine', 'ruche_paille', 'brasero', 'abreuvoir', 'mangeoire', 'pommier'].map(d)).toEqual(['creuse', 'maconnerie', 'paille', 'forge', 'menuiserie', 'menuiserie', 'plantation']);
  });
  it('tout ce qui se bâtit a la sienne, sauf les bêtes ; seul un feu se bâtit sur place dedans', () => {
    expect(Object.keys(MEUBLES).filter((t) => !faconDe('meuble', t))).toEqual(['chat', 'chien']);
    expect(dehors.filter((t) => !faconDe('exterieur', t))).toEqual([]);
    for (const t of Object.keys(MEUBLES)) if (faconDe('meuble', t)?.surPlace) expect(MEUBLES[t]!.categorie).toBe('cuisson');
  });
  it('se dessine, dans une boîte de sa taille', () => {
    const base = { genre: 'recolte', quoi: 'facon', modele: 0, graine: 3, angle: 0, echelle: 1, vers: 0, part: 0.5, fin: 0 } as const;
    for (const type of ['menuiserie', 'rondin', 'taille', 'forge', 'paille', 'poterie', 'etoffe', 'maconnerie/meuble/four_pain', 'creuse/exterieur/puits', 'plantation/exterieur/potager']) {
      expect(objetsRecolte({ ...base, type }), type).toHaveLength(1);
      expect(boiteRecolte({ ...base, type }).x1).toBeGreaterThanOrEqual(1.4);
    }
  });
});
