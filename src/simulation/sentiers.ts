import { SOLS } from '../carte/contrat';
import type { EtatJeu } from '../jeu/contrat';
import { COTE_DALLE } from '../jeu/contrat';
import { batis, carteDe, contoursMonde } from '../modele';
import { boiteMaison } from '../modele/etat';
import { contient } from '../modele/geometrie';
import { contientCase } from '../modele/masque';
import type { Vec } from '../rendu/contrat';
import { estDebout } from './bati';
import type { Personne } from './contrat';
import { CASES_ECART, CASES_SENTIER, OUBLI_SENTIER, PASSAGES_MAX, PASSAGES_OUBLIES, ILOT_MAX, SENTIER_NET, SENTIER_VISIBLE, SOLS_HERBE, TRAJET_NET } from './donnees/sentiers';
import { coutCase, laboursDe } from './grille';
import { type Monde, grille, vue } from './monde';
import { type CasesFoulees, type EtatSentiers, HERBE_VIERGE, SENTIERS_MAX } from './sentiers-etat';
import { type ResultatTache, commander } from './taches';
import { solsEnService } from './troncons';
import { terreEn } from './terre';

/**
 * Les sentiers que les gens tracent dans l'herbe, sans la neige (`pistes.ts` garde celle-là). On compte les passages par case de 1 m, le jour ; la
 * nuit, une seule fois, ils s'ajoutent à l'herbe foulée, qui repousse. Rien d'autre ne se met à jour en marchant : ni la grille, ni les trajets, ni le
 * dessin. Le reste du jeu n'appelle ces fonctions que si `simulation.sentiers` est là. État et relecture : `sentiers-etat.ts`. Ce que l'écran voit :
 * `facades/sentiers.ts`.
 */

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés. */
export const activerSentiers = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.sentiers ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: 'L’herbe ne se foule pas encore ici.' };
    m.sim.sentiers = HERBE_VIERGE;
    return undefined;
  });

const HERBE: ReadonlySet<number> = new Set(SOLS_HERBE.map((s) => SOLS.indexOf(s)));

/** Où se trouve chaque case dans une liste. Elle suit la liste d'une minute à l'autre : on vérifie toujours ce qu'elle dit. */
const places = new WeakMap<CasesFoulees, Map<number, number>>();
function placesDe(l: CasesFoulees): Map<number, number> {
  let r = places.get(l);
  if (!r) places.set(l, (r = new Map(Array.from({ length: l.length / 2 }, (_, i) => [l[2 * i]!, 2 * i]))));
  return r;
}
const passages = (l: CasesFoulees, k: number): number => { const i = placesDe(l).get(k); return i === undefined ? 0 : l[i + 1]!; };
/** La liste du jour que ce calcul a déjà recopiée : la sienne, il peut y ajouter sans toucher l'état reçu. */
const enCours = new WeakMap<Monde, number[]>();
function compter(m: Monde, k: number): void {
  const s = m.sim.sentiers!;
  let l = enCours.get(m);
  if (!l || l !== s.jour) {
    l = [...s.jour];
    enCours.set(m, l);
    m.sim.sentiers = { cases: s.cases, jour: l };
  }
  const ou = placesDe(l);
  const i = ou.get(k);
  if (i !== undefined) l[i + 1]!++;
  else if (l.length < 2 * SENTIERS_MAX) {
    ou.set(k, l.length);
    l.push(k, 1);
  }
}

/**
 * Il vient d'avancer d'un point à l'autre (`marcher`, `gens.ts`) : compte le passage dans `jour`, jamais dans `cases`. Une case par mètre, là où le
 * trait croise le milieu d'une rangée : le compte ne dépend pas du découpage en minutes. À un pas près, on met les pieds dans les traces des
 * autres : sans cela, dix trajets presque pareils ne feraient jamais un sentier. Ni bête, ni charrette, ni celui qui les mène.
 */
