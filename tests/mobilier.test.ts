import { describe, expect, it } from 'vitest';
import { EXTERIEUR } from '../src/donnees/exterieur';
import { MEUBLES } from '../src/donnees/meubles';
import { type DefMobilier, MOBILIER, ficheMobilier } from '../src/donnees/mobilier';
import { NIVEAUX } from '../src/donnees/niveaux';
import type { Vec } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { creerMobilier, creerTraceMobilier } from '../src/rendu/mobilier';

const LIGNE: Vec[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 5, y: 3.2 }, { x: 6, y: 3.6 }];
const CARRE: Vec[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
const fiches = Object.entries<DefMobilier>(MOBILIER);

describe('catalogue du mobilier', () => {
  for (const [id, fiche] of fiches) {
    fiche.modeles.forEach(({ nom }, modele) => {
      it(`construit ${id}, modèle « ${nom} »`, () => {
        const listes =
          fiche.mode === 'pose'
            ? [creerMobilier(id, 2, 3, 0.4, { graine: 5, modele })]
            : [creerTraceMobilier(id, LIGNE, { graine: 5, modele }), creerTraceMobilier(id, CARRE, { graine: 5, modele, ferme: true })];
        for (const objets of listes) {
          expect(objets.length).toBeGreaterThan(0);
          const lumieres = objets.flatMap((o) => o.lumieres?.(envPourHeure(23)) ?? []);
          expect(lumieres.length > 0).toBe(!!fiche.lumiere);
          for (const l of lumieres) expect(l.rayon).toBe(fiche.lumiere!.rayon);
        }
      });
    });

    it(`a une fiche cohérente : ${id}`, () => {
      expect(fiche.modeles.length).toBeGreaterThanOrEqual(2);
      expect(fiche.modeles.length).toBeLessThanOrEqual(3);
      expect(new Set(fiche.modeles.map((m) => m.nom)).size).toBe(fiche.modeles.length);
      expect(NIVEAUX.some((n) => n.numero === fiche.niveau)).toBe(true);
      expect(fiche.hauteur).toBeGreaterThan(0);
      if (fiche.categorie === 'lumiere') expect(fiche.lumiere).toBeDefined();
    });

    it(`n'a pas d'identifiant déjà pris : ${id}`, () => {
      expect(Object.hasOwn(EXTERIEUR, id)).toBe(false);
      expect(Object.hasOwn(MEUBLES, id)).toBe(false);
    });
  }

  it('refuse un identifiant inconnu ou du mauvais mode', () => {
    expect(ficheMobilier('toString')).toBeUndefined();
    expect(() => creerMobilier('palissade', 0, 0, 0)).toThrow();
    expect(() => creerTraceMobilier('puits', LIGNE)).toThrow();
  });

  it('ne construit rien pour un simple toucher', () => {
    expect(creerTraceMobilier('palissade', [{ x: 1, y: 1 }, { x: 1, y: 1 }])).toEqual([]);
    expect(creerTraceMobilier('fanions', [])).toEqual([]);
  });

  it('accepte un tracé très court et sans graine', () => {
    for (const [id, fiche] of fiches) if (fiche.mode === 'trace') expect(creerTraceMobilier(id, [{ x: 1, y: 1 }, { x: 1.3, y: 1.1 }]).length).toBeGreaterThan(0);
  });
});
