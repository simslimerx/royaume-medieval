import { type DefExterieur, ficheExterieur } from '../donnees/exterieur';
import type { Cible, EtatJeu, ExterieurPose, TracePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { type EtatModele, numeros, oublierBattants } from './etat';
import { aimanterExterieur } from './aimants';
import { boite, distance, estPoint, normaliserAngle, plus, tourner } from './geometrie';
import { ramenerChezSoi } from './monde';
import { PLUS_DE_ROUTES, estRoute } from './ponts';
import { avecPortails, copierPortails, direPortails, longueurLigne } from './portails';
import { ouvrirSurChemins } from './portails-chemin';
import { NE_TOURNE_PAS, PORTEE_MURALE } from './muraux';
import { geneObjetMural } from './raccrocher';
import { borner, calerExterieur, calerPied, dansTerrain, empriseObjet, estGrand, estMural, fauteEmprise, fauteExterieur, fauteTrace, placeFranche, rayonTotal, tailleObjet } from './regles';
import { type Faute, type OptionsGeste, IMMOBILE, INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec, glisser, refuser, surPlace } from './resultat';
import { RAISONS_TERRAIN, sousSolDessous } from './sous-sol-terrain';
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

const SANS_MUR = 'Cet objet s’accroche à un mur : approche-le de la façade d’une maison.';

/** Un objet mural collé à la façade à sa portée ; null s'il n'y en a pas. */
function accrocher(etat: EtatJeu, e: ExterieurPose): ExterieurPose | null {
  const a = aimanterExterieur(etat, e, e, e.angle, { aimant: true, distance: PORTEE_MURALE });
  return a.aimants.length && dansTerrain(etat.terrain, a.point) ? { ...e, ...a.point, angle: a.angle } : null;
}

/** L'objet à la place valable la plus proche de celle qu'il demande. */
const PUITS: ReadonlySet<string> = new Set(['puits', 'puits_fortune']);
function caler(etat: EtatJeu, e: ExterieurPose, rentrer = true): ExterieurPose | Faute {
  if (!estPoint(e) || !Number.isFinite(e.angle)) return { raison: POSITION_ILLISIBLE };
  if (estMural(e.type)) {
    const a = accrocher(etat, e);
    return a ? (geneObjetMural(etat, a) ?? a) : { raison: SANS_MUR, zone: [{ x: e.x, y: e.y }] };
  }
  if (PUITS.has(e.type) && sousSolDessous(etat, Math.floor(e.x), Math.floor(e.y))) return { raison: RAISONS_TERRAIN.puits, zone: [{ x: e.x, y: e.y }] };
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
  // Changer de modèle ne redemande pas de mur à une enseigne dont la maison est partie.
  const immobile = estMural(avant.type) && memePlace({ ...voulu, modele: avant.modele, echelle: avant.echelle }, avant);
  const e = immobile ? voulu : caler(etat, voulu, rentrer);
  if (!('raison' in e)) return finir(e);
  // Déjà mal placé (ancienne partie, maison bâtie contre lui) : on le laisse bouger, pour pouvoir l'en sortir.
  if (fauteEmprise(etat, avant)) {
    const pied = calerPied(etat, voulu);
    if (pied) return finir({ ...voulu, ...pied });
  }
  const proche = estMural(avant.type) ? undefined : approcher?.(avant, (x) => !fauteExterieur(etat, x));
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
  if (estMural(avant.type) && !memePlace(avant, voulu)) return surPlace(etat, cibleObjet(id), { raison: NE_TOURNE_PAS });
  const faute = memePlace(avant, voulu) || fauteEmprise(etat, avant) ? null : fauteEmprise(etat, voulu);
  return faute ? refuser(faute) : modifier(etat, id, () => voulu, undefined, false);
}

export function changerExterieur(etat: EtatJeu, id: string, choix: { modele?: number; echelle?: number }): ResultatDetaille {
  const e = objetDe(etat, id);
  const erreur = e && erreurType(e.type, 'pose', choix.modele);
  if (erreur) return echec(erreur);
  return modifier(etat, id, (x) => ({ ...x, ...(choix.modele !== undefined && { modele: choix.modele }), ...(choix.echelle !== undefined && { echelle: borneEchelle(choix.echelle) }) }));
}

/** Cherche une place pour une copie : bord à bord avec l'original, puis en anneaux de plus en plus larges, jusqu'au bout du terrain. */
function placeCopie(etat: EtatJeu, e: ExterieurPose, poser: (d: Vec) => ExterieurPose): ExterieurPose | Faute {
  const aucune: Faute = { raison: 'Pas de place libre pour la copie.', zone: empriseObjet(e) ?? undefined };
  const { largeur, hauteur } = etat.terrain;
  // Au-delà de 60 m, la copie serait perdue de vue.
  const portee = Math.min(60, Math.hypot(largeur, hauteur));
  const mural = estMural(e.type);
  const t = estGrand(e) ? tailleObjet(e) : null;
  const pas = mural ? 2 * rayonTotal(e) + 0.1 : rayonTotal(e) * 1.2 + 0.3;
  const angle = t || mural ? e.angle : 0;
  const [l, h] = t ? [t.l + 0.3, t.h + 0.3] : [pas, pas];
  const essais = [[l, 0], [0, h], [-l, 0], [0, -h]].map(([x, y]) => tourner({ x: x!, y: y! }, angle));
  for (let r = Math.min(l, h); r <= portee; r += 0.5) {
    const n = Math.max(12, Math.ceil((2 * Math.PI * r) / 1));
    for (let k = 0; k < n; k++) essais.push({ x: r * Math.cos(angle + (2 * Math.PI * k) / n), y: r * Math.sin(angle + (2 * Math.PI * k) / n) });
  }
  // Le jeu permis entre deux grands objets ne sert que s'il n'y a pas mieux.
  for (const franche of [true, false]) {
    for (const d of essais) {
      const x = poser(d);
      if (x.x < 0 || x.y < 0 || x.x > largeur || x.y > hauteur) continue;
      if (mural) {
        const m = accrocher(etat, x);
        if (m && !geneObjetMural(etat, m) && etat.exterieurs.every((y) => !estMural(y.type) || distance(y, m) > pas - 0.15)) return m;
      } else if (franche ? placeFranche(etat, x) : !fauteExterieur(etat, x)) return x;
    }
  }
  return aucune;
}

/** Duplique un objet au décalage donné ; sans décalage, à la place libre la plus proche. */
export function dupliquerExterieur(etat: EtatJeu, id: string, decalage?: Vec): ResultatDetaille {
  const e = objetDe(etat, id);
  if (!e) return echec(INTROUVABLE.exterieur);
  const n = numeros(etat);
  const nouvel = n.id('objet');
  const poser = (d: Vec): ExterieurPose => ({ ...e, id: nouvel, graine: n.graine(nouvel), ...plus(e, d) });
  const copie = decalage ? caler(etat, poser(decalage)) : placeCopie(etat, e, poser);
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
  if (estRoute(demande.type)) return echec(PLUS_DE_ROUTES);
  if (texteRefuse(demande.type, demande.texte)) return echec(PAS_DE_TEXTE);
  // Le doigt qui déborde un peu de son terrain est ramené dessus.
  const poser = (p: Vec): Vec => ramenerChezSoi(etat, borner(etat.terrain, p));
  const { trace, ferme } = lisserTrace(demande.points.filter(estPoint).map(poser), demande);
  if (trace.length < 2 || longueurTrace(trace, ferme) < LONGUEUR_TRACE_MIN) return echec('Ce tracé est trop court.', trace);
  const n = numeros(etat);
  const id = n.id('trace');
  const t: TraceEcrite = { id, type: demande.type, modele: demande.modele ?? 0, graine: demande.graine ?? n.graine(id), trace, ferme, ...champTexte(demande.type, demande.texte) };
  const faute = fauteTrace(etat, t);
  if (faute) return refuser(faute);
  const { trace: posee, poses } = ouvrirSurChemins(etat, t, n);
  const suivant: EtatModele = { ...etat, traces: [...etat.traces, posee], compteur: n.compteur };
  return { ok: true, etat: suivant, cible: cibleTrace(id), ...(poses && { avis: direPortails(poses)! }) };
}

/** `depuis` : ce qui vient de fermer un chemin commence à ces mètres. */
function remplacerTrace(etat: EtatJeu, t: TracePose, depuis = 0): ResultatDetaille {
  const n = numeros(etat);
  const { trace, poses } = ouvrirSurChemins(etat, avecPortails(t), n, depuis);
  const suivant: EtatModele = { ...etat, traces: etat.traces.map((x) => (x.id === t.id ? trace : x)), ...(poses && { compteur: n.compteur }) };
  return { ok: true, etat: oublierBattants(suivant), cible: cibleTrace(t.id), ...(poses && { avis: direPortails(poses)! }) };
}

/** Elle a son âge et ses racines (décision du créateur) : replantée, elle recommence. */
const VIGNE_FIXE = 'Une vigne ne se déplace pas : arrache-la et replante-la.';
/** Déplace un tracé entier de `d`. */
export function deplacerTrace(etat: EtatJeu, id: string, d: Vec, options: OptionsGeste = {}): ResultatDetaille {
  const t = traceDe(etat, id);
  if (!t) return echec(INTROUVABLE.trace);
  if (t.type === 'rang_vigne') return echec(VIGNE_FIXE);
  if (!estPoint(d)) return echec(POSITION_ILLISIBLE);
  if (Math.hypot(d.x, d.y) < IMMOBILE) return surPlace(etat, cibleTrace(id));
  const avec = (v: Vec): TracePose => ({ ...t, trace: t.trace.map((p) => plus(p, v)) });
  const faute = fauteTrace(etat, avec(d));
  if (!faute) return remplacerTrace(etat, avec(d));
  if (options.bloquer === false) return refuser(faute);
  const v = glisser(d, (x) => !fauteTrace(etat, avec(x)));
  if (Math.hypot(v.x, v.y) < 1e-3 || fauteTrace(etat, avec(v))) return surPlace(etat, cibleTrace(id), faute);
  const r = remplacerTrace(etat, avec(v));
  return r.ok ? { ...r, bloque: true, avis: faute.raison, ...(r.avis && { autresAvis: [r.avis] }), zone: faute.zone } : r;
}

export function changerTrace(etat: EtatJeu, id: string, choix: { modele?: number; ferme?: boolean }): ResultatDetaille {
  const t = traceDe(etat, id);
  if (!t) return echec(INTROUVABLE.trace);
  const erreur = erreurType(t.type, 'trace', choix.modele);
  if (erreur) return echec(erreur);
  if (choix.ferme && t.trace.length < 3) return echec('Ce tracé est trop court pour faire une boucle.', t.trace);
  const nouveau = { ...t, modele: choix.modele ?? t.modele, ferme: choix.ferme ?? t.ferme };
  const faute = nouveau.ferme && !t.ferme ? fauteTrace(etat, nouveau) : null;
  return faute ? refuser(faute) : remplacerTrace(etat, nouveau, nouveau.ferme && !t.ferme ? longueurLigne(t) : Infinity);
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
    const { trace, poses } = ouvrirSurChemins(etat, copierPortails(copie, n), n);
    const traces = [...etat.traces, trace];
    const suivant: EtatModele = { ...etat, traces, compteur: n.compteur };
    return { ok: true, etat: suivant, cible: cibleTrace(nouvel), ...(poses && { avis: direPortails(poses)! }) };
  }
  return refuser(faute!);
}

export function supprimerTrace(etat: EtatJeu, id: string): ResultatDetaille {
  if (!traceDe(etat, id)) return echec(INTROUVABLE.trace);
  return { ok: true, etat: oublierBattants({ ...etat, traces: etat.traces.filter((t) => t.id !== id) }) };
}

