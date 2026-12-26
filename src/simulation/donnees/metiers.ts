import type { IdMetier } from '../../donnees/metiers';

/**
 * Ce qu'un métier du premier lot du chapitre 4 change à un ouvrage qui existe déjà. À PART des recettes : le métier d'une recette entre dans son
 * prix, on n'y touche jamais. Un métier nouveau est ici, ou marqué `attend` dans `src/donnees/metiers.ts`. Aucune logique ici.
 */
export interface Aide {
  /** Ce qu'il change, après « Il » ou « Elle ». */
  dit: string;
}
export const AIDES: Readonly<Partial<Record<IdMetier, Aide>>> = {
  cuisinier: { dit: 'réussit les meilleurs plats, et en tire plus de rations' },
  couvreur: { dit: 'couvre et répare les toits plus vite, et ils vieillissent moins' },
  charbonnier: { dit: 'tire plus de charbon de bois de la même meule' },
  chaufournier: { dit: 'tire plus de chaux de chaque fournée' },
  tuilier: { dit: 'tire plus de briques et de tuiles de chaque fournée' },
  terrassier: { dit: 'creuse et remblaie plus vite' },
  puisatier: { dit: 'creuse deux fois plus vite les puits, d’eau ou de mine' },
  charretier: { dit: 'charge et décharge plus vite, et en emporte davantage' },
  marechal_ferrant: { dit: 'ferre le cheval, qui va plus vite' },
  charron: { dit: 'fabrique une charrette, et l’araire plus vite' },
  bourrelier: { dit: 'coud des outres plus grandes et de meilleurs harnais' },
  tonnelier: { dit: 'fait tonneaux, baquets et seaux deux fois plus vite' },
  boucher: { dit: 'tire plus de viande de chaque prise' },
  saunier: { dit: 'sale la viande et le poisson, qui se gardent plus longtemps' },
  cordier: { dit: 'fait des collets et des lignes qui durent plus longtemps' },
  fileuse: { dit: 'tire plus de tissu du lin' },
  herboriste: { dit: 'cueille plus d’herbes, et l’on guérit plus vite' },
  soigneur: { dit: 'guérit un malade deux fois plus vite' },
  menestrel: { dit: 'donne plus d’entrain à la fête' },
  intendant: { dit: 'tient le babillard à ta place et dit ce qui manque' },
  armurier: { dit: 'forge des outils d’acier et de bronze qui durent plus longtemps' },
};
