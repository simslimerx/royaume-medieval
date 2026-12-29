import type { EtatJeu } from '../jeu/contrat';
import { type PlanMaison, contoursMonde, estAMoi, poserExterieur } from '../modele';
import { contient } from '../modele/geometrie';
import { maisonsAutour } from '../modele/index-spatial';
import type { Vec } from '../rendu/contrat';
import { batiMaisonDe, estCouverte, estFait } from './bati';
import { champDans } from './champs';
import { planDe } from './chantiers';
import type { Caravane, MaisonMontee, Pieces } from './contrat';
import { CARAVANE, EMPRISE, LOT, PIECES } from './donnees/caravane';
import { coince, coutEn, grilleDe } from './grille';
import { ID_JOUEUR } from './donnees/depart';
import type { Monde } from './monde';

/**
 * La maison en pièces de la caravane. Une pièce est RÉSERVÉE à une maison tant que son plan la demande (`pris`), et MONTÉE quand l'étape est
 * finie (`montes`). Rien n'est retiré d'un stock : ce qui reste est le lot moins ce qui est réservé, donc effacer un mur rend sa pièce.
 */
type Piece = keyof typeof PIECES;
const SORTES = Object.keys(PIECES) as Piece[];
/** Quelle pièce couvre ce poste (« murs/mur/bois ») ; null : aucune. */
export function pieceDe(cle: string): Piece | null {
  const [, poste, materiau] = cle.split('/') as [string, string, string];
  return SORTES.find((s) => PIECES[s].poste === poste && PIECES[s].materiaux.includes(materiau)) ?? null;
}
/** La dernière étape de chaque poste : c'est là que la pièce est toute montée. */
const DERNIERE: Readonly<Record<Piece, string>> = { mur: 'murs', plancher: 'sols', toit: 'toit', porte: 'portes', fenetre: 'fenetres' };

