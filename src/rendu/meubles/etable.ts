import { ovale, rectangle, rectangleArrondi } from '../formes';
import { petitsTraits } from '../encre';
import { tasDeFoin } from '../mobilier/marchandises';
import { paille } from '../textures';
import { ombreContact, ombreVolume } from '../volume';
import type { ObjetScene } from '../contrat';
import { type Plan, latte } from './outils';

/**
 * Le râtelier à foin de l'étable, sa litière et sa cloison : trait pour trait ceux de la planche approuvée (`docs/croquis-chapitre-5/03-elevage-chasse-batiments.jpg`).
 * Le mur est du côté des y négatifs ; les bêtes mangent en face, le museau vers lui.
 */
const BOIS = '#97683f';
export function ratelierFoin(p: Plan): ObjetScene[] {
  const { graine: g, modele } = p;
  const pied = rectangle(0, 0, 1.8, 0.5);
  const plein = p.plein ?? 1;
  return [
    {
      couche: 'meuble',
      dessiner(c) {
        // Vide, la litière s'arrête devant lui : on ne la prend pas pour du foin.
        if (modele < 2) paille(c, plein > 0 ? ovale(0, 0.93, 1, 1.1, g, 0.12) : ovale(0, 1.24, 1, 0.8, g, 0.12), { graine: g * 7, desordre: 1 });
        ombreContact(c, pied, 0.14, 0.4);
        // Vide, il n'en reste que quelques brins entre les barreaux.
        if (plein > 0) tasDeFoin(c, rectangleArrondi(0, -0.03, 0.5 + 1.16 * plein, 0.42, 0.12), '#bfae55', g);
        else petitsTraits(c, rectangle(0, -0.03, 1.66, 0.36), { densite: 40, longueur: 0.07, desordre: 3, couleur: '#c8b25a', graine: g, opacite: 0.7 });
        for (let i = 0; i < 11; i++) latte(c, -0.8 + i * 0.16, 0.02, 0.48, 0.04, '#a87848', { graine: g + i, angle: Math.PI / 2, ep: 0.02 });
        latte(c, 0, 0.24, 1.86, 0.075, BOIS, { graine: g, ep: 0.03, relief: 1 });
        latte(c, 0, -0.24, 1.86, 0.075, BOIS, { graine: g + 1, ep: 0.03, relief: 1 });
        if (modele === 1) {
          latte(c, 1.08, 0.98, 2.3, 0.12, '#8a5f3a', { angle: Math.PI / 2, graine: g, ep: 0.034, relief: 1 });
          for (const y of [-0.02, 0.98, 2.08]) latte(c, 1.08, y, 0.17, 0.17, '#a8764a', { ep: 0.03, relief: 1 });
        }
      },
      dessinerOmbre: (c, env) => ombreVolume(c, pied, 0.6, env),
    },
  ];
}
