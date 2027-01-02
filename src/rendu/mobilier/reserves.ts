import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, petitsTraits, remplir, tracer } from '../encre';
import { contourDentele, ovale, rectangle, rectangleArrondi } from '../formes';
import { ombreCone } from '../exterieur/pinceaux';
import { etatDe } from '../exterieur/saisons';
import { type Ctx, bords, brins, filet, latte, leLong, moellon, onduler, plateau, poteau, rondin } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { bardeaux, chaume, paille, voilePeint } from '../textures';
import { biseau, bomber, eclairerPan, ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { bloc, bosse, corde, dans, herbes, objet, ombreEntre, sac, seau, tige } from './outils';
import type { DemandePose, DessinPose } from './registre';

/**
 * Réserves en plein air : ce qu'on entasse dehors, et le grenier sur ses pieds. Capacité dans la fiche.
 * `plein` (0 à 1) règle le contenu ; à 0 il ne reste que le support, à 1 le dessin est celui d'une réserve pleine.
 */

/** Largeur et hauteur d'un tas, en part du tas plein : il s'étale vite, puis monte. */
const ampleur = (plein: number): number => plein ** 0.42;
const reduire = (forme: readonly Vec[], k: number): Vec[] => (k === 1 ? [...forme] : forme.map((p) => ({ x: p.x * k, y: p.y * k })));

/** Emplacement foulé : terre nue aux bords perdus dans l'herbe, visible autour d'un tas entamé. */
function aire(ctx: Ctx, env: Env, forme: readonly Vec[], teinte: string, graine: number): void {
  ctx.save();
  // La neige recouvre la terre nue comme le pré autour.
  ctx.globalAlpha *= 1 - 0.8 * (etatDe(env)?.neige ?? 0);
  for (const [k, a] of [[1.02, 0.3], [0.94, 0.4], [0.8, 0.35]] as const) remplir(ctx, contourDentele(reduire(forme, k), 0.05, graine + k * 10, 0.09), alpha(teinte, a));
  petitsTraits(ctx, reduire(forme, 0.92), { graine, densite: 45, longueur: 0.05, desordre: 2, couleur: assombrir(teinte, 0.45), opacite: 0.45 });
  ctx.restore();
}

/** Outil à long manche posé en travers : fourche ou pelle, la tête vers x négatif. */
function outil(ctx: Ctx, x: number, y: number, angle: number, L: number, sorte: 'fourche' | 'pelle' | 'hache', graine: number): void {
  dans(ctx, x, y, angle, () => {
    ombreContact(ctx, rectangle(0, 0, L, 0.03), 0.035, 0.45);
    const fer = eclaircir(PALETTE.fer, 0.32);
    filet(ctx, [{ x: -L / 2 + 0.1, y: 0 }, { x: L / 2, y: 0 }], PALETTE.encre, 0.056);
    filet(ctx, [{ x: -L / 2 + 0.1, y: 0 }, { x: L / 2, y: 0 }], '#cf9f64', 0.031);
    if (sorte === 'fourche') for (const v of [-0.075, 0, 0.075]) tige(ctx, [{ x: -L / 2 + 0.12, y: 0 }, { x: -L / 2 + 0.07, y: v }, { x: -L / 2 - 0.12, y: v * 1.1 }], 0.015, fer, graine);
    else if (sorte === 'pelle') bloc(ctx, [{ x: -L / 2 + 0.13, y: -0.035 }, { x: -L / 2 + 0.06, y: -0.095 }, { x: -L / 2 - 0.1, y: -0.085 }, { x: -L / 2 - 0.16, y: 0 }, { x: -L / 2 - 0.1, y: 0.085 }, { x: -L / 2 + 0.06, y: 0.095 }, { x: -L / 2 + 0.13, y: 0.035 }], fer, graine, { ep: 0.024, biseau: 0.025 });
    else bloc(ctx, [{ x: -L / 2 + 0.06, y: -0.04 }, { x: -L / 2 + 0.14, y: -0.04 }, { x: -L / 2 + 0.15, y: 0.06 }, { x: -L / 2 + 0.2, y: 0.15 }, { x: -L / 2, y: 0.15 }, { x: -L / 2 + 0.05, y: 0.06 }], fer, graine, { ep: 0.022, biseau: 0.02 });
  });
}

// ---------------------------------------------------------------- Bûcher

export const bucher: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;
  const bois = d.nuance(d.teinte ?? '#8f623d', 1, 0.12);
  const large = modele === 2 ? l - 0.62 : l - 0.3;
  const x0 = modele === 2 ? -0.28 : 0;
  const pile = rectangle(x0, 0.08, large, h - 0.24);
  const toit = rectangle(x0, -0.2, large + 0.28, h - 0.42);
  const plein = d.plein ?? 1;
  // On empile d'un bout à l'autre, à pleine hauteur : la largeur garnie dit ce qui reste.
  const garni = rectangle(x0 - (large * (1 - plein)) / 2, 0.08, large * plein, h - 0.24);
  const poteaux = [-1, 1].flatMap((s) => [-h / 2 + 0.1, 0.26].map((y) => ({ x: x0 + s * (large / 2 + 0.07), y })));
  return [
    objet('exterieurBas', plein === 1 ? [pile] : plein ? [garni] : [], (ctx, env) => {
      herbes(ctx, pile, graine, 0.4);
      if (plein < 1) {
        // Terre battue, éclats d'écorce, et les deux rondins qui gardent le bois au sec.
        aire(ctx, env, pile, '#6a4a33', graine);
        for (let i = 0; i < 16; i++) latte(ctx, x0 + (hacher(graine, i, 61) - 0.5) * large * 0.96, 0.22 + hacher(graine, i, 62) * 0.36, 0.05 + 0.04 * hacher(graine, i, 63), 0.022, i % 3 ? '#c39a68' : '#7a5133', { angle: hacher(graine, i, 64) * 6, graine: graine + i, ep: 0.009 });
        for (const y of [-0.16, 0.38]) {
          ombreContact(ctx, rectangle(x0, y, large, 0.12), 0.05, 0.45);
          rondin(ctx, x0, y, large, 0.12, d.nuance('#7a5537', 6, 0.1), { graine: graine + y * 10 });
        }
      }
      if (plein) remplir(ctx, garni, '#33221f');
      // Deux lits : le lit du dessous dépasse, celui du dessus est décalé d'une demi-bûche.
      const n = Math.round(large / 0.17);
      for (const lit of [0, 1]) for (let i = 0; i < Math.round(n * plein) - lit; i++) {
        const g = graine + i * 5 + lit * 77;
        const w = (large / n) * (0.96 + 0.16 * hacher(g, 1));
        const x = x0 - large / 2 + (large * (i + 0.5 + lit * 0.5)) / n;
        const L = h - 0.3 - lit * 0.1 + (hacher(g, 2) - 0.5) * 0.08;
        const c = varierDe(['#7a5133', '#93673f', '#6b4a35', '#c9a77c'][Math.floor(hacher(g, 3) * 3.4)]!, hacher(g, 4), hacher(g, 5), 0.12);
        const y = 0.08 + (hacher(g, 6) - 0.5) * 0.05 - lit * 0.02;
        if (lit) ombreContact(ctx, rectangle(x, y, w, L), 0.03, 0.45);
        rondin(ctx, x, y, L, w, c, { angle: Math.PI / 2 + (hacher(g, 7) - 0.5) * 0.05, graine: g });
        // Bout coupé, tourné vers le devant.
        const bout = ovale(x, y + L / 2 - 0.012, w * 0.46, 0.048, g, 0.05, 0, 14);
        remplir(ctx, bout, '#dfb983');
        filet(ctx, ovale(x, y + L / 2 - 0.012, w * 0.24, 0.024, 1, 0, 0, 10), alpha(PALETTE.encreDouce, 0.6), 0.009, true);
        filet(ctx, bout, PALETTE.encre, 0.018, true);
      }
      if (modele === 2) {
        // Billot, hache et éclats.
        const [bx, by] = [l / 2 - 0.3, 0.1];
        const b = onduler(ovale(bx, by, 0.25, 0.24, graine, 0.04), 0.01, graine, 0.05);
        herbes(ctx, b, graine, 0.6);
        for (let i = 0; i < 12; i++) latte(ctx, bx + (hacher(graine, i, 1) - 0.5) * 0.56, by + (hacher(graine, i, 2) - 0.35) * 0.8, 0.08, 0.028, '#e0b981', { angle: hacher(graine, i, 3) * 6, graine: graine + i, ep: 0.01 });
        ombreContact(ctx, b, 0.07, 0.55);
        remplir(ctx, b, '#6f4c33');
        remplir(ctx, ovale(bx, by, 0.21, 0.2, graine, 0.04), '#d3a670');
        for (const k of [0.15, 0.1, 0.05]) filet(ctx, ovale(bx + 0.01, by, k, k * 0.94, graine, 0.05), alpha(PALETTE.encreDouce, 0.5), 0.01, true);
        contourEncre(ctx, b, { ep: 0.032, graine });
        outil(ctx, bx + 0.02, by - 0.26, 2.2, 0.62, 'hache', graine);
      }
    }, (ctx, env) => {
      if (plein) ombreVolume(ctx, garni, H * 0.55, env);
      if (modele === 2) ombreVolume(ctx, ovale(l / 2 - 0.3, 0.1, 0.24, 0.23), 0.35, env);
    }),
    objet('exterieurHaut', [], (ctx) => {
      const pan = onduler(toit, modele === 1 ? 0.03 : 0.01, graine, 0.1);
      ombreContact(ctx, pan, 0.12, 0.55);
      if (modele === 0) bardeaux(ctx, pan, { angle: Math.PI / 2, teinte: d.nuance(PALETTE.toitBardeau, 5, 0.13), graine, rang: 0.17, largeur: 0.15, usure });
      else if (modele === 1) {
        brins(ctx, bords(pan, 0.035), '#c7a052', graine, 0.1);
        chaume(ctx, pan, { angle: Math.PI / 2, teinte: d.nuance(PALETTE.toitChaume, 5, 0.1), graine, usure });
      } else {
        const t = d.nuance('#a37a50', 5, 0.12);
        const w = large + 0.28;
        const n = 9;
        for (let i = 0; i < n; i++) latte(ctx, x0 - w / 2 + (w * (i + 0.5)) / n, -0.2 + (hacher(graine, i, 9) - 0.5) * 0.07, h - 0.44, w / n + 0.01, varierDe(t, hacher(graine, i, 10), hacher(graine, i, 11), 0.15), { angle: Math.PI / 2, graine: graine + i, usure: 1, ep: 0.02 });
      }
      eclairerPan(ctx, pan, Math.PI / 2, 0.25);
      if (modele !== 2) contourEncre(ctx, pan, { ep: 0.036, graine });
      if (modele === 1) for (const y of [-0.42, 0.0]) corde(ctx, [{ x: x0 - large / 2 - 0.12, y }, { x: x0, y: y + 0.02 }, { x: x0 + large / 2 + 0.12, y }], 0.024, '#8f6236');
      else latte(ctx, x0, -h / 2 + 0.06, large + 0.32, 0.09, eclaircir(bois, 0.25), { graine: graine + 3, usure, ep: 0.026, relief: 1 });
      for (const q of poteaux) if (q.y > 0) poteau(ctx, q.x, q.y, 0.12, eclaircir(bois, 0.2), graine + q.x, true);
    }, (ctx, env) => {
      ombreSuspendue(ctx, toit, H, env);
      for (const q of poteaux) ombreVolume(ctx, ovale(q.x, q.y, 0.05, 0.05, 1, 0, 0, 10), H, env);
    }),
  ];
};

