import type { Vec } from '../rendu/contrat';
import { type Face, contourNet, decouper, facesDe, plusAncien } from './faces';
import { aire, croix, distance, fois, intersection, moins, plus, projeter, scalaire } from './geometrie';
import { hallesDe } from './halles';
import { type Coin, type Mur, type Ouverture, type PlanMurs, SANS_SOL, type Salle, type SalleOuverte, TOLERANCE } from './plan';
import { contourSalle } from './segments-graphe';

/**
 * Le graphe des murs, qui fait foi dans une maison bâtie mur par mur : des coins, des murs, et les ouvertures qu'ils portent.
 * Fonctions pures, sans règle de jeu : elles remettent le graphe d'aplomb et disent quelles salles il ferme.
 */

export interface Graphe {
  coins: readonly Coin[];
  murs: readonly Mur[];
  ouvertures: readonly Ouverture[];
}
/** Donne un identifiant neuf : « mur-12 ». */
export type Numeroteur = (genre: 'coin' | 'mur' | 'salle') => string;

const memeNature = (m: Mur, n: Mur): boolean => m.materiau === n.materiau && m.genre === n.genre;
const autreBout = (m: Mur, coin: string): string => (m.a === coin ? m.b : m.a);

/**
 * Remet le graphe d'aplomb : coins très proches soudés, murs coupés là où un autre les touche ou les traverse, doublons et
 * coins inutiles retirés. Le morceau le plus long garde l'identifiant du mur, et les ouvertures suivent. Rend les mêmes objets
 * pour ce qui n'a pas changé.
 */
