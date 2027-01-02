import { sorteRiche } from '../donnees/richesses-meubles';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { pieceSous, poseMonde, tailleMeuble } from './etat';

/** La poulie (mise à jour des maisons) s'accroche à un mur, DEHORS : son dos touche la maison qu'elle sert. */
export const estPoulie = (m: Pick<MeublePose, 'type'>): boolean => sorteRiche(m.type)?.famille === 'poulie';
/** Un peu derrière son dos, de l'autre côté du mur (m). */
const DERRIERE = 0.45;
const derriere = (p: Vec & { angle: number }, h: number): Vec => ({ x: p.x + Math.sin(p.angle) * (h / 2 + DERRIERE), y: p.y - Math.cos(p.angle) * (h / 2 + DERRIERE) });
/** Posée là, est-elle bien dehors, contre le mur d'une maison ? La phrase à dire sinon. */
export function genePoulie(etat: EtatJeu, m: Pick<MeublePose, 'type' | 'l' | 'h'>, p: Vec & { angle: number }): string | null {
  return pieceSous(etat, p) || !pieceSous(etat, derriere(p, tailleMeuble(m).h)) ? 'La poulie s’accroche dehors, au mur d’une maison.' : null;
}
/** La maison qu'elle sert ; null : son mur n'est plus là. */
export const maisonDeLaPoulie = (etat: EtatJeu, m: MeublePose): string | null => pieceSous(etat, derriere(poseMonde(etat, m), tailleMeuble(m).h))?.maison.id ?? null;
