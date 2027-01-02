import { sansSeuil } from '../../rendu/maison/en-hauteur';
import type { PieceEtage, SujetEtage } from './niveaux';
import type { Climat, Lieu, Sauvage } from '../../carte/contrat';
import { type PlanMaison, estEnMurs } from '../../modele/plan';
import type { JeuneArbre } from '../../donnees/croissance';
import type { Couche, Vec } from '../../rendu/contrat';
import { type Boite, boite, tourner } from '../../rendu/formes';
import type { PortailPlace } from '../../modele/portails';
import type { MorceauBati } from '../../rendu/exterieur';
import { emprisePont } from '../../rendu/exterieur/ponts';
import type { Dallage, ExterieurPose, PontPose, Terrain, TracePose } from '../contrat';
import { type Ilot, cleIlots, ilotsDe, pourAtelier } from './dallages';
import type { AvancementMaison, SujetCarreau } from '../../rendu/chantiers';
import type { SujetPre } from '../../rendu/elevage/pre';
import type { FeuilletAffiche } from '../../rendu/chantiers';
import { type EtatDuToit, cleDuToit } from '../../rendu/maison/toit-use';
import type { EtatAtelier } from '../../rendu/mobilier';
import type { OutilRange } from '../../rendu/outils';
import type { Etape } from './etapes';
import type { PlaceMeuble } from './placement';

/**
 * Un SUJET décrit une chose à dessiner, sans sa position : deux coffres identiques n'ont qu'une image,
 * et déplacer un meuble ne redessine rien. L'angle en fait partie, parce que la lumière peinte vient
 * toujours du haut-gauche de l'écran. Un sujet n'est fait que de données : il voyage jusqu'aux ouvriers.
 */
/** État des portes et des volets, par identifiant d'ouverture. */
export type Etats = Readonly<Record<string, { ouverture: number; barree: boolean }>>;
export const FERME: Etats[string] = { ouverture: 0, barree: false };

/** Ce que laisse le travail (voir `recolte.ts`). `part` et `fin` : avancement, par crans (tas : quantité ; terre nue : ce qui en reste, et `echelle` son rayon ; à ramasser : nombre de pièces ; éboulis : reprise par l'herbe, et 1 pour son seul nuage) ; `vers` : où l'arbre tombe. */
export interface SujetRecolte {
  genre: 'recolte';
  quoi: 'entame' | 'couche' | 'souche' | 'rocher' | 'tas' | 'baluchon' | 'terre' | 'branches' | 'pierres' | 'baies' | 'hutte' | 'facon' | 'ruine' | 'caravane' | 'pieces' | 'halte' | 'collet' | 'eboulis' | 'borne' | 'cordeau' | 'toile' | 'fanion' | 'planche' | 'commune' | 'lierre' | 'affut' | 'filet' | 'sel';
  /** Essence, rocher ou ressource ; chargement de la caravane ; ce que l'on fabrique : `façon/genre/type` ; couleur d'une famille ; « 12x10 », mesure d'une parcelle. */
  type: string;
  modele: number;
  graine: number;
  angle: number;
  echelle: number;
  vers: number;
  part: number;
  fin: number;
  climat?: Climat;
}

/** Part faite de chaque étape, telle que `etapeMaison` la donne, par crans. */
export type DessinChantier = AvancementMaison;

/** Ce que l'âge, les tempêtes et le feu ont fait d'un toit. Absent : neuf, le dessin de toujours. */
export type ToitUse = EtatDuToit;
/** Ce que le temps et le vent ont fait d'une clôture légère. `usure` : une valeur par palier. */
export interface TraceAbimee {
  usure: number;
  couche: readonly { a: Vec; b: Vec }[];
  /** Rang de vigne : plus une grappe. */
  vendange?: true;
  /** Rang de vigne en partie planté : le reste en piquets et cordeau. */
  bati?: readonly MorceauBati[];
}

/** Où en est un atelier (options `atelier`, `avance` et `contenu` de `creerExterieur`). `avance` va par huitièmes. */
export interface Ouvrage {
  atelier: EtatAtelier;
  avance?: number;
  contenu?: string;
}
/** Ce que garde un rangement qui montre chaque sorte à sa place ; par paliers, pour ne pas le repeindre à chaque panier. */
export type Stocke = Readonly<Record<string, number>>;
const cleStock = (s: Stocke | undefined): string => (s ? `|s${Object.entries(s).map(([k, v]) => k + v).join()}` : '');
export const cleOuvrage = (o: Ouvrage | undefined): string => (o ? `|A${o.atelier}${o.avance ?? ''}${o.contenu ?? ''}` : '');

