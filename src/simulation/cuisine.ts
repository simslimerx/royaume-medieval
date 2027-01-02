import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import type { Contenu, IdCulture, Personne, Stock } from './contrat';
import type { Commande, Plat, RepasPris } from './cuisine-etat';
import { CUISINE, FAIM_PAR_RATION, MORAL, RATIONS_MAX_REPAS, RATIONS_MIN_REPAS } from './donnees/besoins';
import { type Atouts, CUISINIER, FEUX, IDS_RECETTES, type IdRecette, type Ingredient, NOMS_FEU, NOMS_INGREDIENTS, PALIERS, type Palier, RECETTES_CUISINE, REPAS_SERVI, type RecetteCuisine, type SorteFeu } from './donnees/cuisine';
import { ID_JOUEUR } from './donnees/depart';
import { MEUBLES } from '../donnees/meubles';
import { pieceSous, poseMonde } from '../modele';
import { estFait } from './bati';
import { type GenreEffet, effetIci, meublesActifs, prestigeDesMeubles } from './effets';
import { logementDe } from './roche';
import { communeDe, compterGarde, gardeDe, sortir } from './garde-manger';
import { type Monde, RIEN, memoire, nouvelId, noter, quantite } from './monde';
import { partDuBois } from './meubles-riches';
import { heuresDuPlat } from './rangement';
import { boisSec } from './roles';
import { boireATable } from './soif';
import { vinATable } from './vin';
import { conteneursDe, prendre, rationsUnite, stockDe } from './stocks';
import { peutSeServir, prendAutour } from './terres';
import { type ResultatTache, commander } from './taches';
import { estInaccessible } from './travaux';

/**
 * La cuisine. Sans cuisinier, chacun se fait une soupe ou une bouillie, comme avant ; un plat commandé, ou celui du cuisinier, attend près du feu
 * et tout le monde vient y manger. Un bon repas donne des atouts qui durent quelques heures.
 */

const siens = (m: Pick<Monde, 'sim'>): Personne[] => m.sim.personnes.filter((p) => p.statut !== 'libre');
const recetteDe = (r: IdRecette): RecetteCuisine => RECETTES_CUISINE[r];
const borner = (v: number): number => Math.max(0, Math.min(1, v));

// ───────────── Les atouts ─────────────

const SANS: Atouts = PALIERS[1].atouts;
/** Ce que le dernier bon repas donne encore à cette personne. Réglage éteint, ou effet passé : rien. */
export function atoutsDe(sim: Pick<Monde['sim'], 'cuisine' | 'pas'>, id: string): Atouts {
  const r = sim.cuisine?.repas[id];
  return r && r.jusqua > sim.pas ? PALIERS[recetteDe(r.recette).palier].atouts : SANS;
}
/** Il vient de manger ce plat. Un meilleur repas encore dans le ventre garde ses atouts. */
function profiter(m: Monde, p: Personne, recette: IdRecette): Personne {
  const c = m.sim.cuisine!;
  const { palier } = recetteDe(recette);
  const { atouts } = PALIERS[palier];
  const avant = c.repas[p.id];
  const garde = avant && avant.jusqua > m.sim.pas && recetteDe(avant.recette).palier > palier;
  if (!garde) m.sim.cuisine = { ...c, repas: { ...c.repas, [p.id]: { recette, depuis: m.sim.pas, jusqua: m.sim.pas + atouts.heures * 60 } } };
  return { ...p, moral: borner(p.moral + (garde ? 0 : atouts.bonheur)), besoins: { ...p.besoins, froid: borner(p.besoins.froid - atouts.rechauffe) } };
}

// ───────────── Les feux ─────────────

const sortesDe = (m: Pick<Monde, 'etat'>, s: Stock): readonly SorteFeu[] => FEUX[conteneursDe(m.etat).get(s.id)?.type ?? ''] ?? [];
const feuxDe = (m: Monde): Stock[] => m.sim.stocks.filter((s) => s.genre === 'foyer' && !estInaccessible(m, s.id));
/** Le feu le plus proche qui convient ; de préférence avec du bois. */
function feuPourRecette(m: Monde, p: Vec, sorte: SorteFeu): Stock | null {
  const bons = feuxDe(m).filter((s) => sorte === 'aucun' || sortesDe(m, s).includes(sorte));
  const d = (s: Stock): number => Math.hypot(s.x - p.x, s.y - p.y) + (quantite(s.contenu, 'bois') < CUISINE.bois ? 1000 : 0);
  return bons.sort((a, b) => d(a) - d(b))[0] ?? null;
}

