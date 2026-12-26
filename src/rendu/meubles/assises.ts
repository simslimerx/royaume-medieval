import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { type Ctx, type Plan, boule, coussin, cylindre, etoffe, filet, fleuron, latte, leLong, lustre, objetMeuble, onduler, patine, plateau, poteau } from './outils';

/** Bûche (niveau 1), tabouret (niveau 2) et banc à coussins (niveau 4). Le dossier est du côté y négatif. */

/** Tranche de bois : cernes, cœur et fentes. */
export function tranche(ctx: Ctx, forme: readonly Vec[], x: number, y: number, rx: number, ry: number, teinte: string, graine: number): void {
  remplir(ctx, forme, teinte);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  const [cx, cy] = [x + rx * (hacher(graine, 1) - 0.5) * 0.3, y + ry * (hacher(graine, 2) - 0.5) * 0.3];
  for (const [i, k] of [0.18, 0.33, 0.47, 0.63, 0.78, 0.91].entries()) filet(ctx, ovale(cx * (1 - k) + x * k, cy * (1 - k) + y * k, rx * k, ry * k, graine, 0.05, 0, 26), alpha(assombrir(teinte, 0.55), i % 2 ? 0.75 : 0.5), i % 2 ? 0.012 : 0.008, true);
  for (let i = 0; i < 3; i++) {
    const a = graine * 1.3 + i * 2.1;
    const d = i ? 0.55 : 0.95;
    filet(ctx, [{ x: cx, y: cy }, { x: cx + Math.cos(a + 0.15) * rx * d * 0.5, y: cy + Math.sin(a + 0.15) * ry * d * 0.5 }, { x: cx + Math.cos(a) * rx * d, y: cy + Math.sin(a) * ry * d }], alpha(PALETTE.encre, 0.75), i ? 0.011 : 0.018);
  }
  ctx.restore();
}