export function fouler(m: Monde, p: Personne, avant: Vec, ici: Vec): void {
  if (p.mene || p.etal) return;
  const [dx, dy] = [ici.x - avant.x, ici.y - avant.y];
  const couche = Math.abs(dx) >= Math.abs(dy);
  const [u0, u1, v0, dv] = couche ? [avant.x - 0.5, ici.x - 0.5, avant.y, dy] : [avant.y - 0.5, ici.y - 0.5, avant.x, dx];
  if (u0 === u1) return;
  const pas = u1 > u0 ? 1 : -1;
  const { cote, sols } = carteDe(m.etat)!;
  const cle = (n: number, v: number): number => {
    const [x, y] = couche ? [n, v] : [v, n];
    return x >= 0 && y >= 0 && x < cote && y < cote && HERBE.has(sols[y * cote + x]!) ? y * cote + x : -1;
  };
  for (let n = pas > 0 ? Math.floor(u0) + 1 : Math.ceil(u0) - 1; pas > 0 ? n <= u1 : n >= u1; n += pas) {
    const v = Math.floor(v0 + (dv * (n - u0)) / (u1 - u0));
    const ici = cle(n, v);
    if (ici < 0) continue;
    const { cases, jour } = m.sim.sentiers!;
    const deja = (k: number): number => (k < 0 ? 0 : passages(cases, k) + passages(jour, k));
    const [a, b] = [cle(n, v - 1), cle(n, v + 1)];
    const mieux = deja(a) >= deja(b) ? a : b;
    compter(m, deja(mieux) > deja(ici) ? mieux : ici);
  }
}

/** Les cases sous un toit, mur ou halle : l'herbe n'y est plus. */
function sousLesToits(etat: EtatJeu, cote: number): Set<number> {
  const r = new Set<number>();
  for (const h of batis(etat)) {
    if (!estDebout(etat, h)) continue;
    const b = boiteMaison(h);
    const contours = contoursMonde(h);
    for (let y = Math.floor(b.y0); y <= b.y1; y++) for (let x = Math.floor(b.x0); x <= b.x1; x++) if (contours.some((c) => contient(c, { x: x + 0.5, y: y + 0.5 }))) r.add(y * cote + x);
  }
  return r;
}
const arrondi = (n: number): number => Math.round(n * 100) / 100;
/** Une fois par nuit (`temps.ts`) : `jour` passe dans `cases`, et l'herbe repousse un peu partout. */
export function vieillirSentiers(m: Monde): void {
  const { cases, jour } = m.sim.sentiers!;
  if (!cases.length && !jour.length) return;
  const { cote, sols } = carteDe(m.etat)!;
  const n = new Map<number, number>();
  for (let i = 0; i < cases.length; i += 2) n.set(cases[i]!, cases[i + 1]! * OUBLI_SENTIER);
  for (let i = 0; i < jour.length; i += 2) n.set(jour[i]!, (n.get(jour[i]!) ?? 0) + jour[i + 1]!);
  const g = grille(m);
  const toits = sousLesToits(vue(m), cote);
  const nue = herbeANu(vue(m));
  let reste = [...n].filter(([k, q]) => q >= PASSAGES_OUBLIES && k < sols.length && !toits.has(k) && nue((k % cote) + 0.5, Math.floor(k / cote) + 0.5) > 0 && coutCase(g, k % cote, Math.floor(k / cote)) > 0);
  // Trop de cases : les moins foulées s'oublient d'abord.
  if (reste.length > SENTIERS_MAX) reste = reste.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, SENTIERS_MAX);
  reste.sort((a, b) => a[0] - b[0]);
  const sentiers: EtatSentiers = { cases: reste.flatMap(([k, q]) => [k, arrondi(Math.min(PASSAGES_MAX, q))]), jour: [] };
  m.sim.sentiers = sentiers;
  // La grille des chemins lit l'état : elle le sait dès cette minute.
  m.etat = { ...m.etat, simulation: { ...m.etat.simulation!, sentiers } };
}

