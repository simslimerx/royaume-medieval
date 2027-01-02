import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, ovale } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { bomber, ombreContact } from '../volume';
import { type Ctx, type Plan, filet, objetMeuble } from './outils';

/** Chat et chien, immobiles : couchés, roulés ou assis, vus du dessus. Rien ne bouge et rien n'éclaire. */

const v = (pts: readonly (readonly [number, number])[]): Vec[] => pts.map(([x, y]) => ({ x, y }));
const lisse = (pts: readonly (readonly [number, number])[], n = 6): Vec[] => {
  // Contour fermé adouci : on fait le tour avec de l'avance, puis on garde un seul tour.
  const q = v(pts);
  const tour = courbe([q[q.length - 1]!, ...q, q[0]!, q[1]!], n);
  return tour.slice(n, n * (q.length + 1));
};

/** Membre ou queue : trait épais encré, bouts ronds. `bout` : autre teinte à l'extrémité. */
function membre(ctx: Ctx, pts: readonly Vec[], w: number, teinte: string, bout?: string): void {
  filet(ctx, pts, PALETTE.encre, w + 0.024);
  filet(ctx, pts, teinte, w);
  const n = pts.length;
  if (bout) filet(ctx, pts.slice(Math.floor(n * 0.72)), bout, w);
  filet(ctx, pts.map((q) => ({ x: q.x - w * 0.16, y: q.y - w * 0.16 })), alpha(PALETTE.jour, 0.22), w * 0.3);
}

/** Corps de poils : teinte, taches ou rayures dans la forme, mèches, volume, contour. */
function pelage(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, motif?: () => void, force = 0.55): void {
  remplir(ctx, forme, teinte);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  motif?.();
  const xs = forme.map((q) => q.x);
  const ys = forme.map((q) => q.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (const [c, k] of [[alpha(assombrir(teinte, 0.6), 0.4), 0], [alpha(eclaircir(teinte, 0.6), 0.4), 50]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = 0.006;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const [x, y] = [x0 + hacher(graine, i, k) * (x1 - x0), y0 + hacher(graine, i, k + 1) * (y1 - y0)];
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.018 * (hacher(graine, i, k + 2) - 0.3), y + 0.022);
    }
    ctx.stroke();
  }
  ctx.restore();
  bomber(ctx, forme, force);
  contourEncre(ctx, forme, { ep: 0.02, graine });
}

interface Tete {
  r: number;
  /** Direction du museau. */
  angle: number;
  poil: string;
  oreille: string;
  museau: string;
  dedans?: string;
  graine: number;
  motif?: () => void;
}

/** Tête de chat : deux oreilles pointues, petit museau clair, yeux clos, moustaches. Repère local : museau vers +x. */
function teteChat(ctx: Ctx, x: number, y: number, t: Tete): void {
  const r = t.r;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t.angle);
  for (const s of [-1, 1]) {
    const o = v([[r * 0.2, s * r * 0.6], [-r * 0.32, s * r * 1.5], [-r * 0.78, s * r * 0.45]]);
    remplir(ctx, o, t.oreille);
    filet(ctx, o, PALETTE.encre, 0.015, true);
    remplir(ctx, v([[r * 0.03, s * r * 0.75], [-r * 0.3, s * r * 1.26], [-r * 0.55, s * r * 0.7]]), t.dedans ?? '#d98f86');
  }
  const crane = ovale(0, 0, r, r * 0.96, t.graine, 0.015, 0, 30);
  ombreContact(ctx, crane, 0.02, 0.45);
  pelage(ctx, crane, t.poil, t.graine, t.motif, 0.45);
  for (const s of [-1, 1]) {
    const joue = ovale(r * 0.62, s * r * 0.2, r * 0.27, r * 0.25, t.graine, 0, 0, 14);
    remplir(ctx, joue, t.museau);
    filet(ctx, courbe(v([[r * 0.16, s * r * 0.26], [r * 0.32, s * r * 0.42], [r * 0.16, s * r * 0.62]]), 4), PALETTE.encre, 0.011);
    for (const k of [-0.12, 0.22]) filet(ctx, v([[r * 0.66, s * r * 0.36], [r * (0.72 + k), s * r * 1.25]]), alpha('#fbf4e4', 0.9), 0.0055);
  }
  remplir(ctx, v([[r * 0.7, -r * 0.13], [r * 0.7, r * 0.13], [r * 0.9, 0]]), '#c4636a');
  ctx.restore();
}

