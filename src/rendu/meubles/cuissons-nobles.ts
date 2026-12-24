import type { Env, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { blocsPierre, carreaux } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { buchePour, chaudron, flammes, litDeFeu, petitBois, rangee, suieDuFond } from './feux';
import { bouche, conduit, rouleau } from './fours';
import { plateauDe, provision } from './objets';
import { metalDe } from './finir';
import { baguette, bouquet, dorure, etoile, gemme, lys, marbre, metal, perles, rinceau } from './ornements';
import { type Ctx, type EtatFeu, type Plan, boule, eclairage, ferrure, filet, lustre, moellon, objetMeuble, patine, rivet } from './outils';
import { bougie, chope, coupeDeFruits, couteau, ecuelle, miche, planchePain } from './vaisselle';

/** Cuisson des niveaux 5 à 9. Deux formes : le fourneau (brique, pierre, marbre) et la grande cheminée (tournebroche, écu doré). */

/** Trou de cuisson dans la plaque : cercle de fonte, braises et flamme au fond. */
function trouDeFeu(ctx: Ctx, env: Env, x: number, y: number, r: number, bord: string, graine: number, feu?: EtatFeu): void {
  const anneau = ovale(x, y, r, r, graine, 0.008, 0, 36);
  metal(ctx, anneau, bord, graine, { ep: 0.02 });
  const creux = ovale(x, y, r * 0.76, r * 0.76, graine, 0.01, 0, 32);
  remplir(ctx, creux, '#2a171a');
  litDeFeu(ctx, feu, creux, x, y, r * 0.66, r * 0.66, graine, 22, env.eteint);
  if (feu === 'garni') petitBois(ctx, x, y, r * 0.36, r * 0.52, graine);
  if (!env.eteint && !feu) flammes(ctx, x, y, r * 0.42, r * 0.42, graine, env.temps);
  // Croisillon qui porte les marmites.
  for (const a of [0.4, 0.4 + Math.PI / 2]) {
    const q = [{ x: x - Math.cos(a) * r * 0.82, y: y - Math.sin(a) * r * 0.82 }, { x: x + Math.cos(a) * r * 0.82, y: y + Math.sin(a) * r * 0.82 }];
    filet(ctx, q, PALETTE.encre, 0.026);
    filet(ctx, q, '#77757f', 0.012);
  }
  filet(ctx, creux, PALETTE.encre, 0.014, true);
}

/** Casserole ou poêle de métal, manche dans la direction `angle`. */
export function casserole(ctx: Ctx, x: number, y: number, r: number, teinte: string, angle: number, plat: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const manche = [{ x: r * 0.8, y: 0 }, { x: r * 2.35, y: 0 }];
  filet(ctx, manche.map((q) => ({ x: q.x, y: q.y + 0.012 })), alpha(PALETTE.fondOmbre, 0.4), 0.05);
  filet(ctx, manche, PALETTE.encre, 0.046);
  filet(ctx, manche, teinte, 0.028);
  filet(ctx, [{ x: r, y: -0.005 }, { x: r * 2.2, y: -0.005 }], alpha(PALETTE.jour, 0.6), 0.008);
  boule(ctx, r * 2.35, 0, 0.018, teinte, graine);
  ctx.restore();
  const bord = ovale(x, y, r, r, graine, 0.01, 0, 34);
  ombreContact(ctx, bord, 0.05, 0.55);
  metal(ctx, bord, teinte, graine, { ep: 0.022 });
  const dedans = ovale(x, y, r * 0.8, r * 0.8, graine, 0.01, 0, 30);
  remplir(ctx, dedans, plat);
  for (let i = 0; i < 6; i++) remplir(ctx, ovale(x + Math.cos(i * 2.4 + graine) * r * 0.42, y + Math.sin(i * 2.4 + graine) * r * 0.42, r * 0.14, r * 0.1, i, 0.2, i, 10), i % 2 ? eclaircir(plat, 0.45) : ['#7f9c3a', '#d9572c'][(i / 2) % 2 | 0]!);
  ombreInterne(ctx, dedans, r * 0.28, 0.55);
  filet(ctx, dedans, PALETTE.encre, 0.012, true);
}

/** Volaille rôtie, pattes vers x positif. */
export function volaille(ctx: Ctx, x: number, y: number, t: number, angle: number, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const s of [-1, 1]) {
    const cuisse = [{ x: t * 0.2, y: s * t * 0.3 }, { x: t * 0.98, y: s * t * 0.2 }];
    filet(ctx, cuisse, PALETTE.encre, t * 0.2 + 0.014);
    filet(ctx, cuisse, '#efe0bd', t * 0.14);
    const chair = ovale(t * 0.38, s * t * 0.33, t * 0.36, t * 0.19, graine + s, 0.04, s * -0.28, 18);
    remplir(ctx, chair, '#b8672a');
    bomber(ctx, chair, 0.6);
    filet(ctx, chair, PALETTE.encre, 0.013, true);
  }
  const corps = ovale(-t * 0.12, 0, t * 0.6, t * 0.42, graine, 0.04, 0, 26);
  ombreContact(ctx, corps, 0.02, 0.45);
  remplir(ctx, corps, '#c97a31');
  bomber(ctx, corps, 0.75);
  filet(ctx, [{ x: -t * 0.6, y: 0 }, { x: t * 0.3, y: 0 }], alpha('#6b2f16', 0.55), 0.01);
  contourEncre(ctx, corps, { ep: 0.018, graine });
  ctx.restore();
}

