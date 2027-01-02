import type { Sol } from '../../carte/contrat';
import type { IdMetier } from '../../donnees/metiers';
import type { IdRessource } from '../../donnees/ressources';
import type { GenreTravail, IdCulture } from '../contrat';
import type { Saison } from '../../carte/contrat';

/**
 * Réglages du travail. Aucune logique ici. Repère : une journée de paysan vaut 10 pièces, et `HEURES_JOURNEE` heures d'ouvrage
 * (le reste du jour se passe en marche, en repas et en pauses).
 * Bois : 12 bûches par jour de bûcheron ; pierre : 6,5 blocs par jour de carrier ; légumes : 3,3 paniers ; blé : 4 gerbes et 4 bottes de paille.
 */
export const HEURES_JOURNEE = 8;

/** Métier demandé, nombre de personnes utiles ensemble, outil en main ou non, et utilité de base pour choisir. */
export const TRAVAUX: Readonly<Record<GenreTravail, { nom: string; fait: string; metier: IdMetier; ensemble: number; outil: boolean; utilite: number }>> = {
  abattre: { nom: 'Abattre un arbre', fait: 'abat un arbre', metier: 'bucheron', ensemble: 2, outil: true, utilite: 1 },
  arracher_souche: { nom: 'Arracher une souche', fait: 'arrache une souche', metier: 'bucheron', ensemble: 2, outil: true, utilite: 1 },
  enlever_rocher: { nom: 'Enlever un rocher', fait: 'casse un rocher', metier: 'carrier', ensemble: 4, outil: true, utilite: 1 },
  deplacer_rocher: { nom: 'Déplacer un rocher', fait: 'pousse un rocher', metier: 'carrier', ensemble: 4, outil: true, utilite: 1 },
  debroussailler: { nom: 'Débroussailler', fait: 'débroussaille', metier: 'paysan', ensemble: 1, outil: true, utilite: 1 },
  glaner: { nom: 'Ramasser', fait: 'ramasse', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.2 },
  prospecter: { nom: 'Sonder la roche', fait: 'sonde la roche', metier: 'mineur', ensemble: 1, outil: true, utilite: 1.2 },
  pecher: { nom: 'Pêcher à la ligne', fait: 'pêche à la ligne', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.2 },
  poser_collet: { nom: 'Poser un collet', fait: 'tend un collet', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.4 },
  relever_collet: { nom: 'Relever un collet', fait: 'relève un collet', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.8 },
  reparer: { nom: 'Réparer', fait: 'fait une réparation', metier: 'paysan', ensemble: 1, outil: false, utilite: 2 },
  creuser: { nom: 'Creuser la montagne', fait: 'creuse la montagne', metier: 'mineur', ensemble: 2, outil: true, utilite: 1.4 },
  creuser_terre: { nom: 'Creuser la terre', fait: 'creuse la terre', metier: 'paysan', ensemble: 3, outil: true, utilite: 1.4 },
  remblayer: { nom: 'Remblayer', fait: 'remblaie', metier: 'paysan', ensemble: 3, outil: true, utilite: 1.4 },
  forger: { nom: 'Travailler au four à soufflets', fait: 'travaille au four à soufflets', metier: 'forgeron', ensemble: 1, outil: true, utilite: 1.3 },
  tailler: { nom: 'Tailler la pierre', fait: 'taille la pierre', metier: 'tailleur_pierre', ensemble: 1, outil: true, utilite: 1.2 },
  scier: { nom: 'Scier des planches', fait: 'scie des planches', metier: 'menuisier', ensemble: 1, outil: true, utilite: 2.8 },
  becher: { nom: 'Bêcher', fait: 'bêche', metier: 'paysan', ensemble: 4, outil: true, utilite: 1.3 },
  semer: { nom: 'Semer', fait: 'sème', metier: 'paysan', ensemble: 4, outil: false, utilite: 1.6 },
  desherber: { nom: 'Désherber', fait: 'désherbe', metier: 'paysan', ensemble: 2, outil: false, utilite: 1.4 },
  recolter: { nom: 'Récolter', fait: 'récolte', metier: 'paysan', ensemble: 4, outil: true, utilite: 2 },
  // La vigne (chapitre 6) : ni l'un ni l'autre ne veut d'outil.
  tailler_vigne: { nom: 'Tailler la vigne', fait: 'taille la vigne', metier: 'vigneron', ensemble: 2, outil: false, utilite: 1.5 },
  vendanger: { nom: 'Vendanger', fait: 'vendange', metier: 'vigneron', ensemble: 4, outil: false, utilite: 2 },
  cueillir: { nom: 'Cueillir les fruits', fait: 'cueille des fruits', metier: 'paysan', ensemble: 2, outil: false, utilite: 1.6 },
  ranger: { nom: 'Porter à la réserve', fait: 'porte à la réserve', metier: 'paysan', ensemble: 99, outil: false, utilite: 1.25 },
  garnir_feu: { nom: 'Garnir le feu', fait: 'porte du bois au feu', metier: 'paysan', ensemble: 1, outil: false, utilite: 3 },
  apporter_materiaux: { nom: 'Porter au chantier', fait: 'porte des matériaux au chantier', metier: 'paysan', ensemble: 3, outil: false, utilite: 2.8 },
  // Le vrai métier est celui de la recette.
  batir: { nom: 'Bâtir et fabriquer', fait: 'travaille à un ouvrage', metier: 'charpentier', ensemble: 4, outil: true, utilite: 3.2 },
  soigner: { nom: 'S’occuper des bêtes', fait: 's’occupe des bêtes', metier: 'eleveur', ensemble: 1, outil: false, utilite: 2.2 },
  poser: { nom: 'Mettre un meuble en place', fait: 'met un meuble en place', metier: 'paysan', ensemble: 1, outil: false, utilite: 2 },
  fabriquer_outil: { nom: 'Tailler un outil de bois', fait: 'taille un outil de bois', metier: 'paysan', ensemble: 1, outil: false, utilite: 3 },
  // Avec `activerOutils` seulement.
  forger_outil: { nom: 'Forger un outil', fait: 'forge un outil', metier: 'forgeron', ensemble: 1, outil: false, utilite: 2 },
  entretenir_outil: { nom: 'Réparer un outil', fait: 'affûte et remmanche un outil', metier: 'paysan', ensemble: 1, outil: false, utilite: 3 },
  apprendre: { nom: 'Prendre une leçon', fait: 'apprend un métier', metier: 'paysan', ensemble: 2, outil: false, utilite: 1 },
  afficher: { nom: 'Tenir le babillard', fait: 'cloue des avis', metier: 'paysan', ensemble: 1, outil: false, utilite: 3 },
  lire_avis: { nom: 'Lire le babillard', fait: 'lit le babillard', metier: 'paysan', ensemble: 99, outil: false, utilite: 1 },
  cuisiner: { nom: 'Cuisiner', fait: 'cuisine', metier: 'boulanger', ensemble: 1, outil: false, utilite: 2.4 },
  conserver: { nom: 'Fumer et sécher', fait: 'garnit le fumoir ou le séchoir', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.8 },
  arroser: { nom: 'Arroser', fait: 'arrose un champ', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.7 },
  // Premier lot du chapitre 4. Le vrai métier de `fondre` et de `trier` est celui de la fournée ou de la pierre.
  puiser: { nom: 'Puiser de l’eau', fait: 'va remplir la cruche', metier: 'paysan', ensemble: 1, outil: false, utilite: 2.2 },
  extraire: { nom: 'Exploiter un filon', fait: 'frappe le filon', metier: 'mineur', ensemble: 2, outil: true, utilite: 1.4 },
  fondre: { nom: 'Travailler au four', fait: 'mène une fournée', metier: 'fondeur', ensemble: 1, outil: false, utilite: 1.6 },
  effondrer: { nom: 'Faire effondrer la mine', fait: 'fait tomber l’entrée de la mine', metier: 'mineur', ensemble: 2, outil: true, utilite: 1.4 },
  trier: { nom: 'Dégrossir les pierres brutes', fait: 'dégrossit une pierre brute', metier: 'orfevre', ensemble: 1, outil: false, utilite: 1.2 },
  // Chapitre 5.
  faucher_foin: { nom: 'Faucher le foin', fait: 'fauche le foin', metier: 'paysan', ensemble: 2, outil: true, utilite: 1.5 },
  // Les troupeaux. L'éleveur fait tout ; le berger et le boucher aident (`metiers.ts`).
  tondre: { nom: 'Tondre les moutons', fait: 'tond les moutons', metier: 'eleveur', ensemble: 1, outil: false, utilite: 2 },
  boucherie: { nom: 'Mener chez le boucher', fait: 'mène une bête chez le boucher', metier: 'eleveur', ensemble: 1, outil: false, utilite: 1.9 },
  fumer_champ: { nom: 'Fumer un champ', fait: 'répand du fumier', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.4 },
  pailler: { nom: 'Couvrir un champ de paille', fait: 'couvre un champ de paille', metier: 'paysan', ensemble: 2, outil: false, utilite: 2.6 },
  entretenir_maison: { nom: 'Entretenir les maisons', fait: 'entretient une maison', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.3 },
  // Les ateliers de l'élevage. Le vrai métier d'`ouvrager` est celui de l'ouvrage (`RECETTES_FOUR`).
  ouvrager: { nom: 'Tenir un atelier', fait: 'travaille à l’atelier', metier: 'tanneur', ensemble: 1, outil: false, utilite: 1.6 },
  recolter_ruche: { nom: 'Récolter les ruches', fait: 'récolte une ruche', metier: 'apiculteur', ensemble: 1, outil: false, utilite: 1.7 },
  // La chasse. Le chasseur aide (`metiers.ts`) ; n'importe qui peut s'y essayer.
  chasser: { nom: 'Chasser', fait: 'est à la chasse', metier: 'paysan', ensemble: 3, outil: false, utilite: 1.5 },
  equiper: { nom: 'Faire de quoi chasser', fait: 'prépare de quoi chasser', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.6 },
  dresser: { nom: 'Dresser le chien', fait: 'dresse le chien', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.6 },
  botteler: { nom: 'Mettre le foin en bottes', fait: 'met le foin en bottes', metier: 'paysan', ensemble: 2, outil: false, utilite: 1.8 },
  // Les transporteurs (`entrepots.ts`).
  replanter: { nom: 'Replanter', fait: 'replante un arbre', metier: 'jardinier', ensemble: 1, outil: false, utilite: 1 },
  approvisionner: { nom: 'Remplir les dépôts', fait: 'remplit un dépôt', metier: 'transporteur', ensemble: 99, outil: false, utilite: 1 },
  apporter_graines: { nom: 'Apporter les graines', fait: 'porte des graines au champ', metier: 'paysan', ensemble: 1, outil: false, utilite: 1.6 },
};

