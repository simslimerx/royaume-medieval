import { ficheMobilier } from '../donnees/mobilier';
import { ABRIS } from '../simulation/donnees/chantiers';
import { ajouterChemins, texteChemin } from './chemins';
import { type Catalogue, type EntreeCatalogue, listerCatalogue, rangerCatalogue, sansLesMaisons } from './index';
import { MAISONS_BRANCHEES } from '../jeu/interface/ajouts';
import { EXPLICATIONS, ajouterNature, sorteNature } from './nature';
import { ajouterStructures, texteStructure } from './structures';
import { ajouterTerrains, texteTerrain } from './terrains';

/** Tout ce que montre la page : ce qui se pose, plus ce que la carte, l'outil Mur et les chemins ont à part. */
export const catalogueComplet = (): Catalogue => ajouterNature(ajouterTerrains(ajouterChemins(ajouterStructures(rangerCatalogue(listerCatalogue(MAISONS_BRANCHEES ? undefined : sansLesMaisons()))))));

const noticeDe = (e: EntreeCatalogue): string | undefined => {
  const f = e.source === 'mobilier' ? ficheMobilier(e.id) : undefined;
  return f?.mode === 'pose' ? f.notice : undefined;
};
/** Un abri de fortune : sa notice, et le nombre de dormeurs que fixent les règles. */
function texteAbri(e: EntreeCatalogue): string | undefined {
  if (e.source !== 'mobilier' || !Object.hasOwn(ABRIS, e.id)) return undefined;
  const { dormeurs } = ABRIS[e.id]!;
  return `${noticeDe(e) ?? ''} ${dormeurs > 1 ? `${dormeurs} personnes peuvent y dormir.` : 'Une seule personne peut y dormir.'}`.trim();
}

/** Ce que c'est, en clair, pour une fiche sans prix ni niveau, ou un objet dont le nom ne suffit pas. */
export function explicationDe(e: EntreeCatalogue): string | undefined {
  const sorte = sorteNature(e);
  return sorte ? EXPLICATIONS[sorte] : (texteTerrain(e) ?? texteChemin(e) ?? texteStructure(e) ?? texteAbri(e) ?? noticeDe(e));
}
