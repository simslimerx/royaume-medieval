import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, polyligneEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { type Ctx, brins, bords, filet, latte, plateau, rivet } from '../meubles/outils';
import { fruit } from '../meubles/vaisselle';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { paille } from '../textures';
import { bomber, ombreContact, ombreInterne } from '../volume';
import { bosse, dans } from './outils';

/** Ce qu'on charge, empile et vend : caisses, jarres, foin, légumes, pains. Vus du dessus. */

/** Caisse de bois : couvercle à écharpe clouée, ou ouverte sur son contenu. */
export function caisse(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, teinte: string, graine: number, dedans?: () => void): void {
  const cadre = Math.min(l, h) * 0.15;
  dans(ctx, x, y, angle, () => {
    const forme = rectangleArrondi(0, 0, l, h, 0.012);
    ombreContact(ctx, forme, 0.07, 0.55);
    if (dedans) {
      remplir(ctx, forme, assombrir(teinte, 0.6));
      const creux = rectangle(0, 0, l - cadre, h - cadre);
      ctx.save();
      tracer(ctx, creux);
      ctx.clip();
      dedans();
      ctx.restore();
      ombreInterne(ctx, creux, 0.05, 0.5);
    } else {
      plateau(ctx, 0, 0, l, h, 4, teinte, { graine, ep: 0.014 });
      const diagonale = Math.hypot(l - cadre * 2, h - cadre * 2);
      const pente = Math.atan2(h - cadre * 2, l - cadre * 2) * (hacher(graine, 61) < 0.5 ? 1 : -1);
      ombreContact(ctx, rectangle(0, 0, diagonale, cadre * 0.9, pente), 0.02, 0.4);
      latte(ctx, 0, 0, diagonale, cadre * 0.9, eclaircir(teinte, 0.14), { angle: pente, graine: graine + 1, ep: 0.018 });
    }
    const bord = eclaircir(teinte, 0.2);
    for (const s of [-1, 1]) latte(ctx, 0, s * (h / 2 - cadre / 2), l, cadre, varierDe(bord, hacher(graine, s, 62), 0.5, 0.1), { graine: graine + 3 + s, ep: 0.02 });
    for (const s of [-1, 1]) latte(ctx, s * (l / 2 - cadre / 2), 0, h - cadre * 2, cadre, varierDe(bord, hacher(graine, s, 63), 0.5, 0.1), { angle: Math.PI / 2, graine: graine + 6 + s, ep: 0.02 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) rivet(ctx, sx * (l / 2 - cadre / 2), sy * (h / 2 - cadre / 2), 0.009);
    contourEncre(ctx, forme, { ep: 0.032, graine });
  });
}

/** Jarre de terre : panse large, deux anses, col ouvert ou bouché. */
export function jarre(ctx: Ctx, x: number, y: number, r: number, terre: string, graine: number, angle = 0, bouchon = true): void {
  dans(ctx, x, y, angle, () => {
    for (const s of [-1, 1]) {
      const anse: Vec[] = [{ x: s * r * 0.4, y: -r * 0.2 }, { x: s * r * 0.98, y: -r * 0.17 }, { x: s * r * 1.05, y: r * 0.1 }, { x: s * r * 0.75, y: r * 0.24 }];
      filet(ctx, anse, PALETTE.encre, r * 0.27);
      filet(ctx, anse, eclaircir(terre, 0.12), r * 0.14);
    }
    const panse = ovale(0, 0, r * 0.92, r * 0.9, graine, 0.02, 0, 32);
    bosse(ctx, panse, terre, graine, { volume: 0.7, ep: 0.026, ombre: 0.06 });
    // Filets d'engobe tournés sur l'épaule.
    for (const [k, c, ep] of [[0.74, eclaircir(terre, 0.5), 0.02], [0.66, assombrir(terre, 0.35), 0.011]] as const) filet(ctx, ovale(0, 0, r * k, r * k * 0.98, graine, 0.02, 0, 32), alpha(c, 0.75), ep, true);
    const col = ovale(0, 0, r * 0.5, r * 0.49, graine + 1, 0.02, 0, 26);
    bosse(ctx, col, eclaircir(terre, 0.16), graine + 1, { ombre: 0.025, ep: 0.018, volume: 0.45 });
    const creux = ovale(0, 0, r * 0.35, r * 0.34, graine + 2, 0.02, 0, 22);
    remplir(ctx, creux, bouchon ? '#c99b62' : assombrir(terre, 0.75));
    if (bouchon) bomber(ctx, creux, 0.4);
    else ombreInterne(ctx, creux, r * 0.12, 0.5);
    contourEncre(ctx, creux, { ep: 0.015, graine });
  });
}

/** Tas de foin bombé, brins qui dépassent. */
export function tasDeFoin(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number): void {
  brins(ctx, bords(forme, 0.035), teinte, graine, 0.13);
  paille(ctx, forme, { graine, teinte, desordre: 0.75 });
  bomber(ctx, forme, 0.55);
  const c = { x: forme.reduce((s, p) => s + p.x, 0) / forme.length, y: forme.reduce((s, p) => s + p.y, 0) / forme.length };
  // Mèches en couronne : elles donnent les étages du tas.
  for (const k of [0.78, 0.5]) {
    const etage = forme.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }));
    ombreContact(ctx, etage, 0.05, 0.16, assombrir(teinte, 0.75));
    brins(ctx, bords(etage, 0.055), eclaircir(teinte, 0.18), graine + k * 10, 0.12);
  }
}

