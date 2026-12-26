import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, ligneEncre, polyligneEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { type Ctx, brins, etoffe, ferrure, filet, latte, onduler, plateau, poteau, rivet, rondin } from '../meubles/outils';
import { pain, panier, pichet, pot } from '../meubles/vaisselle';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { planches, tissu } from '../textures';
import { biseau, bomber, eclairerPan, ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { cagette, caisse, chou, courge, jarre, miche, tasDeFoin } from './marchandises';
import { accessoire, bosse, corde, dans, objet, sac, tige } from './outils';
import type { DessinPose } from './registre';

/** Ce qui encombre une place de marché : tas de tonneaux, charrette, étal. */

const FER_CLAIR = '#6a6870';

// ---------------------------------------------------------------- Tonneaux et caisses

export const tonneauxCaisses: DessinPose = (d) => {
  const { graine, modele } = d;
  const H = d.fiche.hauteur;
  const bois = d.nuance(d.teinte ?? '#b07b45', 1, 0.14);
  const m = d.tirage(2) < 0.5 ? -1 : 1; // le tas se retourne d'un exemplaire à l'autre
  const jeu = (k: number, a: number): number => (d.tirage(k) - 0.5) * 2 * a;

  if (modele === 0) {
    const t = [{ x: -0.26 * m, y: -0.25, r: 0.33 }, { x: 0.3 * m, y: -0.18, r: 0.3 }];
    const c = rectangle(-0.02 * m, 0.34, 0.52, 0.46, jeu(3, 0.25));
    return [objet('exterieurBas', [...t.map((q) => ovale(q.x, q.y, q.r, q.r)), c], (ctx, env) => {
      accessoire(ctx, env, 'tonneau', t[1]!.x, t[1]!.y, d.tirage(4) * 6, 0.88, graine + 1, 0);
      accessoire(ctx, env, 'tonneau', t[0]!.x, t[0]!.y, d.tirage(5) * 6, 0.95, graine + 2, d.tirage(6) < 0.5 ? 0 : 1);
      caisse(ctx, -0.02 * m, 0.34, 0.52, 0.46, jeu(3, 0.25), bois, graine);
    }, (ctx, env) => {
      for (const q of t) ombreVolume(ctx, ovale(q.x, q.y, q.r, q.r), H, env);
      ombreVolume(ctx, c, H * 0.6, env);
    })];
  }

  if (modele === 1) {
    const basses = [
      { x: -0.27 * m, y: -0.22, l: 0.58, h: 0.56, a: jeu(3, 0.1) },
      { x: 0.31 * m, y: -0.26, l: 0.48, h: 0.5, a: jeu(4, 0.14) },
    ];
    const haute = { x: -0.17 * m, y: -0.23, l: 0.44, h: 0.42, a: 0.32 * m + jeu(5, 0.15) };
    const forme = (q: typeof haute): Vec[] => rectangle(q.x, q.y, q.l, q.h, q.a);
    return [objet('exterieurBas', [...basses.map(forme), ovale(0.2 * m, 0.32, 0.25, 0.22)], (ctx) => {
      basses.forEach((q, i) => caisse(ctx, q.x, q.y, q.l, q.h, q.a, d.nuance(bois, 10 + i, 0.16), graine + i * 5));
      ombreContact(ctx, forme(haute), 0.12, 0.6);
      caisse(ctx, haute.x, haute.y, haute.l, haute.h, haute.a, d.nuance(eclaircir(bois, 0.12), 13, 0.1), graine + 17);
      sac(ctx, 0.2 * m, 0.33, 0.27, m, graine + 2);
      sac(ctx, -0.27 * m, 0.38, 0.19, 0.4, graine + 3, '#d9b45c');
    }, (ctx, env) => {
      for (const q of basses) ombreVolume(ctx, forme(q), H * 0.6, env);
      ombreVolume(ctx, forme(haute), H * 1.2, env);
      ombreVolume(ctx, ovale(0.2 * m, 0.33, 0.26, 0.23), H * 0.5, env);
    })];
  }

  return [objet('exterieurBas', [ovale(-0.22 * m, -0.22, 0.35, 0.35), ovale(0.32 * m, -0.02, 0.24, 0.24), ovale(-0.05 * m, 0.38, 0.27, 0.21)], (ctx, env) => {
    accessoire(ctx, env, 'tonneau', -0.22 * m, -0.22, d.tirage(4) * 6, 1, graine + 2, 0);
    jarre(ctx, 0.33 * m, -0.06, 0.24, d.nuance('#b9683f', 7, 0.12), graine, jeu(8, 0.7), d.tirage(9) < 0.6);
    dans(ctx, -0.05 * m, 0.38, jeu(5, 0.3), () => {
      panier(ctx, 0, 0, 0.27, 0.2, d.nuance('#c0924f', 6, 0.12), graine, () => {
        const c = d.tirage(7);
        for (let i = 0; i < 5; i++) {
          const [x, y] = [(i % 3) * 0.13 - 0.13 + (i > 2 ? 0.06 : 0), i > 2 ? 0.06 : -0.05];
          if (c < 0.35) chou(ctx, x, y, 0.09, graine + i);
          else if (c < 0.7) courge(ctx, x, y, 0.08, graine + i);
          else miche(ctx, x, y, 0.085, graine + i);
        }
      });
    });
  }, (ctx, env) => {
    ombreVolume(ctx, ovale(-0.22 * m, -0.22, 0.34, 0.34), H, env);
    ombreVolume(ctx, ovale(0.33 * m, -0.06, 0.23, 0.22), H * 0.75, env);
    ombreVolume(ctx, ovale(-0.05 * m, 0.38, 0.26, 0.2), H * 0.35, env);
  })];
};

// ---------------------------------------------------------------- Charrette

/** Roue un peu ouverte vers le haut : jante, bandage de fer, rais et moyeu se lisent vus du dessus. */
export function roue(ctx: Ctx, x: number, y: number, rx: number, ry: number, bois: string, graine: number, cote: number): void {
  const e = (k: number, dx = 0): Vec[] => ovale(x + dx, y, rx * k, ry * (k < 1 ? 1 - (1 - k) * 0.42 : k), graine, 0.004, 0, 44);
  ombreContact(ctx, e(1), 0.08, 0.5);
  // Épaisseur de la jante, du côté du sol.
  remplir(ctx, e(1, cote * 0.028), assombrir(bois, 0.5));
  contourEncre(ctx, e(1, cote * 0.028), { ep: 0.028, graine });
  remplir(ctx, e(1), FER_CLAIR);
  biseau(ctx, e(1), 0.02, 1);
  remplir(ctx, e(0.86), eclaircir(bois, 0.12));
  biseau(ctx, e(0.86), 0.025, 0.8);
  filet(ctx, e(0.86), PALETTE.encre, 0.012, true);
  remplir(ctx, e(0.5), '#3a2a2c');
  ombreInterne(ctx, e(0.5), 0.04, 0.5);
  const n = 10;
  const dedans = e(0.5);
  for (let i = 0; i < n; i++) {
    const p = dedans[Math.round(((i + 0.5) / n) * dedans.length) % dedans.length]!;
    filet(ctx, [{ x, y }, p], PALETTE.encre, 0.05);
    filet(ctx, [{ x, y }, p], eclaircir(bois, 0.26), 0.028);
  }
  filet(ctx, dedans, PALETTE.encre, 0.018, true);
  contourEncre(ctx, e(1), { ep: 0.032, graine });
  const moyeu = rectangleArrondi(x + cote * 0.035, y, 0.13, 0.13, 0.04);
  bosse(ctx, moyeu, bois, graine, { ep: 0.024, volume: 0.6, ombre: 0.03 });
  filet(ctx, [{ x: x + cote * 0.07, y: y - 0.055 }, { x: x + cote * 0.07, y: y + 0.055 }], eclaircir(PALETTE.fer, 0.3), 0.018);
}

export const charrette: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;
  const bois = d.nuance(d.teinte ?? '#96643b', 1, 0.14);
  const clair = eclaircir(bois, 0.18);
  const W = 0.98;
  const y0 = -h / 2 + 0.06;
  const y1 = 0.32;
  const cy = (y0 + y1) / 2;
  const L = y1 - y0;
  const caisseForme = rectangle(0, cy, W, L);
  const xr = l / 2 - 0.16;
  const yr = cy + 0.06;
  const bout = h / 2 - 0.04;
  const brancards = [-1, 1].map((s) => [{ x: s * 0.39, y: y1 - 0.3 }, { x: s * 0.36, y: 0.8 }, { x: s * 0.31, y: bout }]);

  const pied = objet('exterieurBas', [], (ctx) => {
    ombreContact(ctx, caisseForme, 0.2, 0.45);
    // Essieu, puis brancards qui filent vers l'avant.
    latte(ctx, 0, yr, l - 0.24, 0.13, assombrir(bois, 0.25), { graine: graine + 2, usure, ep: 0.028 });
    brancards.forEach((b, i) => {
      polyligneEncre(ctx, b, { ep: 0.125, graine: graine + i });
      polyligneEncre(ctx, b, { ep: 0.078, graine: graine + i, couleur: clair, tremblement: 0.008 });
      polyligneEncre(ctx, b.map((p) => ({ x: p.x - 0.018, y: p.y })), { ep: 0.018, graine: graine + i, couleur: eclaircir(clair, 0.5) });
      for (const y of [0.55, 0.95]) filet(ctx, [{ x: b[1]!.x + 0.015, y }, { x: b[1]!.x - 0.005, y: y + 0.2 }], alpha(PALETTE.encreDouce, 0.7), 0.01);
      bosse(ctx, ovale(b[2]!.x, b[2]!.y, 0.055, 0.055, graine + i, 0.04), eclaircir(clair, 0.2), graine + i, { ep: 0.022, ombre: 0.02 });
    });
    rondin(ctx, 0, bout - 0.17, 0.82, 0.085, d.nuance(clair, 5, 0.08), { graine: graine + 4 });
    for (const s of [-1, 1]) corde(ctx, [{ x: s * 0.325 - 0.05, y: bout - 0.21 }, { x: s * 0.325 + 0.05, y: bout - 0.13 }], 0.022);
    for (const s of [-1, 1]) roue(ctx, s * xr, yr, 0.145, 0.5, bois, graine + 7 + s, s);
  }, (ctx, env) => {
    ombreVolume(ctx, caisseForme, H, env);
    for (const s of [-1, 1]) ombreVolume(ctx, rectangle(s * xr, yr, 0.14, 0.92), H * 1.05, env);
    for (const b of brancards) for (let i = 1; i < b.length; i++) {
      const [p, q] = [b[i - 1]!, b[i]!];
      ombreSuspendue(ctx, [{ x: p.x - 0.05, y: p.y }, { x: p.x + 0.05, y: p.y }, { x: q.x + 0.05, y: q.y }, { x: q.x - 0.05, y: q.y }], H * 0.55, env);
    }
    ombreSuspendue(ctx, rectangle(0, bout - 0.17, 0.82, 0.08), H * 0.55, env);
  });

  const haut = objet('exterieurHaut', [], (ctx, env) => {
    planches(ctx, caisseForme, { angle: Math.PI / 2, teinte: bois, largeur: 0.17, longueur: 3, graine, usure });
    ombreInterne(ctx, caisseForme, 0.16, 0.5);
    if (modele === 0) {
      // Vide : quelques brins oubliés, un rouleau de corde, un sac plié.
      brins(ctx, Array.from({ length: 34 }, (_, i) => ({ x: (hacher(graine, i, 1) - 0.5) * W * 0.75, y: cy + (hacher(graine, i, 2) ** 1.5 - 0.5) * L * 0.8, a: hacher(graine, i, 3) * 6.28 })), PALETTE.paille, graine, 0.09);
      const [x, y] = [(d.tirage(6) - 0.5) * 0.4, cy + L * 0.24];
      for (const r of [0.15, 0.115, 0.08]) corde(ctx, [...ovale(x, y, r, r * 0.92, graine + r * 100, 0.05, 0, 24), { x: x + r, y }], 0.028);
    } else if (modele === 2) {
      const s = d.tirage(6) < 0.5 ? -1 : 1;
      accessoire(ctx, env, 'tonneau', -0.21 * s, cy - L * 0.27, 1, 0.66, graine + 1, 0);
      accessoire(ctx, env, 'tonneau', 0.22 * s, cy - L * 0.2, 2, 0.62, graine + 2, 0);
      accessoire(ctx, env, 'tonneau', -0.19 * s, cy + L * 0.08, 3, 0.64, graine + 3, d.tirage(7) < 0.5 ? 0 : 1);
      sac(ctx, 0.23 * s, cy + L * 0.16, 0.2, 0.6, graine + 4);
      caisse(ctx, -0.12 * s, cy + L * 0.36, 0.5, 0.3, 0.05, eclaircir(bois, 0.24), graine + 5);
      corde(ctx, [{ x: -W / 2, y: cy - L * 0.12 - 0.05 }, { x: -0.1, y: cy - L * 0.12 + 0.03 }, { x: W / 2, y: cy - L * 0.12 - 0.02 }], 0.026);
    }
    // Ridelles : lisse haute sur montants, hayon derrière, planche devant.
    const cote = (): void => {
      for (const s of [-1, 1]) {
        ombreContact(ctx, rectangle(s * (W / 2 - 0.03), cy, 0.09, L), 0.045, 0.5);
        latte(ctx, s * (W / 2 - 0.02), cy, L + 0.08, 0.085, d.nuance(clair, 20 + s, 0.1), { angle: Math.PI / 2, graine: graine + 10 + s, usure, ep: 0.028, relief: 1 });
        for (const k of [-0.42, -0.14, 0.14, 0.42]) poteau(ctx, s * (W / 2 - 0.02), cy + k * L, 0.095, eclaircir(clair, 0.12), graine + k * 9);
      }
      latte(ctx, 0, y0 + 0.02, W - 0.1, 0.08, d.nuance(clair, 23, 0.1), { graine: graine + 13, usure, ep: 0.026, relief: 1 });
      latte(ctx, 0, y1 - 0.02, W - 0.1, 0.08, d.nuance(clair, 24, 0.1), { graine: graine + 14, usure, ep: 0.026, relief: 1 });
      for (const s of [-1, 1]) ferrure(ctx, s * (W / 2 - 0.02), y1 - 0.02, 0.12, 0.1, { graine: graine + s, rivets: 1 });
    };
    cote();
    if (modele === 1) {
      const foin = onduler(rectangleArrondi(0, cy - 0.02, W * 1.0, L * 0.94, 0.32), 0.05, graine, 0.09);
      ombreContact(ctx, foin, 0.07, 0.45);
      tasDeFoin(ctx, foin, d.nuance(PALETTE.paille, 8, 0.1), graine);
      for (const k of [-0.24, 0.22]) corde(ctx, [{ x: -W * 0.52, y: cy + k * L }, { x: 0, y: cy + k * L + 0.05 }, { x: W * 0.52, y: cy + k * L - 0.03 }], 0.03, '#a9713f');
      // Fourche plantée dans le tas.
      const a = 0.5 + d.tirage(9) * 0.6;
      dans(ctx, 0.05, cy + 0.05, a, () => {
        ombreContact(ctx, rectangle(0.28, 0, 0.72, 0.03), 0.03, 0.4);
        filet(ctx, [{ x: -0.08, y: 0 }, { x: 0.66, y: 0 }], PALETTE.encre, 0.055);
        filet(ctx, [{ x: -0.08, y: 0 }, { x: 0.66, y: 0 }], '#d0a066', 0.03);
        for (const v of [-0.07, 0, 0.07]) tige(ctx, [{ x: -0.08, y: 0 }, { x: -0.12, y: v }, { x: -0.26, y: v * 1.1 }], 0.014, eclaircir(PALETTE.fer, 0.3), graine);
      });
    }
  }, () => {});
  return [pied, haut];
};

