import { PIERRES } from '../../donnees/finitions';
import type { Env, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { cochon, volaille } from './cuissons-nobles';
import { candelabre } from './luminaires';
import { plateauDe, porcelaine } from './objets';
import { boiseries, borderFini, couronneFinie, decorTraverse, essences, matieres, metalBati, metalDe, sertir } from './finir';
import { bouquet, damas, dorure, etoile, frange, galonner, gemme, gland, losanges, marbre, metal, perles, rinceau, rosaceIncrustee, velours } from './ornements';
import { type Ctx, type Plan, type PlanFiche, boule, etoffe, filet, latte, lustre, objetMeuble, onduler, patine, plateau } from './outils';
import { coupe, coupeDeFruits, couteau, cuillere, miche, pain, pichet, planchePain } from './vaisselle';

/** Tables des niveaux 5 à 9 : la table ronde, puis un même long plateau sculpté, marqueté, taillé dans le marbre, enfin dressé pour un banquet. */

const ARGENT = '#cfd0cf';

/** Assiette, couteau, cuillère et coupe ; le convive est du côté y positif local. */
function couvert(ctx: Ctx, x: number, y: number, angle: number, plat: string, gobelet: string, graine: number, mets?: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const rond = (k: number): Vec[] => ovale(0, 0, 0.105 * k, 0.105 * k, graine, 0.01, 0, 30);
  ombreContact(ctx, rond(1), 0.025, 0.5);
  metal(ctx, rond(1), plat, graine, { ep: 0.016 });
  ombreInterne(ctx, rond(0.68), 0.02, 0.4);
  filet(ctx, rond(0.68), alpha(PALETTE.encre, 0.6), 0.008, true);
  if (mets) {
    remplir(ctx, ovale(0.012, 0.005, 0.045, 0.036, graine, 0.15, 0.4, 16), mets);
    bomber(ctx, ovale(0.012, 0.005, 0.045, 0.036, graine, 0.15, 0.4, 16), 0.5);
    remplir(ctx, ovale(-0.032, 0.02, 0.018, 0.014, graine, 0.1, 0, 10), '#7f9c3a');
    remplir(ctx, ovale(-0.02, -0.03, 0.014, 0.013, graine, 0.1, 0, 10), '#d9702c');
  }
  couteau(ctx, 0.142, 0.03, 0.15, -Math.PI / 2);
  cuillere(ctx, -0.142, -0.025, 0.13, Math.PI / 2, ARGENT);
  coupe(ctx, 0.14, -0.115, 0.043, gobelet, graine);
  ctx.restore();
}

export function tableRonde(p: Plan) {
  const { l, modele, graine, bati: f } = p;
  const R = l / 2 - 0.008;
  const bois = f === p.finition ? p.nuance((modele === 0 && p.teinte) || ['#a5673a', '#96592f', '#ab6e40'][modele]!, 1, 0.07) : matieres(p).bois;
  const rond = (k: number): Vec[] => ovale(0, 0, R * k, R * k, graine, 0.004, 0, 72);
  const contour = rond(1);
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const laiton = metalDe(p, env, 2);
      const ferrures = metalBati(p, env, 2);
      ctx.save();
      tracer(ctx, contour);
      ctx.clip();
      // Ceinture de huit segments cintrés, puis le plateau de planches.
      remplir(ctx, contour, eclaircir(bois, 0.16));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283 + 0.2;
        filet(ctx, [{ x: Math.cos(a) * R * 0.86, y: Math.sin(a) * R * 0.86 }, { x: Math.cos(a) * R, y: Math.sin(a) * R }], PALETTE.encre, 0.014);
      }
      for (const k of [0.89, 0.93, 0.97]) filet(ctx, rond(k), alpha(assombrir(bois, 0.6), 0.4), 0.008, true);
      tracer(ctx, rond(0.86));
      ctx.clip();
      plateau(ctx, 0, 0, l, l, 7, bois, { graine, usure: 0.05 });
      ctx.restore();
      ombreInterne(ctx, rond(0.86), 0.03, 0.4);
      couronneFinie(ctx, p, rond(0.93), R * 0.13, ferrures);
      dorure(ctx, rond(0.86), ferrures, 0.014, true);
      if (modele === 0) {
        dorure(ctx, rond(0.62), ferrures, 0.011, true);
        etoile(ctx, 0, 0, R * 0.56, 8, 0.36, '#c98a48', '#6b3520', -Math.PI / 2 + Math.PI / 8);
        etoile(ctx, 0, 0, R * 0.58, 4, 0.24, '#e8bd74', '#7c4022');
        boule(ctx, 0, 0, 0.04, ferrures, graine);
      }
      lustre(ctx, contour, graine, f.lustre);
      biseau(ctx, contour, 0.03, 1);
      patine(ctx, contour, p, 0.05);
      contourEncre(ctx, contour, { ep: 0.036, graine });
      if (modele === 0) {
        // Le goûter des négociants, autour de la rose.
        const o = p.tirage(4);
        const pos = (a: number, k: number): [number, number] => [Math.cos(a + o) * R * k, Math.sin(a + o) * R * k];
        pichet(ctx, ...pos(0.4, 0.66), 0.09, '#b3b7bf', graine, 2.6);
        planchePain(ctx, ...pos(1.75, 0.66), 0.4, graine);
        coupeDeFruits(ctx, ...pos(3.5, 0.65), 0.14, laiton, graine);
        for (const [i, a] of [1.05, 2.65, 4.4, 5.6].entries()) coupe(ctx, ...pos(a, 0.7), 0.058, '#b3b7bf', graine + i);
      }
      if (modele === 1) {
        const nappe = Array.from({ length: 96 }, (_, i) => {
          const k = R * (0.6 + 0.045 * Math.abs(Math.cos((i / 96) * Math.PI * 12)));
          return { x: Math.cos((i / 96) * 6.283) * k, y: Math.sin((i / 96) * 6.283) * k };
        });
        const rouge = p.nuance(p.teinte ?? '#a8322e', 4, 0.07);
        etoffe(ctx, nappe, { graine, teinte: rouge, plis: 0.4, usure: 0, epaisseur: 0.025 }, () => {
          filet(ctx, decaler(nappe, -0.035), '#f0dda8', 0.014, true);
          perles(ctx, ovale(0, 0, R * 0.48, R * 0.48, 1, 0, 0, 50), 0.075, 0.012, '#f0dda8');
        });
        coupeDeFruits(ctx, 0, 0, 0.2, laiton, graine);
        pichet(ctx, -R * 0.66, R * 0.16, 0.075, p.nuance('#4d7fae', 6), graine, 2.6);
        for (const [i, a] of [-0.9, 0.35, 2.3].entries()) coupe(ctx, Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72, 0.05, laiton, graine + i);
      } else if (modele === 2) {
        const chemin = ovale(0, 0, 0.23, 0.23, 1, 0, 0, 44);
        etoffe(ctx, chemin, { graine, teinte: p.nuance(p.teinte ?? '#ead9b0', 4, 0.05), plis: 0.3, usure: 0, epaisseur: 0.018 }, () => perles(ctx, ovale(0, 0, 0.2, 0.2, 1, 0, 0, 44), 0.05, 0.008, '#b8433a'));
        volaille(ctx, 0, 0, 0.17, 0.5 + p.tirage(4), graine);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * 6.283 + 0.785;
          couvert(ctx, Math.cos(a) * R * 0.64, Math.sin(a) * R * 0.64, a - Math.PI / 2, '#b3b7bf', laiton, graine + i, '#b8672a');
        }
        pain(ctx, 0.02, -R * 0.55, 0.2, 0.2, graine);
        pichet(ctx, 0.03, R * 0.56, 0.065, '#b3b7bf', graine, 2.5);
      }
    }),
  ];
}

