import type { EtatJeu } from '../contrat';
import { MAISONS_BRANCHEES, SOUS_SOLS_BRANCHES, MOBILIER_BRANCHE, METEO_BRANCHEE, ROLES_BRANCHES, TENUE_BRANCHEE, TERRES_BRANCHEES, ELEVAGE_BRANCHE, FAMILLES_BRANCHEES, CULTURES_BRANCHEES, OUTILS_BRANCHES, PECHE_BRANCHEE, USURE_BRANCHEE, ATTELAGE_BRANCHE, ETAGES_BRANCHES, FOURS_BRANCHES, METIERS_BRANCHES, MONTAGNE_BRANCHEE, NIVEAUX_BRANCHES, SENTIERS_BRANCHES, SOIF_BRANCHEE, TERRE_BRANCHEE } from './ajouts';
import { activerDemeures, activerSousSols, activerTerres, activerMobilier, offrirPancartes, activerTenue, recenserVignes, recollerOutils, separerChamps, activerAttelage, activerFamilles, activerCultures, activerVisiteurs, commencer, preparerMarche, activerMontagne, activerOutils, activerPeche, activerTerrassement, activerUsure, activerEtages, activerFours, activerMetiers, activerNiveaux, activerSentiers, activerSoif, activerElevage, activerMeteo, activerRoles, dispenserDesLivres } from './lectures';

type Morceau = readonly [boolean, (etat: EtatJeu) => { ok: true; etat: EtatJeu } | { ok: false; raison: string }];
/** Les morceaux de la fin du chapitre 3, dans l'ordre où l'ouverture d'un pays les allume, neuf ou ancien. */
const MORCEAUX: readonly Morceau[] = [
  [CULTURES_BRANCHEES, activerCultures],
  [PECHE_BRANCHEE, activerPeche],
  [OUTILS_BRANCHES, activerOutils],
  [USURE_BRANCHEE, activerUsure],
  [TERRE_BRANCHEE, activerTerrassement],
  [ATTELAGE_BRANCHE, activerAttelage],
  // Mithril et runite (`activerLegendes`) restent éteints : décision du créateur.
  [MONTAGNE_BRANCHEE, activerMontagne],
];
/** Ceux du premier lot du chapitre 4, après eux : les étages ont besoin de la montagne, et l'avoir compte tout le reste. */
const CHAPITRE_4: readonly Morceau[] = [
  [ETAGES_BRANCHES, activerEtages],
  [FOURS_BRANCHES, activerFours],
  [SOIF_BRANCHEE, activerSoif],
  [METIERS_BRANCHES, activerMetiers],
  [SENTIERS_BRANCHES, activerSentiers],
  [NIVEAUX_BRANCHES, activerNiveaux],
];
/** Le chapitre 5, lot par lot. Rien ne change dans un pays tant que le joueur ne s'en sert pas. */
const CHAPITRE_5: readonly Morceau[] = [[ELEVAGE_BRANCHE, activerElevage], [FAMILLES_BRANCHEES, activerFamilles], [METEO_BRANCHEE, activerMeteo], [ROLES_BRANCHES, activerRoles], [ROLES_BRANCHES, dispenserDesLivres], [TENUE_BRANCHEE, activerTenue], [MOBILIER_BRANCHE, activerMobilier], [TERRES_BRANCHEES, activerTerres], [MAISONS_BRANCHEES, activerDemeures], [SOUS_SOLS_BRANCHES, activerSousSols]];
/** Ce qui est branché s'ajoute au pays, sans rien lui enlever ; un morceau qui refuse laisse le pays comme il était. Pour les essais, `tout` : ceux du chapitre 3, éteints compris ; `chapitre4` faux : le pays comme avant le chapitre 4, sans le 5 non plus. */
export function allumer(etat: EtatJeu, tout = false, chapitre4 = true): EtatJeu {
  // Un champ tracé en plusieurs morceaux en fait plusieurs.
  const lots = separerChamps(etat);
  let e = lots.ok ? lots.etat : etat;
  // Un outil que l'ancien rangement avait coupé se recolle.
  const outils = recollerOutils(e);
  if (outils.ok) e = outils.etat;
  // Les rangs de vigne déjà debout donnent : seuls les nouveaux se plantent.
  const vignes = recenserVignes(e);
  if (vignes.ok) e = vignes.etat;
  for (const [branche, activer] of [...MORCEAUX.map(([b, f]): Morceau => [b || tout, f]), ...(chapitre4 ? [...CHAPITRE_4, ...CHAPITRE_5] : [])]) if (branche) {
    const r = activer(e);
    if (r.ok) e = r.etat;
  }
  // Un lieu déjà nommé, une famille déjà logée reçoivent leur pancarte, une seule fois.
  const noms = chapitre4 ? offrirPancartes(e) : null;
  if (noms?.ok) e = noms.etat;
  return e;
}

/** Le personnage du joueur entre dans le pays, neuf ou ancien, et tout tourne : récolte, chantiers, besoins, lettres. Sans effet s'il y vit déjà. Un peu long sur un grand pays : derrière l'écran d'attente. */
export function peupler(etat: EtatJeu, chapitre4 = true): EtatJeu {
  const r = commencer(etat);
  if (!r.ok) return etat;
  // Journaliers, marchand ambulant et babillard : tout le chapitre 3 tourne.
  const v = activerVisiteurs(r.etat);
  const complet = allumer(v.ok ? v.etat : r.etat, false, chapitre4);
  preparerMarche(complet);
  return complet;
}