/** Poids d'une importance réglée par le joueur (jamais, basse, normale, haute). */
export const POIDS_IMPORTANCE = [0, 1, 4, 16] as const;
/** Quand il reste moins de tant de jours de nourriture, récolter et cueillir passent devant : on ne meurt pas de faim devant un champ mûr. */
export const URGENCE_FAIM = { jours: 4, poids: 10 };
/** En dessous de tant de jours de vivres, bêcher, semer et désherber les légumes, qui poussent en dix jours, passe avant un ouvrage de même priorité. Moins que le poids d'une priorité : le joueur garde le dernier mot. */
export const PREVOYANCE = { jours: 12, poids: 3 };
/** Ce qui n'attend pas : moissonner un champ mûr, et semer à temps quand les vivres ne mènent pas au printemps. Plus que le poids d'une mise en priorité (4) : une maison ne se finit pas sur une récolte perdue. */
export const URGENCE_CHAMP = 14;
/** Un lit tout prêt, quand quelqu'un dort par terre : une demi-heure d'ouvrage. Après la maison à monter et le feu qui presse ; et toujours avant un champ (`lePlusUtile`), sauf la moisson de qui n'a plus rien à manger. */
export const URGENCE_LIT = 25;
/** Un lit que l'on bâtit, du bois à la dernière cheville, tant que quelqu'un n'en a pas : avant tout l'ordinaire, mais une moisson mûre (`URGENCE_CHAMP`) ne se perd pas pour lui. */
export const URGENCE_LIT_EN_COURS = 12;
/** À l'heure du coucher, qui n'a pas de lit finit le sien s'il en reste pour tant d'heures au plus, sauf si le sommeil le tient déjà à ce point. */
export const FINIR_SON_LIT = { heures: 1, sommeil: 0.8 };
/** Par temps froid, un feu qui baisse passe avant tout autre ouvrage : on ne gèle pas à côté d'un tas de bois. */
export const URGENCE_FEU = 20;
/** À cette distance (m), un travail paraît deux fois moins utile. */
export const DISTANCE_REFERENCE = 40;

