import { bruit1, hacher } from '../alea';
import type { Vec } from '../contrat';
import { ajouter, contourEncre, remplir, tracer } from '../encre';
import { boite, courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { tissu, voilePeint } from '../textures';
import { biseau, bomber, ombreContact, versLumiere } from '../volume';
import { type Ctx, couture, filet, leLong, lustre } from './outils';

/** Briques des meubles riches (niveaux 5 à 9) : dorures, métaux polis, marbre, marqueterie, velours, rideaux, pierres serties. */

/** Trait de métal : encre dessous, métal, reflet décalé vers la lumière. */
export function dorure(ctx: Ctx, pts: readonly Vec[], or: string, ep = 0.014, ferme = false): void {
  filet(ctx, pts, PALETTE.encre, ep + 0.013, ferme);
  filet(ctx, pts, or, ep, ferme);
  if (ep < 0.012) return;
  const L = versLumiere(ctx);
  filet(ctx, pts.map((q) => ({ x: q.x + L.x * ep * 0.22, y: q.y + L.y * ep * 0.22 })), alpha('#fff6cf', 0.7), ep * 0.3, ferme);
}

/** Surface de métal poli : le ciel s'y reflète en bandes, claires puis sombres. */
export function metal(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, o: { ep?: number; relief?: number } = {}): void {
  remplir(ctx, forme, teinte);
  const L = versLumiere(ctx);
  const b = boite(forme);
  const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const r = (Math.abs(L.x) * (b.x1 - b.x0) + Math.abs(L.y) * (b.y1 - b.y0)) / 2;
  const g = ctx.createLinearGradient(cx + L.x * r, cy + L.y * r, cx - L.x * r, cy - L.y * r);
  const j = (hacher(graine, 401) - 0.5) * 0.08;
  for (const [t, c, a] of [[0, PALETTE.jour, 0.55], [0.2 + j, PALETTE.jour, 0.05], [0.33 + j, PALETTE.fondOmbre, 0.17], [0.45 + j, '#fff6d8', 0.6], [0.54 + j, '#fff6d8', 0], [0.8, PALETTE.fondOmbre, 0.22], [1, PALETTE.jour, 0.12]] as const) g.addColorStop(t, alpha(c, a));
  remplir(ctx, forme, g);
  voilePeint(ctx, forme, { graine, force: 0.16, taille: 1.3 });
  biseau(ctx, forme, o.relief ?? 0.016, 0.9);
  contourEncre(ctx, forme, { ep: o.ep ?? 0.02, graine });
}

/** Rang de perles le long d'un contour, en quatre remplissages seulement. */
export function perles(ctx: Ctx, poly: readonly Vec[], pas: number, r: number, couleur: string): void {
  const L = versLumiere(ctx);
  const pts: Vec[] = [];
  leLong(poly, pas, (x, y) => pts.push({ x, y }));
  for (const [c, k, d] of [[PALETTE.encre, 1.4, 0], [assombrir(couleur, 0.2), 1, 0], [couleur, 0.74, 0.18], ['#fff8dc', 0.3, 0.42]] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (const q of pts) {
      const [x, y] = [q.x + L.x * r * d, q.y + L.y * r * d];
      ctx.moveTo(x + r * k, y);
      ctx.arc(x, y, r * k, 0, 7);
    }
    ctx.fill();
  }
}

/** Pierre taillée dans son chaton d'or : table claire, facettes, étincelle. */
export function gemme(ctx: Ctx, x: number, y: number, r: number, teinte: string, sertie?: string, o: { cotes?: number; rx?: number } = {}): void {
  const L = versLumiere(ctx);
  const n = o.cotes ?? 8;
  const etire = o.rx ?? 1;
  const tour = n === 4 ? 0 : Math.PI / n;
  const poly = (k: number): Vec[] => Array.from({ length: n }, (_, i) => ({ x: x + Math.cos(tour + (i / n) * Math.PI * 2) * r * k * etire, y: y + Math.sin(tour + (i / n) * Math.PI * 2) * r * k }));
  if (sertie) {
    remplir(ctx, ovale(x, y, r * 1.42 * etire + 0.008, r * 1.42 + 0.008, 1, 0, 0, 20), PALETTE.encre);
    const chaton = ovale(x, y, r * 1.42 * etire, r * 1.42, 1, 0, 0, 20);
    remplir(ctx, chaton, sertie);
    bomber(ctx, chaton, 0.6);
  }
  const bord = poly(1);
  const table = poly(0.52);
  remplir(ctx, poly(1.12), PALETTE.encre);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = tour + ((i + 0.5) / n) * Math.PI * 2;
    // Une facette opposée sur deux renvoie aussi la lumière : c'est ce qui fait « taillé ».
    const f = Math.cos(a) * L.x + Math.sin(a) * L.y;
    remplir(ctx, [bord[i]!, bord[j]!, table[j]!, table[i]!], f > 0 ? eclaircir(teinte, f * 0.55) : i % 2 ? assombrir(teinte, -f * 0.6) : melanger(assombrir(teinte, 0.3), '#ffffff', 0.12));
  }
  remplir(ctx, table, melanger(teinte, '#ffffff', 0.22));
  ctx.fillStyle = '#fffdf2';
  ctx.beginPath();
  ctx.arc(x + L.x * r * 0.34, y + L.y * r * 0.34, Math.max(0.0035, r * 0.17), 0, 7);
  ctx.fill();
}