/** Rayures tigrées, en travers d'une ligne. */
function rayures(ctx: Ctx, ligne: readonly Vec[], long: number, teinte: string): void {
  ligne.forEach((q, i) => {
    const r = ligne[Math.min(i + 1, ligne.length - 1)]!;
    const s0 = ligne[Math.max(i - 1, 0)]!;
    const a = Math.atan2(r.y - s0.y, r.x - s0.x) + Math.PI / 2;
    const [c, s] = [Math.cos(a) * long, Math.sin(a) * long];
    filet(ctx, [{ x: q.x - c, y: q.y - s }, { x: q.x + (r.x - q.x) * 0.25, y: q.y + (r.y - q.y) * 0.25 }, { x: q.x + c, y: q.y + s }], teinte, 0.017);
  });
}

export function chat(p: Plan) {
  const { modele, graine } = p;
  if (modele === 0) {
    // Roux tigré, roulé en rond, la queue ramenée devant le nez.
    const roux = p.nuance('#d98a3f', 1, 0.08);
    const fonce = assombrir(roux, 0.38);
    const corps = lisse([[0.2, -0.02], [0.15, -0.13], [0.02, -0.175], [-0.12, -0.15], [-0.2, -0.04], [-0.19, 0.08], [-0.08, 0.16], [0.08, 0.165], [0.18, 0.09]]);
    return [objetMeuble(p, corps, (ctx) => {
      const dos = courbe(v([[-0.12, 0.12], [-0.155, 0.02], [-0.1, -0.1], [0.02, -0.13], [0.13, -0.09], [0.17, 0.01]]), 3);
      pelage(ctx, corps, roux, graine, () => rayures(ctx, dos, 0.045, fonce));
      // Cuisse repliée.
      const cuisse = ovale(0.1, 0.02, 0.085, 0.1, graine, 0.03, 0.4, 24);
      pelage(ctx, cuisse, eclaircir(roux, 0.05), graine + 1, () => rayures(ctx, v([[0.08, -0.03], [0.11, 0.03], [0.1, 0.08]]), 0.04, fonce), 0.4);
      const queue = courbe(v([[0.185, 0.05], [0.14, 0.145], [0.03, 0.17], [-0.07, 0.15]]), 6);
      membre(ctx, queue, 0.042, roux, '#f6e6c8');
      for (const i of [5, 9, 12]) filet(ctx, [{ x: queue[i]!.x, y: queue[i]!.y - 0.02 }, { x: queue[i]!.x + 0.005, y: queue[i]!.y + 0.02 }], fonce, 0.012);
      teteChat(ctx, -0.075, 0.055, { r: 0.078, angle: 1.05, poil: roux, oreille: roux, museau: '#f8ebd2', graine, motif: () => { for (const w of [-0.03, 0, 0.03]) filet(ctx, v([[-0.075, w], [-0.02, w * 0.7]]), fonce, 0.011); } });
    })];
  }
  if (modele === 1) {
    // Noir à gants blancs, assis bien droit : la tête cache le poitrail, la queue fait le tour.
    const noir = p.nuance('#45404f', 1, 0.05);
    const corps = lisse([[0, -0.175], [0.09, -0.15], [0.135, -0.05], [0.12, 0.06], [0.05, 0.12], [-0.05, 0.12], [-0.12, 0.06], [-0.135, -0.05], [-0.09, -0.15]]);
    return [objetMeuble({ ...p, fiche: { ...p.fiche, hauteur: 0.35 } }, corps, (ctx) => {
      const queue = courbe(v([[0.06, -0.14], [0.17, -0.12], [0.215, 0.0], [0.17, 0.11], [0.08, 0.15]]), 6);
      membre(ctx, queue, 0.038, noir, '#f4efe6');
      pelage(ctx, corps, noir, graine);
      for (const s of [-1, 1]) {
        const patte = ovale(s * 0.042, 0.152, 0.032, 0.036, graine, 0.03, 0, 18);
        remplir(ctx, patte, '#f4efe6');
        filet(ctx, patte, PALETTE.encre, 0.014, true);
        filet(ctx, v([[s * 0.042, 0.165], [s * 0.042, 0.182]]), PALETTE.encre, 0.007);
      }
      teteChat(ctx, 0, 0.045, { r: 0.084, angle: Math.PI / 2, poil: eclaircir(noir, 0.06), oreille: noir, museau: '#f4efe6', graine });
    })];
  }
  // Tricolore, à plat ventre, pattes allongées devant et derrière.
  const creme = p.nuance('#f0e4ca', 1, 0.04);
  const corps = lisse([[-0.09, -0.07], [0.02, -0.082], [0.12, -0.09], [0.185, -0.045], [0.185, 0.045], [0.12, 0.09], [0.02, 0.082], [-0.09, 0.07]]);
  return [objetMeuble(p, corps, (ctx) => {
    membre(ctx, courbe(v([[0.17, 0.02], [0.225, 0.05], [0.22, 0.13], [0.15, 0.165], [0.08, 0.15]]), 6), 0.036, '#c8753a', '#3d3540');
    for (const s of [-1, 1]) {
      membre(ctx, courbe(v([[-0.06, s * 0.055], [-0.14, s * 0.095], [-0.215, s * 0.08]]), 5), 0.04, creme);
      membre(ctx, courbe(v([[0.13, s * 0.075], [0.09, s * 0.125], [0.03, s * 0.12]]), 5), 0.036, creme);
    }
    pelage(ctx, corps, creme, graine, () => {
      remplir(ctx, ovale(0.1, -0.05, 0.075, 0.06, graine, 0.12, 0.3, 20), '#c8753a');
      remplir(ctx, ovale(-0.0, 0.04, 0.05, 0.045, graine + 1, 0.12, 0, 20), '#3d3540');
      remplir(ctx, ovale(0.17, 0.05, 0.045, 0.05, graine + 2, 0.12, 0, 20), '#3d3540');
    });
    teteChat(ctx, -0.125, 0, { r: 0.076, angle: Math.PI - 0.25, poil: creme, oreille: '#c8753a', museau: '#fffaf0', graine, motif: () => remplir(ctx, ovale(-0.03, 0.045, 0.055, 0.045, graine, 0.1, 0, 18), '#3d3540') });
  })];
}

