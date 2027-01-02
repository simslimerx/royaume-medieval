import { type Demande, executer } from '../catalogue/demandes';
import { type Maison, type Source, peindreMaison, peindrePiece, peindreTerrain } from './scenes';

/** Les dessins de la planche : ceux du catalogue, et les grandes scènes. */
export type DemandeStyle = Demande | { genre: 'terrain' } | { genre: 'maison'; nom: Maison; toit: 'ferme' | 'ouvert' } | { genre: 'piece'; source: Source };

export function executerStyle(canevas: HTMLCanvasElement, d: DemandeStyle, nuit: boolean): void {
  switch (d.genre) {
    case 'terrain': return peindreTerrain(canevas, nuit);
    case 'maison': return peindreMaison(canevas, d.nom, d.toit, nuit);
    case 'piece': return peindrePiece(canevas, d.source);
    default: return executer(canevas, d, nuit);
  }
}
