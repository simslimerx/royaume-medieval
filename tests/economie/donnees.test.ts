import { describe, expect, it } from 'vitest';
import { MURS, SOLS, TOITS } from '../../src/donnees/materiaux';
import { METIERS } from '../../src/donnees/metiers';
import {
  EN_ATTENTE, OUVRIERS_HABITUELS, RECETTES_EXTERIEUR, RECETTES_MEUBLES, RECETTES_MURS, RECETTES_OUVERTURES, RECETTES_SOLS, RECETTES_TOITS, TAUX_DEMOLITION,
  TRANSFORMATIONS, type Recette,
} from '../../src/donnees/recettes';
import { RESSOURCES, type FicheRessource } from '../../src/donnees/ressources';
import { recetteExterieur, recetteMeuble } from '../../src/economie';
import { exterieurs, fichesPresentes, ids, meubles, niveauRequis } from './outils';

const ressources = Object.values<FicheRessource>(RESSOURCES);
const groupe = (g: string): string[] => ressources.filter((r) => r.groupe === g).map((r) => r.id);

const recettes: [string, Recette][] = [
  ...Object.entries(TRANSFORMATIONS),
  ...Object.entries(RECETTES_MEUBLES),
  ...Object.entries(EN_ATTENTE.meubles),
  ...Object.entries(RECETTES_EXTERIEUR),
  ...Object.entries(EN_ATTENTE.exterieur),
  ...Object.entries(RECETTES_MURS).flatMap(([id, r]): [string, Recette][] => [[`mur ${id}`, r.exterieur], [`cloison ${id}`, r.cloison]]),
  ...Object.entries(RECETTES_SOLS).map(([id, r]): [string, Recette] => [`sol ${id}`, r]),
  ...Object.entries(RECETTES_TOITS).map(([id, r]): [string, Recette] => [`toit ${id}`, r]),
  ...Object.entries(RECETTES_OUVERTURES),
];

describe('les 46 ressources', () => {
  it('suivent la liste du cahier des charges, groupe par groupe', () => {
    expect(ressources).toHaveLength(46);
    expect(groupe('primaire')).toEqual([
      'bois', 'pierre', 'argile', 'sable', 'charbon', 'fer', 'cuivre', 'or', 'marbre', 'lapis_lazuli', 'emeraude', 'diamant', 'ble', 'riz', 'legumes',
      'legumes_serre', 'fruits', 'laine', 'lait', 'poisson', 'peaux',
    ]);
    expect(groupe('construction')).toEqual(['planches', 'briques', 'tuiles', 'verre', 'pierre_taillee', 'marbre_poli', 'clous', 'chaux']);
    expect(groupe('nourriture')).toEqual(['farine', 'pain', 'fromage', 'biere', 'vin', 'viande', 'poisson_fume']);
    expect(groupe('bien')).toEqual(['outils', 'tissu', 'vetements', 'cuir', 'tapis', 'meubles', 'poterie', 'bougies', 'livres', 'bijoux']);
  });

  it('commencent au niveau 1 avec bois, pierre, blé et légumes seulement', () => {
    expect(ressources.filter((r) => r.niveau === 1).map((r) => r.id).sort()).toEqual(['ble', 'bois', 'legumes', 'pierre']);
    for (const r of ressources) expect(r.niveau >= 1 && r.niveau <= 9 && Number.isInteger(r.niveau), r.id).toBe(true);
  });

  it('ont une valeur de base, un terrain et un récolteur si et seulement si elles sont primaires', () => {
    for (const r of ressources) {
      const primaire = r.groupe === 'primaire';
      expect(r.valeur !== undefined && r.valeur > 0, r.id).toBe(primaire);
      expect(r.terrain !== undefined, r.id).toBe(primaire);
      expect(r.metier !== undefined, r.id).toBe(primaire);
    }
  });

  it('ont toutes un nom et une unité lisibles', () => {
    for (const r of ressources) for (const t of [r.nom, r.unite, ...r.compte]) expect(t.trim(), r.id).toBeTruthy();
    expect(new Set(ressources.map((r) => r.nom)).size).toBe(46);
  });
});

describe('les métiers', () => {
  it('ont un salaire, le paysan gagnant le moins', () => {
    for (const m of Object.values(METIERS)) if (m.id !== 'paysan') expect(m.salaire, m.id).toBeGreaterThan(METIERS.paysan.salaire);
  });

  it('servent tous à quelque chose', () => {
    const utiles = new Set([...recettes.map(([, r]) => r.metier), ...ressources.map((r) => r.metier)]);
    expect(Object.keys(METIERS).filter((m) => !utiles.has(m as never))).toEqual([]);
  });
});

