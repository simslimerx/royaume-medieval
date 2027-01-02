import { remplir } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { type Dessin, type Toile, etincelle, forme, lingot, ligne, pave, point, points, poser, rond, sacOuvert, semer, souple, surFace, tas, tige, trait } from './outils';

/** Bois, pierres, métaux et gemmes, et ce qu'on en tire pour bâtir. */

const NOYER = '#8a4a30';
const EBENE = '#43332f';
const CITRONNIER = '#e3b552';

/** Bûche couchée, tranche ronde à droite. */
function buche(t: Toile, x: number, y: number, g: number): void {
  poser(t, x, y, -0.13, 1, () => {
    const r = 0.135;
    const corps = [...points(-0.33, -r, 0.24, -r, 0.24, r, -0.33, r), ...ligne(-0.39, 0.07, -0.4, 0, -0.38, -0.08)];
    forme(t, corps, PALETTE.bois, { graine: g }, () => {
      remplir(t.ctx, points(-0.5, 0.03, 0.3, 0.03, 0.3, 0.2, -0.5, 0.2), alpha(PALETTE.fondOmbre, 0.35));
      for (const [i, v] of [-0.08, -0.03, 0.04, 0.09].entries()) trait(t, ligne(-0.36 + hacher(i, g) * 0.2, v, -0.1, v + 0.012, 0.02 + hacher(i, g, 1) * 0.16, v), assombrir(PALETTE.bois, 0.6));
    });
    forme(t, rond(0.24, 0, 0.09, r, g), eclaircir(PALETTE.boisClair, 0.35), { graine: g });
    for (const k of t.detail ? [0.68, 0.36] : [0.5]) trait(t, [...rond(0.24, 0, 0.09 * k, r * k, g + 1), { x: 0.24 + 0.09 * k, y: 0 }], alpha(PALETTE.bois, 0.95));
  });
}

const bois: Dessin = (t) => {
  buche(t, -0.02, -0.17, 4);
  buche(t, -0.05, 0.25, 2);
  buche(t, 0.08, 0.06, 3);
};

const fil = (t: Toile, q: readonly Vec[], couleur: string, rangs: readonly number[]): void => {
  for (const [i, v] of rangs.entries()) trait(t, [surFace(q, 0.06 + 0.12 * (i % 2), v), surFace(q, 0.5, v + 0.05), surFace(q, 0.94 - 0.14 * ((i + 1) % 2), v)], couleur);
};

/** Pile de planches de sciage, blondes, croisées par des tasseaux. */
const planches: Dessin = (t) => {
  for (const [i, [x, y]] of ([[-0.43, 0.36], [-0.4, 0.2], [-0.44, 0.04]] as const).entries()) {
    const c = varierDe(PALETTE.boisDore, 0.4 + 0.2 * i, 0.5, 0.15);
    pave(t, x, y, 0.62, 0.1, 0.22, 0.2, eclaircir(c, 0.15), { graine: i + 2 }, (f) => {
      fil(t, f.dessus, alpha(assombrir(c, 0.5), 0.8), [0.25, 0.7]);
      trait(t, [surFace(f.dessus, 0, 0.48), surFace(f.dessus, 1, 0.48)], PALETTE.encre);
      trait(t, [surFace(f.cote, 0.48, 0), surFace(f.cote, 0.48, 1)], PALETTE.encre);
      if (t.detail) fil(t, f.face, alpha(assombrir(c, 0.5), 0.6), [0.5]);
    });
  }
};

/** Trois essences dressées en éventail, veinées, liées d'un cordon rouge. */
const boisPrecieux: Dessin = (t) => {
  for (const [i, [a, c]] of ([[-0.3, EBENE], [0.3, CITRONNIER], [0, NOYER]] as const).entries()) {
    poser(t, 0, 0.42, a, 1, () => {
      const p = points(-0.12, -0.84, 0.12, -0.84, 0.115, 0, -0.115, 0);
      forme(t, p, c, { arete: 0.8, graine: i + 3 }, () => {
        const v = c === EBENE ? '#7d6258' : assombrir(c, 0.45);
        for (const u of [0.035, 0.07, 0.11]) trait(t, ligne(-u, -0.86, -u * 0.5, -0.62, -u * 1.1, -0.42, -u * 0.6, -0.2, -u, 0.02), alpha(v, 0.75));
        for (const u of [0.035, 0.08]) trait(t, ligne(u, -0.86, u * 0.7, -0.6, u * 1.2, -0.38, u, 0.02), alpha(v, 0.75));
        if (i === 2) {
          for (const r of [0.055, 0.025]) trait(t, [...rond(0, -0.6, r * 0.8, r * 1.5), { x: r * 0.8, y: -0.6 }], v);
        }
      });
    });
  }
  tige(t, ligne(-0.2, 0.17, 0, 0.21, 0.2, 0.17), 0.05, PALETTE.tissuRouge);
};

