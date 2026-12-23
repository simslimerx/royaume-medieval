import { describe, expect, it } from 'vitest';
import { FINITIONS, type IdFinition } from '../../src/donnees/finitions';
import { MEUBLES, type FicheMeuble } from '../../src/donnees/meubles';
import { POIDS_MEUBLE_AMELIORE, RECETTES_FINITIONS, TAUX_DEMOLITION, TAUX_REVENTE } from '../../src/donnees/recettes';
import { additionner, coutAmelioration, coutMeuble, coutRecette, finitionNeuve, recetteMeuble, valeurDemolition } from '../../src/economie';
import { niveauRequis } from './outils';

const fiches = Object.values(MEUBLES);
const ordre = (Object.keys(FINITIONS) as IdFinition[]).sort((a, b) => FINITIONS[a].niveau - FINITIONS[b].niveau);
const neuf = (f: FicheMeuble): number => coutMeuble(f.id).total;
const ameliorable = (f: FicheMeuble): boolean => recetteMeuble(f.id).ouvrage !== undefined;

/** Finition la plus riche à laquelle on s'attend à un niveau. */
const finitionDuNiveau = (niveau: number): IdFinition => ordre.filter((f) => FINITIONS[f].niveau <= niveau).at(-1)!;
/** Le niveau 4 n'apporte aucune finition nouvelle : on y passe en achetant. */
const niveauxAvecFinition: number[] = ordre.filter((f) => f !== 'brut').map((f) => FINITIONS[f].niveau);

/**
 * Les montées de niveau où la famille a le choix. `etape` : son meuble a déjà la finition du niveau d'avant.
 * `depart` : son meuble est resté comme à l'achat, elle paie toutes les étapes.
 */
const choix = fiches.filter(ameliorable).flatMap((ancien) =>
  fiches.filter((n) => n.categorie === ancien.categorie && n.niveau > ancien.niveau && niveauxAvecFinition.includes(n.niveau)).map((nouveau) => {
    const vers = finitionDuNiveau(nouveau.niveau);
    return {
      ancien, nouveau, nom: `${ancien.id} → ${nouveau.id}`,
      etape: coutAmelioration(ancien.id, finitionDuNiveau(nouveau.niveau - 1), vers).total,
      depart: coutAmelioration(ancien.id, finitionNeuve(ancien.id), vers).total,
    };
  }));
const suivants = choix.filter((c) => c.nouveau.niveau === c.ancien.niveau + 1);

describe('améliorer ou acheter', () => {
  it('se présente dans les huit familles, à chaque niveau qui apporte une finition', () => {
    const familles = [...new Set(fiches.map((f) => f.categorie))].filter((c) => c !== 'decor');
    expect(familles).toHaveLength(8);
    for (const c of familles) expect([...new Set(suivants.filter((s) => s.ancien.categorie === c).map((s) => s.nouveau.niveau))].sort(), c).toEqual(niveauxAvecFinition.filter((n) => n > 2));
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

  it('un paysan ne peut rien améliorer : la chaîne commence au niveau 2', () => {
    for (const f of fiches.filter((x) => x.niveau === 1)) expect(() => coutAmelioration(f.id, 'brut', ordre[1]!), f.id).toThrow('ne s’améliore pas');
    expect(niveauxAvecFinition).toEqual([2, 3, 5, 6, 7, 8, 9]);
  });
});

describe('coutAmelioration', () => {
  it('se vérifie à la main : une part d’ouvrage par part d’ouvrage', () => {
    const { ouvrage } = recetteMeuble('coffre');
    expect(coutAmelioration('coffre', 'brut', 'huile').total).toBeCloseTo(coutRecette(RECETTES_FINITIONS.huile, ouvrage).total);
  });

  it('fait payer chaque étape quand on en saute', () => {
    const etapes = additionner([coutAmelioration('lit_bois', 'brut', 'huile'), coutAmelioration('lit_bois', 'huile', 'peint'), coutAmelioration('lit_bois', 'peint', 'cire')]);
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

describe('les données des finitions', () => {
  it('ont une recette par finition, sauf le bois brut, avec des ressources déjà débloquées et un coût croissant', () => {
    expect(Object.keys(RECETTES_FINITIONS)).toEqual(ordre.filter((f) => f !== 'brut'));
    const couts = Object.entries(RECETTES_FINITIONS).map(([id, r]) => {
      expect(niveauRequis(r.materiaux), id).toBeLessThanOrEqual(FINITIONS[id as IdFinition].niveau);
      return coutRecette(r).total;
    });
    expect(couts).toEqual([...couts].sort((a, b) => a - b));
  });

  it('s’appliquent aux meubles des niveaux 2 à 8, hors décor ; le niveau 9 est déjà serti', () => {
    for (const f of fiches) expect(ameliorable(f), f.id).toBe(f.niveau >= 2 && f.niveau <= 8 && f.categorie !== 'decor');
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
