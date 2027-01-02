import { FINITIONS, type Finition } from '../../donnees/finitions';
import type { Env, Vec } from '../contrat';
import { remplir } from '../encre';
import { decaler } from '../formes';
import { eclatMetal } from '../metaux';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { baguette, dorure, gemme, perles, rinceau } from './ornements';
import { type Ctx, type Plan, type PlanFiche, filet, fleuron, leLong } from './outils';

/**
 * Règle : améliorer un meuble l'embellit, il reste le même. Tout ce fichier lit `p.bati`, la finition offerte, et ne sert
 * qu'au bâti ; les tissus et les objets posés prennent le métal de `metalDe`, qui vient de la fiche.
 */

/** Appliquer une finition : couleurs du bois, métal, et bordure d'un plateau, du bois brut aux pierres serties. */

export interface Matieres {
  bois: string;
  moulure: string;
  /** Couleur des filets et des pochoirs. */
  filet: string;
}

/** Bois de la finition, ou sa peinture : la couleur suit le modèle, puis la graine pour un meuble sans variante. */
export function matieres(p: Plan): Matieres {
  const f = p.bati;
  if (f.teintes) {
    const teinture = p.nuance(f.teintes[p.tirage(41) < 0.5 ? 0 : 1], 1, 0.06);
    return { bois: teinture, moulure: eclaircir(teinture, 0.13), filet: f.filet ?? PALETTE.encre };
  }
  if (!f.peinture) return { bois: p.nuance(f.bois, 1, 0.07), moulure: p.nuance(f.moulure, 1, 0.06), filet: eclaircir(f.moulure, 0.4) };
  const peinture = p.nuance(f.peinture[p.modele % 3]!, 1, 0.08);
  return { bois: peinture, moulure: assombrir(peinture, 0.22), filet: '#ecdcae' };
}

const poli = (p: PlanFiche, f: Finition, env: Env, k: number): string => p.nuance(f.niveau >= 5 ? eclatMetal(f.metal, env, 0.6) : f.metal, k, 0.05);

/** Métal d'origine du meuble : passementerie, broderies, vaisselle, objets. La nuit, l'or et le laiton gardent un léger éclat ; le fer reste terne. */
export const metalDe = (p: PlanFiche, env: Env, k: number): string => poli(p, p.finition, env, k);

/** Métal de la finition offerte : ferrures, filets et dorures du bâti. */
export const metalBati = (p: Plan, env: Env, k: number): string => poli(p, p.bati, env, k);

/** Bois du bâti. `k` et `force` : tirages de nuance propres à chaque famille. */
export function boiseries(p: Plan, k: readonly [number, number], force: readonly [number, number]): { bois: string; moulure: string } {
  const f = p.bati;
  if (f.peinture || f.teintes) return matieres(p);
  return { bois: p.nuance(f.bois, k[0], force[0]), moulure: p.nuance(f.moulure, k[1], force[1]) };
}

/** Bois incrustés du bâti ; une finition sans marqueterie garde les essences d'origine. */
export const essences = (p: Plan): readonly [clair: string, sombre: string, accent: string] => p.bati.marqueterie ?? p.finition.marqueterie ?? FINITIONS.marquete.marqueterie;

/** Pierres serties à intervalles réguliers le long d'un contour, quand la finition offerte en apporte. */
export function sertir(ctx: Ctx, p: Plan, poly: readonly Vec[], pas: number, r: number, metal: string): void {
  if (p.bati === p.finition || !p.bati.pierres) return;
  leLong(poly, pas, (x, y, _a, i) => gemme(ctx, x, y, r, p.bati.pierres![i % 3]!, metal));
}

/** Traverse droite du bâti, couchée selon x et déjà peinte en bois : rien, filet, rinceaux, losanges, baguette d'or, pierres. */
export function decorTraverse(ctx: Ctx, p: Plan, x: number, y: number, L: number, W: number, metal: string, angle = 0): void {
  const f = p.bati;
  const m = matieres(p);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (f.ornement >= 4) baguette(ctx, 0, 0, L, W, metal, p.graine, { motif: 'feuilles' });
  else if (f.peinture) for (let i = 0; i <= Math.round(L / 0.12); i++) fleuron(ctx, (i / Math.round(L / 0.12) - 0.5) * (L - 0.08), 0, W * 0.3, 6, m.filet, '#d9a441');
  else if (f.ornement === 3) {
    const [clair, , accent] = essences(p);
    const n = Math.max(2, Math.round(L / 0.08));
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n - 0.5) * (L - 0.03);
      remplir(ctx, [{ x: u - 0.034, y: 0 }, { x: u, y: -W * 0.33 }, { x: u + 0.034, y: 0 }, { x: u, y: W * 0.33 }], i & 1 ? accent : clair);
    }
  } else if (f.ornement === 2) rinceau(ctx, -L / 2 + 0.03, 0, L / 2 - 0.03, 0, W * 0.32, Math.max(3, Math.round(L / 0.1)), eclaircir(m.moulure, 0.42), eclaircir(m.moulure, 0.6));
  else if (f.ornement === 1) for (const s of [-1, 1]) filet(ctx, [{ x: -L / 2, y: s * W * 0.24 }, { x: L / 2, y: s * W * 0.24 }], f.filet ?? metal, 0.01);
  if (f.pierres) for (const u of [-0.36, 0, 0.36]) gemme(ctx, u * L, 0, W * 0.32, f.pierres[u === 0 ? 0 : 1], metal);
  ctx.restore();
}

