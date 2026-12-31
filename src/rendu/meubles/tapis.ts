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

// ───────────── Les plus beaux (chapitre 6), de taille fixe ─────────────

/** Le corps commun : les franges, le dessin tissé dans son contour, la trame, l'ombre et l'encre. */
function etendu(p: Plan, frange: number, teinteFrange: string, peindre: (ctx: Ctx, l: number, h: number) => void, haut = 0): ObjetScene[] {
  const [l, h] = [p.l - 2 * frange - 0.02, p.h - 0.02];
  const forme = onduler(rectangleRond(l, h, 0.02), 0.008, p.graine, 0.12);
  return [{
    couche: 'tapis',
    dessiner(ctx) {
      ombreContact(ctx, forme, 0.07 + haut, 0.42 + haut);
      if (frange) franges(ctx, p.l, h, frange, teinteFrange, p.graine);
      ctx.save();
      tracer(ctx, forme);
      ctx.clip();
      peindre(ctx, l, h);
      ctx.restore();
      if (!haut) trame(ctx, forme);
      voilePeint(ctx, forme, { graine: p.graine, force: 0.2 + p.usure * 0.12, taille: 2.2 });
      biseau(ctx, forme, 0.025 + haut, 0.7);
      ombreInterne(ctx, forme, 0.09, 0.2);
      contourEncre(ctx, forme, { ep: 0.03, graine: p.graine });
    },
  }];
}
/** Étoile à huit pointes. */
const etoile = (x: number, y: number, r: number): Vec[] => Array.from({ length: 16 }, (_, i) => { const [a, k] = [(i / 16) * Math.PI * 2, i % 2 ? r * 0.6 : r]; return { x: x + Math.cos(a) * k, y: y + Math.sin(a) * k }; });

/** Noué point par point : des étoiles en rangs, une bordure de triangles. */
export function tapisNoue(p: Plan): ObjetScene[] {
  const [champ, bord] = p.modele === 1 ? ['#a03a2c', '#2f4f72'] : ['#33567f', '#8f3327'];
  const [fond, cadre] = [p.nuance(champ, 1, 0.08), p.nuance(bord, 2, 0.08)];
  const [creme, or] = ['#eadcb4', '#d9a640'];
  return etendu(p, 0.08, '#e0cfa2', (ctx, l, h) => {
    const b = 0.21;
    remplir(ctx, rectangle(0, 0, l, h), fond);
    bande(ctx, l, h, b, cadre);
    leLong(rectangle(0, 0, l - b, h - b), 0.13, (x, y, a, i) => { const [c, s] = [Math.cos(a), Math.sin(a)]; const v = i % 2 ? 1 : -1; remplir(ctx, [[-0.055, 0.045 * v], [0.055, 0.045 * v], [0, -0.05 * v]].map(([u, w]) => ({ x: x + u! * c - w! * s, y: y + u! * s + w! * c })), i % 2 ? creme : or); });
    for (const [d, ep] of [[0.03, 0.018], [b - 0.018, 0.022]] as const) bande(ctx, l - 2 * d, h - 2 * d, ep, creme);
    const [li, hi] = [l - 2 * b - 0.06, h - 2 * b - 0.06];
    const [nx, ny] = [Math.max(2, Math.round(li / 0.42)), Math.max(1, Math.round(hi / 0.4))];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const [x, y] = [((i + 0.5) / nx - 0.5) * li, ((j + 0.5) / ny - 0.5) * hi];
      const c = (i + j) % 2 ? or : creme;
      remplir(ctx, etoile(x, y, 0.155), c);
      filet(ctx, etoile(x, y, 0.155), alpha(PALETTE.encre, 0.55), 0.01, true);
      remplir(ctx, etoile(x, y, 0.09), (i + j) % 2 ? fond : cadre);
      remplir(ctx, losange(x, y, 0.032, 0.032), c);
      if (i < nx - 1 && j < ny - 1) remplir(ctx, losange(x + li / nx / 2, y + hi / ny / 2, 0.05, 0.05), cadre);
    }
  });
}

