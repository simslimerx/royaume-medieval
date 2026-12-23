import type { Saison } from '../carte/contrat';
import type { IdFinition } from '../donnees/finitions';
import type { IdRessource } from '../donnees/ressources';
import { dessinerRessource } from '../rendu/ressources';
import { entreesDe, listerCatalogue } from './index';
import { ajouterNature } from './nature';
import { climatDe } from './saisons';
import { dessinerFinition, dessinerVignette } from './vignette';

/** Un dessin décrit par des données seules : il peut ainsi se faire dans la page ou dans un ouvrier (Web Worker). */
export type Demande =
  | { genre: 'vignette'; /** `cle` de la fiche. */ cle: string; modele: number; hauteur?: number; finition?: IdFinition; garniture?: number; saison?: Saison }
  | { genre: 'finition'; id: IdFinition }
  | { genre: 'ressource'; id: IdRessource };

let parCle: Map<string, ReturnType<typeof entreesDe>[number]> | undefined;

export function executer(canevas: HTMLCanvasElement, d: Demande, nuit: boolean): void {
  if (d.genre === 'finition') return dessinerFinition(canevas, d.id, nuit);
  if (d.genre === 'ressource') return dessinerRessource(canevas.getContext('2d')!, d.id, canevas.width, { nuit });
  parCle ??= new Map(ajouterNature(listerCatalogue()).sections.flatMap(entreesDe).map((e) => [e.cle, e]));
  const e = parCle.get(d.cle);
  if (!e) throw new Error(`Fiche inconnue : ${d.cle}`);
  dessinerVignette(canevas, e, d.modele, nuit, d.hauteur, d.finition, d.garniture, d.saison && climatDe(d.saison));
}
