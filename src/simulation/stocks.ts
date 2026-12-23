import { MEUBLES } from '../donnees/meubles';
import type { CapaciteReserve } from '../donnees/meubles';
import { MOBILIER } from '../donnees/mobilier';
import { RESSOURCES, type IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { poseMonde, tailleMeuble } from '../modele';
import { rayonGenant } from '../modele/regles';
import type { Contenu, Stock } from './contrat';
import { FEU } from './donnees/besoins';
import { estFait } from './bati';
import { AVEC_ARTICLE, FRAGILES, NOURRITURE, POIDS, RESERVES_ARTICLE, SAC } from './donnees/ressources';
import { PERTE_AU_SOL } from './donnees/travaux';
import { type Monde, changer, entrees, estVide, nouvelId, noter, quantite, remplacer, retirer, total } from './monde';

/** Les stocks : réserves posées, bois près du feu, tas à terre. */

const capacites = new Map<string, CapaciteReserve | null>();
/** Capacité d'un meuble ou d'un objet du dehors, s'il garde des ressources. Un feu garde un peu de bois à portée de main. */
export function capaciteDe(type: string): CapaciteReserve | null {
  let c = capacites.get(type);
  if (c === undefined) {
    const meuble = Object.hasOwn(MEUBLES, type) ? MEUBLES[type]! : undefined;
    const brute = meuble?.capacite ?? (Object.hasOwn(MOBILIER, type) ? (MOBILIER as Readonly<Record<string, { capacite?: CapaciteReserve }>>)[type]!.capacite : undefined);
    c = meuble?.categorie === 'cuisson' ? { quantite: FEU.capacite, ressources: ['bois'] } : brute && 'quantite' in brute ? brute : null;
    capacites.set(type, c);
  }
  return c;
}
export const estFeu = (type: string): boolean => MEUBLES[type]?.categorie === 'cuisson';
export const accepte = (c: CapaciteReserve, r: IdRessource): boolean => c.ressources.includes(r) || !!c.groupes?.includes(RESSOURCES[r].groupe);

interface Conteneur {
  id: string;
  objetId: string;
  type: string;
  genre: 'reserve' | 'foyer';
  x: number;
  y: number;
  rayon: number;
  maisonId: string | null;
}
let connus: { de: Pick<EtatJeu, 'meubles' | 'exterieurs' | 'maisons'>; faits: unknown; par: Map<string, Conteneur> } | null = null;
/** Tout ce qui garde des ressources, par identifiant de stock. Gardé en mémoire tant que rien n'est posé ni déplacé. */
export function conteneursDe(etat: EtatJeu): ReadonlyMap<string, Conteneur> {
  if (connus && connus.de.meubles === etat.meubles && connus.de.exterieurs === etat.exterieurs && connus.de.maisons === etat.maisons && connus.faits === etat.simulation?.faits) return connus.par;
  const par = new Map<string, Conteneur>();
  for (const f of etat.meubles) {
    if (!capaciteDe(f.type) || !estFait(etat, f.id)) continue;
    const { x, y } = poseMonde(etat, f);
    const t = tailleMeuble(f);
    par.set(`k:${f.id}`, { id: `k:${f.id}`, objetId: f.id, type: f.type, genre: estFeu(f.type) ? 'foyer' : 'reserve', x, y, rayon: Math.hypot(t.l, t.h) / 2, maisonId: f.maisonId });
  }
  for (const e of etat.exterieurs) if (capaciteDe(e.type) && estFait(etat, e.id)) par.set(`k:${e.id}`, { id: `k:${e.id}`, objetId: e.id, type: e.type, genre: 'reserve', x: e.x, y: e.y, rayon: rayonGenant(e), maisonId: null });
  connus = { de: { meubles: etat.meubles, exterieurs: etat.exterieurs, maisons: etat.maisons }, faits: etat.simulation?.faits, par };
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
  for (const k of c.values()) if (!la.has(k.id)) m.sim.stocks.push({ id: k.id, genre: k.genre, objetId: k.objetId, x: k.x, y: k.y, contenu: {} });
}

/** Deux tas à moins de cette distance (m) n'en font qu'un. */
const TAS = 1.5;
export function poserASol(m: Monde, r: IdRessource, q: number, x: number, y: number): void {
  if (!(q > 0)) return;
  const tas = m.sim.stocks.find((s) => s.genre === 'sol' && !s.baluchon && Math.hypot(s.x - x, s.y - y) < TAS);
  if (tas) remplacer(m.sim.stocks, { ...tas, contenu: changer(tas.contenu, r, q) });
  else m.sim.stocks.push({ id: nouvelId(m, 'sol'), genre: 'sol', x, y, contenu: changer({}, r, q) });
}
export const stockDe = (m: Pick<Monde, 'sim'>, id: string | undefined): Stock | undefined => m.sim.stocks.find((s) => s.id === id);

export function prendre(m: Monde, s: Stock, r: IdRessource, q: number): void {
  const contenu = changer(s.contenu, r, -q);
  if (s.genre === 'sol' && !s.baluchon && estVide(contenu)) retirer(m.sim.stocks, s.id);
  else remplacer(m.sim.stocks, { ...s, contenu });
}
export const deposer = (m: Monde, s: Stock, r: IdRessource, q: number): void => remplacer(m.sim.stocks, { ...s, contenu: changer(s.contenu, r, q) });

/** Place libre d'un stock pour une ressource (0 s'il ne la garde pas). */
export function placePour(etat: EtatJeu, s: Stock, r: IdRessource): number {
  // Le sac du baluchon garde au sec la nourriture et les graines.
  if (s.baluchon) return tientDansLeSac(r) ? Math.max(0, SAC - entrees(s.contenu).reduce((n, [x, q]) => n + (tientDansLeSac(x) ? q : 0), 0)) : 0;
  const k = conteneursDe(etat).get(s.id);
  const c = k && capaciteDe(k.type);
  return c && accepte(c, r) ? Math.max(0, c.quantite - total(s.contenu)) : 0;
}
/** Comment y aller : son centre, et la distance à laquelle on l'atteint. */
export const abordStock = (etat: EtatJeu, s: Stock): { x: number; y: number; portee: number } => ({ x: s.x, y: s.y, portee: (conteneursDe(etat).get(s.id)?.rayon ?? 0.3) + 0.95 });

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
export const rationsDe = (c: Contenu, feu: boolean): number => entrees(c).reduce((s, [r, q]) => s + q * rationsUnite(r, feu), 0);

/** Une fois par jour : ce qui reste à terre se gâte un peu, sauf dans le baluchon. */
export function gater(m: Monde): void {
  for (const s of [...m.sim.stocks]) {
    if (s.genre !== 'sol' || s.baluchon) continue;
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

const conseils = new Map<IdRessource, string>();
/** La plus modeste réserve qui garde une ressource : « un bûcher ». */
export function reserveConseillee(r: IdRessource): string {
  let c = conseils.get(r);
  if (c === undefined) {
    const fiches = [...Object.entries(MOBILIER as Readonly<Record<string, { niveau: number }>>), ...Object.entries(MEUBLES)].filter(([id]) => {
      const k = !estFeu(id) && capaciteDe(id);
      return k && accepte(k, r);
    });
    const id = fiches.sort((a, b) => a[1].niveau - b[1].niveau)[0]?.[0];
    conseils.set(r, (c = id ? RESERVES_ARTICLE[id]! : ''));
  }
  return c;
}
/** Pourquoi une ressource ne peut pas être rangée. */
export function phraseSansPlace(etat: EtatJeu, stocks: readonly Stock[], r: IdRessource): string {
  const conseil = reserveConseillee(r);
  const nom = AVEC_ARTICLE[r];
  if (!conseil) return `Aucune réserve ne sait garder ${nom} pour le moment.`;
  const existe = stocks.some((s) => {
    const k = s.genre === 'reserve' && conteneursDe(etat).get(s.id);
    return k && accepte(capaciteDe(k.type)!, r);
  });
  return existe ? `Plus de place pour ${nom} : pose encore ${conseil}.` : `Pas de réserve pour ${nom} : pose ${conseil}.`;
}