/** Où est ce feu, pour les avantages des meubles d'à côté. */
const logementDuFeu = (m: Pick<Monde, 'etat'>, s: Stock): string | null => conteneursDe(m.etat).get(s.id)?.maisonId ?? null;
/** Part du bois ordinaire que mange ce feu : un garde-feu tout près en épargne. */
export const boisDuFeuIci = (m: Pick<Monde, 'etat' | 'sim'>, s: Stock): number => (1 - effetIci(m.etat, 'epargne_bois', s, logementDuFeu(m, s))) * (1 - boisSec(m, s)) * partDuBois(conteneursDe(m.etat).get(s.id)?.type);
export const maisonDe = (m: Pick<Monde, 'etat'>, p: Vec): string | null => logementDe(m.etat, { maisonId: pieceSous(m.etat, p)?.maison.id ?? null, x: p.x, y: p.y });
/** Goût en plus quand on mange près du vaisselier. */
export const goutDeLaTable = (m: Pick<Monde, 'etat'>, p: Vec): number => effetIci(m.etat, 'gout', p, maisonDe(m, p));
/** Un verre au repas, tiré des pichets d'à côté s'ils gardent de la bière ou du vin. Rend l'entrain gagné. Dans un pays qui s'est mis au vin, c'est `vinATable` qui le sert. */
export function boire(m: Monde, p: Personne): number {
  if (p.statut === 'libre') return 0;
  for (const f of meublesActifs(m.etat, 'entrain_boisson', p, maisonDe(m, p))) {
    const s = stockDe(m, `k:${f.id}`);
    const r = s && (['biere', 'vin'] as const).find((x) => quantite(s.contenu, x) > RIEN && !(x === 'vin' && m.sim.vin) && peutSeServir(m, p, s, x));
    if (!s || !r) continue;
    const q = Math.min(CUISINE.verre, quantite(s.contenu, r));
    prendre(m, s, r, q);
    noter(m, 'mange', r, q);
    return f.valeur;
  }
  return 0;
}

// ───────────── Le repas que l'on se fait soi-même ─────────────

/** Le nom de ce qu'on s'est cuit : sans cuisinier, une soupe, une bouillie ou un pain noir ; du pain blanc ou une potée si l'on a un four. */
function reconnaitre(m: Monde, plat: Contenu, cuit: boolean, feu: Stock | undefined): IdRecette {
  if (!cuit) return 'cru';
  const rations = (r: IdRessource): number => quantite(plat, r) * rationsUnite(r, true);
  const grain = rations('ble') + rations('farine') + rations('riz');
  const legumes = rations('legumes') + rations('legumes_serre');
  const four = !!feu && sortesDe(m, feu).includes('four');
  const garde = gardeDe(m);
  const seigle = (garde.seigle ?? 0) > (garde.ble ?? 0) + (garde.orge ?? 0) + (garde.avoine ?? 0);
  if (four && legumes > 0 && rations('viande') > 0) return 'potee';
  if (four && rations('poisson') > 0) return 'poisson_grille';
  if (rations('riz') > 0 && rations('riz') >= rations('ble') + rations('farine') && legumes > 0) return 'riz_legumes';
  if (grain > legumes) return seigle ? 'pain_noir' : four ? 'pain_blanc' : 'bouillie';
  return 'soupe';
}
/** Après un repas pris soi-même dans les réserves (`gens.ts`) : on retient ce que c'était, et ses atouts. */
export function apresRepas(m: Monde, p: Personne, plat: Contenu, cuit: boolean, feuId: string | undefined): Personne {
  const recette = reconnaitre(m, plat, cuit, stockDe(m, feuId));
  for (const r of ['ble', 'legumes'] as const) sortir(m, r, quantite(plat, r));
  return profiter(m, p, recette);
}

// ───────────── Le plat commun ─────────────

/** Un plat prêt où aller manger, plutôt que de se faire à manger soi-même. */
export function platPour(m: Monde, p: Personne): Plat | null {
  if (!m.sim.cuisine || p.statut === 'libre') return null;
  const d = (x: Plat): number => Math.hypot(x.x - p.x, x.y - p.y);
  return [...m.sim.cuisine.plats].filter((x) => x.rations >= RATIONS_MIN_REPAS && !estInaccessible(m, x.id)).sort((a, b) => recetteDe(b.recette).palier - recetteDe(a.recette).palier || d(a) - d(b))[0] ?? null;
}
export const estPlat = (id: string | undefined): boolean => !!id?.startsWith('plat-');
type Rejoindre = (p: Personne, but: Vec & { portee: number }) => { ou: 'la' | 'route' | 'impossible'; p: Personne };
/** Aller au plat et se servir. Null : il n'y en a plus. « impossible » : on n'y arrive pas à pied. */
export function mangerAuPlat(m: Monde, p: Personne, rejoindre: Rejoindre): Personne | 'impossible' | null {
  const plat = m.sim.cuisine?.plats.find((x) => x.id === p.activite.de);
  if (!plat) return null;
  const r = rejoindre(p, { x: plat.x, y: plat.y, portee: 1.8 });
  if (r.ou !== 'la') return r.ou === 'route' ? r.p : 'impossible';
  const q = Math.min(plat.rations, RATIONS_MAX_REPAS, p.besoins.faim / FAIM_PAR_RATION);
  const reste = plat.rations - q;
  const c = m.sim.cuisine!;
  m.sim.cuisine = { ...c, plats: reste > 0.05 ? c.plats.map((x) => (x === plat ? { ...x, rations: reste } : x)) : c.plats.filter((x) => x !== plat) };
  const { gout } = PALIERS[recetteDe(plat.recette).palier];
  const verre = boire(m, r.p);
  const mangeur: Personne = { ...r.p, chemin: [], moral: borner(p.moral + (Math.min(1, gout * (1 + goutDeLaTable(m, r.p))) - p.moral) * MORAL.pas + verre), besoins: { ...p.besoins, faim: borner(p.besoins.faim - q * FAIM_PAR_RATION) }, activite: { ...p.activite, etape: 'faire', cuit: true, reste: REPAS_SERVI } };
  const servi = verre > 0 ? mangeur : vinATable(m, mangeur);
  return profiter(m, m.sim.soif ? boireATable(m, servi, verre > 0) : servi, plat.recette);
}
/** Rations déjà cuites : à compter avec les vivres. */
export const rationsPretes = (sim: { cuisine?: { plats: readonly Plat[] } } | undefined): number => sim?.cuisine?.plats.reduce((s, x) => s + x.rations, 0) ?? 0;

