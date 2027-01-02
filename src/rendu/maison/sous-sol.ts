import { type PlanMaison, contoursExterieurs, segmentsMur } from '../../modele/plan';
import { contient, versMonde } from '../../modele/geometrie';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, contourEncre, polygoneEncre, tracer } from '../encre';
import { boite, decaler, ovale, rectangle } from '../formes';
import { PALETTE, alpha } from '../palette';
import { terreBattue } from '../textures';
import { ombreContact, ombreInterne } from '../volume';
import { dessinerPoteau } from './murs';

/**
 * Sous la terre : le trou que l'on creuse, carré par carré, la terre autour des murs, et les poteaux des grandes pièces. Tout est dans les axes du pays,
 * l'origine au coin de la maison.
 */
export interface TrouVu {
  /** Le coin de chaque mètre carré ouvert. */
  readonly ouverts: readonly Vec[];
  /** Celui que l'on attaque, et sa part faite (0 à 1). */
  readonly attaque?: Vec & { readonly part: number };
}
type Ctx = CanvasRenderingContext2D;
const DUR = '#4a3222';
const FOND = '#a07a4e';
const objet = (couche: ObjetScene['couche'], dessiner: (c: Ctx) => void): ObjetScene => ({ couche, dessiner });
const chemin = (c: Ctx, l: readonly (readonly Vec[])[]): void => { c.beginPath(); for (const q of l) { q.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); } };
/** Un mètre carré ouvert : il mord un peu sur ses voisins, et son bord n'est jamais droit, comme de la vraie terre. */
const carre = (q: Vec, part: number, plus = 0): Vec[] => { const r = 0.12 + 0.62 * part + plus; return ovale(q.x + 0.5, q.y + 0.5, r, r, 3 + Math.floor(hacher(q.x, q.y, 5) * 90), 0.14, 0, 22); };

