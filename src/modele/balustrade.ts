import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { balconsDe, boutLiaison } from './chantier-etages';
import { maisonDe, remplacerMaison } from './etat';
import { avecEtage, etageDe, planDuNiveau } from './etages-maison';
import { distance, projeter, versLocal } from './geometrie';
import { type Balustrade, type ModeleBalustrade, type PlanMaison, estEnMurs, segmentsMur } from './plan';
import { type ResultatDetaille, echec } from './resultat';
import { caseDe, centreCase, lireCarreaux } from './sols-dedans';

/**
 * La balustrade d'un balcon : elle se pose toute seule sur les bords ouverts, et le joueur en choisit le modèle ou en ôte un pan, d'un poteau au
 * suivant. Un pan ôté est retenu par son milieu : le balcon peut changer, ce qui n'est plus sur un bord ne compte plus.
 */
export interface Pan { readonly a: Vec; readonly b: Vec; readonly milieu: Vec; /** Le bord dont il fait partie. */ readonly bord: number }
export interface FormeBalcon {
  /** Un rectangle par suite de cases, avec son sol. */
  readonly planchers: readonly { readonly sol: string; readonly contour: readonly Vec[] }[];
  /** Les bords ouverts, sans ceux où l'on entre ni ceux où arrive un escalier : là court la balustrade. */
  readonly bords: readonly (readonly [Vec, Vec])[];
  readonly poteaux: readonly Vec[];
  /** La balustrade, pan par pan : d'un poteau au suivant. */
  readonly pans: readonly Pan[];
}
const DEMI = 0.25;
/** Le contour d'un balcon, à partir de ses cases. `ferme` : contre un mur, pas de balustrade. `passages` : où l'on y monte. */
export function formeDuBalcon(cases: readonly { readonly q: Vec; readonly sol: string }[], ferme: (milieu: Vec) => boolean, passages: readonly Vec[]): FormeBalcon {
  const k = (x: number, y: number): string => `${Math.round(x * 4)},${Math.round(y * 4)}`;
  const la = new Map(cases.map((c) => [k(c.q.x, c.q.y), c.sol]));
  const planchers: { sol: string; contour: Vec[] }[] = [];
  // Par bandes : les planches y courent d'un bout à l'autre.
  const pris = new Set<string>();
  for (const { q, sol } of [...cases].sort((a, b) => a.q.y - b.q.y || a.q.x - b.q.x)) {
    if (pris.has(k(q.x, q.y))) continue;
    let [x1, y1] = [q.x, q.y];
    const libre = (x: number, y: number): boolean => la.get(k(x, y)) === sol && !pris.has(k(x, y));
    while (libre(x1 + 0.5, q.y)) x1 += 0.5;
    const rang = (y: number): boolean => { for (let x = q.x; x <= x1 + 1e-6; x += 0.5) if (!libre(x, y)) return false; return true; };
    while (rang(y1 + 0.5)) y1 += 0.5;
    for (let y = q.y; y <= y1 + 1e-6; y += 0.5) for (let x = q.x; x <= x1 + 1e-6; x += 0.5) pris.add(k(x, y));
    planchers.push({ sol, contour: [{ x: q.x - DEMI, y: q.y - DEMI }, { x: x1 + DEMI, y: q.y - DEMI }, { x: x1 + DEMI, y: y1 + DEMI }, { x: q.x - DEMI, y: y1 + DEMI }] });
  }
  // Chaque côté de case sans voisine, puis les bouts alignés réunis.
  const traits = new Map<string, number[]>();
  for (const { q } of cases) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    if (la.has(k(q.x + dx * 0.5, q.y + dy * 0.5))) continue;
    const m = { x: q.x + dx * DEMI, y: q.y + dy * DEMI };
    if (ferme(m) || passages.some((p) => Math.hypot(p.x - m.x, p.y - m.y) < 0.62)) continue;
    const cle = dx ? `v${m.x.toFixed(3)}` : `h${m.y.toFixed(3)}`;
    traits.set(cle, [...(traits.get(cle) ?? []), dx ? m.y : m.x]);
  }
  const bords: [Vec, Vec][] = [];
  for (const [cle, l] of traits) {
    const fixe = Number(cle.slice(1));
    const en = (t: number): Vec => (cle[0] === 'v' ? { x: fixe, y: t } : { x: t, y: fixe });
    l.sort((a, b) => a - b);
    for (let i = 0; i < l.length;) {
      let j = i;
      while (j + 1 < l.length && l[j + 1]! - l[j]! < 0.51) j++;
      bords.push([en(l[i]! - DEMI), en(l[j]! + DEMI)]);
      i = j + 1;
    }
  }
  const poteaux = new Map<string, Vec>();
  const pans: Pan[] = [];
  bords.forEach(([a, b], bord) => {
    const n = Math.max(1, Math.round(distance(a, b) / 2.6));
    const en = (i: number): Vec => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n });
    for (let i = 0; i <= n; i++) { const p = en(i); poteaux.set(`${p.x.toFixed(2)},${p.y.toFixed(2)}`, p); }
    for (let i = 0; i < n; i++) pans.push({ a: en(i), b: en(i + 1), milieu: en(i + 0.5), bord });
  });
  return { planchers, bords, poteaux: [...poteaux.values()], pans };
}
const formes = new WeakMap<PlanMaison, Map<number, FormeBalcon | null>>();
/** Le balcon d'un niveau : ses planchers, ses poteaux et ses pans ; null : il n'y en a pas. Dans le repère de la maison. */
export function balconDe(plan: PlanMaison, n: number): FormeBalcon | null {
  let m = formes.get(plan);
  if (!m) formes.set(plan, (m = new Map()));
  let r = m.get(n);
  if (r !== undefined) return r;
  const l = balconsDe(plan, n);
  r = null;
  if (l.length) {
    const sols = new Map([...lireCarreaux(etageDe(plan, n)!.dalles)].map(([k, sol]) => { const c = caseDe(k); const q = centreCase(c.x, c.y); return [`${q.x},${q.y}`, sol] as const; }));
    const murs = segmentsMur(planDuNiveau(plan, n)!).filter((s) => s.type === 'exterieur');
    const arrivees = (plan.liaisons ?? []).flatMap((x) => (x.dehors && x.vers === n ? [boutLiaison(x, 'tete')] : []));
    r = formeDuBalcon(l.flatMap((b) => b.cases.map((q) => ({ q, sol: sols.get(`${q.x},${q.y}`) ?? 'bois' }))), (p) => murs.some((s) => projeter(p, s.a, s.b).d < 0.35), arrivees);
  }
  m.set(n, r);
  return r;
}
export const modeleBalustrade = (plan: PlanMaison, n: number): ModeleBalustrade | 'simple' => etageDe(plan, n)?.balustrade?.modele ?? 'simple';
/** Ce point ôté est-il celui de ce pan ? */
const surLePan = (p: Pan, o: Vec): boolean => projeter(o, p.a, p.b).d < 0.1;
export const estOte = (plan: PlanMaison, n: number, p: Pan): boolean => !!etageDe(plan, n)?.balustrade?.otes?.some((o) => surLePan(p, o));
/** Les bords où elle court vraiment : les pans gardés qui se suivent n'en font qu'un. */
export function bordsGardes(plan: PlanMaison, n: number): readonly (readonly [Vec, Vec])[] {
  const res: [Vec, Vec][] = [];
  let suite: Pan | null = null;
  for (const p of balconDe(plan, n)?.pans ?? []) {
    if (estOte(plan, n, p)) { suite = null; continue; }
    if (suite?.bord === p.bord) res.at(-1)![1] = p.b; else res.push([p.a, p.b]);
    suite = p;
  }
  return res;
}
/** Mètres de balustrade posés. */
export const longueurBalustrade = (plan: PlanMaison, n: number): number => bordsGardes(plan, n).reduce((s, [a, b]) => s + distance(a, b), 0);

