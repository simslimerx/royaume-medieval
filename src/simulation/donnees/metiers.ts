import type { IdMetier } from '../../donnees/metiers';

/**
 * Ce qu'un métier du premier lot du chapitre 4 change à un ouvrage qui existe déjà. À PART des recettes : le métier d'une recette entre dans son
 * prix, on n'y touche jamais. Un métier nouveau est ici, ou marqué `attend` dans `src/donnees/metiers.ts`. Aucune logique ici.
 */
export interface Aide {
  /** Ce qu'il change, après « Il » ou « Elle ». */
  dit: string;
  /** Le même en chiffres, tout court, pour une étiquette : « un tiers plus vite ». */
  chiffre: string;
  /** Combien de fois plus vite il fait les ouvrages de son métier (`ouvragesDe`, `src/simulation/metiers.ts`). Absent : son aide est ailleurs. */
  vitesse?: number;
  /** Métiers voisins que connaît le journalier qui se présente, et son habileté : un couvreur sait la charpente, même s'il est moins bon qu'un charpentier. */
  connait?: Readonly<Partial<Record<IdMetier, number>>>;
}
export const AIDES: Readonly<Partial<Record<IdMetier, Aide>>> = {
  cuisinier: { dit: 'réussit les meilleurs plats, et en tire plus de rations', chiffre: 'un cinquième de rations en plus, au moins' },
  couvreur: { dit: 'couvre et répare les toits plus vite, et ils vieillissent moins', chiffre: 'un tiers plus vite, un quart moins d’usure', vitesse: 4 / 3, connait: { charpentier: 0.9 } },
  // Ces trois-là : `casse` (`donnees/fours.ts`) dit ce qu'un autre qu'eux perd. Leur aide est là, et nulle part ailleurs.
  charbonnier: { dit: 'tire plus de charbon de bois de la même meule', chiffre: '26 paniers au lieu de 20' },
  chaufournier: { dit: 'tire plus de chaux de chaque fournée', chiffre: '8 sacs au lieu de 6' },
  tuilier: { dit: 'tire plus de briques et de tuiles de chaque fournée', chiffre: '12 piles au lieu de 9' },
  terrassier: { dit: 'creuse et remblaie plus vite', chiffre: 'un tiers plus vite', vitesse: 4 / 3 },
  puisatier: { dit: 'creuse deux fois plus vite les puits, d’eau ou de mine', chiffre: 'deux fois plus vite', vitesse: 2, connait: { macon: 0.9, mineur: 0.9 } },
  charretier: { dit: 'charge et décharge plus vite, et en emporte davantage', chiffre: 'deux fois plus vite, une charge de plus' },
  transporteur: { dit: 'remplit tes entrepôts et range tout ce qui traîne, ce qui s’abîme d’abord', chiffre: 'jusqu’à trois sortes de choses par voyage' },
  marechal_ferrant: { dit: 'ferre le cheval, qui va plus vite', chiffre: 'un dixième de temps en moins', connait: { forgeron: 0.9 } },
  charron: { dit: 'fabrique une charrette, et l’araire plus vite', chiffre: 'deux fois plus vite', vitesse: 2, connait: { charpentier: 0.9, menuisier: 0.9 } },
  bourrelier: { dit: 'coud des outres plus grandes et de meilleurs harnais', chiffre: 'outre de 6 gorgées, un quart de fatigue en moins', connait: { tanneur: 0.9 } },
  tonnelier: { dit: 'fait tonneaux, baquets et seaux deux fois plus vite', chiffre: 'deux fois plus vite', vitesse: 2, connait: { menuisier: 0.9 } },
  boucher: { dit: 'tire plus de viande de chaque prise et de chaque bête', chiffre: 'un tiers de viande en plus' },
  berger: { dit: 'soigne et tond moutons et chèvres plus vite', chiffre: 'deux fois plus vite', vitesse: 2, connait: { eleveur: 0.9 } },
  // Les ateliers de l'élevage : comme pour les fours, `casse` dit ce qu'un autre qu'eux perd. Eux seuls les font marcher sans un ordre.
  fromager: { dit: 'fait le fromage tout seul, sans rien perdre du lait', chiffre: '2 fromages au lieu de 1,6', connait: { eleveur: 0.9 } },
  chasseur: { dit: 'revient plus souvent avec une prise, et chasse le petit gibier de lui-même', chiffre: 'un tiers de prises en plus' },
  saunier: { dit: 'sale la viande et le poisson, qui se gardent plus longtemps', chiffre: 'un quart plus longtemps' },
  cordier: { dit: 'fait des collets et des lignes qui durent plus longtemps', chiffre: 'deux fois plus longtemps', vitesse: 4 / 3 },
  fileuse: { dit: 'tire plus de tissu du lin, et file la laine au rouet', chiffre: 'un quart de tissu en plus, 10 pelotes au lieu de 8' },
  herboriste: { dit: 'cueille plus d’herbes, et l’on guérit plus vite', chiffre: 'un tiers d’herbes en plus, guérison un quart plus vite' },
  soigneur: { dit: 'guérit un malade deux fois plus vite', chiffre: 'deux fois plus vite' },
  menestrel: { dit: 'donne plus d’entrain à la fête', chiffre: 'deux fois plus d’entrain' },
  intendant: { dit: 'tient le babillard à ta place et dit ce qui manque', chiffre: 'tous les panneaux tenus' },
  // Ceux que le village fait vivre (`familles-marche.ts`, `prets.ts`).
  barbier: { dit: 'rase et soigne les petites blessures ; les familles à moins de 100 m sont plus contentes', chiffre: '2 points de bonheur, guérison un quart plus vite' },
  boutiquier: { dit: 'tient boutique : les prix du village sont plus doux, et il fait venir ce que personne ne fait ici', chiffre: 'prix deux fois moins loin de la valeur' },
  banquier: { dit: 'prête sans attendre de lettre, jusqu’à la valeur de ta garantie', chiffre: 'réponse tout de suite, au lieu de trois jours' },
  // Il forge aussi bien qu'un forgeron : sans cela, personne ne le laisserait faire de l'acier.
  armurier: { dit: 'forge des outils d’acier et de bronze qui durent plus longtemps', chiffre: 'un quart plus longtemps', connait: { forgeron: 1.05 } },
};

