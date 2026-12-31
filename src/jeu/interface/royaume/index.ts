/** L'écran des ressources et la page Royaume. Mode d'emploi : GUIDE.md. */
import './royaume.css';
import './standard.css';
import './gens.css';
import './argent.css';
import './equipement.css';

export type { SourceCommerce } from './commerce';
export type { Commande, SujetGens } from './outils';
export { type Bande, creerBande } from './bande';
export { type NomIconeRoyaume, iconeRoyaume } from './icones';
export { ARRIVEE, type OptionsLettre, type VueLettre, creerVueLettre } from './lettre';
export { type PageRoyaume, creerPageRoyaume } from './page';
export { ONGLETS_ROYAUME, type EcranRoyaume, type OngletRoyaume } from './rubriques';
