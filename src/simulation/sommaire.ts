/**
 * Le sommaire d'un employé : une couleur et une phrase pour chaque tâche de sa liste. La couleur ne parle jamais seule. Des règles pures : `travaux.ts` dira
 * les faits, `gens.ts` (l'interface) les peindra. Décisions : `docs/DECISIONS-EMPLOYES-ZONES.md`.
 */
export type Couleur = 'vert' | 'bleu' | 'jaune' | 'rouge' | 'gris';
export interface Fait {
  /** Pourquoi elle attend, ou ce qu'il y fait. Vide : la phrase ordinaire de sa couleur. */
  phrase: string;
  possible: boolean;
  /** Impossible maintenant, mais quelqu'un s'en charge (on coupe le bois qui manque) : on patiente, sans alerte. */
  viendra?: boolean;
  /** Rien à y faire : il y en a assez, ou c'est l'hiver. */
  repos?: boolean;
}
export interface Pastille {
  couleur: Couleur;
  phrase: string;
}
const ORDINAIRE: Readonly<Record<Couleur, string>> = { vert: 'En ce moment', bleu: 'Attend son tour', jaune: 'Attend quelque chose', rouge: 'Impossible pour le moment', gris: 'Il y en a assez' };

/** `enCours` : le rang de la tâche qu'il fait en ce moment ; null s'il fait autre chose. */
export const couleurs = (faits: readonly Fait[], enCours: number | null): Pastille[] =>
  faits.map((f, i) => {
    const couleur: Couleur = i === enCours ? 'vert' : f.repos ? 'gris' : f.possible ? 'bleu' : f.viendra ? 'jaune' : 'rouge';
    return { couleur, phrase: f.phrase || ORDINAIRE[couleur] };
  });