/** Le pan sous ce point du monde, posé ou ôté. */
export function panSous(etat: EtatJeu, n: number, p: Vec, portee: number): { maison: PlanMaison; pan: Pan; ote: boolean } | null {
  let mieux: { maison: PlanMaison; pan: Pan; ote: boolean } | null = null;
  let d = portee;
  for (const maison of etat.maisons) {
    if (!etageDe(maison, n)?.dalles) continue;
    const q = versLocal(maison, p);
    for (const pan of balconDe(maison, n)?.pans ?? []) { const e = projeter(q, pan.a, pan.b).d; if (e < d) [mieux, d] = [{ maison, pan, ote: estOte(maison, n, pan) }, e]; }
  }
  return mieux;
}
function changer(etat: EtatJeu, maisonId: string, n: number, f: (b: Balustrade) => Balustrade): ResultatDetaille {
  const m = maisonDe(etat, maisonId);
  const e = m && etageDe(m, n);
  if (!m || !estEnMurs(m) || !e || !balconDe(m, n)) return echec('Ce balcon n’est plus là.');
  const { balustrade, ...nu } = e;
  const { modele, otes } = f(balustrade ?? {});
  const suite = { ...(modele && { modele }), ...(otes?.length && { otes }) };
  return { ok: true, etat: { ...etat, maisons: remplacerMaison(etat, avecEtage(m, e.n, { ...nu, ...(Object.keys(suite).length && { balustrade: suite }) })) } };
}
/** Tout le tour d'un même modèle. */
export const changerBalustrade = (etat: EtatJeu, maisonId: string, n: number, modele: ModeleBalustrade | 'simple'): ResultatDetaille =>
  changer(etat, maisonId, n, ({ otes }) => ({ ...(modele !== 'simple' && { modele }), ...(otes && { otes }) }));
export const oterPan = (etat: EtatJeu, maisonId: string, n: number, pan: Pan): ResultatDetaille => changer(etat, maisonId, n, (b) => ({ ...b, otes: [...(b.otes ?? []).filter((o) => !surLePan(pan, o)), pan.milieu] }));
export const remettrePan = (etat: EtatJeu, maisonId: string, n: number, pan: Pan): ResultatDetaille => changer(etat, maisonId, n, (b) => ({ ...b, otes: (b.otes ?? []).filter((o) => !surLePan(pan, o)) }));
/** Des poteaux tracés à un étage sans rien fermer : ils ne portent aucun toit. */
export const poteauxPerdus = (plan: PlanMaison, n: number): boolean => {
  const e = etageDe(plan, n);
  const tenus = new Set(e?.salles.flatMap((s) => s.murs));
  return !!e?.murs.some((m) => m.genre === 'poteaux' && !tenus.has(m.id));
};
export const RAISON_POTEAUX = 'Ces poteaux ne porteraient rien. La balustrade se met toute seule : touche-la pour la changer.';