export type Sujet =
  | { genre: 'sol'; largeur: number; hauteur: number; graine: number; ilots?: Ilot[] }
  | { genre: 'meuble'; type: string; modele: number; graine: number; angle: number; l?: number; h?: number; teinte?: string; decroche?: boolean; /** Foyer éteint : bûches prêtes, ou cendres seules. */ feu?: 'garni' | 'vide'; /** Réserve plus ou moins pleine, 0..1. */ plein?: number; /** Quantité de chaque sorte, barres ou pierres fines. */ stock?: Stocke; /** Outils pendus au râtelier. */ outils?: readonly OutilRange[]; /** Palier suivant qui monte. */ travaux?: Travaux }
  | { genre: 'exterieur'; type: string; modele: number; graine: number; angle: number; echelle: number; heure?: number; decroche?: boolean; /** Épouvantail renversé. */ couche?: boolean; /** Réserve plus ou moins pleine, 0..1. */ plein?: number; /** Fumoir en service. */ fume?: boolean; /** Meule, four, puits de fortune, ou rangement que l'on bâtit. */ ouvrage?: Ouvrage; /** Quantité de chaque sorte, minerai ou charbon. */ stock?: Stocke; /** Arbre qui grandit encore. */ jeune?: JeuneArbre; /** Feuilles clouées sur un babillard. */ feuilles?: readonly FeuilletAffiche[]; climat?: Climat }
  | { genre: 'trace'; type: string; modele: number; graine: number; ferme: boolean; trace: Vec[]; climat?: Climat;
      /** Clôture percée, avec ses poteaux mais sans battants. */ portails?: { ou: number; largeur: number; modele: number }[]; usure?: number; /** Bouts couchés, dans le repère du tracé. */ couche?: { a: Vec; b: Vec }[]; /** Rang de vigne vendangé. */ vendange?: true; /** Rang de vigne en partie planté. */ bati?: readonly MorceauBati[] }
  /** Pont d'un chemin peint. `origine` : sa place dans le monde, pour que son sol prolonge exactement celui du chemin. */
  | { genre: 'pont'; pont: { a: Vec; b: Vec; largeur: number; sol: string; graine: number }; origine: Vec; graineSol?: number; climat?: Climat }
  /** Battant d'un portail de clôture, entre ses deux poteaux. */
  | { genre: 'portail'; cloture: { type: string; modele: number; graine: number }; modele: number; a: Vec; b: Vec; etat: Etats[string]; climat?: Climat }
  | { genre: 'maison'; plan: PlanMaison; puissances: number[]; /** Portes et volets, ouverts ou fermés : la lumière qui sort et les ombres en dépendent. Peints à part. */ etats?: Etats; toitUse?: ToitUse; climat?: Climat }
  /** Murs libres : enclos, ruine, bout de mur. Ni toit ni sol, et sans leurs battants, qui sont à part pour bouger. */
  | { genre: 'murs'; plan: PlanMaison; etats: Etats }
  /** Une porte ou des volets, seuls. `etat.ouverture` : 0 fermé, 1 ouvert, par huitièmes pendant le mouvement. */
  | { genre: 'battant'; plan: PlanMaison; ouvertureId: string; etat: Etats[string] }
  | { genre: 'sauvage'; type: string; modele: number; graine: number; angle: number; echelle: number; /** Touffe fauchée, 0..1. */ fauchee?: number; climat?: Climat }
  | { genre: 'lieu'; lieu: Lieu; angle: number; climat?: Climat }
  | SujetRecolte
  /** Maison en travaux, à une étape donnée (`creerMaisonEnChantier`). */
  | { genre: 'chantier'; plan: PlanMaison; dessin: DessinChantier; /** On l'agrandit : ce qui tient debout, et n'est pas peint ici. */ debout?: PlanMaison; climat?: Climat }
  /** Huit mètres de champ. `origine` : son coin dans le monde ; `bornage` : cases du champ qu'on vient de tracer. */
  | { genre: 'carreau'; carreau: SujetCarreau; origine: Vec; boite: Boite; bornage?: readonly Vec[]; climat?: Climat }
  /** Huit mètres de pré à foin, dans le monde ; `origine` : son coin. */
  | { genre: 'pre'; pre: SujetPre; origine: Vec; boite: Boite; climat?: Climat }
  | { genre: 'cheminee'; angle: number; graine: number }
  | { genre: 'fumee'; angle: number; graine: number }
  /** Petit feu dans un toit ; `force` 0 : il n'en reste qu'un filet de fumée. */
  | { genre: 'feu_toit'; plan: PlanMaison; force: number }
  /** Ce qu'une maison à étages a de plus (`niveaux.ts`). */
  | (SujetEtage & { climat?: Climat });

