import type { Cible, EtatJeu, Resultat } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';

export interface OptionsGeste {
  /** Vrai (par défaut) : le geste s'arrête à la limite. Faux : il est refusé dès qu'il la dépasse. */
  bloquer?: boolean;
}

/** Une limite dépassée : une phrase pour le joueur, et l'endroit fautif dans le monde. */
export interface Faute {
  raison: string;
  zone?: Vec[];
}

/** De combien une maison entière a vraiment bougé : tournée de `angle` autour de `pivot`, puis décalée de `d`. */
export interface Mouvement {
  pivot: Vec;
  angle: number;
  d: Vec;
}

/**
 * `Resultat` du contrat, avec des précisions facultatives quand la commande réussit :
 *  - `bloque` : le geste a été arrêté à la limite ; `avis` dit laquelle et `zone` la montre ;
 *  - `autresAvis` : ce qui a changé aussi, du plus au moins important (`avis` n'est jamais qu'une seule phrase) ;
 *  - `mouvement` : entre les commandes du modèle seulement ; il sert aux pancartes et n'en sort pas ;
 *  - `avis` seul : quelque chose a changé en plus (une porte retirée, une maison coupée en deux…).
 */
export type ResultatDetaille =
  | { ok: true; etat: EtatJeu; cible?: Cible; avis?: string; zone?: Vec[]; bloque?: boolean; ouverturesRetirees?: string[]; autresAvis?: string[]; mouvement?: Mouvement }
  | { ok: false; raison: string; zone?: Vec[] };

// Vérifie que tout résultat détaillé reste un Resultat du contrat.
export const commeResultat = (r: ResultatDetaille): Resultat => r;

export const echec = (raison: string, zone?: Vec[]): { ok: false; raison: string; zone?: Vec[] } => (zone?.length ? { ok: false, raison, zone } : { ok: false, raison });
export const refuser = (f: Faute): { ok: false; raison: string; zone?: Vec[] } => echec(f.raison, f.zone);

export const INTROUVABLE = {
  maison: 'Cette maison n’existe plus.',
  piece: 'Cette pièce n’existe plus.',
  meuble: 'Ce meuble n’existe plus.',
  exterieur: 'Cet objet n’existe plus.',
  trace: 'Ce tracé n’existe plus.',
  ouverture: 'Cette porte ou cette fenêtre n’existe plus.',
} as const;
export const POSITION_ILLISIBLE = 'On ne peut rien placer à cet endroit.';

/** En dessous, un geste n'a pas bougé : la commande rend l'état d'origine lui-même (m ou radians). */
export const IMMOBILE = 1e-9;

/** Geste arrêté dès le départ : l'état ne change pas, mais le joueur sait pourquoi. */
export const surPlace = (etat: EtatJeu, cible: Cible | undefined, faute?: Faute | null): ResultatDetaille => ({
  ok: true,
  etat,
  ...(cible && { cible }),
  ...(faute && { avis: faute.raison, bloque: true, ...(faute.zone?.length && { zone: faute.zone }) }),
});

/** Plus grand `t` de 0 à 1 qui reste valable (à la recherche depuis la fin) ; 0 si aucun. */
export function limiter(valable: (t: number) => boolean, pas = 12, finesse = 9): number {
  if (valable(1)) return 1;
  for (let k = pas - 1; k >= 0; k--) {
    if (k > 0 && !valable(k / pas)) continue;
    let bas = k / pas;
    let haut = (k + 1) / pas;
    for (let i = 0; i < finesse; i++) {
      const m = (bas + haut) / 2;
      if (valable(m)) bas = m;
      else haut = m;
    }
    return bas;
  }
  return 0;
}

/**
 * Déplacement le plus proche de `voulu` qui reste valable : on avance tout droit jusqu'à l'obstacle,
 * puis on glisse le long de lui, un axe après l'autre.
 */
export function glisser(voulu: Vec, valable: (d: Vec) => boolean, angle = 0): Vec {
  if (valable(voulu)) return voulu;
  const vers = (de: Vec, a: Vec): Vec => {
    const en = (t: number): Vec => ({ x: de.x + (a.x - de.x) * t, y: de.y + (a.y - de.y) * t });
    return en(limiter((t) => valable(en(t))));
  };
  const u = { x: Math.cos(angle), y: Math.sin(angle) };
  const axes = [u, { x: -u.y, y: u.x }];
  let p = vers({ x: 0, y: 0 }, voulu);
  for (const a of axes) {
    const k = (voulu.x - p.x) * a.x + (voulu.y - p.y) * a.y;
    if (Math.abs(k) > 1e-4) p = vers(p, { x: p.x + a.x * k, y: p.y + a.y * k });
  }
  return p;
}
