import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { contourDentele, courbe, decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { tissu } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { baguette, couronneRoyale, dorure, etoile, gemme, losanges, lys, marbre, metal, perles, rinceau } from './ornements';
import { type Ctx, type Plan, boule, couture, ferrure, filet, latte, lustre, objetMeuble, patine, plateau, rivet } from './outils';
import { balance, bourse, encrier, feuille, livreFerme, livreOuvert, parchemin, pieces, plume } from './papeterie';
import { bougie } from './vaisselle';

/** Bureaux des niveaux 5 à 9 : un même meuble, avec ou sans gradin de casiers au fond, de plus en plus riche. On s'assoit du côté y positif. */

export function bureauRiche(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const rang = f.ornement;
  const gradin = rang <= 2 || rang === 5 ? (rang === 5 ? 0.34 : 0.27) : 0;
  const bois = p.nuance((rang < 4 && p.teinte) || (rang === 1 ? ['#8f5229', '#7d4726'][modele]! : f.bois), 1, 0.07);
  const moulure = p.nuance(rang === 1 ? eclaircir(bois, 0.16) : f.moulure, 2, 0.05);
  const or = p.nuance(f.metal, 3, 0.05);
  const [clair, sombre, accent] = f.marqueterie ?? [eclaircir(bois, 0.45), assombrir(bois, 0.4), or];
  const y0 = -h / 2;
  const bas = h / 2 - 0.045;
  const contour = rectangleArrondi(0, (y0 + bas) / 2, l, bas - y0, rang >= 3 ? 0.045 : 0.02);
  // Sous-main : la surface où l'on écrit.
  const cy = (y0 + gradin + bas) / 2;
  const [sl, sh] = [l * (rang >= 4 ? 0.52 : 0.6), bas - y0 - gradin - (rang >= 4 ? 0.26 : 0.17)];
  const cuir = p.nuance((rang >= 4 && p.teinte) || [['#8a5a36', '#7a4a34'], ['#2f6b4c', '#9c2f2c'], ['#27507a', '#8e1f33'], ['#7c1c3f', '#234f8f'], ['#2147ad', '#0f7a59']][rang - 1]![modele]!, 4, 0.05);
  return [
    objetMeuble(p, contour, (ctx) => {
      // Tiroirs de façade.
      const n = 3;
      for (let i = 0; i < n; i++) {
        const [x, w] = [((i + 0.5) / n - 0.5) * (l - 0.1), (l - 0.16) / n];
        if (rang >= 4) baguette(ctx, x, bas - 0.002, w, 0.07, or, graine + i);
        else latte(ctx, x, bas - 0.002, w, 0.07, eclaircir(bois, 0.08), { graine: graine + i, usure: 0, ep: 0.022 });
        boule(ctx, x, bas + 0.03, 0.017, or, graine);
      }
      ombreContact(ctx, contour, 0.04, 0.55);
      ctx.save();
      tracer(ctx, contour);
      ctx.clip();
      plateau(ctx, 0, (y0 + bas) / 2, l + 0.06, bas - y0 + 0.06, 4, moulure, { graine: graine + 3, usure: 0 });
      ctx.restore();
      const zone = rectangle(0, (y0 + bas) / 2, l - 0.12, bas - y0 - 0.12);
      if (rang >= 4) {
        metal(ctx, contour, or, graine, { ep: 0.03, relief: 0.024 });
        perles(ctx, decaler(contour, -0.028), 0.05, 0.011, eclaircir(or, 0.2));
        const [t, v] = rang === 5 ? (modele ? ['#1f7a5a', '#cfeec6'] : ['#2a4f9e', '#f0d080']) : modele ? ['#2f7a60', '#d8ecc8'] : ['#efe9dc', '#8f8a99'];
        marbre(ctx, decaler(contour, -0.055), p.nuance(t!, 5, 0.03), v!, graine, { reflet: 0.45 });
      } else {
        ctx.save();
        tracer(ctx, zone);
        ctx.clip();
        plateau(ctx, 0, (y0 + bas) / 2, l, h, 4, bois, { graine: graine + 4, usure: 0 });
        ctx.restore();
        ombreInterne(ctx, zone, 0.025, 0.45);
        if (rang === 3) {
          for (const s of [-1, 1]) {
            losanges(ctx, rectangle(0, (y0 + bas) / 2 + s * ((bas - y0) / 2 - 0.05), l - 0.24, 0.06), 0.06, clair, sombre);
            losanges(ctx, rectangle(s * (l / 2 - 0.05), (y0 + bas) / 2, 0.06, bas - y0 - 0.24), 0.06, clair, sombre);
            const x = s * (sl / 2 + (l / 2 - 0.1 - sl / 2) / 2);
            const w = l / 2 - 0.1 - sl / 2 - 0.05;
            if (modele) etoile(ctx, x, cy, Math.min(w, sh) * 0.48, 8, 0.42, clair, assombrir(clair, 0.45));
            else losanges(ctx, rectangle(x, cy, w, sh), w / 2, clair, sombre);
          }
        } else if (rang === 2) {
          for (const s of [-1, 1]) rinceau(ctx, s * (l / 2 - 0.07), cy - sh * 0.45, s * (l / 2 - 0.07), cy + sh * 0.45, 0.03, 6, eclaircir(moulure, 0.4), eclaircir(moulure, 0.55));
        }
        dorure(ctx, zone, or, 0.012, true);
      }
      lustre(ctx, contour, graine, f.lustre * 0.7);
      biseau(ctx, contour, 0.026, 1);
      patine(ctx, contour, p, 0.04);

      // Cuir tendu, gaufré d'or.
      const main = rectangleArrondi(0, cy, sl, sh, 0.02);
      tissu(ctx, main, { graine, teinte: cuir, plis: 0, usure: 0.05 });
      ombreInterne(ctx, main, 0.03, 0.4);
      dorure(ctx, main, or, 0.013, true);
      if (rang === 1) couture(ctx, decaler(main, -0.03), eclaircir(cuir, 0.45), true, 0.022);
      else {
        filet(ctx, decaler(main, -0.03), or, 0.01, true);
        for (const s of [-1, 1]) for (const t of [-1, 1]) etoile(ctx, s * (sl / 2 - 0.055), cy + t * (sh / 2 - 0.055), 0.022, 4, 0.4, or, assombrir(or, 0.3));
      }
      contourEncre(ctx, contour, { ep: 0.036, graine });
      if (gradin) casiers(ctx, p, y0, gradin, bois, moulure, or, accent);
      ecrire(ctx, p, cy, sl, sh, or);
      if (rang >= 4) {
        const quatre = [-1, 1].flatMap((s) => [-1, 1].map((t) => ({ x: s * (l / 2 - 0.05), y: t > 0 ? bas - 0.05 : y0 + 0.05 })));
        for (const q of quatre) {
          boule(ctx, q.x, q.y, 0.044, or, graine);
          if (rang === 5) gemme(ctx, q.x, q.y, 0.024, f.pierres![2], eclaircir(or, 0.2));
        }
      }
    }),
  ];
}

/** Gradin du fond : casiers remplis de rouleaux, de lettres et de registres, sous une tablette. */
function casiers(ctx: Ctx, p: Plan, y0: number, H: number, bois: string, moulure: string, or: string, accent: string): void {
  const { l, modele, graine, finition: f } = p;
  const rang = f.ornement;
  const L = l - 0.04;
  const forme = rectangle(0, y0 + H / 2, L, H);
  ombreContact(ctx, forme, 0.07, 0.6);
  remplir(ctx, forme, assombrir(bois, 0.72));
  const n = rang === 5 ? 6 : 5;
  const w = (L - 0.06) / n;
  const ruban = ['#a5342b', '#446f94', '#4a7d5c'];
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5 - n / 2) * w;
    const y = y0 + H * 0.62;
    if (rang === 5 && (i === 2 || i === 3)) continue;
    if ((i + modele) % 2 === 0) for (let k = 0; k < 3; k++) parchemin(ctx, x + (k - 1) * w * 0.27, y + (k & 1 ? 0.012 : 0), H * 0.56, Math.PI / 2 + (p.tirage(20 + i * 3 + k) - 0.5) * 0.1, rang === 5 ? or : ruban[(i + k) % 3]!, graine + i * 3 + k);
    else if ((i + modele) % 4 === 1) for (const [k, c] of ['#7c3b2a', '#2f5d7c', '#4c7040', '#6d4a80'].entries()) livreFerme(ctx, x + (k - 1.5) * w * 0.22, y, w * 0.2, H * 0.55, 0, p.nuance(c, 30 + k), graine + k);
    else {
      feuille(ctx, x - 0.02, y + 0.01, w * 0.62, H * 0.5, 0.05, graine + i, true);
      feuille(ctx, x + 0.025, y - 0.005, w * 0.6, H * 0.48, -0.07, graine + i + 1);
    }
  }
  ombreInterne(ctx, forme, 0.05, 0.5);
  for (let i = 0; i <= n; i++) latte(ctx, (i - n / 2) * w, y0 + H * 0.6, H * 0.78, 0.026, moulure, { angle: Math.PI / 2, graine: graine + i, usure: 0, ep: 0.014 });
  // Tablette du haut, contre le mur.
  const e = H * (rang === 5 ? 0.4 : 0.3);
  const planche = rectangle(0, y0 + e / 2, L + 0.02, e);
  ombreContact(ctx, planche, 0.05, 0.55);
  if (rang === 5) {
    baguette(ctx, 0, y0 + e / 2, L + 0.02, e, or, graine);
    for (const s of [-1, 1]) {
      rinceau(ctx, s * 0.24, y0 + e / 2, s * (L / 2 - 0.12), y0 + e / 2, 0.03, 9, eclaircir(or, 0.35));
      for (const [k, u] of [0.16, 0.29, 0.42].entries()) gemme(ctx, s * u * L, y0 + e / 2, 0.026, f.pierres![k % 3]!, or);
    }
    // Petite porte centrale aux armes, entre les casiers.
    const porte = rectangle(0, y0 + H * 0.66, w * 1.9, H * 0.62);
    marbre(ctx, porte, modele ? '#1f7a5a' : '#2a4f9e', eclaircir(or, 0.2), graine + 5, { n: 5, ep: 0.02 });
    dorure(ctx, decaler(porte, -0.018), or, 0.013, true);
    for (const s of [-1, 1]) lys(ctx, s * w * 0.5, y0 + H * 0.68, 0.055, or);
    couronneRoyale(ctx, 0, y0 + e * 0.62, 0.135, eclaircir(or, 0.15), f.pierres![modele ? 1 : 0]);
    return;
  }
  latte(ctx, 0, y0 + e / 2, L + 0.02, e, moulure, { graine: graine + 9, usure: 0, ep: 0.026 });
  lustre(ctx, planche, graine, f.lustre);
  if (rang === 1) {
    ferrure(ctx, 0, y0 + e - 0.012, L - 0.04, 0.018, { couleur: or, graine });
    bougie(ctx, -l * 0.36, y0 + e * 0.48, graine);
    for (const u of [0.28, 0.34, 0.4]) rivet(ctx, u * l, y0 + e * 0.45, 0.014, or);
  } else {
    rinceau(ctx, -L / 2 + 0.06, y0 + e / 2, -0.09, y0 + e / 2, 0.026, 8, eclaircir(moulure, 0.42), eclaircir(moulure, 0.55));
    rinceau(ctx, L / 2 - 0.06, y0 + e / 2, 0.09, y0 + e / 2, 0.026, 8, eclaircir(moulure, 0.42), eclaircir(moulure, 0.55));
    etoile(ctx, 0, y0 + e / 2, 0.045, 8, 0.5, or, accent);
    for (const s of [-1, 1]) boule(ctx, s * (L / 2 - 0.02), y0 + e / 2, 0.03, or, graine);
  }
}