/** Moellon brut à facettes. */
function moellon(t: Toile, contour: Vec[], coeur: Vec, couleur: string, g: number): void {
  forme(t, contour, couleur, { graine: g }, () => {
    contour.forEach((a, i) => {
      const b = contour[(i + 1) % contour.length]!;
      const [mx, my] = [(a.x + b.x) / 2 - coeur.x, (a.y + b.y) / 2 - coeur.y];
      const l = -(mx * 0.6 + my * 0.8) / (Math.hypot(mx, my) || 1);
      remplir(t.ctx, [a, b, coeur], l > 0 ? eclaircir(couleur, l * 0.5) : assombrir(couleur, -l * 0.45));
      trait(t, [a, coeur], alpha(PALETTE.encre, 0.3));
    });
  });
}

const pierre: Dessin = (t) => {
  const c = PALETTE.pierreGrise;
  moellon(t, points(-0.2, -0.1, -0.12, -0.34, 0.1, -0.42, 0.28, -0.26, 0.27, 0, 0.02, 0.1), { x: 0.02, y: -0.22 }, varierDe(c, 0.7, 0.6, 0.1), 2);
  moellon(t, points(-0.45, 0.2, -0.36, -0.03, -0.12, -0.08, 0.06, 0.1, 0.05, 0.36, -0.2, 0.42, -0.42, 0.38), { x: -0.2, y: 0.08 }, c, 3);
  moellon(t, points(0.03, 0.16, 0.18, -0.02, 0.37, 0, 0.45, 0.2, 0.41, 0.38, 0.2, 0.43, 0.04, 0.37), { x: 0.22, y: 0.12 }, varierDe(c, 0.3, 0.7, 0.12), 4);
};

/** Pierres d'appareil : arêtes vives, faces piquetées. */
const pierreTaillee: Dessin = (t) => {
  const bloc = (x: number, y: number, g: number): void =>
    pave(t, x, y, 0.38, 0.27, 0.11, 0.1, varierDe(PALETTE.pierreClaire, hacher(g), 0.5, 0.08), { graine: g }, (f) => {
      trait(t, [[0.12, 0.16], [0.88, 0.16], [0.88, 0.84], [0.12, 0.84], [0.12, 0.16]].map(([u, v]) => surFace(f.face, u!, v!)), alpha(PALETTE.joint, 0.9));
      if (t.detail) semer(9, g, 0.2, 0.25, 0.8, 0.75, (u, v) => {
        const p = surFace(f.face, u, v);
        trait(t, points(p.x, p.y, p.x + 0.018, p.y - 0.018), alpha(PALETTE.joint, 0.8));
      });
    });
  bloc(-0.45, 0.4, 2);
  bloc(-0.05, 0.4, 5);
  bloc(-0.26, 0.09, 8);
};

const VEINE = '#7f8ba0';
const marbre: Dessin = (t) => {
  // Bloc de carrière : blanc, veiné, un coin éclaté.
  const contour = points(-0.42, -0.08, -0.2, -0.3, 0.12, -0.37, 0.42, -0.25, 0.44, 0.2, 0.17, 0.42, -0.22, 0.4, -0.43, 0.3);
  const coin = { x: 0.13, y: -0.06 };
  forme(t, contour, '#eee9df', { graine: 3 }, () => {
    remplir(t.ctx, [coin, ...points(0.42, -0.25, 0.44, 0.2, 0.17, 0.42)], '#b5b2ba');
    remplir(t.ctx, [...points(-0.42, -0.08, -0.2, -0.3, 0.12, -0.37, 0.42, -0.25), coin], '#fdf9ee');
    for (const v of [ligne(-0.3, -0.2, -0.24, 0.02, -0.08, 0.14, -0.04, 0.42), ligne(-0.24, 0.02, -0.36, 0.12, -0.45, 0.16), ligne(0, -0.36, 0.1, -0.2, 0.3, -0.12, 0.34, 0.1, 0.28, 0.34)]) trait(t, v, VEINE, t.fin * 1.7);
    if (t.detail) for (const v of [ligne(-0.08, 0.14, 0.05, 0.12, 0.16, 0.2), ligne(-0.12, -0.32, -0.08, -0.2, 0.02, -0.12)]) trait(t, v, alpha(VEINE, 0.7));
    trait(t, [{ x: -0.42, y: -0.08 }, coin, { x: 0.42, y: -0.25 }], alpha(PALETTE.encre, 0.7));
    trait(t, [coin, { x: 0.17, y: 0.42 }], alpha(PALETTE.encre, 0.7));
  });
};