/** Tête de chien : crâne, long museau, truffe ; oreilles dressées ou tombantes. Museau vers +x. */
function teteChien(ctx: Ctx, x: number, y: number, t: Tete & { tombantes: boolean; long: number }): void {
  const r = t.r;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t.angle);
  const museau = lisse([[r * 0.35, -r * 0.42], [r * t.long, -r * 0.27], [r * (t.long + 0.16), 0], [r * t.long, r * 0.27], [r * 0.35, r * 0.42]]);
  ombreContact(ctx, museau, 0.02, 0.45);
  pelage(ctx, museau, t.museau, t.graine, undefined, 0.45);
  const crane = ovale(0, 0, r, r * 0.88, t.graine, 0.015, 0, 30);
  ombreContact(ctx, crane, 0.02, 0.45);
  const oreilles = (): void => {
    for (const s of [-1, 1]) {
      const o = t.tombantes
        ? lisse([[r * 0.2, s * r * 0.62], [r * 0.25, s * r * 1.15], [-r * 0.15, s * r * 1.5], [-r * 0.5, s * r * 1.2], [-r * 0.4, s * r * 0.6]])
        : v([[r * 0.05, s * r * 0.42], [-r * 0.5, s * r * 1.38], [-r * 0.85, s * r * 0.35]]);
      remplir(ctx, o, t.oreille);
      if (t.tombantes) bomber(ctx, o, 0.4);
      else remplir(ctx, v([[-r * 0.18, s * r * 0.55], [-r * 0.48, s * r * 1.08], [-r * 0.66, s * r * 0.5]]), t.dedans ?? '#c98f80');
      filet(ctx, o, PALETTE.encre, 0.016, true);
    }
  };
  if (!t.tombantes) oreilles();
  pelage(ctx, crane, t.poil, t.graine, t.motif, 0.45);
  if (t.tombantes) oreilles();
  for (const s of [-1, 1]) {
    remplir(ctx, ovale(r * 0.52, s * r * 0.36, r * 0.12, r * 0.1, 1, 0, 0, 12), PALETTE.encre);
    remplir(ctx, ovale(r * 0.49, s * r * 0.33, r * 0.04, r * 0.04, 1, 0, 0, 8), '#fff6e0');
  }
  remplir(ctx, ovale(r * (t.long + 0.04), 0, r * 0.17, r * 0.18, 1, 0, 0, 14), '#2b2228');
  remplir(ctx, ovale(r * t.long, -r * 0.05, r * 0.045, r * 0.045, 1, 0, 0, 8), '#b9aeb4');
  ctx.restore();
}