/** Tige ondulée à feuilles, de (x0, y0) à (x1, y1). Encre puis métal : quatre tracés en tout. */
export function rinceau(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, amp: number, n: number, or: string, feuille = eclaircir(or, 0.2), encre = true): void {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const L = Math.hypot(dx, dy) || 1;
  const pt = (u: number, v: number): Vec => ({ x: x0 + dx * u - (dy / L) * v, y: y0 + dy * u + (dx / L) * v });
  const tige = Array.from({ length: n * 6 + 1 }, (_, i) => pt(i / (n * 6), Math.sin((i / 6) * Math.PI) * amp * 0.6));
  const cap = Math.atan2(dy, dx);
  const ep = Math.min(0.014, amp * 0.3);
  const feuilles = (e: number): void => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1;
      for (const [u, v, a, t] of [[0.5, s * 0.75, s * 0.7, 0.62], [0.95, s * -0.62, s * -0.9, 0.5]] as const) {
        const q = pt((i + u) / n, v * amp * -0.75);
        ctx.moveTo(q.x, q.y);
        ctx.ellipse(q.x, q.y, amp * t + e, amp * t * 0.42 + e, cap - a, 0, 7);
      }
    }
    ctx.fill();
  };
  if (encre) {
    filet(ctx, tige, PALETTE.encre, ep + 0.011);
    ctx.fillStyle = PALETTE.encre;
    feuilles(0.006);
  }
  filet(ctx, tige, or, ep);
  ctx.fillStyle = feuille;
  feuilles(0);
}

/** Fleur de lys, tête vers y négatif. `r` : demi-hauteur. */
export function lys(ctx: Ctx, x: number, y: number, r: number, or: string, encre = true): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.bezierCurveTo(x + r * 0.42, y - r * 0.5, x + r * 0.32, y - r * 0.1, x + r * 0.12, y + r * 0.2);
  ctx.lineTo(x + r * 0.16, y + r * 0.95);
  ctx.lineTo(x - r * 0.16, y + r * 0.95);
  ctx.lineTo(x - r * 0.12, y + r * 0.2);
  ctx.bezierCurveTo(x - r * 0.32, y - r * 0.1, x - r * 0.42, y - r * 0.5, x, y - r);
  for (const s of [1, -1]) {
    ctx.moveTo(x + s * r * 0.1, y + r * 0.3);
    ctx.bezierCurveTo(x + s * r * 0.3, y - r * 0.6, x + s * r * 0.95, y - r * 0.7, x + s * r * 0.85, y + r * 0.05);
    ctx.bezierCurveTo(x + s * r * 0.7, y - r * 0.2, x + s * r * 0.4, y - r * 0.05, x + s * r * 0.22, y + r * 0.45);
    ctx.closePath();
  }
  if (encre) {
    ctx.strokeStyle = PALETTE.encre;
    ctx.lineWidth = Math.min(0.014, r * 0.3);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.fillStyle = or;
  ctx.fill();
  ctx.fillRect(x - r * 0.45, y + r * 0.24, r * 0.9, r * 0.2);
}

