import { remplir } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { hacher } from '../alea';
import { type Dessin, type Toile, epi, feuille, forme, ligne, panier, point, points, poser, rond, sacNoue, sacOuvert, seau, semer, souple, tas, tige, tonnelet, trait } from './outils';

/** Récoltes des champs et du jardin, bêtes, nourriture et boissons. */

const POURPRE = '#8d3b6b';
const ORANGE = '#e07f2c';

/** Gerbe serrée à la taille : brins du bas, puis `tete` pour le haut. */
function gerbe(t: Toile, couleur: string, lien: string, tete: () => void): void {
  const pied = [...ligne(-0.09, 0.1, -0.15, 0.26, -0.27, 0.43), ...points(-0.12, 0.41, 0, 0.45, 0.12, 0.41), ...ligne(0.27, 0.43, 0.15, 0.26, 0.09, 0.1)];
  forme(t, pied, couleur, { graine: 3 }, () => {
    for (const u of [-0.7, -0.35, 0, 0.35, 0.7]) trait(t, ligne(u * 0.09, 0.08, u * 0.14, 0.26, u * 0.26, 0.46), alpha(assombrir(couleur, 0.55), 0.8));
  });
  tete();
  tige(t, ligne(-0.1, 0.09, 0, 0.12, 0.1, 0.09), 0.05, lien);
}

const ble: Dessin = (t) => {
  const c = '#e2ae3f';
  gerbe(t, c, PALETTE.bois, () => {
    forme(t, [...ligne(-0.09, 0.1, -0.16, -0.06, -0.3, -0.18), ...points(0, -0.24), ...ligne(0.3, -0.18, 0.16, -0.06, 0.09, 0.1)], c, {}, () => {
      for (const u of [-0.7, -0.35, 0, 0.35, 0.7]) trait(t, ligne(u * 0.09, 0.1, u * 0.18, -0.06, u * 0.32, -0.24), alpha(assombrir(c, 0.55), 0.8));
    });
    for (const [x, y, a] of [[-0.29, -0.13, -0.62], [0.29, -0.13, 0.62], [-0.16, -0.17, -0.3], [0.16, -0.17, 0.3], [0, -0.19, 0]] as const) epi(t, x, y, 0.21, a, c, 4);
  });
};

const paille: Dessin = (t) => {
  // Botte couchée, deux liens, bouts coupés : ni épis ni feuilles.
  const c = '#ecca6e';
  const brins = (x0: number, x1: number, s: number): void => {
    for (let i = 0; i < 9; i++) {
      const y = -0.2 + i * 0.055;
      const e = 0.02 + hacher(i, s + 3) * 0.07;
      tige(t, points(x0, y * 0.9 + 0.02, x1 + s * e, y * 1.12 + 0.02), 0.022, c, t.fin);
    }
  };
  poser(t, 0, 0.02, -0.16, 0.9, () => {
    brins(-0.3, -0.38, -1);
    brins(0.3, 0.38, 1);
    forme(t, souple(-0.36, -0.2, -0.2, -0.21, 0, -0.27, 0.2, -0.21, 0.36, -0.2, 0.37, 0.05, 0.35, 0.28, 0.2, 0.26, 0, 0.32, -0.2, 0.26, -0.35, 0.28, -0.37, 0.05), c, { rond: 0.45, graine: 4 }, () => {
      semer(t.detail ? 46 : 20, 9, -0.4, -0.26, 0.3, 0.3, (x, y, h) => trait(t, points(x, y, x + 0.13, y + (h - 0.5) * 0.04), h < 0.55 ? alpha(assombrir(c, 0.5), 0.75) : eclaircir(c, 0.6)));
    });
    for (const x of [-0.2, 0.2]) tige(t, ligne(x, -0.225, x + 0.03, 0.03, x, 0.275), 0.035, PALETTE.bois);
  });
};

