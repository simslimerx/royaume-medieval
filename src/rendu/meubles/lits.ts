import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { paille, tissu } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { type Ctx, type Plan, bords, brins, couture, coussin, etoffe, filet, latte, objetMeuble, onduler, patine, poteau, rondin } from './outils';

/** Lits : paillasse et lit en bois. La tête est du côté y négatif. */

const TOILE = '#c9b083';
const LAINE = '#7d6450';

/** Pièce de tissu cousue, un peu de travers. */
export function rapiecage(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, teinte: string, graine: number, motif: 'uni' | 'carreaux' | 'rayures' = 'uni'): void {
  const forme = onduler(rectangle(x, y, l, h, angle), 0.008, graine, 0.05);
  tissu(ctx, forme, { teinte, graine, plis: 0, motif, pas: 0.035, angle });
  contourEncre(ctx, forme, { ep: 0.013, graine, couleur: assombrir(teinte, 0.65) });
  couture(ctx, rectangle(x, y, l - 0.03, h - 0.03, angle), eclaircir(teinte, 0.65), true, 0.022);
}

/** Creux laissé par le dormeur. */
function creuxDuCorps(ctx: Ctx, y: number, rx: number, ry: number, graine: number, force: number): void {
  for (const k of [1, 0.75, 0.5]) remplir(ctx, ovale(0.02, y, rx * k, ry * k, graine, 0.12), alpha(PALETTE.fondOmbre, force / 3));
}

