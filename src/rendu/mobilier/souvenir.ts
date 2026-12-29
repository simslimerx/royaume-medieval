import { contourEncre } from '../encre';
import { ovale } from '../formes';
import { filet, moellon, onduler } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, ombreContact, ombreVolume } from '../volume';
import { herbes, objet } from './outils';
import type { DessinPose } from './registre';

/** La pierre du souvenir : une pierre couchée dans l'herbe, quelques lignes gravées, et des fleurs autour. Rien de plus. */
export const pierreSouvenir: DessinPose = (d) => {
  const { graine, modele, fiche } = d;
  const { l, h, hauteur } = fiche;
  const gris = d.nuance(d.teinte ?? PALETTE.pierre, 1, 0.08);
  const forme = onduler(ovale(0, -0.04, l * 0.4, h * 0.36, graine, 0.06, 0, 30), 0.012, graine);
  const fleurs = Array.from({ length: modele === 1 ? 13 : 9 }, (_, i) => { const a = Math.PI * (0.02 + (i / (modele === 1 ? 12 : 8)) * 0.96); return { x: Math.cos(a) * l * 0.44, y: 0.03 + Math.sin(a) * h * 0.4, r: 0.034 + 0.012 * d.tirage(20 + i) }; });
  const teintes = modele === 1 ? ['#efe6d0', '#f6efe2', '#dfae3e'] : ['#d9626e', '#f6efe2', '#8a6fb0'];
  return [objet('exterieurBas', [forme], (ctx) => {
    herbes(ctx, ovale(0, 0.02, l * 0.46, h * 0.43), graine, 0.55);
    ombreContact(ctx, forme, 0.07, 0.6);
    moellon(ctx, forme, gris, graine);
    biseau(ctx, forme, 0.06, 0.9);
    // Trois lignes gravées, et un petit rameau : on les devine sans pouvoir les lire.
    for (const [y, w] of [[-0.13, 0.2], [-0.05, 0.26], [0.03, 0.17]] as const) {
      filet(ctx, [{ x: -w, y }, { x: -w * 0.3, y: y + 0.004 }, { x: w * 0.2, y: y - 0.004 }, { x: w, y }], alpha(assombrir(gris, 0.6), 0.85), 0.02);
      filet(ctx, [{ x: -w, y: y + 0.014 }, { x: w, y: y + 0.012 }], alpha(eclaircir(gris, 0.5), 0.6), 0.008);
    }
    filet(ctx, [{ x: -0.05, y: -0.2 }, { x: 0.05, y: -0.22 }], alpha(assombrir(gris, 0.6), 0.7), 0.014);
    contourEncre(ctx, forme, { ep: 0.03, graine });
    fleurs.forEach((f, i) => {
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(f.x + Math.cos(k * 1.257) * f.r * 0.62, f.y + Math.sin(k * 1.257) * f.r * 0.62, f.r * 0.56, 0, 7); ctx.fillStyle = teintes[i % 3]!; ctx.fill(); ctx.lineWidth = 0.007; ctx.strokeStyle = alpha(PALETTE.encre, 0.7); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.36, 0, 7); ctx.fillStyle = '#e2b03c'; ctx.fill();
    });
  }, (ctx, env) => ombreVolume(ctx, forme, hauteur, env))];
};
