import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { ajouter, contourEncre, remplir, tracer } from '../encre';
import { blanc } from '../exterieur/neige';
import { ovale } from '../formes';
import { filet } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { bomber, ombreContact } from '../volume';
import { type Ctx, borner, dansRepere, part, souple, v } from './outils';

/** Poissons et petit gibier posés : la peinture seule, pour la berge, les collets et les tas. */

const ESPECES_POISSON = [
  { dos: '#6d7f4a', ventre: '#eadfb0', nageoire: '#b98a4a', motif: 'points' },
  { dos: '#6f93a6', ventre: '#eef2ee', nageoire: '#c96a4a', motif: 'uni' },
  { dos: '#76853f', ventre: '#efe6b4', nageoire: '#d2572f', motif: 'bandes' },
] as const;

/** Poisson couché, tête vers +x, long de `l` : truite, gardon ou perche selon la graine. `fume` : brun et doré. */
export function poissonPose(ctx: Ctx, x: number, y: number, l: number, angle: number, graine: number, fume = false): void {
  const e = ESPECES_POISSON[Math.floor(hacher(graine, 1) * 3) as 0 | 1 | 2];
  const dos = varierDe(fume ? '#9c5a2a' : e.dos, hacher(graine, 2), 0.5, 0.1);
  const ventre = fume ? '#dca44a' : e.ventre;
  const nage = fume ? '#7d4320' : e.nageoire;
  dansRepere(ctx, x, y, angle, () => {
    if (hacher(graine, 3) < 0.5) ctx.scale(1, -1);
    const p = (...q: [number, number][]): Vec[] => souple(q.map(([a, b]) => ({ x: a * l, y: b * l })), 4);
    const corps = p([0.5, 0.01], [0.42, -0.06], [0.24, -0.12], [0, -0.125], [-0.22, -0.065], [-0.34, -0.028], [-0.34, 0.03], [-0.22, 0.06], [0, 0.115], [0.24, 0.11], [0.42, 0.06], [0.5, 0.01]);
    const queue = v([-0.32 * l, -0.02 * l], [-0.5 * l, -0.14 * l], [-0.44 * l, 0], [-0.5 * l, 0.14 * l], [-0.32 * l, 0.02 * l]);
    const crete = v([0.12 * l, -0.115 * l], [0.02 * l, -0.2 * l], [-0.12 * l, -0.17 * l], [-0.16 * l, -0.08 * l]);
    ombreContact(ctx, corps, 0.035, 0.5);
    for (const q of [queue, crete]) {
      remplir(ctx, q, nage);
      filet(ctx, q, PALETTE.encre, 0.013, true);
    }
    remplir(ctx, corps, dos);
    ctx.save();
    tracer(ctx, corps);
    ctx.clip();
    remplir(ctx, ovale(0.04 * l, 0.1 * l, 0.46 * l, 0.095 * l, graine, 0.02, 0, 18), ventre);
    if (e.motif === 'points') for (let i = 0; i < 9; i++) remplir(ctx, ovale((0.3 - i * 0.065) * l, (-0.065 + 0.05 * hacher(graine, i, 4)) * l, 0.013 * l + 0.002, 0.013 * l + 0.002, 1, 0, 0, 6), alpha(assombrir(dos, 0.6), 0.85));
    if (e.motif === 'bandes') for (let i = 0; i < 5; i++) filet(ctx, v([(0.2 - i * 0.1) * l, -0.14 * l], [(0.19 - i * 0.1) * l, 0.02 * l]), alpha(assombrir(dos, 0.55), 0.75), 0.026 * l);
    filet(ctx, v([0.3 * l, -0.07 * l], [0, -0.075 * l], [-0.26 * l, -0.03 * l]), alpha('#ffffff', 0.55), 0.02 * l + 0.003);
    ctx.restore();
    bomber(ctx, corps, 0.35);
    // Ouïe, œil, petite nageoire du flanc.
    filet(ctx, p([0.32, -0.085], [0.28, 0], [0.31, 0.08]), alpha(PALETTE.encre, 0.6), 0.01);
    remplir(ctx, v([0.23 * l, 0.03 * l], [0.1 * l, 0.085 * l], [0.13 * l, 0.02 * l]), nage);
    remplir(ctx, ovale(0.41 * l, -0.018 * l, 0.022 * l + 0.004, 0.022 * l + 0.004, 1, 0, 0, 10), '#f6efd2');
    remplir(ctx, ovale(0.412 * l, -0.018 * l, 0.011 * l + 0.003, 0.011 * l + 0.003, 1, 0, 0, 8), PALETTE.encre);
    contourEncre(ctx, corps, { ep: 0.018, graine });
  });
}

