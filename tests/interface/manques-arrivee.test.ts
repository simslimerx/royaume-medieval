import { beforeAll, beforeEach, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { motDuPays, phrasesDArrivee, retenirManques } from '../../src/jeu/interface/manques';
import { brancherCarte, nouvellePartieCarte } from '../../src/modele';

/** Ce qu'un pays n'a pas, en arrivant et dans la liste (choix du créateur) : le calcaire et l'eau, jamais le grès. */
const garde = new Map<string, string>();
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => garde.get(k) ?? null, setItem: (k: string, v: string) => void garde.set(k, v) } });
});
beforeEach(() => garde.clear());
const CALCAIRE = 'Pas de calcaire : ni mur de pierre ni mur de brique ici.';
const EAU = 'Pas d’eau : pas de sable, donc pas de verre fait ici.';
it.each([[1, [CALCAIRE], 'Sans calcaire'], [2, [CALCAIRE], 'Sans calcaire'], [4, [], ''], [10, [EAU], 'Sans eau'], [12, [], '']] as const)('petit pays %i', (graine, phrases, mot) => {
  const p = { graine, taille: 'petite' } as const;
  expect(phrasesDArrivee(nouvellePartieCarte(p))).toEqual(phrases);
  // Tant qu'on ne l'a pas lu, on ne dit pas qu'il a tout.
  expect(motDuPays(p)).toBeNull();
  retenirManques(p);
  expect(motDuPays(p)).toBe(mot);
  expect(motDuPays({ graine, taille: 'moyenne' })).toBeNull();
});
it('sans stockage, rien ne casse', () => {
  const avant = localStorage.setItem;
  localStorage.setItem = () => { throw new Error('refusé'); };
  retenirManques({ graine: 1, taille: 'petite' });
  localStorage.setItem = avant;
  expect(motDuPays({ graine: 1, taille: 'petite' })).toBeNull();
});