/** Couronne royale, brodée ou gravée à plat. */
export function couronneRoyale(ctx: Ctx, x: number, y: number, r: number, or: string, pierre: string): void {
  const forme: Vec[] = ([[-1, 0.55], [-1.1, -0.35], [-0.6, 0.05], [-0.42, -0.6], [0, -0.08], [0.42, -0.6], [0.6, 0.05], [1.1, -0.35], [1, 0.55]] as const).map(([u, v]) => ({ x: x + u * r, y: y + v * r }));
  filet(ctx, forme, PALETTE.encre, 0.022, true);
  remplir(ctx, forme, or);
  bomber(ctx, forme, 0.35);
  filet(ctx, [{ x: x - r * 0.98, y: y + r * 0.22 }, { x: x + r * 0.98, y: y + r * 0.22 }], alpha(PALETTE.encre, 0.7), 0.009);
  for (const [k, c] of [[0.17, PALETTE.encre], [0.11, eclaircir(or, 0.4)]] as const) for (const [u, v] of [[-1.1, -0.42], [-0.42, -0.7], [0.42, -0.7], [1.1, -0.42]] as const) remplir(ctx, ovale(x + u * r, y + v * r, r * k, r * k, 1, 0, 0, 10), c);
  for (const u of [-0.55, 0, 0.55]) gemme(ctx, x + u * r, y + r * 0.39, r * 0.13, pierre);
}

/** Dalle de marbre poli : grandes veines qui bifurquent, reflets de fenêtre, chant arrondi. */
export function marbre(ctx: Ctx, forme: readonly Vec[], teinte: string, veine: string, graine: number, o: { n?: number; ep?: number; relief?: number; reflet?: number } = {}): void {
  remplir(ctx, forme, teinte);
  const b = boite(forme);
  const [l, h] = [b.x1 - b.x0, b.y1 - b.y0];
  const cap = 0.5 + hacher(graine, 501) * 0.5;
  const n = o.n ?? Math.max(3, Math.round((l + h) * 2.2));
  const larges = new Path2D();
  const fines = new Path2D();
  const pas = 0.05 + (l + h) * 0.02;
  for (let i = 0; i < n; i++) {
    let x = b.x0 + hacher(graine, i, 502) * l * 1.2 - l * 0.15;
    let y = b.y0 + (hacher(graine, i, 503) - 0.35) * h;
    const a0 = cap + (hacher(graine, i, 504) - 0.5) * 0.5;
    const chemin = i % 3 ? fines : larges;
    chemin.moveTo(x, y);
    for (let k = 0; k < 11; k++) {
      const a = a0 + bruit1(k * 0.8, graine + i) * 0.9;
      x += Math.cos(a) * pas;
      y += Math.sin(a) * pas;
      chemin.lineTo(x, y);
      if (k !== 4 && k !== 7) continue;
      fines.moveTo(x, y);
      fines.lineTo(x + Math.cos(a - 0.9) * pas, y + Math.sin(a - 0.9) * pas);
      fines.lineTo(x + Math.cos(a - 0.5) * pas * 2.1, y + Math.sin(a - 0.5) * pas * 2.1);
      fines.moveTo(x, y);
    }
  }
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  ctx.lineJoin = 'round';
  for (const [chemin, c, a, ep] of [[larges, veine, 0.2, 0.07], [larges, veine, 0.3, 0.03], [larges, assombrir(veine, 0.2), 0.7, 0.01], [fines, veine, 0.7, 0.009]] as const) {
    ctx.strokeStyle = alpha(c, a);
    ctx.lineWidth = ep;
    ctx.stroke(chemin);
  }
  ctx.restore();
  voilePeint(ctx, forme, { graine, force: 0.2, taille: 1.6 });
  lustre(ctx, forme, graine, o.reflet ?? 0.4);
  biseau(ctx, forme, o.relief ?? 0.026, 1);
  contourEncre(ctx, forme, { ep: o.ep ?? 0.026, graine });
}