/** Chou pommé : feuilles ouvertes, nervures, cœur clair. */
export function chou(ctx: Ctx, x: number, y: number, r: number, graine: number, teinte = '#7fa548'): void {
  dans(ctx, x, y, hacher(graine, 71) * 6.28, () => {
    for (const [n, d, t, c] of [[6, 0.52, 0.56, assombrir(teinte, 0.24)], [5, 0.3, 0.5, teinte]] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + d;
        const f = ovale(Math.cos(a) * r * d, Math.sin(a) * r * d, r * t, r * t * 0.82, graine + i, 0.09, a, 16);
        remplir(ctx, f, varierDe(c, hacher(graine, i, 72), hacher(graine, i, 73), 0.1));
        contourEncre(ctx, f, { ep: 0.012, graine: i, couleur: '#1f3a1c' });
        filet(ctx, [{ x: Math.cos(a) * r * 0.25, y: Math.sin(a) * r * 0.25 }, { x: Math.cos(a) * r * 0.92, y: Math.sin(a) * r * 0.92 }], alpha('#e6efb4', 0.8), 0.01);
      }
    }
    const coeur = ovale(0, 0, r * 0.4, r * 0.38, graine, 0.06, 0, 18);
    remplir(ctx, coeur, eclaircir(teinte, 0.42));
    bomber(ctx, coeur, 0.5);
    filet(ctx, [{ x: -r * 0.25, y: r * 0.05 }, { x: 0, y: -r * 0.08 }, { x: r * 0.22, y: r * 0.1 }], alpha('#4b6b2a', 0.7), 0.01);
    contourEncre(ctx, coeur, { ep: 0.012, graine, couleur: '#2f4a22' });
  });
}

/** Racine pointue à fanes : carotte, panais, navet long. Pointe vers x positif. */
export function carotte(ctx: Ctx, x: number, y: number, L: number, angle: number, teinte: string, graine: number): void {
  dans(ctx, x, y, angle, () => {
    const w = L * 0.17;
    for (const c of ['#24481f', '#6f9f3c'] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = c === '#24481f' ? 0.03 : 0.014;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        ctx.moveTo(-L * 0.32, 0);
        ctx.quadraticCurveTo(-L * 0.5, (i - 1.5) * w * 0.7, -L * (0.62 + 0.1 * hacher(graine, i)), (i - 1.5) * w * 1.3);
      }
      ctx.stroke();
    }
    const corps = [{ x: -L * 0.36, y: -w * 0.7 }, { x: -L * 0.2, y: -w }, { x: L * 0.15, y: -w * 0.6 }, { x: L * 0.5, y: 0 }, { x: L * 0.15, y: w * 0.6 }, { x: -L * 0.2, y: w }, { x: -L * 0.36, y: w * 0.7 }];
    remplir(ctx, corps, varierDe(teinte, hacher(graine, 1), hacher(graine, 2), 0.1));
    bomber(ctx, corps, 0.35);
    filet(ctx, [{ x: -L * 0.18, y: -w * 0.5 }, { x: -L * 0.12, y: w * 0.2 }], alpha(PALETTE.encre, 0.4), 0.008);
    contourEncre(ctx, corps, { ep: 0.014, graine });
  });
}

