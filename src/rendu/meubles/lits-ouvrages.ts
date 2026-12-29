import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { contourDentele, courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { tissu } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { rapiecage } from './lits';
import { type Ctx, type Plan, bords, boule, brins, couture, coussin, cylindre, etoffe, filet, fleuron, latte, lustre, objetMeuble, onduler, patine, poteau } from './outils';

/** Lit de planches (niveau 2) et lit sculpté (niveau 4). La tête est du côté y négatif. */

export function litPlanches(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(['#b08552', '#9a7045', '#8a6340'][modele]!, 1, 0.12);
  const toile = p.nuance('#cdb88c', 2, 0.08);
  const cote = 0.07;
  const haut = -h / 2 + 0.11;
  const bas = h / 2 - 0.09;
  const contour = rectangle(0, 0, l, h);
  const lm = l - 2 * cote;
  return [
    objetMeuble(p, contour, (ctx) => {
      remplir(ctx, rectangle(0, 0, l - 0.04, h - 0.06), assombrir(bois, 0.72));
      // Le matelas est trop court : au pied, on voit les lattes du sommier.
      const pied = bas - (modele === 0 ? 0.2 : 0.02);
      if (modele === 0) for (const y of [bas - 0.155, bas - 0.05]) latte(ctx, 0, y, lm, 0.08, assombrir(bois, 0.2), { graine: graine + 40 + Math.round(y * 9), usure: 0.8, ep: 0.018 });
      const matelas = onduler(rectangleArrondi(0, (haut + pied) / 2, lm - 0.02, pied - haut, 0.07), 0.012, graine + 1);
      brins(ctx, bords(matelas, 0.05).filter((_, i) => i % 9 < (modele ? 2 : 4)), p.nuance(PALETTE.paille, 5), graine, 0.075);
      tissu(ctx, matelas, { graine, teinte: toile, plis: 0.7, usure: 0.4 });
      ctx.save();
      tracer(ctx, matelas);
      ctx.clip();
      for (let i = 0; i < 6; i++) bomber(ctx, ovale((i % 2 ? 0.2 : -0.2) * l, haut + 0.2 + i * 0.25, 0.22, 0.17, graine + i, 0.1), 0.16);
      ctx.restore();
      biseau(ctx, matelas, 0.06, 0.7);
      ombreInterne(ctx, matelas, 0.07, 0.3);
      contourEncre(ctx, matelas, { ep: 0.024, graine });
      coussin(ctx, 0.01, haut + 0.19, lm * 0.8, 0.29, eclaircir(toile, 0.35), graine + 5, { angle: (p.tirage(9) - 0.5) * 0.1 });

      if (modele === 0) {
        // Piqûres du matelas, une pièce cousue, et une couverture roulée au pied.
        for (let i = 0; i < 6; i++) {
          const x = (i % 2 ? 0.16 : -0.16) * l;
          const y = haut + 0.55 + Math.floor(i / 2) * 0.3;
          filet(ctx, [{ x: x - 0.02, y: y - 0.02 }, { x: x + 0.02, y: y + 0.02 }], alpha(PALETTE.encreDouce, 0.8), 0.012);
          filet(ctx, [{ x: x + 0.02, y: y - 0.02 }, { x: x - 0.02, y: y + 0.02 }], alpha(PALETTE.encreDouce, 0.8), 0.012);
        }
        rapiecage(ctx, 0.17 * l, -0.02 * h, 0.2, 0.18, 0.14, p.nuance('#8c8a55', 8, 0.12), graine + 2);
        const roule = onduler(rectangleArrondi(0, h * 0.27, lm * 0.94, 0.2, 0.06, 0.03), 0.012, graine + 6);
        const laine = p.nuance(p.teinte ?? '#8d5a43', 3, 0.1);
        etoffe(ctx, roule, { graine: graine + 6, teinte: laine, plis: 0.5 }, () => {
          for (const x of [-0.27, 0.27]) {
            ctx.fillStyle = alpha('#dcc48e', 0.95);
            ctx.fillRect(x - 0.014, 0, 0.028, h);
            ctx.fillStyle = alpha(PALETTE.encre, 0.5);
            ctx.fillRect(x + 0.014, 0, 0.01, h);
          }
        });
        cylindre(ctx, roule, 0.55);
      } else if (modele === 1) {
        // Laine grise bourrue, deux bandes tissées, bord supérieur replié.
        const laine = p.nuance(p.teinte ?? '#8b8a87', 3, 0.08);
        const y0 = haut + 0.47;
        const drap = onduler(rectangle(0, (y0 + bas) / 2, lm + 0.05, bas - y0 + 0.02), 0.014, graine + 6);
        etoffe(ctx, drap, { graine: graine + 6, teinte: laine, plis: 1, usure: 0.4, ep: 0.028 }, () => {
          for (const [y, e] of [[bas - 0.26, 0.05], [bas - 0.18, 0.018], [bas - 0.3, 0.012]] as const) {
            ctx.fillStyle = alpha('#5a4a48', 0.75);
            ctx.fillRect(-l, y, l * 2, e);
          }
          bouclettes(ctx, drap, laine, graine);
        });
        const repli = onduler(rectangleArrondi(0, y0 + 0.05, lm + 0.06, 0.14, 0.03, 0.01), 0.014, graine + 7);
        etoffe(ctx, repli, { graine: graine + 7, teinte: eclaircir(laine, 0.3), plis: 0.6 }, () => couture(ctx, [{ x: -l, y: y0 + 0.095 }, { x: l, y: y0 + 0.095 }], '#5a4a48', false, 0.03));
      }

      // Cadre de planches clouées.
      for (const s of [-1, 1]) latte(ctx, s * (l / 2 - cote / 2 - 0.006), 0, h - 0.1, cote, bois, { angle: Math.PI / 2, graine: graine + 11 + s, usure: 0.6 + p.usure * 0.4 });
      latte(ctx, 0, h / 2 - 0.045, l, 0.085, eclaircir(bois, 0.06), { graine: graine + 14, usure: 0.9 });
      latte(ctx, 0.004, -h / 2 + 0.034, l - 0.03, 0.062, assombrir(bois, 0.1), { graine: graine + 15, usure: 0.9 });
      latte(ctx, -0.006, -h / 2 + 0.085, l, 0.056, eclaircir(bois, 0.12), { graine: graine + 16, usure: 0.7 });
      for (const sx of [-1, 1]) {
        for (const y of [-h / 2 + 0.06, h / 2 - 0.05]) {
          poteau(ctx, sx * (l / 2 - 0.052), y, 0.1, eclaircir(bois, 0.16), graine + 20 + sx);
        }
        clous(ctx, [[sx * (l / 2 - 0.14), h / 2 - 0.045], [sx * (l / 2 - 0.14), -h / 2 + 0.085], [sx * 0.1, -h / 2 + 0.085]]);
      }
      if (modele === 2) {
        const peau = p.nuance(p.teinte ?? '#8f6a48', 3, 0.12);
        fourrure(ctx, 0.01, h * 0.16, l * 1.0, h * 0.63, peau, graine + 6);
      }
      patine(ctx, contour, p, 0.14);
    }),
  ];
}

function clous(ctx: Ctx, points: readonly (readonly [number, number])[]): void {
  ctx.fillStyle = alpha(PALETTE.encre, 0.75);
  ctx.beginPath();
  for (const [x, y] of points) {
    ctx.moveTo(x + 0.011, y);
    ctx.arc(x, y, 0.011, 0, 7);
  }
  ctx.fill();
}

/** Grosse laine : petites boucles claires et sombres. */
function bouclettes(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number): void {
  const xs = forme.map((q) => q.x);
  const ys = forme.map((q) => q.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (const [k, c] of [[1, alpha(assombrir(teinte, 0.5), 0.35)], [2, alpha(PALETTE.jour, 0.35)]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = 0.009;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = x0 + hacher(graine, i, k) * (x1 - x0);
      const y = y0 + hacher(graine, i, k, 1) * (y1 - y0);
      ctx.moveTo(x - 0.014, y);
      ctx.quadraticCurveTo(x, y - 0.014, x + 0.014, y);
    }
    ctx.stroke();
  }
}

/** Peau de bête étalée : cou en haut, quatre pattes, poils couchés de l'échine vers les bords. */
export function fourrure(ctx: Ctx, x: number, y: number, l: number, h: number, teinte: string, graine: number): void {
  const droite: Vec[] = [[0, -0.49], [0.13, -0.5], [0.2, -0.43], [0.37, -0.47], [0.49, -0.41], [0.47, -0.31], [0.36, -0.22], [0.355, 0], [0.38, 0.2], [0.49, 0.33], [0.47, 0.44], [0.35, 0.42], [0.2, 0.36], [0.07, 0.4], [0.035, 0.5]].map(([u, v]) => ({ x: u! * l, y: v! * h }));
  const gauche = droite.slice(1).map((q) => ({ x: -q.x * 0.98, y: q.y + 0.012 })).reverse();
  const bord = contourDentele(courbe([...droite, ...gauche, droite[0]!], 6), 0.022, graine, 0.028);
  ctx.save();
  ctx.translate(x, y);
  ombreContact(ctx, bord, 0.06, 0.55);
  remplir(ctx, bord, teinte);
  ctx.save();
  tracer(ctx, bord);
  ctx.clip();
  for (const k of [1, 0.72, 0.42]) remplir(ctx, ovale(0, -0.02 * h, l * 0.2 * k, h * 0.44 * k, graine, 0.12), alpha(assombrir(teinte, 0.55), 0.24));
  const lots = [[assombrir(teinte, 0.55), 0.75], [assombrir(teinte, 0.25), 0.8], [eclaircir(teinte, 0.3), 0.75], [eclaircir(teinte, 0.55), 0.6]] as const;
  lots.forEach(([c, a], k) => {
    ctx.strokeStyle = alpha(c, a);
    ctx.lineWidth = k === 0 ? 0.013 : 0.01;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 230; i++) {
      const px = (hacher(graine, i, k, 1) - 0.5) * l;
      const py = (hacher(graine, i, k, 2) - 0.5) * h;
      const sens = Math.atan2(0.35 + py / h, (px / l) * 3.2) + (hacher(graine, i, k, 3) - 0.5) * 0.6;
      const t = 0.03 + 0.035 * hacher(graine, i, k, 4);
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + Math.cos(sens - 0.3) * t * 0.6, py + Math.sin(sens - 0.3) * t * 0.6, px + Math.cos(sens) * t, py + Math.sin(sens) * t);
    }
    ctx.stroke();
  });
  ctx.restore();
  biseau(ctx, bord, 0.035, 0.6);
  contourEncre(ctx, bord, { ep: 0.026, graine });
  ctx.restore();
}

