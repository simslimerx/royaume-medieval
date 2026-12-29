import { type EtatJeu } from '../jeu/contrat';
import { MEUBLES, PEAUX_AU_SOL } from '../donnees/meubles';
import { contoursMonde, poseMonde, tailleMeuble } from '../modele';
import { batisAutour, meublesDeMaison, meublesDehorsAutour, objetsAutour, tracesAutour } from '../modele/index-spatial';
import { contient, projeter, rectangle } from '../modele/geometrie';
import { estMeubleMural } from '../modele/muraux';
import { rayonGenant, segmentsTrace } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import { estDebout, estFait } from './bati';
import type { Activite, Personne } from './contrat';
import { TAS } from './donnees/travaux';
import { type Grille, caseLibre, coince, coutCase, coutEn, ecartAuMur, enclosDe, grilleDe, pointCase, porteProche, voieLibre } from './grille';
import { type Monde, estVide, grille, memoireDe, mettre } from './monde';

/** Où l'on peut poser un tas, et ce qu'on fait de celui qu'un mur est venu prendre : jamais un tas hors d'atteinte ne doit arrêter le travail. */

/** On prend dans un tas à cette distance (m), comme `abordStock`. */
const PORTEE = 1.25;
const vus = new WeakMap<Grille, Map<string, readonly number[] | null>>();
/** Ce qui entoure un tas quand on ne peut pas en sortir ; vide : pas une case où se tenir ; null : on y vient de partout. Gardé tant que rien n'est bâti. */
function prison(g: Grille, p: Vec): readonly number[] | null {
  let m = vus.get(g);
  if (!m) vus.set(g, (m = new Map()));
  const cle = `${p.x},${p.y}`;
  const connu = m.get(cle);
  if (connu !== undefined) return connu;
  let r: readonly number[] | null = [];
  for (let y = Math.floor(p.y - PORTEE); y <= p.y + PORTEE && r; y++) for (let x = Math.floor(p.x - PORTEE); x <= p.x + PORTEE && r; x++) {
    if (!coutCase(g, x, y)) continue;
    const q = pointCase(g, x, y);
    if (Math.hypot(q.x - p.x, q.y - p.y) > PORTEE || !voieLibre(g, q, p)) continue;
    const clos = enclosDe(g, y * g.cote + x);
    r = clos ? [...r, ...clos] : null;
  }
  m.set(cle, r);
  return r;
}
/** Vient-on à ce tas de partout, sans avoir à regarder où sont les gens ? */
export const deToutesParts = (m: Pick<Monde, 'etat' | 'labours'>, p: Vec & { etage?: number }): boolean => p.etage === undefined && prison(grille(m as Monde), p) === null;
/** Quelqu'un peut-il aller prendre dans ce tas ? */
export function tasAtteignable(m: Pick<Monde, 'etat' | 'labours'> & { sim: Pick<Monde['sim'], 'personnes'> }, p: Vec & { etage?: number }): boolean {
  // Sous le premier étage, tout ce qui est ouvert se rejoint par les échelles.
  if (p.etage !== undefined) return coutEn(grilleDe(m.etat, m.labours, p.etage), p) > 0;
  const g = grille(m as Monde);
  const r = prison(g, p);
  return r === null || (r.length > 0 && m.sim.personnes.some((q) => r.includes(Math.floor(q.y) * g.cote + Math.floor(q.x))));
}
/** Sur l'emprise d'un mur à venir, d'une maison en chantier, d'une clôture tracée ou d'un objet à bâtir. */
export function surUnOuvrage(etat: EtatJeu, p: Vec): boolean {
  const b = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  const bord = (l: readonly Vec[]): number => Math.min(...l.map((a, i) => projeter(p, a, l[(i + 1) % l.length]!).d));
  const enChantier = (id: string): boolean => !!etat.simulation?.chantiers.some((c) => c.id === id);
  if (batisAutour(etat, b, 2).some((h) => {
    const l = contoursMonde(h);
    const ouvert = !estDebout(etat, h) || enChantier(h.id);
    return l.some((c) => bord(c) < (ouvert ? 0.9 : 0.4)) || (ouvert && l.some((c) => contient(c, p)));
  })) return true;
  if (tracesAutour(etat, b).some((t) => segmentsTrace(t).some(([a, c]) => projeter(p, a, c).d < 0.6))) return true;
  return objetsAutour(etat, b).some((e) => !estFait(etat, e.id) && Math.hypot(e.x - p.x, e.y - p.y) < rayonGenant(e) + 0.3);
}
/** Ce qu'un tas laisse libre autour de lui (m) : jusqu'à l'axe d'un mur, jusqu'au bord d'un meuble, jusqu'au milieu d'une porte. */
interface Marges { mur: number; meuble: number; porte: number }
/** Au large ; assez pour un tas ordinaire ; et en deçà de quoi un tas déjà là se trouve vraiment dessus. */
const LARGE: Marges = { mur: 1.15, meuble: 1.15, porte: 1.3 };
const ASSEZ: Marges = { mur: 0.75, meuble: 0.6, porte: 1 };
/** L'établi, deux mètres de long. */
const ETABLI: Marges = { mur: 1.25, meuble: 1, porte: 1.4 };
const DESSUS: Marges = { mur: 0.35, meuble: 0.3, porte: 0.5 };
/** Un tapis se laisse couvrir, un lustre pend, un trophée est au mur. */
const prendLeSol = (x: EtatJeu['meubles'][number]): boolean => x.type !== 'tapis' && !PEAUX_AU_SOL.has(x.type) && !MEUBLES[x.type]?.suspendu && !estMeubleMural(x);
/** Un tas posé là mordrait-il sur un meuble (fait ou à faire), sur le mur d'une maison ou dans une porte ? */
export function surUnMeubleOuUnMur(etat: EtatJeu, g: Grille, p: Vec, { mur, meuble, porte }: Marges = ASSEZ): boolean {
  const b = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  const bord = (l: readonly Vec[]): number => Math.min(...l.map((a, i) => projeter(p, a, l[(i + 1) % l.length]!).d));
  const pris = (x: EtatJeu['meubles'][number]): boolean => {
    if (!prendLeSol(x)) return false;
    const q = poseMonde(etat, x);
    const t = tailleMeuble(x);
    if (Math.hypot(q.x - p.x, q.y - p.y) > Math.hypot(t.l, t.h) / 2 + meuble) return false;
    const forme = rectangle(q.x, q.y, t.l, t.h, q.angle);
    return contient(forme, p) || bord(forme) < meuble;
  };
  if (batisAutour(etat, b, 2).some((h) => contoursMonde(h).some((c) => bord(c) < mur) || meublesDeMaison(etat, h.id).some(pris))) return true;
  return porteProche(g, p, porte) !== null || meublesDehorsAutour(etat, b).some((x) => x.maisonId === null && pris(x));
}
/** La place la plus proche où un tas ne gêne rien et reste à portée de tous. Lui-même si l'endroit convient. */
export function placeDuTas(m: Monde, p: Vec, etage?: number): Vec {
  if (etage !== undefined) { const g = grilleDe(m.etat, m.labours, etage); return coutEn(g, p) > 0 ? p : (caseLibre(g, p) ?? p); }
  const g = grille(m);
  if (coutEn(g, p) > 0 && !surUnOuvrage(m.etat, p) && ecartAuMur(g, p) >= DESSUS.mur && !surUnMeubleOuUnMur(m.etat, g, p)) return p;
  // Le tas commencé à côté la dernière fois : poignée après poignée, une récolte n'en sème pas un nouveau à chaque minute.
  const commence = m.sim.stocks.filter((s) => s.genre === 'sol' && !s.baluchon && !s.charrette && s.etage === undefined && Math.hypot(s.x - p.x, s.y - p.y) <= TAS.loin && coutEn(g, s) > 0 && voieLibre(g, p, s) && !surUnOuvrage(m.etat, s) && !surUnMeubleOuUnMur(m.etat, g, s))
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  return commence ? { x: commence.x, y: commence.y } : (ailleurs(m, p) ?? p);
}
/** Au plus près, et du même côté des murs : d'abord au large tout près, puis partout où un tas tient. */
export function ailleurs(m: Monde, p: Vec, dehors = false): Vec | null {
  const g = grille(m);
  // Dans un lieu clos, le tas reste avec ceux qui y sont ; `dehors` : personne n'y est, il faut l'en sortir.
  const clos = !dehors && coutEn(g, p) > 0 && !!prison(g, p)?.length;
  for (const [marges, rayon, memeCote] of [[LARGE, 2.5, true], [ASSEZ, 6, true], [ASSEZ, 25, false]] as const) {
    let secours: Vec | null = null;
    for (let r = 0.5; r <= rayon; r += r < 6 ? 0.5 : 1) for (let i = 0; i < 16; i++) {
      const a = ((i % 4) * Math.PI) / 2 + (Math.floor(i / 4) * Math.PI) / 8;
      const q = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
      if (!coutEn(g, q) || coince(g, q, 0.5) || surUnOuvrage(m.etat, q) || (memeCote && !voieLibre(g, p, q)) || surUnMeubleOuUnMur(m.etat, g, q, marges)) continue;
      if (prison(g, q) !== null && !(clos && memeCote && prison(g, q)!.length)) continue;
      if (!m.sim.stocks.some((s) => Math.hypot(s.x - q.x, s.y - q.y) < TAS.ecart * 0.75)) return q;
      secours ??= q;
    }
    if (secours) return secours;
  }
  return null;
}
const dessus = new WeakMap<Grille, { de: readonly unknown[]; vus: Map<string, boolean> }>();
/** Ce tas est-il sur un lit, une table, un mur ou dans une porte ? Gardé tant que rien n'est bâti ni posé. */
function malPose(m: Monde, s: Vec): boolean {
  const { maisons, meubles, enceintes } = m.etat;
  const g = grille(m);
  let k = dessus.get(g);
  if (!k || k.de[0] !== maisons || k.de[1] !== meubles || k.de[2] !== enceintes) dessus.set(g, (k = { de: [maisons, meubles, enceintes], vus: new Map() }));
  const cle = `${s.x},${s.y}`;
  let r = k.vus.get(cle);
  // Sans meilleure place, il reste là : il sert quand même.
  if (r === undefined) k.vus.set(cle, (r = surUnMeubleOuUnMur(m.etat, g, s, DESSUS)));
  return r;
}
/** Cette occupation est-elle de porter un sac ailleurs ? (Porter d'une réserve à l'autre nomme une ressource, poser un meuble a une clé.) */
export const porteUnSac = (a: Pick<Activite, 'genre' | 'de' | 'lieu' | 'cle' | 'ressource'>): boolean => a.genre === 'porter' && a.lieu !== undefined && a.de !== undefined && a.cle === undefined && a.ressource === undefined;
/** L'identifiant du sac qu'il a sur l'épaule. */
export const sacPorte = (p: Pick<Personne, 'activite'>): string | undefined => (porteUnSac(p.activite) && p.activite.etape === 'livrer' ? p.activite.de : undefined);

