import { CHEFS_D_OEUVRE } from '../../src/donnees/recettes';
import { describe, expect, it } from 'vitest';
import { FINITIONS, type IdFinition } from '../../src/donnees/finitions';
import { IDS_DU_LOT } from '../../src/donnees/richesses-meubles';
import { MEUBLES, MEUBLES_MAISONS, type FicheMeuble } from '../../src/donnees/meubles';
import { POIDS_MEUBLE_AMELIORE, RECETTES_FINITIONS, RECETTES_GARNITURES, RECETTES_GARNITURES_ROYALES, TAUX_DEMOLITION, TAUX_REVENTE } from '../../src/donnees/recettes';
import { additionner, coutAmelioration, coutGarnitureRoyale, coutMeuble, coutRecette, finitionNeuve, recetteMeuble, valeurDemolition } from '../../src/economie';
import { aCases, niveauRequis } from './outils';

const fiches = Object.values(MEUBLES);
const ordre = (Object.keys(FINITIONS) as IdFinition[]).sort((a, b) => FINITIONS[a].niveau - FINITIONS[b].niveau);
const neuf = (f: FicheMeuble): number => coutMeuble(f.id).total;
const ameliorable = (f: FicheMeuble): boolean => recetteMeuble(f.id).ouvrage !== undefined;

/** Ces décors ont un bâti de bois à enrichir ; les autres restent tels quels. */
const DECORS_AMELIORABLES = ['miroir', 'metier_tapisserie', 'horloge', 'portrait', 'coutellerie_acier', 'miroir_argent', 'aiguiere_argent', 'nef_or'];

/** Finition la plus riche à laquelle on s'attend à un niveau. */
const finitionDuNiveau = (niveau: number): IdFinition => ordre.filter((f) => FINITIONS[f].niveau <= niveau).at(-1)!;
const niveauxAvecFinition: number[] = ordre.filter((f) => f !== 'brut').map((f) => FINITIONS[f].niveau);

/**
 * Les montées de niveau où la famille a le choix. `etape` : son meuble a déjà la finition du niveau d'avant.
 * `depart` : son meuble est resté comme à l'achat, elle paie toutes les étapes.
 */
const choix = fiches.filter(ameliorable).flatMap((ancien) =>
  // Un chef-d'œuvre d'orfèvre ne remplace pas une horloge : ce n'est pas un choix.
  fiches.filter((n) => !MEUBLES_MAISONS.has(n.id) && !aCases(n) && !(CHEFS_D_OEUVRE as readonly string[]).includes(n.id) && n.categorie === ancien.categorie && n.niveau > ancien.niveau && niveauxAvecFinition.includes(n.niveau)).map((nouveau) => {
    const vers = finitionDuNiveau(nouveau.niveau);
    return {
      ancien, nouveau, nom: `${ancien.id} → ${nouveau.id}`,
      etape: coutAmelioration(ancien.id, finitionDuNiveau(nouveau.niveau - 1), vers).total,
      depart: coutAmelioration(ancien.id, finitionNeuve(ancien.id), vers).total,
    };
  }));
const suivants = choix.filter((c) => c.nouveau.niveau === c.ancien.niveau + 1);

