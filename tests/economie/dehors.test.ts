import { describe, expect, it } from 'vitest';
import { CLOTURES_DU_DEHORS, carre } from './outils-dehors';
import { MURS, SOLS } from '../../src/donnees/materiaux';
import { FACONS_PORTAIL, RECETTES_MURS, RECETTES_PORTAILS, RECETTE_PASSAGE } from '../../src/donnees/recettes';
import { PART_MURET, PART_POTEAUX, coutExterieur, coutPont, coutPortail, coutRecette, devisMaison, devisMursLibres, recetteMur, recettePoste, recettePortail, structureDuPont } from '../../src/economie';
import { MODELES_PORTAIL } from '../../src/modele';
import { structurePont } from '../../src/rendu/exterieur/ponts';

const total = (r: Parameters<typeof coutRecette>[0]): number => coutRecette(r).total;

describe('prix du dehors', () => {
  it('muret et poteaux valent une part du mur, dans chaque matière', () => {
    for (const id of Object.keys(MURS)) {
      const plein = total(RECETTES_MURS[id]!.exterieur);
      expect(total(recetteMur(id)), id).toBe(plein);
      expect(total(recetteMur(id, 'muret')), id).toBeCloseTo(plein * PART_MURET);
      expect(total(recetteMur(id, 'poteaux')), id).toBeCloseTo(plein * PART_POTEAUX);
    }
    // Du même ordre que les clôtures du jardin.
    expect(total(recetteMur('bois', 'muret')) / coutExterieur('cloture_piquets').total).toBeCloseTo(1, 0);
    expect(total(recetteMur('pierre', 'muret'))).toBeLessThan(coutExterieur('muret_pierre').total * 1.5);
  });

  it('un passage coûte son linteau, moins qu’une porte, et le mur se compte plein', () => {
    const avec = (o: object) => devisMaison({ ...carre, ouvertures: [{ id: 'o', type: 'porte', pieceId: 'p', cote: 0, position: 0.5, largeur: 1, ...o }] });
    const nu = devisMaison({ ...carre, ouvertures: [] }).total;
    expect(avec({ libre: true }).total - nu).toBeCloseTo(total(RECETTE_PASSAGE));
    expect(avec({ libre: true }).total).toBeLessThan(avec({}).total);
    expect(recettePoste('porte', 'passage')).toBe(RECETTE_PASSAGE);
    expect(() => recettePoste('fenetre', 'passage')).toThrow();
  });

  it('les murs libres ont leur devis, à part de la maison', () => {
    const coins = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 6, y: 0 }, { id: 'c', x: 6, y: 4 }];
    const murs = [{ id: 'm', a: 'a', b: 'b', materiau: 'pierre', genre: 'muret' as const }, { id: 'n', a: 'b', b: 'c', materiau: 'bois' }];
    const d = devisMursLibres({ pieces: [], ouvertures: [], toit: 'chaume', coins, murs, salles: [] });
    expect(d.total).toBeCloseTo(6 * total(recetteMur('pierre', 'muret')) + 4 * total(recetteMur('bois')));
    expect(devisMursLibres(carre).total).toBe(0);
  });

  it('un pont a la structure que montre son dessin, et porte le prix de son sol', () => {
    for (const id of Object.keys(SOLS)) {
      expect(structureDuPont(id), id).toBe(structurePont(id));
      expect(coutPont(id, 8, 2).total, id).toBeGreaterThan(coutRecette(recettePoste('sol', id), 16).total);
      expect(coutPont(id, 8, 2).total, id).toBeCloseTo(coutPont(id, 4, 4).total);
    }
    expect(coutPont('terre_battue', 8, 2).total).toBeLessThan(coutPont('paves', 8, 2).total);
    expect(() => coutPont('bois', NaN, 2)).toThrow();
    expect(() => coutPont('lave', 1, 1)).toThrow('lave');
  });

  it('chaque clôture a un prix pour chacun de ses portails', () => {
    expect(Object.keys(FACONS_PORTAIL).sort()).toEqual(CLOTURES_DU_DEHORS.map((c) => c.id).sort());
    for (const { id, modeles } of CLOTURES_DU_DEHORS) for (let c = 0; c < modeles; c++) {
      const prix = Array.from({ length: MODELES_PORTAIL }, (_, i) => coutPortail(id, i, c).total);
      for (const p of prix) expect(p, id).toBeGreaterThan(0);
      expect(recettePortail(id, MODELES_PORTAIL, c)).toBe(recettePortail(id, 0, c));
    }
    // Du plus simple au plus riche.
    expect(total(RECETTES_PORTAILS.perches)).toBeLessThan(total(RECETTES_PORTAILS.lattes));
    expect(total(RECETTES_PORTAILS.lattes)).toBeLessThan(total(RECETTES_PORTAILS.planches));
    expect(total(RECETTES_PORTAILS.barreaux)).toBeLessThan(total(RECETTES_PORTAILS.grille));
  });
});
