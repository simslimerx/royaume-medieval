import { BOIS_NEUF, bout, perche } from '../chantiers/outils';
import { hacher } from '../alea';
import type { ObjetScene } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { courbe, rectangleArrondi } from '../formes';
import { filet, latte, plateau } from '../meubles/outils';
import { ATTACHES } from '../personnages/poses';
import { assombrir, eclaircir, varierDe } from '../palette';
import { bomber, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { type Charge, cleBrouettee, peindreBrouettee } from './chargement';
import { v } from './pinceaux';

/**
 * La brouette du transporteur : une roue de bois devant, une caisse à claire-voie, deux brancards. Avant vers +x, l'origine au milieu de la
 * caisse. Celui qui la pousse prend la pose `labourer_araire` : ses mains tombent sur les poignées.
 */
export interface OptionsBrouette {
  /** Ce qu'elle porte : une à quatre sortes, en long dans la caisse. */
  charge?: readonly Charge[];
  /** Quantité totale d'une brouette pleine. */
  plein?: number;
  /** Laissée là : elle repose sur ses pieds. */
  posee?: boolean;
}
/** Les gens sont dessinés un quart plus grands que nature (`GRANDEUR`). */
const TAILLE = 1.25;
/** Des pieds de celui qui la pousse au milieu de la caisse (m). La simulation garde le même nombre (`BROUETTE.devant`) ; un essai le vérifie. */
export const PLACE_POUSSEUR = 1.15;
const POIGNEE = { x: ATTACHES.mancherons.x * TAILLE - PLACE_POUSSEUR, y: ATTACHES.mancherons.y * TAILLE } as const;
export const EMPRISE_BROUETTE = { x0: POIGNEE.x - 0.12, y0: -0.4, x1: 0.92, y1: 0.4 } as const;
const [DEMI_L, DEMI_H] = [0.37, 0.27];

export const cleBrouette = (o: OptionsBrouette = {}): string => `${cleBrouettee(o.charge, o.plein)}${o.posee ? '|posee' : ''}`;

export function creerBrouette(graine: number, o: OptionsBrouette = {}): ObjetScene[] {
  const bois = varierDe('#9c6e40', hacher(graine, 1), hacher(graine, 2), 0.12);
  const fond = v([[-DEMI_L, -DEMI_H], [DEMI_L, -DEMI_H * 0.82], [DEMI_L, DEMI_H * 0.82], [-DEMI_L, DEMI_H]]);
  return [{
    couche: 'exterieurBas',
    dessiner(ctx, env) {
      // La roue, vue par la tranche, cerclée de fer, entre les deux bras.
      const roue = rectangleArrondi(0.66, 0, 0.44, 0.1, 0.045);
      ombreContact(ctx, roue, 0.06, 0.5);
      remplir(ctx, roue, assombrir(bois, 0.28));
      bomber(ctx, roue, 0.5);
      for (const s of [-1, 1]) filet(ctx, v([[0.46, s * 0.036], [0.86, s * 0.036]]), '#5d5d67', 0.016);
      contourEncre(ctx, roue, { ep: 0.028, graine });
      perche(ctx, v([[0.66, -0.17], [0.66, 0.17]]), 0.036, '#6a6a74');
      // Les pieds, sous l'arrière de la caisse.
      if (o.posee) for (const s of [-1, 1]) latte(ctx, -DEMI_L + 0.02, s * (DEMI_H + 0.05), 0.09, 0.07, assombrir(bois, 0.2), { graine: graine + 9 + s, ep: 0.022 });
      for (const s of [-1, 1]) {
        perche(ctx, courbe(v([[POIGNEE.x - 0.08, s * POIGNEE.y], [-DEMI_L, s * (DEMI_H - 0.01)], [0.7, s * 0.13]]), 6), 0.056, eclaircir(bois, 0.12));
        bout(ctx, POIGNEE.x - 0.08, s * POIGNEE.y, 0.032, BOIS_NEUF, graine + s);
      }
      ombreContact(ctx, fond, 0.07, 0.5);
      plateau(ctx, 0, 0, DEMI_L * 2, DEMI_H * 1.86, 4, bois, { graine, usure: 0.6 });
      ombreInterne(ctx, fond, 0.12, 0.5);
      peindreBrouettee(ctx, env, o.charge, o.plein, graine);
      // Les bords passent devant ce qu'elle porte ; l'arrière est ouvert, on charge par là.
      latte(ctx, DEMI_L, 0, DEMI_H * 1.7, 0.06, eclaircir(bois, 0.18), { angle: Math.PI / 2, graine: graine + 1, ep: 0.026, relief: 1 });
      for (const s of [-1, 1]) latte(ctx, 0, s * DEMI_H * 0.93, DEMI_L * 2 + 0.06, 0.06, eclaircir(bois, 0.2), { angle: s * -0.06, graine: graine + 2 + s, ep: 0.026, relief: 1 });
    },
    dessinerOmbre(ctx, env) {
      ombreVolume(ctx, fond, 0.45, env);
      ombreVolume(ctx, rectangleArrondi(0.66, 0, 0.44, 0.1, 0.045), 0.35, env);
    },
  }];
}
