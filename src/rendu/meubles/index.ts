import { type FicheMeuble, type IdMeuble, MEUBLES } from '../../donnees/meubles';
import { hacher } from '../alea';
import type { ObjetScene } from '../contrat';
import { varierDe } from '../palette';
import { placer } from '../volume';
import { armoire } from './armoires';
import { bancCoussins, buche, tabouret } from './assises';
import { baignoireBois, bassine, seau } from './bains';
import { bureauSimple, comptoir, ecritoire, tablette } from './bureaux';
import { atrePierre, foyer } from './feux';
import { fourDouble, fourPain } from './fours';
import { litBois, paillasse } from './lits';
import { litPlanches, litSculpte } from './lits-ouvrages';
import { bougie, chandelier, lanterne, torche } from './luminaires';
import type { Dessinateur, Plan } from './outils';
import { plantePot } from './plantes';
import { coffre, etagere } from './rangements';
import { banc, chaise } from './sieges';
import { souche, tableBois } from './tables';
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
