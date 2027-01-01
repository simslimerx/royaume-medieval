import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { remplir } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { type Dessin, type Toile, etincelle, feuille, forme, ligne, pave, point, points, poser, rond, semer, souple, surFace, tige, trait } from './outils';

/** Laine, peaux, plumes et teintures, puis les biens fabriqués par les artisans. */

const boucle = (t: Toile, x: number, y: number, r: number, couleur: string): void => {
  const p = Array.from({ length: 15 }, (_, i) => {
    const k = 1 - i / 17;
    return { x: x + Math.cos(i * 0.62 - 2) * r * k, y: y + Math.sin(i * 0.62 - 2) * r * k };
  });
  trait(t, p, couleur, t.fin * 1.3);
};

const laine: Dessin = (t) => {
  // Toison : un nuage de boucles crème.
  const c = '#f1e6cd';
  const bosses = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * Math.PI * 2;
    return { x: Math.cos(a) * 0.315, y: 0.02 + Math.sin(a) * 0.25 };
  });
  for (const [i, b] of bosses.entries()) forme(t, rond(b.x, b.y, 0.125, 0.12, i), c, { graine: i });
  for (const b of bosses) remplir(t.ctx, rond(b.x, b.y, 0.112, 0.107), b.y > 0.1 ? assombrir(c, 0.14) : c);
  remplir(t.ctx, rond(0, 0, 0.33, 0.26), c);
  const e = alpha('#8d7358', 0.95);
  const lieux = t.detail
    ? [[-0.29, -0.06], [-0.17, -0.19], [0.02, -0.21], [0.2, -0.17], [0.31, -0.02], [-0.1, -0.03], [0.09, -0.04], [-0.24, 0.13], [-0.04, 0.14], [0.17, 0.12], [0.3, 0.17], [-0.12, 0.27], [0.1, 0.27]]
    : [[-0.25, -0.08], [0.02, -0.17], [0.27, -0.06], [-0.13, 0.12], [0.13, 0.12]];
  for (const [x, y] of lieux) boucle(t, x!, y!, t.detail ? 0.065 : 0.085, e);
};

const fil: Dessin = (t) => {
  // Deux pelotes serrées, l'une devant l'autre ; un brin se déroule.
  const pelote = (x: number, y: number, r: number, c: string, g: number): void => forme(t, rond(x, y, r, r * 0.97, g, 0.012), c, { rond: 0.5, graine: g }, () => {
    const brins = t.detail ? 7 : 4;
    // Trois couches de tours, chacune dans son sens ; la dernière ne couvre que le devant.
    for (const [a, n, k] of [[0.35 + g, brins, 1], [2.2 + g, brins, 0.75], [1.25 + g, Math.ceil(brins / 2), 0.5]] as const) for (let i = 0; i < n; i++) {
      const d = ((i + 0.5) / n - 0.5) * 2 * r * k;
      const [u, w] = [{ x: Math.cos(a), y: Math.sin(a) }, { x: -Math.sin(a), y: Math.cos(a) }];
      const demi = Math.sqrt(Math.max(0, r * r - d * d));
      const tour = [-1, -0.5, 0, 0.5, 1].map((s) => { const b = d + (1 - s * s) * r * 0.22; return { x: x + u.x * demi * s + w.x * b, y: y + u.y * demi * s + w.y * b }; });
      trait(t, tour, alpha(assombrir(c, 0.5), 0.72), t.fin * 1.5);
      if (t.detail) trait(t, tour.map((p) => ({ x: p.x - 0.01, y: p.y - 0.014 })), alpha(eclaircir(c, 0.6), 0.75), t.fin);
    }
  });
  pelote(0.2, -0.15, 0.215, '#d8bf93', 5);
  const brin = ligne(-0.02, 0.36, 0.16, 0.41, 0.28, 0.33, 0.4, 0.39, 0.45, 0.28);
  tige(t, brin, 0.03, '#efe0bf', t.ep * 0.65);
  pelote(-0.12, 0.1, 0.31, '#efe0bf', 2);
};

const lin: Dessin = (t) => {
  // Une botte de tiges blondes, liée en son milieu ; les graines rondes au bout.
  const c = '#cdb673';
  for (let i = 0; i < (t.detail ? 11 : 6); i++) {
    const k = (i / (t.detail ? 10 : 5)) * 2 - 1;
    const tour = [{ x: -0.4, y: 0.24 + k * 0.17 }, { x: -0.02, y: 0.02 + k * 0.08 }, { x: 0.36, y: -0.2 + k * 0.21 }];
    tige(t, tour, 0.052, i % 2 ? c : assombrir(c, 0.12), t.ep * 0.5);
    forme(t, rond(0.36, -0.2 + k * 0.21, 0.052, 0.05, i), '#9a7440', { graine: i });
  }
  tige(t, ligne(-0.1, -0.09, -0.02, 0.02, 0.05, 0.13), 0.075, '#8a5f3a', t.ep * 0.7);
};

const contourPeau = (k = 1): Vec[] =>
  souple(-0.06, -0.38, 0, -0.43, 0.06, -0.38, 0.13, -0.27, 0.33, -0.36, 0.42, -0.27, 0.26, -0.12, 0.25, 0.08, 0.4, 0.26, 0.35, 0.37, 0.16, 0.26, 0.05, 0.31, 0.02, 0.45, -0.02, 0.45, -0.05, 0.31, -0.16, 0.26, -0.35, 0.37, -0.4, 0.26, -0.25, 0.08, -0.26, -0.12, -0.42, -0.27, -0.33, -0.36, -0.13, -0.27)
    .map((p) => ({ x: p.x * k, y: p.y * k }));

const peaux: Dessin = (t) => {
  // Peau de bête à plat, pattes écartées, poil tacheté.
  const c = '#cda274';
  forme(t, contourPeau(), c, { rond: 0.35, graine: 3 }, () => {
    for (const p of [souple(-0.24, -0.16, -0.08, -0.22, -0.04, -0.06, -0.18, 0.02), souple(0.06, 0, 0.22, -0.04, 0.2, 0.16, 0.08, 0.17), souple(-0.2, 0.1, -0.08, 0.08, -0.1, 0.22, -0.2, 0.22), souple(0.08, -0.22, 0.17, -0.2, 0.15, -0.1, 0.08, -0.12)]) remplir(t.ctx, p, '#7f4e33');
    semer(t.detail ? 50 : 0, 6, -0.35, -0.35, 0.35, 0.35, (x, y) => trait(t, points(x, y, x + 0.005, y + 0.035), alpha(PALETTE.encre, 0.35)));
  });
};

const fourrures: Dessin = (t) => {
  // Une peau de renard entière : pelage roux et fourni, deux oreilles, une grosse queue à bout blanc.
  const c = '#c4602a';
  poser(t, 0, 0, 0.5, 1, () => {
    const queue = souple(-0.06, 0.1, -0.13, 0.22, -0.12, 0.38, -0.02, 0.5, 0.05, 0.47, 0.12, 0.32, 0.08, 0.12);
    forme(t, queue, assombrir(c, 0.08), { rond: 0.6, graine: 4 }, () => remplir(t.ctx, points(-0.2, 0.36, 0, 0.32, 0.2, 0.36, 0.2, 0.6, -0.2, 0.6), '#fff3df'));
    const peau = souple(-0.05, -0.47, 0.05, -0.47, 0.11, -0.36, 0.12, -0.27, 0.34, -0.31, 0.36, -0.2, 0.2, -0.12, 0.21, 0.03, 0.35, 0.12, 0.31, 0.22, 0.12, 0.18, 0, 0.21, -0.12, 0.18, -0.31, 0.22, -0.35, 0.12, -0.21, 0.03, -0.2, -0.12, -0.36, -0.2, -0.34, -0.31, -0.12, -0.27, -0.11, -0.36);
    forme(t, peau, c, { rond: 0.5, graine: 3 }, () => {
      remplir(t.ctx, souple(-0.05, -0.3, 0.05, -0.3, 0.07, 0, 0.04, 0.2, -0.04, 0.2, -0.07, 0), alpha('#7a3417', 0.55));
      semer(t.detail ? 90 : 26, 6, -0.36, -0.46, 0.36, 0.22, (x, y, _h, i) => trait(t, points(x, y, x * 1.05, y + 0.055), alpha(i % 2 ? '#ffd2a0' : '#6d2d13', 0.55), t.fin * 1.1));
      for (const s of [-1, 1]) remplir(t.ctx, rond(s * 0.35, s > 0 ? -0.26 : -0.26, 0.05, 0.07), '#4a2418');
    });
    for (const s of [-1, 1]) forme(t, points(s * 0.03, -0.4, s * 0.17, -0.47, s * 0.12, -0.33), assombrir(c, 0.35), { graine: 6 + s });
  });
};

