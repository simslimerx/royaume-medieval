import type { NomIcone } from './icones';

/** Une jauge de besoin, telle qu'on la lit partout : son nom, son symbole, et ce qu'il en reste (pleine, tout va bien). */
export interface JaugeFiche {
  nom: string;
  icone: NomIcone;
  part: number;
  /** Sa couleur quand tout va bien ; absente : verte. Orange et rouge passent avant. */
  teinte?: 'or';
}
/** Rouge sous le quart, orange jusqu'à la moitié. */
export const tonDeJauge = (part: number): '' | 'gene' | 'mal' => (part < 0.25 ? 'mal' : part <= 0.5 ? 'gene' : '');
/** Les classes d'une jauge : sa couleur à elle, puis son alerte. À la moitié juste, l'estime est ordinaire : rien ne va mal. */
export const classeDeJauge = (j: Pick<JaugeFiche, 'part' | 'teinte'>): string => [j.teinte, j.teinte && j.part === 0.5 ? '' : tonDeJauge(j.part)].filter(Boolean).join(' ');
/** Par pas d'un vingtième, pour ne pas redessiner sans raison. */
export const cran = (x: number): number => Math.round(Math.max(0, Math.min(1, x)) * 20) / 20;

/**
 * Le sommeil et le repos des bras se lisent en une seule jauge, « Fatigue » : la plus basse des deux. La simulation, elle, garde les deux.
 * `dit` : lequel des deux pèse, dès que la jauge est orange.
 */
export function lireFatigue(besoins: { sommeil: number; repos: number }, feminin = false): { part: number; dit?: string } {
  const part = cran(1 - Math.max(besoins.sommeil, besoins.repos));
  return { part, ...(tonDeJauge(part) && { dit: `${feminin ? 'Elle' : 'Il'} a besoin de ${besoins.sommeil >= besoins.repos ? 'dormir' : 'souffler'}.` }) };
}
