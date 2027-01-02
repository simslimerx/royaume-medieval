import { METAUX } from '../../donnees/finitions';
import type { Env, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { candelabre } from './luminaires';
import { coffret, coffretOuvert, collier, coquille, couronneSurCoussin, flacon, mappemonde, pendule, porcelaine, sablier, statuette } from './objets';
import { boiseries, borderFini, essences, matieres, metalBati, metalDe, sertir } from './finir';
import { baguette, bouquet, dorure, etoile, frange, gemme, losanges, marbre, metal, perles, profil, rinceau, rosaceIncrustee, velours } from './ornements';
import { type Ctx, type Plan, type PlanFiche, boule, etoffe, filet, latte, lustre, objetMeuble, onduler, patine, plateau } from './outils';
import { pieces } from './papeterie';
import { bouteille, coupeDeFruits, lingePlie, pichet, planchePain } from './vaisselle';

/** Rangements des niveaux 5 à 9. Deux formes : le meuble bas dont on voit le dessus garni, le meuble haut dont on voit la corniche. */

/** Dessus de bois encadré : planches, moulure, puis le décor de bord propre à la finition. */
function dessusDeBois(ctx: Ctx, p: Plan, forme: readonly Vec[], bois: string, moulure: string, metalClair: string, marge: number): void {
  const { l, h, graine, bati: f } = p;
  const usure = f.id === 'brut' ? 0.9 : 0;
  ombreContact(ctx, forme, 0.04, 0.55);
  const dedans = decaler(forme, -marge);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  plateau(ctx, 0, 0, l + 0.1, h + 0.1, 4, moulure, { graine: graine + 3, usure });
  tracer(ctx, dedans);
  ctx.clip();
  plateau(ctx, 0, 0, l, h, 3, bois, { graine: graine + 4, usure });
  // Peinture à la caséine : l'aplat laisse à peine deviner le fil du bois.
  if (f.peinture) remplir(ctx, dedans, alpha(bois, 0.62));
  ctx.restore();
  ombreInterne(ctx, dedans, 0.025, 0.45);
  lustre(ctx, forme, graine, f.lustre);
  borderFini(ctx, p, forme, marge, metalClair);
}

export function meubleBas(p: Plan) {
  const { l, h, modele, graine, bati: f } = p;
  // La forme vient de la fiche, le décor de la finition.
  const galbe = p.fiche.id === 'commode';
  const m = matieres(p);
  const bois = p.teinte ? p.nuance(p.teinte, 1, 0.07) : f.id === 'cire' ? p.nuance(['#99572c', '#8c4f29', '#a26034'][modele]!, 1, 0.07) : m.bois;
  const moulure = f.id === 'cire' ? p.nuance(eclaircir(bois, 0.16), 2, 0.05) : m.moulure;
  const ouvert = galbe ? 0.17 : 0;
  const y0 = -h / 2;
  const bas = h / 2 - 0.05 - ouvert;
  // Façade droite pour le buffet, galbée en trois vagues pour la commode.
  const front = galbe ? profil(l, [[0, bas], [0.32, bas - 0.012], [0.62, bas - 0.05], [0.86, bas - 0.045], [1, bas - 0.075]]) : [{ x: -l / 2, y: bas - 0.03 }, { x: -l / 2 + 0.03, y: bas }, { x: l / 2 - 0.03, y: bas }, { x: l / 2, y: bas - 0.03 }];
  const contour = [{ x: l / 2, y: y0 }, { x: -l / 2, y: y0 }, ...front].reverse();
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const laiton = metalBati(p, env, 3);
      if (ouvert) soieries(ctx, p, bas - 0.02, bas + ouvert, bois, laiton);
      // Tiroirs ou vantaux qui dépassent sous le plateau, avec leurs boutons.
      const n = galbe ? 2 : 3;
      for (let i = 0; i < n; i++) {
        if (ouvert && i === (modele === 1 ? 0 : 1)) continue;
        const x = ((i + 0.5) / n - 0.5) * (l - 0.16);
        const y = bas - (galbe ? 0.012 : -0.006);
        latte(ctx, x, y, (l - 0.2) / n, 0.07, eclaircir(bois, 0.06), { graine: graine + i, usure: 0, ep: 0.022 });
        if (galbe) {
          const anse = [{ x: x - 0.07, y: y + 0.03 }, { x: x - 0.05, y: y + 0.052 }, { x: x + 0.05, y: y + 0.052 }, { x: x + 0.07, y: y + 0.03 }];
          dorure(ctx, anse, laiton, 0.014);
        } else for (const s of [-1, 1]) boule(ctx, x + s * 0.045, y + 0.034, 0.016, laiton, graine);
      }
      dessusDeBois(ctx, p, contour, bois, moulure, laiton, f.ornement >= 3 || galbe ? 0.075 : 0.06);
      if (galbe) etoile(ctx, 0, bas - 0.04, 0.035, 8, 0.5, laiton, assombrir(laiton, 0.4));
      biseau(ctx, contour, 0.028, 1);
      patine(ctx, contour, p, 0.04);
      contourEncre(ctx, contour, { ep: 0.036, graine });
      const cy = (y0 + bas) / 2 + (galbe ? -0.012 : 0);
      if (galbe) garnirCommode(ctx, p, cy, metalDe(p, env, 3));
      else garnirBuffet(ctx, p, cy, metalDe(p, env, 3));
    }),
  ];
}

