import { OUVERTURES } from '../donnees/ouvertures';
import type { Cible, EtatJeu, EtatPorte, Portail } from '../jeu/contrat';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { COUCHER, LEVER } from '../rendu/env';
import { espaceDe, estHalle, facade } from './halles';
import { batis, boiteMaison, contoursMonde, maisonDe, pieceSous, remplacerMaison } from './etat';
import { contient, distance, fois, plus, projeter, versMonde } from './geometrie';
import { batisAutour, boitePoint } from './index-spatial';
import { type Habitude, type HabitudeVolets, type Ouverture, type OuverturePlacee, type PlanMaison, estEnMurs, placerOuvertures, segmentsMur } from './plan';
import { habitudePortail, trouverPortail } from './portails';
import { INTROUVABLE, type ResultatDetaille, echec, surPlace } from './resultat';

/**
 * Battants : les portes, ouvertes ou fermées, barrées (verrouillées) ou non ; et les volets des fenêtres qui en ont.
 *
 * Leur état du moment vit dans `etat.portes` et `etat.volets`, à part des maisons : ouvrir une porte n'est pas construire.
 * « Annuler » ne le touche donc pas, un plan ne le garde pas, et la maison garde sa référence.
 *
 * Un battant dont personne ne s'est occupé suit l'habitude de sa maison : c'est ainsi que ses habitants en ont le soin.
 */

/** Propriétaire d'une maison qui n'en nomme pas d'autre. */
export const PROPRIETAIRE_JOUEUR = 'joueur';
export const HABITUDE_DEFAUT: Habitude = 'sortie';
export const HABITUDE_VOLETS_DEFAUT: HabitudeVolets = 'dormir';
/** Habitudes proposées au joueur, dans l'ordre. */
export const HABITUDES: readonly { id: Habitude; nom: string; phrase: string }[] = [
  { id: 'sortie', nom: 'Dès qu’on sort', phrase: 'Les portes du dehors sont barrées la nuit, et quand la maison est vide.' },
  { id: 'nuit', nom: 'La nuit', phrase: 'Les portes du dehors sont barrées la nuit.' },
  { id: 'jamais', nom: 'Jamais', phrase: 'Les portes ne sont jamais barrées.' },
];
export const HABITUDES_VOLETS: readonly { id: HabitudeVolets; nom: string; phrase: string }[] = [
  { id: 'dormir', nom: 'Quand on dort', phrase: 'Les volets se ferment quand on va dormir.' },
  { id: 'nuit', nom: 'Dès la nuit', phrase: 'Les volets se ferment du coucher au lever du soleil.' },
  { id: 'ouverts', nom: 'Toujours ouverts', phrase: 'Les volets restent ouverts toute la nuit.' },
];
/** Hauteur du passage d'air (m), pour les surfaces. */
const HAUTEUR = { porte: 2, volet: 0.9 } as const;

export const habitudeDe = (maison: PlanMaison): Habitude => maison.habitude ?? HABITUDE_DEFAUT;
export const habitudeVoletsDe = (maison: PlanMaison): HabitudeVolets => maison.habitudeVolets ?? HABITUDE_VOLETS_DEFAUT;
export const proprietaireDe = (maison: PlanMaison): string => maison.proprietaire ?? PROPRIETAIRE_JOUEUR;
/** Du coucher au lever du soleil, comme la lumière du jeu. */
export const faitNuit = (heure: number): boolean => heure >= COUCHER || heure < LEVER;
/** Heure où cette maison va dormir quand on ne sait rien de ses gens : entre 21 h et 23 h 30, propre à chacune. */
export const heureCoucher = (maison: PlanMaison): number => 21 + 2.5 * hacher(maison.graine, 2130);
/** Cette fenêtre a-t-elle des volets ? */
export function aDesVolets(o: Ouverture): boolean {
  const modele = o.style !== undefined && Object.hasOwn(OUVERTURES, o.style) ? OUVERTURES[o.style] : undefined;
  return o.type === 'fenetre' && modele?.type === 'fenetre' && modele.garniture === 'volet';
}

