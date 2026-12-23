import { describe, expect, it } from 'vitest';
import { FINITIONS, type IdFinition } from '../../src/donnees/finitions';
import { MEUBLES, type FicheMeuble } from '../../src/donnees/meubles';
import { POIDS_MEUBLE_AMELIORE, RECETTES_FINITIONS, TAUX_DEMOLITION, TAUX_REVENTE } from '../../src/donnees/recettes';
import { additionner, coutAmelioration, coutMeuble, coutRecette, finitionNeuve, recetteMeuble, valeurDemolition } from '../../src/economie';
import { niveauRequis } from './outils';

const fiches = Object.values(MEUBLES);
const ordre = Object.keys(FINITIONS) as IdFinition[];
const neuf = (f: FicheMeuble): number => coutMeuble(f.id).total;
const ameliorable = (f: FicheMeuble): boolean => recetteMeuble(f.id).ouvrage !== undefined;

/** Finition la plus riche à laquelle on s'attend à un niveau. */
const finitionDuNiveau = (niveau: number): IdFinition => ordre.filter((f) => FINITIONS[f].niveau <= niveau).at(-1)!;

/** Les montées de niveau où la famille a le choix : son meuble, amené à la finition du niveau suivant, ou le meuble neuf de ce niveau. */
const choix = fiches.filter(ameliorable).flatMap((ancien) =>
  fiches.filter((n) => n.categorie === ancien.categorie && n.niveau >= 5 && n.niveau > ancien.niveau).map((nouveau) => ({
    ancien, nouveau, nom: `${ancien.id} → ${nouveau.id}`,
    amelioration: coutAmelioration(ancien.id, finitionDuNiveau(nouveau.niveau - 1), finitionDuNiveau(nouveau.niveau)).total,
  })));
const suivants = choix.filter((c) => c.nouveau.niveau === c.ancien.niveau + 1);

describe('améliorer ou acheter', () => {
  it('se présente dans les huit familles, à chaque passage du niveau 4 au niveau 9', () => {
    const familles = [...new Set(fiches.map((f) => f.categorie))].filter((c) => c !== 'decor');
    expect(familles).toHaveLength(8);
    for (const c of familles) expect(suivants.filter((s) => s.ancien.categorie === c).map((s) => s.nouveau.niveau), c).toEqual([5, 6, 7, 8, 9]);
  });

  it('améliorer coûte toujours moins cher qu’acheter le neuf, même pour un vieux meuble qu’on a gardé', () => {
    for (const c of choix) expect(c.amelioration, c.nom).toBeLessThan(neuf(c.nouveau));
  });

  it('acheter reste plus cher même en revendant l’ancien meuble', () => {
    for (const c of suivants) expect(c.amelioration, c.nom).toBeLessThan(neuf(c.nouveau) - TAUX_REVENTE * neuf(c.ancien));
  });

  it('améliorer n’est jamais symbolique : entre un cinquième et trois cinquièmes du neuf', () => {
    for (const c of suivants) {
      expect(c.amelioration / neuf(c.nouveau), c.nom).toBeGreaterThan(0.2);
      expect(c.amelioration / neuf(c.nouveau), c.nom).toBeLessThan(0.6);
    }
  });

  it('rattraper plusieurs niveaux d’un coup coûte encore moins cher en améliorant', () => {
    for (const { ancien, nouveau, nom } of choix) {
      const vers = finitionDuNiveau(nouveau.niveau);
      expect(coutAmelioration(ancien.id, finitionNeuve(ancien.id), vers).total, nom).toBeLessThan(neuf(nouveau));
    }
  });
});

describe('coutAmelioration', () => {
  it('se vérifie à la main : une part d’ouvrage par part d’ouvrage', () => {
    const { ouvrage } = recetteMeuble('coffre');
    expect(coutAmelioration('coffre', 'brut', 'cire').total).toBeCloseTo(coutRecette(RECETTES_FINITIONS.cire, ouvrage).total);
  });

  it('fait payer chaque étape quand on en saute', () => {
    const etapes = additionner([coutAmelioration('lit_bois', 'brut', 'cire'), coutAmelioration('lit_bois', 'cire', 'sculpte'), coutAmelioration('lit_bois', 'sculpte', 'marquete')]);
    expect(coutAmelioration('lit_bois', 'brut', 'marquete').total).toBeCloseTo(etapes.total);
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
