import type { EtatJeu } from '../jeu/contrat';
import { GRENIER, estNiveau, etageDe, niveauxDe, planDuNiveau } from '../modele/etages-maison';
import { arriveeDehors, boutLiaison, niveauxDeLiaison } from '../modele/chantier-etages';
import { contient, versLocal, versMonde } from '../modele/geometrie';
import type { Liaison, PlanMaison } from '../modele/plan';
import type { Vec } from '../rendu/contrat';
import { detacher } from './attelage';
import { type But, type Motif, toutDroit } from './chemin';
import type { Personne } from './contrat';
import { enTravaux } from './sous-sols';
import { creusementsDe } from './trous';
import { HEURES_MONTEE } from './donnees/etages-maisons';
import { allerAEtage, changerDEtage, etageVise } from './etages';
import { niveauPret, voleeFaite } from './etages-maisons';
import { rejoindre } from './gens';
import { type Grille, caseVisible, coutEn, enclosDe, grilleDe } from './grille';
import { DT, type Monde, mettre } from './monde';
import { niveauDuSol, niveauVise, solDe, solDuNiveau, versLeNiveau } from './niveaux-grille';

/**
 * Monter et descendre dans une maison. Chacun finit son trajet par morceaux : jusqu'au pied de l'escalier, l'escalier, puis la suite. Sur une échelle ou un
 * escalier simple, qui est dessus finit ; si l'on arrive ensemble des deux bouts, qui porte une charge passe d'abord. Un escalier double laisse se croiser.
 */

// ───────────── Dire un lieu : la mine, ou un niveau de maison ─────────────

export const allerAuLieu = (etage: number | undefined): { vers?: string } => (etage !== undefined && etage > 0 ? versLeNiveau(etage) : allerAEtage(etage));
export const lieuVise = (a: { vers?: string | undefined }): number | undefined => niveauVise(a) ?? etageVise(a);

// ───────────── Le réseau des escaliers ─────────────

/** Une volée : d'un niveau au suivant. */
export interface Volee { maisonId: string; liaison: Liaison; bas: number; haut: number; /** Où l'on met le pied, dans le monde. */ pied: Vec; tete: Vec }
let connues: { maisons: unknown; batis: unknown; creusements: unknown; l: readonly Volee[] } | null = null;
const AUCUNE: readonly Volee[] = [];
/** Toutes celles que l'on peut prendre : bâties, entre deux niveaux bâtis. */
export function volees(etat: EtatJeu): readonly Volee[] {
  const batis = etat.simulation?.batis;
  const creusements = creusementsDe(etat);
  if (connues?.maisons === etat.maisons && connues.batis === batis && connues.creusements === creusements) return connues.l;
  const l = etat.maisons.flatMap((h) => (h.liaisons ?? []).flatMap((x) => {
    const n = niveauxDeLiaison(h, x);
    return n.slice(1).flatMap((haut, i): Volee[] => {
      const bas = n[i]!;
      // On descend dans un trou que l'on creuse par une échelle de chantier, avant même que la vraie soit faite.
      const creuse = bas < 0 && enTravaux(etat, h, bas);
      if ((!creuse && !niveauPret(etat, h, bas)) || !niveauPret(etat, h, haut) || (!creuse && !voleeFaite(etat, h, x, haut > 0 ? haut : bas))) return [];
      const tete = x.dehors ? arriveeDehors(h, x) : boutLiaison(x, 'tete');
      return tete ? [{ maisonId: h.id, liaison: x, bas, haut, pied: versMonde(h, boutLiaison(x, 'pied')), tete: versMonde(h, tete) }] : [];
    });
  }));
  connues = { maisons: etat.maisons, batis, creusements, l: l.length ? l : AUCUNE };
  return connues.l;
}

