/** Le vin à table, au tonneau et à la fête (chapitre 6). Aucune logique ici. Tout se compte en tonnelets ; un verre en vaut un vingtième (`CUISINE.verre`). */

export const VIN = {
  /** Le vin que l'on garde prend cette part de sa valeur chaque année, jusqu'à `max` en plus. Seulement là où il se bonifie (`LIEUX_DU_VIN`). */
  parAn: 0.1,
  max: 1,
  /** Millésimes dont on se souvient, au plus ; les deux plus vieux se mêlent ensuite. */
  millesimes: 24,

  /** Un verre au repas, pour qui en a un tonneau à cette distance (m) : une fois tous les tant de jours, selon l'aisance de la maison (1 à 6 : autant l'avoir que le rang). Un ouvrier en boit comme on boit un cran plus bas. */
  portee: 40,
  tousLes: [6, 4, 3, 2, 1, 1],
  ouvrier: 8,
  /** Un enfant n'en boit pas. */
  age: 15,
  /** Entrain d'un verre ordinaire ; un vin deux fois meilleur en donne moitié plus. */
  entrain: 0.03,
  meilleur: 0.5,

  /** En manquer : à partir de cette aisance, seulement qui en avait l'habitude, après tant de verres manqués et tant de jours au moins. Un peu d'entrain en moins chaque jour, jamais sous `plancher`. */
  manque: { aisance: 4, verres: 3, jours: 4, entrain: 0.02, plancher: 0.5 },
  /** Tant de jours sans vin, et l'on n'y pense plus. */
  oubli: 48,

  /** Part de la soif que chasse un verre, quand l'eau manque ou à table. L'eau, elle, la chasse toute. */
  soif: 0.5,
  /** Tant de verres sans une goutte d'eau, et l'on a la tête lourde : cette part d'ouvrage en moins jusqu'à la prochaine eau. La santé n'en souffre pas. */
  lourd: { verres: 3, ouvrage: 0.1 },

  /** À la fête, si le joueur le choisit : tonnelets par convive (deux verres), et combien de fois plus d'entrain avec le vin du tonneau, puis avec les bouteilles. Pas assez pour tous : on n'en sert pas. */
  fete: { parTete: 0.1, ordinaire: 1.5, meilleur: 2 },

  /** En bouteilles (décision du créateur) : tant de bouteilles par tonnelet ; le vin y prend de l'âge tant de fois plus vite, jusqu'à `max` de sa valeur en plus. */
  bouteille: { parTonnelet: 4, vitesse: 2, max: 2 },

  /** Ce qu'en apporte le marchand, à son premier passage de chaque saison, à qui a de la vigne plantée et s'y est mis (`seMetAuVin`). */
  marchand: 4,
} as const;

/**
 * Où le vin se bonifie, et à quelle vitesse : 1, l'ordinaire. Une cave du chapitre 6 s'ajoute ici, avec un nombre plus grand. Une bouteille couchée là vieillit `VIN.bouteille.vitesse` fois plus vite ; le tonneau n'en prend pas.
 * Ailleurs (par terre, dans les bras, dans une caisse), il ne gagne rien.
 */
export const LIEUX_DU_VIN: Readonly<Record<string, number>> = { tonneau: 1, tonneau_gros: 1, tonneau_robinet: 1, casier_vin: 1, cellier: 1, cave_voutee: 1 };

/** Les familles du village. */
export const VIN_FAMILLES = {
  /** Ce qu'une personne en achète en un an, au prix du catalogue, selon le degré de sa maison (1 à 30). En dessous du premier : rien. */
  courses: [[10, 6], [13, 12], [16, 24], [20, 36]] as readonly (readonly [degre: number, pieces: number])[],
  /** Du vin acheté depuis moins de tant de jours : contents. À partir de ce degré, il leur manque ensuite, jusqu'à ce qu'ils l'oublient. */
  jours: 24,
  oubli: 72,
  degre: 13,
  bonheur: 3,
  /** Le manque ne les fait jamais descendre sous ce bonheur : personne ne s'en va faute de vin. */
  plancher: 40,
} as const;
