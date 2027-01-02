import { solEn } from '../carte/lecture';
import { CROISSANCE } from '../donnees/croissance';
import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import { carteDe, constructible, estAMoi, estBuisson, estDecouvert, sauvageDe } from '../modele';
import { type Croissance, ageDe, croissanceDe } from '../modele/croissance';
import { rayonCouronne, rayonSauvage } from '../modele/monde';
import { rayonPied, rayonTotal } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import type { EndroitRamasse, Priorite, Tache } from './contrat';
import { estFait } from './bati';
import { entameDe } from './entames';
import { PROSPECTION } from './donnees/montagne';
import { lieuDeSonde } from './montagne';
import { AVEC_ARTICLE } from './donnees/ressources';
import { ABATTAGE, CUEILLETTE, GLANAGE, HEURES_BUISSON, HEURES_JOURNEE, type IdGlanage, RAMASSAGE, REGARNIR, ROCHER, SOUCHE } from './donnees/travaux';
import { MINUTES_JOUR, type Monde, nouvelId, remplacer, retirer, ajouterA } from './monde';
import { type AuPied, idDuPied, piedDe, piedsPres, selIci, sourcesDe } from './lieux';
import { preparerNature } from './nature';
import { fauteDestination } from './travaux';

/** Désigner une chose : vérifier qu'elle peut l'être, chiffrer le travail et ce qu'il donnera, l'ajouter à la liste. */

export type Designation =
  | { genre: 'abattre'; sauvageId: string }
  | { genre: 'abattre'; exterieurId: string }
  | { genre: 'enlever_rocher'; sauvageId: string }
  | { genre: 'deplacer_rocher'; sauvageId: string; vers: Vec }
  | { genre: 'debroussailler'; sauvageId: string }
  | { genre: 'arracher_souche'; marqueId: string }
  | { genre: 'prospecter'; point: Vec }
  /** La berge touchée, à la terre ou dans l'eau. */
  | { genre: 'pecher'; point: Vec }
  | { genre: 'poser_collet'; point: Vec }
  | { genre: 'relever_collet'; colletId: string }
  | { genre: 'reparer'; maisonId: string }
  | { genre: 'reparer'; traceId: string }
  | { genre: 'reparer'; degatId: string }
  | ({ genre: 'glaner'; point: Vec; ressource: IdGlanage; quantite?: number } & /** Au pied de cet arbre, de ce rocher ou de ce buisson. */ AuPied);

const LIEUX_GLANAGE = { plaine: 'dans un pré', coteau: 'sur un coteau', foret: 'dans un bois', humide: 'dans un marais', rive: 'au bord de l’eau' } as const;
export type Neuve = Omit<Tache, 'id' | 'priorite' | 'fait'> & { /** Un arbre déjà tombé : l'ouvrage déjà fait. */ fait?: number };
const bois = (rayon: number): number => Math.max(ABATTAGE.min, Math.round(ABATTAGE.parRayon * rayon));
/** Bûches d'un arbre planté : celles de l'adulte, `adulte`, ou la part de sa taille du moment. */
export const boisPlante = (e: Pick<ExterieurPose, 'type' | 'echelle'>, c: Pick<Croissance, 'fiche'> | null): number => Math.round(bois(rayonTotal(e)) * (c?.fiche.bois ?? 1));
const abattage = (etat: EtatJeu, cible: Pick<Tache, 'sauvageId' | 'exterieurId'>, p: Vec, n: number, pied: number): Neuve => {
  const e = entameDe(etat.simulation ?? {}, cible);
  const base = { genre: 'abattre' as const, ...cible, x: p.x, y: p.y, rayon: pied };
  if (e) return { ...base, heures: e.heures, produit: { bois: e.bois }, fait: e.fait };
  return n ? { ...base, heures: n * ABATTAGE.heuresParBuche, produit: { bois: n } } : { ...base, heures: CROISSANCE.heuresPousse, produit: {} };
};
/** Un arbre désigné mais encore debout et intact a pu grandir : son ouvrage et son bois suivent. Dès le premier coup de hache, ils ne bougent plus. */
export function suivreLesJeunes(m: Monde): void {
  for (const t of [...m.sim.taches]) {
    if (t.genre !== 'abattre' || t.exterieurId === undefined || t.fait || !ageDe(m.etat, t.exterieurId)) continue;
    const n = preparer(m.etat, { genre: 'abattre', exterieurId: t.exterieurId });
    if (!('raison' in n) && !n.fait && n.heures !== t.heures) remplacer(m.sim.taches, { ...t, heures: n.heures, produit: n.produit, rayon: n.rayon });
  }
}

