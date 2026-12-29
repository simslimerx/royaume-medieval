import { type Case, type ResultatDetaille, casesPinceauSol, contourCible, contourMaison, partieAuSec } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import { creuseSous, eauxCreusees, ponterCanal, terrassementActif, terrassements } from './lectures';

/** Ce que l'on a creusé, face à ce que l'on bâtit ou peint par-dessus : le modèle, lui, ne connaît que l'eau de la carte. */
const INTERDIT = 'Un canal ou un fossé passe ici.';
/** La phrase, si une chose nouvelle ou déplacée se trouve sur un canal ou un fossé. */
export function surCreuse(avant: EtatJeu, apres: EtatJeu): { raison: string; zone: Vec[] } | null {
  if (!terrassementActif(apres) || (avant.maisons === apres.maisons && avant.exterieurs === apres.exterieurs)) return null;
  const e = eauxCreusees(apres);
  if (!e.canaux.length && !e.fosses.length) return null;
  const contours = [
    ...(avant.maisons === apres.maisons ? [] : apres.maisons.filter((m) => !avant.maisons.includes(m)).flatMap((m) => contourMaison(m))),
    ...(avant.exterieurs === apres.exterieurs ? [] : apres.exterieurs.filter((x) => !avant.exterieurs.includes(x)).map((x) => partieAuSec(x) ?? contourCible(apres, { genre: 'exterieur', exterieurId: x.id })?.points ?? [])),
  ];
  const zone = contours.find((k) => creuseSous(apres, k).length);
  return zone ? { raison: INTERDIT, zone: [...zone] } : null;
}
export function refuserCreux(avant: EtatJeu, r: ResultatDetaille): ResultatDetaille {
  const non = r.ok ? surCreuse(avant, r.etat) : null;
  return non ? { ok: false, ...non } : r;
}
/** Un trait de sol qui passe sur un canal ou un fossé : le pont d'abord. Null : rien de creusé dessous. */
export function ponter(etat: EtatJeu, a: Vec, b: Vec, sol: string, largeur: number): ResultatDetaille | null {
  if (!terrassementActif(etat)) return null;
  const e = eauxCreusees(etat);
  if (!e.canaux.length && !e.fosses.length) return null;
  const creux = new Set([...e.canaux, ...e.fosses].map((c) => `${c.x},${c.y}`));
  return casesPinceauSol(etat, [a, b], largeur).some((c) => creux.has(`${Math.floor(c.x / 2)},${Math.floor(c.y / 2)}`)) ? ponterCanal(etat, a, b, { sol, largeur }) : null;
}
/** Ce qui est creusé, comblé ou tracé sous ce point, et le tracé en cours. */
export function creuxSous(etat: EtatJeu, p: Vec): { nom: string; projetId?: string; ou?: string } | null {
  if (!terrassementActif(etat)) return null;
  const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
  const la = (l: readonly { x: number; y: number }[]): boolean => l.some((c) => c.x === x && c.y === y);
  const projet = etat.simulation!.terrassement!.projets.find((q) => la(q.cases));
  if (projet) return { nom: terrassements(etat).find((t) => t.id === projet.id)?.nom ?? 'Tracé', projetId: projet.id };
  const e = eauxCreusees(etat);
  return la(e.canaux) ? { nom: 'Canal' } : la(e.fosses) ? { nom: 'Fossé' } : la(e.remblais) ? { nom: 'Remblai' } : null;
}
export type { Case };
