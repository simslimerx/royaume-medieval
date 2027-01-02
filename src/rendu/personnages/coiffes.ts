import type { Apparence } from './apparence';
import { ENCRE, M, type P, type Pinceau, aplat, dans, miroir, ombrePropre, ourlet, piece, plaque, points, rond, traits } from './pinceaux';
import type { Coiffe } from './roles';

/** La tête : ce qu'on voit le plus du dessus. Visage vers +x ; le crâne fait 0,21 m sur 0,18. */

const VISAGE = rond(0.014, 0, 0.106, 0.09);
const JOUES = 'rgba(200,90,70,0.28)';

/** Demi-contours de chevelure, de l'avant vers l'arrière. */
const CHEVEUX: Readonly<Record<string, readonly P[]>> = {
  court: miroir([[0.066, 0], [0.074, 0.05], [0.045, 0.1], [-0.03, 0.112], [-0.1, 0.08], [-0.128, 0.03], [-0.128, 0]]),
  'mi-long': miroir([[0.062, 0], [0.07, 0.05], [0.05, 0.112], [-0.03, 0.132], [-0.12, 0.112], [-0.168, 0.05], [-0.16, 0]]),
  long: miroir([[0.06, 0], [0.068, 0.05], [0.04, 0.115], [-0.04, 0.13], [-0.14, 0.125], [-0.24, 0.09], [-0.275, 0.03], [-0.262, 0]]),
};
/** Mèches qui partent du sommet du crâne. */
const MECHES: readonly (readonly number[])[] = [
  [-0.01, 0.01, 0.03, 0.03, 0.05, 0.06], [-0.02, 0.012, 0, 0.06, 0.01, 0.092], [-0.03, 0.01, -0.05, 0.05, -0.06, 0.082], [-0.035, 0, -0.08, 0.02, -0.105, 0.03],
  [-0.01, -0.01, 0.03, -0.03, 0.05, -0.06], [-0.02, -0.012, 0, -0.06, 0.01, -0.092], [-0.03, -0.01, -0.05, -0.05, -0.06, -0.082], [-0.035, 0, -0.08, -0.02, -0.105, -0.03],
];
const LONGUES: readonly (readonly number[])[] = [[-0.09, 0.04, -0.17, 0.06, -0.22, 0.05], [-0.09, -0.04, -0.17, -0.06, -0.22, -0.05], [-0.1, 0, -0.18, 0.01, -0.245, 0]];

/** Ce qui pend sous la tête, sur les épaules : barbe, tresse, cheveux longs. */
export function criniere(b: Pinceau, a: Apparence, coiffe: Coiffe): void {
  const c = a.cheveux;
  if (a.barbe) {
    const l = a.barbe === 2 ? 0.215 : 0.152;
    piece(b, [[l, 0], [l - 0.03, 0.05], [0.07, 0.085], [0.02, 0.07], [0.02, -0.07], [0.07, -0.085], [l - 0.03, -0.05]], c, 0.7);
    if (b.net) traits(b, [[0.1, 0.03, l - 0.03, 0.02], [0.1, -0.03, l - 0.03, -0.02], [0.11, 0, l - 0.015, 0]], c.t, 0.009);
  }
  if (coiffe === 'capuchon' || coiffe === 'voile' || coiffe === 'cornette' || coiffe === 'heaume') return;
  if (a.coupe === 'long') {
    piece(b, CHEVEUX.long!, c, 0.8);
    traits(b, LONGUES, c.t, 0.011);
  } else if (a.coupe === 'tresse') {
    const y = a.graine % 2 ? 0.045 : -0.045;
    for (let i = 3; i >= 0; i--) piece(b, rond(-0.13 - i * 0.052, y * (0.4 + i * 0.35), 0.04, 0.034 - i * 0.003), c, 1, b.ep * 0.85);
    points(b, [[-0.325, y * 1.55]], 0.021, a.ruban.m);
  } else if (a.coupe === 'chignon') piece(b, rond(-0.135, 0, 0.055, 0.062), c, 1);
}