const marbrePoli: Dessin = (t) => {
  // Dalle mince posée sur la pointe, bord mouluré, reflets.
  const d = points(0, -0.32, 0.45, -0.04, 0, 0.24, -0.45, -0.04);
  forme(t, points(-0.45, -0.04, 0, 0.24, 0.45, -0.04, 0.45, 0.08, 0, 0.37, -0.45, 0.08), '#a7a3ae', { graine: 2 }, () => remplir(t.ctx, points(-0.5, -0.08, 0, 0.23, 0, 0.42, -0.5, 0.12), '#d5cfca'));
  trait(t, points(0, 0.24, 0, 0.36));
  forme(t, d, '#f6f1e7', { graine: 4 }, () => {
    trait(t, ligne(-0.26, -0.18, -0.1, -0.1, -0.06, 0.04, 0.12, 0.2), VEINE, t.fin * 1.5);
    trait(t, ligne(-0.1, -0.1, 0.1, -0.12, 0.2, -0.24), VEINE);
    remplir(t.ctx, points(0.12, -0.3, 0.22, -0.3, -0.1, 0.24, -0.2, 0.24), alpha('#ffffff', 0.75));
    remplir(t.ctx, points(0.27, -0.3, 0.31, -0.3, 0, 0.24, -0.04, 0.24), alpha('#ffffff', 0.75));
    trait(t, points(0, -0.265, 0.36, -0.04, 0, 0.185, -0.36, -0.04, 0, -0.265), alpha('#b9924a', 0.9));
  });
  etincelle(t, -0.24, -0.27, 0.13);
};

const argile: Dessin = (t) => {
  // Motte de terre mouillée, centrée sur le tour du potier : sillons des doigts, sommet à peine creusé.
  const c = '#bb7355';
  tige(t, points(0, 0.3, 0, 0.4), 0.12, PALETTE.boisFonce);
  forme(t, [...ligne(-0.45, 0.24, 0, 0.13, 0.45, 0.24), ...ligne(0.45, 0.3, 0.25, 0.38, 0, 0.4, -0.25, 0.38, -0.45, 0.3)], assombrir(PALETTE.boisClair, 0.15), { graine: 2 });
  forme(t, rond(0, 0.23, 0.45, 0.115), PALETTE.boisClair, { ep: t.fin * 1.6 });
  forme(t, souple(-0.33, 0.24, -0.33, 0.1, -0.26, -0.08, -0.2, -0.27, -0.11, -0.36, 0.11, -0.36, 0.2, -0.27, 0.26, -0.08, 0.33, 0.1, 0.33, 0.24, 0.15, 0.3, -0.15, 0.3), c, { rond: 0.55, graine: 4 }, () => {
    for (const [y, w] of [[-0.2, 0.23], [-0.05, 0.27], [0.1, 0.34]] as const) {
      trait(t, ligne(-w, y - 0.02, 0, y + 0.055, w, y - 0.02), assombrir(c, 0.42), 0.034);
      trait(t, ligne(-w, y + 0.012, 0, y + 0.088, w, y + 0.012), eclaircir(c, 0.4), 0.018);
    }
  });
  forme(t, rond(0, -0.335, 0.115, 0.04), assombrir(c, 0.35), { ep: t.fin * 1.4 });
};

const sable: Dessin = (t) => {
  const c = '#e6c47c';
  tige(t, points(0.36, -0.42, 0.14, 0.02), 0.045, PALETTE.bois);
  tige(t, points(0.27, -0.455, 0.43, -0.375), 0.045, PALETTE.bois);
  forme(t, tas(0, 0.36, 0.88, 0.5), c, { rond: 0.4, graine: 3 }, () => {
    remplir(t.ctx, souple(0.03, -0.14, 0.17, 0.12, 0.08, 0.42, 0.5, 0.42, 0.4, 0.05), alpha(assombrir(c, 0.4), 0.45));
    for (const [x, y] of [[-0.26, 0.24], [-0.05, 0.1], [0.05, 0.3]] as const) trait(t, ligne(x - 0.1, y + 0.01, x, y - 0.025, x + 0.1, y + 0.01), assombrir(c, 0.35));
    semer(t.detail ? 60 : 22, 5, -0.42, -0.1, 0.42, 0.4, (x, y, h) => point(t, x, y, t.detail ? 0.009 : 0.014, h < 0.5 ? assombrir(c, 0.4) : eclaircir(c, 0.7)));
  });
};

const charbon: Dessin = (t) => {
  const c = '#3b3740';
  moellon(t, points(-0.2, -0.06, -0.14, -0.3, 0.06, -0.38, 0.22, -0.24, 0.2, 0, 0, 0.06), { x: 0, y: -0.2 }, '#46424e', 2);
  moellon(t, points(-0.45, 0.24, -0.38, 0.02, -0.18, -0.08, -0.02, 0.06, -0.06, 0.32, -0.28, 0.39), { x: -0.22, y: 0.09 }, c, 3);
  moellon(t, points(0.08, 0.04, 0.26, -0.07, 0.44, 0.06, 0.45, 0.28, 0.28, 0.38, 0.08, 0.3), { x: 0.26, y: 0.1 }, c, 4);
  moellon(t, points(-0.16, 0.24, -0.04, 0.07, 0.13, 0.12, 0.18, 0.32, 0.04, 0.43, -0.13, 0.39), { x: 0, y: 0.22 }, '#4a4653', 5);
  for (const p of [points(-0.1, -0.27, 0, -0.32), points(-0.34, 0.07, -0.23, 0.01), points(0.19, 0.02, 0.27, -0.02), points(-0.05, 0.16, 0.04, 0.14)]) trait(t, p, '#b9bfd6', t.fin * 1.6);
};