/** Marqueterie en losanges de deux bois, à demi ombrés, dans un rectangle. */
export function losanges(ctx: Ctx, zone: readonly Vec[], pas: number, clair: string, sombre: string): void {
  const b = boite(zone);
  const nx = Math.max(1, Math.round((b.x1 - b.x0) / pas));
  const ny = Math.max(1, Math.round((b.y1 - b.y0) / pas));
  const [dx, dy] = [(b.x1 - b.x0) / nx, (b.y1 - b.y0) / ny];
  ctx.save();
  tracer(ctx, zone);
  ctx.clip();
  remplir(ctx, zone, sombre);
  const poser = (k: number, demi: boolean, couleur: string): void => {
    ctx.beginPath();
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        const [x, y] = [b.x0 + (i + 0.5) * dx, b.y0 + (j + 0.5) * dy];
        const q = [{ x: x + (dx / 2) * k, y }, { x, y: y + (dy / 2) * k }, { x: x - (dx / 2) * k, y }, { x, y: y - (dy / 2) * k }];
        ajouter(ctx, demi ? q.slice(0, 3) : q);
      }
    }
    ctx.fillStyle = couleur;
    ctx.fill();
  };
  poser(0.95, false, clair);
  poser(0.95, true, alpha(assombrir(clair, 0.45), 0.55));
  poser(0.34, false, sombre);
  ctx.restore();
  filet(ctx, zone, PALETTE.encre, 0.012, true);
}

/** Étoile taillée : chaque branche a une face claire et une face sombre. */
export function etoile(ctx: Ctx, x: number, y: number, r: number, n: number, creux: number, clair: string, sombre: string, tour = -Math.PI / 2, etire = 1): void {
  const bord = Array.from({ length: n * 2 }, (_, i) => {
    const [a, k] = [tour + (i / (n * 2)) * Math.PI * 2, i % 2 ? r * creux : r];
    return { x: x + Math.cos(a) * k * etire, y: y + Math.sin(a) * k };
  });
  filet(ctx, bord, PALETTE.encre, Math.min(0.016, r * 0.12), true);
  remplir(ctx, bord, clair);
  ctx.fillStyle = sombre;
  ctx.beginPath();
  for (let i = 0; i < n * 2; i += 2) ajouter(ctx, [{ x, y }, bord[i]!, bord[i + 1]!]);
  ctx.fill();
}

/** Rosace incrustée : couronne de pétales, étoile, bouton. */
export function rosaceIncrustee(ctx: Ctx, x: number, y: number, r: number, clair: string, sombre: string, accent: string, etire = 1): void {
  const disque = (k: number): Vec[] => ovale(x, y, r * k * etire, r * k, 1, 0, 0, 40);
  remplir(ctx, disque(1.05), PALETTE.encre);
  remplir(ctx, disque(1), sombre);
  filet(ctx, disque(0.94), clair, r * 0.05, true);
  ctx.fillStyle = accent;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const [px, py] = [x + Math.cos(a) * r * 0.74 * etire, y + Math.sin(a) * r * 0.74];
    ctx.moveTo(px, py);
    ctx.ellipse(px, py, r * 0.17 * etire, r * 0.085, Math.atan2(Math.sin(a), Math.cos(a) * etire), 0, 7);
  }
  ctx.fill();
  etoile(ctx, x, y, r * 0.6, 8, 0.55, assombrir(accent, 0.15), assombrir(accent, 0.45), -Math.PI / 2 + Math.PI / 8, etire);
  etoile(ctx, x, y, r * 0.62, 8, 0.4, clair, assombrir(clair, 0.4), -Math.PI / 2, etire);
  const bouton = ovale(x, y, r * 0.13 * etire, r * 0.13, 1, 0, 0, 14);
  remplir(ctx, bouton, accent);
  filet(ctx, bouton, PALETTE.encre, 0.009, true);
}

