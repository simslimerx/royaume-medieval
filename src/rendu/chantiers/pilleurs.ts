import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { type EspecePilleur, PILLEURS, dessinerPilleur, ombrePilleur } from '../nature/animaux';
import { POSE_REPOS, type PositionAnimal } from '../nature/deplacement';
import { rampe } from '../nature/outils';
import { placer } from '../volume';
import { borner } from './outils';

/** Les oiseaux qui picorent un champ semé : posés, à sautiller d'un grain à l'autre, puis envolés quand on les chasse. */

export { type EspecePilleur, PILLEURS } from '../nature/animaux';

export interface OptionsPilleurs {
  /** Corneilles (défaut) ou moineaux. */
  espece?: EspecePilleur;
  /** Combien sont là : 5 par défaut. */
  nombre?: number;
  /** Ce qu'ils mangent (`Pillage.quoi`) : sur du blé mûr, ils se tiennent au-dessus des épis. */
  quoi?: 'semis' | 'mure';
  /** 0..1 : 0 = posés (défaut), 1 = partis. À faire monter en deux secondes environ. */
  envol?: number;
  /** 0..1 : 1 = posés (défaut), 0 = encore au loin. Le même vol, à l'endroit, pour se poser. */
  arrivee?: number;
}

/** Où est l'oiseau n° `i`, et que fait-il ? Fonction pure du temps (s), comme `positionAnimal`. `ou` : milieux des cases à piller (`Pillage.ou`). */
export function positionPilleur(ou: readonly Vec[], graine: number, i: number, tempsS: number, o: OptionsPilleurs = {}): PositionAnimal {
  const espece = o.espece ?? 'corneille';
  const h = (k: number, n = 0): number => hacher(graine, i, k, n);
  const c = ou[Math.floor(h(1) * ou.length)] ?? { x: 0, y: 0 };
  const duree = 2.6 + 2.4 * h(2);
  const T = tempsS / duree + h(3) * 50;
  const k = Math.floor(T);
  const u = T - k;
  // Il reste dans son coin du champ, à moins d'un mètre et demi de sa case.
  const lieu = (n: number): Vec => ({ x: c.x + (h(4, n) - 0.5) * 1.9, y: c.y + (h(5, n) - 0.5) * 1.9 });
  const [a, b, d] = [lieu(k), lieu(k + 1), lieu(k + 2)];
  const saut = 0.34;
  const m = rampe(0, saut, u);
  const marche = u < saut ? 1 : 0;
  const cap = (p: Vec, q: Vec): number => Math.atan2(q.y - p.y, q.x - p.x);
  // Après son trajet, il se tourne peu à peu vers le suivant.
  const [c0, c1] = [cap(a, b), cap(b, d)];
  const ecart = Math.atan2(Math.sin(c1 - c0), Math.cos(c1 - c0));
  const angle = c0 + ecart * rampe(0.75, 1, u);
  const bonds = 4;
  const pose = {
    ...POSE_REPOS, t: tempsS + h(6) * 9, marche, phase: u * 6,
    altitude: marche ? Math.abs(Math.sin((u / saut) * bonds * Math.PI)) * (espece === 'moineau' ? 0.05 : 0.04) : 0,
    // Trois coups de bec, un regard autour.
    broute: marche ? 0 : Math.max(0, Math.sin(((u - saut) / (1 - saut)) * Math.PI * 6)) * (u < 0.86 ? 1 : 0),
    regard: marche ? 0 : 0.5 * Math.sin(T * 9 + i) * rampe(0.8, 0.9, u),
  };
  const ici = { x: a.x + (b.x - a.x) * m, y: a.y + (b.y - a.y) * m };
  const vers = borner(o.envol ?? 0);
  const loin = Math.max(vers, 1 - borner(o.arrivee ?? 1));
  if (loin <= 0) return { ...ici, angle, pose };
  // Chacun part à son instant, et tous à peu près du même côté.
  const e = rampe(0.12 * h(7), 1, loin);
  const cote = hacher(graine, 71) * 6.283 + (h(8) - 0.5) * 0.9;
  const dist = 17 * e ** 1.4;
  const vol = rampe(0, 0.1, e);
  const cap2 = cote + (vers < loin ? Math.PI : 0);
  const tourne = Math.atan2(Math.sin(cap2 - angle), Math.cos(cap2 - angle));
  return {
    x: ici.x + Math.cos(cote) * dist, y: ici.y + Math.sin(cote) * dist, angle: angle + tourne * vol,
    pose: { ...pose, marche: 0, broute: pose.broute * (1 - vol), regard: 0, vol, altitude: 0.15 * vol + 4 * e },
  };
}

/** Toute la bande à l'instant `tempsS`, dans le monde, à repeindre à chaque image. Vide quand elle est partie. */
export function creerPilleurs(ou: readonly Vec[], graine: number, tempsS: number, o: OptionsPilleurs = {}): ObjetScene[] {
  if (!ou.length || (o.envol ?? 0) >= 1 || (o.arrivee ?? 1) <= 0) return [];
  const espece = o.espece ?? 'corneille';
  return Array.from({ length: Math.max(0, Math.round(o.nombre ?? 5)) }, (_, i) => {
    const { x, y, angle, pose } = positionPilleur(ou, graine, i, tempsS, o);
    return placer({
      couche: pose.altitude > 0.6 ? 'toit' : o.quoi === 'mure' ? 'exterieurHaut' : 'exterieurBas',
      dessiner: (ctx, env) => dessinerPilleur(ctx, espece, pose, env, graine + i * 7),
      dessinerOmbre: (ctx, env) => ombrePilleur(ctx, espece, pose, env),
    }, x, y, angle);
  });
}
