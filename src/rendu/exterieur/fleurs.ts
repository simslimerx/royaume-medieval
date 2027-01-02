import { hacher } from '../alea';
import { TRAIT } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { versLumiere } from '../volume';

type Ctx = CanvasRenderingContext2D;

export type EspeceFleur = 'rose' | 'marguerite' | 'lavande' | 'souci' | 'pavot';

/** Fleur vue du dessus, de rayon `r` (m). */
export function peindreFleur(ctx: Ctx, espece: EspeceFleur, x: number, y: number, r: number, couleur: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = ctx.lineCap = 'round';
  DESSINS[espece](ctx, r, couleur, graine);
  ctx.restore();
}

/** Couronne de pétales : tous cernés d'un coup, puis remplis un par un du sombre au clair. */
function petales(ctx: Ctx, n: number, dist: number, long: number, large: number, couleur: string, tour: number): void {
  const L = versLumiere(ctx);
  const forme = (i: number): void => {
    const a = tour + (i / n) * 6.283;
    ctx.ellipse(Math.cos(a) * dist, Math.sin(a) * dist, long, large, a, 0, 6.2832);
  };
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = tour + (i / n) * 6.283;
    ctx.moveTo(Math.cos(a) * (dist + long), Math.sin(a) * (dist + long));
    forme(i);
  }
  ctx.strokeStyle = assombrir(couleur, 0.74);
  ctx.lineWidth = TRAIT.fin * 1.5;
  ctx.stroke();
  for (let i = 0; i < n; i++) {
    const a = tour + (i / n) * 6.283;
    const face = Math.cos(a) * L.x + Math.sin(a) * L.y;
    ctx.beginPath();
    forme(i);
    ctx.fillStyle = face > 0 ? eclaircir(couleur, face * 0.35) : assombrir(couleur, -face * 0.24);
    ctx.fill();
    ctx.strokeStyle = alpha(assombrir(couleur, 0.6), 0.45);
    ctx.lineWidth = TRAIT.detail * 0.7;
    ctx.stroke();
  }
}

function coeur(ctx: Ctx, r: number, couleur: string): void {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 7);
  ctx.fillStyle = couleur;
  ctx.fill();
  ctx.strokeStyle = assombrir(couleur, 0.6);
  ctx.lineWidth = TRAIT.detail;
  ctx.stroke();
}

const DESSINS: Record<EspeceFleur, (ctx: Ctx, r: number, couleur: string, graine: number) => void> = {
  marguerite(ctx, r, couleur, graine) {
    petales(ctx, 9, r * 0.6, r * 0.42, r * 0.2, couleur, graine);
    coeur(ctx, r * 0.3, PALETTE.or);
  },
  souci(ctx, r, couleur, graine) {
    petales(ctx, 8, r * 0.58, r * 0.42, r * 0.3, couleur, graine);
    petales(ctx, 6, r * 0.28, r * 0.28, r * 0.22, eclaircir(couleur, 0.22), graine + 0.4);
    coeur(ctx, r * 0.2, assombrir(couleur, 0.4));
  },
  rose(ctx, r, couleur, graine) {
    petales(ctx, 5, r * 0.5, r * 0.5, r * 0.48, couleur, graine);
    petales(ctx, 4, r * 0.24, r * 0.3, r * 0.3, melanger(couleur, assombrir(couleur, 0.3), 0.4), graine + 0.7);
    // Spirale du cœur.
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = graine + i * 0.72;
      const d = r * 0.03 * i * 0.9;
      if (i) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      else ctx.moveTo(0, 0);
    }
    ctx.strokeStyle = alpha(assombrir(couleur, 0.62), 0.8);
    ctx.lineWidth = TRAIT.detail;
    ctx.stroke();
  },
  pavot(ctx, r, couleur, graine) {
    petales(ctx, 4, r * 0.46, r * 0.54, r * 0.56, couleur, graine);
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = graine + (i / 12) * 6.283;
      ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
      ctx.lineTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
    }
    ctx.strokeStyle = PALETTE.encre;
    ctx.lineWidth = TRAIT.detail;
    ctx.stroke();
    coeur(ctx, r * 0.2, '#6f7f3a');
  },
  lavande(ctx, r, couleur, graine) {
    // Épis en gerbe, vus d'en haut : de petits grains le long de tiges qui s'écartent.
    const epis = 9;
    for (const passe of [0, 1]) {
      for (let i = 0; i < epis; i++) {
        const a = graine + (i / epis) * 6.283 + hacher(i, graine) * 0.6;
        const l = r * (0.75 + 0.4 * hacher(i, graine, 1));
        for (let k = 0; k < 4; k++) {
          const d = l * (0.25 + k * 0.22);
          const g = r * (0.16 - k * 0.02);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * d, Math.sin(a) * d, passe ? g : g + TRAIT.detail, 0, 7);
          ctx.fillStyle = passe ? k % 2 ? melanger(couleur, '#e3d8fa', 0.25 + 0.4 * hacher(i, k, graine)) : assombrir(couleur, 0.22 * hacher(i, graine, 5)) : assombrir(couleur, 0.72);
          ctx.fill();
        }
      }
    }
  },
};
