/**
 * RÉGLAGES des sentiers dans l'herbe. L'unité est le PASSAGE : quelqu'un a traversé la case de 1 m. C'est la seule échelle : le dessin s'y accorde
 * (`moteur/empreintes.ts`, `foulureDe`), il n'en a pas une à lui.
 */

/** Ce qui reste d'un jour au suivant : l'herbe reprend 7 % par jour. */
export const OUBLI_SENTIER = 0.93;
/** Passages où l'on change d'état : herbe couchée, clairsemée, terre battue. */
export const SEUILS_PASSAGES = [6, 20, 45] as const;
/**
 * Au plus tant de passages comptés sur une case. Un peu au-dessus de la terre battue : sans cela, un seuil de porte foulé vingt fois par jour mettrait
 * deux fois plus longtemps à se refermer que le reste. De là, sans personne, l'herbe est debout en 30 jours.
 */
export const PASSAGES_MAX = 50;
/** En dessous, la case s'oublie. */
export const PASSAGES_OUBLIES = 0.5;
/** Ce que coûte un mètre, par état (0 : herbe debout). Au-dessus de la terre battue peinte (0,8), du gravier (0,7) et des pavés (0,6). */
export const MARCHE_SENTIER = [1, 0.97, 0.92, 0.85] as const;
/** Heure où l'on compte les pas de la veille : personne n'est en chemin, et les trajets ne se recalculent qu'une fois. */
export const HEURE_SENTIERS = 3;
/** Où l'herbe se foule. Ni sous-bois, ni marécage, ni galets de la rive. */
export const SOLS_HERBE = ['plaine', 'coteau'] as const;
/** Une chaîne de cases plus courte n'est pas un sentier : on ne la peint pas. */
export const CASES_SENTIER = 3;
/** Ni une branche qui s'arrête au bout de tant de cases. */
export const CASES_ECART = 7;
/** On commence à peindre là, un peu avant l'herbe couchée. */
export const SENTIER_VISIBLE = 4;
/** Une ligne qui n'atteint nulle part ce compte n'est pas un sentier : des pas isolés, on ne la peint pas. */
export const SENTIER_NET = 10;
/** Deux cases au moins si foulées, à trois pas l'une de l'autre au plus, sont du même trajet : les pas ont sauté l'entre-deux. */
export const TRAJET_NET = 12;
/** Un îlot d'herbe d'au plus tant de cases entre deux trajets se peint comme un seul sentier, le plus foulé des deux. Moins grand qu'une maison. */
export const ILOT_MAX = 18;