/** Ce que l'habitude demande pour une porte du dehors. `occupee` : quelqu'un est dans la maison. */
export const barreeSelon = (habitude: Habitude, heure: number, occupee: boolean): boolean => habitude !== 'jamais' && (faitNuit(heure) || (habitude === 'sortie' && !occupee));
/**
 * Ce que l'habitude demande pour des volets. `veille` : quelqu'un est éveillé dans la pièce (true), on y dort (false),
 * ou on ne sait pas (null) : l'heure de coucher de la maison décide alors.
 */
export const voletsFermesSelon = (habitude: HabitudeVolets, heure: number, coucher: number, veille: boolean | null = null): boolean =>
  habitude === 'nuit' ? faitNuit(heure) : habitude === 'dormir' ? (veille === null ? heure >= coucher || heure < LEVER : !veille) : false;

export interface Moment {
  /** 0..24 ; à défaut, l'heure de la partie. */
  heure?: number;
  /** Y a-t-il quelqu'un dans la maison ? À défaut, on regarde où sont les gens de la simulation ; sans gens, oui. */
  occupee?: boolean;
}
/** Une porte ou des volets, à un moment donné. */
export interface BattantLu {
  /** Un portail de clôture n'a ni maison ni pièce : `maisonId` et `pieceId` sont vides. */
  genre: 'porte' | 'volet' | 'portail';
  /** Identifiant de l'ouverture, ou du portail. */
  ouvertureId: string;
  maisonId: string;
  pieceId: string;
  /** Donne dehors. */
  exterieure: boolean;
  /** Jamais vrai en même temps que `barree`. */
  ouverte: boolean;
  /** Toujours faux pour des volets. */
  barree: boolean;
  /** Surface qui laisse passer l'air une fois ouvert (m²). */
  surface: number;
}

/** Salle à laquelle appartient un morceau de pièce (« piece-7~1 » : « piece-7 »). */
const salleDe = (pieceId: string): string => pieceId.split('~')[0]!;
const places = new WeakMap<PlanMaison, OuverturePlacee[]>();
function battantsPlaces(maison: PlanMaison): OuverturePlacee[] {
  let p = places.get(maison);
  if (!p) places.set(maison, (p = placerOuvertures(maison).filter((o) => (o.ouverture.type === 'porte' && !o.ouverture.libre) || aDesVolets(o.ouverture))));
  return p;
}

/** Pour chaque personne dans la maison : sa pièce, et si elle dort. Null tant que la partie n'a pas de gens. */
function presents(etat: EtatJeu, maison: PlanMaison): { pieceId: string; dort: boolean }[] | null {
  const gens = etat.simulation?.personnes;
  if (!gens?.length) return null;
  const b = boiteMaison(maison);
  // Sous une halle, on est dehors.
  const la: { pieceId: string; dort: boolean }[] = [];
  for (const g of gens) {
    if (g.x < b.x0 || g.y < b.y0 || g.x > b.x1 || g.y > b.y1) continue;
    const i = contoursMonde(maison).findIndex((c) => contient(c, g));
    if (i >= 0 && !estHalle(maison, maison.pieces[i]!.id)) la.push({ pieceId: maison.pieces[i]!.id, dort: g.activite.genre === 'dormir' && g.activite.etape === 'faire' });
  }
  return la;
}
/** Quelqu'un est-il dans la maison ? Vrai tant que la partie n'a pas de gens. */
export const maisonOccupee = (etat: EtatJeu, maison: PlanMaison): boolean => presents(etat, maison)?.length !== 0;