// ---------------------------------------------------------------- Meule

/** Brins peignés du sommet vers le bord, par étages. */
function coifferMeule(ctx: Ctx, etage: (k: number) => Vec[], teinte: string, graine: number): void {
  const bord = etage(1);
  ombreContact(ctx, bord, 0.14, 0.5);
  brins(ctx, bords(bord, 0.03), teinte, graine, 0.16);
  paille(ctx, bord, { graine, teinte: assombrir(teinte, 0.08), desordre: 0.85 });
  for (const [i, k] of [0.94, 0.78, 0.6, 0.42, 0.24].entries()) {
    const e = etage(k);
    ombreContact(ctx, e, 0.06, 0.13, assombrir(teinte, 0.75));
    brins(ctx, bords(e, 0.042), eclaircir(teinte, 0.08 + i * 0.06), graine + i * 9, 0.2);
  }
  bomber(ctx, bord, 0.5);
}

export const meuleFoin: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const { l, h, hauteur: H } = fiche;
  const teinte = d.nuance(d.teinte ?? ['#cfae4e', '#d8b55c', '#b9ac52'][modele]!, 1, 0.09);
  const plein = d.plein ?? 1;
  const k0 = plein ? ampleur(plein) : 0;
  const H1 = H * k0;
  /** Sol pelé sous la meule, brins oubliés. */
  const place = (ctx: Ctx, env: Env, forme: readonly Vec[]): void => {
    aire(ctx, env, forme, '#8a6a40', graine);
    brins(ctx, Array.from({ length: 70 }, (_, i) => {
      const a = hacher(graine, i, 71) * 6.283;
      const q = Math.sqrt(hacher(graine, i, 72)) * 0.88;
      return { x: Math.cos(a) * q * l * 0.44, y: Math.sin(a) * q * h * 0.42, a: hacher(graine, i, 73) * 6.283 };
    }), teinte, graine, 0.1);
  };
  if (modele === 1) {
    const entier = (k: number): Vec[] => onduler(rectangleArrondi(0, 0, (l - 0.7) * 1 + 0.55 * k, (h - 0.55) * (0.15 + 0.85 * k), 0.34 * k + 0.04), 0.02 * k, graine, 0.12);
    const etage = (k: number): Vec[] => reduire(entier(k), k0);
    return [objet('exterieurBas', plein ? [etage(1)] : [], (ctx, env) => {
      herbes(ctx, entier(1.02), graine, 0.5);
      if (plein < 1) {
        // Claie de perches qui tient le foin hors de l'humidité.
        place(ctx, env, entier(1));
        for (const y of [-0.42, 0.42]) rondin(ctx, 0, y, l - 0.5, 0.09, '#7a5537', { graine: graine + y * 10 });
        for (let i = 0; i < 7; i++) rondin(ctx, -0.6 + i * 0.2, 0, h - 0.8, 0.075, d.nuance('#9a6f46', 20 + i, 0.12), { angle: Math.PI / 2 + (hacher(graine, i, 74) - 0.5) * 0.08, graine: graine + i });
      }
      if (plein) coifferMeule(ctx, etage, teinte, graine);
      // Sangles lestées de pierres de chaque côté.
      for (const x of [-0.5, 0.02, 0.52]) {
        const y = h / 2 - 0.22;
        if (Math.abs(x) < (l * k0) / 2 - 0.2) corde(ctx, [{ x: x - 0.03, y: -y }, { x: x + 0.02, y: -0.3 }, { x: x + 0.02, y: 0.3 }, { x: x - 0.02, y }], 0.034, '#97683a');
        for (const s of [-1, 1]) moellon(ctx, ovale(x - 0.025, s * (y + 0.05), 0.095, 0.08, graine + x * 9 + s, 0.12), PALETTE.pierreGrise, graine + x * 7 + s, { rond: true });
      }
    }, (ctx, env) => {
      if (!plein) return ombreVolume(ctx, rectangle(0, 0, l - 0.6, h - 0.85), 0.12, env);
      ombreVolume(ctx, etage(0.95), H1 * 0.5, env);
      ombreEntre(ctx, etage(0.4), H1 * 0.5, H1 * 0.8, env);
    })];
  }
  const R = l / 2 - 0.12;
  // La meule entamée a perdu une tranche, vers y positif.
  const entier = (k: number): Vec[] => {
    const o = onduler(ovale(0, 0, R * k, (h / 2 - 0.12) * k, graine, 0.03, 0, 44), 0.025 * k, graine, 0.12);
    return modele === 0 ? o : [...o.filter((p) => { const a = Math.atan2(p.y, p.x); return a < 0.55 || a > 1.75; })].concat().sort((p, q) => ((Math.atan2(p.y, p.x) - 1.75 + 12.566) % 6.283) - ((Math.atan2(q.y, q.x) - 1.75 + 12.566) % 6.283)).concat({ x: 0.03, y: 0.05 });
  };
  // Entamée, la meule se resserre autour de sa perche.
  const pivot = modele ? -0.12 : 0;
  const etage = (k: number): Vec[] => (k0 === 1 ? entier(k) : entier(k).map((p) => ({ x: pivot + (p.x - pivot) * k0, y: pivot + (p.y - pivot) * k0 })));
  return [objet('exterieurBas', plein ? [etage(1)] : [], (ctx, env) => {
    herbes(ctx, entier(1.02), graine, 0.45);
    if (plein < 1) {
      place(ctx, env, ovale(0, 0, R, h / 2 - 0.12, graine, 0.03, 0, 44));
      if (!plein) {
        // Couronne de pierres au pied de la perche.
        for (let i = 0; i < 7; i++) moellon(ctx, ovale(pivot + Math.cos(i * 0.9) * 0.19, pivot + Math.sin(i * 0.9) * 0.18, 0.085, 0.065, graine + i, 0.12, i * 0.9 + 1.57, 11), PALETTE.pierre, graine + i, { rond: true });
      }
    }
    if (modele === 2 && plein) {
      // Foin tombé au pied de la coupe.
      brins(ctx, Array.from({ length: 90 }, (_, i) => ({ x: 0.33 + (hacher(graine, i, 1) - 0.5) * 0.75, y: 0.6 + (hacher(graine, i, 2) - 0.5) * 0.6, a: hacher(graine, i, 3) * 6.283 })), teinte, graine, 0.13);
    }
    if (plein) coifferMeule(ctx, etage, teinte, graine);
    if (modele === 2) {
      // Coupe franche : tranche plus sombre le long des deux faces.
      const vers = (p: Vec): Vec => (k0 === 1 ? p : { x: pivot + (p.x - pivot) * k0, y: pivot + (p.y - pivot) * k0 });
      const c = vers({ x: 0.03, y: 0.05 });
      if (plein) for (const a of [0.55, 1.75]) {
        const b = vers({ x: Math.cos(a) * R * 0.97, y: Math.sin(a) * R * 0.97 });
        filet(ctx, [c, b], alpha(PALETTE.fondOmbre, 0.4), 0.12);
        filet(ctx, [c, b], assombrir(teinte, 0.7), 0.035);
      }
      outil(ctx, -0.5, 0.62, 2.6, 1.05, 'fourche', graine);
    }
    // Perche plantée au cœur, tortillon de paille noué autour.
    const s = { x: modele ? -0.12 : 0, y: modele ? -0.12 : 0 };
    if (plein) {
      bosse(ctx, ovale(s.x, s.y, 0.17, 0.165, graine, 0.06), eclaircir(teinte, 0.3), graine, { ep: 0.024, ombre: 0.06 });
      filet(ctx, ovale(s.x, s.y, 0.115, 0.11, graine, 0.05), '#97683a', 0.028, true);
    }
    poteau(ctx, s.x, s.y, 0.11, '#a9764a', graine, true);
    if (modele === 0) for (let i = 0; i < 4; i++) {
      // Cordes qui descendent en croix, lestées.
      const a = 0.6 + (i / 4) * 6.283;
      const Rc = R * k0;
      if (!plein) break;
      if (Rc > 0.45) corde(ctx, [{ x: Math.cos(a) * 0.17, y: Math.sin(a) * 0.17 }, { x: Math.cos(a + 0.05) * Rc * 0.6, y: Math.sin(a + 0.05) * Rc * 0.6 }, { x: Math.cos(a) * Rc, y: Math.sin(a) * Rc }], 0.028, '#97683a');
      moellon(ctx, ovale(Math.cos(a) * (Rc + 0.03), Math.sin(a) * (Rc + 0.03), 0.085, 0.075, graine + i, 0.12), PALETTE.pierreGrise, graine + i, { rond: true });
    }
  }, (ctx, env) => {
    // La perche reste debout, quoi qu'il reste autour.
    if (plein < 1) ombreVolume(ctx, ovale(pivot, pivot, 0.05, 0.05, 1, 0, 0, 10), H, env);
    if (!plein) return;
    ombreVolume(ctx, etage(0.97), H1 * 0.3, env);
    ombreCone(ctx, etage(0.95), H1 * 0.3, H1, env);
  })];
};