export function paillasse(p: Plan) {
  const { l, h, modele, graine } = p;
  const jaune = p.nuance(PALETTE.paille, 1, 0.09);
  const contour = rectangleArrondi(0, 0, l, h, 0.09);

  if (modele === 1) {
    // Sac de toile bourré de paille, rapiécé.
    const forme = onduler(rectangleArrondi(0, 0, l - 0.06, h - 0.06, 0.13), 0.022, graine + 3);
    const toile = p.nuance(p.teinte ?? TOILE, 2, 0.1);
    return [
      objetMeuble(p, forme, (ctx) => {
        // La paille sort par les coutures.
        const fuites = bords(forme, 0.045).filter((_, i) => i % 23 < 7);
        brins(ctx, fuites, jaune, graine, 0.1);
        tissu(ctx, forme, { graine, teinte: toile, plis: 0.9, usure: 0.4 });
        ctx.save();
        tracer(ctx, forme);
        ctx.clip();
        // Bosses de paille sous la toile.
        for (let i = 0; i < 6; i++) {
          const y = (-0.32 + i * 0.145) * h;
          const x = (i % 2 ? 0.2 : -0.19) * l;
          bomber(ctx, ovale(x, y, 0.21 + 0.05 * p.tirage(20 + i), 0.16, graine + i, 0.1), 0.2);
        }
        ctx.restore();
        biseau(ctx, forme, 0.085, 0.75);
        ombreInterne(ctx, forme, 0.07, 0.3);
        couture(ctx, onduler(rectangleArrondi(0, 0, l - 0.15, h - 0.15, 0.09), 0.018, graine + 3), assombrir(toile, 0.6), true, 0.04);
        rapiecage(ctx, -0.15 * l, 0.17 * h, 0.27, 0.24, 0.12 + p.tirage(5) * 0.2, p.nuance(PALETTE.tissuBleu, 6, 0.12), graine + 1);
        rapiecage(ctx, 0.2 * l, 0.33 * h, 0.2, 0.22, -0.15, p.nuance('#a8593f', 7, 0.12), graine + 2, 'carreaux');
        rapiecage(ctx, 0.23 * l, -0.06 * h, 0.17, 0.15, 0.2, p.nuance('#8c8a55', 8, 0.12), graine + 4);
        contourEncre(ctx, forme, { ep: 0.032, graine });
        coussin(ctx, 0.01, -h / 2 + 0.25, l * 0.64, 0.29, eclaircir(toile, 0.28), graine + 5, { angle: (p.tirage(9) - 0.5) * 0.14, motif: 'rayures', teinte2: melanger(toile, PALETTE.tissuBleu, 0.55) });
      }),
    ];
  }

  if (modele === 2) {
    // Cadre de rondins liés par des cordes, paille à l'intérieur, couverture de laine.
    const ecorce = p.nuance('#86603f', 2, 0.12);
    const e = 0.105;
    const laine = p.nuance(p.teinte ?? LAINE, 3, 0.1);
    return [
      objetMeuble(p, contour, (ctx) => {
        const lit = rectangle(0, 0, l - e, h - e);
        paille(ctx, lit, { graine, teinte: jaune, desordre: 0.8, angle: 0.2 });
        creuxDuCorps(ctx, -0.1 * h, l * 0.27, h * 0.27, graine, 0.3);
        ombreInterne(ctx, rectangle(0, 0, l - 2 * e, h - 2 * e), 0.09, 0.6);
        const plaid = onduler(rectangleArrondi(0, h * 0.215, l - 2 * e + 0.015, h * 0.42, 0.03), 0.018, graine + 2);
        etoffe(ctx, plaid, { graine: graine + 2, teinte: laine, plis: 0.9 }, () => {
          for (const [y, c] of [[0.06, '#d8c49a'], [0.1, '#a8593f'], [0.38, '#d8c49a']] as const) {
            ctx.fillStyle = alpha(c, 0.75);
            ctx.fillRect(-l, y * h, l * 2, 0.034);
          }
        });
        brins(ctx, bords(rectangle(0, -h * 0.02, l * 0.7, h * 0.05), 0.09), jaune, graine + 4, 0.1);
        coussin(ctx, 0, -h / 2 + 0.29, l * 0.6, 0.27, p.nuance('#d6c194', 4), graine + 5, { angle: (p.tirage(9) - 0.5) * 0.16 });
        rondin(ctx, 0, -h / 2 + e / 2 + 0.03, l, e, ecorce, { graine: graine + 6 });
        rondin(ctx, 0, h / 2 - e / 2 - 0.03, l, e, assombrir(ecorce, 0.08), { graine: graine + 7 });
        for (const s of [-1, 1]) rondin(ctx, s * (l / 2 - e / 2 - 0.02), 0, h, e, eclaircir(ecorce, 0.06), { angle: Math.PI / 2, graine: graine + 8 + s });
        // Cordes croisées aux quatre coins.
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            const x = sx * (l / 2 - e / 2 - 0.02);
            const y = sy * (h / 2 - e / 2 - 0.03);
            for (const [c, ep] of [[PALETTE.encre, 0.034], ['#dcc48e', 0.019]] as const) {
              for (const d of [-0.018, 0.018]) {
                filet(ctx, [{ x: x - 0.05, y: y - 0.05 + d }, { x: x + 0.05, y: y + 0.05 + d }], c, ep);
                filet(ctx, [{ x: x + 0.05, y: y - 0.05 + d }, { x: x - 0.05, y: y + 0.05 + d }], c, ep);
              }
            }
          }
        }
      }),
    ];
  }

  // Tas de paille sur une vieille toile.
  const toile = onduler(rectangleArrondi(0, 0, l - 0.03, h - 0.03, 0.04), 0.03, graine + 1);
  const tas = onduler(ovaleCarre(0.01, 0.01, l * 0.4, h * 0.435), 0.03, graine + 2, 0.05);
  return [
    objetMeuble(p, toile, (ctx) => {
      etoffe(ctx, toile, { graine, teinte: p.nuance(p.teinte ?? '#a38a68', 2, 0.1), plis: 1, usure: 0.7, epaisseur: 0.02, ep: 0.026 }, () => {
        couture(ctx, rectangle(0, 0, l - 0.1, h - 0.1), alpha(PALETTE.encreDouce, 0.7), true, 0.035);
      });
      ombreContact(ctx, tas, 0.07, 0.6);
      brins(ctx, bords(tas, 0.028), jaune, graine, 0.1);
      paille(ctx, tas, { graine, teinte: jaune, desordre: 1 });
      bomber(ctx, tas, 0.38);
      creuxDuCorps(ctx, 0.06 * h, l * 0.2, h * 0.25, graine, 0.42);
      brins(ctx, bords(ovaleCarre(0, 0, l * 0.33, h * 0.38), 0.075), eclaircir(jaune, 0.15), graine + 3, 0.13);
      coussin(ctx, 0.02, -h * 0.335, l * 0.58, 0.28, p.nuance('#cdb68a', 3), graine + 5, { angle: 0.05 + (p.tirage(9) - 0.5) * 0.2 });
      const jete = onduler(rectangleArrondi(0.03, h * 0.31, l * 0.78, h * 0.2, 0.04, -0.07 + p.tirage(10) * 0.1), 0.022, graine + 6);
      etoffe(ctx, jete, { graine: graine + 6, teinte: p.nuance('#6f7f86', 4, 0.12), plis: 1 }, () => {
        ctx.fillStyle = alpha('#d8c49a', 0.7);
        ctx.fillRect(-l, h * 0.36, l * 2, 0.03);
      });
    }),
  ];
}

