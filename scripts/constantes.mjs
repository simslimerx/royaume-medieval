/** Valeurs fixées à la construction, communes au site (vite.config.ts) et aux pages en un seul fichier (fichier-unique.mjs). */
import { readFileSync } from 'node:fs';

/** Passer à `true` quand `jeu.html` existera : le bouton « Jouer » apparaîtra dans l'en-tête des pages. */
export const JEU_PRET = false;

/** Adresses des pages dans le site ; une adresse vide masque le lien. */
export const ADRESSES_SITE = { catalogue: './catalogue.html', style: './style.html', jeu: JEU_PRET ? './jeu.html' : '' };

/** @param {{ catalogue: string, style: string, jeu: string }} adresses */
export function constantes(adresses) {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  return {
    __VERSION__: JSON.stringify(version),
    __DATE_CONSTRUCTION__: JSON.stringify(new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })),
    __ADRESSES__: JSON.stringify(adresses),
  };
}