/** Silhouette du plateau : bord festonné, coins coupés ou coins en doucine. */
function silhouette(l: number, h: number, rang: number): Vec[] {
  const [a, b] = [l / 2, h / 2];
  if (rang === 3) return [[-a + 0.13, -b], [a - 0.13, -b], [a, -b + 0.13], [a, b - 0.13], [a - 0.13, b], [-a + 0.13, b], [-a, b - 0.13], [-a, -b + 0.13]].map(([x, y]) => ({ x: x!, y: y! }));
  if (rang >= 4) {
    const c = 0.13;
    const coin = (sx: number, sy: number): Vec[] => {
      const arc = Array.from({ length: 7 }, (_, i) => ({ x: sx * (a - c + Math.sin((i / 6) * 1.571) * c * 0.98), y: sy * (b - c + Math.cos((i / 6) * 1.571) * c * 0.98) }));
      return sx * sy > 0 ? arc.reverse() : arc;
    };
    return [...coin(1, -1), ...coin(1, 1), ...coin(-1, 1), ...coin(-1, -1)];
  }
  // Rang 2 : petites vagues taillées dans l'épaisseur.
  const res: Vec[] = [];
  const base = rectangleArrondi(0, 0, l - 0.03, h - 0.03, 0.07);
  base.forEach((q, i) => {
    const r = base[(i + 1) % base.length]!;
    const L = Math.hypot(r.x - q.x, r.y - q.y);
    const n = Math.max(1, Math.round(L / 0.14));
    for (let k = 0; k < n * (L > 0.2 ? 6 : 1); k++) {
      const u = k / (n * (L > 0.2 ? 6 : 1));
      const v = L > 0.2 ? Math.abs(Math.sin(u * n * Math.PI)) * 0.016 : 0.004;
      res.push({ x: q.x + (r.x - q.x) * u + ((r.y - q.y) / L) * v, y: q.y + (r.y - q.y) * u - ((r.x - q.x) / L) * v });
    }
  });
  return res;
}