/** Cochon rôti, groin vers x négatif. */
export function cochon(ctx: Ctx, x: number, y: number, t: number, graine: number, pomme = true): void {
  ctx.save();
  ctx.translate(x, y);
  const peau = '#bf6b32';
  for (const [u, s] of [[-0.42, -1], [-0.42, 1], [0.5, -1], [0.5, 1]] as const) {
    const patte = [{ x: u * t, y: s * t * 0.22 }, { x: (u - 0.14) * t, y: s * t * 0.47 }];
    filet(ctx, patte, PALETTE.encre, t * 0.16 + 0.016);
    filet(ctx, patte, assombrir(peau, 0.12), t * 0.16);
    remplir(ctx, ovale(patte[1]!.x, patte[1]!.y, t * 0.07, t * 0.06, graine, 0.05, 0, 10), '#5a2f22');
  }
  const queue = Array.from({ length: 12 }, (_, i) => ({ x: t * (0.78 + i * 0.014), y: Math.sin(i * 1.1) * t * 0.05 }));
  filet(ctx, queue, PALETTE.encre, 0.026);
  filet(ctx, queue, peau, 0.012);
  const corps = ovale(t * 0.08, 0, t * 0.74, t * 0.33, graine, 0.03, 0, 40);
  ombreContact(ctx, corps, 0.05, 0.5);
  remplir(ctx, corps, peau);
  bomber(ctx, corps, 0.8);
  // Peau croustillante, quadrillée au couteau.
  ctx.save();
  tracer(ctx, corps);
  ctx.clip();
  for (let i = -4; i <= 5; i++) for (const s of [-1, 1]) filet(ctx, [{ x: (i * 0.14 - 0.1) * t, y: -s * t * 0.34 }, { x: (i * 0.14 + 0.14) * t, y: s * t * 0.34 }], alpha('#6b2a14', 0.45), 0.009);
  ctx.restore();
  contourEncre(ctx, corps, { ep: 0.026, graine });
  const tete = ovale(-t * 0.72, 0, t * 0.27, t * 0.22, graine, 0.03, 0, 26);
  remplir(ctx, tete, eclaircir(peau, 0.08));
  bomber(ctx, tete, 0.65);
  contourEncre(ctx, tete, { ep: 0.022, graine });
  for (const s of [-1, 1]) {
    const oreille = [{ x: -t * 0.68, y: s * t * 0.12 }, { x: -t * 0.48, y: s * t * 0.3 }, { x: -t * 0.48, y: s * t * 0.1 }];
    remplir(ctx, oreille, assombrir(peau, 0.2));
    filet(ctx, oreille, PALETTE.encre, 0.015, true);
    remplir(ctx, ovale(-t * 0.83, s * t * 0.09, 0.009, 0.009, 1, 0, 0, 8), PALETTE.encre);
  }
  const groin = ovale(-t * 0.97, 0, t * 0.075, t * 0.11, graine, 0.03, 0, 16);
  remplir(ctx, groin, eclaircir(peau, 0.25));
  filet(ctx, groin, PALETTE.encre, 0.014, true);
  if (pomme) {
    const fruit = ovale(-t * 1.08, 0, t * 0.09, t * 0.09, graine, 0.03, 0, 16);
    remplir(ctx, fruit, '#c9302b');
    bomber(ctx, fruit, 0.7);
    filet(ctx, fruit, PALETTE.encre, 0.014, true);
  }
  ctx.restore();
}

