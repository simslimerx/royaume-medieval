import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { contourDentele, ovale, rectangle } from '../formes';
import { filet, latte, plateau, poteau } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { bardeaux, chaume } from '../textures';
import { biseau, eclairerPan, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { type Ctx, brinsCouches, dansRepere, objet, v } from './outils';

/**
 * Le babillard : le client y voit ses avis s'accumuler. Vu strictement du dessus il ne serait qu'un trait ; comme les
 * panneaux et les enseignes du jeu, sa face est couchée vers le joueur, le haut vers y négatif.
 */

/** Une couleur par babillard, pour reconnaître sa zone. */
export const MARQUES_BABILLARD = ['#b8392e', '#3f6f9e', '#d79a2b', '#4c7f4a', '#7d5a94', '#3f938c', '#c8693a', '#e6dcc0'] as const;

export interface FeuilletAffiche {
  /** Identifiant de l'avis : il garde ainsi la même feuille, à la même place tant que la liste ne change pas. */
  id: string;
  /** Avis permanent : parchemin plus grand, quatre clous. */
  permanent?: boolean;
  /** Haute priorité : cachet rouge. */
  presse?: boolean;
}
export interface OptionsBabillard {
  /** Nombre d'avis cloués, ou leur liste. */
  avis?: number | readonly FeuilletAffiche[];
  /** Couleur de la zone (voir `MARQUES_BABILLARD`). */
  marque?: string;
  /** Couverture de l'auvent, comme dans la fiche `babillard` : bardeaux (défaut) ou chaume. */
  auvent?: 'bardeaux' | 'chaume';
}

const L = 1.7;
const H = 1.02;
/** Places dans l'ordre où l'on affiche : d'abord bien rangés, ensuite par-dessus. */
const PLACES = [
  [-0.36, -0.17], [0.05, -0.2], [0.46, -0.15], [-0.57, 0.17], [-0.17, 0.2], [0.25, 0.19], [0.6, 0.22], [-0.64, -0.2], [-0.02, 0.02], [0.4, 0.04], [-0.42, 0.03], [0.65, -0.12], [0.12, 0.27], [-0.3, -0.04],
] as const;
const PAPIERS = ['#f1e4c3', '#ead7ac', '#f6eed8', '#e2cb9b', '#efdcb8'] as const;

function feuillet(ctx: Ctx, x: number, y: number, f: { graine: number; angle: number; l: number; h: number; permanent: boolean; presse: boolean }): void {
  dansRepere(ctx, x, y, f.angle, () => {
    const g = f.graine;
    const teinte = PAPIERS[Math.floor(hacher(g, 1) * PAPIERS.length)]!;
    const bord = contourDentele(rectangle(0, 0, f.l, f.h), 0.006, g, 0.05);
    // Coin du bas qui se relève : l'ombre s'écarte.
    const leve = hacher(g, 2) < 0.5 ? 1 : -1;
    tracer(ctx, v([-f.l / 2, -f.h / 2], [f.l / 2, -f.h / 2], [f.l / 2 + 0.02 * (leve > 0 ? 1.8 : 0.6), f.h / 2 + 0.03], [-f.l / 2 + 0.01, f.h / 2 + 0.025]));
    ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.42);
    ctx.fill();
    remplir(ctx, bord, teinte);
    ctx.save();
    tracer(ctx, bord);
    ctx.clip();
    // Un petit dessin en tête (l'avis se lit sans lire), puis des lignes d'écriture.
    const encre = alpha('#4a3426', 0.85);
    const [cx, cy] = [0, -f.h * 0.2];
    const s = f.l * 0.2;
    const signes: Vec[][][] = [
      [v([-1, 1], [0.7, -0.8]), v([0.2, -1], [1, -0.7], [0.9, 0])],
      [v([-0.8, 0.9], [0, -1], [0.8, 0.9]), v([0, 0.9], [0, 0.1])],
      [v([0, 1], [0, -1]), v([-0.6, -0.2], [0, 0.3], [0.6, -0.2]), v([-0.5, -0.8], [0, -0.3], [0.5, -0.8])],
      [v([-1, 0.8], [-1, -0.1], [0, -0.9], [1, -0.1], [1, 0.8], [-1, 0.8])],
      [v([-0.9, 0], [0, -0.8], [0.9, 0], [0, 0.8], [-0.9, 0]), v([-0.4, 0], [0.4, 0])],
    ];
    for (const t of signes[Math.floor(hacher(g, 3) * signes.length)]!) filet(ctx, t.map((p) => ({ x: cx + p.x * s, y: cy + p.y * s * 0.9 })), encre, 0.012);
    for (let i = 0; i < 4; i++) {
      const yy = f.h * (0.1 + i * 0.105);
      const w = f.l * (i === 3 ? 0.36 : 0.66 + 0.14 * hacher(g, i, 4));
      filet(ctx, Array.from({ length: 7 }, (_, k) => ({ x: -f.l * 0.38 + (w * k) / 6, y: yy + (hacher(g, i, k, 5) - 0.5) * 0.008 })), alpha('#5a4230', 0.7), 0.0085);
    }
    ctx.fillStyle = alpha('#8a6a3a', 0.16);
    ctx.fillRect(-f.l, f.h * 0.3, f.l * 2, f.h);
    ctx.restore();
    if (f.presse) {
      const c = ovale(f.l * 0.27, f.h * 0.34, 0.032, 0.03, g, 0.12, 0, 12);
      remplir(ctx, c, '#b3322a');
      contourEncre(ctx, c, { ep: 0.012, graine: g });
      remplir(ctx, ovale(f.l * 0.27 - 0.008, f.h * 0.34 - 0.009, 0.009, 0.008), '#ef9a80');
    }
    contourEncre(ctx, bord, { ep: 0.015, graine: g });
    const clous = f.permanent ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[0, -1]];
    for (const [i, j] of clous) {
      const [px, py] = [i! * (f.l / 2 - 0.022), j! * (f.h / 2 - 0.024)];
      remplir(ctx, ovale(px + 0.006, py + 0.008, 0.015, 0.015), alpha(PALETTE.encre, 0.5));
      remplir(ctx, ovale(px, py, 0.014, 0.014), '#35313a');
      remplir(ctx, ovale(px - 0.004, py - 0.004, 0.005, 0.005), '#d9d6dc');
    }
  });
}

