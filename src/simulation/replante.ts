import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import { ficheExterieur } from '../donnees/exterieur';
import { estAMoi, poserExterieur } from '../modele';
import { instantDe } from '../modele/croissance';
import { maisonsPres, sauvagesPres } from '../modele/monde';
import type { Vec } from '../rendu/contrat';
import type { Consigne, MarqueSol, Personne, ZoneDeTravail } from './contrat';
import { type Monde, memoire, publier, vue } from './monde';
import { estFait } from './bati';
import { chezUneFamille } from './familles-union';
import { FRUITIERS } from './donnees/travaux';
import { REPLANTER, ouReplanter } from './replanter';
import { type Travail, auTravail, estInaccessible, raisonBlocage } from './travaux';
import { dansLaZone } from './zone-peinte';

/**
 * REPLANTER, dans le vrai pays : un arbre pour chaque arbre coupé, de la même sorte, au même endroit ou autour. Chaque coupe laisse une marque au
 * sol (`MarqueSol`) ; celles d'avant ce travail n'ont pas noté leur arbre, on y remet celui qui pousse à côté.
 */

/** La sorte de l'arbre n'est pas connue. */
export const ARBRE_INCONNU = '?';
/** Un arbre a été coupé là, et rien ne l'a remplacé. */
export const estCoupe = (x: MarqueSol): boolean => !x.replante && (x.genre === 'souche' || x.arbre !== undefined);
/** Jamais collé à une maison (m). */
const DU_MUR = 2;
/** Le modèle écarte de lui-même un arbre qui gêne : poussé contre un mur ou une clôture, ce n'est plus l'endroit voulu. */
const resteLa = (r: ReturnType<typeof poserExterieur>, p: Vec): boolean => { const e = r.ok ? r.etat.exterieurs.at(-1) : undefined; return !!e && Math.hypot(e.x - p.x, e.y - p.y) < 0.05; };
const estArbre = (type: string): boolean => ficheExterieur(type)?.categorie === 'arbre';
/** Des souches par dizaines : la place se cherche une seule fois, tant que rien n'est posé ni bâti. */
const placesVues = memoire<Map<string, { type: string; x: number; y: number } | null>>();
function placePour(m: Monde, x: MarqueSol): { type: string; x: number; y: number } | null {
  const vues = placesVues([m.etat.exterieurs, m.etat.maisons, m.etat.traces, m.etat.carte, m.sim.parcelles.length, m.sim.terres], () => new Map());
  const deja = vues.get(x.id);
  if (deja !== undefined) return deja;
  const large = REPLANTER.autour + REPLANTER.ecart + 8;
  const sauvages = sauvagesPres(m.etat, { x0: x.x - large, y0: x.y - large, x1: x.x + large, y1: x.y + large }, 0);
  const poses = m.etat.exterieurs.filter((e) => Math.abs(e.x - x.x) < large && Math.abs(e.y - x.y) < large && estArbre(e.type));
  const loin = (p: Vec): number => Math.hypot(p.x - x.x, p.y - x.y);
  const connu = x.arbre !== undefined && x.arbre !== ARBRE_INCONNU ? x.arbre : undefined;
  const type = connu ?? [...sauvages.filter((s) => s.sorte === 'arbre' && estArbre(s.type)), ...poses].sort((a, b) => loin(a) - loin(b))[0]?.type ?? 'chene';
  const champ = (p: Vec): boolean => m.sim.parcelles.some((c) => c.cases.some((k) => Math.abs(k.x + 0.5 - p.x) < 1.5 && Math.abs(k.y + 0.5 - p.y) < 1.5));
  const libre = (p: Vec): boolean => estAMoi(m.etat, p.x, p.y) && !chezUneFamille(vue(m), p.x, p.y) && !champ(p) && !m.sim.stocks.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 1) && !maisonsPres(m.etat.maisons, { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, DU_MUR).length && resteLa(poserExterieur(m.etat, { type, point: p }), p);
  // La souche encore en terre garde son pied.
  const troncs: Vec[] = [...sauvages.filter((s) => s.sorte !== 'buisson'), ...poses];
  const la = ouReplanter(x, troncs, (p) => (x.genre !== 'souche' || loin(p) >= x.rayon + 0.5) && libre(p), [...x.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7));
  const r = la && { type, ...la };
  vues.set(x.id, r);
  return r;
}
/** Le travail d'une marque ; null : c'est fait, ou il n'y a pas de place autour. */
export function travailReplanter(m: Monde, id: string): Travail | null {
  const x = m.sim.marques.find((y) => y.id === id);
  const la = x && estCoupe(x) ? placePour(m, x) : null;
  return la && { cle: `R:${id}`, genre: 'replanter', priorite: 2, x: la.x, y: la.y, portee: 1.25, heures: REPLANTER.heures, fait: x!.fait ?? 0, ensemble: 1 };
}
const aReplanter = (m: Monde, c: Consigne): MarqueSol[] => (c.travaux.includes('replanter') ? m.sim.marques.filter((x) => estCoupe(x) && (!c.zone || dansLaZone(c.zone, x))) : []);
/** Combien d'arbres attendent, là où il doit replanter. */
export const nombreAReplanter = (m: Monde, c: Consigne): number => aReplanter(m, c).length;
/**
 * Les arbres plantés dans cette zone, par le joueur ou par « Replanter », petits et grands : ils s'y coupent comme ceux du pays (décision du
 * créateur, 1er janvier). Pas un arbre fruitier : on l'y cueille. Un arbre à choisir un par un se coupe toujours.
 */