const cuir: Dessin = (t) => {
  // Pièce tannée, lisse, roulée d'un côté, bord cousu.
  const c = '#9b4f2a';
  forme(t, points(-0.12, -0.3, 0.42, -0.22, 0.44, 0.3, -0.06, 0.38), c, { arete: 0.8, graine: 3 }, () => {
    remplir(t.ctx, souple(0.06, -0.24, 0.2, -0.22, 0.28, 0.04, 0.2, 0.3, 0.1, 0.32), alpha(eclaircir(c, 0.5), 0.45));
    t.ctx.save();
    t.ctx.setLineDash([0.045, 0.035]);
    trait(t, points(0, -0.235, 0.365, -0.175, 0.385, 0.255, 0, 0.315), '#f0cf94', t.fin * 1.5);
    t.ctx.restore();
  });
  forme(t, [...ligne(-0.4, -0.3, -0.26, -0.37, -0.12, -0.3), ...ligne(-0.06, 0.36, -0.22, 0.43, -0.36, 0.36)], assombrir(c, 0.12), { graine: 5 }, () => {
    remplir(t.ctx, points(-0.34, -0.4, -0.26, -0.4, -0.21, 0.45, -0.29, 0.45), alpha(eclaircir(c, 0.6), 0.6));
    remplir(t.ctx, points(-0.17, -0.4, -0.05, -0.4, 0, 0.45, -0.12, 0.45), alpha(PALETTE.fondOmbre, 0.35));
  });
  forme(t, rond(-0.26, -0.3, 0.14, 0.07), eclaircir('#c98a5c', 0.2), { ep: t.fin * 1.6 });
  trait(t, ligne(-0.35, -0.29, -0.26, -0.265, -0.18, -0.3, -0.25, -0.33, -0.3, -0.3), assombrir(c, 0.4), t.fin * 1.3);
};

const plumes: Dessin = (t) => {
  const plume = (a: number, fond: string, bout: string, g: number): void => poser(t, 0, 0.42, a, 1, () => {
    const p = [...ligne(0, -0.14, -0.1, -0.24, -0.125, -0.46, -0.06, -0.74, 0.03, -0.86), ...ligne(0.1, -0.7, 0.13, -0.44, 0.09, -0.24, 0.01, -0.14)];
    forme(t, p, fond, { arete: 0.6, graine: g }, () => {
      remplir(t.ctx, points(-0.2, -0.95, 0.2, -0.95, 0.2, -0.64, 0, -0.56, -0.2, -0.64), bout);
      for (let i = 0; i < 7; i++) {
        const y = -0.22 - i * 0.085;
        for (const s of [-1, 1]) if (t.detail || i % 2) trait(t, ligne(0, y, s * 0.06, y - 0.05, s * 0.13, y - 0.07), alpha(PALETTE.encreDouce, 0.55), t.fin * 0.9);
      }
      // Barbes écartées.
      trait(t, points(-0.14, -0.4, -0.05, -0.36), PALETTE.encre, t.fin * 1.5);
    });
    trait(t, ligne(0, 0.02, 0, -0.3, 0.02, -0.8), PALETTE.encre, 0.024 + t.fin);
    trait(t, ligne(0, 0.01, 0, -0.3, 0.02, -0.78), '#f4e8c8', 0.018);
  });
  plume(-0.52, '#a27b58', '#5b4034', 2);
  plume(0.52, '#c9ccd4', '#6c7890', 3);
  plume(0, '#fbf6ea', '#e6dcc8', 4);
};

const graines: Dessin = (t) => {
  // Jeune plant dans sa motte, graines à côté.
  forme(t, souple(-0.34, 0.34, -0.28, 0.16, -0.08, 0.08, 0.12, 0.09, 0.28, 0.18, 0.33, 0.34, 0.1, 0.41, -0.14, 0.41), '#7c5233', { rond: 0.4, graine: 4 }, () => {
    semer(t.detail ? 18 : 7, 4, -0.3, 0.12, 0.3, 0.4, (x, y, h) => point(t, x, y, 0.014, h < 0.5 ? '#4e3020' : '#b08256'));
  });
  tige(t, ligne(0, 0.14, 0.02, -0.02, 0, -0.18), 0.035, '#86b53e');
  feuille(t, 0, -0.14, -0.33, -0.27, 0.2, PALETTE.herbe);
  feuille(t, 0.01, -0.14, 0.31, -0.33, 0.21, PALETTE.herbeClaire);
  feuille(t, 0, -0.16, -0.02, -0.43, 0.13, '#b5dc62');
  for (const [i, [x, y]] of ([[-0.39, 0.24], [-0.36, 0.4], [0.36, 0.22], [0.42, 0.35], [0.3, 0.42], [-0.22, 0.44]] as const).entries()) forme(t, rond(x, y, 0.045, 0.028, i, 0.03, hacher(i, 3) * 3), '#eac77a', { ep: t.fin * 1.4 });
};

const teinture: Dessin = (t) => {
  // Trois pots : garance, guède, gaude.
  const pot = (x: number, y: number, c: string): void => {
    const terre = '#cdb893';
    forme(t, souple(x - 0.16, y - 0.1, x - 0.2, y + 0.06, x - 0.13, y + 0.2, x + 0.13, y + 0.2, x + 0.2, y + 0.06, x + 0.16, y - 0.1), terre, { rond: 0.5 });
    forme(t, rond(x, y - 0.1, 0.19, 0.075), eclaircir(terre, 0.3), { ep: t.ep * 0.85 });
    forme(t, rond(x, y - 0.095, 0.15, 0.052), c, { ep: t.fin });
    forme(t, souple(x - 0.12, y - 0.06, x + 0.06, y - 0.035, x + 0.05, y + 0.06, x + 0.005, y + 0.1, x - 0.03, y + 0.03, x - 0.07, y + 0.05, x - 0.12, y + 0.02), c, { ep: t.fin });
  };
  pot(0, -0.17, '#e3b21f');
  pot(-0.23, 0.2, '#b3203a');
  pot(0.23, 0.2, '#2f55a4');
};

const outils: Dessin = (t) => {
  // Scie et marteau croisés.
  poser(t, 0, 0.02, -0.72, 1, () => {
    const dents = Array.from({ length: 19 }, (_, i) => ({ x: 0.08 - (i / 18) * 0.04 + (i % 2 ? 0.045 : 0), y: 0.12 - i * 0.031 }));
    forme(t, [...points(-0.15, 0.14), ...points(-0.07, -0.44, 0.04, -0.44), ...dents.reverse()], '#b9bcc6', { graine: 2 }, () => trait(t, points(-0.1, 0.1, -0.035, -0.4), '#f2f3f5', 0.035));
    forme(t, souple(-0.13, 0.1, 0.1, 0.1, 0.14, 0.3, 0.06, 0.42, -0.1, 0.4, -0.15, 0.24), PALETTE.bois, { rond: 0.4 });
    forme(t, rond(0, 0.25, 0.045, 0.07), PALETTE.encre, { ep: t.fin });
  });
  poser(t, 0, 0.02, 0.72, 1, () => {
    tige(t, points(0, -0.24, 0, 0.44), 0.075, PALETTE.boisClair);
    forme(t, points(-0.2, -0.4, 0.1, -0.4, 0.24, -0.33, 0.24, -0.29, 0.1, -0.21, -0.2, -0.21), '#6d6c77', { arete: 1 });
  });
};

const tissu: Dessin = (t) => {
  // Coupon : rouleau d'étoffe, un pan déroulé devant.
  const c = PALETTE.tissuRouge;
  forme(t, [...points(-0.36, -0.12, 0.26, -0.12), ...ligne(0.28, 0.1, 0.33, 0.3, 0.36, 0.41, 0.2, 0.38, 0.05, 0.43, -0.1, 0.38, -0.26, 0.42), ...ligne(-0.3, 0.25, -0.36, 0.05)], c, { graine: 3 }, () => {
    for (const x of [-0.18, 0, 0.17]) trait(t, ligne(x, 0.02, x + 0.02, 0.2, x + 0.05, 0.44), alpha(assombrir(c, 0.6), 0.7), 0.03);
    for (const x of [-0.24, -0.06, 0.11]) trait(t, ligne(x, 0.06, x + 0.02, 0.2, x + 0.05, 0.42), alpha(eclaircir(c, 0.45), 0.6), 0.03);
    trait(t, ligne(-0.4, 0.33, -0.1, 0.3, 0.05, 0.34, 0.2, 0.3, 0.4, 0.33), '#eac066', 0.03);
  });
  forme(t, [...points(-0.3, -0.36, 0.3, -0.36), ...ligne(0.38, -0.28, 0.4, -0.18, 0.38, -0.08, 0.3, 0.01), ...points(-0.3, 0.01)], c, { graine: 4 }, () => {
    remplir(t.ctx, points(-0.5, -0.3, 0.5, -0.3, 0.5, -0.22, -0.5, -0.22), alpha(eclaircir(c, 0.55), 0.6));
    remplir(t.ctx, points(-0.5, -0.1, 0.5, -0.1, 0.5, 0.1, -0.5, 0.1), alpha(PALETTE.fondOmbre, 0.3));
  });
  forme(t, rond(-0.3, -0.175, 0.1, 0.185), eclaircir(c, 0.3), { graine: 2 });
  boucle(t, -0.3, -0.175, 0.09, assombrir(c, 0.45));
  point(t, -0.3, -0.175, 0.025, PALETTE.boisFonce);
};

