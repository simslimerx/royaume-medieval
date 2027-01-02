import type { IdRessource } from '../../donnees/ressources';
import { quantiteEnClair } from '../../economie';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import type { Fiche, LigneFiche } from './fiches';
import { allerA, estUneBache, retirerLeSac, stocks } from './lectures';

/** Le sac du départ, sous le doigt : ce qu'il garde, et le porter ailleurs, dans la maison par exemple. La bâche de la caravane, elle, ne bouge pas. */
const PRES = 0.6;
const sacs = (etat: EtatJeu) => stocks(etat).filter((s) => s.baluchon && !s.porte && !estUneBache(s));
export function sacSous(etat: EtatJeu, p: Vec, tolerance = 0): { sacId: string } | null {
  const d = (s: Vec): number => Math.hypot(s.x - p.x, s.y - p.y);
  const s = sacs(etat).filter((x) => d(x) < PRES + tolerance).sort((a, b) => d(a) - d(b))[0];
  return s ? { sacId: s.id } : null;
}
export const ouEstLeSac = (etat: EtatJeu, id: string): Vec | null => stocks(etat).find((s) => s.id === id) ?? null;

export function ficheSac(etat: EtatJeu, id: string): Fiche | null {
  const s = sacs(etat).find((x) => x.id === id);
  if (!s) return null;
  const contenu = (Object.entries(s.contenu) as [IdRessource, number][]).filter(([, q]) => q >= 0.05);
  const essai = contenu.length ? null : retirerLeSac(etat, id);
  const replier: LigneFiche[] = !essai ? [] : [{
    id: 'sac-retirer', nom: 'Replier le sac', bouton: 'Replier', sorte: essai.ok ? 'proposee' : 'refusee',
    detail: essai.ok ? 'Il est vide, et tu as un vrai rangement.' : essai.raison, ...(essai.ok && { ordre: (e: EtatJeu) => retirerLeSac(e, id) }),
  }];
  return {
    titre: 'Sac du départ',
    infos: contenu.length ? contenu.map(([r, q]) => ({ ressource: r, texte: quantiteEnClair(r, Math.round(q * 10) / 10) })) : [{ texte: 'Il est vide. Tu peux y remettre des vivres et des graines : ils y restent au sec.' }],
    lignes: [
      { id: 'sac-deplacer', nom: 'Déplacer le sac', bouton: 'Déplacer', detail: 'Touche ensuite l’endroit, dehors ou dans ta maison. Il le porte d’un seul voyage, avec tout ce qu’il contient.', sorte: 'proposee', geste: 'pointer' },
      ...replier,
      { id: 'ici', nom: 'Aller à côté', bouton: 'Y aller', detail: 'Tes vivres et tes graines y restent au sec.', sorte: 'proposee', ordre: (e) => allerA(e, { x: s.x, y: s.y }) },
    ],
  };
}
