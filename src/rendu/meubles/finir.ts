import type { Env, Vec } from '../contrat';
import { remplir } from '../encre';
import { decaler } from '../formes';
import { eclatMetal } from '../metaux';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { dorure, gemme, perles, rinceau } from './ornements';
import { type Ctx, type Plan, filet, fleuron, leLong } from './outils';

/** Appliquer une finition : couleurs du bois, métal, et bordure d'un plateau, du bois brut aux pierres serties. */

export interface Matieres {
  bois: string;
  moulure: string;
  /** Couleur des filets et des pochoirs. */
  filet: string;
}

/** Bois de la finition, ou sa peinture : la couleur suit le modèle, puis la graine pour un meuble sans variante. */
export function matieres(p: Plan): Matieres {
  const f = p.finition;
  if (f.teintes) {
    const teinture = p.nuance(f.teintes[p.tirage(41) < 0.5 ? 0 : 1], 1, 0.06);
    return { bois: teinture, moulure: eclaircir(teinture, 0.13), filet: f.filet ?? PALETTE.encre };
  }
  if (!f.peinture) return { bois: p.nuance(f.bois, 1, 0.07), moulure: p.nuance(f.moulure, 1, 0.06), filet: eclaircir(f.moulure, 0.4) };
  const peinture = p.nuance(f.peinture[p.modele % 3]!, 1, 0.08);
  return { bois: peinture, moulure: assombrir(peinture, 0.22), filet: '#ecdcae' };
}

/** Métal de la finition. La nuit, l'or et le laiton gardent un léger éclat ; le fer reste terne. */
export function metalDe(p: Plan, env: Env, k: number): string {
  const f = p.finition;
  return p.nuance(f.niveau >= 5 ? eclatMetal(f.metal, env, 0.6) : f.metal, k, 0.05);
}

/** Décor du bord d'un plateau, sur une bande de largeur `w` : rien, pochoirs, filet sombre, rinceaux, losanges, or, pierres. */
export function borderFini(ctx: Ctx, p: Plan, forme: readonly Vec[], w: number, metal: string): void {
  const f = p.finition;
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
