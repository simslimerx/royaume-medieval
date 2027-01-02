import type { Env, ObjetScene, Vec } from '../contrat';
import { RAMASSAGE } from '../../simulation/donnees/travaux';
import { graineTexte, hacher } from '../alea';
import { fondre, etatDe } from '../exterieur/saisons';
import { blanc } from '../exterieur/neige';
import { teintesDuMoment } from '../exterieur/pinceaux';
import { filet } from '../meubles/outils';
import { rampe } from '../nature/outils';
import { teinteDeRocher } from '../nature/rochers';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { versLumiere } from '../volume';
import { essenceDe } from './abattage';
import { type Ctx, borner } from './outils';

/**
 * Ce qu'on peut ramasser, vu sur la carte : branches tombées d'un arbre, petites pierres d'un rocher, baies d'un buisson. Autant
 * de pièces qu'en donnent les règles (`RAMASSAGE`). Tout est centré sur l'arbre, le rocher ou le buisson, au ras du sol, sans ombre
 * portée, sans texture ni calque : quelques traits, car il y en a des milliers.
 */

export interface OptionsRamassage {
  /** Part qui reste à ramasser : 1 = tout (défaut), 0 = rien. Les pièces partent une à une, les autres ne bougent pas. */
  reste?: number;
  /** Rayon de l'arbre (sa couronne), du rocher ou du buisson, en mètres. */
  rayon?: number;
}

/** Une part qui reste, en nombre de pièces : repeindre seulement quand il change. */
export const piecesQuiRestent = (ressource: keyof typeof RAMASSAGE, reste: number): number => Math.max(0, Math.ceil(RAMASSAGE[ressource] * borner(reste) - 1e-6));

const L_FEUILLE = 0.075;
const objetAuSol = (couche: ObjetScene['couche'], dessiner: (ctx: Ctx, env: Env) => void): ObjetScene[] => [{ couche, dessiner }];
/** Autour du tronc ou du bloc : quatre quartiers, dans le désordre, pour que ce qui reste ne se tasse pas d'un côté. */
const angleDe = (graine: number, i: number, nb: number): number => (hacher(graine, 71) + (((i * (nb - 1)) % nb) + 0.75 * (hacher(graine, i, 72) - 0.5)) / nb) * 6.283;

/**
 * Branches tombées d'un arbre, au bord de sa couronne (dessous, on ne les verrait pas). `essence` : le type de l'arbre (`chene`,
 * `sapin`...). Sous une neige épaisse, elles dépassent encore : on peut en ramasser tout l'hiver.
 */
