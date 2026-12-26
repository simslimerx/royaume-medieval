import type { Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { type Dessin, type Toile, etincelle, forme, ligne, point, points, poser, rond, semer, souple, trait } from './outils';

/**
 * Ce que la mine donne avant le four et la taille : des cailloux bruts, le minerai pris dans sa gangue. La forme du minerai compte
 * autant que sa teinte : rognons rouillés (fer), veines et vert-de-gris (cuivre), prismes pâles (étain), cubes (plomb), fils blancs
 * (argent), quartz et paillettes (or), gemmes encore dans la roche. Et le charbon de bois, mat, en bûchettes.
 */

/** Gangue, minerai, éclat : les mêmes teintes pour l'image et pour le tas à terre. */
export const TEINTES_BRUTES = {
  minerai_fer: ['#6e5a54', '#99482f', '#c98a5c'],
  minerai_cuivre: ['#8d8276', '#cf7038', '#4fa383'],
  minerai_etain: ['#8a7058', '#b3bec9', '#f0f5f8'],
  minerai_plomb: ['#8b8780', '#51607e', '#9fb0cc'],
  minerai_argent: ['#4c4a5a', '#d5dde8', '#ffffff'],
  minerai_or: ['#d9cdb8', '#e2a62c', '#fff0a0'],
  lapis_brut: ['#b9b3aa', '#2549a8', '#7f9fe8'],
  emeraude_brute: ['#5c5a58', '#1f9a5b', '#8fecb8'],
  diamant_brut: ['#4a5a63', '#c4e6f4', '#ffffff'],
  charbon_bois: ['#2d2828', '#4a423f', '#857a74'],
} as const;
export type IdBrut = keyof typeof TEINTES_BRUTES;

/** Caillou à facettes ; `decor` peint dedans, par-dessus les facettes. */
function caillou(t: Toile, contour: Vec[], coeur: Vec, couleur: string, g: number, decor?: () => void): void {
  forme(t, contour, couleur, { graine: g }, () => {
    contour.forEach((a, i) => {
      const b = contour[(i + 1) % contour.length]!;
      const [mx, my] = [(a.x + b.x) / 2 - coeur.x, (a.y + b.y) / 2 - coeur.y];
      const l = -(mx * 0.6 + my * 0.8) / (Math.hypot(mx, my) || 1);
      remplir(t.ctx, [a, b, coeur], l > 0 ? eclaircir(couleur, l * 0.42) : assombrir(couleur, -l * 0.42));
    });
    decor?.();
  });
}
/** Tache de minerai cernée, avec son point de lumière. */
function tache(t: Toile, x: number, y: number, r: number, k: number, couleur: string, eclat: string, g: number): void {
  const f = rond(x, y, r, r * k, g, 0.1, g);
  remplir(t.ctx, f, couleur);
  remplir(t.ctx, rond(x + r * 0.2, y + r * k * 0.3, r * 0.72, r * k * 0.55, g, 0.1, g), alpha(assombrir(couleur, 0.4), 0.55));
  remplir(t.ctx, rond(x - r * 0.3, y - r * k * 0.36, r * 0.36, r * k * 0.28, g, 0.1, -0.5), eclat);
  contourEncre(t.ctx, f, { ep: t.fin * 1.3, graine: g });
}
/** Veine : un sillon sombre, le métal, un filet clair. */
function veine(t: Toile, pts: Vec[], couleur: string, eclat: string, ep: number): void {
  trait(t, pts, assombrir(couleur, 0.62), ep + t.fin * 1.8);
  trait(t, pts, couleur, ep);
  trait(t, pts.map((p) => ({ x: p.x - ep * 0.16, y: p.y - ep * 0.2 })), eclat, ep * 0.32);
}
/** Prisme : deux pans, une pointe taillée. Base en (x, y), vers -y local. */
function prisme(t: Toile, x: number, y: number, angle: number, l: number, w: number, couleur: string, eclat: string): void {
  poser(t, x, y, angle, 1, () => {
    const h = w * 0.62;
    const f = points(-w / 2, 0, -w / 2, -l + h, -w * 0.12, -l, w / 2, -l + h * 0.8, w / 2, 0);
    forme(t, f, couleur, { ep: t.fin * 1.8 }, () => {
      remplir(t.ctx, points(-w / 2, 0.1, -w / 2, -l + h, -w * 0.12, -l + h * 1.2, -w * 0.12, 0.1), eclaircir(couleur, 0.4));
      remplir(t.ctx, points(w * 0.2, 0.1, w * 0.2, -l, w, -l, w, 0.1), assombrir(couleur, 0.34));
      remplir(t.ctx, points(-w / 2, -l + h, -w * 0.12, -l, w / 2, -l + h * 0.8, -w * 0.12, -l + h * 1.2), eclat);
    });
  });
}
/** Cube de galène, vu par un coin. */
function cube(t: Toile, x: number, y: number, r: number, couleur: string, eclat: string): void {
  const [a, b] = [r * 0.88, r * 0.46];
  forme(t, points(x, y - r, x + a, y - b, x + a, y + b, x, y + r, x - a, y + b, x - a, y - b), couleur, { ep: t.fin * 1.8 }, () => {
    remplir(t.ctx, points(x, y - r, x + a, y - b, x, y, x - a, y - b), eclat);
    remplir(t.ctx, points(x, y, x + a, y - b, x + a, y + b, x, y + r), assombrir(couleur, 0.38));
  });
}

const [GROS, CG] = [points(-0.45, 0.1, -0.36, -0.2, -0.1, -0.38, 0.18, -0.33, 0.33, -0.08, 0.27, 0.24, -0.06, 0.37, -0.35, 0.3), { x: -0.04, y: -0.08 }];
const [PETIT, CP] = [points(0.1, 0.27, 0.17, 0.08, 0.35, 0.05, 0.46, 0.2, 0.41, 0.38, 0.2, 0.43), { x: 0.28, y: 0.2 }];
const [DROIT, CD] = [points(0.02, -0.06, 0.08, -0.3, 0.27, -0.36, 0.43, -0.2, 0.42, 0.02, 0.22, 0.12), { x: 0.23, y: -0.14 }];
const [GAUCHE, CL] = [points(-0.46, 0.2, -0.4, -0.08, -0.2, -0.24, 0.02, -0.12, 0.08, 0.16, -0.06, 0.38, -0.32, 0.4), { x: -0.18, y: 0.04 }];

/** Trois blocs gris-brun mangés de rouille, en plaques aux bords déchirés. */
const fer: Dessin = (t) => {
  const [g, m, e] = TEINTES_BRUTES.minerai_fer;
  const plaque = (...n: number[]): void => {
    const f = points(...n);
    remplir(t.ctx, f, m);
    const c = { x: f.reduce((s, p) => s + p.x, 0) / f.length, y: f.reduce((s, p) => s + p.y, 0) / f.length };
    remplir(t.ctx, [f[0]!, f[1]!, f[2]!, c], e);
    remplir(t.ctx, f.slice(-3).concat(c), assombrir(m, 0.28));
    contourEncre(t.ctx, f, { ep: t.fin * 1.2, graine: 2, couleur: '#4a1f18' });
  };
  caillou(t, DROIT, CD, varierDe(g, 0.3, 0.5, 0.12), 2, () => plaque(0.12, -0.26, 0.26, -0.33, 0.36, -0.2, 0.3, -0.08, 0.2, -0.1));
  caillou(t, GAUCHE, CL, g, 3, () => {
    plaque(-0.5, 0.02, -0.34, -0.12, -0.16, -0.08, -0.12, 0.08, -0.26, 0.12, -0.34, 0.24, -0.5, 0.22);
    plaque(-0.12, 0.2, 0.02, 0.1, 0.12, 0.2, -0.04, 0.42, -0.16, 0.34);
  });
  caillou(t, PETIT, CP, varierDe(g, 0.7, 0.6, 0.12), 4, () => plaque(0.16, 0.2, 0.3, 0.1, 0.4, 0.2, 0.34, 0.34, 0.22, 0.32));
};
/** Une veine orange, bordée de vert-de-gris. */
const cuivre: Dessin = (t) => {
  const [g, m, v] = TEINTES_BRUTES.minerai_cuivre;
  const c = t.metal(m, 0.5);
  caillou(t, GROS, CG, g, 5, () => {
    remplir(t.ctx, souple(-0.4, 0.14, -0.2, 0.06, -0.02, 0.16, 0.02, 0.4, -0.3, 0.42), v);
    remplir(t.ctx, souple(0.06, -0.36, 0.24, -0.3, 0.34, -0.1, 0.18, -0.14), v);
    for (const [x, y] of [[-0.24, 0.17], [-0.09, 0.24], [0.2, -0.24]] as const) remplir(t.ctx, rond(x, y, 0.055, 0.035, 2, 0.1), eclaircir(v, 0.42));
    veine(t, ligne(-0.42, 0.02, -0.22, -0.06, -0.06, 0.02, 0.1, -0.08, 0.32, 0.02), c, eclaircir(m, 0.6), 0.1);
    veine(t, ligne(-0.1, -0.02, -0.14, -0.18, -0.04, -0.36), c, eclaircir(m, 0.6), 0.06);
  });
  caillou(t, PETIT, CP, varierDe(g, 0.7, 0.4, 0.1), 6, () => {
    veine(t, ligne(0.08, 0.28, 0.24, 0.2, 0.46, 0.26), c, eclaircir(m, 0.6), 0.08);
    remplir(t.ctx, rond(0.34, 0.36, 0.08, 0.05, 3, 0.1), v);
  });
};
/** Un bouquet de prismes pâles et bleutés qui jaillit d'une roche brune. */
const etain: Dessin = (t) => {
  const [g, m, e] = TEINTES_BRUTES.minerai_etain;
  caillou(t, points(-0.45, 0.26, -0.38, 0, -0.16, -0.12, 0.14, -0.1, 0.4, 0.02, 0.46, 0.24, 0.26, 0.4, -0.18, 0.42), { x: 0.02, y: 0.1 }, g, 6);
  for (const [x, y, a, l, w] of [[-0.02, 0.1, -0.95, 0.38, 0.14], [0.08, 0.1, 0.95, 0.36, 0.14], [-0.02, 0.12, -0.4, 0.5, 0.16], [0.08, 0.14, 0.38, 0.52, 0.17], [0.02, 0.2, 0.02, 0.4, 0.17], [0.13, 0.22, 1.3, 0.22, 0.12]] as const) prisme(t, x, y, a, l, w, m, e);
  forme(t, souple(-0.18, 0.2, -0.04, 0.12, 0.12, 0.13, 0.26, 0.24, 0.1, 0.32, -0.08, 0.31), assombrir(g, 0.12), { ep: t.fin * 1.6, graine: 3 });
};
/** Cubes sombres et bleus : la galène. */
const plomb: Dessin = (t) => {
  const [g, m, e] = TEINTES_BRUTES.minerai_plomb;
  caillou(t, points(-0.45, 0.24, -0.4, 0.02, -0.18, -0.1, 0.16, -0.08, 0.4, 0.04, 0.46, 0.26, 0.24, 0.41, -0.2, 0.42), { x: 0, y: 0.12 }, g, 4);
  cube(t, 0.17, -0.09, 0.18, m, e);
  cube(t, -0.13, -0.17, 0.23, m, e);
  cube(t, 0.02, 0.13, 0.19, varierDe(m, 0.8, 0.4, 0.14), e);
  cube(t, -0.28, 0.14, 0.12, m, e);
};
/** Roche presque noire, l'argent y court en fils blancs. */
const argent: Dessin = (t) => {
  const [g, m, e] = TEINTES_BRUTES.minerai_argent;
  const c = t.metal(m, 0.4);
  caillou(t, GROS, CG, g, 7, () => {
    veine(t, ligne(-0.34, 0.3, -0.2, 0.1, -0.04, 0, 0.06, -0.16, 0.08, -0.38), c, e, 0.07);
    veine(t, ligne(-0.2, 0.1, -0.3, -0.04, -0.4, -0.06), c, e, 0.045);
    veine(t, ligne(-0.04, 0, 0.12, 0.08, 0.3, 0.06), c, e, 0.055);
    veine(t, ligne(0, -0.06, -0.12, -0.16, -0.14, -0.3), c, e, 0.045);
  });
  caillou(t, PETIT, CP, varierDe(g, 0.8, 0.4, 0.14), 8, () => veine(t, ligne(0.12, 0.36, 0.26, 0.24, 0.42, 0.14), c, e, 0.06));
  etincelle(t, 0.1, -0.16, 0.13);
};
/** Quartz laiteux semé d'or. */
const or: Dessin = (t) => {
  const [g, m, e] = TEINTES_BRUTES.minerai_or;
  const c = t.metal(m);
  const decor = (): void => {
    veine(t, ligne(-0.4, 0.2, -0.24, 0.06, -0.1, 0.08, 0.04, -0.1, 0.24, -0.16), c, e, 0.075);
    tache(t, -0.16, -0.16, 0.075, 0.8, c, e, 3);
    tache(t, 0.1, 0.14, 0.085, 0.75, c, e, 4);
    tache(t, -0.2, 0.25, 0.05, 0.9, c, e, 5);
  };
  caillou(t, GROS, CG, g, 9, decor);
  caillou(t, PETIT, CP, varierDe(g, 0.3, 0.6, 0.1), 10, () => tache(t, 0.29, 0.23, 0.085, 0.8, c, e, 6));
  etincelle(t, 0.05, -0.11, 0.12);
};
/** Bleu outremer rayé de roche pâle : la moitié du bloc, cassée net. */
const lapis: Dessin = (t) => {
  const [g, m, e] = TEINTES_BRUTES.lapis_brut;
  const bleu = (...n: number[]): void => {
    const f = points(...n);
    remplir(t.ctx, f, m);
    remplir(t.ctx, [f[0]!, f[1]!, f[2]!, { x: (f[0]!.x + f[2]!.x) / 2 + 0.05, y: (f[0]!.y + f[2]!.y) / 2 + 0.09 }], e);
    remplir(t.ctx, f.slice(-3), assombrir(m, 0.35));
    contourEncre(t.ctx, f, { ep: t.fin * 1.3, graine: 3 });
  };
  caillou(t, GROS, CG, g, 5, () => {
    bleu(-0.4, -0.1, -0.14, -0.28, 0.02, -0.4, 0.4, -0.3, 0.4, -0.02, 0.1, 0.02, -0.12, 0.1, -0.3, 0.06);
    bleu(-0.24, 0.22, 0, 0.13, 0.3, 0.1, 0.3, 0.3, -0.04, 0.42, -0.2, 0.36);
    const o = t.metal('#f0c552');
    semer(t.detail ? 15 : 7, 8, -0.2, -0.26, 0.24, 0.3, (x, y, h) => point(t, x, y, (t.detail ? 0.013 : 0.02) + h * 0.012, o));
  });
  caillou(t, PETIT, CP, m, 6, () => {
    remplir(t.ctx, points(0.08, 0.3, 0.22, 0.24, 0.3, 0.46, 0.08, 0.46), g);
    trait(t, points(0.08, 0.3, 0.22, 0.24, 0.3, 0.46));
    point(t, 0.33, 0.2, 0.02, t.metal('#f0c552'));
  });
};
/** Un gros prisme vert à six pans et deux petits, couchés dans un schiste sombre. */
const emeraude: Dessin = (t) => {
  const [g, m, e] = TEINTES_BRUTES.emeraude_brute;
  caillou(t, points(-0.45, 0.2, -0.4, -0.06, -0.2, -0.2, 0.1, -0.16, 0.36, -0.04, 0.46, 0.2, 0.26, 0.4, -0.2, 0.42), { x: 0, y: 0.06 }, g, 3, () => {
    for (const y of [0.1, 0.24, 0.34]) trait(t, ligne(-0.46, y + 0.04, -0.1, y - 0.02, 0.46, y + 0.02), alpha(PALETTE.encre, 0.4));
  });
  prisme(t, -0.06, 0.24, -0.62, 0.42, 0.15, varierDe(m, 0.3, 0.5, 0.12), e);
  prisme(t, 0.03, 0.28, 0.36, 0.72, 0.26, m, e);
  prisme(t, 0.16, 0.27, 1.05, 0.27, 0.12, varierDe(m, 0.7, 0.5, 0.12), e);
  forme(t, points(-0.2, 0.28, -0.08, 0.16, 0.06, 0.23, 0.2, 0.17, 0.3, 0.3, 0.14, 0.41, -0.12, 0.42), assombrir(g, 0.12), { ep: t.fin * 1.8, graine: 4 });
};
/** Un octaèdre clair, à demi pris dans une roche bleu-noir. */
const diamant: Dessin = (t) => {
  const [g, m, e] = TEINTES_BRUTES.diamant_brut;
  caillou(t, points(-0.45, 0.16, -0.38, -0.12, -0.14, -0.22, 0.2, -0.2, 0.42, 0, 0.45, 0.24, 0.24, 0.41, -0.24, 0.41), { x: 0, y: 0.08 }, g, 8, () => {
    if (t.detail) semer(12, 3, -0.4, -0.1, 0.4, 0.38, (x, y) => point(t, x, y, 0.014, alpha('#a9bcc0', 0.7)));
  });
  // Le cristal dépasse du bloc, en haut à droite ; une écharde de roche le tient.
  poser(t, 0.07, -0.08, 0.2, 1.35, () => forme(t, points(0.01, -0.25, 0.22, -0.02, 0.01, 0.23, -0.2, -0.02), m, { ep: t.fin * 1.6 }, () => {
    remplir(t.ctx, points(0.01, -0.25, -0.2, -0.02, -0.03, 0.04), e);
    remplir(t.ctx, points(0.01, -0.25, 0.22, -0.02, -0.03, 0.04), '#a5d2e8');
    remplir(t.ctx, points(-0.2, -0.02, -0.03, 0.04, 0.01, 0.23), '#dff2fa');
    remplir(t.ctx, points(-0.03, 0.04, 0.22, -0.02, 0.01, 0.23), '#6fa3c4');
    trait(t, points(-0.2, -0.02, -0.03, 0.04, 0.22, -0.02), alpha('#35506e', 0.8));
  }));
  forme(t, points(-0.3, 0.24, -0.16, 0.06, -0.02, 0.17, 0.12, 0.12, 0.24, 0.2, 0.2, 0.36, -0.1, 0.42), assombrir(g, 0.14), { ep: t.fin * 1.8, graine: 5 });
  etincelle(t, 0.24, -0.27, 0.14);
};
/** Bûchettes noires et mates, fendillées, le bout étoilé de fentes. */
const charbonBois: Dessin = (t) => {
  const [g, m, e] = TEINTES_BRUTES.charbon_bois;
  const buchette = (x: number, y: number, a: number, l: number, r: number, k: number): void => poser(t, x, y, a, 1, () => {
    forme(t, points(-l, -r, l, -r, l, r, -l, r * 0.9, -l * 1.08, 0), varierDe(g, k * 0.3, 0.5, 0.18), { graine: k + 2 }, () => {
      remplir(t.ctx, points(-l * 1.2, -r, l, -r, l, -r * 0.35, -l * 1.2, -r * 0.35), m);
      for (const u of [-0.62, -0.2, 0.22, 0.6]) trait(t, ligne(u * l, -r, (u + 0.05) * l, 0, (u - 0.04) * l, r), alpha('#0f0b0d', 0.85), t.fin * 1.3);
      trait(t, ligne(-l, -r * 0.2, 0, -r * 0.1, l, -r * 0.25), alpha('#0f0b0d', 0.7));
    });
    const f = rond(l, 0, r * 0.62, r, k + 1, 0.03);
    forme(t, f, e, { graine: k });
    for (let i = 0; i < 5; i++) trait(t, points(l, 0, l + Math.cos(i * 1.257 + k) * r * 0.55, Math.sin(i * 1.257 + k) * r * 0.9), alpha('#1a1416', 0.9), t.fin * 1.2);
  });
  buchette(-0.07, -0.21, -0.3, 0.27, 0.1, 1);
  buchette(-0.1, 0.3, -0.06, 0.29, 0.1, 2);
  buchette(0.12, 0.13, 0.32, 0.26, 0.1, 3);
  buchette(-0.1, 0.04, -0.42, 0.28, 0.1, 4);
  for (const [x, y, r] of [[0.36, 0.38, 0.045], [-0.4, 0.4, 0.035], [0.27, -0.14, 0.035]] as const) forme(t, rond(x, y, r, r * 0.8, 2, 0.15), m, { ep: t.fin });
};

export const MINERAIS = {
  minerai_fer: fer, minerai_cuivre: cuivre, minerai_etain: etain, minerai_plomb: plomb, minerai_argent: argent, minerai_or: or,
  lapis_brut: lapis, emeraude_brute: emeraude, diamant_brut: diamant, charbon_bois: charbonBois,
} satisfies Record<IdBrut, Dessin>;
