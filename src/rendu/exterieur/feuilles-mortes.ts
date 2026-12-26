import { creerAlea } from '../alea';
import type { Env } from '../contrat';
import { TRAIT } from '../encre';
import { alpha, assombrir, melanger } from '../palette';
import { type Cycle, type TeintesFeuillage, teintesDeSaison } from './feuillage';
import { etatDe, etatPropre, fondre, pousse } from './saisons';

/**
 * Feuilles tombées sous un arbre caduc : elles s'amassent une à une en automne, brunissent, puis la neige les
 * recouvre et le printemps les efface. Renvoie le dessin, à appeler sous le tronc ; l'été, il ne fait rien.
 */
export function feuillesMortes(rayon: number, graine: number, cycle: Cycle, teintes: TeintesFeuillage): (ctx: CanvasRenderingContext2D, env: Env) => void {
  let semis: { x: number; y: number; a: number; r: number; u: number; k: number }[] | null = null;
  return (ctx, env) => {
    const general = etatDe(env);
    if (!general) return;
    const t = etatPropre(general, graine);
    const part = fondre(t, [0, 0, 0.85, 0.62]) * (1 - t.neige) ** 1.5;
    if (part <= 0.004) return;
    if (!semis) {
      const alea = creerAlea(graine + 823);
      semis = Array.from({ length: Math.round(Math.min(190, 40 + rayon * rayon * 26)) }, () => {
        const a = alea.entre(0, 6.283);
        // Serrées sous la couronne, éparses au-delà.
        const d = rayon * 1.32 * alea.suivant() ** 0.62;
        return { x: Math.cos(a) * d, y: Math.sin(a) * d, a: alea.entre(0, 6.283), r: alea.entre(0.045, 0.08), u: alea.suivant(), k: alea.suivant() };
      });
    }
    const roux = teintesDeSaison(teintes, { ...t, p: 0, e: 0, a: 1, h: 0 }, cycle, graine);
    const vieux = 0.55 * t.h;
    const tons = [roux.base, roux.clair, melanger(roux.base, roux.creux, 0.4)].map((c) => melanger(c, '#7a5a3a', vieux));
    ctx.save();
    ctx.lineWidth = TRAIT.detail * 1.3;
    tons.forEach((c, i) => {
      ctx.beginPath();
      for (const f of semis!) {
        if (Math.floor(f.k * 3) !== i) continue;
        const r = f.r * pousse(part, f.u);
        if (r < 0.006) continue;
        // Feuille pointue des deux bouts.
        const [ux, uy] = [Math.cos(f.a) * r, Math.sin(f.a) * r];
        ctx.moveTo(f.x - ux, f.y - uy);
        ctx.quadraticCurveTo(f.x - uy * 0.95, f.y + ux * 0.95, f.x + ux, f.y + uy);
        ctx.quadraticCurveTo(f.x + uy * 0.95, f.y - ux * 0.95, f.x - ux, f.y - uy);
      }
      ctx.strokeStyle = alpha(assombrir(c, 0.6), 0.75);
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.fill();
    });
    ctx.restore();
  };
}
