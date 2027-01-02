import type { Masque } from '../jeu/contrat';

/**
 * Où une famille bâtit, dans une zone à louer ou à vendre que le joueur a peinte comme il voulait : le plus grand rectangle plein, `cote` mètres au moins
 * de chaque côté. Sa maison s'y adapte (`familles-plans.ts`) ; les bouts qui restent sont à son jardin. Null : trop étroit pour une maison.
 */
export function coinDeMaison(zone: Masque, cote: number): { x: number; y: number; l: number; h: number } | null {
  let mieux: { x: number; y: number; l: number; h: number } | null = null;
  // Combien de cases pleines au-dessus de chacune, celle-ci comprise.
  const haut = new Array<number>(zone.largeur + 1).fill(0);
  zone.lignes.forEach((ligne, y) => {
    for (let x = 0, i = 0; x < zone.largeur; x++) {
      while (i < ligne.length && ligne[i + 1]! <= x) i += 2;
      haut[x] = i < ligne.length && ligne[i]! <= x ? haut[x]! + 1 : 0;
    }
    if (!ligne.length) return;
    const pile: { x: number; h: number }[] = [];
    for (let x = 0; x <= zone.largeur; x++) {
      const h = haut[x]!;
      let debut = x;
      while (pile.length && pile.at(-1)!.h >= h) {
        const p = pile.pop()!;
        debut = p.x;
        if (p.h >= cote && x - p.x >= cote && p.h * (x - p.x) > (mieux ? mieux.l * mieux.h : 0)) mieux = { x: p.x, y: y - p.h + 1, l: x - p.x, h: p.h };
      }
      if (h) pile.push({ x: debut, h });
    }
  });
  return mieux;
}