/** Barres longues et sombres, un peu rouillées, en fagot : du fer de forge. */
const fer: Dessin = (t) => {
  const c = '#66656f';
  // Les bouts forment un triangle : deux barres au sol, une posée dessus.
  for (const [i, [x, y]] of ([[-0.4, 0.27], [-0.21, 0.4], [-0.33, 0.13]] as const).entries()) {
    pave(t, x, y, 0.16, 0.15, 0.46, 0.34, i === 2 ? eclaircir(c, 0.12) : c, { graine: i + 2 }, (f) => {
      remplir(t.ctx, f.face, eclaircir(c, 0.3));
      for (const u of [0.3, 0.68]) {
        const p = surFace(f.dessus, 0.35 + u * 0.3, u);
        remplir(t.ctx, rond(p.x, p.y, 0.05, 0.02, i, 0.1, -0.6), alpha('#a5532f', 0.7));
      }
    });
  }
};

const cuivre: Dessin = (t) => {
  const c = t.metal('#cb7440');
  const g = { dx: 0.14, dy: 0.12 };
  lingot(t, -0.25, 0.37, 0.4, 0.2, c, { graine: 2, ...g });
  lingot(t, 0.145, 0.37, 0.4, 0.2, c, { graine: 3, ...g });
  lingot(t, -0.05, 0.08, 0.4, 0.2, t.metal('#d98450'), { graine: 4, ...g }, (f) => {
    const p = surFace(f.face, 0.3, 0.5);
    remplir(t.ctx, rond(p.x, p.y, 0.05, 0.03, 2, 0.15), alpha('#5fa08c', 0.75));
  });
};

const argent: Dessin = (t) => {
  const c = t.metal('#d3dbe6', 0.4);
  const reflet = (f: { face: Vec[] }): void => remplir(t.ctx, [surFace(f.face, 0.2, 0), surFace(f.face, 0.36, 0), surFace(f.face, 0.26, 1), surFace(f.face, 0.1, 1)], alpha('#ffffff', 0.85));
  lingot(t, -0.08, 0.37, 0.62, 0.23, c, { graine: 2, dx: 0.17, dy: 0.17 }, reflet);
  poser(t, 0.02, -0.02, -0.16, 1, () => lingot(t, -0.05, 0, 0.56, 0.2, c, { graine: 5, dx: 0.17, dy: 0.15 }, reflet));
  etincelle(t, 0.3, -0.3, 0.15);
};

/** Étain : un seul lingot plat, gris chaud, frappé d'une rose. */
const etain: Dessin = (t) => {
  const c = '#aba596';
  lingot(t, -0.07, 0.34, 0.72, 0.2, c, { graine: 3, dx: 0.16, dy: 0.42 }, (f) => {
    const p = surFace(f.dessus, 0.5, 0.5);
    remplir(t.ctx, rond(p.x, p.y, 0.17, 0.125), assombrir(c, 0.1));
    trait(t, [...rond(p.x, p.y, 0.17, 0.125), { x: p.x + 0.17, y: p.y }], assombrir(c, 0.6), t.fin * 1.3);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566 - 1.57;
      remplir(t.ctx, rond(p.x + Math.cos(a) * 0.075, p.y + Math.sin(a) * 0.055, 0.042, 0.032), eclaircir(c, 0.55));
      trait(t, rond(p.x + Math.cos(a) * 0.075, p.y + Math.sin(a) * 0.055, 0.042, 0.032), assombrir(c, 0.6), t.fin * 0.8);
    }
    point(t, p.x, p.y, 0.028, assombrir(c, 0.55));
  });
};

/** Plomb : saumon bas, bleu sombre et mat, et le fil à plomb du maçon qui en porte le nom. */
const plomb: Dessin = (t) => {
  const c = '#56637f';
  lingot(t, -0.09, 0.3, 0.7, 0.26, c, { graine: 4, dx: 0.2, dy: 0.24 }, (f) => {
    semer(t.detail ? 12 : 5, 4, 0.1, 0.15, 0.5, 0.85, (u, v) => {
      const p = surFace(f.face, u, v);
      point(t, p.x, p.y, 0.013, assombrir(c, 0.45));
    });
    trait(t, [surFace(f.dessus, 0.12, 0.35), surFace(f.dessus, 0.6, 0.35)], eclaircir(c, 0.55), 0.028);
  });
  trait(t, ligne(0.23, 0.06, 0.24, -0.16, 0.2, -0.42), PALETTE.encre, 0.03 + t.fin);
  trait(t, ligne(0.23, 0.06, 0.24, -0.16, 0.2, -0.42), '#e0cd9a', 0.02);
  forme(t, [...ligne(0.18, 0.04, 0.12, 0.12, 0.1, 0.22, 0.14, 0.31), ...points(0.23, 0.46), ...ligne(0.32, 0.31, 0.36, 0.22, 0.34, 0.12, 0.28, 0.04)], '#7483a1', { rond: 0.6, graine: 3 }, () => trait(t, ligne(0.08, 0.2, 0.23, 0.24, 0.38, 0.2), assombrir(c, 0.45)));
};

