import type { Climat } from '../../carte/contrat';
import { bruit2, creerAlea, hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT, ajouter, echelleCtx, tracer } from '../encre';
import { boite, courbe, ovale, ruban } from '../formes';
import { filet } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { voilePeint } from '../textures';
import { ombreInterne, versLumiere } from '../volume';

/** Pinceaux de la nature sauvage : neige, mousse, lichen, brins, eau. Tout varie en continu avec le climat. */

export type Ctx = CanvasRenderingContext2D;

export interface OptionsNature {
  graine?: number;
  modele?: number;
  /** Absent = plein été. */
  climat?: Climat;
}

/** Rampe douce de 0 (x <= a) à 1 (x >= b). */
export function rampe(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export const neigeDe = (c?: Climat): number => c?.neige ?? 0;
export const gelDe = (c?: Climat): number => c?.gel ?? 0;

/** Un vert (mousse, herbe, fougère) à la saison donnée, en fondu. */
export function verdure(couleur: string, c?: Climat): string {
  if (!c) return couleur;
  const { printemps, automne, hiver } = c.poids;
  return melanger(melanger(melanger(couleur, '#a6d04a', 0.16 * printemps), '#a98436', 0.45 * automne), '#8d8a62', 0.5 * hiver);
}

/** Dessine dans un repère déplacé. */
export function dans(ctx: Ctx, x: number, y: number, angle: number, f: () => void, echelle = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (echelle !== 1) ctx.scale(echelle, echelle);
  f();
  ctx.restore();
}

export const deplacer = (poly: readonly Vec[], x: number, y: number): Vec[] => poly.map((p) => ({ x: p.x + x, y: p.y + y }));

export function dedans(p: Vec, poly: readonly Vec[]): boolean {
  let oui = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) oui = !oui;
  }
  return oui;
}

const rond = (c: Path2D | Ctx, x: number, y: number, r: number): void => {
  c.moveTo(x + r, y);
  c.arc(x, y, r, 0, 6.2832);
};

// ───────────── Neige ─────────────

/**
 * Aire où `champ` dépasse `seuil`, en un seul chemin sans couture (carrés marcheurs). Le bord glisse
 * continûment avec le champ : c'est ce qui permet à la neige d'avancer sans à-coup.
 */
function nappeDe(champ: Float64Array, nx: number, ny: number, x0: number, y0: number, pas: number, seuil: number): Path2D {
  const chemin = new Path2D();
  const v = (i: number, j: number): number => champ[j * nx + i]! - seuil;
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const coins = [v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)];
      if (coins.every((c) => c <= 0)) continue;
      if (coins.every((c) => c > 0)) {
        // Suite de cases pleines : un seul rectangle.
        const i0 = i;
        while (i + 1 < nx - 1 && v(i + 2, j) > 0 && v(i + 2, j + 1) > 0) i++;
        chemin.rect(x0 + i0 * pas, y0 + j * pas, (i + 1 - i0) * pas, pas);
        continue;
      }
      let debut = true;
      const vers = (x: number, y: number): void => {
        if (debut) chemin.moveTo(x0 + x * pas, y0 + y * pas);
        else chemin.lineTo(x0 + x * pas, y0 + y * pas);
        debut = false;
      };
      for (let k = 0; k < 4; k++) {
        const [cx, cy] = CARRE[k]!;
        const [dx, dy] = CARRE[(k + 1) % 4]!;
        const [a, b] = [coins[k]!, coins[(k + 1) % 4]!];
        if (a > 0) vers(i + cx, j + cy);
        if (a > 0 !== b > 0) vers(i + cx + ((dx - cx) * a) / (a - b), j + cy + ((dy - cy) * a) / (a - b));
      }
      chemin.closePath();
    }
  }
  return chemin;
}
const CARRE = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