/** Angle auquel un sujet est peint : ses images le portent déjà. */
export const angleDe = (s: Sujet): number => ('angle' in s ? s.angle : 'plan' in s ? s.plan.angle : 0);

export interface Pose {
  /** Identifiant stable dans l'état : c'est lui qui relie l'ancienne image à la nouvelle. */
  id: string;
  cle: string;
  /** Clé sans l'angle : si elle seule est égale, l'ancienne image tournée convient en attendant. */
  cleSansAngle: string;
  sujet: Sujet;
  /** Change tout seul avec l'heure : ce n'est pas un geste du joueur. */
  suitHeure?: boolean;
  /** Clé sans ce qui change tout seul (portes, volets) : la maison garde alors sa finesse, ce n'est pas un chantier. */
  fixe?: string;
  /** La même pose sans climat, si celui-ci change son dessin. */
  nue?: Pose;
  /** Agrandissement de l'image (1 par défaut) : arbres et rochers sauvages partagent quelques dessins. */
  taille?: number;
  x: number;
  y: number;
  angle: number;
}

/** Un demi-degré : en dessous, la différence de lumière peinte ne se voit pas. */
const PAS_ANGLE = Math.PI / 360;
const arrondirAngle = (a: number): number => {
  const n = Math.round(a / PAS_ANGLE) % 720;
  return (n < 0 ? n + 720 : n) * PAS_ANGLE;
};
const m3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Ce que la simulation sait d'un meuble de réserve. Se remplir n'est pas un geste du joueur : l'ancienne image attend la neuve. */
export interface Garde {
  plein?: number;
  stock?: Stocke;
  outils?: readonly OutilRange[];
  /** Le palier suivant qui monte sur un rangement à cases. `avance` va par huitièmes. */
  travaux?: Travaux;
  /** Sa maison est délabrée. */
  abime?: true;
}
export interface Travaux { readonly vers: string; readonly avance: number }
export function poseMeuble(p: PlaceMeuble, feu?: 'garni' | 'vide', garde?: Garde): Pose {
  const { type, modele, graine, l, h, teinte } = p.meuble;
  const angle = arrondirAngle(p.angle);
  const cleSansAngle = `m|${type}|${modele}|${graine}|${l === undefined ? '' : m3(l)}|${h === undefined ? '' : m3(h)}|${teinte ?? ''}${p.decroche ? '|terre' : ''}${feu ? `|${feu}` : ''}`;
  const cle = `${cleSansAngle}|${angle.toFixed(4)}`;
  const suite = garde ? `|p${garde.plein ?? ''}${garde.outils ? `|${garde.outils.map((o) => `${o.type}${o.qualite}${o.usure ?? 0}`).join()}` : ''}${cleStock(garde.stock)}${garde.travaux ? `|T${garde.travaux.vers}${garde.travaux.avance}` : ''}${garde.abime ? '|W' : ''}` : '';
  return { id: `m:${p.meuble.id}`, cle: cle + suite, ...(garde && { fixe: cle }), cleSansAngle: cleSansAngle + suite, sujet: { genre: 'meuble', type, modele, graine, angle, l, h, teinte, ...(p.decroche && { decroche: true }), ...(feu && { feu }), ...garde }, x: p.x, y: p.y, angle: p.angle };
}

/** Objets dont le dessin suit l'heure (aiguilles), repeints toutes les cinq minutes de jeu. */
const SELON_HEURE: ReadonlySet<string> = new Set(['horloge_publique']);
export const CRANS_HEURE = 12;

