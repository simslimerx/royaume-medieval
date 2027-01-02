import { creerAlea, hacher } from '../alea';
import type { ObjetScene } from '../contrat';
import { TRAIT } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir, varier } from '../palette';
import { versLumiere } from '../volume';
import { PERSISTANT, type TeintesFeuillage, type Touffe, ombreFeuillage, peindreFeuillage, teintesDepuis, ton, varierTeintes } from './feuillage';
import { blanc } from './neige';
import { type Lame, PROFIL_TIGE, axeCourbe, cernerLames, coeurSombre, feuillageAjoure, grappe, lame, peindreLame, teintesDuMoment, tronc } from './pinceaux';
import type { DessinPose } from './registre';
import { etatDe, etatPropre } from './saisons';

/** Pin : des plateaux d'aiguilles inégaux au bout de bras roux, le tronc visible entre eux. Le sapin, lui, est une étoile pleine. */

const PINS: readonly TeintesFeuillage[] = [
  { creux: '#173a34', base: '#3f7350', clair: '#9dbd76' },
  { creux: '#1b3f2a', base: '#4b8040', clair: '#b4cc68' },
  { creux: '#1f3b36', base: '#4a6f58', clair: '#a5b98a' },
];
/** Plateaux : position et rayon, en fraction de la couronne. */
const PLATEAUX: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0.56, -0.3, 0.38], [-0.1, -0.66, 0.31], [-0.6, -0.12, 0.36], [-0.3, 0.56, 0.38], [0.44, 0.52, 0.32], [0.08, 0.06, 0.2]],
  [[0.5, 0.06, 0.42], [0.14, -0.52, 0.4], [-0.46, -0.32, 0.4], [-0.42, 0.34, 0.4], [0.14, 0.56, 0.38], [0.02, 0.02, 0.3]],
  [[0.66, 0.1, 0.33], [0.3, 0.52, 0.36], [0.34, -0.42, 0.34], [-0.42, 0.4, 0.29], [-0.66, -0.22, 0.27]],
];

export const pin: DessinPose = ({ fiche, graine, modele, teinte }): ObjetScene[] => {
  const alea = creerAlea(graine + modele * 57);
  const R = fiche.rayon * alea.entre(0.94, 1.05);
  const pied = fiche.rayonPied ?? R * 0.14;
  const tour = alea.entre(0, 6.283);
  const dent = R * 0.05;
  const teintes = varierTeintes(teinte ? teintesDepuis(teinte) : PINS[modele]!, graine, 0.07);
  const ecorce = varier('#a8633c', alea, 0.08);
  const bras: Lame[] = [];
  const touffes: Touffe[] = PLATEAUX[modele]!.flatMap(([u, v, r], i) => {
    const a = Math.atan2(v, u) + tour + alea.entre(-0.14, 0.14);
    const d = Math.hypot(u, v) * R * alea.entre(0.9, 1.05);
    const [x, y] = [Math.cos(a) * d, Math.sin(a) * d];
    const s = alea.chance(0.5) ? 1 : -1;
    if (d > R * 0.3) bras.push(lame(axeCourbe(0, 0, a - s * 0.3, d * 1.06, s * 0.6, 9), pied * alea.entre(0.8, 1.1), (t) => PROFIL_TIGE(t) * (1 + 0.12 * Math.sin(t * 19 + i))));
    return grappe(alea, x, y, r * R * alea.entre(0.88, 1.05), { nb: 9, taille: R * 0.155, dent, h: i * 0.06 + (modele === 1 && i === 5 ? 0.5 : 0), rayonArbre: R, ecart: 1.02 });
  });
  const f = feuillageAjoure([...coeurSombre(graine + modele, R, dent).slice(0, modele === 2 ? 4 : 7), ...touffes], alea, graine, R, dent, { cycle: PERSISTANT });
  // Aiguilles en bouquets rayonnants, qui hérissent chaque touffe et dépassent un peu de son bord.
  const aiguilles = touffes.flatMap((t, k) => Array.from({ length: 13 }, (_, i) => {
    const a = (i / 13) * 6.283 + t.v * 9;
    const l = t.r * (0.82 + 0.34 * hacher(k, i, graine));
    return { x: t.x + Math.cos(a) * t.r * 0.22, y: t.y + Math.sin(a) * t.r * 0.22, dx: Math.cos(a) * l, dy: Math.sin(a) * l, a };
  }));
  return [
    tronc(pied, graine, fiche.hauteur * 0.6, ecorce),
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const t = teintesDuMoment(teintes, env, graine, PERSISTANT);
        const etat = etatDe(env);
        const neige = etat ? etatPropre(etat, graine).neige : 0;
        const peigner = (couleur: string, ep: number, garder: (lum: number) => boolean): void => {
          ctx.beginPath();
          for (const q of aiguilles) {
            if (!garder(Math.cos(q.a) * L.x + Math.sin(q.a) * L.y)) continue;
            ctx.moveTo(q.x, q.y);
            ctx.lineTo(q.x + q.dx, q.y + q.dy);
          }
          ctx.strokeStyle = couleur;
          ctx.lineWidth = ep;
          ctx.stroke();
        };
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        cernerLames(ctx, bras, PALETTE.encre, TRAIT.moyen * 0.8);
        for (const b of bras) peindreLame(ctx, b, assombrir(ecorce, 0.12), assombrir(ecorce, 0.42), '', 0, L);
        // La tête du tronc, rousse, au milieu.
        ctx.beginPath();
        ctx.arc(0, 0, pied * 0.62, 0, 7);
        ctx.fillStyle = assombrir(ecorce, 0.15);
        ctx.fill();
        if (neige > 0.002) {
          ctx.save();
          ctx.globalAlpha *= neige * 0.9;
          for (const b of bras) {
            ctx.beginPath();
            b.axe.forEach((p, i) => (i ? ctx.lineTo(p.x + L.x * pied * 0.12, p.y + L.y * pied * 0.12) : ctx.moveTo(p.x, p.y)));
            ctx.strokeStyle = blanc(0.75, env.nuit);
            ctx.lineWidth = pied * 0.42 * neige;
            ctx.stroke();
          }
          ctx.restore();
        }
        if (env.pxParM > 25) peigner(assombrir(t.creux, 0.35), TRAIT.fin * 1.7, () => true);
        peindreFeuillage(ctx, env, f, teintes, { ep: TRAIT.fort * 0.7 });
        if (env.pxParM > 25) {
          // Sous la neige, seules les pointes à l'ombre restent vertes.
          peigner(alpha(ton(t, 0.12), 0.55 * (1 - 0.4 * neige)), TRAIT.fin * 0.9, (k) => k < -0.1);
          if (neige < 1) peigner(alpha(ton(t, 0.92), 0.7 * (1 - neige)), TRAIT.fin * 0.8, (k) => k > 0);
        }
        ctx.restore();
      },
      dessinerOmbre: (ctx, env) => ombreFeuillage(ctx, f, fiche.hauteur * 0.45, fiche.hauteur * 0.72, env, 0.2),
    },
  ];
};
