/** Valeurs posées par la construction : voir `scripts/constantes.mjs`. */
declare const __DATE_CONSTRUCTION__: string;
declare const __ADRESSES__: Readonly<Record<'catalogue' | 'style' | 'jeu', string>>;

export const VERSION = `Mis à jour le ${__DATE_CONSTRUCTION__}`;
/** Adresse des autres pages ; vide : inconnue, le lien est masqué. */
export const ADRESSES = __ADRESSES__;