/** Plat rond de métal ou de faïence : marli, ombilic, reflet. */
function plat(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number, decor?: string): void {
  const rond = (k: number): Vec[] => ovale(x, y, r * k, r * k, graine, 0.008, 0, 34);
  ombreContact(ctx, rond(1), 0.03, 0.5);
  if (decor) {
    remplir(ctx, rond(1), teinte);
    bomber(ctx, rond(1), 0.35);
    contourEncre(ctx, rond(1), { ep: 0.018, graine });
  } else metal(ctx, rond(1), teinte, graine, { ep: 0.018 });
  ombreInterne(ctx, rond(0.62), r * 0.18, 0.4);
  filet(ctx, rond(0.62), alpha(PALETTE.encre, 0.65), 0.009, true);
  if (!decor) return;
  filet(ctx, rond(0.93), decor, 0.009, true);
  perles(ctx, rond(0.79), r * 0.3, r * 0.055, decor);
  etoile(ctx, x, y, r * 0.42, 8, 0.45, decor, assombrir(decor, 0.3));
}

/** Buffet du négociant : la bonne vaisselle, serrée sur le plateau. */
function garnirBuffet(ctx: Ctx, p: PlanFiche, cy: number, laiton: string): void {
  const { l, h, modele, graine } = p;
  if (modele === 0) {
    const etain = p.nuance('#b4b9c1', 11, 0.04);
    [-0.37, -0.2, -0.03].forEach((u, i) => plat(ctx, u * l, cy + (i & 1 ? -0.03 : 0.02), 0.13, etain, graine + i));
    pichet(ctx, l * 0.14, cy - 0.02, 0.085, etain, graine + 4, 2.4);
    bouteille(ctx, l * 0.26, cy - 0.07, 0.055, '#8e2436', graine);
    for (const [u, v] of [[0.25, 0.09], [0.345, 0.04], [0.4, -0.09], [0.42, 0.1]] as const) gobelet(ctx, l * u, cy + v, 0.046, etain, graine + 7);
  } else if (modele === 1) {
    const bleu = p.nuance('#3c6b9c', 11, 0.06);
    const t = onduler(rectangle(0, cy, l * 0.84, h * 0.46), 0.006, graine);
    for (const s of [-1, 1]) frange(ctx, { x: s * l * 0.42, y: cy - s * h * 0.22 }, { x: s * l * 0.42, y: cy + s * h * 0.22 }, 0.03, '#e9d9ae', 1);
    etoffe(ctx, t, { graine, teinte: p.nuance(p.teinte ?? '#ead9b0', 12, 0.04), plis: 0.4, usure: 0, epaisseur: 0.02 }, () => {
      for (const s of [-1, 1]) rinceau(ctx, -l * 0.39, cy + s * h * 0.18, l * 0.39, cy + s * h * 0.18, 0.02, 16, '#b8433a', '#b8433a', false);
    });
    for (const s of [-1, 1]) {
      plat(ctx, s * l * 0.29, cy, 0.135, '#efe8d8', graine + s, bleu);
      pichet(ctx, s * l * 0.13, cy + s * 0.05, 0.058, '#efe8d8', graine + s, s * 1.2);
    }
    plat(ctx, 0, cy, 0.11, '#efe8d8', graine + 3, bleu);
  } else {
    coupeDeFruits(ctx, 0, cy, 0.175, laiton, graine);
    [['#8e2436', -0.27, -0.07], ['#3e6a47', -0.35, 0.03], ['#c98a2e', -0.22, 0.09]].forEach(([c, u, v], i) => bouteille(ctx, (u as number) * l, cy + (v as number), 0.058, c as string, graine + i));
    planchePain(ctx, l * 0.27, cy, 0.05, graine);
    for (const v of [-0.08, 0.06]) gobelet(ctx, l * 0.42, cy + v, 0.045, '#b4b9c1', graine);
  }
}

