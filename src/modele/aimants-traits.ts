import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { type Aimant, type Fixe, type Ligne, type OptionsAimant, PAS_GRILLE, PORTEES, type SensAimant, alignements, formesDe, grille, lignesDeMur, portee, resoudre } from './aimants';
import { batiDe } from './etat';
import { boite, distance, fois, moins, plus, projeter, scalaire, unitaire, versMonde } from './geometrie';
import { panDe } from './graphe';
import { batisAutour, tracesAutour } from './index-spatial';
import { mursMonde } from './murs-monde';
import { TOLERANCE, estEnMurs } from './plan';
import { ARETE_MIN, segmentsTrace } from './regles';
import { normaleMur } from './retouches';

/** Aimants d'un trait droit : un mur, une clôture, une haie, un chemin peint, tracés de coin en coin. */

/** Mots courts pour dire ce qu'un aimant a reconnu. */
export const NOMS_AIMANT: Record<SensAimant, string> = {
  premier: 'Fermer', coin: 'Coin', mur: 'Contre le mur', equerre: 'Angle droit', biais: '45°', prolongement: 'Tout droit', parallele: 'Parallèle', aligne: 'Aligné', longueur: 'Longueur ronde',
};

export interface OptionsTrait extends Pick<OptionsAimant, 'aimant' | 'distance' | 'pas' | 'doigt'> {
  /** Coins déjà posés dans cette chaîne, le premier d'abord ; le trait part du dernier. Vide : on cherche le premier coin. */
  chaine: readonly Vec[];
  /** S'accrocher aussi aux bouts et au fil des clôtures et des haies. */
  traces?: boolean;
}
export interface TraitAimante {
  point: Vec;
  /** Repères à dessiner ; `sens` dit lequel (`NOMS_AIMANT`). */
  aimants: Aimant[];
  /** Ce coin ferme la chaîne. */
  ferme: boolean;
  /** Longueur du trait (m) ; 0 pour le premier coin. */
  longueur: number;
}

/** Les murs plus loin que cela (m) ne donnent plus leur direction. */
const VOISINAGE = 8;
const DROIT = Math.PI / 2;
/** Un trait plus court que cela (m) n'a pas de direction. */
const COURT = 0.3;

const angleDe = (a: Vec, b: Vec): number => Math.atan2(b.y - a.y, b.x - a.x);
/** Écart entre deux directions, 0..π/2 : un mur n'a pas de sens. */
const ecartDirection = (a: number, b: number): number => {
  const e = Math.abs(a - b) % Math.PI;
  return Math.min(e, Math.PI - e);
};

/**
 * Un trait à moins de cet angle (radians) d'une direction qui compte la prend ; au-delà, il est voulu de travers et reste libre. Entre les
 * deux bornes, c'est la largeur du doigt qui décide (`OptionsTrait.doigt`) : de loin, on vise moins bien. Sans elle, la plus large. Un
 * très long trait ne bouge pourtant jamais de plus de `ECART_MAX` mètres.
 */
export const REDRESSE = { min: (8 * Math.PI) / 180, max: (12 * Math.PI) / 180 } as const;
const ECART_MAX = 1.6;
/** Pour le 45°, plus rare, on reste plus discret. */
const REDRESSE_BIAIS = (5 * Math.PI) / 180;
/**
 * Un mur qui part d'un autre, ou qui y va, le rejoint d'une largeur de doigt (`OptionsTrait.doigt`), et d'aussi loin au plus (m) : sinon la
 * pièce a l'air fermée, et ne l'est pas. Un mur qui longe l'autre, ou passe au-delà de son bout, n'est pas attiré.
 */
export const REJOINDRE = 0.9;
/** Pour le premier coin, on ne sait pas encore où ira le mur : à un demi-mètre d'un autre, il reste libre. */
const REJOINDRE_DEPART = 0.45;
/** Tout près d'un coin, un mur le prend au lieu de se joindre juste à côté (m), selon le doigt lui aussi. */
const PRES_DU_COIN = 0.55;
const porteeAngle = (l: number, doigt: number | undefined, sens: SensAimant): number => {
  const angle = sens === 'biais' ? REDRESSE_BIAIS : Math.max(REDRESSE.min, Math.min(REDRESSE.max, Math.atan2(1.3 * (doigt ?? Infinity), l)));
  return Math.min(ECART_MAX, l * Math.tan(angle));
};

