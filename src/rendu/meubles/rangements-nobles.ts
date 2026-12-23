import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { baguette, bouquet, dorure, etoile, frange, gemme, losanges, marbre, metal, perles, profil, rinceau, rosaceIncrustee, velours } from './ornements';
import { type Ctx, type Plan, boule, couture, etoffe, filet, latte, lustre, objetMeuble, onduler, patine, plateau } from './outils';
import { bougie, bouteille, coupeDeFruits, lingePlie, pichet } from './vaisselle';

/** Rangements des niveaux 5 à 9. Deux formes : le meuble bas dont on voit le dessus garni, le meuble haut dont on voit la corniche. */

/** Dessus de bois encadré : plateau ciré, moulure claire, filets ou sculpture selon la finition. */
function dessusDeBois(ctx: Ctx, p: Plan, forme: readonly Vec[], bois: string, moulure: string, metalClair: string, marge = 0.06): Vec[] {
  const { l, h, graine, finition: f } = p;
  ombreContact(ctx, forme, 0.04, 0.55);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  plateau(ctx, 0, 0, l + 0.1, h + 0.1, 4, moulure, { graine: graine + 3, usure: 0 });
  const dedans = decaler(forme, -marge);
  ctx.save();
  tracer(ctx, dedans);
  ctx.clip();
  plateau(ctx, 0, 0, l, h, 3, bois, { graine: graine + 4, usure: 0 });
  ctx.restore();
  ctx.restore();
  ombreInterne(ctx, dedans, 0.025, 0.45);
  if (f.ornement === 1) filet(ctx, dedans, alpha(PALETTE.encre, 0.85), 0.014, true);
  dorure(ctx, decaler(forme, -marge - 0.022), metalClair, 0.011, true);
  lustre(ctx, forme, graine, f.lustre);
  return dedans;
}

export function meubleBas(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const galbe = f.ornement >= 2;
  const bois = p.nuance(p.teinte ?? (galbe ? f.bois : ['#8f5229', '#7d4726', '#9a5d33'][modele]!), 1, 0.07);
  const moulure = p.nuance(eclaircir(bois, 0.16), 2, 0.05);
  const laiton = p.nuance(f.metal, 3, 0.05);
  const ouvert = galbe && modele === 2 ? 0.17 : 0;
  const y0 = -h / 2;
  const bas = h / 2 - 0.05 - ouvert;
  // Façade droite pour le buffet, galbée en trois vagues pour la commode.
  const front = galbe ? profil(l, [[0, bas], [0.32, bas - 0.012], [0.62, bas - 0.05], [0.86, bas - 0.045], [1, bas - 0.075]]) : [{ x: -l / 2, y: bas - 0.03 }, { x: -l / 2 + 0.03, y: bas }, { x: l / 2 - 0.03, y: bas }, { x: l / 2, y: bas - 0.03 }];
  const contour = [{ x: l / 2, y: y0 }, { x: -l / 2, y: y0 }, ...front].reverse();
  return [
    objetMeuble(p, contour, (ctx) => {
      if (ouvert) soieries(ctx, p, bas - 0.02, bas + ouvert, bois, laiton);
      // Tiroirs ou vantaux qui dépassent sous le plateau, avec leurs boutons.
      const n = galbe ? 2 : 3;
      for (let i = 0; i < n; i++) {
        if (ouvert && i === 1) continue;
        const x = ((i + 0.5) / n - 0.5) * (l - 0.16);
        const y = bas - (galbe ? 0.012 : -0.006);
        latte(ctx, x, y, (l - 0.2) / n, 0.07, eclaircir(bois, 0.06), { graine: graine + i, usure: 0, ep: 0.022 });
        if (galbe) {
          const anse = [{ x: x - 0.07, y: y + 0.03 }, { x: x - 0.05, y: y + 0.052 }, { x: x + 0.05, y: y + 0.052 }, { x: x + 0.07, y: y + 0.03 }];
          dorure(ctx, anse, laiton, 0.014);
        } else for (const s of [-1, 1]) boule(ctx, x + s * 0.045, y + 0.034, 0.016, laiton, graine);
      }
      const dedans = dessusDeBois(ctx, p, contour, bois, moulure, laiton, galbe ? 0.075 : 0.055);
      if (galbe) {
        rinceau(ctx, -l / 2 + 0.07, y0 + 0.038, l / 2 - 0.07, y0 + 0.038, 0.024, 16, eclaircir(moulure, 0.4), eclaircir(moulure, 0.55));
        for (const s of [-1, 1]) rinceau(ctx, s * 0.12, bas - 0.045, s * (l / 2 - 0.1), bas - 0.1, 0.024, 6, eclaircir(moulure, 0.4), eclaircir(moulure, 0.55));
        etoile(ctx, 0, bas - 0.04, 0.035, 8, 0.5, laiton, assombrir(laiton, 0.4));
      }
      biseau(ctx, contour, 0.028, 1);
      patine(ctx, contour, p, 0.04);
      contourEncre(ctx, contour, { ep: 0.036, graine });
      const cy = (y0 + bas) / 2 + (galbe ? -0.012 : 0);
      if (galbe) garnirCommode(ctx, p, dedans, cy, laiton);
      else garnirBuffet(ctx, p, cy, laiton);
    }),
  ];
}