const fourrage: Dessin = (t) => {
  // Meulon d'herbe sèche, encore verte et fleurie, une fourche plantée dents en l'air.
  const c = '#93a544';
  const [fx, fy] = [0.27, -0.24];
  const dents = [ligne(fx, fy, fx - 0.13, fy - 0.03, fx - 0.09, fy - 0.2), ligne(fx, fy, fx + 0.05, fy - 0.1, fx + 0.06, fy - 0.2), ligne(fx, fy, fx + 0.16, fy + 0.05, fx + 0.19, fy - 0.12)];
  for (const d of dents) trait(t, d, PALETTE.encre, 0.036 + t.ep);
  for (const d of dents) trait(t, d, '#8a8994', 0.036);
  tige(t, points(fx, fy, 0.08, 0.1), 0.045, PALETTE.boisClair);
  forme(t, souple(-0.44, 0.36, -0.41, 0.16, -0.32, -0.02, -0.17, -0.18, 0, -0.18, 0.18, -0.06, 0.33, 0.08, 0.42, 0.22, 0.44, 0.37, 0.2, 0.41, -0.2, 0.41), c, { rond: 0.4, graine: 5 }, () => {
    semer(t.detail ? 90 : 34, 3, -0.42, -0.18, 0.4, 0.38, (x, y, h, i) => {
      const s = x < 0 ? -1 : 1;
      trait(t, ligne(x, y, x + s * 0.04, y + 0.05, x + s * (0.05 + h * 0.05), y + 0.13), [assombrir(c, 0.45), eclaircir(c, 0.45), '#6f8a34'][i % 3]!, t.fin * 1.2);
    });
  });
  for (const [x, y, d] of [[-0.4, 0.14, -0.05], [-0.3, -0.06, -0.06], [0.35, 0.09, 0.06], [-0.14, -0.18, -0.04]] as const) trait(t, ligne(x, y, x + d * 0.6, y - 0.05, x + d, y - 0.08), PALETTE.encre, t.fin * 1.5);
  for (const [x, y, k] of [[-0.24, 0.12, '#d982a8'], [-0.1, 0.32, '#f2e9c8'], [0.27, 0.25, '#d982a8'], [0.04, 0.06, '#f2e9c8']] as const) {
    point(t, x, y, 0.036 + t.fin, PALETTE.encre);
    point(t, x, y, 0.036, k);
  }
};

const osier: Dessin = (t) => {
  // Longues baguettes souples, nues, liées deux fois.
  poser(t, 0, 0.01, 0.62, 0.93, () => {
    const teintes = ['#a5673a', '#c08a4a', '#8f8a42', '#b3763f', '#9c5a35', '#c79a55', '#978f48'];
    teintes.forEach((c, i) => {
      const u = (i - 3) / 3;
      tige(t, ligne(u * 0.2, -0.5 + Math.abs(u) * 0.08, u * 0.1, -0.2, u * 0.095, 0.15, u * 0.15, 0.47 - Math.abs(u) * 0.05), 0.034, c, t.fin);
    });
    feuille(t, -0.17, -0.36, -0.28, -0.44, 0.06, PALETTE.feuillage);
    feuille(t, 0.15, -0.3, 0.28, -0.35, 0.06, PALETTE.feuillage);
    for (const y of [-0.16, 0.16]) tige(t, ligne(-0.13, y, 0, y + 0.025, 0.13, y), 0.045, '#e0cd9a');
  });
};

const riz: Dessin = (t) => {
  sacOuvert(t, '#c79f62', '#fbf7ea', () => {
    semer(t.detail ? 70 : 26, 4, -0.24, -0.28, 0.24, -0.04, (x, y, h) => trait(t, points(x, y, x + Math.cos(h * 3) * 0.028, y + Math.sin(h * 3) * 0.028), h < 0.5 ? '#a69f8c' : '#d8d0b8', t.fin * 1.3));
  });
  // Panicule qui retombe devant le sac.
  const v = '#7f9a3c';
  trait(t, ligne(0.4, 0.42, 0.33, 0.14, 0.14, 0.02, -0.08, 0.1), PALETTE.encre, 0.03 + t.fin);
  trait(t, ligne(0.4, 0.42, 0.33, 0.14, 0.14, 0.02, -0.08, 0.1), v, 0.024);
  for (const [x, y, a] of [[0.24, 0.07, 0.3], [0.15, 0.04, 0.6], [0.05, 0.05, 0.9], [-0.04, 0.09, 1.1], [0.2, 0.15, 0.2], [0.09, 0.14, 0.5], [-0.03, 0.18, 0.8], [-0.11, 0.17, 1]] as const) forme(t, rond(x, y + 0.03, 0.026, 0.052, 2, 0.02, a), '#efd98c', { ep: t.fin * 1.2 });
};

const farine: Dessin = (t) => {
  sacNoue(t, '#e9dcbd', () => {
    trait(t, points(0, 0.36, 0, 0.1), '#a5672f', 0.022);
    epi(t, 0, 0.2, 0.18, 0, '#d79a3a', 3);
  });
  forme(t, souple(-0.45, 0.42, -0.36, 0.34, -0.22, 0.36, -0.1, 0.44, -0.28, 0.46), '#fffaf0', { ep: t.fin * 1.3 });
};

