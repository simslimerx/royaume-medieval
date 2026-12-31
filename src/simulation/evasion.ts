import { type PlanMaison, contoursMonde, pieceSous } from '../modele';
import { contient, versMonde } from '../modele/geometrie';
import { batisAutour } from '../modele/index-spatial';
import { placerOuvertures } from '../modele/plan';
import type { Vec } from '../rendu/contrat';
import { aSesOuvertures } from './bati';
import { lieuClos } from './chemin';
import type { Personne } from './contrat';
import { EVASION } from './donnees/besoins';
import { type Grille, auSecSelonCarte, caseVisible, coutCase, pointCase } from './grille';
import { type Monde, grille } from './monde';

/**
 * Personne ne reste emmuré (décision du créateur) : enfermé, il sort par la fenêtre ; sans fenêtre, il ouvre le mur, ou la haie, et le refait derrière lui.
 * Rien n'en paraît dans le plan ni dans les comptes : le mur ne quitte jamais ce qui est bâti, ce qu'on en ôte sert à le refaire. Cela ne coûte que du temps.
 * Sous terre, rien de cela : l'échelle est le seul chemin. Ni l'eau ni la roche ne s'ouvrent.
 */
export type ParOu = 'fenetre' | 'mur' | 'haie';
export interface Issue { par: ParOu; heures: number; dedans: Vec; dehors: Vec }

/** Tout l'endroit d'où il ne peut pas sortir, même par une porte tenue fermée ou par-dessus une clôture basse ; null : il en sort. */
export function prison(m: Monde, p: Vec): ReadonlySet<number> | null {
  const g = grille(m);
  const c = caseVisible(g, p, 1);
  return c && lieuClos(g, c.y * g.cote + c.x, () => true, { gues: true, enjambe: true });
}
const dansLaPrison = (g: Grille, clos: ReadonlySet<number>, p: Vec): boolean => { const c = caseVisible(g, p, 1); return !!c && clos.has(c.y * g.cote + c.x); };
/** Ce lieu est-il avec lui, dedans ? */
export const avecLui = (m: Monde, clos: ReadonlySet<number>, la: Vec): boolean => dansLaPrison(grille(m), clos, la);

export function issue(m: Monde, p: Personne, clos: ReadonlySet<number>): Issue | null {
  const g = grille(m);
  const loin = (q: Vec): number => Math.hypot(q.x - p.x, q.y - p.y);
  const cases = [...clos].map((k) => ({ x: k % g.cote, y: Math.floor(k / g.cote) }));
  const boite = { x0: Math.min(...cases.map((c) => c.x)) - 2, y0: Math.min(...cases.map((c) => c.y)) - 2, x1: Math.max(...cases.map((c) => c.x)) + 3, y1: Math.max(...cases.map((c) => c.y)) + 3 };
  const maisons = batisAutour(m.etat, boite, 1);
  const libre = (x: number, y: number): boolean => coutCase(g, x, y) > 0 && !clos.has(y * g.cote + x);
  let mieux: Issue | null = null;
  const garder = (i: Issue): void => { if (!mieux || loin(i.dedans) < loin(mieux.dedans)) mieux = i; };
  for (const h of maisons) {
    if (!aSesOuvertures(m.etat, h, 'fenetre')) continue;
    const o = versMonde(h, { x: 0, y: 0 });
    for (const f of placerOuvertures(h)) {
      if (f.ouverture.type !== 'fenetre') continue;
      const [c, n] = [versMonde(h, f.centre), versMonde(h, f.segment.normale)];
      const cote = (s: number): { x: number; y: number } | null => caseVisible(g, { x: c.x + (n.x - o.x) * s * 0.6, y: c.y + (n.y - o.y) * s * 0.6 }, 1);
      for (const s of [1, -1]) {
        const [a, b] = [cote(s), cote(-s)];
        if (a && b && clos.has(a.y * g.cote + a.x) && libre(b.x, b.y)) garder({ par: 'fenetre', heures: EVASION.fenetre, dedans: pointCase(g, a.x, a.y), dehors: pointCase(g, b.x, b.y) });
      }
    }
  }
  if (mieux) return mieux;
  // Pas de fenêtre : au plus près, là où il n'y a que l'épaisseur d'un mur, d'une haie ou d'une chose posée.
  for (const portee of [1, 2]) {
    for (const c of cases) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [x, y] = [c.x + dx * portee, c.y + dy * portee];
      if (!libre(x, y) || (portee > 1 && !auSecSelonCarte(g, c.x + dx, c.y + dy))) continue;
      const [dedans, dehors] = [pointCase(g, c.x, c.y), pointCase(g, x, y)];
      const h = murDe(maisons, dedans, dehors);
      garder({ par: h ? 'mur' : 'haie', heures: h ? (enPierre(m, h, dedans, dehors) ? EVASION.pierre : EVASION.mur) : EVASION.haie, dedans, dehors });
    }
    if (mieux) return mieux;
  }
  return null;
}
const sousLeToit = (h: PlanMaison, p: Vec): boolean => contoursMonde(h).some((c) => contient(c, p));
/** La maison dont un mur les sépare ; à défaut : une haie, une clôture. */
const murDe = (maisons: readonly PlanMaison[], a: Vec, b: Vec): PlanMaison | undefined => maisons.find((h) => sousLeToit(h, a) !== sousLeToit(h, b) || (!h.pieces.length && !!h.murs?.length));
const enPierre = (m: Monde, h: PlanMaison, a: Vec, b: Vec): boolean => {
  const piece = pieceSous(m.etat, a)?.piece ?? pieceSous(m.etat, b)?.piece;
  return EVASION.dures.includes(piece?.mur ?? h.murs?.[0]?.materiau ?? '');
};
/** Il a ouvert un mur de cette maison, et ne l'a pas encore refermé : le froid y entre comme par une porte. */
export const murOuvert = (m: Pick<Monde, 'sim' | 'etat'>, maisonId: string): boolean =>
  m.sim.personnes.some((p) => p.activite.genre === 'se_frayer' && p.activite.etape === 'faire' && p.activite.par === 'mur' && pieceSous(m.etat, p)?.maison.id === maisonId);
/** Ce que dit l'alerte une fois qu'il est dehors. */
export const SORTI: Readonly<Record<ParOu, string>> = { fenetre: 'par la fenêtre', mur: 'en ouvrant le mur', haie: 'en ouvrant la clôture' };
