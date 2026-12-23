import { MEUBLES } from '../donnees/meubles';
import { rectangle } from '../rendu/formes';
import { creerMeuble } from '../rendu/meubles';
import { contourEncre } from '../rendu/encre';
import { planches } from '../rendu/textures';
import type { Vignette } from './vignette';

/** PROVISOIRE : à remplacer par le sous-agent « Meubles ». */
const TYPES = ['lit_bois', 'table_bois', 'coffre', 'foyer'];

export const vignettes: Vignette[] = TYPES.map((type, i) => {
  const f = MEUBLES[type]!;
  const l = f.l + 0.9;
  const h = 2.5;
  const sol = rectangle(l / 2, h / 2, l, h);
  return {
    titre: f.nom,
    largeurM: l,
    hauteurM: h,
    echelle: 1.7,
    construire: () => [
      {
        couche: 'plancher',
        dessiner(ctx) {
          planches(ctx, sol, { graine: 10 + i });
          contourEncre(ctx, sol, { graine: i });
        },
      },
      ...creerMeuble(type, l / 2, h / 2, 0, { graine: i + 1 }),
    ],
  };
});