export function fourneau(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const rang = Math.max(1, f.ornement);
  const royal = rang === 5;
  const or = p.nuance(royal ? f.metal : '#dd8347', 2, 0.05);
  const brique = p.nuance(p.teinte ?? '#ad5539', 1, 0.06);
  const pierre = p.nuance(rang === 1 ? '#c9b48c' : modele ? '#a8a49c' : '#d6c39c', 1, 0.05);
  const [mTeinte, mVeine] = modele ? ['#2f7a60', '#d8ecc8'] : ['#efe9dc', '#8f8a99'];
  const contour = rectangle(0, 0, l, h);
  const y0 = -h / 2;
  const front = h / 2 - 0.19;
  const nb = royal ? 4 : rang + 1;
  const bouches = rang === 1 ? [0] : [-l * 0.235, l * 0.235];
  // La plaque de fonte occupe le milieu, les plans de travail les deux bouts.
  const plaque = royal ? l * 0.5 : l * 0.62;
  const yp = (y0 + 0.17 + front - 0.16) / 2 + 0.005;
  const hp = front - 0.17 - (y0 + 0.18);
  return [
    objetMeuble(
      p,
      contour,
      (ctx, env) => {
        // Devant du foyer, au ras du sol.
        const sol = rectangle(0, front + 0.08, l, 0.22);
        if (royal) marbre(ctx, sol, assombrir(mTeinte, 0.18), mVeine, graine + 3, { n: 5 });
        else rangee(ctx, graine, -l / 2, l / 2, front - 0.02, h / 2, Math.round(l / 0.3), 5, rang === 1 ? eclaircir(brique, 0.08) : assombrir(pierre, 0.06));
        const corps = rectangle(0, (y0 + front) / 2, l, front - y0);
        ombreContact(ctx, corps, 0.05, 0.5);
        if (rang === 1) carreaux(ctx, corps, { graine, teinte: brique, taille: 0.085, decale: true, joint: '#d9c19a' });
        else if (royal) {
          for (const s of [-1, 1]) marbre(ctx, rectangle((s * l) / 4, (y0 + front) / 2, l / 2, front - y0), mTeinte, mVeine, graine + s, { reflet: 0.35 });
        } else blocsPierre(ctx, corps, { graine, teinte: pierre, largeur: 0.34, hauteur: 0.2, usure: 0.15 });
        if (!royal) biseau(ctx, corps, 0.03, 0.9);

        // Crédence du fond.
        if (royal) {
          baguette(ctx, 0, y0 + 0.055, l, 0.11, or, graine, { motif: 'feuilles' });
          const pas = l / 8;
          for (let i = 0; i < 8; i++) if (i !== 3 && i !== 4) gemme(ctx, (i - 3.5) * pas, y0 + 0.055, 0.026, f.pierres![i % 3]!, or);
        } else {
          rangee(ctx, graine, -l / 2, l / 2, y0, y0 + 0.14, Math.round(l / 0.32), 7, rang === 1 ? eclaircir(brique, 0.14) : eclaircir(pierre, 0.16));
          if (rang === 2) ferrure(ctx, 0, y0 + 0.155, l - 0.03, 0.026, { couleur: or, graine, rivets: 12 });
        }

        // Plaque de fonte à trous de feu.
        const fonte = rectangleArrondi(0, yp, plaque, hp, 0.03);
        ombreContact(ctx, fonte, 0.03, 0.5);
        metal(ctx, fonte, '#5b5963', graine + 4, { relief: 0.02, ep: 0.026 });
        dorure(ctx, rectangleArrondi(0, yp, plaque - 0.045, hp - 0.045, 0.02), rang === 1 ? '#85838d' : or, royal ? 0.018 : 0.013, true);
        const r = Math.min(0.155, (plaque / nb) * 0.42, hp * 0.4);
        const xs = Array.from({ length: nb }, (_, i) => (i - (nb - 1) / 2) * (plaque / nb) * 0.98);
        xs.forEach((x, i) => trouDeFeu(ctx, env, x, yp, r, rang === 1 ? '#6d6b75' : or, graine + i, p.feu));

        for (const [i, x] of bouches.entries()) {
          bouche(ctx, env, x, front, rang === 1 ? 0.62 : 0.54, royal ? eclaircir(mTeinte, 0.12) : rang === 1 ? eclaircir(brique, 0.1) : pierre, graine + 5 + i, p.feu);
          if (rang >= 2) dorure(ctx, rectangle(x, front - 0.075, 0.54, 0.15), or, royal ? 0.018 : 0.013, true);
          if (royal) etoile(ctx, x, front - 0.075, 0.05, 8, 0.5, eclaircir(or, 0.2), assombrir(or, 0.4));
        }

        // Batterie de cuisine sur les feux : il reste toujours une flamme à découvert.
        const cuivre = p.nuance(royal ? '#e2a53d' : rang === 1 ? '#6f6d77' : '#dd8347', 6, 0.05);
        if (rang === 1) {
          if (modele) chaudron(ctx, xs[0]!, yp, r * 0.98, graine);
          else casserole(ctx, xs[0]!, yp, r * 0.95, cuivre, 2.6, '#c98f3a', graine);
        } else {
          casserole(ctx, xs[0]!, yp, r * 0.98, cuivre, 2.5, '#c0702c', graine);
          casserole(ctx, xs[nb - 1]!, yp, r * 0.9, cuivre, 0.6, '#8a9a3e', graine + 1);
        }
        // Provisions et batterie pendues à la crédence.
        if (rang <= 2) for (const c of [-1, 1]) {
          const n = rang === 1 ? 2 : 4;
          for (let i = 0; i < n; i++) {
            const x = c * (0.29 + ((i + 0.3) / n) * (l / 2 - 0.36));
            const y = y0 + 0.1;
            if (rang === 1) provision(ctx, x, y, 0.24, (['jambon', 'ail', 'herbes', 'jambon'] as const)[(i + (c > 0 ? 2 : 0) + modele) % 4]!, graine + i);
            else if (i === (c > 0 ? 3 : 0)) provision(ctx, x, y, 0.22, c > 0 ? 'herbes' : 'ail', graine + i);
            else {
              const r2 = 0.092 - (i % 3) * 0.012;
              dorure(ctx, [{ x, y: y + r2 }, { x: x + 0.012, y: y + r2 + 0.1 }], or, 0.02);
              const fondDeCuivre = ovale(x, y, r2, r2, graine + i, 0.008, 0, 30);
              ombreContact(ctx, fondDeCuivre, 0.035, 0.5);
              metal(ctx, fondDeCuivre, cuivre, graine + i);
              filet(ctx, ovale(x, y, r2 * 0.68, r2 * 0.68, graine, 0.008, 0, 26), alpha(PALETTE.encre, 0.5), 0.009, true);
            }
          }
        }
        conduit(ctx, 0, y0 + 0.13, 0.34, 0.25, royal ? eclaircir(mTeinte, 0.1) : rang === 1 ? eclaircir(brique, 0.12) : eclaircir(pierre, 0.18), graine + 2, rang === 1 ? undefined : or);
        plansDeTravail(ctx, p, (plaque / 2 + l / 2) / 2, yp, (l - plaque) / 2, or, cuivre);
        if (royal) {
          baguette(ctx, 0, front - 0.012, l, 0.045, or, graine + 8);
          for (const [i, u] of [-0.46, -0.08, 0, 0.08, 0.46].entries()) gemme(ctx, u * l, front - 0.012, i === 2 ? 0.026 : 0.018, f.pierres![i % 3]!, or);
          for (const s of [-1, 1]) baguette(ctx, s * (l / 2 - 0.02), (y0 + front) / 2, front - y0, 0.04, or, graine + 9, { angle: Math.PI / 2 });
        }
        patine(ctx, contour, p, 0.06);
        contourEncre(ctx, contour, { ep: 0.04, graine });
      },
      () => bouches.map((x) => eclairage(p, x, front + 0.12, bouches.length > 1 ? 0.794 : 1)),
    ),
  ];
}