// ───────────── Ce qu'il faut pour un plat ─────────────

export const habileteCuisine = (m: Pick<Monde, 'sim'>, id: string): number | undefined => m.sim.cuisine?.cuisiniers[id] ?? (m.sim.cuisine && m.sim.metiersNouveaux ? m.sim.personnes.find((p) => p.id === id)?.metiers.cuisinier : undefined);
/** Jusqu'où il sait aller à ce feu. */
function palierMax(m: Monde, p: Personne): Palier {
  const h = habileteCuisine(m, p.id);
  return h === undefined ? 2 : h >= CUISINIER.palier5 ? 5 : h >= CUISINIER.palier4 ? 4 : 3;
}
/** Rations tirées d'une ration d'ingrédients. */
const rendement = (h: number | undefined): number => (h === undefined ? 1 : 1 + CUISINIER.epargne.base + CUISINIER.epargne.habilete * h);
const LEGUME: ReadonlySet<Ingredient> = new Set(['legume', 'raves', 'choux', 'pois', 'oignons', 'herbes']);
const GRAIN: ReadonlySet<Ingredient> = new Set(['grain', 'froment', 'seigle', 'orge', 'avoine']);
const ressourceDe = (i: Ingredient): IdRessource => (LEGUME.has(i) ? 'legumes' : GRAIN.has(i) ? 'ble' : (i as IdRessource));
const especeDe = (i: Ingredient): IdCulture | 'autre' | undefined => (i === 'froment' ? 'autre' : communeDe(i as IdCulture) ? (i as IdCulture) : undefined);

interface Prise { ingredient: Ingredient; quantite: number }
/** Les réserves où l'on puise depuis ce feu. */
const garnies = (m: Monde, feu: Vec): Stock[] => m.sim.stocks.filter((s) => s.genre !== 'foyer' && !estInaccessible(m, s.id) && Math.hypot(s.x - feu.x, s.y - feu.y) <= CUISINE.distance);
/** Où aller chercher du bois quand le feu n'en a plus : la réserve la plus proche qui en a, à portée. */
const boisPour = (m: Monde, feu: Stock, p?: Personne): Stock | undefined =>
  garnies(m, feu).filter((s) => quantite(s.contenu, 'bois') >= CUISINE.bois && prendAutour(m, p, s, 'bois', 'cuisiner')).sort((a, b) => Math.hypot(a.x - feu.x, a.y - feu.y) - Math.hypot(b.x - feu.x, b.y - feu.y))[0];
/** Ce qu'il faut prendre pour tant de rations ; ou les ingrédients qui manquent. */
function rassembler(m: Monde, feu: Vec, r: RecetteCuisine, rations: number, tire: number, aromates = 1, p?: Personne): { prises: Prise[] } | { manque: Ingredient[] } {
  const stocks = garnies(m, feu);
  const la = (x: IdRessource): number => stocks.reduce((s, y) => s + (prendAutour(m, p, y, x, 'cuisiner') ? quantite(y.contenu, x) : 0), 0);
  const garde = gardeDe(m);
  const pris = new Map<string, number>();
  const compte = (k: string): number => pris.get(k) ?? 0;
  const reste = (i: Ingredient): number => {
    const x = ressourceDe(i);
    const libre = la(x) - compte(x);
    const e = especeDe(i);
    return e ? Math.min(libre, (garde[e === 'autre' ? 'ble' : e] ?? 0) - compte(i)) : libre;
  };
  const prises: Prise[] = [];
  const manque: Ingredient[] = [];
  for (const l of r.ingredients) {
    const voulu = (i: Ingredient): number => {
      const u = rationsUnite(ressourceDe(i), true);
      return l.parRation ? l.parRation * rations * aromates : u > 0 ? ((l.part ?? 0) * rations) / tire / u : Infinity;
    };
    // Un légume de serre vaut un légume, et se gâte plus vite : il passe devant.
    const i = l.choix.flatMap((x): Ingredient[] => (x === 'legume' ? ['legumes_serre', x] : [x])).find((x) => reste(x) >= voulu(x) - 1e-9);
    if (!i) {
      manque.push(l.choix.at(-1)!);
      continue;
    }
    const q = voulu(i);
    prises.push({ ingredient: i, quantite: q });
    pris.set(i, compte(i) + q);
    const x = ressourceDe(i);
    if (x !== i) pris.set(x, compte(x) + q);
  }
  return manque.length ? { manque } : { prises };
}
const lister = (l: readonly string[]): string => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);