export function tableRiche(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const rang = Math.max(2, f.ornement);
  // Le bord et les bois suivent la finition offerte (`orne`) ; la silhouette, la dalle et le motif central restent ceux de la fiche (`rang`).
  const orne = p.bati.ornement;
  const boise = boiseries(p, [1, 2], [0.07, 0.05]);
  const bois = modele !== 1 && p.teinte ? p.nuance(p.teinte, 1, 0.07) : boise.bois;
  const { moulure } = boise;
  const [clair, sombre, accent] = essences(p);
  const contour = silhouette(l, h, rang);
  const m = rang >= 4 ? 0.09 : 0.12;
  const fond = rang === 2 ? rectangleArrondi(0, 0, l - 2 * m, h - 2 * m, 0.03) : decaler(contour, -m);
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const orFiche = metalDe(p, env, 3);
      const or = metalBati(p, env, 3);
      ombreContact(ctx, contour, 0.04, 0.5);
      if (rang >= 4) {
        // Ceinture du bâti, puis la dalle.
        ceinture(ctx, p, contour, bois, or, 0.026);
        const [t, v] = ([['#efe9dc', '#8f8a99'], ['#2f7a60', '#d8ecc8'], ['#cf9486', '#f6e4d2']] as const)[modele]!;
        const dalle = decaler(contour, -0.062);
        marbre(ctx, dalle, p.nuance(p.teinte ?? t, 4, 0.03), v, graine, { reflet: 0.5 });
        dorure(ctx, decaler(contour, -m - 0.04), or, 0.013, true);
      } else {
        ctx.save();
        tracer(ctx, contour);
        ctx.clip();
        remplir(ctx, contour, moulure);
        for (const s of [-1, 1]) {
          latte(ctx, 0, s * (h / 2 - m / 2), l + 0.1, m, moulure, { graine: graine + s, usure: 0, ep: 0.012 });
          latte(ctx, s * (l / 2 - m / 2), 0, h + 0.1, m, moulure, { angle: Math.PI / 2, graine: graine + 3 + s, usure: 0, ep: 0.012 });
        }
        tracer(ctx, fond);
        ctx.clip();
        plateau(ctx, 0, 0, l, h, 4, bois, { graine, usure: 0 });
        ctx.restore();
        ombreInterne(ctx, fond, 0.03, 0.5);
        if (orne === 2) {
          // Rinceaux taillés dans la bordure, une palmette à chaque coin.
          const c = eclaircir(moulure, 0.38);
          for (const s of [-1, 1]) {
            for (const t of [-1, 1]) rinceau(ctx, t * 0.09, s * (h / 2 - m / 2), t * (l / 2 - 0.17), s * (h / 2 - m / 2), 0.036, 9, c, eclaircir(c, 0.25));
            rinceau(ctx, s * (l / 2 - m / 2), -h / 2 + 0.18, s * (l / 2 - m / 2), h / 2 - 0.18, 0.036, 7, c, eclaircir(c, 0.25));
            etoile(ctx, 0, s * (h / 2 - m / 2), 0.045, 8, 0.5, or, assombrir(or, 0.4));
            for (const t of [-1, 1]) etoile(ctx, s * (l / 2 - 0.075), t * (h / 2 - 0.075), 0.052, 8, 0.5, eclaircir(c, 0.15), assombrir(moulure, 0.3));
          }
        } else if (orne >= 4) {
          // Bandeaux d'or arrêtés aux coins, une étoile à chaque angle ; pierres au sommet de l'échelle.
          for (const s of [-1, 1]) {
            decorTraverse(ctx, p, 0, s * (h / 2 - m / 2), l - 0.34, m * 0.74, or);
            decorTraverse(ctx, p, s * (l / 2 - m / 2), 0, h - 0.34, m * 0.74, or, Math.PI / 2);
            for (const t of [-1, 1]) etoile(ctx, s * (l / 2 - 0.105), t * (h / 2 - 0.105), 0.05, 8, 0.5, eclaircir(or, 0.2), assombrir(or, 0.4));
          }
        } else if (orne < 2) {
          for (const s of [-1, 1]) {
            decorTraverse(ctx, p, 0, s * (h / 2 - m / 2), l - 0.3, m * 0.7, or);
            decorTraverse(ctx, p, s * (l / 2 - m / 2), 0, h - 0.3, m * 0.7, or, Math.PI / 2);
          }
        } else {
          for (const s of [-1, 1]) {
            losanges(ctx, rectangle(0, s * (h / 2 - m / 2), l - 0.36, m * 0.62), 0.075, clair, sombre);
            losanges(ctx, rectangle(s * (l / 2 - m / 2), 0, m * 0.62, h - 0.36), 0.075, clair, sombre);
          }
        }
        dorure(ctx, fond, or, 0.014, true);
      }
      incrustations(ctx, p, orFiche, or, clair, sombre, accent, bois);
      lustre(ctx, contour, graine, p.bati.lustre * (rang >= 4 ? 0.3 : 0.8));
      biseau(ctx, contour, 0.026, 1);
      patine(ctx, contour, p, 0.03);
      contourEncre(ctx, contour, { ep: 0.038, graine });
      if (rang >= 4) sertir(ctx, p, decaler(contour, -0.034), 0.38, 0.032, or);
      objets(ctx, env, p, orFiche);
    }),
  ];
}

