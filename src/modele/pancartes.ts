import { MURS } from '../donnees/materiaux';
import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { batiDe, boiteMaison, numeros } from './etat';
import { distance, fois, moins, normaliserAngle, plus, projeter, scalaire, tourner, versMonde } from './geometrie';
import { estHalle, facade } from './halles';
import { batisAutour, boitePoint, elargir, objetsAutour } from './index-spatial';
import { type PlanMaison, segmentsMur } from './plan';
import { calerExterieur, calerPied, estMural, fauteExterieur, rayonPied, tailleObjet } from './regles';
import * as retouches from './retouches';
import { type Mouvement, type ResultatDetaille, surPlace } from './resultat';
import { longueurTexte } from './texte';

/**
 * Les pancartes suivent leur maison. Rien n'est enregistré : une pancarte, une enseigne ou une lanterne murale est à la maison dont le mur
 * extérieur est à moins de `PORTEE_PANCARTE`. On l'éloigne, elle est détachée ; on la rapproche, elle est attachée. Sa
 * maison supprimée, elle reste là, détachée : une enseigne pourra se raccrocher ailleurs.
 */

/** Du bord de l'objet à la face du mur (m). */
export const PORTEE_PANCARTE = 0.6;
const PAS_LA_PLACE = 'La pancarte de cette maison n’a pas la place de la suivre.';

const seSuit = (e: ExterieurPose): boolean => estMural(e.type) || longueurTexte(e.type) > 0;
interface Face {
  murId: string;
  a: Vec;
  b: Vec;
  /** Vers le dehors ; pour un mur libre, l'un des deux côtés. */
  n: Vec;
  demi: number;
}
/** Un bâtiment tout entier sur des poteaux, du moins sans une seule pièce fermée. */
export const toutEnHalle = (m: PlanMaison): boolean => m.pieces.length > 0 && m.pieces.every((p) => estHalle(m, p.id));
/** Murs qui donnent dehors ; ceux d'une enceinte ou d'une maison rouverte, tous. `texte` : pour une pancarte, les côtés d'une halle sur poteaux comptent aussi ; une enseigne ou une lanterne, elles, ont besoin d'un vrai mur. */
function faces(m: PlanMaison, texte: boolean): Face[] {
  const o = versMonde(m, { x: 0, y: 0 });
  const poteaux = texte && toutEnHalle(m);
  return segmentsMur(m).flatMap((s): Face[] => {
    const f = s.genre === 'poteaux' ? (poteaux && s.type === 'exterieur' ? s : null) : (facade(m, s) ?? (m.pieces.length ? null : s));
    return f ? [{ murId: f.murId ?? '', a: versMonde(m, f.a), b: versMonde(m, f.b), n: moins(versMonde(m, f.normale), o), demi: (MURS[f.mur] ?? MURS['bois']!).epaisseur / 2 }] : [];
  });
}
/** Une pancarte, une ardoise, une plaque… : ce sont elles qui portent le nom d'un lieu. Une enseigne accrochée au mur, non. */
export const porteUnNom = (type: string): boolean => longueurTexte(type) > 0 && !estMural(type);
/** Du milieu d'une pancarte à son bord (m). */
export const bordPancarte = (e: ExterieurPose): number => { const t = tailleObjet(e); return estMural(e.type) ? 0 : t ? Math.min(t.l, t.h) / 2 : rayonPied(e); };