interface Possible { feu: Stock; prises: readonly Prise[]; heures: number }
/** Cette personne peut-elle faire ce plat, maintenant ? Sinon, la raison en une phrase. */
export function essayerRecette(m: Monde, p: Personne, id: IdRecette, rations: number): Possible | { raison: string } {
  const r = recetteDe(id);
  if (r.palier > palierMax(m, p)) {
    const h = habileteCuisine(m, p.id);
    // Un four permet à n'importe qui de faire du pain blanc.
    if (h !== undefined) return { raison: 'Ton cuisinier n’est pas encore assez habile pour ce plat : il apprend à chaque repas qu’il sert.' };
    if (r.palier > 3) return { raison: 'Ce plat demande un cuisinier : nomme l’un de tes gens, quand vous serez plusieurs.' };
    if (!feuxDe(m).some((s) => sortesDe(m, s).includes('four'))) return { raison: 'Sans cuisinier, ce plat demande un four à pain : une soupe se fait sur un simple foyer.' };
  }
  const feu = feuPourRecette(m, p, r.palier === 3 && habileteCuisine(m, p.id) === undefined && r.feu !== 'aucun' ? 'four' : r.feu);
  if (!feu) return { raison: `Il faut ${r.feu === 'aucun' ? 'un foyer' : NOMS_FEU[r.feu]} pour ce plat.` };
  if (r.feu !== 'aucun' && quantite(feu.contenu, 'bois') < CUISINE.bois && !boisPour(m, feu, p)) return { raison: 'Il n’y a plus de bois, ni au feu ni dans les réserves autour : ramasse des branches.' };
  const h = habileteCuisine(m, p.id);
  // Le chaudron rend mieux, le mortier épargne les herbes, l'évier et les couteaux font gagner du temps.
  const aide = (genre: GenreEffet): number => (r.feu === 'aucun' && genre !== 'temps_cuisine' ? 0 : effetIci(m.etat, genre, feu, logementDuFeu(m, feu)));
  const tire = rendement(h) * (1 + aide('rations'));
  const x = rassembler(m, feu, r, rations, tire, 1 - aide('aromates'), p);
  if ('manque' in x && m.sim.terres && p.statut !== 'joueur' && !('manque' in rassembler(m, feu, r, rations, tire, 1 - aide('aromates')))) return { raison: HORS_DU_COMMUN };
  if ('manque' in x) return { raison: `Il manque ${lister([...new Set(x.manque.map((i) => NOMS_INGREDIENTS[i] ?? 'un ingrédient'))])} près du feu, pour ${Math.ceil(rations)} ration${rations > 1 ? 's' : ''}.` };
  // Une grande marmite ne prend pas quatre fois plus de temps qu'une petite.
  return { feu, prises: x.prises, heures: r.heures * Math.sqrt(Math.max(0.5, rations / 4)) * (h === undefined ? CUISINIER.lenteur : 1 / Math.max(0.3, h)) * (1 - aide('temps_cuisine')) };
}
/** Le menu du jour. Seul, la soupe la plus simple ; à plusieurs, le meilleur que l'on sache faire, sans servir deux fois de suite le même plat si l'on peut. */
export function choisirMenu(m: Monde, p: Personne, rations: number): { recette: IdRecette; possible: Possible } | null {
  const seul = siens(m).length <= 1;
  const dernier = m.sim.cuisine?.repas[p.id]?.recette;
  const bons = IDS_RECETTES.flatMap((recette) => {
    const possible = essayerRecette(m, p, recette, rations);
    return 'raison' in possible ? [] : [{ recette, possible }];
  });
  const note = (r: IdRecette): number => (seul ? -recetteDe(r).palier : recetteDe(r).palier) - (r === dernier && !seul ? 0.5 : 0);
  return bons.sort((a, b) => note(b.recette) - note(a.recette))[0] ?? null;
}

const HORS_DU_COMMUN = 'Les vivres sont tout près du feu, mais pas dans une zone commune : tes employés n’y touchent pas.';
/** Il n'a rien à cuisiner parce que les vivres d'à côté ne sont pas à tous : la phrase qui le dit. */
export function vivresHorsDuCommun(m: Monde, p: Personne): string | null {
  if (!m.sim.terres || !m.sim.cuisine) return null;
  const n = siens(m).length;
  if (rationsPretes(m.sim) >= CUISINIER.recommence * n || choisirMenu(m, p, CUISINIER.parBouche * n)) return null;
  return IDS_RECETTES.some((r) => { const x = essayerRecette(m, p, r, CUISINIER.parBouche * n); return 'raison' in x && x.raison === HORS_DU_COMMUN; }) ? HORS_DU_COMMUN : null;
}

/** Ce que le cuisinier fera : le plat imposé si l'on a de quoi, sinon son choix. */
function menuDuChef(m: Monde, p: Personne, rations: number): { recette: IdRecette; possible: Possible } | null {
  const voulu = m.sim.cuisine?.impose;
  const x = voulu && essayerRecette(m, p, voulu, rations);
  return voulu && x && !('raison' in x) ? { recette: voulu, possible: x } : choisirMenu(m, p, rations);
}