// ---------------------------------------------------------------- Lit sculpté

export function litSculpte(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(['#6f3f28', '#7c4a2a', '#5e3626'][modele]!, 1, 0.09);
  const couleur = p.nuance(p.teinte ?? ['#7b2f58', '#23705a', '#2f4682'][modele]!, 2, 0.08);
  const drap = p.nuance('#efe5cc', 3, 0.04);
  const or = p.nuance(PALETTE.or, 4, 0.06);
  const haut = -h / 2 + 0.17;
  const bas = h / 2 - 0.12;
  const cote = 0.07;
  const lm = l - 2 * cote - 0.02;
  const contour = rectangle(0, 0, l, h);
  return [
    objetMeuble(p, contour, (ctx) => {
      remplir(ctx, rectangle(0, 0, l - 0.05, h - 0.1), assombrir(bois, 0.6));
      for (const s of [-1, 1]) {
        latte(ctx, s * (l / 2 - cote / 2 - 0.016), 0, h - 0.14, cote, bois, { angle: Math.PI / 2, graine: graine + s, usure: 0.1 });
        filet(ctx, [{ x: s * (l / 2 - 0.038), y: -h / 2 + 0.2 }, { x: s * (l / 2 - 0.038), y: h / 2 - 0.2 }], or, 0.012);
      }
      const matelas = onduler(rectangleArrondi(0, (haut + bas) / 2, lm, bas - haut, 0.05), 0.005, graine);
      tissu(ctx, matelas, { graine, teinte: drap, plis: 0.4, usure: 0 });
      ombreInterne(ctx, matelas, 0.08, 0.32);
      contourEncre(ctx, matelas, { ep: 0.022, graine });

      traversin(ctx, haut + 0.1, lm * 0.97, 0.17, couleur, or, graine + 2);
      const jeu = (p.tirage(5) - 0.5) * 0.08;
      for (const s of [-1, 1]) {
        const [x, y, a] = [s * lm * 0.245, haut + 0.31 + s * 0.006, s * 0.035 + jeu * s];
        coussin(ctx, x, y, lm * 0.47, 0.32, eclaircir(drap, 0.25), graine + 3 + s, { angle: a });
        // Petit chiffre brodé et liseré de couleur.
        filet(ctx, rectangleArrondi(x, y, lm * 0.36, 0.215, 0.03, a), alpha(couleur, 0.75), 0.011, true);
        fleuron(ctx, x, y, 0.036, 6, alpha(couleur, 0.85), or);
      }
      couvreLit(ctx, p, couleur, drap, or, lm + 0.05, haut + 0.47, bas + 0.015);

      panneau(ctx, p, -h / 2 + 0.012, 1, l - 0.1, 0.13, bois, or);
      panneau(ctx, p, h / 2 - 0.012, -1, l - 0.1, 0.085, bois, or);
      for (const s of [-1, 1]) {
        for (const [y, t] of [[-h / 2 + 0.08, 0.158], [h / 2 - 0.066, 0.13]] as const) {
          poteau(ctx, s * (l / 2 - t / 2 - 0.002), y, t, eclaircir(bois, 0.12), graine + 10 + s, true);
          boule(ctx, s * (l / 2 - t / 2 - 0.002), y, t * 0.24, or, graine);
        }
      }
      patine(ctx, contour, p, 0.08);
    }),
  ];
}