function lire(etat: EtatJeu, maison: PlanMaison, liste: readonly OuverturePlacee[], { heure = etat.horloge.heure, occupee }: Moment): BattantLu[] {
  // Compter les gens de la maison ne sert pas à toutes les portes : à la première qui le demande.
  let vus: ReturnType<typeof presents> | undefined;
  const gensDedans = (): ReturnType<typeof presents> => (vus === undefined ? (vus = presents(etat, maison)) : vus);
  return liste.map(({ ouverture: o, segment, largeur }) => {
    const genre = o.type === 'porte' ? 'porte' : 'volet';
    const exterieure = !!facade(maison, segment);
    let ouverte: boolean;
    let barree = false;
    if (genre === 'porte') {
      const p = etat.portes?.[o.id];
      // Une porte laissée ouverte le reste, même la nuit, tant que personne ne la ferme.
      ouverte = !!p?.ouverte;
      barree = !ouverte && (p?.barree ?? (exterieure && barreeSelon(habitudeDe(maison), heure, occupee ?? gensDedans()?.length !== 0)));
    } else {
      const ici = gensDedans()?.filter((g) => salleDe(g.pieceId) === salleDe(o.pieceId)) ?? [];
      const force = etat.volets?.[o.id];
      ouverte = force ? force === 'ouvert' : !voletsFermesSelon(habitudeVoletsDe(maison), heure, heureCoucher(maison), ici.length ? ici.some((g) => !g.dort) : null);
    }
    return { genre, ouvertureId: o.id, maisonId: maison.id, pieceId: o.pieceId, exterieure, ouverte, barree, surface: largeur * HAUTEUR[genre] };
  });
}

/** Ce que lit le dessin (`OptionsMaison.etats`) : 0 fermé, 1 ouvert ; au moteur d'animer le passage de l'un à l'autre. */
export type EtatsOuvertures = Readonly<Record<string, { ouverture: 0 | 1; barree: boolean }>>;
const lus = new WeakMap<PlanMaison, { battants: readonly BattantLu[]; etats: EtatsOuvertures }>();
function relire(etat: EtatJeu, maison: PlanMaison, moment: Moment): { battants: readonly BattantLu[]; etats: EtatsOuvertures } {
  const battants = lire(etat, maison, battantsPlaces(maison), moment);
  const avant = lus.get(maison);
  if (avant?.battants.every((a, i) => a.ouverte === battants[i]!.ouverte && a.barree === battants[i]!.barree)) return avant;
  const res = { battants, etats: Object.fromEntries(battants.map((b) => [b.ouvertureId, { ouverture: b.ouverte ? 1 : 0, barree: b.barree } as const])) };
  lus.set(maison, res);
  return res;
}
/** Portes et volets d'une maison, maintenant. Même référence tant que rien n'a changé. */
export const battantsDe = (etat: EtatJeu, maison: PlanMaison, moment: Moment = {}): readonly BattantLu[] => relire(etat, maison, moment).battants;
/** La même chose, telle que le dessin la veut. Même référence tant que rien n'a changé. */
export const etatsOuvertures = (etat: EtatJeu, maison: PlanMaison, moment: Moment = {}): EtatsOuvertures => relire(etat, maison, moment).etats;

function trouver(etat: EtatJeu, ouvertureId: string): { maison: PlanMaison; o: OuverturePlacee } | null {
  const maison = ouverturesDe(etat.maisons).get(ouvertureId) ?? etat.enceintes?.find((m) => m.ouvertures.some((x) => x.id === ouvertureId));
  const o = maison && battantsPlaces(maison).find((x) => x.ouverture.id === ouvertureId);
  return o ? { maison, o } : null;
}
const ouvertures = new WeakMap<readonly PlanMaison[], Map<string, PlanMaison>>();
/** La maison de chaque ouverture ; la première, s'il y en avait deux (gardé en mémoire : l'état est immuable). */
function ouverturesDe(maisons: readonly PlanMaison[]): ReadonlyMap<string, PlanMaison> {
  let r = ouvertures.get(maisons);
  if (!r) {
    ouvertures.set(maisons, (r = new Map()));
    for (const m of maisons) for (const o of m.ouvertures) if (!r.has(o.id)) r.set(o.id, m);
  }
  return r;
}
// ── Portails des clôtures.