export const ABATTAGE = {
  /** Bûches : `parRayon` × rayon de la couronne (m) à l'échelle de l'arbre, au moins `min`. */
  parRayon: 10.8,
  min: 6,
  // Un arbre donne le triple d'avant, en une fois et demie plus de temps (décision du créateur) : abattre rapporte plus que ramasser des branches.
  heuresParBuche: HEURES_JOURNEE / 12,
  /** Part du travail où l'arbre est encore debout ; ensuite on l'ébranche, puis on le débite. Chacun des trois temps donne un tiers du bois (décision du créateur) : trois temps égaux, pour que le premier bois vienne tôt et qu'aucun ne rapporte plus qu'un autre. */
  debout: 1 / 3,
  ebranche: 2 / 3,
  /** Heures d'abattage dans une journée : mesuré sur huit pays, marche, repas et sommeil déduits. */
  heuresParJour: 12.5,
};
/** Arracher une souche : heures pour un pied d'un mètre de rayon, au moins `min`, et bûches qu'on en tire. */
export const SOUCHE = { heuresParRayon: 5, min: 1.5, bois: 1 };
/** Ce que propose « Ramasser » au pied d'un arbre, d'un rocher ou d'un buisson : ce qu'on rapporte en un voyage. */
export const RAMASSAGE = { bois: 4, pierre: 3, fruits: 4 } as const;
/** La même chose pour ce qu'on prend dans les herbes et au bord de l'eau. */
export const CUEILLETTE = { paille: 10, graines_plants: 5, legumes: 4, osier: 5, argile: 6, sable: 10, sel: 3 } as const;
/** Ce que donnent les herbes que l'on touche. Le roseau et l'herbe sèche couvrent un toit aussi bien que la paille du blé. */
export const SOURCES: Readonly<Record<string, readonly IdGlanage[]>> = { herbes_hautes: ['paille', 'graines_plants'], fougere: ['legumes', 'paille'], roseaux: ['paille', 'osier'] };
/** Ce que donne le sol touché, sans plante dessus. */
export const SOLS_TOUCHES: Readonly<Partial<Record<Sol, readonly IdGlanage[]>>> = { rive: ['argile', 'sable', 'osier'], humide: ['osier', 'paille'], plaine: ['paille', 'graines_plants'], foret: ['legumes'] };
/** Jusqu'où l'on conseille d'aller ramasser (m), et finesse de la recherche. */
export const RECHERCHE = { rayon: 120, pas: 3 };
export const ROCHER = {
  /** Blocs : `parSurface` × rayon². */
  parSurface: 8,
  // Jamais moins que ce qu'on ramasse à son pied.
  min: 4,
  heuresParBloc: HEURES_JOURNEE / 6.5,
  /** Pour le déplacer : heures par bloc, plus par bloc et par mètre. */
  heuresLever: 0.4,
  heuresMetre: 0.06,
};
/** Vingt buissons par jour, comme le devis du modèle. */
export const HEURES_BUISSON = HEURES_JOURNEE / 20;
/** Ce qui se ramasse dans la nature : où, quand, et combien par jour (la journée vaut toujours dix pièces). `quantite` : ce que l'on désigne d'un coup. */
export const GLANAGE = {
  graines_plants: { parJour: 5, quantite: 5, sols: ['plaine', 'coteau', 'foret', 'humide'], saisons: ['printemps', 'ete', 'automne'] },
  // À la main, sans outil et sur les terres de personne : c'est plus lent que d'abattre ou de casser.
  bois: { parJour: 4, quantite: 8, sols: ['foret', 'coteau', 'humide'], saisons: ['printemps', 'ete', 'automne', 'hiver'] },
  pierre: { parJour: 4, quantite: 6, sols: ['coteau', 'rive', 'plaine'], saisons: ['printemps', 'ete', 'automne'] },
  // Baies, noix ; racines, jeunes pousses et champignons.
  fruits: { parJour: 2.5, quantite: 5, sols: ['foret', 'coteau'], saisons: ['ete', 'automne'] },
  legumes: { parJour: 2.5, quantite: 5, sols: ['foret', 'plaine'], saisons: ['printemps', 'automne'] },
  // Herbes sèches, fougères et roseaux. Une botte vaut celle du blé.
  paille: { parJour: 20, quantite: 10, sols: ['plaine', 'humide', 'rive'], saisons: ['printemps', 'ete', 'automne'] },
  osier: { parJour: 10, quantite: 5, sols: ['rive', 'humide'], saisons: ['printemps', 'ete', 'automne', 'hiver'] },
  argile: { parJour: 5, quantite: 5, sols: ['rive'], saisons: ['printemps', 'ete', 'automne'] },
  sable: { parJour: 10, quantite: 10, sols: ['rive'], saisons: ['printemps', 'ete', 'automne', 'hiver'] },
  // Au bord de la mer seulement, là où le soleil l'a laissé en croûte (les gisements de sel de la carte).
  sel: { parJour: 3, quantite: 3, sols: ['rive'], saisons: ['printemps', 'ete', 'automne'] },
} as const satisfies Partial<Record<IdRessource, { parJour: number; quantite: number; sols: readonly Sol[]; saisons: readonly Saison[] }>>;
export type IdGlanage = keyof typeof GLANAGE;

