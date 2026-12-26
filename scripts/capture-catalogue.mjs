/**
 * Photographie le catalogue, vue par vue, en largeur téléphone par défaut.
 *   npm run catalogue                            -> docs/catalogue/
 *   npm run catalogue -- --sortie=/tmp/catalogue --vues=accueil,meubles,meuble-lit-bois
 *   npm run catalogue -- --largeur=844 --hauteur=390   (téléphone couché)
 */
import { capturer } from './capture-pages.mjs';

await capturer('catalogue.html', [
  'accueil', 'murs', 'sols', 'toits', 'ouvertures', 'meubles', 'plantes', 'mobilier', 'clotures', 'lumieres', 'terrains', 'nature', 'finitions', 'ressources', 'niveaux', 'niveau-3', 'niveau-8',
  'meuble-lit-bois', 'meuble-lanterne', 'mur-pierre', 'toit-tuiles', 'ouverture-vitrail', 'mobilier-puits', 'exterieur-chene', 'exterieur-haie', 'sol-paves', 'structure-pont', 'structure-portail-haie',
  'meuble-commode', 'meuble-coffre-fort', 'meuble-saloir', 'meuble-garde-manger', 'meuble-trone', 'ressource-viande', 'mobilier-pancarte-piquet', 'finition-marquete', 'ressource-planches', 'ressource-paille', 'ressource-legumes-serre', 'ressource-bijoux',
], 'docs/catalogue');
