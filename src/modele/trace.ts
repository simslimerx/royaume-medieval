import type { Vec } from '../rendu/contrat';
import { aire, boite, croix, distance, estPoint, moins, projeter, scalaire } from './geometrie';

/** Nettoyage d'un tracé au doigt : le tremblement disparaît, les coins francs restent, les points s'espacent. */

const PAS = 0.1; // rééchantillonnage de travail (m)
const BRAS = 5; // on mesure le virage 0,5 m avant et après chaque point
const COIN = 0.75; // radians : au-delà, c'est un coin voulu
const DROIT = 0.11; // une portion qui s'écarte moins que cela de sa corde est une ligne droite (m)
export const PAS_COURBE = 0.45; // écart entre deux points d'une courbe (m)
/** Surface minimale entourée par un tracé fermé (m²). */
export const SURFACE_BOUCLE = 0.5;
const RETOUR = 0.3; // un retour à moins de cela de l'aller se confond avec lui (m)
/** Longueur minimale d'un tracé (m). */
export const LONGUEUR_TRACE_MIN = 0.6;

export const longueurTrace = (pts: readonly Vec[], ferme = false): number =>
  pts.reduce((s, p, i) => s + (i ? distance(pts[i - 1]!, p) : 0), 0) + (ferme && pts.length > 1 ? distance(pts[0]!, pts[pts.length - 1]!) : 0);

/** `n + 1` points à distance égale le long d'une ligne brisée. */
function repartir(pts: readonly Vec[], n: number): Vec[] {
  const total = longueurTrace(pts);
  const res = [pts[0]!];
  let i = 1;
  let fait = 0;
  for (let k = 1; k < n; k++) {
    const but = (total * k) / n;
    while (i < pts.length - 1 && fait + distance(pts[i - 1]!, pts[i]!) < but) fait += distance(pts[i - 1]!, pts[i++]!);
    const l = distance(pts[i - 1]!, pts[i]!);
    const t = l > 0 ? (but - fait) / l : 0;
    res.push({ x: pts[i - 1]!.x + (pts[i]!.x - pts[i - 1]!.x) * t, y: pts[i - 1]!.y + (pts[i]!.y - pts[i - 1]!.y) * t });
  }
  res.push(pts[pts.length - 1]!);
  return res;
}

/** Indices des coins francs : virage fort, et le plus fort des environs. */
function coins(pts: readonly Vec[], boucle: boolean): number[] {
  const n = pts.length;
  const en = (i: number): Vec => pts[((i % n) + n) % n]!;
  const virage = pts.map((p, i) => {
    if (!boucle && (i < 2 || i > n - 3)) return 0;
    const bras = boucle ? BRAS : Math.min(BRAS, i, n - 1 - i);
    const u = moins(p, en(i - bras));
    const v = moins(en(i + bras), p);
    return Math.abs(Math.atan2(croix(u, v), scalaire(u, v)));
  });
  const res: number[] = [];
  virage.forEach((a, i) => {
    if (a < COIN) return;
    for (let d = 1; d <= BRAS; d++) {
      const [avant, apres] = boucle ? [virage[(i - d + n) % n]!, virage[(i + d) % n]!] : [virage[i - d] ?? 0, virage[i + d] ?? 0];
      if (avant >= a || apres > a) return;
    }
    // Un arrondi serré tourne partout ; un coin tourne d'un coup : presque tout le virage tient en 0,3 m.
    const u = moins(en(i - 2), en(i - BRAS));
    const v = moins(en(i + BRAS), en(i + 2));
    const total = Math.abs(Math.atan2(croix(u, v), scalaire(u, v)));
    if (boucle || (i >= BRAS && i < n - BRAS)) if (total < a * 0.75) return;
    res.push(i);
  });
  return res;
}

/** Moyenne glissante, bouts fixes (ou en boucle). */
function adoucir(pts: Vec[], boucle: boolean, passes = 6): Vec[] {
  const n = pts.length;
  let res = pts;
  for (let k = 0; k < passes; k++) {
    const p = res;
    res = p.map((c, i) => {
      if (!boucle && (i === 0 || i === n - 1)) return c;
      const a = p[(i - 1 + n) % n]!;
      const b = p[(i + 1) % n]!;
      return { x: (a.x + 2 * c.x + b.x) / 4, y: (a.y + 2 * c.y + b.y) / 4 };
    });
  }
  return res;
}

/** Retire les points inutiles (Douglas-Peucker) : 1,5 cm d'écart au plus, les courbes gardent assez de points pour rester douces. */
function alleger(pts: Vec[], ecart = 0.015): Vec[] {
  let pire = 0;
  let k = 0;
  const [a, b] = [pts[0]!, pts[pts.length - 1]!];
  for (let i = 1; i < pts.length - 1; i++) {
    const { d } = projeter(pts[i]!, a, b);
    if (d > pire) [pire, k] = [d, i];
  }
  return pire <= ecart ? [a, b] : [...alleger(pts.slice(0, k + 1)).slice(0, -1), ...alleger(pts.slice(k))];
}