export function buche(p: Plan) {
  const { l, h, modele, graine } = p;
  const ecorce = p.nuance(['#7a5638', '#8c6546', '#80603f'][modele]!, 2, 0.13);
  const coeur = p.nuance(p.teinte ?? '#d8ae70', 1, 0.09);
  if (modele === 0) {
    // Rondin scié, debout : écorce fendue, une branche coupée sur le côté.
    const r = l / 2 - 0.03;
    const dehors = ovale(0, 0, r, r, graine, 0.05, 0, 40).map((q, i) => ({ x: q.x * (1 + 0.025 * Math.sin(i * 2.4)), y: q.y * (1 + 0.025 * Math.sin(i * 2.4)) }));
    const face = ovale(0, 0, r * 0.83, r * 0.82, graine + 1, 0.04, 0, 36);
    const a = 0.4 + p.tirage(3) * 5;
    return [
      objetMeuble(p, dehors, (ctx) => {
        const chicot = ovale(Math.cos(a) * r, Math.sin(a) * r, 0.045, 0.036, graine, 0.08, a, 14);
        remplir(ctx, chicot, coeur);
        contourEncre(ctx, chicot, { ep: 0.022, graine });
        remplir(ctx, dehors, ecorce);
        bomber(ctx, dehors, 0.4);
        ctx.strokeStyle = alpha(assombrir(ecorce, 0.7), 0.9);
        ctx.lineWidth = 0.013;
        ctx.beginPath();
        leLong(dehors, 0.042, (x, y) => {
          ctx.moveTo(x, y);
          ctx.lineTo(x * 0.84, y * 0.84);
        });
        ctx.stroke();
        contourEncre(ctx, dehors, { ep: 0.032, graine });
        tranche(ctx, face, 0, 0, r * 0.83, r * 0.82, coeur, graine);
        bomber(ctx, face, 0.24);
        contourEncre(ctx, face, { ep: 0.02, graine: graine + 1 });
      }),
    ];
  }
  if (modele === 1) {
    // Rondin couché, calé par deux cailloux ; les bouts sciés dépassent, clairs.
    const W = h * 0.68;
    const forme = onduler(rectangleArrondi(0, 0, l - 0.02, W, 0.05), 0.012, graine, 0.06);
    return [
      objetMeuble(p, forme, (ctx) => {
        for (const s of [-1, 1]) {
          const cale = ovale(s * l * 0.2, s * (W / 2 + 0.012), 0.05, 0.04, graine + s, 0.12);
          remplir(ctx, cale, '#a59a8c');
          bomber(ctx, cale, 0.55);
          contourEncre(ctx, cale, { ep: 0.02, graine });
        }
        ombreContact(ctx, forme, 0.04, 0.5);
        remplir(ctx, forme, ecorce);
        ctx.save();
        tracer(ctx, forme);
        ctx.clip();
        ecorceCouchee(ctx, l, W, ecorce, graine);
        // Écorce arrachée sur le dessus : le bois nu paraît, lustré par l'assise.
        const use = onduler([{ x: -l * 0.33, y: -0.03 }, { x: -l * 0.12, y: -W * 0.21 }, { x: l * 0.2, y: -W * 0.17 }, { x: l * 0.34, y: -0.01 }, { x: l * 0.17, y: W * 0.15 }, { x: -l * 0.16, y: W * 0.12 }], 0.02, graine + 4, 0.03);
        remplir(ctx, use, assombrir(coeur, 0.1));
        for (let k = -2; k <= 2; k++) filet(ctx, [{ x: -l * (0.27 - Math.abs(k) * 0.05), y: k * 0.021 - 0.012 }, { x: 0.02, y: k * 0.024 - 0.008 }, { x: l * (0.27 - Math.abs(k) * 0.05), y: k * 0.02 - 0.012 }], alpha(assombrir(coeur, 0.55), 0.55), 0.008);
        contourEncre(ctx, use, { ep: 0.013, graine: graine + 4, couleur: assombrir(ecorce, 0.7) });
        for (const s of [-1, 1]) {
          ctx.fillStyle = coeur;
          ctx.fillRect(s < 0 ? -l / 2 : l / 2 - 0.055, -W, 0.055, W * 2);
          filet(ctx, [{ x: s * (l / 2 - 0.056), y: -W / 2 }, { x: s * (l / 2 - 0.047), y: 0 }, { x: s * (l / 2 - 0.056), y: W / 2 }], PALETTE.encre, 0.014);
        }
        ctx.restore();
        cylindre(ctx, forme, 0.6);
        contourEncre(ctx, forme, { ep: 0.032, graine });
      }),
    ];
  }
  // Demi-rondin : le plat est raboté, l'écorce reste sur les deux longs bords.
  const W = h * 0.76;
  const forme = onduler(rectangleArrondi(0, 0, l - 0.01, W, 0.02), 0.012, graine, 0.06);
  const plat = onduler(rectangle(0, 0, l - 0.014, W - 0.095), 0.012, graine + 2, 0.05);
  return [
    objetMeuble(p, forme, (ctx) => {
      for (const s of [-1, 1]) for (const c of [-1, 1]) poteau(ctx, s * l * 0.31, c * (h / 2 - 0.04), 0.07, assombrir(ecorce, 0.1), graine + s, true);
      ombreContact(ctx, forme, 0.04, 0.5);
      remplir(ctx, forme, ecorce);
      ctx.save();
      tracer(ctx, forme);
      ctx.clip();
      ecorceCouchee(ctx, l, W, ecorce, graine);
      ctx.restore();
      ctx.save();
      tracer(ctx, plat);
      ctx.clip();
      latte(ctx, 0, 0, l + 0.02, W, coeur, { graine: graine + 3, usure: 1, relief: 0, ep: 0.001 });
      // Traces de hache en travers.
      for (let i = 0; i < 6; i++) {
        const x = (i / 5 - 0.5) * l * 0.8 + (p.tirage(20 + i) - 0.5) * 0.04;
        filet(ctx, [{ x, y: -W * 0.3 }, { x: x + 0.018, y: 0 }, { x: x + 0.004, y: W * 0.28 }], alpha(PALETTE.jour, 0.5), 0.013);
        filet(ctx, [{ x: x + 0.011, y: -W * 0.3 }, { x: x + 0.028, y: 0 }, { x: x + 0.014, y: W * 0.28 }], alpha(assombrir(coeur, 0.5), 0.35), 0.009);
      }
      ctx.restore();
      contourEncre(ctx, plat, { ep: 0.016, graine: graine + 2 });
      biseau(ctx, forme, 0.035, 0.9);
      contourEncre(ctx, forme, { ep: 0.032, graine });
    }),
  ];
}