export function creerBranchesAuSol(graine: number, o: OptionsRamassage & { essence?: string } = {}): ObjetScene[] {
  const nb = piecesQuiRestent('bois', o.reste ?? 1);
  if (!nb) return [];
  const type = o.essence ?? 'chene';
  const e = essenceDe(type);
  const R = o.rayon ?? 2.5;
  const aiguilles = type === 'sapin' || type === 'pin';
  const branches = Array.from({ length: nb }, (_, i) => {
    const a = angleDe(graine, i, RAMASSAGE.bois);
    const d = R * (0.98 + 0.2 * hacher(graine, i, 73));
    const t = a + 1.57 + (hacher(graine, i, 74) - 0.5) * 1.7;
    const l = 0.62 + 0.26 * hacher(graine, i, 75);
    const courbe = (hacher(graine, i, 76) - 0.5) * 0.22;
    const c = { x: Math.cos(a) * d, y: Math.sin(a) * d };
    const [u, w] = [Math.cos(t), Math.sin(t)];
    const en = (s: number, v: number): Vec => ({ x: c.x + (u * s - w * v) * l, y: c.y + (w * s + u * v) * l });
    const cote = hacher(graine, i, 77) < 0.5 ? 1 : -1;
    const axe = [en(-0.5, 0), en(-0.08, courbe), en(0.5, courbe * 0.3)];
    const rameaux = [[en(-0.12, courbe * 0.9), en(0.12, courbe + 0.17 * cote), en(0.3, courbe + 0.21 * cote)], [en(0.14, courbe * 0.8), en(0.34, courbe * 0.6 - 0.15 * cote)]];
    const bouts = [en(0.5, courbe * 0.3), en(0.3, courbe + 0.21 * cote), en(0.34, courbe * 0.6 - 0.15 * cote), en(0.2, courbe + 0.19 * cote), en(0.42, courbe * 0.42)];
    return { axe, rameaux, bouts, t, i };
  });
  return objetAuSol('sol', (ctx, env) => {
    const s = etatDe(env);
    const neige = s?.neige ?? 0;
    const L = versLumiere(ctx);
    const feuilles = teintesDuMoment(e.teintes, env, graine, e.cycle);
    // À terre depuis quelques jours : les feuilles ont commencé à passer, et l'hiver il n'en reste pas.
    const vert = melanger(feuilles.base, '#8a6d3a', aiguilles ? 0.12 : 0.3);
    const garde = aiguilles ? 1 : s ? fondre(s, [0.6, 1, 1, 0]) : 1;
    const decale = (pts: readonly Vec[], k: number): Vec[] => pts.map((p) => ({ x: p.x + L.x * k, y: p.y + L.y * k }));
    for (const b of branches) {
      const bois = melanger(varierDe(e.ecorce, hacher(graine, b.i, 78), hacher(graine, b.i, 79), 0.16), '#4a3527', type === 'bouleau' ? 0.05 : 0.12);
      const traits: [readonly Vec[], number][] = [[b.axe, 0.062], [b.rameaux[0]!, 0.036], [b.rameaux[1]!, 0.03]];
      for (const [p] of traits) filet(ctx, decale(p, -0.03), alpha(PALETTE.fondOmbre, 0.3), 0.06);
      if (garde > 0.05) {
        ctx.lineCap = 'round';
        for (const [ep, c] of [[aiguilles ? 0.034 : 0.05, assombrir(vert, 0.62)], [aiguilles ? 0.016 : 0.034, vert]] as const) {
          ctx.beginPath();
          b.bouts.forEach((q, k) => {
            for (const f of aiguilles ? [-1.1, -0.45, 0.3, 1] : [-0.7, 0.6]) {
              const a = b.t + f + (hacher(graine, b.i, k, f) - 0.5) * 0.5;
              const l = (aiguilles ? 0.085 : L_FEUILLE) * garde;
              ctx.moveTo(q.x, q.y);
              ctx.lineTo(q.x + Math.cos(a) * l, q.y + Math.sin(a) * l);
            }
          });
          ctx.strokeStyle = c;
          ctx.lineWidth = ep * (0.4 + 0.6 * garde);
          ctx.stroke();
        }
      }
      for (const [p, ep] of traits) filet(ctx, p, PALETTE.encre, ep + 0.028);
      for (const [p, ep] of traits) filet(ctx, p, bois, ep);
      filet(ctx, decale(b.axe, 0.013), alpha(eclaircir(bois, 0.45), 0.8), 0.016);
      if (type === 'bouleau') for (const k of [0.25, 0.6]) {
        const [p, q] = [b.axe[0]!, b.axe[1]!];
        const m = { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
        filet(ctx, [{ x: m.x - Math.sin(b.t) * 0.026, y: m.y + Math.cos(b.t) * 0.026 }, { x: m.x + Math.sin(b.t) * 0.01, y: m.y - Math.cos(b.t) * 0.01 }], '#4b3a36', 0.016);
      }
      // La cassure, claire : c'est elle qu'on repère de loin.
      const p = b.axe[0]!;
      filet(ctx, [p, { x: p.x + Math.cos(b.t) * 0.02, y: p.y + Math.sin(b.t) * 0.02 }], e.coeur, 0.05);
      if (neige > 0.05) {
        const c = blanc(0.8, env.nuit);
        const n = rampe(0.05, 0.9, neige);
        for (const [q, ep] of traits) filet(ctx, decale(q, 0.012), c, ep * 0.8 * n);
        // La couche recouvre un tronçon : la branche s'y enfonce.
        const [x, y] = [b.axe[1]!, b.axe[2]!];
        filet(ctx, [{ x: x.x + (y.x - x.x) * 0.15, y: x.y + (y.y - x.y) * 0.15 }, { x: x.x + (y.x - x.x) * 0.5, y: x.y + (y.y - x.y) * 0.5 }], c, 0.12 * n);
      }
    }
  });
}

/**
 * Petites pierres au pied d'un rocher. `rocher` : celui qu'on donne à `creerRocherSauvage`, pour la même teinte. La neige les couvre
 * peu à peu : en hiver, on n'en ramasse pas.
 */
export function creerPierresAuSol(graine: number, o: OptionsRamassage & { rocher?: { id: string; modele: number } } = {}): ObjetScene[] {
  const nb = piecesQuiRestent('pierre', o.reste ?? 1);
  if (!nb) return [];
  const R = o.rayon ?? 0.9;
  const teinte = o.rocher ? teinteDeRocher(o.rocher.modele, graineTexte(o.rocher.id)) : PALETTE.pierreClaire;
  const pierres = Array.from({ length: nb }, (_, i) => {
    const a = angleDe(graine, i, RAMASSAGE.pierre);
    const d = R * 1.12 + 0.2 + 0.2 * hacher(graine, i, 73);
    const r = 0.115 + 0.04 * hacher(graine, i, 75);
    const n = 7;
    const tour = hacher(graine, i, 76) * 6;
    const f = Array.from({ length: n }, (_, k) => {
      const b = tour + ((k + 0.5 * (hacher(graine, i, k, 77) - 0.5)) / n) * 6.283;
      const q = r * (0.86 + 0.22 * hacher(graine, i, k, 78));
      return { x: Math.cos(b) * q, y: Math.sin(b) * q * 0.84 };
    });
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, r, f, i };
  });
  return objetAuSol('sol', (ctx, env) => {
    const s = etatDe(env);
    const neige = s?.neige ?? 0;
    const cache = Math.max(rampe(0.3, 0.85, neige), rampe(0.6, 1, s?.h ?? 0) * 0.7);
    if (cache > 0.97) return;
    const L = versLumiere(ctx);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.globalAlpha *= 1 - cache;
    const forme = (p: (typeof pierres)[number], k: number, d: number): void => {
      ctx.beginPath();
      p.f.forEach((q, j) => (j ? ctx.lineTo(p.x + q.x * k + L.x * d, p.y + q.y * k + L.y * d) : ctx.moveTo(p.x + q.x * k + L.x * d, p.y + q.y * k + L.y * d)));
      ctx.closePath();
    };
    for (const p of pierres) {
      const c = melanger(varierDe(teinte, hacher(graine, p.i, 79), hacher(graine, p.i, 80), 0.16), blanc(0.7, env.nuit), 0.8 * neige);
      forme(p, 1.12, -0.045);
      ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.38);
      ctx.fill();
      forme(p, 1, 0);
      ctx.strokeStyle = PALETTE.encre;
      ctx.lineWidth = 0.05;
      ctx.stroke();
      ctx.fillStyle = assombrir(c, 0.22);
      ctx.fill();
      forme(p, 0.66, p.r * 0.24);
      ctx.fillStyle = eclaircir(c, 0.25);
      ctx.fill();
    }
    ctx.restore();
  });
}