// ---------------------------------------------------------------- Tas de pierres

export const tasPierres: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const { l, h, hauteur: H } = fiche;
  const teinte = d.nuance(d.teinte ?? [PALETTE.pierreGrise, PALETTE.pierreClaire, PALETTE.pierre][modele]!, 1, 0.08);
  const emprise = ovale(0, 0, l * 0.44, h * 0.42);
  const caisse = rectangle(0, 0, l - 0.1, h - 0.1);
  const plein = d.plein ?? 1;
  const k0 = plein ? ampleur(plein) : 0;
  /** Tas en vrac : du pied vers le sommet, les pierres du haut sont plus claires et posées sur les autres. */
  const vrac = (ctx: Ctx, rx0: number, ry0: number): void => {
    const [n, rx, ry] = [Math.round(60 * plein), rx0 * k0, ry0 * k0];
    remplir(ctx, ovale(0, 0, rx * 1.02, ry * 1.02, graine, 0.06), assombrir(teinte, 0.62));
    for (let i = 0; i < n; i++) {
      const g = graine + i * 3;
      const k = Math.sqrt(1 - i / n);
      const a = i * 2.4 + (hacher(g, 1) - 0.5) * 1.3;
      const r = 0.1 + 0.13 * hacher(g, 3) ** 1.6;
      const q = k * (0.86 + 0.18 * hacher(g, 2));
      const f = ovale(Math.cos(a) * rx * q, Math.sin(a) * ry * q, r, r * (0.62 + 0.3 * hacher(g, 4)), g, 0.17, hacher(g, 5) * 3.1, 10);
      ombreContact(ctx, f, 0.05, 0.5);
      const c = hacher(g, 6) < 0.12 ? melanger(teinte, PALETTE.mousse, 0.3) : teinte;
      const clair = 0.2 - k * 0.3;
      moellon(ctx, f, clair > 0 ? eclaircir(c, clair) : assombrir(c, -clair), g, { ep: 0.028 });
    }
  };
  // Cales de bois et blocs, du fond vers le devant, puis le second lit.
  const [w, t] = [(l - 0.16) / 3, (h - 0.2) / 3];
  const poses = Math.round(12 * plein);
  return [objet('exterieurBas', modele === 2 || (modele && plein) ? [caisse] : plein ? [reduire(emprise, k0)] : [], (ctx, env) => {
    if (plein < 1 && modele < 2) aire(ctx, env, modele ? caisse : emprise, '#7d6a52', graine);
    if (modele === 0) {
      herbes(ctx, emprise, graine, 0.6);
      if (plein) vrac(ctx, l * 0.38, h * 0.36);
      // Éclats restés au sol, et le rond de grosses pierres qui borne la place.
      if (plein < 1) for (let i = 0; i < 14; i++) {
        const a = hacher(graine, i, 81) * 6.283;
        const q = k0 + (0.95 - k0) * hacher(graine, i, 82);
        const r = 0.025 + 0.035 * hacher(graine, i, 83);
        moellon(ctx, ovale(Math.cos(a) * l * 0.4 * q, Math.sin(a) * h * 0.38 * q, r, r * 0.8, graine + i, 0.15, a, 9), teinte, graine + i + 200, { rond: true, ep: 0.015 });
      }
    } else if (modele === 1) {
      // Blocs équarris : trois rangs au sol, deux dessus en quinconce, un ciseau oublié.
      const cale = (y: number): void => latte(ctx, 0, y, l - 0.08, 0.1, '#8a5a38', { graine: graine + y, ep: 0.026 });
      herbes(ctx, caisse, graine, 0.4);
      cale(-0.42); cale(0.42);
      const poser = (x: number, y: number, w: number, t: number, g: number, k: number): void => {
        const f = rectangleArrondi(x, y, w - 0.018, t - 0.018, 0.02, (hacher(g, 1) - 0.5) * 0.04);
        ombreContact(ctx, f, k ? 0.07 : 0.04, 0.5);
        moellon(ctx, f, eclaircir(teinte, k), g, { ep: 0.03 });
        petitsTraits(ctx, f, { graine: g, densite: 60, longueur: 0.05, angle: 0.8, desordre: 0.3, opacite: 0.3 });
      };
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (i + j * 3 < poses) poser((i - 1) * w, (j - 1) * t, w, t, graine + i + j * 5, 0);
      const manque = Math.floor(d.tirage(4) * 4);
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (j * 2 + i !== manque && 9 + j * 2 + i - (j * 2 + i > manque ? 1 : 0) < poses) poser((i - 0.5) * w, (j - 0.5) * t, w, t, graine + 40 + i + j * 3, 0.16);
      // Le marteau traîne à la place du prochain bloc.
      const o = poses < 9 ? { x: ((poses % 3) - 1) * w, y: (Math.floor(poses / 3) - 1) * t } : { x: ((manque % 2) - 0.5) * w, y: (Math.floor(manque / 2) - 0.5) * t };
      dans(ctx, o.x, o.y, 0.5, () => {
        latte(ctx, 0.03, 0, 0.26, 0.04, '#c4955c', { graine, ep: 0.018 });
        bloc(ctx, rectangleArrondi(-0.11, 0, 0.09, 0.16, 0.015), eclaircir(PALETTE.fer, 0.25), graine, { ep: 0.02, biseau: 0.02 });
      });
    } else {
      herbes(ctx, caisse, graine, 0.45);
      remplir(ctx, caisse, '#5a4636');
      if (plein < 1) petitsTraits(ctx, caisse, { graine, densite: 60, longueur: 0.05, desordre: 2, couleur: '#a08a6a', opacite: 0.5 });
      ctx.save();
      tracer(ctx, caisse);
      ctx.clip();
      if (plein) vrac(ctx, l * 0.42, h * 0.42);
      ctx.restore();
      ombreInterne(ctx, caisse, 0.12, 0.45);
      const bois = d.nuance('#80573a', 5, 0.12);
      for (const s of [-1, 1]) rondin(ctx, 0, s * (h / 2 - 0.08), l, 0.15, bois, { graine: graine + s });
      for (const s of [-1, 1]) {
        ombreContact(ctx, rectangle(s * (l / 2 - 0.13), 0, 0.15, h), 0.05, 0.5);
        rondin(ctx, s * (l / 2 - 0.13), 0, h, 0.15, eclaircir(bois, 0.1), { angle: Math.PI / 2, graine: graine + 4 + s });
      }
    }
  }, (ctx, env) => {
    if (modele === 0) {
      if (!plein) return;
      ombreVolume(ctx, reduire(emprise, k0), H * k0 * 0.35, env);
      ombreCone(ctx, reduire(emprise, k0), H * k0 * 0.35, H * k0, env);
    } else if (modele === 1 && plein < 1) {
      for (const y of [-0.42, 0.42]) ombreVolume(ctx, rectangle(0, y, l - 0.08, 0.1), 0.08, env);
      for (let i = 0; i < Math.min(9, poses); i++) ombreVolume(ctx, rectangle(((i % 3) - 1) * w, (Math.floor(i / 3) - 1) * t, w, t), H * 0.55, env);
      if (poses > 9) ombreEntre(ctx, rectangle(0, -t / 2, w * Math.min(2, poses - 9), t), H * 0.55, H, env);
    } else {
      ombreVolume(ctx, caisse, H * 0.55, env);
      // Au-dessus des rondins, seulement ce qui dépasse.
      if (plein === 1) ombreEntre(ctx, rectangle(0, 0, l * 0.62, h * 0.6), H * 0.55, H, env);
    }
  })];
};

