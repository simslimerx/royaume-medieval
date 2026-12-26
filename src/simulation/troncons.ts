import { ficheExterieur } from '../donnees/exterieur';
import { MURS, SOLS } from '../donnees/materiaux';
import type { IdMetier } from '../donnees/metiers';
import { OUVERTURES } from '../donnees/ouvertures';
import { RECETTES_PONTS, RECETTES_PORTAILS, type Recette } from '../donnees/recettes';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { modeleOuverture, recetteExterieur, recetteMur, recettePortail, recettePoste, structureDuPont } from '../economie';
import { COTE_DALLE, type Dallage, type EtatJeu, type PontPose, type TracePose } from '../jeu/contrat';
import { type PlanMaison, acceptePortail, morceauxCloture, placerOuvertures, pontsPraticables, portailsPlaces, segmentsMur, versMonde } from '../modele';
import { projeter } from '../modele/geometrie';
import { type Case, contientCase } from '../modele/masque';
import { segmentsTrace } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import type { Bout, Contenu, SolBati } from './contrat';
import { CHEVILLES, OUVRAGES } from './donnees/chantiers';
import { HEURES_JOURNEE } from './donnees/travaux';

/**
 * Ce qui se bâtit au mètre : ce que le plan VEUT (`Voulu`), ce qui est FAIT (`Bout`), et la différence, en morceaux d'un mètre au plus.
 * Géométrie et lecture seules ; ce qui change l'état est dans `ouvrages.ts`.
 */

/** Écart (m) entre deux traits que l'on tient pour le même mur. */
const JEU = 0.08;
/** Un reste plus court que cela ne compte pas. */
const MIETTE = 0.05;
/** Une porte ou un portail un peu glissé ou élargi reste le même. */
const GLISSE = 0.75;

export interface Voulu {
  cle: string;
  a: Vec;
  b: Vec;
  /** Mètres depuis le début du tracé, du pont ou du mur. */
  de: number;
  murId?: string;
}
export const familleDe = (cle: string): string => cle.slice(0, cle.indexOf('/'));
/** Se fait d'un coup : une porte, un portail. */
export const entier = (cle: string): boolean => ['porte', 'fenetre', 'portail'].includes(familleDe(cle));
const longueur = (x: { a: Vec; b: Vec }): number => Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y);
const milieu = (x: { a: Vec; b: Vec }): Vec => ({ x: (x.a.x + x.b.x) / 2, y: (x.a.y + x.b.y) / 2 });
const entre = (x: { a: Vec; b: Vec }, t: number): Vec => ({ x: x.a.x + (x.b.x - x.a.x) * t, y: x.a.y + (x.b.y - x.a.y) * t });

// ───────────── Les recettes ─────────────

export interface Ouvrage {
  /** Pour un mètre, un mètre carré (sol) ou une pièce. */
  materiaux: Contenu;
  heures: number;
  metier: IdMetier;
  niveau: number;
}
/** Sans fiche au catalogue : le niveau de sa ressource la plus rare. */
const niveauDe = (r: Recette): number => Math.max(1, ...Object.keys(r.materiaux).map((k) => RESSOURCES[k as IdRessource].niveau));
const recettes = new Map<string, Ouvrage | null>();
/** La recette d'une clé ; null si elle n'en a pas : la chose existe alors aussitôt posée. */
export function ouvrageDe(cle: string): Ouvrage | null {
  let r = recettes.get(cle);
  if (r === undefined) recettes.set(cle, (r = chiffrer(cle)));
  return r;
}
function chiffrer(cle: string): Ouvrage | null {
  const [famille, x, y] = cle.split('/') as [string, string, string];
  const de = (r: Recette, niveau: number, fois = 1): Ouvrage => ({
    materiaux: Object.fromEntries(Object.entries(r.materiaux).map(([k, q]) => [k, q! * fois * (OUVRAGES.matiere[`${famille}/${x}`] ?? 1)])), heures: r.jours * fois * HEURES_JOURNEE * OUVRAGES.rythme[famille]!, metier: r.metier, niveau,
  });
  try {
    switch (famille) {
      case 'mur': return de(recetteMur(y, x as 'plein'), MURS[y]!.niveau);
      case 'porte': case 'fenetre': return de(recettePoste(famille, x), OUVERTURES[x]?.niveau ?? 1);
      case 'trace': return de(recetteExterieur(x), ficheExterieur(x)!.niveau ?? 1);
      case 'portail': return de(RECETTES_PORTAILS[x as 'lattes'], niveauDe(RECETTES_PORTAILS[x as 'lattes']));
      case 'pont': {
        const { clous = 0, bois = 0, ...reste } = RECETTES_PONTS[x as 'bois'].materiaux;
        const r = { ...RECETTES_PONTS[x as 'bois'], materiaux: { ...reste, ...(bois + clous > 0 && { bois: bois + clous * CHEVILLES }) } };
        return de(r, x === 'bois' ? 1 : niveauDe(r), Number(y));
      }
      case 'tablier': return de(recettePoste('sol', x), SOLS[x]!.niveau, Number(y));
      case 'sol': return de(recettePoste('sol', x), SOLS[x]!.niveau);
      default: return null;
    }
  } catch {
    return null;
  }
}

