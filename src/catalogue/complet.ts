import { ajouterChemins, texteChemin } from './chemins';
import { type Catalogue, type EntreeCatalogue, listerCatalogue, rangerCatalogue } from './index';
import { EXPLICATIONS, ajouterNature, sorteNature } from './nature';
import { ajouterStructures, texteStructure } from './structures';
import { ajouterTerrains, texteTerrain } from './terrains';

/** Tout ce que montre la page : ce qui se pose, plus ce que la carte, l'outil Mur et les chemins ont à part. */
export const catalogueComplet = (): Catalogue => ajouterNature(ajouterTerrains(ajouterChemins(ajouterStructures(rangerCatalogue(listerCatalogue())))));

/** Ce que c'est, en clair, pour une fiche sans prix ni niveau. */
export function explicationDe(e: EntreeCatalogue): string | undefined {
  const sorte = sorteNature(e);
  return sorte ? EXPLICATIONS[sorte] : (texteTerrain(e) ?? texteChemin(e) ?? texteStructure(e));
}
