import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { estHalle, pieceSous } from '../modele';
import { parIdentifiant } from '../modele/index-spatial';
import type { Vec } from '../rendu/contrat';
import { estFemme } from './embauche';
import { beteDe, portage } from './attelage';
import { meubleDe } from './bati';
import { PHRASES_MOTIF } from './chemin';
import type { Personne, Stock } from './contrat';
import { BETES } from './donnees/attelage';
import { CAPACITE_PORTAGE } from './donnees/besoins';
import { CARAVANE } from './donnees/caravane';
import { ID_JOUEUR } from './donnees/depart';
import { ETABLE, MANGEOIRE } from './donnees/elevage';
import { ENTREPOTS } from './donnees/entrepots';
import { FOURNEES } from './donnees/rangement';
import { AVEC_ARTICLE } from './donnees/ressources';
import type { Entrepot, LieuEntrepot, RegleEntrepot } from './entrepots-etat';
import { ouTrouver } from './fours';
import { type Monde, RIEN, entrees, memoire, nouvelId, quantite, total, version } from './monde';
import { partLibre, partitif, promesses } from './ramassage';
import { attraitDuRangement, nomDuRangement } from './rangement';
import { logementDe } from './roche';
import { type Conteneur, capaciteDe, chargeDe, conteneursDe, contenancePour, estNourriture, faitPourGarder, minerauxRanges, placePour, poidsDe, reserveConseillee, stockDe, stocksAvec, tientDansLeSac } from './stocks';
import { tasAtteignable } from './tas';
import { type ResultatTache, commander } from './taches';
import { type Travail, estInaccessible } from './travaux';

/**
 * Les entrepôts : « garde 60 bûches ici ». Le joueur règle un BÂTIMENT entier, halle comprise ; un meuble de rangement seul dehors en est un petit. On
 * regarnit jusqu'à la quantité voulue, d'abord avec ce qui est par terre, puis avec ce qui est rangé sans réglage, enfin avec ce qu'un autre entrepôt a
 * EN TROP. Celui qui donne ne descend donc jamais sous sa quantité, et celui qui reçoit s'arrête à la sienne : deux entrepôts ne se volent jamais.
 *
 * Ce que les gens sont en train de porter se relit dans leurs occupations : aucune promesse n'est enregistrée. Rien ici ne se calcule tant que
 * `simulation.entrepots` est absent. Ce qui traîne par terre : `ramassage.ts`.
 */

// ───────────── Les lieux ─────────────

export interface LieuDeRangement extends Vec {
  /** « maison/<id> », « objet/<id> ». */
  cle: string;
  maisonId?: string;
  objetId?: string;
  meubles: readonly Conteneur[];
}
/** Ce meuble garde-t-il des choses pour plus tard ? Ni un feu, ni une auge, ni un fumoir, ni la caravane du départ, ni un ornement. */
export const estRangement = (type: string): boolean => type !== CARAVANE.id && type !== MANGEOIRE.type && type !== ETABLE.ratelier && !Object.hasOwn(FOURNEES, type) && faitPourGarder(type);
const lieuxVus = memoire<ReadonlyMap<string, LieuDeRangement>>();
/** Tous les lieux où l'on range, dans l'ordre où leurs meubles ont été posés. Gardés tant que rien n'est posé, bâti ni déplacé. */
export const lieuxDeRangement = (etat: EtatJeu): ReadonlyMap<string, LieuDeRangement> => lieuxVus([conteneursDe(etat)], () => {
  const par = new Map<string, LieuDeRangement & { meubles: Conteneur[] }>();
  for (const k of conteneursDe(etat).values()) {
    if (k.genre !== 'reserve' || !estRangement(k.type)) continue;
    const maisonId = k.maisonId ?? pieceSous(etat, k)?.maison.id;
    const cle = maisonId === undefined ? `objet/${k.objetId}` : `maison/${maisonId}`;
    const la = par.get(cle);
    if (la) la.meubles.push(k);
    else par.set(cle, { cle, x: k.x, y: k.y, ...(maisonId === undefined ? { objetId: k.objetId } : { maisonId }), meubles: [k] });
  }
  return par;
});
const stockVersLieu = memoire<ReadonlyMap<string, LieuDeRangement>>();
/** Le lieu de cette réserve ; absent : un tas, un feu, une auge… */
export const lieuDuStockId = (etat: EtatJeu, id: string): LieuDeRangement | undefined => stockVersLieu([lieuxDeRangement(etat)], () => new Map([...lieuxDeRangement(etat).values()].flatMap((l) => l.meubles.map((k) => [k.id, l] as const)))).get(id);
/** Où est ce bâtiment aujourd'hui : lui-même, ou celui qui a repris une de ses pièces. */
const maisonDuLieu = (etat: EtatJeu, l: Extract<LieuEntrepot, { genre: 'maison' }>): string =>
  parIdentifiant(etat.maisons).has(l.maisonId) || l.maisonId.startsWith('demeure:') ? l.maisonId : etat.maisons.find((h) => h.pieces.some((p) => l.pieces.includes(p.id)))?.id ?? l.maisonId;
const cleDe = (etat: EtatJeu, l: LieuEntrepot): string => (l.genre === 'objet' ? `objet/${l.objetId}` : `maison/${maisonDuLieu(etat, l)}`);

