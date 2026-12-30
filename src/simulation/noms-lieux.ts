import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu } from '../jeu/contrat';
import { estHalle, pieceSous } from '../modele';
import type { PlanMaison } from '../modele/plan';
import type { Vec } from '../rendu/contrat';
import { nomDuChamp } from './cultures';
import { ELEVAGE } from './donnees/elevage';
import { ATELIERS_DEHORS } from './donnees/noms-lieux';
import type { Enclos } from './elevage-etat';
import type { Famille } from './familles-etat';
import { occupants } from './familles-union';
import type { EtatLieux } from './noms-lieux-etat';
import { memoire, version } from './monde';

/**
 * Les lieux que l'on nomme : maisons, halles, ateliers seuls dehors, enclos, champs, zones communes. TOUT ce qui dit le nom d'un lieu passe par ici : le petit
 * menu, Royaume, les messages, la voix.
 *
 * Sur le lieu lui-même, on dit ce que c'est, sans numéro (`nomSurPlace` : « Halle »). Dans une liste ou un message, il faut dire lequel (`nomDuLieu` :
 * « Halle 2 ») : le numéro ne paraît que s'il y a, ou s'il y a eu, plusieurs lieux de même sorte. Il ne change jamais (`suivreNumeros`).
 */

export type GenreLieu = 'maison' | 'halle' | 'atelier' | 'enclos' | 'champ' | 'zone';
export interface Lieu extends Vec {
  /** « maison/<id> » (halles comprises), « objet/<id> », « enclos/<id> », « champ/<id> », « zone/<id> ». */
  readonly cle: string;
  readonly genre: GenreLieu;
  /** L'identifiant de la chose elle-même. */
  readonly id: string;
  /** Ce qui se compte ensemble : « halle », « four_banal »… '' : jamais de numéro. */
  readonly sorte: string;
  /** Ce que c'est, sans numéro : « Halle », « Champ de blé », « Maison des Huet ». */
  readonly nu: string;
  /** « la halle », « l’enclos ». */
  readonly article: 'la' | 'le' | 'l’';
  /** « cette halle », « ce four » : pour le montrer. */
  readonly ce: string;
  /** La maison qu'une famille a bâtie sur sa terre : son identifiant. */
  readonly chez?: string;
}
export const cleMaison = (id: string): string => `maison/${id}`;

const enTete = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const enPhrase = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
/** « de blé », « d’orge ». */
const deNu = (t: string): string => `${/^[aeiouyhéèêâ]/i.test(t) ? 'd’' : 'de '}${enPhrase(t)}`;
const toutEnHalle = (h: PlanMaison): boolean => h.pieces.length > 0 && h.pieces.every((p) => estHalle(h, p.id));
const nuDeLEnclos = (e: Enclos): string => (e.troupes.length === 1 ? `Enclos des ${ELEVAGE[e.troupes[0]!.espece].noms}` : 'Enclos');
/** « le Bas fourneau » : au masculin, sauf ces mots. */
const AU_FEMININ = /^(Meule|Cuve)/;