const sel: Dessin = (t) => {
  // Petit sac renversé : de gros cristaux blancs coulent.
  const c = '#8fa3b8';
  forme(t, souple(0.42, -0.36, 0.46, -0.16, 0.38, 0.08, 0.16, 0.2, -0.05, 0.1, -0.08, -0.08, 0.04, -0.24, 0.24, -0.33), c, { rond: 0.5, graine: 4 }, () => {
    trait(t, ligne(0.36, -0.24, 0.2, -0.14, 0.04, -0.08), alpha(PALETTE.encre, 0.45));
    trait(t, ligne(0.4, -0.08, 0.26, 0.02, 0.12, 0.06), alpha(PALETTE.encre, 0.45));
  });
  tige(t, ligne(0.33, -0.39, 0.39, -0.33, 0.46, -0.31), 0.035, PALETTE.boisFonce);
  forme(t, rond(0, 0.02, 0.11, 0.18, 3, 0.03, 0.7), eclaircir(c, 0.4), { graine: 5 });
  forme(t, tas(-0.08, 0.36, 0.74, 0.42), '#f3f5f8', { graine: 6 }, () => {
    remplir(t.ctx, souple(0, -0.1, 0.06, 0.18, 0.02, 0.45, 0.4, 0.45, 0.3, 0.1), alpha('#9fb0c8', 0.55));
  });
  for (const [x, y, r] of [[-0.29, 0.29, 0.075], [-0.12, 0.33, 0.085], [-0.15, 0.13, 0.08], [0.06, 0.25, 0.075], [0.2, 0.34, 0.06], [-0.4, 0.38, 0.045]] as const) {
    forme(t, points(x - r, y - r * 0.5, x, y - r, x + r, y - r * 0.5, x + r, y + r * 0.5, x, y + r, x - r, y + r * 0.5), '#ffffff', { ep: t.fin * 1.3, encre: '#4a566e' }, () => remplir(t.ctx, points(x, y, x + r, y - r * 0.5, x + r, y + r * 0.5, x, y + r), '#b4c3d8'));
    trait(t, points(x - r, y - r * 0.5, x, y, x + r, y - r * 0.5), alpha('#4a566e', 0.7), t.fin * 0.8);
  }
};

function carotte(t: Toile, x: number, y: number, a: number, k: number): void {
  poser(t, x, y, a, k, () => {
    for (const d of [-0.12, 0.12, 0]) feuille(t, 0, -0.18, d, -0.42 + Math.abs(d) * 0.6, 0.09, PALETTE.herbe);
    forme(t, souple(-0.1, -0.16, 0, -0.21, 0.1, -0.16, 0.08, 0.06, 0.01, 0.38, -0.01, 0.38, -0.08, 0.06), ORANGE, { rond: 0.45 }, () => {
      for (const [u, v] of [[-0.06, -0.06], [0.03, 0.03], [-0.04, 0.12]] as const) trait(t, points(u, v, u + 0.05, v + 0.008), assombrir(ORANGE, 0.5));
    });
  });
}

function chou(t: Toile, x: number, y: number, r: number): void {
  const c = '#8dbb4e';
  forme(t, rond(x, y, r, r * 0.95, 5, 0.06), assombrir(c, 0.25), { rond: 0.4 });
  for (const s of [-1, 1]) forme(t, souple(x + s * r * 0.98, y - r * 0.2, x + s * r * 0.6, y - r * 0.75, x + s * r * 0.1, y - r * 0.2, x + s * r * 0.15, y + r * 0.6, x + s * r * 0.7, y + r * 0.7), c, { ep: t.fin * 1.3 }, () => {
    for (const k of [-0.4, 0, 0.4]) trait(t, ligne(x + s * r * 0.2, y + r * 0.5, x + s * r * 0.5, y + r * k * 0.6, x + s * r * 0.85, y + r * k), eclaircir(c, 0.6));
  });
  forme(t, rond(x, y - r * 0.05, r * 0.5, r * 0.55, 3, 0.05), eclaircir(c, 0.35), { rond: 0.4, ep: t.fin * 1.3 }, () => trait(t, ligne(x - r * 0.3, y - r * 0.3, x + r * 0.05, y, x, y + r * 0.5), assombrir(c, 0.3)));
}