// ───────────── Ce que le plan veut ─────────────

const murs = new WeakMap<PlanMaison, readonly Voulu[]>();
/** Les murs qui ne bordent aucune salle, d'une maison ou d'une enceinte ; et, pour une enceinte, ses portes. */
export function mursVoulus(h: PlanMaison): readonly Voulu[] {
  let r = murs.get(h);
  if (r) return r;
  const segments = segmentsMur(h);
  const reste = segments.filter((s) => s.type === 'libre').map((s): Voulu => ({ cle: `mur/${s.genre ?? 'plein'}/${s.mur}`, a: versMonde(h, s.a), b: versMonde(h, s.b), de: 0, ...(s.murId !== undefined && { murId: s.murId }) }));
  // De proche en proche : on suit le mur, on ne saute pas d'un bout à l'autre.
  const suite: Voulu[] = [];
  let ici = reste[0]?.a;
  while (reste.length) {
    let [k, d, retourne] = [0, Infinity, false];
    reste.forEach((s, i) => { for (const [p, r2] of [[s.a, false], [s.b, true]] as const) { const e = Math.hypot(p.x - ici!.x, p.y - ici!.y); if (e < d - 1e-6) [k, d, retourne] = [i, e, r2]; } });
    const [s] = reste.splice(k, 1) as [Voulu];
    const bon = { ...s, ...(retourne && { a: s.b, b: s.a }) };
    suite.push(bon);
    ici = bon.b;
  }
  if (!h.pieces.length) {
    for (const o of placerOuvertures(h, segments)) {
      const l = Math.hypot(o.segment.b.x - o.segment.a.x, o.segment.b.y - o.segment.a.y);
      const [u, v] = [((o.segment.b.x - o.segment.a.x) / l) * (o.largeur / 2), ((o.segment.b.y - o.segment.a.y) / l) * (o.largeur / 2)];
      suite.push({ cle: `${o.ouverture.type}/${modeleOuverture(o.ouverture)}`, a: versMonde(h, { x: o.centre.x - u, y: o.centre.y - v }), b: versMonde(h, { x: o.centre.x + u, y: o.centre.y + v }), de: 0 });
    }
  }
  murs.set(h, (r = suite));
  return r;
}
const facons = new Map(Object.entries(RECETTES_PORTAILS).map(([id, r]) => [r, id]));
export const clePortail = (cloture: string, modele: number, modeleCloture = 0): string => `portail/${facons.get(recettePortail(cloture, modele, modeleCloture))}`;
const traits = new WeakMap<TracePose, readonly Voulu[]>();
/** Une clôture et ses portails, une haie, une guirlande… du début à la fin. */
export function traceVoulue(t: TracePose): readonly Voulu[] {
  let r = traits.get(t);
  if (r) return r;
  const lignes = acceptePortail(t.type) ? morceauxCloture(t) : [[...t.trace, ...(t.ferme ? [t.trace[0]!] : [])]];
  const places = acceptePortail(t.type) ? portailsPlaces(t) : [];
  const suite = [
    ...lignes.map((l) => ({ l, portail: null as string | null })),
    ...places.map(({ portail, a, b }) => ({ l: [a, b], portail: clePortail(t.type, portail.modele, t.modele) })),
  ].map((x) => ({ ...x, de: abscisse(t, x.l[0]!) })).sort((x, y) => x.de - y.de);
  r = suite.flatMap(({ l, portail, de }) => {
    let s = de;
    return l.slice(1).map((b, i): Voulu => {
      const v = { cle: portail ?? `trace/${t.type}`, a: l[i]!, b, de: s };
      s += longueur(v);
      return v;
    });
  });
  traits.set(t, r);
  return r;
}
/** À combien de mètres du début se trouve ce point du tracé. */
function abscisse(t: TracePose, p: Vec): number {
  let [s, mieux, d] = [0, 0, Infinity];
  for (const [a, b] of segmentsTrace(t)) {
    const x = projeter(p, a, b);
    if (x.d < d - 1e-9) [d, mieux] = [x.d, s + x.t * Math.hypot(b.x - a.x, b.y - a.y)];
    s += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return mieux;
}
export const clesPont = (sol: string, largeur: number): string[] => [`pont/${structureDuPont(sol)}/${largeur}`, `tablier/${sol}/${largeur}`];
/** Le pont, puis le sol qu'il porte : repeindre un pont ne le rebâtit pas. */
export const pontVoulu = (p: PontPose): readonly Voulu[] => clesPont(p.sol, p.largeur).map((cle) => ({ cle, a: p.a, b: p.b, de: 0 }));

/** Ce que veut un chantier au mètre, d'après son identifiant ; null si cela n'est plus dans le plan. */
export function voulusDe(etat: EtatJeu, genre: string, id: string): { voulus: readonly Voulu[]; source: object } | null {
  if (genre === 'mur') {
    const h = planDuMur(etat, id);
    return h ? { voulus: mursVoulus(h), source: h } : null;
  }
  if (genre === 'trace') {
    const t = etat.traces.find((x) => x.id === id);
    return t ? { voulus: traceVoulue(t), source: t } : null;
  }
  const p = etat.ponts?.find((x) => x.id === id);
  return p ? { voulus: pontVoulu(p), source: p } : null;
}
export const SUFFIXE_MURS = '/murs';
export function planDuMur(etat: EtatJeu, id: string): PlanMaison | undefined {
  const plan = id.slice(0, -SUFFIXE_MURS.length);
  return etat.maisons.find((x) => x.id === plan) ?? etat.enceintes?.find((x) => x.id === plan);
}

// ───────────── La différence ─────────────

type Plage = [number, number];
/** Parties de `v` que couvrent ces traits, en mètres depuis `v.a`. */
export function plagesCouvertes(v: { a: Vec; b: Vec }, bouts: readonly { a: Vec; b: Vec }[]): Plage[] {
  const l = longueur(v);
  if (!l) return [];
  const [ux, uy] = [(v.b.x - v.a.x) / l, (v.b.y - v.a.y) / l];
  const [x0, x1, y0, y1] = [Math.min(v.a.x, v.b.x) - JEU, Math.max(v.a.x, v.b.x) + JEU, Math.min(v.a.y, v.b.y) - JEU, Math.max(v.a.y, v.b.y) + JEU];
  const res: Plage[] = [];
  for (const { a, b } of bouts) {
    if ((a.x < x0 && b.x < x0) || (a.x > x1 && b.x > x1) || (a.y < y0 && b.y < y0) || (a.y > y1 && b.y > y1)) continue;
    if (Math.abs((a.x - v.a.x) * uy - (a.y - v.a.y) * ux) > JEU || Math.abs((b.x - v.a.x) * uy - (b.y - v.a.y) * ux) > JEU) continue;
    const [s, t] = [(a.x - v.a.x) * ux + (a.y - v.a.y) * uy, (b.x - v.a.x) * ux + (b.y - v.a.y) * uy];
    const p: Plage = [Math.max(0, Math.min(s, t)), Math.min(l, Math.max(s, t))];
    if (p[1] > p[0] + 1e-6) res.push(p);
  }
  res.sort((p, q) => p[0] - q[0]);
  const unies: Plage[] = [];
  for (const p of res) {
    const d = unies[unies.length - 1];
    if (d && p[0] <= d[1] + MIETTE) d[1] = Math.max(d[1], p[1]);
    else unies.push([...p]);
  }
  return unies;
}
/** Ce que ces traits ne couvrent pas de `v`. */
export function plagesNues(v: { a: Vec; b: Vec }, bouts: readonly { a: Vec; b: Vec }[]): Plage[] {
  const res: Plage[] = [];
  let t = 0;
  const l = longueur(v);
  for (const [p, q] of plagesCouvertes(v, bouts)) {
    if (p > t + MIETTE) res.push([t, p]);
    t = Math.max(t, q);
  }
  if (l > t + MIETTE) res.push([t, l]);
  return res;
}
export const partDe = <T extends { a: Vec; b: Vec }>(v: T, [p, q]: Plage): T => {
  const l = longueur(v) || 1;
  return { ...v, a: p <= 0 ? v.a : entre(v, p / l), b: q >= l ? v.b : entre(v, q / l) };
};
/** Est-ce la même porte, au même endroit ? */
export const memePlace = (x: { a: Vec; b: Vec }, y: { a: Vec; b: Vec }): boolean => {
  const [p, q] = [milieu(x), milieu(y)];
  return Math.hypot(p.x - q.x, p.y - q.y) < GLISSE;
};

/** Un morceau à faire : un mètre de mur, un portail, quelques cases de sol. */
export interface Morceau {
  cle: string;
  a: Vec;
  b: Vec;
  /** Mètres, mètres carrés ou pièces. */
  quantite: number;
  heures: number;
  materiaux: Contenu;
  metier: IdMetier;
  niveau: number;
  cases?: readonly Case[];
}
export const morceau = (cle: string, a: Vec, b: Vec, quantite: number, cases?: readonly Case[]): Morceau => {
  const o = ouvrageDe(cle)!;
  return { cle, a, b, quantite, heures: o.heures * quantite, materiaux: Object.fromEntries(Object.entries(o.materiaux).map(([r, q]) => [r, q! * quantite])), metier: o.metier, niveau: o.niveau, ...(cases && { cases }) };
};
/** Ce qui manque encore, dans l'ordre où on le bâtira. */
export function manquants(voulus: readonly Voulu[], bouts: readonly Bout[]): Morceau[] {
  const res: Morceau[] = [];
  const parCle = new Map<string, readonly Bout[]>();
  for (const v of voulus) {
    if (!ouvrageDe(v.cle)) continue;
    let siens = parCle.get(v.cle);
    if (!siens) parCle.set(v.cle, (siens = bouts.filter((b) => b.cle === v.cle)));
    if (entier(v.cle)) {
      if (!siens.some((b) => memePlace(b, v))) res.push(morceau(v.cle, v.a, v.b, 1));
      continue;
    }
    for (const [p, q] of plagesNues(v, siens)) {
      const n = Math.max(1, Math.ceil((q - p) / OUVRAGES.morceau - 1e-6));
      for (let i = 0; i < n; i++) {
        const x = partDe(v, [p + ((q - p) * i) / n, p + ((q - p) * (i + 1)) / n]);
        res.push(morceau(v.cle, x.a, x.b, (q - p) / n));
      }
    }
  }
  return res;
}

// ───────────── Ce qui sert déjà ─────────────

/** Les ponts où l'on passe : entièrement bâtis, tablier compris, même si l'ancien sol y est encore. */
const services = new WeakMap<object, { bouts: unknown; ponts: readonly PontPose[] }>();
const passable = (p: PontPose, bouts: readonly Bout[]): boolean => ['pont', 'tablier'].every((f) => !plagesNues(p, bouts.filter((b) => familleDe(b.cle) === f)).length);
export function pontsEnService(etat: EtatJeu): readonly PontPose[] {
  const tous = pontsPraticables(etat);
  const bouts = etat.simulation?.ouvrages?.bouts;
  if (!bouts || !etat.ponts) return tous;
  const connu = services.get(etat.ponts);
  if (connu?.bouts === bouts) return connu.ponts;
  const siens = new Set(etat.ponts);
  const ponts = tous.filter((p) => !siens.has(p) || passable(p, bouts));
  services.set(etat.ponts, { bouts, ponts });
  return ponts;
}
/** Les sols où l'on marche vraiment. */
export const solsEnService = (etat: EtatJeu): readonly { id: string; sol: string; cases: Dallage['cases'] }[] =>
  etat.simulation?.ouvrages ? etat.simulation.ouvrages.sols.map((s) => ({ id: s.id, sol: s.id, cases: s.cases })) : (etat.dallages ?? []);
/** Le sol posé sous un point, d'après ce qui est bâti. */
export const solPoseEn = (sols: readonly SolBati[], p: Vec): string | null => sols.find((s) => contientCase(s.cases, Math.floor(p.x / COTE_DALLE), Math.floor(p.y / COTE_DALLE)))?.id ?? null;
/** Un tracé entièrement bâti ? */
export const traceFaite = (etat: EtatJeu, t: TracePose): boolean => !manquants(traceVoulue(t), etat.simulation!.ouvrages!.bouts).length;
