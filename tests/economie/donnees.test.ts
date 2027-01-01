import { describe, expect, it } from 'vitest';
import { EXTERIEUR } from '../../src/donnees/exterieur';
import { MURS, SOLS, TOITS } from '../../src/donnees/materiaux';
import { MEUBLES } from '../../src/donnees/meubles';
import { OUVERTURES } from '../../src/donnees/ouvertures';
import { METIERS } from '../../src/donnees/metiers';
import {
  COPRODUCTIONS, EN_ATTENTE, OUVERTURES_PAR_DEFAUT, OUVRIERS_HABITUELS, RECETTES_EXTERIEUR, RECETTES_FINITIONS, RECETTES_GARNITURES, RECETTES_GARNITURES_ROYALES, RECETTES_MEUBLES, RECETTES_MURS, RECETTES_OUVERTURES,
  BIJOUX, IDS_BIJOUX, IDS_MONTURES, RECETTES_SOLS, RECETTES_TOITS, TAUX_DEMOLITION, TRANSFORMATIONS, type Recette,
} from '../../src/donnees/recettes';
import { RESSOURCES, type FicheRessource } from '../../src/donnees/ressources';
import { recetteExterieur, recetteMeuble } from '../../src/economie';
import { PIERRES, RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { AIDES } from '../../src/simulation/donnees/metiers';
import { exterieurs, fichesPresentes, ids, meubles, niveauRequis } from './outils';

const ressources = Object.values<FicheRessource>(RESSOURCES);
const groupe = (g: string): string[] => ressources.filter((r) => r.groupe === g).map((r) => r.id);

/** Ressources qui ont une recette, seules ou avec leurs coproduits. */
const produites = [...Object.keys(TRANSFORMATIONS), ...Object.values(COPRODUCTIONS).flatMap((c) => Object.keys(c.produits))].sort();

const recettes: [string, Recette][] = [
  ...Object.entries(TRANSFORMATIONS),
  ...Object.entries(COPRODUCTIONS),
  ...Object.entries(BIJOUX),
  ...Object.entries(RECETTES_MEUBLES),
  ...Object.entries(EN_ATTENTE.meubles),
  ...Object.entries(RECETTES_FINITIONS),
  ...[...Object.values(RECETTES_GARNITURES).flatMap((g) => Object.values(g)), ...Object.values(RECETTES_GARNITURES_ROYALES).flat()].map((g): [string, Recette] => [g.nom, g]),
  ...Object.entries(RECETTES_EXTERIEUR),
  ...Object.entries(EN_ATTENTE.exterieur),
  ...Object.entries(RECETTES_MURS).flatMap(([id, r]): [string, Recette][] => [[`mur ${id}`, r.exterieur], [`cloison ${id}`, r.cloison]]),
  ...Object.entries(RECETTES_SOLS).map(([id, r]): [string, Recette] => [`sol ${id}`, r]),
  ...Object.entries(RECETTES_TOITS).map(([id, r]): [string, Recette] => [`toit ${id}`, r]),
  ...Object.entries(RECETTES_OUVERTURES),
];

describe('les ressources', () => {
  it('suivent la liste du cahier des charges, groupe par groupe', () => {
    expect(ressources).toHaveLength(108);
    expect(groupe('primaire')).toEqual([
      'bois', 'pierre', 'argile', 'sable', 'charbon', 'fer', 'cuivre', 'argent', 'or', 'marbre', 'lapis_lazuli', 'emeraude', 'diamant', 'ble', 'riz', 'legumes',
      'fruits', 'laine', 'lait', 'poisson', 'peaux', 'fourrage', 'graines_plants', 'paille', 'osier', 'plomb', 'etain', 'ardoise', 'gres', 'calcaire', 'teinture', 'plumes', 'oeufs', 'sel',
      // Chapitre 4 : ce que donne un coup de pioche, et ce que donne la meule.
      'minerai_fer', 'minerai_cuivre', 'minerai_etain', 'minerai_plomb', 'minerai_argent', 'minerai_or', 'lapis_brut', 'emeraude_brute', 'diamant_brut', 'charbon_bois',
      // Chapitre 5 : leur place est prête.
      'fil', 'lin', 'fourrures',
      // Chapitre 6 : ce que donne la vigne.
      'raisin',
    ]);
    expect(groupe('importee')).toEqual(['bois_precieux']);
    expect(groupe('construction')).toEqual(['planches', 'briques', 'tuiles', 'verre', 'pierre_taillee', 'marbre_poli', 'clous', 'chaux', 'bronze', 'acier']);
    expect(groupe('nourriture')).toEqual(['farine', 'pain', 'fromage', 'biere', 'vin', 'viande', 'poisson_fume', 'legumes_serre', 'miel']);
    expect(groupe('bien')).toEqual(['outils', 'tissu', 'vetements', 'habits_paysan', 'habits_chauds', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour', 'manteaux', 'capuchons', 'chapeaux', 'chaperons', 'cuir', 'tapis', 'meubles', 'poterie', 'bouteilles', 'bougies', 'livres', ...IDS_BIJOUX, ...IDS_MONTURES, 'suif', 'cire']);
    expect(Object.fromEntries(['primaire', 'importee', 'construction', 'nourriture', 'bien'].map((g) => [g, groupe(g).length]))).toEqual({ primaire: 48, importee: 1, construction: 10, nourriture: 9, bien: 40 });
  });

  it('sont exactement huit au départ : les quatre premières, et de quoi faire chaume, torchis, paniers et jardin', () => {
    expect(ressources.filter((r) => r.niveau === 1).map((r) => r.id).sort()).toEqual(['argile', 'ble', 'bois', 'graines_plants', 'legumes', 'osier', 'paille', 'pierre']);
    for (const r of ressources) expect(r.niveau >= 1 && r.niveau <= 9 && Number.isInteger(r.niveau), r.id).toBe(true);
  });

  it('ont un terrain si et seulement si elles sont primaires', () => {
    for (const r of ressources) expect(r.terrain !== undefined, r.id).toBe(r.groupe === 'primaire');
  });

  it('importées, elles n’ont qu’un prix d’achat : ni terrain, ni récolteur, ni recette', () => {
    for (const r of ressources.filter((x) => x.groupe === 'importee')) {
      expect(r.valeur, r.id).toBeGreaterThan(0);
      expect([r.terrain, r.metier], r.id).toEqual([undefined, undefined]);
      expect(produites, r.id).not.toContain(r.id);
    }
  });

  it('du pays, elles ont soit une valeur et un récolteur, soit une recette, jamais les deux', () => {
    for (const r of ressources.filter((x) => x.groupe !== 'importee')) {
      const recoltee = !produites.includes(r.id);
      expect(r.valeur !== undefined && r.valeur > 0, r.id).toBe(recoltee);
      expect(r.metier !== undefined, r.id).toBe(recoltee);
      if (recoltee) expect(r.groupe, r.id).toBe('primaire');
    }
  });

  it('servent toutes à quelque chose, sauf ce qui se mange, se porte ou se vend tel quel', () => {
    const utiles = new Set(recettes.flatMap(([, r]) => ids(r.materiaux) as string[]));
    const finales = [...groupe('nourriture'), 'riz', 'legumes', 'fruits', 'oeufs', 'outils', 'vetements', 'habits_paysan', 'habits_chauds', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour', 'manteaux', 'capuchons', 'chapeaux', 'chaperons', 'meubles', 'livres', ...IDS_BIJOUX, 'fil', 'lin',
      // Chapitre 6 : les bouteilles se vendent, c'est tout.
      'bouteilles'];
    // Les minerais, les pierres brutes et le charbon de bois vont aux fours, dont les recettes ont leur table à part.
    const auFour = new Set(Object.values(RECETTES_FOUR).flatMap((r) => Object.keys(r.materiaux)).concat(Object.values(PIERRES).map((p) => p.brute), 'charbon_bois'));
    // Le fil se vend ; le lin à filer se tisse au métier, dont la recette a sa table à part (chapitre 5, partie A).
    expect(ressources.filter((r) => !utiles.has(r.id) && !auFour.has(r.id) && !finales.includes(r.id)).map((r) => r.id)).toEqual([]);
    // Plus aucune n'attend : toutes se trouvent ou se font.
    expect(ressources.filter((r) => r.attend).map((r) => r.id)).toEqual([]);
    expect(IDS_BIJOUX).toHaveLength(14);
  });

  it('ont toutes un nom et une unité lisibles', () => {
    for (const r of ressources) for (const t of [r.nom, r.unite, ...r.compte]) expect(t.trim(), r.id).toBeTruthy();
    expect(new Set(ressources.map((r) => r.nom)).size).toBe(108);
  });
});

describe('les métiers', () => {
  it('ont un salaire, le paysan gagnant le moins', () => {
    for (const m of Object.values(METIERS)) if (m.id !== 'paysan') expect(m.salaire, m.id).toBeGreaterThan(METIERS.paysan.salaire);
  });

  it('servent tous à quelque chose : une recette, une récolte, ou une aide ; sinon ils disent ce qu’ils attendent', () => {
    const utiles = new Set([...recettes.map(([, r]) => r.metier), ...ressources.filter((r) => !r.attend || r.id.includes('brut') || r.id.startsWith('minerai') || r.id === 'charbon_bois').map((r) => r.metier)]);
    expect(Object.values(METIERS).filter((m) => !utiles.has(m.id as never) && !Object.hasOwn(AIDES, m.id) && !m.attend).map((m) => m.id)).toEqual([]);
    // Jamais les deux : un métier grisé n'a pas d'ouvrage du tout.
    for (const m of Object.values(METIERS)) if (m.attend !== undefined) expect([m.attend.length > 3, utiles.has(m.id as never), Object.hasOwn(AIDES, m.id)], m.id).toEqual([true, false, false]);
    expect([Object.keys(METIERS).length, Object.keys(AIDES).length, Object.values(METIERS).filter((m) => m.attend).length]).toEqual([71, 28, 11]);
    // Un métier nouveau n'est jamais celui d'une recette d'avant : les prix ne bougent pas.
    for (const [id, r] of recettes) expect(Object.hasOwn(AIDES, r.metier), id).toBe(false);
    expect(new Set(Object.values(METIERS).map((m) => m.nom)).size).toBe(71);
  });
});

describe('les recettes', () => {
  it('couvrent toutes les ressources non primaires, une seule fois chacune', () => {
    expect(new Set(produites).size).toBe(produites.length);
    for (const r of ressources) if (r.groupe !== 'primaire' && r.groupe !== 'importee') expect(produites, r.id).toContain(r.id);
    for (const id of produites) expect(Object.hasOwn(RESSOURCES, id), id).toBe(true);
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
    for (const [nom, c] of Object.entries(COPRODUCTIONS)) for (const p of Object.keys(c.produits)) expect(RESSOURCES[p as 'planches'].niveau, `${nom} : ${p}`).toBeGreaterThanOrEqual(niveauRequis(c.materiaux));
    for (const f of Object.values(BIJOUX)) expect(f.niveau, f.nom).toBeGreaterThanOrEqual(niveauRequis(f.materiaux));
    // Un produit ne se débloque pas avant le plus modeste des objets qui le fabriquent.
    for (const [id, t] of Object.entries(TRANSFORMATIONS)) if (t.objets) {
      expect(RESSOURCES[id as 'planches'].niveau, id).toBeGreaterThanOrEqual(Math.min(...t.objets.map((o) => exterieurs.find((e) => e.id === o)!.niveau)));
    }
  });

  it('obtiennent ensemble le blé et la paille ; la viande, le suif et les peaux ; la cire et le miel', () => {
    expect(Object.values(COPRODUCTIONS).map((c) => Object.keys(c.produits))).toEqual([['ble', 'paille'], ['viande', 'suif', 'peaux'], ['cire', 'miel']]);
  });

  it('respectent les exemples de chaînes du cahier des charges', () => {
    const contient = (produit: keyof typeof TRANSFORMATIONS, ...entrees: string[]): void => expect(ids(TRANSFORMATIONS[produit].materiaux), produit).toEqual(expect.arrayContaining(entrees));
    contient('farine', 'ble');
    contient('pain', 'farine');
    contient('vin', 'raisin');
    contient('planches', 'bois');
    contient('meubles', 'planches');
    contient('clous', 'fer', 'charbon');
    contient('outils', 'fer', 'charbon');
    contient('verre', 'sable', 'charbon');
    contient('tissu', 'laine');
    contient('vetements', 'tissu');
    contient('habits_chauds', 'peaux');
    contient('beaux_habits', 'teinture');
    contient('tapis', 'tissu');
    contient('cuir', 'peaux');
    contient('livres', 'cuir');
    contient('legumes_serre', 'verre');
    contient('bijoux', 'or');
    for (const r of Object.values(BIJOUX)) for (const x of Object.keys(r.materiaux)) expect(['cuivre', 'argent', 'or', 'lapis_lazuli', 'emeraude', 'diamant']).toContain(x);
  });

  it('existent pour chaque fiche de meuble et d’extérieur', () => {
    for (const m of meubles) expect(() => recetteMeuble(m.id), m.id).not.toThrow();
    for (const e of exterieurs) expect(() => recetteExterieur(e.id), e.id).not.toThrow();
  });

  it('mettent de l’étain dans l’étain, et du bois précieux dans tout ce qui est marqueté', () => {
    for (const id of ['baignoire_etain', 'buffet']) expect(ids(recetteMeuble(id).materiaux), id).toContain('etain');
    expect(ids(recetteMeuble('baignoire_etain').materiaux)).not.toEqual(expect.arrayContaining(['plomb']));
    expect(ids(RECETTES_FINITIONS.marquete.materiaux)).toContain('bois_precieux');
    const marquetes = Object.values(MEUBLES).filter((m) => m.id === 'armoire_marquetee' || (m.finition === 'marquete' && recetteMeuble(m.id).materiaux.planches));
    expect(marquetes.length).toBeGreaterThanOrEqual(5);
    for (const m of marquetes) expect(ids(recetteMeuble(m.id).materiaux), m.id).toContain('bois_precieux');
  });

  it('mettent de l’argent dans l’argenterie, plus cher que le cuivre et moins que l’or', () => {
    for (const id of ['commode', 'secretaire', 'table_sculptee', 'table_marquetee', 'baignoire_etain', 'torchere', 'comptoir_marbre', 'office_royal']) expect(ids(recetteMeuble(id).materiaux), id).toContain('argent');
    expect(ids(RECETTES_GARNITURES.bain.dore.materiaux)).toContain('argent');
    expect(RESSOURCES.argent.valeur).toBeGreaterThan(2 * RESSOURCES.cuivre.valeur!);
    expect(RESSOURCES.argent.valeur).toBeLessThan(RESSOURCES.or.valeur! / 2);
  });

  it('existent pour chaque matériau de mur, de sol et de toit, sans recette en trop', () => {
    expect(Object.keys(RECETTES_MURS).sort()).toEqual(Object.keys(MURS).sort());
    expect(Object.keys(RECETTES_SOLS).sort()).toEqual(Object.keys(SOLS).sort());
    expect(Object.keys(RECETTES_TOITS).sort()).toEqual(Object.keys(TOITS).sort());
  });

  it('existent pour chaque modèle de porte et de fenêtre, le verre venant avec la richesse', () => {
    expect(Object.keys(RECETTES_OUVERTURES).sort()).toEqual(Object.keys(OUVERTURES).sort());
    for (const o of Object.values(OUVERTURES)) expect(ids(RECETTES_OUVERTURES[o.id]!.materiaux).includes('verre'), o.id).toBe(o.type === 'fenetre' && o.niveau >= 3);
    for (const id of ['fenetre_losanges', 'vitrail']) expect(ids(RECETTES_OUVERTURES[id]!.materiaux)).toEqual(expect.arrayContaining(['verre', 'plomb']));
    expect(ids(RECETTES_OUVERTURES.vitrail!.materiaux)).toContain('teinture');
    for (const [type, id] of Object.entries(OUVERTURES_PAR_DEFAUT)) expect(OUVERTURES[id]!.type).toBe(type);
  });

  it('plantent toujours avec des graines ou des plants, et ne font rien pousser d’autre', () => {
    for (const [id, f] of Object.entries(EXTERIEUR)) {
      const plante = id === 'haie' || (id !== 'rocher' && ['arbre', 'vegetation', 'fleurs'].includes(f.categorie));
      expect(ids(recetteExterieur(id).materiaux).includes('graines_plants'), id).toBe(plante);
    }
  });

  it('ont toutes une fiche : plus rien n’est en attente', () => {
    for (const id of Object.keys(RECETTES_MEUBLES)) expect(Object.hasOwn(fichesPresentes.meubles, id), id).toBe(true);
    for (const id of Object.keys(RECETTES_EXTERIEUR)) expect(Object.hasOwn(fichesPresentes.exterieur, id), id).toBe(true);
    expect(EN_ATTENTE).toEqual({ meubles: {}, exterieur: {} });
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
