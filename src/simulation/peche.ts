import { METEO } from './donnees/meteo';
import { effetsDuTemps } from './meteo';
import { EAUX, type Eau } from '../carte/contrat';
import { SOL_EAU, indiceSol } from '../carte/lecture';
import type { EtatJeu } from '../jeu/contrat';
import { carteDe, climatDe, estDecouvert } from '../modele';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { CoinPris, Contenu, EtatPeche, Fonds, Tache } from './contrat';
import type { Designation, Neuve } from './designation';
import { COLLETS, CONSEIL_PECHE, FRAIS, PECHE } from './donnees/peche';
import { coutCase, grilleDe, pointCase } from './grille';
import { MINUTES_JOUR, type Monde, changer, coucher, entrees, estVide, lever, noter, nouvelId, quantite, remplacer, retirer } from './monde';
import { abordStock, poserASol, prendre, horsDesFeux } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type Lieu, sourceDe } from './travaux';
import { estEau, peuplement, relieAuPays, terreEn } from './terre';

/**
 * Pêcher à la ligne. Rien ne tourne tant que `simulation.peche` est absent (`activerPeche`). Aucun hasard caché : chaque lancer se tire
 * de la graine du pays et du nombre de lancers déjà faits.
 */

export const PAS_DE_PECHE = 'On ne pêche pas encore ici.';
/** RÉGLAGE. Pêche à la ligne et collets. L'état lui-même si c'est déjà fait. À appeler une fois, après `commencer`. */
export const activerPeche = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.peche ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: 'Ce n’est pas encore utile : pour le moment, personne n’a faim.' };
    m.sim.peche = { facon: { ligne: 0, collet: 0 }, prets: 0, collets: [], eaux: { reste: PECHE.fonds.plein, pas: m.sim.pas }, gibier: { reste: COLLETS.fonds.plein, pas: m.sim.pas }, coins: [], lancers: 0 };
    return undefined;
  });

// ───────────── Ce que la nature refait, et ce qu'on prend dans ses réserves ─────────────

type Reglage = { plein: number; parJour: number };
export const resteDuFonds = (f: Fonds, pas: number, r: Reglage): number => Math.min(r.plein, f.reste + ((pas - f.pas) / MINUTES_JOUR) * r.parJour);
/** Jours avant qu'il y ait de nouveau quelque chose à prendre ; 0 : tout de suite. */
export const attenteDuFonds = (f: Fonds, pas: number, r: Reglage): number => Math.max(0, Math.ceil((1 - resteDuFonds(f, pas, r)) / r.parJour - 1e-6));
/** Prises récentes à cet endroit. */
export const prisesPres = (coins: readonly CoinPris[], genre: CoinPris['genre'], p: Vec, pas: number, c: { rayon: number; jours: number }): number =>
  coins.filter((x) => x.genre === genre && pas - x.pas < c.jours * MINUTES_JOUR && Math.hypot(x.x - p.x, x.y - p.y) < c.rayon).length;

const disponible = (m: Pick<Monde, 'sim'>, r: Parameters<typeof quantite>[1]): number => horsDesFeux(m, r);
/** La première recette dont on a tout, dans l'ensemble des réserves et des tas. */
export const recetteTenue = (m: Pick<Monde, 'sim'>, recettes: readonly Contenu[]): Contenu | undefined => recettes.find((c) => entrees(c).every(([r, q]) => disponible(m, r) >= q - 1e-6));
/**
 * Le tas ou la réserve où se tenir pour s'y mettre : le plus proche qui a la matière la plus rare, et à quelle distance on y prend (`abordStock` :
 * on se tient au bord d'une meule, pas en son centre). On préfère ce qu'on peut atteindre ; `source` : le stock, pour en changer s'il est hors d'atteinte.
 */
