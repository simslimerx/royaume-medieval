import * as S from './simulation';
import type { EtatJeu } from './jeu/contrat';
import type { Session } from './jeu/interface/session';

/** Ce que chaque écran de la maquette montre. Le même fichier sert aux DEUX versions du jeu : `NEUF` dit laquelle. */
interface Aide { session: Session; attendre(ms: number): Promise<void>; /** Touche le bouton qui porte ce `data-cle`. */ cle(k: string): Promise<boolean>; /** Touche le bouton qui commence par ce mot. */ mot(m: string): Promise<boolean>; page(nom: string, rubrique?: string): Promise<void>; ici(): boolean }
export interface Situation { etat?(e: EtatJeu): EtatJeu; montrer(c: Aide): Promise<unknown> }
/** À changer : quelque chose qui n'existe que dans la nouvelle version. */
export const NEUF = 'nomDUneNouvelleFonction' in S;
export const SITUATIONS: Record<string, Situation> = {
  'gens': { etat: (e) => S.avancer(e, 1), montrer: (c) => c.page('Gens', 'Gens') },
  'fiche': { montrer: async (c) => { await c.page('Gens', 'Gens'); await c.cle('gens-fiche/joueur'); } },
};