const or: Dessin = (t) => {
  const c = t.metal(PALETTE.or);
  const pepite = (p: Vec[], x: number, y: number, r: number, g: number): void =>
    forme(t, p, c, { rond: 0.65, graine: g }, () => {
      remplir(t.ctx, rond(x + r * 0.3, y + r * 0.35, r * 0.6, r * 0.4, g, 0.12), alpha(assombrir(c, 0.35), 0.5));
      remplir(t.ctx, rond(x - r * 0.3, y - r * 0.35, r * 0.42, r * 0.28, g, 0.12, -0.5), eclaircir(c, 0.7));
      trait(t, ligne(x - r * 0.1, y + r * 0.1, x + r * 0.25, y - r * 0.1, x + r * 0.5, y - r * 0.5), alpha(assombrir(c, 0.55), 0.8));
    });
  pepite(souple(-0.22, -0.02, -0.25, -0.2, -0.08, -0.34, 0.12, -0.3, 0.25, -0.16, 0.2, 0.02, 0, 0.08), 0, -0.14, 0.24, 2);
  pepite(souple(-0.44, 0.24, -0.4, 0.04, -0.24, -0.02, -0.06, 0.06, -0.02, 0.24, -0.14, 0.38, -0.34, 0.38), -0.23, 0.18, 0.21, 3);
  pepite(souple(0, 0.28, 0.02, 0.08, 0.2, 0, 0.38, 0.06, 0.44, 0.24, 0.34, 0.38, 0.12, 0.4), 0.22, 0.2, 0.22, 4);
  etincelle(t, 0.27, -0.3, 0.14);
};

const lapis: Dessin = (t) => {
  // Galet poli bleu outremer, semé de pyrite, une veine blanche.
  const c = '#2549a8';
  forme(t, souple(-0.4, 0.12, -0.36, -0.14, -0.16, -0.32, 0.14, -0.34, 0.37, -0.16, 0.42, 0.12, 0.26, 0.32, -0.04, 0.37, -0.3, 0.3), c, { rond: 0.6, graine: 4 }, () => {
    remplir(t.ctx, souple(-0.4, 0.2, -0.1, 0.08, 0.2, 0.18, 0.45, 0.08, 0.45, 0.4, -0.3, 0.4), alpha('#142a72', 0.55));
    trait(t, ligne(0.12, -0.36, 0.06, -0.14, 0.2, 0.06, 0.16, 0.36), alpha('#cfdcf5', 0.85), 0.026);
    const o = t.metal('#f0c552');
    semer(t.detail ? 24 : 12, 21, -0.34, -0.28, 0.36, 0.32, (x, y, h) => point(t, x, y, (t.detail ? 0.012 : 0.02) + h * 0.012, o));
    remplir(t.ctx, rond(-0.17, -0.17, 0.12, 0.05, 2, 0.05, -0.6), alpha('#e4ecff', 0.75));
  });
};

const emeraude: Dessin = (t) => {
  // Taille à degrés : octogone allongé.
  const oct = (k: number): Vec[] => points(-0.2, -0.42, 0.2, -0.42, 0.34, -0.28, 0.34, 0.28, 0.2, 0.42, -0.2, 0.42, -0.34, 0.28, -0.34, -0.28).map((p) => ({ x: p.x * k, y: p.y * (k + (1 - k) * 0.12) }));
  const [a, b, d] = [oct(1), oct(0.76), oct(0.48)];
  const c = '#1f9a5b';
  const anneau = (ext: Vec[], int: Vec[], force: number): void => ext.forEach((p, i) => {
    const j = (i + 1) % 8;
    const l = [0.9, 0.05, -0.55, -0.8, -1, -0.25, 0.35, 0.75][i]! * force;
    remplir(t.ctx, [p, ext[j]!, int[j]!, int[i]!], l > 0 ? eclaircir(c, l * 0.6) : assombrir(c, -l * 0.6));
    trait(t, [p, int[i]!], alpha(PALETTE.encre, 0.45));
  });
  forme(t, a, c, { graine: 2 }, () => {
    anneau(a, b, 1);
    anneau(b, d, 0.6);
    remplir(t.ctx, d, '#3fc47c');
    remplir(t.ctx, points(-0.17, -0.22, 0.05, -0.22, -0.17, 0.08), alpha('#ecfff0', 0.8));
    for (const q of [b, d]) trait(t, [...q, q[0]!], alpha(PALETTE.encre, 0.55));
  });
};