const vetements: Dessin = (t) => {
  const c = PALETTE.tissuBleu;
  const tunique = [...points(-0.13, -0.4), ...ligne(-0.07, -0.35, 0, -0.33, 0.07, -0.35, 0.13, -0.4), ...points(0.26, -0.33, 0.45, -0.02, 0.31, 0.07, 0.21, -0.08, 0.2, 0.1, 0.3, 0.41), ...ligne(0.12, 0.44, -0.12, 0.44, -0.3, 0.41), ...points(-0.2, 0.1, -0.21, -0.08, -0.31, 0.07, -0.45, -0.02, -0.26, -0.33)];
  forme(t, tunique, c, { graine: 3, arete: 0.7 }, () => {
    for (const x of [-0.13, 0.02, 0.14]) trait(t, ligne(x * 0.8, 0.12, x, 0.25, x * 1.5, 0.42), alpha(assombrir(c, 0.6), 0.7), 0.026);
    trait(t, points(-0.32, 0.37, 0.32, 0.37), '#e3b74f', 0.035);
    trait(t, points(-0.46, -0.04, -0.29, 0.07), '#e3b74f', 0.05);
    trait(t, points(0.46, -0.04, 0.29, 0.07), '#e3b74f', 0.05);
    trait(t, ligne(-0.13, -0.38, -0.07, -0.32, 0, -0.3, 0.07, -0.32, 0.13, -0.38), '#e3b74f', 0.045);
    trait(t, points(0, -0.3, 0, -0.17), '#e3b74f', 0.03);
  });
  tige(t, ligne(-0.2, 0.08, 0, 0.11, 0.2, 0.08), 0.05, PALETTE.boisFonce);
  forme(t, rond(0.02, 0.105, 0.045), t.metal(PALETTE.or, 0.6), { ep: t.fin * 1.3 });
};

const habits_chauds: Dessin = (t) => {
  // Une pelisse de peau, la laine dedans : elle déborde au col, aux poignets, devant et en bas.
  const [c, laine] = ['#a9683a', '#f1e6cd'];
  const pelisse = points(-0.14, -0.36, 0.14, -0.36, 0.29, -0.28, 0.46, 0.05, 0.31, 0.14, 0.24, 0.02, 0.27, 0.38, -0.27, 0.38, -0.24, 0.02, -0.31, 0.14, -0.46, 0.05, -0.29, -0.28);
  forme(t, pelisse, c, { graine: 3, arete: 0.7 }, () => {
    for (const x of [-0.15, 0.16]) trait(t, ligne(x * 0.9, -0.12, x, 0.1, x * 1.1, 0.32), alpha(assombrir(c, 0.55), 0.6), 0.026);
    trait(t, points(-0.21, -0.29, -0.21, 0.02), alpha('#f0cf94', 0.8), t.fin * 1.3);
    trait(t, points(0.21, -0.29, 0.21, 0.02), alpha('#f0cf94', 0.8), t.fin * 1.3);
  });
  const bord = (l: readonly (readonly [number, number])[], r: number): void => l.forEach(([x, y], i) => forme(t, rond(x, y, r, r * 0.9, i + 2), laine, { ep: t.fin * 1.3 }));
  bord([[-0.24, 0.39], [-0.12, 0.41], [0, 0.42], [0.12, 0.41], [0.24, 0.39]], 0.07);
  bord([[-0.4, 0.11], [0.4, 0.11]], 0.075);
  bord([[0, -0.16], [0, -0.03], [0, 0.1], [0, 0.23]], 0.055);
  bord([[-0.15, -0.35], [-0.09, -0.27], [0.15, -0.35], [0.09, -0.27], [0, -0.24]], 0.075);
};

const beaux_habits: Dessin = (t) => {
  // Une robe longue de drap pourpre, crevés clairs aux manches, galon et ceinture d'or.
  const [c, or] = ['#7c2b52', t.metal(PALETTE.or, 0.6)];
  const robe = [...points(-0.12, -0.43), ...ligne(-0.06, -0.38, 0, -0.35, 0.06, -0.38, 0.12, -0.43), ...points(0.25, -0.37, 0.4, -0.13, 0.46, 0.14, 0.27, 0.16, 0.19, -0.1, 0.17, 0.02, 0.36, 0.42), ...ligne(0.18, 0.46, 0, 0.45, -0.18, 0.46, -0.36, 0.42), ...points(-0.17, 0.02, -0.19, -0.1, -0.27, 0.16, -0.46, 0.14, -0.4, -0.13, -0.25, -0.37)];
  forme(t, robe, c, { graine: 4, arete: 0.7 }, () => {
    for (const x of [-0.13, 0.13]) trait(t, ligne(x * 0.6, 0.08, x, 0.24, x * 1.7, 0.44), alpha(assombrir(c, 0.6), 0.75), 0.03);
    for (const s of [-1, 1]) {
      trait(t, points(s * 0.3, -0.2, s * 0.35, 0.04), '#ecdcc0', 0.045);
      trait(t, points(s * 0.46, 0.11, s * 0.26, 0.13), '#e3b74f', 0.055);
    }
    trait(t, points(0, -0.35, 0, 0.44), '#e3b74f', 0.05);
    if (t.detail) for (let i = 0; i < 7; i++) remplir(t.ctx, rond(0, -0.27 + i * 0.11, 0.013), '#8d2f3a');
    trait(t, ligne(-0.4, 0.4, -0.18, 0.435, 0, 0.425, 0.18, 0.435, 0.4, 0.4), '#e3b74f', 0.055);
  });
  tige(t, ligne(-0.17, 0, 0, 0.035, 0.17, 0), 0.055, '#e3b74f');
  forme(t, rond(0, 0.035, 0.05), or, { ep: t.fin * 1.3 }, () => remplir(t.ctx, rond(0, 0.035, 0.022), '#2f6d8f'));
};

const habits_paysan: Dessin = (t) => {
  // Une cotte de grosse laine verte, lacée au col, le capuchon rabattu ; une corde à la taille.
  const [c, laine] = ['#6f8143', '#c79a55'];
  const cotte = [...points(-0.13, -0.36, 0.13, -0.36, 0.28, -0.28, 0.45, 0, 0.31, 0.1, 0.21, -0.04, 0.22, 0.12, 0.3, 0.38), ...ligne(0.12, 0.42, -0.12, 0.42, -0.3, 0.38), ...points(-0.22, 0.12, -0.21, -0.04, -0.31, 0.1, -0.45, 0, -0.28, -0.28)];
  forme(t, cotte, c, { graine: 5, arete: 0.7 }, () => {
    for (const x of [-0.13, 0.02, 0.15]) trait(t, ligne(x * 0.8, 0.14, x, 0.26, x * 1.5, 0.4), alpha(assombrir(c, 0.6), 0.7), 0.028);
    trait(t, points(-0.44, -0.02, -0.3, 0.08), laine, 0.045);
    trait(t, points(0.44, -0.02, 0.3, 0.08), laine, 0.045);
    trait(t, points(-0.29, 0.355, 0.29, 0.355), laine, 0.04);
    // Une pièce au genou.
    remplir(t.ctx, points(0.08, 0.2, 0.2, 0.19, 0.21, 0.3, 0.1, 0.31), '#8a6a3a');
  });
  forme(t, souple(-0.25, -0.33, -0.16, -0.45, 0, -0.47, 0.16, -0.45, 0.25, -0.33, 0.12, -0.19, 0, -0.15, -0.12, -0.19), laine, { graine: 6, rond: 0.5 }, () => remplir(t.ctx, rond(0, -0.35, 0.115, 0.06), assombrir(laine, 0.55)));
  for (const y of [-0.12, -0.06]) { trait(t, points(-0.035, y, 0.035, y + 0.045), PALETTE.encre, t.fin * 1.5); trait(t, points(0.035, y, -0.035, y + 0.045), PALETTE.encre, t.fin * 1.5); }
  tige(t, ligne(-0.21, 0.09, 0, 0.12, 0.21, 0.09), 0.04, '#e0c48a');
  tige(t, points(0.05, 0.11, 0.09, 0.26), 0.03, '#e0c48a');
};