const legumes: Dessin = (t) => {
  carotte(t, 0.21, -0.02, 0.62, 0.92);
  chou(t, -0.17, -0.06, 0.26);
  // Navet.
  for (const d of [-0.1, 0.1]) feuille(t, 0.08, 0.13, 0.08 + d, -0.02, 0.07, PALETTE.feuillage);
  forme(t, souple(-0.09, 0.22, -0.02, 0.12, 0.18, 0.12, 0.25, 0.22, 0.2, 0.34, 0.1, 0.4, 0.08, 0.46, 0.05, 0.4, -0.05, 0.34), '#f3e9da', { rond: 0.4 }, () => remplir(t.ctx, souple(-0.12, 0.24, 0, 0.27, 0.16, 0.24, 0.28, 0.25, 0.25, 0.08, -0.1, 0.08), POURPRE));
};

const fruits: Dessin = (t) => {
  const pomme = (x: number, y: number, r: number, c: string): void => {
    forme(t, souple(x - r, y, x - r * 0.7, y - r * 0.75, x, y - r * 0.72, x + r * 0.7, y - r * 0.75, x + r, y, x + r * 0.55, y + r * 0.9, x - r * 0.55, y + r * 0.9), c, { rond: 0.55 }, () => remplir(t.ctx, rond(x - r * 0.4, y - r * 0.3, r * 0.22, r * 0.14, 1, 0.02, -0.7), alpha('#fff8e6', 0.8)));
    trait(t, ligne(x, y - r * 0.6, x + r * 0.05, y - r, x + r * 0.2, y - r * 1.2), PALETTE.encre, 0.026);
  };
  panier(t, '#bd8a4c', () => {
    pomme(0.02, -0.21, 0.155, '#d8b13a');
    pomme(-0.23, -0.05, 0.16, '#c23a2c');
    pomme(0.25, -0.06, 0.155, '#c23a2c');
    pomme(0.01, 0.03, 0.15, '#88ad3c');
    feuille(t, 0.06, -0.38, 0.23, -0.4, 0.09, PALETTE.feuillage);
  });
};

const lait: Dessin = (t) => {
  seau(t, '#c1935c', () => {
    forme(t, rond(0, -0.075, 0.28, 0.092), '#fffdf4', { ep: t.fin * 1.3 }, () => trait(t, ligne(-0.2, -0.05, 0, -0.01, 0.2, -0.05), '#d5d6de', 0.03));
    forme(t, souple(-0.18, 0.01, -0.02, 0.035, 0, 0.12, -0.04, 0.2, -0.08, 0.12, -0.1, 0.09, -0.13, 0.14, -0.17, 0.08), '#fffdf4', { ep: t.fin * 1.3 });
  });
};

/** Poisson de profil, tête à gauche. */
function unPoisson(t: Toile, x: number, y: number, a: number, k: number, dos: string, ventre: string, fume = false): void {
  poser(t, x, y, a, k, () => {
    forme(t, points(0.25, 0, 0.45, -0.16, 0.41, 0, 0.45, 0.16), dos, { arete: 0.5 }, () => {
      for (const v of [-0.08, 0, 0.08]) trait(t, points(0.28, v * 0.2, 0.46, v * 1.5), alpha(PALETTE.encre, 0.5));
    });
    forme(t, souple(-0.06, -0.14, 0.04, -0.23, 0.18, -0.09), dos, { arete: 0.5 });
    const corps = souple(-0.44, 0.01, -0.32, -0.11, -0.1, -0.165, 0.12, -0.11, 0.29, -0.03, 0.29, 0.03, 0.12, 0.12, -0.1, 0.165, -0.32, 0.12);
    forme(t, corps, dos, { graine: 3 }, () => {
      remplir(t.ctx, souple(-0.5, 0.03, -0.2, 0.01, 0.1, 0.03, 0.35, 0, 0.3, 0.25, -0.3, 0.25), ventre);
      if (fume) for (const u of [-0.12, 0, 0.12]) trait(t, ligne(u, -0.16, u + 0.03, 0, u, 0.16), alpha(PALETTE.encre, 0.45), 0.024);
      else for (const [u, v] of t.detail ? [[-0.12, -0.06], [-0.02, -0.02], [0.08, -0.05], [-0.1, 0.05], [0.0, 0.07], [0.1, 0.03], [0.18, -0.01]] as const : [[-0.08, -0.02], [0.06, 0]] as const) trait(t, ligne(u, v - 0.03, u + 0.025, v, u, v + 0.03), alpha(PALETTE.encre, 0.6));
      trait(t, ligne(-0.24, -0.15, -0.19, 0, -0.24, 0.15), alpha(PALETTE.encre, 0.75), t.fin * 1.4);
    });
    point(t, -0.33, -0.03, 0.036, fume ? '#e8d3a0' : '#fff8e2');
    point(t, -0.335, -0.03, 0.021, PALETTE.encre);
  });
}