/** Collier de cuir à médaille, en travers du cou. */
function collier(ctx: Ctx, a: Vec, b: Vec, cuir: string): void {
  filet(ctx, [a, b], PALETTE.encre, 0.045);
  filet(ctx, [a, b], cuir, 0.027);
  for (const u of [0.25, 0.5, 0.75]) remplir(ctx, ovale(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 0.009, 0.009, 1, 0, 0, 10), '#e6bb52');
}

export function chien(p: Plan) {
  const { modele, graine } = p;
  if (modele === 0) {
    // Berger noir et blanc, couché, tête levée, queue en panache.
    const noir = p.nuance('#4a424c', 1, 0.05);
    const blanc = '#f4ecdc';
    const corps = lisse([[-0.2, -0.09], [-0.05, -0.14], [0.12, -0.145], [0.25, -0.12], [0.31, 0.0], [0.25, 0.12], [0.12, 0.145], [-0.05, 0.14], [-0.2, 0.09]]);
    return [objetMeuble(p, corps, (ctx) => {
      const queue = lisse([[0.28, 0.02], [0.37, 0.03], [0.43, 0.12], [0.41, 0.23], [0.35, 0.25], [0.35, 0.15], [0.28, 0.1]]);
      ombreContact(ctx, queue, 0.03, 0.45);
      pelage(ctx, queue, noir, graine + 4, () => remplir(ctx, ovale(0.38, 0.24, 0.07, 0.06, graine, 0.1, 0, 18), blanc));
      for (const s of [-1, 1]) {
        membre(ctx, courbe(v([[-0.12, s * 0.09], [-0.25, s * 0.105], [-0.37, s * 0.085]]), 5), 0.056, blanc);
        membre(ctx, courbe(v([[0.2, s * 0.13], [0.1, s * 0.185], [0.02, s * 0.185]]), 5), 0.05, blanc);
      }
      pelage(ctx, corps, noir, graine, () => {
        remplir(ctx, ovale(-0.18, 0, 0.11, 0.17, graine, 0.08, 0, 24), blanc);
        remplir(ctx, ovale(0.08, 0.13, 0.08, 0.05, graine + 2, 0.12, 0.2, 20), blanc);
      });
      for (const s of [-1, 1]) pelage(ctx, ovale(0.2, s * 0.1, 0.095, 0.07, graine, 0.03, s * 0.3, 24), eclaircir(noir, 0.05), graine + s, undefined, 0.4);
      collier(ctx, { x: -0.15, y: -0.09 }, { x: -0.15, y: 0.09 }, '#a8362f');
      teteChien(ctx, -0.23, 0, { r: 0.09, angle: Math.PI, poil: noir, oreille: noir, museau: blanc, graine, tombantes: false, long: 1.55, motif: () => remplir(ctx, v([[0.12, -0.03], [-0.03, -0.012], [-0.03, 0.012], [0.12, 0.03]]), blanc) });
    })];
  }
  if (modele === 1) {
    // Limier fauve roulé en rond, longues oreilles.
    const fauve = p.nuance('#a9663a', 1, 0.07);
    const corps = lisse([[0.29, 0.0], [0.24, -0.17], [0.05, -0.245], [-0.15, -0.215], [-0.28, -0.07], [-0.26, 0.11], [-0.12, 0.22], [0.1, 0.235], [0.25, 0.14]]);
    return [objetMeuble(p, corps, (ctx) => {
      pelage(ctx, corps, fauve, graine, () => remplir(ctx, ovale(-0.02, -0.17, 0.22, 0.1, graine, 0.08, 0.1, 30), assombrir(fauve, 0.32)));
      filet(ctx, courbe(v([[-0.17, 0.05], [-0.15, -0.07], [-0.02, -0.12], [0.07, -0.1]]), 6), alpha(PALETTE.encre, 0.5), 0.013);
      pelage(ctx, ovale(0.14, 0.02, 0.125, 0.145, graine, 0.03, 0.35, 28), eclaircir(fauve, 0.06), graine + 1, undefined, 0.45);
      membre(ctx, courbe(v([[0.13, 0.13], [0.02, 0.175], [-0.05, 0.17]]), 5), 0.05, '#f0dcb8');
      membre(ctx, courbe(v([[0.27, 0.06], [0.22, 0.19], [0.08, 0.235], [-0.06, 0.22]]), 6), 0.036, fauve, '#f0dcb8');
      teteChien(ctx, -0.1, 0.055, { r: 0.092, angle: 1.05, poil: fauve, oreille: assombrir(fauve, 0.35), museau: '#f0dcb8', graine, tombantes: true, long: 1.45 });
    })];
  }
  // Lévrier gris, à plat ventre : longues pattes, taille fine, tête tournée, queue en fouet.
  const gris = p.nuance('#aaa49f', 1, 0.05);
  const corps = lisse([[-0.17, -0.06], [-0.08, -0.105], [0.03, -0.095], [0.13, -0.055], [0.24, -0.085], [0.32, -0.04], [0.32, 0.04], [0.24, 0.085], [0.13, 0.055], [0.03, 0.095], [-0.08, 0.105], [-0.17, 0.06]]);
  return [objetMeuble(p, corps, (ctx) => {
    membre(ctx, courbe(v([[0.31, 0.0], [0.4, 0.03], [0.41, 0.15], [0.31, 0.23], [0.2, 0.235]]), 7), 0.02, gris);
    for (const s of [-1, 1]) {
      membre(ctx, courbe(v([[-0.08, s * 0.08], [-0.2, s * 0.15], [-0.4, s * 0.13]]), 6), 0.036, gris, eclaircir(gris, 0.55));
      membre(ctx, courbe(v([[0.26, s * 0.075], [0.16, s * 0.15], [0.03, s * 0.155]]), 6), 0.036, gris, eclaircir(gris, 0.55));
    }
    membre(ctx, courbe(v([[-0.13, 0], [-0.25, -0.012]]), 4), 0.085, gris);
    pelage(ctx, corps, gris, graine, () => {
      filet(ctx, v([[-0.18, 0], [0.32, 0]]), alpha(assombrir(gris, 0.4), 0.35), 0.03);
      for (const u of [-0.07, -0.03, 0.01, 0.05]) for (const s of [-1, 1]) filet(ctx, courbe(v([[u, s * 0.02], [u + 0.02, s * 0.055], [u + 0.012, s * 0.095]]), 4), alpha(assombrir(gris, 0.5), 0.45), 0.009);
    });
    for (const s of [-1, 1]) pelage(ctx, ovale(0.245, s * 0.06, 0.075, 0.048, graine, 0.03, s * 0.2, 24), eclaircir(gris, 0.07), graine + s, undefined, 0.4);
    collier(ctx, { x: -0.2, y: -0.05 }, { x: -0.2, y: 0.042 }, '#2f7a5a');
    teteChien(ctx, -0.275, -0.012, { r: 0.064, angle: Math.PI - 0.28, poil: gris, oreille: assombrir(gris, 0.25), museau: eclaircir(gris, 0.25), graine, tombantes: true, long: 1.8 });
  })];
}