export function poseExterieur(e: ExterieurPose, heure = 12, decroche = false, plein?: number, feuilles?: readonly FeuilletAffiche[], couche = false, ouvrage?: Ouvrage, stock?: Stocke, jeune?: JeuneArbre): Pose {
  // Ce qui pend au fumoir fume.
  const fume = e.type === 'fumoir' && !!plein;
  const h = SELON_HEURE.has(e.type) ? Math.floor(heure * CRANS_HEURE) / CRANS_HEURE : undefined;
  const angle = arrondirAngle(e.angle);
  const echelle = m3(e.echelle ?? 1);
  // Le texte d'une pancarte n'entre pas dans la clé : il ne se lit que dans sa bulle, écrire ne repeint donc rien.
  const cleSansAngle = `e|${e.type}|${e.modele}|${e.graine}|${echelle}${decroche ? '|terre' : ''}${couche ? '|couche' : ''}`;
  const cle = `${cleSansAngle}|${angle.toFixed(4)}${h === undefined ? '' : `|${h.toFixed(2)}`}`;
  const suite = `${plein === undefined ? '' : `|p${plein}`}${feuilles?.length ? `|${feuilles.map((f) => `${f.id}${f.permanent ? 'p' : ''}${f.presse ? '!' : ''}`).join()}` : ''}${cleOuvrage(ouvrage)}${cleStock(stock)}${jeune ? `|j${jeune.taille}|${m3(jeune.couronne)}${jeune.sansFruits ? '|sec' : ''}` : ''}`;
  // Se remplir ou recevoir une feuille n'est pas un geste du joueur : l'ancienne image reste là, sans brouillon, jusqu'à la neuve.
  return { id: `e:${e.id}`, cle: cle + suite, ...((plein !== undefined || feuilles || ouvrage || jeune) && { fixe: cle }), cleSansAngle, suitHeure: h !== undefined, sujet: { genre: 'exterieur', type: e.type, modele: e.modele, graine: e.graine, angle, echelle, heure: h, ...(decroche && { decroche }), ...(couche && { couche }), ...(plein !== undefined && { plein }), ...(fume && { fume }), ...(ouvrage && { ouvrage }), ...(stock && { stock }), ...(feuilles?.length && { feuilles }), ...(jeune && { jeune }) }, x: e.x, y: e.y, angle: e.angle };
}

/** L'avancement n'entre pas dans `fixe` : le travail qui avance n'est pas un geste du joueur. */
export function poseRecolte(id: string, ou: Vec, s: Omit<SujetRecolte, 'genre'>): Pose {
  const [angle, vers, echelle] = [arrondirAngle(s.angle), arrondirAngle(s.vers), m3(s.echelle)];
  const sujet: SujetRecolte = { ...s, genre: 'recolte', angle, vers, echelle, part: m3(s.part), fin: m3(s.fin) };
  const cle = `r|${s.quoi}|${s.type}|${s.modele}|${s.graine}|${angle.toFixed(4)}|${vers.toFixed(4)}|${echelle}|${sujet.part}|${sujet.fin}`;
  return { id, fixe: id, cle, cleSansAngle: cle, sujet, x: ou.x, y: ou.y, angle };
}

const texteDe = (pts: readonly Vec[]): string => pts.map((q) => `${q.x},${q.y}`).join(' ');
/** Le tracé est ramené à son premier point : déplacer une clôture entière ne la redessine pas. */
export function poseTrace(t: TracePose, abime?: TraceAbimee): Pose {
  const o = t.trace[0] ?? { x: 0, y: 0 };
  const ici = (pts: readonly Vec[]): Vec[] => pts.map((q) => ({ x: m3(q.x - o.x), y: m3(q.y - o.y) }));
  const trace = ici(t.trace);
  const portails = t.portails?.map((p) => ({ ou: m3(p.ou), largeur: m3(p.largeur), modele: p.modele }));
  const bati = abime?.bati?.map((q) => { const [a, b] = ici([q.a, q.b]); return { ...q, a: a!, b: b! }; });
  const couche = abime?.couche.map((q) => { const [a, b] = ici([q.a, q.b]); return { a: a!, b: b! }; });
  const cle = `t|${t.type}|${t.modele}|${t.graine}|${t.ferme ? 1 : 0}|${texteDe(trace)}${portails?.length ? `|P${portails.map((p) => `${p.ou},${p.largeur},${p.modele}`).join(' ')}` : ''}${abime ? `|U${abime.usure}` : ''}${abime?.vendange ? '|V' : ''}${bati ? `|B${bati.map((q) => `${m3(q.de)}${q.etat[0]}`).join()}` : ''}${couche?.map((q) => `|C${texteDe([q.a, q.b])}`).join('') ?? ''}`;
  return { id: `t:${t.id}`, cle, ...(abime && { fixe: `t:${t.id}` }), cleSansAngle: cle, sujet: { genre: 'trace', type: t.type, modele: t.modele, graine: t.graine, ferme: t.ferme, trace, ...(portails?.length && { portails }), ...(abime?.usure && { usure: abime.usure }), ...(couche?.length && { couche }), ...(abime?.vendange && { vendange: true as const }), ...(bati && { bati }) }, x: o.x, y: o.y, angle: 0 };
}

/** Un pont, ramené à sa rive `a`. Sa place dans le monde est dans la clé : le motif du sol en dépend. */
export function posePont(p: PontPose, dallages: readonly Dallage[] = []): { pose: Pose; place: Boite } {
  const { a, largeur, sol, graine } = p;
  const b = { x: m3(p.b.x - a.x), y: m3(p.b.y - a.y) };
  const graineSol = dallages.find((d) => d.sol === sol)?.graine;
  const cle = `p|${sol}|${graine}|${graineSol ?? ''}|${m3(largeur)}|${a.x},${a.y}|${b.x},${b.y}`;
  return { place: emprisePont(p), pose: { id: `p:${p.id}`, cle, cleSansAngle: cle, sujet: { genre: 'pont', pont: { a: { x: 0, y: 0 }, b, largeur, sol, graine }, origine: { x: a.x, y: a.y }, graineSol }, x: a.x, y: a.y, angle: 0 } };
}