/** Papiers, plume et objets précieux posés sur le bureau. */
function ecrire(ctx: Ctx, p: Plan, cy: number, sl: number, sh: number, or: string): void {
  const { l, modele, graine, finition: f } = p;
  const rang = f.ornement;
  const j = (k: number): number => (p.tirage(k) - 0.5) * 0.14;
  const bord = (sl / 2 + l / 2 - 0.08) / 2;
  const encre = (x: number, y: number): void => {
    if (rang >= 2) {
      const socle = rectangleArrondi(x, y, 0.17, 0.1, 0.02);
      ombreContact(ctx, socle, 0.025, 0.5);
      metal(ctx, socle, or, graine, { ep: 0.018 });
    }
    encrier(ctx, x - 0.03, y, 0.034, rang >= 4 ? '#27549a' : '#5f7f86', graine);
    plume(ctx, x - 0.028, y + 0.006, rang === 3 ? 0.32 : 0.29, rang === 3 ? 2.7 - modele * 0.5 : 0.85 - modele * 0.25, p.nuance(rang >= 4 ? (modele ? '#e7ede0' : '#f3efe2') : '#e9e1cd', 9, 0.04), graine);
  };
  if (rang === 1) {
    if (modele === 0) {
      livreOuvert(ctx, -0.02, cy, 0.42, 0.29, j(5) * 0.6, p.nuance('#7c3b2a', 6), graine);
      feuille(ctx, bord, cy + 0.02, 0.16, 0.22, 0.12, graine, true);
      encre(-bord + 0.05, cy - sh * 0.2);
    } else {
      feuille(ctx, -0.13, cy, 0.24, 0.3, j(5), graine, true);
      feuille(ctx, 0.14, cy + 0.01, 0.22, 0.28, 0.12, graine + 1);
      bourse(ctx, bord, cy, 0.085, 0.3, p.nuance('#8b5a35', 8), graine);
      pieces(ctx, bord - 0.1, cy + 0.12, 0.06, 0.03, 7, graine);
      encre(-bord + 0.05, cy - sh * 0.2);
    }
  } else if (rang === 2) {
    if (modele === 0) {
      feuille(ctx, 0.05, cy + 0.01, 0.27, 0.33, j(5), graine, true);
      feuille(ctx, -0.23, cy, 0.2, 0.27, -0.14, graine + 1);
      livreFerme(ctx, bord, cy + 0.03, 0.17, 0.24, 0.05, p.nuance('#9c2f2c', 8), graine);
    } else {
      livreOuvert(ctx, 0.02, cy, 0.44, 0.31, j(5) * 0.5, p.nuance('#2f5d7c', 6), graine);
      balance(ctx, bord - 0.02, cy, 0.34, Math.PI / 2, or, graine);
    }
    encre(-bord + 0.02, cy - sh * 0.12);
    bougie(ctx, -bord, cy + sh * 0.32, graine);
  } else if (rang === 3) {
    feuille(ctx, 0.02, cy + 0.02, 0.3, 0.36, j(5), graine, true);
    feuille(ctx, -0.27, cy - 0.01, 0.22, 0.3, -0.16, graine + 1);
    encre(0.33, cy - sh * 0.26);
    if (modele === 0) longueVue(ctx, sl * 0.35, cy + sh * 0.26, 0.42, -0.35, or, graine);
    else mappemonde(ctx, l / 2 - 0.27, cy - 0.02, 0.155, or, graine);
  } else {
    if (modele === 0) {
      feuille(ctx, 0.0, cy + 0.01, 0.32, 0.38, j(5), graine, true);
      feuille(ctx, -0.31, cy, 0.23, 0.32, -0.13, graine + 1, true);
      parchemin(ctx, 0.31, cy + 0.05, 0.33, 1.4, '#8e1f33', graine + 2);
    } else carte(ctx, 0, cy, sl * 0.86, sh * 0.86, j(5) * 0.3, graine, or, rang === 5);
    encre(-bord + 0.01, cy - sh * 0.28);
    // Sceaux et cire, ou sceptre royal.
    if (rang === 5) {
      mappemonde(ctx, bord, cy - 0.01, 0.15, or, graine);
      if (modele === 0) sceptre(ctx, 0.02, cy + sh * 0.41, 0.6, 0.02, or, f.pierres![0], graine);
      livreFerme(ctx, -bord, cy + sh * 0.22, 0.2, 0.26, 0.08, '#7c1c3f', graine);
    } else {
      for (const [i, y] of [-0.17, -0.02, 0.13].entries()) {
        boule(ctx, bord - 0.05, cy + y, 0.034 - i * 0.004, or, graine + i);
        boule(ctx, bord + 0.07, cy + y + 0.03, 0.026, '#a52c2a', graine + i);
      }
      bougie(ctx, -bord, cy + sh * 0.26, graine);
    }
  }
}

