import type { Climat, Roche } from '../../carte/contrat';
import { ROCHES } from '../../carte/contrat';
import { bruit1, hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, contourEncre, remplir } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { contourDentele, ovale } from '../formes';
import { filet, latte } from '../meubles/outils';
import { tacheDeSol } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { biseau, ombreContact } from '../volume';
import { ROCHE } from './champs';
import { dessinerDeblais } from './mine';
import { MATIERES } from './teintes';
import type { Toile } from './toile';

type Ctx = CanvasRenderingContext2D;

export interface OptionsEffondrement {
  roche: Roche;
  graine?: number;
  /** 0 = éboulement frais ; vers 0,5 la mousse et l'herbe le gagnent ; 1 = la roche s'est refermée, plus rien à peindre. */
  reprise?: number;
  /** Poussière en l'air, 0..1 : 1 au moment de l'effondrement. */
  poussiere?: number;
  /** Secondes : la poussière roule. */
  temps?: number;
  /** Cases ouvertes côte à côte que l'éboulis bouche (1 par défaut). */
  largeur?: number;
  climat?: Pick<Climat, 'neige'>;
  nuit?: number;
}

const borner = (x: number): number => Math.max(0, Math.min(1, x));

/**
 * Entrée de mine effondrée : blocs qui bouchent la bouche, cadre brisé, gravats, poussière. À la place de `dessinerEntreeMine`, même
 * repère : (x, y) milieu du seuil, `angle` vers DEHORS. Emprise : 2 m de large, 1,5 m devant et derrière.
 */
export function dessinerEntreeEffondree(toile: Toile, x: number, y: number, angle: number, o: OptionsEffondrement): void {
  const ctx = toile as Ctx;
  const g = o.graine ?? 1;
  const reprise = borner(o.reprise ?? 0);
  if (reprise >= 0.995) return;
  const tons = MATIERES[ROCHE + ROCHES.indexOf(o.roche)]![0];
  const reste = 1 - reprise;
  const blancs: Vec[][] = [];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(1, 0.55 + 0.45 * Math.min(4, o.largeur ?? 1));
  // Bois du cadre, rompus net, pris entre les blocs.
  const bois = (liste: readonly (readonly [number, number, number, number])[]): void => {
    if (reprise >= 0.8) return;
    for (const [u, v, l, a] of liste) {
      const teinte = melanger(PALETTE.boisClair, '#7d7a6c', reprise);
      latte(ctx, u, v, l, 0.17, teinte, { angle: a, graine: g + l * 10, ep: 0.032, usure: 1, relief: 1 });
      // L'éclat de la cassure.
      const [bx, by] = [u + Math.cos(a) * l * 0.5, v + Math.sin(a) * l * 0.5];
      for (const k of [-0.05, 0, 0.05]) filet(ctx, [{ x: bx - Math.sin(a) * k, y: by + Math.cos(a) * k }, { x: bx + Math.cos(a) * (0.1 + k) - Math.sin(a) * k, y: by + Math.sin(a) * (0.1 + k) + Math.cos(a) * k }], eclaircir(teinte, 0.45), 0.03);
    }
  };
  ctx.save();
  ctx.globalAlpha *= Math.min(1, reste * 3);
  // Cicatrice sombre où était la bouche, et langue de gravats devant.
  tacheDeSol(ctx, ovale(-0.3, 0, 0.8, 0.95, g, 0.12, 0, 20), '#1a1020', g, 0.75 * Math.min(1, reste * 1.6));
  tacheDeSol(ctx, ovale(0.75, 0.04, 1.05 * (0.6 + 0.4 * reste), 0.95, g + 2, 0.16, 0, 22), melanger(tons[1], PALETTE.terre, 0.35), g + 2, 0.75 * reste);
  bois([[0.95, -0.55, 1.1, 0.5], [0.2, 0.1, 1.4, 1.35]]);
  ctx.restore();
  const nb = 19;
  for (let i = 0; i < nb; i++) {
    // Du bas de la coulée vers la montagne : les plus gros en haut. Le temps les use un à un, en commençant devant.
    const t = i / (nb - 1);
    if (reprise > 0.35 + 0.6 * t) continue;
    const u = 1.35 - t * 2.05 + (hacher(g, i, 1) - 0.5) * 0.3;
    const w = (0.95 - 0.2 * Math.abs(t - 0.5)) * (((i * 0.618) % 1) * 2 - 1);
    const r = (0.15 + 0.27 * t) * (0.75 + 0.5 * hacher(g, i, 2)) * (1 - 0.25 * reprise);
    const f = contourDentele(ovale(u, w, r, r * 0.82, g + i * 7, 0.17, hacher(g, i, 3) * 6, 9), 0.04, i + g, 0.25);
    const c = melanger(varierDe(tons[1], hacher(g, i, 4), hacher(g, i, 5), 0.16), PALETTE.mousse, 0.32 * borner(reprise * 2) * hacher(g, i, 6));
    ombreContact(ctx, f, 0.12, 0.5);
    remplir(ctx, f, reprise > 0 ? c : eclaircir(c, 0.08));
    biseau(ctx, f, 0.13, 0.95);
    // Cassure fraîche : une arête claire.
    if (reprise < 0.3) filet(ctx, [{ x: u - r * 0.5, y: w - r * 0.1 }, { x: u, y: w + r * 0.12 }, { x: u + r * 0.45, y: w - r * 0.2 }], alpha(eclaircir(tons[1], 0.5), 0.5 * (1 - reprise / 0.3)), 0.025);
    contourEncre(ctx, f, { ep: TRAIT.moyen * 1.1, graine: g + i });
    blancs.push(f);
    // Une poutre entière a glissé par-dessus les premiers blocs.
    if (i === 8) bois([[0.62, 0.3, 1.25, -0.62]]);
  }
  if (reprise < 0.6) for (const [u, v, r] of [[1.25, -0.72, 0.17], [1.5, 0.5, 0.2], [0.75, 0.85, 0.16]] as const) dessinerDeblais(ctx, u, v, r * (1 - reprise), tons[1], g + u * 10);
  if (reprise > 0.15) touffes(ctx, g, borner((reprise - 0.15) * 1.6) * borner(reste * 4));
  const neige = o.climat?.neige ?? 0;
  if (neige > 0) neigeSur(ctx, blancs, neige * 0.9 * borner(0.4 + reprise), o.nuit ?? 0, { graine: g, taille: 0.6 });
  const nuage = borner(o.poussiere ?? 0);
  if (nuage > 0.01) poussiere(ctx, g, nuage, o.temps ?? 0, tons[1], angle);
  ctx.restore();
}