const habits_metier: Dessin = (t) => {
  // Une tunique de drap teint, le devantier de cuir par-dessus, bretelles et boucle.
  const [c, cuir] = ['#2f7d86', '#9a5f30'];
  const tunique = [...points(-0.13, -0.42, 0.13, -0.42, 0.28, -0.34, 0.45, -0.02, 0.31, 0.07, 0.21, -0.08, 0.22, 0.12, 0.31, 0.41), ...ligne(0.12, 0.44, -0.12, 0.44, -0.31, 0.41), ...points(-0.22, 0.12, -0.21, -0.08, -0.31, 0.07, -0.45, -0.02, -0.28, -0.34)];
  forme(t, tunique, c, { graine: 5, arete: 0.7 }, () => {
    for (const s of [-1, 1]) {
      trait(t, points(s * 0.46, -0.03, s * 0.29, 0.08), '#e8dcc0', 0.05);
      trait(t, ligne(s * 0.24, 0.12, s * 0.27, 0.26, s * 0.29, 0.42), alpha(assombrir(c, 0.6), 0.7), 0.026);
    }
    remplir(t.ctx, rond(0, -0.41, 0.115, 0.075), '#e8dcc0');
  });
  trait(t, points(-0.15, -0.38, -0.12, -0.18), assombrir(cuir, 0.35), 0.045);
  trait(t, points(0.15, -0.38, 0.12, -0.18), assombrir(cuir, 0.35), 0.045);
  forme(t, points(-0.145, -0.21, 0.145, -0.21, 0.17, 0.03, 0.22, 0.34, 0.12, 0.38, -0.12, 0.38, -0.22, 0.34, -0.17, 0.03), cuir, { graine: 7, arete: 0.8 }, () => {
    if (t.detail) trait(t, points(-0.115, -0.18, 0.115, -0.18), alpha('#f0cf94', 0.85), t.fin * 1.3);
    remplir(t.ctx, points(-0.09, 0.13, 0.09, 0.13, 0.08, 0.26, -0.08, 0.26), assombrir(cuir, 0.22));
    trait(t, points(-0.095, 0.13, 0.095, 0.13), alpha('#f0cf94', 0.85), t.fin * 1.5);
  });
  tige(t, ligne(-0.19, 0.03, 0, 0.055, 0.19, 0.03), 0.05, PALETTE.boisFonce);
  forme(t, rond(0, 0.05, 0.045), t.metal(PALETTE.fer, 0.5), { ep: t.fin * 1.3 });
};

/** Une longue robe à traîne et manches ouvertes : la noblesse. */
const ROBE_LONGUE = [...points(-0.12, -0.42, 0.12, -0.42, 0.27, -0.35, 0.42, -0.06, 0.47, 0.24, 0.28, 0.2, 0.19, -0.06, 0.19, 0.04, 0.4, 0.44), ...ligne(0.2, 0.47, 0, 0.45, -0.2, 0.47, -0.4, 0.44), ...points(-0.19, 0.04, -0.19, -0.06, -0.28, 0.2, -0.47, 0.24, -0.42, -0.06, -0.27, -0.35)];
/** Un bord de fourrure : des touffes serrées, et des queues noires pour l'hermine. */
const bordFourre = (t: Parameters<Dessin>[0], l: readonly (readonly [number, number])[], r: number, c: string, queue?: string): void => {
  l.forEach(([x, y], i) => forme(t, rond(x, y, r, r * 0.86, i + 3), c, { ep: t.fin * 1.3 }));
  if (queue) for (const [i, [x, y]] of l.entries()) if (i % 2 === 0) trait(t, points(x, y - r * 0.35, x + 0.004, y + r * 0.5), queue, 0.022);
};

const habits_noblesse: Dessin = (t) => {
  // La robe bleue, fourrée de martre brune au col, aux manches et en bas ; ceinture d'argent.
  const [c, martre, gris] = ['#2b4a94', '#6b4329', '#dfe3ea'];
  forme(t, ROBE_LONGUE, c, { graine: 4, arete: 0.7 }, () => {
    for (const x of [-0.13, 0.13]) trait(t, ligne(x * 0.6, 0.1, x, 0.26, x * 1.8, 0.44), alpha(assombrir(c, 0.6), 0.75), 0.03);
    trait(t, points(0, -0.3, 0, 0.42), gris, 0.045);
    if (t.detail) for (const [x, y] of [[-0.12, 0.25], [0.12, 0.25], [-0.2, 0.37], [0.2, 0.37], [-0.1, -0.14], [0.1, -0.14]] as const) remplir(t.ctx, points(x, y - 0.035, x + 0.025, y, x, y + 0.035, x - 0.025, y), gris);
  });
  bordFourre(t, [[-0.35, 0.43], [-0.24, 0.45], [-0.12, 0.455], [0, 0.45], [0.12, 0.455], [0.24, 0.45], [0.35, 0.43]], 0.06, martre);
  bordFourre(t, [[-0.45, 0.22], [-0.37, 0.215], [-0.3, 0.19], [0.3, 0.19], [0.37, 0.215], [0.45, 0.22]], 0.05, martre);
  bordFourre(t, [[-0.2, -0.36], [-0.13, -0.29], [-0.05, -0.25], [0.2, -0.36], [0.13, -0.29], [0.05, -0.25]], 0.065, martre);
  tige(t, ligne(-0.18, 0.01, 0, 0.045, 0.18, 0.01), 0.05, '#aeb6c4');
  forme(t, rond(0, 0.045, 0.05), t.metal('#c9ced8', 0.6), { ep: t.fin * 1.3 }, () => remplir(t.ctx, rond(0, 0.045, 0.022), '#7c2b52'));
};

const habits_cour: Dessin = (t) => {
  // Le manteau rouge doublé d'hermine, ouvert sur une robe d'or, un fermail au cou.
  const [c, hermine, noir, or] = ['#a81f2d', '#f7f3e8', '#2a2326', t.metal(PALETTE.or, 0.7)];
  forme(t, ROBE_LONGUE, c, { graine: 4, arete: 0.7 }, () => {
    remplir(t.ctx, points(-0.1, -0.3, 0.1, -0.3, 0.13, 0.05, 0.19, 0.5, -0.19, 0.5, -0.13, 0.05), '#d9a733');
    for (const x of [-0.06, 0.06]) trait(t, ligne(x, 0.08, x * 1.2, 0.25, x * 1.7, 0.44), alpha('#8a5d12', 0.7), 0.024);
    if (t.detail) for (const [x, y] of [[0, 0.16], [0, 0.3], [0, -0.1], [-0.09, 0.24], [0.09, 0.24], [-0.11, 0.38], [0.11, 0.38]] as const) remplir(t.ctx, rond(x, y, 0.016), '#fff1b8');
    for (const s of [-1, 1]) trait(t, points(s * 0.31, -0.24, s * 0.4, 0.14), alpha('#f1c24b', 0.95), 0.04);
  });
  bordFourre(t, [[-0.13, -0.06], [-0.135, 0.05], [-0.155, 0.16], [-0.18, 0.27], [-0.21, 0.38]], 0.05, hermine, noir);
  bordFourre(t, [[0.13, -0.06], [0.135, 0.05], [0.155, 0.16], [0.18, 0.27], [0.21, 0.38]], 0.05, hermine, noir);
  bordFourre(t, [[-0.45, 0.22], [-0.37, 0.215], [-0.3, 0.19], [0.3, 0.19], [0.37, 0.215], [0.45, 0.22]], 0.05, hermine, noir);
  bordFourre(t, [[-0.25, -0.34], [-0.19, -0.25], [-0.1, -0.19], [0, -0.17], [0.1, -0.19], [0.19, -0.25], [0.25, -0.34]], 0.08, hermine, noir);
  tige(t, ligne(-0.12, -0.01, 0, 0.02, 0.12, -0.01), 0.045, '#8a5d12');
  forme(t, rond(0, -0.3, 0.06), or, { ep: t.fin * 1.3 }, () => remplir(t.ctx, rond(0, -0.3, 0.028), '#2f6d8f'));
};

