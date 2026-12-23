/**
 * Photographie le catalogue, vue par vue, en largeur téléphone par défaut.
 *   npm run catalogue                            -> docs/catalogue/
 *   npm run catalogue -- --sortie=/tmp/catalogue --vues=accueil,meubles,meuble-lit-bois
 *   npm run catalogue -- --largeur=844 --hauteur=390   (téléphone couché)
 */
import { capturer } from './capture-pages.mjs';

await capturer('catalogue.html', [
  'accueil', 'murs', 'sols', 'toits', 'meubles', 'plantes', 'clotures', 'lumieres', 'niveaux', 'niveau-3',
  'meuble-lit-bois', 'meuble-lanterne', 'mur-pierre', 'toit-tuiles', 'exterieur-chene', 'exterieur-haie',
], 'docs/catalogue');
