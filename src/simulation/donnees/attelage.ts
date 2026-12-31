import type { Sol } from '../../carte/contrat';
import type { Contenu, EspeceBete, Mene } from '../contrat';

/** L'âne, le cheval et la charrette (`activerAttelage`). Aucune logique ici. */
export const BETES: Readonly<Record<EspeceBete, {
  nom: string;
  /** Avec son article : « ton âne ». */
  dit: string;
  /** Charges d'homme (`CAPACITE_PORTAGE`), au bât puis à la charrette ; celui qui mène garde en plus la sienne dans les bras. */
  charges: { bat: number; charrette: number };
  /** Combien de fois plus vite on laboure (décision du créateur : trois). */
  labour: number;
  /** Bottes mangées par jour quand l'herbe ne suffit pas. */
  bottes: number;
  /** Fatigue par heure d'ouvrage. */
  peine: number;
}>> = {
  ane: { nom: 'Âne', dit: 'ton âne', charges: { bat: 2, charrette: 9 }, labour: 3, bottes: 0.8, peine: 0.08 },
  cheval: { nom: 'Cheval', dit: 'ton cheval', charges: { bat: 3, charrette: 14 }, labour: 3, bottes: 2, peine: 0.07 },
};
/** Ce que coûte un mètre, par rapport à quelqu'un à pied et les mains vides : sur un chemin ou un pont, puis ailleurs. */
export const ALLURES: Readonly<Record<Exclude<Mene['avec'], 'brouette'>, Readonly<Record<EspeceBete, readonly [route: number, herbe: number]>>>> = {
  // Une roue sur un chemin ne pèse rien ; dans l'herbe elle s'enfonce.
  charrette: { ane: [0.95, 1.7], cheval: [0.7, 1.3] },
  bat: { ane: [1.05, 1.1], cheval: [0.95, 1] },
  araire: { ane: [1.1, 1.2], cheval: [1, 1.1] },
  // Au trot sur la route, au pas dans l'herbe.
  selle: { ane: [0.8, 0.85], cheval: [0.32, 0.5] },
};
export const ATTELAGE = {
  /** Sortes de choses portées à la fois (décision du créateur : quatre) ; une cinquième attend le voyage suivant. */
  sortes: { bat: 2, charrette: 4, brouette: 4 },
  /** Largeur libre qu'il faut à la charrette (m) : un portail plus étroit l'arrête. */
  largeur: 2,
  /** Neige (0..1) où la charrette reste sur place. */
  neige: 0.5,
  /** On charge les tas à tant de mètres de l'endroit touché. */
  ramasse: 9,
  /** Minutes pour harnacher, atteler, seller ; et pour charger ou décharger une charge d'homme. */
  minutes: { bat: 6, charrette: 12, araire: 12, selle: 6, brouette: 0 },
  charger: 2,
  /** On ne sort la bête que si l'on y gagne au moins cette part du temps, et pour tant de charges. */
  gain: 0.2,
  min: 2,
  /** On va la chercher jusqu'à cette distance (m). */
  loin: 150,
  /** Il vaut la peine de seller pour un trajet de tant de mètres ; le cheval est alors à tant de mètres au plus. */
  trajet: 60,
  montoir: 15,
  /** À partir de ce trajet à pied (m), il ne laisse plus son cheval au premier bois : il le mène à la longe, et remonte s'il voit `clair` mètres dégagés. */
  longue: 250,
  clair: 25,
  /** Heures de bêchage restantes à partir desquelles on sort l'araire. */
  labour: 2,
};
export const SOINS = {
  /** Faim et fatigue par heure. Une bête affamée ne travaille plus. */
  faim: 1 / 60,
  faimOuvrage: 1 / 40,
  repos: 0.09,
  /** L'herbe la nourrit seule, à la belle saison, sur ces terrains. */
  herbe: ['plaine', 'coteau', 'humide', 'rive'] as readonly Sol[],
  brouter: 0.09,
  /** Fourrage et paille à portée de longe (m) ; une botte de paille nourrit moins qu'une botte de fourrage. */
  longe: 12,
  paille: 0.6,
  /** Un abri : à tant de mètres d'une maison couverte, d'une halle ou d'une hutte. */
  abri: 3,
  /** Son état, 0..1 : ce qu'il perd par jour affamé, puis dehors l'hiver, et ce qu'il reprend. */
  perte: { faim: 0.12, froid: 0.06 },
  reprise: 0.12,
  /** Jamais de mort (décision du créateur). L'hiver, tombée sous `refus`, elle est malade : tant d'heures au chaud et nourrie la guérissent, ou le printemps. */
  plancher: 0.15,
  guerison: 96,
  gueri: 0.5,
  /** En dessous, il travaille mal, puis refuse. */
  las: 0.6,
  refus: 0.3,
  fatigue: 0.92,
  /** Jours de foin à garder pour l'hiver, et jour de l'année où l'on prévient. */
  hiver: { jours: 14, prevenir: 30 },
} as const;
/** Poussée par un transporteur, sans bête. Ni bois serré, ni gué, ni neige épaisse, ni échelle ; elle attend devant la porte d'une maison. */
export const BROUETTE = {
  /** Charges d'homme dedans, en plus de celle qu'il aurait dans les bras : trois fois plus en tout. */
  charges: 2,
  /** Ce que coûte un mètre : sur un chemin, puis ailleurs. */
  allure: [1, 1.15] as readonly [number, number],
  /** On la sort dès qu'il y a plus que cela à porter (charges d'homme). */
  min: 1.1,
  /** De ses pieds au milieu de la caisse (m), et de combien elle tourne par minute de jeu (rad). */
  devant: 1.15, virage: 1.4,
} as const;
/** Ce que l'on fabrique soi-même : du bois, et des heures. */
export const EQUIPEMENTS: Readonly<Record<'araire' | 'charrette' | 'brouette', { nom: string; materiaux: Contenu; heures: number }>> = {
  araire: { nom: 'Araire de bois', materiaux: { bois: 6 }, heures: 9 },
  brouette: { nom: 'Brouette', materiaux: { planches: 5, bois: 2 }, heures: 5 },
  // La charrette du charron : la recette de celle du catalogue, sans les clous que personne ne forge encore. Il lui faut un charron.
  charrette: { nom: 'Charrette', materiaux: { planches: 16, fer: 4 }, heures: 54 },
};
/**
 * Chez le marchand, autant qu'on veut (décision du créateur), tant qu'on peut les loger et les nourrir : une bête par `mur` mètres de mur sous
 * un toit, et `jours` de foin d'avance pour toutes, la nouvelle comprise. Le cheval vient sellé, toutes viennent harnachées.
 */
