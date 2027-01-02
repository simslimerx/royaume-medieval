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

/** `#eteins=soif,etages` : un essai regarde le jeu sans ce morceau. Le pays, lui, garde ce qu'il a déjà reçu. */
const reste = (nom: string): boolean => !(typeof location !== 'undefined' && (/eteins=([\w,]+)/.exec(location.hash)?.[1]?.split(',') ?? []).includes(nom));

// Premier lot du chapitre 4. Tous allumés : chacun s'éteint pour un essai avec `#eteins=<nom>`.
/** L'avoir, les trente niveaux et les rangs : `#eteins=niveaux`. */
export const NIVEAUX_BRANCHES: boolean = reste('niveaux');
/** Les cinq étages de la mine : `#eteins=etages`. */
export const ETAGES_BRANCHES: boolean = reste('etages');
/** Meules et fours à minerai : `#eteins=fours`. */
export const FOURS_BRANCHES: boolean = reste('fours');
/** La soif, la cruche et l'outre : `#eteins=soif`. */
export const SOIF_BRANCHEE: boolean = reste('soif');
/** Les trente-huit métiers nouveaux, la spécialité et le tablier : `#eteins=metiers`. */
export const METIERS_BRANCHES: boolean = reste('metiers');
/** Les sentiers que les gens tracent dans l'herbe : `#eteins=sentiers`. */
export const SENTIERS_BRANCHES: boolean = reste('sentiers');

// Chapitre 5.
/** Enclos, basse-cour et prés à foin : `#eteins=elevage`. */
export const ELEVAGE_BRANCHE: boolean = reste('elevage');
/** Chapitre 5, partie A : des familles viennent vivre dans le pays. `#eteins=familles`. */
export const FAMILLES_BRANCHEES: boolean = reste('familles');
/** Chapitre 5, partie B : ma famille et la chronique. `#eteins=mafamille`. */
export const MA_FAMILLE_BRANCHEE: boolean = FAMILLES_BRANCHEES && reste('mafamille');
/** La cuve, le rouet, l'égouttoir et le moule à chandelles : `#eteins=ateliers`. Ils marchent avec les fours. */
export const ATELIERS_BRANCHES: boolean = FOURS_BRANCHES && reste('ateliers');
/** La chasse : les bêtes se touchent, et la page « Chasse » : `#eteins=chasse`. */
export const CHASSE_BRANCHEE: boolean = reste('chasse');

/** À qui sont les choses : les zones commune, personnelle, à louer et à vendre. `#eteins=terres`. */
export const TERRES_BRANCHEES: boolean = reste('terres');
/** La pluie, l'orage, le vent, la neige et la gelée : `#eteins=meteo`. Ce qui s'en voit se règle dans le Menu (`ciel.ts`). */
export const METEO_BRANCHEE: boolean = reste('meteo');

/** La mise à jour des maisons : étages, sous-sols, maisons qui vieillissent. ÉTEINTE tant que tous ses lots ne sont pas réunis : `#allume=maisons` pour l'essayer. */
export const MAISONS_BRANCHEES: boolean = false || allume('maisons');
/** Creuser sous sa maison, et « chaque réserve à sa place ». À part des autres morceaux des maisons, ÉTEINT tant qu'il n'est pas validé : `#allume=maisons,soussols`. */
export const SOUS_SOLS_BRANCHES: boolean = MAISONS_BRANCHEES && (false || allume('soussols'));

/** Un rôle pour chaque meuble : `#eteins=roles`. */
export const ROLES_BRANCHES: boolean = reste('roles');
/** L'habit au niveau des gens (chapitre 6), qui a besoin des rôles : `#eteins=tenue`. */
export const TENUE_BRANCHEE: boolean = ROLES_BRANCHES && reste('tenue');

/** Commander un meuble au village ; un meuble tout fait attend sous ton toit : `#eteins=mobilier`. */
export const MOBILIER_BRANCHE: boolean = reste('mobilier');

/** Meubles et objets du dehors sans usage pour le moment : leur notice promettrait ce que le jeu ne fait pas encore. */
export const CACHES: ReadonlySet<string> = new Set([
  ...(OUTILS_BRANCHES ? [] : ['meule_affuter', 'enclume', 'soufflet_forge']),
  // Les fours, et les rangements des minéraux qui vont avec.
  ...(FOURS_BRANCHES ? [] : ['meule_charbon', 'meule_briques', 'bas_fourneau', 'four_fondeur', 'parc_minerai', 'appentis_charbon', 'ratelier_barres', 'ecrin_gemmes']),
  ...(SOIF_BRANCHEE ? [] : ['puits_fortune']),
  ...(ELEVAGE_BRANCHE ? [] : ['poulailler', 'mangeoire', 'ratelier_foin']),
  ...(ATELIERS_BRANCHES ? [] : ['cuve_tanneur', 'rouet', 'egouttoir', 'moule_chandelles', 'meule_bras', 'cuve_biere', 'metier_tisser', 'table_couture', 'four_banal', 'four_potier', 'moulin_eau', 'moulin_vent', 'banc_polisseur', 'four_verrier', 'pupitre_copiste', 'etabli_orfevre']),
  ...(CULTURES_BRANCHEES ? [] : ['sechoir_herbes', 'crochets_cheminee', 'cave_voutee', 'fumoir']),
]);