export type EspeceGibier = 'lapin' | 'lievre';
/** Du bout du museau à la croupe (m), pattes et oreilles non comprises. */
export const LONGUEUR_GIBIER: Readonly<Record<EspeceGibier, number>> = { lapin: 0.45, lievre: 0.62 };

/** Ce qui sépare les deux bêtes ; mesures en parts de la longueur du corps. */
interface Gabarit {
  dos: string;
  flanc: string;
  nuque: string;
  /** Épaisseur du corps, grosseur de la tête. */
  corps: number;
  tete: number;
  oreille: number;
  /** Part de l'oreille qui est noire, au bout. */
  noir: number;
  /** Longueur des pattes arrière, puis avant. */
  arriere: number;
  avant: number;
  queue: string;
}
const GABARITS: Readonly<Record<EspeceGibier, Gabarit>> = {
  lapin: { dos: '#8a7861', flanc: '#b8a588', nuque: '#a8703f', corps: 1, tete: 1.12, oreille: 0.225, noir: 0.08, arriere: 1, avant: 1, queue: '#5b4c3e' },
  lievre: { dos: '#90683f', flanc: '#bd9161', nuque: '#b0733e', corps: 0.82, tete: 0.9, oreille: 0.3, noir: 0.28, arriere: 1.34, avant: 1.35, queue: '#241d1c' },
};

/** Membre effilé : le long de `axe`, demi-largeur donnée à chaque point. */
function fuseau(axe: readonly (readonly [x: number, y: number, w: number])[]): Vec[] {
  const bord = (s: number): Vec[] => axe.map(([x, y, w], i) => {
    const [p, q] = [axe[Math.max(0, i - 1)]!, axe[Math.min(axe.length - 1, i + 1)]!];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return { x: x - ((q[1] - p[1]) / l) * w * s, y: y + ((q[0] - p[0]) / l) * w * s };
  });
  return [...souple(bord(1), 5), ...souple(bord(-1).reverse(), 5)];
}

/**
 * Lapin de garenne ou lièvre étendu sur le flanc, inerte : on le voit de profil, tête vers +x, ventre et pattes vers +y. Le cou est à
 * l'origine. `auCou` : ce qui le serre, dessiné sous l'oreille du dessus, dans le repère de la bête (m).
 */