/** Le battant d'un portail. Son identifiant commence comme celui de sa clôture : ils paraissent ensemble. */
export function posePortail(t: TracePose, { portail, a, b }: PortailPlace, etat: Etats[string]): { pose: Pose; place: Boite } {
  const vers = { x: m3(b.x - a.x), y: m3(b.y - a.y) };
  const cle = `g|${t.type}|${t.modele}|${t.graine}|${portail.modele}|${vers.x},${vers.y}|${etat.ouverture}|${etat.barree ? 1 : 0}`;
  return { place: boiteDe([a, b], portail.largeur + 0.7), pose: { id: `t:${t.id}/g${portail.id}`, cle, cleSansAngle: cle, sujet: { genre: 'portail', cloture: { type: t.type, modele: t.modele, graine: t.graine }, modele: portail.modele, a: { x: 0, y: 0 }, b: vers, etat }, x: a.x, y: a.y, angle: 0 } };
}

const boiteDe = (pts: readonly Vec[], d: number): Boite => {
  const b = boite(pts);
  return { x0: b.x0 - d, y0: b.y0 - d, x1: b.x1 + d, y1: b.y1 + d };
};
/** Un tracé prêt à dessiner, avec la place qu'il prend dans le monde. */
export interface TracePret {
  pose: Pose;
  place: Boite;
}
const prets = new WeakMap<TracePose, TracePret>();
/** Clôtures, haies, vignes, banderoles : un tracé inchangé garde sa pose. */
export function posesTraces(traces: readonly TracePose[], abimees?: ReadonlyMap<string, TraceAbimee>): TracePret[] {
  return traces.map((t) => {
    const abime = abimees?.get(t.id);
    if (abime) return { pose: poseTrace(t, abime), place: boiteDe(t.trace, 4) };
    let p = prets.get(t);
    if (!p) prets.set(t, (p = { pose: poseTrace(t), place: boiteDe(t.trace, 2) }));
    return p;
  });
}

const clesPlan = new WeakMap<PlanMaison, { cle: string; sansAngle: string }>();

/** Clé du plan, sans sa position. */
export function clePlan(plan: PlanMaison): { cle: string; sansAngle: string } {
  let c = clesPlan.get(plan);
  if (!c) {
    const dalles = (plan.dalles ?? []).map((d) => [d.sol, d.x, d.y, d.cases.lignes]);
    let sansAngle = `h|${plan.toit}|${plan.graine}|${JSON.stringify([...(dalles.length ? [dalles] : []), plan.pieces.map((p) => [p.id, p.sol, p.mur, p.contour.map((q) => [m3(q.x), m3(q.y)])]), plan.ouvertures.map((o) => [o.id, o.type, o.pieceId, o.cote, m3(o.position), m3(o.largeur), o.style ?? 0, ...(o.murId ? [o.murId, m3(o.surMur ?? 0), o.libre ? 1 : 0] : [])]), ...(estEnMurs(plan) ? [plan.coins.map((q) => [q.id, m3(q.x), m3(q.y)]), plan.murs.map((q) => [q.a, q.b, q.materiau, q.genre ?? 0]), plan.salles.map((q) => [q.id, q.sol, q.cour ? 1 : 0]), (plan.souvenirs ?? []).map((q) => [q.sol, q.contour.map((c) => [m3(c.x), m3(c.y)])])] : [])])}`;
    if (sansSeuil(plan)) sansAngle += '|haut';
    c = { sansAngle, cle: `${sansAngle}|${arrondirAngle(plan.angle).toFixed(4)}` };
    clesPlan.set(plan, c);
  }
  return c;
}

export const suffixeLumiere = (puissances: readonly number[]): string => puissances.map((p) => p.toFixed(1)).join(',');

export function poseMaison(plan: PlanMaison, puissances: number[], etats?: Etats, toit?: ToitUse): Pose {
  const { cle, sansAngle } = clePlan(plan);
  const p = suffixeLumiere(puissances);
  const ouverts = etats && Object.keys(etats).filter((id) => etats[id]!.ouverture > 0);
  const s = `${etats ? `${p}|${ouverts!.join()}` : p}${toit ? `|${cleDuToit(toit)}` : ''}`;
  return {
    id: `h:${plan.id}`, fixe: `${cle}|${p}`, cle: `${cle}|${s}`, cleSansAngle: `${sansAngle}|${s}`,
    sujet: { genre: 'maison', plan: { ...plan, x: 0, y: 0, angle: arrondirAngle(plan.angle) }, puissances, ...(etats && { etats }), ...(toit && { toitUse: toit }) },
    x: plan.x, y: plan.y, angle: plan.angle,
  };
}