const SURFACE = '0';
const regions = new WeakMap<Grille, Map<number, string>>();
/** Un ensemble de pièces et de balcons d'un seul tenant, à un niveau ; rien : il n'y a pas de plancher là. Le bas et le dehors ne font qu'un lieu. */
function lieuDe(m: Pick<Monde, 'etat' | 'labours'>, p: Vec, niveau: number): string | undefined {
  if (!niveau) return SURFACE;
  const g = grilleDe(m.etat, m.labours, solDuNiveau(niveau));
  const c = caseVisible(g, p, 1) ?? caseVisible(g, p, 2);
  if (!c) return undefined;
  const k = c.y * g.cote + c.x;
  let par = regions.get(g);
  if (!par) regions.set(g, (par = new Map()));
  let r = par.get(k);
  if (r === undefined) {
    r = `${niveau}/${k}`;
    for (const x of enclosDe(g, k) ?? [k]) par.set(x, r);
  }
  return r;
}
/** La prochaine volée à prendre, et le niveau où elle mène ; null : aucune n'y va. Le moins d'escaliers d'abord, puis le plus près. */
function prochaineVolee(m: Pick<Monde, 'etat' | 'labours'>, de: Vec & { niveau: number }, but: Vec & { niveau: number }): { v: Volee; vers: number } | null {
  const [a, b] = [lieuDe(m, de, de.niveau), lieuDe(m, but, but.niveau)];
  if (a === undefined || b === undefined) return null;
  const liens = new Map<string, { v: Volee; vers: number; lieu: string }[]>();
  const lier = (x: string, lieu: string, v: Volee, vers: number): void => void (liens.get(x)?.push({ v, vers, lieu }) ?? liens.set(x, [{ v, vers, lieu }]));
  for (const v of volees(m.etat)) {
    const [p, t] = [lieuDe(m, v.pied, v.bas), lieuDe(m, v.tete, v.haut)];
    if (p === undefined || t === undefined) continue;
    lier(p, t, v, v.haut);
    lier(t, p, v, v.bas);
  }
  const loin = new Map([[b, 0]]);
  for (const [k, n] of loin) for (const l of liens.get(k) ?? []) if (!loin.has(l.lieu)) loin.set(l.lieu, n + 1);
  const n = loin.get(a);
  if (!n) return null;
  let mieux: { v: Volee; vers: number } | null = null;
  let d = Infinity;
  for (const l of liens.get(a) ?? []) {
    const bout = l.vers === l.v.haut ? l.v.pied : l.v.tete;
    const suite = l.vers === l.v.haut ? l.v.tete : l.v.pied;
    const e = Math.hypot(bout.x - de.x, bout.y - de.y) + Math.hypot(suite.x - but.x, suite.y - but.y);
    if (loin.get(l.lieu) === n - 1 && e < d) [mieux, d] = [{ v: l.v, vers: l.vers }, e];
  }
  return mieux;
}
/** À cette distance du pied d'un escalier, on y est (m). */
const PRES = 0.95;
const utile = (etat: EtatJeu): boolean => etat.maisons.some((h) => h.liaisons);
/** Peut-on gagner cet endroit d'un étage depuis le bas ? */
export const peutYMonter = (m: Pick<Monde, 'etat' | 'labours'>, but: But): boolean => { const niveau = niveauDuSol(but.etage); return !niveau || prochaineVolee(m, { x: but.x, y: but.y, niveau }, { x: but.x, y: but.y, niveau: 0 }) !== null; };

/**
 * Au début de `rejoindre` : le but est à un autre niveau, ou à un autre étage de la mine. Va à l'escalier, le prend, et rend la suite. Null : on y est,
 * on continue comme d'habitude.
 */
