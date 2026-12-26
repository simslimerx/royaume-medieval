import type { ObjetScene, Vec } from '../contrat';
import { ajouter, contourEncre, echelleCtx, remplir, tracer } from '../encre';
import { boite, rectangle } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { tissu, voilePeint } from '../textures';
import { biseau, ombreContact, ombreInterne } from '../volume';
import { type Ctx, type Plan, filet, leLong, onduler, rectangleRond } from './outils';

/** Tapis de taille libre : le nombre de motifs s'adapte, leur taille reste la même. */

/** Bande entre deux rectangles centrés. */
function bande(ctx: Ctx, l: number, h: number, ep: number, couleur: string): void {
  ctx.beginPath();
  ajouter(ctx, rectangle(0, 0, l, h));
  ajouter(ctx, rectangle(0, 0, l - 2 * ep, h - 2 * ep));
  ctx.fillStyle = couleur;
  ctx.fill('evenodd');
}

/** Trame par-dessus les motifs : ils ont l'air tissés, pas imprimés. */
function trame(ctx: Ctx, forme: readonly Vec[]): void {
  if (echelleCtx(ctx) < 34) return;
  const b = boite(forme);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  ctx.lineWidth = 0.008;
  ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.17);
  ctx.beginPath();
  for (let y = b.y0; y < b.y1; y += 0.026) {
    ctx.moveTo(b.x0, y);
    ctx.lineTo(b.x1, y);
  }
  ctx.stroke();
  ctx.restore();
}

function franges(ctx: Ctx, l: number, h: number, f: number, teinte: string, graine: number): void {
  for (const [c, ep] of [[PALETTE.encre, 0.026], [teinte, 0.013]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = Math.max(ep, 0.7 / echelleCtx(ctx));
    ctx.lineCap = 'round';
    ctx.beginPath();
    const n = Math.round(h / 0.042);
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const y = ((i + 0.5) / n - 0.5) * (h - 0.03);
        const d = Math.sin(i * 2.7 + graine) * 0.014;
        ctx.moveTo(s * (l / 2 - f - 0.01), y);
        ctx.quadraticCurveTo(s * (l / 2 - f * 0.5), y, s * (l / 2 - 0.012 - Math.abs(d) * 0.6), y + d);
      }
    }
    ctx.stroke();
  }
}

const losange = (x: number, y: number, a: number, b: number): Vec[] => [{ x: x - a, y }, { x, y: y - b }, { x: x + a, y }, { x, y: y + b }];

/** Rosace à lobes, étirée. */
function rosace(rx: number, ry: number, lobes: number, creux: number): Vec[] {
  return Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const k = 1 - creux + creux * Math.abs(Math.cos((a * lobes) / 2));
    return { x: Math.cos(a) * rx * k, y: Math.sin(a) * ry * k };
  });
}

function rougeMedaillon(ctx: Ctx, p: Plan, l: number, h: number): void {
  const rouge = p.nuance(p.teinte ?? PALETTE.tissuRouge, 1, 0.09);
  const fonce = assombrir(rouge, 0.38);
  const or = p.nuance('#d9a640', 2, 0.07);
  const petit = Math.min(l, h);
  const b = Math.min(0.15, petit * 0.14);
  bande(ctx, l, h, 0.035, fonce);
  bande(ctx, l - 0.07, h - 0.07, b, or);
  // Dents de loup dans la bordure.
  const milieu = rectangle(0, 0, l - 0.07 - b, h - 0.07 - b);
  leLong(milieu, 0.1, (x, y, a) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const t = b * 0.31;
    remplir(ctx, [[-0.042, 0], [0, -t], [0.042, 0], [0, t]].map(([u, v]) => ({ x: x + u! * c - v! * s, y: y + u! * s + v! * c })), rouge);
  });
  const li = l - 0.07 - 2 * b;
  const hi = h - 0.07 - 2 * b;
  bande(ctx, li + 0.015, hi + 0.015, 0.018, fonce);
  bande(ctx, li - 0.07, hi - 0.07, 0.016, or);
  // Écoinçons : quart de rosace dans chaque coin du champ.
  const q = Math.min(li, hi) * 0.27;
  ctx.save();
  tracer(ctx, rectangle(0, 0, li - 0.1, hi - 0.1));
  ctx.clip();
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      ctx.save();
      ctx.translate(sx * (li / 2 - 0.05), sy * (hi / 2 - 0.05));
      remplir(ctx, rosace(q, q, 8, 0.2), fonce);
      filet(ctx, rosace(q, q, 8, 0.2), or, 0.016, true);
      filet(ctx, rosace(q * 0.55, q * 0.55, 8, 0.25), or, 0.012, true);
      ctx.restore();
    }
  }
  ctx.restore();
  // Médaillon.
  const ry = hi * 0.33;
  const rx = Math.min(li * 0.34, ry * 1.5);
  for (const s of [-1, 1]) {
    remplir(ctx, losange(s * (rx + 0.055), 0, 0.045, 0.03), or);
    filet(ctx, [{ x: s * rx * 0.9, y: 0 }, { x: s * (rx + 0.03), y: 0 }], or, 0.016);
  }
  remplir(ctx, rosace(rx, ry, 8, 0.17), or);
  remplir(ctx, rosace(rx * 0.88, ry * 0.86, 8, 0.17), fonce);
  filet(ctx, rosace(rx * 0.72, ry * 0.7, 8, 0.2), alpha(or, 0.9), 0.014, true);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillStyle = i % 2 ? '#e8d9b4' : or;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * rx * 0.36, Math.sin(a) * ry * 0.36, rx * 0.19, ry * 0.09, Math.atan2(Math.sin(a) * ry, Math.cos(a) * rx), 0, 7);
    ctx.fill();
  }
  remplir(ctx, rosace(rx * 0.17, ry * 0.18, 6, 0.1), rouge);
  filet(ctx, rosace(rx * 0.17, ry * 0.18, 6, 0.1), or, 0.014, true);
}