const reglesVues = memoire<ReadonlyMap<string, Entrepot>>();
/** Les entrepôts réglés, par lieu. */
const regles = (m: Pick<Monde, 'etat' | 'sim'>): ReadonlyMap<string, Entrepot> => reglesVues([m.sim.entrepots, m.etat.maisons, lieuxDeRangement(m.etat)], () => new Map((m.sim.entrepots ?? []).map((e) => [cleDe(m.etat, e.lieu), e])));
export const entrepotDe = (m: Pick<Monde, 'etat' | 'sim'>, l: Pick<LieuDeRangement, 'cle'> | undefined): Entrepot | undefined => (l && m.sim.entrepots ? regles(m).get(l.cle) : undefined);
const gardes = (e: Entrepot): [IdRessource, number][] => (Object.entries(e.regles) as [IdRessource, RegleEntrepot][]).flatMap(([r, x]) => (x.garder ? [[r, x.garder]] : []));

/** Ce qu'il y a de cette ressource dans tout le lieu. */
export const enStock = (m: Pick<Monde, 'sim'>, l: LieuDeRangement, r: IdRessource): number => l.meubles.reduce((n, k) => n + quantite(stockDe(m, k.id)?.contenu ?? {}, r), 0);

// ───────────── La place ─────────────

/**
 * Répartit des demandes entre des places qui n'acceptent pas toutes la même chose, le plus possible : `demandes[i]` va dans les places `j` où `accepte(i, j)`.
 * Une demande déjà placée se déplace pour laisser passer la suivante (les planches ne tiennent qu'au bûcher ; la paille ira à la meule).
 */
export function repartir(demandes: readonly number[], places: readonly number[], accepte: (i: number, j: number) => boolean): number[][] {
  const mis = demandes.map(() => places.map(() => 0));
  const libre = [...places];
  for (const [i, voulu] of demandes.entries()) {
    let reste = voulu;
    while (reste > RIEN) {
      // Le plus court chemin de cette demande jusqu'à une place libre.
      const venu = new Map<number, { i: number; de: number | null }>();
      const file: [number, number | null][] = [[i, null]];
      const vues = new Set([i]);
      let bout = -1;
      for (let k = 0; k < file.length && bout < 0; k++) {
        const [q, de] = file[k]!;
        for (let j = 0; j < places.length && bout < 0; j++) {
          if (venu.has(j) || !accepte(q, j)) continue;
          venu.set(j, { i: q, de });
          if (libre[j]! > RIEN) bout = j;
          else for (let x = 0; x < demandes.length; x++) if (!vues.has(x) && mis[x]![j]! > RIEN) { vues.add(x); file.push([x, j]); }
        }
      }
      if (bout < 0) break;
      let n = Math.min(reste, libre[bout]!);
      for (let j: number | null = bout; j !== null;) { const { i: q, de }: { i: number; de: number | null } = venu.get(j)!; if (de !== null) n = Math.min(n, mis[q]![de]!); j = de; }
      libre[bout]! -= n;
      for (let j: number | null = bout; j !== null;) { const { i: q, de }: { i: number; de: number | null } = venu.get(j)!; mis[q]![j]! += n; if (de !== null) mis[q]![de]! -= n; j = de; }
      reste -= n;
    }
  }
  return mis;
}
const reglesParStock = memoire<ReadonlyMap<string, { l: LieuDeRangement; e: Entrepot }>>();
/** Les seules réserves qu'une quantité concerne. */
const regleesDe = (m: Pick<Monde, 'etat' | 'sim'>): ReadonlyMap<string, { l: LieuDeRangement; e: Entrepot }> => reglesParStock([m.sim.entrepots, m.etat.maisons, lieuxDeRangement(m.etat)], () => new Map([...lieuxDeRangement(m.etat).values()].flatMap((l) => { const e = entrepotDe(m, l); return e ? l.meubles.map((k) => [k.id, { l, e }] as const) : []; })));
let dernieres: { etat: EtatJeu; entrepots: unknown; r: ReturnType<typeof regleesDe> } | null = null;
/** La même, sans rien revérifier tant que l'état n'a pas bougé : on la demande des milliers de fois par pas. */
const reglees = (m: Pick<Monde, 'etat' | 'sim'>): ReturnType<typeof regleesDe> => {
  if (dernieres?.etat !== m.etat || dernieres.entrepots !== m.sim.entrepots) dernieres = { etat: m.etat, entrepots: m.sim.entrepots, r: regleesDe(m) };
  return dernieres.r;
};
type Parts = ReadonlyMap<string, ReadonlyMap<IdRessource, number>>;
/** Le dernier partage de chaque entrepôt, et ce dont il venait : tant qu'aucun de SES meubles n'a changé, il vaut toujours. */
const partages = new WeakMap<Entrepot, { l: LieuDeRangement; fours: unknown; stocks: readonly (Stock | undefined)[]; parts: Parts; liste: unknown; version: number }>();
function partager(m: Monde, l: LieuDeRangement, e: Entrepot): Parts {
  const fours = m.etat.simulation?.fours;
  const vu = partages.get(e);
  const v = version(m.sim.stocks);
  const pareil = !!vu && vu.l === l && vu.fours === fours;
  if (pareil && vu.liste === m.sim.stocks && vu.version === v) return vu.parts;
  const stocks = l.meubles.map((k) => stockDe(m, k.id));
  if (pareil && vu.stocks.every((s, i) => s === stocks[i])) {
    [vu.liste, vu.version] = [m.sim.stocks, v];
    return vu.parts;
  }
  const manques = gardes(e).map(([x, n]) => [x, n - enStock(m, l, x)] as const).filter(([, n]) => n > RIEN);
  const mis = repartir(manques.map(([, n]) => n), stocks.map((x, j) => (x ? Math.max(0, contenance(l.meubles[j]!) - total(x.contenu)) : 0)), (i, j) => !!stocks[j] && contenancePour(m.etat, stocks[j]!, manques[i]![0]) !== null);
  const parts = new Map(l.meubles.map((k, j) => [k.id, new Map(manques.flatMap(([x], i) => (mis[i]![j]! > RIEN ? [[x, mis[i]![j]!] as const] : [])))] as const));
  partages.set(e, { l, fours, stocks, parts, liste: m.sim.stocks, version: v });
  return parts;
}
/** Place de cette réserve que le rangement laisse à ce qui manque encore aux AUTRES quantités de son entrepôt : sans cela, le bûcher se remplit de bûches et les planches n'y entrent plus. */
export function placeReservee(m: Monde, s: Stock, r: IdRessource): number {
  if (!m.sim.entrepots || s.genre !== 'reserve') return 0;
  const ici = reglees(m).get(s.id);
  if (!ici) return 0;
  let n = 0;
  for (const [x, q] of partager(m, ici.l, ici.e).get(s.id) ?? []) if (x !== r) n += q;
  return n;
}
/** Ce que ce meuble contient, plein à ras bord. */
const contenance = (k: Conteneur): number => capaciteDe(k.type)!.quantite;
/** Place libre pour cette ressource, celle des autres quantités à garder mise à part. */
export function placeOuverte(m: Monde, s: Stock, r: IdRessource): number {
  const place = placePour(m.etat, s, r);
  return place > 0 ? Math.max(0, place - placeReservee(m, s, r)) : 0;
}
/** Combien on peut demander de garder au plus : ce que les meubles du lieu contiennent, une fois servies les autres quantités. */
export function gardeAuPlus(m: Pick<Monde, 'etat' | 'sim'>, l: LieuDeRangement, r: IdRessource, autres: readonly (readonly [IdRessource, number])[]): number {
  const tous = [...autres.filter(([x]) => x !== r), [r, l.meubles.reduce((n, k) => n + contenance(k), 0)] as const];
  const mis = repartir(tous.map(([, n]) => n), l.meubles.map(contenance), (i, j) => accepteLa(m, l.meubles[j]!, tous[i]![0]));
  return Math.floor(mis.at(-1)!.reduce((n, x) => n + x, 0) + 1e-6);
}
const accepteLa = (m: Pick<Monde, 'etat' | 'sim'>, k: Conteneur, r: IdRessource): boolean => { const s = stockDe(m, k.id); return !!s && contenancePour(m.etat, s, r) !== null; };

