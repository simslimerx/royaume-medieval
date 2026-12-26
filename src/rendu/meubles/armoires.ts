import type { Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, ombreContact, ombreInterne } from '../volume';
import { type Ctx, type Plan, boule, filet, fleuron, latte, lustre, objetMeuble, patine, plateau, rivet } from './outils';
import { lingePlie } from './vaisselle';

/** Armoire (niveau 4) : corniche moulurée vue du dessus, battants et poignées du côté y positif. */

export function armoire(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(p.teinte ?? ['#8a4f2c', '#73472e', '#96592f'][modele]!, 1, 0.1);
  const laiton = p.nuance(PALETTE.or, 2, 0.06);
  // Le battant ouvert prend la place de l'avant : le corps recule, la place au sol reste la même.
  const H = modele === 2 ? h - 0.24 : h - 0.085;
  const cy = -h / 2 + H / 2;
  const bas = cy + H / 2;
  const corps = rectangleArrondi(0, cy, l, H, 0.015);
  return [
    objetMeuble(p, corps, (ctx) => {
      if (modele === 2) {
        entrouverte(ctx, p, bois, laiton, bas);
      } else {
        // Les deux battants dépassent un peu sous la corniche.
        for (const s of [-1, 1]) {
          latte(ctx, s * l * 0.232, bas + 0.008, l * 0.455, 0.09, eclaircir(bois, 0.02), { graine: graine + s, usure: 0.1, ep: 0.022 });
        }
        for (const s of [-1, 1]) boule(ctx, s * 0.055, bas + 0.056, 0.021, laiton, graine);
      }
      corniche(ctx, p, cy, H, bois, laiton);
      patine(ctx, corps, p, 0.1);
      contourEncre(ctx, corps, { ep: 0.036, graine });
    }),
  ];
}

/** Dessus : trois ressauts de moulure, puis deux panneaux en creux ou ferrés. */
function corniche(ctx: Ctx, p: Plan, cy: number, H: number, bois: string, laiton: string): void {
  const { l, modele, graine } = p;
  const corps = rectangleArrondi(0, cy, l, H, 0.015);
  ombreContact(ctx, corps, 0.04, 0.5);
  remplir(ctx, corps, eclaircir(bois, 0.12));
  for (const s of [-1, 1]) latte(ctx, 0, cy + s * (H / 2 - 0.035), l, 0.07, eclaircir(bois, 0.16), { graine: graine + 5 + s, usure: 0.1, ep: 0.014 });
  for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.035), cy, H, 0.07, eclaircir(bois, 0.16), { angle: Math.PI / 2, graine: graine + 8 + s, usure: 0.1, ep: 0.014 });
  // Onglets aux quatre coins.
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) filet(ctx, [{ x: (sx * l) / 2, y: cy + (sy * H) / 2 }, { x: sx * (l / 2 - 0.07), y: cy + sy * (H / 2 - 0.07) }], alpha(PALETTE.encre, 0.75), 0.014);
  biseau(ctx, corps, 0.026, 1);
  const ressaut = rectangle(0, cy, l - 0.14, H - 0.14);
  remplir(ctx, ressaut, assombrir(bois, 0.4));
  plateau(ctx, 0, cy, l - 0.14, H - 0.14, 3, bois, { graine: graine + 1, usure: 0.15 });
  ombreInterne(ctx, ressaut, 0.035, 0.6);
  contourEncre(ctx, ressaut, { ep: 0.02, graine });
  const lp = (l - 0.14) / 2 - 0.06;
  const hp = H - 0.14 - 0.08;
  if (modele === 1) {
    // Deux vantaux de planches, tenus par de longues pentures de fer à fleur de lys.
    const fer = p.nuance('#5d5c66', 3, 0.06);
    for (const s of [-1, 1]) {
      const x = s * (lp / 2 + 0.03);
      const vantail = rectangle(x, cy, lp, hp);
      ombreContact(ctx, vantail, 0.02, 0.5);
      for (let i = 0; i < 5; i++) latte(ctx, x + ((i + 0.5) / 5 - 0.5) * lp, cy, hp, lp / 5, p.nuance(eclaircir(bois, 0.12), 40 + i, 0.1), { angle: Math.PI / 2, graine: graine + i * s, usure: 0.25, ep: 0.014, arrondi: 0.004 });
      contourEncre(ctx, vantail, { ep: 0.022, graine: graine + s });
      for (const y of [cy - hp * 0.27, cy + hp * 0.27]) penture(ctx, s * (lp + 0.045), y, -s, lp * 0.8, fer, graine);
      // Anneau de tirage sur sa platine.
      const xa = s * 0.085;
      boule(ctx, xa, cy, 0.026, fer, graine);
      const anneau = ovale(xa, cy + 0.028, 0.026, 0.03, graine, 0.02, 0, 18);
      filet(ctx, anneau, PALETTE.encre, 0.024, true);
      filet(ctx, anneau, laiton, 0.011, true);
    }
    return;
  }
  for (const s of [-1, 1]) {
    // Panneau en pointe de diamant : quatre pentes, filet de laiton, fleuron au centre.
    const x = s * (lp / 2 + 0.03);
    const cadre = rectangle(x, cy, lp, hp);
    ombreContact(ctx, cadre, 0.02, 0.5);
    remplir(ctx, cadre, eclaircir(bois, 0.08));
    const f = Math.min(0.075, hp * 0.3);
    const haut = rectangle(x, cy, lp - 2 * f, hp - 2 * f);
    for (const [i, k] of [[0, 0.24], [1, -0.18], [2, -0.34], [3, 0.12]] as const) {
      const j = (i + 1) % 4;
      remplir(ctx, [cadre[i]!, cadre[j]!, haut[j]!, haut[i]!], k > 0 ? eclaircir(bois, k) : assombrir(bois, -k));
      filet(ctx, [cadre[i]!, haut[i]!], alpha(PALETTE.encre, 0.7), 0.012);
    }
    remplir(ctx, haut, eclaircir(bois, 0.14));
    latte(ctx, x, cy, lp - 2 * f, hp - 2 * f, eclaircir(bois, 0.12), { graine: graine + 20 + s, usure: 0.1, ep: 0.014, arrondi: 0.004 });
    lustre(ctx, cadre, graine + s, 0.2);
    contourEncre(ctx, cadre, { ep: 0.018, graine: graine + s });
    filet(ctx, rectangle(x, cy, lp - 2 * f + 0.028, hp - 2 * f + 0.028), laiton, 0.011, true);
    if (modele === 0) {
      fleuron(ctx, x, cy, 0.075, 8, PALETTE.encre, laiton);
      fleuron(ctx, x, cy, 0.063, 8, laiton, '#fff0b8');
    }
  }
}