export function normaliserMurs(g: Graphe, id: Numeroteur, tolerance = TOLERANCE): Graphe {
  const coins = new Map(g.coins.map((c) => [c.id, c]));
  let murs = [...g.murs];
  let ouvertures = [...g.ouvertures];
  const en = (c: string): Coin => coins.get(c)!;
  const longueur = (m: Mur): number => distance(en(m.a), en(m.b));

  /** Remplace un mur par ses morceaux, qui se suivent de `a` à `b`. */
  const couper = (m: Mur, points: readonly string[]): void => {
    const total = longueur(m);
    const bouts = [m.a, ...points, m.b];
    const morceaux = bouts.slice(1).map((b, i): Mur => ({ ...m, a: bouts[i]!, b }));
    const plusLong = morceaux.reduce((x, y) => (longueur(y) > longueur(x) + 1e-9 ? y : x));
    for (const x of morceaux) if (x !== plusLong) x.id = id('mur');
    let debut = 0;
    const places = morceaux.map((x) => ({ x, debut, l: (debut += longueur(x)) && longueur(x) }));
    ouvertures = ouvertures.map((o) => {
      if (o.murId !== m.id) return o;
      const s = (o.surMur ?? 0.5) * total;
      const p = places.find((q) => s <= q.debut + q.l) ?? places[places.length - 1]!;
      return { ...o, murId: p.x.id, surMur: Math.max(0, Math.min(1, (s - p.debut) / p.l)) };
    });
    murs = murs.flatMap((x) => (x === m ? morceaux : [x]));
  };

  const souder = (): void => {
    const liste = [...coins.values()].sort((x, y) => plusAncien(x.id, y.id));
    const vers = new Map<string, string>();
    for (const c of liste) {
      if (vers.has(c.id)) continue;
      for (const d of liste) {
        if (d === c || vers.has(d.id) || distance(c, d) > tolerance) continue;
        vers.set(d.id, c.id);
        if (d.voulu && !en(c.id).voulu) coins.set(c.id, { ...en(c.id), voulu: true });
      }
      vers.set(c.id, c.id);
    }
    for (const [d, c] of vers) if (d !== c) coins.delete(d);
    murs = murs.map((m) => (vers.get(m.a) === m.a && vers.get(m.b) === m.b ? m : { ...m, a: vers.get(m.a)!, b: vers.get(m.b)! })).filter((m) => m.a !== m.b);
    // Deux murs entre les mêmes coins : le plus ancien reste, avec les ouvertures des deux.
    const parBouts = new Map<string, Mur>();
    for (const m of murs) {
      const cle = [m.a, m.b].sort().join(' ');
      const deja = parBouts.get(cle);
      if (!deja) {
        parBouts.set(cle, m);
        continue;
      }
      const [garde, parti] = plusAncien(deja.id, m.id) <= 0 ? [deja, m] : [m, deja];
      parBouts.set(cle, garde);
      ouvertures = ouvertures.map((o) => (o.murId === parti.id ? { ...o, murId: garde.id, surMur: garde.a === parti.a ? o.surMur : 1 - (o.surMur ?? 0.5) } : o));
    }
    if (parBouts.size < murs.length) murs = murs.filter((m) => [...parBouts.values()].includes(m));
  };

  /** Un coin posé sur un mur le coupe. */
  const couperEnT = (): boolean => {
    for (const m of murs) {
      const sur = [...coins.values()].flatMap((c) => {
        if (c.id === m.a || c.id === m.b) return [];
        const p = projeter(c, en(m.a), en(m.b));
        return p.d <= tolerance && p.t > 0 && p.t < 1 ? [{ c, ...p }] : [];
      }).sort((x, y) => x.t - y.t);
      if (!sur.length) continue;
      // Le mur touché reste droit : c'est le coin qui vient sur lui.
      for (const { c, point, d } of sur) if (d > 1e-9) coins.set(c.id, { ...c, ...point });
      couper(m, sur.map(({ c }) => c.id));
      return true;
    }
    return false;
  };
  /** Deux murs qui se traversent reçoivent un coin commun. */
  const couperEnCroix = (): boolean => {
    for (let i = 0; i < murs.length; i++) {
      const m = murs[i]!;
      const [a, b] = [en(m.a), en(m.b)];
      for (let j = i + 1; j < murs.length; j++) {
        const n = murs[j]!;
        if ([n.a, n.b].some((c) => c === m.a || c === m.b)) continue;
        const [c, d] = [en(n.a), en(n.b)];
        const [u, v] = [moins(b, a), moins(d, c)];
        const det = croix(u, v);
        if (Math.abs(det) < 1e-9) continue;
        const [s, t] = [croix(moins(c, a), v) / det, croix(moins(c, a), u) / det];
        if (s <= 0 || s >= 1 || t <= 0 || t >= 1) continue;
        const coin: Coin = { id: id('coin'), ...plus(a, fois(u, s)) };
        coins.set(coin.id, coin);
        couper(m, [coin.id]);
        couper(n, [coin.id]);
        return true;
      }
    }
    return false;
  };
  // Chaque coupe raccourcit des murs : la boucle finit. Le garde-fou ne sert qu'à des données absurdes.
  for (let k = 0; k < 2000; k++) {
    souder();
    if (!couperEnT() && !couperEnCroix()) break;
  }

  /** Recolle deux murs alignés de même nature quand rien d'autre ne part de leur coin commun. */
  const recoller = (): boolean => {
    const parCoin = new Map<string, Mur[]>();
    for (const m of murs) for (const c of [m.a, m.b]) parCoin.set(c, [...(parCoin.get(c) ?? []), m]);
    for (const c of [...coins.values()]) {
      const l = parCoin.get(c.id);
      if (!l) {
        coins.delete(c.id);
        continue;
      }
      const [m, n] = l;
      if (c.voulu || l.length !== 2 || !memeNature(m!, n!)) continue;
      const [p, q] = [autreBout(m!, c.id), autreBout(n!, c.id)];
      if (p === q || scalaire(moins(c, en(p)), moins(en(q), c)) <= 0 || projeter(c, en(p), en(q)).d > 1e-3) continue;
      const [lm, ln] = [longueur(m!), longueur(n!)];
      const garde: Mur = { ...m!, id: Math.abs(lm - ln) < 1e-9 ? [m!.id, n!.id].sort(plusAncien)[0]! : lm > ln ? m!.id : n!.id, a: p, b: q };
      const total = lm + ln;
      ouvertures = ouvertures.map((o) => {
        if (o.murId !== m!.id && o.murId !== n!.id) return o;
        const t = o.surMur ?? 0.5;
        const s = o.murId === m!.id ? (m!.a === p ? t : 1 - t) * lm : lm + (n!.a === c.id ? t : 1 - t) * ln;
        return { ...o, murId: garde.id, surMur: s / total };
      });
      murs = murs.flatMap((x) => (x === m ? [garde] : x === n ? [] : [x]));
      coins.delete(c.id);
      return true;
    }
    return false;
  };
  while (recoller());
  const restants = new Set(murs.map((m) => m.id));
  return { coins: [...coins.values()], murs, ouvertures: ouvertures.filter((o) => restants.has(o.murId ?? '')) };
}