/** Gobelet de métal vide. */
function gobelet(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  const g = ovale(x, y, r, r, graine, 0.02, 0, 22);
  ombreContact(ctx, g, 0.02, 0.5);
  metal(ctx, g, teinte, graine, { ep: 0.015 });
  remplir(ctx, ovale(x, y, r * 0.62, r * 0.62, graine, 0.02, 0, 18), '#4a4650');
}

/** Commode du bourgeois : la toilette de la dame, sur un chemin de soie. */
function garnirCommode(ctx: Ctx, p: PlanFiche, cy: number, laiton: string): void {
  const { l, h, modele, graine } = p;
  const soie = p.nuance(['#e9b9ae', '#a9c4dc', '#b9d0a4'][modele]!, 14, 0.04);
  const W = h * 0.44;
  const nappe = onduler(rectangle(0, cy, l * 0.82, W), 0.006, graine);
  for (const s of [-1, 1]) frange(ctx, { x: s * l * 0.41, y: cy - (s * W) / 2 }, { x: s * l * 0.41, y: cy + (s * W) / 2 }, 0.03, laiton, 1);
  etoffe(ctx, nappe, { graine, teinte: soie, plis: 0.35, usure: 0, epaisseur: 0.02 }, () => filet(ctx, rectangle(0, cy, l * 0.82 - 0.05, W - 0.05), '#fbf4e4', 0.022, true));
  const s = modele === 1 ? -1 : 1;
  bouquet(ctx, -s * l * 0.27, cy, 0.145, modele === 1 ? ['#e8dfee', '#8f5fae', '#f1c14e'] : ['#c9343f', '#f1c14e', '#fbf4e4', '#d9728a'], METAUX.argent, graine);
  if (modele === 2) coffretOuvert(ctx, 0.02, cy, 0.34, 0.25, '#7c3b2a', '#27549a', laiton, ['#bf2440', '#1f9a66'], graine);
  else coffret(ctx, 0.02, cy, 0.31, 0.21, p.nuance(modele ? '#34648f' : '#9b3f33', 13), laiton, graine);
  // Miroir à main, d'argent.
  const x = s * l * 0.26;
  dorure(ctx, [{ x: x + 0.08, y: cy + 0.03 }, { x: x + 0.2, y: cy + 0.09 }], METAUX.argent, 0.028);
  const cadre = ovale(x, cy, 0.115, 0.1, graine, 0.01, 0.35, 34);
  ombreContact(ctx, cadre, 0.035, 0.5);
  metal(ctx, cadre, METAUX.argent, graine);
  metal(ctx, ovale(x, cy, 0.086, 0.073, graine, 0.01, 0.35, 30), '#bfe0ea', graine + 1, { ep: 0.013 });
  flacon(ctx, s * l * 0.395, cy - 0.075, 0.034, '#c25a86', laiton, graine);
  flacon(ctx, s * l * 0.35, cy - 0.095, 0.026, '#5aa37a', laiton, graine);
}