function cranes(b: Pinceau, a: Apparence): void {
  const c = a.cheveux;
  if (a.coupe === 'chauve') {
    points(b, [[-0.02, -0.03]], 0.022, a.peau.a);
    return;
  }
  if (a.coupe === 'tonsure' || a.coupe === 'degarni') {
    // Une couronne de cheveux autour du crâne nu.
    piece(b, CHEVEUX.court!, c, 0.8);
    if (a.coupe === 'tonsure') return piece(b, rond(-0.02, 0, 0.068, 0.066), a.peau, 1, b.ep * 0.5);
    aplat(b, [[0.1, 0], [0.085, 0.05], [0.03, 0.068], [-0.05, 0.05], [-0.072, 0], [-0.05, -0.05], [0.03, -0.068], [0.085, -0.05]], a.peau.m);
    return points(b, [[0, -0.02]], 0.026, a.peau.a);
  }
  piece(b, a.coupe === 'mi-long' ? CHEVEUX['mi-long']! : CHEVEUX.court!, c, 0.85);
  traits(b, MECHES, c.t, 0.009);
  if (b.fin) traits(b, MECHES.map((m) => m.map((v, i) => (i % 2 ? v + 0.013 : v))), c.a, 0.006);
}

/** Bord et calotte : tous les chapeaux à bord. */
function chapeau(b: Pinceau, a: Apparence, rx: number, ry: number, r: number): void {
  piece(b, rond(-0.005, 0, rx, ry, 0, 11), a.coiffeT, 0.45);
  ombrePropre(b, rond(-0.005, 0, r + 0.008), 0.022);
  piece(b, rond(-0.005, 0, r + (a.foulard ? 0.024 : 0.012)), a.ruban, 0.3, b.ep * 0.6);
  piece(b, rond(-0.005, 0, r - 0.006), a.coiffeT, 1, b.ep * 0.4);
}

function plumet(b: Pinceau, a: Apparence): void {
  dans(b, 0.0, -0.09, 0, () => {
    piece(b, [[0.03, 0], [-0.03, -0.045], [-0.14, -0.065], [-0.25, -0.035], [-0.27, 0.015], [-0.16, 0.005], [-0.04, 0.025]], a.ruban, 0.8, b.ep * 0.8);
    traits(b, [[0.02, -0.005, -0.12, -0.045, -0.25, 0]], a.ruban.t, 0.01);
    if (b.net) traits(b, [[-0.08, -0.03, -0.11, -0.05], [-0.13, -0.032, -0.165, -0.052], [-0.18, -0.022, -0.215, -0.038]], a.ruban.t, 0.008);
  });
}

