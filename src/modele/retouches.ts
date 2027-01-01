import { MURS, SOLS } from '../donnees/materiaux';
import type { CibleMur, EtatJeu, MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { batiDe, boiteMaison, compteurDe, contoursMonde, numeros, tailleMeuble } from './etat';
import { aire, boite, centreDeGravite, croiser, distance, estPoint, fois, moins, normaliserAngle, plus, projeter, scalaire, segmentDans, tourner, unitaire, versLocal, versMonde } from './geometrie';
import { panDe } from './graphe';
import { batisAutour, elargir, meublesDehorsAutour, objetsAutour, tracesAutour } from './index-spatial';
import { D_ATELIER, TROPHEES } from '../donnees/meubles';
import { RAISONS_MUR, type ResultatMur, conclure, copierMurs, fauteBati, fondre, numeroteur, prendre, refusee, trouverBati, laisserPasser } from './murs';
import { type Trait, mursMonde, seCoupent, seTouchent } from './murs-monde';
import { hallesDe } from './halles';
import { sansPeinture } from './sols-dedans';
import { type Coin, type GenreMur, type Mur, type PlanMaison, type PlanMurs, SANS_SOL, TOLERANCE, estEnMurs } from './plan';
import { accorder } from './pont';
import { chezSoi } from './monde';
import { MEUBLE_COINCE } from './place-meuble';
import { ARETE_MIN, RAISONS, dansTerrain, noyau } from './regles';
import { type Faute, IMMOBILE, INTROUVABLE, type OptionsGeste, POSITION_ILLISIBLE, type ResultatDetaille, echec, glisser, limiter, refuser, surPlace } from './resultat';
import { dansPolygone, tourDe } from './segments-graphe';

/** Retoucher ce qui est bâti : tirer un coin ou un mur, changer matériau et hauteur, bouger, tourner et copier un bâti entier. */

type Numeros = ReturnType<typeof numeros>;
const autreBout = (m: Mur, c: string): string => (m.a === c ? m.b : m.a);

/**
 * Le même état, réduit à ce qui se trouve dans `zone` : chercher où un geste s'arrête demande des dizaines d'essais, et chacun
 * parcourrait sinon toute la carte. Rien n'y manque de ce que le geste peut rencontrer.
 */
function alleger(etat: EtatJeu, zone: readonly Vec[], maisonId: string): EtatJeu {
  const b = elargir(boite(zone), 3);
  const dedans = new Set(batisAutour(etat, b));
  const proche = (m: PlanMaison): boolean => {
    if (m.id === maisonId) return true;
    if (!dedans.has(m)) return false;
    const c = boiteMaison(m);
    return c.x0 <= b.x1 && c.x1 >= b.x0 && c.y0 <= b.y1 && c.y1 >= b.y0;
  };
  const maisons = etat.maisons.filter(proche);
  const ids = new Set(maisons.map((m) => m.id));
  return {
    ...etat, maisons, compteur: compteurDe(etat),
    ...(etat.enceintes && { enceintes: etat.enceintes.filter(proche) }),
    meubles: etat.meubles.filter((m) => (m.maisonId === null ? m.x >= b.x0 && m.x <= b.x1 && m.y >= b.y0 && m.y <= b.y1 : ids.has(m.maisonId))),
    exterieurs: objetsAutour(etat, b), traces: tracesAutour(etat, b),
  };
}
/** Coins d'une maison ou d'une enceinte, dans le monde. */
const coinsMonde = (m: PlanMaison): Vec[] => [...contoursMonde(m).flat(), ...(m.coins ?? []).map((c) => versMonde(m, c))];

// ───────────────────────────── Tirer ─────────────────────────────

/** Brouillon d'une maison dont on bouge des coins. */
interface Glaise {
  coins: Map<string, Coin>;
  murs: Mur[];
  n: Numeros;
}
const mettre = (g: Glaise, c: string, p: Vec): void => void g.coins.set(c, { ...g.coins.get(c)!, x: p.x, y: p.y });
const mursDe = (g: Glaise, c: string): Mur[] => g.murs.filter((m) => m.a === c || m.b === c);
/** Coins d'un pan, dans l'ordre. */
function coinsDuPan(g: Pick<PlanMurs, 'murs'>, pan: readonly string[]): string[] {
  const parId = new Map(g.murs.map((m) => [m.id, m]));
  const murs = pan.map((id) => parId.get(id)!);
  const [m, suivant] = murs as [Mur, Mur | undefined];
  let ici = suivant && (m.a === suivant.a || m.a === suivant.b) ? m.b : m.a;
  return [ici, ...murs.map((x) => (ici = autreBout(x, ici)))];
}
/** Pan que ce coin interrompt sans en être un angle : le coin est posé dessus, comme le bout d'une cloison. */
function panTraversant(avant: PlanMurs, coin: string): string[] | null {
  for (const m of avant.murs) {
    if (m.a !== coin && m.b !== coin) continue;
    const pan = panDe(avant, m.id);
    const coins = coinsDuPan(avant, pan);
    if (coins.indexOf(coin) > 0 && coins.indexOf(coin) < coins.length - 1) return pan;
  }
  return null;
}
/** Détache un coin du pan sur lequel il est posé : le pan garde un double, qui s'effacera ; le coin peut glisser. */
function detacher(g: Glaise, coin: string, pan: readonly string[]): void {
  const double = g.n.id('coin');
  g.coins.set(double, { ...g.coins.get(coin)!, id: double });
  g.murs = g.murs.map((m) => (pan.includes(m.id) ? { ...m, a: m.a === coin ? double : m.a, b: m.b === coin ? double : m.b } : m));
}
/** Les coins posés le long d'un pan le suivent, chacun dans le prolongement de la cloison qui y arrive. */
function realigner(g: Glaise, avant: PlanMurs, coins: readonly string[], pan: readonly string[]): void {
  const vieux = new Map(avant.coins.map((c) => [c.id, c]));
  const [a, b] = [coins[0]!, coins[coins.length - 1]!];
  const [p, q] = [g.coins.get(a)!, g.coins.get(b)!];
  for (const c of coins.slice(1, -1)) {
    const v = vieux.get(c)!;
    const appui = avant.murs.find((m) => (m.a === c || m.b === c) && !pan.includes(m.id));
    const x = appui && croiser(p, unitaire(moins(q, p)), v, unitaire(moins(vieux.get(autreBout(appui, c))!, v)));
    const [t0, t] = [projeter(v, vieux.get(a)!, vieux.get(b)!).t, x ? scalaire(moins(x, p), moins(q, p)) / Math.max(1e-9, scalaire(moins(q, p), moins(q, p))) : -1];
    mettre(g, c, x && t > 0 && t < 1 ? x : plus(p, fois(moins(q, p), t0)));
  }
}

/** 0 : ce mur part d'équerre de la direction `u` ; 1 : il la suit. C'est le plus droit qui guide un mur qu'on tire. */
const biais = (loin: Vec, v: Vec, u: Vec): number => Math.abs(scalaire(unitaire(moins(loin, v)), u));

type Geste = (g: Glaise, avant: PlanMurs) => Faute | null;

/** Applique un geste, puis vérifie qu'aucun mur n'est passé de l'autre côté d'un autre. */
function modeler(avant: PlanMurs, n: Numeros, geste: Geste, raison: string): { voulu: PlanMurs; bouges: Mur[] } | Faute {
  const g: Glaise = { coins: new Map(avant.coins.map((c) => [c.id, c])), murs: [...avant.murs], n };
  const faute = geste(g, avant);
  if (faute) return faute;
  const vieux = new Map(avant.coins.map((c) => [c.id, c]));
  const vieuxMurs = new Map(avant.murs.map((m) => [m.id, m]));
  const place = (c: string, table: ReadonlyMap<string, Coin>): Vec | undefined => table.get(c);
  const bouges = g.murs.filter((m) => {
    const v = vieuxMurs.get(m.id);
    return !v || [[m.a, v.a], [m.b, v.b]].some(([c, d]) => distance(place(c!, g.coins)!, place(d!, vieux)!) > 1e-9);
  });
  const traverse = (zone: Vec[]): Faute => ({ raison, zone: zone.map((p) => versMonde(avant, p)) });
  for (const m of bouges) {
    const [a, b] = [g.coins.get(m.a)!, g.coins.get(m.b)!];
    for (const x of g.murs) {
      if (x === m || [x.a, x.b].some((c) => c === m.a || c === m.b)) continue;
      const [c, d] = [g.coins.get(x.a)!, g.coins.get(x.b)!];
      if (seCoupent(a, b, c, d)) return traverse([c, d]);
    }
  }
  // Une pièce retournée comme un gant : un coin est passé par-dessus le mur d'en face.
  const ici = { coins: [...g.coins.values()], murs: avant.murs };
  for (const s of avant.salles) if (aire(tourDe(ici, s)) < 0.05) return traverse(tourDe(avant, s));
  // Portes et fenêtres restent où elles étaient dans le monde, autant que leur mur le permet.
  const allonges = new Set(bouges.map((m) => m.id));
  const parId = new Map(g.murs.map((m) => [m.id, m]));
  const ouvertures = avant.ouvertures.map((o) => {
    if (!allonges.has(o.murId!)) return o;
    const [v, m] = [vieuxMurs.get(o.murId!)!, parId.get(o.murId!)!];
    const [a, b] = [vieux.get(v.a)!, vieux.get(v.b)!];
    return { ...o, surMur: projeter(plus(a, fois(moins(b, a), o.surMur ?? 0.5)), g.coins.get(m.a)!, g.coins.get(m.b)!).t };
  });
  return { voulu: { ...avant, coins: [...g.coins.values()], murs: g.murs, ouvertures }, bouges };
}

/** Un geste mené d'un trait : `t` va de 0 (rien) à 1 (ce que le joueur demande). Bloqué, il s'arrête au plus loin. */
function tirer(etat: EtatJeu, maisonId: string, geste: (t: number) => Geste, raison: string, options: OptionsGeste, cible: CibleMur, portee: number): ResultatMur {
  const essai = (t: number, etat: EtatJeu): ResultatMur => {
    const pris = trouverBati(etat, maisonId);
    if ('ok' in pris) return pris;
    const { ancien, n, avant } = pris;
    const m = modeler(avant, n, geste(t), raison);
    if ('raison' in m) return refuser(m);
    const coins = new Map(m.voulu.coins.map((c) => [c.id, c]));
    const neufs = m.bouges.map((x): Trait => [versMonde(avant, coins.get(x.a)!), versMonde(avant, coins.get(x.b)!)]);
    // Un mur qui vient toucher une autre maison s'y relie ; il ne la traverse pas.
    const voisins = neufs.length ? batisAutour(etat, boite(neufs.flat()), 1).filter((x) => x.id !== ancien.id) : [];
    const autres: PlanMaison[] = [];
    for (const x of voisins) {
      const la = mursMonde(x);
      const coupe = la.find(([a, b]) => neufs.some(([c, d]) => seCoupent(a, b, c, d)));
      if (coupe) return refuser({ raison: RAISONS.maison, zone: [...coupe] });
      if (la.some(([a, b]) => neufs.some(([c, d]) => seTouchent(a, b, c, d)))) autres.push(x);
    }
    const joints: PlanMurs[] = [];
    for (const x of autres) {
      const p = prendre(etat, n, x);
      if (refusee(p)) return p;
      joints.push(p);
    }
    return conclure({ etat, n, anciens: [ancien, ...autres], avant: fondre([avant, ...joints]), voulu: fondre([m.voulu, ...joints]), neufs, tire: true });
  };
  const final = (r: ResultatMur): ResultatMur => (r.ok ? { ...r, maisonId: r.maisonId ?? maisonId, mur: cible } : r);
  const r = essai(1, etat);
  if (r.ok || options.bloquer === false) return final(r);
  const c = coinsMonde(batiDe(etat, maisonId)!);
  const b = elargir(boite(c), portee);
  const reduit = alleger(etat, [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }], maisonId);
  const t = limiter((k) => essai(k, reduit).ok, 8, 8);
  if (t < 1e-3) return { ...surPlace(etat, undefined, r), maisonId, mur: cible } as ResultatMur;
  const s = essai(t, etat);
  if (!s.ok) return s;
  const { avis, autresAvis } = s;
  const suite = [avis, ...(autresAvis ?? [])].filter((x): x is string => !!x && x !== r.raison);
  return final({ ...s, avis: r.raison, bloque: true, ...(r.zone && { zone: r.zone }), ...(suite.length && { autresAvis: suite }) });
}

