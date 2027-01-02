import type { Env } from '../../rendu/contrat';
import { type OptionsEnv, envPourHeure } from '../../rendu/env';

/**
 * Au fond de la mine (−2 et plus bas), ni jour ni nuit : la roche est peinte avec la lueur de ses lampes, et l'écran n'y ajoute rien. Une
 * ombre courte, toujours la même, pose les gens et les tas au sol.
 */
const OMBRE_AU_FOND: Env['ombre'] = { dx: 0.2, dy: 0.28, force: 0.5 };
export const envDuFond = (options?: OptionsEnv): Env => ({ ...envPourHeure(13, options), nuit: 0, ambiance: '#ffffff', ombre: OMBRE_AU_FOND });

/**
 * L'heure telle que le jeu la montre. Même environnement que `envPourHeure`, sauf l'ombre portée : quand le soleil
 * descend elle s'allonge et pâlit, puis il n'y en a plus de toute la nuit. Une ombre de lune, posée sur une herbe déjà
 * sombre, faisait autour des maisons de grands rectangles noirs.
 */
export function envDuJeu(heure: number, options?: OptionsEnv): Env {
  const env = envPourHeure(heure, options);
  const { nuit, ombre } = env;
  if (nuit <= 0) return env;
  const force = ombre.force > 0 ? 0.92 * Math.max(0, 1 - nuit / 0.75) ** 2.2 : 0;
  const reste = Math.max(0.25, 1 - nuit);
  // Le décalage du soleil seul, sans celui de la lune qui s'y mêle.
  const k = (1 + 0.35 * Math.min(1, nuit / 0.75)) / reste;
  return { ...env, ombre: { dx: (ombre.dx - 0.32 * nuit) * k, dy: (ombre.dy - 0.5 * nuit) * k, force } };
}
