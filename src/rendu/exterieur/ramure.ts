import { bruit1, hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { ajouter } from '../encre';
import { PALETTE, assombrir, eclaircir, melanger } from '../palette';
import { versLumiere } from '../volume';
import type { Touffe } from './feuillage';
import { motifNeige } from './neige';

/** La charpente d'un arbre, cachée l'été, qui se découvre quand les feuilles tombent. */

type Ctx = CanvasRenderingContext2D;

interface Branche {
  axe: Vec[];
  /** Largeur au départ et au bout, m. */
  de: number;
  a: number;
  /** Ordre : 0 = maîtresse, 1 = rameau. */
  ordre: 0 | 1;
}

export interface Ramure {
  branches: Branche[];
  /** Contours pleins des branches, et axes des brindilles. */
  bois: Path2D;
  brindilles: Path2D;
  /** Axes seuls, par grosseur, pour la lumière et la neige. */
  axes: { l: number; c: Path2D }[];
  rayon: number;
  couleur: string;
}

const contour = ({ axe, de, a }: Branche, pousser = (p: Vec, _t: number): Vec => p): Vec[] => {
  const g: Vec[] = [];
  const d: Vec[] = [];
  const n = axe.length - 1;
  axe.forEach((p, i) => {
    const u = axe[Math.max(0, i - 1)]!;
    const v = axe[Math.min(n, i + 1)]!;
    const l = Math.hypot(v.x - u.x, v.y - u.y) || 1;
    const e = (de + (a - de) * (i / n)) / 2;
    const [nx, ny] = [(-(v.y - u.y) / l) * e, ((v.x - u.x) / l) * e];
    g.push(pousser({ x: p.x + nx, y: p.y + ny }, i / n));
    d.push(pousser({ x: p.x - nx, y: p.y - ny }, i / n));
  });
  return [...g, ...d.reverse()];
};

const tracerDans = (c: Path2D, pts: readonly Vec[], ferme = true): void => {
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  if (ferme) c.closePath();
};

/**
 * Pousse la charpente sous un feuillage existant : une maîtresse branche vers chaque `tete`, puis chaque touffe se
 * raccroche à la branche la plus proche du tronc. `maitresses` : axes déjà dessinés par l'arbre lui-même (bouleau).
 */
export function creerRamure(touffes: readonly Touffe[], tetes: readonly Vec[], rayon: number, graine: number, o: { couleur?: string; maitresses?: readonly (readonly Vec[])[] } = {}): Ramure {
  const branches: Branche[] = [];
  const noeuds: Vec[] = [];
  const loin = (p: Vec): number => Math.hypot(p.x, p.y);
  const grosse = rayon * 0.085;
  for (const axe of o.maitresses ?? []) noeuds.push(...axe);
  if (!o.maitresses) {
    tetes.forEach((t, i) => {
      // Une tête presque au centre donne une fourche courte ; on la prolonge pour qu'elle se lise.
      const d = Math.max(loin(t) * 1.15, rayon * 0.42);
      const cap = loin(t) > rayon * 0.12 ? Math.atan2(t.y, t.x) : graine + i * 2.4;
      const pli = (hacher(graine, i, 811) - 0.5) * 0.9;
      const axe = Array.from({ length: 8 }, (_, k) => {
        const u = k / 7;
        const a = cap + pli * (0.5 - u) + bruit1(u * 3 + i * 7, graine) * 0.12;
        return { x: Math.cos(a) * d * u, y: Math.sin(a) * d * u };
      });
      branches.push({ axe, de: grosse, a: grosse * 0.4, ordre: 0 });
      noeuds.push(...axe.slice(1));
    });
  }
  if (!noeuds.length) noeuds.push({ x: 0, y: 0 });
  const brindilles = new Path2D();
  [...touffes].sort((p, q) => loin(p) - loin(q)).forEach((t, i) => {
    let de = noeuds[0]!;
    let mieux = Infinity;
    for (const n of noeuds) {
      // On monte toujours vers le dehors : jamais de rameau qui rebrousse chemin.
      const d = Math.hypot(n.x - t.x, n.y - t.y) + Math.max(0, loin(n) - loin(t) + t.r * 0.5) * 3 + (rayon - loin(n)) * 0.08;
      if (d < mieux) [mieux, de] = [d, n];
    }
    const l = Math.hypot(t.x - de.x, t.y - de.y);
    const cap = Math.atan2(t.y - de.y, t.x - de.x);
    const s = hacher(graine, i, 812) < 0.5 ? -1 : 1;
    const creux = l * 0.13 * s;
    const axe = Array.from({ length: 5 }, (_, k) => {
      const u = k / 4;
      const c = Math.sin(u * Math.PI) * creux;
      return { x: de.x + (t.x - de.x) * u - Math.sin(cap) * c, y: de.y + (t.y - de.y) * u + Math.cos(cap) * c };
    });
    const w = rayon * (0.02 + 0.012 * hacher(graine, i, 813));
    if (l > w) branches.push({ axe, de: w * 1.35, a: w * 0.55, ordre: 1 });
    noeuds.push(...axe.slice(2));
    // Brindilles en éventail, tournées vers le dehors de la couronne.
    const sortie = loin(t) > rayon * 0.2 ? Math.atan2(t.y, t.x) : cap;
    const n = 4 + Math.floor(hacher(graine, i, 814) * 3);
    for (let k = 0; k < n; k++) {
      const b = (Math.abs(cap - sortie) > 2.5 ? sortie : (cap + sortie * 2) / 3) + ((k + 0.5) / n - 0.5) * 2.5 + (hacher(graine, i, k, 815) - 0.5) * 0.4;
      const long = t.r * (0.65 + 0.45 * hacher(graine, i, k, 816));
      const [mx, my] = [t.x + Math.cos(b) * long * 0.5, t.y + Math.sin(b) * long * 0.5];
      const f = b + (hacher(graine, i, k, 817) - 0.5) * 0.9;
      tracerDans(brindilles, [k % 2 ? axe[3]! : t, { x: mx, y: my }, { x: mx + Math.cos(f) * long * 0.45, y: my + Math.sin(f) * long * 0.45 }], false);
      tracerDans(brindilles, [{ x: mx, y: my }, { x: mx + Math.cos(b - s * 0.7) * long * 0.32, y: my + Math.sin(b - s * 0.7) * long * 0.32 }], false);
    }
  });
  const bois = new Path2D();
  for (const b of branches) tracerDans(bois, contour(b));
  const axes = ([0, 1] as const).map((ordre) => {
    const c = new Path2D();
    for (const b of branches) if (b.ordre === ordre) tracerDans(c, b.axe, false);
    return { l: ordre ? rayon * 0.026 : grosse * 0.7, c };
  });
  return { branches, bois, brindilles, axes, rayon, couleur: o.couleur ?? melanger(PALETTE.boisFonce, '#6f6058', 0.45) };
}

/** `presence` : 0 = cachée sous les feuilles, 1 = arbre nu. */
export function peindreRamure(ctx: Ctx, env: Env, r: Ramure, presence: number, neige: number, graine: number): void {
  if (presence <= 0.004) return;
  const L = versLumiere(ctx);
  const px = 1 / env.pxParM;
  const encre = assombrir(r.couleur, 0.66);
  const fine = Math.max(r.rayon * 0.0085, px * 0.7);
  ctx.save();
  ctx.globalAlpha *= presence;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = encre;
  ctx.lineWidth = fine * 1.7;
  ctx.stroke(r.brindilles);
  ctx.lineWidth = Math.max(r.rayon * 0.018, px * 1.4);
  ctx.stroke(r.bois);
  ctx.strokeStyle = eclaircir(r.couleur, 0.12);
  ctx.lineWidth = fine * 0.7;
  ctx.stroke(r.brindilles);
  ctx.fillStyle = r.couleur;
  ctx.fill(r.bois);
  ctx.strokeStyle = eclaircir(r.couleur, 0.32);
  for (const { l, c } of r.axes) {
    ctx.save();
    ctx.translate(L.x * l * 0.22, L.y * l * 0.22);
    ctx.lineWidth = l * 0.3;
    ctx.stroke(c);
    ctx.restore();
  }
  if (neige > 0.002) {
    // La neige tient sur le dessus : un filet décalé vers la lumière, qui s'épaissit et se referme par plaques.
    ctx.strokeStyle = motifNeige(ctx, neige * 0.88, env.nuit, graine, 0.4);
    for (const { l, c } of r.axes) {
      ctx.save();
      ctx.translate(L.x * l * 0.16, L.y * l * 0.16);
      ctx.lineWidth = l * (0.3 + 0.36 * neige);
      ctx.stroke(c);
      ctx.restore();
    }
    ctx.translate(L.x * fine * 0.5, L.y * fine * 0.5);
    ctx.lineWidth = fine * (0.35 + 0.45 * neige);
    ctx.stroke(r.brindilles);
  }
  ctx.restore();
}

/** Ombre de la charpente ; `bas` et `haut` : hauteurs du départ et du bout des branches. */
export function ombreRamure(ctx: Ctx, r: Ramure, bas: number, haut: number, env: Env): void {
  const { dx, dy } = env.ombre;
  for (const b of r.branches) {
    ctx.beginPath();
    ajouter(ctx, contour(b, (p) => {
      const h = bas + (haut - bas) * Math.min(1, Math.hypot(p.x, p.y) / r.rayon);
      return { x: p.x + dx * h, y: p.y + dy * h };
    }));
    ctx.fill();
  }
}
