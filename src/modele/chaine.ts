import type { EtatJeu, TracePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { type OptionsTrait, type TraitAimante, aimanterTrait } from './aimants-traits';
import { ficheExterieur } from '../donnees/exterieur';
import { numeros } from './etat';
import { distance, estPoint, projeter } from './geometrie';
import { batisAutour } from './index-spatial';
import { type OptionsMur, type ResultatMur, poserMur } from './murs';
import { mursMonde } from './murs-monde';
import { TOLERANCE } from './plan';
import { PLUS_DE_ROUTES, estRoute } from './ponts';
import { direPortails, longueurLigne, retourner } from './portails';
import { ouvrirSurChemins } from './portails-chemin';
import { peindreChemin } from './dallage';
import { fauteTrace } from './regles';
import { type ResultatDetaille, POSITION_ILLISIBLE, echec, refuser } from './resultat';

/**
 * Tracer de coin en coin, en chaîne : le même geste pour les murs, les murets, les clôtures, les haies et les chemins peints.
 * L'interface garde une `Chaine` ; chaque toucher la fait avancer d'un trait, et d'un pas d'annulation.
 */

export type OutilChaine =
  | { genre: 'mur'; options?: OptionsMur }
  /** `type` : id du catalogue d'extérieur, mode « trace ». */
  | { genre: 'trace'; type: string; modele?: number }
  /** Un sol peint, droit, de `largeur` mètres : un chemin. */
  | { genre: 'sol'; sol: string; largeur: number };

export interface Chaine {
  outil: OutilChaine;
  /** Coins posés, le premier d'abord. */
  points: readonly Vec[];
  /** Le tracé en cours, une fois son premier trait posé. */
  traceId?: string;
}
export const nouvelleChaine = (outil: OutilChaine): Chaine => ({ outil, points: [] });

/** Où irait le prochain coin : à appeler à chaque mouvement du doigt, puis à donner à `avancerChaine`. */
export const viserChaine = (etat: EtatJeu, chaine: Chaine, point: Vec, options: Omit<OptionsTrait, 'chaine' | 'traces'>): TraitAimante =>
  aimanterTrait(etat, point, { ...options, chaine: chaine.points, traces: chaine.outil.genre !== 'mur' });

export type ResultatChaine =
  | (Extract<ResultatMur, { ok: true }> & {
    /** La suite ; `finie` : le trait a fermé la forme ou rejoint un mur déjà là, le prochain toucher commence une autre chaîne. */
    chaine: Chaine;
    finie: boolean;
  })
  | Extract<ResultatDetaille, { ok: false }>;

/** Pose un coin. Le premier ne change pas l'état ; chacun des suivants ajoute un trait depuis le précédent. Sert aussi d'aperçu. */
export function avancerChaine(etat: EtatJeu, chaine: Chaine, point: Vec): ResultatChaine {
  if (!estPoint(point)) return echec(POSITION_ILLISIBLE);
  const p = { x: point.x, y: point.y };
  const depuis = chaine.points[chaine.points.length - 1];
  if (!depuis) return { ok: true, etat, chaine: { ...chaine, points: [p] }, finie: false };
  const premier = chaine.points[0]!;
  const ferme = chaine.points.length > 2 && distance(p, premier) <= TOLERANCE;
  if (chaine.outil.genre === 'trace') {
    const r = tirerTrace(etat, chaine, chaine.outil, depuis, p, ferme);
    return r.ok ? { ...r, chaine: { ...chaine, points: [...chaine.points, p], traceId: r.traceId }, finie: ferme } : r;
  }
  if (chaine.outil.genre === 'sol') {
    const { sol, largeur } = chaine.outil;
    if (distance(depuis, p) < TRAIT_MIN) return echec('Ce tracé est trop court.', [depuis, p]);
    const r = peindreChemin(etat, depuis, p, largeur, sol);
    return r.ok ? { ...r, chaine: { ...chaine, points: [...chaine.points, p] }, finie: ferme } : r;
  }
  // Rejoindre un mur qui n'est pas de cette chaîne la termine : on vient d'agrandir, ou de poser une cloison.
  const miens = chaine.points.slice(1).map((q, i) => [chaine.points[i]!, q] as const);
  const rejoint = batisAutour(etat, { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, 1).flatMap(mursMonde)
    .some(([a, b]) => projeter(p, a, b).d <= TOLERANCE && !miens.some(([c, d]) => projeter(a, c, d).d <= TOLERANCE && projeter(b, c, d).d <= TOLERANCE));
  const r = poserMur(etat, depuis, p, chaine.outil.options);
  if (!r.ok) return r;
  return { ...r, chaine: { ...chaine, points: [...chaine.points, r.arrivee?.point ?? p] }, finie: ferme || rejoint || !!r.fermees };
}

/** Après « Annuler » : la chaîne sans son dernier coin. Null s'il n'en reste rien. */
export function reculerChaine(chaine: Chaine): Chaine | null {
  const points = chaine.points.slice(0, -1);
  if (!points.length) return null;
  const { traceId, ...reste } = chaine;
  return { ...reste, points, ...(points.length > 1 && traceId !== undefined && { traceId }) };
}

/** Longueur minimale d'un trait (m). */
const TRAIT_MIN = 0.4;
/** Ajoute un trait droit à une clôture ou une haie : à celle de la chaîne, ou à une pareille qui finit là. */
function tirerTrace(etat: EtatJeu, chaine: Chaine, outil: Extract<OutilChaine, { genre: 'trace' }>, depuis: Vec, p: Vec, ferme: boolean): (Extract<ResultatDetaille, { ok: true }> & { traceId: string }) | Extract<ResultatDetaille, { ok: false }> {
  const { type, modele = 0 } = outil;
  const fiche = ficheExterieur(type);
  if (fiche?.mode !== 'trace') return echec('Cet objet n’existe pas.');
  if (estRoute(type)) return echec(PLUS_DE_ROUTES);
  if (!Number.isInteger(modele) || modele < 0 || modele >= fiche.modeles.length) return echec('Ce modèle n’existe pas.');
  if (distance(depuis, p) < TRAIT_MIN) return echec('Ce tracé est trop court.', [depuis, p]);
  const bout = (t: TracePose): 'fin' | 'debut' | null =>
    t.ferme || t.type !== type || t.modele !== modele ? null : distance(t.trace[t.trace.length - 1]!, depuis) <= TOLERANCE ? 'fin' : distance(t.trace[0]!, depuis) <= TOLERANCE ? 'debut' : null;
  const mien = chaine.traceId === undefined ? etat.traces.find(bout) : etat.traces.find((t) => t.id === chaine.traceId);
  const n = numeros(etat);
  let t: TracePose;
  let depuisLa = 0;
  if (mien && (chaine.traceId !== undefined || bout(mien))) {
    const base = chaine.traceId === undefined && bout(mien) === 'debut' ? retourner(mien) : mien;
    depuisLa = longueurLigne(base);
    t = ferme ? { ...base, ferme: true } : { ...base, trace: [...base.trace, p] };
  } else {
    const id = n.id('trace');
    t = { id, type, modele, graine: n.graine(id), trace: [{ ...depuis }, p], ferme: false };
  }
  const faute = fauteTrace(etat, t);
  if (faute) return refuser(faute);
  const { trace: posee, poses } = ouvrirSurChemins(etat, t, n, depuisLa);
  const traces = etat.traces.some((x) => x.id === t.id) ? etat.traces.map((x) => (x.id === t.id ? posee : x)) : [...etat.traces, posee];
  return { ok: true, etat: { ...etat, traces, compteur: n.compteur }, cible: { genre: 'trace', traceId: t.id }, traceId: t.id, ...(poses && { avis: direPortails(poses)! }) };
}