/**
 * Neige qui se dépose dans une forme : des plaques naissent, s'étendent et se rejoignent quand `neige` monte.
 * `retard(p)` : là où la neige arrive plus tard (flanc à l'ombre, bord). 0 = d'abord, 1 = plus tard ; vers 1,5 il reste
 * des endroits nus même au plus fort de l'hiver, au-delà de 2,3 rien ne tient.
 */
export function neiger(ctx: Ctx, forme: readonly Vec[], neige: number, graine: number, o: { pas?: number; grain?: number; retard?: (p: Vec) => number } = {}): void {
  if (neige <= 0.002 || forme.length < 3) return;
  const b = boite(forme);
  const [l, h] = [b.x1 - b.x0, b.y1 - b.y0];
  const pas = o.pas ?? Math.max(0.05, Math.min(0.2, Math.sqrt(l * h) * 0.04));
  const grain = o.grain ?? Math.max(1.1, 2.6 / Math.max(1, Math.min(l, h)));
  const [nx, ny] = [Math.ceil(l / pas) + 3, Math.ceil(h / pas) + 3];
  const [x0, y0] = [b.x0 - pas, b.y0 - pas];
  const champ = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p = { x: x0 + i * pas, y: y0 + j * pas };
      const bruit = 0.7 * bruit2(p.x * grain, p.y * grain, graine + 5) + 0.3 * bruit2(p.x * grain * 2.7, p.y * grain * 2.7, graine + 6);
      champ[j * nx + i] = neige * 1.18 - 0.02 - 0.6 * bruit - 0.5 * neige * (o.retard?.(p) ?? 0);
    }
  }
  const L = versLumiere(ctx);
  const e = Math.min(0.045, Math.min(l, h) * 0.05);
  const plaque = nappeDe(champ, nx, ny, x0, y0, pas, 0);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  ctx.save();
  ctx.translate(-L.x * e, -L.y * e);
  ctx.fillStyle = alpha('#4c4a78', 0.42);
  ctx.fill(plaque);
  ctx.restore();
  ctx.fillStyle = '#c5d2e8';
  ctx.fill(plaque);
  ctx.clip(plaque);
  ctx.fillStyle = '#dde6f2';
  ctx.fill(nappeDe(champ, nx, ny, x0, y0, pas, 0.07));
  ctx.fillStyle = PALETTE.neige;
  ctx.fill(nappeDe(champ, nx, ny, x0, y0, pas, 0.16));
  voilePeint(ctx, forme, { graine, force: 0.32, taille: 2.4, sombre: '#a9b8d8', clair: '#ffffff' });
  ctx.restore();
}

// ───────────── Mousse, lichen, herbes ─────────────

export interface Plaque {
  x: number;
  y: number;
  r: number;
}

/** Coussins de mousse festonnés, en trois tons. */
export function mousser(ctx: Ctx, plaques: readonly Plaque[], graine: number, climat?: Climat, teinte = '#74903a'): void {
  if (!plaques.length) return;
  const base = verdure(varierDe(teinte, hacher(graine, 1), hacher(graine, 2), 0.12), climat);
  const L = versLumiere(ctx);
  const [bas, milieu, haut] = [new Path2D(), new Path2D(), new Path2D()];
  plaques.forEach((p, i) => {
    const n = 11;
    const tour = hacher(i, graine, 3) * 6.283;
    for (let k = 0; k < n; k++) {
      // Coussin allongé et déchiqueté, plutôt qu'une rosace.
      const a = (k / n) * 6.283 * 2.6 + tour;
      const d = p.r * (0.25 + 0.85 * hacher(i, k, graine, 4)) * (0.72 + 0.42 * Math.cos((a - tour) * 2));
      const r = p.r * (0.14 + 0.26 * hacher(i, k, graine, 5));
      const x = p.x + Math.cos(a) * d;
      const y = p.y + Math.sin(a) * d;
      rond(bas, x, y, r);
      rond(milieu, x + L.x * r * 0.14, y + L.y * r * 0.14, r * 0.86);
      if ((k + i) % 2) rond(haut, x + L.x * r * 0.35, y + L.y * r * 0.35, r * 0.42);
    }
    rond(bas, p.x, p.y, p.r * 0.5);
    rond(milieu, p.x, p.y, p.r * 0.47);
  });
  ctx.save();
  ctx.strokeStyle = alpha(assombrir(base, 0.72), 0.75);
  ctx.lineWidth = TRAIT.fin * 1.3;
  ctx.stroke(bas);
  ctx.fillStyle = assombrir(base, 0.36);
  ctx.fill(bas);
  ctx.fillStyle = base;
  ctx.fill(milieu);
  ctx.fillStyle = alpha(melanger(base, '#dbe07a', 0.5), 0.75);
  ctx.fill(haut);
  ctx.restore();
}