// ───────────── Cuisiner ─────────────

const plans = memoire<readonly (Vec & { id: string; type: string; postes: number; logement: string | null })[]>();
/** Les places aux plans de travail à côté de ce feu, dans la même maison : autant de personnes de plus qui peuvent aider au plat. */
export function postesPres(m: Pick<Monde, 'etat'>, feu: Stock): number {
  const l = plans([m.etat.meubles, m.etat.simulation?.faits, m.etat.maisons], () => m.etat.meubles.flatMap((f) => { const postes = MEUBLES[f.type]?.usage?.postes; return postes && estFait(m.etat, f.id) ? [{ ...poseMonde(m.etat, f), id: f.id, type: f.type, postes, logement: logementDe(m.etat, f) }] : []; }));
  const chez = logementDuFeu(m, feu);
  return l.reduce((n, x) => n + (x.logement === chez && Math.hypot(x.x - feu.x, x.y - feu.y) <= CUISINIER.plan ? x.postes : 0), 0);
}
/** Quelqu'un cuisine, il reste une place à un plan de travail, et l'on n'a rien d'autre à faire : on l'aide. */
export function aiderEnCuisine(m: Monde, p: Personne): string | null {
  if (!m.sim.roles || !m.sim.cuisine?.commandes.length || p.statut === 'libre') return null;
  for (const c of m.sim.cuisine.commandes) {
    const t = c.pour === p.id ? null : travailCuisine(m, c.id);
    if (t?.genre !== 'cuisiner' || Math.hypot(t.x - p.x, t.y - p.y) > CUISINIER.aide) continue;
    const la = m.sim.personnes.filter((q) => q.id !== p.id && q.activite.cle === t.cle);
    if (la.some((q) => q.id === c.pour && q.activite.etape === 'faire') && la.length < t.ensemble) return t.cle;
  }
  return null;
}

const commandeDe = (m: Pick<Monde, 'sim'>, id: string): Commande | undefined => m.sim.cuisine?.commandes.find((c) => c.id === id);
/** Le travail d'une commande, dans la forme attendue par `travaux.ts`. */
export function travailCuisine(m: Monde, id: string) {
  const c = commandeDe(m, id);
  const feu = c && stockDe(m, c.feu);
  // Le feu est vide et il y a du bois à portée : il va d'abord en chercher.
  const de = c && feu && recetteDe(c.recette).feu !== 'aucun' && quantite(feu.contenu, 'bois') < CUISINE.bois ? boisPour(m, feu, m.sim.personnes.find((p) => p.id === c.pour)) : undefined;
  if (c && feu && de) return { cle: `u:${id}`, genre: 'garnir_feu' as const, priorite: 2 as const, x: feu.x, y: feu.y, portee: 1.25, heures: 0, fait: 0, ensemble: 1, pour: c.pour, ...(c.auto && { presse: true as const }), transport: { ressource: 'bois' as const, de: de.id, vers: feu.id } };
  return c && feu ? { cle: `u:${id}`, genre: 'cuisiner' as const, priorite: 2 as const, x: feu.x, y: feu.y, portee: 1.8, heures: c.heures, fait: c.fait, ensemble: 1 + (m.sim.roles ? postesPres(m, feu) : 0), pour: c.pour, ...(c.auto && { presse: true as const }) } : null;
}
export function raisonCuisine(m: Monde, id: string): string | null {
  const c = commandeDe(m, id);
  const p = c && m.sim.personnes.find((x) => x.id === c.pour);
  if (!c || !p) return 'Ce plat n’est plus demandé.';
  const r = essayerRecette(m, p, c.recette, c.rations);
  return 'raison' in r && !(c.menu && choisirMenu(m, p, c.rations)) ? r.raison : null;
}
/** Ce feu sert-il à cuisiner en ce moment ? */
export const feuDeCuisine = (m: Pick<Monde, 'sim'>, cle: string | undefined): string | undefined => (cle?.startsWith('u:') ? commandeDe(m, cle.slice(2))?.feu : undefined);