const poisson: Dessin = (t) => {
  unPoisson(t, 0.03, -0.17, -0.16, 0.95, '#4f86a6', '#dfeaec');
  unPoisson(t, -0.02, 0.19, -0.16, 0.95, '#5b95a0', '#eef0e6');
};

const poissonFume: Dessin = (t) => {
  // Pendus à la perche du fumoir, bruns et dorés.
  tige(t, points(-0.45, -0.36, 0.45, -0.36), 0.05, PALETTE.boisFonce);
  for (const [i, x] of [-0.26, 0, 0.26].entries()) {
    trait(t, ligne(x - 0.03, -0.34, x - 0.03, -0.27, x, -0.2), PALETTE.encre, 0.045);
    trait(t, ligne(x - 0.03, -0.38, x - 0.03, -0.27, x, -0.2), '#e0cd9a', 0.024);
    unPoisson(t, x, 0.12 + (i === 1 ? 0.02 : 0), -Math.PI / 2, 0.72, ['#9c5426', '#87461f', '#a35c2a'][i]!, '#d99a3f', true);
  }
};

const viande: Dessin = (t) => {
  // Jambon à l'os.
  const os = '#f4ead2';
  tige(t, points(0.2, -0.2, 0.34, -0.33), 0.08, os);
  forme(t, souple(0.29, -0.31, 0.3, -0.42, 0.39, -0.42, 0.45, -0.33, 0.42, -0.25, 0.34, -0.27), os, { rond: 0.3 });
  const c = '#b3412f';
  forme(t, souple(0.25, -0.22, 0.27, -0.12, 0.24, 0.12, 0.08, 0.34, -0.16, 0.42, -0.38, 0.3, -0.42, 0.04, -0.3, -0.16, -0.06, -0.24, 0.12, -0.27), c, { rond: 0.5, graine: 4 }, () => {
    trait(t, ligne(0.16, -0.2, -0.06, -0.18, -0.2, -0.1), alpha('#f0b49a', 0.9), 0.035);
  });
  forme(t, rond(-0.18, 0.13, 0.2, 0.24, 2, 0.03, 0.5), '#f3dcc0', { ep: t.fin * 1.4 });
  forme(t, rond(-0.17, 0.13, 0.155, 0.195, 3, 0.04, 0.5), '#d3604c', { ep: t.fin }, () => {
    trait(t, ligne(-0.28, 0.06, -0.22, 0.2, -0.12, 0.3), alpha('#f6c9b0', 0.9), 0.02);
    trait(t, ligne(-0.14, -0.06, -0.08, 0.05, -0.07, 0.2), alpha('#f6c9b0', 0.9), 0.02);
  });
  forme(t, rond(-0.19, 0.12, 0.052, 0.06), os, { ep: t.fin * 1.2 });
};

const legumesSerre: Dessin = (t) => {
  // Salade et radis sous une cloche de verre.
  forme(t, rond(0, 0.34, 0.42, 0.1), PALETTE.terre, { arete: 0.5 });
  const c = '#a5cf4c';
  for (const [x0, y0, x1, y1] of [[-0.06, 0.3, -0.3, 0.06], [0.02, 0.3, 0.2, -0.02], [-0.08, 0.3, -0.18, -0.08], [-0.02, 0.32, 0.03, -0.1]] as const) feuille(t, x0, y0, x1, y1, 0.19, c);
  forme(t, rond(-0.08, 0.23, 0.12, 0.11, 4, 0.08), eclaircir(c, 0.35), { rond: 0.35, ep: t.fin * 1.4 });
  for (const [x, y] of [[0.14, 0.27], [0.27, 0.29]] as const) {
    feuille(t, x, y - 0.06, x + 0.04, y - 0.22, 0.07, PALETTE.herbe);
    forme(t, rond(x, y, 0.065, 0.07), '#d2355a', { rond: 0.5, ep: t.fin * 1.4 });
    point(t, x - 0.02, y - 0.025, 0.014, '#ffe6ea');
  }
  const cloche = [...points(-0.37, 0.32), ...ligne(-0.37, 0.02, -0.31, -0.2, -0.16, -0.33, 0, -0.36, 0.16, -0.33, 0.31, -0.2, 0.37, 0.02), ...points(0.37, 0.32), ...ligne(0.2, 0.39, 0, 0.41, -0.2, 0.39)];
  forme(t, cloche, alpha('#cdeee9', 0.17), { graine: 3, encre: '#2c5a5c' }, () => {
    trait(t, ligne(-0.3, 0.2, -0.3, 0, -0.24, -0.17, -0.12, -0.27), alpha('#ffffff', 0.9), 0.045);
    trait(t, ligne(0.3, 0.16, 0.3, 0.02, 0.27, -0.08), alpha('#ffffff', 0.7), 0.024);
  });
  forme(t, rond(0, -0.39, 0.055, 0.05), '#b9e2dc', { ep: t.fin * 1.6, encre: '#2c5a5c' });
};