export function gibierPose(ctx: Ctx, x: number, y: number, angle: number, espece: EspeceGibier, graine: number, auCou?: () => void): void {
  const G = GABARITS[espece];
  const L = LONGUEUR_GIBIER[espece];
  const h = (i: number, j = 0): number => hacher(graine, i, j);
  const ton = (c: string): string => varierDe(c, h(1), h(2), 0.07);
  const [dos, flanc, nuque] = [ton(G.dos), ton(G.flanc), ton(G.nuque)];
  const ventre = '#e6ddcb';
  const trait = Math.min(0.016, L * 0.03);
  const P = (...q: (readonly [number, number])[]): Vec[] => q.map(([a, b]) => ({ x: a * L, y: b * L }));
  const cerner = (f: readonly Vec[], ep = trait): void => contourEncre(ctx, f, { ep, graine, tremblement: 0.002 });
  /** Touches de poil dans le sens du corps, un chemin par ton. `ou` rend le pied, la direction et la longueur. */
  const poils = (n: number, sel: number, c: string, ep: number, ou: (g: number, k: number, i: number) => readonly [x: number, y: number, a: number, l: number]): void => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const [px, py, a, l] = ou(h(i, sel), h(i, sel + 1), i);
      ctx.moveTo(px * L, py * L);
      ctx.lineTo((px + Math.cos(a) * l) * L, (py + Math.sin(a) * l) * L);
    }
    ctx.strokeStyle = c;
    ctx.lineWidth = ep * L;
    ctx.lineCap = 'round';
    ctx.stroke();
  };
  const e = G.corps;
  /** Le dos et le ventre, de la nuque à la croupe : le dos est arqué, le ventre rentre devant la cuisse. */
  const haut = [[0.03, -0.052], [-0.06, -0.082], [-0.17, -0.106], [-0.3, -0.135], [-0.43, -0.15], [-0.55, -0.132], [-0.64, -0.082], [-0.675, -0.02]] as const;
  const bas = [[-0.67, 0.045], [-0.6, 0.085], [-0.48, 0.08], [-0.37, 0.066], [-0.25, 0.086], [-0.13, 0.092], [-0.04, 0.066], [0.03, 0.045]] as const;
  const large = (l: readonly (readonly [number, number])[]): (readonly [number, number])[] => l.map(([a, b]) => [a, b * e] as const);

  dansRepere(ctx, x, y, angle, () => {
    const corps = souple(P(...large([...haut, ...bas, haut[0]])), 5);
    ombreContact(ctx, corps, 0.045, 0.45);

    // ── Pattes du dessous, puis du dessus : cuisse, jarret, long pied à l'arrière ; fines et courtes devant.
    const [r, d] = [G.arriere, G.avant];
    const jeu = (h(3) - 0.5) * 0.05;
    const arriere = (dx: number, dy: number, w: number): Vec[] => {
      const jarret = [-0.53 - 0.06 * r + dx, 0.1 + 0.075 * r + dy] as const;
      return fuseau([[-0.46 + dx * 0.4, 0.03, 0.05], [-0.42 + dx * 0.5, 0.085 + dy * 0.4, 0.043], [(-0.42 + jarret[0]) / 2 + 0.01, (0.085 + jarret[1]) / 2 + 0.008, 0.029], [jarret[0], jarret[1], 0.019], [jarret[0] - 0.035 * r, jarret[1] + 0.07 * r, 0.019], [jarret[0] - 0.05 * r + jeu, jarret[1] + 0.15 * r, 0.021], [jarret[0] - 0.048 * r + jeu, jarret[1] + 0.185 * r, 0.015], [jarret[0] - 0.046 * r + jeu, jarret[1] + 0.2 * r, 0.004]].map(([a, b, c]) => [a! * L, b! * L, c! * w * L] as const));
    };
    // Coude, poignet qui pend, main repliée vers l'arrière.
    const avant = (dx: number, a: number): Vec[] => {
      const [c, q] = [Math.cos(a), Math.sin(a)];
      const [u, w] = [-0.085 + dx + c * 0.12 * d, 0.085 * e + q * 0.12 * d];
      return fuseau([[-0.12 + dx, 0.035 * e, 0.036], [-0.085 + dx, 0.085 * e, 0.025], [(-0.085 + dx + u) / 2, (0.085 * e + w) / 2, 0.016], [u, w, 0.014], [u - 0.018 * d, w + 0.04 * d, 0.015], [u - 0.03 * d, w + 0.062 * d, 0.011], [u - 0.034 * d, w + 0.07 * d, 0.003]].map(([m, n, l]) => [m! * L, n! * L, l! * L] as const));
    };
    const angleAvant = 1.0 + (h(4) - 0.5) * 0.3;
    for (const [f, c] of [[arriere(0.085, 0.03, 0.92), assombrir(flanc, 0.2)], [avant(0.05, angleAvant - 0.22), assombrir(flanc, 0.2)], [avant(-0.01, angleAvant + 0.1), flanc]] as const) {
      remplir(ctx, f, c);
      cerner(f, trait * 0.85);
    }

    // ── Queue courte : sombre dessus, blanche dessous.
    const bout = espece === 'lievre' ? 0.105 : 0.085;
    const queue = souple(P([-0.64, -0.055], [-0.69, -0.066], [-0.665 - bout, -0.045], [-0.66 - bout, -0.012], [-0.7, 0.012], [-0.65, 0.01], [-0.64, -0.055]), 4);
    remplir(ctx, queue, '#efe9dd');
    remplir(ctx, souple(P([-0.64, -0.055], [-0.69, -0.066], [-0.665 - bout, -0.045], [-0.67 - bout, -0.03], [-0.7, -0.028], [-0.64, -0.03], [-0.64, -0.055]), 4), G.queue);
    cerner(queue, trait * 0.8);

    // ── Corps : flanc clair, dos sombre, ventre blanc cassé, puis le poil mêlé du garenne.
    remplir(ctx, corps, flanc);
    ctx.save();
    tracer(ctx, corps);
    ctx.clip();
    const bande = (k: number): Vec[] => souple(P(...large(haut), ...large([...haut].reverse().map(([a, b]) => [a, b + k] as const))), 4);
    remplir(ctx, bande(0.115), alpha(dos, 0.45));
    remplir(ctx, bande(0.075), alpha(dos, 0.75));
    remplir(ctx, bande(0.03), alpha(assombrir(dos, 0.3), 0.55));
    remplir(ctx, souple(P(...large([[0.04, 0.03], [-0.08, 0.058], [-0.22, 0.056], [-0.37, 0.04], [-0.48, 0.055], [-0.5, 0.14], [0.05, 0.14], [0.04, 0.03]])), 4), alpha(ventre, 0.92));
    remplir(ctx, ovale(-0.035 * L, -0.035 * e * L, 0.075 * L, 0.036 * L, graine, 0.08, 0.25, 16), alpha(nuque, 0.8));
    // Côtes et épaule, à peine marquées.
    filet(ctx, souple(P(...large([[-0.1, -0.05], [-0.15, 0.0], [-0.12, 0.05]])), 5), alpha(assombrir(dos, 0.45), 0.4), 0.014 * L);
    const long = (g: number, k: number): readonly [number, number, number, number] => [-0.66 + 0.66 * g, (-0.135 + 0.19 * k) * e, 3.14 + (0.5 - k) * 0.5 + (g - 0.3) * 0.25, 0.03 + 0.02 * k];
    poils(70, 10, alpha(assombrir(dos, 0.5), 0.55), 0.008, long);
    poils(46, 20, alpha('#d9c6a2', 0.7), 0.008, long);
    poils(22, 30, alpha(nuque, 0.75), 0.009, long);
    ctx.restore();
    bomber(ctx, corps, 0.32);
    cerner(corps);

    // ── Cuisse et patte arrière du dessus.
    const patte = arriere(0, 0, 1);
    remplir(ctx, patte, flanc);
    cerner(patte, trait * 0.9);
    const cuisse = souple(P(...large([[-0.61, -0.055], [-0.52, -0.088], [-0.43, -0.062], [-0.375, 0.002]]), [-0.378, 0.07 * e + 0.01], [-0.425, 0.112], [-0.5, 0.115], ...large([[-0.6, 0.075], [-0.645, 0.01], [-0.61, -0.055]])), 5);
    remplir(ctx, cuisse, melanger(flanc, dos, 0.35));
    ctx.save();
    tracer(ctx, cuisse);
    ctx.clip();
    remplir(ctx, ovale(-0.54 * L, -0.055 * e * L, 0.11 * L, 0.05 * L, graine, 0.05, 0.1, 16), alpha(dos, 0.6));
    const courbes = (g: number, k: number): readonly [number, number, number, number] => [-0.63 + 0.25 * g, (-0.08 + 0.19 * k) * e, 2.5 + (0.5 - k) * 0.9, 0.035];
    poils(26, 40, alpha(assombrir(dos, 0.5), 0.5), 0.008, courbes);
    poils(18, 50, alpha('#d9c6a2', 0.65), 0.008, courbes);
    ctx.restore();
    bomber(ctx, cuisse, 0.28);
    // Seul le devant de la cuisse se détache ; l'arrière se fond dans la croupe.
    filet(ctx, cuisse.slice(4, 32), alpha(PALETTE.encre, 0.75), trait * 0.75);
    // Doigts du pied.
    const pied = patte[Math.floor(patte.length / 2)]!;
    for (const w of [-0.007, 0.007]) filet(ctx, [{ x: pied.x + w * L, y: pied.y - 0.008 * L }, { x: pied.x + w * L, y: pied.y - 0.036 * L }], alpha(PALETTE.encre, 0.6), 0.007 * L);

    // ── Tête, un peu tombante. Oreille du dessous, tête, oreille du dessus.
    dansRepere(ctx, 0.005 * L, 0, 0.42 + (h(5) - 0.5) * 0.16, () => {
      const l = G.oreille;
      const oreille = (a: number, dedans: boolean): void => {
        ctx.save();
        ctx.translate(0.032 * L, -0.05 * L);
        ctx.rotate(a);
        const f = souple(P([0.012, -0.014], [-l * 0.3, -0.027], [-l * 0.62, -0.027], [-l * 0.9, -0.013], [-l, 0], [-l * 0.9, 0.012], [-l * 0.6, 0.022], [-l * 0.28, 0.017], [0.012, 0.012]), 4);
        ombreContact(ctx, f, 0.02, 0.4);
        remplir(ctx, f, melanger(dos, flanc, dedans ? 0.8 : 0.65));
        ctx.save();
        tracer(ctx, f);
        ctx.clip();
        if (dedans) remplir(ctx, souple(P([-0.02, -0.006], [-l * 0.45, -0.016], [-l * 0.86, -0.002], [-l * 0.45, 0.011], [-0.02, -0.006]), 4), '#b99a86');
        remplir(ctx, P([-l * (1 - G.noir), -0.05], [-l * 1.05, -0.05], [-l * 1.05, 0.05], [-l * (1 - G.noir * 0.7), 0.05]), '#2b2220');
        filet(ctx, f, alpha('#33261f', 0.7), 0.013 * L, true);
        ctx.restore();
        filet(ctx, P([-0.02, 0.004], [-l * 0.8, 0.002]), alpha(assombrir(dos, 0.5), 0.45), 0.006 * L);
        cerner(f, trait * 0.8);
        ctx.restore();
      };
      const couche = 0.22 + (h(6) - 0.5) * 0.2;
      oreille(couche + 0.42, true);
      ctx.scale(G.tete, G.tete);
      const tete = souple(P([-0.03, -0.05], [0.025, -0.078], [0.08, -0.084], [0.135, -0.071], [0.185, -0.046], [0.214, -0.02], [0.218, 0.008], [0.204, 0.034], [0.165, 0.05], [0.09, 0.07], [0.025, 0.064], [-0.03, 0.04], [-0.03, -0.05]), 5);
      remplir(ctx, tete, flanc);
      ctx.save();
      tracer(ctx, tete);
      ctx.clip();
      // Front et chanfrein sombres, joue claire, gorge blanche.
      remplir(ctx, souple(P([-0.04, -0.1], [0.23, -0.1], [0.225, -0.012], [0.15, -0.025], [0.07, -0.032], [-0.04, -0.01], [-0.04, -0.1]), 4), alpha(dos, 0.75));
      remplir(ctx, souple(P([0.01, 0.045], [0.09, 0.036], [0.17, 0.018], [0.225, 0.014], [0.22, 0.08], [0.01, 0.08], [0.01, 0.045]), 4), alpha(ventre, 0.9));
      remplir(ctx, ovale(-0.02 * L, -0.02 * L, 0.04 * L, 0.04 * L, graine, 0.1, 0, 12), alpha(nuque, 0.7));
      const visage = (g: number, k: number): readonly [number, number, number, number] => [0.01 + 0.17 * g, -0.065 + 0.1 * k, 3.14 + (0.4 - k) * 0.5, 0.02];
      poils(22, 60, alpha(assombrir(dos, 0.5), 0.5), 0.007, visage);
      poils(14, 70, alpha('#d9c6a2', 0.6), 0.007, visage);
      ctx.restore();
      bomber(ctx, tete, 0.25);
      cerner(tete);
      if (auCou) dansRepere(ctx, 0, 0, 0, auCou, 1 / G.tete);
      // L'œil, haut sur le côté : une paupière close, droite, dans son cercle pâle.
      remplir(ctx, ovale(0.112 * L, -0.026 * L, 0.03 * L, 0.02 * L, 1, 0.03, -0.25, 16), '#e4d8bd');
      filet(ctx, P([0.092, -0.019], [0.133, -0.031]), PALETTE.encre, 0.011 * L);
      // Narine et bouche.
      filet(ctx, P([0.212, -0.014], [0.202, -0.002]), '#4a2f2a', 0.01 * L);
      filet(ctx, souple(P([0.21, 0.018], [0.192, 0.018], [0.172, 0.026]), 3), alpha(PALETTE.encre, 0.75), 0.007 * L);
      for (const [u, w] of [[0.235, 0.055], [0.205, 0.075], [0.255, 0.03]] as const) filet(ctx, souple(P([0.19, 0.008], [(0.19 + u) / 2 + 0.004, 0.016 + w * 0.35], [u, w]), 4), alpha('#f1eadb', 0.8), 0.004 * L);
      ctx.scale(1 / G.tete, 1 / G.tete);
      oreille(couche, false);
    });
  });
}