const diamant: Dessin = (t) => {
  // Brillant vu de profil : table, couronne, culasse en pointe.
  const c = '#cfe9f5';
  const contour = points(-0.26, -0.3, 0.26, -0.3, 0.44, -0.08, 0, 0.41, -0.44, -0.08);
  forme(t, contour, c, { graine: 2 }, () => {
    const f = (couleur: string, ...n: number[]): void => remplir(t.ctx, points(...n), couleur);
    f('#ffffff', -0.26, -0.3, -0.17, -0.08, -0.44, -0.08);
    f('#e9f7fc', -0.26, -0.3, 0, -0.3, -0.17, -0.08);
    f('#b6dcee', 0, -0.3, 0.17, -0.08, -0.17, -0.08);
    f('#f4fbff', 0, -0.3, 0.26, -0.3, 0.17, -0.08);
    f('#93c3dd', 0.26, -0.3, 0.44, -0.08, 0.17, -0.08);
    f('#e2f3fb', -0.44, -0.08, -0.17, -0.08, 0, 0.41);
    f('#a9d3e8', -0.17, -0.08, 0.17, -0.08, 0, 0.41);
    f('#7aabcb', 0.17, -0.08, 0.44, -0.08, 0, 0.41);
    const e = alpha('#35506e', 0.8);
    trait(t, points(-0.44, -0.08, 0.44, -0.08), e);
    trait(t, points(-0.26, -0.3, -0.17, -0.08, 0, -0.3, 0.17, -0.08, 0.26, -0.3), e);
    trait(t, points(-0.17, -0.08, 0, 0.41, 0.17, -0.08), e);
  });
  etincelle(t, 0.31, -0.31, 0.14);
};

/** Ardoises minces en pile décalée, une dressée contre la pile. */
const ardoise: Dessin = (t) => {
  const c = '#4d6078';
  for (let i = 0; i < 5; i++) pave(t, -0.43 + 0.03 * hacher(i, 7), 0.38 - i * 0.075, 0.58, 0.05, 0.22, 0.19, varierDe(c, hacher(i, 3), 0.4, 0.16), { graine: i + 2, ep: t.ep * 0.75 }, i < 4 ? undefined : (f) => {
    for (const [u, v] of [[0.2, 0.75], [0.8, 0.75]] as const) {
      const p = surFace(f.dessus, u, v);
      point(t, p.x, p.y, 0.017, PALETTE.encre);
    }
    trait(t, [surFace(f.dessus, 0.15, 0.3), surFace(f.dessus, 0.5, 0.42), surFace(f.dessus, 0.85, 0.3)], alpha('#a9bdd2', 0.8));
  });
  poser(t, 0.12, -0.17, 0.14, 1, () =>
    forme(t, points(-0.17, -0.25, 0.17, -0.25, 0.17, 0.12, 0.1, 0.2, -0.1, 0.2, -0.17, 0.12), eclaircir(c, 0.12), { arete: 0.9, graine: 8 }, () => {
      for (const y of [-0.05, 0.05]) trait(t, ligne(-0.13, y - 0.02, 0.02, y + 0.03 - y * 0.8, 0.09, y - 0.05), alpha('#a9bdd2', 0.55));
      for (const x of [-0.08, 0.08]) point(t, x, -0.18, 0.02, PALETTE.encre);
    }));
};

const briques: Dessin = (t) => {
  const b = (x: number, y: number, g: number): void => pave(t, x, y, 0.36, 0.17, 0.13, 0.11, varierDe('#b95a3e', hacher(g, 2), hacher(g, 3), 0.16), { graine: g, ep: t.ep * 0.9 }, (f) => {
    if (t.detail) semer(8, g, 0.08, 0.15, 0.92, 0.85, (u, v) => {
      const p = surFace(f.face, u, v);
      point(t, p.x, p.y, 0.008, alpha(PALETTE.encre, 0.5));
    });
  });
  b(-0.44, 0.4, 2);
  b(-0.05, 0.4, 3);
  b(-0.25, 0.21, 4);
  b(-0.44, 0.02, 5);
  b(-0.05, 0.02, 6);
};

/** Tuiles canal emboîtées : une rangée d'arches rouges qui fuit vers le fond. */
const tuiles: Dessin = (t) => {
  for (let i = 3; i >= 0; i--) {
    const [x, y] = [-0.19 + i * 0.1, 0.38 - i * 0.12];
    const c = varierDe('#cc6242', hacher(i, 9), hacher(i, 8), 0.12);
    const arc = (r: number, dx = 0, dy = 0): Vec[] => Array.from({ length: 13 }, (_, j) => ({ x: x + dx - Math.cos((j / 12) * Math.PI) * r, y: y + dy - Math.sin((j / 12) * Math.PI) * r }));
    // Le dos de la tuile, du bord avant au bord arrière.
    const [dx, dy] = [0.13, -0.156];
    const dos = [arc(0.25)[0]!, ...arc(0.25).slice(0, 5), ...arc(0.25, dx, dy).slice(4), arc(0.25)[12]!];
    forme(t, dos, assombrir(c, 0.1), { graine: i }, () => trait(t, points(x - 0.14, y - 0.24, x - 0.14 + dx, y - 0.24 + dy), alpha(PALETTE.jour, 0.5), 0.05));
    if (i === 0) forme(t, arc(0.17), assombrir(c, 0.75), { ep: t.fin });
    forme(t, [...arc(0.25), ...arc(0.17).reverse()], eclaircir(c, 0.2), { graine: i + 3 });
  }
};