const pain: Dessin = (t) => {
  const c = '#c98338';
  forme(t, souple(-0.44, 0.13, -0.38, -0.1, -0.18, -0.25, 0.1, -0.28, 0.34, -0.16, 0.45, 0.06, 0.4, 0.23, 0.16, 0.31, -0.18, 0.32, -0.38, 0.26), c, { rond: 0.55, graine: 4 }, () => {
    for (const x of [-0.24, -0.02, 0.2]) {
      const e = souple(x - 0.06, 0.1, x - 0.02, -0.08, x + 0.09, -0.21, x + 0.07, -0.04, x + 0.01, 0.1);
      remplir(t.ctx, e, '#f3d596');
      trait(t, [...e, e[0]!], assombrir(c, 0.5));
    }
    if (t.detail) semer(16, 3, -0.36, 0.1, 0.38, 0.28, (x, y) => point(t, x, y, 0.009, '#f6e6c0'));
  });
};

const fromage: Dessin = (t) => {
  // Meule entamée : la part manquante montre la pâte et ses trous.
  const [croute, pate] = ['#dc9a35', '#f6d878'];
  const [y0, h, rx, ry] = [-0.08, 0.24, 0.43, 0.22];
  const arc = (a0: number, a1: number, dy: number): { x: number; y: number }[] => Array.from({ length: 21 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / 20;
    return { x: Math.cos(a) * rx, y: y0 + dy + Math.sin(a) * ry };
  });
  const [a0, a1] = [0.35, 1.45];
  const c = { x: 0, y: y0 };
  forme(t, [...arc(a1, Math.PI, 0), ...arc(Math.PI, a1, h)], croute, { graine: 2 }, () => remplir(t.ctx, points(-0.5, -0.1, -0.3, -0.1, -0.3, 0.5, -0.5, 0.5), alpha(PALETTE.jour, 0.3)));
  const coupe = (a: number, ombre: number): void => {
    const b = arc(a, a, 0)[0]!;
    forme(t, [c, b, { x: b.x, y: b.y + h }, { x: 0, y: y0 + h }], assombrir(pate, ombre), { ep: t.fin * 1.5 }, () => {
      for (const [u, v, r] of [[0.35, 0.35, 0.03], [0.7, 0.6, 0.036], [0.55, 0.15, 0.02]] as const) remplir(t.ctx, rond(b.x * u, y0 + (b.y - y0) * u + v * h, r, r * 1.1), assombrir(pate, 0.38));
    });
  };
  coupe(a1, 0.02);
  coupe(a0, 0.14);
  forme(t, [c, ...arc(a1, Math.PI * 2 + a0, 0)], eclaircir(croute, 0.35), { graine: 3 }, () => trait(t, arc(a1 + 0.1, 6.3 + a0 - 0.1, 0).map((p) => ({ x: p.x * 0.84, y: y0 + (p.y - y0) * 0.84 })), alpha(croute, 0.9), t.fin * 1.3));
  // La face extérieure droite, au-delà de la coupe.
  forme(t, [...arc(0, a0, 0), ...arc(a0, 0, h)], assombrir(croute, 0.25), { ep: t.fin * 1.5 });
};

