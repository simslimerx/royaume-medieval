import { SOLS, type Carte } from '../carte/contrat';
import { ficheExterieur } from '../donnees/exterieur';
import { SOLS as SOLS_PEINTS } from '../donnees/materiaux';
import { MEUBLES } from '../donnees/meubles';
import { COTE_DALLE, type Dallage, type EtatJeu, type ExterieurPose, type MeublePose, type PontPose, type TracePose } from '../jeu/contrat';
import { type PlanMaison, acceptePortail, boiteDallage, carteDe, contoursMonde, empriseObjet, estHalle, estMeubleMural, morceauxCloture, placerOuvertures, pontsPraticables, portailsPlaces, poseMonde, sauvagesDuBloc, segmentsMur, tailleMeuble, versMonde } from '../modele';
import { batis as batisDe, boiteMaison } from '../modele/etat';
import { contient, projeter } from '../modele/geometrie';
import { batisAutour, boiteTrace, elargir, meublesDeMaison, meublesDehorsAutour, objetsAutour, tracesAutour } from '../modele/index-spatial';
import { contientCase } from '../modele/masque';
import { gene, rayonSauvage, sauvagesPres } from '../modele/monde';
import { rayonPied, segmentsTrace } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import { type Boite, rectangle } from '../rendu/formes';
import { estDebout, estFait } from './bati';
import type { Parcelle } from './contrat';
import { MARCHE } from './donnees/travaux';
import type { Porte } from './portes';

/**
 * Où l'on peut marcher : une grille de 1 m, calculée par tuiles de 32 m à la première visite et gardée tant que rien n'y change.
 * Chaque case a un coût (0 : infranchissable) et un point de passage, d'ordinaire son centre, écarté des murs s'il le faut.
 * Les murs, murets et clôtures ne sont pas dans les cases : ce sont des traits, à n'importe quel angle, qu'aucun pas ne coupe. Une rangée
 * de poteaux n'arrête personne. Les meubles sont des obstacles mous : on les contourne s'il y a la place, on les enjambe sinon.
 */
const T = 32;
/** Finesse des coûts rangés sur un octet. */
const FIN = 20;
/** Écart voulu entre un point de passage et un mur (m). */
const ECART_MUR = 0.25;
const PONT_LARGEUR_MIN = 0.75;
const COUT_SOL = SOLS.map((s) => Math.round(MARCHE[s] * FIN));

export type Mur = readonly [Vec, Vec];
/** Passage par une porte, d'une case à l'autre. */
export interface Lien {
  vers: number;
  points: readonly Vec[];
  longueur: number;
  porte: Porte;
}
interface Tuile {
  couts: Uint8Array;
  murs: readonly Mur[];
  /** Embrasures des portes : on ne les franchit que par leur passage (`liensDe`). */
  seuils: readonly Mur[];
  /** 1 : un mur passe assez près pour gêner un pas. */
  pres: Uint8Array | null;
  /** Emprise des meubles et des objets : à contourner de préférence. */
  mous: readonly (readonly Vec[])[];
  /** Points de passage écartés de leur centre, par indice dans la tuile. */
  points: Map<number, Vec>;
  de: readonly unknown[];
}
export interface Grille {
  etat: EtatJeu;
  carte: Carte;
  cote: number;
  nb: number;
  tuiles: (Tuile | undefined)[];
  anciennes: readonly (Tuile | undefined)[];
  liens: Map<number, Lien[]> | null;
  /** Régions réunies par les ponts. */
  unions: Map<number, number> | null;
  /** Ponts en service : change quand un pont naît ou disparaît. */
  ponts: string;
  /** Champs labourés ou semés, qu'on évite de piétiner. */
  labours: Labours;
  /** Pendant une recherche : les tuiles regardées. Son résultat ne dépend que d'elles (voir le cache de `chemin.ts`). */
  suivi: Set<number> | null;
}
/** Cases cultivées, et un texte qui change avec elles. */
export interface Labours {
  texte: string;
  parcelles: readonly { id: string; cases: readonly Vec[]; boite: Boite }[];
}
export const SANS_LABOURS: Labours = { texte: '', parcelles: [] };
const boitesChamps = new WeakMap<readonly Vec[], Boite>();
export function laboursDe(parcelles: readonly Parcelle[] | undefined): Labours {
  const l = (parcelles ?? []).filter((p) => p.phase !== 'friche' && p.cases.length);
  if (!l.length) return SANS_LABOURS;
  return {
    texte: l.map((p) => `${p.id}:${p.cases.length}`).join(),
    parcelles: l.map((p) => {
      let b = boitesChamps.get(p.cases);
      if (!b) boitesChamps.set(p.cases, (b = { x0: Math.min(...p.cases.map((c) => c.x)), y0: Math.min(...p.cases.map((c) => c.y)), x1: Math.max(...p.cases.map((c) => c.x)) + 1, y1: Math.max(...p.cases.map((c) => c.y)) + 1 }));
      return { id: p.id, cases: p.cases, boite: b };
    }),
  };
}