/**
 * Tire un coin jusqu'à `point` (monde) : les murs qui s'y rejoignent suivent. Le bout d'une cloison glisse le long du mur qui la
 * porte. Une limite arrête le geste au plus près (`bloque`), sauf avec `bloquer: false`.
 */
export function deplacerCoin(etat: EtatJeu, maisonId: string, coinId: string, point: Vec, options: OptionsGeste = {}): ResultatMur {
  if (!estPoint(point)) return echec(POSITION_ILLISIBLE);
  const pris = trouverBati(etat, maisonId);
  if ('ok' in pris) return pris;
  const cible: CibleMur = { genre: 'coin', maisonId, coinId };
  const depart = pris.avant.coins.find((c) => c.id === coinId);
  if (!depart) return echec(RAISONS_MUR.introuvable);
  const but = versLocal(pris.avant, point);
  if (distance(but, depart) < IMMOBILE) return { ...surPlace(etat, undefined), maisonId, mur: cible } as ResultatMur;
  const r = tirer(etat, maisonId, (t) => (g, avant) => {
    let p = plus(depart, fois(moins(but, depart), t));
    const porteur = panTraversant(avant, coinId);
    if (porteur) {
      const bouts = coinsDuPan(avant, porteur);
      const [a, b] = [g.coins.get(bouts[0]!)!, g.coins.get(bouts[bouts.length - 1]!)!];
      const l = distance(a, b);
      const s = Math.max(ARETE_MIN, Math.min(l - ARETE_MIN, projeter(p, a, b).t * l));
      p = plus(a, fois(moins(b, a), s / l));
      detacher(g, coinId, porteur);
    }
    const pans = mursDe(g, coinId).filter((m) => !porteur?.includes(m.id)).map((m) => panDe(avant, m.id));
    mettre(g, coinId, p);
    for (const pan of pans) {
      const coins = coinsDuPan(avant, pan);
      if (coins[0] === coinId || coins[coins.length - 1] === coinId) realigner(g, avant, coins, pan);
    }
    return null;
  }, RAISONS_MUR.traverse, options, cible, distance(but, depart));
  if (!r.ok) return r;
  const m = batiDe(r.etat, r.maisonId!);
  const c = m?.coins?.find((x) => x.id === coinId);
  return c ? { ...r, arrivee: { coinId, point: versMonde(m!, c) } } : r;
}