const manteaux: Dessin = (t) => {
  // Une grande cape de fourrure brune, ouverte devant sur sa doublure, un fermail au cou.
  const [c, doublure] = ['#6f4c33', '#b4583a'];
  forme(t, souple(-0.14, -0.38, 0.14, -0.38, 0.34, -0.2, 0.44, 0.14, 0.42, 0.4, 0.2, 0.46, 0, 0.44, -0.2, 0.46, -0.42, 0.4, -0.44, 0.14, -0.34, -0.2), c, { rond: 0.35, graine: 6, arete: 0.6 }, () => {
    remplir(t.ctx, points(-0.05, -0.3, 0.05, -0.3, 0.15, 0.5, -0.15, 0.5), doublure);
    for (const [i, [x, y]] of ([[-0.28, -0.1], [-0.2, 0.05], [-0.33, 0.12], [-0.25, 0.24], [-0.36, 0.3], [0.28, -0.1], [0.2, 0.05], [0.33, 0.12], [0.25, 0.24], [0.36, 0.3]] as const).entries()) if (t.detail || i % 2) trait(t, ligne(x, y, x + 0.015, y + 0.05, x - 0.01, y + 0.1), alpha(eclaircir(c, 0.45), 0.75), 0.026);
    for (const s of [-1, 1]) trait(t, points(s * 0.05, -0.3, s * 0.15, 0.5), alpha(assombrir(c, 0.6), 0.8), 0.028);
  });
  for (const [i, [x, y]] of ([[-0.25, -0.27], [-0.16, -0.36], [-0.13, -0.22], [0.25, -0.27], [0.16, -0.36], [0.13, -0.22], [0, -0.4]] as const).entries()) forme(t, rond(x, y, 0.095, 0.08, i + 2), eclaircir(c, 0.22), { ep: t.fin * 1.3 });
  forme(t, rond(0, -0.2, 0.05), t.metal(PALETTE.or, 0.6), { ep: t.fin * 1.3 });
};

const capuchons: Dessin = (t) => {
  // Le capuchon ocre et sa collerette dentelée, la pointe rabattue.
  const c = '#c98a26';
  forme(t, points(-0.2, 0.02, 0.2, 0.02, 0.4, 0.3, 0.28, 0.4, 0.16, 0.32, 0, 0.44, -0.16, 0.32, -0.28, 0.4, -0.4, 0.3), assombrir(c, 0.12), { graine: 3, arete: 0.6 }, () => { for (const x of [-0.16, 0, 0.16]) trait(t, points(x * 0.6, 0.06, x * 1.5, 0.32), alpha(assombrir(c, 0.6), 0.7), 0.026); });
  forme(t, souple(-0.24, 0.06, -0.27, -0.18, -0.1, -0.4, 0.14, -0.42, 0.42, -0.3, 0.27, -0.2, 0.26, 0.06, 0, 0.14), c, { rond: 0.4, graine: 4, arete: 0.7 });
  forme(t, rond(-0.03, -0.09, 0.14, 0.17), '#3b2418', { ep: t.fin * 1.5 });
};

const chapeaux: Dessin = (t) => {
  // Un feutre brun à large bord, ruban clair et plume.
  const c = '#6d4a32';
  forme(t, rond(0, 0.14, 0.44, 0.19), c, { graine: 3, arete: 0.7 });
  forme(t, souple(-0.23, 0.12, -0.24, -0.12, -0.12, -0.27, 0.12, -0.27, 0.24, -0.12, 0.23, 0.12, 0, 0.19), eclaircir(c, 0.1), { rond: 0.35, graine: 5, arete: 0.7 }, () => trait(t, ligne(-0.26, 0.07, 0, 0.14, 0.26, 0.07), '#e2d0a0', 0.07));
  forme(t, souple(0.15, 0.1, 0.2, -0.16, 0.36, -0.4, 0.38, -0.18, 0.27, 0.06), '#f4ecd8', { rond: 0.4, ep: t.fin * 1.4 }, () => trait(t, ligne(0.18, 0.08, 0.26, -0.14, 0.36, -0.36), '#a99a7c', 0.02));
};

const chaperons: Dessin = (t) => {
  // Le bourrelet prune roulé en couronne, la cornette qui pend.
  const c = '#7a2a78';
  forme(t, souple(0.12, -0.12, 0.34, -0.06, 0.4, 0.18, 0.33, 0.42, 0.24, 0.4, 0.27, 0.16, 0.16, 0.06), assombrir(c, 0.15), { rond: 0.4, graine: 5 });
  forme(t, souple(-0.26, -0.04, -0.16, -0.34, 0.08, -0.38, 0.2, -0.22, 0.22, -0.02), eclaircir(c, 0.12), { rond: 0.4, graine: 6 });
  forme(t, rond(-0.04, 0.06, 0.34, 0.17), c, { graine: 4, arete: 0.7 }, () => { for (let i = 0; i < 6; i++) trait(t, ligne(-0.34 + i * 0.12, -0.08, -0.28 + i * 0.12, 0.06, -0.32 + i * 0.12, 0.2), alpha(assombrir(c, 0.6), 0.8), 0.028); });
  forme(t, rond(-0.04, 0.03, 0.17, 0.06), '#3a1739', { ep: t.fin * 1.3 });
};

const tapis: Dessin = (t) => {
  // Tapis à médaillon, à plat en biais, franges aux deux bouts.
  const c = '#9d2f34';
  const q = points(-0.27, -0.31, 0.27, -0.31, 0.38, 0.32, -0.38, 0.32);
  for (const [v, d] of [[0, -1], [1, 1]] as const) for (let i = 0; i <= 10; i++) {
    const p = surFace(q, i / 10, v);
    trait(t, points(p.x, p.y, p.x * 1.03, p.y + d * 0.1), PALETTE.encre, 0.022 + t.fin);
    trait(t, points(p.x, p.y, p.x * 1.03, p.y + d * 0.095), '#eadbb0', 0.02);
  }
  const sur = (...n: number[]): Vec[] => points(...n).map((p) => surFace(q, p.x, p.y));
  forme(t, q, c, { graine: 3 }, () => {
    remplir(t.ctx, sur(0.08, 0.07, 0.92, 0.07, 0.92, 0.93, 0.08, 0.93), '#e2b659');
    remplir(t.ctx, sur(0.14, 0.12, 0.86, 0.12, 0.86, 0.88, 0.14, 0.88), '#2d4a78');
    for (const [x, y] of [[0.14, 0.12], [0.86, 0.12], [0.86, 0.88], [0.14, 0.88]] as const) remplir(t.ctx, sur(x, y, x + (0.5 - x) * 0.62, y, x, y + (0.5 - y) * 0.62), c);
    remplir(t.ctx, sur(0.5, 0.2, 0.78, 0.5, 0.5, 0.8, 0.22, 0.5), '#e2b659');
    remplir(t.ctx, sur(0.5, 0.27, 0.71, 0.5, 0.5, 0.73, 0.29, 0.5), c);
    remplir(t.ctx, sur(0.5, 0.4, 0.59, 0.5, 0.5, 0.6, 0.41, 0.5), '#f0e0b4');
  });
};

const meubles: Dessin = (t) => {
  // Chaise de trois quarts, assise paillée.
  const c = PALETTE.bois;
  tige(t, points(0.27, 0.02, 0.27, 0.32), 0.06, assombrir(c, 0.2));
  tige(t, points(-0.2, -0.4, -0.2, 0.3), 0.065, c);
  tige(t, points(0.24, -0.42, 0.24, 0.05), 0.065, c);
  for (const y of [-0.34, -0.18]) forme(t, points(-0.18, y, 0.22, y - 0.015, 0.22, y + 0.085, -0.18, y + 0.1), eclaircir(c, 0.2), { arete: 0.7 });
  forme(t, points(-0.32, 0.13, 0.22, 0.13, 0.22, 0.2, -0.32, 0.2), assombrir(c, 0.1), {});
  forme(t, points(0.22, 0.13, 0.32, 0.0, 0.32, 0.07, 0.22, 0.2), assombrir(c, 0.35), {});
  forme(t, points(-0.24, 0, 0.32, 0, 0.22, 0.13, -0.32, 0.13), '#dfb75f', { arete: 0.5 }, () => {
    for (const k of [0.3, 0.6]) trait(t, points(-0.24 - k * 0.08, k * 0.13, 0.32 - k * 0.1, k * 0.13), alpha(PALETTE.encreDouce, 0.7));
  });
  tige(t, points(-0.29, 0.2, -0.29, 0.43), 0.065, c);
  tige(t, points(0.19, 0.2, 0.19, 0.43), 0.065, c);
  tige(t, points(-0.26, 0.32, 0.16, 0.32), 0.035, c);
};

