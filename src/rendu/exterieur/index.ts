import { EXTERIEUR, ficheExterieur } from '../../donnees/exterieur';
import { ficheMobilier } from '../../donnees/mobilier';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { creerMobilier, creerTraceMobilier } from '../mobilier';
import { boite } from '../formes';
import { placer } from '../volume';
import { arbreBleu, chene, hetre } from './arbres';
import { bouleau, sapin, saule } from './arbres-bois';
import { cerisier, olivier, pommier } from './arbres-fruitiers';
import { bordureFleurs, rangVigne } from './bordures';
import { fougere, herbesHautes, roseaux } from './herbes';
import { lampadaire } from './luminaires';
import { coquelicots, lavande, marguerites, roses, tournesols, tulipes } from './massifs';
import { bacFleurs, potager } from './potager';
import { type OptionsNeige, enneiger } from './neige';
import { pin } from './pin';
import { type PortailADessiner, creerArche, creerPoteaux, percer } from './portails';
import type { DessinPose, DessinTrace, ObjetDehors, PortionTrace, VoisinTrace } from './registre';
import { rocher } from './rochers';
import { routeGravier, routePavee, routeTerre } from './routes';
import { cloturePiquets, haie, muretPierre } from './traces';
import { buisson, massifFleurs } from './vegetation';

export { PORTEE_CARREFOUR } from './carrefours';
export { DEBORD_PONT, type OptionsPont, type PontADessiner, creerPont, emprisePont } from './ponts';
export { type CloturePortee, type PortailADessiner, creerBattant } from './portails';
export type { PortionTrace, VoisinTrace } from './registre';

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
  hetre,
  pin,
};

const TRACES: Record<Ids<'trace'>, DessinTrace> = {
  cloture_piquets: cloturePiquets,
  muret_pierre: muretPierre,
  haie,
  bordure_fleurs: bordureFleurs,
  rang_vigne: rangVigne,
  route_terre: routeTerre,
  route_gravier: routeGravier,
  route_pavee: routePavee,
};

/** Leur dessin porte déjà sa neige : touffe par touffe, ou dans les ornières. */
const NEIGE_PROPRE: ReadonlySet<string> = new Set(['buisson', 'haie', 'bordure_fleurs', 'route_terre', 'route_gravier', 'route_pavee']);
/** Ce que retiennent les plantes trop fines pour garder un manteau, et le fer. */
const FORCE_NEIGE: Record<string, number> = { herbes_hautes: 0.72, roseaux: 0.6, fougere: 0.85, rang_vigne: 0.8, potager: 0.84, massif_fleurs: 0.74, roses: 0.74, tulipes: 0.7, lavande: 0.74, tournesols: 0.74, marguerites: 0.8, coquelicots: 0.8, lampadaire: 0.9, cloture_piquets: 0.92, muret_pierre: 0.95 };

/** Planches de terre : la neige y reste blanche, les sillons s'y devinent à peine. */
const TERREUX: ReadonlySet<string> = new Set(['potager', 'massif_fleurs', 'roses', 'tulipes', 'lavande', 'tournesols', 'marguerites', 'coquelicots', 'bac_fleurs']);

/** Trop fins pour un cerne : il en ferait des taches d'encre. */
const SANS_CERNE: ReadonlySet<string> = new Set(['herbes_hautes', 'roseaux', 'fougere', 'rang_vigne', 'marguerites', 'coquelicots']);

function sousLaNeige(type: string, objets: ObjetDehors[], o: OptionsNeige): ObjetScene[] {
  if (NEIGE_PROPRE.has(type)) return objets;
  // La couronne des arbres s'en charge elle-même ; seul leur pied passe par ici.
  const arbre = ficheExterieur(type)?.categorie === 'arbre';
  return objets.map((q) => (arbre && q.couche === 'exterieurHaut' ? q : enneiger(q, { ...o, force: FORCE_NEIGE[type] ?? 1, ...(TERREUX.has(type) ? { trace: 0.4 } : {}), cerne: !SANS_CERNE.has(type) })));
}

/** Modèle demandé, ou tiré de la graine s'il n'est pas précisé. */
const choisirModele = (demande: number | undefined, graine: number, nb: number): number =>
  demande === undefined ? Math.floor(hacher(graine, 91) * nb) : ((Math.floor(demande) % nb) + nb) % nb;