export function ouPrendre(m: Monde, c: Contenu, p: Vec): { x: number; y: number; portee: number; source: string } | null {
  const r = entrees(c).at(-1)![0];
  const s = sourceDe(m, r, p) ?? m.sim.stocks.filter((x) => x.genre !== 'foyer' && quantite(x.contenu, r) > 0.01).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  return s ? { ...abordStock(m.etat, s), source: s.id } : null;
}
/** Prend tout cela dans les réserves et les tas, pour s'en servir. Faux, et rien n'est pris, s'il en manque. */
export function prelever(m: Monde, c: Contenu): boolean {
  if (!recetteTenue(m, [c])) return false;
  for (const [r, voulu] of entrees(c)) {
    let q = voulu;
    for (const s of [...m.sim.stocks]) {
      const n = s.genre === 'foyer' ? 0 : Math.min(q, quantite(s.contenu, r));
      if (n <= 0) continue;
      prendre(m, s, r, n);
      noter(m, 'utilise', r, n);
      q -= n;
    }
  }
  return true;
}
export const recolter = (m: Monde, c: Contenu, x: number, y: number): void => {
  for (const [r, q] of entrees(c)) {
    noter(m, 'recolte', r, q);
    poserASol(m, r, q, x, y);
  }
};

// ───────────── La berge ─────────────

export interface Berge {
  /** Où se tenir, au sec. */
  pied: Vec;
  /** Où tombe la ligne. */
  eau: Vec;
  sorte: Exclude<Eau, 'aucune'>;
  /** De l'eau creusée : la case, et ce qu'il y a de poisson (0..1). Absent : l'eau de la carte, toujours peuplée. */
  creusee?: { case: Vec; poisson: number };
}
/**
 * La berge sous le doigt : une case de terre où l'on peut se tenir, contre une case d'eau (de la carte, ou d'un canal creusé), à `PECHE.berge` mètres au plus du
 * point touché (sur la terre comme sur l'eau). Null : il n'y en a pas.
 */
export function bergeSous(etat: EtatJeu, point: Vec, rayon = PECHE.berge): Berge | null {
  const carte = carteDe(etat);
  if (!carte || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const g = grilleDe(etat);
  let mieux: Berge | null = null;
  let d = rayon + 1e-6;
  for (let y = Math.floor(point.y - rayon); y <= point.y + rayon; y++) for (let x = Math.floor(point.x - rayon); x <= point.x + rayon; x++) {
    const e = Math.hypot(x + 0.5 - point.x, y + 0.5 - point.y);
    if (e >= d || indiceSol(carte, x, y) < 0 || estEau(etat, { x, y }) || !coutCase(g, x, y)) continue;
    const voisine = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: x + dx!, y: y + dy! })).filter((c) => estEau(etat, c)).sort((a, b) => Math.hypot(a.x + 0.5 - point.x, a.y + 0.5 - point.y) - Math.hypot(b.x + 0.5 - point.x, b.y + 0.5 - point.y))[0];
    if (!voisine) continue;
    const sorte = EAUX[carte.eaux[voisine.y * carte.cote + voisine.x]!]!;
    const pied = pointCase(g, x, y);
    // La ligne tombe un peu plus loin que le bord.
    const creusee = terreEn(etat, voisine) === 'canal';
    const loin = creusee ? 1 : 1.6;
    [mieux, d] = [{ pied, eau: { x: x + 0.5 + (voisine.x - x) * loin, y: y + 0.5 + (voisine.y - y) * loin }, sorte: sorte === 'aucune' ? 'riviere' : sorte, ...(creusee && { creusee: { case: voisine, poisson: peuplement(etat, voisine) } }) }, e];
  }
  return mieux && estDecouvert(etat, mieux.pied.x, mieux.pied.y) ? mieux : null;
}
let vue: { carte: unknown; decouvert: unknown; berge: Berge | null } | null = null;
/** La berge découverte la plus proche de chez soi ; null s'il n'y en a pas à `CONSEIL_PECHE.rayon` mètres. */
export function trouverBerge(etat: EtatJeu): Berge | null {
  const carte = carteDe(etat);
  if (!carte) return null;
  const { decouvert } = etat.carte!;
  // Découverte, elle le reste.
  if (vue?.carte === carte && (vue.berge || vue.decouvert === decouvert)) return vue.berge;
  const o = { x: carte.depart.x + 20, y: carte.depart.y + 20 };
  const { rayon, pas } = CONSEIL_PECHE;
  const eaux: { p: Vec; d: number }[] = [];
  for (let y = Math.max(0, Math.floor(o.y - rayon)); y < Math.min(carte.cote, o.y + rayon); y += pas) for (let x = Math.max(0, Math.floor(o.x - rayon)); x < Math.min(carte.cote, o.x + rayon); x += pas) {
    if (indiceSol(carte, x, y) === SOL_EAU && Math.hypot(x - o.x, y - o.y) < rayon) eaux.push({ p: { x: x + 0.5, y: y + 0.5 }, d: Math.hypot(x - o.x, y - o.y) });
  }
  let berge: Berge | null = null;
  for (const { p } of eaux.sort((a, b) => a.d - b.d).slice(0, 200)) if ((berge = bergeSous(etat, p)) && !berge.creusee) break;
  // On conseille l'eau du pays, jamais un bassin.
  if (berge?.creusee) berge = null;
  vue = { carte, decouvert, berge };
  return berge;
}

