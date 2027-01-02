import { type IdRessource, RESSOURCES } from '../../donnees/ressources';
import { quantiteEnClair } from '../../economie';
import { pieceSous } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import type { Fiche, LigneFiche } from './fiches';
import { type VueStock, ID_JOUEUR, allerA, annulerOrdres, estCouverte, gens, ordonner, stocks } from './lectures';
import { ligneScier } from './scier';
import { ligneRanger } from './vivres';

/**
 * Un tas posé à terre : des paniers de légumes, des bûches, des pierres. Il passe devant ce qui est dessous (champ, enclos, chantier, plancher),
 * dont les travaux suivent dans le même menu. Le sac du départ a sa propre fiche (`sac.ts`).
 */

/** Le dessin d'un tas tient dans ce rayon (m). */
const RAYON = 0.6;
const estUnTas = (s: VueStock): boolean => s.genre === 'sol' && !s.baluchon && !s.porte;
const contenuDe = (s: VueStock): [IdRessource, number][] => (Object.entries(s.contenu) as [IdRessource, number][]).filter(([, q]) => q >= 0.05).sort((a, b) => b[1] - a[1]);

export interface TasTouche { tasId: string; loin: number }
/** Le tas le plus proche du doigt, et sa distance. `ouverts` : les maisons dont on voit le sol ; `etage` : celui que l'on regarde sous la roche. */
export function tasSous(etat: EtatJeu, p: Vec, tolerance: number, ouverts: readonly string[], etage?: number): TasTouche | null {
  const [t] = stocks(etat).map((s) => ({ s, loin: Math.hypot(s.x - p.x, s.y - p.y) }))
    .filter(({ s, loin }) => loin < RAYON + tolerance && estUnTas(s) && s.etage === etage && contenuDe(s).length > 0).sort((a, b) => a.loin - b.loin);
  if (!t) return null;
  // Sous un toit fermé, on ne le voit pas.
  const maison = etage === undefined ? pieceSous(etat, t.s)?.maison : undefined;
  return maison && estCouverte(etat, maison) && !ouverts.includes(maison.id) ? null : { tasId: t.s.id, loin: t.loin };
}
/** Le doigt est sur le dessin même du tas, et pas seulement tout près. */
export const enPlein = (t: TasTouche): boolean => t.loin < RAYON;
export const ouEstLeTas = (etat: EtatJeu, id: string): Vec | null => stocks(etat).find((s) => s.id === id) ?? null;

export function ficheTas(etat: EtatJeu, id: string): Fiche | null {
  const s = stocks(etat).find((x) => x.id === id && estUnTas(x));
  const contenu = s ? contenuDe(s) : [];
  if (!s || !contenu.length) return null;
  const commun = { id: 'tas-ranger', nom: 'Ranger ce tas', bouton: 'Ranger' };
  const enRoute = gens(etat).find((g) => g.id === ID_JOUEUR)?.ordres.some((o) => o.genre === 'porter' && o.de === id);
  const porter = (ressource: IdRessource) => ({ genre: 'porter' as const, ressource, de: id });
  const premier = contenu[0]![0];
  const essai = ordonner(etat, ID_JOUEUR, porter(premier));
  const ranger: LigneFiche = enRoute ? { ...commun, bouton: 'Arrêter', sorte: 'demandee', detail: 'Il s’en charge.', ordre: (e) => annulerOrdres(e, ID_JOUEUR) }
    : !essai.ok ? { ...commun, sorte: 'refusee', demande: porter(premier), detail: essai.raison }
    : {
      ...commun, sorte: 'proposee', detail: 'Il le porte dans une réserve, en plusieurs voyages s’il le faut.', donne: premier, demande: porter(premier), dit: () => 'Il va le ranger.',
      // Un tas mêlé : une chose après l'autre.
      ordre: (e) => contenu.slice(1).reduce((r, [q]) => { const suite = r.ok ? ordonner(r.etat, ID_JOUEUR, porter(q), { file: true }) : r; return suite.ok ? suite : r; }, ordonner(e, ID_JOUEUR, porter(premier))),
    };
  return {
    titre: contenu.length > 1 ? 'Tas posé à terre' : `${RESSOURCES[premier].nom}, à terre`, details: null,
    infos: contenu.map(([ressource, q]) => ({ ressource, texte: q < 1 ? `${RESSOURCES[ressource].nom} : moins de 1` : quantiteEnClair(ressource, Math.floor(q)) })),
    lignes: [ranger, ...((s.contenu.bois ?? 0) >= 1 ? [ligneScier(id)] : []), ...ligneRanger(etat), { id: 'ici', nom: 'Aller à côté', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee', ordre: (e) => allerA(e, { x: s.x, y: s.y }) }],
  };
}

/** Les lignes de ce qui est dessous portent cette marque : deux choses peuvent avoir une ligne du même nom. */
const MARQUE = '~';
export const estDessous = (id: string): boolean => id.startsWith(MARQUE);
/** L'identifiant tel que sa propre fiche le connaît. */
export const sansMarque = (id: string): string => (estDessous(id) ? id.slice(MARQUE.length) : id);
/** Deux choses l'une sur l'autre : ce qui est posé dessus d'abord, puis la terre dessous, sous son titre. Toucher ce titre ouvre son menu à elle. */
export function superposer(dessus: Fiche, dessous: Fiche | null, cible: NonNullable<LigneFiche['vers']>): Fiche {
  if (!dessous) return dessus;
  const la = new Set(dessus.lignes.map((l) => l.id));
  return {
    ...dessus,
    lignes: [...dessus.lignes, { id: `${MARQUE}titre`, nom: dessous.titre, bouton: 'Voir', detail: 'Tout ce que l’on peut y faire.', sorte: 'proposee', section: dessous.avance ?? true, vers: cible }, ...dessous.lignes.filter((l) => !la.has(l.id)).map((l) => ({ ...l, id: `${MARQUE}${l.id}` }))],
  };
}