/** Ce qui attend sur les deux plans de travail, de part et d'autre des feux. */
function plansDeTravail(ctx: Ctx, p: Plan, x: number, y: number, w: number, or: string, cuivre: string): void {
  const { modele, graine, finition: f } = p;
  if (f.ornement <= 1) {
    planchePain(ctx, x + 0.01, y - 0.02, Math.PI / 2 + 0.06, graine);
    miche(ctx, -x, y - 0.1, 0.085, graine + 1);
    ecuelle(ctx, -x, y + 0.1, 0.08, PALETTE.boisClair, '#efe3c2', graine + 2);
  } else if (f.ornement < 5) {
    // Cuivres rangés par taille, et la pâte qu'on étale.
    [0.085, 0.068, 0.052].forEach((r, i) => metal(ctx, ovale(-x + (i & 1 ? 0.06 : -0.06), y - 0.15 + i * 0.13, r, r, graine + i, 0.01, 0, 28), cuivre, graine + i));
    const pate = ovale(x, y - 0.06, w * 0.3, 0.1, graine, 0.08, 0, 26);
    remplir(ctx, ovale(x, y - 0.05, w * 0.42, 0.15, graine, 0.2, 0, 26), alpha('#fdf6e4', 0.6));
    ombreContact(ctx, pate, 0.02, 0.45);
    remplir(ctx, pate, '#f0dfb4');
    bomber(ctx, pate, 0.45);
    contourEncre(ctx, pate, { ep: 0.016, graine });
    rouleau(ctx, x, y + 0.11, Math.min(0.34, w * 0.9), 0.12, p.nuance('#b8804a', 7), graine);
  } else {
    // Vasque de marbre à robinet d'or d'un côté, mets du roi de l'autre.
    const v = ovale(-x - 0.09, y - 0.01, 0.19, 0.16, graine, 0.01, 0, 40);
    ombreContact(ctx, v, 0.03, 0.4);
    remplir(ctx, v, '#3d93ae');
    ombreInterne(ctx, v, 0.07, 0.6);
    dorure(ctx, v, or, 0.024, true);
    for (const k of [0.45, 0.7]) filet(ctx, ovale(-x - 0.09, y, 0.19 * k, 0.16 * k, graine, 0.04, 0, 26).slice(3, 15), alpha('#e4f8f0', 0.8), 0.011);
    dorure(ctx, [{ x: -x - 0.09, y: y - 0.24 }, { x: -x - 0.09, y: y - 0.08 }], or, 0.034);
    gemme(ctx, -x - 0.09, y - 0.23, 0.026, f.pierres![1], or);
    coupeDeFruits(ctx, -x + 0.2, y - 0.06, 0.12, or, graine);
    const plat = ovale(x - 0.08, y - 0.02, 0.23, 0.16, graine, 0.01, 0, 40);
    ombreContact(ctx, plat, 0.04, 0.5);
    metal(ctx, plat, or, graine);
    volaille(ctx, x - 0.09, y - 0.02, 0.17, 0.25, graine);
    ['#c9302b', '#d99a2b', '#6d8a3c'].forEach((c, i) => ecuelle(ctx, x + 0.23, y - 0.16 + i * 0.135, 0.055, or, c, graine + i));
    const [xp, yp] = [-x + 0.02, y + 0.215];
    plateauDe(ctx, xp, yp, 0.24, 0.085, or, graine, () => {
      const corps = ovale(xp - 0.02, yp, 0.15, 0.045, graine, 0.02, 0, 26);
      const queue = [{ x: xp + 0.11, y: yp }, { x: xp + 0.18, y: yp - 0.045 }, { x: xp + 0.165, y: yp }, { x: xp + 0.18, y: yp + 0.045 }];
      for (const q of [queue, corps]) {
        remplir(ctx, q, '#e08a6a');
        filet(ctx, q, PALETTE.encre, 0.014, true);
      }
      bomber(ctx, corps, 0.6);
      remplir(ctx, ovale(xp - 0.13, yp - 0.008, 0.008, 0.008, 1, 0, 0, 8), PALETTE.encre);
    });
    couteau(ctx, x - 0.06, y + 0.19, 0.24, modele ? 0.1 : -0.12);
  }
}