/** Le meuble du lieu où poser cette ressource : le plus proche, en préférant celui où elle se garde le mieux. */
export function meublePour(m: Monde, l: LieuDeRangement, r: IdRessource, p: Vec): Stock | null {
  let [mieux, d]: [Stock | null, number] = [null, Infinity];
  for (const k of l.meubles) {
    const s = stockDe(m, k.id);
    if (!s || estInaccessible(m, s.id) || placeOuverte(m, s, r) < 0.5) continue;
    const e = (1 + Math.hypot(s.x - p.x, s.y - p.y)) * attraitDuRangement(m, s, r);
    if (e < d) [mieux, d] = [s, e];
  }
  return mieux;
}

// ───────────── Ce qui est en route ─────────────

const alleesVues = memoire<Allees>();
interface Allees { porteurs: readonly Personne[]; de: ReadonlyMap<string, readonly Personne[]>; ouvriers: readonly Personne[] }
/** Qui porte, qui va prendre où (ou en a reçu l'ordre), et qui travaille : la liste des gens lue une seule fois par choix, et non pour chaque tas. Dans l'ordre de la liste. */
export const allees = (m: Pick<Monde, 'sim'>): Allees => alleesVues([m.sim.personnes, version(m.sim.personnes)], () => {
  const [porteurs, ouvriers, de] = [[] as Personne[], [] as Personne[], new Map<string, Personne[]>()];
  const noter = (id: string | undefined, q: Personne): void => { if (id === undefined) return; const l = de.get(id); if (!l) de.set(id, [q]); else if (l.at(-1) !== q) l.push(q); };
  for (const q of m.sim.personnes) {
    const a = q.activite;
    if (a.genre === 'porter') { porteurs.push(q); if (a.etape === 'aller') noter(a.de, q); }
    else if (a.genre === 'travailler') ouvriers.push(q);
    for (const o of q.ordres) if (o.genre === 'porter') noter(o.de, q);
  }
  return { porteurs, de, ouvriers };
});

/** Ce qu'il chargera encore de cette ressource, là où il va : ce qui tient dans ses bras, ou sur la bête qu'il prend. */
export function chargeProbable(m: Pick<Monde, 'sim'>, q: Personne, r: IdRessource): number {
  const { attele } = q.activite;
  const b = !q.mene && attele && attele !== 'non' ? beteDe(m.sim, attele.bete) : undefined;
  const force = b && (attele as { avec: string }).avec === 'bat' ? CAPACITE_PORTAGE * (1 + BETES[b.espece].charges.bat) : portage(m, q);
  return Math.max(0, force - chargeDe(q.porte)) / poidsDe(r);
}
/** Ce que d'autres apportent en ce moment dans ce lieu, dans les bras ou encore à charger. */
export function enRouteVers(m: Pick<Monde, 'sim' | 'etat'>, l: LieuDeRangement, r: IdRessource, sauf?: string): { quantite: number; qui?: Personne } {
  let n = 0;
  let qui: Personne | undefined;
  for (const q of allees(m).porteurs) {
    const a = q.activite;
    if (a.vers === undefined || q.id === sauf || !l.meubles.some((k) => k.id === a.vers)) continue;
    const x = quantite(q.porte, r) + (a.etape === 'aller' && a.ressource === r ? Math.min(chargeProbable(m, q, r), quantite(stockDe(m, a.de)?.contenu ?? {}, r)) : 0);
    if (x <= RIEN) continue;
    n += x;
    qui ??= q;
  }
  return { quantite: n, ...(qui && { qui }) };
}
/** Ce que d'autres vont prendre dans cette réserve. */
const enPartance = (m: Pick<Monde, 'sim'>, id: string, r: IdRessource, sauf?: string): number => (allees(m).de.get(id) ?? []).reduce((n, q) => n + (q.id !== sauf && q.activite.genre === 'porter' && q.activite.etape === 'aller' && q.activite.de === id && q.activite.ressource === r ? chargeProbable(m, q, r) : 0), 0);