/** 1 là où l'herbe est à nu (plaine, coteau), 0 ailleurs : sol peint, champ, eau, terre creusée, sous-bois. Pour le compte de la nuit et pour le dessin. */
export function herbeANu(etat: EtatJeu): (x: number, y: number) => 0 | 1 {
  const { cote, sols } = carteDe(etat)!;
  const champs = new Set(laboursDe(etat.simulation?.parcelles).parcelles.flatMap((p) => p.cases.map((c) => c.y * cote + c.x)));
  const peints = solsEnService(etat);
  return (x, y) => {
    const [cx, cy] = [Math.floor(x), Math.floor(y)];
    if (cx < 0 || cy < 0 || cx >= cote || cy >= cote || !HERBE.has(sols[cy * cote + cx]!) || champs.has(cy * cote + cx)) return 0;
    const [u, v] = [Math.floor(x / COTE_DALLE), Math.floor(y / COTE_DALLE)];
    return peints.some((d) => contientCase(d.cases, u, v)) || terreEn(etat, { x: cx, y: cy }) ? 0 : 1;
  };
}

/** Lue par `lireSentiers` (`lectures.ts`) : le même objet tant que rien n'a changé. */
export const vueSentiers = (m: Monde): EtatSentiers | null => m.sim.sentiers ?? null;

// ───────────── Pour le dessin ─────────────

