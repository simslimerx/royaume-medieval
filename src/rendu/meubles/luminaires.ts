import { bruit1 } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT, contourEncre, polyligneEncre, remplir } from '../encre';
import { ovale, polygoneRegulier, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne, versLumiere } from '../volume';
import { type Ctx, type Plan, eclairage, filet, objetMeuble, rivet } from './outils';

/** Bougies et lanternes : éteintes le jour, allumées à la tombée de la nuit (sauf si `env.eteint`). */

const CIRE = '#f4e4ba';
const allumage = (env: Env): number => (env.eteint ? 0 : Math.min(1, env.nuit * 3));

/** Mèche noire le jour ; la nuit, une petite langue de feu qui se couche et se redresse. */
function meche(ctx: Ctx, env: Env, x: number, y: number, t: number, graine: number): void {
  filet(ctx, [{ x, y }, { x: x + t * 0.35, y: y - t * 0.3 }], PALETTE.encre, t * 0.3);
  const feu = allumage(env);
  if (feu < 0.02) return;
  const a = -0.9 + 0.5 * bruit1(env.temps * 3, graine);
  const L = t * feu * (1 + 0.18 * bruit1(env.temps * 8, graine + 1));
  const langue = (k: number): Vec[] =>
    ([[-0.7, 0], [-0.4, -0.55], [0.35, -0.5], [1.5, 0], [0.35, 0.5], [-0.4, 0.55]] as const).map(([u, v]) => ({
      x: x + (Math.cos(a) * u - Math.sin(a) * v) * L * k,
      y: y + (Math.sin(a) * u + Math.cos(a) * v) * L * k,
    }));
  remplir(ctx, langue(1.2), alpha(PALETTE.braise, 0.85));
  remplir(ctx, langue(0.9), PALETTE.flamme);
  remplir(ctx, langue(0.5), '#fff7d8');
}

/** Bout de cire vu du dessus : rebord irrégulier, creux fondu, coulures. */
function cire(ctx: Ctx, env: Env, x: number, y: number, r: number, graine: number): void {
  for (const [a, l] of [[2.3, 1.55], [0.7, 1.35]] as const) {
    const bout = { x: x + Math.cos(a) * r * l, y: y + Math.sin(a) * r * l };
    filet(ctx, [{ x, y }, bout], PALETTE.encre, r * 0.62);
    filet(ctx, [{ x, y }, bout], assombrir(CIRE, 0.1), r * 0.38);
  }
  const bord = ovale(x, y, r, r, graine, 0.09, 0, 22);
  remplir(ctx, bord, CIRE);
  bomber(ctx, bord, 0.35);
  contourEncre(ctx, bord, { ep: 0.012, graine });
  const fondu = ovale(x, y, r * 0.55, r * 0.52, graine + 1, 0.08, 0, 16);
  remplir(ctx, fondu, assombrir('#ecd294', 0.1));
  filet(ctx, fondu, alpha(PALETTE.encreDouce, 0.55), 0.006, true);
  meche(ctx, env, x, y, r * 0.75, graine);
}

function coupelle(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  const forme = ovale(x, y, r, r, graine, 0.02, 0, 30);
  remplir(ctx, forme, teinte);
  bomber(ctx, forme, 0.6);
  contourEncre(ctx, forme, { ep: 0.017, graine });
  const creux = ovale(x, y, r * 0.76, r * 0.76, graine + 1, 0.02, 0, 26);
  remplir(ctx, creux, assombrir(teinte, 0.2));
  ombreInterne(ctx, creux, r * 0.25, 0.5);
  filet(ctx, creux, alpha(PALETTE.encre, 0.6), 0.007, true);
}