const regions = new WeakMap<Carte, Int32Array>();
/** Régions de la carte où l'on circule à pied sans pont : un numéro par case, 0 pour l'eau et la montagne. Calculé une fois par carte. */
function regionsDe(carte: Carte): Int32Array {
  let r = regions.get(carte);
  if (r) return r;
  const { cote, sols } = carte;
  r = new Int32Array(cote * cote);
  const pile = new Int32Array(cote * cote);
  let n = 0;
  for (let i = 0; i < r.length; i++) {
    if (r[i] || !COUT_SOL[sols[i]!]) continue;
    r[i] = ++n;
    let haut = 0;
    pile[haut++] = i;
    while (haut) {
      const k = pile[--haut]!;
      const x = k % cote;
      const voir = (v: number): void => {
        if (r![v] || !COUT_SOL[sols[v]!]) return;
        r![v] = n;
        pile[haut++] = v;
      };
      if (x > 0) voir(k - 1);
      if (x < cote - 1) voir(k + 1);
      if (k >= cote) voir(k - cote);
      if (k < r.length - cote) voir(k + cote);
    }
  }
  regions.set(carte, r);
  return r;
}
/** Faux si l'eau ou la montagne séparent à coup sûr deux cases, ponts compris. Vrai ne promet rien : un mur ou un rocher peuvent encore gêner. */
export function peutEtreRelie(g: Grille, a: number, b: number): boolean {
  const r = regionsDe(g.carte);
  if (!r[a] || !r[b]) return true; // sur un pont
  if (!g.unions) {
    // Chaque pont réunit les régions de ses deux rives.
    const unions = (g.unions = new Map<number, number>());
    for (const t of pontsPraticables(g.etat)) {
      let premiere = 0;
      const [p, q] = [t.a, t.b];
      const l = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y)));
      // Un mètre de plus à chaque bout : sa tête est au bord de l'eau.
      for (let i = -1; i <= l + 1; i++) {
        const [x, y] = [Math.floor(p.x + ((q.x - p.x) * i) / l), Math.floor(p.y + ((q.y - p.y) * i) / l)];
        const n = dedans(g, x, y) ? r[y * g.cote + x]! : 0;
        if (!n) continue;
        if (!premiere) premiere = racine(unions, n);
        else if (racine(unions, n) !== racine(unions, premiere)) unions.set(racine(unions, n), racine(unions, premiere));
      }
    }
  }
  return racine(g.unions, r[a]!) === racine(g.unions, r[b]!);
}
const racine = (u: ReadonlyMap<number, number>, n: number): number => {
  while (u.has(n)) n = u.get(n)!;
  return n;
};

let derniere: Grille | null = null;
const laboursVus = new WeakMap<readonly Parcelle[], Labours>();
/** La grille d'un état. Elle ne dépend que de l'état : la garder en mémoire ne change aucun résultat. */
export function grilleDe(etat: EtatJeu, labours?: Labours): Grille {
  const carte = carteDe(etat);
  if (!carte) throw new Error('La simulation ne marche que sur la carte.');
  if (!labours) {
    const p = etat.simulation?.parcelles;
    labours = p && laboursVus.get(p);
    if (!labours) {
      labours = laboursDe(p);
      if (p) laboursVus.set(p, labours);
    }
  }
  const d = derniere;
  const e = d?.etat;
  if (
    d && e && d.carte === carte && e.maisons === etat.maisons && e.enceintes === etat.enceintes && e.exterieurs === etat.exterieurs && e.meubles === etat.meubles && e.traces === etat.traces && e.dallages === etat.dallages && e.ponts === etat.ponts &&
    e.carte!.sauvages === etat.carte!.sauvages && e.simulation?.faits === etat.simulation?.faits && e.simulation?.batis === etat.simulation?.batis && d.labours.texte === labours.texte
  ) return d;
  const nb = Math.ceil(carte.cote / T);
  const meme = d?.carte === carte ? d : null;
  derniere = {
    etat, carte, cote: carte.cote, nb, tuiles: new Array<Tuile | undefined>(nb * nb), liens: null, unions: null, labours, suivi: null,
    ponts: pontsPraticables(etat).map((p) => `${p.id}:${p.a.x},${p.a.y},${p.b.x},${p.b.y}`).join(),
    // (`map` sauterait les cases vides du tableau.)
    anciennes: meme ? Array.from(meme.tuiles, (t, i) => t ?? meme.anciennes[i]) : [],
  };
  return derniere;
}