/** La maison (ou l'enceinte) et le mur qui portent cet objet, ou null. */
function attache(etat: EtatJeu, e: ExterieurPose): { maison: PlanMaison; face: Face } | null {
  if (!seSuit(e)) return null;
  let mieux: { maison: PlanMaison; face: Face; d: number } | null = null;
  for (const maison of batisAutour(etat, boitePoint(e), PORTEE_PANCARTE + 2)) {
    for (const face of faces(maison, porteUnNom(e.type))) {
      const d = projeter(e, face.a, face.b).d - face.demi - bordPancarte(e);
      if (d <= PORTEE_PANCARTE + 1e-6 && (!mieux || d < mieux.d - 1e-9)) mieux = { maison, face, d };
    }
  }
  return mieux;
}
/** Du bord de cette pancarte au mur, ou au côté, le plus proche de ce bâtiment (m). */
export const ecartAuBati = (m: PlanMaison, e: ExterieurPose): number => faces(m, porteUnNom(e.type)).reduce((d, f) => Math.min(d, projeter(e, f.a, f.b).d - f.demi - bordPancarte(e)), Infinity);
/** Les côtés du dehors, pour y chercher une place : le milieu, la direction du dehors, la longueur. */
export const cotesDuBati = (m: PlanMaison): readonly { a: Vec; b: Vec; n: Vec; demi: number }[] => faces(m, true);
/** Identifiant de la maison que cette pancarte suit, ou null. */
export function maisonDePancarte(etat: EtatJeu, exterieurId: string): string | null {
  const e = etat.exterieurs.find((x) => x.id === exterieurId);
  return e ? (attache(etat, e)?.maison.id ?? null) : null;
}
/** Pancartes, enseignes et lanternes murales qui suivent cette maison. */
export function pancartesDe(etat: EtatJeu, maisonId: string): ExterieurPose[] {
  const m = batiDe(etat, maisonId);
  return m ? objetsAutour(etat, elargir(boiteMaison(m), PORTEE_PANCARTE + 2)).filter((e) => seSuit(e) && attache(etat, e)?.maison.id === maisonId) : [];
}

/** L'objet à cette place, ou à la plus proche qui convienne ; null s'il n'y en a pas à 4 m. */
function replanter(etat: EtatJeu, e: ExterieurPose): ExterieurPose | null {
  if (estMural(e.type)) return { ...e, ...calerPied(etat, e) };
  // Un petit objet a le droit d'en toucher un autre, mais une pancarte dans un arbre ne se lit pas.
  const libre = (x: ExterieurPose): boolean => !objetsAutour(etat, elargir(boitePoint(x), 1)).some((y) => y.id !== x.id && distance(x, y) < Math.max(0.4, rayonPied(x) + rayonPied(y)));
  const p = calerExterieur(etat, e);
  const la = p && { ...e, ...p };
  if (la && libre(la)) return la;
  for (let r = 0.25; r <= 4; r += 0.25) for (let k = 0; k < 16; k++) {
    const x = { ...e, ...plus(e, { x: r * Math.cos((k * Math.PI) / 8), y: r * Math.sin((k * Math.PI) / 8) }) };
    if (!fauteExterieur(etat, x) && libre(x)) return x;
  }
  return la;
}
const appliquer = (e: ExterieurPose, { pivot, angle, d }: Mouvement): ExterieurPose => ({ ...e, ...plus(plus(pivot, tourner(moins(e, pivot), angle)), d), angle: normaliserAngle(e.angle + angle) });
type Avec = ResultatDetaille & { mouvement?: Mouvement };
const sansMouvement = <T extends ResultatDetaille>(r: T): T => {
  const { mouvement: _mouvement, ...reste } = r as Avec;
  return reste as T;
};

/** Fait le geste sans les pancartes de la maison, qui gêneraient, puis les remet où `ou` les veut. */
function emmener<T extends ResultatDetaille>(etat: EtatJeu, maisonId: string, geste: (e: EtatJeu) => T, ou: (e: ExterieurPose, r: Extract<T, { ok: true }>) => ExterieurPose): T {
  const siennes = pancartesDe(etat, maisonId);
  if (!siennes.length) return sansMouvement(geste(etat));
  const ids = new Set(siennes.map((e) => e.id));
  const sans: EtatJeu = { ...etat, exterieurs: etat.exterieurs.filter((e) => !ids.has(e.id)) };
  const r = geste(sans);
  if (!r.ok) return r;
  if (r.etat === sans) return { ...sansMouvement(r), etat };
  let suite = r.etat;
  const remises = new Map<string, ExterieurPose>();
  for (const e of siennes) {
    const voulue = ou(e, r as Extract<T, { ok: true }>);
    const bouge = distance(voulue, e) > 1e-6 || Math.abs(normaliserAngle(voulue.angle - e.angle)) > 1e-6;
    // Même sans la suivre : un autre mur a pu venir à cet endroit.
    const x = bouge || (fauteExterieur(suite, e) && !fauteExterieur(etat, e)) ? replanter(suite, voulue) : e;
    if (!x) return { ...(surPlace(etat, r.cible, { raison: PAS_LA_PLACE, zone: [{ x: voulue.x, y: voulue.y }] }) as T) };
    remises.set(e.id, x);
    suite = { ...suite, exterieurs: [...suite.exterieurs, x] };
  }
  const autres = new Map(r.etat.exterieurs.map((e) => [e.id, e]));
  return { ...sansMouvement(r), etat: { ...suite, exterieurs: etat.exterieurs.map((e) => remises.get(e.id) ?? autres.get(e.id)!) } };
}
const suivre = (e: ExterieurPose, r: ResultatDetaille): ExterieurPose => { const { mouvement } = r as Avec; return mouvement ? appliquer(e, mouvement) : e; };

