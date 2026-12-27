import { type EtatJeu } from '../jeu/contrat';
import { contoursMonde } from '../modele';
import { batisAutour, objetsAutour, tracesAutour } from '../modele/index-spatial';
import { contient, projeter } from '../modele/geometrie';
import { rayonGenant, segmentsTrace } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import { estDebout, estFait } from './bati';
import { TAS } from './donnees/travaux';
import { type Grille, caseLibre, coince, coutCase, coutEn, enclosDe, grilleDe, pointCase, voieLibre } from './grille';
import { type Monde, estVide, grille, mettre } from './monde';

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
/** La place la plus proche où un tas ne gêne rien et reste à portée de tous. Lui-même si l'endroit convient. */
export function placeDuTas(m: Monde, p: Vec, etage?: number): Vec {
  if (etage !== undefined) { const g = grilleDe(m.etat, m.labours, etage); return coutEn(g, p) > 0 ? p : (caseLibre(g, p) ?? p); }
  const g = grille(m);
  if (coutEn(g, p) > 0 && !surUnOuvrage(m.etat, p)) return p;
  return ailleurs(m, p) ?? p;
}
function ailleurs(m: Monde, p: Vec): Vec | null {
  const g = grille(m);
  let secours: Vec | null = null;
  for (let r = 0.5; r <= 25; r += r < 6 ? 0.5 : 1) for (let i = 0; i < 16; i++) {
    const a = ((i % 4) * Math.PI) / 2 + (Math.floor(i / 4) * Math.PI) / 8;
    const q = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
    if (!coutEn(g, q) || coince(g, q, 0.5) || surUnOuvrage(m.etat, q) || prison(g, q) !== null) continue;
    if (!m.sim.stocks.some((s) => Math.hypot(s.x - q.x, s.y - q.y) < TAS.ecart * 0.75)) return q;
    secours ??= q;
  }
  return secours;
}
/** Un tas emmuré, ou pris sous un mur ou un objet : le voilà remis à côté, et on le dit. */
export function degagerLesTas(m: Monde): void {
  if (m.sim.seulement === 'deplacements') return;
  for (const [i, s] of m.sim.stocks.entries()) {
    if (s.genre !== 'sol' || s.charrette || (estVide(s.contenu) && !s.baluchon) || tasAtteignable(m, s)) continue;
    const dessous = s.etage === undefined ? null : caseLibre(grilleDe(m.etat, m.labours, s.etage), s);
    const la = dessous ?? ailleurs(m, s);
    if (!la) continue;
    // Son étage n'existe plus : il remonte.
    const { etage: _etage, ...dehors } = s;
    mettre(m.sim.stocks, i, { ...(dessous ? s : dehors), x: la.x, y: la.y });
    m.sim.tasDegage = { pas: m.sim.pas, x: la.x, y: la.y };
    const { [s.id]: _tas, [`g:${s.id}`]: _rangement, ...reste } = m.sim.inaccessibles;
    m.sim.inaccessibles = reste;
  }
}