const poterie: Dessin = (t) => {
  // Cruche de terre cuite, bande peinte.
  const c = '#c9693f';
  tige(t, ligne(0.1, -0.31, 0.32, -0.32, 0.38, -0.14, 0.27, 0.02), 0.06, c);
  forme(t, [...ligne(-0.14, -0.36, -0.1, -0.2, -0.27, -0.04, -0.33, 0.14, -0.26, 0.31, -0.15, 0.43), ...ligne(0.15, 0.43, 0.26, 0.31, 0.33, 0.14, 0.27, -0.04, 0.1, -0.2, 0.14, -0.36)], c, { rond: 0.55, graine: 3 }, () => {
    trait(t, ligne(-0.35, 0.05, 0, 0.12, 0.35, 0.05), '#f0d5a4', 0.03);
    trait(t, ligne(-0.35, 0.21, 0, 0.28, 0.35, 0.21), '#f0d5a4', 0.03);
    trait(t, points(-0.3, 0.17, -0.22, 0.12, -0.14, 0.2, -0.06, 0.15, 0.02, 0.22, 0.1, 0.15, 0.18, 0.2, 0.26, 0.12, 0.33, 0.16), '#7d3422', 0.026);
  });
  forme(t, rond(0, -0.37, 0.165, 0.06), eclaircir(c, 0.25), {});
  forme(t, rond(0, -0.365, 0.115, 0.034), assombrir(c, 0.7), { ep: t.fin });
};

const bouteilles: Dessin = (t) => {
  // Une bouteille verte bouchée, un flacon rond et bleuté devant.
  const v = '#5c9a72';
  forme(t, points(-0.2, -0.45, -0.08, -0.45, -0.08, -0.35, -0.2, -0.35), PALETTE.boisClair, { graine: 2 });
  forme(t, souple(-0.215, -0.36, -0.065, -0.36, -0.07, -0.2, 0.03, -0.06, 0.05, 0.12, 0.04, 0.4, -0.14, 0.43, -0.32, 0.4, -0.33, 0.12, -0.31, -0.06, -0.21, -0.2), alpha(v, 0.94), { rond: 0.55, graine: 3, encre: '#173f33' }, () => {
    remplir(t.ctx, points(-0.4, 0.13, 0.2, 0.13, 0.2, 0.5, -0.4, 0.5), alpha(assombrir(v, 0.45), 0.5));
    trait(t, ligne(-0.25, 0.33, -0.265, 0.1, -0.24, -0.03), alpha('#f2fff4', 0.9), 0.036);
    trait(t, points(-0.215, -0.32, -0.07, -0.32), assombrir(v, 0.4), 0.03);
  });
  const b = '#8fd0dc';
  forme(t, points(0.17, -0.07, 0.27, -0.07, 0.27, 0.03, 0.17, 0.03), PALETTE.boisClair, { graine: 5 });
  forme(t, souple(0.155, 0.0, 0.285, 0.0, 0.285, 0.09, 0.4, 0.19, 0.4, 0.34, 0.3, 0.43, 0.14, 0.43, 0.04, 0.34, 0.04, 0.19, 0.155, 0.09), alpha(b, 0.94), { rond: 0.6, graine: 4, encre: '#1f4a5c' }, () => {
    remplir(t.ctx, points(0, 0.27, 0.45, 0.27, 0.45, 0.5, 0, 0.5), alpha('#b8506a', 0.75));
    trait(t, ligne(0.105, 0.31, 0.105, 0.23, 0.15, 0.17), alpha('#ffffff', 0.95), 0.032);
  });
};

const bougies: Dessin = (t) => {
  const bougie = (x: number, haut: number, w: number, g: number): void => {
    const c = '#f3e3b4';
    trait(t, ligne(x, haut, x + 0.01, haut - 0.05), PALETTE.encre, 0.024);
    forme(t, souple(x - 0.05, haut - 0.06, x - 0.035, haut - 0.13, x + 0.01, haut - 0.21, x + 0.05, haut - 0.12, x + 0.05, haut - 0.05, x, haut - 0.025), t.metal('#f59a35', 0.8), { ep: t.fin * 1.4, encre: '#8a3d18' }, () => remplir(t.ctx, rond(x, haut - 0.07, 0.024, 0.045), '#fff0b0'));
    forme(t, points(x - w, haut, x + w, haut, x + w, 0.36, x - w, 0.36), c, { graine: g }, () => {
      remplir(t.ctx, points(x + w * 0.25, haut - 0.1, x + w + 0.05, haut - 0.1, x + w + 0.05, 0.5, x + w * 0.25, 0.5), alpha('#a87f52', 0.4));
      trait(t, ligne(x - w * 0.5, haut + 0.02, x - w * 0.45, haut + 0.09, x - w * 0.5, haut + 0.14), '#fffbe8', 0.035);
    });
    forme(t, rond(x, haut, w, w * 0.36), '#fff6d6', { ep: t.fin * 1.4 });
  };
  forme(t, rond(0, 0.36, 0.42, 0.085), t.metal('#a9743f', 0.4), { arete: 0.7 });
  bougie(0.02, -0.2, 0.09, 2);
  bougie(-0.24, 0.0, 0.085, 3);
  bougie(0.26, 0.1, 0.085, 4);
};

const livres: Dessin = (t) => {
  const or = t.metal(PALETTE.or, 0.6);
  const livre = (x: number, y: number, l: number, h: number, c: string, g: number): void => {
    // Tranche de papier devant, plat de cuir au-dessus et au-dessous.
    pave(t, x, y, l, h, 0.18, 0.17, c, { graine: g }, (f) => {
      remplir(t.ctx, points(x + 0.05, y - h + 0.03, x + l, y - h + 0.03, x + l, y - 0.03, x + 0.05, y - 0.03), '#f1e3c0');
      remplir(t.ctx, points(x + l, y - h + 0.03, x + l + 0.18, y - h - 0.14, x + l + 0.18, y - 0.2, x + l, y - 0.03), '#c9b58c');
      trait(t, points(x + 0.06, y - h / 2, x + l, y - h / 2, x + l + 0.18, y - h / 2 - 0.17), alpha(PALETTE.encreDouce, 0.7));
      remplir(t.ctx, f.dessus, eclaircir(c, 0.12));
      trait(t, [[0.12, 0.16], [0.88, 0.16], [0.88, 0.84], [0.12, 0.84], [0.12, 0.16]].map(([u, v]) => surFace(f.dessus, u!, v!)), or, t.fin * 1.3);
      remplir(t.ctx, [[0.5, 0.28], [0.62, 0.5], [0.5, 0.72], [0.38, 0.5]].map(([u, v]) => surFace(f.dessus, u!, v!)), or);
    });
  };
  livre(-0.44, 0.4, 0.68, 0.18, '#3f6b50', 2);
  livre(-0.4, 0.2, 0.6, 0.16, '#3b5c8a', 3);
  livre(-0.43, 0.02, 0.64, 0.18, '#a23328', 4);
};

/** Une pierre taillée, vue de face : table claire, facettes, pointe sombre. */
const pierre = (t: Toile, x: number, y: number, r: number, c: string): void => forme(t, points(x - r * 0.52, y - r, x + r * 0.52, y - r, x + r, y - r * 0.2, x, y + r * 0.95, x - r, y - r * 0.2), c, { graine: 3 }, () => {
  remplir(t.ctx, points(x - r * 0.52, y - r, x + r * 0.52, y - r, x + r * 0.38, y - r * 0.2, x - r * 0.38, y - r * 0.2), eclaircir(c, 0.5));
  remplir(t.ctx, points(x - r, y - r * 0.2, x - r * 0.52, y - r, x - r * 0.38, y - r * 0.2), eclaircir(c, 0.75));
  remplir(t.ctx, points(x + r * 0.38, y - r * 0.2, x + r, y - r * 0.2, x, y + r * 0.95), assombrir(c, 0.35));
  trait(t, points(x - r, y - r * 0.2, x + r, y - r * 0.2), alpha(PALETTE.encre, 0.6));
});
const bague = (t: Toile, y: number, r: number, ep: number, metal: string): void => {
  const tour = [...rond(0, y, r, r * 1.04), { x: r, y }];
  t.ctx.lineCap = 'round';
  trait(t, tour, PALETTE.encre, ep + t.ep);
  trait(t, tour, metal, ep);
  trait(t, ligne(-r * 0.93, y + r * 0.32, -r * 1.02, y - r * 0.24, -r * 0.7, y - r * 0.74), eclaircir(metal, 0.75), ep * 0.37);
};

