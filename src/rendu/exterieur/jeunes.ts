import { type JeuneArbre, TAILLES_ARBRE } from '../../donnees/croissance';
import type { ExterieurPose } from '../../donnees/exterieur';
import { hacher } from '../alea';
import type { ObjetScene } from '../contrat';
import { TRAIT, contourEncre, remplir } from '../encre';
import { ovale, rectangle } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { bomber, ombreContact, ombreVolume } from '../volume';

/**
 * Les arbres qui grandissent. Ce sont les dessins de toujours, demandés plus petits : l'encre garde son épaisseur, et un jeune arbre a donc
 * moins de détails qu'un grand, comme un buisson. Adulte, il ne passe plus par ici.
 */
export function ficheJeune(fiche: ExterieurPose, j: JeuneArbre): ExterieurPose {
  // Le tronc et la hauteur suivent la couronne.
  return { ...fiche, rayon: fiche.rayon * j.couronne, hauteur: fiche.hauteur * j.couronne, ...(fiche.rayonPied !== undefined && { rayonPied: fiche.rayonPied * j.couronne }) };
}
/** Part des fleurs et des fruits qu'il porte. */
export const partDeFruits = (j?: JeuneArbre): number => (!j ? 1 : j.sansFruits ? 0 : TAILLES_ARBRE[j.taille - 1]!.fruits);

/** La terre remuée au pied d'un plant, et le piquet qui le tient par un lien. `rayon` : celui de sa couronne. */
export function tuteur(j: JeuneArbre, graine: number, rayon: number): ObjetScene[] {
  if (!TAILLES_ARBRE[j.taille - 1]!.tuteur) return [];
  // Le piquet se plante au bord des feuilles, pour qu'on le voie.
  const [d, a, r] = [rayon + 0.09, 2.2 + hacher(graine, 71) * 1.4, 0.075];
  const [x, y] = [Math.cos(a) * d, Math.sin(a) * d];
  const large = Math.min(rayon + 0.18, 0.64);
  const terre = ovale(0, 0, large, large * 0.92, graine, 0.12);
  const piquet = ovale(x, y, r, r, graine, 0.08);
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx) {
        ombreContact(ctx, terre, 0.12, 0.25);
        remplir(ctx, terre, alpha(PALETTE.terre, 0.85));
        for (let i = 0; i < 9; i++) {
          const [b, q] = [hacher(graine, i, 72) * 6.283, large * (0.4 + 0.5 * hacher(graine, i, 73))];
          remplir(ctx, ovale(Math.cos(b) * q, Math.sin(b) * q, 0.035, 0.026, graine + i, 0.2), assombrir(PALETTE.terre, i % 2 ? 0.3 : 0.12));
        }
      },
      dessinerOmbre: (ctx, env) => ombreVolume(ctx, piquet, 0.9, env),
    },
    {
      couche: 'exterieurHaut',
      dessiner(ctx) {
        const lien = rectangle(x * 0.66, y * 0.66, d * 0.62, 0.034, a);
        contourEncre(ctx, lien, { ep: TRAIT.fin, graine });
        remplir(ctx, lien, '#d8bd84');
        contourEncre(ctx, piquet, { ep: TRAIT.moyen, graine });
        remplir(ctx, piquet, eclaircir(PALETTE.bois, 0.25));
        bomber(ctx, piquet, 0.5);
        remplir(ctx, ovale(x, y, r * 0.45, r * 0.45, graine, 0.1), eclaircir(PALETTE.bois, 0.55));
      },
    },
  ];
}