// ───────────── La partie de pêche ─────────────

const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
/** Pourquoi rien ne mordrait en ce moment, où que ce soit ; null : cela mord. */
export function refusDePecher(m: Pick<Monde, 'sim' | 'climat'>): string | null {
  const s = m.sim.peche;
  if (!s) return PAS_DE_PECHE;
  if (m.climat.gel > PECHE.gel) return 'L’eau est prise par la glace : on pêchera au dégel.';
  const n = attenteDuFonds(s.eaux, m.sim.pas, PECHE.fonds);
  return n ? `Le poisson est devenu méfiant : laisse-le tranquille ${jours(n)}.` : null;
}
const cleDuCoin = (p: Vec): string => `eau:${Math.floor(p.x / 4)},${Math.floor(p.y / 4)}`;
export function preparerPeche(etat: EtatJeu, d: Extract<Designation, { genre: 'pecher' }>): Neuve | { raison: string; zone?: Vec[] } {
  if (!etat.simulation?.peche) return { raison: PAS_DE_PECHE };
  const b = bergeSous(etat, d.point);
  if (!b) return { raison: 'Pour pêcher, touche le bord d’une rivière, d’un lac ou de la mer.' };
  if (b.creusee && !b.creusee.poisson) return { raison: relieAuPays(etat, b.creusee.case) ? 'L’eau vient d’arriver ici : le poisson la suivra dans quelques jours.' : 'Il n’y a pas de poisson dans ce bassin : il n’est relié à aucune rivière ni à aucun lac.', zone: [b.pied] };
  const refus = refusDePecher({ sim: etat.simulation as unknown as Monde['sim'], climat: climatDe(etat) });
  if (refus) return { raison: refus, zone: [b.pied] };
  return { genre: 'pecher', objetId: cleDuCoin(b.pied), x: b.pied.x, y: b.pied.y, vers: b.eau, rayon: 0.3, heures: PECHE.heures, produit: {} };
}
/** Le travail du moment : d'abord faire sa ligne, près de l'osier ; puis pêcher. */
export function travailDePeche(m: Monde, t: Tache): Lieu {
  const s = m.sim.peche;
  const ou = s && !s.ligne ? ouPrendre(m, recetteTenue(m, PECHE.recettes) ?? PECHE.recettes[0]!, t) : null;
  return ou ? { ...ou, heures: PECHE.facon, fait: s!.facon.ligne } : { x: t.x, y: t.y, heures: t.heures, fait: t.fait, ...(t.vers && { regard: t.vers }) };
}
export function blocageDePeche(m: Monde): string | null {
  const s = m.sim.peche;
  return refusDePecher(m) ?? (!s!.ligne && !recetteTenue(m, PECHE.recettes) ? 'Il te faut une ligne : une branche et un brin d’osier. Coupe de l’osier au bord de l’eau, il la fera lui-même.' : null);
}
/** Le poisson mord surtout à l'aube et au crépuscule. */
export function partDuMoment(m: Monde): number {
  const pres = (h: number): boolean => Math.abs(m.heure - h) <= PECHE.autour;
  const { aube, midi, nuit, autre } = PECHE.moment;
  if (pres(lever(m)) || pres(coucher(m))) return aube;
  return m.heure < lever(m) || m.heure > coucher(m) ? nuit : m.heure >= 11 && m.heure < 16 ? midi : autre;
}
/** Un canal tout neuf se peuple peu à peu. */
const peuple = (m: Monde, eau: Vec | undefined): number => (eau && terreEn(m.etat, { x: Math.floor(eau.x), y: Math.floor(eau.y) }) === 'canal' ? peuplement(m.etat, { x: Math.floor(eau.x), y: Math.floor(eau.y) }) : 1);
export const chanceDePrise = (m: Monde, p: Vec & { vers?: Vec }): number => PECHE.chance * (effetsDuTemps(m).pluie ? METEO.peche : 1) * peuple(m, p.vers) * partDuMoment(m) * PECHE.coin.part ** prisesPres(m.sim.peche!.coins, 'eau', p, m.sim.pas, PECHE.coin);
/** Un lancer : ça mord, ou non. */
function lancer(m: Monde, t: Tache): void {
  const s = m.sim.peche!;
  const graine = m.etat.carte!.graine;
  m.sim.peche = { ...s, lancers: s.lancers + 1 };
  if (refusDePecher(m) || hacher(graine, s.lancers, 7, 311) >= chanceDePrise(m, t)) return;
  const [petit, gros] = PECHE.prise;
  const poisson = Math.round((petit + (gros - petit) * hacher(graine, s.lancers, 8, 311)) * 100) / 100;
  m.sim.peche = { ...m.sim.peche, eaux: { reste: resteDuFonds(s.eaux, m.sim.pas, PECHE.fonds) - 1, pas: m.sim.pas }, coins: [...s.coins, { id: nouvelId(m, 'coin'), genre: 'eau', x: t.x, y: t.y, pas: m.sim.pas }] };
  recolter(m, { poisson }, t.x, t.y);
}
/** Des heures d'ouvrage. Vrai : la partie est finie, ou plus rien ne mord. */
export function pecher(m: Monde, t: Tache, heures: number): boolean {
  const s = m.sim.peche;
  if (!s) return retirer(m.sim.taches, t.id), true;
  if (!s.ligne) {
    const ligne = s.facon.ligne + heures;
    const fini = ligne >= PECHE.facon;
    if (fini && !prelever(m, recetteTenue(m, PECHE.recettes) ?? PECHE.recettes[0]!)) return true;
    m.sim.peche = { ...m.sim.peche!, facon: { ...s.facon, ligne: fini ? 0 : ligne }, ...(fini && { ligne: { usure: 0 } }) };
    return false;
  }
  const fait = Math.min(t.heures, t.fait + heures);
  const usure = s.ligne.usure + heures;
  const { ligne: _ligne, ...sans } = s;
  m.sim.peche = usure < PECHE.duree ? { ...s, ligne: { usure } } : sans;
  remplacer(m.sim.taches, { ...t, fait });
  if (Math.floor(fait + 1e-9) > Math.floor(t.fait + 1e-9)) lancer(m, t);
  if (fait < t.heures - 1e-9 && !refusDePecher(m)) return false;
  retirer(m.sim.taches, t.id);
  return true;
}

