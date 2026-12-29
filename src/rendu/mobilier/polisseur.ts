import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangleArrondi } from '../formes';
import { filet, latte, moellon } from '../meubles/outils';
import { FER } from '../meubles/tonnellerie';
import { alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { type Ctx, dans, objet } from './outils';
import type { DessinPose } from './registre';

/** Le banc du polisseur de marbre : une longue table de pierre, une meule de grès dans son auge d'eau, le sable, et les dalles qui brillent une fois finies. */
const P = (x: number, y: number): Vec => ({ x, y });
const MARBRE = '#e6e1da';

function bloc(c: Ctx, x: number, y: number, l: number, h: number, g: number, poli: number): void {
  const f = rectangleArrondi(x, y, l, h, poli ? 0.015 : 0.05);
  ombreContact(c, f, 0.05, 0.5);
  remplir(c, f, poli ? eclaircir(MARBRE, 0.35) : assombrir(MARBRE, 0.08));
  c.save();
  tracer(c, f);
  c.clip();
  for (let i = 0; i < 4; i++) {
    const a = x - l / 2 + hacher(g, i) * l;
    filet(c, [P(a, y - h / 2), P(a + (hacher(g, i, 1) - 0.3) * 0.2, y), P(a + (hacher(g, i, 2) - 0.2) * 0.3, y + h / 2)], alpha('#8d8a92', poli ? 0.45 : 0.3), 0.01 + 0.008 * hacher(g, i, 3));
  }
  // Le poli prend la lumière.
  if (poli) for (const [u, w] of [[-0.2, 0.07], [0.02, 0.03]] as const) remplir(c, [P(x + u * l, y + h / 2), P(x + u * l + w, y + h / 2), P(x + u * l + w + h * 0.5, y - h / 2), P(x + u * l + h * 0.5, y - h / 2)], alpha('#ffffff', 0.55));
  c.restore();
  if (poli) biseau(c, f, 0.018, 0.8);
  else bomber(c, f, 0.35);
  contourEncre(c, f, { ep: 0.022, graine: g });
}
function meule(c: Ctx, g: number): void {
  const auge = rectangleArrondi(0, 0, 0.62, 0.82, 0.07);
  moellon(c, auge, '#9a938c', g);
  const eau = rectangleArrondi(0, 0, 0.46, 0.66, 0.05);
  remplir(c, eau, '#6f9fae');
  ombreInterne(c, eau, 0.07, 0.5);
  for (const s of [-1, 1]) filet(c, [P(s * 0.15, -0.24), P(s * 0.17, -0.1), P(s * 0.14, 0.04)], alpha('#e9f6f8', 0.6), 0.012);
  const roue = rectangleArrondi(0, 0, 0.17, 0.7, 0.05);
  ombreContact(c, roue, 0.05, 0.5);
  remplir(c, roue, '#c9a77c');
  bomber(c, roue, 0.6);
  for (let i = 0; i < 7; i++) filet(c, [P(-0.075, -0.3 + i * 0.1), P(0.075, -0.3 + i * 0.1)], alpha('#7d5f3c', 0.35), 0.008);
  contourEncre(c, roue, { ep: 0.026, graine: g });
  latte(c, 0, 0, 0.78, 0.055, '#7a5534', { graine: g, ep: 0.02 });
  filet(c, [P(0.36, 0), P(0.42, 0.1), P(0.5, 0.1)], FER, 0.035);
}

export const bancPolisseur: DessinPose = (d) => {
  const g = d.graine;
  const s = d.modele === 1 ? -1 : 1;
  const etat = d.atelier ?? 'charger';
  const table = rectangleArrondi(-0.36 * s, 0, 1.4, 0.9, 0.05);
  const roue = rectangleArrondi(0.74 * s, 0, 0.62, 0.82, 0.07);
  return [objet('exterieurBas', [table, roue], (c) => {
    dans(c, -0.36 * s, 0, 0, () => {
      moellon(c, rectangleArrondi(0, 0, 1.4, 0.9, 0.05), '#b3aaa0', g);
      const dessus = rectangleArrondi(0, 0, 1.22, 0.72, 0.03);
      remplir(c, dessus, '#c7beb2');
      ombreInterne(c, dessus, 0.04, 0.35);
      // Le sable mouillé, toujours là.
      const sable = ovale(0.47, 0.2, 0.11, 0.09, g, 0.1, 0, 20);
      remplir(c, sable, '#d6b97f');
      bomber(c, sable, 0.5);
      contourEncre(c, sable, { ep: 0.014, graine: g });
      if (etat === 'vide') return;
      if (etat === 'prete') for (const [i, [x, y]] of ([[-0.32, -0.16], [0.08, -0.16], [-0.3, 0.17], [0.09, 0.17]] as const).entries()) bloc(c, x, y, 0.36, 0.26, g + i, 1);
      else {
        const part = d.avance ?? 0.5;
        bloc(c, -0.3, 0, 0.5, 0.5, g, part > 0.45 ? 1 : 0);
        bloc(c, 0.22, -0.08, 0.36, 0.42, g + 5, part > 0.9 ? 1 : 0);
        // Le chiffon et le grès à main.
        const cale = rectangleArrondi(-0.24, 0.05, 0.16, 0.09, 0.02);
        remplir(c, cale, '#a9825a');
        contourEncre(c, cale, { ep: 0.016, graine: g });
      }
    });
    dans(c, 0.74 * s, 0, s < 0 ? Math.PI : 0, () => meule(c, g + 3));
  }, (c, e) => { ombreVolume(c, table, 0.75, e); ombreVolume(c, roue, 0.6, e); })];
};