const verre: Dessin = (t) => {
  const vitre = (dx: number, dy: number, g: number): void => {
    const p = points(-0.28 + dx, -0.24 + dy, 0.2 + dx, -0.36 + dy, 0.2 + dx, 0.24 + dy, -0.28 + dx, 0.36 + dy);
    remplir(t.ctx, p.map((q) => ({ x: q.x + 0.035, y: q.y + 0.02 })), '#4d9a93');
    forme(t, p, alpha('#bfe6e0', 0.88), { graine: g, encre: '#1f4a4c' }, () => {
      remplir(t.ctx, points(-0.3 + dx, 0.02 + dy, 0.06 + dx, -0.4 + dy, 0.18 + dx, -0.4 + dy, -0.3 + dx, 0.17 + dy), alpha('#ffffff', 0.85));
      remplir(t.ctx, points(-0.22 + dx, 0.4 + dy, 0.22 + dx, -0.14 + dy, 0.22 + dx, -0.06 + dy, -0.15 + dx, 0.4 + dy), alpha('#ffffff', 0.7));
    });
  };
  vitre(0.19, -0.06, 2);
  vitre(-0.1, 0.06, 3);
};

const clous: Dessin = (t) => {
  const c = '#8b8a95';
  const clou = (x: number, y: number, a: number, l: number, g: number): void => poser(t, x, y, a, 1, () => {
    forme(t, points(-0.05, -l / 2, 0.05, -l / 2, 0.04, l * 0.25, 0, l / 2, -0.04, l * 0.25), c, { graine: g }, () => remplir(t.ctx, points(0.004, -l, 0.05, -l, 0.05, l, 0.004, l), assombrir(c, 0.45)));
    forme(t, souple(-0.12, -l / 2, -0.065, -l / 2 - 0.075, 0.065, -l / 2 - 0.075, 0.12, -l / 2, 0, -l / 2 + 0.045), eclaircir(c, 0.25), { arete: 0.7, graine: g });
  });
  clou(0.2, 0.0, 0.5, 0.68, 2);
  clou(-0.22, 0.02, -0.42, 0.68, 3);
  clou(0, 0.04, 0.06, 0.72, 4);
};

const chaux: Dessin = (t) => {
  // Poudre blanche et truelle plantée : c'est le sac du maçon.
  sacOuvert(t, '#b3a896', '#f5f3ec', () => {
    remplir(t.ctx, souple(0.02, -0.26, 0.1, -0.12, 0.05, 0, 0.3, 0, 0.28, -0.2), alpha('#9c9aa8', 0.5));
  });
  poser(t, 0.07, -0.25, 0.5, 1, () => {
    forme(t, points(-0.09, -0.02, 0.09, -0.02, 0.05, 0.12, 0, 0.17, -0.05, 0.12), '#9b9ba6', { arete: 0.8 });
    tige(t, points(0, -0.02, 0, -0.08), 0.022, PALETTE.fer);
    tige(t, points(0, -0.1, 0, -0.2), 0.06, PALETTE.bois);
  });
};

/** Bronze : deux lingots dorés et une clochette, ce qu'on en fond de plus connu. */
const bronze: Dessin = (t) => {
  const c = t.metal('#b98235');
  const g = { dx: 0.14, dy: 0.12 };
  lingot(t, -0.27, 0.38, 0.4, 0.2, c, { graine: 2, ...g });
  lingot(t, 0.13, 0.38, 0.4, 0.2, c, { graine: 3, ...g });
  tige(t, points(-0.03, -0.42, -0.03, -0.32), 0.05, assombrir(c, 0.2));
  forme(t, souple(-0.03, -0.36, 0.08, -0.32, 0.12, -0.16, 0.2, 0.05, -0.03, 0.1, -0.26, 0.05, -0.18, -0.16, -0.14, -0.32), eclaircir(c, 0.12), { rond: 0.5, graine: 4 }, () => {
    trait(t, ligne(-0.24, -0.04, -0.03, 0.01, 0.18, -0.04), assombrir(c, 0.45));
    remplir(t.ctx, souple(-0.12, -0.26, -0.07, -0.28, -0.1, -0.08, -0.15, -0.07), alpha('#ffffff', 0.5));
  });
};

/** Acier : barres claires et droites, sans rouille, liées d'une bague. */
const acier: Dessin = (t) => {
  const c = '#8e9db1';
  for (const [i, [x, y]] of ([[-0.41, 0.36], [-0.22, 0.4], [-0.32, 0.2]] as const).entries()) {
    pave(t, x, y, 0.17, 0.13, 0.5, 0.42, i === 2 ? eclaircir(c, 0.2) : c, { graine: i + 5 }, (f) => {
      remplir(t.ctx, f.face, eclaircir(c, 0.45));
      trait(t, [surFace(f.dessus, 0.28, 0), surFace(f.dessus, 0.28, 1)], alpha('#ffffff', 0.85), t.fin * 1.8);
    });
  }
  etincelle(t, 0.2, -0.24, 0.13);
};