/** Ce qu'on ajoute à une maison qui tient debout : elle se dessine à part, sous son propre nom. */
export function poseRallonge(plan: PlanMaison, dessin: DessinChantier, debout: PlanMaison): Pose {
  const p = poseChantier(plan, dessin);
  const cle = `${p.cle}|${clePlan(debout).cle}`;
  return { ...p, id: `x:${plan.id}`, cle, cleSansAngle: cle, sujet: { genre: 'chantier', plan: aLorigine(plan), dessin, debout: aLorigine(debout) } };
}
/** Une maison en travaux. Elle garde l'identité de la maison : quand elle est finie, l'une remplace l'autre sans trou. */
export function poseChantier(plan: PlanMaison, dessin: DessinChantier): Pose {
  const cle = `H|${clePlan(plan).cle}|${Object.entries(dessin).map(([k, v]) => `${k[0]}${m3(v as number)}`).join()}`;
  return { id: `h:${plan.id}`, cle, cleSansAngle: cle, suitHeure: true, sujet: { genre: 'chantier', plan: aLorigine(plan), dessin }, x: plan.x, y: plan.y, angle: plan.angle };
}

/** Un carreau de champ, ramené à son coin. Sa place dans le monde est dans sa clé. */
export function poseCarreau(id: string, cle: string, carreau: SujetCarreau, origine: Vec, b: Boite, bornage?: readonly Vec[]): Pose {
  const boite = { x0: b.x0 - origine.x, y0: b.y0 - origine.y, x1: b.x1 - origine.x, y1: b.y1 - origine.y };
  return { id, fixe: id, cle: `c|${cle}`, cleSansAngle: `c|${cle}`, sujet: { genre: 'carreau', carreau, origine, boite, ...(bornage && { bornage }) }, x: origine.x, y: origine.y, angle: 0 };
}

/** Un carreau de pré : comme un carreau de champ. */
export function posePre(id: string, cle: string, pre: SujetPre, b: Boite): Pose {
  const origine = { x: b.x0, y: b.y0 };
  return { id, fixe: id, cle, cleSansAngle: cle, sujet: { genre: 'pre', pre, origine, boite: { x0: 0, y0: 0, x1: b.x1 - b.x0, y1: b.y1 - b.y0 } }, x: origine.x, y: origine.y, angle: 0 };
}

/** Crans du mouvement d'un battant : autant d'images, faites à la demande. */
export const CRANS_BATTANT = 8;

const aLorigine = (plan: PlanMaison): PlanMaison => ({ ...plan, x: 0, y: 0, angle: arrondirAngle(plan.angle) });

/** Une enceinte. L'ombre d'un portillon suit son état : lui seul entre dans la clé, l'image des murs n'en dépend pas. */
export function poseMurs(plan: PlanMaison, etats: Etats): Pose {
  const { cle, sansAngle } = clePlan(plan);
  const murets = new Set((plan.murs ?? []).filter((m) => m.genre === 'muret').map((m) => m.id));
  const utiles = Object.fromEntries(plan.ouvertures.filter((o) => o.type === 'porte' && !o.libre && murets.has(o.murId ?? '')).map((o) => [o.id, etats[o.id] ?? FERME]));
  const s = Object.entries(utiles).map(([id, e]) => `${id}:${e.ouverture}`).join();
  return { id: `n:${plan.id}`, cle: `n|${cle}|${s}`, cleSansAngle: `n|${sansAngle}|${s}`, sujet: { genre: 'murs', plan: aLorigine(plan), etats: utiles }, x: plan.x, y: plan.y, angle: plan.angle };
}

export function poseBattant(plan: PlanMaison, ouvertureId: string, etat: Etats[string]): Pose {
  const { cle, sansAngle } = clePlan(plan);
  const s = `${ouvertureId}|${etat.ouverture}|${etat.barree ? 1 : 0}`;
  return { id: `b:${plan.id}/${ouvertureId}`, cle: `b|${cle}|${s}`, cleSansAngle: `b|${sansAngle}|${s}`, sujet: { genre: 'battant', plan: aLorigine(plan), ouvertureId, etat }, x: plan.x, y: plan.y, angle: plan.angle };
}

