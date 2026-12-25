/** Ce qui est déjà dessiné, mais dont les règles attendent leur tour. Rien de ce qui est caché ici ne se montre, ni dans les tiroirs, ni dans le catalogue du jeu. */

/** Les cinq outils que l'on use et répare (`activerOutils`). À mettre à vrai le jour où l'ouverture d'un pays les allume. */
export const OUTILS_BRANCHES: boolean = false;
/** Les nouvelles cultures, la cuisine et la conservation de la nourriture. */
export const CULTURES_BRANCHEES: boolean = false;

/** Meubles et objets du dehors sans usage pour le moment : leur notice promettrait ce que le jeu ne fait pas encore. */
export const CACHES: ReadonlySet<string> = new Set([
  ...(OUTILS_BRANCHES ? [] : ['meule_affuter']),
  ...(CULTURES_BRANCHEES ? [] : ['sechoir_herbes', 'crochets_cheminee', 'cave_voutee', 'fumoir']),
]);