/** Herbes qui poussent entre les pierres ; de plus en plus nombreuses. */
function touffes(ctx: Ctx, g: number, part: number): void {
  const nb = Math.round(26 * part);
  for (const [c, ep, d] of [['#4d5a2c', 0.04, 0], ['#8f9a4c', 0.022, 0.012]] as const) {
    ctx.beginPath();
    for (let i = 0; i < nb; i++) {
      const [u, v] = [-0.5 + 2.2 * hacher(g, i, 11), (hacher(g, i, 12) - 0.5) * 2];
      for (const s of [-1, 0, 1]) {
        const a = hacher(g, i, 13) * 6.28 + s * 0.6;
        const l = 0.1 + 0.08 * hacher(g, i, 14);
        ctx.moveTo(u + d, v);
        ctx.lineTo(u + d + Math.cos(a) * l, v + Math.sin(a) * l);
      }
    }
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

/** Nuage de poussière qui sort de la bouche et retombe : de grosses volutes claires, plus rares en s'éloignant. */
function poussiere(ctx: Ctx, g: number, force: number, temps: number, teinte: string, angle: number): void {
  const c = melanger(eclaircir(teinte, 0.45), PALETTE.tissuCreme, 0.5);
  // Ombre et lumière des volutes suivent l'écran, pas la bouche.
  const [lx, ly] = [Math.cos(angle) * 0.7 + Math.sin(angle) * 0.7, Math.sin(angle) * 0.7 - Math.cos(angle) * 0.7];
  for (let i = 0; i < 17; i++) {
    const t = ((i * 0.618) % 1) * (0.55 + 0.45 * force);
    const v = (hacher(g, i, 21) - 0.5) * (1.1 + 1.6 * t);
    const u = -0.4 + 2.5 * t + 0.12 * bruit1(temps * 0.7 + i, g);
    const r = (0.26 + 0.34 * hacher(g, i, 22)) * (0.7 + 0.6 * t);
    const a = force * (0.85 - 0.45 * t);
    // Des bouffées sans bord : claires du côté du jour, un peu plus sombres dessous.
    for (const [ex, ey, q, couleur, w] of [[lx * 0.15, -ly * 0.15, 1.25, assombrir(c, 0.14), 0.75], [-lx * 0.22, ly * 0.22, 0.9, eclaircir(c, 0.3), 0.85]] as const) {
      const [x, y, R] = [u + ex * r, v + ey * r, r * q];
      const d = ctx.createRadialGradient(x, y, 0, x, y, R);
      d.addColorStop(0, alpha(couleur, a * w));
      d.addColorStop(0.55, alpha(couleur, a * w * 0.62));
      d.addColorStop(1, alpha(couleur, 0));
      ctx.fillStyle = d;
      ctx.fillRect(x - R, y - R, R * 2, R * 2);
    }
  }
}