/** Croûtes de lichen : petites rosettes pâles, gris-vert, jaunes ou orangées. */
export function lichens(ctx: Ctx, plaques: readonly Plaque[], graine: number): void {
  plaques.forEach((p, i) => {
    const c = ['#cdd2ab', '#d8c25a', '#bcc7b4', '#d2944c'][Math.floor(hacher(i, graine, 6) * 4)]!;
    ctx.beginPath();
    for (let k = 0; k < 9; k++) {
      const a = hacher(i, k, graine, 7) * 6.283;
      const d = p.r * Math.sqrt(hacher(i, k, graine, 8));
      rond(ctx, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, p.r * (0.14 + 0.3 * hacher(i, k, graine, 9)));
    }
    ctx.fillStyle = alpha(c, 0.62);
    ctx.fill();
  });
}

/** Touffes de longs brins en éventail, vues d'en haut. `h` : longueur des brins (m). */
export function touffes(ctx: Ctx, points: readonly Vec[], h: number, graine: number, climat?: Climat, teinte: string = PALETTE.herbe): void {
  const neige = neigeDe(climat);
  const base = melanger(verdure(melanger(teinte, PALETTE.herbeFoncee, 0.25), climat), PALETTE.neige, 0.45 * neige);
  h *= 1 - 0.35 * neige;
  const lots = [new Path2D(), new Path2D(), new Path2D()] as const;
  points.forEach((p, i) => {
    const n = 6 + Math.floor(hacher(i, graine, 11) * 4);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + hacher(i, k, graine, 12) * 0.9;
      const l = h * (0.55 + 0.6 * hacher(i, k, graine, 13));
      const c = (hacher(i, k, graine, 14) - 0.5) * 0.9;
      const w = h * 0.075;
      const [u, v] = [Math.cos(a), Math.sin(a)];
      const bx = p.x + Math.cos(a + c) * l;
      const by = p.y + Math.sin(a + c) * l;
      const lot = lots[k % 3]!;
      lot.moveTo(p.x - v * w, p.y + u * w);
      lot.quadraticCurveTo(p.x + u * l * 0.6 - v * w * 1.3, p.y + v * l * 0.6 + u * w * 1.3, bx, by);
      lot.quadraticCurveTo(p.x + u * l * 0.6 + v * w * 1.3, p.y + v * l * 0.6 - u * w * 1.3, p.x + v * w, p.y - u * w);
      lot.closePath();
    }
  });
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha(assombrir(base, 0.65), 0.65 - 0.3 * neige);
  ctx.lineWidth = TRAIT.fin;
  for (const l of lots) ctx.stroke(l);
  [assombrir(base, 0.3), base, melanger(base, '#dbe97c', 0.45)].forEach((c, k) => {
    ctx.fillStyle = c;
    ctx.fill(lots[k]!);
  });
  ctx.restore();
}