/** Ovale presque rectangulaire. */
function ovaleCarre(x: number, y: number, rx: number, ry: number): Vec[] {
  return Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return { x: x + Math.sign(c) * Math.abs(c) ** 0.6 * rx, y: y + Math.sign(s) * Math.abs(s) ** 0.6 * ry };
  });
}

export function litBois(p: Plan) {
  const { l, h, modele, graine } = p;
  const essence = [PALETTE.bois, '#9c6b3c', '#6f4329'][modele]!;
  const bois = p.nuance(essence, 1, 0.12);
  const couleur = p.nuance(p.teinte ?? [PALETTE.tissuRouge, PALETTE.tissuVert, PALETTE.tissuBleu][modele]!, 2, 0.1);
  const drap = p.nuance('#e8dcc0', 3, 0.05);
  const tete = 0.13;
  const pied = 0.09;
  const cote = 0.055;
  const haut = -h / 2 + tete;
  const bas = h / 2 - pied;
  const contour = rectangle(0, 0, l, h);

  return [
    objetMeuble(p, contour, (ctx) => {
      // Cadre, puis matelas.
      remplir(ctx, rectangle(0, 0, l - 0.05, h - 0.08), assombrir(bois, 0.6));
      for (const s of [-1, 1]) latte(ctx, s * (l / 2 - cote / 2 - 0.012), 0, h - 0.1, cote, bois, { angle: Math.PI / 2, graine: graine + s, usure: p.usure });
      const lm = l - 2 * cote - 0.03;
      const matelas = onduler(rectangleArrondi(0, (haut + bas) / 2, lm, bas - haut - 0.01, 0.05), 0.006, graine);
      tissu(ctx, matelas, { graine, teinte: drap, plis: 0.45, usure: 0.1 });
      ombreInterne(ctx, matelas, 0.08, 0.3);
      contourEncre(ctx, matelas, { ep: 0.022, graine });

      // Oreillers.
      const yo = haut + 0.2;
      const jeu = (p.tirage(5) - 0.5) * 0.1;
      if (modele === 1) {
        coussin(ctx, -lm * 0.25, yo, lm * 0.47, 0.32, drap, graine + 3, { angle: -0.05 + jeu });
        coussin(ctx, lm * 0.25, yo + 0.015, lm * 0.47, 0.32, eclaircir(drap, 0.2), graine + 4, { angle: 0.06 - jeu });
      } else {
        coussin(ctx, 0, yo, lm * 0.86, 0.33, eclaircir(drap, 0.2), graine + 3, { angle: jeu * 0.6 });
        if (modele === 2) coussin(ctx, lm * 0.17, yo + 0.09, 0.32, 0.24, eclaircir(couleur, 0.15), graine + 4, { angle: 0.25 + jeu, bouton: true });
      }

      couverture(ctx, p, couleur, drap, lm + 0.045, haut + 0.4, bas + 0.012);

      // Pied et tête de lit, plus hauts que tout le reste.
      latte(ctx, 0, h / 2 - pied / 2, l - 0.06, pied - 0.02, eclaircir(bois, 0.05), { graine: graine + 7, usure: p.usure });
      if (modele === 1) {
        rondin(ctx, 0, -h / 2 + tete / 2, l - 0.03, tete - 0.015, bois, { graine: graine + 8 });
      } else {
        const y = -h / 2 + tete / 2;
        latte(ctx, 0, y, l - 0.04, tete - 0.02, eclaircir(bois, 0.08), { graine: graine + 8, usure: p.usure, ep: 0.024 });
        if (modele === 2) {
          // Losanges sculptés, dorés.
          for (const x of [-0.27, 0, 0.27]) {
            const los = [{ x: x - 0.075, y }, { x, y: y - 0.034 }, { x: x + 0.075, y }, { x, y: y + 0.034 }];
            remplir(ctx, los, PALETTE.boisDore);
            biseau(ctx, los, 0.014, 0.9);
            filet(ctx, los, PALETTE.encre, 0.014, true);
          }
        } else {
          filet(ctx, [{ x: -l / 2 + 0.14, y }, { x: l / 2 - 0.14, y }], alpha(PALETTE.encre, 0.5));
        }
      }
      ombreInterne(ctx, rectangle(0, haut + 0.1, lm, 0.2), 0.02, 0.05);
      const t = modele === 2 ? 0.15 : 0.13;
      for (const s of [-1, 1]) {
        poteau(ctx, s * (l / 2 - t / 2 - 0.004), -h / 2 + tete / 2 + 0.004, t, eclaircir(bois, 0.14), graine + 10 + s, modele !== 2);
        poteau(ctx, s * (l / 2 - 0.058), h / 2 - pied / 2 - 0.006, 0.11, eclaircir(bois, 0.12), graine + 12 + s, modele !== 2);
      }
      patine(ctx, contour, p, 0.12);
    }),
  ];
}