/** Des branches au pied d'un arbre, des pierres contre un rocher, des baies à un buisson : on en trouve là, quel que soit le sol. */
function aSaSource(etat: EtatJeu, r: IdGlanage, p: Vec, pied?: string): boolean {
  // Les branches d'un jeune arbre, comptées, ne se ramassent qu'à lui.
  return piedsPres(etat, p, 4).some((s) => (s.id === pied || !croissanceDe(etat, s.id)) && Math.hypot(s.x - p.x, s.y - p.y) < rayonSauvage(s) + 2.5 && sourcesDe(s).includes(r));
}
/** Ce qu'il y a encore à ramasser à un endroit ; `revient` : jours avant qu'il se regarnisse, quand il n'y a plus rien. */
export function resteARamasser(etat: EtatJeu, r: IdGlanage, p: Vec, pied?: string): { quantite: number; revient?: number } {
  const sim = etat.simulation;
  const duree = REGARNIR.jours[r] * MINUTES_JOUR;
  const la = sim?.ramasses?.find((e) => e.ressource === r && sim.pas - e.depuis < duree && memeEndroit(e, p, pied));
  // Un jeune arbre a moins de branches à son pied.
  const branches = r === 'bois' && pied !== undefined ? croissanceDe(etat, pied)?.branches : undefined;
  if (!la) return { quantite: branches ?? Infinity };
  const quantite = Math.floor((branches ?? PAR_ENDROIT(r)) - la.pris + 1e-9);
  return quantite >= 1 ? { quantite } : { quantite: 0, revient: Math.max(1, Math.ceil((duree - (sim!.pas - la.depuis)) / MINUTES_JOUR)) };
}
/** Deux arbres voisins sont deux endroits ; sans arbre, c'est la distance qui compte. */
export const memeEndroit = (e: EndroitRamasse, p: Vec, pied?: string): boolean =>
  idDuPied(e) !== undefined && pied !== undefined ? idDuPied(e) === pied : Math.hypot(e.x - p.x, e.y - p.y) < REGARNIR.rayon;