type EtatPortail = 'ouvert' | 'ferme' | 'barre';
const portailSelon = (p: Portail, heure: number): EtatPortail => { const h = habitudePortail(p); return h === 'nuit' ? (faitNuit(heure) ? 'barre' : 'ouvert') : h; };
function lirePortail(etat: EtatJeu, p: Portail, heure = etat.horloge.heure): BattantLu {
  const e = etat.portes?.[p.id];
  const ici: EtatPortail = e ? (e.ouverte ? 'ouvert' : e.barree ? 'barre' : 'ferme') : portailSelon(p, heure);
  return { genre: 'portail', ouvertureId: p.id, maisonId: '', pieceId: '', exterieure: true, ouverte: ici === 'ouvert', barree: ici === 'barre', surface: p.largeur * HAUTEUR.volet };
}
/** Tous les portails, tels que le dessin les veut : 0 fermé, 1 ouvert. */
export const etatsPortails = (etat: EtatJeu, heure?: number): EtatsOuvertures =>
  Object.fromEntries(etat.traces.flatMap((t) => (t.portails ?? []).map((p) => { const b = lirePortail(etat, p, heure); return [p.id, { ouverture: b.ouverte ? 1 : 0, barree: b.barree }] as const; })));

/** État d'une porte, d'un portail ou de volets ; null pour une fenêtre sans volets ou une ouverture inconnue. */
export function battantDe(etat: EtatJeu, ouvertureId: string, moment: Moment = {}): BattantLu | null {
  const x = trouverPortail(etat, ouvertureId);
  if (x) return lirePortail(etat, x.portail, moment.heure);
  const t = trouver(etat, ouvertureId);
  return t && lire(etat, t.maison, [t.o], moment)[0]!;
}

/** Porte ou volets sous le doigt, les plus proches ; null sinon. Ceux du dehors répondent même sous un toit fermé. */
export function battantSous(etat: EtatJeu, point: Vec, options: { tolerance: number; toitsOuverts?: readonly string[] }): Extract<Cible, { genre: 'ouverture' }> | null {
  let mieux: Extract<Cible, { genre: 'ouverture' }> | null = null;
  let d = Math.min(0.6, Math.max(0.15, options.tolerance));
  for (const maison of batisAutour(etat, boitePoint(point), 1)) {
    const ouvert = !options.toitsOuverts || options.toitsOuverts.includes(maison.id);
    for (const o of battantsPlaces(maison)) {
      if (!ouvert && o.segment.type === 'cloison' && !facade(maison, o.segment)) continue;
      const { a, b } = o.segment;
      const u = fois({ x: b.x - a.x, y: b.y - a.y }, o.largeur / 2 / distance(a, b));
      const e = projeter(point, versMonde(maison, plus(o.centre, fois(u, -1))), versMonde(maison, plus(o.centre, u))).d;
      if (e < d) [d, mieux] = [e, { genre: 'ouverture', maisonId: maison.id, ouvertureId: o.ouverture.id }];
    }
  }
  return mieux;
}

/** Où est ce point : `dehors`, sous une `halle` (à l'abri de la pluie et de la neige, pas du froid), ou `dedans`. */
export function lieuSous(etat: EtatJeu, point: Vec): 'dehors' | 'halle' | 'dedans' {
  const p = pieceSous(etat, point);
  return !p ? 'dehors' : estHalle(p.maison, p.piece.id) ? 'halle' : 'dedans';
}

