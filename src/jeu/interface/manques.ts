import { type TailleCarte, VERSION_GENERATEUR } from '../../carte/contrat';
import type { EtatJeu } from '../contrat';
import { type Gisement, manquesDuPays } from './lectures';
import { ecrireManques, lireManques } from './toits';

/**
 * Ce qu'un pays n'a pas, dit en arrivant et dans la liste des pays (choix du créateur) : seulement ce qui change la façon de bâtir, le calcaire et l'eau.
 * La liste ne connaît pas la carte, longue à fabriquer : on la lit une fois, puis on retient la réponse dans ce navigateur.
 */
type Pays = { readonly graine: number; readonly taille: TailleCarte };
const DITS: readonly (readonly [gisement: Gisement, phrase: string, mot: string])[] = [
  ['calcaire', 'Pas de calcaire : ni mur de pierre ni mur de brique ici.', 'sans calcaire'],
  // Le sable ne se ramasse qu'au bord de l'eau : sans sable, c'est qu'il n'y a pas d'eau.
  ['sable', 'Pas d’eau : pas de sable, donc pas de verre fait ici.', 'sans eau'],
];
/** Une phrase par chose qui manque, pour la lettre de l'arrivée. */
export const phrasesDArrivee = (etat: { readonly carte?: EtatJeu['carte'] }): string[] => { const m = manquesDuPays(etat); return DITS.filter(([g]) => m.has(g)).map(([, phrase]) => phrase); };

const cle = (p: Pays): string => `${VERSION_GENERATEUR}/${p.taille}/${p.graine}`;
/** « Sans calcaire, sans eau » ; vide : il a tout ; null : on ne l'a encore jamais lu. */
export function motDuPays(p: Pays): string | null {
  const l = lireManques(cle(p));
  if (!l.length) return null;
  const mot = DITS.filter(([g]) => l.includes(g)).map(([, , m]) => m).join(', ');
  return mot && `S${mot.slice(1)}`;
}
/** À n'appeler que lorsque sa carte est déjà là : sinon elle se fabriquerait dans la page. */
export const retenirManques = (p: Pays): void => ecrireManques(cle(p), ['lu', ...manquesDuPays({ carte: { graine: p.graine, taille: p.taille } as EtatJeu['carte'] })]);
