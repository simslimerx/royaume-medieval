/** Réglages des prêts (chapitre 5, lot A9, décisions du créateur) et des métiers d'argent (A10). Aucune logique ici. */

export type IdPreteur = 'marchand' | 'suzerain' | 'banquier';
export interface FichePreteur {
  nom: string;
  /** Pièces au plus, tous prêts réunis ; Infinity : ce que vaut la garantie. */
  max: number;
  /** Rang du joueur à partir duquel on peut lui demander. */
  rang: number;
  /** Il répond par lettre, au bout de tant de jours. Absent : tout de suite. */
  lettre?: number;
}
export const PRETEURS: Readonly<Record<IdPreteur, FichePreteur>> = {
  marchand: { nom: 'Le marchand', max: 400, rang: 1 },
  suzerain: { nom: 'Le seigneur du pays', max: 1500, rang: 2, lettre: 3 },
  // Un banquier au village prête sans attendre de lettre.
  banquier: { nom: 'Le banquier', max: Infinity, rang: 3, lettre: 3 },
};
export const PRET = {
  /** Un dixième par an, compté au jour : rendre plus tôt coûte moins. */
  interet: 0.1,
  jours: 48,
  min: 20,
  /** Douze jours de plus contre un vingtième de la somme prêtée ; deux fois au plus par prêt. */
  delai: { jours: 12, part: 0.05, fois: 2 },
  /** Jours avant l'échéance où l'on prévient. */
  rappels: [12, 6, 1],
  /** Heure du dernier jour où l'on fait les comptes. */
  heure: 18,
  /** Qui a dû prendre une garantie ne prête plus pendant tant de jours. */
  rancune: 48,
  /** Ce qui ne se met pas en gage : trop petit pour intéresser un prêteur. */
  gageMin: 25,
  /** Terres proposées en garantie : côtés, du plus grand au plus petit, et combien au plus. */
  terres: { cotes: [24, 16, 10], nombre: 3 },
  /** Meubles proposés, les plus chers d'abord. */
  meubles: 12,
  /** Bijoux proposés de chaque sorte, au plus. */
  bijoux: 5,
} as const;

/** Dettes des familles : elles demandent quand il leur manque de quoi manger. */
export const DETTE = {
  max: 90, min: 30,
  /** Le joueur ne prête qu'une fois bourgeois ; sinon, c'est le marchand. */
  rang: 4,
  /** Jours pour répondre, puis jours avant de redemander. */
  attente: 4, ecart: 24,
  /** Part de la somme rendue à chaque versement (tous les six jours) : en un an environ. */
  part: 1 / 8,
  /** Trop longtemps endettée (jours) : elle vend d'abord un meuble ; tant de jours encore, et elle part. */
  vend: 96, part_: 48,
} as const;

/** Les métiers qui s'allument avec les familles : boutiquier, banquier, barbier. */
export const METIERS_VILLAGE = {
  /** Les prix s'écartent moitié moins de la valeur ; ce que personne ne fait ici, il le fait venir, un cinquième plus cher ; il en garde la moitié. */
  boutiquier: { ecart: 0.5, prix: 1.2, marge: 0.5, stock: 12, familles: 3 },
  /** Bonheur donné à qui habite à moins de tant de mètres ; et l'on guérit plus vite. */
  barbier: { bonheur: 2, portee: 100, guerison: 1.25, familles: 2 },
  banquier: { familles: 3 },
} as const;