/** Plat rond de métal ou de faïence : marli, ombilic, reflet. */
function plat(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number, decor?: string): void {
  const rond = (k: number): Vec[] => ovale(x, y, r * k, r * k, graine, 0.008, 0, 34);
  ombreContact(ctx, rond(1), 0.03, 0.5);
  if (decor) {
    remplir(ctx, rond(1), teinte);
    bomber(ctx, rond(1), 0.35);
    contourEncre(ctx, rond(1), { ep: 0.018, graine });
  } else metal(ctx, rond(1), teinte, graine, { ep: 0.018 });
  ombreInterne(ctx, rond(0.62), r * 0.18, 0.4);
  filet(ctx, rond(0.62), alpha(PALETTE.encre, 0.65), 0.009, true);
  if (!decor) return;
  filet(ctx, rond(0.93), decor, 0.009, true);
  perles(ctx, rond(0.79), r * 0.3, r * 0.055, decor);
  etoile(ctx, x, y, r * 0.42, 8, 0.45, decor, assombrir(decor, 0.3));
}

function garnirBuffet(ctx: Ctx, p: Plan, cy: number, laiton: string): void {
  const { l, h, modele, graine } = p;
  if (modele === 0) {
    const etain = p.nuance('#aeb3bb', 11, 0.04);
    [-0.33, -0.145, 0.04].forEach((u, i) => plat(ctx, u * l, cy + (i & 1 ? -0.02 : 0.01), 0.115, etain, graine + i));
    pichet(ctx, l * 0.21, cy - 0.02, 0.075, etain, graine + 4, 2.4);
    for (const [u, v] of [[0.32, -0.07], [0.37, 0.05], [0.3, 0.08]] as const) {
      const g = ovale(l * u, cy + v, 0.042, 0.042, graine, 0.02, 0, 20);
      ombreContact(ctx, g, 0.02, 0.5);
      metal(ctx, g, etain, graine + 7, { ep: 0.015 });
      remplir(ctx, ovale(l * u, cy + v, 0.026, 0.026, graine, 0.02, 0, 16), '#4a4650');
    }
  } else if (modele === 1) {
    const bleu = p.nuance('#3c6b9c', 11, 0.06);
    const t = onduler(rectangle(0, cy, l * 0.82, h * 0.42), 0.006, graine);
    for (const s of [-1, 1]) frange(ctx, { x: s * l * 0.41, y: cy - s * h * 0.2 }, { x: s * l * 0.41, y: cy + s * h * 0.2 }, 0.03, '#e9d9ae', 1);
    etoffe(ctx, t, { graine, teinte: p.nuance(p.teinte ?? '#ead9b0', 12, 0.04), plis: 0.4, usure: 0, epaisseur: 0.02 }, () => {
      for (const s of [-1, 1]) rinceau(ctx, -l * 0.38, cy + s * h * 0.155, l * 0.38, cy + s * h * 0.155, 0.02, 16, '#b8433a', '#b8433a', false);
    });
    plat(ctx, -l * 0.26, cy, 0.12, '#efe8d8', graine, bleu);
    plat(ctx, l * 0.26, cy, 0.12, '#efe8d8', graine + 1, bleu);
    bouquet(ctx, 0, cy, 0.13, ['#d8513f', '#f0c04a', '#efe4d0'], '#e8e2d4', graine);
  } else {
    coupeDeFruits(ctx, -l * 0.02, cy, 0.165, laiton, graine);
    bouteille(ctx, -l * 0.27, cy - 0.06, 0.05, '#7a2436', graine);
    bouteille(ctx, -l * 0.33, cy + 0.06, 0.05, '#3e6a47', graine + 1);
    bouteille(ctx, -l * 0.215, cy + 0.075, 0.045, '#b8792e', graine + 2);
    bougie(ctx, l * 0.21, cy - 0.06, graine);
    plat(ctx, l * 0.33, cy + 0.01, 0.105, laiton, graine + 3);
  }
}