/** Direction (monde) dans laquelle une distance positive déplace ce mur ; null s'il n'existe pas. */
export function normaleMur(etat: EtatJeu, maisonId: string, murId: string): Vec | null {
  const m = batiDe(etat, maisonId);
  const mur = m?.murs?.find((x) => x.id === murId);
  if (!m || !mur) return null;
  const [a, b] = [mur.a, mur.b].map((c) => versMonde(m, m.coins!.find((x) => x.id === c)!)) as [Vec, Vec];
  const u = unitaire(moins(b, a));
  return { x: u.y, y: -u.x };
}
/** De combien tirer ce mur pour qu'il passe par `point` (monde). */
export function distanceMur(etat: EtatJeu, maisonId: string, murId: string, point: Vec): number {
  const n = normaleMur(etat, maisonId, murId);
  const m = batiDe(etat, maisonId);
  const a = m?.coins?.find((c) => c.id === m.murs!.find((x) => x.id === murId)?.a);
  return n && a ? scalaire(moins(point, versMonde(m!, a)), n) : 0;
}

/**
 * Tire un mur entier, d'un angle à l'autre, en gardant sa direction. Ses voisins s'allongent ou raccourcissent ; un voisin parallèle
 * reçoit un petit mur de raccord. `distanceM` : le long de `normaleMur`.
 */