/** Murs d'une maison dans le monde, portes ouvertes ; et ses portes. */
interface Bati {
  murs: readonly Mur[];
  seuils: readonly Mur[];
  /** Porte de chaque embrasure. */
  seuilsDe: readonly string[];
  portes: readonly { id: string; centre: Vec; normale: Vec; libre: boolean }[];
  boite: Boite;
}
const batis = new WeakMap<PlanMaison, Bati>();
export function batiDe(maison: PlanMaison): Bati {
  let b = batis.get(maison);
  if (b) return b;
  // Une rangée de poteaux laisse passer. Un muret arrête autant qu'un mur ; son portillon est une porte.
  const segments = segmentsMur(maison).filter((s) => s.genre !== 'poteaux');
  const portes = placerOuvertures(maison, segments).filter((o) => o.ouverture.type === 'porte');
  const murs: Mur[] = [];
  const seuils: Mur[] = [];
  const seuilsDe: string[] = [];
  for (const s of segments) {
    const l = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const en = (t: number): Vec => versMonde(maison, { x: s.a.x + ((s.b.x - s.a.x) * t) / l, y: s.a.y + ((s.b.y - s.a.y) * t) / l });
    // Un peu plus long que le mur : deux murs qui se rejoignent ne laissent pas de jour.
    let t = -0.05;
    for (const o of portes.filter((x) => x.segment === s).sort((x, y) => x.s - y.s)) {
      if (o.s - o.largeur / 2 > t) murs.push([en(t), en(o.s - o.largeur / 2)]);
      seuils.push([en(o.s - o.largeur / 2), en(o.s + o.largeur / 2)]);
      seuilsDe.push(o.ouverture.id);
      t = Math.max(t, o.s + o.largeur / 2);
    }
    if (l + 0.05 > t) murs.push([en(t), en(l + 0.05)]);
  }
  const o = versMonde(maison, { x: 0, y: 0 });
  b = {
    murs,
    seuils,
    seuilsDe,
    portes: portes.map((x) => {
      const n = versMonde(maison, x.segment.normale);
      return { id: x.ouverture.id, centre: versMonde(maison, x.centre), normale: { x: n.x - o.x, y: n.y - o.y }, libre: !!x.ouverture.libre };
    }),
    boite: boiteMaison(maison),
  };
  batis.set(maison, b);
  return b;
}
const clotures = new WeakMap<TracePose, Bati>();
/** Une clôture est un trait plein, percé de ses portails : autant de portes. */
function clotureDe(t: TracePose): Bati {
  let b = clotures.get(t);
  if (b) return b;
  const places = portailsPlaces(t);
  b = {
    murs: morceauxCloture(t).flatMap((l) => l.slice(1).map((q, i): Mur => [l[i]!, q])),
    seuils: places.map((p): Mur => [p.a, p.b]),
    seuilsDe: places.map((p) => p.portail.id),
    portes: places.map(({ portail, a, b: c }) => {
      const l = Math.hypot(c.x - a.x, c.y - a.y) || 1;
      return { id: portail.id, centre: { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 }, normale: { x: (a.y - c.y) / l, y: (c.x - a.x) / l }, libre: false };
    }),
    boite: boiteTrace(t),
  };
  clotures.set(t, b);
  return b;
}
/** Ce qui a des portes près de là : maisons debout, et clôtures à portails (sans maison). */
function percesAutour(g: Grille, z: Boite): { maisonId: string; bati: Bati }[] {
  return [
    ...batisAutour(g.etat, z, 1).filter((m) => estDebout(g.etat, m)).map((m) => ({ maisonId: m.id, bati: batiDe(m) })),
    ...tracesAutour(g.etat, elargir(z, 1)).filter((t) => t.portails?.length && estFait(g.etat, t.id)).map((t) => ({ maisonId: '', bati: clotureDe(t) })),
  ];
}
/** Peut-on entrer ? */
export const aUnePorte = (maison: PlanMaison): boolean => batiDe(maison).portes.length > 0;

