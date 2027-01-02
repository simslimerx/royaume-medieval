import { ID_JOUEUR } from './donnees/depart';
import { sYMet } from './ramassage';
import { MEUBLES } from '../donnees/meubles';
import { MOBILIER } from '../donnees/mobilier';
import { RESSOURCES, type IdRessource } from '../donnees/ressources';
import { lieuSous, pieceSous } from '../modele';
import type { Vec } from '../rendu/contrat';
import { etatDebout } from './agrandir';
import { estCouverte } from './bati';
import { faisable } from './chantiers';
import type { IdCulture, Personne, Stock } from './contrat';
import { CARAVANE } from './donnees/caravane';
import { PLAT_SE_GARDE } from './donnees/cuisine';
import { TOUTES_CULTURES } from './donnees/cultures';
import { gardeDuVin } from './vin';
import { ATTRAIT_CASES, AU_FRAIS, A_DECOUVERT, FOURNEE, FOURNEES, type FicheRangement, GEL_GARDE, type LieuGarde, MIETTES, NOMS_LIEUX, PERTE_A_DIRE, PLAT_AU_GARDE_MANGER, RANGEMENT, RANGEMENTS_NEUFS, SALE, TENUE, lieuDuType } from './donnees/rangement';
import { RANGEMENTS_MINERAUX } from './donnees/fours';
import { AVEC_ARTICLE, RESERVES_ARTICLE } from './donnees/ressources';
import { type Commune, GRAINS, LEGUMES, communeDe, compterGarde, gardeDe, sortir } from './garde-manger';
import { gardeAuSel } from './metiers';
import { placeOuverte } from './entrepots';
import { nomDuBatiment } from './noms-lieux';
import { plusAuSel } from './roles';
import type { Conserve, OrdreConserve } from './cuisine-etat';
import { type Monde, changer, entrees, estVide, memoire, noter, quantite, remplacer, retirer, total, version } from './monde';
import { estPrive, prendAutour } from './terres';
import { accepte, capaciteDe, capaciteIci, casesDe, conteneursDe, deposer, prendre } from './stocks';
import { dispoDe } from './production';
import { commandeDe } from './fours';

/**
 * Ranger, c'est garder. Rien n'oblige à le faire : le sac et la caravane du départ tiennent tout au sec, et un tas se mange d'abord. Mais par
 * terre, dehors, la pluie et les bêtes prennent leur part chaque jour ; sous un toit c'est mieux, dans le bon meuble bien mieux encore.
 */

const typeDe = (m: Pick<Monde, 'etat'>, s: Stock): string | undefined => conteneursDe(m.etat).get(s.id)?.type;
/** Sous le toit de quelqu'un ? */
function sousUnToit(m: Pick<Monde, 'etat'>, p: Vec): boolean {
  const la = m.etat.maisons.length ? etatDebout(m.etat) : null;
  const h = la && lieuSous(la, p) === 'dedans' ? pieceSous(la, p)?.maison : undefined;
  return !!h && estCouverte(m.etat, h);
}
export function lieuDuStock(m: Pick<Monde, 'etat'>, s: Stock): LieuGarde {
  if (s.genre === 'sol') return s.baluchon || s.charrette ? 'depart' : sousUnToit(m, s) ? 'abri' : 'dehors';
  const type = typeDe(m, s);
  return type === CARAVANE.id ? 'depart' : type && AU_FRAIS.includes(type) ? 'frais' : type && A_DECOUVERT.includes(type) ? 'aire' : 'meuble';
}
/** Jours où cette denrée se garde là ; l'infini si rien ne s'y perd. Le frais, lui, se perd même dans le sac du départ. */
export function dureeDe(r: IdRessource, lieu: LieuGarde, type?: string): number {
  const f = RANGEMENT[r];
  if (!f) return Infinity;
  if (lieu === 'depart') return GEL_GARDE.quoi.includes(r) ? f.durees.abri : Infinity;
  return (type && SALE[type]?.[r]) || f.durees[lieu === 'aire' ? 'abri' : lieu];
}
/** De quoi est faite cette réserve commune : pour chaque culture, sa part et sa tenue. */
function tenues(m: Monde, r: Commune): { culture: IdCulture; part: number; tenue: number }[] {
  const garde = gardeDe(m);
  const l = [r, ...(r === 'ble' ? GRAINS : LEGUMES)].flatMap((c) => (garde[c as IdCulture] ? [{ culture: c as IdCulture, q: garde[c as IdCulture]! }] : []));
  const somme = l.reduce((s, x) => s + x.q, 0) || 1;
  return l.map((x) => ({ culture: x.culture, part: x.q / somme, tenue: TENUE[x.culture] ?? 1 }));
}
/** Part perdue chaque jour. */
export function perteDe(m: Monde, s: Stock, r: IdRessource): number {
  // Au tonneau, le vin se bonifie : il ne s'en perd plus, dès que le pays s'est mis au vin. À terre, dans ses tonnelets fermés, il attend qu'on le rentre.
  if (r === 'vin' && m.sim.vin && (gardeDuVin(m, s) || s.genre === 'sol')) return 0;
  const [lieu, type] = [lieuDuStock(m, s), typeDe(m, s)];
  // Sans sel, le saloir garde comme il a toujours gardé ; avec, mieux.
  const j = dureeDe(r, lieu, type) * plusAuSel(m, s, type, r) * gardeAuSel(m, r, type);
  if (!Number.isFinite(j)) return 0;
  const force = m.climat.gel > GEL_GARDE.gel && GEL_GARDE.quoi.includes(r) ? GEL_GARDE.part : 1;
  const tenue = r === 'ble' || r === 'legumes' ? tenues(m, r).reduce((n, x) => n + x.part / x.tenue, 0) || 1 : 1;
  return Math.min(1, (force * tenue) / j);
}
/**
 * Le tissu d'un ouvrage commandé ne s'use pas en l'attendant : sinon le dernier habit resterait bloqué pour un rien. Rend la part qui s'use dans chaque réserve : tout, sans commande.
 * Ce qui est libre et que personne n'a commandé s'use comme avant (`dispoDe`, le même compte que la file) ; ce qui est promis, gardé ou attendu ailleurs tient. Ce que l'atelier n'a pas le droit de prendre ne lui sert pas : il s'use.
 */