export function deplacerPan(etat: EtatJeu, maisonId: string, murId: string, distanceM: number, options: OptionsGeste = {}): ResultatMur {
  if (!Number.isFinite(distanceM)) return echec(POSITION_ILLISIBLE);
  const pris = trouverBati(etat, maisonId);
  if ('ok' in pris) return pris;
  const mur = pris.avant.murs.find((m) => m.id === murId);
  if (!mur) return echec(RAISONS_MUR.introuvable);
  const cible: CibleMur = { genre: 'pan', maisonId, murId };
  if (Math.abs(distanceM) < IMMOBILE) return { ...surPlace(etat, undefined), maisonId, mur: cible } as ResultatMur;
  const r = tirer(etat, maisonId, (t) => (g, avant) => {
    const pan = panDe(avant, murId);
    const coins = coinsDuPan(avant, pan);
    const [p, q] = [mur.a, mur.b].map((c) => g.coins.get(c)!) as [Coin, Coin];
    const u = unitaire(moins(q, p));
    const pas = fois({ x: u.y, y: -u.x }, distanceM * t);
    const ligne = plus(p, pas);
    const depasse = (c: Vec): Faute => ({ raison: RAISONS_MUR.depasse, zone: [versMonde(avant, c)] });
    const nus = new Map(avant.coins.map((c) => [c.id, c]));
    // D'abord tous les nouveaux emplacements, d'après la maison d'avant ; les raccords ensuite.
    for (const [i, c] of coins.entries()) {
      const v = nus.get(c)!;
      const siens = avant.murs.filter((m) => (m.a === c || m.b === c) && !pan.includes(m.id));
      const bout = i === 0 || i === coins.length - 1;
      const vers = (m: Mur): Vec | null => croiser(ligne, u, v, unitaire(moins(nus.get(autreBout(m, c))!, v)));
      const porteur = panTraversant(avant, c);
      if (bout && porteur && !porteur.includes(murId)) {
        // Le mur s'appuie sur un autre : son bout glisse dessus.
        const b = coinsDuPan(avant, porteur);
        const [e, f] = [nus.get(b[0]!)!, nus.get(b[b.length - 1]!)!];
        const x = croiser(ligne, u, e, unitaire(moins(f, e)));
        const s = x ? projeter(x, e, f) : null;
        if (!x || !s || s.d > TOLERANCE || s.t * distance(e, f) < ARETE_MIN - 1e-6 || (1 - s.t) * distance(e, f) < ARETE_MIN - 1e-6) return depasse(v);
        detacher(g, c, porteur);
        mettre(g, c, x);
        continue;
      }
      if (!siens.length) {
        mettre(g, c, plus(v, pas));
        continue;
      }
      const appuis = siens.map((m) => ({ m, x: vers(m), loin: nus.get(autreBout(m, c))! })).filter((a): a is typeof a & { x: Vec } => a.x !== null).sort((a, b) => biais(a.loin, v, u) - biais(b.loin, v, u));
      const [appui] = appuis;
      // Le voisin qu'on raccourcit ne peut pas passer derrière son autre bout.
      if (appui && scalaire(moins(appui.x, appui.loin), moins(v, appui.loin)) <= 0) return depasse(appui.loin);
      if (appui && (siens.length === 1 || !bout)) {
        mettre(g, c, appui.x);
        continue;
      }
      // Voisin dans le prolongement, ou plusieurs murs au même angle : l'angle reste, et un raccord y mène.
      const neuf = g.n.id('coin');
      g.coins.set(neuf, { id: neuf, ...(appui?.x ?? plus(v, pas)) });
      g.murs = g.murs.map((m) => (pan.includes(m.id) ? { ...m, a: m.a === c ? neuf : m.a, b: m.b === c ? neuf : m.b } : m));
      const rallonge = !appui || distance(appui.x, appui.loin) > distance(v, appui.loin);
      if (rallonge) g.murs.push({ ...(appui?.m ?? mur), id: g.n.id('mur'), a: c, b: neuf });
    }
    return null;
  }, RAISONS_MUR.depasse, options, cible, Math.abs(distanceM) * 5);
  return r;
}