/** Tranche visible autour d'une dalle de marbre ou d'une nappe : d'or et de perles, ou de bois orné selon la finition offerte. */
function ceinture(ctx: Ctx, p: Plan, contour: readonly Vec[], bois: string, or: string, relief: number): void {
  if (p.bati.ornement >= 4) {
    metal(ctx, contour, or, p.graine, { ep: 0.03, relief });
    perles(ctx, decaler(contour, -0.032), 0.052, 0.012, eclaircir(or, 0.2));
    return;
  }
  remplir(ctx, contour, bois);
  biseau(ctx, contour, relief, 1);
  borderFini(ctx, p, contour, 0.062, or);
}

/** Ce qui est incrusté ou taillé dans le plateau. */
function incrustations(ctx: Ctx, p: PlanFiche, orFiche: string, or: string, clair: string, sombre: string, accent: string, bois: string): void {
  const { l, h, modele, finition: f } = p;
  const rang = Math.max(2, f.ornement);
  if (rang === 2 && modele === 0) {
    const relief = eclaircir(bois, 0.4);
    remplir(ctx, ovale(0, 0, 0.42, 0.27, 1, 0, 0, 50), assombrir(bois, 0.25));
    dorure(ctx, ovale(0, 0, 0.42, 0.27, 1, 0, 0, 50), or, 0.014, true);
    etoile(ctx, 0, 0, 0.22, 12, 0.55, relief, assombrir(bois, 0.2), 0, 1.5);
    boule(ctx, 0, 0, 0.045, or, 1);
    for (const s of [-1, 1]) for (const t of [-1, 1]) rinceau(ctx, s * 0.47, 0, s * l * 0.4, t * h * 0.2, 0.05, 4, relief, eclaircir(relief, 0.2));
  } else if (rang === 3) {
    if (modele === 1) {
      // Échiquier au centre, un champ de losanges de chaque côté.
      const c = 0.082;
      const cote = c * 8;
      remplir(ctx, rectangle(0, 0, cote, cote), clair);
      ctx.fillStyle = sombre;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) & 1) ctx.rect((i - 4) * c, (j - 4) * c, c, c);
      ctx.fill();
      dorure(ctx, rectangle(0, 0, cote + 0.02, cote + 0.02), or, 0.018, true);
      for (const s of [-1, 1]) {
        losanges(ctx, rectangle(s * l * 0.305, 0, l * 0.24, cote * 0.92), 0.13, clair, sombre);
        dorure(ctx, rectangle(s * l * 0.305, 0, l * 0.24, cote * 0.92), or, 0.014, true);
      }
    } else {
      rosaceIncrustee(ctx, 0, 0, h * 0.31, clair, sombre, accent);
      for (const s of [-1, 1]) {
        rosaceIncrustee(ctx, s * l * 0.3, 0, h * 0.2, clair, sombre, accent);
        for (const t of [-1, 1]) rinceau(ctx, s * l * 0.17, t * h * 0.26, s * l * 0.4, t * h * 0.27, 0.04, 5, clair, accent);
      }
    }
  } else if (rang >= 4 && modele === 0) {
    // Médaillon de pierres dures.
    rosaceIncrustee(ctx, 0, 0, h * 0.27, orFiche, '#27549a', '#8e1f33', 1.35);
    dorure(ctx, ovale(0, 0, h * 0.27 * 1.35 + 0.035, h * 0.305, 1, 0, 0, 60), orFiche, 0.016, true);
    for (const s of [-1, 1]) {
      etoile(ctx, s * l * 0.32, 0, 0.12, 8, 0.45, orFiche, '#8e1f33');
      for (const t of [-1, 1]) rinceau(ctx, s * l * 0.2, t * h * 0.2, s * l * 0.41, t * h * 0.25, 0.042, 5, orFiche, '#2f7a60');
    }
  }
}