function garnirCommode(ctx: Ctx, p: Plan, _dedans: readonly Vec[], cy: number, laiton: string): void {
  const { l, modele, graine } = p;
  if (modele === 0) {
    const nap = onduler(ovale(0, cy, 0.25, 0.18, 1, 0, 0, 40), 0.008, graine);
    etoffe(ctx, nap, { graine, teinte: '#efe4c9', plis: 0.3, usure: 0, epaisseur: 0.018, ep: 0.018 }, () => couture(ctx, ovale(0, cy, 0.215, 0.15, 1, 0, 0, 40), '#b8433a', true, 0.02));
    bouquet(ctx, 0, cy, 0.175, ['#c9343f', '#f1c14e', '#e8dfee', '#d9728a'], p.nuance('#4d7fae', 12), graine);
    for (const s of [-1, 1]) bougie(ctx, s * l * 0.31, cy, graine + s);
  } else if (modele === 1) {
    // Coffret à fermoir et miroir ovale à main.
    const [x, y] = [-l * 0.2, cy];
    const c = rectangleArrondi(x, y, 0.32, 0.21, 0.015);
    ombreContact(ctx, c, 0.05, 0.55);
    latte(ctx, x, y, 0.32, 0.21, p.nuance('#9b3f33', 13), { graine, usure: 0, ep: 0.022 });
    for (const u of [-0.12, 0.12]) dorure(ctx, [{ x: x + u, y: y - 0.1 }, { x: x + u, y: y + 0.1 }], laiton, 0.018);
    boule(ctx, x, y + 0.1, 0.02, laiton, graine);
    etoile(ctx, x, y - 0.01, 0.055, 8, 0.45, laiton, assombrir(laiton, 0.4));
    const manche = [{ x: l * 0.16 + 0.1, y: cy + 0.04 }, { x: l * 0.16 + 0.25, y: cy + 0.1 }];
    dorure(ctx, manche, laiton, 0.026);
    const cadre = ovale(l * 0.16, cy, 0.14, 0.12, graine, 0.01, 0.35, 36);
    ombreContact(ctx, cadre, 0.04, 0.5);
    metal(ctx, cadre, laiton, graine);
    metal(ctx, ovale(l * 0.16, cy, 0.108, 0.09, graine, 0.01, 0.35, 32), '#c5dbe0', graine + 1, { ep: 0.013 });
    perles(ctx, ovale(l * 0.16, cy, 0.125, 0.106, graine, 0.01, 0.35, 36), 0.04, 0.008, eclaircir(laiton, 0.4));
    bougie(ctx, l * 0.37, cy - 0.05, graine);
  } else {
    bouquet(ctx, -l * 0.28, cy, 0.125, ['#e8dfee', '#8f5fae', '#f1c14e'], laiton, graine);
    lingePlie(ctx, l * 0.04, cy, 0.26, 0.19, p.nuance('#e7d8b2', 12), graine, 0.06);
    bougie(ctx, l * 0.31, cy - 0.02, graine);
  }
}

