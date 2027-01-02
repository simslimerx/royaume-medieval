import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT, contourEncre } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { versLumiere } from '../volume';
import { blanc } from './neige';
import { type Etat, etatDe, etatPropre, fondre, pousse, verdure } from './saisons';

/**
 * Ce qui perce la neige au jardin : tiges sèches des massifs, paille et chaumes des rangs du potager. Peint PAR-DESSUS
 * la neige (voir `surNeige` dans `registre.ts`), pour qu'un massif, un potager et le pré se reconnaissent d'un coup d'œil.
 */

type Ctx = CanvasRenderingContext2D;

/** Silhouette d'hiver : têtes sèches, coussin gris, rameaux à fruits rouges, disques penchés, herbes couchées. */
export type PortSec = 'tetes' | 'coussins' | 'epines' | 'disques' | 'herbes';

/** Part des tiges sèches debout : quelques-unes dès l'automne, un pied sur deux en hiver ; la neige se voit entre elles. */
const DEBOUT = [0, 0, 0.22, 0.56] as const;

/** Appelle `f` avec l'état de cette plante, s'il y a quelque chose à percer. */
export function siHiver(env: Env, graine: number, f: (t: Etat) => void): void {
  const general = etatDe(env);
  if (!general) return;
  const t = etatPropre(general, graine);
  if (t.a + t.h > 0.004) f(t);
}

function traits(ctx: Ctx, couleur: string, ep: number, segments: readonly (readonly Vec[])[]): void {
  ctx.beginPath();
  for (const s of segments) s.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.strokeStyle = couleur;
  ctx.lineWidth = ep;
  ctx.stroke();
}

function ronds(ctx: Ctx, liste: readonly { x: number; y: number; r: number }[], couleur: string, bord?: string): void {
  ctx.beginPath();
  for (const q of liste) {
    ctx.moveTo(q.x + q.r, q.y);
    ctx.arc(q.x, q.y, q.r, 0, 7);
  }
  if (bord) {
    ctx.strokeStyle = bord;
    ctx.lineWidth = TRAIT.fin * 1.3;
    ctx.stroke();
  }
  ctx.fillStyle = couleur;
  ctx.fill();
}

/** Tiges sèches au pied de chaque plante ; `r` : taille de la fleur qu'elle portait. */
export function planterSec(ctx: Ctx, env: Env, pieds: readonly { x: number; y: number; r: number; g: number }[], port: PortSec, graine: number): void {
  siHiver(env, graine, (t) => {
    const part = fondre(t, DEBOUT);
    const L = versLumiere(ctx);
    const encre = '#3a2820';
    const tiges: Vec[][] = [];
    const tetes: { x: number; y: number; r: number }[] = [];
    const pieds2: { x: number; y: number; r: number }[] = [];
    for (const [i, p] of pieds.entries()) {
      const s = pousse(part, hacher(i, graine, 881));
      if (s < 0.05) continue;
      const r = p.r * s;
      // Un cerne de terre nue au pied, là où la tige a gardé la neige à distance.
      pieds2.push({ x: p.x, y: p.y, r: r * 0.42 });
      const n = port === 'coussins' ? 11 : port === 'disques' ? 2 : port === 'herbes' ? 6 : 4;
      const long = r * (port === 'coussins' ? 0.95 : port === 'disques' ? 1.1 : port === 'epines' ? 1.5 : 1.35);
      for (let k = 0; k < n; k++) {
        const a = p.g + (k / n) * 6.283 + (hacher(i, k, graine, 882) - 0.5) * 0.9;
        const l = long * (0.7 + 0.45 * hacher(i, k, graine, 883));
        const b = a + (hacher(i, k, graine, 884) - 0.5) * 0.8;
        const m = { x: p.x + Math.cos(a) * l * 0.55, y: p.y + Math.sin(a) * l * 0.55 };
        const bout = { x: m.x + Math.cos(b) * l * 0.5, y: m.y + Math.sin(b) * l * 0.5 };
        tiges.push([{ x: p.x, y: p.y }, m, bout]);
        if (port === 'epines') tiges.push([m, { x: m.x + Math.cos(a + 1) * l * 0.3, y: m.y + Math.sin(a + 1) * l * 0.3 }]);
        if (port === 'herbes' || (port === 'epines' && k % 2)) continue;
        tetes.push({ ...bout, r: r * (port === 'disques' ? 0.42 : port === 'coussins' ? 0.1 : 0.16) });
      }
    }
    if (!tiges.length) return;
    const [bois, tete] = { tetes: ['#a57d4a', '#6d4628'], coussins: ['#8f9377', '#7b6f86'], epines: ['#7d4a34', '#c03a2c'], disques: ['#94713f', '#4f3420'], herbes: ['#b59458', '#8f6b3a'] }[port] as [string, string];
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    ronds(ctx, pieds2, alpha(assombrir(PALETTE.terre, 0.35), 0.75));
    traits(ctx, encre, TRAIT.fin * 2, tiges);
    traits(ctx, bois, TRAIT.fin * 1.1, tiges);
    ronds(ctx, tetes, tete, encre);
    // Un chapeau de neige sur chaque tête, et la lumière sur les baies.
    const dessus = tetes.map((q) => ({ x: q.x + L.x * q.r * 0.35, y: q.y + L.y * q.r * 0.35, r: q.r * (port === 'epines' ? 0.35 : 0.62 * t.neige) }));
    ronds(ctx, dessus, port === 'epines' ? eclaircir(tete, 0.6) : blanc(0.95, env.nuit));
    ctx.restore();
  });
}