/** Fougère : frondes dentées en étoile. */
export function fougeres(ctx: Ctx, points: readonly (Vec & { r: number })[], graine: number, climat?: Climat): void {
  const base = melanger(verdure('#4f8f35', climat), PALETTE.neige, 0.62 * neigeDe(climat));
  points.forEach((p, i) => {
    const n = 6 + Math.floor(hacher(i, graine, 15) * 3);
    for (const passe of [0, 1]) {
      for (let k = 0; k < n; k++) {
        const a = ((k + 0.4 * hacher(i, k, graine, 16)) / n) * 6.283 + i;
        const l = p.r * (0.75 + 0.35 * hacher(i, k, graine, 17));
        const c = (hacher(i, k, graine, 18) - 0.5) * 0.8;
        ctx.beginPath();
        const m = 9;
        const bord = (cote: number, t: number, w: number): Vec => {
          const b = a + c * t;
          return { x: p.x + Math.cos(b) * l * t - Math.sin(b) * w * cote, y: p.y + Math.sin(b) * l * t + Math.cos(b) * w * cote };
        };
        const pts: Vec[] = [];
        for (const cote of [1, -1]) {
          const moitie: Vec[] = [];
          for (let q = 0; q <= m; q++) {
            const t = q / m;
            const w = l * 0.2 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12));
            moitie.push(bord(cote, t, w * 0.35), bord(cote, Math.min(1, t + 0.07), w));
          }
          pts.push(...(cote > 0 ? moitie : moitie.reverse()));
        }
        ajouter(ctx, pts);
        if (passe === 0) {
          ctx.strokeStyle = assombrir(base, 0.72);
          ctx.lineWidth = TRAIT.fin * 1.6;
          ctx.stroke();
        } else {
          ctx.fillStyle = varierDe(k % 2 ? base : melanger(base, '#cfe070', 0.3), hacher(i, k, graine), 0.5, 0.14);
          ctx.fill();
          filet(ctx, [p, bord(1, 0.9, 0)], alpha(assombrir(base, 0.5), 0.6), TRAIT.detail);
        }
      }
    }
  });
}

/** Points épars dans un polygone, stables. */
export function eparpiller(poly: readonly Vec[], nb: number, graine: number): Vec[] {
  const alea = creerAlea(graine + 0.37);
  const b = boite(poly);
  const res: Vec[] = [];
  for (let i = 0; i < nb * 6 && res.length < nb; i++) {
    const p = { x: alea.entre(b.x0, b.x1), y: alea.entre(b.y0, b.y1) };
    if (dedans(p, poly)) res.push(p);
  }
  return res;
}

// ───────────── Sol ─────────────

/** Tache de sol nue ou d'herbe rase aux bords fondus : relie un lieu au terrain sans dessiner de frontière. */
export function tacheDeSol(ctx: Ctx, forme: readonly Vec[], couleur: string, graine: number, force = 0.8, climat?: Climat): void {
  force *= 1 - neigeDe(climat);
  if (force < 0.01) return;
  const b = boite(forme);
  const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  const n = 16;
  for (let i = 0; i < n; i++) {
    const k = 1.04 - (i / n) * 0.5;
    ctx.beginPath();
    ajouter(ctx, forme.map((p, j) => {
      const e = k * (1 + (hacher(j, i, graine) - 0.5) * 0.09);
      return { x: c.x + (p.x - c.x) * e, y: c.y + (p.y - c.y) * e };
    }));
    ctx.fillStyle = alpha(couleur, 1 - Math.pow(1 - force, 1 / n));
    ctx.fill();
  }
  voilePeint(ctx, forme.map((p) => ({ x: c.x + (p.x - c.x) * 0.8, y: c.y + (p.y - c.y) * 0.8 })), { graine, force: 0.3 * force, taille: 2.2 });
}

// ───────────── Eau ─────────────

export interface Nappe {
  forme: readonly Vec[];
  graine: number;
  /** Points d'où partent les rides (pied d'une chute). */
  remous?: readonly Vec[];
}