/** Les droites qui partent de `depuis` dans des directions qui veulent dire quelque chose, la plus parlante d'abord. `portee` : pour un trait qu'on trace ; sans elle, l'aimant ordinaire, plus fin. */
function directions(depuis: Vec, liees: readonly number[], voisines: readonly number[], portee?: (sens: SensAimant) => number): Ligne[] {
  const res: Ligne[] = [];
  const vus: number[] = [];
  const ajouter = (a: number, sens: SensAimant): void => {
    if (vus.some((v) => ecartDirection(v, a) < 1e-4)) return;
    vus.push(a);
    res.push({ genre: 'angle', sens, p: depuis, u: { x: Math.cos(a), y: Math.sin(a) }, ...(portee && { portee: portee(sens) }), guide: (q) => [depuis, q] });
  };
  for (const a of liees) ajouter(a, 'prolongement');
  for (const a of liees) ajouter(a + DROIT, 'equerre');
  for (const a of voisines) {
    ajouter(a, 'parallele');
    ajouter(a + DROIT, 'equerre');
  }
  for (const a of [...liees, ...voisines]) for (const k of [1, 3]) ajouter(a + (k * Math.PI) / 4, 'biais');
  return res;
}

/** Aimant éteint, il reste de quoi rejoindre un coin ou un mur : sans cela, aucune forme ne se fermerait au doigt. */
const ACCROCHE = 0.5;

/**
 * Où poser le prochain coin, pour un doigt en `point`. L'aimant reconnaît le premier coin (qui ferme), les coins et murs déjà là,
 * l'angle droit, le 45°, le prolongement, la parallèle d'un mur voisin, l'alignement avec un autre coin et les longueurs rondes.
 * `aimant: false` : angle et longueur libres ; seuls les coins et les murs attirent encore, de plus près.
 */
