import type { EtatJeu, Portail, TracePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { solDehorsEn } from './dallage';
import { type Numeros, numeros } from './etat';
import { boite, croiser, distance, fois, moins, plus, projeter, versMonde } from './geometrie';
import { batisAutour, tracesAutour } from './index-spatial';
import { poserSurMur } from './ouvertures-murs';
import { estEnMurs, placerOuvertures } from './plan';
import { acceptePortail, bornerLargeur, couvrir, longueurLigne, placerPortail } from './portails';
import { PROPRIETAIRE_JOUEUR, proprietaireDe } from './portes';
import { segmentsTrace } from './regles';

/** Un chemin et ce qui le barre : un portail dans une clôture ou une haie, un passage libre dans un muret. Peu importe qui est venu le premier. */

/** Un chemin a moins que cela d'un bord à l'autre, mesuré le long de la clôture (m) ; plus large, c'est une cour. */
export const CHEMIN_MAX = 4.5;
const PAS = 0.1;
/** Il faut du sol peint à cette distance de chaque côté (m) : une clôture qui longe le bord d'une cour n'en a que d'un. */
const DE_PART_ET_D_AUTRE = 1;
/** Un doigt qui longe une clôture en tremblant ne la traverse pas : il faut s'en éloigner d'autant de chaque côté (m). */
const FRANCHIR = 0.6;

type Ligne = Pick<TracePose, 'trace' | 'ferme'>;
/** Chemins peints dehors que cette ligne traverse d'un bord à l'autre : de `x` à `y`, en mètres depuis son départ. */
export function cheminsTraverses(etat: EtatJeu, ligne: Ligne, depuis = 0, max = CHEMIN_MAX): { x: number; y: number }[] {
  if (!etat.dallages) return [];
  const points: { s: number; peint: boolean; traverse: boolean }[] = [];
  let fait = 0;
  for (const [a, b] of segmentsTrace(ligne)) {
    const l = distance(a, b);
    if (l < 1e-6) continue;
    const [u, v] = [(b.x - a.x) / l, (b.y - a.y) / l];
    const pas = Math.ceil(l / PAS);
    for (let i = points.length ? 1 : 0; i <= pas; i++) {
      const d = (l * i) / pas;
      const [x, y] = [a.x + u * d, a.y + v * d];
      const peint = solDehorsEn(etat, { x, y }) !== null;
      // Un chemin peut passer de biais.
      const cote = (k: number): boolean => [0, -0.5, 0.5, -1, 1, -1.5, 1.5].some((w) => solDehorsEn(etat, { x: x + u * w - v * k, y: y + v * w + u * k }) !== null);
      points.push({ s: fait + d, peint, traverse: peint && cote(DE_PART_ET_D_AUTRE) && cote(-DE_PART_ET_D_AUTRE) });
    }
    fait += l;
  }
  const res: { x: number; y: number }[] = [];
  for (let i = 0; i < points.length;) {
    if (!points[i]!.peint) { i++; continue; }
    let j = i;
    while (j + 1 < points.length && points[j + 1]!.peint) j++;
    const [x, y] = [points[i]!.s, points[j]!.s];
    // Une clôture qui commence ou finit sur le chemin ne le ferme pas.
    if (i > 0 && j < points.length - 1 && points[Math.floor((i + j) / 2)]!.traverse && y - x < max && y >= depuis) res.push({ x, y });
    i = j + 1;
  }
  return res;
}

/** Où un trait à main levée passe pour de bon de l'autre côté d'une ligne (m depuis le départ de la ligne). */
export function franchissements(trait: readonly Vec[], ligne: Ligne): number[] {
  const segments = segmentsTrace(ligne);
  const loin = (p: Vec): number => Math.min(...segments.map(([a, b]) => projeter(p, a, b).d));
  const ici: number[] = [];
  /** Entre deux croisements : jusqu'où le doigt s'est éloigné. */
  const ecarts = [trait[0] ? loin(trait[0]) : 0];
  for (let i = 1; i < trait.length; i++) {
    const [p, q] = [trait[i - 1]!, trait[i]!];
    const croises: { t: number; s: number }[] = [];
    let fait = 0;
    for (const [a, b] of segments) {
      const c = croiser(p, moins(q, p), a, moins(b, a), 1e-6);
      if (c) {
        const [x, y] = [projeter(c, p, q), projeter(c, a, b)];
        if (x.d < 1e-6 && y.d < 1e-6 && x.t > 0 && y.t < 1) croises.push({ t: x.t, s: fait + y.t * distance(a, b) });
      }
      fait += distance(a, b);
    }
    croises.sort((x, y) => x.t - y.t);
    const n = Math.max(1, Math.ceil(distance(p, q) / 0.25));
    let k = 0;
    for (let j = 1; j <= n; j++) {
      while (k < croises.length && croises[k]!.t <= j / n) { ici.push(croises[k]!.s); ecarts.push(0); k++; }
      const m = ecarts.length - 1;
      ecarts[m] = Math.max(ecarts[m]!, loin(plus(p, fois(moins(q, p), j / n))));
    }
  }
  for (let k = 0; ici.length && k < ecarts.length;) {
    if (ecarts[k]! >= FRANCHIR) { k++; continue; }
    if (k === 0) [ici.shift(), ecarts.shift()];
    else if (k === ecarts.length - 1) [ici.pop(), ecarts.pop()];
    // Allé et revenu du même côté.
    else { ici.splice(k - 1, 2); ecarts.splice(k - 1, 3, Math.max(ecarts[k - 1]!, ecarts[k + 1]!)); }
    k = 0;
  }
  return ici;
}

const percer = (t: TracePose, chemins: readonly { x: number; y: number }[], n: Numeros): { trace: TracePose; poses: string[] } => {
  const total = longueurLigne(t);
  let trace = t;
  const poses: string[] = [];
  for (const { x, y } of chemins) {
    const deja = trace.portails?.find((p) => p.ou + p.largeur / 2 > x && p.ou - p.largeur / 2 < y);
    if (deja) {
      trace = couvrir(trace, deja, x, y);
      continue;
    }
    const s = (x + y) / 2;
    const place = placerPortail(trace, s, Math.min(bornerLargeur(y - x), total));
    if (!place || Math.abs(place.s - s) > 1) continue;
    const p: Portail = { id: n.id('portail'), ou: place.s, largeur: place.largeur, modele: 0 };
    trace = { ...trace, portails: [...(trace.portails ?? []), p] };
    poses.push(p.id);
  }
  return { trace, poses };
};
/**
 * La clôture qu'on pose, avec un portail à chaque chemin peint qu'elle traverse d'un bord à l'autre. `depuis` : on ne regarde que ce qui
 * vient d'être tracé, à partir de ces mètres, pour ne pas remettre ailleurs un portail que le joueur a ôté.
 */
export function ouvrirSurChemins(etat: EtatJeu, t: TracePose, n: Numeros, depuis = 0): { trace: TracePose; poses: number } {
  if (!acceptePortail(t.type)) return { trace: t, poses: 0 };
  const r = percer(t, cheminsTraverses(etat, t, depuis), n);
  return { trace: r.trace, poses: r.poses.length };
}
/** Un chemin vient d'être peint au doigt : un portail dans chaque clôture qu'il traverse pour de bon. */
export function ouvrirAuDoigt(etat: EtatJeu, trait: readonly Vec[], largeur: number): { etat: EtatJeu; portails: string[] } {
  const n = numeros(etat);
  const portails: string[] = [];
  const changes = new Map<string, TracePose>();
  for (const t of tracesAutour(etat, boite(trait))) {
    if (!acceptePortail(t.type)) continue;
    const ici = franchissements(trait, t);
    if (!ici.length) continue;
    const r = percer(t, aLaTraversee(etat, t, ici, largeur), n);
    portails.push(...r.poses);
    if (r.trace !== t) changes.set(t.id, r.trace);
  }
  return changes.size ? { etat: { ...etat, traces: etat.traces.map((t) => changes.get(t.id) ?? t), compteur: n.compteur }, portails } : { etat, portails };
}
/** Un pinceau large qui passe de biais couvre plus de clôture que sa largeur. */
const aLaTraversee = (etat: EtatJeu, ligne: Ligne, ici: readonly number[], largeur: number): { x: number; y: number }[] =>
  cheminsTraverses(etat, ligne, 0, Math.max(CHEMIN_MAX, 0.5 + 1.5 * largeur)).filter(({ x, y }) => ici.some((s) => s > x - 0.3 && s < y + 0.3));

// ───────────────────────────── Murets ─────────────────────────────

interface Muret {
  maisonId: string;
  murId: string;
  ligne: Ligne;
  a: Vec;
  b: Vec;
}
const muretsPres = (etat: EtatJeu, points: readonly Vec[]): Muret[] => batisAutour(etat, boite(points), 0.5).flatMap((m) => {
  if (!estEnMurs(m) || proprietaireDe(m) !== PROPRIETAIRE_JOUEUR) return [];
  const coins = new Map(m.coins.map((c) => [c.id, versMonde(m, c)]));
  return m.murs.filter((x) => x.genre === 'muret').map((x) => { const [a, b] = [coins.get(x.a)!, coins.get(x.b)!]; return { maisonId: m.id, murId: x.id, ligne: { trace: [a, b], ferme: false }, a, b }; });
});
/** Une porte ou un passage est-il déjà là ? */
const dejaOuvert = (etat: EtatJeu, x: Muret, de: number, a: number): boolean => {
  const m = batisAutour(etat, boite([x.a, x.b]), 0.5).find((y) => y.id === x.maisonId);
  return !!m && placerOuvertures(m).some((o) => { if (o.ouverture.murId !== x.murId) return false; const s = distance(versMonde(m, o.centre), x.a); return s + o.largeur / 2 > de && s - o.largeur / 2 < a; });
};
function percerMuret(etat: EtatJeu, x: Muret, de: number, a: number): EtatJeu | null {
  if (dejaOuvert(etat, x, de, a)) return null;
  const s = (de + a) / 2;
  const ou = plus(x.a, fois(moins(x.b, x.a), s / distance(x.a, x.b)));
  // Seulement ce mur-là : à côté, le passage ne donnerait pas sur le chemin.
  const r = poserSurMur(etat, { type: 'porte', libre: true, maisonId: x.maisonId, murId: x.murId, ou, largeur: a - de }, [x.murId]);
  return r.ok ? r.etat : null;
}
/** Un chemin peint par `trait` : un passage libre dans chaque muret qu'il traverse. `droit` : tracé de point en point. */
export function ouvrirMurets(etat: EtatJeu, trait: readonly Vec[], largeur: number, droit: boolean): { etat: EtatJeu; passages: number } {
  let suite = etat;
  let passages = 0;
  for (const x of muretsPres(etat, trait)) {
    const ici = droit ? croisementsDroits(trait, x.ligne) : franchissements(trait, x.ligne);
    if (!ici.length) continue;
    for (const c of aLaTraversee(suite, x.ligne, ici, largeur)) {
      const e = percerMuret(suite, x, c.x, c.y);
      if (e) [suite, passages] = [e, passages + 1];
    }
  }
  return { etat: suite, passages };
}
const croisementsDroits = (trait: readonly Vec[], ligne: Ligne): number[] => {
  const [a, b] = ligne.trace as [Vec, Vec];
  return trait.slice(1).flatMap((q, i) => {
    const p = trait[i]!;
    const c = croiser(p, moins(q, p), a, moins(b, a), 1e-6);
    return c && projeter(c, p, q).d < 1e-6 && projeter(c, a, b).d < 1e-6 ? [distance(a, c)] : [];
  });
};
/** Un muret vient d'être bâti sur `trait` : un passage libre à chaque chemin peint qu'il barrerait. */
export function passagesDuMuret(etat: EtatJeu, trait: readonly [Vec, Vec]): { etat: EtatJeu; passages: number } {
  if (!etat.dallages) return { etat, passages: 0 };
  let suite = etat;
  let passages = 0;
  for (const x of muretsPres(etat, trait)) {
    if (Math.max(...[x.a, x.b].map((p) => projeter(p, ...trait).d)) > 0.1) continue;
    for (const c of cheminsTraverses(suite, x.ligne)) {
      const e = percerMuret(suite, x, c.x, c.y);
      if (e) [suite, passages] = [e, passages + 1];
    }
  }
  return { etat: suite, passages };
}
export const direPassages = (n: number): string | undefined => (n > 1 ? `${n} passages sont ouverts dans le muret, pour le chemin.` : n ? 'Un passage est ouvert dans le muret, pour le chemin.' : undefined);