/** Ceinture d'un meuble rond ou ovale : décor le long de la ligne `cercle`, sur une bande de largeur `w`. */
export function couronneFinie(ctx: Ctx, p: Plan, cercle: readonly Vec[], w: number, metal: string): void {
  const f = p.bati;
  const m = matieres(p);
  if (f.peinture) leLong(cercle, 0.15, (x, y, _a, i) => fleuron(ctx, x, y, i & 1 ? 0.02 : 0.04, 6, m.filet, '#d9a441'));
  else if (f.ornement === 2) {
    const c = eclaircir(m.moulure, 0.45);
    leLong(cercle, 0.24, (x, y, a) => rinceau(ctx, x - Math.cos(a) * 0.11, y - Math.sin(a) * 0.11, x + Math.cos(a) * 0.11, y + Math.sin(a) * 0.11, w * 0.33, 3, c, eclaircir(c, 0.3)));
  } else if (f.ornement === 3) {
    const [clair, , accent] = essences(p);
    leLong(cercle, 0.09, (x, y, a, i) => {
      const [c, s, L, H] = [Math.cos(a), Math.sin(a), 0.041, w * 0.36];
      remplir(ctx, [{ x: x + c * L, y: y + s * L }, { x: x - s * H, y: y + c * H }, { x: x - c * L, y: y - s * L }, { x: x + s * H, y: y - c * H }], i % 2 ? accent : clair);
    });
  } else if (f.ornement >= 4) {
    dorure(ctx, cercle, metal, w * 0.8, true);
    perles(ctx, cercle, 0.06, w * 0.14, eclaircir(metal, 0.25));
    if (f.pierres) leLong(cercle, 0.3, (x, y, _a, i) => gemme(ctx, x, y, w * 0.33, f.pierres![i % 3]!, metal));
  }
}

/** Décor du bord d'un plateau, sur une bande de largeur `w` : rien, pochoirs, filet sombre, rinceaux, losanges, or, pierres. */
export function borderFini(ctx: Ctx, p: Plan, forme: readonly Vec[], w: number, metal: string): void {
  const f = p.bati;
  const m = matieres(p);
  const dedans = decaler(forme, -w);
  const milieu = decaler(forme, -w / 2);
  if (f.ornement === 0) {
    filet(ctx, dedans, alpha(PALETTE.encre, f.id === 'brut' ? 0.55 : 0.85), 0.012, true);
    return;
  }
  if (f.peinture) {
    filet(ctx, dedans, m.filet, 0.016, true);
    leLong(milieu, 0.13, (x, y, _a, i) => fleuron(ctx, x, y, i % 2 ? 0.016 : 0.03, i % 2 ? 4 : 6, m.filet, '#d9a441'));
    return;
  }
  if (f.filet) {
    // Chants soulignés : un filet large et un fin, teintés dans le bois, avec un reflet de vernis entre les deux.
    filet(ctx, dedans, f.filet, 0.02, true);
    filet(ctx, decaler(forme, -w * 0.62), alpha(PALETTE.jour, 0.4), 0.01, true);
    filet(ctx, decaler(forme, -w - 0.028), alpha(f.filet, 0.8), 0.009, true);
    return;
  }
  if (f.ornement === 2) {
    const c = eclaircir(m.moulure, 0.4);
    milieu.forEach((a, i) => {
      const b = milieu[(i + 1) % milieu.length]!;
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L < 0.25) return;
      const [ux, uy] = [((b.x - a.x) / L) * 0.05, ((b.y - a.y) / L) * 0.05];
      rinceau(ctx, a.x + ux, a.y + uy, b.x - ux, b.y - uy, w * 0.33, Math.round(L / 0.09), c, eclaircir(c, 0.25));
    });
  } else if (f.ornement === 3) {
    const [clair, , accent] = f.marqueterie!;
    leLong(milieu, 0.075, (x, y, a, i) => {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [L, H] = [0.034, w * 0.34];
      remplir(ctx, [{ x: x + c * L, y: y + s * L }, { x: x - s * H, y: y + c * H }, { x: x - c * L, y: y - s * L }, { x: x + s * H, y: y - c * H }], i % 2 ? accent : clair);
    });
  } else if (f.ornement >= 4) {
    dorure(ctx, milieu, metal, w * 0.72, true);
    perles(ctx, milieu, 0.055, w * 0.15, eclaircir(metal, 0.25));
  }
  dorure(ctx, dedans, metal, 0.012, true);
  if (f.pierres) leLong(milieu, 0.27, (x, y, _a, i) => gemme(ctx, x, y, w * 0.36, f.pierres![i % 3]!, metal));
}