// ───────────── Où prendre ─────────────

/** Quelqu'un des siens dort-il là ? Ses vivres sont pour lui. */
const habitee = (m: Pick<Monde, 'etat' | 'sim'>, maisonId: string): boolean => habitees([m.sim.personnes, version(m.sim.personnes), m.etat], () => new Set(m.sim.personnes.flatMap((p) => {
  if (p.statut === 'libre') return [];
  const lit = meubleDe(m.etat, p.lit);
  return [lit && logementDe(m.etat, lit), p.activite.genre === 'dormir' ? p.activite.vers : undefined];
}))).has(maisonId);
const habitees = memoire<ReadonlySet<string | null | undefined>>();
type Rang = 1 | 2 | 3;
/** Ce que l'on peut prendre de cette ressource dans ce stock sans rien ôter à personne ; `rang` : par terre, rangé sans réglage, ou en trop dans un autre entrepôt. */
export function libreDans(m: Monde, s: Stock, r: IdRessource, sauf?: string): { q: number; rang: Rang } {
  const rien = { q: 0, rang: 2 as Rang };
  const la = quantite(s.contenu, r);
  if (s.genre === 'foyer' || s.charrette) return rien;
  if (s.genre === 'sol') return { q: s.baluchon && tientDansLeSac(r) ? 0 : partLibre(m, s, r, sauf), rang: 1 };
  const l = lieuDuStockId(m.etat, s.id);
  // Une auge, un fumoir, la caravane : ce qu'il y a là y reste. Un ornement aussi.
  if (!l) return rien;
  const parti = enPartance(m, s.id, r, sauf);
  const garder = entrepotDe(m, l)?.regles[r]?.garder;
  if (garder) {
    const partis = l.meubles.reduce((n, k) => n + enPartance(m, k.id, r, sauf), 0);
    return { q: Math.max(0, Math.min(la - parti, enStock(m, l, r) - garder - partis)), rang: 3 };
  }
  if (estNourriture(r) && l.maisonId !== undefined && habitee(m, l.maisonId)) return rien;
  return { q: Math.max(0, la - parti), rang: 2 };
}
/** Le meilleur endroit où prendre de quoi remplir ce lieu : d'abord par terre, puis les réserves sans réglage, puis l'excédent des autres ; à égalité, le plus proche. */
function sourcePour(m: Monde, l: LieuDeRangement, r: IdRessource, manque: number, p: Personne): Stock | null {
  let [mieux, d]: [Stock | null, number] = [null, Infinity];
  for (const s of stocksAvec(m, r)) {
    const loin = Math.hypot(s.x - l.x, s.y - l.y);
    if (s.genre === 'foyer' || loin > ENTREPOTS.loin || estInaccessible(m, s.id) || lieuDuStockId(m.etat, s.id) === l) continue;
    const marche = loin + Math.hypot(s.x - p.x, s.y - p.y);
    if (marche + (s.genre === 'sol' ? 0 : ENTREPOTS.detour) >= d) continue;
    const { q, rang } = libreDans(m, s, r, p.id);
    if (q < Math.min(0.5, manque) || (s.genre === 'sol' && !tasAtteignable(m, s))) continue;
    const e = marche + (rang - 1) * ENTREPOTS.detour;
    if (e < d) [mieux, d] = [s, e];
  }
  return mieux;
}

// ───────────── Ce qui manque ─────────────

