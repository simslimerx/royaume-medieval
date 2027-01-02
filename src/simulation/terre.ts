import { EAUX, type Carte, type Eau } from '../carte/contrat';
import { SOL_EAU, champDistanceEau, distanceEau } from '../carte/lecture';
import type { EtatJeu } from '../jeu/contrat';
import { carteDe } from '../modele';
import type { Vec } from '../rendu/contrat';
import { COMBLER, MARCHE_TERRE, PEUPLER } from './donnees/terrassement';
import { type CaseCanal, type CaseTerre, type GenreTerre, TERRE_VIERGE, type Terrassement } from './terrassement-etat';

/**
 * Où est l'eau, et où l'on a creusé : la carte générée, qui ne change jamais, plus ce que les gens y ont fait. Lecture seule ; ce qui change
 * l'état est dans `terrassement.ts`.
 */

type CoutCase = { x: number; y: number; cout: number; gelee?: true };
export interface IndexTerre {
  cote: number;
  canaux: ReadonlySet<number>;
  /** Avec leur rang : l'ordre où on les a creusées. */
  fosses: ReadonlyMap<number, { c: CaseTerre; rang: number }>;
  remblais: ReadonlySet<number>;
  /** Cases creusées et sèches que l'eau touche par un côté, dans l'ordre où elle les prendra. */
  front: readonly CaseTerre[];
}
export const terreDe = (etat: EtatJeu): Terrassement => etat.simulation?.terrassement ?? TERRE_VIERGE;
/** Rien de creusé ni de comblé n'a changé entre ces deux états. */
export function memeTerre(a: EtatJeu, b: EtatJeu): boolean {
  const [s, t] = [terreDe(a), terreDe(b)];
  return s === t || (s.canaux === t.canaux && s.fosses === t.fosses && s.remblais === t.remblais);
}
const COTES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** Les quatre voisines d'une case, sur la carte. */
export function cotesDe(cote: number, k: number): number[] {
  const x = k % cote;
  const res: number[] = [];
  if (x < cote - 1) res.push(k + 1);
  if (x > 0) res.push(k - 1);
  if (k + cote < cote * cote) res.push(k + cote);
  if (k >= cote) res.push(k - cote);
  return res;
}
/** L'index que l'on tient à jour : reconstruit s'il le faut, retouché quand l'eau avance ou qu'une case s'achève. */
interface Vivant extends IndexTerre {
  canaux: Set<number>;
  fosses: Map<number, { c: CaseTerre; rang: number }>;
  remblais: Set<number>;
  /** Fossés que l'eau touche, et par combien de côtés. */
  bord: Map<number, number>;
  /** Coûts de marche changés, par carré de 32 m (`cleCarre`) puis par case ; et le texte de chaque carré, une fois demandé. */
  tuiles: Map<number, Map<number, CoutCase>>;
  textes: Map<number, string>;
  rang: number;
}
let dernier: { carte: Carte; t: Terrassement; index: Vivant } | null = null;
/** L'index d'un état. À lire tout de suite, jamais à garder : il suit la partie. */
export function indexTerre(etat: EtatJeu, carte: Carte): IndexTerre {
  return vivant(terreDe(etat), carte);
}
const memesListes = (a: Terrassement, b: Terrassement): boolean => a.canaux === b.canaux && a.fosses === b.fosses && a.remblais === b.remblais;
function vivant(t: Terrassement, carte: Carte): Vivant {
  if (dernier && dernier.carte === carte && memesListes(dernier.t, t)) return dernier.index;
  const { cote } = carte;
  const dedans = (c: CaseTerre): boolean => c.x < cote && c.y < cote;
  const cles = (l: readonly CaseTerre[]): number[] => l.filter(dedans).map((c) => c.y * cote + c.x);
  const i: Vivant = {
    cote, canaux: new Set(cles(t.canaux)), fosses: new Map(t.fosses.filter(dedans).map((c, rang) => [c.y * cote + c.x, { c, rang }])), remblais: new Set(cles(t.remblais)),
    front: [], bord: new Map(), tuiles: new Map(), textes: new Map(), rang: t.fosses.length,
  };
  for (const k of [...i.canaux, ...i.fosses.keys(), ...i.remblais]) couter(i, carte, k);
  for (const k of i.fosses.keys()) border(i, carte, k);
  i.front = ranger(i);
  dernier = { carte, t, index: i };
  return i;
}
/** Un pays de 2000 m a plus de 32 carrés de large : deux carrés ne doivent pas partager leur clé. */
const cleCarre = (tx: number, ty: number): number => ty * 4096 + tx;
/** Le coût de cette case, remis à jour. */
function couter(i: Vivant, carte: Carte, k: number): void {
  const [x, y] = [k % i.cote, Math.floor(k / i.cote)];
  const cle = cleCarre(x >> 5, y >> 5);
  const canal = i.canaux.has(k);
  const cout = i.fosses.has(k) ? MARCHE_TERRE.fosse : i.remblais.has(k) ? MARCHE_TERRE.remblai : !canal ? null : etroit(i.cote, (q) => eauIci(i, carte, q), { x, y }) ? MARCHE_TERRE.enjambe : 0;
  let l = i.tuiles.get(cle);
  const avant = l?.get(k);
  if (cout === null ? !avant : avant && avant.cout === cout && !!avant.gelee === canal) return;
  if (!l) i.tuiles.set(cle, (l = new Map()));
  if (cout === null) l.delete(k);
  else l.set(k, { x, y, cout, ...(canal && { gelee: true as const }) });
  i.textes.delete(cle);
}
function border(i: Vivant, carte: Carte, k: number): void {
  const n = i.fosses.has(k) ? cotesDe(i.cote, k).filter((v) => eauIci(i, carte, v)).length : 0;
  if (n) i.bord.set(k, n);
  else i.bord.delete(k);
}
const ranger = (i: Vivant): CaseTerre[] => [...i.bord].map(([k, n]) => ({ n, ...i.fosses.get(k)! })).sort((a, b) => b.n - a.n || a.rang - b.rang).map((x) => x.c);
/** Quelques cases ont changé entre deux états : l'index les suit, sans tout refaire. `en` : ce qu'est devenue la case ; un fossé s'ajoute en fin de liste. */
export function suivreTerre(avant: Terrassement, apres: Terrassement, carte: Carte, cases: readonly { c: CaseTerre; en: 'canal' | 'fosse' | 'remblai' | null }[]): void {
  if (!dernier || dernier.carte !== carte || !memesListes(dernier.t, avant)) return;
  const i = dernier.index;
  for (const { c, en } of cases) {
    const k = c.y * i.cote + c.x;
    for (const l of [i.canaux, i.fosses, i.remblais]) l.delete(k);
    if (en === 'canal') i.canaux.add(k);
    else if (en === 'fosse') i.fosses.set(k, { c, rang: i.rang++ });
    else if (en === 'remblai') i.remblais.add(k);
  }
  for (const { c } of cases) for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
    const [x, y] = [c.x + u, c.y + v];
    if (x < 0 || y < 0 || x >= i.cote || y >= i.cote) continue;
    couter(i, carte, y * i.cote + x);
    border(i, carte, y * i.cote + x);
  }
  i.front = ranger(i);
  dernier = { carte, t: apres, index: i };
}
/** L'eau d'un fossé d'un mètre : aucun carré de deux mètres n'est tout en eau autour de cette case. */
function etroit(cote: number, mouille: (k: number) => boolean, { x, y }: CaseTerre): boolean {
  const en = (u: number, v: number): boolean => u >= 0 && v >= 0 && u < cote && v < cote && mouille(v * cote + u);
  return ![[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([u, v]) => en(x + u!, y) && en(x, y + v!) && en(x + u!, y + v!));
}
/** Y a-t-il de l'eau sur cette case, creusée ou de la carte ? */
export const eauIci = (i: Pick<IndexTerre, 'canaux' | 'remblais'>, carte: Carte, k: number): boolean => i.canaux.has(k) || (carte.sols[k] === SOL_EAU && !i.remblais.has(k));

/** Coûts changés d'un carré de 32 m de la grille de marche. */
export function coutsTerre(etat: EtatJeu, carte: Carte, tx: number, ty: number): Iterable<CoutCase> {
  return etat.simulation?.terrassement ? (vivant(terreDe(etat), carte).tuiles.get(cleCarre(tx, ty))?.values() ?? []) : [];
}
/** Un texte qui change avec eux, et avec rien d'autre ; vide s'il n'y en a pas. */
export function texteTerre(etat: EtatJeu, carte: Carte, tx: number, ty: number): string {
  if (!etat.simulation?.terrassement) return '';
  const i = vivant(terreDe(etat), carte);
  const cle = cleCarre(tx, ty);
  const l = i.tuiles.get(cle);
  if (!l?.size) return '';
  let t = i.textes.get(cle);
  if (t === undefined) i.textes.set(cle, (t = [...l].sort((a, b) => a[0] - b[0]).map(([k, c]) => `${k}:${c.cout}${c.gelee ? 'g' : ''}`).join()));
  return t;
}

const cleDe = (carte: Carte, p: Vec): number => {
  const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
  return x >= 0 && y >= 0 && x < carte.cote && y < carte.cote ? y * carte.cote + x : -1;
};
/** Y a-t-il de l'eau là ? Rivière, lac, mer ou canal, moins ce qu'on a comblé. Répond aussi quand le réglage est éteint. */
export function estEau(etat: EtatJeu, c: Vec): boolean {
  const carte = carteDe(etat);
  const k = carte ? cleDe(carte, c) : -1;
  return k >= 0 && eauIci(indexTerre(etat, carte!), carte!, k);
}
/** Ce que les gens ont fait de cette case ; null : rien. */
export function terreEn(etat: EtatJeu, c: Vec): 'canal' | 'fosse' | 'remblai' | null {
  const carte = etat.simulation?.terrassement ? carteDe(etat) : null;
  const k = carte ? cleDe(carte, c) : -1;
  if (k < 0) return null;
  const i = indexTerre(etat, carte!);
  return i.canaux.has(k) ? 'canal' : i.fosses.has(k) ? 'fosse' : i.remblais.has(k) ? 'remblai' : null;
}
/** Creusée, sèche ou en eau : rien ne pousse ni ne se bâtit là. */
export const estCreusee = (etat: EtatJeu, c: Vec): boolean => { const t = terreEn(etat, c); return t === 'canal' || t === 'fosse'; };
/** Une charrette passe-t-elle ? Un fossé, même sec, l'arrête ; pas les gens. */
export const roulable = (etat: EtatJeu, c: Vec): boolean => !estCreusee(etat, c) && !estEau(etat, c);

export interface EauProche extends Vec {
  /** Du point au milieu de cette case d'eau (`x`, `y`), en mètres. */
  distance: number;
  genre: Exclude<Eau, 'aucune'> | 'canal';
}
let proches: { carte: Carte; t: Terrassement; par: Map<string, EauProche | null> } | null = null;
/** L'eau la plus proche d'un point, creusée ou non, à `rayon` mètres au plus ; null s'il n'y en a pas. */
export function eauLaPlusProche(etat: EtatJeu, point: Vec, rayon = 80): EauProche | null {
  const carte = carteDe(etat);
  if (!carte || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const t = terreDe(etat);
  if (!proches || proches.carte !== carte || proches.t.canaux !== t.canaux || proches.t.remblais !== t.remblais || proches.par.size > 5000) proches = { carte, t, par: new Map() };
  const cle = `${point.x},${point.y},${rayon}`;
  const connue = proches.par.get(cle);
  if (connue !== undefined) return connue;
  const i = indexTerre(etat, carte);
  let mieux: EauProche | null = null;
  let d = rayon + 1e-9;
  const voir = (x: number, y: number, genre: EauProche['genre']): void => {
    const e = Math.hypot(x + 0.5 - point.x, y + 0.5 - point.y);
    if (e < d) [mieux, d] = [{ x: x + 0.5, y: y + 0.5, distance: e, genre }, e];
  };
  for (const c of t.canaux) voir(c.x, c.y, 'canal');
  const chercher = (r: number): void => {
    const borne = (v: number): number => Math.max(0, Math.min(carte.cote - 1, Math.floor(v)));
    const champ = champDistanceEau(carte);
    if (!champ) return;
    const [x0, x1] = [borne(point.x - r), borne(point.x + r)];
    for (let y = borne(point.y - r); y <= borne(point.y + r); y++) {
      if (Math.abs(y + 0.5 - point.y) >= d) continue;
      // D'une case à sa voisine, la distance à l'eau ne baisse que d'un mètre au plus : on saute donc autant de cases qu'elle en compte.
      for (let x = x0; x <= x1; ) {
        const k = y * carte.cote + x;
        if (champ[k]!) { x += champ[k]!; continue; }
        if (!i.remblais.has(k)) voir(x, y, (EAUX[carte.eaux[k]!] ?? 'riviere') as Exclude<Eau, 'aucune'>);
        x++;
      }
    }
  };
  // La carte sait déjà à quelle distance est la sienne : on ne regarde que jusque-là, sauf si on a justement comblé cette rive.
  const loin = distanceEau(carte, point.x, point.y);
  if (loin - 2 <= d) {
    chercher(Math.min(rayon, loin + 3));
    if (i.remblais.size && loin + 3 < rayon) chercher(Math.min(rayon, d, loin + 12));
  }
  proches.par.set(cle, mieux);
  return mieux;
}
/** Le poisson est-il venu ? 0 : pas encore ; 1 : comme dans une rivière. Un canal relié se peuple en quelques jours ; un bassin fermé, jamais. */
export function peuplement(etat: EtatJeu, c: Vec): number {
  const b = bassin(etat, c);
  return !b ? 0 : b === 'pays' ? 1 : b.relie ? Math.max(0, Math.min(1, (etat.simulation!.pas - b.depuis) / 1440 / PEUPLER.relie)) : 0;
}
/** Cette eau tient-elle à une rivière, à un lac ou à la mer, de canal en canal ? */
export const relieAuPays = (etat: EtatJeu, c: Vec): boolean => ((b) => b === 'pays' || !!b?.relie)(bassin(etat, c));
/** Tout le canal ou le bassin dont cette case fait partie : relié ou non, et depuis quand il a de l'eau. `pays` : l'eau de la carte ; null : pas d'eau. */
function bassin(etat: EtatJeu, c: Vec): 'pays' | { relie: boolean; depuis: number } | null {
  const carte = carteDe(etat);
  const k0 = carte ? cleDe(carte, c) : -1;
  if (!carte || k0 < 0) return null;
  const i = indexTerre(etat, carte);
  if (!i.canaux.has(k0)) return eauIci(i, carte, k0) ? 'pays' : null;
  const la = new Set([k0]);
  let relie = false;
  for (const k of la) for (const v of cotesDe(i.cote, k)) if (i.canaux.has(v)) la.add(v);
  else relie ||= eauIci(i, carte, v);
  return { relie, depuis: terreDe(etat).canaux.reduce((n, q) => (la.has(q.y * i.cote + q.x) ? Math.min(n, q.depuis) : n), Infinity) };
}

// ───────────── Combler l'eau de la carte ─────────────

const SANS_FOND = 9;
const largeurs = new WeakMap<Carte, Map<number, number>>();
/** À combien de mètres de la rive d'origine est cette eau (1 : contre elle), `SANS_FOND` au plus. */
function auLarge(carte: Carte, k: number): number {
  let connus = largeurs.get(carte);
  if (!connus) largeurs.set(carte, (connus = new Map()));
  const la = connus.get(k);
  if (la !== undefined) return la;
  const { cote, sols } = carte;
  const [x, y] = [k % cote, Math.floor(k / cote)];
  let r = 1;
  const terre = (u: number, v: number): boolean => u >= 0 && v >= 0 && u < cote && v < cote && sols[v * cote + u] !== SOL_EAU;
  const touche = (d: number): boolean => { for (let i = -d; i <= d; i++) if (terre(x + i, y - d) || terre(x + i, y + d) || terre(x - d, y + i) || terre(x + d, y + i)) return true; return false; };
  while (r < SANS_FOND && !touche(r)) r++;
  connus.set(k, r);
  return r;
}
export const REFUS_COMBLER = {
  mer: 'On ne comble pas la mer.',
  fond: `L’eau est trop profonde ici : on ne comble que le bord, à ${COMBLER.lac} mètres de la rive.`,
  riviere: 'Une rivière ne se bouche pas : comble seulement un bord ou une petite anse, l’eau doit passer.',
} as const;
/** Peut-on combler cette case d'eau de la carte ? `comblees` : celles qui le sont ou vont l'être. Null : oui. */
export function refusCombler(carte: Carte, comblees: (k: number) => boolean, k: number): string | null {
  const { cote, eaux, sols } = carte;
  const sorte = EAUX[eaux[k]!];
  if (sorte === 'ocean') return REFUS_COMBLER.mer;
  const d = auLarge(carte, k);
  const [x, y] = [k % cote, Math.floor(k / cote)];
  let riviere = sorte !== 'lac';
  let large = 0;
  for (let v = Math.max(0, y - COMBLER.voisinage); v <= Math.min(cote - 1, y + COMBLER.voisinage); v++) for (let u = Math.max(0, x - COMBLER.voisinage); u <= Math.min(cote - 1, x + COMBLER.voisinage); u++) {
    const q = v * cote + u;
    if (sols[q] !== SOL_EAU) continue;
    riviere ||= EAUX[eaux[q]!] !== 'lac';
    large = Math.max(large, auLarge(carte, q));
  }
  // L'embouchure d'une rivière dans un lac se garde comme la rivière.
  if (!riviere) return d <= COMBLER.lac ? null : REFUS_COMBLER.fond;
  if (d >= large / 2) return REFUS_COMBLER.riviere;
  // L'eau qui l'entoure doit rester d'un seul tenant sans elle : ainsi, on ne coupe jamais un courant, case après case.
  const mouille = (u: number, v: number): boolean => u >= 0 && v >= 0 && u < cote && v < cote && sols[v * cote + u] === SOL_EAU && !comblees(v * cote + u);
  const tour = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([u, v]) => mouille(x + u!, y + v!));
  let morceaux = 0;
  for (let i = 0; i < 8; i += 2) if (tour[i] && !(tour[(i + 7) % 8] && tour[(i + 6) % 8])) morceaux++;
  if (morceaux > 1) return REFUS_COMBLER.riviere;
  // Contre le bord du monde, on ne voit pas la suite du courant.
  return x < 2 || y < 2 || x >= cote - 2 || y >= cote - 2 ? REFUS_COMBLER.riviere : null;
}
export const voisines4 = (c: CaseTerre): CaseTerre[] => COTES.map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy }));

