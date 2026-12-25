import { projeter } from '../modele/geometrie';
import { croise } from '../modele/murs-monde';
import type { Vec } from '../rendu/contrat';
import { FRANCHISSEMENT } from '../rendu/personnages/poses';
import { type Grille, coutEn, cloturesBasses, voieLibre } from './grille';

/**
 * Passer par-dessus une clôture basse. Le chemin la coupe d'équerre, par un trait droit de `FRANCHISSEMENT` mètres dont elle est le milieu.
 * Ce trait se reconnaît à sa seule forme : rien de plus à garder en mémoire, et le geste reprend au même point après un rechargement.
 */
const DEMI = FRANCHISSEMENT / 2;
const JEU = 0.04;
/** Combien de fois plus lent que la marche : le geste se fait à 0,6 m/s environ. */
export const LENTEUR_ENJAMBER = 2.5;

const sur = (a: Vec, b: Vec, d: number): Vec => {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: a.x + ((b.x - a.x) * d) / l, y: a.y + ((b.y - a.y) * d) / l };
};
/** Où un trait coupe une clôture basse, et laquelle : la première rencontrée. `bord` : passer au ras de son bout compte aussi (m). */
function coupe(g: Grille, a: Vec, b: Vec, bord = 0): { x: Vec; mur: readonly [Vec, Vec]; d: number } | null {
  let r: ReturnType<typeof coupe> = null;
  for (const mur of cloturesBasses(g, a, b)) {
    const [c, e] = bord ? [sur(mur[0], mur[1], -bord), sur(mur[1], mur[0], -bord)] : mur;
    if (!croise(a, b, c, e)) continue;
    const [ux, uy, vx, vy] = [b.x - a.x, b.y - a.y, e.x - c.x, e.y - c.y];
    const t = ((c.x - a.x) * vy - (c.y - a.y) * vx) / (ux * vy - uy * vx);
    const x = { x: a.x + ux * t, y: a.y + uy * t };
    const d = Math.hypot(x.x - a.x, x.y - a.y);
    if (!r || d < r.d) r = { x, mur: [c, e], d };
  }
  return r;
}

const estPassage = (g: Grille, a: Vec, b: Vec): boolean => {
  const c = coupe(g, a, b);
  return !!c && Math.abs(c.d - DEMI) < JEU;
};
/** Mètres faits au-delà de la clôture que l'on est en train d'enjamber (négatif avant elle) ; `null` si l'on marche. `vers`, `apres` : les deux prochains points du chemin. */
export function depasse(g: Grille, ici: Vec, vers: Vec | undefined, apres?: Vec): number | null {
  if (!vers) return null;
  const reste = Math.hypot(vers.x - ici.x, vers.y - ici.y);
  if (reste < 1e-6 || reste > FRANCHISSEMENT + 1e-6) return null;
  // Trop près de la clôture, on recule d'abord pour prendre son élan : ce n'est pas encore le geste.
  return estPassage(g, sur(vers, ici, FRANCHISSEMENT), vers) && !(apres && Math.abs(Math.hypot(apres.x - vers.x, apres.y - vers.y) - FRANCHISSEMENT) < 1e-6 && estPassage(g, vers, apres)) ? DEMI - reste : null;
}

/** Le même chemin, où chaque clôture basse se passe d'équerre. Là où la place manque, le trait reste ce qu'il était. */
export function enjamberDroit(g: Grille, depart: Vec, points: readonly Vec[]): Vec[] {
  const libre = (a: Vec, b: Vec): boolean => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.25);
    for (let i = 0; i <= n; i++) if (!coutEn(g, { x: a.x + ((b.x - a.x) * i) / (n || 1), y: a.y + ((b.y - a.y) * i) / (n || 1) })) return false;
    return voieLibre(g, a, b, true, true);
  };
  const r: Vec[] = [];
  let a = depart;
  for (const b of points) {
    for (let tours = 0; tours < 8; tours++) {
      // En plein sur le poteau d'un angle : c'est aussi la franchir.
      const c = coupe(g, a, b, 0.03);
      if (!c) break;
      const [p, q] = c.mur;
      const long = Math.hypot(q.x - p.x, q.y - p.y);
      const t = { x: (q.x - p.x) / long, y: (q.y - p.y) / long };
      const sens = (b.x - a.x) * -t.y + (b.y - a.y) * t.x > 0 ? 1 : -1;
      const n = { x: -t.y * sens, y: t.x * sens };
      let passage: [Vec, Vec] | null = null;
      for (const e of [0, 0.3, -0.3, 0.6, -0.6, 1, -1]) {
        const x = { x: c.x.x + t.x * e, y: c.x.y + t.y * e };
        const [u, v] = [{ x: x.x - n.x * DEMI, y: x.y - n.y * DEMI }, { x: x.x + n.x * DEMI, y: x.y + n.y * DEMI }];
        // Une seule clôture à la fois, et rien d'autre à franchir pour venir s'y placer.
        const seule = coupe(g, u, v);
        if (!seule || Math.abs(seule.d - DEMI) > JEU / 2 || coupe(g, sur(u, v, seule.d + 0.02), v) || !libre(u, v) || !libre(a, u) || coupe(g, a, u) || !libre(v, b)) continue;
        passage = [u, v];
        break;
      }
      if (!passage) break;
      // Déjà engagé dessus : on ne recule pas pour reprendre son élan.
      // Inutile de frôler la clôture avant de la prendre d'équerre.
      while (r.length && Math.hypot(r[r.length - 1]!.x - passage[0].x, r[r.length - 1]!.y - passage[0].y) < FRANCHISSEMENT && !estPassage(g, r[r.length - 2] ?? depart, r[r.length - 1]!)) {
        const avant = r[r.length - 2] ?? depart;
        if (!libre(avant, passage[0]) || coupe(g, avant, passage[0], 0.03)) break;
        r.pop();
        a = avant;
      }
      if (projeter(a, passage[0], passage[1]).d > 0.05) r.push(passage[0]);
      r.push(passage[1]);
      a = passage[1];
    }
    if (Math.hypot(b.x - a.x, b.y - a.y) > 1e-6 || !r.length) r.push(b);
    a = b;
  }
  return r;
}
