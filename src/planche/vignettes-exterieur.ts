import type { ObjetScene } from '../rendu/contrat';
import { TRAIT, contourEncre } from '../rendu/encre';
import { creerExterieur, creerTrace } from '../rendu/exterieur';
import { contourDentele, courbe, ovale } from '../rendu/formes';
import { PALETTE } from '../rendu/palette';
import { dallesIrregulieres } from '../rendu/textures';
import { ombreContact } from '../rendu/volume';
import type { Vignette } from './vignette';

/** Rond de petits pavés gris, lisible sur l'herbe comme sur les dalles de la planche. */
function chemin(x: number, y: number, rx: number, ry: number, angle: number, graine: number): ObjetScene {
  const bord = contourDentele(ovale(x, y, rx, ry, graine, 0.1, angle), 0.08, graine, 0.25);
  return {
    couche: 'sol',
    dessiner(ctx) {
      ombreContact(ctx, bord, 0.18, 0.4);
      dallesIrregulieres(ctx, bord, { graine, taille: 0.36, teinte: PALETTE.pierreGrise });
      contourEncre(ctx, bord, { ep: TRAIT.moyen, graine });
    },
  };
}

export const vignettes: Vignette[] = [
  {
    titre: 'Chêne : 3 modèles',
    largeurM: 14.8,
    hauteurM: 8.4,
    construire: () => [
      ...creerExterieur('chene', 2.7, 3.1, 0, { graine: 12, modele: 0 }),
      ...creerExterieur('chene', 12, 2.9, 0, { graine: 8, modele: 2 }),
      ...creerExterieur('chene', 7.35, 4.9, 0, { graine: 17, modele: 1 }),
    ],
  },
  {
    titre: 'Lampadaire : 2 modèles',
    largeurM: 4.4,
    hauteurM: 5,
    echelle: 1.5,
    construire: () => [
      chemin(2.2, 2.8, 2.1, 1.05, -0.3, 6),
      ...creerExterieur('lampadaire', 0.9, 1.55, 0.5, { graine: 3, modele: 0 }),
      ...creerExterieur('lampadaire', 3.15, 3.75, -0.25, { graine: 9, modele: 1 }),
    ],
  },
  {
    titre: 'Arbre bleu et buissons',
    largeurM: 12.6,
    hauteurM: 7,
    construire: () => [
      ...creerExterieur('arbre_bleu', 2.6, 2.7, 0, { graine: 4, modele: 0 }),
      ...creerExterieur('arbre_bleu', 8.4, 3.3, 0, { graine: 21, modele: 1 }),
      ...creerExterieur('buisson', 5.6, 1.2, 0, { graine: 2, modele: 0 }),
      ...creerExterieur('buisson', 5.5, 5.2, 0, { graine: 14, modele: 2 }),
      ...creerExterieur('buisson', 11.6, 2.4, 0, { graine: 6, modele: 1 }),
      ...creerExterieur('buisson', 11.4, 4.6, 0, { graine: 33, modele: 2 }),
    ],
  },
  {
    titre: 'Clôture de piquets : 2 modèles',
    largeurM: 6.4,
    hauteurM: 5,
    echelle: 1.4,
    construire: () => [
      ...creerTrace('cloture_piquets', [{ x: 0.3, y: 2.3 }, { x: 0.7, y: 0.5 }, ...courbe([{ x: 0.7, y: 0.5 }, { x: 2.8, y: 0.6 }, { x: 4.6, y: 1.5 }, { x: 6.1, y: 1.3 }]).slice(1)], { graine: 4, modele: 0 }),
      ...creerTrace('cloture_piquets', [...courbe([{ x: 0.3, y: 4.3 }, { x: 1.7, y: 3.2 }, { x: 3.2, y: 3 }]), { x: 5.7, y: 3.4 }, { x: 5.9, y: 4.6 }], { graine: 11, modele: 1 }),
    ],
  },
  {
    titre: 'Muret et haie : 2 modèles',
    largeurM: 9.6,
    hauteurM: 6.6,
    echelle: 1.2,
    construire: () => [
      ...creerTrace('muret_pierre', [{ x: 0.5, y: 2.6 }, { x: 0.7, y: 0.6 }, ...courbe([{ x: 0.7, y: 0.6 }, { x: 3.4, y: 0.5 }, { x: 6.2, y: 1.3 }, { x: 9.1, y: 0.8 }]).slice(1)], { graine: 3, modele: 0 }),
      ...creerTrace('haie', courbe([{ x: 1.9, y: 1.9 }, { x: 4.2, y: 1.9 }, { x: 6.4, y: 2.6 }, { x: 8.7, y: 2.2 }]), { graine: 5, modele: 0 }),
      ...creerTrace('haie', courbe([{ x: 0.7, y: 4 }, { x: 2.8, y: 3.7 }, { x: 4.6, y: 4.3 }]), { graine: 8, modele: 1 }),
      ...creerTrace('muret_pierre', [...courbe([{ x: 0.7, y: 5.7 }, { x: 3, y: 5.2 }, { x: 5.8, y: 5.6 }]), { x: 6.2, y: 4 }, { x: 9, y: 4 }, { x: 9, y: 5.6 }], { graine: 7, modele: 1 }),
    ],
  },
  {
    titre: 'Massif de fleurs : 2 modèles',
    largeurM: 4.8,
    hauteurM: 3.1,
    echelle: 2,
    construire: () => [
      ...creerExterieur('massif_fleurs', 1.15, 1.2, 0, { graine: 5, modele: 0 }),
      ...creerExterieur('massif_fleurs', 3.55, 1.9, -0.25, { graine: 9, modele: 1 }),
    ],
  },
];