/** Tiroir tiré, plein d'étoffes pliées. */
function soieries(ctx: Ctx, p: Plan, y0: number, y1: number, bois: string, laiton: string): void {
  const { l, graine } = p;
  const [x, w] = [l * 0.23, l * 0.42];
  const caisse = rectangle(x, (y0 + y1) / 2, w, y1 - y0);
  ombreContact(ctx, caisse, 0.05, 0.55);
  remplir(ctx, caisse, assombrir(bois, 0.6));
  ['#3f6fae', '#c9434a', '#e6b84a', '#5b9a72'].forEach((c, i) => lingePlie(ctx, x + (i - 1.5) * w * 0.225, y0 + 0.085, w * 0.21, 0.15, p.nuance(c, 20 + i), graine + i, (p.tirage(30 + i) - 0.5) * 0.1));
  ombreInterne(ctx, caisse, 0.04, 0.45);
  for (const s of [-1, 1]) latte(ctx, x + s * (w / 2 - 0.012), (y0 + y1) / 2, y1 - y0, 0.028, eclaircir(bois, 0.2), { angle: Math.PI / 2, graine: graine + s, usure: 0, ep: 0.016 });
  latte(ctx, x, y1, w + 0.01, 0.055, eclaircir(bois, 0.12), { graine, usure: 0, ep: 0.024 });
  dorure(ctx, [{ x: x - 0.07, y: y1 + 0.02 }, { x: x - 0.05, y: y1 + 0.04 }, { x: x + 0.05, y: y1 + 0.04 }, { x: x + 0.07, y: y1 + 0.02 }], laiton, 0.014);
}