/** Un tas emmuré, ou pris sous un mur ou un objet : le voilà remis à côté, et on le dit. Posé sur un meuble, il descend à côté, sans un mot : `meubles`, à l'ouverture et à minutes fixes seulement (`temps.ts`), pour que la partie soit la même quel que soit le découpage du temps. */
export function degagerLesTas(m: Monde, meubles = false): void {
  if (m.sim.seulement === 'deplacements') return;
  for (const [i, s] of m.sim.stocks.entries()) {
    if (s.genre !== 'sol' || s.charrette || (estVide(s.contenu) && !s.baluchon) || (s.baluchon && m.sim.personnes.some((p) => sacPorte(p) === s.id))) continue;
    const perdu = !tasAtteignable(m, s);
    if (!perdu && (!meubles || s.etage !== undefined || !malPose(m, s))) continue;
    const dessous = s.etage === undefined ? null : caseLibre(grilleDe(m.etat, m.labours, s.etage), s);
    const la = dessous ?? ailleurs(m, s, perdu);
    if (!la) continue;
    // Son étage n'existe plus : il remonte.
    const { etage: _etage, ...dehors } = s;
    mettre(m.sim.stocks, i, { ...(dessous ? s : dehors), x: la.x, y: la.y });
    if (perdu) m.sim.tasDegage = { pas: m.sim.pas, x: la.x, y: la.y };
    const { [s.id]: _tas, [`g:${s.id}`]: _rangement, ...reste } = m.sim.inaccessibles;
    m.sim.inaccessibles = reste;
  }
}