/** Velours : poil qui accroche la lumière en longues moires. À poser avant biseau et contour. */
export function velours(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, plis = 0.25): void {
  tissu(ctx, forme, { graine, teinte, plis, usure: 0 });
  const b = boite(forme);
  const [l, h] = [b.x1 - b.x0, b.y1 - b.y0];
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  for (let i = 0; i < 5; i++) {
    const [x, y] = [b.x0 + hacher(graine, i, 511) * l, b.y0 + hacher(graine, i, 512) * h];
    const t = 0.12 + 0.2 * hacher(graine, i, 513);
    const c = i % 2 ? alpha(assombrir(teinte, 0.6), 0.13) : alpha(eclaircir(teinte, 0.7), 0.16);
    for (const k of [1, 0.65]) remplir(ctx, ovale(x, y, t * k, t * 0.36 * k, graine + i, 0.12, -0.7, 20), c);
  }
  ctx.restore();
}

/** Capitonnage en losanges sur un rectangle : bourrelets, plis, boutons. */
export function capitons(ctx: Ctx, x: number, y: number, l: number, h: number, pas: number, teinte: string, bouton: string): void {
  const nx = Math.max(1, Math.round(l / pas));
  const ny = Math.max(1, Math.round(h / pas));
  const [dx, dy] = [l / nx, h / ny];
  const noeuds: Vec[] = [];
  const coeurs: Vec[] = [];
  for (let i = 0; i <= nx * 2; i++) for (let j = 0; j <= ny * 2; j++) ((i + j) & 1 ? coeurs : noeuds).push({ x: x - l / 2 + (i * dx) / 2, y: y - h / 2 + (j * dy) / 2 });
  const L = versLumiere(ctx);
  ctx.save();
  tracer(ctx, rectangle(x, y, l, h));
  ctx.clip();
  for (const [c, k, d] of [[alpha(eclaircir(teinte, 0.5), 0.28), 0.27, 0.05], [alpha(eclaircir(teinte, 0.8), 0.3), 0.13, 0.1]] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (const q of coeurs) {
      const [u, v] = [q.x + L.x * d * dx, q.y + L.y * d * dy];
      ctx.moveTo(u + dx * k, v);
      ctx.ellipse(u, v, dx * k, dy * k, 0, 0, 7);
    }
    ctx.fill();
  }
  ctx.strokeStyle = alpha(assombrir(teinte, 0.65), 0.7);
  ctx.lineWidth = 0.013;
  ctx.beginPath();
  for (const q of noeuds) {
    for (const s of [1, -1]) {
      ctx.moveTo(q.x, q.y);
      ctx.quadraticCurveTo(q.x + dx * 0.28, q.y + s * dy * 0.2, q.x + dx / 2, q.y + (s * dy) / 2);
    }
  }
  ctx.stroke();
  ctx.restore();
  const dedans = noeuds.filter((q) => Math.abs(q.x - x) < l / 2 - 0.01 && Math.abs(q.y - y) < h / 2 - 0.01);
  for (const [c, r, d] of [[PALETTE.encre, 0.015, 0], [bouton, 0.01, 0], ['#fff6d8', 0.0035, 0.004]] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (const q of dedans) {
      ctx.moveTo(q.x + L.x * d + r, q.y + L.y * d);
      ctx.arc(q.x + L.x * d, q.y + L.y * d, r, 0, 7);
    }
    ctx.fill();
  }
}