const tous = memoire<ReadonlyMap<string, Lieu>>();
/** Tous les lieux de la partie, dans l'ordre des listes : bâtiments, ateliers, enclos, champs, zones, puis les maisons des familles. Gardés tant que rien ne change. */
export function lieuxDe(etat: EtatJeu): ReadonlyMap<string, Lieu> {
  const s = etat.simulation;
  const l = occupants(etat);
  return tous([etat.maisons, etat.exterieurs, s?.elevage?.enclos, s?.parcelles, s?.parcelles && version(s.parcelles), s?.familles?.village?.zones, l], () => {
    const res: Lieu[] = [];
    for (const h of etat.maisons) if (h.pieces.length) {
      const halle = toutEnHalle(h);
      res.push({ cle: cleMaison(h.id), genre: halle ? 'halle' : 'maison', id: h.id, sorte: halle ? 'halle' : 'maison', nu: halle ? 'Halle' : 'Maison', article: 'la', ce: halle ? 'cette halle' : 'cette maison', x: h.x, y: h.y });
    }
    for (const e of etat.exterieurs) {
      const ce = Object.hasOwn(ATELIERS_DEHORS, e.type) ? ATELIERS_DEHORS[e.type]! : null;
      // Sous une halle ou dans une maison, c'est le bâtiment que l'on nomme.
      if (ce === null || pieceSous(etat, e)) continue;
      const nu = ficheExterieur(e.type)?.nom ?? 'Atelier';
      res.push({ cle: `objet/${e.id}`, genre: 'atelier', id: e.id, sorte: e.type, nu, article: AU_FEMININ.test(nu) ? 'la' : 'le', ce, x: e.x, y: e.y });
    }
    for (const e of s?.elevage?.enclos ?? []) res.push({ cle: `enclos/${e.id}`, genre: 'enclos', id: e.id, sorte: 'enclos', nu: nuDeLEnclos(e), article: 'l’', ce: 'cet enclos', x: e.x, y: e.y });
    for (const p of s?.parcelles ?? []) if (p.exterieurId === undefined) res.push({ cle: `champ/${p.id}`, genre: 'champ', id: p.id, sorte: 'champ', nu: `Champ ${deNu(nomDuChamp(p))}`, article: 'le', ce: 'ce champ', x: p.x, y: p.y });
    for (const z of s?.familles?.village?.zones ?? []) res.push({ cle: `zone/${z.id}`, genre: 'zone', id: z.id, sorte: 'zone', nu: 'Zone commune', article: 'la', ce: 'cette zone', x: z.x + z.l / 2, y: z.y + z.h / 2 });
    // Sur sa terre, la maison d'une famille dit à qui elle est : jamais de numéro. Logée dans une maison du joueur, c'est cette maison-là, plus haut.
    for (const f of l) if (f.maison && f.terre?.facon !== 'maison') res.push({ cle: cleMaison(f.maison.id), genre: 'maison', id: f.maison.id, sorte: '', nu: `Maison ${deFamille(f)}`, article: 'la', ce: 'leur maison', x: f.maison.x, y: f.maison.y, chez: f.id });
    return new Map(res.map((x) => [x.cle, x]));
  });
}
const deFamille = (f: Pick<Famille, 'nom'>): string => `des ${f.nom}`;
export const lieuDe = (etat: EtatJeu, cle: string): Lieu | undefined => lieuxDe(etat).get(cle);

// ───────────── Les numéros ─────────────

interface Numeros { readonly de: ReadonlyMap<string, number>; /** Les sortes dont le numéro se montre. */ readonly montres: ReadonlySet<string>; readonly derniers: ReadonlyMap<string, number> }
const cleNumero = (l: Lieu): string => `${l.sorte}/${l.id}`;
const numerotes = memoire<Numeros>();
/** Le numéro de chaque lieu : celui qui est écrit ; sinon son rang dans la liste, ou, une fois qu'un lieu de sa sorte s'en est allé, le suivant du dernier donné. */
function numerosDe(etat: EtatJeu): Numeros {
  const lieux = lieuxDe(etat);
  const ecrits = etat.simulation?.lieux;
  return numerotes([lieux, ecrits?.numeros, ecrits?.derniers], () => compter([...lieux.values()], ecrits));
}
function compter(lieux: readonly Lieu[], ecrits: EtatLieux | undefined): Numeros {
  const derniers = new Map(Object.entries(ecrits?.derniers ?? {}));
  const de = new Map<string, number>();
  for (const l of lieux) {
    if (!l.sorte) continue;
    const n = ecrits?.numeros?.[cleNumero(l)] ?? (derniers.get(l.sorte) ?? 0) + 1;
    de.set(l.cle, n);
    if (n > (derniers.get(l.sorte) ?? 0)) derniers.set(l.sorte, n);
  }
  return { de, montres: new Set([...derniers].flatMap(([s, n]) => (n > 1 ? [s] : []))), derniers };
}
/** Le numéro d'un lieu ; null s'il ne se montre pas. */
export function numeroDuLieu(etat: EtatJeu, l: Lieu): number | null {
  const n = numerosDe(etat);
  return n.montres.has(l.sorte) ? n.de.get(l.cle)! : null;
}
const memesIds = (a: readonly { id: string }[] | undefined, b: readonly { id: string }[] | undefined): boolean => a === b || ((a?.length ?? 0) === (b?.length ?? 0) && (a ?? []).every((x, i) => x.id === b![i]!.id));
/**
 * Un lieu s'en va : les autres gardent leur numéro (décision 5). Rend `apres`, où sont écrits les numéros que l'on lisait `avant`, si l'un d'eux changeait sans
 * cela ou si le dernier donné pouvait resservir ; sinon `apres` lui-même. À appeler après un geste du joueur, une commande, et quand le temps passe.
 */