/**
 * Baies sur un buisson : une grappe par poignée à cueillir. À poser PAR-DESSUS le buisson. Elles mûrissent en été, tiennent en
 * automne, et manquent le reste de l'année, comme dans les règles.
 */
export function creerBaiesDeBuisson(graine: number, o: OptionsRamassage = {}): ObjetScene[] {
  const nb = piecesQuiRestent('fruits', o.reste ?? 1);
  if (!nb) return [];
  const R = o.rayon ?? 0.75;
  // Mûres ou groseilles, selon le buisson.
  const couleur = hacher(graine, 81) < 0.5 ? '#c8283a' : '#4a2f7a';
  const grappes = Array.from({ length: nb }, (_, i) => {
    const a = angleDe(graine, i, RAMASSAGE.fruits);
    const d = R * (0.24 + 0.34 * hacher(graine, i, 73));
    return Array.from({ length: 6 }, (_, k) => {
      const b = k * 2.4 + hacher(graine, i, 82) * 6;
      const q = 0.034 * Math.sqrt(k * 2.4);
      return { x: Math.cos(a) * d + Math.cos(b) * q * 1.25, y: Math.sin(a) * d + Math.sin(b) * q * 1.25, r: 0.036 + 0.01 * hacher(graine, i, k, 83) };
    });
  });
  return objetAuSol('exterieurBas', (ctx, env) => {
    const s = etatDe(env);
    const mur = s ? rampe(0.25, 0.75, s.e + s.a) : 1;
    if (mur < 0.05) return;
    const L = versLumiere(ctx);
    const ronds = (k: number, d: number, c: string): void => {
      ctx.beginPath();
      for (const g of grappes) for (const p of g) {
        const [x, y, r] = [p.x + L.x * p.r * d, p.y + L.y * p.r * d, p.r * k * mur];
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, 6.2832);
      }
      ctx.fillStyle = c;
      ctx.fill();
    };
    ronds(1.5, 0, PALETTE.encre);
    ronds(1, 0, couleur);
    ronds(0.34, 0.4, alpha(eclaircir(couleur, 0.75), 0.9));
  });
}