function ajouterCommande(m: Monde, p: Personne, recette: IdRecette, x: Possible, rations: number, plus: Pick<Commande, 'menu' | 'auto'>): string {
  const id = nouvelId(m, 'commande');
  const c = m.sim.cuisine!;
  // Un seul plat à la fois pour chacun.
  m.sim.cuisine = { ...c, commandes: [...c.commandes.filter((y) => y.pour !== p.id), { id, recette, rations, pour: p.id, feu: x.feu.id, heures: x.heures, fait: 0, ...plus }] };
  return id;
}
/** Traduit l'ordre « Cuisiner ceci » ou « Faire à manger pour tous » (`taches.ts`). */
export function commanderPlat(m: Monde, p: Personne, d: { recette?: IdRecette; tous?: boolean }): { cle: string } | { raison: string } {
  if (!m.sim.cuisine) return { raison: 'On ne cuisine pas encore de plats ici.' };
  if (d.recette !== undefined && !IDS_RECETTES.includes(d.recette)) return { raison: 'Cette recette n’existe pas.' };
  compterGarde(m);
  const rations = CUISINIER.parBouche * (d.tous ? Math.max(1, siens(m).length) : 1);
  if (d.recette) {
    const x = essayerRecette(m, p, d.recette, rations);
    return 'raison' in x ? x : { cle: `u:${ajouterCommande(m, p, d.recette, x, rations, {})}` };
  }
  const menu = choisirMenu(m, p, rations);
  if (menu) return { cle: `u:${ajouterCommande(m, p, menu.recette, menu.possible, rations, { menu: true })}` };
  const soupe = essayerRecette(m, p, 'soupe', rations);
  return { raison: 'raison' in soupe ? soupe.raison : 'Il n’y a rien à cuisiner pour le moment.' };
}
/** Des heures de cuisine de plus. Rend vrai quand le plat est servi, ou qu'il ne peut plus l'être. */
export function mijoter(m: Monde, id: string, heures: number): boolean {
  const c = commandeDe(m, id);
  const p = c && m.sim.personnes.find((x) => x.id === c.pour);
  if (!c || !p) return true;
  const k = m.sim.cuisine!;
  const autres = k.commandes.filter((x) => x.id !== id);
  if (c.fait + heures < c.heures) {
    m.sim.cuisine = { ...k, commandes: k.commandes.map((x) => (x.id === id ? { ...x, fait: x.fait + heures } : x)) };
    return false;
  }
  m.sim.cuisine = { ...k, commandes: autres };
  let recette = c.recette;
  let x = essayerRecette(m, p, recette, c.rations);
  // Le feu s'est éteint pendant qu'il cuisinait : une bûche, et il finit.
  if (!('raison' in x) && recetteDe(recette).feu !== 'aucun' && quantite(x.feu.contenu, 'bois') < CUISINE.bois) {
    m.sim.cuisine = { ...k, commandes: k.commandes.map((y) => (y.id === id ? { ...y, feu: (x as Possible).feu.id, fait: Math.max(0, y.heures - 0.05) } : y)) };
    return true;
  }
  if ('raison' in x) {
    const menu = c.menu && choisirMenu(m, p, c.rations);
    if (!menu) return true;
    [recette, x] = [menu.recette, menu.possible];
  }
  for (const { ingredient, quantite: q } of x.prises) puiser(m, x.feu, ingredient, q, p);
  if (recetteDe(recette).feu !== 'aucun') {
    const bois = CUISINE.bois * boisDuFeuIci(m, x.feu);
    prendre(m, stockDe(m, x.feu.id)!, 'bois', bois);
    noter(m, 'brule', 'bois', bois);
  }
  const ici = m.sim.cuisine;
  const h = ici.cuisiniers[p.id];
  m.sim.cuisine = {
    ...ici, plats: [...ici.plats, { id: nouvelId(m, 'plat'), recette, rations: c.rations, feu: x.feu.id, x: x.feu.x, y: x.feu.y, depuis: m.sim.pas }],
    ...(h !== undefined && { cuisiniers: { ...ici.cuisiniers, [p.id]: Math.min(CUISINIER.max, h + CUISINIER.gain) } }),
  };
  return true;
}
/** Prend un ingrédient dans les réserves autour du feu, la plus proche d'abord. */
function puiser(m: Monde, feu: Vec, i: Ingredient, voulu: number, p: Personne): void {
  const r = ressourceDe(i);
  let q = voulu;
  for (const s of garnies(m, feu).sort((a, b) => Math.hypot(a.x - feu.x, a.y - feu.y) - Math.hypot(b.x - feu.x, b.y - feu.y))) {
    const n = prendAutour(m, p, s, r, 'cuisiner') ? Math.min(q, quantite(s.contenu, r)) : 0;
    if (n <= RIEN) continue;
    prendre(m, s, r, n);
    noter(m, 'mange', r, n);
    q -= n;
  }
  sortir(m, r, voulu - q, especeDe(i));
}
/** « Cuisiner » est dans sa liste de travaux : il se met au fourneau comme si on l'avait nommé. */
const enEstCharge = (p: Personne): boolean => p.statut === 'solde' && p.consignes.some((c) => c.travaux.includes('cuisiner'));
/** Une fois par heure : les comptes du garde-manger, les plats qui tournent, et le cuisinier qui se met au fourneau. */
export function tenirCuisine(m: Monde): void {
  if (!m.sim.cuisine) return;
  compterGarde(m);
  const c = m.sim.cuisine;
  const gens = siens(m);
  const la = new Set(gens.map((p) => p.id));
  const plats = c.plats.filter((x) => m.sim.pas - x.depuis < heuresDuPlat(m, x) * 60 && stockDe(m, x.feu));
  // Un ordre annulé, quelqu'un parti : son plat n'est plus demandé.
  const commandes = c.commandes.filter((x) => la.has(x.pour) && stockDe(m, x.feu) && (x.auto ? c.cuisiniers[x.pour] !== undefined || gens.some((p) => p.id === x.pour && enEstCharge(p)) : m.sim.personnes.some((p) => p.ordres.some((o) => o.cle === `u:${x.id}`))));
  const cuisiniers = Object.fromEntries(Object.entries(c.cuisiniers).filter(([id]) => la.has(id)));
  const repas = Object.fromEntries(Object.entries(c.repas).filter(([id, r]) => la.has(id) && m.sim.pas - r.jusqua < 24 * 60));
  const parti = Object.keys(cuisiniers).length !== Object.keys(c.cuisiniers).length || Object.keys(repas).length !== Object.keys(c.repas).length;
  if (parti || plats.length !== c.plats.length || commandes.length !== c.commandes.length) m.sim.cuisine = { ...c, plats, commandes, cuisiniers, repas };
  if (m.heure < CUISINIER.heures[0] || m.heure >= CUISINIER.heures[1]) return;
  for (const p of gens) {
    if ((cuisiniers[p.id] === undefined && !enEstCharge(p)) || m.sim.cuisine.commandes.length || rationsPretes(m.sim) >= CUISINIER.recommence * gens.length) continue;
    const rations = CUISINIER.parBouche * gens.length;
    const menu = menuDuChef(m, p, rations);
    if (menu) ajouterCommande(m, p, menu.recette, menu.possible, rations, { menu: true, auto: true });
  }
}

