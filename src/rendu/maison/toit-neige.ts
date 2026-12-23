import { bruit1, hacher } from '../alea';
import type { Vec } from '../contrat';
import { ajouter, polyligneEncre } from '../encre';
import { ENCRE_HIVER, blanc, motifNeige, neigeSur, surCalque } from '../exterieur/neige';
import { boite, tourner } from '../formes';
import { alpha } from '../palette';
import { versLumiere } from '../volume';
import type { LigneToit, Pan } from './geometrie-toit';

/** La neige sur les toits, la même pour toutes les couvertures : manteau des pans, ourlet des bords, filet des crêtes. */

type Ctx = CanvasRenderingContext2D;
interface Hiver {
  neige: number;
  nuit: number;
}

/** Le vent et la chaleur du faîte y laissent moins de neige : bords déchirés, matière visible de part et d'autre. */
function amincirCretes(c: Ctx, cretes: readonly LigneToit[], n: number, graine: number): void {
  c.lineCap = 'round';
  // Du large et clairsemé au plus étroit et presque nu.
  for (const [large, part] of [[1.5, 0.16], [1.0, 0.3], [0.62, 0.5], [0.36, 0.7]] as const) {
    c.beginPath();
    for (const l of cretes) {
      c.moveTo(l.a.x, l.a.y);
      c.lineTo(l.b.x, l.b.y);
    }
    c.strokeStyle = motifNeige(c, part * n, 0, graine + large * 10, 0.7);
    c.lineWidth = large;
    c.stroke();
  }
}

/** Plaques parties d'un bloc vers l'égout : des langues qui s'ouvrent vers le bas, plus nombreuses au soleil. */
function glisser(c: Ctx, polys: readonly (readonly Vec[])[], angle: number, b: ReturnType<typeof boite>, n: number, graine: number): void {
  const k = Math.max(0, Math.min(1, (n - 0.35) / 0.55));
  if (k <= 0.01) return;
  c.save();
  c.beginPath();
  for (const p of polys) ajouter(c, p);
  c.clip();
  c.rotate(angle);
  c.beginPath();
  const [large, pente] = [b.y1 - b.y0, b.x1 - b.x0];
  const nb = Math.max(1, Math.round(large / 2.2));
  for (let i = 0; i < nb; i++) {
    if (hacher(i, graine, 901) < 0.45) continue;
    const y0 = b.y0 + ((i + 0.25 + 0.5 * hacher(i, graine, 902)) / nb) * large;
    const haut = b.x1 - pente * (0.3 + 0.4 * hacher(i, graine, 903)) * k;
    const w = (0.42 + 0.4 * hacher(i, graine, 904)) * k;
    const biais = (hacher(i, graine, 905) - 0.5) * 0.7;
    const bord: Vec[] = [];
    // Déchirure : une pointe irrégulière en haut, de plus en plus large vers l'égout, aux bords en escalier.
    for (let j = 0; j <= 44; j++) {
      const u = j / 22 - 1;
      const v = Math.abs(u);
      const cran = (hacher(j, i, graine, 906) - 0.5) * 0.2 * k;
      bord.push({ x: haut + (b.x1 + 0.2 - haut) * v + 0.5 * cran, y: y0 + biais * (1 - v) * k + Math.sign(u) * w * v ** 0.6 * (0.75 + 0.35 * bruit1(j * 0.35, graine + i)) + cran });
    }
    ajouter(c, bord);
  }
  c.fillStyle = 'rgba(0,0,0,0.94)';
  c.fill();
  c.restore();
}