function partQuiSUse(m: Monde): (s: Stock) => number {
  const { file, cours } = commandeDe(m, 'tissu');
  if (!file && !cours) return () => 1;
  const prive = (s: Stock): boolean => !!m.sim.terres && estPrive(m, s, 'tissu');
  const la = m.sim.stocks.reduce((n, s) => n + (s.genre !== 'foyer' && !prive(s) ? quantite(s.contenu, 'tissu') : 0), 0);
  const part = la ? Math.min(1, Math.max(0, dispoDe(m, true)('tissu') - file) / la) : 1;
  return (s) => (prive(s) ? 1 : part);
}
/** Une fois par jour, à la place de `gater` : ce qui est mal rangé se perd plus vite. */
export function conserver(m: Monde): void {
  // Un fumoir démoli emporte ce qu'on y avait commandé.
  const l = m.sim.cuisine?.conserves;
  if (l?.some((o) => !m.sim.stocks.some((s) => s.id === o.stockId))) ecrireConserves(m, l.filter((o) => m.sim.stocks.some((s) => s.id === o.stockId)));
  compterGarde(m);
  const communes: Record<Commune, number> = { ble: 0, legumes: 0 };
  // Les parts se lisent avant de rien ôter : l'ordre des tas ne change pas le résultat.
  const use = partQuiSUse(m);
  const pertes = m.sim.stocks.filter((s) => s.genre !== 'foyer').map((s) => ({ id: s.id, l: entrees(s.contenu).flatMap(([r, q]) => ((p) => (p > 0 ? [[r, (q < MIETTES ? q : q * p) * (r === 'tissu' ? use(s) : 1)] as const] : []))(r === 'tissu' && !use(s) ? 0 : perteDe(m, s, r))) }));
  const parts = { ble: tenues(m, 'ble'), legumes: tenues(m, 'legumes') };
  for (const { id, l } of pertes) {
    if (!l.length) continue;
    const s = m.sim.stocks.find((x) => x.id === id)!;
    let { contenu } = s;
    for (const [r, q] of l) {
      contenu = changer(contenu, r, -q);
      noter(m, 'perdu', r, q);
      if (r === 'ble' || r === 'legumes') communes[r] += q;
    }
    if (s.genre === 'sol' && !s.baluchon && !s.charrette && estVide(contenu)) retirer(m.sim.stocks, s.id);
    else remplacer(m.sim.stocks, { ...s, contenu });
  }
  for (const r of ['ble', 'legumes'] as const) {
    const somme = parts[r].reduce((n, x) => n + x.part / x.tenue, 0);
    for (const x of parts[r]) sortir(m, r, (communes[r] * x.part) / x.tenue / somme, x.culture === r ? 'autre' : x.culture);
  }
}
/** Où porter une denrée : la réserve la plus proche, mais on marche un peu plus pour un meuble où elle se garde mieux. Multiplie la distance. Réglage éteint : 1. */
export function attraitDuRangement(m: Pick<Monde, 'etat' | 'sim'>, s: Stock, r: IdRessource): number {
  // Une case choisie pour cela l'attend ; une case libre passe après un vrai rangement.
  const k = conteneursDe(m.etat).get(s.id);
  const cases = k && casesDe(m.etat, k);
  const gout = !cases ? 1 : cases.choix.includes(r) ? ATTRAIT_CASES.choisie : ATTRAIT_CASES.libre;
  // Une bouteille ne perd rien nulle part : on la porte là où elle se bonifie, même un peu plus loin.
  if (r === 'vin_bouteille') return gout * (gardeDuVin(m, s) ? 0.4 : 3);
  const f = m.sim.cuisine && RANGEMENT[r];
  if (!f) return gout * (RANGEMENTS_MINERAUX[typeDe(m, s) ?? ''] ?? 1);
  // Le séchoir n'est que pour les herbes, et le fumoir demande du feu : on ne les remplit pas en rangeant.
  if (FOURNEES[typeDe(m, s) ?? '']) return Infinity;
  const lieu = lieuDuStock(m, s);
  const j = lieu === 'depart' ? f.durees.abri : dureeDe(r, lieu, typeDe(m, s));
  return gout * Math.max(0.4, Math.min(3, f.durees.meuble / j));
}
/**
 * Un meuble qui ne gardait rien il y a peu (`RANGEMENTS_NEUFS`) ne détourne pas une denrée d'un rangement où elle tient plus longtemps : elle n'y va que si l'autre est plein.
 * `l` : toutes les réserves qui la prennent.
 */