/** Rideau pendu le long d'une tringle, de A à B : bourrelets serrés vus par la tranche. `embrasse` (0..1) : là où un lien le serre. */
export function rideau(ctx: Ctx, ax: number, ay: number, bx: number, by: number, W: number, teinte: string, graine: number, o: { galon?: string; embrasse?: number } = {}): void {
  const L = Math.hypot(bx - ax, by - ay);
  const n = Math.max(2, Math.round(L / 0.062));
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(Math.atan2(by - ay, bx - ax));
  const serre = (u: number): number => (o.embrasse === undefined ? 1 : 1 - 0.42 * Math.exp(-(((u - o.embrasse) * L) ** 2) / 0.004));
  const bord = (u: number, s: number): Vec => ({ x: u * L, y: s * (W / 2) * serre(u) * (0.72 + 0.28 * Math.abs(Math.sin(u * n * Math.PI)) + 0.06 * bruit1(u * n * 1.7, graine + s)) });
  const us = Array.from({ length: n * 6 + 1 }, (_, i) => i / (n * 6));
  const forme = [...us.map((u) => bord(u, -1)), ...us.map((u) => bord(u, 1)).reverse()];
  ombreContact(ctx, forme, 0.045, 0.5);
  remplir(ctx, forme, teinte);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  const cote = versLumiere(ctx).x > 0 ? 1 : -1;
  // Creux entre les plis, puis dos éclairé de chaque pli.
  for (const [c, ep, du] of [[alpha(assombrir(teinte, 0.65), 0.45), 0.03, -0.12 * cote], [alpha(assombrir(teinte, 0.75), 0.8), 0.011, 0], [alpha(eclaircir(teinte, 0.6), 0.6), 0.014, 0.5 + 0.12 * cote]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.beginPath();
    for (let i = -1; i <= n + 1; i++) {
      const x = ((i + du) / n) * L;
      const g = (hacher(graine, i, 521) - 0.5) * 0.02;
      ctx.moveTo(x, -W * 0.6);
      ctx.quadraticCurveTo(x + g, 0, x + g * 0.5, W * 0.6);
    }
    ctx.stroke();
  }
  if (o.galon) for (const s of [-1, 1]) filet(ctx, us.map((u) => ({ x: u * L, y: bord(u, s).y - s * 0.016 })), o.galon, 0.014);
  ctx.restore();
  contourEncre(ctx, forme, { ep: 0.022, graine });
  if (o.embrasse !== undefined) {
    const x = o.embrasse * L;
    dorure(ctx, [{ x, y: -W * 0.34 }, { x: x + 0.01, y: 0 }, { x, y: W * 0.34 }], o.galon ?? PALETTE.or, 0.024);
  }
  ctx.restore();
}

/** Frange de fils serrés le long d'un segment, à gauche du parcours (`s` = 1) ou à droite (-1). */
export function frange(ctx: Ctx, a: Vec, b: Vec, t: number, couleur: string, s = 1): void {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [ux, uy] = [(b.x - a.x) / L, (b.y - a.y) / L];
  const n = Math.round(L / 0.022);
  for (const [c, ep] of [[PALETTE.encre, 0.018], [couleur, 0.009]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const [x, y] = [a.x + ux * L * (i / n), a.y + uy * L * (i / n)];
      const k = t * (0.85 + 0.3 * hacher(i, L, 531)) * s;
      ctx.moveTo(x, y);
      ctx.lineTo(x + uy * k + (hacher(i, 532) - 0.5) * 0.008, y - ux * k);
    }
    ctx.stroke();
  }
  dorure(ctx, [a, b], couleur, 0.012);
}

/** Gland de passementerie, pendant dans la direction `angle`. */
export function gland(ctx: Ctx, x: number, y: number, t: number, angle: number, or: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const jupe = [{ x: t * 0.35, y: -t * 0.2 }, { x: t * 1.3, y: -t * 0.36 }, { x: t * 1.38, y: 0 }, { x: t * 1.3, y: t * 0.36 }, { x: t * 0.35, y: t * 0.2 }];
  filet(ctx, jupe, PALETTE.encre, 0.016, true);
  remplir(ctx, jupe, or);
  for (const v of [-0.16, 0, 0.16]) filet(ctx, [{ x: t * 0.5, y: v * t * 0.6 }, { x: t * 1.3, y: v * t * 1.4 }], alpha(assombrir(or, 0.6), 0.75), 0.006);
  const tete = ovale(t * 0.2, 0, t * 0.27, t * 0.27, 1, 0, 0, 14);
  remplir(ctx, tete, eclaircir(or, 0.2));
  filet(ctx, tete, PALETTE.encre, 0.011, true);
  ctx.restore();
}

/** Hermine : fourrure blanche semée de petites queues noires. */
export function hermine(ctx: Ctx, forme: readonly Vec[], graine: number, pas = 0.085): void {
  const b = boite(forme);
  ombreContact(ctx, forme, 0.05, 0.5);
  remplir(ctx, forme, '#f1ead9');
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  const poils = new Path2D();
  const queues = new Path2D();
  for (let j = 0; b.y0 + j * pas * 0.7 < b.y1; j++) {
    for (let i = 0; b.x0 + i * pas < b.x1 + pas; i++) {
      const x = b.x0 + (i + (j & 1) * 0.5) * pas + (hacher(graine, i, j) - 0.5) * 0.012;
      const y = b.y0 + (j + 0.5) * pas * 0.7;
      queues.moveTo(x, y - 0.018);
      queues.lineTo(x + 0.009, y + 0.012);
      queues.lineTo(x, y + 0.02);
      queues.lineTo(x - 0.009, y + 0.012);
      queues.closePath();
      for (const d of [0.25, 0.6]) {
        poils.moveTo(x + d * pas, y - 0.012);
        poils.lineTo(x + d * pas + 0.006, y + 0.018);
      }
    }
  }
  ctx.strokeStyle = alpha('#a8967e', 0.5);
  ctx.lineWidth = 0.007;
  ctx.stroke(poils);
  ctx.fillStyle = '#2f2430';
  ctx.fill(queues);
  ctx.restore();
  biseau(ctx, forme, 0.035, 0.75);
  contourEncre(ctx, forme, { ep: 0.022, graine });
}

/** Damas : filet d'ogives, une palmette dans chaque maille, ton sur ton rehaussé d'or. */
export function damas(ctx: Ctx, zone: readonly Vec[], pas: number, clair: string, or: string): void {
  const b = boite(zone);
  const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const H = pas * 1.35;
  const nx = Math.ceil((b.x1 - b.x0) / pas / 2) + 1;
  const ny = Math.ceil((b.y1 - b.y0) / H / 2) + 1;
  ctx.save();
  tracer(ctx, zone);
  ctx.clip();
  // Chaque fil ondule d'une demi-maille ; deux fils voisins, en opposition, ferment les ogives.
  ctx.strokeStyle = clair;
  ctx.lineWidth = 0.014;
  ctx.beginPath();
  for (let i = -nx; i <= nx; i++) {
    const s = i & 1 ? 1 : -1;
    const x = cx + (i + 0.5) * pas;
    for (let k = 0; k <= ny * 16; k++) {
      const v = (k / 8 - ny) * H;
      const u = x + s * pas * 0.47 * Math.cos((v / H) * Math.PI * 2);
      if (k) ctx.lineTo(u, cy + v);
      else ctx.moveTo(u, cy + v);
    }
  }
  ctx.stroke();
  for (const [couleur, k] of [[clair, 1], [or, 0.6]] as const) {
    ctx.fillStyle = couleur;
    ctx.beginPath();
    for (let i = -nx; i <= nx; i++) {
      for (let j = -ny; j <= ny; j++) {
        const [x, y] = [cx + i * pas, cy + (j + (i & 1 ? 0 : 0.5)) * H + H * 0.1];
        for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) {
          const t = pas * 0.19 * k * (1 - Math.abs(a) * 0.25);
          const [u, v] = [Math.sin(a), -Math.cos(a)];
          ctx.moveTo(x, y);
          ctx.ellipse(x + u * t, y + v * t, t, t * 0.34, Math.atan2(v, u), 0, 7);
        }
        ctx.moveTo(x, y);
        ctx.arc(x, y + pas * 0.09 * k, pas * 0.055 * k, 0, 7);
      }
    }
    ctx.fill();
  }
  ctx.restore();
}

