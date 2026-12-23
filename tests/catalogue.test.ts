import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { entreesDe, filtrerCatalogue, listerCatalogue, niveauxPresents, texteNiveau, texteTaille } from '../src/catalogue';
import { EXTERIEUR } from '../src/donnees/exterieur';
import { MURS, SOLS, TOITS } from '../src/donnees/materiaux';
import { MEUBLES } from '../src/donnees/meubles';
import { NIVEAUX } from '../src/donnees/niveaux';

const SOURCES = { murs: MURS, sols: SOLS, toits: TOITS, meubles: MEUBLES, exterieur: EXTERIEUR };
const catalogue = listerCatalogue();
const entrees = catalogue.sections.flatMap(entreesDe);

describe('catalogue', () => {
  it('contient chaque id de chaque fichier de données exactement une fois', () => {
    const attendus = [
      ...Object.keys(MURS).map((id) => `mur-${id}`),
      ...Object.keys(SOLS).map((id) => `sol-${id}`),
      ...Object.keys(TOITS).map((id) => `toit-${id}`),
      ...Object.keys(MEUBLES).map((id) => `meuble-${id}`),
      ...Object.keys(EXTERIEUR).map((id) => `exterieur-${id}`),
    ];
    expect(entrees.map((e) => e.cle).sort()).toEqual(attendus.sort());
    expect(catalogue.nbElements).toBe(attendus.length);
  });

  it('lit tous les fichiers de données (un nouveau fichier doit être branché dans le catalogue)', () => {
    expect(readdirSync('src/donnees').sort()).toEqual(['exterieur.ts', 'materiaux.ts', 'meubles.ts', 'niveaux.ts']);
  });

  it('nomme chaque élément et chaque modèle', () => {
    expect(catalogue.signalements).toEqual([]);
    for (const e of entrees) {
      expect(e.nom, e.cle).toBeTruthy();
      expect(e.modeles.length, e.cle).toBeGreaterThan(0);
      for (const m of e.modeles) expect(m, e.cle).toBeTruthy();
    }
  });

  it("range les sections dans l'ordre demandé", () => {
    expect(catalogue.sections.map((s) => s.titre)).toEqual([
      'Murs', 'Sols', 'Toits', 'Meubles', 'Arbres et plantes', 'Clôtures, murets et haies', 'Lumières extérieures',
    ]);
  });

  it('montre une ligne ajoutée aux données, même dans une catégorie inconnue, et signale ce qui manque', () => {
    const c = listerCatalogue({
      ...SOURCES,
      meubles: { ...MEUBLES, trone: { ...MEUBLES.chaise!, id: 'trone', nom: '', categorie: 'apparat' as never } },
      exterieur: { ...EXTERIEUR, puits: { ...EXTERIEUR.buisson, nom: 'Puits', categorie: 'eau' as never } },
    });
    const cles = c.sections.flatMap(entreesDe).map((e) => e.cle);
    expect(cles).toContain('meuble-trone');
    expect(cles).toContain('exterieur-puits');
    expect(c.nbElements).toBe(catalogue.nbElements + 2);
    expect(c.signalements).toHaveLength(3);
  });

  it('écrit les tailles en français', () => {
    expect(texteTaille({ forme: 'rectangle', l: 1.2, h: 2 })).toBe('1,2 × 2 m');
    expect(texteTaille({ forme: 'rond', diametre: 0.6, bras: 0.62 })).toBe('Pied de 0,6 m, bras de 0,62 m');
  });

  it("place chaque élément sur l'échelle des neuf niveaux", () => {
    expect(NIVEAUX.map((n) => n.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(new Set(NIVEAUX.map((n) => n.id)).size).toBe(9);
    for (const e of entrees) expect(NIVEAUX.map((n) => n.numero), e.cle).toContain(e.niveau);
    expect(texteNiveau(3)).toBe('Niveau 3 · Artisan');
  });

  it('filtre par niveau sans rien perdre ni laisser de section vide', () => {
    const niveaux = niveauxPresents(catalogue);
    const parNiveau = niveaux.map((n) => filtrerCatalogue(catalogue, n.numero));
    expect(parNiveau.reduce((s, c) => s + c.nbElements, 0)).toBe(catalogue.nbElements);
    for (const [i, c] of parNiveau.entries()) {
      for (const s of c.sections) for (const g of s.groupes) expect(g.entrees.length).toBeGreaterThan(0);
      for (const e of c.sections.flatMap(entreesDe)) expect(e.niveau).toBe(niveaux[i]!.numero);
    }
    expect(filtrerCatalogue(catalogue).nbElements).toBe(catalogue.nbElements);
  });
});