// ---------------------------------------------------------------- Étal

const TOILES = [
  { teinte: '#e0ad3a', teinte2: '#f3e3b4', motif: 'rayures' as const },
  { teinte: '#b8392e', teinte2: '#f3e8d2', motif: 'rayures' as const },
  { teinte: '#4f8a5e', teinte2: '#3f7650', motif: 'uni' as const },
];

export const etal: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;
  const bois = d.nuance('#a8743f', 1, 0.13);
  const table = rectangle(0, 0.13, l - 0.16, h - 0.32);
  const toile = TOILES[modele]!;
  const c1 = d.nuance(d.teinte ?? toile.teinte, 2, 0.09);
  const c2 = d.nuance(toile.teinte2, 3, 0.05);
  const n = 10;
  const pas = l / n;
  const yd = -h / 2;
  const yf = 0.17;
  const faite = yd + 0.27;
  // Bord avant en festons, un par rayure.
  const retombee = 0.1;
  const avant: Vec[] = [];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k <= 6; k++) avant.push({ x: l / 2 - (i + k / 6) * pas, y: yf + Math.sin((k / 6) * Math.PI) * retombee });
  }
  const auvent = [...onduler([{ x: -l / 2, y: yd }, { x: l / 2, y: yd }, { x: l / 2, y: yf }], 0.012, graine, 0.15).filter((p) => p.y < yf - 0.02 && !(p.y > yd + 0.03 && Math.abs(p.x) < l / 2 - 0.03)), ...avant];
  const poteaux = [-1, 1].flatMap((s) => [{ x: s * (l / 2 - 0.05), y: yd + 0.05 }, { x: s * (l / 2 - 0.05), y: yf + 0.01 }]);

  return [
    objet('exterieurBas', [table], (ctx) => {
      ombreContact(ctx, table, 0.08, 0.5);
      plateau(ctx, 0, 0.13, l - 0.16, h - 0.32, 6, bois, { graine, usure });
      const b = { x0: -l / 2 + 0.13, y0: -0.36, x1: l / 2 - 0.13, y1: 0.62 };
      if (modele === 0) {
        const larg = (b.x1 - b.x0) / 4;
        for (let i = 0; i < 4; i++) {
          cagette(ctx, b.x0 + larg * (i + 0.5), 0.43, larg - 0.045, 0.36, (hacher(graine, i, 1) - 0.5) * 0.08, eclaircir(bois, 0.1), graine + i * 9, [0, 1, 3, 2][(i + Math.floor(d.tirage(6) * 4)) % 4]!);
          cagette(ctx, b.x0 + larg * (i + 0.5), 0.02, larg - 0.045, 0.36, 0, eclaircir(bois, 0.02), graine + 50 + i * 9, [4, 2, 0, 1][(i + Math.floor(d.tirage(6) * 4)) % 4]!);
        }
      } else if (modele === 1) {
        const nappe = onduler(rectangle(0, 0.15, l - 0.34, h - 0.4), 0.015, graine, 0.1);
        etoffe(ctx, nappe, { graine, teinte: '#eadfc2', plis: 0.5, usure: 0.1 }, () => {
          ctx.fillStyle = alpha('#4c74a0', 0.75);
          for (const y of [h / 2 - 0.12, h / 2 - 0.17]) ctx.fillRect(-l, y - 0.02, l * 2, 0.022);
        });
        dans(ctx, -0.72, 0.38, 0, () => panier(ctx, 0, 0, 0.25, 0.2, '#c0924f', graine, () => {
          for (let i = 0; i < 5; i++) pain(ctx, (i - 2) * 0.075, 0.01 * (i % 2), 0.3, 1.35 + hacher(graine, i) * 0.35, graine + i);
        }));
        for (let i = 0; i < 6; i++) miche(ctx, -0.28 + (i % 3) * 0.225 + (hacher(graine, i, 2) - 0.5) * 0.03, 0.29 + Math.floor(i / 3) * 0.21, 0.104, graine + i * 3);
        for (let i = 0; i < 5; i++) pain(ctx, 0.47 + i * 0.105, 0.4 + (hacher(graine, i, 3) - 0.5) * 0.03, 0.4, 1.45 + (hacher(graine, i, 4) - 0.5) * 0.2, graine + 20 + i);
        for (let i = 0; i < 7; i++) miche(ctx, -0.8 + i * 0.265, -0.02 + (i % 2) * 0.05, 0.115, graine + 60 + i);
      } else {
        const terres = ['#b9683f', '#c98a52', '#8d9a7a', '#5f8296', '#d9c39a', '#9c4f35'];
        const terre = (i: number): string => varierDe(terres[Math.floor(hacher(graine, i, 5) * 6)]!, hacher(graine, i, 6), 0.5, 0.1);
        // Assiettes en pile, cruches, jarres et petits pots, rangés par taille.
        for (let i = 0; i < 4; i++) {
          const x = -0.77 + i * 0.27;
          if (i % 2) pichet(ctx, x, 0.44, 0.1, terre(i), graine + i, -0.7 + hacher(graine, i, 7));
          else for (const [k, dx] of [[0.135, 0], [0.13, 0.012]] as const) {
            bosse(ctx, ovale(x + dx, 0.43 - dx, k, k, graine + i, 0.015, 0, 30), terre(i), graine + i, { ep: 0.018, volume: 0.3, ombre: 0.03 });
            filet(ctx, ovale(x + dx, 0.43 - dx, k * 0.72, k * 0.72, 1, 0.01, 0, 26), alpha(PALETTE.encre, 0.5), 0.011, true);
            filet(ctx, ovale(x + dx, 0.43 - dx, k * 0.86, k * 0.86, 1, 0.01, 0, 26), alpha(PALETTE.tissuCreme, 0.8), 0.014, true);
          }
        }
        for (let i = 0; i < 6; i++) pot(ctx, 0.34 + (i % 3) * 0.19, 0.33 + Math.floor(i / 3) * 0.2, 0.082, terre(i + 10), graine + i, i % 2 ? '#3a2428' : undefined);
        jarre(ctx, 0.88, 0.44, 0.13, terre(20), graine, 1.4, false);
        for (let i = 0; i < 6; i++) jarre(ctx, -0.78 + i * 0.31, -0.02, 0.135, terre(i + 30), graine + i, hacher(graine, i, 9) * 3, i % 2 === 0);
      }
      contourEncre(ctx, table, { ep: 0.034, graine });
    }, (ctx, env) => ombreVolume(ctx, table, 0.8, env)),
    objet('exterieurHaut', [], (ctx) => {
      ctx.save();
      // Toile légèrement transparente : on devine les marchandises dessous.
      ctx.globalAlpha *= 0.84;
      tissu(ctx, auvent, { graine, teinte: c1, teinte2: c2, motif: toile.motif, pas, plis: 0.7, usure });
      ctx.restore();
      const arriere = [{ x: -l / 2 - 0.02, y: yd - 0.03 }, { x: l / 2 + 0.02, y: yd - 0.03 }, { x: l / 2 + 0.02, y: faite }, { x: -l / 2 - 0.02, y: faite }];
      const devant = [{ x: -l / 2 - 0.02, y: faite }, { x: l / 2 + 0.02, y: faite }, { x: l / 2 + 0.02, y: yf + 0.01 }, { x: -l / 2 - 0.02, y: yf + 0.01 }];
      ctx.save();
      tracer(ctx, auvent);
      ctx.clip();
      eclairerPan(ctx, arriere, -Math.PI / 2, 0.4);
      eclairerPan(ctx, devant, Math.PI / 2, 0.22);
      // La toile creuse entre les perches ; la retombée est à l'ombre du pli.
      for (const x of [-0.27, 0.05, 0.33]) filet(ctx, [{ x: x * l, y: faite }, { x: x * l + 0.03, y: yf }], alpha(PALETTE.fondOmbre, 0.13), 0.06);
      remplir(ctx, rectangle(0, yf + 0.06, l + 0.1, 0.12), alpha(PALETTE.fondOmbre, 0.17));
      if (toile.motif === 'uni') {
        ctx.fillStyle = alpha('#eadb9e', 0.85);
        ctx.fillRect(-l / 2, yf - 0.075, l, 0.035);
      }
      ctx.restore();
      ligneEncre(ctx, { x: -l / 2 + 0.01, y: yf }, { x: l / 2 - 0.01, y: yf }, { ep: 0.018, graine, couleur: alpha(PALETTE.encre, 0.75) });
      if (hacher(graine, 8) < 0.6) {
        // Pièce cousue.
        const p = rectangle((d.tirage(9) - 0.5) * 1.4, faite + 0.2, 0.16, 0.14, 0.2);
        remplir(ctx, p, alpha(melanger(c1, PALETTE.tissuCreme, 0.35), 0.9));
        ctx.save();
        ctx.setLineDash([0.025, 0.02]);
        filet(ctx, p, PALETTE.encreDouce, 0.014, true);
        ctx.restore();
      }
      contourEncre(ctx, auvent, { ep: 0.034, graine });
      // Perche de faîte sous la toile : un bourrelet clair, puis les quatre bouts de poteaux.
      filet(ctx, [{ x: -l / 2 + 0.02, y: faite + 0.018 }, { x: l / 2 - 0.02, y: faite + 0.018 }], alpha(PALETTE.fondOmbre, 0.35), 0.03);
      filet(ctx, [{ x: -l / 2 + 0.02, y: faite - 0.006 }, { x: l / 2 - 0.02, y: faite - 0.006 }], alpha(PALETTE.jour, 0.55), 0.026);
      for (const s of [-1, 1]) {
        const boutPerche = ovale(s * (l / 2 + 0.005), faite, 0.045, 0.04, graine + s, 0.04);
        remplir(ctx, boutPerche, eclaircir(bois, 0.3));
        bomber(ctx, boutPerche, 0.6);
        contourEncre(ctx, boutPerche, { ep: 0.02, graine });
      }
      for (const p of poteaux) {
        poteau(ctx, p.x, p.y, 0.095, eclaircir(bois, 0.16), graine + p.x, true);
        rivet(ctx, p.x, p.y, 0.012);
      }
    }, (ctx, env) => {
      ombreSuspendue(ctx, auvent, H, env);
      for (const p of poteaux) ombreVolume(ctx, rectangle(p.x, p.y, 0.07, 0.07), H, env);
    }),
  ];
};