/** Une cheminée fumante au-dessus de chaque âtre, un peu en avant de son dos. */
export function posesCheminee(p: PlaceMeuble, plan: PlanMaison, rang: number): [Pose, Pose] {
  const d = 0.2;
  const x = p.x - Math.sin(p.angle) * d;
  const y = p.y + Math.cos(p.angle) * d;
  const angle = arrondirAngle(plan.angle);
  const graine = plan.graine + rang;
  const pose = (genre: 'cheminee' | 'fumee'): Pose => ({ id: `${genre}:${p.meuble.id}`, cle: `${genre}|${graine}|${angle.toFixed(4)}`, cleSansAngle: `${genre}|${graine}`, sujet: { genre, angle, graine }, x, y, angle: plan.angle });
  return [pose('cheminee'), pose('fumee')];
}

/** Le feu d'un toit, et sa fumée quand il est éteint. */
export function poseFeuDeToit(plan: PlanMaison, force: number): Pose {
  const cle = `F|${clePlan(plan).cle}|${force}`;
  return { id: `feu:${plan.id}`, fixe: `feu:${plan.id}`, cle, cleSansAngle: cle, sujet: { genre: 'feu_toit', plan: aLorigine(plan), force }, x: plan.x, y: plan.y, angle: plan.angle };
}

/** Un morceau d'une maison à étages. */
export const poseEtage = (q: PieceEtage, plan: PlanMaison): Pose => ({ id: q.id, fixe: q.cle, cle: q.cle, cleSansAngle: q.cle, sujet: q.sujet, x: plan.x, y: plan.y, angle: plan.angle });

export const MARGE_SOL = 1.6;

export function poseSol(t: Terrain, dallages: readonly Dallage[] = []): Pose {
  const nu = `sol|${t.largeur}|${t.hauteur}|${t.graine}`;
  const ilots = dallages.length ? pourAtelier(ilotsDe(dallages)) : [];
  const cle = nu + cleIlots(ilots);
  return { id: 'sol', cle, fixe: nu, cleSansAngle: cle, sujet: { genre: 'sol', largeur: t.largeur, hauteur: t.hauteur, graine: t.graine, ...(ilots.length && { ilots }) }, x: 0, y: 0, angle: 0 };
}

/** Quelle ombre au sol reçoit et projette une couche : les meubles entre eux (A), ou les murs, arbres et toits (B). */
export const groupeOmbre = (c: Couche): 'A' | 'B' => (c === 'sol' || c === 'plancher' || c === 'tapis' || c === 'meuble' ? 'A' : 'B');

/** Place, autour de l'origine, des pièces qui diffèrent entre deux plans ; null si presque tout a changé. */
export function zoneModifiee(a: PlanMaison, b: PlanMaison): Boite | null {
  if (a.angle !== b.angle || a.toit !== b.toit || a.graine !== b.graine || a.pieces.length !== b.pieces.length || a.murs !== b.murs || a.coins !== b.coins || a.dalles !== b.dalles) return null;
  const pts: Vec[] = [];
  const dit = (p: PlanMaison, id: string): string => JSON.stringify([p.pieces.find((q) => q.id === id), p.ouvertures.filter((o) => o.pieceId === id)]);
  for (const p of b.pieces) {
    const avant = a.pieces.find((q) => q.id === p.id);
    if (!avant) return null;
    if (avant === p && a.ouvertures === b.ouvertures) continue;
    if (dit(a, p.id) !== dit(b, p.id)) pts.push(...avant.contour, ...p.contour);
  }
  if (!pts.length) return null;
  // Un mètre de plus : poteaux voisins, portes entrouvertes, marches du perron.
  const z = boite(pts.map((q) => tourner(q, b.angle)));
  return { x0: z.x0 - 1.2, y0: z.y0 - 1.2, x1: z.x1 + 1.2, y1: z.y1 + 1.2 };
}

// ---------------------------------------------------------------- La carte

/** La même chose à une étape de l'année. Ce qui vit à l'abri garde sa pose. */
export function saisonner(p: Pose, etape: Etape): Pose {
  const { genre } = p.sujet;
  if (genre === 'meuble' || genre === 'sol' || genre === 'fumee' || genre === 'cheminee' || genre === 'feu_toit' || genre === 'murs' || genre === 'battant') return p;
  return { ...p, nue: p, cle: `${p.cle}${etape.cle}`, cleSansAngle: `${p.cleSansAngle}${etape.cle}`, sujet: { ...p.sujet, climat: etape.climat } as Sujet };
}