const DESSUS: Readonly<Record<Coiffe, (b: Pinceau, a: Apparence) => void>> = {
  aucune: cranes,
  bonnet(b, a) {
    piece(b, rond(-0.018, 0, 0.114, 0.112), a.coiffeT, 0.95);
    // Le revers, puis les côtes, et la pointe qui retombe.
    ourlet(b, rond(-0.018, 0, 0.098, 0.096), a.coiffeT.a, 0.02);
    ourlet(b, rond(-0.018, 0, 0.084, 0.082), a.coiffeT.t, 0.009);
    if (b.net) traits(b, [[0.02, 0.03, 0.045, 0.05], [-0.02, 0.04, -0.02, 0.07], [-0.06, 0.03, -0.085, 0.05], [0.02, -0.03, 0.045, -0.05], [-0.02, -0.04, -0.02, -0.07], [-0.06, -0.03, -0.085, -0.05]], a.coiffeT.t, 0.009);
    piece(b, [[-0.01, 0.01], [-0.06, 0.05], [-0.13, 0.055], [-0.15, 0.025], [-0.08, 0], [-0.03, -0.03]], a.coiffeT, 0.8, b.ep * 0.7);
  },
  capuchon(b, a) {
    const c = a.coiffeT;
    piece(b, miroir([[0.078, 0], [0.085, 0.06], [0.05, 0.115], [-0.04, 0.122], [-0.12, 0.075], [-0.21, 0.02], [-0.225, 0]]), c, 0.85);
    aplat(b, miroir([[0.125, 0], [0.11, 0.048], [0.062, 0.07], [0.045, 0]]), a.peau.m);
    ourlet(b, miroir([[0.075, 0], [0.09, 0.05], [0.075, 0.078], [0.05, 0.06], [0.045, 0]]), c.t, 0.012);
    traits(b, [[0.04, 0, -0.08, 0.012, -0.2, 0], [0.02, 0.05, -0.05, 0.075, -0.12, 0.045], [0.02, -0.05, -0.05, -0.075, -0.12, -0.045]], c.t, 0.01);
  },
  paille(b, a) {
    const c = a.coiffeT;
    piece(b, rond(-0.005, 0, 0.2, 0.19, 0, 12), c, 0.4);
    ourlet(b, rond(-0.005, 0, 0.172, 0.163, 0, 12), c.t, 0.008);
    ourlet(b, rond(-0.005, 0, 0.143, 0.137, 0, 12), c.t, 0.008);
    if (b.net) {
      const l: number[][] = [];
      for (let i = 0; i < 20; i++) {
        const u = i * 0.314 + 0.1;
        l.push([Math.cos(u) * 0.125, Math.sin(u) * 0.12, Math.cos(u + 0.1) * 0.19, Math.sin(u + 0.1) * 0.18]);
      }
      traits(b, l, c.t, 0.007);
      // Deux brins rebelles au bord.
      traits(b, [[-0.17, 0.08, -0.215, 0.09], [0.05, -0.18, 0.06, -0.212], [0.12, 0.14, 0.145, 0.165]], c.m, 0.01);
    }
    ombrePropre(b, rond(-0.005, 0, 0.1), 0.022);
    piece(b, rond(-0.005, 0, 0.105), a.ruban, 0.3, b.ep * 0.6);
    piece(b, rond(-0.005, 0, 0.082), c, 1, 0);
    ourlet(b, rond(-0.005, 0, 0.05), c.t, 0.008);
    if (a.foulard) piece(b, [[-0.09, 0], [-0.16, 0.05], [-0.235, 0.07], [-0.2, 0.02], [-0.24, -0.04], [-0.16, -0.035]], a.ruban, 0.6, b.ep * 0.7);
  },
  coiffe(b, a) {
    // Bonnet de lin noué, bord plissé.
    const c = a.coiffeT;
    piece(b, miroir([[0.07, 0], [0.078, 0.055], [0.05, 0.112], [-0.04, 0.12], [-0.11, 0.085], [-0.15, 0.03], [-0.15, 0]]), c, 0.8);
    traits(b, [[0.05, -0.085, 0.075, 0, 0.05, 0.085], [-0.05, 0.03, -0.09, 0.04, -0.115, 0.03], [-0.05, -0.03, -0.09, -0.04, -0.115, -0.03], [-0.05, 0, -0.12, 0]], c.t, 0.01);
    if (b.net) traits(b, [[0.058, 0.02, 0.078, 0.022], [0.056, 0.05, 0.075, 0.055], [0.058, -0.02, 0.078, -0.022], [0.056, -0.05, 0.075, -0.055]], c.t, 0.009);
    piece(b, [[-0.13, 0], [-0.19, 0.045], [-0.2, 0.02], [-0.165, 0], [-0.2, -0.02], [-0.19, -0.045]], c, 0.4, b.ep * 0.7);
  },
  fichu(b, a) {
    // Carré noué sur la nuque : la pointe descend dans le dos.
    const c = a.coiffeT;
    piece(b, miroir([[0.072, 0], [0.078, 0.055], [0.04, 0.11], [-0.05, 0.12], [-0.13, 0.085], [-0.2, 0.04], [-0.235, 0]]), c, 0.8);
    traits(b, [[0.05, 0.07, -0.03, 0.06, -0.13, 0.02], [0.05, -0.07, -0.03, -0.06, -0.13, -0.02]], c.t, 0.01);
    ourlet(b, miroir([[0.05, 0], [0.056, 0.05], [0.025, 0.09], [-0.05, 0.1], [-0.12, 0.068], [-0.2, 0]]), c.a, 0.011);
    if (b.net) points(b, [[0.02, 0.03], [0.02, -0.035], [-0.04, 0.0], [-0.06, 0.05], [-0.07, -0.05], [-0.12, 0]], 0.009, c.a);
    piece(b, rond(-0.125, 0, 0.024, 0.032), c, 0.8, b.ep * 0.7);
  },
  chaperon(b, a) {
    // Bourrelet roulé, crête d'étoffe et longue pointe qui tombe sur l'épaule.
    const c = a.coiffeT;
    piece(b, [[-0.04, 0.05], [-0.1, 0.12], [-0.22, 0.17], [-0.29, 0.14], [-0.22, 0.1], [-0.12, 0.02]], c, 0.7);
    piece(b, rond(-0.012, 0, 0.135, 0.13), c, 0.8);
    if (b.net) {
      const l: number[][] = [];
      for (let i = 0; i < 9; i++) {
        const u = i * 0.698;
        l.push([Math.cos(u) * 0.075 - 0.012, Math.sin(u) * 0.075, Math.cos(u + 0.3) * 0.125 - 0.012, Math.sin(u + 0.3) * 0.12]);
      }
      traits(b, l, c.t, 0.01);
    }
    piece(b, rond(-0.012, 0, 0.07), c, 0.3, b.ep * 0.6);
    piece(b, [[0.05, -0.02], [0.03, 0.04], [-0.04, 0.075], [-0.09, 0.04], [-0.05, 0.01], [-0.02, -0.04]], c, 0.9, b.ep * 0.7);
  },
  feutre(b, a) {
    chapeau(b, a, 0.185, 0.165, 0.094);
    traits(b, [[0.04, 0, -0.01, 0.014, -0.06, 0]], a.coiffeT.t, 0.013);
  },
  casque(b, a) {
    const c = a.coiffeT;
    piece(b, rond(-0.005, 0, 0.165, 0.155), c, 0.6);
    ombrePropre(b, rond(-0.005, 0, 0.105), 0.016);
    piece(b, rond(-0.005, 0, 0.108, 0.1), c, 1, b.ep * 0.7);
    traits(b, [[0.095, 0, -0.105, 0]], c.a, 0.02);
    points(b, [[0.13, 0.03], [0.13, -0.03], [0.06, 0.12], [0.06, -0.12], [-0.07, 0.115], [-0.07, -0.115], [-0.14, 0.03], [-0.14, -0.03]], 0.0085, ENCRE);
  },
  heaume(b, a) {
    const c = a.coiffeT;
    piece(b, miroir([[0.17, 0], [0.12, 0.055], [0.07, 0.1], [-0.02, 0.118], [-0.1, 0.09], [-0.135, 0.04], [-0.135, 0]]), c, 1);
    traits(b, [[0.06, -0.095, 0.095, 0, 0.06, 0.095]], ENCRE, 0.016);
    traits(b, [[0.105, 0.03, 0.135, 0.02], [0.105, -0.03, 0.135, -0.02], [0.1, 0.055, 0.115, 0.048], [0.1, -0.055, 0.115, -0.048]], ENCRE, 0.012);
    points(b, [[0.045, 0.095], [0.045, -0.095]], 0.014, M.or.c);
    // Le cimier : une crête de plumes couchée vers l'arrière.
    piece(b, [[0.05, 0], [0.01, 0.034], [-0.1, 0.05], [-0.23, 0.045], [-0.3, 0], [-0.23, -0.045], [-0.1, -0.05], [0.01, -0.034]], a.ruban, 0.9);
    traits(b, [[0.03, 0, -0.27, 0], [-0.03, 0.005, -0.07, 0.036], [-0.1, 0.005, -0.15, 0.036], [-0.03, -0.005, -0.07, -0.036], [-0.1, -0.005, -0.15, -0.036], [-0.18, 0.004, -0.22, 0.03], [-0.18, -0.004, -0.22, -0.03]], a.ruban.t, 0.01);
  },
  toque(b, a) {
    // Toile bouffante, en bourrelets.
    const c = a.coiffeT;
    piece(b, [[0.1, -0.02], [0.1, 0.08], [0.0, 0.14], [-0.1, 0.13], [-0.165, 0.05], [-0.165, -0.05], [-0.1, -0.13], [0.0, -0.14], [0.08, -0.1]], c, 0.9);
    traits(b, [[-0.02, 0, 0.03, 0.03, 0.075, 0.035], [-0.03, 0.01, -0.03, 0.06, -0.01, 0.115], [-0.04, 0, -0.08, 0.03, -0.13, 0.055], [-0.04, -0.01, -0.08, -0.04, -0.12, -0.075], [-0.02, -0.01, 0.0, -0.06, 0.02, -0.11]], c.t, 0.012);
  },
  bandeau(b, a) {
    cranes(b, a);
    traits(b, [[0.045, -0.092, 0.085, 0, 0.045, 0.092]], ENCRE, 0.046);
    traits(b, [[0.045, -0.092, 0.085, 0, 0.045, 0.092]], a.coiffeT.m, 0.028);
    piece(b, [[-0.11, 0], [-0.18, 0.05], [-0.2, 0.025], [-0.15, 0], [-0.19, -0.035], [-0.165, -0.045]], a.coiffeT, 0.5, b.ep * 0.8);
  },
  calotte(b, a) {
    cranes(b, a);
    piece(b, rond(-0.022, 0, 0.09, 0.088), a.coiffeT, 1, b.ep * 0.8);
    traits(b, [[0.06, 0, -0.105, 0], [-0.022, -0.08, -0.022, 0.08]], a.coiffeT.t, 0.009);
    points(b, [[-0.022, 0]], 0.014, a.coiffeT.a);
  },
  beret(b, a) {
    const c = a.coiffeT;
    piece(b, [[0.09, -0.06], [0.1, 0.04], [0.04, 0.15], [-0.08, 0.17], [-0.17, 0.09], [-0.165, -0.04], [-0.09, -0.12], [0.03, -0.12]], c, 0.85);
    ourlet(b, rond(-0.02, 0.005, 0.085), c.t, 0.011);
    traits(b, [[-0.06, 0.05, -0.1, 0.1, -0.11, 0.09], [0.02, 0.07, 0.02, 0.11, -0.01, 0.13]], c.t, 0.01);
    if (a.niveau >= 7) points(b, [[0.07, -0.055]], 0.02, M.or.c);
  },
  voile(b, a) {
    const c = a.coiffeT;
    piece(b, miroir([[0.075, 0], [0.08, 0.06], [0.04, 0.12], [-0.07, 0.15], [-0.2, 0.17], [-0.29, 0.11], [-0.27, 0.04], [-0.285, 0]]), c, 0.6);
    traits(b, [[-0.02, 0.05, -0.12, 0.09, -0.25, 0.11], [-0.04, 0, -0.14, 0.012, -0.26, 0], [-0.02, -0.05, -0.12, -0.09, -0.25, -0.11]], c.t, 0.011);
    traits(b, [[0.03, -0.1, 0.068, 0, 0.03, 0.1]], a.galon?.m ?? c.a, 0.024);
    if (a.niveau >= 6) points(b, [[0.05, 0]], 0.014, M.rougeGarde.c);
  },
  touret(b, a) {
    // Coiffe à cornes : deux bourrelets sous une résille d'or, et un voile léger.
    const c = a.coiffeT;
    piece(b, miroir([[-0.03, 0], [-0.04, 0.12], [-0.16, 0.16], [-0.29, 0.09], [-0.27, 0]]), M.lin, 0.5);
    for (const s of [-1, 1]) piece(b, rond(-0.015, s * 0.085, 0.088, 0.075), c, 1);
    piece(b, rond(-0.02, 0, 0.09, 0.06), c, 0.8, 0);
    for (const s of [-1, 1]) {
      traits(b, [[0.05, s * 0.05, -0.07, s * 0.12], [0.045, s * 0.11, -0.08, s * 0.06], [-0.015, s * 0.02, -0.015, s * 0.155]], M.or.c, 0.011);
      points(b, [[-0.015, s * 0.085]], 0.012, '#fff6e0');
    }
    traits(b, [[0.055, -0.07, 0.085, 0, 0.055, 0.07]], M.or.m, 0.022);
    points(b, [[0.075, 0]], 0.016, M.rougeGarde.c);
  },
  couronne(b, a) {
    cranes(b, a);
    piece(b, rond(-0.015, 0, 0.115, 0.11), M.or, 0.3);
    piece(b, rond(-0.015, 0, 0.084, 0.08), a.coiffeT, 1, b.ep * 0.6);
    for (let i = 0; i < 8; i++) {
      const u = i * 0.785;
      const [x, y] = [Math.cos(u) * 0.118 - 0.015, Math.sin(u) * 0.113];
      piece(b, rond(x, y, 0.024, 0.024, u, 6), M.or, 0.8, b.ep * 0.5);
      if (b.net) points(b, [[x, y]], 0.011, i % 2 ? '#c8352c' : '#3f7fd0');
    }
    points(b, [[-0.015, 0]], 0.02, M.or.a);
  },
  filet(b, a) {
    // Grand chapeau pâle et voile de tulle tout autour.
    b.ctx.globalAlpha *= 0.62;
    piece(b, rond(-0.005, 0, 0.235, 0.225, 0, 12), M.lin, 0.2);
    b.ctx.globalAlpha /= 0.62;
    if (b.net) {
      const l: number[][] = [];
      for (let i = 0; i < 26; i++) {
        const u = i * 0.2417;
        l.push([Math.cos(u) * 0.17, Math.sin(u) * 0.165, Math.cos(u + 0.07) * 0.23, Math.sin(u + 0.07) * 0.22]);
      }
      traits(b, l, 'rgba(90,70,60,0.5)', 0.006);
    }
    piece(b, rond(-0.005, 0, 0.17, 0.165, 0, 11), M.paille, 0.4);
    piece(b, rond(-0.005, 0, 0.095), a.tablier ?? M.lin, 0.3, b.ep * 0.6);
    piece(b, rond(-0.005, 0, 0.078), M.paille, 1, 0);
  },
  lampe(b, a) {
    const c = a.coiffeT;
    piece(b, rond(-0.01, 0, 0.128, 0.122), c, 0.9);
    traits(b, [[0.1, 0, -0.13, 0], [-0.01, -0.115, -0.01, 0.115]], c.t, 0.014);
    points(b, [[0.1, 0]], 0.075, 'rgba(255,200,90,0.35)');
    piece(b, rond(0.095, 0, 0.034), M.farine, 0.6, b.ep * 0.7);
    points(b, [[0.095, 0]], 0.019, '#ffb938');
  },
  cornette(b, a) {
    const c = a.coiffeT;
    piece(b, miroir([[0.07, 0], [0.078, 0.06], [0.035, 0.125], [-0.08, 0.16], [-0.22, 0.155], [-0.285, 0.08], [-0.285, 0]]), c, 0.75);
    traits(b, [[-0.04, 0.05, -0.14, 0.09, -0.25, 0.09], [-0.05, 0, -0.27, 0], [-0.04, -0.05, -0.14, -0.09, -0.25, -0.09]], c.t, 0.012);
    traits(b, [[0.03, -0.104, 0.075, 0, 0.03, 0.104]], ENCRE, 0.052);
    traits(b, [[0.03, -0.104, 0.075, 0, 0.03, 0.104]], M.farine.m, 0.036);
  },
  fourree(b, a) {
    // Toque à large bord de fourrure, fond d'étoffe et bouton d'or.
    const f = a.niveau >= 8 ? M.fourrureClaire : M.fourrure;
    piece(b, rond(-0.012, 0, 0.15, 0.142, 0, 11), f, 0.6);
    const l: number[][] = [];
    for (let i = 0; i < 16; i++) {
      const u = i * 0.393;
      l.push([Math.cos(u) * 0.112 - 0.012, Math.sin(u) * 0.108, Math.cos(u + 0.12) * 0.15 - 0.012, Math.sin(u + 0.12) * 0.142]);
    }
    if (b.net) traits(b, l, f.t, 0.01);
    piece(b, rond(-0.012, 0, 0.096), a.coiffeT, 1, b.ep * 0.8);
    traits(b, [[0.07, 0, -0.095, 0], [-0.012, -0.08, -0.012, 0.08]], a.coiffeT.t, 0.01);
    points(b, [[-0.012, 0]], 0.02, M.or.c);
  },
  barrette(b, a) {
    // Bonnet carré à quatre cornes.
    const c = a.coiffeT;
    piece(b, plaque(-0.015, 0, 0.225, 0.225, Math.PI / 4), c, 0.7);
    traits(b, [[-0.015, -0.13, -0.015, 0.13], [-0.145, 0, 0.115, 0]], c.t, 0.02);
    traits(b, [[-0.02, -0.12, -0.02, 0.12], [-0.135, -0.006, 0.1, -0.006]], c.a, 0.009);
    piece(b, rond(-0.015, 0, 0.026), a.galon ?? c, 0.9, b.ep * 0.6);
  },
};