/** Un sentier à peindre : une ligne qui suit les cases, et les passages en chacun de ses points. */
export interface SentierTrace {
  readonly graine: number;
  readonly chemin: readonly Vec[];
  readonly passages: readonly number[];
  /** Ses deux bouts se jettent-ils dans un autre sentier ? Sinon, il se perd dans l'herbe. */
  readonly joints: readonly [boolean, boolean];
}
const AUCUN: readonly SentierTrace[] = [];
const traces = new WeakMap<CasesFoulees, readonly SentierTrace[]>();
/** Les huit voisines d'une case, en tournant. */
const TOUR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
/** Les sentiers dans l'herbe, en lignes. La même liste tant que la nuit n'est pas passée ; vide, réglage éteint. */
export function sentiersHerbe(etat: EtatJeu): readonly SentierTrace[] {
  const cases = etat.simulation?.sentiers?.cases;
  if (!cases?.length) return AUCUN;
  let r = traces.get(cases);
  if (!r) traces.set(cases, (r = enLignes(cases, carteDe(etat)!.cote)));
  return r;
}
/** On compte les pas case par case, et ils en sautent : un même trajet laisse des trous. On les referme, aussi foulés que le moins foulé des deux bords. */
function relier(n: Map<number, number>, cote: number): void {
  const forts = [...n].filter(([, q]) => q >= TRAJET_NET);
  const ajouts: [number, number][] = [];
  for (const [k, q] of forts) for (let dy = 0; dy <= 3; dy++) for (let dx = dy ? -3 : 2; dx <= 3; dx++) {
    const d = Math.max(Math.abs(dx), dy);
    const x = k % cote;
    const autre = d < 2 || x + dx < 0 || x + dx >= cote ? 0 : (n.get(k + dy * cote + dx) ?? 0);
    if (autre >= TRAJET_NET) for (let i = 1; i < d; i++) ajouts.push([k + Math.round((dy * i) / d) * cote + Math.round((dx * i) / d), Math.min(q, autre)]);
  }
  for (const [k, q] of ajouts) n.set(k, Math.max(n.get(k) ?? 0, q));
}
/** Deux trajets presque pareils laissent un petit îlot d'herbe entre eux : il est foulé lui aussi. */
function comblerIlots(n: Map<number, number>, cote: number): void {
  const vus = new Set<number>();
  for (const k of [...n.keys()]) for (const d of [1, -1, cote, -cote]) {
    if (n.has(k + d) || vus.has(k + d)) continue;
    const ilot = new Set([k + d]);
    let ferme = true;
    for (const q of ilot) for (const e of [1, -1, cote, -cote]) if (!n.has(q + e) && ilot.size <= ILOT_MAX) ilot.add(q + e);
    if (ilot.size > ILOT_MAX) ferme = false;
    for (const q of ilot) vus.add(q);
    if (ferme) {
      const bord = Math.min(...[...ilot].flatMap((q) => [1, -1, cote, -cote].flatMap((e) => (ilot.has(q + e) ? [] : [n.get(q + e) ?? SENTIER_VISIBLE]))));
      for (const q of ilot) n.set(q, bord - 0.01);
    }
  }
}
/** Ne garde qu'une case de large : les moins foulées s'effacent d'abord, sans jamais couper un sentier ni raccourcir un bout. Rend ce que l'on voit de chacune : deux pistes côte à côte n'en font qu'une, aussi marquée que la plus marquée des deux. */
function amincir(n: Map<number, number>, cote: number): Map<number, number> {
  const vu = new Map(n);
  const pas = TOUR.map(([dx, dy]) => dy * cote + dx);
  const v: boolean[] = [];
  // D'abord toutes les cases ; ensuite, celles dont une voisine vient de partir.
  for (let reste = new Set(n.keys()); reste.size; ) {
    // La moins foulée au bout de la file.
    const file = [...reste].filter((k) => n.has(k)).sort((a, b) => n.get(b)! - n.get(a)! || b - a);
    reste = new Set();
    for (let k = file.pop(); k !== undefined; k = file.pop()) {
      const poids = n.get(k);
      if (poids === undefined) continue;
      let nb = 0;
      for (let i = 0; i < 8; i++) if ((v[i] = n.has(k + pas[i]!))) nb++;
      if (nb < 2) continue;
      // Combien de morceaux séparés laisserait-elle autour d'elle ? Une case droite à côté d'une case en biais les relie.
      let morceaux = 0;
      for (let i = 0; i < 8; i += 2) if (!v[i] && (v[i + 1] || v[(i + 2) % 8])) morceaux++;
      if (morceaux !== 1) continue;
      n.delete(k);
      const marque = vu.get(k)!;
      for (let i = 0; i < 8; i++) {
        if (!v[i]) continue;
        const q = k + pas[i]!;
        if (marque > vu.get(q)!) vu.set(q, marque);
        // On regarde aussitôt les moins foulées autour d'elle : de deux chemins, c'est le plus faible qui s'efface en entier.
        if (n.get(q)! <= poids) file.push(q);
        else reste.add(q);
      }
    }
  }
  return vu;
}
function enLignes(cases: CasesFoulees, cote: number): SentierTrace[] {
  // Un peu avant le premier seuil : le sentier s'y perd en douceur.
  const n = new Map<number, number>();
  for (let i = 0; i < cases.length; i += 2) if (cases[i + 1]! >= SENTIER_VISIBLE) n.set(cases[i]!, cases[i + 1]!);
  relier(n, cote);
  comblerIlots(n, cote);
  const vu = amincir(n, cote);
  // En biais, seulement si aucun des deux côtés ne relie déjà les deux cases.
  const liens = new Map([...n.keys()].map((k) => [k, TOUR.flatMap(([dx, dy]) => (n.has(k + dy * cote + dx) && !(dx && dy && (n.has(k + dx) || n.has(k + dy * cote))) ? [k + dy * cote + dx] : []))]));
  const vus = new Set<string>();
  const cle = (a: number, b: number): string => (a < b ? `${a}/${b}` : `${b}/${a}`);
  const cap = (a: number, b: number): number => Math.atan2(Math.floor(b / cote) - Math.floor(a / cote), (b % cote) - (a % cote));
  /** À un croisement, on suit le plus foulé, tout droit si l'on peut : il reste d'un seul tenant, les autres s'y jettent. */
  const allonger = (l: number[]): void => {
    for (;;) {
      const k = l[l.length - 1]!;
      const vient = cap(l[Math.max(0, l.length - 4)]!, k);
      const suite = liens.get(k)!.filter((v) => !vus.has(cle(k, v))).map((v) => ({ v, droit: Math.cos(cap(k, v) - vient), suit: Math.min(1, n.get(v)! / n.get(k)!) })).filter((x) => x.droit > (liens.get(k)!.length > 2 ? 0 : -1)).sort((a, b) => b.droit + b.suit - a.droit - a.suit || a.v - b.v)[0];
      if (!suite) return;
      vus.add(cle(k, suite.v));
      l.push(suite.v);
    }
  };
  const res: SentierTrace[] = [];
  const pris = new Set<number>();
  for (const [k] of [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])) for (const v of [...liens.get(k)!].sort((a, b) => n.get(b)! - n.get(a)! || a - b)) {
    if (vus.has(cle(k, v))) continue;
    vus.add(cle(k, v));
    const l = [k, v];
    allonger(l);
    l.reverse();
    allonger(l);
    // Un petit bout qui sort d'un sentier et ne va nulle part : des pas de côté, pas un sentier.
    const [debut, fin] = [l[0]!, l[l.length - 1]!];
    const [seulD, seulF] = [debut, fin].map((q) => liens.get(q)!.length < 2) as [boolean, boolean];
    if ((seulD && seulF && l.length < CASES_SENTIER) || (l.length <= CASES_ECART && seulD !== seulF)) continue;
    const passages = l.map((q) => vu.get(q)!);
    if (Math.max(...passages) < SENTIER_NET) continue;
    // Là où il se jette dans un autre, il garde sa largeur à lui.
    if (pris.has(debut)) passages.fill(Math.min(passages[0]!, passages[2] ?? passages[1]!), 0, 2);
    if (pris.has(fin)) passages.fill(Math.min(passages.at(-1)!, passages.at(-3) ?? passages.at(-2)!), -2);
    for (const q of l) pris.add(q);
    res.push({ graine: 1 + (Math.min(l[0]!, l[l.length - 1]!) % 9973), chemin: adoucir(l.map((q) => ({ x: (q % cote) + 0.5, y: Math.floor(q / cote) + 0.5 }))), passages, joints: [!seulD, !seulF] });
  }
  return res.map((t, i) => rejoindre(t, res.filter((_, j) => j !== i)));
}
/** Un chemin adouci s'écarte de ses cases : celui qui s'y jetait s'arrêterait à côté. On mène son bout jusqu'à lui ; s'il n'est plus là, le bout se perd. */
function rejoindre(t: SentierTrace, autres: readonly SentierTrace[]): SentierTrace {
  const [chemin, passages, joints]: [Vec[], number[], [boolean, boolean]] = [[...t.chemin], [...t.passages], [...t.joints]];
  for (const bout of [0, 1] as const) {
    if (!joints[bout]) continue;
    const p = bout ? chemin[chemin.length - 1]! : chemin[0]!;
    let [mieux, d]: [Vec | null, number] = [null, JONCTION];
    for (const { chemin: c } of autres) for (let i = 1; i < c.length; i++) {
      const [a, b] = [c[i - 1]!, c[i]!];
      if (Math.abs(a.x - p.x) > PROCHE || Math.abs(a.y - p.y) > PROCHE) continue;
      const [ux, uy] = [b.x - a.x, b.y - a.y];
      const k = Math.max(0, Math.min(1, ((p.x - a.x) * ux + (p.y - a.y) * uy) / (ux * ux + uy * uy || 1)));
      const q = { x: a.x + k * ux, y: a.y + k * uy };
      const l = Math.hypot(q.x - p.x, q.y - p.y);
      if (l < d) [mieux, d] = [q, l];
    }
    if (!mieux) joints[bout] = false;
    else if (d > 0.05) {
      const ajout = d > 1 ? [{ x: (p.x + mieux.x) / 2, y: (p.y + mieux.y) / 2 }, mieux] : [mieux];
      const q = bout ? passages[passages.length - 1]! : passages[0]!;
      if (bout) {
        chemin.push(...ajout);
        passages.push(...ajout.map(() => q));
      } else {
        chemin.unshift(...ajout.reverse());
        passages.unshift(...ajout.map(() => q));
      }
    }
  }
  return { ...t, chemin, passages, joints };
}
/** Jusqu'où un bout cherche le sentier où il se jette (m). */
const JONCTION = 2.4;
/** Un segment plus loin que cela n'est pas à portée. */
const PROCHE = JONCTION + 2;
/** Les cases vont en escalier ; les pieds, non. Les deux bouts ne bougent pas. */
function adoucir(l: readonly Vec[]): Vec[] {
  let r = [...l];
  for (let n = 0; n < 5; n++) r = r.map((p, i) => (i && i < r.length - 1 ? { x: (r[i - 1]!.x + 2 * p.x + r[i + 1]!.x) / 4, y: (r[i - 1]!.y + 2 * p.y + r[i + 1]!.y) / 4 } : p));
  return r;
}
