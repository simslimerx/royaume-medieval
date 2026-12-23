import { type DefExterieur, ficheExterieur } from '../donnees/exterieur';
import type { Cible, EtatJeu, ExterieurPose, TracePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { type EtatModele, numeros } from './etat';
import { boite, estPoint, normaliserAngle, plus } from './geometrie';
import { type OptionsGeste } from './pieces';
import { borner, calerExterieur, calerPied, fauteEmprise, fauteExterieur, fauteTrace, rayonTotal } from './regles';
import { type Faute, IMMOBILE, INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec, glisser, refuser, surPlace } from './resultat';
import { PAS_DE_TEXTE, type TraceEcrite, champTexte, texteRefuse } from './texte';
import { LONGUEUR_TRACE_MIN, lisserTrace, longueurTrace } from './trace';

/** Commandes sur les objets d'extérieur posés (arbres, buissons…) et tracés (clôtures, haies…). Tout est dans le monde. */

export const ECHELLES = { min: 0.6, max: 1.5 } as const;

function erreurType(type: string, mode: DefExterieur['mode'], modele?: number): string | null {
  const f = ficheExterieur(type);
  if (!f || f.mode !== mode) return 'Cet objet n’existe pas.';
  if (modele !== undefined && (!Number.isInteger(modele) || modele < 0 || modele >= f.modeles.length)) return 'Ce modèle n’existe pas.';
  return null;
}

// ───────────────────────────── Objets posés ─────────────────────────────

const cibleObjet = (exterieurId: string): Cible => ({ genre: 'exterieur', exterieurId });
const objetDe = (etat: EtatJeu, id: string): ExterieurPose | undefined => etat.exterieurs.find((e) => e.id === id);

/** L'objet à la place valable la plus proche de celle qu'il demande. */
function caler(etat: EtatJeu, e: ExterieurPose, rentrer = true): ExterieurPose | Faute {
  if (!estPoint(e) || !Number.isFinite(e.angle)) return { raison: POSITION_ILLISIBLE };
  const p = calerExterieur(etat, e, rentrer);
  return p ? { ...e, ...p } : (fauteExterieur(etat, e) ?? { raison: 'Il n’y a pas de place ici.' });
}

/** Pose un arbre, un buisson, un lampadaire… Trop près d'une maison ou du bord, il se range à côté. */
export function poserExterieur(etat: EtatJeu, demande: { type: string; point: Vec; angle?: number; modele?: number; echelle?: number; graine?: number; texte?: string }): ResultatDetaille {
  const erreur = erreurType(demande.type, 'pose', demande.modele);
  if (erreur) return echec(erreur);
  if (texteRefuse(demande.type, demande.texte)) return echec(PAS_DE_TEXTE);
  if (!estPoint(demande.point)) return echec(POSITION_ILLISIBLE);
  const n = numeros(etat);
  const id = n.id('objet');
  const e = caler(etat, {
    id, type: demande.type, modele: demande.modele ?? 0, graine: demande.graine ?? n.graine(id), x: demande.point.x, y: demande.point.y, angle: demande.angle ?? 0,
    ...(demande.echelle !== undefined && { echelle: borneEchelle(demande.echelle) }),
    ...champTexte(demande.type, demande.texte),
  });
  if ('raison' in e) return echec(e.raison, e.zone);
  const suivant: EtatModele = { ...etat, exterieurs: [...etat.exterieurs, e], compteur: n.compteur };
  return { ok: true, etat: suivant, cible: cibleObjet(id) };
}

const borneEchelle = (v: number): number => (Number.isFinite(v) ? Math.max(ECHELLES.min, Math.min(ECHELLES.max, v)) : 1);

const memePlace = (a: ExterieurPose, b: ExterieurPose): boolean =>
  Math.hypot(a.x - b.x, a.y - b.y) < IMMOBILE && Math.abs(a.angle - b.angle) < IMMOBILE && a.modele === b.modele && a.echelle === b.echelle;

/** `approcher` : ce qu'on peut faire de plus proche quand la demande est impossible, à partir de l'objet d'avant. */
function modifier(etat: EtatJeu, id: string, faire: (e: ExterieurPose) => ExterieurPose, approcher?: (avant: ExterieurPose, permis: (e: ExterieurPose) => boolean) => ExterieurPose, rentrer = true): ResultatDetaille {
  const avant = objetDe(etat, id);
  if (!avant) return echec(INTROUVABLE.exterieur);
  const voulu = faire(avant);
  if (!estPoint(voulu) || !Number.isFinite(voulu.angle)) return echec(POSITION_ILLISIBLE);
  if (memePlace(avant, voulu)) return surPlace(etat, cibleObjet(id));
  const finir = (e: ExterieurPose, faute?: Faute): ResultatDetaille =>
    memePlace(avant, e) ? surPlace(etat, cibleObjet(id), faute) : {
      ok: true,
      etat: { ...etat, exterieurs: etat.exterieurs.map((x) => (x.id === id ? e : x)) },
      cible: cibleObjet(id),
      ...(faute && { bloque: true, avis: faute.raison, zone: faute.zone }),
    };
  const e = caler(etat, voulu, rentrer);
  if (!('raison' in e)) return finir(e);
  // Déjà mal placé (ancienne partie, maison bâtie contre lui) : on le laisse bouger, pour pouvoir l'en sortir.
  if (fauteEmprise(etat, avant)) {
    const pied = calerPied(etat, voulu);
    if (pied) return finir({ ...voulu, ...pied });
  }
  const proche = approcher?.(avant, (x) => !fauteExterieur(etat, x));
  return finir(proche && !fauteExterieur(etat, proche) ? proche : avant, e);
}

/** Déplace un objet : `point` est la nouvelle position de son pied. */
export const deplacerExterieur = (etat: EtatJeu, id: string, point: Vec): ResultatDetaille =>
  modifier(etat, id, (e) => ({ ...e, x: point.x, y: point.y }), (avant, permis) => {
    const vers = (d: Vec): ExterieurPose => ({ ...avant, ...plus(avant, d) });
    const d = glisser({ x: point.x - avant.x, y: point.y - avant.y }, (v) => permis(vers(v)), avant.angle);
    return Math.hypot(d.x, d.y) < 1e-3 ? avant : vers(d);
  });
/**
 * Tourne un objet. Refusé si sa longueur ne tient pas à cet angle : il ne se déplace pas de lui-même, et un quart
 * de tour ne s'arrête pas en chemin. (Au doigt, garder le dernier angle accepté.)
 */
export function tournerExterieur(etat: EtatJeu, id: string, angle: number): ResultatDetaille {
  const avant = objetDe(etat, id);
  if (!avant) return echec(INTROUVABLE.exterieur);
  if (!Number.isFinite(angle)) return echec(POSITION_ILLISIBLE);
  const voulu = { ...avant, angle: normaliserAngle(angle) };
  const faute = memePlace(avant, voulu) || fauteEmprise(etat, avant) ? null : fauteEmprise(etat, voulu);
  return faute ? refuser(faute) : modifier(etat, id, () => voulu, undefined, false);
}

export function changerExterieur(etat: EtatJeu, id: string, choix: { modele?: number; echelle?: number }): ResultatDetaille {
  const e = objetDe(etat, id);
  const erreur = e && erreurType(e.type, 'pose', choix.modele);
  if (erreur) return echec(erreur);
  return modifier(etat, id, (x) => ({ ...x, ...(choix.modele !== undefined && { modele: choix.modele }), ...(choix.echelle !== undefined && { echelle: borneEchelle(choix.echelle) }) }));
}

/** Duplique un objet au décalage donné ; sans décalage, juste à côté. */
export function dupliquerExterieur(etat: EtatJeu, id: string, decalage?: Vec): ResultatDetaille {
  const e = objetDe(etat, id);
  if (!e) return echec(INTROUVABLE.exterieur);
  const pas = rayonTotal(e) * 1.2 + 0.3;
  const n = numeros(etat);
  const nouvel = n.id('objet');
  const poser = (d: Vec): ExterieurPose => ({ ...e, id: nouvel, graine: n.graine(nouvel), ...plus(e, d) });
  const essais = (decalage ? [decalage] : [[pas, 0], [0, pas], [-pas, 0], [0, -pas]].map(([x, y]) => ({ x: x!, y: y! }))).map(poser);
  const copie = essais.find((x) => !fauteExterieur(etat, x)) ?? caler(etat, essais[0]!);
  if ('raison' in copie) return echec(copie.raison, copie.zone);
  const suivant: EtatModele = { ...etat, exterieurs: [...etat.exterieurs, copie], compteur: n.compteur };
  return { ok: true, etat: suivant, cible: cibleObjet(nouvel) };
}

export function supprimerExterieur(etat: EtatJeu, id: string): ResultatDetaille {
  if (!objetDe(etat, id)) return echec(INTROUVABLE.exterieur);
  return { ok: true, etat: { ...etat, exterieurs: etat.exterieurs.filter((e) => e.id !== id) } };
}

// ───────────────────────────── Tracés ─────────────────────────────

const cibleTrace = (traceId: string): Cible => ({ genre: 'trace', traceId });
const traceDe = (etat: EtatJeu, id: string): TracePose | undefined => etat.traces.find((t) => t.id === id);

/** Crée une clôture, un muret ou une haie à partir des points bruts du doigt : ils sont lissés, simplifiés, et refermés si le geste revient au départ. */
export function creerTraceObjet(etat: EtatJeu, demande: { type: string; points: readonly Vec[]; modele?: number; ferme?: boolean; rayonFermeture?: number; graine?: number; texte?: string }): ResultatDetaille {
  const erreur = erreurType(demande.type, 'trace', demande.modele);
  if (erreur) return echec(erreur);
  if (texteRefuse(demande.type, demande.texte)) return echec(PAS_DE_TEXTE);
  const { trace, ferme } = lisserTrace(demande.points.filter(estPoint).map((p) => borner(etat.terrain, p)), demande);
  if (trace.length < 2 || longueurTrace(trace, ferme) < LONGUEUR_TRACE_MIN) return echec('Ce tracé est trop court.', trace);
  const n = numeros(etat);
  const id = n.id('trace');
  const t: TraceEcrite = { id, type: demande.type, modele: demande.modele ?? 0, graine: demande.graine ?? n.graine(id), trace, ferme, ...champTexte(demande.type, demande.texte) };
  const faute = fauteTrace(etat, t);
  if (faute) return refuser(faute);
  const suivant: EtatModele = { ...etat, traces: [...etat.traces, t], compteur: n.compteur };
  return { ok: true, etat: suivant, cible: cibleTrace(id) };
}

const remplacerTrace = (etat: EtatJeu, t: TracePose): ResultatDetaille => ({ ok: true, etat: { ...etat, traces: etat.traces.map((x) => (x.id === t.id ? t : x)) }, cible: cibleTrace(t.id) });

/** Déplace un tracé entier de `d`. */
export function deplacerTrace(etat: EtatJeu, id: string, d: Vec, options: OptionsGeste = {}): ResultatDetaille {
  const t = traceDe(etat, id);
  if (!t) return echec(INTROUVABLE.trace);
  if (!estPoint(d)) return echec(POSITION_ILLISIBLE);
  if (Math.hypot(d.x, d.y) < IMMOBILE) return surPlace(etat, cibleTrace(id));
  const avec = (v: Vec): TracePose => ({ ...t, trace: t.trace.map((p) => plus(p, v)) });
  const faute = fauteTrace(etat, avec(d));
  if (!faute) return remplacerTrace(etat, avec(d));
  if (options.bloquer === false) return refuser(faute);
  const v = glisser(d, (x) => !fauteTrace(etat, avec(x)));
  if (Math.hypot(v.x, v.y) < 1e-3 || fauteTrace(etat, avec(v))) return surPlace(etat, cibleTrace(id), faute);
  const r = remplacerTrace(etat, avec(v));
  return r.ok ? { ...r, bloque: true, avis: faute.raison, zone: faute.zone } : r;
}

export function changerTrace(etat: EtatJeu, id: string, choix: { modele?: number; ferme?: boolean }): ResultatDetaille {
  const t = traceDe(etat, id);
  if (!t) return echec(INTROUVABLE.trace);
  const erreur = erreurType(t.type, 'trace', choix.modele);
  if (erreur) return echec(erreur);
  if (choix.ferme && t.trace.length < 3) return echec('Ce tracé est trop court pour faire une boucle.', t.trace);
  const nouveau = { ...t, modele: choix.modele ?? t.modele, ferme: choix.ferme ?? t.ferme };
  const faute = nouveau.ferme && !t.ferme ? fauteTrace(etat, nouveau) : null;
  return faute ? refuser(faute) : remplacerTrace(etat, nouveau);
}

/** Duplique un tracé au décalage donné ; sans décalage, juste à côté. */
export function dupliquerTrace(etat: EtatJeu, id: string, decalage?: Vec): ResultatDetaille {
  const t = traceDe(etat, id);
  if (!t) return echec(INTROUVABLE.trace);
  const b = boite(t.trace);
  // Le plus court des deux côtés d'abord : deux clôtures parallèles, à un mètre.
  const [l, h] = [b.x1 - b.x0 + 1, b.y1 - b.y0 + 1];
  const essais = decalage ? [decalage] : [[l, 0], [0, h], [-l, 0], [0, -h]].sort((p, q) => Math.abs(p[0]! + p[1]!) - Math.abs(q[0]! + q[1]!)).map(([x, y]) => ({ x: x!, y: y! }));
  const n = numeros(etat);
  const nouvel = n.id('trace');
  let faute = null;
  for (const d of essais) {
    const copie: TracePose = { ...t, id: nouvel, graine: n.graine(nouvel), trace: t.trace.map((p) => plus(p, d)) };
    const f = fauteTrace(etat, copie);
    faute ??= f;
    if (f) continue;
    const suivant: EtatModele = { ...etat, traces: [...etat.traces, copie], compteur: n.compteur };
    return { ok: true, etat: suivant, cible: cibleTrace(nouvel) };
  }
  return refuser(faute!);
}

export function supprimerTrace(etat: EtatJeu, id: string): ResultatDetaille {
  if (!traceDe(etat, id)) return echec(INTROUVABLE.trace);
  return { ok: true, etat: { ...etat, traces: etat.traces.filter((t) => t.id !== id) } };
}

