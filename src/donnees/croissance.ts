import type { Saison } from '../carte/contrat';

/**
 * Un arbre que le joueur plante naît petit et grossit (décision du créateur : quatre ans, six tailles). Tout ce qui dépend de sa taille est
 * dans cette table ; le calcul est dans `src/modele/croissance.ts`. Les arbres du pays, et ceux plantés avant ce changement, sont adultes.
 */
export interface TailleArbre {
  /** Ce que lit le joueur. */
  nom: string;
  /** Rayon de la couronne et hauteur, en part de l'adulte, quand il atteint cette taille ; il va ensuite doucement vers la suivante. */
  couronne: number;
  /** Bûches, en part de l'adulte. */
  bois: number;
  /** Coupé, il laisse une souche ; plus petit, son pied vient avec lui. */
  souche: boolean;
  /** Fruits, en part de l'adulte ; 0 : pas encore de fleurs non plus. */
  fruits: number;
  /** Un tuteur le tient. */
  tuteur: boolean;
  /** Assez haut pour prendre le vent d'un moulin. */
  vent: boolean;
}

export const TAILLES_ARBRE: readonly TailleArbre[] = [
  // Une pousse ne donne rien : planter puis couper ne doit jamais fabriquer du bois. La part de bois monte plus vite que l'âge : attendre rapporte toujours plus que couper et replanter.
  { nom: 'Pousse', couronne: 0.17, bois: 0, souche: false, fruits: 0, tuteur: true, vent: false },
  { nom: 'Jeune plant', couronne: 0.33, bois: 0.15, souche: false, fruits: 0, tuteur: true, vent: false },
  { nom: 'Petit arbre', couronne: 0.5, bois: 0.3, souche: false, fruits: 0, tuteur: false, vent: true },
  { nom: 'Jeune arbre', couronne: 0.67, bois: 0.5, souche: true, fruits: 1 / 3, tuteur: false, vent: true },
  { nom: 'Bel arbre', couronne: 0.84, bois: 0.75, souche: true, fruits: 2 / 3, tuteur: false, vent: true },
  { nom: 'Arbre adulte', couronne: 1, bois: 1, souche: true, fruits: 1, tuteur: false, vent: true },
];

export const CROISSANCE = {
  /** Années de la plantation à l'âge adulte. */
  annees: 4,
  /** Il dort : ces jours-là ne comptent pas. Quatre ans contiennent toujours quatre hivers. */
  repos: 'hiver' satisfies Saison as Saison,
  /** Branches à son pied la première année, la deuxième, puis jusqu'à l'âge adulte ; adulte, ce que donne tout arbre. */
  branches: [1, 2, 3],
  /** Entre deux tailles, sa couronne s'élargit en tant de petits pas : aucun ne se remarque, et chacun ne coûte qu'une image. */
  crans: 4,
  /** Arracher une pousse : heures de travail. */
  heuresPousse: 0.5,
  /**
   * L'eau. Deux valeurs choisies par la mesure (le créateur l'a demandé) : `jours` et `arbresParSeau`. Allumée avec les cultures et la météo.
   */
  soif: {
    /** La terre garde l'eau tant de jours après la pluie, la neige, l'arrosage ou la plantation ; ensuite il a soif. */
    jours: 3,
    /** Assoiffé, il ne grandit plus que de cette part. Il ne meurt pas et ne rétrécit jamais. */
    vitesse: 0.2,
    /** Même jamais arrosé, il est adulte au bout de tant d'années. */
    anneesAuPire: 6,
    /** Pas encore adulte, il ne porte pas de fruits l'année où il est resté plus de tant de jours assoiffé. */
    sansFruits: 1.5,
    /** Un seau plein arrose tant de jeunes arbres. */
    arbresParSeau: 6,
    /** Sur ordre : après l'arbre demandé, ce qui reste du seau va aux assoiffés à moins de tant de mètres. */
    voisins: 20,
    /** Heures pour verser l'eau à un arbre. */
    heures: 0.08,
    /** Une personne de plus à l'arrosage pour chaque lot de tant d'arbres assoiffés, et jamais plus que cela. */
    arbresParPersonne: 20,
    personnes: 2,
  },
} as const;

/** De quoi dessiner un arbre qui grandit. Absent : adulte, le dessin de toujours. */
export interface JeuneArbre {
  /** 1 à 5, la place dans `TAILLES_ARBRE` plus un. */
  taille: number;
  /** Part de la couronne adulte, 0..1. */
  couronne: number;
  /** Il a trop manqué d'eau cette année : pas de fruits. */
  sansFruits?: true;
}