/** Longue-vue de laiton en trois tubes. */
function longueVue(ctx: Ctx, x: number, y: number, l: number, angle: number, or: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const [u, w, L, c] of [[-0.32, 0.038, 0.34, or], [0, 0.052, 0.34, '#7a3f2a'], [0.32, 0.066, 0.36, or]] as const) {
    const tube = rectangleArrondi(u * l, 0, L * l, w, 0.008);
    ombreContact(ctx, tube, 0.025, 0.5);
    metal(ctx, tube, c, graine, { ep: 0.016 });
    filet(ctx, [{ x: (u + L / 2) * l - 0.014, y: -w / 2 }, { x: (u + L / 2) * l - 0.014, y: w / 2 }], PALETTE.encre, 0.008);
  }
  ctx.restore();
}

/** Mappemonde dans son cercle gradué. */
function mappemonde(ctx: Ctx, x: number, y: number, r: number, or: string, graine: number): void {
  const cercle = ovale(x, y, r, r, graine, 0.005, 0, 48);
  ombreContact(ctx, cercle, 0.05, 0.55);
  metal(ctx, cercle, or, graine);
  ctx.strokeStyle = alpha(PALETTE.encre, 0.7);
  ctx.lineWidth = 0.007;
  ctx.beginPath();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * 6.283;
    ctx.moveTo(x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97);
    ctx.lineTo(x + Math.cos(a) * r * 0.88, y + Math.sin(a) * r * 0.88);
  }
  ctx.stroke();
  const globe = ovale(x, y, r * 0.8, r * 0.8, graine, 0.005, 0, 44);
  remplir(ctx, globe, '#3f83ad');
  ctx.save();
  tracer(ctx, globe);
  ctx.clip();
  for (const [u, v, a, b, t] of [[-0.3, -0.25, 0.32, 0.22, 0.4], [0.32, 0.12, 0.26, 0.36, 0.2], [-0.2, 0.45, 0.22, 0.15, -0.3], [0.35, -0.55, 0.22, 0.1, 0.1]] as const) {
    const terre = contourDentele(ovale(x + u * r, y + v * r, a * r, b * r, graine, 0.2, t, 24), r * 0.08, graine, r * 0.12);
    remplir(ctx, terre, '#c9a75c');
    filet(ctx, terre, alpha(PALETTE.encre, 0.75), 0.008, true);
  }
  for (const k of [-0.5, 0, 0.5]) {
    filet(ctx, courbe([{ x: x - r, y: y + k * r }, { x, y: y + k * r * 1.25 }, { x: x + r, y: y + k * r }], 8), alpha(PALETTE.jour, 0.45), 0.006);
    filet(ctx, courbe([{ x: x + k * r * 0.6, y: y - r }, { x: x + k * r * 1.3, y }, { x: x + k * r * 0.6, y: y + r }], 8), alpha(PALETTE.jour, 0.45), 0.006);
  }
  ctx.restore();
  bomber(ctx, globe, 0.8);
  filet(ctx, globe, PALETTE.encre, 0.014, true);
  dorure(ctx, [{ x, y: y - r }, { x: x + r * 0.05, y }, { x, y: y + r }], or, 0.014);
}