/** Neige fraîche sur une bête posée : une poudre fine le long de l'échine, qui s'éclaircit vers le flanc. Même place que `gibierPose`. */
export function poudrerGibier(ctx: Ctx, x: number, y: number, angle: number, espece: EspeceGibier, graine: number, neige: number, nuit: number): void {
  if (neige < 0.05) return;
  const [L, e] = [LONGUEUR_GIBIER[espece], GABARITS[espece].corps];
  dansRepere(ctx, x, y, angle, () => {
    ctx.beginPath();
    for (let i = 0; i < 150 * neige; i++) {
      const g = hacher(graine, i, 81);
      // Plus serrée le long de l'échine, à l'abri du ventre.
      const [u, k] = [-0.62 + 0.72 * g, hacher(graine, i, 82) ** 2.6];
      const dos = u > -0.06 ? -0.06 : -0.082 - 0.06 * Math.sin(Math.PI * Math.min(1, (-0.06 - u) / 0.62));
      const r = (0.0035 + 0.0085 * hacher(graine, i, 83) * (1 - k)) * L;
      ajouter(ctx, ovale(u * L, (dos * e + 0.012 + 0.1 * k) * L, r * 2.1, r, graine + i, 0.2, 0.1, 8));
    }
    ctx.fillStyle = blanc(0.95, nuit);
    ctx.fill();
  });
}