export function suivreNumeros(avant: EtatJeu, apres: EtatJeu): EtatJeu {
  const [s, t] = [avant.simulation, apres.simulation];
  if (!t || avant === apres || (avant.maisons === apres.maisons && avant.exterieurs === apres.exterieurs && memesIds(s?.parcelles, t.parcelles) && memesIds(s?.elevage?.enclos, t.elevage?.enclos) && s?.familles?.village?.zones === t.familles?.village?.zones)) return apres;
  const [vus, lieux] = [numerosDe(avant), lieuxDe(apres)];
  const neufs = compter([...lieux.values()], t.lieux);
  const change = new Set<string>();
  for (const l of lieuxDe(avant).values()) {
    // Seul de sa sorte, il n'a jamais montré son numéro : le suivant peut le prendre.
    if (!vus.montres.has(l.sorte)) continue;
    const ici = lieux.get(l.cle);
    if (ici?.sorte !== l.sorte ? t.lieux?.numeros?.[cleNumero(l)] === undefined : neufs.de.get(l.cle) !== vus.de.get(l.cle)) change.add(l.sorte);
  }
  if (!change.size) return apres;
  const numeros = { ...t.lieux?.numeros };
  const derniers = { ...t.lieux?.derniers };
  for (const l of lieuxDe(avant).values()) if (change.has(l.sorte)) numeros[cleNumero(l)] = vus.de.get(l.cle)!;
  for (const x of change) derniers[x] = Math.max(derniers[x] ?? 0, vus.derniers.get(x)!);
  return { ...apres, simulation: { ...t, lieux: { ...t.lieux, numeros, derniers } } };
}

// ───────────── Les noms ─────────────

/** Dans une liste ou un message, où il faut dire lequel : « Halle 2 ». */
export function nomDuLieu(etat: EtatJeu, cle: string): string {
  const l = lieuDe(etat, cle);
  if (!l) return 'Ce lieu';
  const n = numeroDuLieu(etat, l);
  return n === null ? l.nu : `${l.nu} ${n}`;
}
/** Sur le lieu lui-même, dans son petit menu : « Halle ». */
export const nomSurPlace = (etat: EtatJeu, cle: string): string => lieuDe(etat, cle)?.nu ?? 'Ce lieu';
/** Au milieu d'une phrase : « la halle 2 », « l’enclos des moutons ». */
export function leLieu(etat: EtatJeu, cle: string): string {
  const l = lieuDe(etat, cle);
  return l ? `${l.article}${l.article === 'l’' ? '' : ' '}${enPhrase(nomDuLieu(etat, cle))}` : 'ce lieu';
}
/** Le même en tête de phrase : « La halle 2 ». */
export const LeLieu = (etat: EtatJeu, cle: string): string => enTete(leLieu(etat, cle));
/** Un bâtiment du joueur ; une demeure creusée n'en est pas un. */
export const nomDuBatiment = (etat: EtatJeu, maisonId: string): string => (lieuDe(etat, cleMaison(maisonId)) ? nomDuLieu(etat, cleMaison(maisonId)) : 'Dans la montagne');