/** Un endroit où l'on a tout ramassé se regarnit après tant de jours ; deux points à moins de `rayon` m sont le même endroit. */
export const REGARNIR = { rayon: 3, jours: { bois: 4, pierre: 8, fruits: 5, legumes: 5, graines_plants: 5, paille: 8, osier: 6, argile: 3, sable: 3, sel: 5 } satisfies Record<IdGlanage, number> };
/** Jours pour qu'une souche soit toute grise (elle reste ensuite telle quelle) et que l'herbe recouvre la terre nue. */
export const REPOUSSE = { souche: 24, terre_nue: 20 };
/** Un tas à terre tient tant de charges, une charge étant ce que quelqu'un porte en un voyage (`CAPACITE_PORTAGE`) ; la suivante commence un tas à côté. Le dessin suit ce nombre. */
export const CHARGES_PAR_TAS = 12;
/** Deux dépôts à moins de `meme` m vont au même tas ; un nouveau tas se pose entre `ecart` et `loin` m du premier, le temps d'un pas. */
export const TAS = { meme: 1.5, ecart: 2, loin: 4.5 };
/** Part perdue chaque jour par la nourriture et la paille laissées à terre. */
export const PERTE_AU_SOL = 0.02;

export interface FicheCulture {
  nom: string;
  /** Saisons où l'on sème. */
  semis: readonly Saison[];
  /** Jours pour mûrir à vitesse 1, et vitesse de chaque saison. */
  jours: number;
  vitesse: Readonly<Record<Saison, number>>;
  /** Graines par m². */
  graines: number;
  /** Heures de travail par m². */
  heures: { becher: number; semer: number; desherber: number; recolter: number };
  /** Récolte par m² sur un sol idéal. Un champ rend la semence du suivant, même sur un sol médiocre. */
  recolte: Partial<Record<'ble' | 'paille' | 'legumes' | 'graines_plants' | 'fourrage' | 'tissu' | 'riz', number>>;
  sols: Readonly<Record<Sol, number>>;
}

