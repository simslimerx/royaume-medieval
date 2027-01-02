import type { Vec } from '../rendu/contrat';
import { hallesDe } from './halles';
import { decouper } from './faces';
import { type Graphe, type Numeroteur, composantes, deduireSalles, normaliserMurs } from './graphe';
import { aire, centreDeGravite, contient, distance, projeter } from './geometrie';
import { type Coin, type Mur, type Ouverture, type Piece, type PlanMaison, type PlanMurs, type Salle, TOLERANCE, arete, estConvexe, estEnMurs, placerOuvertures, segmentsMur } from './plan';
import { contourSalle } from './segments-graphe';

/**
 * Le pont entre les murs, qui font foi, et les pièces convexes que lisent le dessin, le moteur et la simulation.
 * `accorder` déduit les pièces des murs ; `versMurs` fait l'inverse, une fois, pour une vieille maison ou un plan tout fait.
 */

/** Pièces convexes d'une salle. La première porte l'identifiant de la salle ; une salle convexe n'en donne qu'une. */
function piecesDe(plan: Pick<PlanMurs, 'coins' | 'murs'>, salle: Salle, mitoyens: ReadonlySet<string>): Piece[] {
  const contour = contourSalle(plan, salle).map(({ x, y }): Vec => ({ x, y }));
  const morceaux = estConvexe(contour) ? [contour] : decouper(contour);
  const mur = materiauDominant(plan, salle, mitoyens);
  return morceaux.map((c, i) => ({ id: i ? `${salle.id}~${i}` : salle.id, contour: c, sol: salle.sol, mur, ...(morceaux.length > 1 && { salle: salle.id }) }));
}
/** Le matériau de ses murs extérieurs, le plus présent s'il y en a plusieurs ; à défaut, celui de ses cloisons. Pour les lecteurs qui n'en veulent qu'un. */
function materiauDominant(plan: Pick<PlanMurs, 'coins' | 'murs'>, salle: Salle, mitoyens: ReadonlySet<string>): string {
  const coins = new Map(plan.coins.map((c) => [c.id, c]));
  const longueurs = new Map<string, number>();
  const dehors = salle.murs.filter((m) => !mitoyens.has(m));
  const siens = new Set(dehors.length ? dehors : salle.murs);
  for (const m of plan.murs) if (siens.has(m.id)) longueurs.set(m.materiau, (longueurs.get(m.materiau) ?? 0) + distance(coins.get(m.a)!, coins.get(m.b)!));
  return [...longueurs].reduce((x, y) => (y[1] > x[1] + 1e-9 ? y : x))[0];
}

/** Retrouve la pièce et le côté qui portent l'ouverture, pour les lecteurs d'aujourd'hui. Null sur un mur libre. */
function situer(o: Ouverture, pieces: readonly Piece[], coins: ReadonlyMap<string, Coin>, murs: ReadonlyMap<string, Mur>): Ouverture | null {
  const m = murs.get(o.murId!)!;
  const [a, b] = [coins.get(m.a)!, coins.get(m.b)!];
  const t = o.surMur ?? 0.5;
  const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  let mieux: { pieceId: string; cote: number; position: number; d: number } | null = null;
  // La pièce d'avant d'abord : l'ouverture ne change pas de côté sans raison.
  for (const q of [...pieces].sort((x, y) => Number(y.id === o.pieceId) - Number(x.id === o.pieceId))) {
    q.contour.forEach((c, cote) => {
      const x = projeter(p, c, q.contour[(cote + 1) % q.contour.length]!);
      if (x.d <= TOLERANCE && (!mieux || (x.d < mieux.d - 1e-6 && mieux.pieceId === q.id))) mieux = { pieceId: q.id, cote, position: x.t, d: x.d };
    });
  }
  if (!mieux) return null;
  const { pieceId, cote, position } = mieux as { pieceId: string; cote: number; position: number };
  return { ...o, pieceId, cote, position };
}

/**
 * Remet une maison faite de murs d'accord avec elle-même après un changement de `coins`, `murs` ou `ouvertures` : graphe d'aplomb,
 * salles, pièces, ouvertures situées. `avant` : la maison d'avant, dans le même repère, dont les salles gardent leur identité.
 */
