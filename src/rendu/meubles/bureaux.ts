import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { tissu } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { type Ctx, type Plan, boule, cylindre, ferrure, filet, latte, lustre, moellon, objetMeuble, onduler, patine, plateau, poteau, veines } from './outils';
import { balance, bourse, encrier, feuille, livreFerme, livreOuvert, parchemin, piece, pieces, plume } from './papeterie';
import { bougie, couteau, ecuelle } from './vaisselle';

/** Bureaux, de la planche du paysan au comptoir du marchand. On s'assoit du côté y positif ; le dos est au mur. */

export function tablette(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(p.teinte ?? ['#a27a4e', '#94683f'][modele]!, 1, 0.13);
  const W = h * 0.68;
  const planche = onduler(rectangleArrondi(0, 0, l, W, 0.02), 0.009, graine + 1, 0.08);
  const xs = l * 0.33;
  return [
    objetMeuble(p, planche, (ctx) => {
      for (const s of [-1, 1]) {
        if (modele) {
          const billot = ovale(s * xs, 0, h / 2 - 0.008, h / 2 - 0.008, graine + s, 0.04, 0, 34);
          ombreContact(ctx, billot, 0.04, 0.5);
          remplir(ctx, billot, p.nuance('#8a6443', 5 + s, 0.1));
          bomber(ctx, billot, 0.5);
          remplir(ctx, ovale(s * xs, 0, h / 2 - 0.03, h / 2 - 0.03, graine + s, 0.04, 0, 34), p.nuance('#cfa468', 8 + s, 0.08));
          for (const k of [0.115, 0.14, 0.16]) filet(ctx, ovale(s * xs, 0, k, k, graine + s, 0.04, 0, 34), alpha('#6e4c33', 0.7), 0.009, true);
          contourEncre(ctx, billot, { ep: 0.022, graine: graine + s });
        } else {
          const pierre = onduler(ovale(s * xs, 0, 0.125, h / 2 - 0.008, graine + s, 0.09, 0, 22), 0.008, graine + s, 0.05);
          ombreContact(ctx, pierre, 0.04, 0.5);
          moellon(ctx, pierre, p.nuance('#a39a90', 5 + s, 0.1), graine + s, { rond: true, ep: 0.028 });
        }
      }
      ombreContact(ctx, planche, 0.04, 0.6);
      ctx.save();
      tracer(ctx, planche);
      ctx.clip();
      latte(ctx, 0, 0, l + 0.02, W + 0.02, bois, { graine: graine + 3, usure: 1, relief: 0 });
      ctx.restore();
      biseau(ctx, planche, 0.03, 0.9);
      patine(ctx, planche, p, 0.18);
      contourEncre(ctx, planche, { ep: 0.032, graine });
      if (modele) {
        // Ardoise à compter et sa craie ; écuelle vide.
        ecuelle(ctx, l * 0.27, -0.01, 0.085, p.nuance(PALETTE.boisClair, 11), '#c79a3f', graine);
        const [x, y, a] = [-l * 0.16, 0.0, -0.08 + p.tirage(12) * 0.16];
        const ardoise = rectangleArrondi(x, y, 0.2, 0.15, 0.012, a);
        ombreContact(ctx, ardoise, 0.025, 0.5);
        remplir(ctx, ardoise, '#4d5a66');
        biseau(ctx, ardoise, 0.014, 1);
        contourEncre(ctx, ardoise, { ep: 0.017, graine });
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        for (let i = 0; i < 9; i++) {
          const [u, v] = [-0.068 + (i % 5) * 0.017 + (i > 4 ? 0.012 : 0), i > 4 ? 0.012 : -0.045];
          filet(ctx, i === 4 ? [{ x: u - 0.066, y: v + 0.03 }, { x: u - 0.002, y: v + 0.004 }] : [{ x: u, y: v }, { x: u + 0.003, y: v + 0.034 }], '#eee7d6', 0.008);
        }
        ctx.restore();
        filet(ctx, [{ x: x + 0.13, y: y + 0.03 }, { x: x + 0.165, y: y + 0.052 }], PALETTE.encre, 0.026);
        filet(ctx, [{ x: x + 0.13, y: y + 0.03 }, { x: x + 0.165, y: y + 0.052 }], '#f3ecdc', 0.014);
      } else {
        ecuelle(ctx, -l * 0.18 + p.tirage(10) * 0.03, -0.01, 0.092, p.nuance(PALETTE.boisClair, 11), '#a5442b', graine);
        couteau(ctx, l * 0.13, 0.03, 0.25, -0.28 + p.tirage(13) * 0.3);
        // Croûton oublié.
        const croute = ovale(l * 0.3, -0.045, 0.04, 0.03, graine, 0.12, 0.5);
        remplir(ctx, croute, '#c98a45');
        bomber(ctx, croute, 0.6);
        contourEncre(ctx, croute, { ep: 0.014, graine });
      }
    }),
  ];
}

