import { type Carte, SOLS } from '../carte/contrat';
import { COTE_DALLE, type EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { etageDe, planDuNiveau } from './etages-maison';
import { contient, versMonde } from './geometrie';
import { carteDe, estAMoi } from './monde';
import type { PlanMaison } from './plan';
import type { Faute } from './resultat';
import { centreCase, cleCase, caseDe } from './sols-dedans';

/**
 * Sous la terre, tout se compte en cases d'un demi-mètre, dans le repère du PAYS : le trou appartient au terrain. Ici, quelles cases prend une pièce,
 * et où l'on a le droit de creuser.
 */

/** Mètres à laisser entre un sous-sol et l'eau (choix du créateur). */
export const LOIN_DE_LEAU = 3;
export const RAISONS_TERRAIN = {
  limite: 'Ce n’est plus ton terrain : on ne creuse que sous le sien.',
  famille: 'C’est la terre d’une famille : on ne creuse pas dessous.',
  eau: `L’eau est trop près : reste à ${['zéro', 'un', 'deux', 'trois'][LOIN_DE_LEAU]} mètres.`,
  roche: 'Ici, c’est de la roche : creuse plutôt une mine.',
  voisin: 'Le sous-sol d’une autre maison passe déjà ici.',
  rendre: 'Ton sous-sol passe sous cette terre : garde-la.',
  donner: 'Ton sous-sol passe sous cette terre : elle reste à toi.',
  vendre: 'Son sous-sol passe sous ta terre : vends aussi cette terre.',
  vendreSeule: 'Son sous-sol passe sous ta terre : tu ne peux que la louer.',
  puits: 'Un sous-sol passe ici, dessous : le puits le percerait.',
  canal: 'Un sous-sol est trop près : reste à trois mètres.',
} as const;

/** La terre d'une famille ne se lit que dans la simulation : elle se branche ici (`simulation/sous-sols.ts`). */
let deFamille: (etat: EtatJeu, x: number, y: number) => boolean = () => false;
export const brancherTerresDeFamille = (f: typeof deFamille): void => void (deFamille = f);

const vues = new WeakMap<Pick<PlanMaison, 'pieces'>, ReadonlySet<number>>();
/** Les cases du pays que prennent les pièces de ce plan (celui d'un niveau, `planDuNiveau`). Gardé en mémoire. */
export function casesDuPlan(plan: PlanMaison): ReadonlySet<number> {
  let r = vues.get(plan) as Set<number> | undefined;
  if (r) return r;
  r = new Set();
  for (const p of plan.pieces) {
    const c = p.contour.map((q) => versMonde(plan, q));
    const [x0, x1, y0, y1] = [Math.min(...c.map((q) => q.x)), Math.max(...c.map((q) => q.x)), Math.min(...c.map((q) => q.y)), Math.max(...c.map((q) => q.y))];
    for (let y = Math.floor(y0 / COTE_DALLE); y < y1 / COTE_DALLE; y++) for (let x = Math.floor(x0 / COTE_DALLE); x < x1 / COTE_DALLE; x++) if (contient(c, centreCase(x, y))) r.add(cleCase(x, y));
  }
  vues.set(plan, r);
  return r;
}
const AUCUNE: ReadonlySet<number> = new Set();
export const casesDuSousSol = (h: PlanMaison, n: number): ReadonlySet<number> => { const p = etageDe(h, n) && planDuNiveau(h, n); return p ? casesDuPlan(p) : AUCUNE; };

const [EAU, MONTAGNE] = [SOLS.indexOf('eau'), SOLS.indexOf('montagne')];
/** L'eau la plus proche est-elle à moins de trois mètres de ce point ? Canaux creusés compris, eau comblée exceptée. */
function presDeLEau(carte: Carte, canaux: ReadonlySet<number>, combles: ReadonlySet<number>, p: Vec): boolean {
  const [cx, cy] = [Math.floor(p.x), Math.floor(p.y)];
  for (let y = cy - LOIN_DE_LEAU - 1; y <= cy + LOIN_DE_LEAU + 1; y++) for (let x = cx - LOIN_DE_LEAU - 1; x <= cx + LOIN_DE_LEAU + 1; x++) {
    if (x < 0 || y < 0 || x >= carte.cote || y >= carte.cote) continue;
    const k = y * carte.cote + x;
    if (!canaux.has(k) && (carte.sols[k] !== EAU || combles.has(k))) continue;
    // Du bord de la case creusée au bord de l'eau.
    const [dx, dy] = [Math.max(x - p.x, p.x - x - 1, 0), Math.max(y - p.y, p.y - y - 1, 0)];
    if (Math.hypot(Math.max(0, dx - COTE_DALLE / 2), Math.max(0, dy - COTE_DALLE / 2)) < LOIN_DE_LEAU - 1e-6) return true;
  }
  return false;
}
const eauxVues = new WeakMap<object, readonly [ReadonlySet<number>, ReadonlySet<number>]>();
/** Les canaux creusés, et l'eau comblée. */
function eauxDe(t: { canaux: readonly Vec[]; remblais: readonly Vec[] }, cote: number): readonly [ReadonlySet<number>, ReadonlySet<number>] {
  let r = eauxVues.get(t);
  if (!r) { const cle = (c: Vec): number => c.y * cote + c.x; eauxVues.set(t, (r = [new Set(t.canaux.map(cle)), new Set(t.remblais.map(cle))])); }
  return r;
}
/** Pourquoi ces cases neuves ne se creusent pas ; null : elles se creusent. `maisonId` : la maison à qui elles sont. */
export function refusDeCreuser(etat: EtatJeu, n: number, cases: Iterable<number>, maisonId: string): Faute | null {
  const carte = carteDe(etat);
  const t = etat.simulation?.terrassement;
  const [canaux, combles] = t && carte ? eauxDe(t, carte.cote) : [AUCUNE, AUCUNE];
  const autres = etat.maisons.filter((h) => h.id !== maisonId && etageDe(h, n)).map((h) => casesDuSousSol(h, n));
  for (const k of cases) {
    const c = caseDe(k);
    const p = centreCase(c.x, c.y);
    const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
    const raison = deFamille(etat, x, y) ? RAISONS_TERRAIN.famille : !estAMoi(etat, x, y) || (carte && (x < 0 || y < 0 || x >= carte.cote || y >= carte.cote)) ? RAISONS_TERRAIN.limite
      : carte && carte.sols[y * carte.cote + x] === MONTAGNE ? RAISONS_TERRAIN.roche : carte && presDeLEau(carte, canaux, combles, p) ? RAISONS_TERRAIN.eau : autres.some((l) => l.has(k)) ? RAISONS_TERRAIN.voisin : null;
    if (raison) return { raison, zone: [p] };
  }
  return null;
}
/** A-t-on commencé à creuser sous ces pièces ? Sans les règles du sous-sol (Atelier), ce qui est tracé est fait. */
export function estEntame(etat: EtatJeu, n: number, plan: PlanMaison): boolean {
  const demeures = etat.simulation?.demeures;
  if (!demeures) return true;
  const la = demeures.creusements?.trous.find((t) => t.n === n);
  const cases = casesDuPlan(plan);
  return !!la && la.plages.some(([y, x, l]) => { for (let i = 0; i < l; i++) if (cases.has(cleCase(x + i, y))) return true; return false; });
}
/** Pour le doigt qui choisit la zone : pourquoi ce point ne se creuse pas ; null : il se creuse. */
export const refusIci = (etat: EtatJeu, n: number, p: Vec, maisonId: string): string | null => refusDeCreuser(etat, n, [cleCase(Math.floor(p.x / COTE_DALLE), Math.floor(p.y / COTE_DALLE))], maisonId)?.raison ?? null;
/** Ce que ce changement creuserait de neuf, maison par maison, est-il permis ? */
export function refusDuSousSol(avant: EtatJeu, apres: EtatJeu, n: number): Faute | null {
  if (n >= 0) return null;
  for (const h of apres.maisons) {
    const vieux = avant.maisons.find((x) => x.id === h.id);
    if (vieux === h || !etageDe(h, n)) continue;
    const la = vieux ? casesDuSousSol(vieux, n) : AUCUNE;
    const f = refusDeCreuser(apres, n, [...casesDuSousSol(h, n)].filter((k) => !la.has(k)), h.id);
    if (f) return f;
  }
  return null;
}

const dessous = new WeakMap<EtatJeu['maisons'], ReadonlySet<string> | null>();
/** Les mètres carrés du pays sous lesquels passe un sous-sol, creusé ou commandé ; null : il n'y en a aucun. */
function metresCreuses(maisons: EtatJeu['maisons']): ReadonlySet<string> | null {
  let r = dessous.get(maisons);
  if (r === undefined) {
    const l = maisons.flatMap((h) => [-1, -2].flatMap((n) => [...casesDuSousSol(h, n)]));
    dessous.set(maisons, (r = l.length ? new Set(l.map((k) => { const c = caseDe(k); return `${c.x >> 1},${c.y >> 1}`; })) : null));
  }
  return r;
}
/** Un sous-sol passe-t-il sous ce mètre carré, ou à moins de `loin` mètres de lui ? Ce qui se fait au-dessus le demande : l'eau, un puits, une terre que l'on rend ou que l'on donne. */
export function sousSolDessous(etat: Pick<EtatJeu, 'maisons'>, x: number, y: number, loin = 0): boolean {
  const la = metresCreuses(etat.maisons);
  if (!la) return false;
  for (let j = -loin; j <= loin; j++) for (let i = -loin; i <= loin; i++) if (la.has(`${x + i},${y + j}`) && Math.hypot(Math.max(0, Math.abs(i) - 1), Math.max(0, Math.abs(j) - 1)) < Math.max(loin, 0.5)) return true;
  return false;
}
/** Les mètres carrés du pays sous lesquels passe le sous-sol de cette maison, creusé ou commandé. */
export function metresDuSousSol(etat: Pick<EtatJeu, 'maisons'>, maisonId: string): Vec[] {
  const h = etat.maisons.find((x) => x.id === maisonId);
  const l = new Map<string, Vec>();
  if (h?.etages) for (const n of [-1, -2]) for (const k of casesDuSousSol(h, n)) { const c = caseDe(k); l.set(`${c.x >> 1},${c.y >> 1}`, { x: c.x >> 1, y: c.y >> 1 }); }
  return [...l.values()];
}