// ───────────── Les matériaux d'un chantier, à montrer ─────────────

const vusAuChantier = memoireDe<object, Map<string, readonly Vec[]>>();
/**
 * Où montrer ce qu'un chantier a reçu, et son établi : chaque chose à la place voulue, ou au plus près, du même côté des murs que le chantier, sans mordre
 * sur un meuble, un mur, une porte, ni sur une autre (`large` : il lui faut deux mètres). Rien n'est changé dans la partie. Sans place du tout, la place voulue.
 */
export function depotsDuChantier(etat: EtatJeu, c: Vec, voulues: readonly (Vec & { large?: true })[]): readonly Vec[] {
  const g = grilleDe(etat);
  const tas = (etat.simulation?.stocks ?? []).filter((s) => s.genre === 'sol' && s.etage === undefined && Math.hypot(s.x - c.x, s.y - c.y) < 8);
  const connus = vusAuChantier(g, [etat.maisons, etat.meubles, etat.enceintes, etat.exterieurs, etat.traces, etat.simulation?.faits], () => new Map());
  const cle = [c, ...voulues, null, ...tas].map((p) => (p ? `${p.x},${p.y}` : '')).join(';');
  const connu = connus.get(cle);
  if (connu) return connu;
  const poses: Vec[] = [];
  const convient = (q: Vec, marges: Marges, ecart: number): boolean =>
    coutEn(g, q) > 0 && !coince(g, q, 0.35) && voieLibre(g, c, q) && !surUnOuvrage(etat, q) && !surUnMeubleOuUnMur(etat, g, q, marges) && ![...poses, ...tas].some((p) => Math.hypot(p.x - q.x, p.y - q.y) < ecart);
  const chercher = (p: Vec & { large?: true }): Vec => {
    for (const [marges, ecart] of [...(p.large ? [[ETABLI, 1.6] as const] : []), [LARGE, 1.4] as const, [ASSEZ, 1.4] as const, [ASSEZ, 0.9] as const, [DESSUS, 0.6] as const]) for (let r = 0; r <= (marges === LARGE ? 2.5 : 5); r += 0.25) for (let i = 0; i < (r ? 16 : 1); i++) {
      const q = { x: p.x + Math.cos((i * Math.PI) / 8) * r, y: p.y + Math.sin((i * Math.PI) / 8) * r };
      if (convient(q, marges, ecart)) return q;
    }
    return p;
  };
  for (const p of voulues) poses.push(chercher(p));
  connus.set(cle, poses);
  return poses;
}