const CLE = 'm:';
export const cleEntrepot = (id: string, r: IdRessource | '*'): string => `${CLE}${id}/${r}`;
/** « m:<entrepôt>/<ressource> ». */
export function deLaCle(cle: string | undefined): { id: string; ressource: IdRessource | '*' } | null {
  if (!cle?.startsWith(CLE)) return null;
  const i = cle.lastIndexOf('/');
  return { id: cle.slice(CLE.length, i), ressource: cle.slice(i + 1) as IdRessource | '*' };
}
interface Trou { e: Entrepot; l: LieuDeRangement; r: IdRessource; garder: number; la: number }
const trousVus = memoire<readonly Trou[]>();
/** Les quantités qui ne sont pas atteintes, sans compter ce qui arrive. Gardées tant que les réserves n'ont pas changé. */
const trous = (m: Monde): readonly Trou[] => trousVus([m.sim.stocks, version(m.sim.stocks), m.sim.entrepots, lieuxDeRangement(m.etat), m.etat.maisons], () => {
  const lieux = lieuxDeRangement(m.etat);
  return [...regles(m)].flatMap(([cle, e]) => {
    const l = lieux.get(cle);
    return l ? gardes(e).flatMap(([r, garder]) => { const la = enStock(m, l, r); return garder - la > RIEN ? [{ e, l, r, garder, la }] : []; }) : [];
  });
});
/** Ce qui manque encore à cette quantité, une fois arrivé tout ce qui est en route ; 0 : le compte est bon. */
export function manqueA(m: Monde, l: LieuDeRangement, r: IdRessource, sauf?: string): number {
  const garder = entrepotDe(m, l)?.regles[r]?.garder;
  return garder ? Math.max(0, garder - enStock(m, l, r) - enRouteVers(m, l, r, sauf).quantite) : 0;
}
/** `presse` : vide, ou en priorité haute. `entame` : il en manque assez pour un voyage. `reste` : le dernier peu, une fois tout le reste fait. */
export type Urgence = 'presse' | 'entame' | 'reste';
/** Le travail de regarnir un entrepôt, pour cette personne ; null : rien à faire, ou rien à prendre. `de` : celui-là seulement. */
export function aRemplir(m: Monde, p: Personne, urgence: Urgence, de?: string): Travail | null {
  if (!m.sim.entrepots || m.sim.importances.approvisionner === 0) return null;
  const liste = trous(m).flatMap((t) => {
    if (de !== undefined && t.e.id !== de) return [];
    const manque = t.garder - t.la - enRouteVers(m, t.l, t.r, p.id).quantite;
    const presse = t.garder - manque <= RIEN || t.e.priorite === 3;
    if (manque < (urgence === 'reste' ? Math.min(ENTREPOTS.miettes, t.garder) : Math.min(CAPACITE_PORTAGE / poidsDe(t.r), t.garder * ENTREPOTS.part)) - 1e-6 || (urgence === 'presse' && !presse) || estInaccessible(m, cleEntrepot(t.e.id, t.r))) return [];
    return [{ ...t, manque, part: 1 - manque / t.garder, d: Math.hypot(t.l.x - p.x, t.l.y - p.y) }];
  }).sort((a, b) => (b.e.priorite ?? 2) - (a.e.priorite ?? 2) || a.part - b.part || a.d - b.d);
  for (const t of liste) {
    const vers = meublePour(m, t.l, t.r, t.l);
    const s = vers && sourcePour(m, t.l, t.r, t.manque, p);
    if (vers && s) return travailVers(cleEntrepot(t.e.id, t.r), vers, { ressource: t.r, de: s.id, vers: vers.id });
  }
  return null;
}
const travailVers = (cle: string, s: Vec, transport?: Travail['transport']): Travail => ({ cle, genre: 'approvisionner', priorite: 2, x: s.x, y: s.y, portee: 1.25, heures: 0, fait: 0, ensemble: 99, ...(transport && { transport }) });
/** Le travail d'une clé `m:…`, pour dire ce que fait quelqu'un ; null : cet entrepôt n'est plus réglé. */
export function travailEntrepot(m: Monde, cle: string): Travail | null {
  const c = deLaCle(cle);
  const e = c && m.sim.entrepots?.find((x) => x.id === c.id);
  const l = e && lieuxDeRangement(m.etat).get(cleDe(m.etat, e.lieu));
  return l && (c!.ressource === '*' || e.regles[c!.ressource]?.garder) ? travailVers(cle, l) : null;
}
/** L'entrepôt le plus proche à qui il manque de cette ressource, et qui a la place. */
export function entrepotQuiManque(m: Monde, r: IdRessource, p: Vec, sauf?: string): Stock | null {
  if (!m.sim.entrepots) return null;
  let [mieux, d]: [Stock | null, number] = [null, ENTREPOTS.loin];
  for (const t of trous(m)) {
    const e = Math.hypot(t.l.x - p.x, t.l.y - p.y);
    if (t.r !== r || e >= d || manqueA(m, t.l, r, sauf) < Math.min(ENTREPOTS.miettes, t.garder) - 1e-6) continue;
    const s = meublePour(m, t.l, r, p);
    if (s) [mieux, d] = [s, e];
  }
  return mieux;
}

// ───────────── Le monde change ─────────────