/** Eau calme et limpide : fond sombre au centre, bords clairs, rides ; se couvre de glace avec `gel`. */
export function nappeEau(ctx: Ctx, env: Env, o: Nappe, climat?: Climat): void {
  const { forme, graine } = o;
  const b = boite(forme);
  const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  const R = Math.min(b.x1 - b.x0, b.y1 - b.y0) / 2;
  const L = versLumiere(ctx);
  const gel = gelDe(climat);
  const vers = (k: number, d = 0): Vec[] => forme.map((p) => ({ x: c.x + (p.x - c.x) * k - L.x * d, y: c.y + (p.y - c.y) * k - L.y * d }));
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  tracer(ctx, forme);
  ctx.fillStyle = '#4f9bb0';
  ctx.fill();
  [0.93, 0.84, 0.73, 0.6, 0.45].forEach((k, i) => {
    tracer(ctx, vers(k, R * 0.05));
    ctx.fillStyle = alpha(i < 2 ? '#35809f' : PALETTE.eau, 0.34);
    ctx.fill();
  });
  voilePeint(ctx, forme, { graine, force: 0.4, taille: 1.9, sombre: PALETTE.eau, clair: '#8fd0cf' });
  // La nuit bleue rendrait l'eau électrique : on l'éteint vers l'ardoise.
  if (env.nuit > 0.004) {
    tracer(ctx, forme);
    ctx.fillStyle = alpha('#33413f', 0.42 * env.nuit);
    ctx.fill();
  }
  // Rides : longs croissants interrompus.
  const t = env.temps;
  const sources = o.remous?.length ? o.remous : [{ x: c.x - L.x * R * 0.1, y: c.y - L.y * R * 0.1 }];
  const portee = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) * 0.55;
  ctx.lineCap = 'round';
  for (const [teinte, dec, ep] of [[alpha('#173f63', 0.5), 0.03, 0.026], [alpha('#d9f4ee', 0.55 * (1 - gel * 0.8)), 0, 0.02]] as const) {
    ctx.strokeStyle = teinte;
    ctx.lineWidth = ep;
    ctx.beginPath();
    sources.forEach((s, m) => {
      for (let r = 0; r < 7; r++) {
        const d = portee * ((r + 0.4 + 0.12 * Math.sin(t * 0.9 + r * 2.1 + m)) / 7);
        for (let q = 0; q < 3; q++) {
          const a0 = hacher(graine, r, q, m) * 6.283;
          const l = 0.35 + 0.75 * hacher(graine, r, q, m + 9);
          for (let i = 0; i <= 8; i++) {
            const a = a0 + (l * i) / 8;
            const e = d * (1 + 0.04 * Math.sin(a * 7 + r));
            const x = s.x + Math.cos(a) * e + dec;
            const y = s.y + Math.sin(a) * e * 0.86 + dec;
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
        }
      }
    });
    ctx.stroke();
  }
  // Reflet du ciel ; la nuit, un léger miroitement de lune.
  const lueur = 0.24 + 0.3 * env.nuit;
  for (let i = 0; i < 7; i++) {
    const x = c.x + L.x * R * 0.35 + (hacher(graine, i, 31) - 0.5) * R * 0.9;
    const y = c.y + L.y * R * 0.3 + (i / 6 - 0.5) * R * 0.75;
    const w = R * (0.1 + 0.22 * hacher(graine, i, 32)) * (1 + 0.1 * Math.sin(t * 1.3 + i));
    ctx.beginPath();
    ctx.ellipse(x, y, w, R * 0.018 + 0.008, 0, 0, 6.2832);
    ctx.fillStyle = alpha(env.nuit > 0.5 ? '#f4f6ff' : '#effbf6', lueur * (1 - gel * 0.6));
    ctx.fill();
  }
  if (gel > 0.002) glacer(ctx, forme, gel, graine);
  ombreInterne(ctx, forme, Math.min(0.5, R * 0.25), 0.4);
  // Ombre de la rive, côté lumière.
  ctx.beginPath();
  ctx.rect(b.x0 - 1, b.y0 - 1, b.x1 - b.x0 + 2, b.y1 - b.y0 + 2);
  ajouter(ctx, deplacer(forme, -L.x * Math.min(0.16, R * 0.12), -L.y * Math.min(0.16, R * 0.12)));
  ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.3);
  ctx.fill('evenodd');
  ctx.restore();
}

