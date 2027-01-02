import type { Vec } from '../rendu/contrat';
import { creerAlea } from '../rendu/alea';

/** Replanter après une coupe : « à la même endroit ou autour », jamais en ligne. Une règle pure ; elle sera appelée par la tâche « Replanter ». */
export const REPLANTER = {
  /** Au plus loin de l'arbre coupé (m). */
  autour: 4,
  /** Entre deux troncs, au moins (m). */
  ecart: 2.2,
  /** Endroits essayés avant de renoncer. */
  essais: 24,
  /** Heures pour mettre un jeune arbre en terre. */
  heures: 1,
} as const;

/**
 * Où mettre le jeune arbre. `libre` : rien n'y est posé ni bâti, c'est de l'herbe à soi, et dans la zone de travail. `graine` : toujours le même tirage pour
 * le même arbre coupé. La souche occupe encore le pied : `pied` n'est donc repris que si `libre` le permet. Null : pas de place, on passe à un autre.
 */
export function ouReplanter(pied: Vec, troncs: readonly Vec[], libre: (p: Vec) => boolean, graine: number): Vec | null {
  const a = creerAlea(graine);
  for (let i = 0; i < REPLANTER.essais; i++) {
    const angle = a.suivant() * Math.PI * 2;
    // La racine étale les tirages sur tout le disque, au lieu de les serrer au milieu.
    const d = Math.sqrt(a.suivant()) * REPLANTER.autour;
    const p = { x: Math.round((pied.x + Math.cos(angle) * d) * 100) / 100, y: Math.round((pied.y + Math.sin(angle) * d) * 100) / 100 };
    if (libre(p) && troncs.every((t) => Math.hypot(t.x - p.x, t.y - p.y) >= REPLANTER.ecart)) return p;
  }
  return null;
}