/** Tiroir tiré, plein d'étoffes pliées. */
function soieries(ctx: Ctx, p: PlanFiche, y0: number, y1: number, bois: string, laiton: string): void {
  const { l, graine } = p;
  const [x, w] = [(p.modele === 1 ? -1 : 1) * l * 0.23, l * 0.42];
  const caisse = rectangle(x, (y0 + y1) / 2, w, y1 - y0);
  ombreContact(ctx, caisse, 0.05, 0.55);
  remplir(ctx, caisse, assombrir(bois, 0.6));
  const piles = [['#3f6fae', '#c9434a', '#e6b84a', '#5b9a72'], ['#f4ecd9', '#e2a0ae', '#f4ecd9', '#a9c4dc'], ['#7b3f74', '#e6b84a', '#3f8f86', '#c9434a']][p.modele]!;
  piles.forEach((c, i) => lingePlie(ctx, x + (i - 1.5) * w * 0.225, y0 + 0.085, w * 0.21, 0.15, p.nuance(c, 20 + i), graine + i, (p.tirage(30 + i) - 0.5) * 0.1));
  ombreInterne(ctx, caisse, 0.04, 0.45);
  for (const s of [-1, 1]) latte(ctx, x + s * (w / 2 - 0.012), (y0 + y1) / 2, y1 - y0, 0.028, eclaircir(bois, 0.2), { angle: Math.PI / 2, graine: graine + s, usure: 0, ep: 0.016 });
  latte(ctx, x, y1, w + 0.01, 0.055, eclaircir(bois, 0.12), { graine, usure: 0, ep: 0.024 });
  dorure(ctx, [{ x: x - 0.07, y: y1 + 0.02 }, { x: x - 0.05, y: y1 + 0.04 }, { x: x + 0.05, y: y1 + 0.04 }, { x: x + 0.07, y: y1 + 0.02 }], laiton, 0.014);
}