/** Fentes de l'écorce d'un rondin couché selon x. */
function ecorceCouchee(ctx: Ctx, l: number, W: number, ecorce: string, graine: number): void {
  for (const [k, c, ep] of [[1, alpha(assombrir(ecorce, 0.7), 0.75), 0.013], [2, alpha(eclaircir(ecorce, 0.4), 0.6), 0.009]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.beginPath();
    for (let i = 0; i < 34; i++) {
      const x = (hacher(graine, i, k) - 0.5) * l;
      const y = (hacher(graine, i, k, 1) - 0.5) * W;
      const t = 0.03 + 0.06 * hacher(graine, i, k, 2);
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + t / 2, y + 0.012, x + t, y - 0.002);
    }
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- Tabouret

export function tabouret(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance((modele !== 2 && p.teinte) || ['#ad7a47', '#9a6a3e', '#8c5b38'][modele]!, 1, 0.12);
  const a = l / 2;
  if (modele === 0) {
    const r = a - 0.035;
    const assise = ovale(0, 0, r, r, graine, 0.012, 0, 40);
    const pieds = [0, 1, 2].map((i) => Math.PI / 2 + 0.3 + (i / 3) * Math.PI * 2);
    return [
      objetMeuble(p, assise, (ctx) => {
        // Pieds écartés : leur bout dépasse de l'assise.
        for (const t of pieds) latte(ctx, Math.cos(t) * (a - 0.05), Math.sin(t) * (a - 0.05), 0.1, 0.05, assombrir(bois, 0.25), { angle: t, graine, ep: 0.02, arrondi: 0.015 });
        ombreContact(ctx, assise, 0.03, 0.5);
        ctx.save();
        tracer(ctx, assise);
        ctx.clip();
        plateau(ctx, 0, 0, l, h, 3, eclaircir(bois, 0.06), { graine: graine + 1, usure: p.usure, angle: p.tirage(3) - 0.5 });
        ctx.restore();
        bomber(ctx, assise, 0.35);
        ombreInterne(ctx, assise, 0.02, 0.3);
        filet(ctx, ovale(0, 0, r - 0.028, r - 0.028, graine, 0.01, 0, 36), alpha(PALETTE.encreDouce, 0.55), 0.01, true);
        contourEncre(ctx, assise, { ep: 0.032, graine });
        for (const t of pieds) tenon(ctx, Math.cos(t) * r * 0.62, Math.sin(t) * r * 0.62, t, eclaircir(bois, 0.4), graine);
      }),
    ];
  }
  if (modele === 1) {
    const c = l - 0.06;
    const assise = onduler(rectangleArrondi(0, 0, c, c, 0.03), 0.004, graine);
    return [
      objetMeuble(p, assise, (ctx) => {
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) latte(ctx, sx * (a - 0.035), sy * (a - 0.035), 0.1, 0.055, assombrir(bois, 0.25), { angle: Math.atan2(sy, sx), graine: graine + sx, ep: 0.02 });
        ombreContact(ctx, assise, 0.03, 0.5);
        plateau(ctx, 0, 0, c, c, 2, eclaircir(bois, 0.05), { graine: graine + 1, usure: p.usure });
        // Prise découpée au milieu, pour le porter.
        const prise = rectangleArrondi(0, 0, 0.11, 0.036, 0.018);
        remplir(ctx, prise, assombrir(bois, 0.8));
        filet(ctx, [{ x: -0.04, y: 0.022 }, { x: 0.04, y: 0.022 }], alpha(PALETTE.jour, 0.5), 0.009);
        contourEncre(ctx, prise, { ep: 0.014, graine });
        biseau(ctx, assise, 0.028, 0.9);
        contourEncre(ctx, assise, { ep: 0.032, graine });
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) tenon(ctx, sx * c * 0.34, sy * c * 0.34, Math.atan2(sy, sx), eclaircir(bois, 0.4), graine);
      }),
    ];
  }
  // Cadre de quatre barreaux ronds, corde tressée en damier.
  const contour = rectangleArrondi(0, 0, l - 0.02, h - 0.02, 0.03);
  const corde = p.nuance(p.teinte ?? '#d8bd84', 2, 0.08);
  const c = l - 0.09;
  return [
    objetMeuble(p, contour, (ctx) => {
      const fond = rectangle(0, 0, c, c);
      remplir(ctx, fond, assombrir(corde, 0.65));
      const n = 5;
      const t = c / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const debout = (i + j) & 1;
          const [x, y] = [(i + 0.5) * t - c / 2, (j + 0.5) * t - c / 2];
          for (let k = 0; k < 3; k++) {
            const d = (k - 1) * t * 0.31;
            const brin = debout ? rectangleArrondi(x + d, y, t * 0.27, t * 1.12, 0.012) : rectangleArrondi(x, y + d, t * 1.12, t * 0.27, 0.012);
            const base = varierDe(corde, hacher(graine, i, j, k), hacher(graine, i, j, k + 9), 0.13);
            remplir(ctx, brin, debout ? base : assombrir(base, 0.1));
            filet(ctx, brin, alpha(PALETTE.encreDouce, 0.85), 0.007, true);
          }
        }
      }
      ombreInterne(ctx, fond, 0.05, 0.35);
      for (const s of [-1, 1]) {
        latte(ctx, 0, s * (h / 2 - 0.042), l - 0.08, 0.056, bois, { graine: graine + s, ep: 0.022, arrondi: 0.025 });
        latte(ctx, s * (a - 0.042), 0, h - 0.08, 0.056, eclaircir(bois, 0.08), { angle: Math.PI / 2, graine: graine + 3 + s, ep: 0.022, arrondi: 0.025 });
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) poteau(ctx, sx * (a - 0.042), sy * (a - 0.042), 0.082, eclaircir(bois, 0.2), graine + sx, true);
    }),
  ];
}