export function detourne(m: Pick<Monde, 'etat' | 'sim'>, s: Stock, l: readonly Stock[], r: IdRessource): boolean {
  if (!m.sim.cuisine || !RANGEMENT[r] || !RANGEMENTS_NEUFS.includes(typeDe(m, s) ?? '')) return false;
  const ici = dureeDe(r, lieuDuStock(m, s), typeDe(m, s));
  return l.some((x) => !FOURNEES[typeDe(m, x) ?? ''] && dureeDe(r, lieuDuStock(m, x), typeDe(m, x)) > ici);
}
/** Heures où ce plat se garde : plus longtemps s'il y a un garde-manger à côté du feu. */
export const heuresDuPlat = (m: Monde, p: Vec): number =>
  m.sim.stocks.some((s) => s.genre === 'reserve' && PLAT_AU_GARDE_MANGER.types.includes(typeDe(m, s) ?? '') && Math.hypot(s.x - p.x, s.y - p.y) <= PLAT_AU_GARDE_MANGER.rayon) ? PLAT_AU_GARDE_MANGER.heures : PLAT_SE_GARDE;

// ───────────── Fumer et sécher ─────────────

const herbesDe = (m: Monde): number => gardeDe(m).herbes ?? 0;
/** Des herbes au séchoir : pour la cuisine, pas pour s'en faire un repas. */
export const herbesPendues = (m: Pick<Monde, 'etat' | 'sim'>, s: Stock): boolean => !!m.sim.cuisine && typeDe(m, s) === 'sechoir_herbes';
interface Lot { ressource: IdRessource; de: string; quantite: number }
/** Ce qu'on y mettrait maintenant ; ou pourquoi rien, en une phrase. */
type LotTrouve = { s: Stock; f: (typeof FOURNEES)[string]; lots: Lot[]; bois: Stock | undefined } | { raison: string };
const lotsVus = memoire<Map<string, LotTrouve>>();
/** Ce que chaque sorte prend. */
const PRENDRE: Readonly<Record<Conserve, IdRessource>> = { poisson: 'poisson', viande: 'viande', herbes: 'legumes' };
export const ordresDe = (m: Pick<Monde, 'sim'>, stockId: string): readonly OrdreConserve[] => (m.sim.cuisine?.conserves ?? AUCUN).filter((o) => o.stockId === stockId);
const AUCUN: readonly OrdreConserve[] = [];
/** L'ordre du joueur qui se fait maintenant ici : le premier dont on a de quoi. Les autres attendent sans rien bloquer. */
export function ordreDuMoment(m: Monde, stockId: string, qui?: Personne): OrdreConserve | undefined {
  return m.sim.cuisine?.conserves && ordresDe(m, stockId).find((o) => !('raison' in chercherLot(m, stockId, o.quoi, qui)));
}
function lotPour(m: Monde, stockId: string, qui?: Personne): LotTrouve {
  // Le joueur a commandé : c'est cela que l'on pend, et rien d'autre avec.
  const o = ordreDuMoment(m, stockId, qui);
  if (o) return chercherLot(m, stockId, o.quoi, qui);
  // Ce qu'il peut prendre dépend de qui il est : rien à garder pour les autres.
  if (qui && qui.statut !== 'joueur' && m.sim.terres) return chercherLot(m, stockId, undefined, qui);
  // Les herbes se comptent aussi dans les bras des gens.
  if (FOURNEES[conteneursDe(m.etat).get(stockId)?.type ?? '']?.quoi === 'herbes') return chercherLot(m, stockId);
  const par = lotsVus([m.sim.stocks, version(m.sim.stocks), conteneursDe(m.etat), m.sim.cuisine], () => new Map());
  let r = par.get(stockId);
  if (!r) par.set(stockId, (r = chercherLot(m, stockId)));
  return r;
}
function chercherLot(m: Monde, stockId: string, quoi?: Conserve, qui?: Personne): LotTrouve {
  const x = lotDe(m, stockId, quoi, qui);
  return 'raison' in x && qui && m.sim.terres && !('raison' in lotDe(m, stockId, quoi)) ? { raison: 'Ce qu’il faut est tout près, mais pas dans une zone commune : tes employés n’y touchent pas.' } : x;
}
function lotDe(m: Monde, stockId: string, quoi?: Conserve, qui?: Personne): LotTrouve {
  const s = m.sim.stocks.find((x) => x.id === stockId);
  const f = s && FOURNEES[typeDe(m, s) ?? ''];
  if (!m.sim.cuisine || !s || !f) return { raison: 'On ne peut ni fumer ni sécher ici.' };
  const place = capaciteIci(m.etat, typeDe(m, s)!)!.quantite - total(s.contenu);
  if (place < FOURNEE.min) return { raison: f.quoi === 'frais' ? 'Le fumoir est plein.' : 'Le séchoir est plein.' };
  const pres = m.sim.stocks.filter((x) => x.genre !== 'foyer' && x.id !== s.id && Math.hypot(x.x - s.x, x.y - s.y) <= FOURNEE.rayon).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y));
  let reste = Math.min(place, f.parFournee);
  if (f.quoi === 'herbes') reste = Math.min(reste, herbesDe(m) - m.sim.stocks.filter((x) => herbesPendues(m, x)).reduce((n, x) => n + quantite(x.contenu, 'legumes'), 0));
  const lots: Lot[] = [];
  for (const r of quoi ? [PRENDRE[quoi]] : f.quoi === 'frais' ? (['poisson', 'viande'] as const) : (['legumes'] as const)) for (const x of pres) {
    // Ce qui est déjà au sel, à la fumée ou pendu y reste.
    if (SALE[typeDe(m, x) ?? '']?.[r] || !prendAutour(m, qui, x, r, 'conserver')) continue;
    const q = Math.min(reste, quantite(x.contenu, r));
    if (q <= 1e-6) continue;
    lots.push({ ressource: r, de: x.id, quantite: q });
    reste -= q;
  }
  if (lots.reduce((n, l) => n + l.quantite, 0) < FOURNEE.min) return { raison: quoi === 'poisson' ? 'Il n’y a pas de poisson frais à fumer près d’ici.' : quoi === 'viande' ? 'Il n’y a pas de viande à fumer près d’ici.' : f.quoi === 'frais' ? 'Il n’y a ni viande ni poisson frais à fumer près d’ici.' : 'Il n’y a pas d’herbes à sécher près d’ici : sèmes-en d’abord.' };
  const bois = f.bois ? pres.find((x) => quantite(x.contenu, 'bois') >= f.bois && prendAutour(m, qui, x, 'bois', 'conserver')) : undefined;
  return f.bois && !bois ? { raison: 'Il faut une bûche pour la fumée : ramasse du bois.' } : { s, f, lots, bois };
}
export const refusConserver = (m: Monde, stockId: string, qui?: Personne): string | null => ((x) => ('raison' in x ? x.raison : null))(lotPour(m, stockId, qui));
/** Qui le joueur a choisi, s'il s'y mettra bien ; sinon, ce sera un autre. */
const choisiPour = (m: Monde, o: OrdreConserve): { pour?: string } => (o.pour !== undefined && m.sim.personnes.some((p) => p.id === o.pour && (p.id === ID_JOUEUR || sYMet(m, p))) ? { pour: o.pour } : {});
export function travailConserver(m: Monde, stockId: string) {
  const x = lotPour(m, stockId);
  const o = ordreDuMoment(m, stockId);
  return 'raison' in x ? null : { cle: `x:${stockId}`, genre: 'conserver' as const, priorite: o?.presse ? (3 as const) : (2 as const), ...(o && choisiPour(m, o)), x: x.s.x, y: x.s.y, portee: (conteneursDe(m.etat).get(x.s.id)?.rayon ?? 0.3) + 0.95, heures: x.f.heures, fait: m.sim.cuisine?.fournees?.[stockId] ?? 0, ensemble: 1 };
}
/** Les fumoirs et séchoirs qui ont de quoi faire. */
export const fournees = (m: Monde): string[] => fumoirs([m.sim.stocks, version(m.sim.stocks), conteneursDe(m.etat)], () => m.sim.stocks.filter((s) => s.genre === 'reserve' && FOURNEES[typeDe(m, s) ?? ''])).filter((s) => !refusConserver(m, s.id)).map((s) => s.id);
const fumoirs = memoire<readonly Stock[]>();
/** Des heures de plus. Rend vrai quand la fournée est faite, ou qu'il n'y a plus rien à y mettre. */
export function avancerFournee(m: Monde, stockId: string, heures: number): boolean {
  const qui = m.sim.terres && m.sim.personnes.find((p) => p.activite.cle === `x:${stockId}`);
  const x = lotPour(m, stockId, qui);
  const ordre = ordreDuMoment(m, stockId, qui);
  const c = m.sim.cuisine!;
  const { [stockId]: deja = 0, ...autres } = c.fournees ?? {};
  if (!('raison' in x) && deja + heures < x.f.heures) {
    m.sim.cuisine = { ...c, fournees: { ...autres, [stockId]: deja + heures } };
    return false;
  }
  m.sim.cuisine = { ...c, fournees: autres };
  if ('raison' in x) return true;
  if (ordre) ecrireConserves(m, c.conserves!.flatMap((o) => (o !== ordre ? [o] : o.combien > 1 ? [{ ...o, combien: o.combien - 1 }] : [])));
  for (const l of x.lots) {
    prendre(m, m.sim.stocks.find((s) => s.id === l.de)!, l.ressource, l.quantite);
    const devient: IdRessource = l.ressource === 'poisson' ? 'poisson_fume' : l.ressource;
    if (devient !== l.ressource) {
      noter(m, 'utilise', l.ressource, l.quantite);
      noter(m, 'fabrique', devient, l.quantite);
    }
    deposer(m, m.sim.stocks.find((s) => s.id === stockId)!, devient, l.quantite);
  }
  const bois = x.bois && m.sim.stocks.find((s) => s.id === x.bois!.id);
  if (bois) {
    prendre(m, bois, 'bois', x.f.bois);
    noter(m, 'brule', 'bois', x.f.bois);
  }
  return true;
}
/** La file du joueur ; vide, elle n'existe plus. */
export function ecrireConserves(m: Monde, l: readonly OrdreConserve[]): void {
  const { conserves: _avant, ...c } = m.sim.cuisine!;
  m.sim.cuisine = l.length ? { ...c, conserves: l } : c;
}
export interface OffreConserve { quoi: Conserve; ressource: IdRessource; /** Ce que l'on y prendrait maintenant, et au plus ; `autour` : tout ce qu'il y en a à portée. */ la: number; auPlus: number; autour: number; bois: number; boisAutour: number; heures: number; /** Pourquoi pas maintenant. */ raison?: string }
/** La fenêtre d'un fumoir ou d'un séchoir : ce que l'on peut y pendre, ce qui se fait, ce qui attend, et ce qu'il garde. Null : ce n'en est pas un. */
export interface VueConserves {
  objetId: string;
  stockId: string;
  type: string;
  nom: string;
  x: number;
  y: number;
  offres: readonly OffreConserve[];
  /** Ce qui se pend en ce moment, sur ordre ou non. */
  cours: { quoi: Conserve; quantite: number; heures: number; avancement: number; ordre?: OrdreConserve; personneId?: string } | null;
  ordres: readonly (OrdreConserve & { raison?: string })[];
  /** Les ouvriers qui s'y mettraient vite. */
  mains: readonly string[];
  contenu: readonly { ressource: IdRessource; quantite: number }[];
  occupe: number;
  capacite: number;
}
export function vueConserves(m: Monde, objetId: string): VueConserves | null {
  const s = m.sim.stocks.find((x) => x.objetId === objetId && x.genre !== 'foyer');
  const type = s && typeDe(m, s);
  const f = m.sim.cuisine && type ? FOURNEES[type] : undefined;
  if (!s || !f || !type) return null;
  const capacite = capaciteIci(m.etat, type)!.quantite;
  const pres = m.sim.stocks.filter((x) => x.genre !== 'foyer' && x.id !== s.id && Math.hypot(x.x - s.x, x.y - s.y) <= FOURNEE.rayon);
  const herbesAutour = f.quoi === 'herbes' ? Math.max(0, herbesDe(m) - m.sim.stocks.filter((x) => herbesPendues(m, x)).reduce((n, x) => n + quantite(x.contenu, 'legumes'), 0)) : 0;
  const offres = (f.quoi === 'frais' ? (['poisson', 'viande'] as const) : (['herbes'] as const)).map((quoi): OffreConserve => {
    const x = chercherLot(m, s.id, quoi);
    return { quoi, ressource: PRENDRE[quoi], la: 'raison' in x ? 0 : x.lots.reduce((n, l) => n + l.quantite, 0), auPlus: f.parFournee, bois: f.bois, autour: quoi === 'herbes' ? herbesAutour : pres.filter((y) => !SALE[typeDe(m, y) ?? '']?.[PRENDRE[quoi]]).reduce((n, y) => n + quantite(y.contenu, PRENDRE[quoi]), 0), boisAutour: pres.reduce((n, y) => n + quantite(y.contenu, 'bois'), 0), heures: f.heures, ...('raison' in x && { raison: x.raison }) };
  });
  const cle = `x:${s.id}`;
  const qui = m.sim.personnes.find((p) => p.activite.cle === cle);
  /** La fenêtre ne nomme que celui qui s'y mettra. */
  const montrer = ({ pour: _pour, ...o }: OrdreConserve): OrdreConserve => ({ ...o, ...choisiPour(m, { ...o, ...(_pour !== undefined && { pour: _pour }) }) });
  const ordre = ordreDuMoment(m, s.id);
  const lot = lotPour(m, s.id);
  const fait = m.sim.cuisine!.fournees?.[s.id] ?? 0;
  const cours = !('raison' in lot) && (ordre || qui || fait > 0) ? { quoi: ordre?.quoi ?? (lot.lots[0]!.ressource === 'legumes' ? 'herbes' as const : lot.lots[0]!.ressource as Conserve), quantite: lot.lots.reduce((n, l) => n + l.quantite, 0), heures: f.heures, avancement: fait / f.heures, ...(ordre && { ordre: montrer(ordre) }), ...(qui && { personneId: qui.id }) } : null;
  return {
    objetId, stockId: s.id, type, nom: nomDe(type), x: s.x, y: s.y, offres, cours, mains: m.sim.personnes.filter((p) => sYMet(m, p)).map((p) => p.id), contenu: entrees(s.contenu).map(([ressource, q]) => ({ ressource, quantite: q })), occupe: total(s.contenu), capacite,
    ordres: ordresDe(m, s.id).filter((o) => o !== ordre).map((o) => ((x) => ({ ...montrer(o), ...('raison' in x && { raison: x.raison }) }))(chercherLot(m, s.id, o.quoi))),
  };
}
/** Un fumoir ou un séchoir touché : peut-on s'en servir, et de quoi serait faite la fournée. Null : ce n'en est pas un. */
export interface VueFournee { nom: string; possible: boolean; raison?: string; lot: readonly { ressource: IdRessource; quantite: number }[]; heures: number; avancement: number }
export function vueFournee(m: Monde, objetId: string): VueFournee | null {
  const s = m.sim.stocks.find((x) => x.objetId === objetId && x.genre !== 'foyer');
  const f = m.sim.cuisine && s && FOURNEES[typeDe(m, s) ?? ''];
  if (!s || !f) return null;
  const x = lotPour(m, s.id);
  const nom = f.quoi === 'frais' ? 'Fumer' : 'Pendre les herbes';
  return { nom, heures: f.heures, avancement: (m.sim.cuisine!.fournees?.[s.id] ?? 0) / f.heures, ...('raison' in x ? { possible: false, raison: x.raison, lot: [] } : { possible: true, lot: x.lots.map(({ ressource, quantite: q }) => ({ ressource, quantite: q })) }) };
}

