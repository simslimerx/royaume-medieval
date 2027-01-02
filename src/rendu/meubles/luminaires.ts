import { sorteRiche } from '../../donnees/richesses-meubles';
import { bruit1, hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT, contourEncre, polyligneEncre, remplir } from '../encre';
import { courbe, ovale, polygoneRegulier, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne, versLumiere } from '../volume';
import { flammes } from './feux';
import { type Ctx, type Plan, boule, eclairage, filet, latte, objetMeuble, rivet } from './outils';

/** Bougies, torches, lanternes et chandeliers : éteintes le jour, allumées à la tombée de la nuit (sauf si `env.eteint`). */

const CIRE = '#f4e4ba';
export const allumage = (env: Env): number => (env.eteint ? 0 : Math.min(1, env.nuit * 3));

/** Mèche noire le jour ; la nuit, une petite langue de feu qui se couche et se redresse. */
export function meche(ctx: Ctx, env: Env, x: number, y: number, t: number, graine: number): void {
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
export function cire(ctx: Ctx, env: Env, x: number, y: number, r: number, graine: number): void {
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

export function coupelle(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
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
  // Bonne : de l'acier poli ; belle : du laiton et quatre boules ; superbe : de l'or et des rubis.
  const riche = sorteRiche(p.fiche.id)?.richesse ?? 0;
  const base = modele ? polygoneRegulier(0, 0, R * 0.93, 8, 0.39) : rectangleArrondi(0, 0, R * 1.72, R * 1.72, 0.02);
  return [
    objetMeuble(
      p,
      base,
      (ctx, env) => {
        const L = versLumiere(ctx);
        const feu = allumage(env);
        const metal = p.nuance(p.teinte ?? (riche ? ['', '#8a8d9a', '#c9973f', '#e8b94a'][riche]! : modele ? PALETTE.cuivre : PALETTE.fer), 1);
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
        if (riche) filet(ctx, polygoneRegulier(0, 0, R * (modele ? 0.86 : 1.12), cotes, tour), riche > 1 ? '#fff0c0' : '#e3e6ee', 0.007, true);
        if (riche > 1) for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; const d = R * (modele ? 0.9 : 1.12); boule(ctx, Math.cos(a) * d, Math.sin(a) * d, 0.021, '#ecc25a', i); if (riche === 3) remplir(ctx, ovale(Math.cos(a) * d, Math.sin(a) * d, 0.011, 0.011, 1, 0, 0, 10), '#bf2440'); }
      },
      () => [eclairage(p, 0, 0)],
    ),
  ];
}

/** Tête de torche : étoffe goudronnée serrée par du fil ; noire le jour, en feu la nuit. */
function teteDeTorche(ctx: Ctx, env: Env, x: number, y: number, r: number, graine: number): void {
  const feu = allumage(env);
  const tete = ovale(x, y, r, r, graine, 0.07, 0, 24);
  ombreContact(ctx, tete, 0.02, 0.5);
  remplir(ctx, tete, melanger('#4b3a36', '#8a3a1c', feu * 0.8));
  for (const k of [-0.5, 0, 0.5]) filet(ctx, courbe([{ x: x - r * 0.8, y: y + k * r - r * 0.25 }, { x, y: y + k * r + r * 0.12 }, { x: x + r * 0.8, y: y + k * r - r * 0.2 }], 5), alpha('#b59a6a', 0.75), 0.009);
  bomber(ctx, tete, 0.65);
  contourEncre(ctx, tete, { ep: 0.02, graine });
  // Cœur de poix, avec un peu de cendre.
  remplir(ctx, ovale(x, y, r * 0.42, r * 0.4, graine + 1, 0.12, 0, 16), '#1f1518');
  remplir(ctx, ovale(x - r * 0.12, y - r * 0.1, r * 0.14, r * 0.1, graine, 0.1, 0.4, 10), '#a8988c');
  if (feu > 0.02) flammes(ctx, x, y, r * 1.35 * feu, r * 1.35 * feu, graine, env.temps);
}

/** Torche tombée de son support : manche et étoffe brûlée, couchés en travers. */
function torcheAuSol(p: Plan) {
  const { graine } = p;
  const a = 0.35 + (p.tirage(21) - 0.5) * 1.1 + (p.tirage(22) < 0.5 ? Math.PI : 0);
  const au = (x: number, y: number): Vec => ({ x: Math.cos(a) * x - Math.sin(a) * y, y: Math.sin(a) * x + Math.cos(a) * y });
  const contour = [au(-0.2, -0.024), au(0.1, -0.03), au(0.14, -0.058), au(0.225, -0.03), au(0.225, 0.03), au(0.14, 0.058), au(0.1, 0.03), au(-0.2, 0.024)];
  return [
    objetMeuble({ ...p, fiche: { ...p.fiche, hauteur: 0.08 } }, contour, (ctx) => {
      ctx.rotate(a);
      // Un peu de suie et de cendre au sol, du côté de la tête.
      for (const k of [1, 0.7]) remplir(ctx, ovale(0.2, 0.005, 0.085 * k, 0.07 * k, graine + 3, 0.2, 0, 18), alpha('#2a1f22', 0.16));
      latte(ctx, -0.045, 0, 0.31, 0.048, p.nuance('#8a5f3a', 2), { graine, ep: 0.02, arrondi: 0.014 });
      for (const x of [0.075, 0.092]) filet(ctx, [{ x, y: -0.027 }, { x: x + 0.004, y: 0.027 }], '#b59a6a', 0.011);
      const tete = courbe([{ x: 0.1, y: -0.026 }, { x: 0.135, y: -0.055 }, { x: 0.19, y: -0.05 }, { x: 0.226, y: -0.016 }, { x: 0.222, y: 0.024 }, { x: 0.185, y: 0.052 }, { x: 0.13, y: 0.054 }, { x: 0.1, y: 0.026 }], 5);
      ombreContact(ctx, tete, 0.02, 0.5);
      remplir(ctx, tete, '#4b3a36');
      for (const x of [0.128, 0.16, 0.19]) filet(ctx, courbe([{ x, y: -0.05 }, { x: x + 0.012, y: 0 }, { x: x - 0.004, y: 0.05 }], 5), alpha('#b59a6a', 0.75), 0.009);
      bomber(ctx, tete, 0.6);
      contourEncre(ctx, tete, { ep: 0.02, graine });
      remplir(ctx, ovale(0.212, 0.002, 0.013, 0.022, graine, 0.1, 0, 14), '#1f1518');
      for (let i = 0; i < 5; i++) remplir(ctx, ovale(0.225 + 0.05 * hacher(graine, i, 41), (hacher(graine, i, 42) - 0.5) * 0.12, 0.006 + 0.004 * hacher(graine, i, 43), 0.005, i, 0.15, 0, 7), i % 2 ? '#a8988c' : '#3a2c2e');
    }),
  ];
}

export function torche(p: Plan) {
  if (p.decroche && p.modele === 1) return torcheAuSol(p);
  const { l, h, graine, modele } = p;
  const R = Math.min(l, h) / 2;
  const fer = p.nuance(p.teinte ?? '#5a5962', 1, 0.08);
  if (modele === 1) {
    // Support mural : platine au mur, bras de fer, torche penchée vers la pièce.
    const tete = { x: 0, y: h * 0.18 };
    const contour = [{ x: -0.06, y: -h / 2 }, { x: 0.06, y: -h / 2 }, { x: R * 0.6, y: tete.y }, { x: 0, y: h / 2 - 0.02 }, { x: -R * 0.6, y: tete.y }];
    return [
      objetMeuble(
        p,
        contour,
        (ctx, env) => {
          const platine = rectangleArrondi(0, -h / 2 + 0.018, 0.17, 0.036, 0.01);
          ombreContact(ctx, platine, 0.02, 0.5);
          remplir(ctx, platine, fer);
          biseau(ctx, platine, 0.012, 1);
          contourEncre(ctx, platine, { ep: 0.018, graine });
          for (const s of [-1, 1]) {
            rivet(ctx, s * 0.062, -h / 2 + 0.018, 0.009, fer);
            const bras = courbe([{ x: s * 0.03, y: -h / 2 + 0.03 }, { x: s * 0.062, y: -h * 0.12 }, { x: s * 0.05, y: tete.y - 0.02 }], 6);
            filet(ctx, bras, PALETTE.encre, 0.026);
            filet(ctx, bras, eclaircir(fer, 0.25), 0.012);
          }
          latte(ctx, 0, -h * 0.13, h * 0.5, 0.045, p.nuance('#8a5f3a', 2), { angle: Math.PI / 2, graine, ep: 0.02, arrondi: 0.012 });
          filet(ctx, ovale(0, tete.y, R * 0.6, R * 0.6, graine, 0.02), PALETTE.encre, 0.034, true);
          filet(ctx, ovale(0, tete.y, R * 0.6, R * 0.6, graine, 0.02), eclaircir(fer, 0.2), 0.016, true);
          teteDeTorche(ctx, env, tete.x, tete.y, R * 0.48, graine);
        },
        () => [eclairage(p, tete.x, tete.y)],
      ),
    ];
  }
  // Trépied de fer forgé, couronne à griffes.
  return [
    objetMeuble(
      p,
      ovale(0, 0, R * 0.6, R * 0.6, graine, 0.02),
      (ctx, env) => {
        const tour = Math.PI / 6 + (p.tirage(3) - 0.5) * 0.3;
        for (let i = 0; i < 3; i++) {
          const a = tour + (i / 3) * Math.PI * 2;
          const bout = { x: Math.cos(a) * (R - 0.018), y: Math.sin(a) * (R - 0.018) };
          const pied = courbe([{ x: Math.cos(a) * R * 0.3, y: Math.sin(a) * R * 0.3 }, { x: Math.cos(a + 0.16) * R * 0.7, y: Math.sin(a + 0.16) * R * 0.7 }, bout], 6);
          filet(ctx, pied, PALETTE.encre, 0.034);
          filet(ctx, pied, eclaircir(fer, 0.18), 0.016);
          boule(ctx, bout.x, bout.y, 0.015, fer, graine);
        }
        coupelle(ctx, 0, 0, R * 0.62, fer, graine);
        for (let i = 0; i < 6; i++) {
          const a = tour + (i / 6) * Math.PI * 2;
          filet(ctx, [{ x: Math.cos(a) * R * 0.66, y: Math.sin(a) * R * 0.66 }, { x: Math.cos(a) * R * 0.4, y: Math.sin(a) * R * 0.4 }], PALETTE.encre, 0.022);
          filet(ctx, [{ x: Math.cos(a) * R * 0.64, y: Math.sin(a) * R * 0.64 }, { x: Math.cos(a) * R * 0.42, y: Math.sin(a) * R * 0.42 }], eclaircir(fer, 0.4), 0.009);
        }
        teteDeTorche(ctx, env, 0, 0, R * 0.42, graine);
      },
      () => [eclairage(p, 0, 0)],
    ),
  ];
}

/** Chandelier à `n` branches galbées, centré en (x, y), de rayon `R`. Sert aussi, éteint, sur les tables. */
export function candelabre(ctx: Ctx, env: Env, x: number, y: number, R: number, n: number, laiton: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  // Pied : disque mouluré, sous les branches.
  const pied = ovale(0, 0, R * 0.56, R * 0.56, graine, 0.012, 0, 32);
  ombreContact(ctx, pied, 0.04, 0.55);
  remplir(ctx, pied, melanger(laiton, '#8a4f22', 0.3));
  bomber(ctx, pied, 0.45);
  contourEncre(ctx, pied, { ep: 0.022, graine });
  filet(ctx, ovale(0, 0, R * 0.43, R * 0.43, graine, 0.01, 0, 28), alpha(PALETTE.encre, 0.6), 0.01, true);
  filet(ctx, ovale(0, 0, R * 0.47, R * 0.47, graine, 0.01, 0, 28), alpha(PALETTE.jour, 0.55), 0.008, true);
  const rc = R * (n > 3 ? 0.27 : 0.3);
  const tour = -Math.PI / 2;
  const branche = n > 3 ? n - 1 : n;
  const bouts = Array.from({ length: branche }, (_, i) => tour + (n > 3 ? Math.PI / 4 : 0) + (i / branche) * Math.PI * 2);
  const ep = Math.max(0.016, R * 0.085);
  for (const a of bouts) {
    const pt = (r: number, d: number): Vec => ({ x: Math.cos(a + d) * r, y: Math.sin(a + d) * r });
    const bras = courbe([pt(0, 0), pt(R * 0.3, 0.42), pt(R * 0.55, 0.12), pt(R - rc, 0)], 8);
    filet(ctx, bras.map((q) => ({ x: q.x + 0.012, y: q.y + 0.016 })), alpha(PALETTE.fondOmbre, 0.4), ep * 2);
    filet(ctx, bras, PALETTE.encre, ep * 2);
    filet(ctx, bras, laiton, ep * 1.15);
    filet(ctx, bras.map((q) => ({ x: q.x - ep * 0.2, y: q.y - ep * 0.25 })), alpha('#fff6cf', 0.75), ep * 0.35);
    // Volute à mi-bras.
    const v = pt(R * 0.46, -0.16);
    boule(ctx, v.x, v.y, R * 0.055, laiton, graine);
  }
  for (const [i, a] of bouts.entries()) porteBougie(ctx, env, Math.cos(a) * (R - rc), Math.sin(a) * (R - rc), rc, laiton, graine + i);
  if (n > 3) porteBougie(ctx, env, 0, 0, rc * 1.12, laiton, graine + 9);
  else boule(ctx, 0, 0, R * 0.15, eclaircir(laiton, 0.12), graine);
  ctx.restore();
}

export function porteBougie(ctx: Ctx, env: Env, x: number, y: number, r: number, laiton: string, graine: number): void {
  ombreContact(ctx, ovale(x, y, r, r, graine, 0.02, 0, 20), 0.025, 0.5);
  coupelle(ctx, x, y, r, eclaircir(laiton, 0.08), graine);
  cire(ctx, env, x, y, r * 0.6, graine);
}

export function chandelier(p: Plan) {
  const { l, h, graine, modele } = p;
  const R = Math.min(l, h) / 2 - 0.006;
  const laiton = p.nuance(p.teinte ?? '#efb545', 1, 0.07);
  return [
    objetMeuble(
      p,
      ovale(0, 0, R * 0.56, R * 0.56, graine, 0.012, 0, 32),
      (ctx, env) => {
        ctx.save();
        ctx.rotate((p.tirage(2) - 0.5) * 0.3);
        candelabre(ctx, env, 0, 0, R, modele ? 5 : 3, laiton, graine);
        ctx.restore();
      },
      () => [eclairage(p, 0, 0)],
    ),
  ];
}