// ───────────── Pour le dessin ─────────────

/** Tout en cases d'un mètre : `x`, `y` est le coin haut-gauche, en mètres entiers du monde. */
export interface EauxCreusees {
  /** En eau. */
  canaux: readonly CaseCanal[];
  /** Creusées, à sec. */
  fosses: readonly CaseCanal[];
  /** Eau de la carte comblée : de la terre maintenant. */
  remblais: readonly CaseCanal[];
  /** Prévues : `part` 0 tant qu'on n'y travaille pas, puis par quarts pour la case attaquée. */
  enCours: readonly (CaseTerre & { part: number; genre: GenreTerre })[];
  /** Cases sèches (elles sont aussi dans `fosses`) que l'eau va prendre à la minute suivante. */
  front: readonly CaseTerre[];
}
const RIEN_DE_CREUSE: EauxCreusees = { canaux: [], fosses: [], remblais: [], enCours: [], front: [] };
let vue: { t: Terrassement; carte: Carte; parts: string; projets: readonly (readonly CaseTerre[])[]; vue: EauxCreusees } | null = null;
const quarts = (p: Terrassement['projets'][number], heures: number): number => Math.min(3, Math.floor((p.fait / heures) * 4 + 1e-6)) / 4;
/** Le même objet, et les mêmes listes, tant que rien de ce qu'elles montrent n'a changé. */
export function eauxCreusees(etat: EtatJeu, heures: Readonly<Record<GenreTerre, number>>): EauxCreusees {
  const t = etat.simulation?.terrassement;
  const carte = t ? carteDe(etat) : null;
  if (!t || !carte || (!t.canaux.length && !t.fosses.length && !t.remblais.length && !t.projets.length)) return RIEN_DE_CREUSE;
  const parts = t.projets.map((p) => quarts(p, heures[p.genre])).join();
  const avant = vue?.carte === carte ? vue : null;
  const memesProjets = !!avant && avant.parts === parts && avant.projets.length === t.projets.length && t.projets.every((p, i) => p.cases === avant.projets[i]);
  if (avant && memesProjets && avant.t.canaux === t.canaux && avant.t.fosses === t.fosses && avant.t.remblais === t.remblais) return avant.vue;
  const front = indexTerre(etat, carte).front;
  const neuve: EauxCreusees = {
    canaux: t.canaux, fosses: t.fosses, remblais: t.remblais, front: front.length ? front : RIEN_DE_CREUSE.front,
    enCours: memesProjets ? avant.vue.enCours : t.projets.flatMap((p) => p.cases.map((c, i) => ({ x: c.x, y: c.y, part: i ? 0 : quarts(p, heures[p.genre]), genre: p.genre }))),
  };
  vue = { t, carte, parts, projets: t.projets.map((p) => p.cases), vue: neuve };
  return neuve;
}