// ---------------------------------------------------------------- Sable et argile

/** Tas meuble : coulées, crête claire, grains. */
function tasMeuble(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, mottes: boolean): void {
  ombreContact(ctx, forme, 0.1, 0.35);
  remplir(ctx, forme, teinte);
  let [cx, cy] = [0, 0];
  for (const p of forme) { cx += p.x / forme.length; cy += p.y / forme.length; }
  for (const [i, k] of [0.82, 0.62, 0.42, 0.22].entries()) remplir(ctx, forme.map((p, j) => ({ x: cx - 0.02 * i + (p.x - cx) * k * (0.94 + 0.12 * hacher(graine, j, i)), y: cy - 0.025 * i + (p.y - cy) * k * (0.94 + 0.12 * hacher(graine, j, i)) })), alpha(eclaircir(teinte, 0.1 + i * 0.09), 0.5));
  if (mottes) {
    ctx.save();
    tracer(ctx, forme);
    ctx.clip();
    for (let i = 0; i < 34; i++) {
      const a = hacher(graine, i, 1) * 6.283;
      const k = Math.sqrt(hacher(graine, i, 2)) * 0.92;
      const p = forme[Math.floor((a / 6.283) * forme.length)]!;
      const r = 0.05 + 0.06 * hacher(graine, i, 3);
      const f = ovale(cx + (p.x - cx) * k, cy + (p.y - cy) * k, r, r * 0.75, graine + i, 0.16, a, 10);
      ombreContact(ctx, f, 0.02, 0.35);
      remplir(ctx, f, varierDe(teinte, hacher(graine, i, 4), 0.5, 0.16));
      bomber(ctx, f, 0.45);
      filet(ctx, f, alpha(assombrir(teinte, 0.65), 0.7), 0.013, true);
    }
    ctx.restore();
  } else {
    petitsTraits(ctx, forme, { graine, densite: 150, longueur: 0.022, desordre: 2, couleur: assombrir(teinte, 0.5), opacite: 0.45 });
    petitsTraits(ctx, forme, { graine: graine + 1, densite: 110, longueur: 0.018, desordre: 2, couleur: PALETTE.jour, opacite: 0.6 });
    // Coulées qui rayonnent depuis la crête.
    for (let i = 0; i < 13; i++) {
      const p = forme[Math.floor((i / 13) * forme.length)]!;
      filet(ctx, [{ x: cx + (p.x - cx) * 0.4, y: cy + (p.y - cy) * 0.4 }, { x: cx + (p.x - cx) * 0.66 + 0.015, y: cy + (p.y - cy) * 0.64 }, { x: cx + (p.x - cx) * 0.88, y: cy + (p.y - cy) * 0.88 }], alpha(assombrir(teinte, 0.5), 0.28), 0.018);
    }
  }
  bomber(ctx, forme, 0.6);
  voilePeint(ctx, forme, { graine, force: 0.3, taille: 1 });
}