// ───────────────────────────── Matériau, hauteur, sol ─────────────────────────────

/** Remplace une maison ou une enceinte dont la forme n'a pas changé. */
export const remplacerBati = (etat: EtatJeu, m: PlanMaison): EtatJeu => ({
  ...etat, maisons: etat.maisons.some((x) => x.id === m.id) ? etat.maisons.map((x) => (x.id === m.id ? m : x)) : etat.maisons,
  ...(etat.enceintes && { enceintes: etat.enceintes.some((x) => x.id === m.id) ? etat.enceintes.map((x) => (x.id === m.id ? m : x)) : etat.enceintes }),
});
function repeindre(etat: EtatJeu, maisonId: string, faire: (m: PlanMurs) => PlanMurs | string): ResultatMur {
  const pris = trouverBati(etat, maisonId);
  if ('ok' in pris) return pris;
  const { avant, n } = pris;
  const voulu = faire(avant);
  if (typeof voulu === 'string') return echec(voulu);
  if (voulu === avant) return { ...surPlace(etat, undefined), maisonId } as ResultatMur;
  const m = accorder(voulu, numeroteur(n));
  return { ok: true, etat: { ...remplacerBati(etat, m), compteur: n.compteur }, maisonId };
}

/** Change le matériau d'un mur, d'un angle à l'autre ; sans `murId`, de tous les murs de la maison ou de l'enceinte. */
export function changerMateriauMur(etat: EtatJeu, maisonId: string, materiau: string, murId?: string): ResultatMur {
  if (!Object.hasOwn(MURS, materiau)) return echec('Ce mur n’existe pas.');
  const r = repeindre(etat, maisonId, (m) => {
    const pan = new Set(murId === undefined ? m.murs.map((x) => x.id) : panDe(m, murId));
    if (!pan.size) return RAISONS_MUR.introuvable;
    return m.murs.every((x) => !pan.has(x.id) || x.materiau === materiau) ? m : { ...m, murs: m.murs.map((x) => (pan.has(x.id) ? { ...x, materiau } : x)) };
  });
  return r.ok && murId !== undefined ? { ...r, mur: { genre: 'pan', maisonId, murId } } : r;
}

/**
 * Fait d'un mur un muret, une rangée de poteaux, ou de nouveau un mur plein (`null`). Une pièce peut s'ouvrir ou se fermer ; un muret
 * perd ses fenêtres, des poteaux perdent tout. Une pièce qui devient halle garde son sol ; une halle qu'on ferme en reçoit un.
 */
export function changerGenreMur(etat: EtatJeu, maisonId: string, murId: string, genre: GenreMur | null): ResultatMur {
  const pris = trouverBati(etat, maisonId);
  if ('ok' in pris) return pris;
  const { ancien, n, avant } = pris;
  const pan = new Set(panDe(avant, murId));
  const cible: CibleMur = { genre: 'pan', maisonId, murId };
  if (!pan.size) return echec(RAISONS_MUR.introuvable);
  if (avant.murs.every((m) => !pan.has(m.id) || (m.genre ?? null) === genre)) return { ...surPlace(etat, undefined), maisonId, mur: cible } as ResultatMur;
  const murs = avant.murs.map((m): Mur => {
    if (!pan.has(m.id)) return m;
    const { genre: _genre, ...plein } = m;
    return genre ? { ...plein, genre } : plein;
  });
  const r = conclure({ etat, n, anciens: [ancien], avant, voulu: { ...avant, murs }, ferme: true });
  if (!r.ok) return r;
  const bouts = avant.murs.filter((m) => pan.has(m.id)).flatMap((m) => [m.a, m.b]).map((c) => versMonde(avant, avant.coins.find((x) => x.id === c)!));
  // Les deux bouts du mur, d'un angle à l'autre.
  const a = bouts.reduce((x, y) => (distance(y, bouts[0]!) > distance(x, bouts[0]!) ? y : x));
  const b = bouts.reduce((x, y) => (distance(y, a) > distance(x, a) ? y : x));
  const fini = genre === 'muret' ? laisserPasser(r, [a, b]) : r;
  return fini.ok ? { ...fini, mur: cible } : fini;
}