const additionner = (a: Entrepot['regles'], b: Entrepot['regles']): Entrepot['regles'] => {
  const res: Partial<Record<IdRessource, RegleEntrepot>> = { ...a };
  for (const [r, x] of Object.entries(b) as [IdRessource, RegleEntrepot][]) {
    const y = res[r];
    const somme = (k: 'garder' | 'max'): RegleEntrepot => (x[k] === undefined && y?.[k] === undefined ? {} : { [k]: (x[k] ?? 0) + (y?.[k] ?? 0) });
    res[r] = { ...somme('garder'), ...somme('max') };
  }
  return res;
};
/** Met les réglages d'accord avec ce que le joueur a bâti, réuni, coupé, déplacé ou enlevé (`accorder`, `temps.ts`, et chaque heure : ce qu'on a enlevé n'est démoli qu'au bout d'un moment). Un meuble rangé, une maison rouverte gardent le leur. */
export function accorderEntrepots(m: Monde): void {
  const l = m.sim.entrepots;
  if (!l) return;
  const { etat } = m;
  // Rien n'a été bâti, déplacé ni enlevé depuis la dernière fois : tout s'accorde encore.
  const de = [l, etat.maisons, etat.exterieurs, etat.meubles, etat.enceintes, conteneursDe(etat), m.sim.ranges, version(m.sim.ranges ?? []), m.sim.faits, version(m.sim.faits ?? []), m.sim.batis, version(m.sim.batis ?? [])];
  if (accordes?.length === de.length && de.every((x, i) => x === accordes![i])) return;
  const existe = (id: string): boolean => parIdentifiant(etat.exterieurs).has(id) || parIdentifiant(etat.meubles).has(id) || !!m.sim.ranges?.some((x) => x.id === id) || !!m.sim.faits?.some((x) => x.id === id);
  const res = new Map<string, Entrepot>();
  let change = false;
  for (const e of l) {
    let { lieu } = e;
    if (lieu.genre === 'objet') {
      const { objetId } = lieu;
      if (!existe(objetId)) { change = true; continue; }
      // Mis à l'abri dans un bâtiment : sa quantité est maintenant celle du bâtiment.
      const la = lieuDuStockId(etat, `k:${objetId}`)?.maisonId;
      if (la !== undefined) lieu = { genre: 'maison', maisonId: la, pieces: piecesDe(etat, la) };
    } else {
      const { maisonId: avant, pieces } = lieu;
      const maisonId = maisonDuLieu(etat, lieu);
      const h = parIdentifiant(etat.maisons).get(maisonId);
      if (h) { if (maisonId !== avant || h.pieces.length !== pieces.length || h.pieces.some((p, i) => p.id !== pieces[i])) lieu = { genre: 'maison', maisonId, pieces: h.pieces.map((p) => p.id) }; }
      else if (!avant.startsWith('demeure:') && !(etat.enceintes ?? []).some((x) => x.id === avant) && !m.sim.batis?.some((b) => b.id === avant || b.pieces.some((p) => pieces.includes(p)))) { change = true; continue; }
    }
    const cle = cleDe(etat, lieu);
    const deja = res.get(cle);
    if (lieu !== e.lieu || deja) change = true;
    res.set(cle, deja ? { ...deja, regles: additionner(deja.regles, e.regles) } : lieu === e.lieu ? e : { ...e, lieu });
  }
  if (change) m.sim.entrepots = res.size ? [...res.values()] : undefined;
  else accordes = de;
}
let accordes: readonly unknown[] | null = null;
const piecesDe = (etat: EtatJeu, maisonId: string): string[] => parIdentifiant(etat.maisons).get(maisonId)?.pieces.map((p) => p.id) ?? [];

// ───────────── Les commandes ─────────────

const PAS_ICI = 'Il n’y a pas de rangement ici : pose d’abord un meuble qui garde des choses.';
const lieuDit = (m: Monde, cle: string): LieuDeRangement | undefined => lieuxDeRangement(m.etat).get(cle);
function ecrire(m: Monde, l: LieuDeRangement, r: Entrepot['regles']): void {
  const e = entrepotDe(m, l);
  const autres = (m.sim.entrepots ?? []).filter((x) => x !== e);
  const lieu: LieuEntrepot = l.maisonId === undefined ? { genre: 'objet', objetId: l.objetId! } : { genre: 'maison', maisonId: l.maisonId, pieces: piecesDe(m.etat, l.maisonId) };
  if (Object.keys(r).length) m.sim.entrepots = e ? m.sim.entrepots!.map((x) => (x === e ? { ...e, regles: r } : x)) : [...autres, { id: nouvelId(m, 'entrepot'), lieu, regles: r }];
  else if (e) m.sim.entrepots = autres.length ? autres : undefined;
}
/** Une règle de plus, changée, ou ôtée (`garder` à 0). Le reste de la règle ne bouge pas. */
function avecRegle(regles: Entrepot['regles'], r: IdRessource, garder: number): Entrepot['regles'] {
  const { [r]: avant, ...autres } = regles;
  const { garder: _garder, ...reste } = avant ?? {};
  const regle: RegleEntrepot = { ...reste, ...(garder > 0 && { garder }) };
  if (!Object.keys(regle).length) return autres;
  return { ...regles, [r]: regle };
}
/** « Garde 60 bûches ici. » `cle` : celle du lieu (`lireEntrepots`). 0 : ce n'est plus réglé. */
export const reglerEntrepot = (etat: EtatJeu, cle: string, r: IdRessource, garder: number): ResultatTache =>
  commander(etat, (m) => {
    const l = lieuDit(m, cle);
    if (!l) return { raison: PAS_ICI };
    if (!Object.hasOwn(RESSOURCES, r)) return { raison: 'Cette ressource n’existe pas.' };
    if (!Number.isFinite(garder) || garder < 0) return { raison: 'Choisis une quantité.' };
    const e = entrepotDe(m, l);
    const n = Math.floor(garder);
    if (n) {
      if (!l.meubles.some((k) => accepteLa(m, k, r))) return { raison: phraseAucunMeuble(m, r) };
      const plus = gardeAuPlus(m, l, r, e ? gardes(e) : []);
      if (n > plus) return { raison: plus ? `Il n’y a la place que pour ${plus} ici : pose un rangement de plus.` : 'Toute la place est déjà promise : baisse une autre quantité, ou pose un rangement de plus.' };
    }
    ecrire(m, l, avecRegle(e?.regles ?? {}, r, n));
    return undefined;
  });
/** « Garder ce qu'il y a aujourd'hui » : chaque chose rangée ici devient une quantité à garder. Ce qui était réglé et n'est plus là le reste, tant que cela tient. */
export const garderAujourdhui = (etat: EtatJeu, cle: string): ResultatTache =>
  commander(etat, (m) => {
    const l = lieuDit(m, cle);
    if (!l) return { raison: PAS_ICI };
    const la = new Set(l.meubles.flatMap((k) => entrees(stockDe(m, k.id)?.contenu ?? {}).map(([r]) => r)));
    const vus = [...la].map((r) => [r, Math.floor(enStock(m, l, r) + 1e-6)] as const).filter(([, q]) => q > 0);
    if (!vus.length) return { raison: 'Il n’y a rien ici pour le moment.' };
    let res: Entrepot['regles'] = entrepotDe(m, l)?.regles ?? {};
    for (const [r, q] of vus) res = avecRegle(res, r, q);
    const tenus = [...vus];
    for (const [r, x] of Object.entries(res) as [IdRessource, RegleEntrepot][]) {
      if (!x.garder || vus.some(([y]) => y === r)) continue;
      const q = Math.min(x.garder, gardeAuPlus(m, l, r, tenus));
      if (q !== x.garder) res = avecRegle(res, r, q);
      if (q) tenus.push([r, q]);
    }
    ecrire(m, l, res);
    return undefined;
  });
