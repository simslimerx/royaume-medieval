import { COUCHER, LEVER } from '../../rendu/env';

/** Les lumières que l'on porte ou que l'on pose : les nombres choisis par le créateur (`docs/DECISIONS-MAISONS.md`, tours 10 et 11). */
export interface QualiteLanterne {
  readonly nom: string;
  /** Combien de nuits elle brûle. */
  readonly nuits: number;
  /** Jusqu'où elle éclaire celui qui la porte (m). */
  readonly portee: number;
}
/** Par richesse (`MeublePose.richesse`) : 0 simple, 1 bonne, 2 belle, 3 superbe. */
export const LANTERNES: readonly QualiteLanterne[] = [{ nom: 'Simple', nuits: 1, portee: 2.8 }, { nom: 'Bonne', nuits: 2, portee: 3.4 }, { nom: 'Belle', nuits: 4, portee: 4.1 }, { nom: 'Superbe', nuits: 7, portee: 5 }];
/** Portée à la main, une torche dure une demi-nuit. Posée, elle brûle comme toujours. */
export const TORCHE = { nuits: 0.5, portee: 2.4 } as const;
/** Une nuit, en heures. */
export const HEURES_NUIT = 24 - COUCHER + LEVER;
/** Ce qu'il faut pour que chacune reparte. */
export const REGARNIR = { lanterne: { bougies: 1 }, torche: { paille: 1 } } as const;
/** Les bougies que l'on porte sur soi pour sa lanterne ; on retourne en chercher quand il n'en reste que `retour`. */
export const BOUGIES_SUR_SOI = { plein: 5, retour: 1 } as const;
/** Sous terre et sans lumière : on voit à ses pieds (m), et l'on marche et travaille à cette part de son allure. Jamais zéro : un manque ralentit, ne bloque pas. */
export const DANS_LE_NOIR = { portee: 0.9, marche: 0.5, ouvrage: 0.5 } as const;