/** Change tout le sol d'une pièce, même en plusieurs morceaux, et retire ce qui y était peint. Sous une halle, `SANS_SOL` l'enlève : on revoit le terrain. */
export function changerSolSalle(etat: EtatJeu, maisonId: string, pieceId: string, sol: string): ResultatMur {
  if (sol !== SANS_SOL && !Object.hasOwn(SOLS, sol)) return echec('Ce sol n’existe pas.');
  const id = pieceId.split('~')[0];
  return repeindre(etat, maisonId, (m) => {
    const s = m.salles.find((x) => x.id === id && !x.cour);
    if (!s) return 'Cette pièce n’existe plus.';
    if (sol === SANS_SOL && !hallesDe(m).has(s.id)) return 'Seul un toit sur poteaux peut se passer de sol.';
    const net = sansPeinture(m, s.id);
    return s.sol === sol ? net : { ...net, salles: net.salles.map((x) => (x.id === s.id ? { ...x, sol } : x)) };
  });
}

/** Change le sol d'une pièce, le matériau de tous ses murs, ou les deux. */
export function changerPiece(etat: EtatJeu, maisonId: string, pieceId: string, choix: { sol?: string; mur?: string }): ResultatDetaille {
  const m = batiDe(etat, maisonId);
  const id = pieceId.split('~')[0]!;
  if (!m) return echec(INTROUVABLE.maison);
  if (!m.pieces.some((p) => (p.salle ?? p.id) === id)) return echec(INTROUVABLE.piece);
  let r: ResultatDetaille = { ok: true, etat };
  if (choix.sol !== undefined) r = changerSolSalle(etat, maisonId, id, choix.sol);
  const { mur } = choix;
  if (r.ok && mur !== undefined) {
    if (!Object.hasOwn(MURS, mur)) return echec('Ce mur n’existe pas.');
    // Les siens seulement : pas le bout de façade de la pièce voisine, dans le prolongement.
    r = repeindre(r.etat, maisonId, (x) => {
      const siens = new Set(x.salles.find((s) => s.id === id)?.murs);
      return x.murs.every((y) => !siens.has(y.id) || y.materiau === mur) ? x : { ...x, murs: x.murs.map((y) => (siens.has(y.id) ? { ...y, materiau: mur } : y)) };
    });
  }
  return r.ok ? { ok: true, etat: r.etat, cible: { genre: 'piece', maisonId, pieceId: id } } : r;
}
export const changerSol = (etat: EtatJeu, maisonId: string, pieceId: string, sol: string): ResultatDetaille => changerPiece(etat, maisonId, pieceId, { sol });
export const changerMur = (etat: EtatJeu, maisonId: string, pieceId: string, mur: string): ResultatDetaille => changerPiece(etat, maisonId, pieceId, { mur });

// ───────────────────────────── Bouger, tourner, copier ─────────────────────────────

/** Contours qui disent où est un bâti : ses pièces, et ses murs. */
const etendue = (m: PlanMurs): Vec[][] => [...contoursMonde(m), m.coins.map((c) => versMonde(m, c))];