export function aimanterTrait(etat: EtatJeu, point: Vec, options: OptionsTrait): TraitAimante {
  const { chaine, aimant, pas = PAS_GRILLE } = options;
  const depuis = chaine[chaine.length - 1];
  const capture = aimant ? options.distance : options.distance * ACCROCHE;
  const doigt = options.doigt ?? options.distance;
  const enDegres = (de: Vec) => (sens: SensAimant): number => porteeAngle(distance(point, de), options.doigt, sens);
  const zone = boite([point, ...(depuis ? [depuis] : [])]);
  const autour = batisAutour(etat, zone, VOISINAGE);
  const formes = autour.flatMap((m) => formesDe(m).map((f) => f.contour));
  const murs = autour.flatMap(mursMonde);
  const fils = options.traces ? tracesAutour(etat, zone).flatMap((t) => segmentsTrace(t)) : [];
  const libre = (p: Vec): boolean => !depuis || distance(p, depuis) > COURT;

  const premier = chaine.length > 2 ? chaine[0]! : null;
  const fixes: Fixe[] = [
    ...(premier ? [{ p: premier, guide: [premier], sens: 'premier' as const }] : []),
    ...[...murs, ...fils].flat().filter(libre).map((p) => ({ p, guide: [p], sens: 'coin' as const })),
  ];
  /** Le trait suit-il un mur voisin ? Sur un mètre au moins, il s'arrêtera à sa hauteur, sans se rabattre sur son bout. */
  const longe = !!depuis && libre(point) && murs.some(([a, b]) => {
    if (ecartDirection(angleDe(depuis, point), angleDe(a, b)) > Math.PI / 5 || Math.min(projeter(depuis, a, b).d, projeter(point, a, b).d) > 1.5) return false;
    const [u, l] = [unitaire(moins(b, a)), distance(a, b)];
    const [x, y] = [depuis, point].map((p) => scalaire(moins(p, a), u)).sort((p, q) => p - q) as [number, number];
    return Math.min(y, l) - Math.max(x, 0) > 1;
  });
  const bords: Ligne[] = [...lignesDeMur(murs.map(([a, b]) => [a, b])), ...lignesDeMur(fils.map(([a, b]) => [a, b]))]
    // Le mur d'où l'on part n'attire pas le trait qui le quitte : on ne trace pas par-dessus lui.
    .filter((l) => !depuis || projeter(depuis, ...l.bouts!).d > TOLERANCE)
    .map((l) => {
      const q = projeter(point, ...l.bouts!);
      const va = !options.traces && aimant && (!longe || (q.t > 1e-6 && q.t < 1 - 1e-6)) && (!depuis || (libre(point) && ecartDirection(angleDe(depuis, point), Math.atan2(l.u.y, l.u.x)) > Math.PI / 5));
      return { ...l, sens: 'mur' as const, ...(va && { portee: Math.max(portee('arete', capture), Math.min(depuis ? REJOINDRE : REJOINDRE_DEPART, doigt)) }) };
    });
  const finir = (r: { point: Vec; aimants: Aimant[] }): TraitAimante => {
    const ferme = !!premier && distance(r.point, premier) <= TOLERANCE;
    return { point: ferme ? { ...premier } : r.point, aimants: r.aimants, ferme, longueur: depuis ? distance(depuis, r.point) : 0 };
  };
  // Fermer passe avant tout : à portée, le premier coin l'emporte même sur un coin plus proche.
  if (premier && distance(point, premier) <= Math.max(TOLERANCE, Math.min(PORTEES.sommet * 1.5, capture * 1.5))) return finir({ point: premier, aimants: [{ genre: 'sommet', sens: 'premier', points: [premier] }] });
  if (!aimant) return finir(resoudre(point, fixes, bords, capture));

  const liees = depuis ? [
    ...(chaine.length > 1 ? [angleDe(chaine[chaine.length - 2]!, depuis)] : []),
    ...[...murs, ...fils].filter(([a, b]) => projeter(depuis, a, b).d <= TOLERANCE).map(([a, b]) => angleDe(a, b)),
  ] : [];
  const pres = murs.map((m) => ({ m, d: projeter(depuis ?? point, ...m).d })).filter((x) => x.d <= VOISINAGE).sort((x, y) => x.d - y.d).slice(0, 12);
  const voisines = pres.map(({ m: [a, b] }) => angleDe(a, b));
  const reference = liees[0] ?? voisines[0] ?? 0;
  const repere = { x: depuis?.x ?? 0, y: depuis?.y ?? 0, angle: reference };
  const sommets = [...formes.flat(), ...chaine.slice(0, -1)].filter(libre);
  // Dans le prolongement d'un mur : au-delà de ses bouts seulement.
  const suites = pres.slice(0, 6).filter(({ d }) => d > TOLERANCE).map(({ m: [a, b] }): Ligne => ({ genre: 'alignement', sens: 'prolongement', p: a, u: unitaire(moins(b, a)), guide: (q) => [distance(q, a) < distance(q, b) ? a : b, q] }));
  const long = depuis && distance(point, depuis) > COURT;
  // Le mur qui fermera la forme sera droit lui aussi : le coin se met d'équerre avec le premier.
  const retour = long && chaine.length > 2 ? directions(chaine[0]!, [angleDe(chaine[0]!, chaine[1]!)], [], enDegres(chaine[0]!))
    .filter((l) => l.sens !== 'biais').map((l): Ligne => ({ ...l, genre: 'alignement', sens: 'aligne' })) : [];
  const r = resoudre(point, fixes, [
    ...bords,
    ...retour,
    ...(long ? directions(depuis, liees, [...voisines, 0], enDegres(depuis)) : []),
    ...suites,
    ...alignements(point, [{ x: 0, y: 0 }], sommets, repere, capture).map((l): Ligne => ({ ...l, sens: 'aligne' })),
    ...(depuis ? [] : grille(point, { x: 0, y: 0, angle: 0 }, pas)),
  ], capture);
  // Un mur ne se joint pas juste à côté d'un coin : il le prend.
  const accole = r.aimants.find((a) => a.sens === 'mur');
  const coin = accole?.points.filter(libre).find((c) => distance(c, r.point) < Math.max(ARETE_MIN, Math.min(PRES_DU_COIN, doigt)));
  // Il a visé le coin et l'a dépassé d'un doigt : la pièce aurait l'air fermée.
  const depasse = !coin && !longe ? murs.flat().filter(libre).find((c) => distance(c, r.point) < Math.min(PRES_DU_COIN, doigt)) : undefined;
  const pris = coin ?? depasse;
  if (depuis && !options.traces && pris) return finir({ point: { ...pris }, aimants: [{ genre: 'sommet', sens: 'coin', points: [pris] }] });
  // Il ne reste qu'une liberté, le long de la direction : une longueur ronde la fixe.
  if (!long || r.aimants.length > 1 || r.aimants.some((a) => a.genre === 'sommet' || a.genre === 'arete')) return finir(r);
  if (r.aimants[0]?.genre === 'alignement') return finir(r);
  const l = distance(depuis, r.point);
  const rond = Math.max(pas, Math.round(l / pas) * pas);
  if (Math.abs(rond - l) > Math.min(PORTEES.grille, capture)) return finir(r);
  const q = plus(depuis, fois(moins(r.point, depuis), rond / l));
  return finir({ point: q, aimants: [...r.aimants.map((a) => ({ ...a, points: [depuis, q] })), { genre: 'grille', sens: 'longueur', points: [q] }] });
}

/**
 * Aimante un coin qu'on tire (`deplacerCoin`) : autres coins et murs, angles droits et 45° avec ses voisins, alignements, grille. Le coin suit
 * le doigt : ses angles se jugent en mètres, au plus `PORTEES`, et non en degrés comme un trait qu'on trace (`doigt` ne sert pas).
 */
