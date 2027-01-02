import { CAPACITES_MAISONS, MEUBLES, MEUBLES_MAISONS } from '../donnees/meubles';
import type { CapaciteReserve } from '../donnees/meubles';
import { MOBILIER } from '../donnees/mobilier';
import { IDS_BIJOUX, IDS_MONTURES } from '../donnees/recettes';
import { RESSOURCES, type IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { coutMarche, poseMonde, tailleMeuble } from '../modele';
import { rayonGenant } from '../modele/regles';
import type { Contenu, Stock } from './contrat';
import { CAPACITE_PORTAGE, FEU } from './donnees/besoins';
import { coince, coutEn, grilleDe, voieLibre } from './grille';
import { estFait } from './bati';
import { etageSous, logementDe } from './roche';
import { CARAVANE } from './donnees/caravane';
import { ETABLE, MANGEOIRE } from './donnees/elevage';
import { BARRES, CAISSE_A_BARRES, RANGEMENTS_MINERAUX } from './donnees/fours';
import { AVEC_ARTICLE, FRAGILES, NOURRITURE, POIDS, RESERVES_ARTICLE, SAC } from './donnees/ressources';
import { CHARGES_PAR_TAS, PERTE_AU_SOL, TAS } from './donnees/travaux';
import { type ChoixCases, contenanceCases, placeCases } from './cases';
import { placeDuTas, surUnMeubleOuUnMur, surUnOuvrage } from './tas';
import { type Monde, RIEN, changer, entrees, estVide, grille, memoire, nouvelId, noter, quantite, rangDe, remplacer, retirer, total, ajouterA, version } from './monde';

/** Les stocks : réserves posées, bois près du feu, tas à terre. */

const capacites = new Map<string, CapaciteReserve | null>();
/** Capacité d'un meuble ou d'un objet du dehors, s'il garde des ressources. Un feu garde un peu de bois à portée de main. */
export function capaciteDe(type: string): CapaciteReserve | null {
  let c = capacites.get(type);
  if (c === undefined) {
    const meuble = Object.hasOwn(MEUBLES, type) ? MEUBLES[type]! : undefined;
    // Sous la bâche de la caravane : tout ce qui craint la pluie.
    if (type === CARAVANE.id) {
      c = { quantite: CARAVANE.capacite, ressources: [...(Object.keys(NOURRITURE) as IdRessource[]), 'graines_plants', 'farine', 'outils'] };
      capacites.set(type, c);
      return c;
    }
    const brute = meuble?.capacite ?? (Object.hasOwn(MOBILIER, type) ? (MOBILIER as Readonly<Record<string, { capacite?: CapaciteReserve }>>)[type]!.capacite : undefined);
    c = meuble?.categorie === 'cuisson' ? { quantite: FEU.capacite, ressources: ['bois'] } : brute && 'quantite' in brute ? brute : null;
    capacites.set(type, c);
  }
  return c;
}
/** La même, dans CE pays : les maisons allumées, le tonneau et la caisse gardent davantage, et les coffres d'argent ont des places à part pour les bijoux. Éteintes : `capaciteDe`, et rien d'autre. */
export const capaciteIci = (etat: Pick<EtatJeu, 'simulation'>, type: string): CapaciteReserve | null => (etat.simulation?.demeures && Object.hasOwn(CAPACITES_MAISONS, type) ? CAPACITES_MAISONS[type]! : capaciteDe(type));
export const estFeu = (type: string): boolean => MEUBLES[type]?.categorie === 'cuisson';
/** Les cases de ce rangement, et ce que chacune contient au plus ; null : il n'en a pas. */
export function casesDe(etat: Pick<EtatJeu, 'simulation'>, k: Pick<Conteneur, 'objetId' | 'type'>): { choix: ChoixCases; par: number } | null {
  const c = capaciteDe(k.type);
  if (!c?.cases) return null;
  const choix = etat.simulation?.cases?.[k.objetId];
  return { par: c.quantite / c.cases, choix: choix?.length === c.cases ? choix : Array.from({ length: c.cases }, (_, i) => choix?.[i] ?? null) };
}
/** Ce rangement est-il partagé en cases ? */
export const aDesCases = (type: string): boolean => !!capaciteDe(type)?.cases;
/** Ce qu'une réserve garde dans CE pays : fours allumés, une caisse prend aussi les barres. */
export const accepteIci = (etat: Pick<EtatJeu, 'simulation'>, type: string, r: IdRessource): boolean => accepte(capaciteIci(etat, type)!, r) || (type === CAISSE_A_BARRES && !!etat.simulation?.fours && BARRES.includes(r));
/** Les rangements des minéraux n'existent qu'avec les fours ou les étages de la mine. */
export const minerauxRanges = (etat: Pick<EtatJeu, 'simulation'>): boolean => !!(etat.simulation?.fours ?? etat.simulation?.montagne?.filons);
export const accepte = (c: CapaciteReserve, r: IdRessource): boolean => c.ressources.includes(r) || !!c.groupes?.includes(RESSOURCES[r].groupe);

export interface Conteneur {
  id: string;
  objetId: string;
  type: string;
  genre: 'reserve' | 'foyer';
  x: number;
  y: number;
  rayon: number;
  maisonId: string | null;
}
let connus: { de: Pick<EtatJeu, 'meubles' | 'exterieurs' | 'maisons'>; faits: unknown; creusees: unknown; chariot: unknown; demeures: boolean; par: Map<string, Conteneur> } | null = null;
/** Tout ce qui garde des ressources, par identifiant de stock. Gardé en mémoire tant que rien n'est posé ni déplacé. */
export function conteneursDe(etat: EtatJeu): ReadonlyMap<string, Conteneur> {
  if (connus && connus.de.meubles === etat.meubles && connus.de.exterieurs === etat.exterieurs && connus.de.maisons === etat.maisons && connus.faits === etat.simulation?.faits && connus.creusees === etat.simulation?.montagne?.creusees && connus.chariot === etat.simulation?.caravane?.objetId && connus.demeures === !!etat.simulation?.demeures) return connus.par;
  const par = new Map<string, Conteneur>();
  for (const f of etat.meubles) {
    if (!capaciteIci(etat, f.type) || !estFait(etat, f.id)) continue;
    const { x, y } = poseMonde(etat, f);
    const t = tailleMeuble(f);
    par.set(`k:${f.id}`, { id: `k:${f.id}`, objetId: f.id, type: f.type, genre: estFeu(f.type) ? 'foyer' : 'reserve', x, y, rayon: capaciteIci(etat, f.type)!.cases ? Math.min(t.l, t.h) / 2 + 0.6 : Math.hypot(t.l, t.h) / 2, maisonId: logementDe(etat, f) });
  }
  const chariot = etat.simulation?.caravane?.objetId;
  const typeDe = (e: { id: string; type: string }): string => (e.id === chariot ? CARAVANE.id : e.type);
  for (const e of etat.exterieurs) if (capaciteDe(typeDe(e)) && estFait(etat, e.id)) par.set(`k:${e.id}`, { id: `k:${e.id}`, objetId: e.id, type: typeDe(e), genre: 'reserve', x: e.x, y: e.y, rayon: rayonGenant(e), maisonId: null });
  connus = { de: { meubles: etat.meubles, exterieurs: etat.exterieurs, maisons: etat.maisons }, faits: etat.simulation?.faits, creusees: etat.simulation?.montagne?.creusees, chariot, demeures: !!etat.simulation?.demeures, par };
  return par;
}

/** Une réserve par meuble posé ; ce que gardait un meuble disparu se retrouve à terre. */
export function accorderStocks(m: Monde): void {
  const c = conteneursDe(m.etat);
  for (const s of [...m.sim.stocks]) {
    if (s.genre === 'sol') continue;
    const k = c.get(s.id);
    if (!k) {
      retirer(m.sim.stocks, s.id);
      for (const [r, q] of entrees(s.contenu)) poserASol(m, r, q, s.x, s.y);
    } else if (k.x !== s.x || k.y !== s.y) remplacer(m.sim.stocks, { ...s, x: k.x, y: k.y });
  }
  if (m.sim.stocks.filter((s) => s.genre !== 'sol').length === c.size) return;
  const la = new Set(m.sim.stocks.map((s) => s.id));
  for (const k of c.values()) if (!la.has(k.id)) ajouterA(m.sim.stocks, { id: k.id, genre: k.genre, objetId: k.objetId, x: k.x, y: k.y, contenu: {} });
}

/** Unités de cette ressource qui tiennent encore sur un tas. */
export const placeSurTas = (s: Stock, r: IdRessource): number => Math.max(0, (CHARGES_PAR_TAS * CAPACITE_PORTAGE - chargeDe(s.contenu)) / poidsDe(r));
/** Des choses entières restent entières : on ne coupe pas une bûche pour finir un tas. */
const tenir = (q: number, place: number): number => Math.min(q, Number.isInteger(q) ? Math.floor(place + 1e-9) : place);
const memeEtage = (s: Pick<Stock, 'etage'>, etage: number | undefined): boolean => s.etage === etage;
/** Pose à terre. Un tas plein n'en prend plus : la suite va au tas voisin, ou en commence un juste à côté. Rien ne se perd. `etage` : −2 à −5 sous la montagne. */
export function poserASol(m: Monde, r: IdRessource, q: number, x: number, y: number, etage?: number): void {
  if (q <= RIEN) return;
  // Sans étage dit : là où l'on a creusé sous la roche, s'il n'y a que de la roche au-dessus.
  etage = etage === undefined ? etageSous(m.etat, x, y) : etage < -1 ? etage : undefined;
  // Jamais là où un mur va se lever, ni dans une maison en chantier : on ne pourrait plus le reprendre.
  ({ x, y } = placeDuTas(m, { x, y }, etage));
  let reste = q;
  while (reste > RIEN) {
    const tas = m.sim.stocks.filter((s) => s.genre === 'sol' && !s.baluchon && !s.charrette && memeEtage(s, etage)).map((s) => ({ s, d: Math.hypot(s.x - x, s.y - y) })).filter((t) => t.d < TAS.loin).sort((a, b) => a.d - b.d);
    const ici = tas[0] && tas[0].d < TAS.meme;
    // Un tas plein a commencé la rangée : les suivants en font partie.
    const ouvert = ici ? tas.find((t) => tenir(reste, placeSurTas(t.s, r)) > RIEN && (t === tas[0] || memeCote(m, t.s, x, y)))?.s : undefined;
    const ou = ouvert ? null : ici ? placeDeTas(m, x, y, etage) : { x, y };
    // Plus un mètre de libre autour : on empile, tant pis.
    const la = ouvert ?? (ou ? null : tas[0]!.s);
    const n = la ? (ouvert ? tenir(reste, placeSurTas(la, r)) : reste) : tenir(reste, (CHARGES_PAR_TAS * CAPACITE_PORTAGE) / poidsDe(r));
    if (la) remplacer(m.sim.stocks, { ...la, contenu: changer(la.contenu, r, n) });
    else ajouterA(m.sim.stocks, { id: nouvelId(m, 'sol'), genre: 'sol', x: ou!.x, y: ou!.y, contenu: changer({}, r, n), ...(etage !== undefined && { etage }) });
    reste -= n;
  }
}
const memeCote = (m: Monde, a: { x: number; y: number; etage?: number }, x: number, y: number): boolean => voieLibre(grilleDe(m.etat, m.labours, a.etage), { x, y }, a);
/** La place libre la plus proche pour un nouveau tas : du même côté des murs, à l'écart des autres tas, et hors des chemins si possible. */
function placeDeTas(m: Monde, x: number, y: number, etage?: number): { x: number; y: number } | null {
  const g = etage === undefined ? grille(m) : grilleDe(m.etat, m.labours, etage);
  let chemin: { x: number; y: number } | null = null;
  for (let r = TAS.ecart; r <= TAS.loin; r += 0.5) {
    for (let i = 0; i < 16; i++) {
      const a = ((i % 4) * Math.PI) / 2 + (Math.floor(i / 4) * Math.PI) / 8;
      const p = { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
      if (!coutEn(g, p) || coince(g, p, 0.6) || !voieLibre(g, { x, y }, p) || (etage === undefined && (surUnOuvrage(m.etat, p) || surUnMeubleOuUnMur(m.etat, g, p))) || m.sim.stocks.some((s) => memeEtage(s, etage) && Math.hypot(s.x - p.x, s.y - p.y) < TAS.ecart - 1e-6)) continue;
      if (coutMarche(m.etat, p) === null) return p;
      chemin ??= p;
    }
  }
  return chemin;
}
export const stockDe = (m: Pick<Monde, 'sim'>, id: string | undefined): Stock | undefined => (id === undefined ? undefined : m.sim.stocks[rangDe(m.sim.stocks, id)]);

const rangesParRessource = memoire<Map<IdRessource, readonly Stock[]>>();
/** Les stocks où il y a de cette ressource, dans l'ordre de la liste. Gardés tant qu'aucun stock n'a changé. */
export function stocksAvec(m: Pick<Monde, 'sim'>, r: IdRessource): readonly Stock[] {
  const par = rangesParRessource([m.sim.stocks, version(m.sim.stocks)], () => new Map());
  let l = par.get(r);
  if (!l) par.set(r, (l = m.sim.stocks.filter((s) => quantite(s.contenu, r) > 0)));
  return l;
}
const totaux = memoire<Map<IdRessource, number>>();
/** Ce qu'on en a en tout, feux compris. */
export const enTout = (m: Pick<Monde, 'sim'>, r: IdRessource): number => stocksAvec(m, r).reduce((s, x) => s + quantite(x.contenu, r), 0);
/** Ce qu'on en a sans compter ce qui est posé près des feux. */
export function horsDesFeux(m: Pick<Monde, 'sim'>, r: IdRessource): number {
  const par = totaux([m.sim.stocks, version(m.sim.stocks)], () => new Map());
  let n = par.get(r);
  if (n === undefined) par.set(r, (n = stocksAvec(m, r).reduce((s, x) => s + (x.genre === 'foyer' ? 0 : quantite(x.contenu, r)), 0)));
  return n;
}
const poses = memoire<readonly Stock[]>();
/** Les tas et les feux, dans l'ordre de la liste. */
export const tasEtFeux = (m: Pick<Monde, 'sim'>): readonly Stock[] => poses([m.sim.stocks, version(m.sim.stocks)], () => m.sim.stocks.filter((s) => s.genre === 'sol' || s.genre === 'foyer'));
const foyersPoses = memoire<readonly Stock[]>();
/** Les stocks des feux, dans l'ordre de la liste. */
export const foyersDe = (m: Pick<Monde, 'sim'>): readonly Stock[] => foyersPoses([m.sim.stocks, version(m.sim.stocks)], () => {
  // La même liste tant qu'aucun feu n'a changé, même si l'on a pris ailleurs.
  const l = m.sim.stocks.filter((s) => s.genre === 'foyer');
  return l.length === foyersVus.length && l.every((s, i) => s === foyersVus[i]) ? foyersVus : (foyersVus = l);
});
let foyersVus: readonly Stock[] = [];

export function prendre(m: Monde, s: Stock, r: IdRessource, q: number): void {
  const contenu = changer(s.contenu, r, -q);
  if (s.genre === 'sol' && !s.baluchon && estVide(contenu)) retirer(m.sim.stocks, s.id);
  else remplacer(m.sim.stocks, { ...s, contenu });
}
export const deposer = (m: Monde, s: Stock, r: IdRessource, q: number): void => remplacer(m.sim.stocks, { ...s, contenu: changer(s.contenu, r, q) });

/** Ce qu'un contenu a de vivres et de graines, en unités. */
const auSec = (c: Contenu): number => entrees(c).reduce((n, [r, q]) => n + (tientDansLeSac(r) ? q : 0), 0);
/** Place de ce sac : écrite sur lui depuis que les vivres du départ ont doublé ; une partie commencée avant garde le sien. */
export const tailleDuSac = (s: Pick<Stock, 'place'>): number => s.place ?? SAC;
/** Ce qui ne se coupe pas : un outil est entier ou n'est pas. */
export const ENTIERES: ReadonlySet<IdRessource> = new Set<IdRessource>(['outils', 'meubles', 'livres', ...IDS_BIJOUX, ...IDS_MONTURES]);
/** Cette quantité-là, sans rien couper de ce qui ne se coupe pas : on n'en range ni n'en porte jamais un morceau. */
export const sansCouper = (r: IdRessource, q: number): number => (ENTIERES.has(r) ? Math.floor(q + 1e-6) : q);
/** Place libre d'un stock pour une ressource (0 s'il ne la garde pas). */
export function placePour(etat: EtatJeu, s: Stock, r: IdRessource): number {
  // Le sac du baluchon garde au sec la nourriture et les graines.
  if (s.baluchon) return tientDansLeSac(r) ? Math.max(0, tailleDuSac(s) - auSec(s.contenu)) : 0;
  const k = conteneursDe(etat).get(s.id);
  const c = k && capaciteIci(etat, k.type);
  if (!c || !accepteIci(etat, k.type, r)) return 0;
  const x = casesDe(etat, k);
  return sansCouper(r, x ? placeCases(s.contenu, x.choix, x.par, r) : Math.max(0, c.quantite - total(s.contenu)));
}
const reservesVues = memoire<readonly { i: number; id: string }[]>();
let reserves: readonly { i: number; id: string }[] = [];
/** Les réserves, sac du départ compris, et leur rang parmi les stocks. La même liste tant qu'aucune ne naît, ne part ni ne change de rang : prendre ou déposer n'y change rien. */
export const reservesDe = (m: Pick<Monde, 'sim'>): readonly { i: number; id: string }[] => reservesVues([m.sim.stocks, version(m.sim.stocks)], () => {
  const l: { i: number; id: string }[] = [];
  m.sim.stocks.forEach((s, i) => void ((s.genre === 'reserve' || s.baluchon) && l.push({ i, id: s.id })));
  return l.length === reserves.length && l.every((x, k) => x.i === reserves[k]!.i && x.id === reserves[k]!.id) ? reserves : (reserves = l);
});
/** Ce que cette réserve garde de cette ressource, pleine à ras bord ; null : elle n'en veut pas. */
export function contenancePour(etat: EtatJeu, s: Stock, r: IdRessource): number | null {
  const k = conteneursDe(etat).get(s.id);
  const c = k && capaciteIci(etat, k.type);
  if (!c || !accepteIci(etat, k.type, r)) return null;
  const x = casesDe(etat, k);
  return x ? contenanceCases(x.choix, x.par, r) || null : c.quantite;
}
/** Comment y aller : son centre, et la distance à laquelle on l'atteint. */
export const abordStock = (etat: EtatJeu, s: Stock): { x: number; y: number; portee: number; etage?: number } => ({ x: s.x, y: s.y, portee: (conteneursDe(etat).get(s.id)?.rayon ?? 0.3) + 0.95, ...(s.etage !== undefined && { etage: s.etage }) });

export const poidsDe = (r: IdRessource): number => POIDS[r] ?? 1;
export const chargeDe = (c: Contenu): number => entrees(c).reduce((s, [r, q]) => s + q * poidsDe(r), 0);

export const tientDansLeSac = (r: IdRessource): boolean => r === 'graines_plants' || r === 'farine' || estNourriture(r);
export const estNourriture = (r: IdRessource): boolean => Object.hasOwn(NOURRITURE, r);
/** Rations d'une unité : mangée telle quelle, ou cuite s'il y a un feu et que cela vaut mieux. */
export const rationsUnite = (r: IdRessource, feu: boolean): number => {
  const n = NOURRITURE[r];
  return n ? (feu ? Math.max(n.cru, n.cuit) : n.cru) : 0;
};
/** Les rations d'un contenu : une ration nourrit une personne un jour. Sans feu, le blé et la viande ne comptent pas. */
export function rationsDe(c: Contenu, feu: boolean): number {
  const vues = rationsVues[feu ? 1 : 0];
  let s = vues.get(c);
  if (s === undefined) {
    s = 0;
    for (const [r, q] of entrees(c)) s += q * rationsUnite(r, feu);
    vues.set(c, s);
  }
  return s;
}
/** Un contenu est immuable : ses rations se gardent avec lui. */
const rationsVues = [new WeakMap<Contenu, number>(), new WeakMap<Contenu, number>()] as const;

/** Un tas voisin où finir de se charger : le plus proche qui a de la même chose. */
export function tasVoisin(m: Monde, de: Stock, r: IdRessource): Stock | undefined {
  return m.sim.stocks
    .filter((s) => s.id !== de.id && s.genre === 'sol' && !s.baluchon && !s.charrette && memeEtage(s, de.etage) && quantite(s.contenu, r) > RIEN && Math.hypot(s.x - de.x, s.y - de.y) <= TAS.loin && memeCote(m, s, de.x, de.y))
    .sort((a, b) => Math.hypot(a.x - de.x, a.y - de.y) - Math.hypot(b.x - de.x, b.y - de.y))[0];
}
/** Une fois par jour : ce qui reste à terre se gâte un peu, sauf dans le baluchon. */
export function gater(m: Monde): void {
  for (const s of [...m.sim.stocks]) {
    if (s.genre !== 'sol' || s.baluchon || s.charrette) continue;
    let { contenu } = s;
    for (const [r, q] of entrees(s.contenu)) {
      if (!FRAGILES.includes(r) && !estNourriture(r)) continue;
      const perte = q < 0.05 ? q : q * PERTE_AU_SOL;
      contenu = changer(contenu, r, -perte);
      noter(m, 'perdu', r, perte);
    }
    if (contenu === s.contenu) continue;
    if (estVide(contenu)) retirer(m.sim.stocks, s.id);
    else remplacer(m.sim.stocks, { ...s, contenu });
  }
}

/** Est-ce fait pour garder ? 0 : une réserve ; 1 : un meuble où l'on range aussi ; 2 : un ornement ou une table, où quelques choses tiennent par surcroît : on ne le conseille jamais. */
const vocation = (id: string): 0 | 1 | 2 => { const c = MEUBLES[id]?.categorie; return c === undefined || c === 'reserve' ? 0 : c === 'rangement' || c === 'preparation' ? 1 : 2; };
/** Fait pour garder, ou pour ranger, ou la place d'un minéral : ni une table, ni un ornement. */
export const faitPourGarder = (type: string): boolean => vocation(type) < 2 || aDesCases(type) || Object.hasOwn(RANGEMENTS_MINERAUX, type);
const conseils = new Map<string, string>();
/** La plus modeste réserve qui garde une ressource : « un bûcher ». À niveau égal, un meuble de la maison d'abord. `mineraux` (`minerauxRanges`) : la place faite pour eux, avant toute autre. */
export function reserveConseillee(r: IdRessource, mineraux = false): string {
  const cle = `${r}/${mineraux}`;
  const faitPour = (id: string): boolean => Object.hasOwn(RANGEMENTS_MINERAUX, id);
  let c = conseils.get(cle);
  if (c === undefined) {
    const fiches = [...Object.entries(MEUBLES), ...Object.entries(MOBILIER as Readonly<Record<string, { niveau: number }>>)].filter(([id]) => {
      const k = !estFeu(id) && capaciteDe(id);
      return k && !MEUBLES_MAISONS.has(id) && id !== MANGEOIRE.type && id !== ETABLE.ratelier && accepte(k, r) && (faitPour(id) ? mineraux : vocation(id) < 2);
    });
    const id = fiches.sort((a, b) => Number(aDesCases(a[0])) - Number(aDesCases(b[0])) || Number(faitPour(b[0])) - Number(faitPour(a[0])) || vocation(a[0]) - vocation(b[0]) || a[1].niveau - b[1].niveau)[0]?.[0];
    conseils.set(cle, (c = id ? RESERVES_ARTICLE[id]! : ''));
  }
  return c;
}
/** Pourquoi une ressource ne peut pas être rangée. */
export function phraseSansPlace(etat: EtatJeu, stocks: readonly Stock[], r: IdRessource): string {
  const conseil = reserveConseillee(r, minerauxRanges(etat));
  const nom = AVEC_ARTICLE[r];
  if (!conseil) return `Aucune réserve ne sait garder ${nom} pour le moment.`;
  const existe = stocks.some((s) => {
    const k = s.genre === 'reserve' && conteneursDe(etat).get(s.id);
    return k && !aDesCases(k.type) && accepteIci(etat, k.type, r);
  });
  return existe ? `Plus de place pour ${nom} : pose encore ${conseil}.` : `Pas de réserve pour ${nom} : pose ${conseil}.`;
}
