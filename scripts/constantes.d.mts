export interface Adresses { catalogue: string; style: string; jeu: string }
export const JEU_PRET: boolean;
export const ADRESSES_SITE: Adresses;
export function constantes(adresses: Adresses): Record<string, string>;
