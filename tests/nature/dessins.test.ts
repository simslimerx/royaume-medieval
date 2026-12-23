import { describe, expect, it } from 'vitest';
import { type Climat, ESPECES, type Lieu, TYPES_LIEU } from '../../src/carte/contrat';
import { ANIMAUX, LIEUX, ROCHERS, type TypeRocher } from '../../src/donnees/nature';
import { enregistrerOmbre } from '../../src/jeu/moteur/enregistreur';
import type { ObjetScene } from '../../src/rendu/contrat';
import { envPourHeure } from '../../src/rendu/env';
import { creerAnimaux, creerLieu, creerRocherSauvage } from '../../src/rendu/nature';

const HIVER: Climat = { saison: 'hiver', jourDeSaison: 5, annee: 1, poids: { printemps: 0, ete: 0, automne: 0.2, hiver: 0.8 }, neige: 0.7, gel: 0.5 };
const rocher = (type: string, modele: number) => ({ id: `s:0:0:${modele}`, type, modele, x: 0, y: 0, angle: 0, echelle: 1 });
/** Le moteur du jeu déduit la hauteur de chaque point d'ombre : il refuse toute ombre qui ne s'y prête pas. */
function verifierOmbre(objets: ObjetScene[]): void {
  const { maillage, tampons } = enregistrerOmbre(objets, envPourHeure(15));
  expect((maillage?.sommets.length ?? 0) + tampons.length).toBeGreaterThan(0);
  expect(maillage?.sommets.every(Number.isFinite) ?? true).toBe(true);
}

describe('rochers sauvages', () => {
  it('ont exactement les modèles attendus par le générateur', () => {
    expect(ROCHERS.rocher_sauvage.modeles.length).toBe(4);
    expect(ROCHERS.affleurement.modeles.length).toBe(3);
  });
  for (const type of Object.keys(ROCHERS) as TypeRocher[]) {
    ROCHERS[type].modeles.forEach(({ nom }, modele) => {
      it(`${type}, « ${nom} » : se construit, projette son ombre, sans lumière`, () => {
        for (const climat of [undefined, HIVER]) {
          const objets = creerRocherSauvage(rocher(type, modele), { climat });
          expect(objets.length).toBeGreaterThan(0);
          expect(objets.some((o) => o.lumieres)).toBe(false);
          verifierOmbre(objets);
        }
      });
    });
  }
  it('refuse un type inconnu', () => {
    expect(() => creerRocherSauvage(rocher('toString', 0))).toThrow();
  });
});

describe('lieux à découvrir', () => {
  for (const type of TYPES_LIEU) {
    it(`${type} : deux modèles, 6 à 16 m d'emprise, aucune lumière propre`, () => {
      const fiche = LIEUX[type];
      expect(new Set(fiche.modeles.map((m) => m.nom)).size).toBe(2);
      expect(fiche.rayon * 2).toBeGreaterThanOrEqual(6);
      expect(fiche.rayon * 2).toBeLessThanOrEqual(16);
      for (const modele of [0, 1]) {
        const lieu: Lieu = { id: `l:${modele}`, type, modele, x: 40, y: 30, angle: 0.7, rayon: fiche.rayon };
        for (const climat of [undefined, HIVER]) {
          const objets = creerLieu(lieu, { climat });
          expect(objets.some((o) => o.lumieres)).toBe(false);
          verifierOmbre(objets);
        }
      }
    });
  }
});

describe('animaux', () => {
  it('ont tous une fiche, et un objet par individu', () => {
    for (const espece of ESPECES) {
      expect(ANIMAUX[espece].longueur).toBeGreaterThan(0.3);
      const objets = creerAnimaux({ id: 'a:0:0:1', espece, x: 5, y: 5, domaine: 6, nombre: 3 }, 12.5);
      expect(objets.length).toBe(3);
      expect(objets.every((o) => !!o.dessinerOmbre === (espece !== 'poisson'))).toBe(true);
    }
  });
});
