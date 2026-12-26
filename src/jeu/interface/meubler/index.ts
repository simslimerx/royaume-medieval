/** Le tiroir « Meubles », le petit menu des versions et celui d'un meuble posé. Mode d'emploi : GUIDE.md. */
import './meubler.css';

export { type Ancre, type MenuMeubler, creerMenuMeubler } from './menu';
export type { Choix, EvenementsMeubler, SourceMeubler } from './outils';
export { type TiroirMeubler, creerTiroirMeubler } from './tiroir';
export { type IdRubrique, RUBRIQUES, RUBRIQUES_JARDIN, sorteDuMeuble } from './rubriques';