const sens = (a: Vec, b: Vec, c: Vec): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const croise = (a: Vec, b: Vec, [c, d]: Mur): boolean => {
  if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) return false;
  return sens(a, b, c) * sens(a, b, d) <= 0 && sens(c, d, a) * sens(c, d, b) <= 0;
};

const bordTrace = (t: TracePose, p: Vec): number => Math.min(...segmentsTrace(t).map(([a, b]) => projeter(p, a, b).d));
/** Ce qui compte pour une tuile, et rien d'autre : un changement ailleurs ne l'oblige pas à se refaire. */
interface Voisinage {
  batis: readonly PlanMaison[];
  traces: readonly TracePose[];
  objets: readonly ExterieurPose[];
  meubles: readonly MeublePose[];
  ponts: readonly PontPose[];
  dallages: readonly Dallage[];
  champs: Labours['parcelles'];
}
const touche = (a: Boite, b: Boite, m: number): boolean => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
/** Un tapis se marche dessus, un lustre pend, un trophée est au mur. */
const encombre = (m: MeublePose): boolean => m.type !== 'tapis' && m.type !== 'peau_bete' && !MEUBLES[m.type]!.suspendu && !estMeubleMural(m);
function voisinage(g: Grille, b: Boite): Voisinage {
  const { etat } = g;
  const batis = batisAutour(etat, b, 2).filter((m) => touche(boiteMaison(m), b, 2) && estDebout(etat, m));
  const pres = (p: Vec, r: number): boolean => touche({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r }, b, 2);
  return {
    batis,
    traces: tracesAutour(etat, b).filter((t) => touche(boiteTrace(t), b, 3) && estFait(etat, t.id)),
    objets: objetsAutour(etat, b).filter((e) => pres(e, 4) && estFait(etat, e.id)),
    meubles: [...batis.flatMap((m) => meublesDeMaison(etat, m.id)), ...meublesDehorsAutour(etat, b).filter((m) => m.maisonId === null && pres(m, 2))].filter((m) => encombre(m) && estFait(etat, m.id)),
    ponts: pontsPraticables(etat).filter((p) => touche({ x0: Math.min(p.a.x, p.b.x), y0: Math.min(p.a.y, p.b.y), x1: Math.max(p.a.x, p.b.x), y1: Math.max(p.a.y, p.b.y) }, b, 3)),
    dallages: (etat.dallages ?? []).filter((d) => {
      const k = boiteDallage(d);
      return k && touche(k, b, 0);
    }),
    champs: g.labours.parcelles.filter((p) => touche(p.boite, b, 0)),
  };
}
function dependances(g: Grille, tx: number, ty: number, v: Voisinage): unknown[] {
  const r: unknown[] = [v.batis.length, ...v.batis, v.traces.length, ...v.traces, v.objets.length, ...v.objets, v.meubles.length, ...v.meubles, v.ponts.length, ...v.ponts, v.champs.map((p) => p.id).join(), ...v.champs.map((p) => p.cases)];
  // D'un sol peint, seulement les lignes de la tuile.
  for (const d of v.dallages) r.push(d.id, ...d.cases.lignes.slice((ty * T) / COTE_DALLE, ((ty + 1) * T) / COTE_DALLE));
  for (let y = ty - 1; y <= ty + 1; y++) {
    for (let x = tx - 1; x <= tx + 1; x++) {
      const s = x < 0 || y < 0 ? null : sauvagesDuBloc(g.etat, x, y);
      // Hors de la carte, le modèle rend chaque fois une liste neuve et vide.
      r.push(s?.length ? s : null);
    }
  }
  return r;
}