/** Bout de pied qui traverse l'assise, fendu par son coin. */
function tenon(ctx: Ctx, x: number, y: number, angle: number, teinte: string, graine: number): void {
  const forme = ovale(x, y, 0.027, 0.027, graine, 0.03, 0, 16);
  remplir(ctx, forme, teinte);
  contourEncre(ctx, forme, { ep: 0.014, graine });
  filet(ctx, [{ x: x - Math.sin(angle) * 0.02, y: y + Math.cos(angle) * 0.02 }, { x: x + Math.sin(angle) * 0.02, y: y - Math.cos(angle) * 0.02 }], PALETTE.encre, 0.012);
}

// ---------------------------------------------------------------- Banc à coussins

export function bancCoussins(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(['#6d3b26', '#7a4a2a', '#603524'][modele]!, 1, 0.08);
  const or = p.nuance(PALETTE.or, 2, 0.06);
  const [a, b] = [l / 2, h / 2];
  const contour = rectangle(0, 0, l, h);
  const dos = 0.1;
  const bras = 0.085;
  const li = l - 2 * bras;
  const ci = { y: -b + dos + (h - dos) / 2 - 0.004, h: h - dos - 0.03 };
  return [
    objetMeuble(p, contour, (ctx) => {
      plateau(ctx, 0, 0.03, l - 0.05, h - 0.07, 3, bois, { graine, usure: 0.1 });
      contourEncre(ctx, rectangle(0, 0.03, l - 0.05, h - 0.07), { ep: 0.026, graine });
      ombreInterne(ctx, rectangle(0, 0.05, li, h - 0.1), 0.06, 0.5);
      const jeu = (k: number): number => (p.tirage(k) - 0.5) * 0.07;
      if (modele === 0) {
        const rouge = p.nuance(p.teinte ?? '#9c2c33', 3, 0.08);
        for (const s of [-1, 1]) {
          carreau(ctx, (s * li) / 4, ci.y, li / 2 - 0.03, ci.h, rouge, or, graine + s);
          coussin(ctx, s * (li / 2 - 0.16), -b + dos + 0.1, 0.25, 0.19, p.nuance('#d9a441', 4), graine + 6 + s, { angle: s * -0.35 + jeu(5 + s), bouton: true });
        }
      } else if (modele === 1) {
        const bleu = p.nuance(p.teinte ?? '#34588f', 3, 0.08);
        for (const i of [-1, 0, 1]) carreau(ctx, (i * li) / 3, ci.y, li / 3 - 0.02, ci.h, i ? bleu : p.nuance('#d6a23c', 4, 0.06), i ? or : '#8e2b38', graine + i);
      } else {
        // Un seul matelas piqué, trois petits coussins contre le dossier.
        const vert = p.nuance(p.teinte ?? '#33705a', 3, 0.08);
        carreau(ctx, 0, ci.y, li - 0.02, ci.h, vert, or, graine);
        const teintes = ['#9c2c33', '#e2cf9c', '#6b3a6e'];
        [-0.36, 0.02, 0.35].forEach((u, i) => coussin(ctx, u * li, -b + dos + 0.105, 0.29, 0.2, p.nuance(teintes[i]!, 20 + i, 0.08), graine + 9 + i, { angle: [-0.16, 0.05, 0.22][i]! + jeu(10 + i), bouton: true }));
      }
      // Accoudoirs à crosse, puis le dossier sculpté.
      for (const s of [-1, 1]) {
        const x = s * (a - bras / 2 - 0.004);
        const bras_ = rectangleArrondi(x, 0.01, bras, h - 0.04, 0.03);
        ombreContact(ctx, bras_, 0.05, 0.55);
        latte(ctx, x, 0.01, h - 0.04, bras, eclaircir(bois, 0.12), { angle: Math.PI / 2, graine: graine + 6 + s, usure: 0.1, ep: 0.026, arrondi: 0.03 });
        lustre(ctx, bras_, graine + s, 0.3);
        boule(ctx, x, b - 0.052, 0.044, eclaircir(bois, 0.2), graine);
        boule(ctx, x, b - 0.052, 0.018, or, graine);
      }
      const n = 36;
      const dossier: Vec[] = [
        { x: -a + 0.02, y: -b + 0.006 }, { x: a - 0.02, y: -b + 0.006 },
        ...Array.from({ length: n + 1 }, (_, i) => {
          const u = 1 - (i / n) * 2;
          return { x: u * (a - 0.02), y: -b + dos * (0.78 + 0.22 * Math.abs(Math.cos(u * Math.PI * 1.5))) };
        }),
      ];
      ombreContact(ctx, dossier, 0.06, 0.55);
      remplir(ctx, dossier, eclaircir(bois, 0.16));
      for (const k of [0.25, 0.6]) filet(ctx, [{ x: -a + 0.04, y: -b + dos * k }, { x: 0, y: -b + dos * (k + 0.05) }, { x: a - 0.04, y: -b + dos * k }], alpha(assombrir(bois, 0.6), 0.5), 0.009);
      lustre(ctx, dossier, graine, 0.28);
      biseau(ctx, dossier, 0.02, 1);
      contourEncre(ctx, dossier, { ep: 0.026, graine });
      filet(ctx, [{ x: -a + 0.12, y: -b + dos * 0.42 }, { x: a - 0.12, y: -b + dos * 0.42 }], or, 0.011);
      for (const u of [-0.5, 0, 0.5]) {
        fleuron(ctx, u * l * 0.63, -b + dos * 0.45, 0.046, 6, PALETTE.encre, PALETTE.encre);
        fleuron(ctx, u * l * 0.63, -b + dos * 0.45, 0.037, 6, or, '#a5342b');
      }
      for (const s of [-1, 1]) {
        poteau(ctx, s * (a - 0.052), -b + 0.054, 0.102, eclaircir(bois, 0.2), graine + 12 + s, true);
        boule(ctx, s * (a - 0.052), -b + 0.054, 0.024, or, graine);
      }
    }),
  ];
}