export const reste = (c: Caravane): Pieces => {
  const r = { ...c.lot };
  for (const h of c.maisons) for (const s of SORTES) r[s] = Math.max(0, r[s] - (h.pris[s] ?? 0));
  r.lit = Math.max(0, r.lit - c.lits.length);
  return r;
};
/** Où reste la bâche avec ce qu'elle gardait, une fois la caravane devenue simple charrette. */
export const LIBRE_CARAVANE = EMPRISE.decharge;
/** Porte-t-elle encore des pièces promises à une maison, ou toute la maison, faute de toit monté ? Le reste, sans emploi, attendra à terre. */
export function pasEncoreVide(etat: EtatJeu, sim: { caravane?: Caravane | undefined }): boolean {
  const c = sim.caravane;
  if (!c || !etat.exterieurs.some((e) => e.id === c.objetId) || Object.values(reste({ ...c, maisons: [], lits: [] })).every((q) => q < 0.05)) return false;
  if (!etat.maisons.some((h) => estCouverte(etat, h))) return true;
  return c.maisons.some((h) => Object.values(h.pris).reduce((n, q) => n + q, 0) - Object.values(h.montes).reduce((n, q) => n + q, 0) > 0.05) || c.lits.some((id) => !estFait(etat, id));
}
/** Combien de ce poste, sur les `q` qui manquent, sortira de la caravane. */
export function couvert(etat: EtatJeu, maisonId: string, cle: string, q: number): number {
  const s = pieceDe(cle);
  const h = s && etat.simulation?.caravane?.maisons.find((x) => x.id === maisonId);
  return s && h ? Math.min(q, Math.max(0, (h.pris[s] ?? 0) - (h.montes[cle] ?? 0))) : 0;
}
/** Ce que ce plan demande de cette pièce : ce qui est déjà bâti autrement qu'avec elle ne se demande plus. */
export function demande(etat: EtatJeu, plan: PlanMaison, s: Piece): number {
  const montes = etat.simulation?.caravane?.maisons.find((x) => x.id === plan.id)?.montes;
  const bati = batiMaisonDe(etat, plan.id)?.postes ?? {};
  let voulu = 0;
  for (const p of planDe(plan).values()) if (p.etape === DERNIERE[s] && pieceDe(p.cle) === s) voulu += Math.max(0, p.quantite - Math.max(0, (bati[p.cle] ?? 0) - (montes?.[p.cle] ?? 0)));
  return voulu;
}
/** Ce que ce plan prendrait, avec ce qui reste (et ce que cette maison a déjà). */
export function prendrait(etat: EtatJeu, plan: PlanMaison): Partial<Record<Piece, number>> {
  const c = etat.simulation?.caravane;
  if (!c) return {};
  const siens = c.maisons.find((x) => x.id === plan.id);
  const libre = reste(c);
  const res: Partial<Record<Piece, number>> = {};
  for (const s of SORTES) {
    const q = Math.min(demande(etat, plan, s), libre[s] + (siens?.pris[s] ?? 0));
    if (q > 1e-6) res[s] = q;
  }
  return res;
}
const pareils = (x: object, y: object): boolean => JSON.stringify(x) === JSON.stringify(y);
function ecrire(m: Monde, caravane: Caravane): void {
  m.sim.caravane = caravane;
  m.etat = { ...m.etat, simulation: { ...m.etat.simulation!, caravane } };
}
/** Réserve les pièces que les plans demandent, et reprend celles qu'ils ne demandent plus. */
export function accorderCaravane(m: Monde): void {
  const c = m.sim.caravane;
  if (!c) return;
  const la = new Map(m.etat.maisons.map((h) => [h.id, h]));
  const ouvertes = new Set((m.etat.enceintes ?? []).map((h) => h.id));
  let maisons: MaisonMontee[] = [];
  for (const x of c.maisons) {
    // Des maisons réunies ou coupées : les pièces suivent leurs salles.
    const suite = la.has(x.id) || ouvertes.has(x.id) ? x.id : m.etat.maisons.find((h) => h.pieces.some((p) => x.salles.includes(p.id)) && !c.maisons.some((y) => y.id === h.id))?.id;
    if (suite !== undefined) maisons.push(suite === x.id ? x : { ...x, id: suite });
  }
  for (const h of m.etat.maisons) if (!maisons.some((x) => x.id === h.id)) maisons.push({ id: h.id, salles: [], pris: {}, montes: {} });
  for (const x of [...maisons]) {
    const h = la.get(x.id);
    if (!h) continue;
    ecrire(m, { ...m.sim.caravane!, maisons });
    const bati = batiMaisonDe(m.etat, h.id)?.postes ?? {};
    const montes = Object.fromEntries(Object.entries(x.montes).flatMap(([k, q]) => { const n = Math.min(q, bati[k] ?? 0); return n > 1e-6 ? [[k, n]] : []; }));
    const suivant = { id: h.id, salles: h.pieces.map((p) => p.id), pris: prendrait(m.etat, h), montes };
    maisons = maisons.map((y) => (y.id === h.id ? (pareils(y, suivant) ? y : suivant) : y));
  }
  maisons = maisons.filter((x) => Object.keys(x.pris).length || Object.keys(x.montes).length);
  const lits = c.lits.filter((id) => m.etat.meubles.some((f) => f.id === id) || m.sim.ranges?.some((r) => r.id === id) || m.sim.chantiers.some((k) => k.id === id));
  const objet = m.etat.exterieurs.find((e) => e.id === c.objetId);
  const suivante: Caravane = { ...c, maisons, lits, ...(objet && { x: objet.x, y: objet.y }) };
  ecrire(m, pareils(suivante, c) ? c : suivante);
}
/** Une étape vient d'être montée avec ces pièces. */
export function monter(m: Monde, maisonId: string, cles: readonly (readonly [string, number])[]): void {
  const c = m.sim.caravane;
  if (!c || !cles.length) return;
  ecrire(m, { ...c, maisons: c.maisons.map((h) => (h.id === maisonId ? { ...h, montes: { ...h.montes, ...Object.fromEntries(cles.map(([k, q]) => [k, (h.montes[k] ?? 0) + q])) } } : h)) });
}
/** Ce lit attend-il tout monté dans la caravane ? Il est alors réservé. */
export function litDeCaravane(m: Monde, meubleId: string): Vec | null {
  const c = m.sim.caravane;
  if (!c || reste(c).lit < 1) return null;
  ecrire(m, { ...c, lits: [...c.lits, meubleId] });
  return { x: c.x + EMPRISE.decharge.x, y: c.y + EMPRISE.decharge.y };
}

/** Ce lit n'a pas été posé : il retourne dans la caravane. Faux s'il n'en venait pas. */
export function reprendreLit(m: Monde, meubleId: string): boolean {
  const c = m.sim.caravane;
  if (!c?.lits.includes(meubleId)) return false;
  ecrire(m, { ...c, lits: c.lits.filter((x) => x !== meubleId) });
  return true;
}