export const tasSable: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const { l, h, hauteur: H } = fiche;
  const sable = d.nuance(d.teinte ?? '#e0c07c', 1, 0.06);
  const argile = d.nuance('#b0683f', 2, 0.08);
  const bac = rectangle(0, 0, l - 0.08, h - 0.08);
  const libre = onduler(ovale(-0.03, 0, l * 0.45, h * 0.42, graine, 0.07), 0.02, graine, 0.1);
  const plein = d.plein ?? 1;
  const k0 = plein ? ampleur(plein) : 0;
  /** Tas resserré autour de (cx, cy), à mesure qu'on y puise. */
  const reste = (forme: Vec[], cx = 0, cy = 0): Vec[] => (k0 === 1 ? forme : forme.map((p) => ({ x: cx + (p.x - cx) * k0, y: cy + (p.y - cy) * k0 })));
  return [objet('exterieurBas', modele ? [bac] : plein ? [reste(libre)] : [], (ctx, env) => {
    if (modele === 0) {
      herbes(ctx, libre, graine, 0.35);
      if (plein < 1) aire(ctx, env, libre, '#a98a58', graine);
      // Sable répandu tout autour.
      remplir(ctx, libre.map((p) => ({ x: p.x * 1.05, y: p.y * 1.06 })), alpha(sable, 0.5));
      if (plein) {
        tasMeuble(ctx, reste(libre), sable, graine, false);
        filet(ctx, reste(libre), alpha(assombrir(sable, 0.68), 0.85), 0.024, true);
      }
      outil(ctx, 0.26, 0.12, -0.75, 1.05, 'pelle', graine);
      seau(ctx, -l / 2 + 0.22, h / 2 - 0.24, 0.16, '#a5703f', graine);
      return;
    }
    herbes(ctx, bac, graine, 0.45);
    remplir(ctx, bac, assombrir(modele === 1 ? argile : sable, 0.5));
    const bois = d.nuance('#96683f', 5, 0.12);
    if (plein < 1) {
      // Fond de planches, sali par ce qu'on y a gardé.
      plateau(ctx, 0, 0, l - 0.12, h - 0.12, 6, assombrir(bois, 0.12), { graine: graine + 8, usure: 0.8 });
      for (const s of modele === 1 ? [0] : [-1, 1]) {
        const c = s < 0 ? sable : argile;
        const f = rectangleArrondi(s * (l / 4 - 0.02), 0, (s ? l / 2 : l) - 0.2, h - 0.22, 0.1);
        remplir(ctx, contourDentele(f, 0.04, graine + s, 0.08), alpha(c, 0.28));
        petitsTraits(ctx, f, { graine: graine + s, densite: 90, longueur: 0.035, desordre: 2, couleur: c, opacite: 0.8 });
      }
    }
    if (plein && modele === 1) tasMeuble(ctx, reste(onduler(rectangleArrondi(0, 0, l - 0.24, h - 0.24, 0.12), 0.015, graine)), argile, graine, true);
    else if (plein) for (const s of [-1, 1]) tasMeuble(ctx, reste(onduler(rectangleArrondi(s * (l / 4 - 0.02), 0, l / 2 - 0.16, h - 0.24, 0.12), 0.015, graine + s), s * (l / 4 - 0.02)), s < 0 ? sable : argile, graine + s, s > 0);
    ombreInterne(ctx, bac, 0.12, 0.35);
    for (const s of [-1, 1]) latte(ctx, 0, s * (h / 2 - 0.07), l - 0.06, 0.11, d.nuance(bois, 10 + s, 0.1), { graine: graine + s, usure: d.usure, ep: 0.028, relief: 1 });
    for (const x of modele === 1 ? [-1, 1] : [-1, 0, 1]) latte(ctx, x * (l / 2 - 0.07), 0, h - 0.24, 0.1, d.nuance(bois, 13 + x, 0.1), { angle: Math.PI / 2, graine: graine + 5 + x, usure: d.usure, ep: 0.028, relief: 1 });
    for (const x of [-1, 1]) for (const y of [-1, 1]) poteau(ctx, x * (l / 2 - 0.07), y * (h / 2 - 0.07), 0.14, eclaircir(bois, 0.2), graine);
    if (modele === 1) {
      // Pains d'argile moulés sur le bord, et la pelle plantée.
      for (let i = 0; i < Math.ceil(plein * 3); i++) bloc(ctx, rectangleArrondi(-0.45 + i * 0.2, 0.36 + (hacher(graine, i) - 0.5) * 0.05, 0.17, 0.12, 0.02, (hacher(graine, i, 1) - 0.5) * 0.3), eclaircir(argile, 0.18), graine + i, { ep: 0.022, biseau: 0.025 });
      outil(ctx, 0.3, -0.04, 2.35, 0.95, 'pelle', graine);
    } else seau(ctx, 0, h / 2 - 0.36, 0.15, '#a5703f', graine);
  }, (ctx, env) => {
    if (modele === 0) {
      if (plein) ombreCone(ctx, reste(libre), 0, H * k0, env);
    } else ombreVolume(ctx, bac, H * 0.7, env);
  })];
};