/** Ce qui est posé dessus. */
function objets(ctx: Ctx, env: Env, p: PlanFiche, or: string): void {
  const { l, h, modele, graine, finition: f } = p;
  const rang = Math.max(2, f.ornement);
  const argent = p.nuance(ARGENT, 8, 0.03);
  const eteint = { ...env, eteint: true };
  const chemin = (teinte: string, long: number): void => {
    const [L, H] = [l * long, h * 0.4];
    for (const s of [-1, 1]) {
      frange(ctx, { x: (s * L) / 2, y: -H / 2 }, { x: (s * L) / 2, y: H / 2 }, 0.04, or, 1 * s);
      for (const t of [-1, 1]) gland(ctx, (s * L) / 2, (t * H) / 2, 0.055, s > 0 ? 0 : Math.PI, or);
    }
    const forme = onduler(rectangle(0, 0, L, H), 0.005, graine);
    etoffe(ctx, forme, { graine, teinte, plis: 0.3, usure: 0, epaisseur: 0.025 }, () => {
      velours(ctx, rectangle(0, 0, L + 0.1, H + 0.1), teinte, graine);
      galonner(ctx, 0, 0, L - 0.03, H - 0.03, 0.05, assombrir(teinte, 0.3), or);
      for (const s of [-1, 1]) rinceau(ctx, s * 0.24, 0, s * L * 0.42, 0, 0.07, 5, or);
    });
  };
  const verres = (poses: readonly (readonly [number, number])[], teinte: string, r = 0.058): void => poses.forEach(([u, v], i) => coupe(ctx, u * l, v * h, r, teinte, graine + i));
  if (rang === 2 && modele === 0) {
    // Bourgeois : l'argenterie sort du buffet.
    for (const c of [-1, 1]) candelabre(ctx, eteint, c * l * 0.3, 0, 0.16, 3, argent, graine + c);
    plateauDe(ctx, 0, 0, 0.27, 0.17, argent, graine, () => volaille(ctx, -0.01, 0, 0.17, 0.2, graine));
    verres([[-0.17, -0.24], [0.17, 0.25], [0.18, -0.25], [-0.18, 0.24]], argent);
    porcelaine(ctx, -l * 0.41, -h * 0.17, 0.065, '#f1ecdf', '#3c6b9c', graine, argent);
    porcelaine(ctx, l * 0.41, h * 0.17, 0.065, '#f1ecdf', '#3c6b9c', graine + 1, argent);
  } else if (rang === 3 && modele === 0) {
    // Notable : porcelaine peinte et candélabres, la grande rosace reste à découvert.
    for (const c of [-1, 1]) {
      candelabre(ctx, eteint, c * l * 0.3, 0, 0.19, 5, argent, graine + c);
      for (const v of [-1, 1]) porcelaine(ctx, c * l * 0.185, v * h * 0.2, 0.08, '#f3eee2', v * c > 0 ? '#2c5aa8' : '#b0322d', graine + c + v, or);
      for (const v of [-1, 1]) plateauDe(ctx, c * l * 0.4, v * h * 0.23, 0.1, 0.085, argent, graine + v, () => friandises(ctx, c * l * 0.4, v * h * 0.23, 0.05, graine + v));
    }
    verres([[-0.07, -0.33], [0.07, 0.33], [0.07, -0.33], [-0.07, 0.33]], argent, 0.05);
  } else if (rang >= 4 && modele === 0) {
    // Noble : vermeil, fleurs et fruits de part et d'autre du médaillon.
    for (const c of [-1, 1]) {
      candelabre(ctx, eteint, c * l * 0.245, 0, 0.19, 5, or, graine + c);
      bouquet(ctx, c * l * 0.35, -h * 0.12, 0.13, ['#c9343f', '#fbf4e4', '#f1c14e'], or, graine + c);
      coupeDeFruits(ctx, c * l * 0.365, h * 0.17, 0.12, or, graine + c);
      for (const v of [-1, 1]) plateauDe(ctx, c * l * 0.13, v * h * 0.3, 0.13, 0.085, or, graine + v, () => friandises(ctx, c * l * 0.13, v * h * 0.3, 0.06, graine + v));
    }
    verres([[-0.215, -0.29], [0.215, 0.29], [0.215, -0.29], [-0.215, 0.29], [-0.02, -0.33], [0.02, 0.33]], or, 0.052);
  } else if (rang === 2 && modele === 1) {
    chemin(p.nuance(p.teinte ?? '#8e1f33', 7, 0.06), 0.8);
    coupeDeFruits(ctx, 0, 0, 0.19, argent, graine);
    for (const c of [-1, 1]) {
      candelabre(ctx, eteint, c * l * 0.24, 0, 0.15, 3, argent, graine + c);
      pichet(ctx, c * l * 0.38, -c * h * 0.27, 0.07, argent, graine + c, 1.5 - c);
    }
    verres([[-0.14, -0.31], [0.14, 0.31], [0.12, -0.31], [-0.12, 0.31]], argent);
  } else if (rang === 2 && modele === 2) {
    chemin(p.nuance('#2f5f8f', 7, 0.06), 0.52);
    candelabre(ctx, eteint, 0, 0, 0.22, 5, or, graine);
    [[-0.33, -0.22], [-0.15, 0.27], [0.33, 0.2], [0.17, -0.27]].forEach(([u, v], i) => coupe(ctx, u! * l, v! * h, 0.055, i & 1 ? argent : or, graine + i));
    miche(ctx, -l * 0.36, h * 0.24, 0.085, graine);
    for (const c of [-1, 1]) plateauDe(ctx, c * l * 0.33, -c * h * 0.02, 0.15, 0.1, argent, graine + c, () => friandises(ctx, c * l * 0.33, -c * h * 0.02, 0.075, graine + c));
    porcelaine(ctx, -l * 0.41, -h * 0.2, 0.07, '#f1ecdf', '#3c6b9c', graine, argent);
    pichet(ctx, l * 0.34, -h * 0.13, 0.075, argent, graine, 2.6);
  } else if (rang === 3 && modele === 1) {
    // Pièces d'échecs en pleine partie.
    const c = 0.082;
    ([[0, 0, 1], [1, 1, 1], [3, 0, 1], [4, 2, 1], [6, 1, 1], [7, 0, 1], [2, 3, 1], [0, 7, 0], [2, 6, 0], [3, 7, 0], [5, 6, 0], [6, 7, 0], [4, 4, 0], [1, 5, 0]] as const).forEach(([i, j, noir], k) => boule(ctx, (i - 3.5) * c, (j - 3.5) * c, k % 3 ? 0.02 : 0.026, noir ? '#7c2a2e' : '#f1e4c4', graine));
    for (const c of [-1, 1]) {
      porcelaine(ctx, c * l * 0.33, -c * h * 0.17, 0.08, '#f3eee2', '#2c5aa8', graine + c, or);
      plateauDe(ctx, c * l * 0.29, c * h * 0.15, 0.15, 0.1, argent, graine + c, () => friandises(ctx, c * l * 0.29, c * h * 0.15, 0.075, graine + c));
      coupe(ctx, c * l * 0.395, c * h * 0.03, 0.055, argent, graine + c);
      candelabre(ctx, eteint, c * l * 0.225, -c * h * 0.13, 0.13, 3, argent, graine + c);
    }
  } else if (rang === 3 && modele === 2) {
    bouquet(ctx, 0, 0, 0.22, ['#c9343f', '#efe4d0', '#8f5fae', '#f1c14e'], argent, graine);
    for (const [i, u] of [-0.3, 0.3].entries()) candelabre(ctx, eteint, u * l, 0, 0.14, 3, argent, graine + i);
    for (const c of [-1, 1]) for (const v of [-1, 1]) {
      if (c * v > 0) porcelaine(ctx, c * l * 0.4, v * h * 0.22, 0.08, '#f3eee2', '#2c5aa8', graine + c, or);
      else plateauDe(ctx, c * l * 0.4, v * h * 0.22, 0.11, 0.085, argent, graine + c, () => friandises(ctx, c * l * 0.4, v * h * 0.22, 0.055, graine + c));
    }
    [[-0.17, -0.25], [0.18, 0.24], [0.17, -0.26], [-0.18, 0.25]].forEach(([u, v], i) => coupe(ctx, u! * l, v! * h, 0.05, argent, graine + i));
  } else if (rang >= 4 && modele === 1) {
    bouquet(ctx, 0, 0, 0.25, ['#efe4d0', '#c9343f', '#f1c14e', '#e8dfee'], or, graine);
    for (const s of [-1, 1]) {
      candelabre(ctx, eteint, s * l * 0.19, 0, 0.18, 5, or, graine + s);
      coupeDeFruits(ctx, s * l * 0.33, 0, 0.16, or, graine + s);
      for (const t of [-1, 1]) {
        plateauDe(ctx, s * l * 0.27, t * h * 0.29, 0.14, 0.085, or, graine + t, () => friandises(ctx, s * l * 0.27, t * h * 0.29, 0.065, graine + t));
        coupe(ctx, s * l * 0.4, t * h * 0.24, 0.055, or, graine + s + t * 3);
        coupe(ctx, s * l * 0.13, t * h * 0.3, 0.055, or, graine + s + t * 5);
      }
    }
  } else if (rang >= 4 && modele === 2) {
    // Surtout de table : miroir cerclé d'or, chandelier, figurines.
    const plateauMiroir = ovale(0, 0, l * 0.24, h * 0.27, graine, 0.004, 0, 60);
    ombreContact(ctx, plateauMiroir, 0.05, 0.5);
    metal(ctx, plateauMiroir, '#bcd2d8', graine);
    dorure(ctx, plateauMiroir, or, 0.03, true);
    perles(ctx, ovale(0, 0, l * 0.215, h * 0.225, graine, 0, 0, 60), 0.06, 0.011, or);
    candelabre(ctx, eteint, 0, 0, 0.23, 5, or, graine);
    for (const s of [-1, 1]) {
      bouquet(ctx, s * l * 0.165, 0, 0.1, ['#efe4d0', '#e2a0ae', '#c9343f'], or, graine + s);
      coupeDeFruits(ctx, s * l * 0.35, 0, 0.13, or, graine + s);
      for (const t of [-1, 1]) {
        coupe(ctx, s * l * 0.27, t * h * 0.28, 0.055, or, graine + s + t * 3);
        plateauDe(ctx, s * l * 0.15, t * h * 0.34, 0.12, 0.06, or, graine + t, () => friandises(ctx, s * l * 0.15, t * h * 0.34, 0.05, graine + t));
      }
    }
  }
}