/** Penture de fer : bande qui s'affine, deux volutes et une pointe. Part de (x, y) dans le sens `s`. */
function penture(ctx: Ctx, x: number, y: number, s: number, L: number, fer: string, graine: number): void {
  const pt = (u: number, v: number): Vec => ({ x: x + s * u, y: y + v });
  for (const c of [-1, 1]) {
    const volute = courbe([pt(L * 0.55, 0), pt(L * 0.68, c * 0.02), pt(L * 0.76, c * 0.052), pt(L * 0.66, c * 0.058)], 6);
    filet(ctx, volute, PALETTE.encre, 0.03);
    filet(ctx, volute, eclaircir(fer, 0.15), 0.013);
  }
  const bande = [pt(0, -0.03), pt(L * 0.6, -0.019), pt(L * 0.82, -0.012), pt(L * 0.88, -0.026), pt(L, 0), pt(L * 0.88, 0.026), pt(L * 0.82, 0.012), pt(L * 0.6, 0.019), pt(0, 0.03)];
  ombreContact(ctx, bande, 0.022, 0.5);
  remplir(ctx, bande, fer);
  biseau(ctx, bande, 0.013, 1);
  filet(ctx, bande, PALETTE.encre, 0.015, true);
  for (const u of [0.1, 0.35, 0.6]) rivet(ctx, x + s * u * L, y, 0.01, fer);
  boule(ctx, x, y, 0.018, fer, graine);
}

/** Battant gauche fermé, battant droit tourné vers la pièce ; le linge plié se voit dans l'ouverture. */
function entrouverte(ctx: Ctx, p: Plan, bois: string, laiton: string, bas: number): void {
  const { l, h, graine } = p;
  const x0 = 0.01;
  const x1 = l / 2 - 0.03;
  const libre = h / 2 - bas;
  latte(ctx, -l * 0.232, bas + 0.008, l * 0.455, 0.09, eclaircir(bois, 0.02), { graine, usure: 0.1, ep: 0.022 });
  boule(ctx, -0.055, bas + 0.056, 0.021, laiton, graine);
  // Fond sombre de l'ouverture, puis trois piles qui dépassent des rayons.
  const vide = [{ x: x0, y: bas - 0.06 }, { x: x1, y: bas - 0.06 }, { x: x1, y: bas + 0.03 }, { x: x0, y: bas + 0.12 }];
  remplir(ctx, vide, assombrir(bois, 0.8));
  contourEncre(ctx, vide, { ep: 0.02, graine });
  const couleurs = [p.nuance(PALETTE.tissuBleu, 11), p.nuance('#eee2c4', 12, 0.05), p.nuance(PALETTE.tissuRouge, 13)];
  [[0.1, 0.17, 0.082], [0.29, 0.18, 0.05], [0.475, 0.16, 0.022]].forEach(([x, w, y], i) => {
    lingePlie(ctx, x0 + x!, bas + y! - 0.025, w!, 0.14, couleurs[i]!, graine + i, (p.tirage(20 + i) - 0.5) * 0.08);
  });
  // Le battant, vu par la tranche, avec sa poignée.
  const lb = Math.hypot(x1 - x0, libre - 0.05);
  const a = Math.atan2(libre - 0.05, x0 - x1);
  const c = { x: x1 + (Math.cos(a) * lb) / 2, y: bas + 0.025 + (Math.sin(a) * lb) / 2 };
  const porte = rectangle(c.x, c.y, lb, 0.05, a);
  ombreContact(ctx, porte, 0.05, 0.6);
  latte(ctx, c.x, c.y, lb, 0.052, eclaircir(bois, 0.16), { angle: a, graine: graine + 3, usure: 0.1, ep: 0.024 });
  boule(ctx, x1 + Math.cos(a) * lb * 0.9 + 0.006, bas + 0.025 + Math.sin(a) * lb * 0.9 + 0.036, 0.018, laiton, graine);
}