export interface OuvertSurDehors {
  /** Portes et volets ouverts sur le dehors. */
  nombre: number;
  /** m² */
  surface: number;
  portes: { nombre: number; surface: number };
  volets: { nombre: number; surface: number };
  /** Passages sans porte, et rangées de poteaux d'une halle : toujours ouverts. */
  passages: { nombre: number; surface: number };
}
/** Par où l'air du dehors entre dans une pièce. Une fenêtre sans volets n'y compte pas. */
export function ouvertSurDehors(etat: EtatJeu, maisonId: string, pieceId: string, moment: Moment = {}): OuvertSurDehors {
  const maison = maisonDe(etat, maisonId);
  // Une pièce en L est faite de plusieurs morceaux : ses ouvertures comptent toutes.
  const salle = salleDe(pieceId);
  // Ce que seuls des poteaux séparent respire le même air.
  const espace = maison && estEnMurs(maison) ? espaceDe(maison, salle) : new Set([salle]);
  const ouverts = maison ? battantsDe(etat, maison, moment).filter((b) => espace.has(salleDe(b.pieceId)) && b.exterieure && b.ouverte) : [];
  const passages = maison ? placerOuvertures(maison).filter((o) => o.ouverture.libre && !!facade(maison, o.segment) && espace.has(salleDe(o.ouverture.pieceId))).map((o) => ({ surface: o.largeur * HAUTEUR.porte })) : [];
  if (maison && estHalle(maison, salle)) {
    const cotes = segmentsMur(maison).filter((s) => s.genre === 'poteaux' && s.type === 'exterieur' && espace.has(s.piece));
    passages.push(...cotes.map((s) => ({ surface: distance(s.a, s.b) * HAUTEUR.porte })));
  }
  const somme = (liste: readonly { surface: number }[]) => ({ nombre: liste.length, surface: liste.reduce((s, b) => s + b.surface, 0) });
  return { ...somme([...ouverts, ...passages]), passages: somme(passages), portes: somme(ouverts.filter((b) => b.genre === 'porte')), volets: somme(ouverts.filter((b) => b.genre === 'volet')) };
}

// ───────────────────────────── Commandes ─────────────────────────────

/** Remplace l'état d'une porte ; vide, elle suit de nouveau l'habitude de sa maison. */
function avecPorte(etat: EtatJeu, id: string, p: EtatPorte | null): EtatJeu {
  const { [id]: _avant, ...autres } = etat.portes ?? {};
  return { ...etat, portes: p ? { ...autres, [id]: p } : autres };
}
/** Met un portail dans cet état. Si c'est celui de son habitude, il la suit de nouveau. */
function reglerPortail(etat: EtatJeu, id: string, voulu: EtatPortail | ((b: BattantLu) => EtatPortail | string)): ResultatDetaille | null {
  const x = trouverPortail(etat, id);
  if (!x) return null;
  const v = typeof voulu === 'function' ? voulu(lirePortail(etat, x.portail)) : voulu;
  const cible: Cible = { genre: 'trace', traceId: x.trace.id };
  if (v !== 'ouvert' && v !== 'ferme' && v !== 'barre') return echec(v);
  const b = lirePortail(etat, x.portail);
  if (v === (b.ouverte ? 'ouvert' : b.barree ? 'barre' : 'ferme')) return surPlace(etat, cible);
  return { ok: true, etat: avecPorte(etat, id, v === portailSelon(x.portail, etat.horloge.heure) ? null : v === 'ouvert' ? { ouverte: true } : { barree: v === 'barre' }), cible };
}
const PORTAIL_BARRE = 'Ce portail est barré : débarre-le d’abord.';
function changer(etat: EtatJeu, id: string, faire: (b: BattantLu, aMoi: boolean) => EtatJeu | string): ResultatDetaille {
  const t = trouver(etat, id);
  if (!t) {
    const o = batis(etat).flatMap((m) => m.ouvertures).find((x) => x.id === id);
    return echec(!o ? INTROUVABLE.ouverture : o.libre ? 'Un passage n’a pas de porte.' : 'Cette fenêtre n’a pas de volets.');
  }
  const cible: Cible = { genre: 'ouverture', maisonId: t.maison.id, ouvertureId: id };
  const r = faire(lire(etat, t.maison, [t.o], {})[0]!, proprietaireDe(t.maison) === PROPRIETAIRE_JOUEUR);
  if (typeof r === 'string') return echec(r, [versMonde(t.maison, t.o.centre)]);
  return r === etat ? surPlace(etat, cible) : { ok: true, etat: r, cible };
}
const PAS_DES_VOLETS = 'Seule une porte se barre.';
const PAS_A_TOI = 'Cette maison n’est pas à toi : ses habitants décident.';