export function changerDeLieu(m: Monde, p: Personne, but: But): { ou: 'route' | 'impossible'; p: Personne; motif?: Motif } | null {
  if (p.escalier) return { ou: 'route', p };
  const [ici, la] = [p.auNiveau ?? 0, niveauDuSol(but.etage)];
  if (!ici && !la) return m.sim.montagne?.filons ? changerDEtage(m, p, but) : null;
  const moi = { x: p.x, y: p.y, niveau: ici };
  const but_ = { x: but.x, y: but.y, niveau: la };
  if (ici === la && lieuDe(m, moi, ici) === lieuDe(m, but_, la)) return null;
  const v = utile(m.etat) ? prochaineVolee(m, moi, but_) : null;
  if (!v) return { ou: 'impossible', p, motif: ici ? 'enferme' : 'place' };
  const bout = v.vers === v.v.haut ? v.v.pied : v.v.tete;
  const r = rejoindre(m, p, { ...bout, portee: PRES, ...(ici && { etage: solDuNiveau(ici)! }) });
  if (r.ou !== 'la') return { ...r, ou: r.ou };
  // Aucune bête ne monte à l'étage.
  if (r.p.mene) return { ou: 'route', p: detacher(m, r.p) };
  // Le dernier pas, droit au pied de l'escalier : les chemins ordinaires ne mènent qu'au milieu d'une case.
  const g = grilleDe(m.etat, m.labours, solDuNiveau(ici));
  if (Math.hypot(bout.x - r.p.x, bout.y - r.p.y) > 0.1 && toutDroit(g, r.p, bout)) return { ou: 'route', p: { ...r.p, chemin: [bout] } };
  // Il se présente ; `tenirEscaliers` dit, à la fin de la minute, qui passe.
  return { ou: 'route', p: { ...r.p, chemin: [], escalier: { liaison: v.v.liaison.id, vers: v.vers, reste: HEURES_MONTEE + DT } } };
}
const attend = (p: Personne): boolean => p.escalier!.reste > HEURES_MONTEE + 1e-9;
const charge = (p: Personne): boolean => Object.values(p.porte).some((q) => (q ?? 0) > 0);
/** À chaque minute, après que chacun a vécu. */
export function tenirEscaliers(m: Monde): void {
  if (!m.sim.personnes.some((p) => p.escalier)) return;
  const toutes = volees(m.etat);
  const voleeDe = (p: Personne): Volee | undefined => toutes.find((v) => v.liaison.id === p.escalier!.liaison && (p.escalier!.vers === v.haut ? v.bas : p.escalier!.vers === v.bas ? v.haut : NaN) === (p.auNiveau ?? 0));
  const gens = m.sim.personnes.flatMap((p, i) => { const v = p.escalier && voleeDe(p); return v ? [{ p, i, v }] : []; });
  // D'abord ceux qui sont dessus.
  for (const x of gens) if (!attend(x.p)) {
    const { escalier, auNiveau: _n, ...libre } = x.p;
    const reste = escalier!.reste - DT;
    const bout = escalier!.vers === x.v.haut ? x.v.tete : x.v.pied;
    mettre(m.sim.personnes, x.i, reste > 1e-9 ? { ...x.p, escalier: { ...escalier!, reste } } : { ...libre, x: bout.x, y: bout.y, ...(escalier!.vers && { auNiveau: escalier!.vers }) });
  }
  // Puis ceux qui attendent : le simple n'a qu'un sens à la fois ; libre, il va à qui porte une charge.
  const occupe = new Map<string, number>();
  const cle = (v: Volee): string => `${v.liaison.id}/${v.haut}`;
  for (const x of gens) { const p = m.sim.personnes[x.i]!; if (p.escalier && !attend(p)) occupe.set(cle(x.v), p.escalier.vers); }
  for (const x of gens.filter((y) => attend(y.p)).sort((a, b) => Number(charge(b.p)) - Number(charge(a.p)) || a.i - b.i)) {
    const sens = occupe.get(cle(x.v));
    if (!x.v.liaison.double && sens !== undefined && sens !== x.p.escalier!.vers) continue;
    occupe.set(cle(x.v), x.p.escalier!.vers);
    mettre(m.sim.personnes, x.i, { ...x.p, escalier: { ...x.p.escalier!, reste: HEURES_MONTEE } });
  }
}
/** Le monde a changé, juste avant que l'on dégage les gens : un escalier ôté, un étage démoli. Personne ne reste dans le vide, ni enfermé en haut. */
export function accorderNiveaux(m: Monde): void {
  if (!m.sim.personnes.some((p) => p.auNiveau || p.escalier)) return;
  m.sim.personnes.forEach((p, i) => {
    let q = p;
    if (q.escalier && !volees(m.etat).some((v) => v.liaison.id === q.escalier!.liaison && [v.bas, v.haut].includes(q.escalier!.vers) && [v.bas, v.haut].includes(q.auNiveau ?? 0))) { const { escalier: _e, ...libre } = q; q = libre; }
    if (q.auNiveau && !q.escalier && prochaineVolee(m, { x: q.x, y: q.y, niveau: q.auNiveau }, { x: q.x, y: q.y, niveau: 0 }) === null) { const { auNiveau: _n, ...bas } = q; q = { ...bas, chemin: [] }; }
    if (q !== p) mettre(m.sim.personnes, i, q);
  });
}