describe('améliorer ou acheter', () => {
  it('se présente dans les dix familles complètes, à chaque niveau qui apporte une finition, et dans les réserves jusqu’au niveau 8', () => {
    const familles = [...new Set(fiches.map((f) => f.categorie))].filter((c) => c !== 'decor');
    expect(familles).toHaveLength(11);
    for (const c of familles) expect([...new Set(suivants.filter((s) => s.ancien.categorie === c).map((s) => s.nouveau.niveau))].sort(), c).toEqual(niveauxAvecFinition.filter((n) => n > 2 && (c !== 'reserve' || n <= 8)));
  });

  it('améliorer coûte toujours moins cher qu’acheter le neuf, même en rattrapant plusieurs niveaux d’un coup', () => {
    for (const c of choix) for (const cout of [c.etape, c.depart]) expect(cout, c.nom).toBeLessThan(neuf(c.nouveau));
  });

  it('acheter reste plus cher même en revendant l’ancien meuble', () => {
    for (const c of suivants) for (const cout of [c.etape, c.depart]) expect(cout, c.nom).toBeLessThan(neuf(c.nouveau) - TAUX_REVENTE * neuf(c.ancien));
  });

  it('améliorer n’est jamais symbolique : entre un cinquième et trois cinquièmes du neuf', () => {
    for (const c of suivants) for (const cout of [c.etape, c.depart]) {
      expect(cout / neuf(c.nouveau), c.nom).toBeGreaterThan(0.2);
      expect(cout / neuf(c.nouveau), c.nom).toBeLessThan(0.6);
    }
  });

  it('un décor se garde ou s’améliore pour 20 à 60 % de son propre prix neuf, puisqu’il n’a pas de successeur', () => {
    for (const id of DECORS_AMELIORABLES) {
      const f = MEUBLES[id]!;
      const part = coutAmelioration(id, finitionNeuve(id), finitionDuNiveau(f.niveau + 1)).total / neuf(f);
      expect(part, id).toBeGreaterThan(0.2);
      expect(part, id).toBeLessThan(0.6);
    }
  });

  it('un paysan ne peut rien améliorer : la chaîne commence au niveau 2, sans trou jusqu’au niveau 9', () => {
    for (const f of fiches.filter((x) => x.niveau === 1)) expect(() => coutAmelioration(f.id, 'brut', ordre[1]!), f.id).toThrow('ne s’améliore pas');
    expect(niveauxAvecFinition).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe('coutAmelioration', () => {
  it('se vérifie à la main : une part d’ouvrage par part d’ouvrage', () => {
    const { ouvrage } = recetteMeuble('coffre');
    expect(coutAmelioration('coffre', 'brut', 'huile').total).toBeCloseTo(coutRecette(RECETTES_FINITIONS.huile, ouvrage).total);
  });

  it('fait payer chaque étape quand on en saute', () => {
    const etapes = additionner([coutAmelioration('lit_bois', 'brut', 'huile'), coutAmelioration('lit_bois', 'huile', 'peint'), coutAmelioration('lit_bois', 'peint', 'verni'), coutAmelioration('lit_bois', 'verni', 'cire')]);
    expect(coutAmelioration('lit_bois', 'brut', 'cire').total).toBeCloseTo(etapes.total);
  });

  it('suit les prix du marché', () => {
    expect(coutAmelioration('canape', 'marquete', 'dore', { or: 240 }).total).toBeGreaterThan(coutAmelioration('canape', 'marquete', 'dore').total);
  });

  it('refuse ce qui n’améliore rien', () => {
    expect(() => coutAmelioration('coffre', 'cire', 'cire')).toThrow('n’améliore rien');
    expect(() => coutAmelioration('coffre', 'dore', 'cire')).toThrow('n’améliore rien');
    expect(() => coutAmelioration('baldaquin', 'brut', 'serti')).toThrow('a déjà mieux');
    expect(() => coutAmelioration('paillasse', 'brut', 'cire')).toThrow('ne s’améliore pas');
    expect(() => coutAmelioration('coffre', 'brut', 'platine' as IdFinition)).toThrow('Finition inconnue');
    expect(() => coutAmelioration('licorne', 'brut', 'cire')).toThrow('licorne');
  });
});

describe('les garnitures', () => {
  const garnis = fiches.filter((f) => f.amelioration === 'garniture');
  const crans = ['sculpte', 'marquete', 'dore', 'serti'] as const;

  it('remplacent la finition pour la pierre et le métal, et seulement pour eux', () => {
    const { ouvrage } = recetteMeuble('fourneau_brique');
    expect(coutAmelioration('fourneau_brique', 'cire', 'marquete').total).toBeCloseTo(coutRecette(RECETTES_GARNITURES.cuisson.sculpte, ouvrage).total + coutRecette(RECETTES_GARNITURES.cuisson.marquete, ouvrage).total);
    expect(coutAmelioration('coffre_fort', 'sculpte', 'marquete').materiaux.bois_precieux).toBeUndefined();
    expect(coutAmelioration('coffre_cloute', 'cire', 'sculpte').total).toBeCloseTo(coutRecette(RECETTES_FINITIONS.sculpte, recetteMeuble('coffre_cloute').ouvrage).total);
    for (const f of garnis.filter((x) => x.niveau < 9)) expect(coutAmelioration(f.id, finitionNeuve(f.id), 'serti').total, f.id).toBeGreaterThan(0);
  });

  it('ont un coût croissant, avec des ressources débloquées au niveau du cran', () => {
    for (const [famille, g] of Object.entries(RECETTES_GARNITURES)) {
      expect(Object.keys(g), famille).toEqual(crans);
      crans.forEach((c, i) => {
        expect(niveauRequis(g[c].materiaux), `${famille} ${c}`).toBeLessThanOrEqual(FINITIONS[c].niveau);
        if (i) expect(coutRecette(g[c]).total, `${famille} ${c}`).toBeGreaterThan(coutRecette(g[crans[i - 1]!]).total);
      });
    }
  });

  it('royales : quatre crans pour les quatre meubles de niveau 9, coûteux, sans toucher au niveau', () => {
    expect(Object.keys(RECETTES_GARNITURES_ROYALES).sort()).toEqual(garnis.filter((f) => f.niveau === 9).map((f) => f.id).sort());
    for (const id of Object.keys(RECETTES_GARNITURES_ROYALES)) {
      const couts = [1, 2, 3, 4].map((c) => coutGarnitureRoyale(id, c, c - 1).total);
      expect(couts, id).toEqual([...couts].sort((a, b) => a - b));
      const prix = coutMeuble(id).total;
      expect(couts[0]! / prix, id).toBeGreaterThan(0.1);
      expect(coutGarnitureRoyale(id, 4).total, id).toBeCloseTo(couts.reduce((s, c) => s + c, 0));
      expect(coutGarnitureRoyale(id, 4).total / prix, id).toBeGreaterThan(1);
      expect(coutGarnitureRoyale(id, 4).total / prix, id).toBeLessThan(2);
      expect(() => coutAmelioration(id, 'serti', 'serti'), id).toThrow('ne s’améliore pas');
    }
    expect(() => coutGarnitureRoyale('trone', 5)).toThrow('illisibles');
    expect(() => coutGarnitureRoyale('trone', 2, 2)).toThrow('illisibles');
    expect(() => coutGarnitureRoyale('grande_cheminee', 1)).toThrow('grande_cheminee');
  });

  it('un meuble sans finition visible n’a aucune amélioration chiffrée', () => {
    const sans = fiches.filter((f) => f.finitionVisible === false);
    expect(sans.filter((f) => f.categorie !== 'decor' && !IDS_DU_LOT.includes(f.id)).map((f) => f.id).sort()).toEqual(['barre_viande', 'billot', 'cordes_viande', 'couronne_viande', 'jarre', 'perche_peaux', 'pot_cache', 'sacs_grain', 'sechoir_herbes', 'table_fromages', 'tonneau_gros', 'tonneau_robinet']);
    for (const f of sans) for (const vers of ordre.slice(1)) expect(() => coutAmelioration(f.id, 'brut', vers), f.id).toThrow('ne s’améliore pas');
  });
});

describe('les données des finitions', () => {
  it('ont une recette par finition, sauf le bois brut, avec des ressources déjà débloquées et un coût croissant', () => {
    expect(Object.keys(RECETTES_FINITIONS)).toEqual(ordre.filter((f) => f !== 'brut'));
    const couts = Object.entries(RECETTES_FINITIONS).map(([id, r]) => {
      expect(niveauRequis(r.materiaux), id).toBeLessThanOrEqual(FINITIONS[id as IdFinition].niveau);
      return coutRecette(r).total;
    });
    expect(couts).toEqual([...couts].sort((a, b) => a - b));
  });

  it('s’appliquent aux meubles des niveaux 2 à 8, et aux huit décors qui ont un bâti ; le niveau 9 est déjà serti', () => {
    // Les meubles de la mise à jour des maisons restent comme ils sont faits.
    for (const f of fiches) expect(ameliorable(f), f.id).toBe(!MEUBLES_MAISONS.has(f.id) && f.niveau >= 2 && f.niveau <= 8 && (f.categorie !== 'decor' || DECORS_AMELIORABLES.includes(f.id)));
    for (const f of fiches) if (f.niveau >= 5) expect(finitionNeuve(f.id), f.id).toBe(finitionDuNiveau(f.niveau));
  });

  it('un meuble amélioré compte un peu moins qu’un neuf ; la revente ne fait rien gagner, mais vaut mieux que démolir', () => {
    expect(POIDS_MEUBLE_AMELIORE).toBeGreaterThan(0.5);
    expect(POIDS_MEUBLE_AMELIORE).toBeLessThan(1);
    expect(TAUX_REVENTE).toBeGreaterThanOrEqual(TAUX_DEMOLITION);
    expect(TAUX_REVENTE).toBeLessThan(1);
    for (const f of fiches) expect(TAUX_REVENTE * neuf(f), f.id).toBeGreaterThan(valeurDemolition(coutMeuble(f.id)).valeur);
  });
});
