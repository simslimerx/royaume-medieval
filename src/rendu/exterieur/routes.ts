import type { ObjetScene, Vec } from '../contrat';
import { ajouter } from '../encre';
import { PALETTE } from '../palette';
import { type Carrefour, creerCarrefour } from './carrefours';
import type { DemandeTrace, DessinTrace } from './registre';
import { type Axe, axeDe, decale, indiceA, morceaux } from './routes-geometrie';
import { type Route, accotement, bordure, decrireRoute, enneigerChaussee, gravillons, peindreBordure, peindreFond, peindreGalets, peindrePassage, peindrePaves, peindreTouffes } from './routes-matieres';
import { etatDe } from './saisons';

/**
 * Routes : terre battue, gravier, pavés.
 *
 * Chaque route est peinte en deux couches, ses BORDS (`sol`) puis sa CHAUSSÉE (`plancher`, ou `tapis` pour les pavés).
 * Toutes les chaussées passent donc par-dessus tous les bords : au croisement, la bordure s'ouvre d'elle-même.
 * Là où une autre route approche (`voisins`), la chaussée est peinte par `carrefours.ts`, qui mêle les deux matières.
 */

type Ctx = CanvasRenderingContext2D;

export { adoucirTrace } from './routes-geometrie';

/** Découpe : seulement ce qui longe les points `de` à `a` de l'axe. `marge` (m) aux deux coupes. */
function lelong(ctx: Ctx, axe: Axe, plages: readonly (readonly [number, number])[], large: number, marge: number): void {
  const n = axe.pts.length - 1;
  ctx.beginPath();
  for (const [de, a] of plages) {
    const pousser = (pts: Vec[], i: number, sens: number): Vec[] => {
      // Au bout de la route, on laisse toute la place à l'arrondi.
      const d = (i === 0 || i === n) && !axe.ferme ? large : marge;
      const m = axe.normales[i]!;
      return pts.map((p) => ({ x: p.x + m.y * d * sens, y: p.y - m.x * d * sens }));
    };
    const [g, d] = [1, -1].map((s) => {
      const l = decale(axe, () => s * large, de, a);
      return [...pousser([l[0]!], de, -1), ...l, ...pousser([l[l.length - 1]!], a, 1)];
    }) as [Vec[], Vec[]];
    ajouter(ctx, [...g, ...d.reverse()]);
  }
  ctx.clip();
}

/** Les mêmes points de l'axe, plus au moins `d` mètres de chaque côté. */
function elargir(axe: Axe, [de, a]: readonly [number, number], d: number): [number, number] {
  const pas = (i: number): number => Math.hypot(axe.pts[i + 1]!.x - axe.pts[i]!.x, axe.pts[i + 1]!.y - axe.pts[i]!.y);
  for (let l = 0; de > 0 && l < d; de--) l += pas(de - 1);
  for (let l = 0; a < axe.pts.length - 1 && l < d; a++) l += pas(a);
  return [de, a];
}

const creerRoute = (d: DemandeTrace): ObjetScene[] => {
  const axe = axeDe(d, d.fiche.largeur);
  const carrefour: Carrefour | null = d.voisins?.length ? creerCarrefour(d, axe) : null;
  const r: Route = carrefour?.route ?? decrireRoute(d.type, axe, d.fiche.largeur, d.graine, d.modele);
  const { w } = r;
  const libre = (de: number, a: number): boolean => !carrefour || carrefour.libres.some(([u, v]) => u <= a && v >= de);
  const polys = morceaux(r.axe, w - r.retrait, r.ondule).filter((_, k) => libre(k * 20, k * 20 + 30));
  const rives = r.rang === 1 ? bordure(r.axe, w - 0.26, 0.2, 0.36, d.graine, false) : r.rang === 2 ? bordure(r.axe, w - 0.27, 0.25, 0.72, d.graine, true) : [];
  const troncon: [number, number] | null = d.portion ? [indiceA(axe, d.portion.debut), indiceA(axe, d.portion.fin)] : null;
  if (troncon && troncon[1] <= troncon[0]) return [];
  // Une rue de cent mètres a des dizaines de milliers de cailloux : un tronçon ne prépare que les siens, un peu au-delà de la coupe.
  const [de, a] = troncon ? elargir(r.axe, troncon, 1) : [0, Infinity];
  const galets = r.rang === 1 ? gravillons(r.axe, w - 0.24, (i) => i >= de && i <= a && libre(i, i)) : [];

  const bords = (ctx: Ctx, etat: ReturnType<typeof etatDe>, nuit: number): void => {
    carrefour?.couper(ctx);
    accotement(ctx, r.axe, w, r.rang ? PALETTE.terre : r.teinte, d.graine, etat, nuit, r.rang < 2);
    if (rives.length) peindreBordure(ctx, rives, r.rive, etat, nuit);
  };
  const seule = (ctx: Ctx, etat: ReturnType<typeof etatDe>, nuit: number): void => {
    for (const p of polys) (r.rang === 2 ? peindrePaves : peindreFond)(ctx, p, r);
    if (galets.length) peindreGalets(ctx, galets, r.teinte);
    peindrePassage(ctx, r);
    peindreTouffes(ctx, r.touffes, etat);
    enneigerChaussee(ctx, polys, r.nids, r.epNids, etat, nuit);
  };
  const chaussee = (ctx: Ctx, etat: ReturnType<typeof etatDe>, nuit: number): void => {
    if (!carrefour) return seule(ctx, etat, nuit);
    if (carrefour.libres.length) {
      ctx.save();
      lelong(ctx, r.axe, carrefour.libres, w + 1.5, 0);
      seule(ctx, etat, nuit);
      ctx.restore();
    }
    carrefour.peindre(ctx, etat, nuit, troncon);
  };
  return ([['sol', bords], [r.rang === 2 ? 'tapis' : 'plancher', chaussee]] as const).map(([couche, f]) => ({
    couche,
    dessiner(ctx, env) {
      const etat = etatDe(env);
      ctx.save();
      ctx.lineCap = ctx.lineJoin = 'round';
      // Un pixel de recouvrement : les portions voisines y peignent la même chose.
      if (troncon) lelong(ctx, r.axe, [troncon], w + 1.5, 1.3 / env.pxParM);
      f(ctx, etat, etat ? env.nuit : 0);
      ctx.restore();
    },
  }));
};

export const routeTerre: DessinTrace = creerRoute;
export const routeGravier: DessinTrace = creerRoute;
export const routePavee: DessinTrace = creerRoute;
