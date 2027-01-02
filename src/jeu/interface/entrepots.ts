import type { IdRessource } from '../../donnees/ressources';
import { quantiteEnClair } from '../../economie';
import type { EtatJeu } from '../contrat';
import type { LigneFiche } from './fiches';
import { ENTREPOTS, type LigneEntrepot, type VueEntrepot, type ResultatTache, type VueCases, ID_JOUEUR, ameliorerDepot, annulerAmelioration, chantierDe, lireAmelioration, lireCases, lireEntrepots, ordonner, reglerCase } from './lectures';

/** Les quantités à garder, côté écran : les crans des boutons, les mots, et la ligne du petit menu. Sans DOM ; la page est `royaume/entrepots.ts`. */

/** Le cran suivant, sans dépasser la place. */
export const cranPlus = (n: number, max: number): number => Math.min(max, ENTREPOTS.crans.find((c) => c > n) ?? max);
/** Le cran d'avant ; 0 : ce n'est plus réglé. */
export const cranMoins = (n: number): number => [...ENTREPOTS.crans].reverse().find((c) => c < n) ?? 0;
/** Ce qu'on propose en ajoutant une ressource : de quoi garder ce qu'il y a déjà, au cran au-dessus. */
export const premierCran = (quantite: number, max: number): number => Math.min(max, ENTREPOTS.crans.find((c) => c >= Math.max(1, Math.floor(quantite))) ?? max);

/** « 3 quantités sur 4 tenues ». */
export const direTenues = (v: Pick<VueEntrepot, 'reglees' | 'tenues'>): string =>
  !v.reglees ? 'Rien de réglé' : v.tenues === v.reglees ? (v.reglees > 1 ? `${v.reglees} quantités tenues` : 'La quantité est tenue') : !v.tenues ? `Aucune quantité tenue sur ${v.reglees}` : `${v.tenues} quantité${v.tenues > 1 ? 's' : ''} sur ${v.reglees} tenue${v.tenues > 1 ? 's' : ''}`;

/** « En premier. 3 quantités sur 4 tenues » : la pastille d'un lieu. */
export const direLieu = (v: Pick<VueEntrepot, 'reglees' | 'tenues' | 'priorite' | 'transit'>): string => v.transit ? 'Dépôt de transit' : `${v.reglees && v.priorite !== 2 ? `${v.priorite === 3 ? 'En premier' : 'En dernier'}. ` : ''}${direTenues(v)}`;
/** « 34 sur 60 à garder, 80 au plus », « 12 ici, 20 au plus », « 5 ici, à porter ailleurs ». */
export const direLigne = (l: Pick<LigneEntrepot, 'quantite' | 'garder' | 'max'>, nombre: (n: number) => string): string => {
  const la = nombre(Math.floor(l.quantite + 1e-6));
  return `${l.garder ? `${la} sur ${nombre(l.garder)} à garder` : `${la} ici`}${l.max === undefined ? '' : l.max ? `, ${nombre(l.max)} au plus` : ', à ranger ailleurs'}`;
};
/** Le lieu où l'on range ici : ce bâtiment, celui de ce meuble, ou ce meuble seul. */
export function lieuTouche(etat: EtatJeu, c: { maisonId: string } | { stockId: string }, lieuDe: (etat: EtatJeu, stockId: string) => { cle: string } | undefined): VueEntrepot | undefined {
  const cle = 'maisonId' in c ? `maison/${c.maisonId}` : lieuDe(etat, c.stockId)?.cle;
  return cle === undefined ? undefined : lireEntrepots(etat).find((l) => l.cle === cle);
}
/** « Choisir les cases », pour un rangement qui en a : la même page, dont la grille est en haut. */
export function lignesCases(etat: EtatJeu, objetId: string, v: VueEntrepot | undefined): LigneFiche[] {
  const cases = lireCases(etat, objetId)?.cases;
  if (!v || !cases) return [];
  const n = cases.filter((c) => c.choix).length;
  return [{ id: 'cases', nom: cases.length > 1 ? 'Choisir les cases' : 'Choisir ce qu’on y met', bouton: 'Choisir', detail: n ? `${n} case${n > 1 ? 's' : ''} sur ${cases.length} : tu as dit quoi y mettre.` : 'Tout est libre : dis ce que tu veux dans chaque case.', court: `${n} sur ${cases.length}`, sorte: 'proposee', page: { onglet: 'Réserves', sujet: { ecran: 'entrepot', id: v.cle } } }];
}
// ── Les cases, par ressource

