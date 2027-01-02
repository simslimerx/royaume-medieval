import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { ovale, rectangle } from '../formes';
import { objet, perche } from '../chantiers/outils';
import { creerOutil } from '../chantiers/outillage';
import { buchettes, cailloux, houille } from '../chantiers/minerais';
import { filet, latte, onduler, poteau } from '../meubles/outils';
import { tacheDeSol } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import type { IdBrut } from '../ressources/minerais';
import { chaume } from '../textures';
import { eclairerPan, ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { type Ctx, dans, herbes } from './outils';
import type { DemandePose, DessinPose } from './registre';

/**
 * Où l'on garde le minerai et le charbon, dehors. `stock` dit ce qu'il y a de chaque sorte (en unités) ; sans lui, `plein` remplit
 * toutes les places également. `atelier: 'chantier'` avec `avance` : on le bâtit.
 */

const v = (...p: (readonly [number, number])[]): Vec[] => p.map(([x, y]) => ({ x, y }));
/** Remplissage d'une place, 0..1, par huitièmes. `juste` : la quantité qui la comble. */
export function partDe(d: { stock?: Readonly<Record<string, number>>; plein?: number }, sorte: string, juste: number): number {
  const q = d.stock ? (d.stock[sorte] ?? 0) / juste : (d.plein ?? 1);
  return q <= 0 ? 0 : Math.max(1, Math.min(8, Math.round(q * 8))) / 8;
}
const enChantier = (d: DemandePose): number | null => (d.atelier === 'chantier' ? Math.max(0.08, Math.min(1, d.avance ?? 0.5)) : null);

/** Un tas par place : jusqu'à sept charges à terre et trois dessus, serrées dans une ellipse. */
function tasDe(ctx: Ctx, sorte: string, x: number, y: number, rx: number, ry: number, part: number, graine: number): void {
  const n = Math.ceil(part * 8);
  for (let i = 0; i < n; i++) {
    const haut = i >= 6;
    const a = i * 2.4 + graine;
    // Presque vide, le tas se ramasse au milieu de sa place.
    const r = (haut ? 0.25 : i ? 0.4 + 0.6 * Math.sqrt(i / 6) : 0) * (0.5 + 0.55 * part);
    dans(ctx, x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r, hacher(graine, i, 3) * 6, () => {
      const g = graine + i * 13;
      if (sorte === 'charbon') houille(ctx, g, 5);
      else if (sorte === 'charbon_bois') buchettes(ctx, g, 6);
      else cailloux(ctx, sorte as IdBrut, g, 5);
    });
  }
}

/** Chaque sorte a sa place, toujours la même : les plus communes devant, près de la brouette. */
const PLACES = ['minerai_argent', 'minerai_or', 'lapis_brut', 'emeraude_brute', 'diamant_brut', 'charbon', 'minerai_fer', 'minerai_cuivre', 'minerai_etain', 'minerai_plomb'] as const;
/** Unités qui comblent une place : un voyage de brouette pour les pierres rares, bien plus pour le reste. */
const COMBLE = 60;

export const parcMinerai: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const { l, h } = fiche;
  const chantier = enChantier(d);
  const [X, Y] = [l / 2 - 0.1, h / 2 - 0.1];
  const bois = d.nuance(modele ? '#8a6540' : '#a5794c', 1, 0.1);
  const COLS = 5;
  const w = (2 * X) / COLS;
  const [y0, prof] = [-Y + 0.12, 1.12];
  const aire = onduler(rectangle(0, 0, l + 0.1, h + 0.1), 0.06, graine, 0.3);
  // Madriers du tour : le fond, les côtés, les deux bouts du devant ; entre les deux, on passe avec la brouette.
  const tour: [number, number, number, number][] = [
    ...[-1, 1].map((s): [number, number, number, number] => [s * X * 0.5, -Y, X + 0.1, 0]), ...[-1, 1].flatMap((s) => [-1, 1].map((t): [number, number, number, number] => [s * X, t * Y * 0.5, Y + 0.06, Math.PI / 2])),
    ...[-1, 1].map((s): [number, number, number, number] => [s * (X - 0.62), Y, 1.24, 0]),
  ];
  // Cloisons basses entre les sortes.
  const cloisons: [number, number, number, number][] = [
    ...Array.from({ length: COLS - 1 }, (_, i): [number, number, number, number] => [-X + w * (i + 1), y0 + prof, prof * 2 - 0.1, Math.PI / 2]),
    ...[-1, 0, 1].map((k): [number, number, number, number] => [k * X * 0.66, y0 + prof, X * 0.66, 0]),
  ];
  const n = chantier === null ? 99 : Math.round(chantier * (tour.length + cloisons.length));
  const posees = tour.slice(0, n);
  const murets = cloisons.slice(0, Math.max(0, n - tour.length));
  const poteaux = v([-X, -Y], [0, -Y], [X, -Y], [-X, 0], [X, 0], [-X, Y], [X, Y], [-X + 1.24, Y], [X - 1.24, Y]);
  const piece = (ctx: Ctx, [x, y, L, a]: readonly [number, number, number, number], ep: number, i: number): void => {
    const c = d.nuance(bois, 20 + i, 0.12);
    ombreContact(ctx, rectangle(x, y, L, ep, a), 0.07, 0.5);
    if (modele) perche(ctx, v([x - (Math.cos(a) * L) / 2, y - (Math.sin(a) * L) / 2], [x + 0.01, y + 0.01], [x + (Math.cos(a) * L) / 2, y + (Math.sin(a) * L) / 2]), ep * 0.9, c);
    else latte(ctx, x, y, L, ep, c, { angle: a, graine: graine + i, ep: 0.03, usure: 0.5, relief: 1 });
  };
  const barrow = creerOutil('brouette', graine);
  return [objet('exterieurBas', (ctx, env) => {
    tacheDeSol(ctx, aire, '#7d6245', graine, chantier === null ? 0.85 : 0.4 + 0.45 * chantier, env.climat);
    if (!((env.climat?.neige ?? 0) > 0.3)) herbes(ctx, aire, graine, 0.35);
    murets.forEach((m, i) => piece(ctx, m, 0.09, i + 40));
    if (chantier === null) PLACES.forEach((sorte, i) => {
      const part = partDe(d, sorte, COMBLE);
      const [x, y] = [-X + w * ((i % COLS) + 0.5), y0 + prof * (Math.floor(i / COLS) + 0.5)];
      // La terre garde la couleur de ce qu'on y verse.
      if (part < 0.5) remplir(ctx, ovale(x, y, w * 0.34, prof * 0.32, graine + i, 0.16), alpha(sorte === 'charbon' ? '#2c2830' : '#4a3a30', 0.22));
      tasDe(ctx, sorte, x, y, w * 0.21, prof * 0.23, part, graine + i * 31);
    });
    posees.forEach((m, i) => piece(ctx, m, 0.17, i));
    poteaux.slice(0, chantier === null ? 9 : Math.ceil(chantier * 9)).forEach((p, i) => poteau(ctx, p.x, p.y, 0.17, eclaircir(bois, 0.2), graine + i, !!modele));
    if (chantier === null) dans(ctx, 1.05, Y - 0.72, 0.16, () => { for (const o of barrow) o.dessiner(ctx, { ...env, climat: undefined }); });
    else for (let i = 0; i < Math.ceil((1 - chantier) * 5); i++) piece(ctx, [-0.4 + i * 0.04, Y - 1 + i * 0.19, 1.9, 0.03 * i], 0.16, 70 + i);
  }, {
    emprise: { x0: -l / 2 - 0.4, y0: -h / 2 - 0.4, x1: l / 2 + 0.4, y1: h / 2 + 0.4 }, graine, neige: { force: 0.8 },
    ombre: (ctx, env) => {
      for (const [x, y, L, a] of posees) ombreVolume(ctx, rectangle(x, y, L, 0.17, a), 0.45, env);
      for (const p of poteaux.slice(0, posees.length)) ombreVolume(ctx, rectangle(p.x, p.y, 0.16, 0.16), fiche.hauteur, env);
      if (chantier === null) PLACES.forEach((sorte, i) => {
        const part = partDe(d, sorte, COMBLE);
        if (part) ombreVolume(ctx, ovale(-X + w * ((i % COLS) + 0.5), y0 + prof * (Math.floor(i / COLS) + 0.5), w * 0.36 * Math.sqrt(part), prof * 0.36 * Math.sqrt(part), 1, 0, 0, 16), 0.25 + 0.25 * part, env);
      });
    },
  })];
};

