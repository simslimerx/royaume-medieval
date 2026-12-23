import type { PlanMaison } from '../modele/plan';
import type { ObjetScene } from '../rendu/contrat';
import { envPourHeure } from '../rendu/env';
import { creerExterieur } from '../rendu/exterieur';
import { contourDentele, courbe, rectangle, ruban } from '../rendu/formes';
import { creerMaison } from '../rendu/maison';
import { rendreScene } from '../rendu/pipeline';
import { herbe, lisiere, terreBattue } from '../rendu/textures';

/**
 * L'icône de l'application : une maison vue de dessus, peinte par le moteur de dessin du jeu.
 * `scripts/icones.mjs` en tire les PNG de `public/icones/`.
 */

const MAISON: PlanMaison = {
  id: 'icone', x: -1.9, y: -1.5, angle: 0, toit: 'tuiles', graine: 12,
  pieces: [{ id: 'salle', contour: [{ x: 0, y: 0 }, { x: 3.8, y: 0 }, { x: 3.8, y: 2.9 }, { x: 0, y: 2.9 }], sol: 'terre_battue', mur: 'pierre' }],
  ouvertures: [{ id: 'entree', type: 'porte', pieceId: 'salle', cote: 2, position: 0.5, largeur: 1 }],
};

export interface OptionsIcone {
  /** Côté de l'image, en pixels. */
  cote: number;
  /** Mètres visibles d'un bord à l'autre : plus il y en a, plus la maison est petite. */
  metres: number;
  /** Coins arrondis et liseré d'encre ; sans eux, le dessin va jusqu'aux bords (le téléphone découpe lui-même). */
  cadre: boolean;
}

/** Le dessin est peint quatre fois trop grand, puis réduit : les traits restent nets à 48 pixels. */
export function peindreIcone(o: OptionsIcone): HTMLCanvasElement {
  const grand = document.createElement('canvas');
  grand.width = grand.height = Math.max(1024, o.cote * 2);
  const sentier = contourDentele(ruban(courbe([{ x: 0, y: 1.2 }, { x: 0.1, y: 2.4 }, { x: -0.5, y: 3.6 }, { x: -0.4, y: 6 }], 14), 1.15), 0.08, 3, 0.3);
  const sol: ObjetScene = {
    couche: 'sol',
    dessiner(ctx) {
      herbe(ctx, rectangle(0, 0, 14, 14), { graine: 2 });
      terreBattue(ctx, sentier, { graine: 3 });
      lisiere(ctx, sentier, { graine: 4 });
    },
  };
  const objets = [
    sol,
    ...creerMaison(MAISON, { cheminees: [{ x: 2.75, y: 0.85, fume: false }] }),
    ...creerExterieur('chene', 2.35, 2.35, 0, { graine: 12, modele: 0, echelle: 0.5 }),
  ];
  const echelle = grand.width / o.metres;
  rendreScene(grand.getContext('2d')!, objets, envPourHeure(15, { pxParM: echelle, temps: 1.3 }), { cx: 0, cy: o.cadre ? 0.35 : 0.1, echelle, px: 0, py: 0, largeur: grand.width, hauteur: grand.height });
  const image = document.createElement('canvas');
  image.width = image.height = o.cote;
  const ctx = image.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  if (o.cadre) {
    const trait = o.cote * 0.035;
    ctx.beginPath();
    ctx.roundRect(trait / 2, trait / 2, o.cote - trait, o.cote - trait, o.cote * 0.2);
    ctx.save();
    ctx.clip();
    ctx.drawImage(grand, 0, 0, o.cote, o.cote);
    ctx.restore();
    ctx.lineWidth = trait;
    ctx.strokeStyle = '#2a1a16';
    ctx.stroke();
  } else ctx.drawImage(grand, 0, 0, o.cote, o.cote);
  return image;
}