/** Déplace une maison ou une enceinte entière de `d` (monde), avec ses meubles et ses pancartes. */
export const deplacerMaison: typeof retouches.deplacerBati = (etat, maisonId, d, options) => emmener(etat, maisonId, (e) => retouches.deplacerBati(e, maisonId, d, options), suivre);
/** Tourne une maison ou une enceinte entière autour de son centre (ou de `pivot`), avec ses meubles et ses pancartes. */
export const tournerMaison: typeof retouches.tournerBati = (etat, maisonId, delta, options) => emmener(etat, maisonId, (e) => retouches.tournerBati(e, maisonId, delta, options), suivre);

/** Copie une maison ou une enceinte, avec ses meubles et ses pancartes (même texte). Une pancarte sans place est laissée. */
export const dupliquerMaison: typeof retouches.dupliquerBati = (etat, maisonId, decalage) => {
  const r = retouches.dupliquerBati(etat, maisonId, decalage);
  const { mouvement } = r as Avec;
  if (!r.ok || !mouvement) return sansMouvement(r);
  const n = numeros(r.etat);
  let suite = r.etat;
  for (const e of pancartesDe(etat, maisonId)) {
    const id = n.id('objet');
    const x = replanter(suite, appliquer({ ...e, id, graine: n.graine(id) }, mouvement));
    if (x) suite = { ...suite, exterieurs: [...suite.exterieurs, x], compteur: n.compteur };
  }
  return { ...sansMouvement(r), etat: suite };
};

/** Où va une pancarte quand on tire des murs : devant le même mur, à la même distance, en face de l'endroit où elle était. */
function devantSonMur(etat: EtatJeu, maisonId: string): (e: ExterieurPose, r: ResultatDetaille) => ExterieurPose {
  return (e, r) => {
    const f = attache(etat, e)?.face;
    const m = r.ok ? batiDe(r.etat, maisonId) : undefined;
    if (!f || !m) return e;
    const liste = faces(m, porteUnNom(e.type));
    const pareilles = liste.filter((x) => scalaire(x.n, f.n) > 0.7);
    const choix = liste.find((x) => x.murId === f.murId) ?? (pareilles.length ? pareilles : liste).sort((x, y) => projeter(e, x.a, x.b).d - projeter(e, y.a, y.b).d)[0];
    if (!choix) return e;
    const n = scalaire(choix.n, f.n) < 0 ? fois(choix.n, -1) : choix.n;
    const ecart = scalaire(moins(e, f.a), f.n) - f.demi + choix.demi;
    const q = projeter(e, choix.a, choix.b);
    const angle = normaliserAngle(e.angle + Math.atan2(n.y, n.x) - Math.atan2(f.n.y, f.n.x));
    return { ...e, ...plus(q.point, fois(n, ecart)), angle: Math.abs(normaliserAngle(angle - e.angle)) < 1e-9 ? e.angle : angle };
  };
}
/** Tire un coin ; les pancartes des murs qui bougent les suivent. */
export const deplacerCoin: typeof retouches.deplacerCoin = (etat, maisonId, ...reste) => emmener(etat, maisonId, (e) => retouches.deplacerCoin(e, maisonId, ...reste), devantSonMur(etat, maisonId));
/** Tire un mur ; ses pancartes le suivent. */
export const deplacerPan: typeof retouches.deplacerPan = (etat, maisonId, ...reste) => emmener(etat, maisonId, (e) => retouches.deplacerPan(e, maisonId, ...reste), devantSonMur(etat, maisonId));