export const appentisCharbon: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const { l, h, hauteur } = fiche;
  const chantier = enChantier(d);
  const [X, Y] = [l / 2 - 0.12, h / 2 - 0.1];
  const bois = d.nuance(d.teinte ?? '#8d633f', 1, 0.1);
  const fait = chantier ?? 1;
  const sol = rectangle(0, 0, l - 0.1, h - 0.06);
  // Le toit penche vers l'arrière et laisse voir le devant des deux tas.
  const toit = rectangle(0, -h / 2 + 0.44, l + 0.06, 1);
  const poteaux = v([-X, -Y], [X, -Y], [-X, 0.12], [0, 0.12], [X, 0.12]);
  const parts = (['charbon_bois', 'charbon'] as const).map((s) => partDe(d, s, fiche.capacite!.quantite / 2));
  const bas = objet('exterieurBas', (ctx, env: Env) => {
    if (!((env.climat?.neige ?? 0) > 0.3)) herbes(ctx, sol, graine, 0.4);
    tacheDeSol(ctx, sol, chantier === null ? '#3a3034' : '#7a5a3c', graine, 0.8, env.climat);
    if (chantier === null) {
      for (const [i, sorte] of (['charbon_bois', 'charbon'] as const).entries()) {
        const x = (i ? 1 : -1) * X * 0.5;
        if (parts[i]! < 0.6) for (let k = 0; k < 7; k++) remplir(ctx, ovale(x + (hacher(graine, k, i, 1) - 0.5) * X * 0.8, 0.35 + (hacher(graine, k, i, 2) - 0.5) * 0.45, 0.05, 0.035, k, 0.2, k, 8), alpha('#17121a', 0.6));
        dans(ctx, x, 0.33, 0, () => tasDe(ctx, sorte, 0, 0, X * 0.29, 0.17, parts[i]!, graine + i * 17));
      }
      // Cloison du milieu, et joues de planches.
      latte(ctx, 0, 0.32, 0.72, 0.07, d.nuance(bois, 5, 0.1), { angle: Math.PI / 2, graine: graine + 3, ep: 0.028 });
      for (const s of [-1, 1]) latte(ctx, s * X, 0.3, 0.76, 0.08, d.nuance(bois, 6 + s, 0.1), { angle: Math.PI / 2, graine: graine + 5 + s, ep: 0.03 });
      ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.3);
      ctx.fillRect(-X, 0.02, X * 2, 0.24);
    } else {
      for (const p of poteaux.slice(0, Math.ceil(fait * 10))) poteau(ctx, p.x, p.y, 0.15, eclaircir(bois, 0.2), graine + p.x);
      if (fait > 0.35) for (const y of [-Y, 0.12]) perche(ctx, v([-X - 0.05, y], [X + 0.05, y]), 0.1, bois);
      // Les planches qui attendent, devant.
      for (let i = 0; i < Math.ceil((1 - fait) * 6); i++) latte(ctx, 0.1 + i * 0.03, 0.42 + i * 0.06, 1.6, 0.13, d.nuance('#c79b61', 10 + i, 0.12), { graine: graine + i, ep: 0.024, angle: 0.03 * (i - 2) });
    }
  }, {
    emprise: 1.7, graine, neige: { force: 0.75 },
    ombre: (ctx, env) => { for (const p of poteaux.slice(0, Math.ceil(fait * 10))) ombreVolume(ctx, rectangle(p.x, p.y, 0.14, 0.14), hauteur * 0.85, env); },
  });
  const couvert = chantier === null ? 1 : Math.max(0, (chantier - 0.5) * 2);
  if (couvert <= 0.02) return [bas];
  const n = 10;
  const nb = Math.ceil(n * couvert);
  const large = ((l + 0.06) * nb) / n;
  const pan = rectangle(-(l + 0.06 - large) / 2, toit[0]!.y + 0.5, large, 1);
  return [bas, objet('exterieurHaut', (ctx) => {
    ombreContact(ctx, pan, 0.08, 0.55);
    if (modele) {
      const paille = onduler(pan, 0.035, graine, 0.12);
      chaume(ctx, paille, { angle: -Math.PI / 2, graine, teinte: d.nuance(PALETTE.toitChaume, 8, 0.1) });
      eclairerPan(ctx, paille, -Math.PI / 2, 0.35);
      contourEncre(ctx, paille, { ep: 0.045, graine });
      // Deux perches tiennent la paille.
      for (const y of [-0.3, 0.22]) perche(ctx, v([pan[0]!.x + 0.05, pan[0]!.y + 0.5 + y], [pan[1]!.x - 0.05, pan[0]!.y + 0.5 + y + 0.02]), 0.05, bois);
      return;
    }
    // Planches dans le sens de la pente, disjointes, et leur liteau.
    remplir(ctx, pan, '#2c1f1c');
    for (let i = 0; i < nb; i++) {
      const x = -(l + 0.06) / 2 + ((i + 0.5) * (l + 0.06)) / n;
      latte(ctx, x, pan[0]!.y + 0.5 + (hacher(graine, i, 5) - 0.5) * 0.06, 1, (l + 0.06) / n - 0.012, d.nuance(melanger(bois, '#8d8378', 0.35), 30 + i, 0.14), { angle: Math.PI / 2, graine: graine + i, usure: 0.8, ep: 0.026 });
    }
    eclairerPan(ctx, pan, -Math.PI / 2, 0.25);
    for (const y of [-0.28, 0.26]) latte(ctx, (pan[0]!.x + pan[1]!.x) / 2, pan[0]!.y + 0.5 + y, large - 0.08, 0.08, eclaircir(bois, 0.12), { graine: graine + 40 + y * 10, ep: 0.026, relief: 1 });
    ombreInterne(ctx, pan, 0.08, 0.2);
    filet(ctx, v([pan[3]!.x, pan[3]!.y], [pan[2]!.x, pan[2]!.y]), assombrir(bois, 0.6), 0.03);
  }, { emprise: 1.7, graine, ombre: (ctx, env) => ombreSuspendue(ctx, pan, hauteur, env) })];
};