function tuile(g: Grille, tx: number, ty: number): Tuile {
  const k = ty * g.nb + tx;
  g.suivi?.add(k);
  const connue = g.tuiles[k];
  if (connue) return connue;
  const v = voisinage(g, { x0: tx * T, y0: ty * T, x1: tx * T + T, y1: ty * T + T });
  const de = dependances(g, tx, ty, v);
  const avant = g.anciennes[k];
  const t = avant && avant.de.length === de.length && avant.de.every((x, i) => x === de[i]) ? avant : fabriquer(g, tx, ty, v, de);
  g.tuiles[k] = t;
  return t;
}
/** La tuile est-elle restée la même ? */
export const memeTuile = (g: Grille, k: number, t: unknown): boolean => tuile(g, k % g.nb, Math.floor(k / g.nb)) === t;
export const tuileNumero = (g: Grille, k: number): unknown => g.tuiles[k];

function fabriquer(g: Grille, tx: number, ty: number, v: Voisinage, de: readonly unknown[]): Tuile {
  const { etat, carte, cote } = g;
  const [x0, y0] = [tx * T, ty * T];
  const b = { x0, y0, x1: x0 + T, y1: y0 + T };
  const couts = new Uint8Array(T * T);
  for (let j = 0; j < T && y0 + j < cote; j++) for (let i = 0; i < T && x0 + i < cote; i++) couts[j * T + i] = COUT_SOL[carte.sols[(y0 + j) * cote + x0 + i]!]!;
  const autour = (p: Boite, f: (i: number, c: Vec) => void): void => {
    for (let y = Math.max(y0, Math.floor(p.y0)); y < Math.min(y0 + T, cote, Math.ceil(p.y1)); y++) for (let x = Math.max(x0, Math.floor(p.x0)); x < Math.min(x0 + T, cote, Math.ceil(p.x1)); x++) f((y - y0) * T + x - x0, { x: x + 0.5, y: y + 0.5 });
  };
  const boiteDe = (pts: readonly Vec[], m: number): Boite => ({ x0: Math.min(...pts.map((p) => p.x)) - m, y0: Math.min(...pts.map((p) => p.y)) - m, x1: Math.max(...pts.map((p) => p.x)) + m, y1: Math.max(...pts.map((p) => p.y)) + m });
  const octet = (c: number): number => Math.round(c * FIN);

  // Le sol, du plus profond au plus visible : terrain, champ, sol peint, pont ; puis l'intérieur des maisons.
  for (const p of v.champs) for (const c of p.cases) if (c.x >= x0 && c.y >= y0 && c.x < x0 + T && c.y < y0 + T) couts[(c.y - y0) * T + c.x - x0] = Math.max(couts[(c.y - y0) * T + c.x - x0]!, octet(MARCHE.champ));
  for (const d of v.dallages) {
    const cout = octet(SOLS_PEINTS[d.sol]?.marche ?? MARCHE.pave);
    autour(boiteDallage(d)!, (i, c) => {
      const [u, w] = [Math.floor((c.x - 0.25) / COTE_DALLE), Math.floor((c.y - 0.25) / COTE_DALLE)];
      let n = 0;
      for (const [k, l] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) if (contientCase(d.cases, u + k, w + l)) n++;
      if (couts[i] && n >= 2) couts[i] = cout;
    });
  }
  // Un pont ouvre l'eau qu'il couvre, et un peu de ses rives.
  for (const p of v.ponts) {
    const demi = Math.max(PONT_LARGEUR_MIN, p.largeur / 2);
    const cout = octet(SOLS_PEINTS[p.sol]?.marche ?? MARCHE.pave);
    autour(boiteDe([p.a, p.b], demi), (i, c) => { if (projeter(c, p.a, p.b).d <= demi) couts[i] = cout; });
  }
  for (const m of v.batis) {
    // Sous une halle, on est dehors : le chemin y passe.
    contoursMonde(m).forEach((c, k) => {
      if (!estHalle(m, m.pieces[k]!.id)) autour(boiteDe(c, 0), (i, p) => { if (couts[i] && contient(c, p)) couts[i] = octet(MARCHE.dedans); });
    });
  }
  // Ce qui prend toute une case.
  for (const s of sauvagesPres(etat, b, 4)) {
    if (s.sorte !== 'rocher') continue;
    const r = rayonSauvage(s);
    autour({ x0: s.x - r, y0: s.y - r, x1: s.x + r, y1: s.y + r }, (i, c) => { if (Math.hypot(c.x - s.x, c.y - s.y) < r) couts[i] = 0; });
  }
  const mous: (readonly Vec[])[] = [];
  for (const e of v.objets) {
    const forme = empriseObjet(e);
    if (!forme) continue;
    mous.push(forme);
    autour(boiteDe(forme, 0), (i, c) => { if (contient(forme, c)) couts[i] = 0; });
  }
  for (const m of v.meubles) {
    const p = poseMonde(etat, m);
    const t = tailleMeuble(m);
    mous.push(rectangle(p.x, p.y, t.l, t.h, p.angle));
  }
  const clotures = v.traces.filter((t) => acceptePortail(t.type)).map(clotureDe);
  const murs = [...v.batis.map(batiDe), ...clotures].flatMap((m) => m.murs).filter((m) => touche(boiteDe(m, 0), b, 2));
  const seuils = [...v.batis.map(batiDe), ...clotures].flatMap((m) => m.seuils).filter((m) => touche(boiteDe(m, 0), b, 2));
  const points = new Map<number, Vec>();
  if (!murs.length && !mous.length) return { couts, murs, seuils, mous, pres: null, points, de };

  // Près d'un mur ou d'un meuble, le point de passage s'en écarte.
  const pres = new Uint8Array(T * T);
  const traits = [...murs, ...seuils];
  const marquer = (k: Boite): void => autour(k, (i) => void (pres[i] = 1));
  for (const m of traits) marquer(boiteDe(m, 1.6));
  for (const f of mous) marquer(boiteDe(f, 1.2));
  autour(b, (i, c) => {
    if (!pres[i] || !couts[i]) return;
    const proches = traits.filter(([p, q]) => projeter(c, p, q).d < 1.4);
    const gros = mous.filter((f) => touche(boiteDe(f, 0), { x0: c.x, y0: c.y, x1: c.x, y1: c.y }, 1.1));
    const note = (p: Vec): number => {
      let n = 0.35;
      for (const [u, w] of proches) n = Math.min(n, projeter(p, u, w).d);
      let o = 0.25;
      for (const f of gros) o = Math.min(o, contient(f, p) ? -1 : Math.min(...f.map((q, k) => projeter(p, q, f[(k + 1) % f.length]!).d)));
      return n + o * 0.6;
    };
    const ici = note(c);
    if (ici >= Math.min(ECART_MUR, 0.35) + 0.12) return;
    let mieux = ici;
    let choix = c;
    for (const dx of ECARTS) {
      for (const dy of ECARTS) {
        const p = { x: c.x + dx, y: c.y + dy };
        const e = note(p) - 0.04 * Math.hypot(dx, dy);
        if (e > mieux + 1e-6) [mieux, choix] = [e, p];
      }
    }
    if (choix !== c) points.set(i, choix);
  });
  return { couts, murs, seuils, mous, pres, points, de };
}
const ECARTS = [0, -0.2, 0.2, -0.4, 0.4] as const;