export function ecritoire(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(p.teinte ?? ['#a5713f', '#8a5a36'][modele]!, 1, 0.12);
  const contour = rectangleArrondi(0, 0, l - 0.02, h, 0.015);
  const replat = 0.13;
  const y0 = -h / 2 + replat;
  const y1 = h / 2 - 0.045;
  return [
    objetMeuble(p, contour, (ctx) => {
      remplir(ctx, contour, assombrir(bois, 0.55));
      // Pente vers le lecteur : claire en haut, plus sombre en bas.
      plateau(ctx, 0, (y0 + y1) / 2, l - 0.05, y1 - y0, 3, bois, { graine, usure: p.usure });
      const pente = rectangle(0, (y0 + y1) / 2, l - 0.05, y1 - y0);
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, alpha(PALETTE.jour, 0.34));
      g.addColorStop(0.5, alpha(PALETTE.jour, 0));
      g.addColorStop(1, alpha(PALETTE.fondOmbre, 0.34));
      remplir(ctx, pente, g);
      // Joues du pupitre, vues par la tranche : plus larges en haut qu'en bas.
      for (const s of [-1, 1]) {
        const joue: Vec[] = [{ x: s * (l / 2 - 0.01), y: -h / 2 + 0.02 }, { x: s * (l / 2 - 0.01), y: h / 2 - 0.01 }, { x: s * (l / 2 - 0.036), y: h / 2 - 0.01 }, { x: s * (l / 2 - 0.056), y: -h / 2 + 0.02 }];
        remplir(ctx, joue, eclaircir(bois, s < 0 ? 0.28 : 0.12));
        contourEncre(ctx, joue, { ep: 0.016, graine: graine + s });
      }
      if (modele) {
        livreOuvert(ctx, -0.0, (y0 + y1) / 2 - 0.006, 0.42, 0.265, (p.tirage(4) - 0.5) * 0.05, p.nuance('#7c3b2a', 5), graine);
        parchemin(ctx, l * 0.36, 0.05, 0.2, 1.45, '#446f94', graine + 2);
      } else {
        feuille(ctx, -l * 0.02, (y0 + y1) / 2, 0.24, 0.27, -0.05 + p.tirage(4) * 0.1, graine);
        feuille(ctx, -l * 0.31, (y0 + y1) / 2 + 0.03, 0.15, 0.19, 0.12, graine + 1, true);
      }
      // Rebord qui retient la feuille, puis le replat du haut avec l'encre.
      latte(ctx, 0, h / 2 - 0.03, l - 0.02, 0.055, eclaircir(bois, 0.14), { graine: graine + 5, usure: p.usure, ep: 0.024 });
      ombreContact(ctx, rectangle(0, -h / 2 + replat / 2, l - 0.02, replat), 0.035, 0.45);
      latte(ctx, 0, -h / 2 + replat / 2, l - 0.02, replat, eclaircir(bois, 0.2), { graine: graine + 6, usure: p.usure, ep: 0.026 });
      const rainure = rectangleArrondi(-l * 0.1, -h / 2 + replat / 2, 0.3, 0.032, 0.014);
      remplir(ctx, rainure, assombrir(bois, 0.6));
      filet(ctx, rainure, PALETTE.encre, 0.011, true);
      const xe = l * 0.29;
      encrier(ctx, xe, -h / 2 + replat / 2, 0.042, '#6b7f88', graine);
      if (modele) bougie(ctx, -l * 0.38, -h / 2 + replat / 2, graine);
      plume(ctx, xe - 0.012, -h / 2 + replat / 2 + 0.01, 0.33, modele ? 2.95 : 2.5, p.nuance('#efe8d6', 7, 0.05), graine);
      patine(ctx, contour, p, 0.12);
      contourEncre(ctx, contour, { ep: 0.032, graine });
    }),
  ];
}