/** Impose le plat du jour au cuisinier, jusqu'à nouvel ordre ; null : il choisit de nouveau. S'il manque un ingrédient, il fait autre chose en attendant. */
export const imposerPlat = (etat: EtatJeu, recette: IdRecette | null): ResultatTache =>
  commander(etat, (m) => {
    const c = m.sim.cuisine;
    if (!c) return { raison: 'On ne cuisine pas encore de plats ici.' };
    if (recette !== null && !IDS_RECETTES.includes(recette)) return { raison: 'Cette recette n’existe pas.' };
    const { impose: _avant, ...reste } = c;
    // Ce qu'il allait faire, sans y avoir touché, laisse la place.
    m.sim.cuisine = { ...reste, ...(recette && { impose: recette }), commandes: c.commandes.filter((x) => !x.auto || x.fait > 0) };
    return undefined;
  });
/** Nomme un cuisinier parmi ses gens, ou lui retire cette charge (`oui` : faux). Il garde ses autres habiletés. */
export const nommerCuisinier = (etat: EtatJeu, personneId: string, oui = true): ResultatTache =>
  commander(etat, (m) => {
    const c = m.sim.cuisine;
    const p = m.sim.personnes.find((x) => x.id === personneId);
    if (!c) return { raison: 'On ne cuisine pas encore de plats ici.' };
    if (!p || p.statut === 'libre') return { raison: 'Cette personne n’est pas à ton service.' };
    if (p.id === ID_JOUEUR && oui) return { raison: 'Tu peux cuisiner toi-même quand tu veux : nomme plutôt l’un de tes gens, il le fera chaque jour.' };
    const { [p.id]: avant, ...autres } = c.cuisiniers;
    if (oui && avant !== undefined) return undefined;
    m.sim.cuisine = { ...c, cuisiniers: oui ? { ...autres, [p.id]: CUISINIER.depart } : autres, commandes: c.commandes.filter((x) => oui || x.pour !== p.id) };
    return undefined;
  });

// ───────────── Pour l'écran ─────────────

const NOM_ATOUTS: readonly { cle: Exclude<keyof Atouts, 'heures' | 'rechauffe'>; dire: (v: number) => string }[] = [
  { cle: 'abrite', dire: (v) => `Froid −${Math.round(v * 100)} %` },
  { cle: 'ouvrage', dire: (v) => `Ouvrage +${Math.round(v * 100)} %` },
  { cle: 'endurance', dire: (v) => `Fatigue −${Math.round(v * 100)} %` },
  { cle: 'sante', dire: (v) => `Guérison +${Math.round(v * 100)} %` },
  { cle: 'bonheur', dire: (v) => `Entrain +${Math.round(v * 100)} %` },
];
export const direAtouts = (palier: Palier): string[] => NOM_ATOUTS.flatMap(({ cle, dire }) => (PALIERS[palier].atouts[cle] > 0 ? [dire(PALIERS[palier].atouts[cle])] : []));