const PAR_ENDROIT = (r: IdGlanage): number => ({ ...RAMASSAGE, ...CUEILLETTE } as Partial<Record<IdGlanage, number>>)[r] ?? GLANAGE[r].quantite;
export function preparer(etat: EtatJeu, d: Designation): Neuve | { raison: string; zone?: Vec[] } {
  if (d.genre === 'pecher' || d.genre === 'poser_collet' || d.genre === 'relever_collet' || d.genre === 'reparer') return preparerNature(etat, d);
  if (d.genre === 'glaner') {
    const carte = carteDe(etat)!;
    const { x, y } = d.point;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !constructible(carte, Math.floor(x), Math.floor(y))) return { raison: 'On ne peut rien ramasser ici.' };
    const f = Object.hasOwn(GLANAGE, d.ressource) ? GLANAGE[d.ressource] : undefined;
    if (!f || (!(f.sols as readonly string[]).includes(solEn(carte, x, y)) && !aSaSource(etat, d.ressource, d.point, idDuPied(d)))) return { raison: f ? `On ne trouve pas ${AVEC_ARTICLE[d.ressource]} ici : cherche ${f.sols.map((s) => LIEUX_GLANAGE[s]).join(' ou ')}.` : 'On ne peut rien ramasser ici.' };
    if (!estDecouvert(etat, x, y)) return { raison: 'Cet endroit n’est pas encore découvert.' };
    if (d.ressource === 'sel' && !selIci(etat, d.point)) return { raison: 'Il n’y a pas de sel ici : il blanchit la rive par endroits, au bord de la mer.' };
    if (d.exterieurId !== undefined && !piedDe(etat, d)) return { raison: 'Il n’y a rien à ramasser ici.' };
    const reste = resteARamasser(etat, d.ressource, d.point, idDuPied(d));
    if (reste.revient) return { raison: `On a déjà tout ramassé ici : reviens dans ${reste.revient} jour${reste.revient > 1 ? 's' : ''}.`, zone: [{ x, y }] };
    const q = Math.max(1, Math.min(50, reste.quantite, Math.round(Number.isFinite(d.quantite) ? d.quantite! : f.quantite)));
    return { genre: 'glaner', ...(d.sauvageId !== undefined && { sauvageId: d.sauvageId }), ...(d.exterieurId !== undefined && { exterieurId: d.exterieurId }), x, y, rayon: 0.5, heures: (q * HEURES_JOURNEE) / f.parJour, produit: { [d.ressource]: q } };
  }
  if (d.genre === 'prospecter') {
    const ou = lieuDeSonde(etat, d.point);
    if (typeof ou === 'string') return { raison: ou };
    if (etat.simulation!.taches.some((t) => t.genre === 'prospecter' && Math.hypot(t.x - ou.x, t.y - ou.y) < 3)) return { raison: 'On doit déjà sonder ici.' };
    return { genre: d.genre, x: ou.x, y: ou.y, vers: { x: d.point.x, y: d.point.y }, rayon: 0.3, heures: PROSPECTION.heures, produit: {} };
  }
  if (d.genre === 'arracher_souche') {
    const q = etat.simulation?.marques.find((x) => x.id === d.marqueId && x.genre === 'souche');
    if (!q) return { raison: 'Il n’y a plus de souche ici.' };
    if (!estAMoi(etat, q.x, q.y)) return { raison: 'Ce n’est pas sur ton terrain : agrandis-le d’abord jusqu’ici.', zone: [{ x: q.x, y: q.y }] };
    return { genre: d.genre, marqueId: q.id, x: q.x, y: q.y, rayon: q.rayon, heures: Math.max(SOUCHE.min, SOUCHE.heuresParRayon * q.rayon), produit: { bois: SOUCHE.bois } };
  }
  if ('exterieurId' in d) {
    const e = etat.exterieurs.find((x) => x.id === d.exterieurId);
    if (!e) return { raison: 'Cet arbre n’existe plus.' };
    if (ficheExterieur(e.type)?.categorie !== 'arbre') return { raison: 'Seul un arbre peut être abattu.' };
    // Un chantier n'a encore ni bois ni racines : le couper donnerait des bûches pour rien. Déjà entamé, il a bien été un arbre : « Annuler » l'a rendu, et il finit de donner son reste.
    if (!etat.simulation?.seulement && !estFait(etat, e.id) && !entameDe(etat.simulation ?? {}, { exterieurId: e.id })) return { raison: 'Cet arbre n’est pas encore planté.' };
    const c = croissanceDe(etat, e.id);
    return abattage(etat, { exterieurId: e.id }, e, boisPlante(e, c), rayonPied(e) * (c?.couronne ?? 1));
  }
  const s = sauvageDe(etat, d.sauvageId);
  if (!s) return { raison: 'Il n’y a plus rien ici.' };
  const zone = [{ x: s.x, y: s.y }];
  if (!estAMoi(etat, s.x, s.y)) return { raison: 'Ce n’est pas sur ton terrain : agrandis-le d’abord jusqu’ici.', zone };
  const pied = rayonSauvage(s);
  switch (d.genre) {
    case 'abattre': return s.sorte === 'arbre' ? abattage(etat, { sauvageId: s.id }, s, bois(rayonCouronne(s)), pied) : { raison: 'Seul un arbre peut être abattu.', zone };
    case 'debroussailler':
      return estBuisson(s) ? { genre: 'debroussailler', sauvageId: s.id, x: s.x, y: s.y, rayon: pied, heures: HEURES_BUISSON, produit: {} } : { raison: 'Il n’y a pas de buisson à débroussailler ici.', zone };
    default: {
      if (s.sorte !== 'rocher') return { raison: 'Ce n’est pas un rocher.', zone };
      const blocs = Math.max(ROCHER.min, Math.round(ROCHER.parSurface * pied * pied));
      const base = { sauvageId: s.id, x: s.x, y: s.y, rayon: pied };
      if (d.genre === 'enlever_rocher') return { genre: d.genre, ...base, heures: blocs * ROCHER.heuresParBloc, produit: { pierre: blocs } };
      const { x, y } = d.vers;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return { raison: 'On ne peut rien placer à cet endroit.' };
      const faute = fauteDestination(etat, { x, y }, pied, s.id);
      if (faute) return { raison: faute, zone: [{ x, y }] };
      return { genre: d.genre, ...base, vers: { x, y }, heures: blocs * (ROCHER.heuresLever + ROCHER.heuresMetre * Math.hypot(x - s.x, y - s.y)), produit: {} };
    }
  }
}
export const memeObjet = (t: Tache, n: Neuve): boolean =>
  n.genre === 'glaner' || t.genre === 'glaner' ? n.genre === t.genre && idDuPied(n) !== undefined && idDuPied(n) === idDuPied(t) && Object.keys(n.produit)[0] === Object.keys(t.produit)[0] : ((n.sauvageId !== undefined && t.sauvageId === n.sauvageId) || (n.exterieurId !== undefined && t.exterieurId === n.exterieurId) || (n.marqueId !== undefined && t.marqueId === n.marqueId) || (n.objetId !== undefined && t.objetId === n.objetId));
