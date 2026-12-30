import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { D_ATELIER } from '../../src/donnees/meubles';
import { paysDAteliers } from '../../src/jeu/banc/ateliers';
import { lireVersion } from '../../src/jeu/interface/meubler/donnees';
import { lireMeuble } from '../../src/jeu/interface/meubler/lecture';
import { entreeMeuble } from '../../src/jeu/interface/meubler/rubriques';
import { offre } from '../../src/jeu/interface/tiroirs/offre';
import { brancherCarte } from '../../src/modele';

/** Ce qui se fait à un atelier ne se commence plus depuis Construire : la fiche dit où il se fait, et jamais « Déjà à toi » quand ce n'est pas vrai. */
const LIT = 'lit_planches';
beforeAll(() => brancherCarte(generateur, climatPour));
afterAll(() => { (D_ATELIER as Set<string>).delete(LIT); });
describe('dans Construire', () => {
  it('un meuble d’atelier se voit, mais ne se prend pas', () => {
    const { e } = paysDAteliers();
    const lit = entreeMeuble(LIT)!;
    expect(offre(e, lit).permis).toBe(true);
    expect(lireVersion(e, lit).acquis).toBeUndefined();
    (D_ATELIER as Set<string>).add(LIT);
    expect(offre(e, lit)).toEqual({ visible: true, permis: false });
    expect(lireVersion(e, lit).dispo).toMatchObject({ texte: 'Se fait à l’atelier', raison: 'Ne se commande pas ici : il se fait à son atelier.' });
    expect(lireMeuble(e, lit).prix).toEqual({ lignes: [], phrases: ['Ne se commande pas ici : il se fait à son atelier.'] });
    // En Atelier libre, sans simulation, rien ne change.
    const { simulation: _s, ...libre } = e;
    expect(offre(libre, lit).permis).toBe(true);
  });
});