/** Pourquoi « Le remplir maintenant » ne servirait à rien ; null : il y a de quoi. */
export function refusDeRemplir(m: Monde, p: Personne, id: string): string | null {
  const e = m.sim.entrepots?.find((x) => x.id === id);
  const l = e && lieuxDeRangement(m.etat).get(cleDe(m.etat, e.lieu));
  if (!e || !l) return 'Règle d’abord une quantité à garder.';
  if (aRemplir(m, p, 'reste', id)) return null;
  const lignes = gardes(e).filter(([r, n]) => manqueA(m, l, r) >= Math.min(ENTREPOTS.miettes, n) - 1e-6);
  return lignes.length ? pourquoi(m, l, lignes[0]![0], true) ?? 'Il n’y a rien à y apporter pour le moment.' : 'Tout est là : il n’y a rien à y apporter.';
}

// ───────────── Pour l'écran ─────────────

export interface LigneEntrepot {
  ressource: IdRessource;
  nom: string;
  quantite: number;
  garder: number;
  /** Combien on peut demander au plus, avec les autres quantités. */
  auPlus: number;
  tenue: boolean;
  /** Une phrase : qui en apporte, ou pourquoi il en manque. Absente : le compte est bon. */
  phrase?: string;
  /** Quelqu'un est en route. */
  enRoute?: true;
  /** Il n'y a rien à y faire : cela viendra tout seul. */
  attente?: true;
}
export interface VueEntrepot extends Vec {
  cle: string;
  /** Absent : rien n'est réglé ici. */
  id?: string;
  nom: string;
  maisonId?: string;
  objetId?: string;
  occupe: number;
  capacite: number;
  /** Quantités réglées, et celles qui sont là. */
  reglees: number;
  tenues: number;
}
export interface FicheEntrepot extends VueEntrepot {
  lignes: readonly LigneEntrepot[];
  /** Ce que le lieu sait garder et qui n'est pas réglé, ce qu'il contient d'abord. */
  autres: readonly { ressource: IdRessource; nom: string; quantite: number; auPlus: number }[];
}
/** « Aucun meuble ici ne garde les planches : pose un bûcher. » */
function phraseAucunMeuble(m: Pick<Monde, 'etat'>, r: IdRessource): string {
  const conseil = reserveConseillee(r, minerauxRanges(m.etat));
  return `Aucun meuble ici ne garde ${AVEC_ARTICLE[r]}${conseil ? ` : pose ${conseil}` : ''}.`;
}
const entier = (q: number): number => Math.floor(q + 1e-6);
/** Ce que disent les gens qui s'en chargeront : rien à y faire, sinon patienter. */
const PLUS_TARD = 'Tes gens en apporteront quand ils n’auront rien d’autre à faire. Un transporteur ne fait que cela.';
const OCCUPES = 'Tes transporteurs sont occupés : ils y viendront.';
const viendra = (p: Personne): string => `${p.nom} est ${estFemme(p) ? 'occupée : elle' : 'occupé : il'} y viendra.`;
/** Pourquoi cette quantité n'est pas tenue : une seule raison, la première vraie. `ordre` : c'est le joueur qui s'en charge, la question des porteurs ne se pose pas. */
function pourquoi(m: Monde, l: LieuDeRangement, r: IdRessource, ordre = false): string | null {
  if (!l.meubles.some((k) => accepteLa(m, k, r))) return phraseAucunMeuble(m, r);
  const bras = m.sim.personnes.filter((p) => p.statut === 'solde' && p.autonome);
  if (!ordre && !bras.length) return 'Personne pour porter : engage un transporteur, ou touche « Le remplir maintenant ».';
  if (!l.meubles.some((k) => { const s = stockDe(m, k.id); return s && placeOuverte(m, s, r) >= 0.5; })) {
    const gros = entrees(l.meubles.reduce((c, k) => { for (const [x, q] of entrees(accepteLa(m, k, r) ? stockDe(m, k.id)!.contenu : {})) c = { ...c, [x]: (c[x] ?? 0) + q }; return c; }, {} as Partial<Record<IdRessource, number>>)).sort((a, b) => b[1] - a[1])[0];
    return gros ? `Plus de place : c’est plein ${partitif(gros[0])}.` : 'Plus de place ici.';
  }
  const ailleurs = stocksAvec(m, r).filter((s) => s.genre !== 'foyer' && !s.charrette && lieuDuStockId(m.etat, s.id) !== l);
  if (!ailleurs.length) { const ou = ouTrouver(m.etat, r); return `Il n’y en a plus nulle part${ou ? ` : ${ou}` : ''}.`; }
  const vus = ailleurs.map((s) => ({ s, d: Math.hypot(s.x - l.x, s.y - l.y), libre: libreDans(m, s, r).q >= 0.5 }));
  const libres = vus.filter((x) => x.libre);
  if (!libres.length) {
    for (const { s } of vus) {
      const la = lieuDuStockId(m.etat, s.id);
      if (la && entrepotDe(m, la)?.regles[r]?.garder) return `Le reste est gardé ailleurs : ${nomDuLieu(m.etat, la).toLowerCase()}.`;
      if (la?.maisonId !== undefined && estNourriture(r) && habitee(m, la.maisonId)) return 'Le reste est le manger d’une maison habitée : on n’y touche pas.';
      const promis = s.genre === 'sol' ? promesses(m).get(s.id) : undefined;
      if (promis?.phrase) return `Le reste est déjà promis. ${promis.phrase}`;
    }
    return 'Le reste sert déjà ailleurs.';
  }
  const pres = libres.filter((x) => x.d <= ENTREPOTS.loin);
  if (!pres.length) return `Il y en a, mais trop loin : ${Math.round(Math.min(...libres.map((x) => x.d)))} m.`;
  const cle = pres.every(({ s }) => estInaccessible(m, s.id)) ? pres[0]!.s.id : l.meubles.filter((k) => accepteLa(m, k, r)).every((k) => estInaccessible(m, k.id)) ? l.meubles.find((k) => accepteLa(m, k, r))!.id : undefined;
  if (cle !== undefined) return PHRASES_MOTIF[m.sim.motifs?.[cle] ?? 'murs'];
  if (ordre) return null;
  const metier = bras.filter((p) => p.vocation === 'transporteur' || p.vocation === 'charretier');
  return !metier.length ? PLUS_TARD : metier.length > 1 ? OCCUPES : viendra(metier[0]!);
}
/** « Halle », « Chez toi », « Maison 2 », « Bûcher »… */
export function nomDuLieu(etat: EtatJeu, l: LieuDeRangement): string {
  if (l.maisonId !== undefined) return nomDuBatiment(etat, l.maisonId);
  const type = l.meubles[0]!.type;
  // Deux bûchers dehors ne se confondent pas.
  const pareils = [...lieuxDeRangement(etat).values()].filter((x) => x.maisonId === undefined && x.meubles[0]!.type === type);
  return `${nomDuRangement(type)}${pareils.length > 1 ? ` ${pareils.indexOf(l) + 1}` : ''}`;
}
/** Une maison, une halle ou une demeure creusée. */
export function nomDuBatiment(etat: EtatJeu, id: string): string {
  const h = parIdentifiant(etat.maisons).get(id);
  if (!h) return 'Dans la montagne';
  const halle = (x: typeof h): boolean => x.pieces.length > 0 && x.pieces.every((p) => estHalle(x, p.id));
  const memes = etat.maisons.filter((x) => halle(x) === halle(h));
  const n = memes.length > 1 ? ` ${memes.indexOf(h) + 1}` : '';
  return halle(h) ? `Halle${n}` : n ? `Maison${n}` : 'Chez toi';
}
const tenue = (la: number, garder: number): boolean => garder - la < Math.min(ENTREPOTS.miettes, garder) - 1e-6;
function vueLieu(m: Monde, l: LieuDeRangement): VueEntrepot {
  const e = entrepotDe(m, l);
  const g = e ? gardes(e) : [];
  return {
    cle: l.cle, ...(e && { id: e.id }), nom: nomDuLieu(m.etat, l), x: l.x, y: l.y, ...(l.maisonId !== undefined && { maisonId: l.maisonId }), ...(l.objetId !== undefined && { objetId: l.objetId }),
    occupe: l.meubles.reduce((n, k) => n + total(stockDe(m, k.id)?.contenu ?? {}), 0), capacite: l.meubles.reduce((n, k) => n + contenance(k), 0), reglees: g.length, tenues: g.filter(([r, n]) => tenue(enStock(m, l, r), n)).length,
  };
}
/** Tous les lieux où l'on peut régler des quantités : les réglés d'abord. */
export const vueEntrepots = (m: Monde): VueEntrepot[] => (m.sim.seulement ? [] : [...lieuxDeRangement(m.etat).values()].map((l) => vueLieu(m, l)).sort((a, b) => Number(b.reglees > 0) - Number(a.reglees > 0)));
export function ficheEntrepot(m: Monde, cle: string): FicheEntrepot | null {
  const l = m.sim.seulement ? undefined : lieuxDeRangement(m.etat).get(cle);
  if (!l) return null;
  const e = entrepotDe(m, l);
  const g = e ? gardes(e) : [];
  const lignes = g.map(([r, garder]): LigneEntrepot => {
    const la = enStock(m, l, r);
    const bon = tenue(la, garder);
    const route = bon ? null : enRouteVers(m, l, r);
    const phrase = route?.qui ? `${route.qui.id === ID_JOUEUR ? 'Ton personnage' : route.qui.nom} en apporte ${Math.max(1, entier(route.quantite))}.` : bon ? null : pourquoi(m, l, r);
    const attente = !!phrase && !route?.qui && (phrase === PLUS_TARD || phrase === OCCUPES || m.sim.personnes.some((p) => phrase === viendra(p)));
    return { ressource: r, nom: RESSOURCES[r].nom, quantite: la, garder, auPlus: gardeAuPlus(m, l, r, g), tenue: bon, ...(phrase && { phrase }), ...(route?.qui && { enRoute: true as const }), ...(attente && { attente: true as const }) };
  });
  const autres = (Object.keys(RESSOURCES) as IdRessource[]).flatMap((r) => (g.some(([x]) => x === r) || !l.meubles.some((k) => accepteLa(m, k, r)) ? [] : [{ ressource: r, nom: RESSOURCES[r].nom, quantite: enStock(m, l, r), auPlus: gardeAuPlus(m, l, r, g) }])).sort((a, b) => b.quantite - a.quantite);
  return { ...vueLieu(m, l), lignes, autres };
}