/** Objet posé, mobilier urbain compris ; (x, y) = pied du tronc ou du poteau. Sans graine, elle vient de la position. */
export function creerExterieur(
  type: string,
  x: number,
  y: number,
  angle: number,
  options: { graine?: number; modele?: number; echelle?: number; teinte?: string; texte?: string; decroche?: boolean; plein?: number; feu?: 'garni' | 'vide' } = {},
): ObjetScene[] {
  if (ficheMobilier(type)) return creerMobilier(type, x, y, angle, options);
  const fiche = ficheExterieur(type);
  if (!fiche || fiche.mode !== 'pose') throw new Error(`Objet d'extérieur à poser inconnu : ${type}`);
  const graine = options.graine ?? Math.floor(hacher(x, y, 17) * 100000);
  const modele = choisirModele(options.modele, graine, fiche.modeles.length);
  const r = Math.max(fiche.rayon * 1.5, fiche.portee ?? 0) + (fiche.portee ? fiche.rayon * 1.6 : 0.3);
  const objets = POSES[type as Ids<'pose'>]({ fiche, graine, modele, teinte: options.teinte });
  return sousLaNeige(type, objets, { boite: { x0: -r, y0: -r, x1: r, y1: r }, graine }).map((o) => placer(o, x, y, angle, options.echelle ?? 1));
}

/**
 * Objet tracé, mobilier urbain compris, le long d'une ligne (m). Un tracé trop court pour exister ne renvoie rien.
 *
 * Pour les routes seulement :
 * - `voisins` : les AUTRES routes qui passent à moins de `PORTEE_CARREFOUR` mètres, en entier et dans le même repère.
 *   Les matières se mêlent alors au croisement, quel que soit l'ordre des tracés. Le reste est ignoré.
 * - `portails` (clôtures et haies) : la clôture est percée, avec ses poteaux et l'arche des haies, SANS battant (voir `creerBattant`).
 * - `portion` : ne peindre qu'un morceau d'un long tracé (donné entier) ; les morceaux se raccordent sans trace.
 */
export function creerTrace(type: string, trace: Vec[], options: { graine?: number; modele?: number; ferme?: boolean; texte?: string; voisins?: readonly VoisinTrace[]; portion?: PortionTrace; portails?: readonly PortailADessiner[] } = {}): ObjetScene[] {
  if (options.portails?.length) return creerCloturePercee(type, trace, options.portails, options);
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
  const b = boite(propre);
  const m = fiche.largeur + 0.4;
  return sousLaNeige(type, TRACES[type as Ids<'trace'>]({ fiche, type, trace: propre, graine, modele, ferme, voisins: options.voisins, portion: options.portion }), { boite: { x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m }, graine: 1 });
}

/** Clôture ouverte à chaque portail : ses morceaux, puis les poteaux par-dessus leurs bouts. */
function creerCloturePercee(type: string, trace: Vec[], portails: readonly PortailADessiner[], options: { graine?: number; modele?: number; ferme?: boolean }): ObjetScene[] {
  const fiche = ficheExterieur(type);
  const depart = trace[0];
  if (fiche?.mode !== 'trace' || !depart) throw new Error(`Objet d'extérieur à tracer inconnu : ${type}`);
  const graine = options.graine ?? Math.floor(hacher(depart.x, depart.y, 17) * 100000);
  const modele = choisirModele(options.modele, graine, fiche.modeles.length);
  const ferme = !!options.ferme && trace.length > 2;
  const { morceaux, passages } = percer(type, fiche.largeur, trace, ferme, portails);
  if (!passages.length) return creerTrace(type, trace, { ...options, portails: [] });
  const cloture = { type, modele, graine };
  const cordon = (ligne: Vec[], largeur: number, g: number): ObjetScene[] => TRACES.haie({ fiche: { ...EXTERIEUR.haie, largeur }, type, trace: ligne, graine: g, modele, ferme: false });
  return [
    // Chaque morceau tire ses propres pieux : la même graine partout les ferait se répéter.
    ...morceaux.flatMap((m, i) => creerTrace(type, m, { graine: graine + i * 17, modele })),
    ...passages.map((p) => creerPoteaux(cloture, fiche.largeur, fiche.hauteur, p.portail.modele, p.a, p.b)),
    ...(type === 'haie' ? passages.flatMap((p, i) => creerArche(p.portail.modele, p.a, p.b, fiche.largeur, cordon, graine + i)) : []),
  ];
}