const dedans = (g: Grille, x: number, y: number): boolean => x >= 0 && y >= 0 && x < g.cote && y < g.cote;
/** Dernière tuile notée dans `suivi`. */
let derniereVue = -1;
/** Note les tuiles que regarde une recherche. Rend de quoi arrêter. */
export function suivre(g: Grille): () => Set<number> {
  const vues = new Set<number>();
  g.suivi = vues;
  derniereVue = -1;
  return () => {
    g.suivi = null;
    return vues;
  };
}
/** Coût de marche d'une case, 0 si on n'y passe pas. */
export function coutCase(g: Grille, x: number, y: number): number {
  if (!dedans(g, x, y)) return 0;
  const k = (y >> 5) * g.nb + (x >> 5);
  let t = g.tuiles[k];
  if (!t || (g.suivi && k !== derniereVue)) {
    t = tuile(g, x >> 5, y >> 5);
    if (g.suivi) derniereVue = k;
  }
  return t.couts[((y & 31) << 5) | (x & 31)]! / FIN;
}
export const coutEn = (g: Grille, p: Vec): number => coutCase(g, Math.floor(p.x), Math.floor(p.y));
export function pointCase(g: Grille, x: number, y: number): Vec {
  return tuile(g, x >> 5, y >> 5).points.get(((y & 31) << 5) | (x & 31)) ?? { x: x + 0.5, y: y + 0.5 };
}
export function presDunMur(g: Grille, x: number, y: number): boolean {
  return dedans(g, x, y) && tuile(g, x >> 5, y >> 5).pres?.[((y & 31) << 5) | (x & 31)] === 1;
}
/** Un meuble ou un objet est-il sur ce trait ? */
export function encombree(g: Grille, a: Vec, b: Vec): boolean {
  const borne = (v: number): number => Math.max(0, Math.min(g.nb - 1, Math.floor(v / T)));
  for (let y = borne(Math.min(a.y, b.y)); y <= borne(Math.max(a.y, b.y)); y++) {
    for (let x = borne(Math.min(a.x, b.x)); x <= borne(Math.max(a.x, b.x)); x++) {
      if (tuile(g, x, y).mous.some((f) => contient(f, a) || contient(f, b) || f.some((p, i) => croise(a, b, [p, f[(i + 1) % f.length]!])))) return true;
    }
  }
  return false;
}
/** Distance au mur ou à la clôture la plus proche, plafonnée à 1 m. */
export function ecartAuMur(g: Grille, p: Vec): number {
  let d = 1;
  if (!dedans(g, Math.floor(p.x), Math.floor(p.y))) return 0;
  const t = tuile(g, Math.floor(p.x / T), Math.floor(p.y / T));
  for (const [a, b] of t.murs) d = Math.min(d, projeter(p, a, b).d);
  for (const [a, b] of t.seuils) d = Math.min(d, projeter(p, a, b).d);
  return d;
}
/** Une clôture passe-t-elle par là ? Pour dire ce qui ferme un endroit. */
export const aCote = (g: Grille, p: Vec, type: 'cloture' | 'bati', rayon: number): boolean =>
  type === 'bati'
    ? batisAutour(g.etat, { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, rayon).some((m) => touche(boiteMaison(m), { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, rayon))
    : tracesAutour(g.etat, { x0: p.x - rayon, y0: p.y - rayon, x1: p.x + rayon, y1: p.y + rayon }).some((t) => ficheExterieur(t.type)?.categorie === 'cloture' && bordTrace(t, p) < rayon);
/** Aucun mur ni porte entre deux points proches ? `parPorte` : une porte ne compte pas (on est en train de la franchir). */
export function voieLibre(g: Grille, a: Vec, b: Vec, parPorte = false): boolean {
  const borne = (v: number): number => Math.max(0, Math.min(g.nb - 1, Math.floor(v / T)));
  for (let y = borne(Math.min(a.y, b.y)); y <= borne(Math.max(a.y, b.y)); y++) {
    for (let x = borne(Math.min(a.x, b.x)); x <= borne(Math.max(a.x, b.x)); x++) {
      const t = tuile(g, x, y);
      if (t.murs.some((m) => croise(a, b, m)) || (!parPorte && t.seuils.some((m) => croise(a, b, m)))) return false;
    }
  }
  return true;
}

const auSec = (g: Grille, a: Vec, b: Vec): boolean => [0, 0.25, 0.5, 0.75].every((t) => coutEn(g, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) > 0);
/** La porte dont un pas franchit l'embrasure, s'il y en a une. */
export function porteFranchie(g: Grille, a: Vec, b: Vec): Porte | null {
  for (const { maisonId, bati } of percesAutour(g, { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) })) {
    const i = bati.seuils.findIndex((s) => croise(a, b, s));
    if (i < 0) continue;
    const id = bati.seuilsDe[i]!;
    return { maisonId, ouvertureId: id, ...(bati.portes.find((o) => o.id === id)!.libre && { libre: true as const }) };
  }
  return null;
}
/** Une porte à portée de main d'un point. */
export function porteProche(g: Grille, p: Vec, rayon = 0.75): { porte: Porte; centre: Vec } | null {
  for (const { maisonId, bati } of percesAutour(g, { x0: p.x, y0: p.y, x1: p.x, y1: p.y })) {
    const x = bati.portes.find((o) => !o.libre && Math.hypot(o.centre.x - p.x, o.centre.y - p.y) <= rayon);
    if (x) return { porte: { maisonId, ouvertureId: x.id }, centre: x.centre };
  }
  return null;
}
/** Les passages de portes, par case de départ. */
export function liensDe(g: Grille): Map<number, Lien[]> {
  if (g.liens) return g.liens;
  const liens = new Map<number, Lien[]>();
  const ajouter = (de: number, l: Lien): void => void (liens.get(de)?.push(l) ?? liens.set(de, [l]));
  const perces = [
    ...batisDe(g.etat).filter((m) => estDebout(g.etat, m)).map((m) => ({ maisonId: m.id, bati: batiDe(m) })),
    ...g.etat.traces.filter((t) => t.portails?.length && estFait(g.etat, t.id)).map((t) => ({ maisonId: '', bati: clotureDe(t) })),
  ];
  for (const { maisonId, bati } of perces) {
    for (const { id, centre, normale, libre } of bati.portes) {
      const seuil = (s: number): { p: Vec; k: number; q: Vec } | null => {
        const p = { x: centre.x + normale.x * s, y: centre.y + normale.y * s };
        const c = caseVisible(g, p, 1);
        return c && voieLibre(g, centre, p, true) && auSec(g, p, pointCase(g, c.x, c.y)) ? { p, k: c.y * g.cote + c.x, q: pointCase(g, c.x, c.y) } : null;
      };
      const [a, b] = [seuil(0.45), seuil(-0.45)];
      if (!a || !b || a.k === b.k) continue;
      const porte: Porte = { maisonId, ouvertureId: id, ...(libre && { libre: true as const }) };
      const longueur = 0.9 + (libre ? 0 : MARCHE.porte) + Math.hypot(a.p.x - a.q.x, a.p.y - a.q.y) + Math.hypot(b.p.x - b.q.x, b.p.y - b.q.y);
      ajouter(a.k, { vers: b.k, points: [a.p, centre, b.p], longueur, porte });
      ajouter(b.k, { vers: a.k, points: [b.p, centre, a.p], longueur, porte });
    }
  }
  return (g.liens = liens);
}

/** Obstacles ronds près d'un trait : troncs, rochers, buissons. On les frôle, on ne les traverse pas. */
export function rondsPres(g: Grille, b: Boite): { x: number; y: number; r: number }[] {
  const res = sauvagesPres(g.etat, b, 1).filter((s) => gene(s)).map((s) => ({ x: s.x, y: s.y, r: rayonSauvage(s) }));
  for (const e of objetsAutour(g.etat, b)) if (ficheExterieur(e.type)?.categorie === 'arbre' && touche({ x0: e.x, y0: e.y, x1: e.x, y1: e.y }, b, 1) && estFait(g.etat, e.id)) res.push({ x: e.x, y: e.y, r: rayonPied(e) });
  return res;
}

/** Case franchissable la plus proche dont on voit le point de passage depuis `p`, à `rayon` cases au plus. */
export function caseVisible(g: Grille, p: Vec, rayon: number): { x: number; y: number } | null {
  const [cx, cy] = [Math.floor(p.x), Math.floor(p.y)];
  let mieux: { x: number; y: number } | null = null;
  let d = Infinity;
  for (let y = cy - rayon; y <= cy + rayon; y++) {
    for (let x = cx - rayon; x <= cx + rayon; x++) {
      if (!coutCase(g, x, y)) continue;
      const q = pointCase(g, x, y);
      const e = Math.hypot(q.x - p.x, q.y - p.y);
      if (e < d - 1e-9 && voieLibre(g, p, q)) [mieux, d] = [{ x, y }, e];
    }
  }
  return mieux;
}
/** Case franchissable la plus proche, murs ou pas : pour quelqu'un sur qui l'on vient de poser quelque chose. */
export function caseLibre(g: Grille, p: Vec, rayon = 60): Vec | null {
  const [cx, cy] = [Math.floor(p.x), Math.floor(p.y)];
  for (let r = 0; r <= rayon; r++) {
    let mieux: Vec | null = null;
    let d = Infinity;
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x += y === cy - r || y === cy + r ? 1 : Math.max(1, 2 * r)) {
        if (!coutCase(g, x, y)) continue;
        const q = pointCase(g, x, y);
        const e = Math.hypot(q.x - p.x, q.y - p.y);
        if (e < d) [mieux, d] = [q, e];
      }
    }
    if (mieux) return mieux;
  }
  return null;
}