/** La zone choisie, encore pleine de terre, et le trou qui s'y forme. */
export function creerTrou(plan: PlanMaison, { ouverts, attaque }: TrouVu): ObjetScene[] {
  const zones = plan.pieces.map((p) => p.contour.map((q) => versMonde(plan, q)));
  const tous = [...ouverts.map((q) => ({ q, part: 1 })), ...(attaque ? [{ q: attaque, part: Math.ceil(attaque.part * 5) / 5 }] : [])];
  const la = new Set(ouverts.map((q) => `${q.x},${q.y}`));
  return [objet('sol', (c) => {
    c.save();
    c.lineJoin = c.lineCap = 'round';
    for (const [i, z] of zones.entries()) {
      terreBattue(c, z, { teinte: DUR, graine: 9 + i });
      const b = boite(z);
      c.save(); tracer(c, z); c.clip();
      for (let k = 0; k < (b.x1 - b.x0) * (b.y1 - b.y0) * 1.7; k++) {
        const [a, d, r] = [hacher(i, k, 1), hacher(i, k, 2), 0.06 + 0.1 * hacher(i, k, 3)];
        polygoneEncre(c, ovale(b.x0 + a * (b.x1 - b.x0), b.y0 + d * (b.y1 - b.y0), r * 1.2, r, k, 0.2, 0, 12), k % 3 ? '#77634f' : '#8d8478', { ep: TRAIT.fin, graine: k });
      }
      c.restore();
    }
    if (tous.length) {
      c.save();
      chemin(c, zones); c.clip();
      // Le bord de la terre, puis le fond, et l'ombre de la paroi qui y tombe.
      for (const [plus, teinte] of [[0.08, PALETTE.encre], [0.045, '#7a5736']] as const) { c.fillStyle = teinte; for (const { q, part } of tous) { chemin(c, [carre(q, part, plus)]); c.fill(); } }
      chemin(c, tous.map(({ q, part }) => carre(q, part)));
      c.clip();
      for (const z of zones) terreBattue(c, z, { teinte: FOND, graine: 4 });
      // Chaque carré encore plein jette son ombre ronde sur le fond : elles se fondent l'une dans l'autre, sans une arête.
      const pleins = new Map(tous.flatMap(({ q }) => [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [`${q.x + dx},${q.y + dy}`, { x: q.x + dx, y: q.y + dy }] as const))));
      for (const [cle, q] of pleins) {
        if (la.has(cle) || !zones.some((z) => contient(z, { x: q.x + 0.5, y: q.y + 0.5 }))) continue;
        const [x, y] = [q.x + 0.56, q.y + 0.62];
        const g = c.createRadialGradient(x, y, 0.4, x, y, 1.15);
        g.addColorStop(0, alpha('#1a0e08', 0.5)); g.addColorStop(0.5, alpha('#1a0e08', 0.2)); g.addColorStop(1, alpha('#1a0e08', 0));
        c.fillStyle = g;
        c.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
      }
      c.restore();
    }
    if (attaque) {
      // Le carré d'après se fendille.
      const [X, Y, r0] = [attaque.x + 0.5, attaque.y + 0.5, 0.12 + 0.62 * attaque.part];
      c.strokeStyle = alpha('#150b07', 0.75); c.lineWidth = 0.035;
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + attaque.x; const r1 = r0 + 0.28 * (0.5 + 0.5 * Math.sin(i * 5 + attaque.y)); c.beginPath(); c.moveTo(X + Math.cos(a) * r0, Y + Math.sin(a) * r0); c.lineTo(X + Math.cos(a + 0.2) * (r0 + r1) * 0.5, Y + Math.sin(a + 0.2) * (r0 + r1) * 0.5); c.lineTo(X + Math.cos(a) * r1, Y + Math.sin(a) * r1); c.stroke(); }
    }
    for (const z of zones) { ombreInterne(c, z, 0.3, 0.5); c.strokeStyle = '#fff3d6'; c.lineWidth = 0.07; c.setLineDash([0.28, 0.2]); tracer(c, z); c.stroke(); c.setLineDash([]); }
    c.restore();
  })];
}
/** La terre contre les murs d'un sous-sol, et les poteaux qui tiennent le plafond des grandes pièces. */
export function creerAutour(plan: PlanMaison, n: number, etais: readonly Vec[]): ObjetScene[] {
  const tours = contoursExterieurs(segmentsMur(plan)).map((t) => t.map((q) => versMonde(plan, q)));
  const res: ObjetScene[] = [];
  // Tout au fond, rien autour des murs : noir.
  if (n === -1) res.push(objet('sol', (c) => {
    for (const t of tours) {
      const [dehors, dedans] = [decaler(t, 0.55), decaler(t, -0.1)];
      c.save();
      chemin(c, [[...decaler(t, 3)], dedans]); c.clip('evenodd');
      ombreContact(c, dehors, 0.3, 0.8);
      polygoneEncre(c, dehors, '#3d2a1c', { ep: TRAIT.fort, graine: 8 });
      ombreInterne(c, dehors, 0.4, 0.8);
      c.restore();
    }
  }));
  if (etais.length) res.push(objet('mur', (c) => etais.forEach((e, i) => {
    ombreContact(c, rectangle(e.x, e.y, 0.3, 0.3), 0.18, 0.6);
    dessinerPoteau(c, e, 0, 0.3, plan.murs?.some((m) => /pierre|brique|marbre/.test(m.materiau)) ? PALETTE.pierre : PALETTE.bois, i);
  })));
  return res;
}
/** La trappe du dehors, ses deux battants rabattus sur le trou. Repère de la liaison. */
export function dessinerTrappe(c: Ctx, l: number, h: number): void {
  const cadre = rectangle(0, 0, l + 0.3, h + 0.3);
  ombreContact(c, cadre, 0.16, 0.5);
  polygoneEncre(c, cadre, PALETTE.bois, { ep: TRAIT.moyen, graine: 3 });
  for (const s of [-1, 1]) {
    const q = rectangle((s * l) / 4, 0, l / 2 - 0.03, h);
    polygoneEncre(c, q, PALETTE.boisDore, { ep: TRAIT.moyen, graine: 5 + s });
    for (let i = 1; i < 3; i++) contourEncre(c, rectangle((s * l) / 4, 0, ((l / 2) * i) / 3, h), { ep: TRAIT.detail, graine: i });
    for (const y of [-h * 0.3, h * 0.3]) polygoneEncre(c, rectangle(s * (l / 4 + 0.03), y, l / 2 - 0.08, 0.09), '#4b4a4d', { ep: TRAIT.fin, graine: 9 });
    polygoneEncre(c, ovale(s * 0.1, 0, 0.055, 0.055, 2, 0.1, 0, 12), '#8d8478', { ep: TRAIT.fin, graine: 2 });
  }
}
/** Combien de place autour de la maison (m). */
export const MARGE_SOUS_SOL = 1.2;