describe('les recettes', () => {
  it('couvrent exactement les ressources non primaires', () => {
    expect(Object.keys(TRANSFORMATIONS).sort()).toEqual(ressources.filter((r) => r.groupe !== 'primaire').map((r) => r.id).sort());
  });

  it('demandent des ressources et des métiers connus, en quantités positives, et toujours du travail', () => {
    for (const [id, r] of recettes) {
      expect(Object.hasOwn(METIERS, r.metier), id).toBe(true);
      expect(r.jours, id).toBeGreaterThan(0);
      for (const e of ids(r.materiaux)) {
        expect(Object.hasOwn(RESSOURCES, e), `${id} : ${e}`).toBe(true);
        expect(r.materiaux[e], `${id} : ${e}`).toBeGreaterThan(0);
      }
    }
    for (const [id, t] of Object.entries(TRANSFORMATIONS)) {
      expect(t.produit, id).toBeGreaterThan(0);
      expect(ids(t.materiaux).length, id).toBeGreaterThan(0);
      expect(t.atelier, id).toBeTruthy();
    }
  });

  it('ne débloquent jamais un produit avant ses ingrédients', () => {
    for (const [id, t] of Object.entries(TRANSFORMATIONS)) expect(RESSOURCES[id as 'planches'].niveau, id).toBeGreaterThanOrEqual(niveauRequis(t.materiaux));
  });

  it('respectent les exemples de chaînes du cahier des charges', () => {
    const contient = (produit: keyof typeof TRANSFORMATIONS, ...entrees: string[]): void => expect(ids(TRANSFORMATIONS[produit].materiaux), produit).toEqual(expect.arrayContaining(entrees));
    contient('farine', 'ble');
    contient('pain', 'farine');
    contient('vin', 'fruits');
    contient('planches', 'bois');
    contient('meubles', 'planches');
    contient('clous', 'fer', 'charbon');
    contient('outils', 'fer', 'charbon');
    contient('verre', 'sable', 'charbon');
    contient('tissu', 'laine');
    contient('vetements', 'tissu');
    contient('tapis', 'tissu');
    contient('cuir', 'peaux');
    contient('livres', 'cuir');
    contient('bijoux', 'or', 'emeraude');
  });

  it('existent pour chaque fiche de meuble et d’extérieur', () => {
    for (const m of meubles) expect(() => recetteMeuble(m.id), m.id).not.toThrow();
    for (const e of exterieurs) expect(() => recetteExterieur(e.id), e.id).not.toThrow();
  });

  it('existent pour chaque matériau de mur, de sol et de toit, sans recette en trop', () => {
    expect(Object.keys(RECETTES_MURS).sort()).toEqual(Object.keys(MURS).sort());
    expect(Object.keys(RECETTES_SOLS).sort()).toEqual(Object.keys(SOLS).sort());
    expect(Object.keys(RECETTES_TOITS).sort()).toEqual(Object.keys(TOITS).sort());
    expect(ids(RECETTES_OUVERTURES.fenetre.materiaux)).toContain('verre');
  });

  it('de la liste normale ont une fiche ; les autres patientent dans EN_ATTENTE, sans doublon', () => {
    for (const id of Object.keys(RECETTES_MEUBLES)) expect(Object.hasOwn(fichesPresentes.meubles, id), id).toBe(true);
    for (const id of Object.keys(RECETTES_EXTERIEUR)) expect(Object.hasOwn(fichesPresentes.exterieur, id), id).toBe(true);
    expect(Object.keys(EN_ATTENTE.meubles).filter((id) => Object.hasOwn(RECETTES_MEUBLES, id))).toEqual([]);
    expect(Object.keys(EN_ATTENTE.exterieur).filter((id) => Object.hasOwn(RECETTES_EXTERIEUR, id))).toEqual([]);
  });

  it('comptent au mètre ce qui se trace, à l’objet ce qui se pose', () => {
    for (const e of exterieurs) if (e.mode) expect(recetteExterieur(e.id).par, e.id).toBe(e.mode === 'trace' ? 'metre' : 'objet');
  });

  it('ont des réglages de chantier sensés', () => {
    expect(TAUX_DEMOLITION).toBeGreaterThan(0);
    expect(TAUX_DEMOLITION).toBeLessThan(1);
    expect(OUVRIERS_HABITUELS).toBeGreaterThanOrEqual(1);
  });
});
