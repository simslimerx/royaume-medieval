import { FINITIONS, type IdFinition } from '../../donnees/finitions';
import { type FicheMeuble, type IdMeuble, MEUBLES } from '../../donnees/meubles';
import { hacher } from '../alea';
import type { ObjetScene } from '../contrat';
import { varierDe } from '../palette';
import { placer } from '../volume';
import { armoire } from './armoires';
import { bancCoussins, buche, tabouret } from './assises';
import { baignoireBois, bassine, seau } from './bains';
import { bureauSimple, comptoir, ecritoire, tablette } from './bureaux';
import { baignoireMetal, bassin, cuveDrap } from './bains-nobles';
import { bureauRiche } from './bureaux-nobles';
import { cheminee, fourneau } from './cuissons-nobles';
import { atrePierre, foyer } from './feux';
import { fourDouble, fourPain } from './fours';
import { litBois, paillasse } from './lits';
import { litPlanches, litSculpte } from './lits-ouvrages';
import { litACiel } from './lits-nobles';
import { candelabre, lampeHuile, lustre, torchere } from './luminaires-nobles';
import { bougie, chandelier, lanterne, torche } from './luminaires';
import type { Dessinateur, Plan } from './outils';
import { plantePot } from './plantes';
import { coffre, etagere } from './rangements';
import { meubleBas, meubleHaut } from './rangements-nobles';
import { banc, chaise } from './sieges';
import { souche, tableBois } from './tables';
import { chaiseHautDossier, siegeRembourre, trone } from './sieges-nobles';
import { tableBanquet, tableRiche, tableRonde } from './tables-nobles';
import { tableCiree, treteaux } from './tables-ouvrages';
import { tapis } from './tapis';
import { baquet, tonneau } from './tonnellerie';
import { panier } from './vannerie';

/** Registre : une fonction de dessin par fiche du catalogue (TypeScript signale les oublis). */
const DESSINS: Record<IdMeuble, Dessinateur> = {
  paillasse,
  lit_bois: litBois,
  coffre,
  etagere,
  foyer,
  atre_pierre: atrePierre,
  souche,
  table_bois: tableBois,
  chaise,
  bougie,
  lanterne,
  tapis,
  tonneau,
  banc,
  baquet,
  plante_pot: plantePot,
  lit_planches: litPlanches,
  lit_sculpte: litSculpte,
  panier,
  armoire,
  four_pain: fourPain,
  four_double: fourDouble,
  treteaux,
  table_ciree: tableCiree,
  buche,
  tabouret,
  banc_coussins: bancCoussins,
  tablette,
  ecritoire,
  bureau_simple: bureauSimple,
  comptoir,
  seau,
  bassine,
  baignoire_bois: baignoireBois,
  torche,
  chandelier,
  // Niveaux 5 à 9 : une fiche = une forme de base, enrichie par la finition de la fiche.
  lit_colonnes: litACiel,
  lit_rideaux: litACiel,
  lit_courtines: litACiel,
  baldaquin: litACiel,
  baldaquin_dore: litACiel,
  buffet: meubleBas,
  commode: meubleBas,
  cabinet_tiroirs: meubleHaut,
  armoire_marquetee: meubleHaut,
  armoire_joyaux: meubleHaut,
  fourneau_brique: fourneau,
  cuisiniere_pierre: fourneau,
  cheminee_tournebroche: cheminee,
  grande_cheminee: cheminee,
  cuisine_marbre: fourneau,
  table_ronde: tableRonde,
  table_sculptee: tableRiche,
  table_marquetee: tableRiche,
  table_marbre: tableRiche,
  table_banquet: tableBanquet,
  chaise_haut_dossier: chaiseHautDossier,
  fauteuil: siegeRembourre,
  canape: siegeRembourre,
  fauteuil_brode: siegeRembourre,
  trone,
  bureau_casiers: bureauRiche,
  secretaire: bureauRiche,
  table_ecriture: bureauRiche,
  bureau_marbre: bureauRiche,
  cabinet_royal: bureauRiche,
  cuve_drap: cuveDrap,
  baignoire_cuivre: baignoireMetal,
  baignoire_etain: baignoireMetal,
  bain_pierre: bassin,
  bassin_marbre: bassin,
  lampe_huile: lampeHuile,
  candelabre,
  torchere,
  lustre,
  lustre_diamants: lustre,
};

export interface OptionsMeuble {
  graine?: number;
  /** 0, 1 ou 2 : modèle visuel (même taille, même prix). Hors limites : on reboucle. */
  modele?: number;
  /** Taille libre, pour les tapis seulement. */
  l?: number;
  h?: number;
  /** Couleur principale : couverture, tapis, nappe, ou bois quand il n'y a pas de tissu. */
  teinte?: string;
  /**
   * Finition offerte à ce meuble ; par défaut celle de sa fiche. Embellit le bâti seulement : le meuble reste le même.
   * Sans effet sur les dessins des niveaux 1 à 4, ni sur les fiches `finitionVisible: false`.
   */
  finition?: IdFinition;
}

function preparer(fiche: FicheMeuble, o: OptionsMeuble): Plan {
  const graine = o.graine ?? 1;
  const n = fiche.modeles.length;
  const libre = fiche.id === 'tapis';
  const tirage = (k: number): number => hacher(graine, k, 771);
  return {
    fiche,
    l: (libre && o.l) || fiche.l,
    h: (libre && o.h) || fiche.h,
    graine,
    modele: (((Math.trunc(o.modele ?? 0) || 0) % n) + n) % n,
    teinte: o.teinte,
    finition: FINITIONS[fiche.finition ?? 'brut'],
    bati: FINITIONS[(fiche.finitionVisible !== false && o.finition) || fiche.finition || 'brut'],
    usure: 0.15 + 0.7 * tirage(0),
    tirage,
    nuance: (couleur, k, force = 0.1) => varierDe(couleur, tirage(k + 100), tirage(k + 200), force),
  };
}

/**
 * Dessine un meuble du catalogue, déjà placé. Origine au centre, `angle` en radians.
 * Le dos (tête de lit, dossier, fond d'âtre ou d'étagère) est le bord y négatif.
 */
export function creerMeuble(type: string, x: number, y: number, angle: number, options: OptionsMeuble = {}): ObjetScene[] {
  const fiche = MEUBLES[type];
  if (!fiche) throw new Error(`Meuble inconnu : ${type}`);
  return DESSINS[type as IdMeuble](preparer(fiche, options)).map((o) => placer(o, x, y, angle));
}