/** Une laine longue et serrée, crème, où de grandes rosaces font relief. */
export function tapisHauteLaine(p: Plan): ObjetScene[] {
  const teinte = p.nuance(p.modele === 1 ? '#6f3a5c' : '#47704f', 1, 0.08);
  const creme = p.nuance('#e9dcc0', 2, 0.05);
  return etendu(p, 0, creme, (ctx, l, h) => {
    remplir(ctx, rectangle(0, 0, l, h), creme);
    bande(ctx, l - 0.16, h - 0.16, 0.13, teinte);
    bande(ctx, l - 0.52, h - 0.52, 0.03, alpha(teinte, 0.85));
    const fleur = (x: number, y: number, r: number, f: string, c: string): void => {
      ctx.save();
      ctx.translate(x, y);
      remplir(ctx, rosace(r, r, 8, 0.22), f);
      filet(ctx, rosace(r, r, 8, 0.22), assombrir(f, 0.35), 0.016, true);
      remplir(ctx, rosace(r * 0.66, r * 0.66, 8, 0.25), c);
      remplir(ctx, rosace(r * 0.32, r * 0.32, 6, 0.15), '#c9953c');
      ctx.restore();
    };
    for (const x of [-0.31, 0, 0.31]) fleur(x * l, 0, Math.min(0.42, h * 0.21) * (x ? 0.8 : 1.1), teinte, creme);
    for (const x of [-0.155, 0.155]) for (const s of [-1, 1]) fleur(x * l, s * h * 0.2, 0.16, eclaircir(teinte, 0.22), creme);
    // Les mèches : de courts brins penchés, clairs et sombres, partout.
    if (echelleCtx(ctx) < 26) return;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.012;
    for (const [c, a, d] of [['#5d4a34', 0.3, 0], ['#fffaf0', 0.42, 0.5]] as const) {
      ctx.strokeStyle = alpha(c, a);
      ctx.beginPath();
      for (let y = -h / 2 + 0.03, j = 0; y < h / 2; y += 0.055, j++) for (let x = -l / 2 + ((j % 2) + d) * 0.03, i = 0; x < l / 2; x += 0.06, i++) {
        const v = Math.sin(i * 12.99 + j * 78.23 + p.graine) * 0.018;
        ctx.moveTo(x + v, y);
        ctx.lineTo(x + v * 2 + 0.012, y + 0.036);
      }
      ctx.stroke();
    }
  }, 0.03);
}

/** Un champ de rinceaux d'or autour d'un grand médaillon, dans une bordure fleurie. */
export function tapisApparat(p: Plan): ObjetScene[] {
  const fond = p.nuance(p.modele === 1 ? '#22315c' : '#7a1e35', 1, 0.06);
  const cadre = p.nuance(p.modele === 1 ? '#7a1e35' : '#22315c', 2, 0.06);
  const [or, clair] = ['#e0ad3e', '#f3e2b0'];
  return etendu(p, 0.09, or, (ctx, l, h) => {
    const b = 0.3;
    tissu(ctx, rectangle(0, 0, l, h), { graine: p.graine, teinte: fond, plis: 0, usure: 0.05 });
    bande(ctx, l, h, b, cadre);
    for (const [d, ep] of [[0, 0.03], [0.045, 0.012], [b - 0.05, 0.012], [b - 0.03, 0.035]] as const) bande(ctx, l - 2 * d, h - 2 * d, ep, or);
    // La bordure : une fleur, une feuille, une fleur…
    leLong(rectangle(0, 0, l - b, h - b), 0.24, (x, y, a, i) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      if (i % 2) { remplir(ctx, losange(0, 0, 0.075, 0.03), or); filet(ctx, [{ x: -0.1, y: 0 }, { x: 0.1, y: 0 }], clair, 0.009); }
      else { remplir(ctx, rosace(0.072, 0.072, 6, 0.3), clair); remplir(ctx, rosace(0.036, 0.036, 6, 0.2), or); }
      ctx.restore();
    });
    const [li, hi] = [l - 2 * b - 0.06, h - 2 * b - 0.06];
    const [rx, ry] = [li * 0.25, hi * 0.34];
    // Des volutes, dans les quatre coins, et leurs feuilles.
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      ctx.save();
      ctx.scale(sx, sy);
      for (const [cx, cy, r, tour] of [[li * 0.37, hi * 0.3, 0.2, 1], [li * 0.18, hi * 0.4, 0.13, -1], [li * 0.42, hi * 0.08, 0.12, -1]] as const) {
        const spirale = Array.from({ length: 26 }, (_, i) => { const [k, a] = [1 - i / 30, tour * i * 0.36 + 0.6]; return { x: cx + Math.cos(a) * r * k, y: cy + Math.sin(a) * r * k }; });
        filet(ctx, spirale, assombrir(or, 0.35), 0.034);
        filet(ctx, spirale, or, 0.021);
        for (const i of [2, 7, 12]) { const q = spirale[i]!; remplir(ctx, losange(q.x + 0.02, q.y + 0.02, 0.036, 0.018), clair); }
        remplir(ctx, rosace(r * 0.2, r * 0.2, 5, 0.2).map((q) => ({ x: q.x + cx, y: q.y + cy })), clair);
      }
      ctx.restore();
    }
    remplir(ctx, rosace(rx, ry, 12, 0.14), or);
    remplir(ctx, rosace(rx * 0.92, ry * 0.91, 12, 0.14), cadre);
    filet(ctx, rosace(rx * 0.78, ry * 0.76, 12, 0.16), or, 0.016, true);
    remplir(ctx, rosace(rx * 0.56, ry * 0.56, 8, 0.24), or);
    remplir(ctx, rosace(rx * 0.48, ry * 0.47, 8, 0.24), fond);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; remplir(ctx, losange(Math.cos(a) * rx * 0.28, Math.sin(a) * ry * 0.28, 0.05, 0.026), i % 2 ? clair : or); }
    remplir(ctx, rosace(rx * 0.13, ry * 0.14, 6, 0.15), clair);
  });
}