/** Couverture qui retombe sur les côtés, drap replié par-dessus, un coin défait pour un modèle. */
function couverture(ctx: Ctx, p: Plan, couleur: string, drap: string, l: number, y0: number, y1: number): void {
  const { graine, modele } = p;
  const g = l / 2;
  const forme: Vec[] =
    modele === 1
      ? [{ x: -g, y: y0 }, { x: g * 0.3, y: y0 + 0.02 }, { x: g, y: y0 + 0.46 }, { x: g, y: y1 }, { x: -g, y: y1 }]
      : [{ x: -g, y: y0 }, { x: g, y: y0 }, { x: g, y: y1 }, { x: -g, y: y1 }];
  const bord = onduler(forme, 0.01, graine + 20);
  const clair = eclaircir(couleur, 0.55);
  etoffe(
    ctx,
    bord,
    {
      graine: graine + 20,
      teinte: couleur,
      plis: 0.95,
      usure: p.usure,
      motif: modele === 1 ? 'carreaux' : 'uni',
      teinte2: modele === 1 ? eclaircir(couleur, 0.62) : undefined,
      pas: 0.085,
      ep: 0.028,
      epaisseur: 0.055,
    },
    () => {
      if (modele === 0) {
        // Large galon doré au pied.
        for (const [y, e] of [[y1 - 0.2, 0.045], [y1 - 0.135, 0.016]] as const) {
          ctx.fillStyle = alpha(PALETTE.or, 0.85);
          ctx.fillRect(-g, y, l, e);
          ctx.fillStyle = alpha(PALETTE.encre, 0.45);
          ctx.fillRect(-g, y + e, l, 0.009);
          ctx.fillRect(-g, y - 0.009, l, 0.009);
        }
      } else if (modele === 2) {
        for (let k = 0; k < 4; k++) {
          const y = y0 + 0.36 + k * 0.21;
          ctx.fillStyle = alpha('#e6d9b8', 0.85);
          ctx.fillRect(-g, y, l, 0.055);
          ctx.fillStyle = alpha(assombrir(couleur, 0.35), 0.8);
          ctx.fillRect(-g, y + 0.068, l, 0.014);
          ctx.fillRect(-g, y - 0.027, l, 0.014);
        }
      }
      // Bosse du milieu : le lit est rembourré.
      const dg = ctx.createLinearGradient(-g, 0, g, 0);
      dg.addColorStop(0, alpha(PALETTE.fondOmbre, 0.3));
      dg.addColorStop(0.14, alpha(PALETTE.fondOmbre, 0));
      dg.addColorStop(0.3, alpha(PALETTE.jour, 0.13));
      dg.addColorStop(0.75, alpha(PALETTE.fondOmbre, 0));
      dg.addColorStop(1, alpha(PALETTE.fondOmbre, 0.42));
      ctx.fillStyle = dg;
      ctx.fillRect(-g, y0 - 0.1, l, y1 - y0 + 0.2);
    },
  );
  if (modele === 1) {
    // Coin rabattu : on voit l'envers clair de la couverture.
    const rabat = onduler([{ x: g * 0.3, y: y0 + 0.02 }, { x: g, y: y0 + 0.46 }, { x: g * 0.24, y: y0 + 0.4 }], 0.008, graine + 21);
    etoffe(ctx, rabat, { graine: graine + 21, teinte: clair, plis: 0.8 });
  } else {
    const repli = onduler(rectangleArrondi(0, y0 + 0.055, l + 0.01, 0.17, 0.03), 0.012, graine + 22);
    etoffe(ctx, repli, { graine: graine + 22, teinte: drap, plis: 0.5, usure: 0.05 }, () => {
      couture(ctx, [{ x: -g, y: y0 + 0.105 }, { x: g, y: y0 + 0.105 }], alpha(couleur, 0.9), false, 0.03);
    });
  }
}