/** Bord de passementerie d'une étoffe rectangulaire : bande sombre, deux filets d'or, points. */
export function galonner(ctx: Ctx, x: number, y: number, l: number, h: number, w: number, fond: string, or: string): void {
  ctx.beginPath();
  ajouter(ctx, rectangle(x, y, l, h));
  ajouter(ctx, rectangle(x, y, l - 2 * w, h - 2 * w));
  ctx.fillStyle = fond;
  ctx.fill('evenodd');
  filet(ctx, rectangle(x, y, l - 0.02, h - 0.02), or, 0.012, true);
  filet(ctx, rectangle(x, y, l - 2 * w, h - 2 * w), or, 0.015, true);
  couture(ctx, rectangle(x, y, l - w, h - w), eclaircir(or, 0.35), true, Math.max(0.02, w * 0.35));
}

/** Baguette de métal moulurée, couchée selon x : gorge, listel, feuilles ou perles en relief. */
export function baguette(ctx: Ctx, x: number, y: number, L: number, W: number, or: string, graine: number, o: { angle?: number; motif?: 'feuilles' | 'perles' } = {}): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.angle ?? 0);
  const forme = rectangleArrondi(0, 0, L, W, Math.min(0.012, W * 0.2));
  ombreContact(ctx, forme, 0.035, 0.5);
  metal(ctx, forme, or, graine, { ep: 0.022 });
  for (const s of [-1, 1]) filet(ctx, [{ x: -L / 2 + 0.01, y: s * W * 0.32 }, { x: L / 2 - 0.01, y: s * W * 0.32 }], alpha(PALETTE.encre, 0.55), 0.007);
  if (o.motif === 'feuilles') rinceau(ctx, -L / 2 + 0.05, 0, L / 2 - 0.05, 0, W * 0.3, Math.max(2, Math.round(L / (W * 1.3))), eclaircir(or, 0.35), eclaircir(or, 0.45));
  else if (o.motif === 'perles') perles(ctx, [{ x: -L / 2 + 0.03, y: 0 }, { x: L / 2 - 0.03, y: 0 }], W * 0.42, W * 0.13, eclaircir(or, 0.25));
  ctx.restore();
}

