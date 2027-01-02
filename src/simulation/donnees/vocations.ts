import type { Sol } from '../../carte/contrat';
import type { IdMetier } from '../../donnees/metiers';

/**
 * La vocation : ce que chacun fait de lui-même quand personne ne lui demande rien. Aucune logique ici.
 * À l'étape 1, elle mène les gens au bon endroit aux bonnes heures, sans rien produire : l'atelier, l'étal et les jours de marché
 * viendront compléter ces fiches.
 */
export interface FicheVocation {
  /** Où l'on va travailler : le terrain du métier le plus proche, ou autour de chez soi. */
  lieu: readonly Sol[] | 'maison';
  /** « Surveille ses arbres ». */
  fait: string;
  /** Heures du travail (début, fin), entre le lever et le coucher. */
  heures: readonly (readonly [number, number])[];
}
const JOURNEE_ORDINAIRE = [[8, 12], [13.5, 18]] as const;
export const VOCATION_ORDINAIRE: FicheVocation = { lieu: 'maison', fait: 'S’occupe de son ouvrage', heures: JOURNEE_ORDINAIRE };
export const VOCATIONS: Readonly<Partial<Record<IdMetier, FicheVocation>>> = {
  paysan: { lieu: ['plaine', 'coteau'], fait: 'Fait le tour des champs', heures: [[7, 12], [13.5, 19]] },
  bucheron: { lieu: ['foret'], fait: 'Repère les arbres à couper', heures: JOURNEE_ORDINAIRE },
  jardinier: { lieu: ['plaine'], fait: 'Soigne les plantes', heures: JOURNEE_ORDINAIRE },
  pecheur: { lieu: ['rive'], fait: 'Surveille l’eau', heures: [[6, 11], [16, 19]] },
  vannier: { lieu: ['rive', 'humide'], fait: 'Choisit ses osiers', heures: JOURNEE_ORDINAIRE },
  chasseur: { lieu: ['foret'], fait: 'Relève des traces en lisière', heures: [[6, 11], [15, 20]] },
  transporteur: { lieu: 'maison', fait: 'Fait le tour des réserves', heures: [[6.5, 12], [13, 19]] },
  eleveur: { lieu: ['plaine'], fait: 'Cherche de bons prés', heures: [[6.5, 11], [15, 19]] },
};
/** Jusqu'où l'on va chercher le terrain de son métier (m), et temps passé au même endroit (heures). */
export const RAYON_VOCATION = 60;
export const HALTE_VOCATION = 1.5;

/** Portée de voix, en mètres (décision du créateur : il faut l'approcher pour donner un ordre). `mur` : ce qu'il en reste à travers un mur ou une porte. */
export const VOIX = { portee: 18, mur: 0.4 };

/** Sous un ordre, on tient un peu plus longtemps ; mais les besoins passent avant : la nuit, on dort dès qu'on en a besoin (`nuit`), et l'ordre reprend au réveil (`reveil`, de jour ; `reveilNuit`). */
export const SEUILS_ORDRE = { faim: 0.6, sommeil: 0.8, froid: 0.8, repos: 0.92, nuit: 0.5, reveil: 0.45, reveilNuit: 0.1 };
/** Arrivé là où on l'a envoyé, on y reste un moment (heures) avant de reprendre sa vie. */
export const HALTE_ORDRE = 1;
/** Le personnage du joueur, envoyé du doigt : une seconde réelle à ×1 (trois minutes de jeu), puis il reprend ses ordres, ou ce qu'il fait de lui-même. */
export const HALTE_TOUCHER = 3 / 60;
/** Devant l'étal du marchand : à tant de mètres de la place du client, sans mur entre les deux. Il y reste au plus tant d'heures : le temps de choisir, la page Commerce ouverte. */
export const ETAL = { portee: 1.2, halte: 3 };
/** Envoyé auprès de quelqu'un à qui parler, il y reste `HALTE_ORDRE`, tant que l'autre est là (m) : `visiteur`, qui passe (marchand, messager, journalier) ; `tien`, quelqu'un à ta solde ; `babillard`. Pour traiter ou engager, s'il y a de l'eau entre les deux, `detour` : le plus long tour à pied. */
export const PARLER = { visiteur: 5, tien: 2.5, babillard: 3, detour: 9 };
/** Heures pendant lesquelles on explique au joueur pourquoi un ordre n'a pas pu être suivi. */
export const RAPPEL_REFUS = 6;
/**
 * Le babillard (étape 3) : objet du dehors où l'on cloue des avis de travail. Il faut s'y rendre pour clouer, changer ou retirer un avis :
 * le personnage du joueur, ou la personne de confiance qui en a la charge. `zone` : rayon du domaine servi (m) ; chacun va au plus proche.
 */
export const BABILLARD = { type: 'babillard', zone: 60 };
export const ORDRES_MAX = 20;
export const CONSIGNES_MAX = 12;