/** Traversin : cylindre d'étoffe, embouts froncés et glands dorés. */
function traversin(ctx: Ctx, y: number, l: number, W: number, couleur: string, or: string, graine: number): void {
  const forme = onduler(rectangleArrondi(0, y, l, W, 0.06), 0.005, graine);
  ombreContact(ctx, forme, 0.05, 0.5);
  tissu(ctx, forme, { graine, teinte: eclaircir(couleur, 0.08), plis: 0.2, usure: 0 });
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  for (const s of [-1, 1]) {
    ctx.fillStyle = or;
    ctx.fillRect(s * l * 0.4 - 0.012, y - W, 0.024, W * 2);
    ctx.fillRect(s * l * 0.43 - 0.005, y - W, 0.01, W * 2);
    for (let k = -2; k <= 2; k++) filet(ctx, [{ x: s * l * 0.445, y: y + k * 0.032 }, { x: s * l * 0.5, y: y + k * 0.012 }], alpha(assombrir(couleur, 0.6), 0.7), 0.01);
  }
  ctx.restore();
  cylindre(ctx, forme, 0.75);
  contourEncre(ctx, forme, { ep: 0.024, graine });
}

/** Panneau de tête ou de pied : bord en accolade vers le matelas, rinceaux dorés autour d'une rosace. `s` : sens du matelas. */
function panneau(ctx: Ctx, p: Plan, y: number, s: number, l: number, e: number, bois: string, or: string): void {
  const n = 40;
  const profil = Array.from({ length: n + 1 }, (_, i) => {
    const u = (i / n) * 2 - 1;
    const bosse = 0.5 + 0.5 * Math.cos(u * Math.PI);
    const vague = 0.5 + 0.5 * Math.cos(u * Math.PI * 4);
    return { x: (u * l) / 2, y: y + s * (e * (0.72 + 0.26 * bosse) + e * 0.14 * vague) };
  });
  const forme = [{ x: l / 2, y }, { x: -l / 2, y }, ...profil];
  const poly = s > 0 ? forme.slice().reverse() : forme;
  ombreContact(ctx, poly, 0.06, 0.55);
  remplir(ctx, poly, eclaircir(bois, 0.1));
  ctx.save();
  tracer(ctx, poly);
  ctx.clip();
  for (let k = 0; k < 4; k++) filet(ctx, [{ x: -l / 2, y: y + s * e * (0.15 + k * 0.22) }, { x: 0, y: y + s * e * (0.18 + k * 0.23) }, { x: l / 2, y: y + s * e * (0.15 + k * 0.22) }], alpha(assombrir(bois, 0.6), 0.45), 0.008);
  ctx.restore();
  lustre(ctx, poly, p.graine, 0.22);
  biseau(ctx, poly, 0.024, 1);
  contourEncre(ctx, poly, { ep: 0.026, graine: p.graine + s });
  // Sculpture : tige ondulée et feuilles de part et d'autre.
  const m = y + s * e * 0.5;
  for (const c of [-1, 1]) {
    const tige = courbe([0.08, 0.16, 0.26, 0.36, 0.44].map((u, i) => ({ x: c * u * l, y: m + (i % 2 ? 1 : -1) * e * 0.13 })), 6);
    filet(ctx, tige, PALETTE.encre, 0.026);
    filet(ctx, tige, or, 0.012);
    for (let i = 0; i < 4; i++) {
      const feuille = ovale(c * (0.12 + i * 0.1) * l, m + (i % 2 ? -1 : 1) * e * 0.17, 0.034, 0.015, i, 0.03, c * (i % 2 ? -0.5 : 0.5), 12);
      remplir(ctx, feuille, eclaircir(or, 0.15));
      filet(ctx, feuille, PALETTE.encre, 0.009, true);
    }
  }
  boule(ctx, 0, m, e * 0.32, or, p.graine);
  fleuron(ctx, 0, m, e * 0.26, 6, alpha(PALETTE.encre, 0.55), PALETTE.encre);
}

