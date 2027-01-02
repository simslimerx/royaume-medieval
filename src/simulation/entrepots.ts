import { estPrise, estPrive, peutSeServir } from './terres';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { pieceSous } from '../modele';
import { parIdentifiant } from '../modele/index-spatial';
import type { Vec } from '../rendu/contrat';
import { estFemme } from './embauche';
import { forceAvec, portage } from './attelage';
import { meubleDe } from './bati';
import { PHRASES_MOTIF } from './chemin';
import type { Consigne, Personne, Priorite, Stock } from './contrat';
import { CAPACITE_PORTAGE } from './donnees/besoins';
import { CARAVANE } from './donnees/caravane';
import { ID_JOUEUR } from './donnees/depart';
import { maisonsPrises } from './familles-union';
import { ETABLE, MANGEOIRE } from './donnees/elevage';
import { ENTREPOTS } from './donnees/entrepots';
import { FOURNEES } from './donnees/rangement';
import { AVEC_ARTICLE } from './donnees/ressources';
import type { Entrepot, LieuEntrepot, RegleEntrepot } from './entrepots-etat';
import { ateliersPoses, ouTrouver } from './fours';
import { leBatiment, nomDuBatiment } from './noms-lieux';
import { MINUTES_JOUR, type Monde, RIEN, entrees, memoire, nouvelId, quantite, total, version } from './monde';
import { commentSeFabrique, fabricationDe } from './production';
import { partLibre, partitif, promesses } from './ramassage';
import { attraitDuRangement, nomDuRangement } from './rangement';
import { logementDe } from './roche';
import { repartirCases } from './cases';
import { ressourcesDuPays } from './lingots';
import { type Conteneur, abordStock, capaciteIci, casesDe, chargeDe, conteneursDe, contenancePour, estNourriture, faitPourGarder, minerauxRanges, placePour, poidsDe, reserveConseillee, sansCouper, stockDe, stocksAvec, tientDansLeSac } from './stocks';
import { direFerme, horsDAtteinte, nomDuStock, stockHorsDAtteinte } from './atteindre';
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
export const lieuxDeRangement = (etat: EtatJeu): ReadonlyMap<string, LieuDeRangement> => lieuxVus([conteneursDe(etat), maisonsPrises(etat)], () => {
  const prises = maisonsPrises(etat);
  const par = new Map<string, LieuDeRangement & { meubles: Conteneur[] }>();
  for (const k of conteneursDe(etat).values()) {
    if (k.genre !== 'reserve' || !estRangement(k.type)) continue;
    const maisonId = k.maisonId ?? pieceSous(etat, k)?.maison.id;
    // Là où vit une famille : on n'y range rien, et l'on n'y prend rien. Sa quantité réglée attend que la maison revienne.
    if (maisonId !== undefined && prises.has(maisonId)) continue;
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
/** Les entrepôts réglés, avec le lieu où ils sont aujourd'hui. */
export const entrepotsRegles = (m: Pick<Monde, 'etat' | 'sim'>): { l: LieuDeRangement; e: Entrepot }[] => (m.sim.entrepots ? [...regles(m)].flatMap(([cle, e]) => { const l = lieuxDeRangement(m.etat).get(cle); return l ? [{ l, e }] : []; }) : []);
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
let dernieres: { meubles: unknown; maisons: unknown; entrepots: unknown; r: ReturnType<typeof regleesDe> } | null = null;
/** La même, sans rien allouer tant que rien n'est posé, bâti ni réglé : on la demande des milliers de fois par pas. */
const reglees = (m: Pick<Monde, 'etat' | 'sim'>): ReturnType<typeof regleesDe> => {
  const meubles = conteneursDe(m.etat);
  if (dernieres?.meubles !== meubles || dernieres.maisons !== m.etat.maisons || dernieres.entrepots !== m.sim.entrepots) dernieres = { meubles, maisons: m.etat.maisons, entrepots: m.sim.entrepots, r: regleesDe(m) };
  return dernieres.r;
};
/** Par meuble : `promis`, la place qui attend chaque quantité, et `tout`, leur somme. `marge` : ce qui tient encore sous chaque « au plus ». */
interface Parts { meubles: ReadonlyMap<string, { promis: ReadonlyMap<IdRessource, number>; tout: number; /** Un rangement à cases : la place que les autres quantités y ôtent à celle-ci. */ autres?: (r: IdRessource) => number }>; marge: ReadonlyMap<IdRessource, number> }
/** Le dernier partage de chaque entrepôt, et ce dont il venait : tant qu'aucun de SES meubles n'a changé, il vaut toujours. */
const partages = new WeakMap<Entrepot, { l: LieuDeRangement; fours: unknown; cases: unknown; stocks: readonly (Stock | undefined)[]; /** Où ils sont dans la liste : le même objet au même rang, rien n'a changé. */ rangs: readonly number[]; parts: Parts; liste: unknown; version: number }>();
let dernier: { e: Entrepot; l: LieuDeRangement; fours: unknown; cases: unknown; liste: unknown; version: number; parts: Parts } | null = null;
function partager(m: Monde, l: LieuDeRangement, e: Entrepot): Parts {
  const fours = m.etat.simulation?.fours;
  const cases = m.etat.simulation?.cases;
  // Souvent le même que la fois d'avant.
  if (dernier?.e === e && dernier.l === l && dernier.fours === fours && dernier.cases === cases && dernier.liste === m.sim.stocks && dernier.version === version(m.sim.stocks)) return dernier.parts;
  const parts = partagerDe(m, l, e, fours, cases);
  dernier = { e, l, fours, cases, liste: m.sim.stocks, version: version(m.sim.stocks), parts };
  return parts;
}
function partagerDe(m: Monde, l: LieuDeRangement, e: Entrepot, fours: unknown, cases: unknown): Parts {
  const vu = partages.get(e);
  const v = version(m.sim.stocks);
  const pareil = !!vu && vu.l === l && vu.fours === fours && vu.cases === cases;
  if (pareil && vu.liste === m.sim.stocks && vu.version === v) return vu.parts;
  if (pareil && vu.stocks.every((s, i) => s !== undefined && s === m.sim.stocks[vu.rangs[i]!])) {
    [vu.liste, vu.version] = [m.sim.stocks, v];
    return vu.parts;
  }
  const stocks = l.meubles.map((k) => stockDe(m, k.id));
  const manques = gardes(e).map(([x, n]) => [x, n - enStock(m, l, x)] as const).filter(([, n]) => n > RIEN);
  const places = l.meubles.flatMap((k, j) => (stocks[j] ? placesDe(m, k, stocks[j]!.contenu).map((p) => ({ ...p, j })) : []));
  const mis = repartir(manques.map(([, n]) => n), places.map((p) => p.libre), (i, p) => places[p]!.accepte(manques[i]![0]));
  const misLa = (i: number, j: number): number => places.reduce((n, p, x) => n + (p.j === j ? mis[i]![x]! : 0), 0);
  /** Une case qui attend autre chose n'est plus à prendre ; ailleurs, seulement la part promise. */
  const otee = (j: number, r: IdRessource): number => places.reduce((n, p, x) => n + (p.j === j && p.accepte(r) && manques.some(([y], i) => y !== r && mis[i]![x]! > RIEN) ? p.libre : 0), 0);
  const parts: Parts = {
    meubles: new Map(l.meubles.map((k, j) => { const promis = new Map(manques.flatMap(([x], i) => (misLa(i, j) > RIEN ? [[x, misLa(i, j)] as const] : []))); return [k.id, { promis, tout: [...promis.values()].reduce((n, q) => n + q, 0), ...(casesDe(m.etat, k) && promis.size > 0 && { autres: (r: IdRessource) => otee(j, r) }) }] as const; })),
    marge: new Map((Object.entries(e.regles) as [IdRessource, RegleEntrepot][]).flatMap(([x, { max }]) => (max === undefined ? [] : [[x, Math.max(0, max - enStock(m, l, x))] as const]))),
  };
  partages.set(e, { l, fours, cases, stocks, rangs: stocks.map((s) => (s ? m.sim.stocks.indexOf(s) : -1)), parts, liste: m.sim.stocks, version: v });
  return parts;
}
/** Les places de ce meuble : une seule, ou une par case. `libre` : ce qui y tient encore. */
function placesDe(m: Pick<Monde, 'etat' | 'sim'>, k: Conteneur, contenu: Stock['contenu']): { libre: number; accepte: (r: IdRessource) => boolean }[] {
  const x = casesDe(m.etat, k);
  if (!x) return [{ libre: Math.max(0, contenance(m, k) - total(contenu)), accepte: (r) => accepteLa(m, k, r) }];
  return repartirCases(contenu, x.choix, x.par).cases.map((c) => ({ libre: x.par - c.quantite, accepte: (r) => accepteLa(m, k, r) && (c.choix === null ? c.ressource === null || c.ressource === r : c.choix === r) }));
}
/** Ce que ce meuble contient, plein à ras bord. */
const contenance = (m: Pick<Monde, 'etat'>, k: Conteneur): number => capaciteIci(m.etat, k.type)!.quantite;
/** De cette place libre, ce que les réglages laissent à cette ressource : ni ce qui attend les autres quantités à garder, ni rien au-delà du « au plus » de son bâtiment. */
export function placeReglee(m: Monde, s: Stock, r: IdRessource, place: number): number {
  if (place <= 0 || !m.sim.entrepots) return Math.max(0, place);
  const ici = s.genre === 'reserve' ? reglees(m).get(s.id) : undefined;
  if (!ici) return place;
  const { meubles, marge } = partager(m, ici.l, ici.e);
  // La place des AUTRES quantités : sans cela, le bûcher se remplit de bûches et les planches n'y entrent plus.
  const x = meubles.get(s.id);
  return sansCouper(r, Math.max(0, Math.min(place - (x?.autres ? x.autres(r) : x?.tout ? x.tout - (x.promis.get(r) ?? 0) : 0), marge.get(r) ?? Infinity)));
}
/** Place libre pour cette ressource, réglages compris. */
export const placeOuverte = (m: Monde, s: Stock, r: IdRessource): number => placeReglee(m, s, r, placePour(m.etat, s, r));
/** Combien on peut demander de garder au plus : ce que les meubles du lieu contiennent, une fois servies les autres quantités. */
export function gardeAuPlus(m: Pick<Monde, 'etat' | 'sim'>, l: LieuDeRangement, r: IdRessource, autres: readonly (readonly [IdRessource, number])[]): number {
  const tous = [...autres.filter(([x]) => x !== r), [r, l.meubles.reduce((n, k) => n + contenance(m, k), 0)] as const];
  const places = l.meubles.flatMap((k) => placesDe(m, k, {}));
  const mis = repartir(tous.map(([, n]) => n), places.map((p) => p.libre), (i, j) => places[j]!.accepte(tous[i]![0]));
  return Math.floor(mis.at(-1)!.reduce((n, x) => n + x, 0) + 1e-6);
}
const accepteLa = (m: Pick<Monde, 'etat' | 'sim'>, k: Conteneur, r: IdRessource): boolean => { const s = stockDe(m, k.id); return !!s && contenancePour(m.etat, s, r) !== null; };

/** Le meuble du lieu où poser cette ressource : le plus proche, en préférant celui où elle se garde le mieux. `depuis` : d'où l'on doit pouvoir y aller. */
export function meublePour(m: Monde, l: LieuDeRangement, r: IdRessource, p: Vec, depuis: Vec = p): Stock | null {
  let [mieux, d]: [Stock | null, number] = [null, Infinity];
  for (const k of l.meubles) {
    const s = stockDe(m, k.id);
    if (!s || estInaccessible(m, s.id) || placeOuverte(m, s, r) < 0.5 || stockHorsDAtteinte(m, s, depuis)) continue;
    const e = (1 + Math.hypot(s.x - p.x, s.y - p.y)) * attraitDuRangement(m, s, r);
    if (e < d) [mieux, d] = [s, e];
  }
  return mieux;
}

// ───────────── Ce qui est en route ─────────────

const alleesVues = memoire<Allees>();
interface Allees { porteurs: readonly Personne[]; vers: ReadonlyMap<string, readonly Personne[]>; de: ReadonlyMap<string, readonly Personne[]>; ouvriers: readonly Personne[] }
/** Qui porte, qui va prendre où (ou en a reçu l'ordre), et qui travaille : la liste des gens lue une seule fois par choix, et non pour chaque tas. Dans l'ordre de la liste. */
export const allees = (m: Pick<Monde, 'sim'>): Allees => alleesVues([m.sim.personnes, version(m.sim.personnes)], () => {
  const [porteurs, ouvriers, de, vers] = [[] as Personne[], [] as Personne[], new Map<string, Personne[]>(), new Map<string, Personne[]>()];
  const noter = (ou: Map<string, Personne[]>, id: string | undefined, q: Personne): void => { if (id === undefined) return; const l = ou.get(id); if (!l) ou.set(id, [q]); else if (l.at(-1) !== q) l.push(q); };
  for (const q of m.sim.personnes) {
    const a = q.activite;
    if (a.genre === 'porter') { porteurs.push(q); noter(vers, a.vers, q); if (a.etape === 'aller') { noter(de, a.de, q); noter(de, a.puis?.de, q); } }
    else if (a.genre === 'travailler') ouvriers.push(q);
    for (const o of q.ordres) if (o.genre === 'porter') noter(de, o.de, q);
  }
  return { porteurs, vers, de, ouvriers };
});

/** Ce qu'il chargera encore de cette ressource, là où il va : ce qui tient dans ses bras, ou sur la bête qu'il prend. */
export function chargeProbable(m: Pick<Monde, 'sim'>, q: Personne, r: IdRessource): number {
  const { attele } = q.activite;
  const force = attele && attele !== 'non' && attele.avec !== q.mene?.avec ? forceAvec(m.sim, attele.avec, attele.bete) : portage(m, q);
  return Math.max(0, force - chargeDe(q.porte)) / poidsDe(r);
}
/** Va-t-il prendre de cela dans ce stock, tout de suite ou après ce qu'il ramasse en passant ? */
export const vaPrendre = ({ genre, etape, de, ressource, puis }: Personne['activite'], id: string, r: IdRessource): boolean => genre === 'porter' && etape === 'aller' && ((de === id && ressource === r) || (puis?.de === id && puis.ressource === r));
/** Ce que d'autres apportent en ce moment dans ce lieu, dans les bras ou encore à charger. */
export function enRouteVers(m: Pick<Monde, 'sim' | 'etat'>, l: LieuDeRangement, r: IdRessource, sauf?: string): { quantite: number; qui?: Personne } {
  let n = 0;
  let qui: Personne | undefined;
  for (const q of allees(m).porteurs) {
    const a = q.activite;
    if (a.vers === undefined || q.id === sauf || !l.meubles.some((k) => k.id === a.vers)) continue;
    const la = a.puis ?? a;
    const x = quantite(q.porte, r) + (a.etape === 'aller' && la.ressource === r ? Math.min(chargeProbable(m, q, r), quantite(stockDe(m, la.de)?.contenu ?? {}, r)) : 0);
    if (x <= RIEN) continue;
    n += x;
    qui ??= q;
  }
  return { quantite: n, ...(qui && { qui }) };
}
/** Ce que d'autres vont prendre dans cette réserve. */
const enPartance = (m: Pick<Monde, 'sim'>, id: string, r: IdRessource, sauf?: string): number => (allees(m).de.get(id) ?? []).reduce((n, q) => n + (q.id !== sauf && vaPrendre(q.activite, id, r) ? chargeProbable(m, q, r) : 0), 0);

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
  if (m.sim.terres) {
    const p = sauf === undefined ? undefined : m.sim.personnes.find((x) => x.id === sauf);
    if (p ? !peutSeServir(m, p, s, r) : estPrise(m, s)) return rien;
  }
  if (s.genre === 'sol') return { q: s.baluchon && tientDansLeSac(r) ? 0 : partLibre(m, s, r, sauf), rang: 1 };
  const l = lieuDuStockId(m.etat, s.id);
  // Rien ne reste dans un dépôt de transit : on y prend avant d'aller ailleurs.
  if (l && entrepotDe(m, l)?.transit) return { q: Math.max(0, la - enPartance(m, s.id, r, sauf)), rang: 1 };
  // Une auge, un fumoir, la caravane : ce qu'il y a là y reste. Un ornement aussi. Le poisson une fois fumé, lui, s'emporte.
  if (!l) return r === 'poisson_fume' && FOURNEES[conteneursDe(m.etat).get(s.id)?.type ?? '']?.quoi === 'frais' ? { q: Math.max(0, la - enPartance(m, s.id, r, sauf)), rang: 2 } : rien;
  const parti = enPartance(m, s.id, r, sauf);
  const regle = entrepotDe(m, l)?.regles[r];
  const chezEux = estNourriture(r) && l.maisonId !== undefined && habitee(m, l.maisonId);
  // Des vivres chez quelqu'un : ce qui passe le « au plus » s'en va, le reste est à lui.
  const garder = regle?.garder ?? (chezEux ? regle?.max : undefined);
  if (garder !== undefined) {
    const partis = l.meubles.reduce((n, k) => n + enPartance(m, k.id, r, sauf), 0);
    return { q: Math.max(0, Math.min(la - parti, enStock(m, l, r) - garder - partis)), rang: 3 };
  }
  if (chezEux) return rien;
  return { q: Math.max(0, la - parti), rang: 2 };
}
/** Ce qui peut sortir de ce stock sans que son entrepôt descende sous la quantité que le joueur y garde. */
export function horsDeLaGarde(m: Pick<Monde, 'etat' | 'sim'>, s: Stock, r: IdRessource): number {
  const la = quantite(s.contenu, r);
  const l = m.sim.entrepots ? lieuDuStockId(m.etat, s.id) : null;
  const garder = l && entrepotDe(m, l)?.regles[r]?.garder;
  return garder ? Math.max(0, Math.min(la, enStock(m, l, r) - garder)) : la;
}
/** Ce que le joueur garde de cette ressource, tous entrepôts confondus. */
export const gardeEnTout = (m: Pick<Monde, 'etat' | 'sim'>, r: IdRessource): number => (m.sim.entrepots ?? []).reduce((n, e) => n + (e.regles[r]?.garder ?? 0), 0);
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
/** Le trop-plein de cet entrepôt, à porter ailleurs. */
const cleTrop = (id: string, r: IdRessource): string => `${CLE}${id}/-${r}`;
/** « m:<entrepôt>/<ressource> » ; `trop` : « m:<entrepôt>/-<ressource> », on en emporte. */
export function deLaCle(cle: string | undefined): { id: string; ressource: IdRessource | '*'; trop?: true } | null {
  if (!cle?.startsWith(CLE)) return null;
  const i = cle.lastIndexOf('/');
  const trop = cle[i + 1] === '-';
  return { id: cle.slice(CLE.length, i), ressource: cle.slice(i + (trop ? 2 : 1)) as IdRessource | '*', ...(trop && { trop }) };
}
export interface Trou { e: Entrepot; l: LieuDeRangement; r: IdRessource; garder: number; la: number }
const trousVus = memoire<readonly Trou[]>();
/** Les quantités qui ne sont pas atteintes, sans compter ce qui arrive. Gardées tant que les réserves n'ont pas changé. */
export const quantitesManquantes = (m: Monde): readonly Trou[] => trousVus([m.sim.stocks, version(m.sim.stocks), m.sim.entrepots, lieuxDeRangement(m.etat), m.etat.maisons], () => {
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
  const liste = quantitesManquantes(m).flatMap((t) => {
    if (de !== undefined && t.e.id !== de) return [];
    const manque = t.garder - t.la - enRouteVers(m, t.l, t.r, p.id).quantite;
    const presse = t.e.priorite === 3 || (t.garder - manque <= RIEN && t.e.priorite !== 1);
    if (manque < (urgence === 'reste' ? Math.min(ENTREPOTS.miettes, t.garder) : Math.min(CAPACITE_PORTAGE / poidsDe(t.r), t.garder * ENTREPOTS.part)) - 1e-6 || (urgence === 'presse' && !presse) || estInaccessible(m, cleEntrepot(t.e.id, t.r))) return [];
    return [{ ...t, manque, part: 1 - manque / t.garder, d: Math.hypot(t.l.x - p.x, t.l.y - p.y) }];
  }).sort((a, b) => (b.e.priorite ?? 2) - (a.e.priorite ?? 2) || a.part - b.part || a.d - b.d);
  for (const t of liste) {
    const vers = meublePour(m, t.l, t.r, t.l, p);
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
  return l && (c!.ressource === '*' || (c!.trop ? e.transit || e.regles[c!.ressource]?.max !== undefined : e.regles[c!.ressource]?.garder)) ? travailVers(cle, l) : null;
}

// ───────────── Le trop-plein ─────────────

const tropVus = memoire<readonly { e: Entrepot; l: LieuDeRangement; r: IdRessource; max: number }[]>();
/** Les ressources qui passent leur « au plus », sans compter ce que l'on emporte déjà. */
const debordent = (m: Monde): ReturnType<typeof tropVus> => tropVus([m.sim.stocks, version(m.sim.stocks), m.sim.entrepots, lieuxDeRangement(m.etat), m.etat.maisons], () => [...regles(m)].flatMap(([cle, e]) => {
  const l = lieuxDeRangement(m.etat).get(cle);
  // D'un dépôt de transit, tout s'en va.
  if (l && e.transit) return [...new Set(l.meubles.flatMap((k) => entrees(stockDe(m, k.id)?.contenu ?? {}).map(([r]) => r)))].flatMap((r) => (enStock(m, l, r) >= Math.min(0.5, ENTREPOTS.miettes) ? [{ e, l, r, max: 0 }] : []));
  return l ? (Object.entries(e.regles) as [IdRessource, RegleEntrepot][]).flatMap(([r, { max }]) => (max !== undefined && enStock(m, l, r) - max >= ENTREPOTS.miettes - 1e-6 ? [{ e, l, r, max }] : [])) : [];
}));
/** Ce qu'il y a de trop ici, une fois parti ce que d'autres viennent prendre. */
export function tropDe(m: Monde, id: string, r: IdRessource, sauf?: string): number {
  const x = debordent(m).find((t) => t.e.id === id && t.r === r);
  return x ? Math.max(0, enStock(m, x.l, r) - x.max - x.l.meubles.reduce((n, k) => n + enPartance(m, k.id, r, sauf), 0)) : 0;
}
/** Un atelier est posé dans ce bâtiment. */
const aUnAtelier = (m: Monde, l: LieuDeRangement): boolean => l.maisonId !== undefined && !!m.sim.fours && ateliersPoses(m).some((e) => pieceSous(m.etat, e)?.maison.id === l.maisonId);
/** Où porter ce trop-plein : l'entrepôt à qui il en manque, sinon le rangement le plus proche qui en veut bien. Null : nulle part, et il reste où il est, jamais par terre. */
function ailleurs(m: Monde, l: LieuDeRangement, r: IdRessource, sauf?: string, ordre: readonly LieuDeRangement[] = []): Stock | null {
  // Ses dépôts à lui d'abord, dans l'ordre de sa liste : celui à qui il en manque, puis celui qui a la place. Un atelier ne reçoit que ce qu'on y garde.
  for (const x of ordre) if (x !== l && manqueA(m, x, r, sauf) >= ENTREPOTS.miettes - 1e-6) { const s = meublePour(m, x, r, l); if (s) return s; }
  const manque = entrepotQuiManque(m, r, l, sauf);
  if (manque) return manque;
  for (const x of ordre) if (x !== l && !estTransit(m, x) && !aUnAtelier(m, x)) { const s = meublePour(m, x, r, l); if (s) return s; }
  let [mieux, d]: [Stock | null, number] = [null, ENTREPOTS.loin];
  for (const x of lieuxDeRangement(m.etat).values()) {
    if (estTransit(m, x)) continue;
    const e = Math.hypot(x.x - l.x, x.y - l.y);
    const s = x !== l && e < d ? meublePour(m, x, r, l) : null;
    if (s) [mieux, d] = [s, e];
  }
  return mieux;
}
/** Le travail d'emporter un trop-plein ; null : rien ne déborde, ou il n'y a de place nulle part ailleurs. */
export function aDegager(m: Monde, p: Personne, de?: string): Travail | null {
  if (!m.sim.entrepots || m.sim.importances.approvisionner === 0) return null;
  const loin = (l: Vec): number => Math.hypot(l.x - p.x, l.y - p.y);
  for (const { e, l, r } of [...debordent(m)].sort((a, b) => Number(!!b.e.transit) - Number(!!a.e.transit) || loin(a.l) - loin(b.l))) {
    if ((de !== undefined && e.id !== de) || tropDe(m, e.id, r, p.id) < (e.transit ? 0.5 : ENTREPOTS.miettes) - 1e-6) continue;
    const s = l.meubles.map((k) => stockDe(m, k.id)).filter((x) => !!x && !estInaccessible(m, x.id) && libreDans(m, x, r, p.id).q >= 0.5).sort((a, b) => quantite(b!.contenu, r) - quantite(a!.contenu, r))[0];
    const vers = s && ailleurs(m, l, r, p.id, sesDepots(m, p));
    if (vers) return travailVers(cleTrop(e.id, r), vers, { ressource: r, de: s.id, vers: vers.id });
  }
  return null;
}
// ───────────── Le transit, et les dépôts d'une liste ─────────────

export const estTransit = (m: Pick<Monde, 'etat' | 'sim'>, l: Pick<LieuDeRangement, 'cle'> | undefined): boolean => !!entrepotDe(m, l)?.transit;
/** Le dépôt dont parle un de ses travaux ; absent : il n'est plus là. */
export const lieuDeLaConsigne = (m: Pick<Monde, 'etat'>, c: Pick<Consigne, 'depot'>): LieuDeRangement | undefined => (c.depot ? lieuxDeRangement(m.etat).get(cleDe(m.etat, c.depot)) : undefined);
/** Les dépôts de sa liste, dans l'ordre. */
const sesDepots = (m: Monde, p: Personne): LieuDeRangement[] => p.consignes.flatMap((c) => (c.travaux.includes('approvisionner') ? lieuDeLaConsigne(m, c) ?? [] : []));
/** Porter est son affaire : il ne dépose pas au transit, il le vide. */
export const porteLesDepots = (p: Pick<Personne, 'vocation' | 'statut' | 'consignes'>): boolean => p.statut === 'solde' && (p.vocation === 'transporteur' || p.consignes.some((c) => c.travaux.includes('approvisionner')));
/** Ce que demande « Remplir les dépôts », ou « Remplir la Forge ». Le dernier peu attend que le reste de sa liste soit fait (`reste`). */
export function remplirSelonSaListe(m: Monde, p: Personne, c: Consigne, reste = false): Travail | null {
  if (!c.travaux.includes('approvisionner') || !m.sim.entrepots) return null;
  const e = c.depot ? entrepotDe(m, lieuDeLaConsigne(m, c)) : undefined;
  if (c.depot && !e) return null;
  if (e?.transit) return aDegager(m, p, e.id);
  return aRemplir(m, p, reste ? 'reste' : 'entame', e?.id) ?? (c.depot ? null : aDegager(m, p));
}
/** Ce travail est-il pour ce dépôt-là ? */
export const pourCeDepot = (m: Pick<Monde, 'etat' | 'sim'>, c: Consigne, cle: string): boolean => !c.depot || deLaCle(cle)?.id === entrepotDe(m, lieuDeLaConsigne(m, c))?.id;
/** Ce qu'on y laisserait n'en sortirait plus : ses gens n'ont pas le droit d'y reprendre. */
export const transitFerme = (m: Monde, p: Personne, l: LieuDeRangement | undefined): boolean => !!l && l.meubles.some((k) => { const s = stockDe(m, k.id); return !!s && !peutSeServir(m, p, s); });
/** Le dépôt de transit le plus proche où laisser cela ; null : il n'y en a pas, pas de place, ou pas dans une zone commune (sauf pour le joueur, `lui`). */
export function transitEnPassant(m: Monde, r: IdRessource, p: Vec, lui = false): Stock | null {
  if (!m.sim.entrepots?.some((e) => e.transit)) return null;
  let [mieux, d]: [Stock | null, number] = [null, ENTREPOTS.loin];
  for (const { l, e } of entrepotsRegles(m)) {
    if (!e.transit) continue;
    const s = meublePour(m, l, r, p);
    const x = s && (lui || !estPrive(m, s)) ? Math.hypot(s.x - p.x, s.y - p.y) : Infinity;
    if (x <= d) [mieux, d] = [s, x];
  }
  return mieux;
}
/** L'entrepôt à qui il manque de cette ressource, et qui a la place : le plus prioritaire, puis le plus proche. */
export function entrepotQuiManque(m: Monde, r: IdRessource, p: Vec, sauf?: string): Stock | null {
  if (!m.sim.entrepots) return null;
  let [mieux, d, rang]: [Stock | null, number, number] = [null, ENTREPOTS.loin, 0];
  for (const t of quantitesManquantes(m)) {
    if (t.r !== r) continue;
    const e = Math.hypot(t.l.x - p.x, t.l.y - p.y);
    const n = t.e.priorite ?? 2;
    if (e >= ENTREPOTS.loin || n < rang || (n === rang && e >= d) || manqueA(m, t.l, r, sauf) < Math.min(ENTREPOTS.miettes, t.garder) - 1e-6) continue;
    const s = meublePour(m, t.l, r, p);
    if (s) [mieux, d, rang] = [s, e, n];
  }
  return mieux;
}

// ───────────── Le monde change ─────────────

const sansTransit = ({ transit: _transit, ...e }: Entrepot): Entrepot => e;
const additionner = (a: Entrepot['regles'], b: Entrepot['regles']): Entrepot['regles'] => {
  const res: Partial<Record<IdRessource, RegleEntrepot>> = { ...a };
  for (const [r, x] of Object.entries(b) as [IdRessource, RegleEntrepot][]) {
    const y = res[r];
    const garder = (x.garder ?? 0) + (y?.garder ?? 0);
    // Sans « au plus » d'un côté, ce qu'on y garde compte tout de même.
    const max = x.max === undefined && y?.max === undefined ? undefined : (x.max ?? x.garder ?? 0) + (y?.max ?? y?.garder ?? 0);
    res[r] = { ...(garder && { garder }), ...(max !== undefined && { max }) };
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
    res.set(cle, deja ? avecPriorite({ ...sansTransit(deja), ...(deja.transit && e.transit && { transit: true as const }), regles: additionner(deja.regles, e.regles) }, Math.max(deja.priorite ?? 2, e.priorite ?? 2) as Priorite) : lieu === e.lieu ? e : { ...e, lieu });
  }
  if (change) m.sim.entrepots = res.size ? [...res.values()] : undefined;
  else accordes = de;
}
let accordes: readonly unknown[] | null = null;
/** Chaque heure : depuis quand une quantité manque sans que personne ne s'en charge. Le même objet tant que rien n'a changé. */
export function noterManques(m: Monde): void {
  if (!m.sim.entrepots) return;
  let change = false;
  const l = m.sim.entrepots.map((e) => {
    const lieu = lieuxDeRangement(m.etat).get(cleDe(m.etat, e.lieu));
    let { regles: res } = e;
    for (const [r, x] of Object.entries(e.regles) as [IdRessource, RegleEntrepot][]) {
      const la = lieu ? enStock(m, lieu, r) : 0;
      const manque = !!lieu && (x.garder && !tenue(la, x.garder) ? !enRouteVers(m, lieu, r).qui && (fabricationDe(m, r)?.etat ?? 'bloque') === 'bloque' : deTrop(la, x) > 0 && !ailleurs(m, lieu, r));
      if (manque === (x.depuis !== undefined)) continue;
      const { depuis: _depuis, ...reste } = x;
      res = { ...res, [r]: manque ? { ...reste, depuis: m.sim.pas } : reste };
    }
    if (res === e.regles) return e;
    change = true;
    return { ...e, regles: res };
  });
  if (change) m.sim.entrepots = l;
}
const piecesDe = (etat: EtatJeu, maisonId: string): string[] => parIdentifiant(etat.maisons).get(maisonId)?.pieces.map((p) => p.id) ?? [];

// ───────────── Les commandes ─────────────

const PAS_ICI = 'Il n’y a pas de rangement ici : pose d’abord un meuble qui garde des choses.';
const lieuDit = (m: Monde, cle: string): LieuDeRangement | undefined => lieuxDeRangement(m.etat).get(cle);
function ecrire(m: Monde, l: LieuDeRangement, r: Entrepot['regles'], transit = false): void {
  const e = entrepotDe(m, l);
  const autres = (m.sim.entrepots ?? []).filter((x) => x !== e);
  const lieu: LieuEntrepot = l.maisonId === undefined ? { genre: 'objet', objetId: l.objetId! } : { genre: 'maison', maisonId: l.maisonId, pieces: piecesDe(m.etat, l.maisonId) };
  const suite = transit ? { transit: true as const } : {};
  if (transit || Object.keys(r).length) m.sim.entrepots = e ? m.sim.entrepots!.map((x) => (x === e ? { ...sansTransit(e), ...suite, regles: r } : x)) : [...autres, { id: nouvelId(m, 'entrepot'), lieu, regles: r, ...suite }];
  else if (e) m.sim.entrepots = autres.length ? autres : undefined;
}
/** Une règle de plus, changée, ou ôtée (`garder` à 0). Le reste de la règle ne bouge pas. */
function avecRegle(regles: Entrepot['regles'], r: IdRessource, garder: number): Entrepot['regles'] {
  const avant = regles[r];
  if (avant?.garder === (garder || undefined)) return regles;
  // Garder plus que le « au plus » le pousse d'autant.
  return poser(regles, r, garder, avant?.max === undefined ? undefined : Math.max(avant.max, garder));
}
function poser(regles: Entrepot['regles'], r: IdRessource, garder: number | undefined, max: number | undefined): Entrepot['regles'] {
  const { [r]: _avant, ...autres } = regles;
  return !garder && max === undefined ? autres : { ...regles, [r]: { ...(garder && { garder }), ...(max !== undefined && { max }) } };
}
const EN_TRANSIT = 'C’est un dépôt de transit : rien n’y reste. Touche « Non » pour y garder des choses.';
/** « Dépôt de transit », oui ou non. Oui : ses quantités à garder s'effacent, rien n'y reste plus. */
export const reglerTransit = (etat: EtatJeu, cle: string, oui: boolean): ResultatTache =>
  commander(etat, (m) => {
    const l = lieuDit(m, cle);
    if (!l) return { raison: PAS_ICI };
    if (oui && aUnAtelier(m, l)) return { raison: 'Il y a un atelier ici : ce qu’il fait et ce qu’il lui faut doivent pouvoir y rester.' };
    if (oui !== estTransit(m, l)) ecrire(m, l, {}, oui);
    return undefined;
  });
const avecPriorite = ({ priorite: _priorite, ...e }: Entrepot, n: Priorite): Entrepot => (n === 2 ? e : { ...e, priorite: n });
/** « Garde 60 bûches ici. » `cle` : celle du lieu (`lireEntrepots`). 0 : ce n'est plus réglé. */
export const reglerEntrepot = (etat: EtatJeu, cle: string, r: IdRessource, garder: number): ResultatTache =>
  commander(etat, (m) => {
    const l = lieuDit(m, cle);
    if (!l) return { raison: PAS_ICI };
    if (estTransit(m, l)) return { raison: EN_TRANSIT };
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
/** « Au plus 40 bûches ici. » Null, ou toute la place qu'il y a : sans limite. Moins que la quantité à garder la ramène là. */
export const limiterEntrepot = (etat: EtatJeu, cle: string, r: IdRessource, max: number | null): ResultatTache =>
  commander(etat, (m) => {
    const l = lieuDit(m, cle);
    if (!l) return { raison: PAS_ICI };
    if (estTransit(m, l)) return { raison: EN_TRANSIT };
    if (!Object.hasOwn(RESSOURCES, r)) return { raison: 'Cette ressource n’existe pas.' };
    if (max !== null && (!Number.isFinite(max) || max < 0)) return { raison: 'Choisis une quantité.' };
    if (!l.meubles.some((k) => accepteLa(m, k, r))) return { raison: phraseAucunMeuble(m, r) };
    const res = entrepotDe(m, l)?.regles ?? {};
    const n = max === null || max >= gardeAuPlus(m, l, r, []) ? undefined : Math.floor(max);
    const garder = res[r]?.garder;
    if (n === res[r]?.max) return undefined;
    if (n === undefined || !garder || garder <= n) {
      const { max: _max, ...reste } = res[r] ?? {};
      ecrire(m, l, n === undefined && !garder ? poser(res, r, undefined, undefined) : { ...res, [r]: { ...reste, ...(n !== undefined && { max: n }) } });
    } else ecrire(m, l, poser(res, r, n, n));
    return undefined;
  });
/** Servi d'abord (3), normalement (2), ou en dernier (1). */
export const prioriteEntrepot = (etat: EtatJeu, cle: string, n: Priorite): ResultatTache =>
  commander(etat, (m) => {
    const l = lieuDit(m, cle);
    const e = entrepotDe(m, l);
    if (!e) return { raison: 'Règle d’abord une quantité à garder.' };
    if (![1, 2, 3].includes(n)) return { raison: 'Choisis une priorité.' };
    m.sim.entrepots = m.sim.entrepots!.map((x) => (x === e ? avecPriorite(e, n) : x));
    return undefined;
  });
/** « Garder ce qu'il y a aujourd'hui » : chaque chose rangée ici devient une quantité à garder. Ce qui était réglé et n'est plus là le reste, tant que cela tient. */
export const garderAujourdhui = (etat: EtatJeu, cle: string): ResultatTache =>
  commander(etat, (m) => {
    const l = lieuDit(m, cle);
    if (!l) return { raison: PAS_ICI };
    if (estTransit(m, l)) return { raison: EN_TRANSIT };
    const la = new Set(l.meubles.flatMap((k) => entrees(stockDe(m, k.id)?.contenu ?? {}).map(([r]) => r)));
    const vus = [...la].map((r) => [r, Math.floor(enStock(m, l, r) + 1e-6)] as const).filter(([, q]) => q > 0);
    if (!vus.length) return { raison: 'Il n’y a rien ici pour le moment.' };
    let res: Entrepot['regles'] = entrepotDe(m, l)?.regles ?? {};
    // Ce qui passe le « au plus » s'en ira : on ne promet pas de le garder.
    for (const [r, q] of vus) res = avecRegle(res, r, Math.min(q, res[r]?.max ?? q));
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
  return lignes.length ? pourquoi(m, l, lignes[0]![0], true)?.phrase ?? 'Il n’y a rien à y apporter pour le moment.' : 'Tout est là : il n’y a rien à y apporter.';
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
  /** Au plus. Absent : sans limite. */
  max?: number;
  /** Toute la place qu'il y a ici pour cette ressource : au-delà, « au plus » ne veut rien dire. */
  plafond: number;
  /** Il n'y a rien à y faire : cela viendra tout seul. */
  attente?: true;
  /** Comment elle se fabrique ici : « farine ← blé (meule à bras, Basile) ». Absent : elle ne se fabrique pas, ou il manque l'atelier ou quelqu'un. */
  fabrique?: string;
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
  priorite: Priorite;
  /** Dépôt de transit ; `bloque` : ce qui n'a de place nulle part ailleurs. */
  transit?: { bloque?: string };
  /** Quantités réglées, et celles qui sont là. */
  reglees: number;
  tenues: number;
}
export interface FicheEntrepot extends VueEntrepot {
  lignes: readonly LigneEntrepot[];
  /** Ce que le lieu sait garder et qui n'est pas réglé, ce qu'il contient d'abord. */
  autres: readonly { ressource: IdRessource; nom: string; quantite: number; auPlus: number }[];
}
/** « De bois », « d'osier » : après « trop » et « plein ». */
const deNu = (r: IdRessource): string => partitif(r).replace(/^(?:du|des) /, 'de ').replace(/^de l’/, 'd’').replace(/^de la /, 'de ').replace(/^de (?=[aeiouyéèêœh])/i, 'd’');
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
type Cause = 'fabrique' | 'trop' | 'meuble' | 'personne' | 'plein' | 'rien' | 'promis' | 'loin' | 'chemin' | 'temps' | 'occupes';
/** Pourquoi cette quantité n'est pas tenue : une seule raison, la première vraie. `ordre` : c'est le joueur qui s'en charge, la question des porteurs ne se pose pas. */
function pourquoi(m: Monde, l: LieuDeRangement, r: IdRessource, ordre = false): { cause: Cause; phrase: string } | null {
  const dire = (cause: Cause, phrase: string): { cause: Cause; phrase: string } => ({ cause, phrase });
  if (!l.meubles.some((k) => accepteLa(m, k, r))) return dire('meuble', phraseAucunMeuble(m, r));
  // Elle se fabrique, et il n'y en a pas à apporter : c'est de cela qu'il faut parler.
  const f = fabricationDe(m, r);
  if (f) return dire(f.etat === 'bloque' ? 'rien' : 'fabrique', f.phrase);
  const bras = m.sim.personnes.filter((p) => p.statut === 'solde' && p.autonome);
  if (!ordre && !bras.length) return dire('personne', 'Personne pour porter : engage un transporteur, ou touche « Le remplir maintenant ».');
  if (!l.meubles.some((k) => { const s = stockDe(m, k.id); return s && placeOuverte(m, s, r) >= 0.5; })) {
    const gros = entrees(l.meubles.reduce((c, k) => { for (const [x, q] of entrees(accepteLa(m, k, r) ? stockDe(m, k.id)!.contenu : {})) c = { ...c, [x]: (c[x] ?? 0) + q }; return c; }, {} as Partial<Record<IdRessource, number>>)).sort((a, b) => b[1] - a[1])[0];
    return dire('plein', gros ? `Plus de place : c’est plein ${deNu(gros[0])}.` : 'Plus de place ici.');
  }
  const qui = bras[0] ?? m.sim.personnes[0]!;
  let ferme: string | null = null;
  for (const k of l.meubles) {
    const s = stockDe(m, k.id);
    if (!s || placeOuverte(m, s, r) < 0.5) continue;
    const motif = horsDAtteinte(m, abordStock(m.etat, s), qui);
    if (!motif) { ferme = null; break; }
    ferme ??= direFerme(nomDuStock(m, s), motif);
  }
  if (ferme) return dire('chemin', ferme);
  const ailleurs = stocksAvec(m, r).filter((s) => s.genre !== 'foyer' && !s.charrette && lieuDuStockId(m.etat, s.id) !== l);
  if (!ailleurs.length) { const ou = ouTrouver(m.etat, r); return dire('rien', `Il n’y en a plus nulle part${ou ? ` : ${ou}` : ''}.`); }
  const vus = ailleurs.map((s) => ({ s, d: Math.hypot(s.x - l.x, s.y - l.y), libre: libreDans(m, s, r).q >= 0.5 }));
  const libres = vus.filter((x) => x.libre);
  if (!libres.length) {
    for (const { s } of vus) {
      const la = lieuDuStockId(m.etat, s.id);
      if (la && entrepotDe(m, la)?.regles[r]?.garder) return dire('promis', `Le reste est gardé ailleurs : ${leLieuDeLEntrepot(m.etat, la)}.`);
      if (la?.maisonId !== undefined && estNourriture(r) && habitee(m, la.maisonId)) return dire('promis', 'Le reste est le manger d’une maison habitée : on n’y touche pas.');
      const promis = s.genre === 'sol' ? promesses(m).get(s.id) : undefined;
      if (promis?.phrase) return dire('promis', `Le reste est déjà promis. ${promis.phrase}`);
    }
    return dire('promis', 'Le reste sert déjà ailleurs.');
  }
  const pres = libres.filter((x) => x.d <= ENTREPOTS.loin);
  if (!pres.length) return dire('loin', `Il y en a, mais trop loin : ${Math.round(Math.min(...libres.map((x) => x.d)))} m.`);
  const cle = pres.every(({ s }) => estInaccessible(m, s.id)) ? pres[0]!.s.id : l.meubles.filter((k) => accepteLa(m, k, r)).every((k) => estInaccessible(m, k.id)) ? l.meubles.find((k) => accepteLa(m, k, r))!.id : undefined;
  if (cle !== undefined) return dire('chemin', PHRASES_MOTIF[m.sim.motifs?.[cle] ?? 'murs']);
  if (ordre) return null;
  const metier = bras.filter((p) => p.vocation === 'transporteur' || p.vocation === 'charretier');
  return !metier.length ? dire('temps', PLUS_TARD) : dire('occupes', metier.length > 1 ? OCCUPES : viendra(metier[0]!));
}

/** Une seule alerte pour tous les lieux : des quantités manquent depuis un jour, personne n'est en route, et le joueur y peut quelque chose. `cause` : ce qui ne va pas, sans détail ; c'est elle qui dit si l'alerte est la même. */
export function alerteEntrepots(m: Monde): { cause: string; phrase: string; lieux: readonly LieuDeRangement[] } | null {
  if (!m.sim.entrepots || m.sim.importances.approvisionner === 0) return null;
  const rangs: Partial<Record<Cause, number>> = { personne: 0, temps: 1, trop: 2, loin: 3, chemin: 4, plein: 5, meuble: 6, rien: 7 };
  const vus = [...regles(m)].flatMap(([cle, e]) => {
    const l = lieuxDeRangement(m.etat).get(cle);
    return l ? (Object.entries(e.regles) as [IdRessource, RegleEntrepot][]).flatMap(([r, { depuis, ...x0 }]) => {
      if (depuis === undefined || m.sim.pas - depuis < ENTREPOTS.signaler * MINUTES_JOUR) return [];
      const la = enStock(m, l, r);
      if (!x0.garder || tenue(la, x0.garder)) return deTrop(la, x0) > 0 && !ailleurs(m, l, r) ? [{ l, r, cause: 'trop' as const, phrase: 'Plus de place nulle part : pose un rangement de plus.' }] : [];
      if (enRouteVers(m, l, r).qui) return [];
      const x = pourquoi(m, l, r);
      return x && rangs[x.cause] !== undefined ? [{ l, r, ...x }] : [];
    }) : [];
  }).sort((a, b) => rangs[a.cause]! - rangs[b.cause]!);
  const [pire] = vus;
  if (!pire) return null;
  const lieux = [...new Set(vus.map((x) => x.l))];
  const nom = nomDeLEntrepot(m.etat, pire.l);
  const raison = pire.cause === 'personne' ? 'Personne pour porter : engage un transporteur.' : pire.cause === 'temps' ? 'Tes gens n’ont pas le temps d’en apporter : engage un transporteur.' : pire.phrase;
  const deTous = pire.cause === 'personne' || pire.cause === 'temps';
  const trop = vus.filter((x) => x.cause === 'trop').length;
  // « Il manque », « il y a en trop », ou les deux à la fois.
  const quoi = trop === vus.length ? `il y a ${vus.length} choses en trop` : trop ? `${vus.length} quantités ne vont pas` : `il manque ${vus.length} choses à garder`;
  const debut = vus.length === 1 ? `${nom} : ${trop ? `il y a trop ${deNu(pire.r)}` : `il manque ${partitif(pire.r)}`}` : lieux.length === 1 ? `${nom} : ${quoi}` : `${quoi.charAt(0).toUpperCase()}${quoi.slice(1)} dans ${lieux.length} lieux`;
  return { cause: pire.cause, lieux, phrase: `${debut}. ${vus.length === 1 || deTous ? raison : `Pour ${AVEC_ARTICLE[pire.r]}${lieux.length > 1 ? ` (${leLieuDeLEntrepot(m.etat, pire.l)})` : ''} : ${(m.sim.personnes.some((p) => raison.startsWith(p.nom)) ? raison.charAt(0) : raison.charAt(0).toLowerCase())}${raison.slice(1)}`}` };
}
/** « Halle », « Maison 2 », « Bûcher »… Un bâtiment dit son nom (`noms-lieux.ts`) ; un rangement seul dehors ne se nomme pas. */
export function nomDeLEntrepot(etat: EtatJeu, l: LieuDeRangement): string {
  if (l.maisonId !== undefined) return nomDuBatiment(etat, l.maisonId);
  const type = l.meubles[0]!.type;
  // Deux bûchers dehors ne se confondent pas.
  const pareils = [...lieuxDeRangement(etat).values()].filter((x) => x.maisonId === undefined && x.meubles[0]!.type === type);
  return `${nomDuRangement(type)}${pareils.length > 1 ? ` ${pareils.indexOf(l) + 1}` : ''}`;
}
/** Au milieu d'une phrase : « la Grande Halle », « la halle 2 », « bûcher 2 ». */
const leLieuDeLEntrepot = (etat: EtatJeu, l: LieuDeRangement): string => (l.maisonId !== undefined ? leBatiment(etat, l.maisonId) : nomDeLEntrepot(etat, l).toLowerCase());
const tenue = (la: number, garder: number): boolean => garder - la < Math.min(ENTREPOTS.miettes, garder) - 1e-6;
/** Ce qui passe le « au plus » ; 0 : rien, ou des miettes. */
const deTrop = (la: number, { max }: RegleEntrepot): number => (max !== undefined && la - max >= ENTREPOTS.miettes - 1e-6 ? la - max : 0);
/** Ni trop peu, ni trop. */
const bonCompte = (la: number, x: RegleEntrepot): boolean => (!x.garder || tenue(la, x.garder)) && !deTrop(la, x);
function vueLieu(m: Monde, l: LieuDeRangement): VueEntrepot {
  const e = entrepotDe(m, l);
  const g = Object.entries(e?.regles ?? {}) as [IdRessource, RegleEntrepot][];
  return {
    cle: l.cle, ...(e && { id: e.id }), nom: nomDeLEntrepot(m.etat, l), x: l.x, y: l.y, ...(l.maisonId !== undefined && { maisonId: l.maisonId }), ...(l.objetId !== undefined && { objetId: l.objetId }),
    occupe: l.meubles.reduce((n, k) => n + total(stockDe(m, k.id)?.contenu ?? {}), 0), capacite: l.meubles.reduce((n, k) => n + contenance(m, k), 0), priorite: e?.priorite ?? 2,
    ...(e?.transit && { transit: ((r) => (r ? { bloque: `Plus de place ailleurs pour ${AVEC_ARTICLE[r]}` } : {}))(debordent(m).find((x) => x.e === e && !ailleurs(m, l, x.r))?.r) }),
    reglees: g.length, tenues: g.filter(([r, x]) => bonCompte(enStock(m, l, r), x)).length,
  };
}
/** Tous les lieux où l'on peut régler des quantités : les réglés d'abord. */
export const vueEntrepots = (m: Monde): VueEntrepot[] => (m.sim.seulement ? [] : [...lieuxDeRangement(m.etat).values()].map((l) => vueLieu(m, l)).sort((a, b) => Number(b.reglees > 0 || !!b.transit) - Number(a.reglees > 0 || !!a.transit)));
/** Il y en a plus que le « au plus » : cela s'en va, ou n'a pas d'autre place. */
const direTrop = (m: Monde, l: LieuDeRangement, r: IdRessource, n: number): string => (ailleurs(m, l, r) ? `Il y en a ${n} de trop : tes gens les porteront ailleurs.` : `Il y en a ${n} de trop, mais il n’y a de place nulle part ailleurs.`);
export function ficheEntrepot(m: Monde, cle: string): FicheEntrepot | null {
  const l = m.sim.seulement ? undefined : lieuxDeRangement(m.etat).get(cle);
  if (!l) return null;
  const e = entrepotDe(m, l);
  const g = e ? gardes(e) : [];
  const lignes = (Object.entries(e?.regles ?? {}) as [IdRessource, RegleEntrepot][]).map(([r, x]): LigneEntrepot => {
    const la = enStock(m, l, r);
    const { garder = 0, max } = x;
    const manque = garder > 0 && !tenue(la, garder);
    const route = manque ? enRouteVers(m, l, r) : null;
    const raison = route && !route.qui ? pourquoi(m, l, r) : null;
    const comment = garder > 0 ? fabricationDe(m, r)?.chaine ?? commentSeFabrique(m, r) : null;
    const trop = !manque && !bonCompte(la, x) ? la - max! : 0;
    const phrase = route?.qui ? `${route.qui.id === ID_JOUEUR ? 'Ton personnage' : route.qui.nom} en apporte ${Math.max(1, entier(route.quantite))}.` : raison?.phrase ?? (trop ? direTrop(m, l, r, entier(trop)) : undefined);
    const attente = raison?.cause === 'temps' || raison?.cause === 'occupes' || raison?.cause === 'fabrique' || (trop > 0 && phrase !== undefined && !phrase.includes('nulle part'));
    return { ressource: r, nom: RESSOURCES[r].nom, quantite: la, garder, ...(max !== undefined && { max }), auPlus: gardeAuPlus(m, l, r, g), plafond: gardeAuPlus(m, l, r, []), tenue: bonCompte(la, x), ...(phrase && { phrase }), ...(route?.qui && { enRoute: true as const }), ...(attente && { attente: true as const }), ...(comment && { fabrique: comment }) };
  });
  const autres = ressourcesDuPays(m.etat).flatMap((r) => (e?.regles[r] || !l.meubles.some((k) => accepteLa(m, k, r)) ? [] : [{ ressource: r, nom: RESSOURCES[r].nom, quantite: enStock(m, l, r), auPlus: gardeAuPlus(m, l, r, g) }])).sort((a, b) => b.quantite - a.quantite);
  return { ...vueLieu(m, l), lignes, autres };
}

/** Un dépôt à confier à un employé : réglé, ou de transit. */
export interface DepotAConfier { depot: LieuEntrepot; cle: string; nom: string; transit: boolean; atelier: boolean }
export const depotsAConfier = (m: Monde): DepotAConfier[] => entrepotsRegles(m).map(({ l, e }) => ({ depot: e.lieu, cle: l.cle, nom: nomDeLEntrepot(m.etat, l), transit: !!e.transit, atelier: aUnAtelier(m, l) })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
/** Le dépôt d'un travail, tel qu'on le nomme aujourd'hui ; null : il n'est plus là. */
export function depotConfie(m: Monde, depot: LieuEntrepot): Pick<DepotAConfier, 'cle' | 'nom' | 'transit'> | null {
  const l = lieuDeLaConsigne(m, { depot });
  return l ? { cle: l.cle, nom: nomDeLEntrepot(m.etat, l), transit: estTransit(m, l) } : null;
}