export function aimanterCoin(etat: EtatJeu, maisonId: string, coinId: string, point: Vec, options: Pick<OptionsAimant, 'aimant' | 'distance' | 'pas' | 'doigt'>): { point: Vec; aimants: Aimant[] } {
  const m = batiDe(etat, maisonId);
  const c = m?.coins?.find((x) => x.id === coinId);
  if (!m || !estEnMurs(m) || !c) return { point, aimants: [] };
  const place = new Map(m.coins.map((x) => [x.id, versMonde(m, x)]));
  const siens = m.murs.filter((x) => x.a === coinId || x.b === coinId);
  const voisins = siens.map((x) => (x.a === coinId ? x.b : x.a));
  const ici = place.get(coinId)!;
  const loin = (p: Vec): boolean => distance(p, ici) > TOLERANCE;
  const murs = batisAutour(etat, boite([point]), VOISINAGE).flatMap(mursMonde).filter(([a, b]) => loin(a) && loin(b));
  const capture = options.aimant ? options.distance : options.distance * ACCROCHE;
  const fixes: Fixe[] = murs.flat().map((p) => ({ p, guide: [p], sens: 'coin' }));
  const bords = lignesDeMur(murs.map(([a, b]) => [a, b])).map((l): Ligne => ({ ...l, sens: 'mur' }));
  if (!options.aimant) return resoudre(point, fixes, bords, capture);
  const lignes = voisins.flatMap((v) => {
    const p = place.get(v)!;
    const autres = m.murs.filter((x) => !siens.includes(x) && (x.a === v || x.b === v)).map((x) => angleDe(p, place.get(x.a === v ? x.b : x.a)!));
    return directions(p, autres, [m.angle]);
  }).filter((l) => distance(l.p, point) > COURT);
  return resoudre(point, fixes, [
    ...bords, ...lignes,
    ...alignements(point, [{ x: 0, y: 0 }], murs.flat(), { x: 0, y: 0, angle: m.angle }, capture).map((l): Ligne => ({ ...l, sens: 'aligne' })),
    ...grille(point, { x: m.x, y: m.y, angle: m.angle }, options.pas ?? PAS_GRILLE),
  ], capture);
}

/** Aimante un mur qu'on tire (`deplacerPan`, distance de `distanceMur`) : à hauteur d'un autre coin, ou à une longueur ronde de ses voisins. */
export function aimanterPan(etat: EtatJeu, maisonId: string, murId: string, distanceM: number, options: Pick<OptionsAimant, 'aimant' | 'distance' | 'pas' | 'doigt'>): { distance: number; aimants: Aimant[] } {
  const m = batiDe(etat, maisonId);
  const n = normaleMur(etat, maisonId, murId);
  if (!options.aimant || !m || !estEnMurs(m) || !n) return { distance: distanceM, aimants: [] };
  const pan = new Set(panDe(m, murId));
  const place = new Map(m.coins.map((x) => [x.id, versMonde(m, x)]));
  const siens = [...new Set(m.murs.filter((x) => pan.has(x.id)).flatMap((x) => [x.a, x.b]))];
  const mur = m.murs.find((x) => x.id === murId)!;
  const [a, b] = [place.get(mur.a)!, place.get(mur.b)!];
  const pas = options.pas ?? PAS_GRILLE;
  let mieux = { distance: distanceM, cout: Infinity, aimants: [] as Aimant[] };
  const essayer = (d: number, portee: number, surcout: number, aimant: Aimant): void => {
    const e = Math.abs(d - distanceM);
    if (e <= Math.min(portee, options.distance) && e + surcout < mieux.cout) mieux = { distance: d, cout: e + surcout, aimants: [aimant] };
  };
  const ici = new Set(siens.map((c) => place.get(c)!));
  for (const x of batisAutour(etat, boite([a, b, plus(a, fois(n, distanceM))]), VOISINAGE)) {
    const coins = estEnMurs(x) ? x.coins.map((c) => (x === m ? place.get(c.id)! : versMonde(x, c))) : mursMonde(x).flat();
    for (const c of coins) {
      if (ici.has(c)) continue;
      const d = scalaire(moins(c, a), n);
      const t = projeter(c, plus(a, fois(n, d)), plus(b, fois(n, d))).point;
      essayer(d, PORTEES.alignement, 0, { genre: 'alignement', sens: 'aligne', points: [t, c] });
    }
  }
  for (const c of siens) {
    for (const x of m.murs) {
      if (pan.has(x.id) || (x.a !== c && x.b !== c)) continue;
      const autre = place.get(x.a === c ? x.b : x.a)!;
      const v = moins(place.get(c)!, autre);
      const l = Math.hypot(v.x, v.y);
      const pente = scalaire(v, n) / l;
      if (Math.abs(pente) < 0.2) continue;
      const voulue = l + distanceM / pente;
      essayer((Math.round(voulue / pas) * pas - l) * pente, PORTEES.grille, 0.05, { genre: 'grille', sens: 'longueur', points: [autre, plus(autre, fois(v, Math.round(voulue / pas) * pas / l))] });
    }
  }
  return { distance: mieux.distance, aimants: mieux.aimants };
}