/** Glace qui part des bords et gagne le centre, sans jamais tout prendre : il reste un œil d'eau vive. */
export function glacer(ctx: Ctx, forme: readonly Vec[], gel: number, graine: number): void {
  const b = boite(forme);
  const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  const k = 1 - 0.76 * gel;
  const oeil = forme.map((p, i) => {
    const e = k * (1 + (hacher(Math.floor(i / 2), graine, 33) - 0.5) * 0.22 * gel);
    return { x: c.x + (p.x - c.x) * e, y: c.y + (p.y - c.y) * e };
  });
  ctx.save();
  ctx.globalAlpha *= rampe(0, 0.35, gel);
  ctx.beginPath();
  ajouter(ctx, forme);
  ajouter(ctx, oeil);
  ctx.fillStyle = alpha('#cfe4ee', 0.8);
  ctx.fill('evenodd');
  ctx.clip('evenodd');
  voilePeint(ctx, forme, { graine: graine + 3, force: 0.5, taille: 1.6, sombre: '#86b4cc', clair: '#ffffff' });
  for (let i = 0; i < 9; i++) {
    const a = hacher(graine, i, 34) * 6.283;
    const p = { x: c.x + Math.cos(a) * (b.x1 - b.x0) * 0.5, y: c.y + Math.sin(a) * (b.y1 - b.y0) * 0.5 };
    const q = { x: c.x + Math.cos(a + 0.7) * (b.x1 - b.x0) * 0.2, y: c.y + Math.sin(a + 0.7) * (b.y1 - b.y0) * 0.2 };
    const m = { x: (p.x + q.x) / 2 + (hacher(graine, i, 35) - 0.5) * 0.4, y: (p.y + q.y) / 2 + (hacher(graine, i, 36) - 0.5) * 0.4 };
    filet(ctx, [p, m, q], alpha('#ffffff', 0.7), TRAIT.detail);
  }
  filet(ctx, oeil, alpha('#f6fbff', 0.9), 0.05, true);
  filet(ctx, oeil.map((p) => ({ x: p.x * 0.985 + c.x * 0.015, y: p.y * 0.985 + c.y * 0.015 })), alpha('#3b7290', 0.6), TRAIT.fin, true);
  ctx.restore();
}

/** Lèche les bords d'une eau vive : ourlet d'écume irrégulier. */
export function ourletEcume(ctx: Ctx, forme: readonly Vec[], graine: number, force = 0.8): void {
  ctx.beginPath();
  forme.forEach((p, i) => {
    const h = hacher(i, graine, 37);
    if (h < 0.35) return;
    rond(ctx, p.x, p.y, 0.03 + 0.06 * h);
  });
  ctx.fillStyle = alpha('#f3fbf8', force);
  ctx.fill();
}