/** Meuble haut : corniche en ressauts, deux grands panneaux incrustés ; le cabinet montre ses tiroirs, l'armoire à joyaux son écrin. */
export function meubleHaut(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const rang = Math.max(3, f.ornement);
  // Bâti : bois, moulures, marqueterie, dorures ; `orne` suit la finition offerte, `rang` la forme du meuble.
  const orne = Math.max(3, p.bati.ornement);
  const boise = boiseries(p, [1, 2], [0.07, 0.06]);
  const bois = p.teinte ? p.nuance(p.teinte, 1, 0.07) : boise.bois;
  const { moulure } = boise;
  const [clair, sombre, accent] = essences(p);
  const avant = rang === 5 ? 0.2 : rang === 3 ? 0.15 : 0.055;
  const y0 = -h / 2;
  const bas = h / 2 - avant;
  // Le cabinet est droit ; les armoires ont une corniche en accolade.
  const front = rang === 3 ? [{ x: -l / 2, y: bas }, { x: l / 2, y: bas }] : profil(l, [[0, bas], [0.25, bas - 0.012], [0.45, bas - 0.05], [0.8, bas - 0.045], [1, bas - 0.02]]);
  const corps = [{ x: l / 2, y: y0 }, { x: -l / 2, y: y0 }, ...front].reverse();
  const pierre = f.pierres?.[modele] ?? accent;
  return [
    objetMeuble(p, corps, (ctx, env) => {
      const orFiche = metalDe(p, env, 3);
      const or = metalBati(p, env, 3);
      if (rang === 5) ecrin(ctx, p, bas - 0.05, h / 2 - 0.035, orFiche, p.bati.moulure, or);
      else if (rang === 3) curiosites(ctx, p, bas, h / 2, moulure, or);
      else for (const s of [-1, 1]) {
        latte(ctx, (s * (l - 0.12)) / 4, bas - 0.035, (l - 0.12) / 2 - 0.02, 0.08, s > 0 ? bois : moulure, { graine: graine + s, usure: 0, ep: 0.02 });
        boule(ctx, s * 0.06, bas + 0.024, 0.024, or, graine);
      }
      ombreContact(ctx, corps, 0.05, 0.55);
      ctx.save();
      tracer(ctx, corps);
      ctx.clip();
      plateau(ctx, 0, 0, l + 0.1, h + 0.1, 3, moulure, { graine: graine + 1, usure: 0 });
      ctx.restore();
      if (orne >= 4) {
        baguette(ctx, 0, y0 + 0.032, l, 0.064, or, graine, { motif: 'feuilles' });
        for (const s of [-1, 1]) baguette(ctx, s * (l / 2 - 0.032), (y0 + bas - 0.02) / 2, bas - 0.02 - y0, 0.064, or, graine + s, { angle: Math.PI / 2, motif: 'feuilles' });
      } else dorure(ctx, decaler(corps, -0.025), or, 0.013, true);
      // Table de la corniche, en creux.
      const m = 0.075;
      const [ty0, ty1] = [y0 + m, bas - (rang === 3 ? 0.075 : 0.11)];
      const table = rectangle(0, (ty0 + ty1) / 2, l - 2 * m, ty1 - ty0);
      remplir(ctx, table, bois);
      ctx.save();
      tracer(ctx, table);
      ctx.clip();
      plateau(ctx, 0, (ty0 + ty1) / 2, l, ty1 - ty0, 3, bois, { graine: graine + 2, usure: 0 });
      ctx.restore();
      ombreInterne(ctx, table, 0.03, 0.55);
      contourEncre(ctx, table, { ep: 0.02, graine });
      const [cy, H] = [(ty0 + ty1) / 2, ty1 - ty0 - 0.07];
      const n = rang === 3 ? 3 : 2;
      const w = (l - 2 * m - 0.05) / n;
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 - n / 2) * w;
        const cadre = rectangleArrondi(x, cy, w - 0.045, H, 0.012);
        if (rang === 5) marbre(ctx, cadre, assombrir(pierre, modele === 2 ? 0.08 : 0.2), modele === 1 ? orFiche : eclaircir(pierre, 0.6), graine + i, { relief: 0.018, ep: 0.018, n: 5 });
        else if (rang === 3) {
          // Champ de velours sous les objets, bordé de losanges.
          losanges(ctx, cadre, H / 5, clair, sombre);
          if (i !== 1) velours(ctx, rectangle(x, cy, w - 0.045 - H * 0.4, H * 0.62), p.nuance(modele ? '#8e2f3a' : '#2f6b5c', 31), graine + i);
        } else remplir(ctx, cadre, assombrir(sombre, 0.05));
        const r = H * 0.4;
        if (rang === 4) {
          if (modele === 0) rosaceIncrustee(ctx, x, cy, r * 1.08, clair, sombre, accent, 1.25);
          else if (modele === 1) {
            etoile(ctx, x, cy, r * 1.1, 16, 0.62, clair, assombrir(clair, 0.45), -Math.PI / 2, 1.5);
            boule(ctx, x, cy, r * 0.36, or, graine);
          } else {
            for (const s of [-1, 1]) rinceau(ctx, x + s * 0.03, cy, x + s * (w / 2 - 0.06), cy, H * 0.24, 4, clair, accent);
            etoile(ctx, x, cy, r * 0.62, 8, 0.45, or, assombrir(or, 0.4));
          }
          if (modele < 2) for (const sx of [-1, 1]) for (const sy of [-1, 1]) etoile(ctx, x + sx * (w / 2 - 0.065), cy + sy * (H / 2 - 0.045), 0.026, 4, 0.4, clair, accent);
        } else if (rang === 5) {
          for (const s of [-1, 1]) rinceau(ctx, x + s * 0.09, cy, x + s * (w / 2 - 0.055), cy, H * 0.2, 4, or);
          etoile(ctx, x, cy, r * 1.05, 12, 0.6, or, assombrir(or, 0.4), -Math.PI / 2, 1.2);
          gemme(ctx, x, cy, r * 0.46, pierre, eclaircir(or, 0.2), { rx: 1.25 });
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) gemme(ctx, x + sx * (w / 2 - 0.06), cy + sy * (H / 2 - 0.045), 0.015, f.pierres![(modele + 1) % 3]!, or);
        }
        if (rang === 3 && i === 1) rosaceIncrustee(ctx, x, cy, r * 1.12, clair, sombre, accent, 1.2);
        dorure(ctx, cadre, or, orne >= 4 ? 0.016 : 0.014, true);
      }
      lustre(ctx, table, graine, f.lustre * 0.8);
      // Fronton du milieu.
      if (rang === 4) for (const s of [-1, 1]) rinceau(ctx, s * 0.09, bas - 0.05, s * (l / 2 - 0.1), bas - 0.072, 0.028, 6, or);
      if (rang === 5) perles(ctx, front.slice(4, -4).map((q) => ({ x: q.x, y: q.y - 0.035 })), 0.06, 0.013, eclaircir(or, 0.1));
      biseau(ctx, corps, 0.022, 1);
      patine(ctx, corps, p, 0.03);
      contourEncre(ctx, corps, { ep: 0.036, graine });
      garnirHaut(ctx, env, p, cy, w, orFiche);
      // Pierres apportées par la finition : sur les baguettes, jamais sur ce que porte le meuble.
      sertir(ctx, p, rectangle(0, (y0 + bas - 0.02) / 2, l - 0.064, bas - 0.02 - y0 - 0.064), 0.26, 0.026, or);
      if (rang === 3) for (const s of [-1, 1]) for (const y of [y0 + 0.036, bas - 0.036]) boule(ctx, s * (l / 2 - 0.036), y, 0.027, or, graine);
      if (rang >= 4) {
        etoile(ctx, 0, bas - 0.055, 0.052, 8, 0.55, or, assombrir(or, 0.4), -Math.PI / 2, 1.3);
        if (rang === 5) gemme(ctx, 0, bas - 0.055, 0.03, pierre, or, { rx: 1.2 });
        for (const s of [-1, 1]) {
          boule(ctx, s * (l / 2 - 0.036), y0 + 0.036, 0.034, or, graine);
          boule(ctx, s * (l / 2 - 0.036), bas - 0.045, 0.034, or, graine);
          if (rang === 5) gemme(ctx, s * (l / 2 - 0.036), bas - 0.045, 0.017, f.pierres![2]);
        }
      }
    }),
  ];
}

