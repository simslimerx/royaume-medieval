import { RESSOURCES, type FicheRessource } from '../../src/donnees/ressources';

export const ressource = (id: string): FicheRessource | undefined => (RESSOURCES as Record<string, FicheRessource>)[id];
