import type { Climat, Roche } from '../../carte/contrat';
import { ROCHES } from '../../carte/contrat';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, contourEncre, polygoneEncre, polyligneEncre, remplir } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { contourDentele, ovale, rectangle } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { planches } from '../textures';
import { biseau, ombreContact } from '../volume';
import { ROCHE } from './champs';
import { MATIERES } from './teintes';
import type { Toile } from './toile';

type Ctx = CanvasRenderingContext2D;

export interface OptionsMine {
  roche: Roche;
  graine?: number;
  climat?: Pick<Climat, 'neige'>;
  nuit?: number;
  /** Longueur des rails devant l'entrée, en mètres (3 par défaut, 0 pour aucun). */
  rails?: number;
}

/** Deux rails sur leurs traverses, le long d'un tracé ; écart 0,6 m. */
export function dessinerRails(toile: Toile, trace: readonly Vec[], graine = 1): void {
  const ctx = toile as Ctx;
  const lignes: [Vec[], Vec[]] = [[], []];
  let reste = 0.1;
  for (let i = 0; i < trace.length; i++) {
    const [a, b] = [trace[Math.max(0, i - 1)]!, trace[Math.min(trace.length - 1, i + 1)]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const n = { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
    const p = trace[i]!;
    lignes[0].push({ x: p.x + n.x * 0.24, y: p.y + n.y * 0.24 });
    lignes[1].push({ x: p.x - n.x * 0.24, y: p.y - n.y * 0.24 });
    const q = trace[i + 1];
    if (!q) break;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    const angle = Math.atan2(q.y - p.y, q.x - p.x);
    for (; reste < d; reste += 0.42) {
      const t = reste / d;
      const g = hacher(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, graine);
      const traverse = rectangle(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, 0.14, 0.82, angle + (g - 0.5) * 0.12);
      polygoneEncre(ctx, traverse, varierDe(PALETTE.bois, g, 0.5, 0.2), { ep: TRAIT.fin, graine: g * 90 });
    }
    reste -= d;
  }
  for (const l of lignes) {
    if (l.length < 2) continue;
    polyligneEncre(ctx, l, { ep: 0.085, graine });
    polyligneEncre(ctx, l, { ep: 0.034, graine, couleur: '#a9a3a6' });
  }
}

/** Wagonnet de bois cerclé de fer, vu de dessus ; `plein` 0..1 : tas de minerai ou de pierre dedans. */
export function dessinerWagonnet(toile: Toile, x: number, y: number, angle: number, plein: number, chargement: string, graine = 1): void {
  const ctx = toile as Ctx;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const caisse = rectangle(0, 0, 1.05, 0.7);
  ombreContact(ctx, caisse, 0.14, 0.55);
  for (const u of [-0.32, 0.32]) for (const v of [-0.36, 0.36]) polygoneEncre(ctx, rectangle(u, v, 0.24, 0.1), PALETTE.fer, { ep: TRAIT.fin, graine });
  planches(ctx, caisse, { graine, largeur: 0.16, teinte: PALETTE.bois });
  const creux = rectangle(0, 0, 0.86, 0.52);
  remplir(ctx, creux, assombrir(PALETTE.boisFonce, 0.5));
  for (let i = 0; i < 16; i++) {
    const h = hacher(i, graine, 3);
    if (h > plein) continue;
    const r = 0.07 + 0.06 * hacher(i, graine, 4);
    polygoneEncre(ctx, ovale(((i % 5) - 2) * 0.17 + (h - 0.5) * 0.08, (Math.floor(i / 5) - 1.2) * 0.15, r, r * 0.8, i + graine, 0.16, h * 6, 9), varierDe(chargement, h, hacher(i, graine, 5), 0.2), { ep: TRAIT.fin, graine: i });
  }
  for (const u of [-0.47, 0.47]) polygoneEncre(ctx, rectangle(u, 0, 0.09, 0.74), eclaircir(PALETTE.fer, 0.1), { ep: TRAIT.detail, graine });
  biseau(ctx, caisse, 0.06, 0.7);
  contourEncre(ctx, caisse, { ep: TRAIT.moyen, graine });
  ctx.restore();
}

/** Tas de pierres ou de déblais ; `r` : rayon en mètres. */
export function dessinerDeblais(toile: Toile, x: number, y: number, r: number, teinte: string, graine = 1): void {
  if (r < 0.08) return;
  const ctx = toile as Ctx;
  const pied = ovale(x, y, r, r * 0.8, graine, 0.1);
  ombreContact(ctx, pied, 0.25 * Math.min(1, r), 0.45);
  remplir(ctx, pied, assombrir(teinte, 0.3));
  const nb = Math.min(140, Math.round(26 * r * r) + 5);
  // Du bord vers le sommet : les pierres du haut recouvrent les autres et prennent la lumière.
  for (let i = 0; i < nb; i++) {
    const t = i / nb;
    const a = i * 2.39996 + graine;
    const d = r * Math.sqrt(1 - t) * 0.96;
    const s = 0.09 + 0.11 * hacher(i, graine, 1);
    const p = ovale(x + Math.cos(a) * d - r * 0.08 * t, y + Math.sin(a) * d * 0.8 - r * 0.12 * t, s, s * 0.78, i + graine, 0.17, hacher(i, graine, 2) * 6, 8);
    const c = varierDe(teinte, hacher(i, graine, 3), hacher(i, graine, 4), 0.12);
    polygoneEncre(ctx, p, t > 0.4 ? eclaircir(c, (t - 0.4) * 0.6) : assombrir(c, (0.4 - t) * 0.45), { ep: TRAIT.fin, graine: i });
  }
}

/**
 * Entrée de mine à flanc de montagne : bouche sombre, cadre de bois, murets de soutènement, linteau de roche au-dessus.
 * (x, y) : milieu du seuil. `angle` : direction vers DEHORS. Emprise : environ 4 m de large, 3 m dans la roche, `rails` devant.
 */
export function dessinerEntreeMine(toile: Toile, x: number, y: number, angle: number, options: OptionsMine): void {
  const ctx = toile as Ctx;
  const graine = options.graine ?? 1;
  const rails = options.rails ?? 3;
  const tons = MATIERES[ROCHE + ROCHES.indexOf(options.roche)]![0];
  const enneigees: Vec[][] = [];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Tranchée : terre battue entre deux murets, qui s'enfonce dans le noir.
  const seuil = [{ x: -2.3, y: -0.85 }, { x: 0, y: -1 }, { x: 1.5, y: -1.5 }, { x: 2.1, y: -0.9 }, { x: 2.3, y: 0.2 }, { x: 1.9, y: 1.1 }, { x: 1.4, y: 1.5 }, { x: 0, y: 1 }, { x: -2.3, y: 0.85 }];
  ombreContact(ctx, seuil, 0.35, 0.35);
  remplir(ctx, seuil, eclaircir(PALETTE.terre, 0.12));
  if (rails > 0) dessinerRails(ctx, [{ x: -2.2, y: 0 }, { x: 0, y: 0 }, { x: rails, y: 0 }], graine);
  const noir = ctx.createLinearGradient(-1.9, 0, 0.5, 0);
  noir.addColorStop(0, '#120b16');
  noir.addColorStop(0.55, alpha('#160d1a', 0.9));
  noir.addColorStop(1, alpha('#160d1a', 0));
  ctx.fillStyle = noir;
  ctx.fillRect(-2.3, -0.98, 2.8, 1.96);
  // Murets qui retiennent la roche de part et d'autre.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const p = ovale(-0.25 + i * 0.44, s * (1.1 + i * 0.13), 0.29, 0.24, graine + i * 3 + s, 0.09, hacher(i, s, graine) * 3, 14);
      ombreContact(ctx, p, 0.1, 0.5);
      remplir(ctx, p, varierDe(eclaircir(tons[1], 0.18), hacher(i, s, graine, 1), 0.5, 0.12));
      biseau(ctx, p, 0.08, 0.9);
      contourEncre(ctx, p, { ep: TRAIT.moyen, graine: graine + i });
      enneigees.push(p);
    }
  }
  // Front de roche au-dessus de la galerie : il coiffe la bouche.
  for (let i = 0; i < 11; i++) {
    // Deux rangs décalés, de tailles inégales : un éboulis calé, pas un alignement.
    const arriere = i < 6;
    const v = arriere ? -1.75 + i * 0.7 : -1.35 + (i - 6) * 0.68;
    const h = hacher(i, graine, 6);
    const r = (arriere ? 0.5 : 0.38) * (0.75 + 0.5 * hacher(i, graine, 8));
    const p = contourDentele(ovale(-(arriere ? 2.05 : 1.42) + (h - 0.5) * 0.3, v + (hacher(i, graine, 9) - 0.5) * 0.25, r, r * 0.8, graine + i * 7, 0.16, h * 6, 9), 0.05, i + graine, 0.3);
    ombreContact(ctx, p, 0.14, 0.45);
    remplir(ctx, p, varierDe(tons[1], h, hacher(i, graine, 7), 0.12));
    biseau(ctx, p, 0.17, 0.95);
    contourEncre(ctx, p, { ep: TRAIT.moyen * 1.15, graine: graine + i });
    enneigees.push(p);
  }
  // Cadre : deux poteaux, un chapeau, et un second cadre en retrait.
  for (const [u, c] of [[-0.78, assombrir(PALETTE.bois, 0.25)], [-0.12, PALETTE.boisClair]] as const) {
    const chapeau = rectangle(u, 0, 0.3, 2.5, (hacher(u, graine) - 0.5) * 0.05);
    ombreContact(ctx, chapeau, 0.2, 0.6);
    planches(ctx, chapeau, { graine: graine + u, angle: Math.PI / 2, largeur: 0.3, longueur: 4, teinte: c });
    biseau(ctx, chapeau, 0.08, 0.9);
    contourEncre(ctx, chapeau, { ep: TRAIT.moyen * 1.2, graine });
    enneigees.push(chapeau);
    for (const s of [-1, 1]) {
      const p = rectangle(u + 0.03, s * 1.02, 0.4, 0.36, 0.05 * s);
      ombreContact(ctx, p, 0.1, 0.5);
      polygoneEncre(ctx, p, eclaircir(c, 0.18), { ep: TRAIT.moyen, graine: graine + s });
      biseau(ctx, p, 0.07, 0.9);
      contourEncre(ctx, rectangle(u + 0.03, s * 1.02, 0.18, 0.16), { ep: TRAIT.detail, graine, couleur: alpha(PALETTE.encre, 0.5) });
    }
  }
  const neige = options.climat?.neige ?? 0;
  if (neige > 0) neigeSur(ctx, enneigees, neige * 0.9, options.nuit ?? 0, { graine, taille: 0.6 });
  ctx.restore();
}