/** Grès : deux blocs roses, en lits de sable superposés. */
const gres: Dessin = (t) => {
  const c = '#c58466';
  const bloc = (x: number, y: number, l: number, h: number, g: number): void => pave(t, x, y, l, h, 0.18, 0.15, varierDe(c, hacher(g), 0.5, 0.1), { graine: g }, (f) => {
    for (const [i, v] of [0.22, 0.45, 0.72].entries()) trait(t, [surFace(f.face, 0, v), surFace(f.face, 0.5, v + 0.06), surFace(f.face, 1, v - 0.02)], i === 1 ? eclaircir(c, 0.45) : assombrir(c, 0.3), t.fin * 1.8);
    if (t.detail) semer(16, g, 0.05, 0.08, 0.95, 0.92, (u, v) => {
      const p = surFace(f.face, u, v);
      point(t, p.x, p.y, 0.009, assombrir(c, 0.4));
    });
  });
  bloc(-0.44, 0.4, 0.68, 0.34, 3);
  bloc(-0.32, 0.04, 0.5, 0.28, 6);
};

/** Calcaire : un bloc crème à moitié taillé, avec une coquille prise dans la pierre. */
const calcaire: Dessin = (t) => {
  const c = '#e3d3a6';
  pave(t, -0.44, 0.4, 0.64, 0.52, 0.23, 0.2, c, { graine: 4 }, (f) => {
    const p = surFace(f.face, 0.42, 0.55);
    for (const r of [0.13, 0.085, 0.04]) trait(t, [...rond(p.x + 0.13 - r, p.y, r, r * 0.85), { x: p.x + 0.13, y: p.y }], assombrir(c, 0.42), t.fin * 1.5);
    for (const v of [0.12, 0.9]) trait(t, [surFace(f.face, 0.04, v), surFace(f.face, 0.96, v)], assombrir(c, 0.25));
  });
  moellon(t, points(0.12, 0.3, 0.24, 0.18, 0.42, 0.22, 0.45, 0.38, 0.3, 0.44, 0.14, 0.42), { x: 0.28, y: 0.3 }, varierDe(c, 0.3, 0.5, 0.1), 7);
};

/** Minerai de légende : une roche sombre où court une veine de métal. */
const mineraiLegende = (roche: string, veine: string): Dessin => (t) => {
  moellon(t, points(-0.44, 0.1, -0.3, -0.24, -0.02, -0.4, 0.28, -0.3, 0.44, 0.02, 0.38, 0.32, 0.06, 0.42, -0.32, 0.36), { x: 0.02, y: 0 }, roche, 5);
  for (const v of [ligne(-0.34, 0.2, -0.16, 0.02, 0.04, -0.02, 0.26, -0.22), ligne(-0.02, 0, 0.12, 0.16, 0.3, 0.2)]) {
    trait(t, v, assombrir(veine, 0.4), 0.075);
    trait(t, v, veine, 0.042);
  }
  etincelle(t, 0.2, -0.17, 0.1);
};
const mineraiMithril = mineraiLegende('#6c7078', '#e6f1f0');
const mineraiRunite = mineraiLegende('#55525c', '#5f8fd0');

/** Mithril : un lingot mince et clair, posé sur un autre. */
const mithril: Dessin = (t) => {
  const c = t.metal('#dcebea', 0.4);
  const reflet = (f: { face: Vec[]; dessus: Vec[] }): void => remplir(t.ctx, [surFace(f.dessus, 0.15, 0), surFace(f.dessus, 0.4, 0), surFace(f.dessus, 0.3, 1), surFace(f.dessus, 0.05, 1)], alpha('#ffffff', 0.9));
  lingot(t, -0.09, 0.36, 0.7, 0.16, c, { graine: 3, dx: 0.17, dy: 0.24 }, reflet);
  poser(t, 0, 0.02, 0.12, 1, () => lingot(t, -0.05, 0, 0.62, 0.14, c, { graine: 6, dx: 0.16, dy: 0.22 }, reflet));
  etincelle(t, 0.28, -0.28, 0.16);
};

/** Runite : un lingot épais, presque noir, aux arêtes bleues. */
const runite: Dessin = (t) => {
  const c = t.metal('#3f4a66');
  lingot(t, -0.09, 0.38, 0.72, 0.36, c, { graine: 4, dx: 0.18, dy: 0.34 }, (f) => {
    remplir(t.ctx, [surFace(f.dessus, 0.1, 0), surFace(f.dessus, 0.35, 0), surFace(f.dessus, 0.6, 1), surFace(f.dessus, 0.35, 1)], alpha('#7fb2ee', 0.75));
    trait(t, [surFace(f.face, 0.08, 0.12), surFace(f.face, 0.92, 0.12)], '#7fb2ee', t.fin * 2);
  });
  etincelle(t, 0.3, -0.22, 0.12);
};

export const MATIERES = {
  bois, pierre, argile, sable, charbon, fer, cuivre, argent, or, marbre, lapis_lazuli: lapis, emeraude, diamant, plomb, etain, ardoise,
  bois_precieux: boisPrecieux, planches, briques, tuiles, verre, pierre_taillee: pierreTaillee, marbre_poli: marbrePoli, clous, chaux,
  bronze, acier, gres, calcaire,
  minerai_mithril: mineraiMithril, minerai_runite: mineraiRunite, mithril, runite,
};