/** Les deux cultures de toujours. Toutes les autres : `TOUTES_CULTURES`, dans `cultures.ts`. */
export const CULTURES: Readonly<Record<Extract<IdCulture, 'ble' | 'legumes'>, FicheCulture>> = {
  ble: {
    nom: 'Blé', semis: ['printemps', 'ete'], jours: 18, vitesse: { printemps: 1, ete: 1.1, automne: 0.6, hiver: 0 }, graines: 0.05,
    heures: { becher: 0.14, semer: 0.07, desherber: 0.03, recolter: 0.16 }, recolte: { ble: 0.25, paille: 0.2, graines_plants: 0.075 },
    sols: { plaine: 1, coteau: 0.8, humide: 0.6, foret: 0.7, rive: 0.5, montagne: 0, eau: 0 },
  },
  legumes: {
    nom: 'Légumes', semis: ['printemps', 'ete'], jours: 10, vitesse: { printemps: 1, ete: 1, automne: 0.7, hiver: 0 }, graines: 0.05,
    heures: { becher: 0.25, semer: 0.12, desherber: 0.12, recolter: 0.23 }, recolte: { legumes: 0.45, graines_plants: 0.075 },
    sols: { plaine: 1, coteau: 0.8, humide: 1.1, foret: 0.8, rive: 0.7, montagne: 0, eau: 0 },
  },
};
/**
 * Les oiseaux pillent les champs, de jour et hors de l'hiver : le semis tant de jours après les semailles, puis la récolte mûre.
 * Parts de la récolte perdues sans épouvantail : un dixième environ (décision du créateur) : 6 % sur le semis, 1 % par jour une fois mûr, comme on moissonne en trois ou quatre jours.
 */