export function bureauSimple(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(p.teinte ?? ['#96602f', '#a06c3c', '#85532f'][modele]!, 1, 0.1);
  // Le tiroir dépasse devant : on réserve sa place dans la profondeur.
  const ouvert = modele === 2 ? 0.17 : 0.025;
  const H = h - 0.05 - (modele === 2 ? 0.12 : 0);
  const cy = -h / 2 + H / 2;
  const bas = cy + H / 2;
  const contour = rectangleArrondi(0, cy, l, H, 0.02);
  return [
    objetMeuble(p, contour, (ctx) => {
      tiroirs(ctx, p, bois, bas, ouvert);
      ombreContact(ctx, contour, 0.04, 0.55);
      // Plateau à cadre assemblé d'onglet, trois planches au centre.
      plateau(ctx, 0, cy, l - 0.1, H - 0.1, 3, bois, { graine, usure: p.usure * 0.6 });
      const cadre = eclaircir(bois, 0.14);
      for (const s of [-1, 1]) latte(ctx, 0, cy + s * (H / 2 - 0.035), l, 0.07, cadre, { graine: graine + s, usure: 0.2, ep: 0.018 });
      for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.035), cy, H, 0.07, cadre, { angle: Math.PI / 2, graine: graine + 3 + s, usure: 0.2, ep: 0.018 });
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.fillStyle = alpha(PALETTE.encre, 0.75);
          ctx.beginPath();
          ctx.arc(sx * (l / 2 - 0.035), cy + sy * (H / 2 - 0.035), 0.013, 0, 7);
          ctx.fill();
        }
      }
      patine(ctx, contour, p, 0.14);
      const j = (k: number): number => (p.tirage(k) - 0.5) * 0.16;
      if (modele === 0) {
        feuille(ctx, 0.06, cy + 0.05, 0.27, 0.32, j(5), graine, true);
        feuille(ctx, -0.2, cy + 0.02, 0.2, 0.27, -0.2 + j(6), graine + 1);
        for (const [i, x, y, a, c] of [[0, -0.47, -0.2, 0.06, '#a5342b'], [1, -0.46, -0.115, -0.1, '#446f94'], [2, -0.47, 0.18, 0.2, '#4a7d5c']] as const) parchemin(ctx, x, cy + y, 0.25, a, c, graine + i);
        encrier(ctx, 0.33, cy - 0.14, 0.045, '#5f7f86', graine);
        plume(ctx, 0.32, cy - 0.135, 0.32, 2.75, p.nuance('#e9e1cd', 7, 0.05), graine);
        bougie(ctx, 0.51, cy - 0.17, graine);
      } else if (modele === 1) {
        livreOuvert(ctx, 0.0, cy + 0.03, 0.46, 0.33, j(5) * 0.6, p.nuance('#7c3b2a', 6), graine);
        livreFerme(ctx, -0.45, cy + 0.0, 0.2, 0.27, 0.1 + j(6), p.nuance('#2f5d7c', 7), graine + 1);
        livreFerme(ctx, -0.445, cy - 0.01, 0.17, 0.23, -0.2 + j(7), p.nuance('#4c7040', 8), graine + 2);
        encrier(ctx, 0.36, cy - 0.17, 0.045, '#5f7f86', graine);
        plume(ctx, 0.44, cy + 0.17, 0.34, -1.2, p.nuance('#e9e1cd', 9, 0.05), graine);
        bougie(ctx, 0.53, cy - 0.18, graine);
      } else {
        feuille(ctx, 0.08, cy + 0.01, 0.31, 0.24, j(5) * 0.7, graine);
        livreFerme(ctx, -0.4, cy, 0.22, 0.28, 0.08 + j(6), p.nuance('#6d4a80', 7), graine);
        encrier(ctx, 0.33, cy - 0.11, 0.043, '#5f7f86', graine);
        plume(ctx, 0.325, cy - 0.1, 0.3, 1.0, p.nuance('#e9e1cd', 9, 0.05), graine);
        bougie(ctx, -0.17, cy - 0.12, graine);
      }
      contourEncre(ctx, contour, { ep: 0.035, graine });
    }),
  ];
}

/** Un tiroir sous le bord avant ; ouvert, il montre ce qu'il contient. */
function tiroirs(ctx: Ctx, p: Plan, bois: string, bas: number, sortie: number): void {
  const { l, graine } = p;
  const larg = l * 0.46;
  const x = p.modele === 2 ? l * 0.2 : 0;
  const y1 = bas + sortie;
  if (p.modele === 2) {
    const caisse = rectangle(x, bas + sortie / 2 - 0.03, larg, sortie + 0.06);
    ombreContact(ctx, caisse, 0.05, 0.5);
    remplir(ctx, caisse, assombrir(bois, 0.55));
    parchemin(ctx, x - larg * 0.24, bas + 0.075, 0.2, 0.1, '#a5342b', graine + 11);
    pieces(ctx, x + 0.06, bas + 0.075, 0.055, 0.035, 6, graine);
    livreFerme(ctx, x + larg * 0.33, bas + 0.055, 0.12, 0.15, 0.08, '#8c6a2e', graine + 12);
    ombreInterne(ctx, caisse, 0.05, 0.5);
    for (const s of [-1, 1]) latte(ctx, x + s * (larg / 2 - 0.014), bas + sortie / 2, sortie + 0.02, 0.03, eclaircir(bois, 0.2), { angle: Math.PI / 2, graine: graine + s, ep: 0.016 });
  }
  latte(ctx, x, y1, larg, 0.05, eclaircir(bois, 0.1), { graine: graine + 9, usure: 0.2, ep: 0.024 });
  boule(ctx, x, y1 + 0.022, 0.02, PALETTE.or, graine);
}