const biere: Dessin = (t) => {
  // Chope de bois cerclée, mousse débordante.
  const b = '#a8713f';
  tige(t, ligne(0.2, -0.1, 0.4, -0.1, 0.42, 0.1, 0.38, 0.24, 0.2, 0.26), 0.07, assombrir(b, 0.1));
  forme(t, points(-0.31, -0.18, 0.23, -0.18, 0.27, 0.43, -0.35, 0.43), b, { graine: 3 }, () => {
    for (const x of [-0.2, -0.09, 0.03, 0.14]) trait(t, points(x, -0.2, x * 1.1 - 0.005, 0.45), alpha(PALETTE.encre, 0.55));
    remplir(t.ctx, points(0.1, -0.2, 0.3, -0.2, 0.3, 0.5, 0.12, 0.5), alpha(PALETTE.fondOmbre, 0.25));
    remplir(t.ctx, points(-0.27, -0.2, -0.17, -0.2, -0.19, 0.5, -0.3, 0.5), alpha(PALETTE.jour, 0.3));
    for (const y of [0.05, 0.32]) {
      trait(t, points(-0.4, y, 0.3, y), PALETTE.encre, 0.06 + t.fin);
      trait(t, points(-0.4, y, 0.3, y), t.metal('#d0a040', 0.6), 0.045);
    }
  });
  forme(t, souple(-0.38, -0.16, -0.36, -0.29, -0.23, -0.34, -0.12, -0.43, 0.04, -0.4, 0.14, -0.35, 0.27, -0.29, 0.29, -0.16, 0.2, -0.09, 0.13, -0.1, 0.1, 0.02, 0.03, 0.02, -0.01, -0.09, -0.12, -0.07, -0.2, -0.1, -0.3, -0.08), '#fff6de', { rond: 0.3, graine: 5 }, () => {
    for (const [x, y, r] of [[-0.2, -0.24, 0.05], [0.02, -0.3, 0.06], [0.16, -0.21, 0.04]] as const) trait(t, ligne(x - r, y, x, y + r * 0.7, x + r, y), '#d7b878', t.fin * 1.3);
  });
};

const raisin: Dessin = (t) => {
  // Une seule grosse grappe, sa feuille et sa vrille.
  tige(t, ligne(-0.04, -0.44, 0.02, -0.36, 0, -0.24), 0.045, PALETTE.bois);
  trait(t, ligne(0.02, -0.36, 0.2, -0.44, 0.29, -0.34, 0.2, -0.28, 0.17, -0.35), PALETTE.encre, 0.022);
  feuille(t, -0.02, -0.27, -0.42, -0.31, 0.26, '#7ba03a');
  feuille(t, 0.03, -0.27, 0.36, -0.13, 0.19, '#6b9236');
  const rangs = [[-0.12, 4], [0, 4], [0.115, 3], [0.225, 2], [0.33, 1]] as const;
  for (const [y, n] of rangs) for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.158;
    const c = (i + n) % 3 ? '#6a3f8c' : '#7f4f9f';
    forme(t, rond(x, y, 0.09, 0.092), c, { rond: 0.6, ep: t.fin * 1.8 });
    point(t, x - 0.028, y - 0.032, 0.02, '#e2c8f2');
  }
};

const vin: Dessin = (t) => {
  poser(t, 0.03, -0.09, 0, 0.98, () => tonnelet(t, '#94603a', () => {
    point(t, 0.2, 0.1, 0.05, PALETTE.encre);
    point(t, 0.2, 0.1, 0.036, '#7d1f3c');
  }));
  // Grappe devant le tonnelet.
  feuille(t, -0.16, 0.06, -0.4, 0.04, 0.17, PALETTE.feuillage);
  for (const [x, y] of [[-0.29, 0.13], [-0.17, 0.11], [-0.05, 0.13], [-0.23, 0.235], [-0.11, 0.235], [-0.17, 0.35]] as const) {
    forme(t, rond(x, y, 0.072, 0.074), POURPRE, { rond: 0.6, ep: t.fin * 1.7 });
    point(t, x - 0.022, y - 0.026, 0.016, '#e6b7d2');
  }
};

