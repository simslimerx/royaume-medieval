import { OUVERTURES } from '../donnees/ouvertures';
import type { Cible, EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { ENTRE_OUVERTURES, LARGEURS, MARGE_ANGLE, placeLibre } from './places';
import { type PieceSansEntree, sansEntree } from './entrees';
import { type Numeros, batiDe, batis, oublierBattants } from './etat';
import { distance, estPoint, fois, moins, plus, projeter, versLocal, versMonde } from './geometrie';
import { panDe } from './graphe';
import { batisAutour, boitePoint } from './index-spatial';
import { numeroteur, trouverBati } from './murs';
import { type Ouverture, type PlanMurs, TOLERANCE, estEnMurs, placerOuvertures, segmentsMur } from './plan';
import { accorder } from './pont';
import { PROPRIETAIRE_JOUEUR, proprietaireDe } from './portes';
import { direDecroches, ecarterDesOuvertures } from './raccrocher';
import { remplacerBati } from './retouches';
import { IMMOBILE, INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec, surPlace } from './resultat';
import { PORTILLON_HORS_MURET, erreurStyle, estPortillon, largeurDuStyle } from './styles';

/**
 * Portes, fenêtres et passages d'une maison ou d'une enceinte faite de murs. Une ouverture tient tout entière entre deux jonctions
 * de son mur ; elle garde son identifiant, donc son état (ouverte, barrée), à travers toutes les retouches.
 */

/** Largeur d'un passage sans porte (m). */
const PASSAGE = { min: 0.6, defaut: 1.1, max: 3 } as const;
const arrondi = (v: number): number => Math.round(v * 100) / 100;

/** De quelle largeur à quelle largeur un modèle peut aller : des deux tiers à une fois et demie sa largeur conseillée. Le prix, lui, est fixe par modèle. */
export function bornesLargeur(o: Pick<Ouverture, 'type' | 'style' | 'libre'>): { min: number; max: number } {
  if (o.libre) return PASSAGE;
  const { min, max } = LARGEURS[o.type];
  const conseillee = largeurDuStyle(o.style) ?? LARGEURS[o.type].defaut;
  const modele = o.style ? OUVERTURES[o.style] : undefined;
  // Deux vantaux demandent de quoi passer entre eux.
  const plancher = modele?.type === 'porte' && modele.vantaux === 2 ? 1.1 : min;
  return { min: arrondi(Math.max(plancher, conseillee * 0.67)), max: arrondi(Math.min(max, conseillee * 1.5)) };
}
const borner = (v: number, { min, max }: { min: number; max: number }): number => Math.max(min, Math.min(max, v));

const nom = (o: Pick<Ouverture, 'type' | 'libre'>): string => (o.libre ? 'un passage' : o.type === 'porte' ? 'une porte' : 'une fenêtre');
const pasDePlace = (o: Pick<Ouverture, 'type' | 'libre'>): string => `Il n’y a pas assez de place sur ce mur pour ${nom(o)}.`;
const PAS_DE_MUR = 'Il n’y a pas de mur à cet endroit.';
export const RAISONS_OUVERTURE = {
  muret: 'Une fenêtre ne tient pas dans un muret.',
  poteaux: 'On passe déjà entre les poteaux.',
  large: 'Ce modèle ne peut pas être plus large.',
  etroit: 'Ce modèle ne peut pas être plus étroit.',
  place: 'Il n’y a pas plus de place sur ce mur.',
} as const;

const boutsDe = (m: PlanMurs, murId: string): [Vec, Vec] => {
  const mur = m.murs.find((x) => x.id === murId)!;
  return [mur.a, mur.b].map((c) => m.coins.find((x) => x.id === c)!) as unknown as [Vec, Vec];
};
/** Ce mur peut-il porter cette ouverture ? Une phrase sinon. */
function refusMur(m: PlanMurs, murId: string, o: Pick<Ouverture, 'type' | 'libre' | 'style'>): string | null {
  const { genre } = m.murs.find((x) => x.id === murId)!;
  return genre === 'poteaux' ? RAISONS_OUVERTURE.poteaux : genre === 'muret' && o.type === 'fenetre' ? RAISONS_OUVERTURE.muret : genre !== 'muret' && estPortillon(o.style) ? PORTILLON_HORS_MURET : null;
}

/** Place libre la plus proche de `point` (repère de la maison) sur l'un de ces murs, à la largeur voulue ; à défaut plus étroite, jusqu'à `min`. */
function placer(m: PlanMurs, murs: readonly string[], o: Ouverture, point: Vec, min: number): Ouverture | null {
  const autres = placerOuvertures({ ...m, ouvertures: m.ouvertures.filter((x) => x.id !== o.id) });
  for (const mini of min < o.largeur ? [o.largeur, min] : [o.largeur]) {
    let mieux: { o: Ouverture; d: number } | null = null;
    for (const id of murs) {
      const [a, b] = boutsDe(m, id);
      const l = distance(a, b);
      if (l < 2 * MARGE_ANGLE) continue;
      const prises = autres.filter((p) => p.ouverture.murId === id).map((p): [number, number] => [distance(p.centre, a), p.largeur]);
      const libre = placeLibre(l, prises, projeter(point, a, b).t * l, o.largeur, mini);
      if (!libre) continue;
      const d = distance(plus(a, fois(moins(b, a), libre.s / l)), point);
      if (!mieux || d < mieux.d - 1e-9) mieux = { d, o: { ...o, murId: id, surMur: libre.s / l, largeur: libre.largeur } };
    }
    if (mieux) return (mieux as { o: Ouverture }).o;
  }
  return null;
}

const cibleDe = (maisonId: string, ouvertureId: string): Cible => ({ genre: 'ouverture', maisonId, ouvertureId });
/** Remplace les ouvertures d'une maison, et tient à jour ce qui s'en déduit. */
function finir(etat: EtatJeu, m: PlanMurs, ouvertures: Ouverture[], n: Numeros): EtatJeu {
  const neuve = accorder({ ...m, ouvertures }, numeroteur(n));
  return oublierBattants({ ...remplacerBati(etat, neuve), compteur: n.compteur });
}

const TORCHE_COINCEE = 'Une torche gêne ici, et il n’y a pas de place pour la ranger à côté.';
/** Une torche accrochée là tombe, une torche sur pied se range à côté : on le dit. `geste` : pas de refus en chemin, on reste où l'on était. */
function degager(avant: EtatJeu, r: Extract<ResultatDetaille, { ok: true }>, geste?: Cible): ResultatDetaille {
  const { etat, ranges, coince } = ecarterDesOuvertures(avant, r.etat);
  if (coince) return geste ? surPlace(avant, geste, { raison: TORCHE_COINCEE }) : echec(TORCHE_COINCEE);
  const dits = [direDecroches(avant, etat), ranges > 1 ? `${ranges} torches gênaient, elles sont rangées juste à côté.` : ranges ? 'Une torche gênait, elle est rangée juste à côté.' : undefined].filter((x): x is string => !!x);
  if (!dits.length) return r;
  const [avis, ...autres] = [...(r.avis ? [r.avis] : []), ...(r.autresAvis ?? []), ...dits];
  return { ...r, etat, avis: avis!, ...(autres.length && { autresAvis: autres }) };
}

export interface DemandeOuvertureMur {
  type: Ouverture['type'];
  maisonId: string;
  murId: string;
  /** Un point du monde, ou une position 0..1 du coin `a` au coin `b` du mur. */
  ou: Vec | number;
  largeur?: number;
  style?: string;
  /** Passage sans battant. */
  libre?: boolean;
}

/** Pose une porte, une fenêtre ou un passage sur un mur, au plus près de l'endroit voulu. `parmi` : murs permis ; par défaut, tout le mur d'un angle à l'autre. */
export function poserSurMur(etat: EtatJeu, demande: DemandeOuvertureMur, parmi?: readonly string[]): ResultatDetaille {
  const pris = trouverBati(etat, demande.maisonId);
  if ('ok' in pris) return pris;
  const { avant: m, n } = pris;
  if (!m.murs.some((x) => x.id === demande.murId)) return echec(PAS_DE_MUR);
  const libre = demande.type === 'porte' && !!demande.libre;
  const erreur = demande.style === undefined || libre ? null : erreurStyle(demande.type, demande.style, true);
  if (erreur) return echec(erreur);
  const [a, b] = boutsDe(m, demande.murId);
  if (typeof demande.ou === 'number' ? !Number.isFinite(demande.ou) : !estPoint(demande.ou)) return echec(POSITION_ILLISIBLE);
  const point = typeof demande.ou === 'number' ? plus(a, fois(moins(b, a), borner(demande.ou, { min: 0, max: 1 }))) : versLocal(m, demande.ou);
  const zone = [versMonde(m, a), versMonde(m, b)];
  const refus = refusMur(m, demande.murId, { type: demande.type, ...(!libre && demande.style !== undefined && { style: demande.style }) });
  if (refus) return echec(refus, zone);
  const style = libre ? undefined : demande.style;
  const nu = { type: demande.type, ...(style !== undefined && { style }), ...(libre && { libre: true as const }) };
  const bornes = bornesLargeur(nu);
  const voulue = Number.isFinite(demande.largeur) ? demande.largeur! : libre ? PASSAGE.defaut : (largeurDuStyle(style) ?? LARGEURS[demande.type].defaut);
  const o: Ouverture = { id: n.id('ouverture'), ...nu, pieceId: '', cote: 0, position: 0.5, largeur: borner(voulue, bornes), murId: demande.murId, surMur: 0.5 };
  const place = placer(m, parmi ?? panDe(m, demande.murId), o, point, LARGEURS[demande.type].min);
  if (!place) return echec(pasDePlace(o), zone);
  return degager(etat, { ok: true, etat: finir(etat, m, [...m.ouvertures, place], n), cible: cibleDe(m.id, o.id) });
}

/** Murs proches d'un point, du plus proche au plus loin, dans les maisons et enceintes faites de murs. */
function mursPres(etat: EtatJeu, point: Vec, rayon: number): { m: PlanMurs; murId: string; d: number }[] {
  return (Number.isFinite(rayon) ? batisAutour(etat, boitePoint(point), rayon) : batis(etat)).flatMap((m) => {
    if (!estEnMurs(m)) return [];
    const p = versLocal(m, point);
    const coins = new Map(m.coins.map((c) => [c.id, c]));
    return m.murs.map((x) => ({ m, murId: x.id, d: projeter(p, coins.get(x.a)!, coins.get(x.b)!).d }));
  }).filter((x) => x.d <= rayon).sort((x, y) => x.d - y.d);
}

/** Distance (m) au-delà du rayon où l'on cherche encore un mur, si le plus proche n'a pas la place. */
const VOISINAGE = 0.7;
/** Pose une ouverture sur le mur le plus proche du point touché ; s'il n'a pas la place, sur un mur voisin. Null si aucun mur n'est à portée. */
export function poserPresDe(etat: EtatJeu, demande: Omit<DemandeOuvertureMur, 'maisonId' | 'murId' | 'ou'>, point: Vec, rayon: number): ResultatDetaille | null {
  const murs = estPoint(point) ? mursPres(etat, point, rayon + VOISINAGE) : [];
  if (!murs[0] || murs[0].d > rayon) return null;
  let refus: ResultatDetaille | null = null;
  for (const { m, murId } of murs) {
    const r = poserSurMur(etat, { ...demande, maisonId: m.id, murId, ou: point });
    if (r.ok) return r;
    refus ??= r;
  }
  return refus;
}

function trouver(etat: EtatJeu, maisonId: string, id: string) {
  const pris = trouverBati(etat, maisonId);
  if ('ok' in pris) return pris;
  const o = pris.avant.ouvertures.find((x) => x.id === id);
  return o ? { m: pris.avant, n: pris.n, o } : echec(INTROUVABLE.ouverture);
}
const memePlace = (a: Ouverture, b: Ouverture): boolean => a.murId === b.murId && Math.abs((a.surMur ?? 0.5) - (b.surMur ?? 0.5)) < IMMOBILE && Math.abs(a.largeur - b.largeur) < IMMOBILE;
const remplacee = (m: PlanMurs, o: Ouverture): Ouverture[] => m.ouvertures.map((x) => (x.id === o.id ? o : x));

/** Fait glisser une ouverture le long de son mur, d'un angle à l'autre, au plus près de `point`. Elle garde sa largeur et contourne les autres. */
export function glisserOuverture(etat: EtatJeu, maisonId: string, ouvertureId: string, point: Vec): ResultatDetaille {
  const t = trouver(etat, maisonId, ouvertureId);
  if ('ok' in t) return t;
  if (!estPoint(point)) return echec(POSITION_ILLISIBLE);
  const { m, n, o } = t;
  const r = placer(m, panDe(m, o.murId!), o, versLocal(m, point), o.largeur);
  if (!r) return surPlace(etat, cibleDe(maisonId, ouvertureId), { raison: pasDePlace(o) });
  return memePlace(r, o) ? surPlace(etat, cibleDe(maisonId, ouvertureId)) : degager(etat, { ok: true, etat: finir(etat, m, remplacee(m, r), n), cible: cibleDe(maisonId, ouvertureId) }, cibleDe(maisonId, ouvertureId));
}

/** Emmène une ouverture sur le mur le plus proche de `point`, même d'une autre maison à soi. */
export function deplacerOuverture(etat: EtatJeu, maisonId: string, ouvertureId: string, point: Vec, rayon = Infinity): ResultatDetaille {
  const t = trouver(etat, maisonId, ouvertureId);
  if ('ok' in t) return t;
  if (!estPoint(point)) return echec(POSITION_ILLISIBLE);
  const { m, n, o } = t;
  const cible = cibleDe(maisonId, ouvertureId);
  const siens = mursPres(etat, point, rayon).filter((x) => proprietaireDe(x.m) === PROPRIETAIRE_JOUEUR);
  const pres = siens.filter((x) => !refusMur(x.m, x.murId, o));
  const premier = pres[0];
  if (!siens[0]) return surPlace(etat, cible, { raison: PAS_DE_MUR, zone: [point] });
  // Le mur visé ne lui convient pas : on le dit, plutôt que d'envoyer l'ouverture à l'autre bout du terrain.
  if (!premier || premier.d > siens[0].d + VOISINAGE) return surPlace(etat, cible, { raison: refusMur(siens[0].m, siens[0].murId, o)!, zone: boutsDe(siens[0].m, siens[0].murId).map((p) => versMonde(siens[0]!.m, p)) });
  // Le sien d'abord, à égalité : un mur commun ne fait pas sauter la porte d'une maison à l'autre.
  const but = pres.find((x) => x.m.id === maisonId && x.d < premier.d + 1e-6) ?? premier;
  const chezSoi = but.m.id === maisonId;
  const la = chezSoi ? m : but.m;
  const r = placer(la, panDe(la, but.murId), o, versLocal(la, point), LARGEURS[o.type].min);
  if (!r) return surPlace(etat, cible, { raison: pasDePlace(o), zone: boutsDe(la, but.murId).map((p) => versMonde(la, p)) });
  if (chezSoi) return memePlace(r, o) ? surPlace(etat, cible) : degager(etat, { ok: true, etat: finir(etat, m, remplacee(m, r), n), cible }, cible);
  // L'état de la porte la suit : on l'ajoute là-bas avant de l'oublier ici.
  const pose = remplacerBati(etat, accorder({ ...la, ouvertures: [...la.ouvertures, r] }, numeroteur(n)));
  return degager(etat, { ok: true, etat: finir(pose, m, m.ouvertures.filter((x) => x.id !== o.id), n), cible: cibleDe(la.id, ouvertureId) }, cible);
}

/** Les deux bords d'une ouverture, dans le monde : des poignées pour régler sa largeur. */
export function bordsOuverture(etat: EtatJeu, maisonId: string, ouvertureId: string): { a: Vec; b: Vec } | null {
  const m = batiDe(etat, maisonId);
  const p = m && placerOuvertures(m).find((x) => x.ouverture.id === ouvertureId);
  if (!m || !p) return null;
  const [u, v] = [p.segment.a, p.segment.b];
  const d = fois(moins(v, u), p.largeur / 2 / distance(u, v));
  const [x, y] = [versMonde(m, plus(p.centre, fois(d, -1))), versMonde(m, plus(p.centre, d))];
  // `a` est toujours du côté du coin `a` du mur, quel que soit le sens où la pièce le parcourt.
  const mur = estEnMurs(m) ? versMonde(m, boutsDe(m, p.ouverture.murId!)[0]) : x;
  return distance(x, mur) <= distance(y, mur) ? { a: x, b: y } : { a: y, b: x };
}

/** Règle la largeur en tirant un bord jusqu'à `point` ; l'autre bord ne bouge pas. S'arrête aux bornes du modèle, aux angles et aux voisines. */
export function reglerLargeur(etat: EtatJeu, maisonId: string, ouvertureId: string, bord: 'a' | 'b', point: Vec): ResultatDetaille {
  const t = trouver(etat, maisonId, ouvertureId);
  if ('ok' in t) return t;
  if (!estPoint(point)) return echec(POSITION_ILLISIBLE);
  const { m, n, o } = t;
  const cible = cibleDe(maisonId, ouvertureId);
  const [a, b] = boutsDe(m, o.murId!);
  const l = distance(a, b);
  const placees = placerOuvertures(m).filter((p) => p.ouverture.murId === o.murId).map((p) => ({ p, s: distance(p.centre, a) }));
  const moi = placees.find((x) => x.p.ouverture.id === o.id)!;
  const sens = bord === 'b' ? 1 : -1;
  const fixe = moi.s - (sens * moi.p.largeur) / 2;
  const u = fois(moins(b, a), 1 / l);
  const q = moins(versLocal(m, point), a);
  const voulue = sens * (q.x * u.x + q.y * u.y - fixe);
  // Une ouverture posée avant ces bornes peut les dépasser : elle garde sa largeur tant qu'on ne la règle pas.
  const { min, max } = bornesLargeur(o);
  const bornes = { min: Math.min(min, moi.p.largeur), max: Math.max(max, moi.p.largeur) };
  const obstacles = placees.filter((x) => x !== moi && sens * (x.s - moi.s) > 0).map((x) => sens * (x.s - fixe) - x.p.largeur / 2 - ENTRE_OUVERTURES);
  const place = Math.min(sens > 0 ? l - MARGE_ANGLE - fixe : fixe - MARGE_ANGLE, ...obstacles);
  const largeur = Math.max(bornes.min, Math.min(voulue, bornes.max, Math.max(place, moi.p.largeur)));
  const raison = voulue > largeur + 0.02 ? (largeur >= bornes.max - 1e-9 ? RAISONS_OUVERTURE.large : RAISONS_OUVERTURE.place) : voulue < largeur - 0.02 ? RAISONS_OUVERTURE.etroit : null;
  if (Math.abs(largeur - moi.p.largeur) < IMMOBILE) return surPlace(etat, cible, raison ? { raison } : null);
  const neuve = { ...o, largeur, surMur: (fixe + (sens * largeur) / 2) / l };
  return degager(etat, { ok: true, etat: finir(etat, m, remplacee(m, neuve), n), cible, ...(raison && { avis: raison, bloque: true }) }, cible);
}

/** Change la largeur, fait d'une porte une fenêtre ou l'inverse, ou retire et remet le battant (`libre`). */
export function changerOuverture(etat: EtatJeu, maisonId: string, ouvertureId: string, choix: { largeur?: number; type?: Ouverture['type']; libre?: boolean; style?: string | null }): ResultatDetaille {
  const t = trouver(etat, maisonId, ouvertureId);
  if ('ok' in t) return t;
  const { m, n, o } = t;
  if (choix.largeur !== undefined && !Number.isFinite(choix.largeur)) return echec(POSITION_ILLISIBLE);
  const type = choix.type ?? o.type;
  const erreur = choix.style ? erreurStyle(type, choix.style, true) : null;
  if (erreur) return echec(erreur);
  // Donner un modèle de porte à un passage lui rend un battant.
  const libre = type === 'porte' && (choix.libre ?? (choix.style ? false : !!o.libre));
  const style = libre ? undefined : choix.style === undefined ? (type === o.type ? o.style : undefined) : (choix.style ?? undefined);
  const { style: _style, libre: _libre, ...nu } = o;
  const base = { ...nu, type, ...(style !== undefined && { style }), ...(libre && { libre: true as const }) };
  const refus = refusMur(m, o.murId!, base);
  if (refus) return echec(refus);
  const change = type !== o.type || style !== o.style || libre !== !!o.libre;
  const voulue: Ouverture = { ...base, largeur: choix.largeur !== undefined || change ? borner(choix.largeur ?? o.largeur, bornesLargeur(base)) : o.largeur };
  const cible = cibleDe(maisonId, ouvertureId);
  const [a, b] = boutsDe(m, o.murId!);
  const r = placer(m, [o.murId!], voulue, plus(a, fois(moins(b, a), o.surMur ?? 0.5)), LARGEURS[type].min);
  if (!r) return echec(pasDePlace(base), [versMonde(m, a), versMonde(m, b)]);
  return !change && memePlace(r, o) ? surPlace(etat, cible) : { ok: true, etat: finir(etat, m, remplacee(m, r), n), cible };
}

export function supprimerOuverture(etat: EtatJeu, maisonId: string, ouvertureId: string): ResultatDetaille {
  const t = trouver(etat, maisonId, ouvertureId);
  return 'ok' in t ? t : { ok: true, etat: finir(etat, t.m, t.m.ouvertures.filter((x) => x.id !== ouvertureId), t.n) };
}

/** Pièces d'une maison où l'on ne peut pas entrer, chacune avec la porte à proposer. */
export function piecesSansEntree(etat: EtatJeu, maisonId: string): PieceSansEntree[] {
  const m = batiDe(etat, maisonId);
  return m && estEnMurs(m) ? sansEntree(m) : [];
}

/** Une porte, une fenêtre ou un passage à poser : sur un mur (`murId`), ou sur le côté d'une pièce (`pieceId`, `cote`). */
export type DemandeOuverture = (Omit<DemandeOuvertureMur, 'murId'> & { pieceId: string; cote: number }) | DemandeOuvertureMur;

/** Pose une porte, une fenêtre ou un passage sur un mur, au plus près de l'endroit demandé (rétréci si la place manque un peu). */
export function poserOuverture(etat: EtatJeu, demande: DemandeOuverture): ResultatDetaille {
  if ('murId' in demande) return poserSurMur(etat, demande);
  const m = batiDe(etat, demande.maisonId);
  if (!m) return echec(PAS_DE_MUR);
  const piece = m.pieces.find((p) => p.id === demande.pieceId);
  const [a, b] = [piece?.contour[demande.cote], piece?.contour[(demande.cote + 1) % (piece?.contour.length ?? 1)]];
  if (!a || !b) return echec(PAS_DE_MUR);
  // Les murs de ce côté : une cloison qui s'y appuie, de l'autre bord, en fait plusieurs.
  const murs = segmentsMur(m).filter((s) => [s.a, s.b].every((p) => projeter(p, a, b).d <= TOLERANCE)).map((s) => s.murId!);
  if (!murs.length) return echec(PAS_DE_MUR);
  const { type, maisonId, ou, largeur, style } = demande;
  const point = typeof ou === 'number' ? (Number.isFinite(ou) ? versMonde(m, plus(a, fois(moins(b, a), Math.max(0, Math.min(1, ou))))) : { x: NaN, y: NaN }) : ou;
  return poserSurMur(etat, { type, maisonId, murId: murs[0]!, ou: point, largeur, style }, murs);
}
/** Pose une ouverture sur le mur le plus proche du point touché ; s'il n'y a pas la place, sur le mur voisin le plus proche qui l'a. */
export function poserOuvertureAuPoint(etat: EtatJeu, type: Ouverture['type'], point: Vec, rayon: number, largeur?: number, style?: string, libre?: boolean): ResultatDetaille {
  return poserPresDe(etat, { type, largeur, style, libre }, point, rayon)
    ?? echec(`Touche un mur pour y poser ${nom({ type, ...(libre && { libre: true as const }) })}.`, estPoint(point) ? [point] : undefined);
}

/** Change le modèle d'une porte ou d'une fenêtre ; `null` revient au dessin par défaut. */
export const changerStyleOuverture = (etat: EtatJeu, cible: Extract<Cible, { genre: 'ouverture' }>, style: string | null): ResultatDetaille => changerOuverture(etat, cible.maisonId, cible.ouvertureId, { style });