function aLosanges(ctx: Ctx, p: Plan, l: number, h: number): void {
  const vert = p.nuance(p.teinte ?? '#4d7f5e', 1, 0.09);
  const bleu = p.teinte ? assombrir(vert, 0.3) : p.nuance('#365f80', 2, 0.09);
  const creme = '#e3d5ad';
  const b = Math.min(0.14, Math.min(l, h) * 0.13);
  bande(ctx, l, h, b, bleu);
  leLong(rectangle(0, 0, l - b, h - b), 0.115, (x, y, _a, i) => remplir(ctx, losange(x, y, 0.024, 0.024), i % 2 ? creme : PALETTE.or));
  bande(ctx, l - 2 * b + 0.02, h - 2 * b + 0.02, 0.022, creme);
  const li = l - 2 * b - 0.03;
  const hi = h - 2 * b - 0.03;
  const nx = Math.max(1, Math.round(li / 0.38));
  const ny = Math.max(1, Math.round(hi / 0.34));
  const a = li / nx / 2;
  const c = hi / ny / 2;
  ctx.save();
  tracer(ctx, rectangle(0, 0, li, hi));
  ctx.clip();
  for (let i = 0; i <= nx * 2; i++) {
    for (let j = 0; j <= ny * 2; j++) {
      if ((i + j) & 1) continue;
      const x = -li / 2 + i * a;
      const y = -hi / 2 + j * c;
      const plein = i % 2 === 1;
      remplir(ctx, losange(x, y, a, c), plein ? bleu : vert);
      filet(ctx, losange(x, y, a, c), creme, 0.014, true);
      filet(ctx, losange(x, y, a * 0.64, c * 0.64), alpha(plein ? melanger(vert, creme, 0.35) : bleu, 0.95), 0.022, true);
      remplir(ctx, losange(x, y, a * 0.24, c * 0.24), plein ? PALETTE.or : creme);
    }
  }
  ctx.restore();
}

/** Tresse de chiffons enroulée du bord vers le centre. */
function tresse(ctx: Ctx, p: Plan, l: number, h: number): void {
  const accent = p.nuance(p.teinte ?? '#a34a38', 1, 0.1);
  const tons = [p.nuance('#8d6a48', 2), p.nuance('#d2b888', 3), accent, p.nuance('#d2b888', 4), p.nuance('#5f7480', 5), p.nuance('#bf9a68', 6)];
  const e = 0.075;
  const petit = Math.min(l, h);
  const r = petit * 0.36;
  const n = Math.max(2, Math.floor(petit / 2 / e));
  for (let i = 0; i < n; i++) {
    const ton = tons[(i + Math.floor(p.tirage(7) * 6)) % tons.length]!;
    const anneau = (d: number): Vec[] => rectangleRond(l - 2 * d, h - 2 * d, Math.max(0.03, r - d * 0.72));
    const bord = anneau(i * e);
    remplir(ctx, bord, ton);
    // Brins de la tresse, en épis.
    for (const [c, a, decal] of [[assombrir(ton, 0.6), 0.75, 0], [eclaircir(ton, 0.6), 0.5, 0.014]] as const) {
      ctx.strokeStyle = alpha(c, a);
      ctx.lineWidth = decal ? 0.011 : 0.013;
      ctx.lineCap = 'round';
      ctx.beginPath();
      leLong(anneau((i + 0.5) * e), 0.046, (x, y, an, k) => {
        const co = Math.cos(an);
        const s = Math.sin(an);
        const v = k % 2 ? 1 : -1;
        const pt = (u: number, w: number): [number, number] => [x + (u + decal) * co - w * s, y + (u + decal) * s + w * co];
        ctx.moveTo(...pt(-0.028, v * e * 0.42));
        ctx.quadraticCurveTo(...pt(0.012, v * e * 0.36), ...pt(0.03, -v * e * 0.08));
      });
      ctx.stroke();
    }
    contourEncre(ctx, bord, { ep: 0.015, graine: p.graine + i, couleur: assombrir(ton, 0.72) });
  }
}

export function tapis(p: Plan): ObjetScene[] {
  const { modele, graine } = p;
  const plat = modele === 2;
  const f = plat ? 0 : 0.075;
  const l = p.l - 2 * f - 0.02;
  const h = p.h - 0.02;
  const coins = plat ? Math.min(l, h) * 0.36 : 0.02;
  const forme = onduler(rectangleRond(l, h, coins), 0.008, graine, 0.12);
  return [
    {
      couche: 'tapis',
      dessiner(ctx) {
        ombreContact(ctx, forme, 0.07, 0.42);
        if (!plat) franges(ctx, p.l, h, f, '#e0cfa2', graine);
        ctx.save();
        tracer(ctx, forme);
        ctx.clip();
        if (modele === 0) {
          tissu(ctx, forme, { graine, teinte: p.nuance(p.teinte ?? PALETTE.tissuRouge, 1, 0.09), plis: 0, usure: 0.2 });
          rougeMedaillon(ctx, p, l, h);
        } else if (modele === 1) {
          aLosanges(ctx, p, l, h);
        } else {
          tresse(ctx, p, l, h);
        }
        ctx.restore();
        trame(ctx, forme);
        voilePeint(ctx, forme, { graine, force: 0.22 + p.usure * 0.16, taille: 2.2 });
        biseau(ctx, forme, 0.025, 0.7);
        ombreInterne(ctx, forme, 0.09, 0.2);
        contourEncre(ctx, forme, { ep: 0.03, graine });
      },
    },
  ];
}