export const OISEAUX = { joursSemis: 3, semis: 0.06, mure: 0.01, heuresParJour: 14 };
/** Rayon protégé (m) : un seul suffit pour un champ carré de 400 m². `efficace` : part des pertes évitée dans ce rayon. */
export const EPOUVANTAIL = { type: 'epouvantail', rayon: 15, efficace: 0.9 };
export const CHAMP = {
  /** Mètres carrés de légumes à conseiller par personne, semés au printemps et ressemés en été : de quoi passer l'hiver avec de la marge. */
  parPersonne: 100,
  /** Part de la récolte qui arrive jusqu'à l'assiette, le reste se gâte ou se perd. */
  garde: 0.85,
  /** Au printemps, on ne court pas : tant de jours de vivres, en réserve ou en terre, suffisent à passer à autre chose. */
  printemps: 30,
  min: 4,
  max: 400,
  /** Une personne par tant de mètres carrés, au plus celles de `TRAVAUX` : sur un petit champ, on se marche sur les pieds. */
  parBras: 30,
  /** Jours avant la fin des semis où celui qui en est chargé laisse son autre ouvrage pour le champ. */
  finDeSaison: 4,
  /** Surface cultivée d'un potager posé, en m². */
  potager: 10,
  /** Faute de graines, on sème quand même à partir de cette part de la semence : la récolte est réduite d'autant. */
  clair: 0.5,
  /** Avant de semer, on compte tant de jours de marge avant le gel, et tant d'heures d'ouvrage par jour. */
  marge: 1,
  heuresParJour: 7,
  /** On prépare la terre jusqu'à tant de jours avant la saison des semis. */
  avance: 3,
  /** Mauvaises herbes : pousse par jour, seuil où l'on désherbe, seuil où la récolte souffre et part perdue par jour au plus. */
  herbes: 0.12,
  desherber: 0.4,
  gene: 0.6,
  perte: 0.06,
  /** Jours pendant lesquels une récolte mûre attend sans se perdre. */
  attente: 12,
  /** Gel (0..1) qui tue ce qui n'est pas moissonné, mûr ou non (décision du créateur) ; et jours d'avance pour prévenir. */
  gel: 0.1,
  avertirGel: 6,
};