export const ACHATS = { prix: { ane: 180, cheval: 600, charrette: 160 }, jours: 6, mur: 3 } as const;
/** Ce que rend un champ ouvert à l'araire, à la récolte suivante (décision du créateur : un dixième de plus). */
export const ARAIRE = { recolte: 1.1 };
/** La charrette de la caravane. */
export const CHARIOT = 'charrette-1';
export const NOMS_BETES: Readonly<Record<EspeceBete, readonly string[]>> = { ane: ['Grisou', 'Basile', 'Martin'], cheval: ['Bayard', 'Tornade', 'Brunette'] };
/** Où une bête s'arrête et attend (m). `tas` : du milieu d'un tas à elle ; `sous` : elle est vraiment dessus ; `longe` : d'où il la tient ; `detendue` : au-delà, elle est restée un peu avant, et il ne la tient plus ; `pays` : si l'on s'éloigne d'autant sans portail ni porte à passer, la cour n'est pas fermée ; `cote` : il repasse à côté d'elle ; `large` : à tant de là sans rien d'encombré à traverser, on est hors de toute cour ; `choses` : à partir de tant de tas et d'objets à moins de `cour` mètres, l'endroit est encombré, et elle attend à l'entrée ; `caisse` : du milieu d'un tas à la charrette ; `attente` : jusqu'où elle va attendre, lâchée. */
export const PLACE = { tas: 1.25, sous: 0.9, porte: 1.4, mur: 0.7, bete: 1.2, longe: 2, cote: 1.3, detendue: 2.6, attente: 8, cour: 2.5, choses: 3, large: 12, pays: 30, caisse: 1.7, pas: 0.35, arrivee: 0.05 } as const;
/**
 * Où se tient la bête d'après celui qui la mène, et la charrette d'après elle (m). Les nombres du dessin (`src/rendu/attelage`) : un essai
 * vérifie qu'ils restent pareils, sans que les règles chargent les dessins.
 */
export const TRAIN = {
  /** Du meneur au milieu de la bête, derrière lui ; et de combien elle est à sa droite. */
  menee: { ane: 1.62, cheval: 1.96 }, droite: 0.3,
  /** Du milieu de la charrette au pivot des brancards, puis du pivot au milieu de la bête. */
  pivot: 1.2, brancards: { ane: 1.72, cheval: 1.97 }, braquage: 0.8,
  /** Du laboureur au soc, puis du soc au milieu de la bête, devant. */
  soc: 1.46, araire: { ane: 2.75, cheval: 2.98 },
  /** Où l'on met pied à terre, à gauche de la selle. */
  flanc: 0.52,
  /** De combien une bête tourne par minute de jeu (rad), au plus. */
  virage: { araire: 0.6, selle: 1.1, bat: 0.7, charrette: 0.35 },
  /** Mètres qu'elle peut faire en une minute pour rattraper son meneur. */
  pas: 1.4,
  /** Mètres d'un cycle de marche, et de trot. */
  foulee: { ane: { marche: 0.79, trot: 0.79 }, cheval: { marche: 1.19, trot: 2.19 } },
} as const;