/** Jambon sur l'os et rôti ficelé dans son linge, pour la viande en réserve. `n` : morceaux présents, 1 ou 2. */
export function piecesDeViande(ctx: Ctx, graine: number, n: number): void {
  const linge = ovale(0.02, 0.1, 0.17, 0.105, graine, 0.06, 0.15, 20);
  ombreContact(ctx, linge, 0.05, 0.5);
  remplir(ctx, linge, '#e6dcc4');
  bomber(ctx, linge, 0.5);
  for (const x of [-0.07, 0.02, 0.11]) filet(ctx, v([x, 0.01], [x + 0.015, 0.1], [x, 0.195]), '#a88a58', 0.013);
  filet(ctx, v([-0.14, 0.08], [0.18, 0.125]), '#a88a58', 0.013);
  contourEncre(ctx, linge, { ep: 0.022, graine });
  if (n < 2) return;
  const os = v([0.1, -0.1], [0.21, -0.13]);
  filet(ctx, os, PALETTE.encre, 0.052);
  filet(ctx, os, '#f2e8cf', 0.032);
  const chair = souple(v([0.13, -0.1], [0.06, -0.19], [-0.1, -0.2], [-0.21, -0.11], [-0.17, -0.01], [-0.02, 0.01], [0.09, -0.04], [0.13, -0.1]), 5);
  ombreContact(ctx, chair, 0.05, 0.5);
  remplir(ctx, chair, varierDe('#9c4a35', hacher(graine, 1), 0.5, 0.08));
  bomber(ctx, chair, 0.55);
  filet(ctx, souple(v([0.05, -0.165], [-0.08, -0.175], [-0.17, -0.11]), 5), '#ecc9a4', 0.022);
  contourEncre(ctx, chair, { ep: 0.022, graine });
}

/** Rides rondes autour d'un point de l'eau. `force` 0..1 : à peine un frisson, ou un plongeon. */
export function rides(ctx: Ctx, x: number, y: number, r: number, force: number, temps: number, graine: number): void {
  const n = force > 0.5 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const t = (temps * (0.25 + 0.35 * force) + i / n + hacher(graine, 9)) % 1;
    const q = r * (0.25 + 0.85 * t);
    const a = borner((0.35 + 0.5 * force) * (1 - part(0.45, 1, t)));
    const d = hacher(graine, i, 10) * 6;
    for (const [c, e, ep] of [['#1d4a63', 0.016, 0.022], ['#eefaf8', 0, 0.018]] as const) {
      ctx.beginPath();
      ctx.ellipse(x + e, y + e, q, q * 0.9, 0, d, d + 4.9);
      ctx.strokeStyle = alpha(c, a);
      ctx.lineWidth = ep;
      ctx.stroke();
    }
  }
}