/** Tient-elle là, âne compris ? Dehors, au sec, sans mur, objet, tronc, champ ni maison en projet dessous. `aMoi` : sur sa terre. */
function placeLibre(etat: EtatJeu, c: Vec, aMoi: boolean): boolean {
  const { x0, y0, x1, y1 } = EMPRISE.caravane;
  const b = { x0: c.x + x0, y0: c.y + y0, x1: c.x + x1, y1: c.y + y1 };
  if (maisonsAutour(etat, b, 0.3).some((h) => contoursMonde(h).some((k) => k.some((p) => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1) || [0, 0.25, 0.5, 0.75, 1].some((u) => [0, 0.25, 0.5, 0.75, 1].some((v) => contient(k, { x: b.x0 + (b.x1 - b.x0) * u, y: b.y0 + (b.y1 - b.y0) * v })))))) return false;
  if ((etat.simulation?.parcelles ?? []).some((q) => champDans(q, b))) return false;
  const g = grilleDe(etat);
  for (let k = 0; k <= 8; k++) for (let l = 0; l <= 8; l++) {
    const p = { x: b.x0 + ((x1 - x0) * k) / 8, y: b.y0 + ((y1 - y0) * l) / 8 };
    if ((aMoi && !estAMoi(etat, p.x, p.y)) || !coutEn(g, p) || coince(g, p, 0.15)) return false;
  }
  return true;
}
/** La place libre la plus proche de ce point, à `pres` mètres au moins ; sur sa terre si possible. */
function chercherPlace(etat: EtatJeu, o: Vec, pres: number): Vec | null {
  const n = CARAVANE.loin;
  const essais: { c: Vec; d: number }[] = [];
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
    const c = { x: Math.floor(o.x) + x + 0.5, y: Math.floor(o.y) + y + 0.5 };
    const d = Math.hypot(c.x - o.x, c.y - o.y);
    if (d >= pres && d <= n) essais.push({ c, d });
  }
  essais.sort((a, b) => a.d - b.d);
  for (const aMoi of [true, false]) { const r = essais.find(({ c }) => placeLibre(etat, c, aMoi)); if (r) return r.c; }
  return null;
}
/** Amène la caravane chargée près du personnage. Sans effet si le pays en a déjà reçu une, ou a déjà une maison couverte. */
export function recevoirCaravane(etat: EtatJeu): EtatJeu {
  const sim = etat.simulation;
  if (!sim || sim.seulement || sim.caravane || !etat.carte || etat.maisons.some((h) => estCouverte(etat, h))) return etat;
  const joueur = sim.personnes.find((p) => p.id === ID_JOUEUR);
  if (!joueur) return etat;
  const ici = chercherPlace(etat, joueur, CARAVANE.pres);
  const { id, type } = CARAVANE;
  const caravane: Caravane = { objetId: id, x: joueur.x, y: joueur.y, lot: LOT, maisons: [], lits: [] };
  const pose = ici && poserExterieur(etat, { type, point: ici });
  // Pas une place libre : les pièces sont là quand même, à ses pieds.
  if (!pose?.ok) return { ...etat, simulation: { ...sim, caravane } };
  const objet = { ...pose.etat.exterieurs[pose.etat.exterieurs.length - 1]!, id };
  const { x, y } = objet;
  // Elle n'est pas un ouvrage : elle est arrivée avec lui, et ne rend rien si on l'enlève.
  const faits = sim.faits && [...sim.faits, { id, genre: 'exterieur' as const, type, x, y, qualite: 1, offert: true as const }];
  return { ...etat, exterieurs: [...etat.exterieurs, objet], simulation: { ...sim, caravane: { ...caravane, x, y }, ...(faits && { faits }) } };
}
/** Un chargement, avec les noms du dessin (`ChargeCaravane`) : mètres de mur, mètres carrés, nombres. */
export interface Charge {
  murs: number;
  plancher: number;
  toit: number;
  portes: number;
  fenetres: number;
  lits: number;
}
const enCharge = (p: Pieces): Charge => ({ murs: p.mur, plancher: p.plancher, toit: p.toit, portes: p.porte, fenetres: p.fenetre, lits: p.lit });
export interface VueCaravane {
  /** Son objet posé ; absent si on l'a enlevée : les pièces restent à prendre au même endroit. */
  objetId?: string;
  x: number;
  y: number;
  angle: number;
  /** Ce qu'aucune maison tracée n'a réservé, et le chargement du départ. */
  reste: Charge;
  plein: Charge;
}
/** La caravane du départ ; null si ce pays n'en a pas eu. */
export function caravane(etat: EtatJeu): VueCaravane | null {
  const c = etat.simulation?.caravane;
  if (!c) return null;
  const objet = etat.exterieurs.find((e) => e.id === c.objetId);
  return { ...(objet && { objetId: objet.id }), x: objet?.x ?? c.x, y: objet?.y ?? c.y, angle: objet?.angle ?? 0, reste: enCharge(reste(c)), plein: enCharge(c.lot) };
}
