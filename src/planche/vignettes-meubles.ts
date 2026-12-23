import type { ObjetScene } from '../rendu/contrat';
import { contourEncre } from '../rendu/encre';
import { rectangle } from '../rendu/formes';
import { lumierePiece } from '../rendu/lumieres';
import { creerMeuble } from '../rendu/meubles';
import { planches, terreBattue } from '../rendu/textures';
import { ombreInterne } from '../rendu/volume';
import type { Vignette } from './vignette';

/** Meubles en gros plan. La nuit, les pièces reçoivent une lampe placée hors du cadre, sauf celle des feux, qui s'éclairent seuls. */

function fond(l: number, h: number, sol: 'bois' | 'terre', graine: number, eclaire = true): ObjetScene {
  const piece = rectangle(l / 2, h / 2, l, h);
  const objet: ObjetScene = {
    couche: 'plancher',
    dessiner(ctx) {
      if (sol === 'terre') terreBattue(ctx, piece, { graine });
      else planches(ctx, piece, { graine });
      ombreInterne(ctx, piece, 0.18, 0.4);
      contourEncre(ctx, piece, { graine });
    },
  };
  if (eclaire) objet.lumieres = () => [lumierePiece(piece, l / 2, -0.7, { intensite: 0.85, scintille: false })];
  return objet;
}

/** La lumière d'un feu s'arrête aux murs de sa pièce. */
function confiner(o: ObjetScene, l: number, h: number): ObjetScene {
  const { lumieres } = o;
  return lumieres ? { ...o, lumieres: (env) => lumieres(env).map((f) => ({ ...f, decoupe: rectangle(l / 2, h / 2, l, h) })) } : o;
}

export const vignettes: Vignette[] = [
  {
    titre: 'Paillasse : 3 modèles',
    largeurM: 4.1,
    hauteurM: 2.5,
    echelle: 2.1,
    construire: () => [
      fond(4.1, 2.5, 'terre', 11),
      ...[0, 1, 2].flatMap((modele) => creerMeuble('paillasse', 0.8 + modele * 1.25, 1.22, [-0.04, 0.03, 0][modele]!, { modele, graine: 3 + modele })),
    ],
  },
  {
    titre: 'Lit en bois : 3 modèles',
    largeurM: 5,
    hauteurM: 2.5,
    echelle: 2.1,
    construire: () => [fond(5, 2.5, 'bois', 12), ...[0, 1, 2].flatMap((modele) => creerMeuble('lit_bois', 0.95 + modele * 1.55, 1.2, 0, { modele, graine: 5 + modele }))],
  },
  {
    titre: 'Table, chaises et souches',
    largeurM: 5.4,
    hauteurM: 3.9,
    echelle: 2,
    construire: () => {
      const place = (x: number, y: number, modele: number): ObjetScene[] => [
        ...[-0.42, 0.42].flatMap((dx, i) => [
          ...creerMeuble('chaise', x + dx, y - 0.56, 0.05 - i * 0.12, { modele, graine: 7 + i + modele * 3 }),
          ...creerMeuble('chaise', x + dx, y + 0.56, Math.PI + 0.1 * i, { modele, graine: 9 + i + modele * 3 }),
        ]),
      ];
      return [
        fond(5.4, 3.9, 'bois', 13),
        ...place(1.4, 1.1, 0),
        ...creerMeuble('table_bois', 1.4, 1.1, 0, { modele: 2, graine: 4 }),
        ...place(4, 1.1, 1),
        ...creerMeuble('table_bois', 4, 1.1, 0, { modele: 1, graine: 5 }),
        ...creerMeuble('table_bois', 1.4, 3, 0, { modele: 0, graine: 6 }),
        ...creerMeuble('souche', 3, 3, 0, { modele: 0, graine: 2 }),
        ...creerMeuble('souche', 3.85, 3, 0, { modele: 1, graine: 3 }),
        ...creerMeuble('chaise', 4.75, 3, 0.35, { modele: 0, graine: 12 }),
      ];
    },
  },
  {
    titre: 'Coffres et étagères',
    largeurM: 4.4,
    hauteurM: 2.1,
    echelle: 2.3,
    construire: () => [
      fond(4.4, 2.1, 'bois', 14),
      ...[0, 1, 2].flatMap((modele) => [
        ...creerMeuble('etagere', 0.85 + modele * 1.35, 0.35, 0, { modele, graine: 4 + modele }),
        ...creerMeuble('coffre', 0.85 + modele * 1.35, 1.4, [0.05, 0, -0.04][modele]!, { modele, graine: 8 + modele }),
      ]),
    ],
  },
  {
    titre: 'Âtre et foyer',
    largeurM: 4.2,
    hauteurM: 2.5,
    echelle: 2.1,
    construire: () => [
      fond(4.2, 2.5, 'terre', 15, false),
      ...creerMeuble('atre_pierre', 1.1, 0.45, 0, { modele: 0, graine: 2 }),
      ...creerMeuble('atre_pierre', 3.1, 0.45, 0, { modele: 1, graine: 3 }),
      ...creerMeuble('foyer', 1.1, 1.75, 0, { modele: 0, graine: 4 }),
      ...creerMeuble('foyer', 3.1, 1.75, 0, { modele: 1, graine: 5 }),
    ].map((o) => confiner(o, 4.2, 2.5)),
  },
  {
    titre: 'Tapis : 3 modèles',
    largeurM: 7,
    hauteurM: 1.9,
    echelle: 1.8,
    construire: () => [fond(7, 1.9, 'bois', 16), ...[0, 1, 2].flatMap((modele) => creerMeuble('tapis', 1.25 + modele * 2.25, 0.95, 0, { modele, graine: 6 + modele }))],
  },
];