// ───────────── Pour l'écran et le dessin ─────────────

/** « deux saisons », « 24 jours »… */
export function dureeEnClair(j: number): string {
  if (!Number.isFinite(j)) return 'autant qu’on veut';
  if (j >= 48) { const n = Math.round(j / 48); return n >= 8 ? 'des années' : `${n} an${n > 1 ? 's' : ''}`; }
  return `${Math.round(j)} jour${j >= 2 ? 's' : ''}`;
}
/** Par huitièmes, comme les dessins : vide seulement à 0, plein seulement à 1. */
const huitieme = (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : Math.max(1, Math.min(7, Math.round(p * 8))) / 8);
const nomDe = (type: string | undefined): string => (type === CARAVANE.id ? 'Caravane' : type && Object.hasOwn(MEUBLES, type) ? MEUBLES[type]!.nom : (MOBILIER as Readonly<Record<string, { nom: string }>>)[type ?? '']?.nom ?? 'Tas');

export { nomDe as nomDuRangement };

export interface DenreeRangee {
  ressource: IdRessource;
  nom: string;
  quantite: number;
  /** Jours où elle se garde ici, et en clair (« 2 ans ») ; absent : elle ne se perd pas. */
  jours?: number;
  garde: string;
  /** Ce qui s'en perd chaque jour. */
  parJour: number;
}
export interface VueReserve {
  stockId: string;
  /** Meuble ou objet ; absent : un tas à terre. */
  objetId?: string;
  nom: string;
  lieu: LieuGarde;
  /** « par terre, dehors ». */
  ou: string;
  x: number;
  y: number;
  occupe: number;
  /** Absent pour un tas. */
  capacite?: number;
  /** 0..1 par huitièmes, à donner au dessin (`plein`). Un tas : 1. */
  plein: number;
  /** De la plus abondante à la plus rare. `principale` : celle que le dessin montre. */
  contenu: readonly DenreeRangee[];
  principale?: IdRessource;
}
function denree(m: Monde, s: Stock, r: IdRessource, q: number): DenreeRangee {
  const p = m.sim.cuisine ? perteDe(m, s, r) : 0;
  return { ressource: r, nom: RESSOURCES[r].nom, quantite: q, ...(p > 0 && { jours: 1 / p }), garde: dureeEnClair(p > 0 ? 1 / p : Infinity), parJour: q * p };
}
export function vueReserve(m: Monde, s: Stock): VueReserve {
  const type = typeDe(m, s);
  const lieu = lieuDuStock(m, s);
  const capacite = type ? capaciteIci(m.etat, type)?.quantite : undefined;
  const occupe = total(s.contenu);
  const contenu = entrees(s.contenu).sort((a, b) => b[1] - a[1]).map(([r, q]) => denree(m, s, r, q));
  return {
    stockId: s.id, ...(s.objetId !== undefined && { objetId: s.objetId }), nom: s.charrette ? 'Charrette' : s.baluchon ? 'Sac du départ' : nomDe(type), lieu, ou: type === 'panier' ? 'dans un panier' : NOMS_LIEUX[lieu], x: s.x, y: s.y, occupe, ...(capacite !== undefined && { capacite }),
    plein: capacite ? huitieme(occupe / capacite) : occupe > 0 ? 1 : 0, contenu, ...(contenu[0] && { principale: contenu[0].ressource }),
  };
}
export interface LieuReserves {
  /** Maison, ou `dehors`. */
  id: string;
  nom: string;
  reserves: readonly VueReserve[];
}
/** La page Réserves, lieu par lieu : chaque bâtiment, halles comprises, puis dehors. Les feux n'y sont pas. */
export function reservesParLieu(m: Monde): LieuReserves[] {
  const maisonDe = (s: Stock): string => conteneursDe(m.etat).get(s.id)?.maisonId ?? pieceSous(m.etat, s)?.maison.id ?? 'dehors';
  const par = new Map<string, VueReserve[]>();
  for (const s of m.sim.stocks) if (s.genre !== 'foyer') par.set(maisonDe(s), [...(par.get(maisonDe(s)) ?? []), vueReserve(m, s)]);
  const rang = (id: string): number => { const i = m.etat.maisons.findIndex((h) => h.id === id); return id === 'dehors' ? 1e6 : i < 0 ? 1e5 : i; };
  return [...par].sort((a, b) => rang(a[0]) - rang(b[0])).map(([id, reserves]) => ({ id, nom: id === 'dehors' ? 'Dehors' : nomDuBatiment(m.etat, id), reserves }));
}