/** Ouvre une porte ou des volets. Une porte barrée doit d'abord être débarrée. */
export const ouvrirBattant = (etat: EtatJeu, ouvertureId: string): ResultatDetaille =>
  reglerPortail(etat, ouvertureId, (b) => (b.barree ? PORTAIL_BARRE : 'ouvert')) ?? changer(etat, ouvertureId, (b, aMoi) => {
    if (b.ouverte) return etat;
    if (b.genre === 'volet') return aMoi ? { ...etat, volets: { ...etat.volets, [ouvertureId]: 'ouvert' } } : PAS_A_TOI;
    return b.barree ? 'Cette porte est barrée : débarre-la d’abord.' : avecPorte(etat, ouvertureId, { ouverte: true });
  });
/** Ferme une porte, qui suit de nouveau l'habitude de la maison ; ou des volets, jusqu'au matin. */
export const fermerBattant = (etat: EtatJeu, ouvertureId: string): ResultatDetaille =>
  reglerPortail(etat, ouvertureId, (b) => (b.barree ? 'barre' : 'ferme')) ?? changer(etat, ouvertureId, (b, aMoi) => {
    if (!b.ouverte) return etat;
    if (b.genre === 'volet') return aMoi ? { ...etat, volets: { ...etat.volets, [ouvertureId]: 'ferme' } } : PAS_A_TOI;
    return avecPorte(etat, ouvertureId, null);
  });
/** Barre une porte ; ouverte, elle se ferme. */
export const barrerPorte = (etat: EtatJeu, ouvertureId: string): ResultatDetaille =>
  reglerPortail(etat, ouvertureId, 'barre') ?? changer(etat, ouvertureId, (b, aMoi) => (b.genre === 'volet' ? PAS_DES_VOLETS : !aMoi ? PAS_A_TOI : etat.portes?.[ouvertureId]?.barree ? etat : avecPorte(etat, ouvertureId, { barree: true })));
/** Débarre une porte, qui reste fermée, jusqu'à ce que quelqu'un y passe ou qu'on règle l'habitude. */
export const debarrerPorte = (etat: EtatJeu, ouvertureId: string): ResultatDetaille =>
  reglerPortail(etat, ouvertureId, (b) => (b.ouverte ? 'ouvert' : 'ferme')) ?? changer(etat, ouvertureId, (b, aMoi) => (b.genre === 'volet' ? PAS_DES_VOLETS : !b.barree ? etat : aMoi ? avecPorte(etat, ouvertureId, { barree: false }) : PAS_A_TOI));
/** Un toucher en mode Regarder : ouvre ce qui est fermé, ferme ce qui est ouvert. Chez soi, une porte barrée est débarrée du même geste. */
export const basculerBattant = (etat: EtatJeu, ouvertureId: string): ResultatDetaille =>
  reglerPortail(etat, ouvertureId, (b) => (b.ouverte ? 'ferme' : 'ouvert')) ?? changer(etat, ouvertureId, (b, aMoi) => {
    if (b.barree) return aMoi ? avecPorte(etat, ouvertureId, { ouverte: true }) : 'Cette porte est barrée, et cette maison n’est pas à toi.';
    const r = (b.ouverte ? fermerBattant : ouvrirBattant)(etat, ouvertureId);
    return r.ok ? r.etat : r.raison;
  });