/** Met un bâti à sa place dans l'état, et le relie à ceux qu'il touche mur contre mur. `ancien` : celui qu'il remplace. `essai` : on veut seulement savoir si c'est possible. */
export function installerBati(etat: EtatJeu, m: PlanMurs, n: Numeros, ancien: PlanMaison | null, meubles: readonly MeublePose[] = [], essai = false): ResultatMur {
  const { enceintes = [], ...reste } = etat;
  const poser = (liste: readonly PlanMaison[], ici: boolean): PlanMaison[] => {
    const sans = liste.filter((x) => x !== ancien);
    if (!ici) return sans;
    const i = ancien ? liste.indexOf(ancien) : -1;
    return i < 0 ? [...sans, m] : [...sans.slice(0, i), m, ...sans.slice(i)];
  };
  const couvert = m.pieces.length > 0;
  const libres = poser(enceintes, !couvert);
  const pose: EtatJeu = { ...reste, maisons: poser(etat.maisons, couvert), ...(libres.length && { enceintes: libres }), meubles: meubles.length ? [...etat.meubles, ...meubles] : etat.meubles };
  const faute = fauteBati(pose, m);
  if (faute) return refuser(faute);
  const murs = mursMonde(m);
  const voisins = batisAutour(pose, boiteMaison(m), 1).filter((x) => x.id !== m.id && mursMonde(x).some(([a, b]) => murs.some(([c, d]) => seTouchent(a, b, c, d))));
  // Sans meuble de jardin à ranger, presque rien d'autre ne peut refuser : l'appelant vérifie la position finale en entier.
  if (essai && !meublesDehorsAutour(pose, boiteMaison(m)).some((x) => x.maisonId === null)) return { ok: true, etat: pose };
  const taille = (x: PlanMaison): number => contoursMonde(x).reduce((s, c) => s + Math.abs(aire(c)), 0);
  const anciens = [m as PlanMaison, ...voisins].sort((x, y) => taille(y) - taille(x));
  const groupe: PlanMurs[] = [];
  for (const x of anciens) {
    const p = prendre(pose, n, x);
    if (refusee(p)) return p;
    groupe.push(p);
  }
  const avant = fondre(groupe);
  return conclure({ etat: pose, n, anciens, avant, voulu: avant, neufs: murs, deja: voisins.flatMap(mursMonde) });
}
/** Meubles restés dans une maison rouverte : ils la suivent. */
function meublesEnAttente(etat: EtatJeu, m: PlanMurs): MeublePose[] {
  if (!m.souvenirs?.length) return [];
  const contours = m.souvenirs.map((s) => s.contour.map((c) => versMonde(m, c)));
  return meublesDehorsAutour(etat, boiteMaison(m)).filter((x) => x.maisonId === null && contours.some((c) => dansPolygone(c, x)));
}
/** L'état où un bâti (et ce qui le suit) a bougé d'un seul bloc. */
function transporter(etat: EtatJeu, ancien: PlanMaison, avant: PlanMurs, n: Numeros, faire: (r: Vec & { angle: number }) => Vec & { angle: number }, essai = false): ResultatMur {
  const suivent = new Set(meublesEnAttente(etat, avant));
  const base = suivent.size ? { ...etat, meubles: etat.meubles.map((m) => (suivent.has(m) ? { ...m, ...faire(m) } : m)) } : etat;
  for (const m of suivent) {
    const pose = faire(m);
    const { l, h } = tailleMeuble(m);
    const sol = noyau(pose, pose.angle, l, h);
    const gene = !sol.every((p) => dansTerrain(etat.terrain, p)) || !chezSoi(etat, sol) || batisAutour(etat, boite(sol), 1).some((b) => b !== ancien && mursMonde(b).some(([p, q]) => segmentDans(sol, p, q)));
    if (gene) return refuser({ raison: MEUBLE_COINCE, zone: sol });
  }
  const { x, y, angle } = faire(avant);
  return installerBati(base, { ...avant, x, y, angle }, n, ancien, [], essai);
}

const ORIGINE: Vec = { x: 0, y: 0 };
function bornerBati(etat: EtatJeu, maisonId: string, faute: Faute, r: ResultatMur | null): ResultatMur {
  if (!r?.ok) return { ...surPlace(etat, { genre: 'maison', maisonId }, faute), maisonId } as ResultatMur;
  const suite = [r.avis, ...(r.autresAvis ?? [])].filter((x): x is string => !!x && x !== faute.raison);
  return { ...r, avis: faute.raison, bloque: true, ...(faute.zone && { zone: faute.zone }), ...(suite.length && { autresAvis: suite }) };
}

/** Déplace une maison ou une enceinte de `d` (monde), avec ses meubles. Elle s'arrête à la première limite et glisse le long. */
export function deplacerBati(etat: EtatJeu, maisonId: string, d: Vec, options: OptionsGeste = {}): ResultatMur {
  if (!estPoint(d)) return echec(POSITION_ILLISIBLE);
  const essai = (v: Vec, ici = etat): ResultatMur => {
    const pris = trouverBati(ici, maisonId);
    if ('ok' in pris) return pris;
    const t = transporter(ici, pris.ancien, pris.avant, pris.n, (r) => ({ x: r.x + v.x, y: r.y + v.y, angle: r.angle }), ici !== etat);
    return t.ok ? { ...t, mouvement: { pivot: ORIGINE, angle: 0, d: v } } : t;
  };
  if (Math.hypot(d.x, d.y) < IMMOBILE) return batiDe(etat, maisonId) ? ({ ...surPlace(etat, { genre: 'maison', maisonId }), maisonId } as ResultatMur) : essai(d);
  const r = essai(d);
  if (r.ok || options.bloquer === false || !batiDe(etat, maisonId)) return r;
  const c = coinsMonde(batiDe(etat, maisonId)!);
  const reduit = alleger(etat, [...c, ...c.map((p) => plus(p, d))], maisonId);
  const { angle } = batiDe(etat, maisonId)!;
  const v = glisser(d, (x) => essai(x, reduit).ok, angle);
  if (Math.hypot(v.x, v.y) < 1e-3) return bornerBati(etat, maisonId, r, null);
  const s = essai(v);
  if (s.ok) return bornerBati(etat, maisonId, r, s);
  // Rare : la place semblait bonne, mais la réunion avec la voisine ne l'est pas. On cherche alors en vérifiant tout.
  const w = glisser(v, (x) => essai(x).ok, angle);
  return bornerBati(etat, maisonId, r, Math.hypot(w.x, w.y) < 1e-3 ? null : essai(w));
}