export interface SePerd {
  ressource: IdRessource;
  nom: string;
  /** Ce qui est mal rangé, et ce qui s'en perd chaque jour. */
  quantite: number;
  parJour: number;
  ou: Vec;
  /** Meuble à fabriquer, s'il y en a un que l'on sache faire ; ou un meuble déjà posé qui a de la place. */
  conseil?: { type: string; nom: string; deja?: true };
  /** « Tes raves se perdent un peu, par terre : fabrique une caisse, elles s'y gardent 2 ans. » */
  phrase: string;
}
/** Le meuble à conseiller : que l'on sache faire, et assez grand pour la moitié de ce qui traîne ; sinon le plus grand qu'on sache faire. */
function meublePour(m: Monde, f: FicheRangement & { ressource: IdRessource }, q: number): string | undefined {
  const bons = f.meubles.filter((t) => accepte(capaciteIci(m.etat, t)!, f.ressource) && faisable(m.etat, { genre: Object.hasOwn(MEUBLES, t) ? 'meuble' : 'exterieur', type: t }).possible);
  return bons.find((t) => capaciteIci(m.etat, t)!.quantite >= q / 2) ?? bons.sort((a, b) => capaciteIci(m.etat, b)!.quantite - capaciteIci(m.etat, a)!.quantite)[0];
}
const PLURIELS: ReadonlySet<IdRessource> = new Set(['legumes', 'legumes_serre', 'fruits', 'graines_plants']);
/** Ce qui se perd en ce moment, le plus gros d'abord, et quoi faire. Vide quand le réglage est éteint. */
export function seGate(m: Monde): SePerd[] {
  if (!m.sim.cuisine) return [];
  const par = new Map<IdRessource, { q: number; p: number; ou: Vec; pire: number }>();
  for (const s of m.sim.stocks) {
    if (s.genre === 'foyer') continue;
    for (const [r, q] of entrees(s.contenu)) {
      const [f, lieu] = [RANGEMENT[r], lieuDuStock(m, s)];
      const frais = GEL_GARDE.quoi.includes(r);
      if (!f || (lieu !== 'dehors' && lieu !== 'abri' && !(frais && lieu === 'depart'))) continue;
      const p = q * perteDe(m, s, r);
      const x = par.get(r) ?? { q: 0, p: 0, ou: s, pire: 0 };
      par.set(r, { q: x.q + q, p: x.p + p, ou: p > x.pire ? { x: s.x, y: s.y } : x.ou, pire: Math.max(p, x.pire) });
    }
  }
  return [...par].sort((a, b) => b[1].p - a[1].p).map(([ressource, { q, p, ou }]) => {
    const f = RANGEMENT[ressource]!;
    const pose = m.sim.stocks.find((s) => s.genre === 'reserve' && lieuDuStock(m, s) !== 'depart' && !FOURNEES[typeDe(m, s) ?? ''] && placeOuverte(m, s, ressource) >= 1);
    const type = pose ? typeDe(m, pose) : meublePour(m, { ...f, ressource }, q);
    const pluriel = PLURIELS.has(ressource);
    const nom = AVEC_ARTICLE[ressource];
    const sujet = `${nom.charAt(0).toUpperCase()}${nom.slice(1)}`;
    const j = type ? dureeDe(ressource, lieuDuType(type), type) : 0;
    const meuble = type ? (RESERVES_ARTICLE[type] ?? nomDe(type).toLowerCase()) : '';
    const phrase = GEL_GARDE.quoi.includes(ressource) && !type ? `${sujet} ne se garde pas : mange-${'viande' === ressource ? 'la' : 'le'} d’abord.`
      : pose ? `${sujet} ${pluriel ? 'attendent' : 'attend'} par terre, et tu as ${meuble} : dis « Tout ranger ».`
      : type ? `${sujet} ${pluriel ? 'se perdent' : 'se perd'} un peu, par terre : fabrique ${meuble}, pour garder cela ${dureeEnClair(j)}.`
      : `${sujet} ${pluriel ? 'se perdent' : 'se perd'} un peu, par terre : rien ne presse, sers-t’en d’abord.`;
    return { ressource, nom: RESSOURCES[ressource].nom, quantite: q, parJour: p, ou, ...(type && { conseil: { type, nom: nomDe(type), ...(pose && { deja: true as const }) } }), phrase };
  });
}
/** L'alerte douce : une seule, et seulement quand quelque chose se perd pour de bon sans que personne n'y puisse rien. */
export const alerteRangement = (m: Monde): SePerd | null => seGate(m).find((x) => x.parJour >= PERTE_A_DIRE && !x.conseil?.deja && x.ressource !== 'paille') ?? null;
/** Seul, sans personne pour ranger : des vivres se perdent par terre alors qu'ils auraient leur place, ne serait-ce que dans le sac ou la caravane. */
export function alerteToutRanger(m: Monde): { phrase: string; ou: Vec } | null {
  if (!m.sim.cuisine || m.sim.personnes.some((p) => p.statut === 'solde' || p.ordres.some((o) => o.cle === 'g:*') || p.activite.cle?.startsWith('g:'))) return null;
  let mieux: { p: number; r: IdRessource; ou: Vec } | null = null;
  let somme = 0;
  for (const s of m.sim.stocks) {
    const lieu = lieuDuStock(m, s);
    if (lieu !== 'dehors' && lieu !== 'abri') continue;
    for (const [r, q] of entrees(s.contenu)) {
      const p = r === 'paille' || r === 'fourrage' || !estGardee(r) ? 0 : q * perteDe(m, s, r);
      if (p <= 0 || !m.sim.stocks.some((x) => (x.genre === 'reserve' || x.baluchon) && !FOURNEES[typeDe(m, x) ?? ''] && placeOuverte(m, x, r) >= 1)) continue;
      somme += p;
      if (!mieux || p > mieux.p) mieux = { p, r, ou: { x: s.x, y: s.y } };
    }
  }
  if (!mieux || somme < PERTE_A_DIRE) return null;
  const nom = AVEC_ARTICLE[mieux.r];
  return { ou: mieux.ou, phrase: `${nom.charAt(0).toUpperCase()}${nom.slice(1)} ${PLURIELS.has(mieux.r) ? 'attendent' : 'attend'} par terre et ${PLURIELS.has(mieux.r) ? 's’abîment' : 's’abîme'} : dis « Tout ranger » pour les mettre au sec.`.replace(/les mettre/, PLURIELS.has(mieux.r) ? 'les mettre' : 'mettre cela') };
}
/** Une denrée dont on s'occupe ici : les autres alertes n'en parlent pas. */
export const estGardee = (r: IdRessource | undefined): boolean => r !== undefined && RANGEMENT[r] !== undefined;