/** Meuble haut : corniche en ressauts, deux grands panneaux incrustés ; le cabinet montre ses tiroirs, l'armoire à joyaux son écrin. */
export function meubleHaut(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const rang = f.ornement;
  const bois = p.nuance(p.teinte ?? f.bois, 1, 0.07);
  const moulure = p.nuance(f.moulure, 2, 0.06);
  const or = p.nuance(f.metal, 3, 0.05);
  const [clair, sombre, accent] = f.marqueterie ?? [eclaircir(bois, 0.5), assombrir(bois, 0.4), or];
  const avant = rang === 5 ? 0.2 : 0.055;
  const y0 = -h / 2;
  const bas = h / 2 - avant;
  // Le cabinet est droit ; les armoires ont une corniche en accolade.
  const front = rang === 3 ? [{ x: -l / 2, y: bas }, { x: l / 2, y: bas }] : profil(l, [[0, bas], [0.25, bas - 0.012], [0.45, bas - 0.05], [0.8, bas - 0.045], [1, bas - 0.02]]);
  const corps = [{ x: l / 2, y: y0 }, { x: -l / 2, y: y0 }, ...front].reverse();
  const pierre = f.pierres?.[modele] ?? accent;
  return [
    objetMeuble(p, corps, (ctx) => {
      if (rang === 5) ecrin(ctx, p, bas - 0.05, h / 2 - 0.035, or);
      else {
        const n = rang === 3 ? 5 : 2;
        const w = (l - 0.12) / n;
        for (let i = 0; i < n; i++) {
          const x = (i + 0.5 - n / 2) * w;
          const y = bas - (rang === 3 ? -0.004 : 0.035);
          latte(ctx, x, y, w - 0.02, 0.08, i & 1 ? bois : moulure, { graine: graine + i, usure: 0, ep: 0.02 });
          if (rang === 3) boule(ctx, x, y + 0.036, 0.018, or, graine);
          else boule(ctx, i ? 0.06 : -0.06, bas + 0.024, 0.024, or, graine);
        }
      }
      ombreContact(ctx, corps, 0.05, 0.55);
      ctx.save();
      tracer(ctx, corps);
      ctx.clip();
      plateau(ctx, 0, 0, l + 0.1, h + 0.1, 3, moulure, { graine: graine + 1, usure: 0 });
      ctx.restore();
      if (rang >= 4) {
        baguette(ctx, 0, y0 + 0.032, l, 0.064, or, graine, { motif: 'feuilles' });
        for (const s of [-1, 1]) baguette(ctx, s * (l / 2 - 0.032), (y0 + bas - 0.02) / 2, bas - 0.02 - y0, 0.064, or, graine + s, { angle: Math.PI / 2, motif: 'feuilles' });
      } else dorure(ctx, decaler(corps, -0.025), or, 0.013, true);
      // Table de la corniche, en creux.
      const m = 0.075;
      const [ty0, ty1] = [y0 + m, bas - (rang === 3 ? 0.075 : 0.11)];
      const table = rectangle(0, (ty0 + ty1) / 2, l - 2 * m, ty1 - ty0);
      remplir(ctx, table, bois);
      ctx.save();
      tracer(ctx, table);
      ctx.clip();
      plateau(ctx, 0, (ty0 + ty1) / 2, l, ty1 - ty0, 3, bois, { graine: graine + 2, usure: 0 });
      ctx.restore();
      ombreInterne(ctx, table, 0.03, 0.55);
      contourEncre(ctx, table, { ep: 0.02, graine });
      const [cy, H] = [(ty0 + ty1) / 2, ty1 - ty0 - 0.07];
      const n = rang === 3 ? 3 : 2;
      const w = (l - 2 * m - 0.05) / n;
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 - n / 2) * w;
        const cadre = rectangleArrondi(x, cy, w - 0.045, H, 0.012);
        if (rang === 5) marbre(ctx, cadre, assombrir(pierre, modele === 2 ? 0.08 : 0.2), modele === 1 ? or : eclaircir(pierre, 0.6), graine + i, { relief: 0.018, ep: 0.018, n: 5 });
        else if (rang === 3 && modele === 0) losanges(ctx, cadre, H / 3, clair, sombre);
        else remplir(ctx, cadre, assombrir(sombre, 0.05));
        const r = H * 0.4;
        if (rang === 3 && modele === 1) {
          etoile(ctx, x, cy, r * 1.05, 8, 0.5, accent, assombrir(accent, 0.45), -Math.PI / 2 + Math.PI / 8, 1.45);
          etoile(ctx, x, cy, r * 1.1, 8, 0.4, clair, assombrir(clair, 0.4), -Math.PI / 2, 1.45);
        } else if (rang === 4) {
          if (modele === 0) rosaceIncrustee(ctx, x, cy, r * 1.08, clair, sombre, accent, 1.25);
          else if (modele === 1) {
            etoile(ctx, x, cy, r * 1.1, 16, 0.62, clair, assombrir(clair, 0.45), -Math.PI / 2, 1.5);
            boule(ctx, x, cy, r * 0.36, or, graine);
          } else {
            for (const s of [-1, 1]) rinceau(ctx, x + s * 0.03, cy, x + s * (w / 2 - 0.06), cy, H * 0.24, 4, clair, accent);
            etoile(ctx, x, cy, r * 0.62, 8, 0.45, or, assombrir(or, 0.4));
          }
          if (modele < 2) for (const sx of [-1, 1]) for (const sy of [-1, 1]) etoile(ctx, x + sx * (w / 2 - 0.065), cy + sy * (H / 2 - 0.045), 0.026, 4, 0.4, clair, accent);
        } else if (rang === 5) {
          for (const s of [-1, 1]) rinceau(ctx, x + s * 0.09, cy, x + s * (w / 2 - 0.055), cy, H * 0.2, 4, or);
          etoile(ctx, x, cy, r * 1.05, 12, 0.6, or, assombrir(or, 0.4), -Math.PI / 2, 1.2);
          gemme(ctx, x, cy, r * 0.46, pierre, eclaircir(or, 0.2), { rx: 1.25 });
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) gemme(ctx, x + sx * (w / 2 - 0.06), cy + sy * (H / 2 - 0.045), 0.015, f.pierres![(modele + 1) % 3]!, or);
        }
        if (rang === 3 && i === 1) rosaceIncrustee(ctx, x, cy, r * 1.12, clair, sombre, accent, 1.2);
        dorure(ctx, cadre, or, rang >= 4 ? 0.016 : 0.014, true);
      }
      lustre(ctx, table, graine, f.lustre * 0.8);
      // Fronton du milieu.
      if (rang === 4) for (const s of [-1, 1]) rinceau(ctx, s * 0.09, bas - 0.05, s * (l / 2 - 0.1), bas - 0.072, 0.028, 6, or);
      if (rang === 5) perles(ctx, front.slice(4, -4).map((q) => ({ x: q.x, y: q.y - 0.035 })), 0.06, 0.013, eclaircir(or, 0.1));
      biseau(ctx, corps, 0.022, 1);
      patine(ctx, corps, p, 0.03);
      contourEncre(ctx, corps, { ep: 0.036, graine });
      if (rang === 3) for (const s of [-1, 1]) for (const y of [y0 + 0.036, bas - 0.036]) boule(ctx, s * (l / 2 - 0.036), y, 0.027, or, graine);
      if (rang >= 4) {
        etoile(ctx, 0, bas - 0.055, 0.052, 8, 0.55, or, assombrir(or, 0.4), -Math.PI / 2, 1.3);
        if (rang === 5) gemme(ctx, 0, bas - 0.055, 0.03, pierre, or, { rx: 1.2 });
        for (const s of [-1, 1]) {
          boule(ctx, s * (l / 2 - 0.036), y0 + 0.036, 0.034, or, graine);
          boule(ctx, s * (l / 2 - 0.036), bas - 0.045, 0.034, or, graine);
          if (rang === 5) gemme(ctx, s * (l / 2 - 0.036), bas - 0.045, 0.017, f.pierres![2]);
        }
      }
    }),
  ];
}

