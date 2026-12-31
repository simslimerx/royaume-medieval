import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { D_ATELIER } from '../../src/donnees/meubles';
import { paysDAteliers } from '../../src/jeu/banc/ateliers';
import { lireVersion } from '../../src/jeu/interface/meubler/donnees';
import { lireMeuble } from '../../src/jeu/interface/meubler/lecture';
import { entreeMeuble } from '../../src/jeu/interface/meubler/rubriques';
import { detailDe, modelesDeSorte } from '../../src/jeu/interface/construire/modeles';
import { caseDuModele } from '../../src/jeu/interface/construire/sections';
import type { Session } from '../../src/jeu/interface/session';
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
    // Dans la liste de sa case : la ligne se lit, son bouton reste gris, et l'on ne donne pas un prix que l'on ne paiera pas ici.
    const { quoi } = caseDuModele(e, { source: 'meuble', id: LIT })!;
    const m = quoi.genre === 'sorte' ? modelesDeSorte(e, quoi.sorte).find((x) => x.entree?.id === LIT)! : null;
    expect(m).toMatchObject({ acquis: true, dispo: { texte: 'Se fait à l’atelier' } });
    expect(detailDe({ partie: { etat: e }, vit: true } as unknown as Session, quoi, m!)).toEqual({ temps: 'Se fait à l’atelier', lignes: [], note: 'Ne se commande pas ici : il se fait à son atelier.' });
    // En Atelier libre, sans simulation, rien ne change.
    const { simulation: _s, ...libre } = e;
    expect(offre(libre, lit).permis).toBe(true);
  });
});