/** Tourne une maison ou une enceinte de `delta` radians autour de son centre (ou de `pivot`), avec ses meubles. */
export function tournerBati(etat: EtatJeu, maisonId: string, delta: number, options: OptionsGeste & { pivot?: Vec } = {}): ResultatMur {
  const pris = trouverBati(etat, maisonId);
  if ('ok' in pris) return pris;
  if (!Number.isFinite(delta) || (options.pivot && !estPoint(options.pivot))) return echec(POSITION_ILLISIBLE);
  const voulu = normaliserAngle(delta);
  if (Math.abs(voulu) < IMMOBILE) return { ...surPlace(etat, { genre: 'maison', maisonId }), maisonId } as ResultatMur;
  const c = options.pivot ?? centreBati(pris.avant);
  const essai = (a: number, ici = etat): ResultatMur => {
    const p = trouverBati(ici, maisonId);
    if ('ok' in p) return p;
    const t = transporter(ici, p.ancien, p.avant, p.n, (r) => ({ ...plus(c, tourner(moins(r, c), a)), angle: normaliserAngle(r.angle + a) }), ici !== etat);
    return t.ok ? { ...t, mouvement: { pivot: c, angle: a, d: ORIGINE } } : t;
  };
  const r = essai(voulu);
  if (r.ok || options.bloquer === false) return r;
  const rayon = Math.max(...coinsMonde(pris.avant).map((p) => distance(p, c)));
  const reduit = alleger(etat, [{ x: c.x - rayon, y: c.y - rayon }, { x: c.x + rayon, y: c.y + rayon }], maisonId);
  const a = voulu * limiter((t) => essai(voulu * t, reduit).ok);
  return bornerBati(etat, maisonId, r, Math.abs(a) < 1e-3 ? null : essai(a));
}
/** Centre d'une maison ou d'une enceinte, dans le monde. */
export function centreBati(m: PlanMaison): Vec {
  if (m.pieces.length) return centreDeGravite(contoursMonde(m));
  const b = boite((m.coins ?? []).map((c) => versMonde(m, c)));
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
}

/** Décalages essayés quand l'appelant n'en donne pas : à côté, à 1 m, dans les quatre directions puis en diagonale. */
export function decalagesPossibles(contours: readonly (readonly Vec[])[]): Vec[] {
  const b = boite(contours.flat());
  const [l, h] = [b.x1 - b.x0 + 1, b.y1 - b.y0 + 1];
  return [[l, 0], [0, h], [-l, 0], [0, -h], [l, h], [-l, h], [l, -h], [-l, -h]].map(([x, y]) => ({ x: x!, y: y! }));
}

/** Il vient d'un atelier ou de la chasse : aucun chantier ne le refait. Dans l'Atelier libre, tout se copie. */
const neSeCopiePas = (etat: EtatJeu, type: string): boolean => !!etat.simulation?.fours && (D_ATELIER.has(type) || TROPHEES.has(type));
/** Copie une maison (meubles compris, sauf ce qui ne se refait pas sur place) ou une enceinte, au décalage donné ou au premier endroit libre à côté. */
export function dupliquerBati(etat: EtatJeu, maisonId: string, decalage?: Vec): ResultatMur {
  if (decalage && !estPoint(decalage)) return echec(POSITION_ILLISIBLE);
  let faute: Faute | null = null;
  const source = batiDe(etat, maisonId);
  const contours = source && estEnMurs(source) ? etendue(source) : source ? contoursMonde(source) : [[{ x: 0, y: 0 }]];
  for (const d of decalage ? [decalage] : decalagesPossibles(contours)) {
    const pris = trouverBati(etat, maisonId);
    if ('ok' in pris) return pris;
    const { avant, n } = pris;
    const copie = copierMurs(avant, etat.meubles.filter((m) => m.maisonId === maisonId && !neSeCopiePas(etat, m.type)), n, { x: avant.x + d.x, y: avant.y + d.y, angle: avant.angle });
    const r = installerBati(etat, copie.maison, n, null, copie.meubles);
    if (r.ok) return { ...r, mouvement: { pivot: ORIGINE, angle: 0, d } };
    faute ??= r;
  }
  return decalage ? refuser(faute!) : echec('Il n’y a pas de place libre à côté pour la copie.', faute!.zone);
}
