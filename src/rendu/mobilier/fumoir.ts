import { hacher } from '../alea';
import { contourEncre, remplir } from '../encre';
import { enneiger } from '../exterieur/neige';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { dessinerFumee } from '../maison/toit';
import { type Pendu, pendre } from '../meubles/conserves';
import { braises, cendres } from '../meubles/feux';
import { ferrure, filet, latte, moellon, onduler, plateau, rivet, rondin } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { bardeaux } from '../textures';
import { eclairerPan, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { dans, herbes, objet } from './outils';
import type { DessinPose } from './registre';

const PIECES = 8;
const PENDUS: readonly Pendu[] = ['poisson', 'jambon', 'poisson', 'saucisses', 'jambon', 'poisson', 'lard', 'poisson'];

/**
 * Fumoir : un caisson de planches au toit entrouvert, son foyer bas devant. `plein` : ce qui y pend, une pièce par huitième.
 * `fume` : braises et fumée ; sinon le foyer est froid. La fumée suit `env.temps`, comme celle des cheminées.
 */
export const fumoir: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;
  const bois = d.nuance(d.teinte ?? (modele ? '#7d5a40' : '#96683f'), 1, 0.1);
  const n = Math.round((d.plein ?? 1) * PIECES);
  // Le caisson à l'arrière, le foyer de pierre à l'avant.
  const F = 0.34;
  const [L, P] = [l - 0.06, h - F];
  const cy = -h / 2 + P / 2;
  const caisson = rectangle(0, cy, L, P);
  const e = 0.075;
  const toitP = P * 0.36;
  const yo = cy - P / 2 + toitP;
  const jour = rectangle(0, (yo + cy + P / 2 - e) / 2, L - 2 * e, cy + P / 2 - e - yo);
  const foyer = rectangleArrondi(0, h / 2 - F / 2 - 0.02, 0.62, F, 0.05);
  const nu = objet('exterieurBas', [caisson, foyer], (ctx, env) => {
    herbes(ctx, caisson, graine, 0.4);
    // Foyer : trois côtés de pierre, la gueule vers le devant.
    const fy = h / 2 - F / 2 - 0.02;
    remplir(ctx, foyer, '#3a2c2c');
    const lit = rectangle(0, fy + 0.03, 0.36, F - 0.1);
    if (d.fume) braises(ctx, lit, 0, fy + 0.03, 0.17, 0.11, graine, 34);
    else cendres(ctx, lit, 0, fy + 0.03, 0.17, 0.11, graine, 22);
    if (d.fume) for (const s of [-1, 1]) rondin(ctx, s * 0.05, fy + 0.05, 0.2, 0.05, '#5a3a2a', { angle: 1.2 * s, graine: graine + s, brule: true });
    ombreInterne(ctx, lit, 0.06, d.fume ? 0.25 : 0.5);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) moellon(ctx, onduler(rectangleArrondi(s * 0.245, fy + (i - 0.5) * F * 0.48, 0.14, F * 0.46, 0.03), 0.008, graine + i + s), PALETTE.pierre, graine + i * 3 + s, { ep: 0.026, suie: 0.5 });
    // Le caisson, et ce qui y pend.
    ombreContact(ctx, caisson, 0.08, 0.5);
    remplir(ctx, caisson, assombrir(bois, 0.4));
    plateau(ctx, 0, cy, L, P, 6, assombrir(bois, 0.62), { graine: graine + 2, usure: 0.2 });
    ombreInterne(ctx, jour, 0.12, 0.7);
    const rangs = [jour[0]!.y + 0.035, jour[0]!.y + (jour[2]!.y - jour[0]!.y) * 0.46];
    const T = (jour[2]!.y - jour[0]!.y) * 0.5;
    rangs.forEach((y, r) => {
      rondin(ctx, 0, y, L - 2 * e, 0.034, '#6b4a33', { graine: graine + 20 + r });
      for (let i = r * 4; i < Math.min(n, r * 4 + 4); i++) pendre(ctx, ((i % 4) - 1.5) * (L - 2 * e) * 0.235 + (r ? 0.035 : -0.035), y + 0.01, T, PENDUS[(i + graine) % PIECES]!, graine + i * 3, (hacher(graine, i, 41) - 0.5) * 0.14);
    });
    // Suie et ombre du fond, puis les parois.
    remplir(ctx, jour, alpha('#2b1d1f', n ? 0.1 : 0.22));
    for (const s of [-1, 1]) latte(ctx, s * (L / 2 - e / 2), cy, P, e, bois, { angle: Math.PI / 2, graine: graine + 5 + s, usure, ep: 0.026 });
    latte(ctx, 0, cy + P / 2 - e / 2, L, e, eclaircir(bois, 0.1), { graine: graine + 8, usure, ep: 0.028 });
    ferrure(ctx, 0, cy + P / 2 - e / 2, 0.2, 0.035, { graine });
    // Toit : un pan fermé au fond, l'autre rabattu dessus.
    const pan = rectangle(0, cy - P / 2 + toitP / 2 - 0.02, L + 0.1, toitP + 0.04);
    ombreContact(ctx, pan, 0.1, 0.55);
    if (modele) {
      bardeaux(ctx, pan, { angle: Math.PI / 2, teinte: d.nuance(PALETTE.toitBardeau, 5, 0.12), graine, rang: 0.13, largeur: 0.12, usure });
      eclairerPan(ctx, pan, Math.PI / 2, 0.2);
      contourEncre(ctx, pan, { ep: 0.034, graine });
    } else dans(ctx, 0, cy - P / 2 + toitP / 2 - 0.02, 0, () => plateau(ctx, 0, 0, L + 0.1, toitP + 0.04, 3, d.nuance('#b08656', 5, 0.1), { graine: graine + 9, usure: 0.8, ep: 0.024 }));
    latte(ctx, 0, yo + 0.005, L + 0.08, 0.07, eclaircir(bois, 0.3), { graine: graine + 10, usure, ep: 0.028, relief: 1 });
    for (const s of [-1, 1]) {
      ferrure(ctx, s * L * 0.3, yo - 0.05, 0.16, 0.035, { angle: Math.PI / 2, graine: graine + s });
      rivet(ctx, s * L * 0.3, yo + 0.005, 0.012);
    }
    contourEncre(ctx, caisson, { ep: 0.03, graine });
    // Lueur du foyer sur le seuil.
    if (d.fume) remplir(ctx, ovale(0, fy + 0.06, 0.24, 0.17, graine, 0.06), alpha('#ff9a48', 0.12 + 0.16 * env.nuit));
    // Bois vert en réserve, contre le flanc.
    for (let i = 0; i < 3; i++) rondin(ctx, L * 0.42 - i * 0.015, h / 2 - 0.07 - i * 0.055, 0.22, 0.055, '#8a6a42', { graine: graine + 30 + i, angle: 0.08 * (i - 1) });
    filet(ctx, [{ x: L * 0.4, y: h / 2 - 0.23 }, { x: L * 0.4, y: h / 2 - 0.04 }], '#cbb07a', 0.016);
  }, (ctx, env) => {
    ombreVolume(ctx, caisson, H * 0.75, env);
    ombreVolume(ctx, foyer, 0.3, env);
  });
  // La neige tient sur le toit et les bords ; peu sur ce qui pend à l'abri du pan, jamais sur un foyer allumé.
  const r = Math.hypot(l, h) / 2 + 0.4;
  const scene = enneiger(nu, { boite: { x0: -r, y0: -r, x1: r, y1: r }, graine, force: 1, epargne: () => [{ forme: jour, part: 0.12 }, { forme: foyer, part: d.fume ? 0 : 0.5 }] });
  if (!d.fume) return [scene];
  // Volutes par l'ouverture : la moitié de celles d'une cheminée.
  return [scene, { couche: 'exterieurHaut', dessiner: (ctx, env) => dans(ctx, 0, (yo + cy + P / 2) / 2, 0, () => dessinerFumee(ctx, env, { x: 0, y: 0 }, graine), 0.55) }];
};