export function bougie(p: Plan) {
  const { graine, modele } = p;
  const R = p.l / 2;
  const contour = ovale(0, 0, R * 0.8, R * 0.8, graine, 0.02);
  return [
    objetMeuble(
      p,
      contour,
      (ctx, env) => {
        if (modele === 0) {
          // Bougeoir : coupelle de cuivre et anneau pour le doigt.
          const cuivre = p.nuance(p.teinte ?? PALETTE.cuivre, 1);
          const anneau = ovale(R * 0.74, R * 0.3, R * 0.24, R * 0.2, 3, 0.04, 0.4);
          contourEncre(ctx, anneau, { ep: 0.03, graine });
          contourEncre(ctx, anneau, { ep: 0.014, graine, couleur: eclaircir(cuivre, 0.25) });
          coupelle(ctx, -R * 0.1, -R * 0.05, R * 0.76, cuivre, graine);
          cire(ctx, env, -R * 0.1, -R * 0.05, R * 0.34, graine);
        } else if (modele === 1) {
          // Soucoupe de faïence à liseré, gros cierge.
          const faience = p.nuance(p.teinte ?? PALETTE.tissuCreme, 1, 0.05);
          coupelle(ctx, 0, 0, R * 0.92, faience, graine);
          filet(ctx, ovale(0, 0, R * 0.85, R * 0.85, graine, 0.01), alpha(PALETTE.tissuBleu, 0.9), 0.009, true);
          cire(ctx, env, 0, 0, R * 0.43, graine);
        } else {
          // Pot de terre rempli de suif, coulures sur le bord.
          const terre = p.nuance(p.teinte ?? eclaircir(PALETTE.brique, 0.25), 1);
          const pot = ovale(0, 0, R * 0.96, R * 0.96, graine, 0.03, 0, 30);
          remplir(ctx, pot, terre);
          bomber(ctx, pot, 0.45);
          contourEncre(ctx, pot, { ep: 0.02, graine });
          const suif = ovale(0, 0, R * 0.58, R * 0.58, graine + 1, 0.06, 0, 26);
          remplir(ctx, suif, CIRE);
          ombreInterne(ctx, suif, R * 0.22, 0.45);
          contourEncre(ctx, suif, { ep: 0.01, graine: graine + 1 });
          polyligneEncre(ctx, [{ x: -R * 0.42, y: R * 0.4 }, { x: -R * 0.6, y: R * 0.62 }], { ep: 0.024, couleur: CIRE, graine });
          filet(ctx, ovale(0, 0, R * 0.26, R * 0.24, graine, 0.1), alpha(PALETTE.encreDouce, 0.4), 0.006, true);
          meche(ctx, env, 0, 0, R * 0.27, graine);
        }
      },
      () => [eclairage(p, 0, 0)],
    ),
  ];
}

/** Lanterne posée : vitres en couronne autour d'un chapeau de métal, anse rabattue. */
export function lanterne(p: Plan) {
  const { graine, modele } = p;
  const R = p.l / 2;
  const cotes = modele ? 8 : 4;
  const base = modele ? polygoneRegulier(0, 0, R * 0.93, 8, 0.39) : rectangleArrondi(0, 0, R * 1.72, R * 1.72, 0.02);
  return [
    objetMeuble(
      p,
      base,
      (ctx, env) => {
        const L = versLumiere(ctx);
        const feu = allumage(env);
        const metal = p.nuance(p.teinte ?? (modele ? PALETTE.cuivre : PALETTE.fer), 1);
        remplir(ctx, base, metal);
        biseau(ctx, base, 0.02, 1);
        contourEncre(ctx, base, { ep: 0.024, graine });
        const tour = modele ? 0.39 : Math.PI / 4;
        const dehors = polygoneRegulier(0, 0, R * (modele ? 0.76 : 0.98), cotes, tour);
        const dedans = polygoneRegulier(0, 0, R * (modele ? 0.42 : 0.52), cotes, tour);
        for (let i = 0; i < cotes; i++) {
          const j = (i + 1) % cotes;
          const m = tour + ((i + 0.5) / cotes) * Math.PI * 2;
          const face = Math.cos(m) * L.x + Math.sin(m) * L.y;
          const verre = '#a9c3bd';
          const jour = face > 0 ? eclaircir(verre, face * 0.55) : assombrir(verre, -face * 0.4);
          remplir(ctx, [dehors[i]!, dehors[j]!, dedans[j]!, dedans[i]!], melanger(jour, i % 2 ? PALETTE.vitreEclairee : '#fff0c0', feu));
        }
        dehors.forEach((q, i) => filet(ctx, [q, dedans[i]!], assombrir(metal, 0.45), 0.014));
        filet(ctx, dehors, PALETTE.encre, 0.012, true);
        ombreContact(ctx, dedans, 0.02, 0.4 * (1 - feu));
        remplir(ctx, dedans, eclaircir(metal, 0.1));
        biseau(ctx, dedans, 0.022, 1);
        contourEncre(ctx, dedans, { ep: 0.016, graine: graine + 1 });
        // Trous d'aération du chapeau, par où l'on voit la flamme.
        for (let i = 0; i < cotes; i++) {
          const a = tour + (i / cotes) * Math.PI * 2 + Math.PI / cotes;
          const d = R * (modele ? 0.27 : 0.23);
          remplir(ctx, ovale(Math.cos(a) * d, Math.sin(a) * d, 0.01, 0.01, i, 0, 0, 8), melanger(PALETTE.encre, PALETTE.flamme, feu));
        }
        // Anse : une boucle de fil couchée sur le côté.
        const anse = Array.from({ length: 13 }, (_, i) => {
          const a = 0.35 + (i / 12) * Math.PI;
          return { x: Math.cos(a) * R * 0.72, y: Math.sin(a) * R * 0.86 };
        });
        polyligneEncre(ctx, anse, { ep: 0.026, graine });
        polyligneEncre(ctx, anse, { ep: TRAIT.detail, graine, couleur: eclaircir(metal, 0.4), tremblement: 0 });
        rivet(ctx, 0, 0, 0.014, PALETTE.or);
      },
      () => [eclairage(p, 0, 0)],
    ),
  ];
}