/**
 * Ce que fait un métier d'avant, après « Il » ou « Elle » : une phrase à lire, et rien d'autre (H5, 30 décembre). À PART d'`AIDES` : y être changerait
 * des règles. Le pêcheur n'en a pas : le jeu ne lui donne pas encore d'ouvrage à lui (choix du créateur). Chacune dit ce que le jeu lui donne vraiment à faire (`TRAVAUX`, `RECETTES`, `RECETTES_FOURS`).
 */
export const OUVRAGES: Readonly<Partial<Record<IdMetier, string>>> = {
  paysan: 'bêche, sème, désherbe et moissonne tes champs',
  eleveur: 'soigne tes bêtes et tond les moutons',
  bucheron: 'abat les arbres et arrache les souches',
  vannier: 'tresse paniers, ruches de paille et clôtures d’osier',
  jardinier: 'plante arbres, haies et fleurs, et cultive sous serre',
  apiculteur: 'récolte tes ruches : la cire et le miel',
  carrier: 'casse les rochers pour en tirer la pierre',
  meunier: 'moud ton blé en farine',
  boulanger: 'cuit le pain avec ta farine',
  tanneur: 'fait le cuir avec les peaux, et monte tes trophées de chasse',
  cirier: 'coule les chandelles et les bougies',
  mineur: 'creuse la montagne et en tire le minerai',
  brasseur: 'brasse la bière avec ton blé',
  vigneron: 'taille ta vigne, vendange et presse le vin',
  potier: 'cuit les pots et les jarres d’argile',
  tisserand: 'tisse le lin et la laine',
  tailleur: 'coud les habits, les banderoles et les fanions',
  menuisier: 'scie les planches et fait lits, coffres et tables',
  charpentier: 'bâtit les maisons, les abris et les palissades',
  macon: 'monte fours, puits, âtres et murets de pierre',
  tailleur_pierre: 'taille la pierre pour les cheminées, les fontaines et les statues',
  forgeron: 'forge les clous, les outils et les armes de chasse',
  tapissier: 'fait fauteuils, canapés et tapisseries',
  verrier: 'fond le verre, souffle les bouteilles, et fait les vitraux',
  fondeur: 'fond le métal, et fait lustres et candélabres',
  copiste: 'écrit et relie les livres, et peint les portraits',
  ebeniste: 'fait les beaux meubles : commodes, secrétaires, tables sculptées',
  marbrier: 'fait cheminées, tables et bassins de marbre',
  brodeur: 'brode les fauteuils, les voiles et le beau linge',
  doreur: 'couvre d’or les plus beaux meubles',
  orfevre: 'fait les bijoux, dégrossit les pierres brutes, et travaille l’argent et l’or',
};