/** Manteau : il prend d'abord sur les pans à l'ombre et près de l'égout, et garde l'écart de lumière entre les pans. */
export function enneigerPans(ctx: Ctx, plans: readonly (readonly Pan[])[], cretes: readonly LigneToit[], { neige, nuit }: Hiver, graine: number): void {
  const L = versLumiere(ctx);
  plans.forEach((groupe, i) => {
    const { angle } = groupe[0]!;
    const face = Math.cos(angle) * L.x + Math.sin(angle) * L.y;
    const n = neige ** (1 + 0.3 * face);
    const polys = groupe.flatMap((p) => p.visibles);
    const b = boite(polys.flat().map((p) => tourner(p, -angle)));
    const plein = boite(polys.flat());
    surCalque(ctx, plein, (c) => {
      neigeSur(c, polys, n, nuit, { graine: graine + i, taille: 1.25 });
      c.save();
      c.globalCompositeOperation = 'source-atop';
      c.rotate(angle);
      // Les rangs se devinent encore sous la neige : de longues vaguelettes en travers de la pente.
      c.lineCap = 'round';
      for (const [decal, couleur, a] of [[0, blanc(0, nuit), 0.6], [-0.035, blanc(1, nuit), 0.55]] as const) {
        c.beginPath();
        for (let r = 0, x = b.x0 + 0.3; x < b.x1 - 0.1; r++, x += 0.46) {
          for (let y = b.y0 + hacher(r, graine, i) * 0.8; y < b.y1; ) {
            const l = 0.35 + 1.1 * hacher(r, Math.round(y * 9), graine);
            const d = (hacher(r, Math.round(y * 7), graine, 5) - 0.5) * 0.16;
            c.moveTo(x + d + decal, y);
            c.quadraticCurveTo(x + d + decal + 0.05, y + l / 2, x + d + decal, y + l);
            y += l + 0.3 + 1.2 * hacher(r, Math.round(y * 5), graine, 3);
          }
        }
        c.strokeStyle = alpha(couleur, a * n * n);
        c.lineWidth = 0.045;
        c.stroke();
      }
      c.restore();
      c.globalCompositeOperation = 'destination-out';
      amincirCretes(c, cretes, n, graine + i);
      glisser(c, polys, angle, b, n, graine + i * 7);
    });
    ctx.save();
    ctx.beginPath();
    for (const p of polys) ajouter(ctx, p);
    ctx.clip();
    ctx.rotate(angle);
    // Pans à l'ombre : un bleu doux ; pans au soleil : à peine plus chauds.
    const g = ctx.createLinearGradient(b.x0, 0, b.x1, 0);
    const c = face > 0 ? '#fff3d6' : '#6c82ba';
    const f = Math.abs(face) * (face > 0 ? 0.38 : 0.62) * n * (1 - 0.25 * nuit);
    g.addColorStop(0, alpha(c, f * 0.55));
    g.addColorStop(1, alpha(c, f));
    ctx.fillStyle = g;
    ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    ctx.restore();
  });
}

/** Bourrelet qui déborde de l'égout, plus ou moins épais, avec son ombre bleue du côté opposé à la lumière. */
export function ourlerNeige(ctx: Ctx, { a, b }: LigneToit, dehors: Vec, { neige, nuit }: Hiver, graine: number): void {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (l < 0.05) return;
  const [ux, uy] = [(b.x - a.x) / l, (b.y - a.y) / l];
  const L = versLumiere(ctx);
  const n = Math.max(2, Math.round(l / 0.12));
  const bord = (k: number): Vec[] => {
    const haut: Vec[] = [];
    const bas: Vec[] = [];
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * l;
      // Chaque morceau du bourrelet grossit à son heure.
      const e = Math.max(0, Math.min(1, neige * 1.5 - 0.5 * (0.5 + 0.5 * bruit1(s * 1.1, graine + 9)))) * k;
      const d = (0.012 + 0.03 * bruit1(s * 2.6, graine)) * e;
      const r = (0.17 + 0.07 * bruit1(s * 1.7, graine + 4)) * e;
      haut.push({ x: a.x + ux * s - dehors.x * r, y: a.y + uy * s - dehors.y * r });
      bas.push({ x: a.x + ux * s + dehors.x * d, y: a.y + uy * s + dehors.y * d });
    }
    return [...haut, ...bas.reverse()];
  };
  const poser = (forme: readonly Vec[], couleur: string, dx = 0, dy = 0): void => {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.beginPath();
    ajouter(ctx, forme);
    ctx.fillStyle = couleur;
    ctx.fill();
    ctx.restore();
  };
  const face = dehors.x * L.x + dehors.y * L.y;
  poser(bord(1), blanc(0.22, nuit));
  poser(bord(0.8), blanc(0.62 + 0.3 * face, nuit), L.x * 0.02 * neige, L.y * 0.02 * neige);
  // Le bord du toit reste cerné d'encre par-dessus le bourrelet.
  const dehors2 = (d: number, p: Vec): Vec => ({ x: p.x + dehors.x * d, y: p.y + dehors.y * d });
  polyligneEncre(ctx, [dehors2(0.045, a), dehors2(0.045, b)], { ep: 0.052, graine, couleur: alpha(ENCRE_HIVER, 0.92 * neige) });
}

/** La crête garde son dessin : la neige n'y laisse qu'un filet sur le dessus et des paquets sur les côtés. */
export function enneigerCrete(ctx: Ctx, { a, b }: LigneToit, faite: boolean, paille: boolean, { neige, nuit }: Hiver, graine: number): void {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (l < 0.12) return;
  const L = versLumiere(ctx);
  const large = (paille ? 0.34 : 0.15) * (faite ? 1 : 0.75);
  ctx.save();
  ctx.translate(L.x * 0.02, L.y * 0.02);
  ctx.lineCap = 'round';
  ctx.strokeStyle = motifNeige(ctx, neige * 0.66, nuit, graine, 0.5);
  ctx.lineWidth = large;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}