export function accorder(plan: PlanMurs, id: Numeroteur, avant: PlanMurs | null = plan, sol?: string): PlanMurs {
  const g = normaliserMurs(plan, id);
  return deriver(plan, g, deduireSalles(g, avant, id, sol));
}
/** Un plan refait d'aplomb, comme à la lecture d'une partie : sans mur en double, ni porte sans mur. */
export function daplomb(plan: PlanMurs, id: Numeroteur): PlanMurs {
  const net = accorder(plan, id);
  const placees = new Set(placerOuvertures(net).map((o) => o.ouverture));
  return placees.size === net.ouvertures.length ? net : { ...net, ouvertures: net.ouvertures.filter((o) => placees.has(o)) };
}
/** Assemble la maison à partir d'un graphe d'aplomb et de ses salles. */
export function deriver(plan: PlanMaison, g: Graphe, salles: Salle[]): PlanMurs {
  const couvertes = salles.filter((s) => !s.cour);
  const [vus, mitoyens] = [new Set<string>(), new Set<string>()];
  for (const m of couvertes.flatMap((s) => s.murs)) (vus.has(m) ? mitoyens : vus).add(m);
  // Le mur devant une halle reste la façade de la pièce, et une porte entre les deux est celle de la pièce.
  const halles = hallesDe({ murs: g.murs, salles });
  const devant = new Set(couvertes.filter((s) => halles.has(s.id)).flatMap((s) => s.murs));
  if (halles.size) for (const m of couvertes.filter((s) => !halles.has(s.id)).flatMap((s) => s.murs)) if (devant.has(m)) mitoyens.delete(m);
  const pieces = couvertes.flatMap((s) => piecesDe(g, s, mitoyens));
  const [coins, murs] = [new Map(g.coins.map((c) => [c.id, c])), new Map(g.murs.map((m) => [m.id, m]))];
  return { ...plan, coins: g.coins, murs: g.murs, salles, pieces, ouvertures: g.ouvertures.map((o) => situer(o, pieces.filter((p) => !halles.has(p.salle ?? p.id)), coins, murs) ?? situer(o, pieces, coins, murs) ?? { ...o, pieceId: '', cote: 0, position: o.surMur ?? 0.5 }) };
}

/**
 * Deux pièces dos à dos à quelques centimètres près : le mur de la seconde vient sur celui de la première. Sans cela, le mur
 * commun ferait un petit coude, et une pièce carrée ne serait plus convexe.
 */
function joindre(pieces: readonly Piece[]): Piece[] {
  const res = pieces.map((p) => ({ ...p, contour: [...p.contour] }));
  // Un mur ramené peut en décaler un autre : quelques passages suffisent.
  for (let tour = 0, bouge = true; bouge && tour < 5; tour++) {
    bouge = false;
    res.forEach((p, i) => p.contour.forEach((_, k) => {
      const a = arete(p, k);
      if (a.longueur <= TOLERANCE) return;
      const ecart = (v: Vec): number => (v.x - a.a.x) * a.normale.x + (v.y - a.a.y) * a.normale.y;
      const long = (v: Vec): number => (v.x - a.a.x) * a.u.x + (v.y - a.a.y) * a.u.y;
      for (const q of res.slice(i + 1)) q.contour.forEach((_v, n) => {
        const b = arete(q, n);
        if (a.u.x * b.u.x + a.u.y * b.u.y > -0.9 || Math.abs(ecart(b.a)) > TOLERANCE || Math.abs(ecart(b.b)) > TOLERANCE) return;
        if (Math.min(a.longueur, long(b.a)) - Math.max(0, long(b.b)) <= TOLERANCE) return;
        for (const m of [n, (n + 1) % q.contour.length]) {
          const v = q.contour[m]!;
          const d = ecart(v);
          if (Math.abs(d) <= 1e-9) continue;
          q.contour[m] = { x: v.x - a.normale.x * d, y: v.y - a.normale.y * d };
          bouge = true;
        }
      });
    }));
  }
  return res;
}

/**
 * Convertit une maison faite de pièces en maison faite de murs : mêmes identifiants de pièces et d'ouvertures, mêmes sols, même dessin.
 * Une cour intérieure devient une salle sans toit. Une ouverture sans mur, déjà invisible, est oubliée.
 * Rend null si les pièces sont trop mal jointes pour faire une forme fermée : l'appelant garde alors la maison telle quelle.
 */