/** Tiroir-écrin doublé de velours : collier de perles, bagues, broche et pièces d'or. */
function ecrin(ctx: Ctx, p: Plan, y0: number, y1: number, or: string): void {
  const { l, graine, finition: f } = p;
  const w = l * 0.8;
  const cy = (y0 + y1) / 2;
  const caisse = rectangle(0, cy, w, y1 - y0);
  ombreContact(ctx, caisse, 0.06, 0.6);
  velours(ctx, caisse, p.nuance(['#7c1c3f', '#8e1f33', '#27336f'][p.modele]!, 9), graine);
  ombreInterne(ctx, caisse, 0.05, 0.5);
  contourEncre(ctx, caisse, { ep: 0.022, graine });
  const y = cy + 0.012;
  const [a, b, c] = f.pierres!;
  // Collier en boucle, pendentif au bout.
  perles(ctx, Array.from({ length: 22 }, (_, i) => ({ x: -w * 0.34 + Math.cos((i / 22) * 6.283) * 0.13, y: y + Math.sin((i / 22) * 6.283) * 0.048 })), 0.027, 0.0125, '#f3ead9');
  gemme(ctx, -w * 0.34, y + 0.046, 0.021, a, or);
  gemme(ctx, w * 0.12, y, 0.036, b, or, { rx: 1.3 });
  for (const [i, u] of [-0.1, -0.03, 0.3, 0.37, 0.44].entries()) {
    const bague = ovale(u * w, y + (i & 1 ? 0.016 : -0.008), 0.023, 0.023, 1, 0, 0, 18);
    dorure(ctx, bague, or, 0.009, true);
    gemme(ctx, u * w, y - 0.026 + (i & 1 ? 0.016 : -0.008), 0.013, [c, a, '#bf2440', b, c][i]!, or);
  }
  for (const s of [-1, 1]) latte(ctx, s * (w / 2), cy, y1 - y0, 0.03, f.moulure, { angle: Math.PI / 2, graine: graine + s, usure: 0, ep: 0.016 });
  baguette(ctx, 0, y1, w + 0.03, 0.055, or, graine, { motif: 'perles' });
  boule(ctx, 0, y1 + 0.012, 0.024, eclaircir(or, 0.15), graine);
}