/** La caravane du départ, à la place de l'objet qui la porte. Son chargement qui diminue n'est pas un geste du joueur. */
export function poseCaravane(e: ExterieurPose, charge: string): Pose {
  return poseRecolte(`e:${e.id}`, e, { quoi: 'caravane', type: charge, modele: 0, graine: e.graine, angle: e.angle, echelle: 1, vers: 0, part: 0, fin: 0 });
}

/** Les mêmes pièces posées à terre, quand le chariot n'est pas là. */
export const posePieces = (ou: Vec, charge: string): Pose => poseRecolte('r:pieces', ou, { quoi: 'pieces', type: charge, modele: 0, graine: 5, angle: 0, echelle: 1, vers: 0, part: 0, fin: 0 });

/** Une entrée de mine effondrée, que l'herbe reprend peu à peu ; ou le nuage de poussière qui en sort. */
export const poseEboulis = (e: Vec & { id: string; angle: number; largeur: number; roche: string; reprise: number }, nuage = false): Pose =>
  poseRecolte(`r:${nuage ? 'poussiere' : 'eboulis'}/${e.id}`, e, { quoi: 'eboulis', type: e.roche, modele: 0, graine: 1 + Math.abs(Math.round(e.x * 7 + e.y * 13)) % 997, angle: e.angle, echelle: e.largeur, vers: 0, part: nuage ? 0 : e.reprise, fin: nuage ? 1 : 0 });

/** Des milliers d'arbres, mais peu de dessins : deux par modèle, posés à des tailles et sous des angles variés. */
const VARIANTES = 2;
/** Chacun tourne un peu autour de l'angle peint (radians) : assez pour ne pas se répéter, trop peu pour que la lumière sonne faux. */
const ECART_ANGLE = 0.6;
/** Taille à laquelle ils sont peints : la carte graphique les réduit ou les agrandit un peu. */
const TAILLE_PEINTE = 1.25;
const nombreDe = (id: string): number => {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
};
const posesSauvages = new WeakMap<Sauvage, Pose>();

export function poseSauvage(s: Sauvage): Pose {
  let p = posesSauvages.get(s);
  if (!p) {
    const n = nombreDe(s.id);
    const v = n % VARIANTES;
    const angle = 0.6 + v * 2.1;
    const cle = `w|${s.type}|${s.modele}|${v}`;
    p = { id: `w:${s.id}`, cle, cleSansAngle: cle, taille: m3(s.echelle / TAILLE_PEINTE), sujet: { genre: 'sauvage', type: s.type, modele: s.modele, graine: 101 + v * 37, angle, echelle: TAILLE_PEINTE }, x: s.x, y: s.y, angle: angle + ECART_ANGLE * (((n >>> 4) % 1021) / 510 - 1) };
    posesSauvages.set(s, p);
  }
  return p;
}

/** Une touffe fauchée (`part` coupée, 0..1) : même place, même taille, tiges tranchées. */
export function poseFauchee(s: Sauvage, part: number): Pose {
  const p = poseSauvage(s);
  const id = `r:fauche/${s.id}`;
  const cle = `${p.cle}|f${part}`;
  return { ...p, id, fixe: id, cle, cleSansAngle: cle, sujet: { ...p.sujet, fauchee: part } as Sujet };
}

const AU_SOL = { arbre: 'branches', rocher: 'pierres', buisson: 'baies' } as const;
/**
 * Ce qu'on peut ramasser au pied d'un arbre ou d'un rocher, ou sur un buisson, tant qu'il en reste `pieces`. Peint à l'échelle 1 et
 * partagé comme les arbres : deux dessins par modèle et par nombre de pièces, tournés et agrandis comme leur arbre.
 */
export function poseAuSol(s: Sauvage, pieces: number): Pose {
  const p = poseSauvage(s);
  const { graine, angle } = p.sujet as Extract<Sujet, { genre: 'sauvage' }>;
  const quoi = AU_SOL[s.sorte];
  const cle = `x|${quoi}|${s.type}|${s.modele}|${graine}|${pieces}`;
  return { id: `x:${s.id}`, fixe: `x:${s.id}`, cle, cleSansAngle: cle, taille: m3(s.echelle), sujet: { genre: 'recolte', quoi, type: s.type, modele: s.modele, graine, angle, echelle: 1, vers: 0, part: pieces, fin: 0 }, x: s.x, y: s.y, angle: p.angle };
}

export function poseLieu(l: Lieu): Pose {
  const cle = `l|${l.id}|${l.type}|${l.modele}|${m3(l.rayon)}|${l.angle.toFixed(4)}`;
  return { id: `l:${l.id}`, cle, cleSansAngle: cle, sujet: { genre: 'lieu', lieu: { ...l, x: 0, y: 0 }, angle: l.angle }, x: l.x, y: l.y, angle: l.angle };
}