/** Réserve une tâche à quelqu'un, ou la rend à tout le monde. */
export function reserver(t: Tache, pour: string | undefined): Tache {
  const { pour: _avant, ...libre } = t;
  return pour === undefined ? libre : { ...libre, pour };
}
/** Noté par un employé de lui-même, et demandé par le joueur : sa priorité le dit. */
export const demandee = (t: Tache, priorite: Priorite): Tache => (t.genre === 'glaner' && t.pour !== undefined && t.priorite === 1 && priorite > 1 ? { ...t, priorite } : t);
/** Demandé par le joueur : ce qu'un employé s'était noté de lui-même devient un vrai ordre, que personne n'efface. */
export function ajouterDemande(m: Monde, n: Neuve, priorite: Priorite, pour?: string): string {
  const id = ajouterTache(m, n, priorite, pour);
  const t = m.sim.taches.find((x) => x.id === id);
  if (t && demandee(t, priorite) !== t) remplacer(m.sim.taches, demandee(t, priorite));
  return id;
}
/** Ajoute la tâche. Désigner autrement une chose déjà désignée (enlever un rocher au lieu de le déplacer) remplace l'ancienne tâche. */
export function ajouterTache(m: Monde, n: Neuve, priorite: Priorite, pour?: string): string {
  const avant = m.sim.taches.find((t) => memeObjet(t, n));
  if (avant?.genre === n.genre && avant.genre !== 'deplacer_rocher') {
    if (pour !== undefined) remplacer(m.sim.taches, reserver(avant, pour));
    return avant.id;
  }
  if (avant) retirer(m.sim.taches, avant.id);
  const id = nouvelId(m, 'tache');
  ajouterA(m.sim.taches, { ...n, id, priorite, fait: n.fait ?? 0, ...(pour !== undefined && { pour }) });
  return id;
}