/** Carte peinte : côte, fleuve, montagnes, rose des vents ; maintenue par des poids d'or. */
function carte(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, graine: number, or: string, royale: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const papier = contourDentele(rectangle(0, 0, l, h), 0.008, graine, 0.07);
  ombreContact(ctx, papier, 0.03, 0.5);
  remplir(ctx, papier, '#ecd9a8');
  ctx.save();
  tracer(ctx, papier);
  ctx.clip();
  const cote: Vec[] = courbe([[-0.5, 0.12], [-0.3, 0.2], [-0.12, 0.08], [0.04, 0.24], [0.2, 0.18], [0.32, 0.34], [0.5, 0.28]].map(([u, v]) => ({ x: u! * l, y: v! * h })), 6);
  remplir(ctx, [...cote, { x: l, y: h }, { x: -l, y: h }], '#8fbcc4');
  filet(ctx, cote, PALETTE.encreDouce, 0.011);
  filet(ctx, courbe([{ x: -0.1 * l, y: -h * 0.5 }, { x: -0.02 * l, y: -h * 0.2 }, { x: -0.1 * l, y: 0 }, { x: 0.0, y: h * 0.2 }], 6), '#5f98a8', 0.014);
  ctx.strokeStyle = alpha(PALETTE.encre, 0.75);
  ctx.lineWidth = 0.009;
  ctx.beginPath();
  for (const [u, v] of [[-0.34, -0.25], [-0.28, -0.2], [-0.38, -0.13], [-0.24, -0.29], [0.3, -0.3], [0.36, -0.24]] as const) {
    ctx.moveTo(u * l - 0.024, v * h + 0.02);
    ctx.lineTo(u * l, v * h - 0.022);
    ctx.lineTo(u * l + 0.024, v * h + 0.02);
  }
  ctx.stroke();
  for (const [u, v] of [[0.12, -0.12], [0.24, 0.04], [-0.2, 0.05]] as const) {
    remplir(ctx, rectangle(u * l, v * h, 0.026, 0.026), '#a5342b');
    filet(ctx, rectangle(u * l, v * h, 0.026, 0.026), PALETTE.encre, 0.007, true);
  }
  filet(ctx, [{ x: 0.12 * l, y: -0.12 * h }, { x: 0.18 * l, y: -0.02 * h }, { x: 0.24 * l, y: 0.04 * h }], '#a5342b', 0.008);
  etoile(ctx, -l * 0.36, h * 0.34, 0.052, 8, 0.4, '#a5342b', '#5a2a22');
  ctx.restore();
  biseau(ctx, papier, 0.018, 0.5);
  contourEncre(ctx, papier, { ep: 0.015, graine });
  for (const s of [-1, 1]) for (const t of [-1, 1]) boule(ctx, s * (l / 2 - 0.022), t * (h / 2 - 0.022), 0.02, or, graine);
  if (royale) couronneRoyale(ctx, 0.12 * l, -0.33 * h, 0.05, or, '#bf2440');
  ctx.restore();
}

function sceptre(ctx: Ctx, x: number, y: number, l: number, angle: number, or: string, pierre: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const tige = rectangleArrondi(0, 0, l, 0.03, 0.012);
  ombreContact(ctx, tige, 0.03, 0.5);
  metal(ctx, tige, or, graine, { ep: 0.018 });
  for (const u of [-0.38, -0.1, 0.18]) boule(ctx, u * l, 0, 0.022, eclaircir(or, 0.2), graine);
  gemme(ctx, l / 2 + 0.01, 0, 0.034, pierre, or);
  ctx.restore();
}