/** Objets rares sur la corniche : le savant (7), le collectionneur (8), le trésor (9). */
function garnirHaut(ctx: Ctx, env: Env, p: PlanFiche, cy: number, w: number, or: string): void {
  const { l, h, modele, graine, finition: f } = p;
  const s = modele & 1 ? -1 : 1;
  if (f.ornement <= 3) {
    if (modele === 0) {
      sablier(ctx, -w, cy, 0.3, 0.12, or, graine);
      statuette(ctx, w, cy, 0.29, '#d9984a', graine);
    } else {
      mappemonde(ctx, -w, cy, 0.145, or, graine);
      coquille(ctx, w, cy + 0.02, 0.13, '#f3cdb8', 0.25, graine);
    }
  } else if (f.ornement === 4) {
    const [fond, decor] = ([['#f3eee2', '#2c5aa8'], ['#f3eee2', '#b0322d'], ['#dcebdc', '#1f7358']] as const)[modele]!;
    pendule(ctx, 0, cy, 0.145, or, graine);
    for (const c of [-1, 1]) {
      porcelaine(ctx, c * l * 0.205, cy, 0.115, fond, decor, graine + c, or);
      candelabre(ctx, { ...env, eteint: true }, c * l * 0.375, cy, 0.135, 3, or, graine + c);
    }
  } else {
    const velour = ['#7c1c3f', '#8e1f33', '#27336f'][modele]!;
    const [a, b, d] = f.pierres!;
    for (const c of [-1, 1]) {
      // Écrins ouverts : collier d'un côté, pierres et bagues de l'autre.
      const x = c * l * 0.3;
      const ecrin2 = rectangleArrondi(x, cy, l * 0.27, h * 0.4, 0.02);
      ombreContact(ctx, ecrin2, 0.05, 0.55);
      metal(ctx, ecrin2, or, graine, { ep: 0.022 });
      const lit = rectangleArrondi(x, cy, l * 0.27 - 0.045, h * 0.4 - 0.045, 0.015);
      velours(ctx, lit, p.nuance(velour, 30), graine);
      ombreInterne(ctx, lit, 0.03, 0.5);
      filet(ctx, lit, PALETTE.encre, 0.012, true);
      if (c === s) {
        collier(ctx, x, cy - 0.02, 0.15, 0.07, '#f6eddc', a, or);
        gemme(ctx, x, cy - 0.02, 0.03, d, or);
      } else for (let i = 0; i < 3; i++) for (const v of [-0.05, 0.05]) gemme(ctx, x + (i - 1) * 0.115, cy + v, 0.031, [a, b, d, '#bf2440', d, a][i * 2 + (v > 0 ? 1 : 0)]!, or);
    }
    couronneSurCoussin(ctx, 0, cy, h * 0.44, modele === 1 ? '#7c1c3f' : '#27549a', or, f.pierres!, graine);
  }
}