/** Coussin d'assise épais : passepoil, capitons. */
function carreau(ctx: Ctx, x: number, y: number, l: number, h: number, teinte: string, galon: string, graine: number): void {
  const forme = onduler(rectangleArrondi(x, y, l, h, 0.045), 0.005, graine + 40);
  const nx = Math.max(2, Math.round(l / 0.2));
  etoffe(ctx, forme, { graine: graine + 40, teinte, plis: 0.15, usure: 0, epaisseur: 0.05, ep: 0.026 }, () => {
    for (let i = 0; i < nx; i++) for (const s of [-1, 1]) bomber(ctx, rectangleArrondi(x + ((i + 0.5) / nx - 0.5) * l, y + (s * h) / 4, l / nx, h / 2, 0.04), 0.26);
    // Capitons et plis qui en partent.
    for (let i = 1; i < nx; i++) {
      const q = { x: x + (i / nx - 0.5) * l, y };
      for (const [dx, dy] of [[0.045, 0.045], [-0.045, 0.045], [0.045, -0.045], [-0.045, -0.045]] as const) filet(ctx, [q, { x: q.x + dx, y: q.y + dy }], alpha(assombrir(teinte, 0.6), 0.55), 0.01);
    }
    filet(ctx, rectangleArrondi(x, y, l - 0.055, h - 0.055, 0.03), galon, 0.013, true);
  });
  for (let i = 1; i < nx; i++) boule(ctx, x + (i / nx - 0.5) * l, y, 0.014, galon, graine);
}
