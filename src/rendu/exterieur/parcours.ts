import type { Vec } from '../contrat';

/** Géométrie des tracés : coins, points réguliers, repère qui suit la ligne. */

export interface Repere extends Vec {
  /** Direction de la ligne. */
  angle: number;
}

/** Portion de tracé sans coin franc. */
export interface Troncon {
  longueur: number;
  /** Position à l'abscisse `s` (m), décalée de `d` (m) vers la droite de la marche. */
  point(s: number, d?: number): Vec;
  angle(s: number): number;
}

const COIN = 0.5; // radians : au-delà, la ligne tourne « franchement »

const ecart = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Coupe un tracé à chaque coin franc. Un tracé fermé sans coin donne une seule boucle. */
export function troncons(trace: readonly Vec[], ferme: boolean): Troncon[] {
  let pts = [...trace];
  if (ferme) {
    // Commencer sur un coin, s'il y en a un, pour ne pas couper une ligne droite.
    const n = pts.length;
    const cap = (i: number): number => Math.atan2(pts[(i + 1) % n]!.y - pts[i % n]!.y, pts[(i + 1) % n]!.x - pts[i % n]!.x);
    const k = Math.max(0, pts.findIndex((_, i) => Math.abs(ecart(cap(i + n - 1), cap(i))) > COIN));
    pts = [...pts.slice(k), ...pts.slice(0, k + 1)];
  }
  const res: Troncon[] = [];
  let debut = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]!;
    const a = pts[i - 1]!;
    const b = pts[i + 1];
    if (!b || Math.abs(ecart(Math.atan2(p.y - a.y, p.x - a.x), Math.atan2(b.y - p.y, b.x - p.x))) > COIN) {
      res.push(creerTroncon(pts.slice(debut, i + 1)));
      debut = i;
    }
  }
  return res;
}

function creerTroncon(pts: readonly Vec[]): Troncon {
  const cumul = [0];
  const caps: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i]!.x - pts[i - 1]!.x;
    const dy = pts[i]!.y - pts[i - 1]!.y;
    cumul.push(cumul[i - 1]! + Math.hypot(dx, dy));
    caps.push(Math.atan2(dy, dx));
  }
  const longueur = cumul[cumul.length - 1]!;
  const segment = (s: number): number => {
    let i = 0;
    while (i < caps.length - 1 && cumul[i + 1]! < s) i++;
    return i;
  };
  /** Direction lissée d'un segment à l'autre : les pierres et les feuilles tournent sans cran. */
  const angle = (s: number): number => {
    const i = segment(s);
    const milieu = (cumul[i]! + cumul[i + 1]!) / 2;
    const j = s < milieu ? i - 1 : i + 1;
    if (j < 0 || j >= caps.length) return caps[i]!;
    const autre = (cumul[j]! + cumul[j + 1]!) / 2;
    return caps[i]! + ecart(caps[i]!, caps[j]!) * ((s - milieu) / (autre - milieu));
  };
  const point = (s: number, d = 0): Vec => {
    const i = segment(s);
    const t = s - cumul[i]!;
    const a = angle(s);
    return { x: pts[i]!.x + Math.cos(caps[i]!) * t - Math.sin(a) * d, y: pts[i]!.y + Math.sin(caps[i]!) * t + Math.cos(a) * d };
  };
  return { longueur, point, angle };
}

/** Points régulièrement espacés d'environ `ecartVise`, avec un point à chaque coin et à chaque bout. */
export function repartir(liste: readonly Troncon[], ecartVise: number, ferme: boolean): Repere[] {
  const res: Repere[] = [];
  liste.forEach((t, k) => {
    const n = Math.max(1, Math.round(t.longueur / ecartVise));
    for (let i = 0; i < n; i++) {
      const s = (t.longueur * i) / n;
      const avant = i === 0 ? (liste[k - 1] ?? (ferme ? liste[liste.length - 1] : undefined)) : undefined;
      // Au coin, le poteau reste dans l'axe de la ligne qui arrive : un carré, pas un losange.
      res.push({ ...t.point(s), angle: avant ? avant.angle(avant.longueur) : t.angle(s) });
    }
  });
  const dernier = liste[liste.length - 1];
  if (!ferme && dernier) res.push({ ...dernier.point(dernier.longueur), angle: dernier.angle(dernier.longueur) });
  return res;
}