export function cheminee(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const noble = f.ornement >= 4;
  const pierre = p.nuance(p.teinte ?? '#cdbb98', 1, 0.05);
  const [mTeinte, mVeine] = modele ? ['#3a7d66', '#dcebc9'] : ['#ece5d6', '#94879a'];
  const [x, y] = [l / 2, h / 2];
  const manteau = noble ? 0.33 : 0.27;
  const pilier = 0.3;
  const seuil = y - 0.13;
  const yf = (-y + manteau + seuil) / 2;
  const contour = rectangle(0, 0, l, h);
  return [
    objetMeuble(
      p,
      contour,
      (ctx, env) => {
        const or = metalDe(p, env, 2);
        remplir(ctx, contour, '#3a2a2a');
        const ame = rectangle(0, (-y + manteau + seuil) / 2, l - 2 * pilier + 0.04, seuil + y - manteau + 0.06);
        carreaux(ctx, ame, { teinte: '#7f4a3a', taille: 0.09, decale: true, graine });
        remplir(ctx, ovale(0, yf, l * 0.3, 0.24, graine, 0.15), alpha('#241a1e', 0.65));
        ombreInterne(ctx, ame, 0.16, 0.75);
        litDeFeu(ctx, p.feu, ame, 0, yf, l * 0.27, 0.19, graine, 70, env.eteint);
        const L = l * 0.36;
        buchePour(ctx, p.feu, -l * 0.06, yf - 0.1, L, 0.04, graine + 1, 0.12);
        buchePour(ctx, p.feu, l * 0.07, yf + 0.1, L, -0.05, graine + 2, 0.12);
        buchePour(ctx, p.feu, 0.02, yf, L * 0.8, 0.3, graine + 3, 0.1);
        if (!env.eteint && !p.feu) {
          flammes(ctx, 0, yf, 0.27, 0.2, graine, env.temps);
          flammes(ctx, -l * 0.17, yf + 0.02, 0.19, 0.15, graine + 5, env.temps + 1);
          flammes(ctx, l * 0.17, yf - 0.01, 0.19, 0.15, graine + 8, env.temps + 2.3);
        }
        // Chenets.
        for (const s of [-1, 1]) {
          const c = s * (l / 2 - pilier - 0.12);
          ferrure(ctx, c, yf + 0.02, 0.42, 0.034, { angle: Math.PI / 2, couleur: noble ? or : PALETTE.fer, graine });
          boule(ctx, c, yf + 0.23, 0.042, noble ? or : '#6d6b75', graine);
        }
        // Seuil, piliers.
        if (noble) marbre(ctx, rectangle(0, y - 0.065, l, 0.13), mTeinte, mVeine, graine + 4, { n: 7 });
        else rangee(ctx, graine, -x, x, seuil, y, 7, 5, pierre);
        for (const s of [-1, 1]) {
          const haut = rectangleArrondi(s * (x - pilier / 2), (-y + manteau + seuil + 0.06) / 2, pilier, seuil + 0.06 + y - manteau, 0.02);
          ombreContact(ctx, haut, 0.06, 0.55);
          if (noble) marbre(ctx, haut, mTeinte, mVeine, graine + 7 + s, { n: 5 });
          else moellon(ctx, haut, eclaircir(pierre, 0.12), graine + 30 + s, { ep: 0.032 });
          const c = { x: s * (x - pilier / 2), y: yf + 0.04 };
          if (noble) {
            const colonne = ovale(c.x, c.y, 0.115, 0.115, graine, 0.006, 0, 36);
            ombreContact(ctx, colonne, 0.05, 0.5);
            marbre(ctx, colonne, eclaircir(mTeinte, 0.1), mVeine, graine + s, { n: 3 });
            perles(ctx, ovale(c.x, c.y, 0.09, 0.09, graine, 0.006, 0, 36), 0.035, 0.009, or);
            dorure(ctx, ovale(c.x, c.y, 0.06, 0.06, graine, 0, 0, 28), or, 0.016, true);
            boule(ctx, c.x, c.y, 0.034, or, graine);
          } else {
            filet(ctx, rectangleArrondi(c.x, (-y + manteau + seuil + 0.06) / 2, pilier - 0.09, seuil + y - manteau - 0.03, 0.02), alpha(PALETTE.encreDouce, 0.6), 0.013, true);
            etoile(ctx, c.x, c.y, 0.07, 4, 0.36, eclaircir(pierre, 0.4), assombrir(pierre, 0.3));
          }
        }
        if (!noble) broche(ctx, p, yf);
        // Manteau : la tablette qui passe au-dessus du feu, contre le mur.
        const tablette = rectangle(0, -y + manteau / 2, l, manteau);
        ombreContact(ctx, tablette, 0.09, 0.6);
        if (noble) {
          marbre(ctx, tablette, mTeinte, mVeine, graine + 11, { reflet: 0.45 });
          baguette(ctx, 0, -y + manteau - 0.026, l, 0.052, or, graine, { motif: 'feuilles' });
          dorure(ctx, [{ x: -x + 0.03, y: -y + 0.03 }, { x: x - 0.03, y: -y + 0.03 }], or, 0.014);
        } else {
          rangee(ctx, graine, -x, x, -y, -y + manteau - 0.05, 7, 6, eclaircir(pierre, 0.14));
          rangee(ctx, graine, -x, x, -y + manteau - 0.06, -y + manteau, 5, 8, eclaircir(pierre, 0.28));
          suieDuFond(ctx, 0, -y + manteau, 0.42);
        }
        garnirManteau(ctx, p, -y + (manteau - (noble ? 0.05 : 0.05)) / 2, or);
        patine(ctx, contour, p, 0.07);
        contourEncre(ctx, contour, { ep: 0.04, graine });
      },
      () => [eclairage(p, 0, yf + 0.08)],
    ),
  ];
}