/** Petits gâteaux glacés, serrés sur leur plat. */
function friandises(ctx: Ctx, x: number, y: number, r: number, graine: number): void {
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566 + graine;
    boule(ctx, x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.55, r * 0.33, ['#f3b7b4', '#fbf4e4', '#d9a35a'][i % 3]!, graine + i);
  }
}

/** Table de banquet : cadre d'or serti qui dépasse de la nappe, douze couverts, le plat du roi au milieu. */
export function tableBanquet(p: Plan) {
  const { l, h, modele, graine } = p;
  const f = p.finition;
  const pierres = f.pierres ?? [PIERRES.emeraude, PIERRES.lapis, PIERRES.diamant];
  const teinte = p.nuance(p.teinte ?? ['#1f3f9e', '#7c1c5c', '#efe3c6'][modele]!, 4, 0.05);
  const clairs = modele === 2;
  const contour = silhouette(l, h, 5);
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const or = metalDe(p, env, 3);
      if (p.bati !== f) ceinture(ctx, p, contour, matieres(p).bois, metalBati(p, env, 3), 0.028);
      else {
        metal(ctx, contour, or, graine, { ep: 0.032, relief: 0.028 });
        perles(ctx, decaler(contour, -0.032), 0.055, 0.012, eclaircir(or, 0.2));
      }
      if (p.bati === f) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) gemme(ctx, (i / 8 - 0.5) * (l - 0.5), s * (h / 2 - 0.032), 0.021, pierres[i % 3]!, or);
      if (p.bati === f) for (const s of [-1, 1]) for (const v of [-0.22, 0, 0.22]) gemme(ctx, s * (l / 2 - 0.032), v * h, 0.021, pierres[v ? 1 : 0]!, or);
      const nappe = onduler(decaler(contour, -0.075), 0.004, graine);
      const [L, H] = [l - 0.15, h - 0.15];
      etoffe(ctx, nappe, { graine, teinte, plis: 0.35, usure: 0, epaisseur: 0.03 }, () => {
        damas(ctx, rectangle(0, 0, L, H), 0.2, alpha(clairs ? '#d9c08a' : eclaircir(teinte, 0.35), 0.45), alpha(or, 0.55));
        filet(ctx, decaler(nappe, -0.03), or, 0.022, true);
        // Chemin contrastant, tout le long du milieu.
        const c = clairs ? '#8e1f33' : eclaircir(teinte, 0.12);
        remplir(ctx, rectangle(0, 0, L * 0.94, H * 0.36), c);
        galonner(ctx, 0, 0, L * 0.94, H * 0.36, 0.045, assombrir(c, 0.35), or);
      });
      contourEncre(ctx, contour, { ep: 0.036, graine });

      // Couverts : cinq de chaque côté, à l'écart de deux chaises, un à chaque bout.
      const mets = ['#b8672a', '#c9893c', '#a5532c'];
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) couvert(ctx, (i - 2) * l * 0.178, s * (H / 2 - 0.13), s > 0 ? 0 : Math.PI, or, or, graine + i * 2 + s, mets[(i + (s > 0 ? 1 : 0)) % 3]);

      const eteint = { ...env, eteint: true };
      const grand = ovale(0, 0, 0.5, 0.185, graine, 0.006, 0, 60);
      ombreContact(ctx, grand, 0.05, 0.55);
      metal(ctx, grand, or, graine);
      filet(ctx, ovale(0, 0, 0.45, 0.15, graine, 0.006, 0, 56), alpha(PALETTE.encre, 0.55), 0.01, true);
      if (modele === 0) {
        verdure(ctx, 0.44, 0.15);
        cochon(ctx, 0.02, 0, 0.36, graine);
      } else if (modele === 1) {
        verdure(ctx, 0.44, 0.15);
        [-0.28, 0, 0.28].forEach((u, i) => volaille(ctx, u, 0, 0.16, i === 1 ? 1.4 : i ? 0.35 : 2.8, graine + i));
      } else pieceMontee(ctx, or, graine);
      for (const s of [-1, 1]) {
        candelabre(ctx, eteint, s * l * 0.205, 0, 0.18, 5, or, graine + s);
        coupeDeFruits(ctx, s * l * 0.3, 0, 0.13, or, graine + 3 + s);
        bouquet(ctx, s * l * 0.375, 0, 0.12, ['#efe4d0', '#c9343f', '#f1c14e'], or, graine + s);
        couvert(ctx, s * (L / 2 - 0.13), 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, or, or, graine + 40 + s, mets[1]);
      }
      patine(ctx, contour, p, 0.02);
    }),
  ];
}

