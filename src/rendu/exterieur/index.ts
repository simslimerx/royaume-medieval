import { EXTERIEUR, ficheExterieur } from '../../donnees/exterieur';
import { ficheMobilier } from '../../donnees/mobilier';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { creerMobilier, creerTraceMobilier } from '../mobilier';
import { placer } from '../volume';
import { arbreBleu, chene } from './arbres';
import { bouleau, sapin, saule } from './arbres-bois';
import { cerisier, olivier, pommier } from './arbres-fruitiers';
import { bordureFleurs, rangVigne } from './bordures';
import { fougere, herbesHautes, roseaux } from './herbes';
import { lampadaire } from './luminaires';
import { coquelicots, lavande, marguerites, roses, tournesols, tulipes } from './massifs';
import { bacFleurs, potager } from './potager';
import type { DessinPose, DessinTrace } from './registre';
import { rocher } from './rochers';
import { cloturePiquets, haie, muretPierre } from './traces';
import { buisson, massifFleurs } from './vegetation';

type Ids<M extends string> = { [K in keyof typeof EXTERIEUR]: (typeof EXTERIEUR)[K]['mode'] extends M ? K : never }[keyof typeof EXTERIEUR];

/** Une entrée par objet du catalogue : TypeScript signale celle qui manquerait. */
const POSES: Record<Ids<'pose'>, DessinPose> = {
  chene,
  arbre_bleu: arbreBleu,
  buisson,
  massif_fleurs: massifFleurs,
  lampadaire,
  bouleau,
  sapin,
  saule,
  pommier,
  cerisier,
  olivier,
  fougere,
  herbes_hautes: herbesHautes,
  roseaux,
  rocher,
  potager,
  bac_fleurs: bacFleurs,
  marguerites,
  coquelicots,
  roses,
  lavande,
  tulipes,
  tournesols,
};

const TRACES: Record<Ids<'trace'>, DessinTrace> = {
  cloture_piquets: cloturePiquets,
  muret_pierre: muretPierre,
  haie,
  bordure_fleurs: bordureFleurs,
  rang_vigne: rangVigne,
};

/** Modèle demandé, ou tiré de la graine s'il n'est pas précisé. */
const choisirModele = (demande: number | undefined, graine: number, nb: number): number =>
  demande === undefined ? Math.floor(hacher(graine, 91) * nb) : ((Math.floor(demande) % nb) + nb) % nb;

/** Objet posé, mobilier urbain compris ; (x, y) = pied du tronc ou du poteau. Sans graine, elle vient de la position. */
export function creerExterieur(
  type: string,
  x: number,
  y: number,
  angle: number,
  options: { graine?: number; modele?: number; echelle?: number; teinte?: string; texte?: string } = {},
): ObjetScene[] {
  if (ficheMobilier(type)) return creerMobilier(type, x, y, angle, options);
  const fiche = ficheExterieur(type);
  if (!fiche || fiche.mode !== 'pose') throw new Error(`Objet d'extérieur à poser inconnu : ${type}`);
  const graine = options.graine ?? Math.floor(hacher(x, y, 17) * 100000);
  const modele = choisirModele(options.modele, graine, fiche.modeles.length);
  return POSES[type as Ids<'pose'>]({ fiche, graine, modele, teinte: options.teinte }).map((o) => placer(o, x, y, angle, options.echelle ?? 1));
}

/** Objet tracé, mobilier urbain compris, le long d'une ligne (m). Un tracé trop court pour exister ne renvoie rien. */
export function creerTrace(type: string, trace: Vec[], options: { graine?: number; modele?: number; ferme?: boolean; texte?: string } = {}): ObjetScene[] {
  if (ficheMobilier(type)) return creerTraceMobilier(type, trace, options);
  const fiche = ficheExterieur(type);
  if (!fiche || fiche.mode !== 'trace') throw new Error(`Objet d'extérieur à tracer inconnu : ${type}`);
  const propre = trace.filter((p, i) => i === 0 || Math.hypot(p.x - trace[i - 1]!.x, p.y - trace[i - 1]!.y) > 0.01);
  const debut = propre[0];
  const fin = propre[propre.length - 1];
  const ferme = !!options.ferme && propre.length > 2;
  if (ferme && Math.hypot(debut!.x - fin!.x, debut!.y - fin!.y) < 0.01) propre.pop();
  if (!debut || propre.length < 2) return [];
  const graine = options.graine ?? Math.floor(hacher(debut.x, debut.y, 17) * 100000);
  const modele = choisirModele(options.modele, graine, fiche.modeles.length);
  return TRACES[type as Ids<'trace'>]({ fiche, trace: propre, graine, modele, ferme });
}