export interface VueRepas {
  recette: IdRecette;
  nom: string;
  palier: Palier;
  nomPalier: string;
  /** « Il réchauffe pour quatre heures. » */
  phrase: string;
  /** Il fait encore effet : ce qu'il donne, et heures qui restent. Vide et 0 : c'est passé. */
  atouts: readonly string[];
  reste: number;
}
/** Le dernier repas de quelqu'un et ses atouts en cours ; null : il n'a pas mangé depuis longtemps, ou le réglage est éteint. */
export function repasDe(m: Monde, personneId: string): VueRepas | null {
  const r: RepasPris | undefined = m.sim.cuisine?.repas[personneId];
  if (!r) return null;
  const { nom, palier } = recetteDe(r.recette);
  const reste = Math.max(0, (r.jusqua - m.sim.pas) / 60);
  return { recette: r.recette, nom, palier, nomPalier: PALIERS[palier].nom, phrase: PALIERS[palier].phrase, atouts: reste > 0 ? direAtouts(palier) : [], reste };
}
export interface VueRecette {
  id: IdRecette;
  nom: string;
  palier: Palier;
  nomPalier: string;
  /** « des choux », « de la viande ou des pois »… */
  ingredients: readonly string[];
  /** « un four à pain » ; absent : aucun feu. */
  feu?: string;
  /** Heures que cela prendrait à cette personne, si c'est possible. */
  heures?: number;
  atouts: readonly string[];
  possible: boolean;
  raison?: string;
  /** Marquée « plus tard, à plusieurs ». */
  plusTard?: true;
}
const nomIngredient = (i: Ingredient): string => NOMS_INGREDIENTS[i] ?? i;
/** Les recettes, pour cette personne (le joueur par défaut), pour elle seule ou pour tous. */
export function listerRecettes(m: Monde, personneId: string = ID_JOUEUR, tous = false): VueRecette[] {
  const p = m.sim.personnes.find((x) => x.id === personneId);
  if (!m.sim.cuisine || !p) return [];
  const n = siens(m).length;
  return IDS_RECETTES.map((id): VueRecette => {
    const r = recetteDe(id);
    const x = essayerRecette(m, p, id, CUISINIER.parBouche * (tous ? Math.max(1, n) : 1));
    const ingredients = r.ingredients.map((l) => l.choix.map(nomIngredient).join(' ou '));
    return { id, nom: r.nom, palier: r.palier, nomPalier: PALIERS[r.palier].nom, ingredients, ...(r.feu !== 'aucun' && { feu: NOMS_FEU[r.feu] }), atouts: direAtouts(r.palier), ...('raison' in x ? { possible: false, raison: x.raison } : { possible: true, heures: x.heures }), ...(n <= 1 && r.palier > 3 && { plusTard: true as const }) };
  });
}
export interface VueCuisine {
  /** Le plat que ferait « Faire à manger pour tous » ; absent : rien de possible, et pourquoi. */
  menu?: { recette: IdRecette; nom: string; palier: Palier };
  raison?: string;
  /** Le plat imposé au cuisinier, et pourquoi il ne peut pas le faire en ce moment. */
  impose?: { recette: IdRecette; nom: string; raison?: string };
  /** Ce qui attend près du feu, et ce qui mijote (0..1). */
  plats: readonly { recette: IdRecette; nom: string; palier: Palier; rations: number; feu: string; objetId?: string; x: number; y: number }[];
  enCours: readonly { recette: IdRecette; nom: string; avancement: number; personneId: string; objetId?: string }[];
  cuisiniers: readonly { personneId: string; nom: string; habilete: number; palierMax: Palier }[];
  /** De quoi sont faites les réserves de légumes et de grain, par culture. */
  gardeManger: Partial<Record<IdCulture, number>>;
  /** 0..1 : part des gens sous l'effet d'une table riche, plus ce qu'y ajoutent la nef de table et la cheminée sculptée. */
  prestige: number;
}
export function vueCuisine(m: Monde): VueCuisine | null {
  const c = m.sim.cuisine;
  const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
  if (!c || !joueur) return null;
  const gens = siens(m);
  const chef = gens.find((p) => c.cuisiniers[p.id] !== undefined) ?? joueur;
  const rations = CUISINIER.parBouche * gens.length;
  const menu = chef === joueur ? choisirMenu(m, chef, rations) : menuDuChef(m, chef, rations);
  const essai = c.impose && essayerRecette(m, chef, c.impose, rations);
  const refus = menu ? null : essayerRecette(m, chef, 'soupe', rations);
  const objet = (feu: string): { objetId?: string } => { const o = stockDe(m, feu)?.objetId; return o === undefined ? {} : { objetId: o }; };
  return {
    ...(menu && { menu: { recette: menu.recette, nom: recetteDe(menu.recette).nom, palier: recetteDe(menu.recette).palier } }), ...(refus && 'raison' in refus && { raison: refus.raison }),
    ...(c.impose && { impose: { recette: c.impose, nom: recetteDe(c.impose).nom, ...(essai && 'raison' in essai && { raison: essai.raison }) } }),
    plats: c.plats.map((x) => ({ recette: x.recette, nom: recetteDe(x.recette).nom, palier: recetteDe(x.recette).palier, rations: x.rations, feu: x.feu, ...objet(x.feu), x: x.x, y: x.y })),
    enCours: c.commandes.map((x) => ({ recette: x.recette, nom: recetteDe(x.recette).nom, avancement: Math.min(1, x.fait / x.heures), personneId: x.pour, ...objet(x.feu) })),
    cuisiniers: gens.flatMap((p) => (c.cuisiniers[p.id] === undefined ? [] : [{ personneId: p.id, nom: p.nom, habilete: c.cuisiniers[p.id]!, palierMax: palierMax(m, p) }])),
    gardeManger: gardeDe(m), prestige: Math.min(1, (gens.length ? gens.filter((p) => atoutsDe(m.sim, p.id).bonheur > 0).length / gens.length : 0) + prestigeDesMeubles(m.etat)),
  };
}