/** Arbres fruitiers plantés : saison et paniers par an, une fois l'arbre bien installé. */
export const FRUITIERS: Readonly<Record<string, { saison: Saison; paniers: number }>> = {
  pommier: { saison: 'automne', paniers: 3 },
  cerisier: { saison: 'ete', paniers: 2 },
  olivier: { saison: 'automne', paniers: 2 },
};
/** Planté par le joueur, il donne des baies comme un buisson sauvage, mais un an après (`VERGER.jours`). */
export const BUISSON_A_BAIES = 'buisson';
/** Ces plants-là ont un âge : on retient le jour où ils sont en terre (`Simulation.fruitiers`). */
export const aUnAge = (type: string): boolean => type === BUISSON_A_BAIES || Object.hasOwn(FRUITIERS, type);
export const VERGER = { jours: 48, heuresParPanier: HEURES_JOURNEE / 2.5 };

/**
 * Coût de marche par mètre (1 : l'herbe). Eau et montagne ne se traversent pas. La neige épaisse y ajoute six dixièmes hors des
 * sols durs (`RALENTI_NEIGE`) : l'ordre reste sol peint, herbe, champ, forêt, neige, marécage.
 * Les sols peints ont chacun le leur (`marche`, dans `src/donnees/materiaux.ts`) ; `pave` est le plus lent d'entre eux.
 */
export const MARCHE: Readonly<Record<Sol, number>> & { pave: number; champ: number; dedans: number; porte: number; gue: number; glace: number } = {
  plaine: 1, coteau: 1.2, rive: 1.2, foret: 1.5, humide: 2.4, montagne: 0, eau: 0, pave: 0.8, champ: 1.35, dedans: 1,
  // Ouvrir et refermer : le temps de faire tant de mètres.
  porte: 1,
  // Dans l'eau d'un gué, à petits pas.
  gue: 2.5,
  // Sur une rivière gelée, avec prudence ; la neige, s'il y en a, ralentit encore.
  glace: 2,
};
/** Gel (0..1, `Climat.gel`) à partir duquel une rivière porte quelqu'un : le cœur de l'hiver, quand le dessin la montre prise d'une rive à l'autre. Lacs et mer ne portent jamais (décision du créateur). */
export const GEL_PORTEUR = 0.95;
/**
 * Détours (m) que l'on préfère : à un gué (décision du créateur : si un pont est proche, on prend le pont), et à enjamber une clôture basse,
 * ce qui n'arrive que s'il n'y a pas d'autre chemin.
 */
export const DETOUR = { gue: 70, cloture: 40 };
/** Clôtures que l'on peut enjamber faute de mieux. Ni haie, ni palissade, ni grille, ni muret bâti avec l'outil Mur. */
export const CLOTURES_BASSES: ReadonlySet<string> = new Set(['cloture_piquets', 'cloture_tressee', 'muret_pierre']);