/** Bord d'une planche de terre, repris à l'encre sur la neige. */
export function cernerPlanche(ctx: Ctx, env: Env, bord: readonly Vec[], graine: number, ep: number = TRAIT.moyen): void {
  siHiver(env, graine, (t) => {
    const k = t.neige;
    if (k > 0.004) contourEncre(ctx, bord, { ep, graine, couleur: alpha(PALETTE.encreDouce, 0.9 * k) });
  });
}

/** Rangs d'un potager l'hiver : sillons de terre nue, paille en paillis sur les buttes, et ce qui reste planté. */
export function rangsHiver(ctx: Ctx, env: Env, o: { l: number; h: number; rangs: number; modele: number; graine: number }): void {
  const { l, h, rangs, modele, graine } = o;
  siHiver(env, graine, (t) => {
    const pas = h / rangs;
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    // Sillons : la neige s'y tasse mal, une ligne brune s'y lit toujours, plus ou moins large.
    for (const [ep, c, a] of [[0.13, assombrir(PALETTE.terre, 0.3), 0.85], [0.05, assombrir(PALETTE.terre, 0.6), 0.8]] as const) {
      ctx.beginPath();
      for (let j = 0; j <= rangs; j++) {
        for (let x = -l * 0.48; x < l * 0.47; x += 0.14) {
          if (hacher(Math.round(x * 50), j, graine, 885) < 0.2) continue;
          const y = (j / rangs - 0.5) * h + (hacher(Math.round(x * 50), j, graine, 886) - 0.5) * 0.05;
          ctx.moveTo(x, y);
          ctx.lineTo(x + 0.11, y + (hacher(j, Math.round(x * 50), graine) - 0.5) * 0.03);
        }
      }
      ctx.strokeStyle = alpha(c, a * t.neige);
      ctx.lineWidth = ep * (0.4 + 0.6 * t.neige);
      ctx.stroke();
    }
    // Paillis : brins de paille couchés dans le sens du rang, par nappes.
    const lots: Vec[][][] = [[], [], []];
    for (let j = 0; j < rangs; j++) {
      const y0 = ((j + 0.5) / rangs - 0.5) * h;
      const n = Math.round(l * 58);
      for (let i = 0; i < n; i++) {
        const x = (hacher(i, j, graine, 887) - 0.5) * l * 0.93;
        const nappe = hacher(Math.floor((x + 9) / 0.34), j, graine, 888);
        const s = pousse(t.h * 0.5, nappe * 0.8 + 0.2 * hacher(i, j, graine, 889), 0.5);
        if (s < 0.05) continue;
        const y = y0 + (hacher(i, j, graine, 890) - 0.5) * pas * 0.5;
        const a = (hacher(i, j, graine, 891) - 0.5) * 1.5;
        const d = (0.06 + 0.07 * hacher(i, j, graine, 892)) * s;
        lots[i % 3]!.push([{ x: x - Math.cos(a) * d, y: y - Math.sin(a) * d }, { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d }]);
      }
    }
    traits(ctx, alpha(assombrir(PALETTE.paille, 0.62), 0.75), 0.045, lots.flat());
    [assombrir(PALETTE.paille, 0.2), PALETTE.paille, eclaircir(PALETTE.paille, 0.4)].forEach((c, k) => traits(ctx, c, 0.02, lots[k]!));
    // Trognons de choux, poireaux d'hiver, ou tiges de courges desséchées, un pied sur deux ou trois.
    const nb = modele === 1 ? 12 : 7;
    for (let j = 0; j < rangs; j++) {
      const y = ((j + 0.5) / rangs - 0.5) * h;
      for (let i = 0; i < nb; i++) {
        const s = pousse(t.h * 0.85, hacher(i, j, graine, 893));
        if (s < 0.08) continue;
        const x = ((i + 0.5) / nb - 0.5) * l * 0.92;
        if (modele === 1 && j % 2) {
          const eventail = [-1, 1].flatMap((c) => [0.75, 1, 1.25].map((k) => [{ x, y }, { x: x + c * 0.05 * k, y: y + c * 0.17 * s * k }]));
          traits(ctx, PALETTE.encre, 0.055, eventail);
          traits(ctx, verdure('#4f8a78', { ...t, h: 0.25, a: 0 }), 0.032, eventail);
        } else {
          const r = (modele === 2 ? 0.05 : 0.065) * s;
          ronds(ctx, [{ x, y, r }], melanger(PALETTE.boisClair, j % 2 ? '#8b6a9c' : '#8fa070', 0.4), PALETTE.encre);
          ronds(ctx, [{ x, y, r: r * 0.45 }], '#e6d6a8');
        }
      }
    }
    ctx.restore();
  });
}