/** Babillard centré sur (0, 0) : 2 m de large, 1,5 m vu de dessus. */
export function creerBabillard(graine: number, o: OptionsBabillard = {}): ObjetScene[] {
  const marque = o.marque ?? MARQUES_BABILLARD[0];
  const liste: readonly FeuilletAffiche[] = typeof o.avis === 'object' ? o.avis : Array.from({ length: Math.max(0, Math.round(o.avis ?? 0)) }, (_, i) => ({ id: `${i}`, permanent: hacher(graine, i, 41) < 0.22, presse: hacher(graine, i, 42) < 0.24 }));
  const bois = varierDe('#8f6238', hacher(graine, 1), hacher(graine, 2), 0.1);
  const y0 = 0.1;
  const face = rectangle(0, y0, L, H);
  const X = L / 2 + 0.09;
  const auvent = v([-X - 0.13, -0.32], [X + 0.13, -0.32], [X + 0.05, -0.72], [-X - 0.05, -0.72]);
  return [
    objet('exterieurBas', (ctx) => {
      brinsCouches(ctx, [...Array.from({ length: 12 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * X + (hacher(graine, i) - 0.5) * 0.3, y: 0.74 + 0.08 * hacher(graine, i, 1) }))], 0.16, -1.57, 0.7, PALETTE.herbe, graine, 0.022);
      for (const s of [-1, 1]) {
        const p = rectangle(s * X, 0.1, 0.16, 1.36);
        ombreContact(ctx, p, 0.1, 0.4);
        latte(ctx, s * X, 0.1, 1.36, 0.15, eclaircir(bois, 0.1), { angle: Math.PI / 2, graine: graine + s, ep: 0.036, relief: 1 });
      }
    }, { emprise: 1.35, graine, ombre(ctx, env) {
      for (const s of [-1, 1]) ombreVolume(ctx, rectangle(s * X, 0.72, 0.14, 0.12), 2, env);
      // La face est debout : son ombre part de son pied.
      const { dx, dy } = env.ombre;
      const en = (x: number, z: number): Vec => ({ x: x + dx * z, y: 0.7 + dy * z });
      tracer(ctx, [en(-L / 2, 0.6), en(L / 2, 0.6), en(L / 2, 1.75), en(-L / 2, 1.75)]);
      ctx.fill();
    } }),
    objet('exterieurHaut', (ctx) => {
      ombreContact(ctx, face, 0.08, 0.45);
      plateau(ctx, 0, y0, L, H, 5, bois, { graine, usure: 0.7, ep: 0.022 });
      ombreInterne(ctx, face, 0.12, 0.35);
      liste.slice(0, 40).forEach((f, i) => {
        const g = graine * 7 + [...f.id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7);
        const tour = Math.floor(i / PLACES.length);
        const [px, py] = PLACES[i % PLACES.length]!;
        // Plus il y en a, plus on les cloue de travers.
        const trouble = 0.12 + Math.min(0.32, i * 0.03);
        feuillet(ctx, px + (hacher(g, 11) - 0.5) * 0.07 + tour * 0.05, y0 + py + (hacher(g, 12) - 0.5) * 0.05, { graine: g, angle: (hacher(g, 13) - 0.5) * 2 * trouble, l: f.permanent ? 0.29 : 0.23, h: f.permanent ? 0.36 : 0.3, permanent: !!f.permanent, presse: !!f.presse });
      });
      // Cadre, puis l'auvent de bardeaux qui garde les feuilles au sec.
      for (const s of [-1, 1]) latte(ctx, 0, y0 + s * (H / 2), L + 0.06, 0.085, eclaircir(bois, 0.16), { graine: graine + 5 + s, ep: 0.028, relief: 1 });
      ombreContact(ctx, auvent, 0.12, 0.5);
      if (o.auvent === 'chaume') chaume(ctx, auvent, { angle: Math.PI / 2, teinte: varierDe(PALETTE.paille, hacher(graine, 6), 0.5, 0.1), graine, usure: 0.4 });
      else bardeaux(ctx, auvent, { angle: Math.PI / 2, teinte: varierDe(PALETTE.toitBardeau, hacher(graine, 6), 0.5, 0.1), graine, rang: 0.15, largeur: 0.13, usure: 0.6 });
      eclairerPan(ctx, auvent, Math.PI / 2, 0.35);
      contourEncre(ctx, auvent, { ep: 0.04, graine });
      latte(ctx, 0, -0.72, L + 0.34, 0.1, eclaircir(bois, 0.2), { graine: graine + 8, ep: 0.03, relief: 1 });
      for (const s of [-1, 1]) poteau(ctx, s * X, -0.72, 0.15, eclaircir(bois, 0.24), graine + s, true);
      // La marque de la zone : un écu peint, et deux rubans de la même couleur.
      for (const s of [-1, 1]) {
        const r = v([s * X - 0.055, 0.5], [s * X + 0.055, 0.5], [s * X + 0.06, 0.6], [s * X - 0.05, 0.6]);
        remplir(ctx, r, marque);
        contourEncre(ctx, r, { ep: 0.018, graine });
      }
      const ecu = v([-0.15, -0.68], [0.15, -0.68], [0.15, -0.5], [0.09, -0.4], [0, -0.34], [-0.09, -0.4], [-0.15, -0.5]);
      ombreContact(ctx, ecu, 0.05, 0.5);
      remplir(ctx, ecu, marque);
      remplir(ctx, v([-0.15, -0.68], [0, -0.68], [0, -0.34], [-0.09, -0.4], [-0.15, -0.5]), alpha(eclaircir(marque, 0.5), 0.35));
      biseau(ctx, ecu, 0.025, 0.9);
      filet(ctx, ecu.map((p) => ({ x: p.x * 0.74, y: -0.53 + (p.y + 0.53) * 0.74 })), alpha(assombrir(marque, 0.35), 0.8), 0.013, true);
      contourEncre(ctx, ecu, { ep: 0.03, graine });
    }, {
      emprise: 1.35, graine,
      // L'auvent abrite les avis : ils se lisent toute l'année.
      neige: { epargne: () => [{ forme: rectangle(0, y0 + 0.03, L, H * 0.94), part: 0.1 }, { forme: v([-0.17, -0.7], [0.17, -0.7], [0.17, -0.4], [0, -0.32], [-0.17, -0.4]), part: 0 }] },
      ombre(ctx, env) {
        tracer(ctx, auvent.map((p) => ({ x: p.x + env.ombre.dx * 2, y: p.y + 1.1 + env.ombre.dy * 2 })));
        ctx.fill();
      },
    }),
  ];
}

/** La couleur que le jeu donne à un babillard tant que le joueur n'en choisit pas une autre. */
export const marqueDe = (graine: number): string => MARQUES_BABILLARD[Math.floor(hacher(graine, 61) * MARQUES_BABILLARD.length)]!;