export function comptoir(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(p.teinte ?? ['#74402a', '#653524', '#7f4a2c'][modele]!, 1, 0.08);
  const laiton = p.nuance(PALETTE.or, 2, 0.06);
  const contour = rectangleArrondi(0, 0, l, h, 0.03);
  const dalle = rectangleArrondi(0, -0.012, l - 0.17, h - 0.195, 0.015);
  return [
    objetMeuble(p, contour, (ctx) => {
      // Corps du comptoir, pilastres aux coins et au milieu.
      remplir(ctx, contour, assombrir(bois, 0.3));
      plateau(ctx, 0, 0, l, h, 4, bois, { graine, usure: 0.05 });
      if (modele === 0) {
        const pierre = p.nuance('#dccfb3', 4, 0.04);
        remplir(ctx, dalle, pierre);
        patine(ctx, dalle, p, 0.3);
        veines(ctx, dalle, pierre, graine, 16);
      } else if (modele === 1) {
        tissu(ctx, dalle, { graine, teinte: p.nuance('#2f6d4c', 4, 0.07), plis: 0, usure: 0.1 });
      } else {
        plateau(ctx, 0, -0.012, l - 0.17, h - 0.195, 3, eclaircir(bois, 0.3), { graine: graine + 2, usure: 0.1 });
      }
      ombreInterne(ctx, dalle, 0.04, 0.45);
      contourEncre(ctx, dalle, { ep: 0.022, graine });
      filet(ctx, decaler(dalle, 0.02), laiton, 0.013, true);
      lustre(ctx, contour, graine, modele === 1 ? 0.12 : 0.24);
      biseau(ctx, contour, 0.035, 1);
      // Baguette de laiton sur le bord du client et coins ferrés.
      ferrure(ctx, 0, h / 2 - 0.03, l - 0.2, 0.024, { couleur: laiton, graine });
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        poteau(ctx, sx * (l / 2 - 0.046), sy * (h / 2 - 0.046), 0.09, eclaircir(bois, 0.16), graine + sx);
        boule(ctx, sx * (l / 2 - 0.046), sy * (h / 2 - 0.046), 0.018, laiton, graine);
      }
      patine(ctx, contour, p, 0.08);
      const j = (k: number): number => (p.tirage(k) - 0.5) * 0.12;
      if (modele === 0) {
        balance(ctx, -l * 0.26, -0.01, 0.56, j(5), laiton, graine);
        livreOuvert(ctx, l * 0.09, 0.0, 0.42, 0.31, j(6), p.nuance('#7c3b2a', 6), graine);
        encrier(ctx, l * 0.255, -0.15, 0.04, '#5f7f86', graine);
        plume(ctx, l * 0.25, -0.145, 0.3, 1.25, '#e9e1cd', graine);
        bourse(ctx, l * 0.385, 0.03, 0.095, 0.35, p.nuance('#8b5a35', 8), graine);
        pieces(ctx, l * 0.315, 0.13, 0.065, 0.045, 8, graine);
      } else if (modele === 1) {
        bourse(ctx, -l * 0.36, 0.02, 0.12, 0.3, p.nuance('#8b5a35', 8), graine);
        bourse(ctx, -l * 0.255, 0.085, 0.085, -0.5, p.nuance('#6d2f38', 9), graine + 1);
        // Piles rangées par cinq, comme sur un échiquier de compte.
        for (let i = 0; i < 5; i++) {
          for (let k = 0; k < 2; k++) {
            const [x, y] = [-l * 0.12 + i * 0.068, -0.13 + k * 0.075];
            for (let n = 0; n < 1 + ((i * 2 + k + graine) % 4); n++) piece(ctx, x - n * 0.004, y - n * 0.006, 0.026, k ? '#cfccc2' : '#e8b93f', graine + i);
          }
        }
        pieces(ctx, -l * 0.045, 0.12, 0.16, 0.06, 17, graine);
        livreFerme(ctx, l * 0.21, 0.0, 0.25, 0.32, 0.06 + j(6), p.nuance('#7c2f2a', 7), graine);
        balance(ctx, l * 0.37, 0.0, 0.42, Math.PI / 2 + j(5), laiton, graine);
      } else {
        // Coupons d'étoffe roulés, et l'aune de laiton graduée.
        const teintes = ['#8e2b38', '#34588f', '#d6a23c', '#33705a', '#7b3f74'];
        teintes.forEach((t, i) => {
          rouleauEtoffe(ctx, -l * 0.36 + i * 0.125, -0.02 + j(20 + i) * 0.3, h - 0.27, 0.112, p.nuance(t, 10 + i, 0.08), laiton, graine + i);
        });
        const [x, y] = [l * 0.205, -0.02];
        const coupon = onduler(rectangleArrondi(x, y, 0.34, 0.34, 0.02, 0.06 + j(7)), 0.01, graine);
        ombreContact(ctx, coupon, 0.035, 0.5);
        tissu(ctx, coupon, { graine, teinte: p.nuance('#e2d0a4', 16, 0.05), teinte2: '#a5342b', motif: 'carreaux', pas: 0.045, plis: 0.8, usure: 0 });
        biseau(ctx, coupon, 0.03, 0.7);
        contourEncre(ctx, coupon, { ep: 0.022, graine });
        ferrure(ctx, l * 0.21, 0.185, 0.62, 0.03, { angle: -0.03, couleur: laiton, graine });
        for (let i = 0; i < 9; i++) filet(ctx, [{ x: l * 0.21 - 0.27 + i * 0.0675, y: 0.193 - i * 0.002 }, { x: l * 0.21 - 0.27 + i * 0.0675, y: 0.181 - i * 0.002 }], PALETTE.encre, 0.008);
        ciseaux(ctx, l * 0.375, -0.03, 0.26, 1.35 + j(8), '#8d8c94', graine);
      }
      contourEncre(ctx, contour, { ep: 0.038, graine });
    }),
  ];
}