// ---------------------------------------------------------------- Grenier

/** Échelle appuyée contre le seuil, vers y positif. */
function echelle(ctx: Ctx, y0: number, y1: number, bois: string, graine: number): void {
  const c = (y0 + y1) / 2;
  ombreContact(ctx, rectangle(0, c, 0.44, y1 - y0), 0.05, 0.4);
  for (let y = y1 - 0.09; y > y0; y -= 0.15) rondin(ctx, 0, y, 0.4, 0.052, eclaircir(bois, 0.25), { graine: graine + y });
  for (const s of [-1, 1]) latte(ctx, s * 0.18, c, y1 - y0, 0.065, bois, { angle: Math.PI / 2, graine: graine + s, ep: 0.026, relief: 1 });
}

export const grenierPilotis: DessinPose = (d): ObjetScene[] => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;
  const bois = d.nuance(d.teinte ?? '#9a6a40', 1, 0.12);
  const cote = l - 0.24;
  const cy = -h / 2 + l / 2;
  const corps = modele === 2 ? ovale(0, cy, cote / 2, cote / 2, graine, 0.01, 0, 44) : rectangle(0, cy, cote, cote);
  const pilotis = modele === 2
    ? Array.from({ length: 6 }, (_, i) => ({ x: Math.cos((i / 6) * 6.283 + 0.52) * cote * 0.46, y: cy + Math.sin((i / 6) * 6.283 + 0.52) * cote * 0.46 }))
    : [-1, 1].flatMap((x) => [-1, 1].map((y) => ({ x: x * cote * 0.46, y: cy + y * cote * 0.46 })));
  const tuile = modele === 1 ? d.nuance(PALETTE.toitBardeau, 5, 0.13) : d.nuance(PALETTE.toitChaume, 5, 0.09);
  // Le toit laisse voir le plancher et le seuil côté échelle.
  const T = l / 2;
  const bas = cy + cote / 2 - 0.2;
  const haut = -h / 2;
  const my = (haut + bas) / 2;
  // Un sac par quart, un petit pour le huitième qui reste ; aucun si `plein` n'est pas donné.
  const quarts = (d.plein ?? 0) * 4;
  const sacs = [-0.42, 0.42, -0.68, 0.68].slice(0, Math.ceil(quarts)).map((x, i) => ({ x, y: h / 2 - 0.15, r: i + 1 <= quarts ? 0.145 : 0.095 }));
  const toitForme = modele === 2 ? ovale(0, cy - 0.06, T * 0.98, T * 0.95, graine, 0.015, 0, 48) : rectangle(0, my, l, bas - haut);
  return [
    objet('exterieurBas', pilotis.map((p) => ovale(p.x, p.y, 0.16, 0.16)), (ctx) => {
      for (const [i, p] of pilotis.entries()) {
        // Pierre plate en champignon : les rats ne passent pas.
        const g = graine + i;
        herbes(ctx, ovale(p.x, p.y, 0.2, 0.2), g, 0.7);
        moellon(ctx, ovale(p.x, p.y, 0.21, 0.2, g, 0.06), PALETTE.pierre, g, { ep: 0.032 });
      }
      ombreContact(ctx, corps, 0.12, 0.5);
      if (modele === 2) {
        remplir(ctx, corps, assombrir(bois, 0.2));
        // Clayonnage : brins d'osier qui passent de pieu en pieu.
        for (const [k, c] of [[0.99, 0.1], [0.955, 0.3], [0.92, 0.02]] as const) {
          const e = corps.map((p) => ({ x: p.x * k, y: cy + (p.y - cy) * k }));
          filet(ctx, e, PALETTE.encre, 0.045, true);
          filet(ctx, e, eclaircir('#b98a52', c), 0.026, true);
        }
        leLong(corps, 0.28, (x, y) => bosse(ctx, ovale(x * 0.975, cy + (y - cy) * 0.975, 0.045, 0.045), '#8a5c39', graine, { ep: 0.02, ombre: 0.02 }));
      } else {
        plateau(ctx, 0, cy, cote, cote, 11, bois, { graine, usure });
        ombreInterne(ctx, corps, 0.12, 0.35);
        contourEncre(ctx, corps, { ep: 0.04, graine });
        for (const p of pilotis) poteau(ctx, p.x, p.y, 0.18, eclaircir(bois, 0.2), graine);
      }
      // Seuil et porte basse, échelle, sac de grain.
      const seuil = rectangle(0, cy + cote / 2 - 0.03, 0.66, 0.24);
      bloc(ctx, seuil, eclaircir(bois, 0.24), graine, { ep: 0.03, biseau: 0.03 });
      remplir(ctx, rectangle(0, cy + cote / 2 - 0.15, 0.42, 0.07), PALETTE.encre);
      echelle(ctx, cy + cote / 2 + 0.03, h / 2, d.nuance('#8f623d', 7, 0.1), graine);
      const s = d.tirage(8) < 0.5 ? -1 : 1;
      const grain = ovale(s * 0.23, cy + cote / 2 - 0.02, 0.075, 0.03, graine, 0.2);
      if (d.plein !== 0) {
        remplir(ctx, grain, '#e2b950');
        filet(ctx, grain, alpha(PALETTE.encreDouce, 0.7), 0.01, true);
      }
      // Le toit cache le grain : quand on suit la réserve, des sacs au pied de l'échelle en donnent la mesure.
      sacs.forEach((q, i) => sac(ctx, q.x, q.y, q.r, s * 0.4 + i * 1.3, graine + i * 3, i % 2 ? '#e2b950' : undefined));
    }, (ctx, env) => {
      for (const p of pilotis) ombreVolume(ctx, ovale(p.x, p.y, 0.1, 0.1), H * 0.3, env);
      ombreEntre(ctx, corps, H * 0.25, H * 0.65, env);
      for (const s of [-1, 1]) ombreVolume(ctx, rectangle(s * 0.18, h / 2 - 0.12, 0.05, 0.24), 0.3, env);
      for (const q of sacs) ombreVolume(ctx, ovale(q.x, q.y, q.r * 0.95, q.r * 0.85), 0.3, env);
    }),
    objet('exterieurHaut', [], (ctx) => {
      ombreContact(ctx, toitForme, 0.12, 0.55);
      if (modele === 1) {
        for (const s of [-1, 1]) {
          const pan = onduler([{ x: -T, y: my }, { x: T, y: my }, { x: T, y: s > 0 ? bas : haut }, { x: -T, y: s > 0 ? bas : haut }], 0.01, graine + s, 0.15);
          bardeaux(ctx, pan, { angle: (s * Math.PI) / 2, teinte: tuile, graine: graine + s, rang: 0.22, largeur: 0.17, usure });
          eclairerPan(ctx, pan, (s * Math.PI) / 2, 0.45);
          contourEncre(ctx, pan, { ep: 0.042, graine: graine + s });
        }
        latte(ctx, 0, my, l + 0.06, 0.13, eclaircir(tuile, 0.24), { graine, usure, ep: 0.03, relief: 1 });
        for (const s of [-1, 1]) latte(ctx, s * (T - 0.03), my, bas - haut + 0.04, 0.07, eclaircir(tuile, 0.12), { angle: Math.PI / 2, graine: graine + 7 + s, ep: 0.026, relief: 1 });
        return;
      }
      brins(ctx, bords(toitForme, 0.032), tuile, graine, 0.12);
      const c = modele === 2 ? { x: 0, y: cy - 0.06 } : { x: 0, y: my };
      const n = modele === 2 ? 12 : 4;
      for (let i = 0; i < n; i++) {
        const pan = modele === 2
          ? [c, ...toitForme.filter((_, k) => k >= i * 4 && k <= i * 4 + 4), ...(i === n - 1 ? [toitForme[0]!] : [])]
          : [c, toitForme[i]!, toitForme[(i + 1) % 4]!];
        const angle = modele === 2 ? ((i + 0.5) / n) * 6.283 : -Math.PI / 2 + (i * Math.PI) / 2;
        chaume(ctx, pan, { angle, teinte: tuile, graine: graine + i, usure });
        eclairerPan(ctx, pan, angle, 0.5);
      }
      if (modele === 0) for (const p of toitForme) {
        // Arêtiers : boudins de chaume cousus.
        filet(ctx, [c, p], PALETTE.encre, 0.12);
        filet(ctx, [c, p], eclaircir(tuile, 0.12), 0.085);
        ctx.save();
        ctx.setLineDash([0.03, 0.07]);
        filet(ctx, [c, p], alpha(assombrir(tuile, 0.6), 0.8), 0.085);
        ctx.restore();
      } else for (const k of [0.68, 0.36]) {
        const e = toitForme.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }));
        filet(ctx, e, alpha(PALETTE.encre, 0.85), 0.045, true);
        filet(ctx, e, '#a97845', 0.022, true);
      }
      contourEncre(ctx, onduler(toitForme, 0.012, graine, 0.1), { ep: 0.044, graine });
      bosse(ctx, ovale(c.x, c.y, 0.17, 0.165, graine, 0.06), eclaircir(tuile, 0.2), graine, { ep: 0.03 });
      filet(ctx, ovale(c.x, c.y, 0.11, 0.105), '#8f6236', 0.03, true);
      biseau(ctx, ovale(c.x, c.y, 0.07, 0.07), 0.02, 1);
    }, (ctx, env) => {
      ombreEntre(ctx, toitForme, H * 0.62, H * 0.68, env);
      if (modele === 1) ombreEntre(ctx, rectangle(0, my, l, 0.1), H * 0.65, H, env);
      ombreCone(ctx, toitForme, H * 0.68, H, env);
    }),
  ];
};