function garnirManteau(ctx: Ctx, p: Plan, y: number, or: string): void {
  const { l, graine, finition: f } = p;
  if (f.ornement < 4) {
    for (const [i, u] of [-0.4, -0.31, 0.24].entries()) metal(ctx, ovale(u * l, y, 0.075 - i * 0.008, 0.075 - i * 0.008, graine + i, 0.01, 0, 28), '#c8743f', graine + i);
    provision(ctx, -l * 0.19, y, 0.26, 'jambon', graine);
    provision(ctx, l * 0.155, y, 0.2, 'ail', graine);
    chope(ctx, l * 0.33, y + 0.01, 0.05, PALETTE.bois, graine, 0.5);
    bougie(ctx, l * 0.41, y, graine);
    const lame = p.nuance('#d8c39c', 4);
    remplir(ctx, rectangleArrondi(0, y, 0.34, 0.13, 0.03), assombrir(lame, 0.35));
    etoile(ctx, 0, y, 0.055, 8, 0.45, or, assombrir(or, 0.4));
    for (const s of [-1, 1]) rinceau(ctx, s * 0.07, y, s * 0.16, y, 0.026, 2, or);
    return;
  }
  // Écu aux armes, deux vases fleuris, deux flambeaux.
  const ecu: Vec[] = [[-0.13, -0.11], [0.13, -0.11], [0.13, 0.02], [0.09, 0.08], [0, 0.125], [-0.09, 0.08], [-0.13, 0.02]].map(([u, v]) => ({ x: u!, y: y + v! }));
  ombreContact(ctx, ecu, 0.04, 0.5);
  remplir(ctx, ecu, p.modele ? '#8e1f33' : '#27549a');
  biseau(ctx, ecu, 0.02, 0.9);
  dorure(ctx, ecu, or, 0.02, true);
  lys(ctx, 0, y - 0.004, 0.075, or);
  for (const s of [-1, 1]) {
    rinceau(ctx, s * 0.17, y, s * 0.42, y, 0.04, 4, or);
    bouquet(ctx, s * l * 0.27, y, 0.115, p.modele ? ['#efe4d0', '#f0c04a', '#d98a9a'] : ['#c9343f', '#efe4d0', '#f0c04a'], or, graine + s);
    bougie(ctx, s * l * 0.42, y, graine + s);
  }
  lustre(ctx, ecu, graine, 0.3);
}