export function versMurs(plan: PlanMaison, id: Numeroteur): PlanMurs | null {
  if (estEnMurs(plan)) return plan;
  const joint = { ...plan, pieces: joindre(plan.pieces) };
  const segments = segmentsMur(joint);
  const pieces = new Map(joint.pieces.map((p) => [p.id, p]));

  // Un coin par bout de mur. Là où une pièce s'appuie au milieu d'un mur, c'est le mur qui donne la place, pour rester droit.
  const bouts = segments.flatMap((s) => [s.a, s.b].map((p) => ({ p, milieu: !pieces.get(s.piece)!.contour.some((c) => distance(c, p) < 1e-6) })));
  const coins: Coin[] = [];
  const coinEn = (p: Vec): Coin | undefined => coins.filter((c) => distance(c, p) <= TOLERANCE * 1.5).sort((x, y) => distance(x, p) - distance(y, p))[0];
  for (const { p } of [...bouts.filter((x) => x.milieu), ...bouts.filter((x) => !x.milieu)]) if (!coinEn(p)) coins.push({ id: id('coin'), x: p.x, y: p.y });
  const murs = segments.map((s): Mur => ({ id: id('mur'), a: coinEn(s.a)!.id, b: coinEn(s.b)!.id, materiau: s.mur }));
  const ouvertures = placerOuvertures(joint, segments).map(({ ouverture, segment, s }): Ouverture => {
    const i = segments.indexOf(segment);
    return { ...ouverture, murId: murs[i]!.id, surMur: s / distance(segment.a, segment.b) };
  });
  // Un sommet aligné avec ses voisins a été voulu : il ne doit pas disparaître.
  for (const { contour } of joint.pieces) {
    contour.forEach((p, i) => {
      const [a, b] = [contour[(i - 1 + contour.length) % contour.length]!, contour[(i + 1) % contour.length]!];
      const c = coinEn(p);
      if (c && projeter(p, a, b).d <= 1e-3) c.voulu = true;
    });
  }

  const g = normaliserMurs({ coins, murs, ouvertures }, id);
  const faces = deduireSalles(g, null, () => '').map((salle) => ({ salle, centre: decouper(contourSalle(g, salle)) }));
  const libres = new Set(faces);
  const salles = joint.pieces.map((p): Salle | null => {
    const centre = centreDeGravite([p.contour]);
    const face = [...libres].find((f) => f.centre.some((c) => contient(c, centre)));
    if (!face) return null;
    libres.delete(face);
    const { murs: tour } = face.salle;
    const net = contourSalle(g, face.salle);
    const depart = net.reduce((x, y) => (distance(y, p.contour[0]!) < distance(x, p.contour[0]!) ? y : x));
    // Le tour repart du premier sommet de l'ancienne pièce : planches et pierres tombent au même endroit.
    const i = tour.findIndex((_, k) => partDe(g, face.salle, k) === depart.id);
    return { id: p.id, sol: p.sol, depart: depart.id, ...(aire(p.contour) < 0 && { envers: true }), murs: [...tour.slice(i), ...tour.slice(0, i)] };
  });
  if (salles.some((s) => !s)) return null;
  const cours = [...libres].map((f): Salle => ({ ...f.salle, id: id('salle'), cour: true }));
  return deriver(plan, g, [...(salles as Salle[]), ...cours]);
}
/** Coin d'où part le `k`-ième mur d'une salle. */
function partDe(g: Graphe, salle: Salle, k: number): string {
  const murs = new Map(g.murs.map((m) => [m.id, m]));
  let ici = salle.depart;
  for (const m of salle.murs.slice(0, k)) ici = murs.get(m)!.a === ici ? murs.get(m)!.b : murs.get(m)!.a;
  return ici;
}

/**
 * La même chose, sans jamais échouer. Des pièces trop mal jointes donnent une maison chacune, et des pièces qui ne se touchent pas aussi.
 * La première garde l'identifiant et la graine ; `neuve` donne ceux des autres.
 */
export function murer(plan: PlanMaison, id: Numeroteur, neuve: () => { id: string; graine: number }): PlanMurs[] {
  const entiere = versMurs(plan, id);
  const autre = (m: PlanMurs, i: number): PlanMurs => (i ? { ...m, ...neuve() } : m);
  if (!entiere) return plan.pieces.map((p, i) => autre(versMurs({ ...plan, pieces: [p], ouvertures: plan.ouvertures.filter((o) => o.pieceId === p.id) }, id)!, i));
  const parts = composantes(entiere);
  if (parts.length < 2) return [entiere];
  return parts.map((c, i) => {
    const murs = new Set(c.murs.map((m) => m.id));
    return autre(deriver(entiere, c, entiere.salles.filter((s) => murs.has(s.murs[0]!))), i);
  });
}