/** Cinq petits tiroirs entrouverts du cabinet : coquillage, pièces, minéraux, papillon, pierres gravées. */
function curiosites(ctx: Ctx, p: PlanFiche, y0: number, y1: number, moulure: string, or: string): void {
  const { l, modele, graine } = p;
  const w = (l - 0.1) / 5;
  const H = y1 - 0.035 - y0;
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * w;
    const t = H * [1, 0.35, 0.8, 0.3, 1][(i + modele) % 5]!;
    const caisse = rectangle(x, y0 + t / 2 - 0.02, w - 0.03, t + 0.04);
    ombreContact(ctx, caisse, 0.045, 0.55);
    velours(ctx, caisse, ['#8e2f3a', '#2f5d7c', '#3f6b4c', '#6d4a80', '#a5672f'][(i + modele) % 5]!, graine + i);
    const y = y0 + t * 0.42;
    if (t > H * 0.6) {
      const genre = (i + modele * 2) % 3;
      if (genre === 0) coquille(ctx, x, y, 0.052, '#f0d2bd', 0.2, graine + i);
      else if (genre === 1) pieces(ctx, x, y, 0.085, 0.03, 7, graine + i);
      else for (const [k, c] of ['#5fb0c9', '#c25a86', '#7fbf6a'].entries()) gemme(ctx, x + (k - 1) * 0.07, y, 0.029, c, undefined, { cotes: 6 });
    }
    ombreInterne(ctx, caisse, 0.03, 0.4);
    latte(ctx, x, y0 + t, w - 0.02, 0.05, eclaircir(moulure, 0.12), { graine: graine + i, usure: 0, ep: 0.02 });
    boule(ctx, x, y0 + t + 0.02, 0.018, or, graine);
  }
}

/** Tiroir-écrin doublé de velours : collier de perles, bagues, broche et pièces d'or. */
function ecrin(ctx: Ctx, p: PlanFiche, y0: number, y1: number, or: string, moulure: string, orBati: string): void {
  const { l, graine, finition: f } = p;
  const w = l * 0.8;
  const cy = (y0 + y1) / 2;
  const caisse = rectangle(0, cy, w, y1 - y0);
  ombreContact(ctx, caisse, 0.06, 0.6);
  velours(ctx, caisse, p.nuance(['#7c1c3f', '#8e1f33', '#27336f'][p.modele]!, 9), graine);
  ombreInterne(ctx, caisse, 0.05, 0.5);
  contourEncre(ctx, caisse, { ep: 0.022, graine });
  const y = cy + 0.012;
  const [a, b, c] = f.pierres!;
  // Collier en boucle, pendentif au bout.
  perles(ctx, Array.from({ length: 22 }, (_, i) => ({ x: -w * 0.34 + Math.cos((i / 22) * 6.283) * 0.13, y: y + Math.sin((i / 22) * 6.283) * 0.048 })), 0.027, 0.0125, '#f3ead9');
  gemme(ctx, -w * 0.34, y + 0.046, 0.021, a, or);
  gemme(ctx, w * 0.12, y, 0.036, b, or, { rx: 1.3 });
  for (const [i, u] of [-0.1, -0.03, 0.3, 0.37, 0.44].entries()) {
    const bague = ovale(u * w, y + (i & 1 ? 0.016 : -0.008), 0.023, 0.023, 1, 0, 0, 18);
    dorure(ctx, bague, or, 0.009, true);
    gemme(ctx, u * w, y - 0.026 + (i & 1 ? 0.016 : -0.008), 0.013, [c, a, '#bf2440', b, c][i]!, or);
  }
  for (const s of [-1, 1]) latte(ctx, s * (w / 2), cy, y1 - y0, 0.03, moulure, { angle: Math.PI / 2, graine: graine + s, usure: 0, ep: 0.016 });
  baguette(ctx, 0, y1, w + 0.03, 0.055, orBati, graine, { motif: 'perles' });
  boule(ctx, 0, y1 + 0.012, 0.024, eclaircir(orBati, 0.15), graine);
}