/** Courge à côtes. */
export function courge(ctx: Ctx, x: number, y: number, r: number, graine: number, teinte = '#d9812f'): void {
  dans(ctx, x, y, hacher(graine, 75) * 6.28, () => {
    const n = 8;
    const forme = Array.from({ length: n * 6 }, (_, i) => {
      const a = (i / (n * 6)) * 6.283;
      const d = r * (0.86 + 0.14 * Math.sqrt(Math.abs(Math.sin((a * n) / 2))));
      return { x: Math.cos(a) * d, y: Math.sin(a) * d };
    });
    bosse(ctx, forme, varierDe(teinte, hacher(graine, 1), hacher(graine, 2), 0.1), graine, { ep: 0.018, ombre: 0.03, volume: 0.6 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      filet(ctx, [{ x: Math.cos(a) * r * 0.2, y: Math.sin(a) * r * 0.2 }, { x: Math.cos(a) * r * 0.82, y: Math.sin(a) * r * 0.82 }], alpha('#6b2c14', 0.65), 0.013);
    }
    polyligneEncre(ctx, [{ x: 0, y: 0 }, { x: r * 0.3, y: -r * 0.16 }], { ep: r * 0.24, graine, couleur: '#4a5a28', effile: true });
  });
}

/** Miche ronde fendue en croix, farinée. */
export function miche(ctx: Ctx, x: number, y: number, r: number, graine: number): void {
  dans(ctx, x, y, hacher(graine, 77) * 1.5, () => {
    const croute = varierDe('#c4853f', hacher(graine, 1), hacher(graine, 2), 0.12);
    bosse(ctx, ovale(0, 0, r, r * 0.95, graine, 0.04, 0, 26), croute, graine, { ep: 0.02, ombre: 0.035, volume: 0.65 });
    for (const a of [0, Math.PI / 2]) {
      const p = { x: Math.cos(a) * r * 0.6, y: Math.sin(a) * r * 0.6 };
      filet(ctx, [{ x: -p.x, y: -p.y }, p], '#8a4f24', r * 0.2);
      filet(ctx, [{ x: -p.x, y: -p.y }, p], '#f3dca6', r * 0.12);
    }
  });
}

/** Cagette ouverte pleine d'un seul légume. */
export function cagette(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, bois: string, graine: number, sorte: number): void {
  caisse(ctx, x, y, l, h, angle, bois, graine, () => {
    const poser = (pas: number, f: (u: number, v: number, g: number) => void): void => {
      const nx = Math.max(1, Math.round((l - 0.06) / pas));
      const ny = Math.max(1, Math.round((h - 0.06) / pas));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const g = graine + i * 7 + j * 31;
        f(((i + 0.5) / nx - 0.5) * (l - 0.05) + (hacher(g, 1) - 0.5) * pas * 0.25, ((j + 0.5) / ny - 0.5) * (h - 0.05) + (hacher(g, 2) - 0.5) * pas * 0.25, g);
      }
    };
    if (sorte === 0) poser(0.17, (u, v, g) => chou(ctx, u, v, 0.105, g));
    else if (sorte === 1) for (let i = 0; i < 7; i++) carotte(ctx, (i / 6 - 0.5) * (l - 0.12), 0.02 + (hacher(graine, i) - 0.5) * 0.04, h * 0.82, Math.PI / 2 + (hacher(graine, i, 3) - 0.5) * 0.4, '#dd7a2b', graine + i);
    else if (sorte === 2) poser(0.095, (u, v, g) => fruit(ctx, u, v, 0.055, ['#c23b2c', '#cf5a30', '#b3302b', '#9aa53c'][Math.floor(hacher(g, 4) * 4)]!, g));
    else if (sorte === 3) poser(0.17, (u, v, g) => courge(ctx, u, v, 0.092, g));
    else poser(0.1, (u, v, g) => fruit(ctx, u, v, 0.056, hacher(g, 4) < 0.7 ? '#d9cfa6' : '#a7618a', g));
  });
}