/**
 * Ce que l'on gagne à avoir l'un d'eux parmi ses gens, ou à connaître soi-même son métier. Ce sont des chiffres d'homme du métier (habileté 1) :
 * un débutant à 0,5 en donne la moitié. Les vitesses d'ouvrage sont dans `AIDES`.
 */
export const EFFETS = {
  /** Part d'usure en moins, chaque jour, pour les toits. */
  couvreur: 0.25,
  /** Charger et décharger la bête ou la charrette : tant de fois plus vite ; charges d'homme en plus par voyage. */
  charretier: { vitesse: 2, charges: 1 },
  /** Part de temps en moins pour un cheval ferré, monté ou attelé. */
  marechal_ferrant: 0.1,
  /** Part de fatigue en moins pour une bête au travail, et gorgées de l'outre qu'il coud. */
  bourrelier: { fatigue: 0.25, outre: 6 },
  /** Part en plus : viande des prises, tissu du lin, herbes. */
  boucher: 1 / 3,
  fileuse: 1 / 4,
  herboriste: 1 / 3,
  /** Viande et poisson au sel se gardent tant de fois plus longtemps. */
  saunier: 1.25,
  /** Une ligne et un collet durent tant de fois plus longtemps. */
  cordier: 2,
  /** On guérit tant de fois plus vite. L'un et l'autre s'ajoutent. */
  guerison: { herboriste: 1.25, soigneur: 2, barbier: 1.25 },
  /** Entrain d'une fête. */
  menestrel: 2,
  /** Un outil d'acier ou de bronze dure tant de fois plus longtemps. */
  armurier: 1.25,
} as const;

/** Ce que l'on bâtit et qui revient à l'un d'eux : les types des chantiers. Les toits et les fondations se reconnaissent à l'étape. */
export const CHANTIERS_DE: Readonly<Partial<Record<IdMetier, readonly string[]>>> = {
  puisatier: ['puits', 'puits_fortune', 'roche/puits'],
  // Le puits de mine a son échelle.
  cordier: ['roche/puits'],
  charron: ['charrette'],
  tonnelier: ['tonneau', 'baquet', 'bassine', 'seau', 'tonneaux_caisses'],
};
/** Leur ouvrage se compte à leur nom, même fait par quelqu'un d'autre : qui creuse un fossé fait un travail de terrassier. Les autres ne comptent que pour qui sait le métier. */
export const RECONNUS: readonly IdMetier[] = ['cuisinier', 'couvreur', 'terrassier', 'puisatier', 'charron', 'tonnelier', 'armurier', 'charretier', 'chasseur'];

export const CARRIERE = {
  /** Heures d'un même métier à partir desquelles on en est le spécialiste. */
  specialiste: 40,
  /** Habileté de qui change de métier : comme après une leçon. */
  debutant: 0.5,
};
/**
 * Ceux qui servent par leur présence : pas d'ouvrage à eux où prendre la main. Tant qu'ils sont utiles, chaque heure de la journée leur en
 * apprend cette part.
 */
export const PRESENCE = { metiers: ['marechal_ferrant', 'bourrelier', 'saunier', 'cordier', 'herboriste', 'soigneur', 'menestrel', 'intendant'] as readonly IdMetier[], heures: [8, 18] as const, part: 0.25 };