export interface LigneRangement {
  /** Ressource, ou culture qui se range avec elle. */
  id: IdRessource | IdCulture;
  nom: string;
  ressource: IdRessource;
  meubles: readonly { type: string; nom: string; niveau: number; place: number; jours: number; garde: string }[];
  /** Jours par lieu, et en clair. */
  durees: Readonly<Record<Exclude<LieuGarde, 'depart' | 'aire'>, { jours: number; garde: string }>>;
}
/** Quoi se range où, et pour combien de temps : la table entière, cultures comprises. */
export function tableRangement(): LigneRangement[] {
  const ligne = (id: IdRessource | IdCulture, ressource: IdRessource, nom: string, k: number): LigneRangement => {
    const fiche0 = RANGEMENT[ressource]!;
    const f = { ...fiche0, meubles: [...(id === 'herbes' ? ['sechoir_herbes'] : []), ...fiche0.meubles].filter((t) => accepte(capaciteDe(t)!, ressource)) };
    const d = (j: number): { jours: number; garde: string } => ({ jours: j * k, garde: dureeEnClair(j * k) });
    const fiche = (t: string): { niveau: number } => MEUBLES[t] ?? (MOBILIER as Readonly<Record<string, { niveau: number }>>)[t]!;
    return {
      id, nom, ressource, durees: { dehors: d(f.durees.dehors), abri: d(f.durees.abri), meuble: d(f.durees.meuble), frais: d(f.durees.frais) },
      meubles: f.meubles.map((type) => ({ type, nom: nomDe(type), niveau: fiche(type).niveau, place: capaciteDe(type)!.quantite, ...d(dureeDe(ressource, lieuDuType(type), type)) })),
    };
  };
  return (Object.keys(RANGEMENT) as IdRessource[]).flatMap((r) => [
    ligne(r, r, RESSOURCES[r].nom, 1),
    ...(r === 'ble' || r === 'legumes' ? [...LEGUMES, ...GRAINS].filter((c) => communeDe(c) === r).map((c) => ligne(c, r, TOUTES_CULTURES[c].nom, TENUE[c] ?? 1)) : []),
  ]);
}
/** Où est rangée une denrée : la plus grosse quantité d'abord. */
export const ouEstRangee = (m: Monde, r: IdRessource): VueReserve[] => m.sim.stocks.filter((s) => s.genre !== 'foyer' && quantite(s.contenu, r) > 0).sort((a, b) => quantite(b.contenu, r) - quantite(a.contenu, r)).map((s) => vueReserve(m, s));