/** Sépare les groupes de murs qui ne se touchent pas, du plus long au plus court. */
export function composantes(g: Graphe): Graphe[] {
  const chef = new Map(g.coins.map((c) => [c.id, c.id]));
  const trouver = (c: string): string => {
    while (chef.get(c) !== c) c = chef.get(c)!;
    return c;
  };
  for (const m of g.murs) chef.set(trouver(m.a), trouver(m.b));
  const groupes = new Map<string, Graphe>();
  const parId = new Map(g.coins.map((c) => [c.id, c]));
  for (const m of g.murs) {
    const c = trouver(m.a);
    const avant = groupes.get(c);
    groupes.set(c, { coins: [], ouvertures: [], murs: [...(avant?.murs ?? []), m] });
  }
  const longueur = (x: Graphe): number => x.murs.reduce((s, m) => s + distance(parId.get(m.a)!, parId.get(m.b)!), 0);
  return [...groupes.values()].map((x): Graphe => {
    const [murs, bouts] = [new Set(x.murs.map((m) => m.id)), new Set(x.murs.flatMap((m) => [m.a, m.b]))];
    return { murs: x.murs, coins: g.coins.filter((c) => bouts.has(c.id)), ouvertures: g.ouvertures.filter((o) => murs.has(o.murId ?? '')) };
  }).sort((x, y) => longueur(y) - longueur(x));
}

/**
 * Ce que le joueur appelle « un mur » : les murs alignés de même nature, d'un vrai angle à l'autre. Une cloison qui s'y appuie
 * ne le coupe pas ; un coin voulu, si. Identifiants dans l'ordre, d'un bout à l'autre.
 */
export function panDe(g: Pick<Graphe, 'coins' | 'murs'>, murId: string): string[] {
  const coins = new Map(g.coins.map((c) => [c.id, c]));
  const depart = g.murs.find((m) => m.id === murId);
  if (!depart) return [];
  const suivre = (mur: Mur, coin: string): string[] => {
    const res: string[] = [];
    for (let [m, c] = [mur, coin]; !coins.get(c)!.voulu;) {
      const [p, q] = [coins.get(autreBout(m, c))!, coins.get(c)!];
      const suite = g.murs.find((n) => {
        if (n === m || (n.a !== c && n.b !== c) || !memeNature(n, m)) return false;
        const r = coins.get(autreBout(n, c))!;
        const [u, v] = [moins(q, p), moins(r, q)];
        return scalaire(u, v) > 0 && Math.abs(croix(u, v)) <= 2e-3 * distance(p, q) * distance(q, r);
      });
      if (!suite) break;
      res.push(suite.id);
      [m, c] = [suite, autreBout(suite, c)];
    }
    return res;
  };
  return [...suivre(depart, depart.a).reverse(), murId, ...suivre(depart, depart.b)];
}

// ───────────────────────────── Salles ─────────────────────────────

const surfaceCommune = (p: readonly (readonly Vec[])[], q: readonly (readonly Vec[])[]): number =>
  p.reduce((s, a) => s + q.reduce((t, b) => t + Math.abs(aire(intersection(a, b))), 0), 0);