export function tete(b: Pinceau, a: Apparence, coiffe: Coiffe): void {
  // Nez, oreilles, visage : à peine un front et un nez vus d'en haut, mais ils disent où la personne regarde.
  piece(b, rond(0.118, 0, 0.024, 0.02, 0, 6), a.peau, 0.6);
  if (!['capuchon', 'voile', 'cornette', 'heaume', 'touret'].includes(coiffe) && a.coupe !== 'long') for (const s of [-1, 1]) piece(b, rond(0.005, s * 0.094, 0.022, 0.018, 0, 6), a.peau, 0.5);
  piece(b, VISAGE, a.peau, 0.7);
  if (b.fin) points(b, [[0.085, 0.045], [0.085, -0.045]], 0.018, JOUES);
  if (a.barbe && b.net) traits(b, [[0.11, 0.022, 0.118, 0.045], [0.11, -0.022, 0.118, -0.045]], a.cheveux.m, 0.018);
  DESSUS[coiffe](b, a);
  if (a.marques.has('plumet') && coiffe !== 'heaume') plumet(b, a);
  if (a.marques.has('coquille') && (coiffe === 'feutre' || coiffe === 'capuchon')) piece(b, [[0.15, 0], [0.13, 0.035], [0.1, 0.03], [0.085, 0], [0.1, -0.03], [0.13, -0.035]], M.farine, 0.6, b.ep * 0.7);
}

/** Rayon de la tête coiffée, pour son ombre. */
export const rayonCoiffe = (c: Coiffe): number => (c === 'paille' || c === 'filet' ? 0.2 : c === 'feutre' || c === 'casque' ? 0.17 : 0.125);