// ───────────── Pour l'écran ─────────────

/** Où l'on voit quelqu'un qui monte : sa place, de 0 (en bas de la volée) à 1 (en haut), et le niveau où on le montre ; null : il n'est pas dans un escalier. */
export function surLEscalier(etat: EtatJeu, p: Personne, minute: number): { x: number; y: number; angle: number; t: number; niveau: number; attend: boolean; abri?: string } | null {
  const e = p.escalier;
  const v = e && volees(etat).find((x) => x.liaison.id === e.liaison && ((x.haut === e.vers && x.bas === (p.auNiveau ?? 0)) || (x.bas === e.vers && x.haut === (p.auNiveau ?? 0))));
  if (!e || !v) return null;
  const monte = e.vers === v.haut;
  const [de, a] = monte ? [v.pied, v.tete] : [v.tete, v.pied];
  const fait = attend(p) ? 0 : Math.max(0, Math.min(1, 1 - (e.reste - minute * DT) / HEURES_MONTEE));
  const maison = etat.maisons.find((h) => h.id === v.maisonId)!;
  const centre = versMonde(maison, v.liaison);
  // Par le milieu de la volée : une échelle se monte sur place.
  const la = fait < 0.5 ? { x: de.x + (centre.x - de.x) * 2 * fait, y: de.y + (centre.y - de.y) * 2 * fait } : { x: centre.x + (a.x - centre.x) * (2 * fait - 1), y: centre.y + (a.y - centre.y) * (2 * fait - 1) };
  const vers = fait < 0.5 ? centre : a;
  return { ...la, angle: v.liaison.forme === 'echelle' ? v.liaison.angle + maison.angle - Math.PI / 2 : Math.atan2(vers.y - la.y, vers.x - la.x), t: monte ? fait : 1 - fait, niveau: fait < 0.5 ? (p.auNiveau ?? 0) : e.vers, attend: attend(p) };
}
/** Où l'on peut se tenir à ce niveau : un plancher bâti sous ce point. */
export const plancherSous = (etat: EtatJeu, p: Vec, n: number): boolean => !!n && coutEn(grilleDe(etat, undefined, solDuNiveau(n)), p) > 0;
/** La maison qui a ce niveau sous ce point ; pour le doigt. */
export const maisonAuNiveau = (etat: EtatJeu, p: Vec, n: number): PlanMaison | null => etat.maisons.find((h) => etageDe(h, n) && planDuNiveau(h, n)!.pieces.some((q) => contient(q.contour, versLocal(h, p)))) ?? null;
/** Tous les niveaux qu'il y a dans ce pays, du plus haut au plus bas ; rien que le bas : liste vide. */
export function niveauxDuPays(maisons: readonly PlanMaison[]): readonly number[] {
  const l = new Set(maisons.flatMap((h) => (h.etages ? niveauxDe(h) : [])));
  return [GRENIER, 2, 1, 0, -1, -2].filter((n) => l.has(n) && (n === 0 || estNiveau(n)));
}