/** Portion sans coin : deux points si elle est droite, sinon une courbe douce à points espacés. */
function portion(pts: Vec[]): Vec[] {
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  if (distance(a, b) > 0.05 && pts.every((p) => projeter(p, a, b).d < DROIT)) return [a, b];
  const doux = adoucir(pts, false);
  return alleger(repartir(doux, Math.max(2, Math.round(longueurTrace(doux) / PAS_COURBE))));
}

/** Les deux points les plus éloignés d'un petit gribouillis, dans l'ordre du geste. */
function extremes(pts: readonly Vec[]): Vec[] {
  let res = [pts[0]!, pts[pts.length - 1]!];
  let loin = -1;
  const pas = Math.max(1, Math.floor(pts.length / 200));
  for (let i = 0; i < pts.length; i += pas) for (let j = i + 1; j < pts.length; j += pas) if (distance(pts[i]!, pts[j]!) > loin) [loin, res] = [distance(pts[i]!, pts[j]!), [pts[i]!, pts[j]!]];
  return res;
}

/** Un doigt qui revient sur ses pas ne trace pas deux clôtures l'une sur l'autre : on ne garde que l'aller. */
function sansRetour(pts: Vec[]): Vec[] {
  const loin = pts.reduce((k, p, i) => (distance(p, pts[0]!) > distance(pts[k]!, pts[0]!) ? i : k), 0);
  const virages = pts.flatMap((p, i) => {
    if (i < BRAS || i >= pts.length - BRAS) return [];
    const u = moins(p, pts[i - BRAS]!);
    const v = moins(pts[i + BRAS]!, p);
    return Math.abs(Math.atan2(croix(u, v), scalaire(u, v))) > 2.4 ? [i] : [];
  });
  for (const k of [loin, ...virages].sort((a, b) => a - b)) {
    if (k < BRAS || k >= pts.length - BRAS) continue;
    const aller = pts.slice(0, k + 1);
    if (pts.slice(k + 1).every((p) => aller.some((q) => distance(p, q) < RETOUR))) return aller;
  }
  return pts;
}

/**
 * Lisse et simplifie les points bruts du doigt.
 * `ferme` : vrai ou faux impose le choix ; absent, le tracé se ferme si son dernier point revient à moins de `rayonFermeture` du premier.
 */
export function lisserTrace(bruts: readonly Vec[], options: { ferme?: boolean; rayonFermeture?: number } = {}): { trace: Vec[]; ferme: boolean } {
  const pts = bruts.filter(estPoint).filter((p, i, t) => i === 0 || distance(p, t[i - 1]!) > 0.01).map((p) => ({ x: p.x, y: p.y }));
  if (pts.length < 2) return { trace: pts, ferme: false };
  const debut = pts[0]!;
  const fin = pts[pts.length - 1]!;
  const long = longueurTrace(pts);
  const rayon = options.rayonFermeture ?? 0.6;
  const loin = Math.max(...pts.map((p) => distance(p, debut)));
  // Une boucle entoure une vraie surface : un aller-retour ou un gribouillis n'en est pas une.
  const surface = Math.abs(aire(pts));
  const entoure = surface >= SURFACE_BOUCLE && surface >= 0.01 * (long + distance(debut, fin)) ** 2;
  const ferme = entoure && pts.length > 2 && loin > 0.5 && (options.ferme ?? (distance(debut, fin) <= rayon && long > Math.max(2, 3 * rayon)));
  if (!ferme) {
    const b = boite(pts);
    if (Math.max(b.x1 - b.x0, b.y1 - b.y0) < 1) return { trace: extremes(pts), ferme: false };
    const p = sansRetour(repartir(pts, Math.max(2, Math.round(long / PAS))));
    const bornes = [0, ...coins(p, false), p.length - 1];
    const trace = bornes.slice(1).flatMap((b, k) => portion(p.slice(bornes[k]!, b + 1)).slice(k ? 1 : 0));
    return { trace, ferme: false };
  }
  const boucle = distance(debut, fin) > 0.01 ? [...pts, debut] : pts;
  const p = repartir(boucle, Math.max(8, Math.round(longueurTrace(boucle) / PAS))).slice(0, -1);
  const angles = coins(p, true);
  if (!angles.length) {
    const doux = adoucir(p, true);
    return { trace: alleger(repartir([...doux, doux[0]!], Math.max(6, Math.round(longueurTrace(doux, true) / PAS_COURBE)))).slice(0, -1), ferme: true };
  }
  const tourne = [...p.slice(angles[0]), ...p.slice(0, angles[0]), p[angles[0]!]!];
  const bornes = [...angles.map((i) => i - angles[0]!), tourne.length - 1];
  const trace = bornes.slice(1).flatMap((b, k) => portion(tourne.slice(bornes[k]!, b + 1)).slice(0, -1));
  return { trace, ferme: trace.length > 2 };
}