/** Broche en travers du feu, avec sa roue dentée et sa lèchefrite. */
function broche(ctx: Ctx, p: Plan, y: number): void {
  const { l, modele, graine } = p;
  const fer = '#7d7b86';
  const a = l / 2 - 0.13;
  const axe = [{ x: -a, y }, { x: a, y }];
  filet(ctx, axe.map((q) => ({ x: q.x, y: q.y + 0.03 })), alpha(PALETTE.fondOmbre, 0.4), 0.05);
  filet(ctx, axe, PALETTE.encre, 0.044);
  filet(ctx, axe, fer, 0.026);
  filet(ctx, axe.map((q) => ({ x: q.x, y: q.y - 0.006 })), alpha(PALETTE.jour, 0.6), 0.007);
  if (modele) for (const [i, u] of [-0.46, 0, 0.46].entries()) volaille(ctx, u, y, 0.215, -0.12 + i * 0.1, graine + i);
  else cochon(ctx, 0.02, y, 0.5, graine, false);
  // Roue dentée et poids du mécanisme, sur le pilier de droite.
  const r = 0.1;
  const dents = Array.from({ length: 28 }, (_, i) => {
    const k = r * (i % 4 < 2 ? 1.16 : 0.96);
    return { x: a + Math.cos((i / 28) * 6.283) * k, y: y + Math.sin((i / 28) * 6.283) * k };
  });
  ombreContact(ctx, dents, 0.05, 0.5);
  metal(ctx, dents, '#c79a45', graine);
  for (let i = 0; i < 4; i++) remplir(ctx, ovale(a + Math.cos(i * 1.57 + 0.78) * r * 0.56, y + Math.sin(i * 1.57 + 0.78) * r * 0.56, 0.022, 0.022, i, 0, 0, 12), PALETTE.encre);
  rivet(ctx, a, y, 0.022, fer);
  const manivelle = [{ x: -a, y }, { x: -a, y: y + 0.12 }, { x: -a - 0.04, y: y + 0.12 }];
  filet(ctx, manivelle, PALETTE.encre, 0.04);
  filet(ctx, manivelle, fer, 0.022);
}
