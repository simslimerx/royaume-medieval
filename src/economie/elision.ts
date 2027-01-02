/** « de Lise », « d’Alix », « d’Hélène » : le h est muet dans les prénoms et les métiers ; quelques noms du jeu l'ont aspiré. */
const ASPIRE = /^h(?:ache|alle|aricot|erse|êtr|oue|utte)/i;
export const elide = (nom: string): boolean => /^[haeiouyàâäéèêëîïôöùûüœæ]/i.test(nom) && !ASPIRE.test(nom);
/** Le nom, avec « de » ou « d’ » devant. */
export const de = (nom: string): string => `${elide(nom) ? 'd’' : 'de '}${nom}`;
