import { describe, expect, it } from 'vitest';
import { COTE_BLOC_SAUVAGES } from '../../src/carte/contrat';
import { animauxDuBloc } from '../../src/carte/animaux';
import { genererCarte } from '../../src/carte';
import { ANIMAUX } from '../../src/donnees/nature';
import { envPourHeure } from '../../src/rendu/env';
import { enregistrerOmbre } from '../../src/jeu/moteur/enregistreur';
import { aspectAnimal, creerAnimaux, estLievre } from '../../src/rendu/nature';

describe('lièvres', () => {
  it('environ un groupe de lapins sur cinq, toujours le même, quel que soit son nombre', () => {
    // Sur les identifiants que donne la carte (`a:<bx>:<by>:<n>`) : un petit pays n'a qu'une dizaine de groupes, trop peu pour juger.
    const ids = Array.from({ length: 10000 }, (_, i) => `a:${i % 100}:${Math.floor(i / 100)}:0`);
    const part = ids.filter((id) => estLievre({ id, espece: 'lapin' })).length / ids.length;
    expect(part).toBeGreaterThan(0.18);
    expect(part).toBeLessThan(0.22);
    const carte = genererCarte(7, 'moyenne');
    const n = Math.ceil(carte.cote / COTE_BLOC_SAUVAGES);
    const tous = Array.from({ length: n * n }, (_, i) => animauxDuBloc(carte, i % n, Math.floor(i / n))).flat();
    const lievres = tous.filter(estLievre);
    expect(lievres.length).toBeGreaterThan(0);
    expect(lievres.every((a) => a.espece === 'lapin')).toBe(true);
    for (const a of lievres) {
      const seul = { ...a, nombre: 1 };
      expect(estLievre(seul)).toBe(true);
    }
  });

  it('un lièvre a sa taille et son ombre ; les autres animaux gardent leur fiche', () => {
    const id = Array.from({ length: 200 }, (_, i) => `a:1:${i}:0`).find((x) => estLievre({ id: x, espece: 'lapin' }))!;
    expect(aspectAnimal({ id, espece: 'lapin' }).longueur).toBeGreaterThan(ANIMAUX.lapin.longueur * 1.3);
    expect(aspectAnimal({ id, espece: 'renard' })).toMatchObject({ longueur: ANIMAUX.renard.longueur, hauteur: ANIMAUX.renard.hauteur });
    for (const t of [3, 20, 41]) expect(enregistrerOmbre(creerAnimaux({ id, espece: 'lapin', x: 0, y: 0, domaine: 6, nombre: 3 }, t), envPourHeure(15)).maillage!.sommets.every(Number.isFinite)).toBe(true);
  });
});