/** Rouleau d'étoffe couché vers y, liseré d'or aux bouts. */
function rouleauEtoffe(ctx: Ctx, x: number, y: number, l: number, W: number, teinte: string, or: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 2);
  const ame = rectangleArrondi(0, 0, l + 0.035, 0.03, 0.01);
  remplir(ctx, ame, PALETTE.boisClair);
  contourEncre(ctx, ame, { ep: 0.014, graine });
  const forme = onduler(rectangleArrondi(0, 0, l, W, 0.015), 0.003, graine);
  ombreContact(ctx, forme, 0.04, 0.55);
  tissu(ctx, forme, { graine, teinte, plis: 0, usure: 0 });
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  for (const s of [-1, 1]) {
    ctx.fillStyle = alpha(or, 0.9);
    ctx.fillRect(s * (l / 2 - 0.045) - 0.009, -W, 0.018, W * 2);
  }
  // Bord libre de l'étoffe.
  filet(ctx, [{ x: -l / 2, y: W * 0.2 }, { x: 0, y: W * 0.24 }, { x: l / 2, y: W * 0.2 }], alpha(assombrir(teinte, 0.6), 0.85), 0.011);
  ctx.restore();
  cylindre(ctx, forme, 0.8);
  contourEncre(ctx, forme, { ep: 0.02, graine });
  ctx.restore();
}

function ciseaux(ctx: Ctx, x: number, y: number, l: number, angle: number, acier: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const s of [-1, 1]) {
    const lame = [{ x: -l * 0.05, y: s * 0.012 }, { x: -l * 0.5, y: s * 0.035 }, { x: -l * 0.05, y: s * -0.012 }];
    const anneau = ovale(l * 0.34, s * 0.04, l * 0.15, 0.03, graine, 0.03, s * 0.2, 18);
    filet(ctx, [{ x: 0, y: 0 }, { x: l * 0.22, y: s * 0.03 }], PALETTE.encre, 0.026);
    filet(ctx, anneau, PALETTE.encre, 0.026, true);
    filet(ctx, [{ x: 0, y: 0 }, { x: l * 0.22, y: s * 0.03 }], acier, 0.013);
    filet(ctx, anneau, acier, 0.012, true);
    filet(ctx, lame, PALETTE.encre, 0.018, true);
    remplir(ctx, lame, eclaircir(acier, 0.35));
  }
  boule(ctx, 0, 0, 0.012, PALETTE.or, graine);
  ctx.restore();
}