/** Bouquet serré dans un vase : feuilles puis fleurs en couronnes. */
export function bouquet(ctx: Ctx, x: number, y: number, r: number, teintes: readonly string[], vase: string, graine: number): void {
  const pied = ovale(x, y, r * 0.66, r * 0.66, graine, 0.01, 0, 26);
  ombreContact(ctx, ovale(x, y, r, r, graine, 0.05, 0, 24), r * 0.35, 0.5);
  remplir(ctx, pied, vase);
  bomber(ctx, pied, 0.6);
  contourEncre(ctx, pied, { ep: 0.018, graine });
  for (const [c, e] of [[PALETTE.encre, 0.007], ['#4c8a3a', 0]] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.283 + graine;
      const [u, v] = [x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72];
      ctx.moveTo(u, v);
      ctx.ellipse(u, v, r * 0.34 + e, r * 0.15 + e, a, 0, 7);
    }
    ctx.fill();
  }
  const fleur = (u: number, v: number, t: number, c: string, i: number): void => {
    for (const [couleur, e] of [[PALETTE.encre, 0.006], [c, 0]] as const) {
      ctx.fillStyle = couleur;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.283 + i;
        const [fx, fy] = [u + Math.cos(a) * t * 0.55, v + Math.sin(a) * t * 0.55];
        ctx.moveTo(fx + t * 0.48 + e, fy);
        ctx.arc(fx, fy, t * 0.48 + e, 0, 7);
      }
      ctx.fill();
    }
    remplir(ctx, ovale(u - t * 0.18, v - t * 0.2, t * 0.42, t * 0.36, i, 0.05, 0, 12), eclaircir(c, 0.4));
    remplir(ctx, ovale(u, v, t * 0.24, t * 0.24, i, 0, 0, 10), '#d99a2b');
  };
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + graine * 1.7;
    fleur(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.25, teintes[i % teintes.length]!, i);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.283 + graine;
    fleur(x + Math.cos(a) * r * 0.22, y + Math.sin(a) * r * 0.22, r * 0.27, teintes[(i + 1) % teintes.length]!, i + 9);
  }
}

/** Profil symétrique adouci (dossier en accolade, corniche), de gauche à droite. `points` : [u 0..1, y] du milieu vers le bord. */
export function profil(l: number, points: readonly (readonly [u: number, y: number])[]): Vec[] {
  const droite = points.map(([u, y]) => ({ x: (u * l) / 2, y }));
  const gauche = droite.slice(points[0]![0] === 0 ? 1 : 0).map((q) => ({ x: -q.x, y: q.y })).reverse();
  return courbe([...gauche, ...droite], 7);
}