function regler(etat: EtatJeu, maisonId: string, existe: boolean, choix: Pick<PlanMaison, 'habitude' | 'habitudeVolets'>, change: (m: PlanMaison) => boolean, nettoyer: (e: EtatJeu, ids: ReadonlySet<string>) => EtatJeu): ResultatDetaille {
  const maison = maisonDe(etat, maisonId);
  if (!maison) return echec(INTROUVABLE.maison);
  if (!existe) return echec('Cette habitude n’existe pas.');
  if (proprietaireDe(maison) !== PROPRIETAIRE_JOUEUR) return echec(PAS_A_TOI);
  const suivant = change(maison) ? { ...etat, maisons: remplacerMaison(etat, { ...maison, ...choix }) } : etat;
  return { ok: true, etat: nettoyer(suivant, new Set(maison.ouvertures.map((o) => o.id))), cible: { genre: 'maison', maisonId } };
}
/** `table` sans les entrées de ces ouvertures ; elle-même s'il n'y en a pas. */
function sans<T>(table: Readonly<Record<string, T>> | undefined, ids: ReadonlySet<string>, garder: (v: T) => boolean = () => false): Readonly<Record<string, T>> | undefined {
  if (!table) return table;
  const reste = Object.entries(table).filter(([id, v]) => !ids.has(id) || garder(v));
  return reste.length === Object.keys(table).length ? table : Object.fromEntries(reste);
}
/** Règle quand les habitants barrent les portes du dehors. Celles barrées ou débarrées à la main suivent de nouveau l'habitude. */
export const reglerHabitude = (etat: EtatJeu, maisonId: string, habitude: Habitude): ResultatDetaille =>
  regler(etat, maisonId, HABITUDES.some((h) => h.id === habitude), { habitude }, (m) => habitudeDe(m) !== habitude, (e, ids) => {
    const portes = sans(e.portes, ids, (p) => !!p.ouverte);
    return portes === e.portes ? e : { ...e, portes };
  });
/** Règle quand les habitants ferment les volets. Ceux ouverts ou fermés à la main suivent de nouveau l'habitude. */
export const reglerHabitudeVolets = (etat: EtatJeu, maisonId: string, habitudeVolets: HabitudeVolets): ResultatDetaille =>
  regler(etat, maisonId, HABITUDES_VOLETS.some((h) => h.id === habitudeVolets), { habitudeVolets }, (m) => habitudeVoletsDe(m) !== habitudeVolets, (e, ids) => {
    const volets = sans(e.volets, ids);
    return volets === e.volets ? e : { ...e, volets };
  });

// ───────────────────────────── Pour la simulation ─────────────────────────────

export interface Passant {
  id: string;
  /** Maison où il habite, s'il en a une. */
  maisonId?: string | null;
  /** Il est déjà dans la maison : de l'intérieur, on peut toujours débarrer pour sortir. */
  dedans?: boolean;
}

/** Est-il chez lui dans cette maison ? Son propriétaire, ou quelqu'un qui y habite. */
export const estHabitant = (maison: PlanMaison, passant: Passant): boolean => passant.maisonId === maison.id || proprietaireDe(maison) === passant.id;

/** Le joueur, ou quelqu'un qui loge dans une de ses maisons. */
function estDesMiens(etat: EtatJeu, passant: Passant): boolean {
  if (passant.id === PROPRIETAIRE_JOUEUR) return true;
  const logis = passant.maisonId ?? (etat.simulation?.personnes.find((g) => g.id === passant.id) as { maisonId?: string | null } | undefined)?.maisonId;
  const m = logis ? maisonDe(etat, logis) : undefined;
  return !!m && proprietaireDe(m) === PROPRIETAIRE_JOUEUR;
}
/** Peut-il passer cette porte à ce moment ? Un habitant toujours ; les autres, si elle n'est pas barrée. Faux si ce n'est pas une porte. */
export function peutPasser(etat: EtatJeu, ouvertureId: string, passant: Passant, moment: Moment = {}): boolean {
  const x = trouverPortail(etat, ouvertureId);
  // Un portail est au joueur : barré, il n'arrête que les gens d'ailleurs.
  if (x) return !lirePortail(etat, x.portail, moment.heure).barree || !!passant.dedans || estDesMiens(etat, passant);
  const t = trouver(etat, ouvertureId);
  // Un passage sans porte laisse entrer tout le monde.
  if (!t) return batis(etat).some((m) => m.ouvertures.some((o) => o.id === ouvertureId && !!o.libre));
  if (t.o.ouverture.type !== 'porte') return false;
  return passant.dedans || estHabitant(t.maison, passant) || !lire(etat, t.maison, [t.o], moment)[0]!.barree;
}
/** Quelqu'un passe : la porte est ouverte devant lui. Rend l'état lui-même si elle l'était, ou s'il ne peut pas passer. */
export const ouvrirPour = (etat: EtatJeu, ouvertureId: string, passant: Passant, moment: Moment = {}): EtatJeu =>
  // Un portail fermé s'ouvre et se referme derrière lui : son état ne change pas.
  trouverPortail(etat, ouvertureId) || etat.portes?.[ouvertureId]?.ouverte || !peutPasser(etat, ouvertureId, passant, moment) ? etat : avecPorte(etat, ouvertureId, { ouverte: true });