/** Lit de feuilles sous le rôti. */
function verdure(ctx: Ctx, rx: number, ry: number): void {
  for (const [c, e] of [[PALETTE.encre, 0.008], ['#5d8f3c', 0]] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * 6.283;
      const [x, y] = [Math.cos(a) * rx * 0.88, Math.sin(a) * ry * 0.86];
      ctx.moveTo(x, y);
      ctx.ellipse(x, y, 0.045 + e, 0.02 + e, a + (i & 1 ? 0.5 : -0.5), 0, 7);
    }
    ctx.fill();
  }
}

/** Gâteau à trois étages, glaçage et fruits, vu du dessus. */
export function pieceMontee(ctx: Ctx, or: string, graine: number): void {
  for (const [i, r] of [0.17, 0.12, 0.07].entries()) {
    const etage = Array.from({ length: 48 }, (_, k) => {
      const q = r * (1 + 0.04 * Math.cos((k / 48) * 6.283 * 12));
      return { x: Math.cos((k / 48) * 6.283) * q, y: Math.sin((k / 48) * 6.283) * q };
    });
    ombreContact(ctx, etage, 0.035, 0.5);
    remplir(ctx, etage, ['#f3e3d8', '#eeb9b4', '#fbf3e4'][i]!);
    bomber(ctx, etage, 0.35);
    contourEncre(ctx, etage, { ep: 0.016, graine });
    perles(ctx, ovale(0, 0, r * 0.82, r * 0.82, 1, 0, 0, 40), 0.045 - i * 0.006, 0.011, i & 1 ? '#fbf3e4' : '#c9343f');
  }
  etoile(ctx, 0, 0, 0.032, 5, 0.5, or, assombrir(or, 0.4));
  for (const s of [-1, 1]) for (const [u, v] of [[0.29, 0], [0.37, -0.05], [0.37, 0.05]] as const) {
    const tarte = ovale(s * u, v, 0.045, 0.045, graine, 0.03, 0, 20);
    remplir(ctx, tarte, '#d9a35a');
    bomber(ctx, tarte, 0.4);
    contourEncre(ctx, tarte, { ep: 0.013, graine });
    remplir(ctx, ovale(s * u, v, 0.027, 0.027, graine, 0.03, 0, 16), u < 0.3 ? '#a8263a' : '#e8a53c');
  }
}
