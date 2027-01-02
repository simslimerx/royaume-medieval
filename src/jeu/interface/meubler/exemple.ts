import { climatPour, generateur } from '../../../carte';
import { MEUBLES } from '../../../donnees/meubles';
import type { IdRessource } from '../../../donnees/ressources';
import { brancherCarte, etatInitial, nouvellePartieCarte } from '../../../modele';
import type { EtatJeu, MeublePose } from '../../contrat';
import { commencer } from '../lectures';

/** États d'exemple pour l'essai et les tests. Absent du jeu. */
export const EXEMPLES = ['atelier', 'caravane', 'installe', 'menuisier'] as const;
export type Exemple = (typeof EXEMPLES)[number];

/** Un meuble posé dehors et fini, sans passer par les travaux. */
export function avecMeuble(etat: EtatJeu, type: string, id = 'essai', fini = true): EtatJeu {
  const meuble: MeublePose = { id, type, modele: 0, graine: 3, maisonId: null, x: 40, y: 40, angle: 0 };
  const e = { ...etat, meubles: [...etat.meubles, meuble] };
  if (!e.simulation || !fini) return e;
  return { ...e, simulation: { ...e.simulation, faits: [...(e.simulation.faits ?? []), { id, genre: 'meuble', type, x: 40, y: 40, qualite: 1 }] } };
}
export function avecReserves(etat: EtatJeu, contenu: Partial<Record<IdRessource, number>>): EtatJeu {
  const s = etat.simulation!;
  return { ...etat, simulation: { ...s, stocks: s.stocks.map((x, i) => (i ? { ...x, contenu: {} } : { ...x, contenu })) } };
}
export function creerExemple(nom: Exemple): EtatJeu {
  if (nom === 'atelier') return etatInitial();
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 1 }));
  if (!r.ok) throw new Error(r.raison);
  if (nom === 'caravane') return r.etat;
  let e = avecReserves(r.etat, { bois: 46, pierre: 24, paille: 18, planches: 26, clous: 8, tissu: 4, laine: 3, outils: 3, pain: 14, legumes: 9 });
  const { caravane: _c, ...reste } = e.simulation!;
  e = { ...e, simulation: reste };
  if (nom === 'installe') return e;
  // Un menuisier s'est engagé : la même personne, avec un autre nom et son métier.
  const [p] = e.simulation!.personnes;
  return { ...e, simulation: { ...e.simulation!, personnes: [...e.simulation!.personnes, { ...p!, id: 'aubin', nom: 'Aubin', statut: 'solde', metiers: { ...p!.metiers, menuisier: p!.metiers.paysan ?? 1 } } as typeof p & object] } };
}
export const TOUS_LES_MEUBLES: readonly string[] = Object.keys(MEUBLES);
