/** Ce qui est déjà dessiné, mais dont les règles attendent leur tour. Rien de ce qui est caché ici ne se montre, ni dans les tiroirs, ni dans le catalogue du jeu. */

/** Adresse avec `#essai` : ce qui ne sert qu'à mesurer et à essayer (village tout bâti, panneau de mesures). */
export const ESSAIS = typeof location !== 'undefined' && /essai/.test(location.hash);

/** `#allume=cultures,peche` : un essai allume un morceau avant l'heure. */
const allume = (nom: string): boolean => typeof location !== 'undefined' && (/allume=([\w,]+)/.exec(location.hash)?.[1]?.split(',') ?? []).includes(nom);

/** Les cinq outils que l'on use et répare (`activerOutils`). À mettre à vrai le jour où l'ouverture d'un pays les allume. */
export const OUTILS_BRANCHES: boolean = true || allume('outils');
/** Les nouvelles cultures, la cuisine et la conservation de la nourriture. */
export const CULTURES_BRANCHEES: boolean = true || allume('cultures');
/** La pêche à la ligne et les collets. */
export const PECHE_BRANCHEE: boolean = true || allume('peche');
/** Les toits qui vieillissent, la tempête, le petit feu de toit. */
export const USURE_BRANCHEE: boolean = true || allume('usure');
/** Creuser et remblayer la terre. */
export const TERRE_BRANCHEE: boolean = true || allume('terre');
/** L'âne, le cheval et les charrettes. */
export const ATTELAGE_BRANCHE: boolean = true || allume('attelage');
/** Mines, carrières et demeures dans la roche. */
export const MONTAGNE_BRANCHEE: boolean = true || allume('montagne');

/** Meubles et objets du dehors sans usage pour le moment : leur notice promettrait ce que le jeu ne fait pas encore. */
export const CACHES: ReadonlySet<string> = new Set([
  ...(OUTILS_BRANCHES ? [] : ['meule_affuter', 'enclume', 'soufflet_forge']),
  ...(CULTURES_BRANCHEES ? [] : ['sechoir_herbes', 'crochets_cheminee', 'cave_voutee', 'fumoir']),
]);