/** Couvre-lit brodé d'or : cadre double, écoinçons, et un motif central par modèle. */
function couvreLit(ctx: Ctx, p: Plan, couleur: string, drap: string, or: string, l: number, y0: number, y1: number): void {
  const { graine, modele } = p;
  const g = l / 2;
  const H = y1 - y0;
  const cy = y0 + 0.16 + (H - 0.16) / 2;
  const clair = eclaircir(couleur, 0.45);
  const forme = onduler(rectangle(0, (y0 + y1) / 2, l, H), 0.008, graine + 20);
  etoffe(ctx, forme, { graine: graine + 20, teinte: couleur, plis: 0.7, usure: 0, ep: 0.028, epaisseur: 0.055 }, () => {
    const cadre = (d: number): Vec[] => rectangle(0, cy, l - 2 * d, H - 0.16 - 2 * d);
    ctx.strokeStyle = alpha(assombrir(couleur, 0.35), 0.75);
    ctx.lineWidth = 0.075;
    tracer(ctx, cadre(0.095));
    ctx.stroke();
    filet(ctx, cadre(0.055), or, 0.018, true);
    filet(ctx, cadre(0.135), or, 0.018, true);
    // Perles dans la bordure.
    ctx.fillStyle = eclaircir(or, 0.3);
    ctx.beginPath();
    const [bx, by] = [l / 2 - 0.095, (H - 0.16) / 2 - 0.095];
    for (let i = 0; i <= 10; i++) {
      const u = (i / 10) * 2 - 1;
      for (const [x, y] of [[u * bx, by], [u * bx, -by], [bx, u * by], [-bx, u * by]] as const) {
        ctx.moveTo(x + 0.014, cy + y);
        ctx.arc(x, cy + y, 0.014, 0, 7);
      }
    }
    ctx.fill();
    const [ix, iy] = [g - 0.15, (H - 0.16) / 2 - 0.15];
    if (modele === 2) {
      // Quadrillage en biais, une fleur à chaque croisement.
      ctx.save();
      tracer(ctx, rectangle(0, cy, 2 * ix, 2 * iy));
      ctx.clip();
      const t = ix / 1.5;
      for (let k = -8; k <= 8; k++) for (const s of [-1, 1]) filet(ctx, [{ x: k * t - 1.2, y: cy - s * 1.2 }, { x: k * t + 1.2, y: cy + s * 1.2 }], alpha(clair, 0.8), 0.01);
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (((i + j) & 1) === 1) fleuron(ctx, i * t * 0.5, cy + j * t * 0.5, 0.052, 5, eclaircir(or, 0.1), '#c9493a', -Math.PI / 2);
      ctx.restore();
    } else {
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const pt = (u: number, v: number): Vec => ({ x: sx * (ix - u), y: cy + sy * (iy - v) });
          filet(ctx, courbe([pt(0.24, 0.02), pt(0.17, 0.09), pt(0.09, 0.09), pt(0.09, 0.17), pt(0.02, 0.24)], 6), or, 0.016);
          fleuron(ctx, pt(0.055, 0.055).x, pt(0.055, 0.055).y, 0.042, 5, clair, or);
        }
      }
      if (modele === 0) {
        // Médaillon : ovale lobé, grande fleur au centre.
        const lobes = (r: number): Vec[] => Array.from({ length: 64 }, (_, i) => {
          const a = (i / 64) * Math.PI * 2;
          const k = r * (1 + 0.09 * Math.cos(a * 8));
          return { x: Math.cos(a) * k * 0.98, y: cy + Math.sin(a) * k };
        });
        remplir(ctx, lobes(0.25), assombrir(couleur, 0.3));
        filet(ctx, lobes(0.25), or, 0.02, true);
        filet(ctx, lobes(0.2), alpha(clair, 0.9), 0.01, true);
        fleuron(ctx, 0, cy, 0.17, 8, clair, or, 0.39);
        fleuron(ctx, 0, cy, 0.105, 8, or, '#f3e3bd');
      } else {
        // Rinceaux : une tige qui serpente, feuilles et fleurs en symétrie.
        for (const s of [-1, 1]) {
          const tige = courbe([[0.02, 0.4], [0.14, 0.3], [0.03, 0.12], [0.16, -0.06], [0.05, -0.22], [0.13, -0.36]].map(([u, v]) => ({ x: s * u! * (l / 1.2), y: cy + v! * (H - 0.16) * 0.82 })), 8);
          filet(ctx, tige, or, 0.018);
          tige.forEach((q, i) => {
            if (i % 5 !== 2) return;
            const c = i % 2 ? 1 : -1;
            ctx.fillStyle = i % 3 ? clair : or;
            ctx.beginPath();
            ctx.ellipse(q.x + s * c * 0.034, q.y - 0.012, 0.036, 0.016, s * c * -0.5, 0, 7);
            ctx.fill();
          });
          fleuron(ctx, s * 0.17, cy + 0.01, 0.055, 6, '#e9a24a', '#a5342b');
        }
        fleuron(ctx, 0, cy - 0.02, 0.085, 8, '#f0dca4', '#a5342b');
        fleuron(ctx, 0, cy + iy * 0.72, 0.05, 6, '#e9a24a', '#a5342b');
        fleuron(ctx, 0, cy - iy * 0.72, 0.05, 6, '#e9a24a', '#a5342b');
      }
    }
    // Le lit est rembourré : flancs plus sombres.
    const dg = ctx.createLinearGradient(-g, 0, g, 0);
    dg.addColorStop(0, alpha(PALETTE.fondOmbre, 0.28));
    dg.addColorStop(0.12, alpha(PALETTE.fondOmbre, 0));
    dg.addColorStop(0.3, alpha(PALETTE.jour, 0.14));
    dg.addColorStop(0.78, alpha(PALETTE.fondOmbre, 0));
    dg.addColorStop(1, alpha(PALETTE.fondOmbre, 0.4));
    ctx.fillStyle = dg;
    ctx.fillRect(-g - 0.05, y0 - 0.05, l + 0.1, H + 0.1);
  });
  // Drap rabattu, bordé de dentelle.
  const yr = y0 + 0.065;
  const dentelle = Array.from({ length: 23 }, (_, i) => ovale((i / 22 - 0.5) * l * 0.95, yr + 0.085, 0.028, 0.026, i, 0, 0, 10));
  for (const d of dentelle) {
    remplir(ctx, d, melanger(drap, PALETTE.jour, 0.3));
    filet(ctx, d, alpha(PALETTE.encreDouce, 0.8), 0.009, true);
  }
  const repli = onduler(rectangleArrondi(0, yr, l + 0.01, 0.16, 0.03), 0.009, graine + 22);
  etoffe(ctx, repli, { graine: graine + 22, teinte: drap, plis: 0.4, usure: 0 }, () => {
    filet(ctx, [{ x: -g, y: yr + 0.045 }, { x: g, y: yr + 0.045 }], alpha(couleur, 0.9), 0.016);
    filet(ctx, [{ x: -g, y: yr + 0.018 }, { x: g, y: yr + 0.018 }], alpha(or, 0.95), 0.01);
  });
}