/** Un anneau tout simple, vu de face : gravé ou lisse, sans pierre. */
const anneauSimple = (c: string, r: number, ep: number): Dessin => (t) => {
  bague(t, 0.04, r, ep, t.metal(c));
  // L'ombre du dedans, et un point de lumière.
  trait(t, ligne(-r * 0.6, 0.04 - r * 0.62, 0, 0.04 - r * 0.86, r * 0.6, 0.04 - r * 0.62), assombrir(c, 0.3), ep * 0.25);
  remplir(t.ctx, rond(r * 0.72, 0.04 + r * 0.7, ep * 0.2), eclaircir(c, 0.6));
  etincelle(t, r * 0.8, -r * 0.95, 0.12);
};
/** Un bracelet ouvert, vu d'un peu haut : le fond d'abord, puis le devant, large et martelé. */
const bracelet = (c: string, decor: (t: Toile, au: (a: number) => Vec) => void): Dessin => (t) => {
  const o = t.metal(c);
  const au = (a: number): Vec => ({ x: Math.cos(a) * 0.37, y: 0.03 + Math.sin(a) * 0.25 });
  const arc = (a0: number, a1: number): Vec[] => Array.from({ length: 15 }, (_, i) => au(a0 + ((a1 - a0) * i) / 14));
  t.ctx.lineCap = 'round';
  for (const [a0, a1, ep, k] of [[Math.PI * 1.04, Math.PI * 1.96, 0.1, 0.3], [0, Math.PI, 0.17, 0]] as const) {
    trait(t, arc(a0, a1), PALETTE.encre, ep + t.ep);
    trait(t, arc(a0, a1), assombrir(o, k), ep);
  }
  trait(t, arc(0.35, 2.75).map((p) => ({ x: p.x, y: p.y - 0.045 })), eclaircir(o, 0.7), 0.026);
  decor(t, au);
  etincelle(t, -0.3, -0.16, 0.11);
};
const incisions = (c: string): ((t: Toile, au: (a: number) => Vec) => void) => (t, au) => { for (let i = 1; i < (t.detail ? 10 : 6); i++) { const p = au((i / (t.detail ? 10 : 6)) * Math.PI); trait(t, points(p.x - 0.025, p.y - 0.05, p.x + 0.025, p.y + 0.055), assombrir(c, 0.5), t.fin * 1.5); } };
/** Un collier posé : des maillons en collerette, et ce qui pend au milieu. */
const collier = (c: string, pendant: (t: Toile, o: string) => void): Dessin => (t) => {
  const o = t.metal(c);
  const n = t.detail ? 15 : 11;
  for (let i = 0; i < n; i++) { const a = -0.62 + (i / (n - 1)) * (Math.PI + 1.24); forme(t, rond(Math.cos(a) * 0.35, -0.1 + Math.sin(a) * 0.31, 0.045), o, { rond: 0.4, ep: t.fin * 1.3 }); }
  pendant(t, o);
  etincelle(t, 0.3, -0.33, 0.11);
};
const bijoux_anneau_cuivre = anneauSimple('#c9713a', 0.31, 0.11);
const bijoux_anneau_or = anneauSimple(PALETTE.or, 0.31, 0.17);
const bijoux_bracelet_cuivre = bracelet('#c9713a', incisions('#c9713a'));
const bijoux_bracelet_argent = bracelet('#c9d2da', incisions('#c9d2da'));
const bijoux_bracelet_or = bracelet(PALETTE.or, (t, au) => { for (const a of [0.5, 1.04, 1.57, 2.1, 2.64]) { const p = au(a); forme(t, rond(p.x, p.y, 0.045), '#f7efdf', { rond: 0.4, ep: t.fin * 1.3 }); } });
const bijoux_bracelet_emeraude = bracelet(PALETTE.or, (t, au) => { for (const [a, r] of [[0.75, 0.055], [2.39, 0.055], [1.57, 0.1]] as const) { const p = au(a); forme(t, rond(p.x, p.y, r + 0.03), t.metal(PALETTE.or), { arete: 0.8 }); forme(t, rond(p.x, p.y, r), '#1f9a55', { rond: 0.5 }); remplir(t.ctx, rond(p.x - r * 0.3, p.y - r * 0.35, r * 0.3, r * 0.2), alpha('#e4ffee', 0.85)); } });
const bijoux_collier_argent = collier('#c9d2da', (t, o) => { forme(t, points(0, 0.14, 0.13, 0.27, 0, 0.44, -0.13, 0.27), o, { arete: 0.8 }); trait(t, points(0, 0.19, 0, 0.39), assombrir(o, 0.4), t.fin * 1.5); });
const bijoux_collier_lapis = collier(PALETTE.or, (t, o) => {
  for (const [x, y, r] of [[-0.21, 0.2, 0.065], [0.21, 0.2, 0.065], [0, 0.29, 0.12]] as const) {
    forme(t, rond(x, y, r + 0.035), o, { arete: 0.8 });
    forme(t, rond(x, y, r), '#2450b0', { rond: 0.5 });
    remplir(t.ctx, rond(x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.18), alpha('#dfeaff', 0.85));
    remplir(t.ctx, rond(x + r * 0.3, y + r * 0.25, r * 0.12), '#f2cf63');
  }
});

const bijoux_argent: Dessin = (t) => {
  // Un gros anneau tout simple, gravé d'une torsade.
  const c = '#c9d2da';
  bague(t, 0.02, 0.3, 0.15, c);
  for (let i = 0; i < (t.detail ? 16 : 9); i++) {
    const a = (i / (t.detail ? 16 : 9)) * Math.PI * 2;
    trait(t, points(Math.cos(a) * 0.25, 0.02 + Math.sin(a) * 0.26, Math.cos(a + 0.2) * 0.35, 0.02 + Math.sin(a + 0.2) * 0.364), assombrir(c, 0.5), t.fin * 1.5);
  }
  etincelle(t, 0.25, -0.3, 0.13);
};

const bijoux: Dessin = (t) => {
  // Bague au lapis-lazuli sur un rang de perles.
  const o = t.metal(PALETTE.or);
  for (let i = 0; i < 13; i++) {
    const a = 0.15 + (i / 12) * 2.84;
    const [x, y] = [Math.cos(a) * 0.38, 0.06 + Math.sin(a) * 0.32];
    forme(t, rond(x, y, 0.05), '#f7efdf', { rond: 0.4, ep: t.fin * 1.3 });
  }
  bague(t, 0.1, 0.215, 0.075, o);
  forme(t, rond(0, -0.22, 0.225, 0.19), o, { arete: 0.8 });
  // Le bleu profond, et ses paillettes d'or.
  forme(t, rond(0, -0.22, 0.165, 0.135), '#2450b0', { rond: 0.5, graine: 3 }, () => {
    for (const [x, y] of [[-0.07, -0.18], [0.05, -0.16], [0.09, -0.25], [-0.02, -0.28]] as const) remplir(t.ctx, rond(x, y, 0.014), '#f2cf63');
  });
  remplir(t.ctx, rond(-0.06, -0.275, 0.045, 0.022), alpha('#dfeaff', 0.85));
  etincelle(t, 0.27, -0.33, 0.12);
};

const bijoux_emeraude: Dessin = (t) => {
  // Un pendentif : la chaîne d'or, la pierre verte dans sa monture.
  const o = t.metal(PALETTE.or);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const k = i / 8;
    forme(t, rond(s * (0.05 + 0.34 * Math.sin(k * 2.3)), -0.05 - 0.38 * k, 0.04), o, { rond: 0.4, ep: t.fin * 1.3 });
  }
  const octogone = (r: number): Vec[] => points(-r * 0.6, 0.14 - r, r * 0.6, 0.14 - r, r, 0.14 - r * 0.6, r, 0.14 + r * 0.6, r * 0.6, 0.14 + r, -r * 0.6, 0.14 + r, -r, 0.14 + r * 0.6, -r, 0.14 - r * 0.6);
  forme(t, octogone(0.27), o, { arete: 0.8 });
  const c = '#1f9a55';
  forme(t, octogone(0.19), c, { graine: 3 }, () => {
    remplir(t.ctx, octogone(0.105), eclaircir(c, 0.4));
    remplir(t.ctx, points(-0.19, 0.03, -0.11, -0.05, -0.06, 0.04, -0.1, 0.09), eclaircir(c, 0.75));
    remplir(t.ctx, points(0.1, 0.19, 0.19, 0.25, 0.11, 0.33, 0.06, 0.24), assombrir(c, 0.4));
  });
  forme(t, rond(0, 0.44, 0.045), '#f7efdf', { rond: 0.4, ep: t.fin * 1.3 });
  etincelle(t, 0.24, -0.06, 0.12);
};

const bijoux_diamant: Dessin = (t) => {
  // Un diadème : trois pointes d'or, trois diamants, et des perles au bord.
  const o = t.metal(PALETTE.or);
  const cercle = [...ligne(-0.45, 0.1, -0.24, 0.28, 0, 0.33, 0.24, 0.28, 0.45, 0.1)];
  forme(t, [{ x: -0.45, y: 0.1 }, { x: -0.36, y: -0.2 }, { x: -0.2, y: 0.02 }, { x: 0, y: -0.42 }, { x: 0.2, y: 0.02 }, { x: 0.36, y: -0.2 }, { x: 0.45, y: 0.1 }, ...cercle.reverse()], o, { arete: 0.8, graine: 2 });
  for (let i = 0; i < 9; i++) { const k = i / 4 - 1; forme(t, rond(k * 0.38, 0.29 - k * k * 0.16, 0.036), '#f7efdf', { rond: 0.4, ep: t.fin * 1.2 }); }
  for (const s of [-1, 1]) pierre(t, s * 0.31, 0.0, 0.085, '#bfe6f5');
  pierre(t, 0, -0.06, 0.18, '#bfe6f5');
  etincelle(t, 0.13, -0.27, 0.15);
  etincelle(t, -0.37, -0.25, 0.08);
};