// ───────────── Le temps ─────────────

/** Le poisson et la viande frais se gâtent vite, même rangés ; le froid les garde. Une fois par jour. */
export function gaterLeFrais(m: Monde): void {
  // Cultures allumées : `rangement.ts` s'en charge, selon l'endroit.
  if (m.sim.cuisine) return;
  const force = m.climat.gel > PECHE.gel ? FRAIS.gel : 1;
  for (const s0 of [...m.sim.stocks]) for (const r of ['poisson', 'viande'] as const) {
    const s = m.sim.stocks.find((x) => x.id === s0.id);
    const q = s ? quantite(s.contenu, r) : 0;
    if (!s || q <= 0) continue;
    const perte = q < FRAIS.miettes ? q : q * FRAIS.perte[r] * force;
    const contenu = changer(s.contenu, r, -perte);
    noter(m, 'perdu', r, perte);
    if (s.genre === 'sol' && !s.baluchon && estVide(contenu)) retirer(m.sim.stocks, s.id);
    else remplacer(m.sim.stocks, { ...s, contenu });
  }
}
/** Chaque heure : les vieux coins s'oublient, et l'on range sa ligne quand rien ne mord plus. */
export function passerPeche(m: Monde): void {
  const s: EtatPeche = m.sim.peche!;
  const garde = { eau: PECHE.coin.jours, gibier: Math.max(COLLETS.coin.jours, COLLETS.decor) };
  const coins = s.coins.filter((c) => m.sim.pas - c.pas < garde[c.genre] * MINUTES_JOUR);
  if (coins.length !== s.coins.length) m.sim.peche = { ...s, coins };
  if (refusDePecher(m) && m.sim.taches.some((t) => t.genre === 'pecher')) m.sim.taches = m.sim.taches.filter((t) => t.genre !== 'pecher');
  if (Math.floor(m.heure) === 0) gaterLeFrais(m);
}