/** Il est passé et referme : la porte suit de nouveau l'habitude de la maison, donc se rebarre s'il le faut. */
export const refermerApres = (etat: EtatJeu, ouvertureId: string): EtatJeu => (!trouverPortail(etat, ouvertureId) && etat.portes?.[ouvertureId] ? avecPorte(etat, ouvertureId, null) : etat);

/**
 * À donner à `brancherPortes` de la simulation. Les volets n'y laissent entrer le froid que la nuit : le jour, on les ouvre
 * pour la lumière.
 */
export const REGLES_PORTES = {
  peutPasser(etat: EtatJeu, personneId: string, porte: { maisonId: string; ouvertureId: string }, heure: number): boolean {
    const passant = { id: personneId };
    if (peutPasser(etat, porte.ouvertureId, passant, { heure })) return true;
    const qui = etat.simulation?.personnes.find((g) => g.id === personneId);
    return !!qui && pieceSous(etat, qui)?.maison.id === porte.maisonId && peutPasser(etat, porte.ouvertureId, { ...passant, dedans: true }, { heure });
  },
  ouvertesDehors(etat: EtatJeu, point: Vec): number {
    const p = pieceSous(etat, point);
    if (!p) return 0;
    const o = ouvertSurDehors(etat, p.maison.id, p.piece.id);
    return o.portes.nombre + o.passages.nombre + (faitNuit(etat.horloge.heure) ? o.volets.nombre : 0);
  },
};

// ───────────────────────────── Sauvegarde ─────────────────────────────

/** Ce qu'on garde des portes et volets d'une sauvegarde : ceux qui existent encore, dans un état possible. */
export function lireBattants(maisons: readonly PlanMaison[], portesBrutes: unknown, voletsBruts: unknown, portails: readonly Portail[] = []): Pick<EtatJeu, 'portes' | 'volets'> {
  const table = (b: unknown): Record<string, unknown> | null => (typeof b === 'object' && b !== null ? (b as Record<string, unknown>) : null);
  const [bp, bv] = [table(portesBrutes), table(voletsBruts)];
  const portes: Record<string, EtatPorte> = {};
  const volets: Record<string, 'ouvert' | 'ferme'> = {};
  for (const o of maisons.flatMap((m) => m.ouvertures)) {
    const p = o.type === 'porte' && !o.libre && bp && Object.hasOwn(bp, o.id) ? table(bp[o.id]) : null;
    if (p && typeof p['barree'] === 'boolean') portes[o.id] = { barree: p['barree'] };
    else if (p?.['ouverte'] === true) portes[o.id] = { ouverte: true };
    const v = bv && Object.hasOwn(bv, o.id) && aDesVolets(o) ? bv[o.id] : null;
    if (v === 'ouvert' || v === 'ferme') volets[o.id] = v;
  }
  for (const { id } of portails) {
    const p = bp && Object.hasOwn(bp, id) ? table(bp[id]) : null;
    if (p?.['ouverte'] === true) portes[id] = { ouverte: true };
    else if (p && typeof p['barree'] === 'boolean') portes[id] = { barree: p['barree'] };
  }
  return { ...(bp && { portes }), ...(bv && { volets }) };
}
/** Les habitudes valables d'une maison ou d'un plan lus sur le disque. */
export function lireHabitudes(b: { habitude?: unknown; habitudeVolets?: unknown }): Pick<PlanMaison, 'habitude' | 'habitudeVolets'> {
  const habitude = HABITUDES.find((h) => h.id === b.habitude)?.id;
  const habitudeVolets = HABITUDES_VOLETS.find((h) => h.id === b.habitudeVolets)?.id;
  return { ...(habitude && { habitude }), ...(habitudeVolets && { habitudeVolets }) };
}