/** À qui est une case : ce que le joueur y a mis, ou ce qui s'y est rangé tout seul ; null : libre. */
const aQui = (c: VueCases['cases'][number]): IdRessource | null => c.choix ?? c.ressource;
export interface PartDeCases {
  ressource: IdRessource;
  /** Combien de cases elle a. */
  cases: number;
  quantite: number;
  /** Tout ce que ces cases peuvent garder. */
  place: number;
  /** Il y en a une que l'on peut lui reprendre ; faux : elles se sont remplies toutes seules, et ne sont pas vides. */
  retirable: boolean;
}
export const casesLibres = (l: readonly VueCases[]): number => l.reduce((n, d) => n + d.cases.filter((c) => !aQui(c)).length, 0);
/** Une ligne par ressource, dans l'ordre des cases. */
export function partsDeCases(l: readonly VueCases[]): PartDeCases[] {
  const par = new Map<IdRessource, PartDeCases>();
  for (const d of l) for (const c of d.cases) {
    const r = aQui(c);
    if (!r) continue;
    const x = par.get(r) ?? { ressource: r, cases: 0, quantite: 0, place: 0, retirable: false };
    par.set(r, { ...x, cases: x.cases + 1, quantite: x.quantite + c.quantite, place: x.place + d.par, retirable: x.retirable || c.choix !== null });
  }
  return [...par.values()];
}
const vues = (etat: EtatJeu, ids: readonly string[]): VueCases[] => ids.flatMap((id) => lireCases(etat, id) ?? []);
const PLUS_DE_CASE = 'Il n’y a plus de case libre ici.';
/** « + » : une case libre de plus. Celles qu'elle avait prises toute seule deviennent les siennes aussi : sinon son contenu irait dans la nouvelle, et elle n'en aurait pas une de plus. */
export function donnerCase(etat: EtatJeu, ids: readonly string[], r: IdRessource): ResultatTache {
  const d = vues(etat, ids).find((x) => x.cases.some((c) => !aQui(c)));
  if (!d) return { ok: false, raison: PLUS_DE_CASE };
  let dernier: ResultatTache = { ok: true, etat };
  for (const i of [...d.cases.flatMap((c, k) => (c.choix === null && c.ressource === r ? [k] : [])), d.cases.findIndex((c) => !aQui(c))]) {
    dernier = reglerCase(dernier.etat, d.objetId, i, r);
    if (!dernier.ok) return dernier;
  }
  return dernier;
}
/** « − » : une de ses cases redevient libre, la moins pleine d'abord. Rien n'en sort : pas vide, elle ne le sera qu'une fois vidée, et `avis` le dit. */
export function retirerCase(etat: EtatJeu, ids: readonly string[], r: IdRessource): ResultatTache {
  const nombre = (e: EtatJeu): number => partsDeCases(vues(e, ids)).find((x) => x.ressource === r)?.cases ?? 0;
  const siennes = vues(etat, ids).flatMap((d) => {
    const la = d.cases.filter((c) => aQui(c) === r);
    // Ce rangement-là peut-il s'en passer d'une ?
    const vide = la.reduce((n, c) => n + c.quantite, 0) <= (la.length - 1) * d.par + 1e-6;
    return d.cases.flatMap((c, i) => (c.choix === r ? [{ id: d.objetId, i, q: c.quantite, vide }] : []));
  }).sort((a, b) => Number(b.vide) - Number(a.vide) || a.q - b.q);
  const [c] = siennes;
  if (!c) return { ok: false, raison: 'Ces cases se sont remplies toutes seules : elles seront libres une fois vides.' };
  const f = reglerCase(etat, c.id, c.i, null);
  return f.ok && nombre(f.etat) === nombre(etat) ? { ...f, avis: 'Une case sera libre quand elle sera vide.' } : f;
}
/** Le palier suivant d'un rangement à cases, ou les travaux en cours. */
export function lignesAmelioration(etat: EtatJeu, objetId: string): LigneFiche[] {
  const v = lireAmelioration(etat, objetId);
  if (!v) return [];
  const nom = `${v.nom.charAt(0).toLowerCase()}${v.nom.slice(1)}`;
  if (v.avancement !== undefined) {
    const c = chantierDe(etat, objetId);
    return [
      { id: 'batir', nom: `Améliorer : ${nom}`, bouton: 'Y travailler', detail: c?.raison ?? 'Tu t’en sers toujours pendant les travaux.', sorte: 'demandee', avancement: v.avancement, demande: { genre: 'chantier', chantierId: objetId }, ordre: (e) => ordonner(e, ID_JOUEUR, { genre: 'chantier', chantierId: objetId }) },
      { id: 'arreter-ameliorer', nom: 'Arrêter les travaux', bouton: 'Arrêter', detail: 'Ce qu’on avait apporté est posé à côté. Le rangement reste comme il est.', sorte: 'proposee', ordre: (e) => annulerAmelioration(e, objetId) },
    ];
  }
  const prix = (Object.entries(v.materiaux) as [IdRessource, number][]).map(([r, q]) => quantiteEnClair(r, q)).join(', ');
  return [{ id: 'ameliorer', nom: `Améliorer : ${nom}`, bouton: 'Améliorer', detail: v.raison ?? `${lireCases(etat, objetId) ? `${v.par} par case` : `${v.par} en tout`}. Il faut ${prix}. Le contenu reste en place ; les matériaux du chantier peuvent y être pris.`, sous: prix, sorte: v.raison ? 'refusee' : 'proposee', ordre: (e) => ameliorerDepot(e, objetId), dit: () => 'C’est noté : on l’améliore sur place. Le contenu reste en place ; les matériaux du chantier peuvent y être pris.' }];
}
/** « Quantités à garder », dans le petit menu d'Agir. Vide : on ne range rien là. */
export function lignesQuantites(v: VueEntrepot | undefined): LigneFiche[] {
  if (!v) return [];
  return [{ id: 'quantites', nom: 'Quantités à garder', bouton: 'Régler', detail: v.reglees ? `${direTenues(v)}.` : 'Dis combien garder de chaque chose : tes gens regarnissent.', ...(v.reglees && { court: `${v.tenues} sur ${v.reglees}`, sous: direTenues(v) }), sorte: 'proposee', page: { onglet: 'Réserves', sujet: { ecran: 'entrepot', id: v.cle } } }];
}
/** On l'améliore sur place : sa fiche reste celle d'un rangement, on s'en sert toujours. */
export const enAmelioration = (etat: EtatJeu, objetId: string): boolean => lireAmelioration(etat, objetId)?.avancement !== undefined;
