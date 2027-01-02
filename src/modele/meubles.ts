import { D_ATELIER, MEUBLES } from '../donnees/meubles';
import type { Cible, EtatJeu, MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { type EtatModele, numeros, pieceSous, poseMonde, rattacherA, tailleMeuble } from './etat';
import { aimanterMeuble } from './aimants';
import { NE_TOURNE_PAS, PORTEE_MURALE, estMeubleMural } from './muraux';
import { estPoint, normaliserAngle, rectangle } from './geometrie';
import { chezSoi } from './monde';
import { geneMeubleMural, veutSaPlace } from './raccrocher';
import { placerMeuble } from './place-meuble';
import { estPoulie, genePoulie } from './poulies';
import { fauteNature, geneMeubleSeul } from './regles';
import { IMMOBILE, INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec, surPlace } from './resultat';

/**
 * Commandes sur les meubles. Positions et angles sont TOUJOURS donnés dans le monde ;
 * le modèle les convertit dans le repère de la maison où le meuble est lâché.
 */

export const TAILLE_TAPIS = { min: 0.4, max: 8 } as const;

const cible = (meubleId: string): Cible => ({ genre: 'meuble', meubleId });
const zoneDe = (p: Vec, angle: number, t: { l: number; h: number }): Vec[] => rectangle(p.x, p.y, t.l, t.h, angle);

/** Un meuble précieux se fait à son atelier (`meubleDAtelier`) : on n'en commence pas à sa place. Dans l'Atelier libre, sans règles, tout se pose. */
export const refusDAtelier = (etat: EtatJeu, type: string): string | null =>
  etat.simulation?.fours && D_ATELIER.has(type) ? 'Cela se fait à un atelier : une fois fini, place-le depuis « En réserve ».' : null;
/** Pose le meuble (monde) à la place valable la plus proche, et le rattache à la maison sous lui. */
function installer(etat: EtatJeu, m: MeublePose, point: Vec, angle: number): MeublePose | { raison: string; zone?: Vec[] } {
  if (!estPoint(point) || !Number.isFinite(angle)) return { raison: POSITION_ILLISIBLE };
  const t = tailleMeuble(m);
  if (estMeubleMural(m)) {
    const a = aimanterMeuble(etat, m, point, angle, { aimant: true, distance: PORTEE_MURALE, contreMur: true });
    if (!a.aimants.length) return { raison: 'Ce meuble s’accroche à un mur : approche-le d’un mur.', zone: zoneDe(point, angle, t) };
    ({ point, angle } = a);
  }
  const dedans = estPoulie(m) ? genePoulie(etat, m, { ...point, angle }) : null;
  if (dedans) return { raison: dedans, zone: zoneDe(point, angle, t) };
  const gene = veutSaPlace(m) ? geneMeubleMural(etat, m, { ...point, angle }) : null;
  if (gene) return gene;
  const c = placerMeuble(etat, point, angle, t.l, t.h);
  if (!c && !chezSoi(etat, zoneDe(point, angle, t))) return { raison: 'Ce meuble sort de ton terrain.', zone: zoneDe(point, angle, t) };
  if (!c && !pieceSous(etat, point)) {
    const nature = fauteNature(etat, zoneDe(point, angle, t));
    if (nature) return nature;
  }
  if (!c) return { raison: 'Ce meuble ne tient pas ici : il traverserait un mur.', zone: zoneDe(point, angle, t) };
  // Le centre peut toucher l'axe d'un mur au millionième près : on demande la pièce sous le point visé d'abord.
  const lieu = pieceSous(etat, point) ?? pieceSous(etat, c);
  const serre = geneMeubleSeul(etat, m, { ...c, angle });
  if (serre) return serre;
  return rattacherA(m, lieu?.maison ?? null, { ...c, angle: normaliserAngle(angle) });
}

function erreurApparence(type: string, o: ApparenceMeuble): string | null {
  const f = Object.hasOwn(MEUBLES, type) ? MEUBLES[type] : undefined;
  if (!f) return 'Ce meuble n’existe pas.';
  if (o.modele !== undefined && (!Number.isInteger(o.modele) || o.modele < 0 || o.modele >= f.modeles.length)) return 'Ce modèle n’existe pas.';
  if (type !== 'tapis' && (o.l !== undefined || o.h !== undefined || o.teinte !== undefined)) return 'Seul le tapis simple change de taille et de couleur.';
  if ([o.l, o.h].some((v) => v !== undefined && !Number.isFinite(v))) return POSITION_ILLISIBLE;
  return null;
}

export interface ApparenceMeuble {
  modele?: number;
  /** Tapis seulement. */
  l?: number;
  h?: number;
  teinte?: string;
  /** `MeublePose.richesse`. */
  richesse?: number;
}

const propre = (o: ApparenceMeuble): ApparenceMeuble => {
  const taille = (v: number): number => Math.max(TAILLE_TAPIS.min, Math.min(TAILLE_TAPIS.max, v));
  return {
    ...(o.modele !== undefined && { modele: o.modele }),
    ...(o.l !== undefined && { l: taille(o.l) }),
    ...(o.h !== undefined && { h: taille(o.h) }),
    ...(o.teinte !== undefined && { teinte: o.teinte }),
    ...((o.richesse === 1 || o.richesse === 2 || o.richesse === 3) && { richesse: o.richesse }),
  };
};

/** Pose un nouveau meuble, centré sur `point`. */
/** `range` : il est déjà fait, on le ressort de la réserve. */
export function poserMeuble(etat: EtatJeu, demande: { type: string; point: Vec; angle?: number; graine?: number; range?: true } & ApparenceMeuble): ResultatDetaille {
  const { type, point, angle = 0 } = demande;
  const erreur = erreurApparence(type, demande) ?? (demande.range ? null : refusDAtelier(etat, type));
  if (erreur) return echec(erreur);
  const n = numeros(etat);
  const id = n.id('meuble');
  const base: MeublePose = { id, type, modele: 0, graine: demande.graine ?? n.graine(id), maisonId: null, x: 0, y: 0, angle: 0, ...propre(demande) };
  const m = installer(etat, base, point, angle);
  if ('raison' in m) return echec(m.raison, m.zone);
  const suivant: EtatModele = { ...etat, meubles: [...etat.meubles, m], compteur: n.compteur };
  return { ok: true, etat: suivant, cible: cible(id) };
}

const remplacer = (etat: EtatJeu, m: MeublePose): EtatJeu => ({ ...etat, meubles: etat.meubles.map((x) => (x.id === m.id ? m : x)) });
const trouver = (etat: EtatJeu, id: string): MeublePose | undefined => etat.meubles.find((m) => m.id === id);

const memePose = (a: MeublePose, b: MeublePose): boolean =>
  a.maisonId === b.maisonId && Math.hypot(a.x - b.x, a.y - b.y) < IMMOBILE && Math.abs(normaliserAngle(a.angle - b.angle)) < IMMOBILE;

const MAISON_VENDUE = 'Cette maison est vendue, avec ses meubles : tu ne peux pas la changer.';
/** Cette maison du joueur a-t-elle été vendue à une famille, même partie depuis ? */
const estVendue = (etat: EtatJeu, maisonId: string | null): boolean => {
  const f = etat.simulation?.familles;
  return maisonId !== null && !!f && [...f.familles, ...(f.laissees ?? [])].some((x) => x.terre?.maisonId === maisonId && !!x.terre.vendue);
};
/** Repose `m` (peut-être modifié) à un endroit. `avant` : le meuble tel qu'il est dans l'état. */
function reinstaller(etat: EtatJeu, avant: MeublePose, m: MeublePose, point: Vec, angle: number): ResultatDetaille {
  if (!estPoint(point) || !Number.isFinite(angle)) return echec(POSITION_ILLISIBLE);
  const r = installer(etat, m, point, angle);
  // Aucune place ici : le meuble reste où il était, le geste continue.
  if ('raison' in r) return m === avant ? surPlace(etat, cible(m.id), r) : echec(r.raison, r.zone);
  return m === avant && memePose(avant, r) ? surPlace(etat, cible(m.id)) : { ok: true, etat: remplacer(etat, r), cible: cible(m.id) };
}

/** Déplace un meuble : `point` est la nouvelle position de son centre (monde), `angle` son nouvel angle (monde, facultatif). */
export function deplacerMeuble(etat: EtatJeu, meubleId: string, point: Vec, angle?: number): ResultatDetaille {
  const m = trouver(etat, meubleId);
  if (!m) return echec(INTROUVABLE.meuble);
  const r = reinstaller(etat, m, m, point, angle ?? poseMonde(etat, m).angle);
  // Dans une maison vendue, il fait partie de la maison : il n'en sort pas, et rien n'y entre.
  const ou = r.ok ? trouver(r.etat, meubleId)!.maisonId : m.maisonId;
  return ou !== m.maisonId && [ou, m.maisonId].some((id) => estVendue(etat, id)) ? surPlace(etat, cible(meubleId), { raison: MAISON_VENDUE }) : r;
}

/** Donne à un meuble un angle (monde). Contre un mur, il s'écarte juste ce qu'il faut. */
export function tournerMeuble(etat: EtatJeu, meubleId: string, angle: number): ResultatDetaille {
  const m = trouver(etat, meubleId);
  if (!m) return echec(INTROUVABLE.meuble);
  const pose = poseMonde(etat, m);
  if (estMeubleMural(m) && Math.abs(normaliserAngle(angle - pose.angle)) > IMMOBILE) return surPlace(etat, cible(m.id), { raison: NE_TOURNE_PAS });
  return reinstaller(etat, m, m, pose, angle);
}

/** Change le modèle visuel ; pour un tapis, aussi la taille et la couleur. */
export function changerMeuble(etat: EtatJeu, meubleId: string, choix: ApparenceMeuble): ResultatDetaille {
  const m = trouver(etat, meubleId);
  if (!m) return echec(INTROUVABLE.meuble);
  const erreur = erreurApparence(m.type, choix);
  if (erreur) return echec(erreur);
  const nouveau = { ...m, ...propre(choix) };
  const accroche = estMeubleMural(nouveau) && !estMeubleMural(m);
  if (choix.l === undefined && choix.h === undefined && !accroche) return { ok: true, etat: remplacer(etat, nouveau), cible: cible(m.id) };
  const pose = poseMonde(etat, m);
  return reinstaller(etat, m, nouveau, pose, pose.angle);
}

/** Duplique un meuble au décalage donné (monde) ; sans décalage, juste à côté. */
export function dupliquerMeuble(etat: EtatJeu, meubleId: string, decalage?: Vec): ResultatDetaille {
  const m = trouver(etat, meubleId);
  if (!m) return echec(INTROUVABLE.meuble);
  const refus = refusDAtelier(etat, m.type);
  if (refus) return echec(refus);
  const pose = poseMonde(etat, m);
  const t = tailleMeuble(m);
  const [c, s] = [Math.cos(pose.angle), Math.sin(pose.angle)];
  const [l, h] = [t.l + 0.1, t.h + 0.1];
  const essais = decalage ? [decalage] : [[l, 0], [-l, 0], [0, h], [0, -h]].map(([x, y]) => ({ x: x! * c - y! * s, y: x! * s + y! * c }));
  const n = numeros(etat);
  const id = n.id('meuble');
  let dernier: ResultatDetaille = echec('Il n’y a pas de place à côté pour la copie.');
  for (const strict of decalage ? [false] : [true, false]) {
    for (const d of essais) {
      const point = { x: pose.x + d.x, y: pose.y + d.y };
      const r = installer(etat, { ...m, id, graine: n.graine(id) }, point, pose.angle);
      if ('raison' in r) {
        dernier = echec(r.raison, r.zone);
        continue;
      }
      // Au premier tour, on veut une vraie place à côté, pas une copie repoussée sur l'original.
      const p = poseMonde(etat, r);
      if (strict && Math.hypot(p.x - point.x, p.y - point.y) > 0.05) continue;
      // Raccroché au même endroit du mur que l'original : ce n'est pas une place.
      if (estMeubleMural(m) && Math.hypot(p.x - pose.x, p.y - pose.y) < t.l * 0.9) continue;
      const suivant: EtatModele = { ...etat, meubles: [...etat.meubles, r], compteur: n.compteur };
      return { ok: true, etat: suivant, cible: cible(id) };
    }
  }
  return dernier;
}

export function supprimerMeuble(etat: EtatJeu, meubleId: string): ResultatDetaille {
  const m = trouver(etat, meubleId);
  if (!m) return echec(INTROUVABLE.meuble);
  if (estVendue(etat, m.maisonId)) return echec(MAISON_VENDUE);
  return { ok: true, etat: { ...etat, meubles: etat.meubles.filter((m) => m.id !== meubleId) } };
}
