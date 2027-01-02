/**
 * Photographie la planche de style (style.html), de jour et de nuit, en largeur téléphone par défaut.
 *   npm run style                                -> docs/style/
 *   npm run style -- --sortie=/tmp/style --largeur=844 --hauteur=390 --densite=1
 */
import { capturer } from './capture-pages.mjs';

await capturer('style.html', [''], 'docs/style');