/**
 * Salles que ferment ces murs. Chacune reprend l'identité de l'ancienne salle qu'elle prolonge : d'abord celle qui a les mêmes murs,
 * sinon celle dont elle recouvre le plus. Une salle coupée en deux donne son sol aux deux parts, et son identifiant à la plus
 * grande ; de deux salles réunies, la plus grande l'emporte. `souvenirs` : des salles rouvertes, qui reprennent leur place si
 * rien d'autre ne l'a prise.
 */
export function deduireSalles(g: Pick<Graphe, 'coins' | 'murs'>, avant: Pick<PlanMurs, 'coins' | 'murs' | 'salles'> | null, id: Numeroteur, sol = 'terre_battue', souvenirs: readonly SalleOuverte[] = []): Salle[] {
  const faces = facesDe(g.coins, g.murs).map((face) => ({ face, net: contourNet(face.coins), cle: [...face.murs].sort().join(' ') }));
  const anciennes = (avant?.salles ?? []).map((salle) => ({ salle, cle: [...salle.murs].sort().join(' ') }));
  type Modele = Pick<Salle, 'id' | 'sol'> & Partial<Salle>;
  const reprises = new Map<Face, Modele>();
  const prises = new Set<Modele>();
  const reprendre = (f: Face, s: Modele): void => {
    reprises.set(f, s);
    prises.add(s);
  };
  for (const { face, cle } of faces) {
    const meme = anciennes.find((x) => x.cle === cle && !prises.has(x.salle));
    if (meme) reprendre(face, meme.salle);
  }
  /** Ancienne salle la plus recouverte par chaque face neuve : elle lui donne au moins son sol. */
  const modeles = new Map<Face, Modele>();
  const seules = faces.filter(({ face }) => !reprises.has(face));
  if (seules.length && (avant || souvenirs.length)) {
    const morceaux: { salle: Modele; m: Vec[][] }[] = [
      ...anciennes.map(({ salle }) => ({ salle, m: decouper(contourSalle(avant!, salle)) })),
      ...souvenirs.map((s) => ({ salle: { id: s.id, sol: s.sol }, m: decouper(s.contour) })),
    ];
    const paires = seules.flatMap(({ face, net }) => {
      const m = decouper(net);
      return morceaux.map((x) => ({ face, salle: x.salle, commun: surfaceCommune(m, x.m) })).filter((x) => x.commun > 1e-4);
    }).sort((x, y) => (Math.abs(x.commun - y.commun) > 1e-6 ? y.commun - x.commun : plusAncien(x.salle.id, y.salle.id)));
    for (const { face, salle } of paires) {
      if (!modeles.has(face)) modeles.set(face, salle);
      if (!reprises.has(face) && !prises.has(salle)) reprendre(face, salle);
    }
  }

  const salles = faces.map(({ face, net }): Salle => {
    const suite = reprises.get(face);
    const modele = suite ?? modeles.get(face);
    // Le contour commence toujours à un vrai coin : l'ancien s'il existe encore, sinon le plus vieux.
    const depart = net.find((c) => c.id === suite?.depart) ?? [...net].sort((x, y) => plusAncien(x.id, y.id))[0]!;
    const i = face.coins.findIndex((c) => c.id === depart.id);
    return {
      id: suite?.id ?? id('salle'),
      sol: modele?.sol ?? SANS_SOL,
      ...(modele?.cour && { cour: true }),
      depart: depart.id,
      ...(suite?.envers && { envers: true }),
      murs: [...face.murs.slice(i), ...face.murs.slice(0, i)],
    };
  });
  // Une halle neuve n'a pas de sol ; une pièce fermée en a toujours un.
  const halles = hallesDe({ murs: g.murs, salles });
  for (const s of salles) if (s.sol === SANS_SOL && !s.cour && !halles.has(s.id)) s.sol = sol;
  const ordre = new Map((avant?.salles ?? []).map((s, i) => [s.id, i]));
  return salles.sort((x, y) => (ordre.get(x.id) ?? Infinity) - (ordre.get(y.id) ?? Infinity) || plusAncien(x.id, y.id));
}
