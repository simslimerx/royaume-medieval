import type { EtatJeu } from '../contrat';
import { CULTURES_BRANCHEES, OUTILS_BRANCHES, PECHE_BRANCHEE, USURE_BRANCHEE, ATTELAGE_BRANCHE, MONTAGNE_BRANCHEE, TERRE_BRANCHEE } from './ajouts';
import { activerAttelage, activerCultures, activerVisiteurs, commencer, preparerMarche, activerMontagne, activerOutils, activerPeche, activerTerrassement, activerUsure } from './lectures';

/** Les morceaux de la fin du chapitre 3, dans l'ordre où l'ouverture d'un pays les allume, neuf ou ancien. */
const MORCEAUX: readonly (readonly [boolean, (etat: EtatJeu) => { ok: true; etat: EtatJeu } | { ok: false; raison: string }])[] = [
  [CULTURES_BRANCHEES, activerCultures],
  [PECHE_BRANCHEE, activerPeche],
  [OUTILS_BRANCHES, activerOutils],
  [USURE_BRANCHEE, activerUsure],
  [TERRE_BRANCHEE, activerTerrassement],
  [ATTELAGE_BRANCHE, activerAttelage],
  // Mithril et runite (`activerLegendes`) restent éteints : décision du créateur.
  [MONTAGNE_BRANCHEE, activerMontagne],
];
/** Ce qui est branché s'ajoute au pays, sans rien lui enlever ; un morceau qui refuse laisse le pays comme il était. `tout` : pour les essais. */
export function allumer(etat: EtatJeu, tout = false): EtatJeu {
  let e = etat;
  for (const [branche, activer] of MORCEAUX) if (branche || tout) {
    const r = activer(e);
    if (r.ok) e = r.etat;
  }
  return e;
}

/** Le personnage du joueur entre dans le pays, neuf ou ancien, et tout tourne : récolte, chantiers, besoins, lettres. Sans effet s'il y vit déjà. Un peu long sur un grand pays : derrière l'écran d'attente. */
export function peupler(etat: EtatJeu): EtatJeu {
  const r = commencer(etat);
  if (!r.ok) return etat;
  // Journaliers, marchand ambulant et babillard : tout le chapitre 3 tourne.
  const v = activerVisiteurs(r.etat);
  const complet = allumer(v.ok ? v.etat : r.etat);
  preparerMarche(complet);
  return complet;
}