const bijoux_diademe_lapis: Dessin = (t) => {
  // Un bandeau d'argent ajouré, une seule pierre bleue au front.
  const o = '#c9d2da';
  forme(t, [...ligne(-0.45, 0.0, -0.24, -0.1, 0, -0.2, 0.24, -0.1, 0.45, 0.0), ...ligne(0.42, 0.16, 0.24, 0.24, 0, 0.28, -0.24, 0.24, -0.42, 0.16)], o, { arete: 0.8, graine: 2 });
  for (const s of [-1, 1]) for (const [x, y] of [[0.2, 0.08], [0.33, 0.07]] as const) forme(t, rond(s * x, y, 0.045), assombrir(o, 0.45), { ep: t.fin });
  pierre(t, 0, 0.02, 0.15, '#2450b0');
  etincelle(t, 0.3, -0.16, 0.12);
};

const bijoux_couronne: Dessin = (t) => {
  // Une couronne fermée d'un cercle d'or, cinq fleurons, deux émeraudes et un rubis de velours.
  const o = t.metal(PALETTE.or);
  remplir(t.ctx, souple(-0.34, 0.1, -0.24, -0.2, 0, -0.27, 0.24, -0.2, 0.34, 0.1), '#8e2032');
  forme(t, points(-0.4, 0.3, -0.46, -0.16, -0.27, 0.04, -0.21, -0.3, -0.08, 0.02, 0, -0.42, 0.08, 0.02, 0.21, -0.3, 0.27, 0.04, 0.46, -0.16, 0.4, 0.3), o, { arete: 0.8, graine: 4 });
  for (const [x, y] of [[-0.46, -0.18], [-0.21, -0.32], [0, -0.44], [0.21, -0.32], [0.46, -0.18]] as const) forme(t, rond(x, y, 0.048), '#f7efdf', { rond: 0.4, ep: t.fin * 1.3 });
  forme(t, points(-0.42, 0.14, 0.42, 0.14, 0.4, 0.34, -0.4, 0.34), eclaircir(PALETTE.or, 0.12), { arete: 0.7, graine: 5 });
  for (const s of [-1, 1]) pierre(t, s * 0.2, 0.24, 0.085, '#1f9a55');
  etincelle(t, 0.1, -0.3, 0.13);
};

/** Les montures, sans leur pierre : la place qui l'attend est vide et sombre. */
const chaton = (t: Toile, x: number, y: number, r: number, metal: string, c: string): void => { forme(t, rond(x, y, r), metal, { arete: 0.8 }); forme(t, rond(x, y, r * 0.56), assombrir(c, 0.6), { rond: 0.3, ep: t.fin * 1.3 }); };
/** Un cercle ouvert, vu d'un peu haut comme un bracelet, mais mince et lisse. */
const cercle = (c: string): Dessin => (t) => {
  const o = t.metal(c);
  const arc = (a0: number, a1: number): Vec[] => Array.from({ length: 15 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 14; return { x: Math.cos(a) * 0.39, y: -0.02 + Math.sin(a) * 0.27 }; });
  t.ctx.lineCap = 'round';
  for (const [a0, a1, ep, k] of [[Math.PI * 1.02, Math.PI * 1.98, 0.075, 0.3], [0, Math.PI, 0.105, 0]] as const) {
    trait(t, arc(a0, a1), PALETTE.encre, ep + t.ep);
    trait(t, arc(a0, a1), assombrir(o, k), ep);
  }
  trait(t, arc(0.5, 2.64).map((p) => ({ x: p.x, y: p.y - 0.025 })), eclaircir(o, 0.7), 0.024);
  chaton(t, 0, 0.27, 0.135, o, c);
  etincelle(t, 0.33, -0.24, 0.11);
};
const monture_cercle_argent = cercle('#c9d2da');
const monture_cercle_or = cercle(PALETTE.or);
const monture_anneau: Dessin = (t) => {
  const o = t.metal(PALETTE.or);
  bague(t, 0.12, 0.27, 0.11, o);
  for (const s of [-1, 1]) forme(t, points(s * 0.1, -0.32, s * 0.19, -0.43, s * 0.19, -0.26), o, { ep: t.fin * 1.3 });
  chaton(t, 0, -0.24, 0.17, o, PALETTE.or);
};
const monture_chaine: Dessin = (t) => {
  const o = t.metal(PALETTE.or);
  const n = t.detail ? 17 : 12;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; forme(t, rond(Math.cos(a) * 0.35, 0.02 + Math.sin(a) * 0.32, 0.055, 0.045, 1, 0.01, a), o, { rond: 0.4, ep: t.fin * 1.3 }); }
  etincelle(t, 0.28, -0.3, 0.11);
};

const suif: Dessin = (t) => {
  // Pain de graisse ivoire rosé, coupé en tranches, semé de cretons.
  const c = '#f2dfc2';
  const cretons = (q: Vec[], n: number, g: number): void => semer(t.detail ? n : 3, g, 0.12, 0.15, 0.88, 0.85, (u, v) => {
    const p = surFace(q, u, v);
    remplir(t.ctx, rond(p.x, p.y, 0.026, 0.017, 2, 0.05, u * 3), alpha('#b9835f', 0.6));
  });
  pave(t, -0.45, 0.2, 0.44, 0.33, 0.26, 0.21, c, { graine: 3 }, (f) => {
    cretons(f.face, 8, 8);
    trait(t, [surFace(f.dessus, 0.12, 0.3), surFace(f.dessus, 0.7, 0.3)], '#fffaf0', 0.05);
  });
  for (const [x, y] of [[0.02, 0.31], [-0.1, 0.4]] as const) pave(t, x, y, 0.3, 0.07, 0.17, 0.13, c, { graine: 6, ep: t.ep * 0.9 }, (f) => cretons(f.dessus, 6, 5));
};

const cire: Dessin = (t) => {
  // Galette dorée marquée d'alvéoles.
  const c = '#e9ab2e';
  const hex = (x: number, y: number, r: number, k = 0.72): Vec[] => Array.from({ length: 6 }, (_, i) => ({ x: x + Math.cos((i * Math.PI) / 3) * r, y: y + Math.sin((i * Math.PI) / 3) * r * k }));
  const haut = hex(0, -0.07, 0.45);
  const [a, b, d, e] = [haut[0]!, haut[1]!, haut[2]!, haut[3]!];
  const bas = (p: Vec): Vec => ({ x: p.x, y: p.y + 0.2 });
  forme(t, [a, b, d, e, bas(e), bas(d), bas(b), bas(a)], assombrir(c, 0.2), { graine: 2 }, () => {
    remplir(t.ctx, [a, b, bas(b), bas(a)], assombrir(c, 0.4));
    remplir(t.ctx, [d, e, bas(e), bas(d)], assombrir(c, 0.05));
    for (const p of [b, d]) trait(t, [p, bas(p)], alpha(PALETTE.encre, 0.7));
  });
  forme(t, haut, eclaircir(c, 0.3), { graine: 3 }, () => {
    for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] as const) {
      const h = hex(i * 0.225, -0.07 + (j + i / 2) * 0.187, 0.125);
      remplir(t.ctx, h, assombrir(c, 0.12));
      trait(t, [...h, h[0]!], '#8f5a17', t.fin * 1.4);
      trait(t, [h[3]!, h[4]!, h[5]!].map((p) => ({ x: p.x * 0.97, y: p.y + 0.016 })), alpha('#7d4a12', 0.5), t.fin);
    }
  });
};

export const BIENS = {
  laine, fil, lin, peaux, fourrures, graines_plants: graines, teinture, plumes,
  outils, tissu, vetements, habits_paysan, habits_chauds, habits_metier, beaux_habits, habits_noblesse, habits_cour, manteaux, capuchons, chapeaux, chaperons, cuir, tapis, meubles, poterie, bouteilles, bougies, livres, bijoux_anneau_cuivre, bijoux_bracelet_cuivre, bijoux_argent, bijoux_bracelet_argent, bijoux_anneau_or, bijoux_collier_argent, bijoux, bijoux_bracelet_or, bijoux_emeraude, bijoux_collier_lapis, bijoux_bracelet_emeraude, bijoux_diamant, bijoux_diademe_lapis, bijoux_couronne, monture_cercle_argent, monture_anneau, monture_chaine, monture_cercle_or, suif, cire,
};
