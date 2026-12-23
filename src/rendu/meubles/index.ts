import { MEUBLES } from '../../donnees/meubles';
import type { ObjetScene } from '../contrat';
import { TRAIT, polygoneEncre } from '../encre';
import { rectangle, rectangleArrondi } from '../formes';
import { lumiereFlamme } from '../lumieres';
import { PALETTE, eclaircir } from '../palette';
import { planches, tissu } from '../textures';
import { biseau, ombreContact, ombreVolume, placer } from '../volume';

export interface OptionsMeuble {
  graine?: number;
  /** 0, 1 ou 2 : modèle visuel (même taille, même prix). */
  modele?: number;
  /** Taille libre, pour les tapis. */
  l?: number;
  h?: number;
  teinte?: string;
}

/**
 * PROVISOIRE : simples formes de la bonne taille. Le sous-agent « Meubles » remplace le contenu,
 * mais garde cette signature. Origine au centre du meuble, `angle` en radians.
 */
export function creerMeuble(type: string, x: number, y: number, angle: number, options: OptionsMeuble = {}): ObjetScene[] {
  const fiche = MEUBLES[type];
  if (!fiche) throw new Error(`Meuble inconnu : ${type}`);
  const l = options.l ?? fiche.l;
  const h = options.h ?? fiche.h;
  const graine = options.graine ?? 1;
  const estTapis = type === 'tapis';
  const estFeu = type === 'foyer' || type === 'atre_pierre';
  const forme = estTapis ? rectangle(0, 0, l, h) : rectangleArrondi(0, 0, l, h, 0.05);
  const objet: ObjetScene = {
    couche: estTapis ? 'tapis' : 'meuble',
    dessiner(ctx) {
      ombreContact(ctx, forme, 0.1, 0.35);
      if (estTapis) {
        tissu(ctx, forme, { graine, teinte: options.teinte, plis: 0 });
      } else {
        planches(ctx, forme, { graine, teinte: options.teinte ?? eclaircir(PALETTE.bois, 0.05 * (options.modele ?? 0)), largeur: 0.2 });
        biseau(ctx, forme, 0.05, 0.6);
      }
      polygoneEncre(ctx, forme, 'rgba(0,0,0,0)', { ep: TRAIT.moyen, graine });
    },
    dessinerOmbre: (ctx, env) => ombreVolume(ctx, forme, fiche.hauteur, env),
  };
  if (estFeu) objet.lumieres = () => [lumiereFlamme(0, 0, 4, 1)];
  return [placer(objet, x, y, angle)];
}