export const arbresPlantes = (m: Pick<Monde, 'etat' | 'sim'>, z: ZoneDeTravail): ExterieurPose[] =>
  m.etat.exterieurs.filter((e) => Math.abs(e.x - z.x) <= z.rayon + 1 && Math.abs(e.y - z.y) <= z.rayon + 1 && estArbre(e.type) && !Object.hasOwn(FRUITIERS, e.type) && dansLaZone(z, e) && estAMoi(m.etat, e.x, e.y) && estFait(m.etat, e.id) && !chezUneFamille(vue(m), e.x, e.y));
/** Y a-t-il dans cette zone un arbre fruitier planté ? */
export const fruitiersIci = (m: Pick<Monde, 'etat'>, z: ZoneDeTravail): boolean => m.etat.exterieurs.some((e) => Object.hasOwn(FRUITIERS, e.type) && dansLaZone(z, e));
/** Le prochain arbre à remettre, le plus proche d'abord. */
export function replanterPour(m: Monde, p: Personne, c: Consigne): Travail | null {
  const loin = (x: Vec): number => Math.hypot(x.x - p.x, x.y - p.y);
  for (const x of aReplanter(m, c).sort((a, b) => loin(a) - loin(b))) {
    const t = estInaccessible(m, `R:${x.id}`) ? null : travailReplanter(m, x.id);
    if (t && auTravail(m, t.cle, p.id) < 1 && !raisonBlocage(m, t, p.id)) return t;
  }
  return null;
}
/** Avance, puis met le jeune arbre en terre : il part de la pousse, et ne rend rien si on l'enlève. */
export function replanter(m: Monde, t: Travail, heures: number): boolean {
  const x = m.sim.marques.find((y) => y.id === t.cle.slice(2));
  const la = x && placePour(m, x);
  if (!x || !la) return true;
  const fait = (x.fait ?? 0) + heures;
  const marques = (y: MarqueSol): void => { m.sim.marques = m.sim.marques.map((z) => (z === x ? y : z)); };
  if (fait < REPLANTER.heures - 1e-6) { marques({ ...x, fait }); return false; }
  const r = poserExterieur(m.etat, { type: la.type, point: la });
  if (!r.ok) return true;
  const { fait: _fait, ...reste } = x;
  marques({ ...reste, replante: true });
  const avant = new Set(m.etat.exterieurs);
  m.etat = r.etat as EtatJeu;
  const e = m.etat.exterieurs.find((y) => !avant.has(y))!;
  if (m.sim.faits) m.sim.faits = [...m.sim.faits, { id: e.id, genre: 'exterieur', type: e.type, x: e.x, y: e.y, qualite: 1, offert: true, plante: instantDe(m.etat) }];
  publier(m);
  return true;
}
