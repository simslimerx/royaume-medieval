import { remplir } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { type Dessin, type Toile, etincelle, forme, ligne, point, points, poser, rond, souple, tige, trait } from './outils';

/** De quoi boire : l'outre et la cruche, pleines ou vides. L'eau se compte en gorgées, ce n'est pas une ressource. */

const PEAU = '#a86f42';
const TERRE = '#b5683f';
const EAU = '#4d9ab4';

const outre = (plein: boolean): Dessin => (t: Toile) => {
  tige(t, plein ? ligne(-0.2, -0.24, -0.36, -0.44, -0.1, -0.46, 0.2, -0.36, 0.36, 0) : ligne(-0.2, -0.16, -0.4, -0.38, -0.12, -0.44, 0.24, -0.3, 0.38, 0.12), 0.035, PALETTE.boisFonce);
  const corps = plein
    ? souple(-0.14, -0.26, 0.04, -0.24, 0.3, -0.08, 0.42, 0.16, 0.32, 0.38, 0.02, 0.43, -0.26, 0.32, -0.33, 0.08, -0.25, -0.14)
    : souple(-0.15, -0.18, -0.02, -0.14, 0.14, 0.06, 0.42, 0.16, 0.43, 0.3, 0.24, 0.35, -0.06, 0.33, -0.24, 0.2, -0.24, -0.02);
  forme(t, corps, plein ? PEAU : assombrir(PEAU, 0.12), { rond: plein ? 0.7 : 0.25, graine: 4 }, () => {
    if (plein) remplir(t.ctx, rond(-0.09, 0.02, 0.09, 0.15, 2, 0.08, 0.4), alpha(eclaircir(PEAU, 0.6), 0.55));
    else for (const p of [ligne(-0.14, 0, 0, 0.12, 0.2, 0.2), ligne(-0.16, 0.14, 0, 0.22, 0.12, 0.3), ligne(0.06, 0.06, 0.18, 0.16, 0.36, 0.22)]) trait(t, p, alpha(assombrir(PEAU, 0.6), 0.8), t.fin * 1.6);
    // La couture, en points de croix.
    const [x0, y0, x1, y1] = plein ? [-0.18, 0.3, 0.32, 0.06] : [-0.12, 0.26, 0.34, 0.27];
    trait(t, points(x0, y0, x1, y1), assombrir(PEAU, 0.55));
    for (let i = 1; i < 6; i++) {
      const [x, y] = [x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6];
      trait(t, points(x - 0.02, y - 0.045, x + 0.02, y + 0.045), '#e8cd98', t.fin * 1.5);
    }
  });
  poser(t, -0.19, plein ? -0.27 : -0.18, -0.55, 1, () => {
    forme(t, points(-0.075, -0.09, 0.075, -0.09, 0.09, 0.05, -0.09, 0.05), assombrir(PEAU, 0.2), { graine: 2 });
    forme(t, points(-0.05, -0.19, 0.05, -0.19, 0.055, -0.08, -0.055, -0.08), PALETTE.boisClair, { arete: 0.7, graine: 3 });
    tige(t, ligne(-0.09, 0, 0, 0.02, 0.09, 0), 0.03, '#d9c08a');
  });
};
const cruche = (plein: boolean): Dessin => (t: Toile) => {
  tige(t, ligne(0.14, -0.25, 0.36, -0.26, 0.38, -0.02, 0.27, 0.12), 0.075, assombrir(TERRE, 0.08));
  forme(t, [...ligne(-0.15, -0.3, -0.13, -0.18, -0.3, 0, -0.33, 0.18, -0.2, 0.42), ...ligne(0.2, 0.42, 0.33, 0.18, 0.3, 0, 0.13, -0.18, 0.15, -0.3)], TERRE, { rond: 0.6, graine: 3 }, () => {
    for (const [y, w] of [[-0.02, 0.3], [0.05, 0.33]] as const) trait(t, ligne(-w, y - 0.03, 0, y + 0.045, w, y - 0.03), alpha('#f0d9a8', 0.85), 0.024);
    remplir(t.ctx, rond(-0.17, 0.16, 0.05, 0.13, 2, 0.05, 0.15), alpha('#ffe6c0', 0.5));
  });
  const bec = souple(-0.27, -0.36, -0.12, -0.43, 0.08, -0.43, 0.18, -0.35, 0.1, -0.27, -0.1, -0.27);
  forme(t, bec, eclaircir(TERRE, 0.2), { graine: 4 });
  const creux = souple(-0.2, -0.355, -0.1, -0.4, 0.06, -0.4, 0.13, -0.35, 0.07, -0.3, -0.08, -0.3);
  forme(t, creux, plein ? EAU : '#3a201b', { ep: t.fin * 1.3 }, () => {
    if (plein) trait(t, ligne(-0.1, -0.36, 0, -0.375, 0.07, -0.355), '#e4f8f0', t.fin * 1.8);
  });
  if (plein) {
    forme(t, souple(-0.36, -0.17, -0.32, -0.08, -0.36, -0.03, -0.4, -0.08), EAU, { ep: t.fin * 1.3 });
    point(t, -0.375, -0.09, 0.013, '#ffffff');
    etincelle(t, 0.02, -0.33, 0.06);
  }
};
export const SOIF = { outre: outre(true), outre_vide: outre(false), cruche: cruche(true), cruche_vide: cruche(false) } as const satisfies Record<string, Dessin>;
export type IdSoif = keyof typeof SOIF;
