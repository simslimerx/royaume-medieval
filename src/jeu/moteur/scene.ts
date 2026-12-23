import type { ObjetScene } from '../../rendu/contrat';
import { creerExterieur, creerTrace } from '../../rendu/exterieur';
import { creerMaison } from '../../rendu/maison';
import { creerMeuble } from '../../rendu/meubles';
import { placer } from '../../rendu/volume';
import type { EtatJeu } from '../contrat';
import { objetSol } from './atelier';
import { repartir } from './placement';
import { poseTrace } from './sujets';

/**
 * L'état du jeu sous forme d'objets pour `rendreScene` : le rendu de RÉFÉRENCE, lent mais exact.
 * Sert au banc d'essai (comparaison) et de secours si WebGL 2 manque.
 */
export function sceneReference(etat: EtatJeu, opaciteToit: (maisonId: string) => number): ObjetScene[] {
  const { places } = repartir(etat);
  const { largeur, hauteur, graine } = etat.terrain;
  const objets: ObjetScene[] = [objetSol(largeur, hauteur, graine)];
  for (const plan of etat.maisons) {
    const dedans = places.filter((p) => p.maison === plan);
    const meubles: Record<string, ObjetScene[]> = {};
    for (const p of dedans) if (p.pieceId) (meubles[p.pieceId] ??= []).push(...creerMeuble(p.meuble.type, p.meuble.x, p.meuble.y, p.meuble.angle, p.meuble));
    const cheminees = dedans.filter((p) => p.meuble.type === 'atre_pierre').map(({ meuble: m }) => ({ x: m.x - Math.sin(m.angle) * 0.2, y: m.y + Math.cos(m.angle) * 0.2, fume: true }));
    objets.push(...creerMaison(plan, { opaciteToit: opaciteToit(plan.id), piecesEclairees: plan.pieces.map((p) => p.id), meubles, cheminees }));
  }
  for (const p of places) if (!p.pieceId) objets.push(...creerMeuble(p.meuble.type, p.x, p.y, p.angle, p.meuble));
  for (const e of etat.exterieurs) objets.push(...creerExterieur(e.type, e.x, e.y, e.angle, { graine: e.graine, modele: e.modele, echelle: e.echelle }));
  for (const t of etat.traces) {
    const pose = poseTrace(t);
    if (pose.sujet.genre === 'trace') objets.push(...creerTrace(t.type, pose.sujet.trace, { graine: t.graine, modele: t.modele, ferme: t.ferme }).map((o) => placer(o, pose.x, pose.y)));
  }
  return objets;
}