const vinBouteille: Dessin = (t) => {
  // Deux bouteilles pleines, bouchées à la cire ; une grappe devant.
  for (const [x, v, cire] of [[-0.17, '#3e6a47', '#a5342b'], [0.17, '#5a2436', '#d9a441']] as const) poser(t, x, 0, 0, 1, () => {
    forme(t, souple(-0.055, -0.42, 0.055, -0.42, 0.055, -0.2, 0.15, -0.06, 0.16, 0.12, 0.15, 0.4, 0, 0.43, -0.15, 0.4, -0.16, 0.12, -0.15, -0.06, -0.055, -0.2), v, { rond: 0.55, graine: 3 }, () => {
      remplir(t.ctx, points(-0.2, 0.06, 0.2, 0.06, 0.2, 0.27, -0.2, 0.27), '#eadfbe');
      trait(t, ligne(-0.1, -0.02, -0.06, -0.12, -0.03, -0.2), alpha('#f2fff4', 0.8), 0.03);
    });
    forme(t, points(-0.07, -0.47, 0.07, -0.47, 0.065, -0.33, -0.065, -0.33), cire, { graine: 2 });
  });
  for (const [x, y] of [[-0.08, 0.24], [0.04, 0.23], [-0.02, 0.33], [0.1, 0.32], [0.04, 0.42]] as const) {
    forme(t, rond(x, y, 0.066, 0.068), POURPRE, { rond: 0.6, ep: t.fin * 1.7 });
    point(t, x - 0.02, y - 0.024, 0.015, '#e6b7d2');
  }
};

const miel: Dessin = (t) => {
  // Pot de grès ventru, miel qui coule, cuillère à miel.
  const c = '#a9774f';
  const m = '#f0a726';
  poser(t, 0.12, -0.22, 0.5, 1, () => {
    tige(t, points(0, 0.05, 0, -0.26), 0.04, PALETTE.boisClair);
  });
  forme(t, souple(-0.24, -0.13, -0.36, 0.06, -0.35, 0.27, -0.22, 0.42, 0, 0.44, 0.22, 0.42, 0.35, 0.27, 0.36, 0.06, 0.24, -0.13), c, { rond: 0.5, graine: 3 }, () => {
    trait(t, ligne(-0.38, 0.22, 0, 0.3, 0.38, 0.22), assombrir(c, 0.35), 0.03);
  });
  forme(t, rond(0, -0.13, 0.28, 0.1), eclaircir(c, 0.3), { graine: 4 });
  forme(t, rond(0, -0.125, 0.22, 0.068), m, { ep: t.fin * 1.3 });
  forme(t, souple(-0.27, -0.1, -0.1, -0.045, 0.1, -0.045, 0.27, -0.1, 0.27, 0.02, 0.2, 0.05, 0.15, 0, 0.09, 0.06, 0.06, 0.2, -0.01, 0.2, -0.04, 0.06, -0.1, 0.02, -0.15, 0.1, -0.21, 0.09, -0.25, 0), m, { ep: t.fin * 1.5 }, () => {
    trait(t, ligne(-0.23, -0.05, -0.08, -0.01, 0.02, 0, 0.02, 0.12), '#ffe39a', 0.026);
  });
};

const oeufs: Dessin = (t) => {
  // Trois œufs dans un nid de paille.
  const c = '#d9b154';
  forme(t, souple(-0.42, 0.1, -0.36, 0.32, -0.16, 0.42, 0.16, 0.42, 0.36, 0.32, 0.42, 0.1, 0.2, 0, -0.2, 0), assombrir(c, 0.15), { rond: 0.4, graine: 6 }, () => {
    semer(t.detail ? 60 : 26, 5, -0.42, 0, 0.42, 0.42, (x, y, h) => trait(t, points(x - 0.07, y + (h - 0.5) * 0.09, x + 0.07, y - (h - 0.5) * 0.09), h < 0.5 ? alpha(assombrir(c, 0.55), 0.85) : eclaircir(c, 0.5), t.fin * 1.3));
  });
  for (const [x, y, a, k] of [[-0.17, -0.02, -0.25, '#f3e4c8'], [0.18, -0.03, 0.3, '#d6a273'], [0.01, 0.11, 0.05, '#ecd3ad']] as const) {
    poser(t, x, y, a, 1, () => {
      forme(t, souple(0, -0.2, 0.12, -0.1, 0.155, 0.05, 0.09, 0.17, 0, 0.19, -0.09, 0.17, -0.155, 0.05, -0.12, -0.1), k, { rond: 0.7 });
      point(t, -0.05, -0.07, 0.03, alpha('#ffffff', 0.7));
    });
  }
  for (const [x, d] of [[-0.36, -0.08], [-0.2, 0.05], [0.12, -0.05], [0.34, 0.08]] as const) trait(t, points(x, 0.24, x + d, 0.1), eclaircir(c, 0.35), 0.022);
};

export const VIVRES = {
  ble, riz, legumes, fruits, lait, poisson, fourrage, paille, osier, sel,
  farine, pain, fromage, biere, vin, vin_bouteille: vinBouteille, raisin, viande, poisson_fume: poissonFume, legumes_serre: legumesSerre, miel, oeufs,
};