/** Filet d'eau courante le long d'un tracé, qui se perd dans l'herbe à son extrémité. */
export function ruisselet(ctx: Ctx, env: Env, points: readonly Vec[], largeur: number, graine: number, climat?: Climat): void {
  const axe = courbe(points, 8);
  const n = axe.length - 1;
  const gel = gelDe(climat);
  // Largeur qui s'amenuise : une suite de rubans emboîtés.
  const lit = (w: number): Vec[] => {
    const r = ruban(axe, 1);
    return r.map((p, i) => {
      const j = i <= n ? i : 2 * n + 1 - i;
      const a = axe[j]!;
      const t = j / n;
      const e = w * (1 - 0.72 * rampe(0.45, 1, t)) * (0.85 + 0.3 * bruit2(j * 0.35, i <= n ? 0 : 9, graine));
      return { x: a.x + (p.x - a.x) * e, y: a.y + (p.y - a.y) * e };
    });
  };
  // Il se perd dans un coin d'herbe détrempée, sans bout net.
  const fin = axe[n]!;
  tacheDeSol(ctx, ovale(fin.x, fin.y, largeur * 1.5, largeur * 1.2, graine, 0.14), '#3f5a4a', graine, 0.62, climat);
  ctx.save();
  tracer(ctx, lit(largeur + 0.16));
  ctx.fillStyle = alpha('#4d4030', 0.6);
  ctx.fill();
  const forme = lit(largeur);
  tracer(ctx, forme);
  ctx.fillStyle = '#3f8ba6';
  ctx.fill();
  tracer(ctx, lit(largeur * 0.55));
  ctx.fillStyle = alpha(PALETTE.eau, 0.5);
  ctx.fill();
  tracer(ctx, forme);
  ctx.clip();
  // Filets de courant qui glissent.
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.022;
  ctx.strokeStyle = alpha('#e4f7f2', 0.8 * (1 - 0.7 * gel));
  ctx.beginPath();
  for (let k = 0; k < 7; k++) {
    const cote = (hacher(k, graine, 38) - 0.5) * largeur * 0.7;
    const d = (((hacher(k, graine, 39) + env.temps * 0.09) % 1) * n * 0.9) | 0;
    for (let i = d; i < Math.min(n, d + 5); i++) {
      const [p, q] = [axe[i]!, axe[i + 1]!];
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const x = p.x - ((q.y - p.y) / l) * cote;
      const y = p.y + ((q.x - p.x) / l) * cote;
      if (i === d) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
  if (gel > 0.002) {
    tracer(ctx, forme);
    ctx.fillStyle = alpha('#d6e8f0', 0.72 * gel);
    ctx.fill();
  }
  ctx.restore();
  if (echelleCtx(ctx) > 20) for (const bord of [forme.slice(0, n - 5), forme.slice(n + 7)]) filet(ctx, bord, alpha(PALETTE.encre, 0.55), 0.03);
  touffes(ctx, Array.from({ length: 6 }, (_, i) => ({ x: fin.x + Math.cos(i * 1.05) * largeur * (0.3 + 0.7 * hacher(i, graine, 45)), y: fin.y + Math.sin(i * 1.05) * largeur * (0.3 + 0.6 * hacher(i, graine, 46)) })), 0.24, graine + 2, climat, '#5f9c3a');
}

/** Galets semés, plats et ronds. */
export function galets(ctx: Ctx, points: readonly Plaque[], graine: number, teinte: string = PALETTE.pierreGrise, climat?: Climat): void {
  const L = versLumiere(ctx);
  const neige = 0.85 * neigeDe(climat);
  points.forEach((p, i) => {
    const c = melanger(varierDe(teinte, hacher(i, graine, 41), hacher(i, graine, 42), 0.18), PALETTE.neige, neige);
    const f = ovale(p.x, p.y, p.r, p.r * (0.65 + 0.25 * hacher(i, graine, 43)), i + graine, 0.12, hacher(i, graine, 44) * 6.28, 12);
    tracer(ctx, deplacer(f, -L.x * p.r * 0.25, -L.y * p.r * 0.25));
    ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.4);
    ctx.fill();
    tracer(ctx, f);
    ctx.strokeStyle = alpha(PALETTE.encre, 0.85);
    ctx.lineWidth = Math.min(TRAIT.moyen, p.r * 0.35);
    ctx.stroke();
    ctx.fillStyle = c;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x + L.x * p.r * 0.25, p.y + L.y * p.r * 0.25, p.r * 0.5, p.r * 0.36, 0, 0, 6.2832);
    ctx.fillStyle = alpha(eclaircir(c, 0.6), 0.7);
    ctx.fill();
  });
}
