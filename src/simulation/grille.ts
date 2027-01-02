import { EAUX, SOLS, type Carte } from '../carte/contrat';
import { type Gue, gueSous, guesDe } from '../carte/gues';
import { ficheExterieur } from '../donnees/exterieur';
import { SOLS as SOLS_PEINTS } from '../donnees/materiaux';
import { MEUBLES, estAPlat } from '../donnees/meubles';
import { COTE_DALLE, type EtatJeu, type ExterieurPose, type MeublePose, type PontPose, type TracePose } from '../jeu/contrat';
import { type OuverturePlacee, type PlanMaison, type SegmentMur, acceptePortail, boiteDallage, carteDe, climatDe, contoursMonde, empriseObjet, estHalle, estMeubleMural, morceauxCloture, placerOuvertures, portailsPlaces, poseMonde, segmentsMur, tailleMeuble, versMonde } from '../modele';
import { batis as batisDe, boiteMaison } from '../modele/etat';
import { contient, projeter } from '../modele/geometrie';
import { batisAutour, boiteTrace, elargir, meublesDuBas, meublesDehorsAutour, objetsAutour, tracesAutour } from '../modele/index-spatial';
import { contientCase } from '../modele/masque';
import { gene, rayonSauvage, sauvagesPres } from '../modele/monde';
import { rayonPied, segmentsTrace } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import { type Boite, rectangle } from '../rendu/formes';
import { estDebout, estFait } from './bati';
import { B, type Blocs, decouperEnBlocs, regionEn } from './blocs';
import type { Parcelle } from './contrat';
import { CLOTURES_BASSES, DETOUR, GEL_PORTEUR, MARCHE } from './donnees/travaux';
import type { Porte } from './portes';
import { avecObstacles, estDeFamille } from './familles-union';
import { carresOuverts, etatDuNiveau, placesDesVolees, plancherDehors } from './niveaux-grille';
import { MARCHE_ROCHE } from './donnees/montagne';
import { MARCHE_SENTIER } from './donnees/sentiers';
import { creuseDe, creuseesA, cleRoche, estRoche, facadesDe, voisines } from './roche';
import { type CarreFoule, carresFoules } from './sentiers-etat';
import { coutsTerre, memeTerre, terreDe, terreEn, texteTerre } from './terre';
import { familleDe, memePlace, plagesCouvertes, pontsEnService, solsEnService } from './troncons';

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
/** Tout près (m) : l'arrêt devant quelqu'un que l'on vient voir. */
const PRES = 1.2;
const PONT_LARGEUR_MIN = 0.75;
const COUT_SOL = SOLS.map((s) => Math.round(MARCHE[s] * FIN));

export type Mur = readonly [Vec, Vec];
/** Passage par une porte, d'une case à l'autre. */
export interface Lien {
  vers: number;
  points: readonly Vec[];
  longueur: number;
  porte: Porte;
  /** Passage à gué, et non une porte. */
  gue?: true;
}
interface Mou {
  forme: readonly Vec[];
  boite: Boite;
}
interface Tuile {
  couts: Uint8Array;
  /** Sentiers dans l'herbe : l'état de chaque case (0 à 3), qui allège son coût. Null : aucun sentier ici. */
  foule: Uint8Array | null;
  murs: readonly Mur[];
  /** Clôtures basses : elles arrêtent, sauf qui n'a pas d'autre chemin. */
  bas: readonly Mur[];
  /** Embrasures des portes : on ne les franchit que par leur passage (`liensDe`). */
  seuils: readonly Mur[];
  /** 1 : un mur passe assez près pour gêner un pas. */
  pres: Uint8Array | null;
  /** Emprise des meubles et des objets : à contourner de préférence. */
  mous: readonly Mou[];
  /** Pour chaque case près d'un mur ou d'un meuble, les huit pas possibles (voir `pasDepuis`) : un entier par pas, calculé à la première visite. */
  pas: Uint16Array | null;
  /** Points de passage écartés de leur centre, par indice dans la tuile. */
  points: Map<number, Vec>;
  de: readonly unknown[];
  /** La boîte de chaque trait (`boitesDe`), à la première question. */
  boites?: { murs: Float64Array; bas: Float64Array; seuils: Float64Array };
}
export interface Grille {
  /** Jamais deux fois le même : même numéro, même grille, rien n'y a changé. */
  numero: number;
  etat: EtatJeu;
  carte: Carte;
  cote: number;
  nb: number;
  tuiles: (Tuile | undefined)[];
  anciennes: readonly (Tuile | undefined)[];
  liens: Map<number, Lien[]> | null;
  /** Régions réunies par les ponts ; puis par les ponts et les gués. */
  unions: Map<number, number> | null;
  unionsGues: Map<number, number> | null;
  /** Ponts en service : change quand un pont naît ou disparaît. */
  ponts: string;
  /** Champs labourés ou semés, qu'on évite de piétiner. */
  labours: Labours;
  /** Les rivières sont gelées : on y marche. */
  glace: boolean;
  /** Pendant une recherche : les tuiles regardées. Son résultat ne dépend que d'elles (voir le cache de `chemin.ts`). */
  suivi: Set<number> | null;
  /** −2 à −5, sous la montagne : tout est roche, sauf les cases ouvertes de cet étage. Absent : la surface et la mine de plain-pied. */
  etage?: number;
  ouvertes?: readonly Vec[];
  /** Blocs où l'on a bâti, creusé ou jeté un pont (`traversee.ts`) : là, la carte seule ne suffit pas. */
  batis?: ReadonlySet<number>;
}
let grilles = 0;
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

const RIVIERE = EAUX.indexOf('riviere');
const decoupes = [new WeakMap<Carte, Blocs>(), new WeakMap<Carte, Blocs>()] as const;
/** La carte par blocs, avec les régions où l'on circule à pied sans pont. Calculée une fois par carte, et une fois avec ses rivières gelées. */
export function blocsDe({ carte, glace }: Pick<Grille, 'carte' | 'glace'>): Blocs {
  const memoire = decoupes[glace ? 1 : 0];
  let r = memoire.get(carte);
  if (r) return r;
  const { cote, sols, eaux } = carte;
  const prix = COUT_SOL.map((c) => c / FIN);
  r = decouperEnBlocs(cote, glace ? (k) => (eaux[k] === RIVIERE ? MARCHE.glace : prix[sols[k]!]!) : (k) => prix[sols[k]!]!);
  memoire.set(carte, r);
  return r;
}
/** Chaque passage réunit les régions de ses deux rives. */
function unir(g: Grille, unions: Map<number, number>, passages: readonly { a: Vec; b: Vec }[]): Map<number, number> {
  const r = blocsDe(g);
  for (const { a: p, b: q } of passages) {
    let premiere = 0;
    const l = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y)));
    // Un mètre de plus à chaque bout : sa tête est au bord de l'eau.
    for (let i = -1; i <= l + 1; i++) {
      const [x, y] = [Math.floor(p.x + ((q.x - p.x) * i) / l), Math.floor(p.y + ((q.y - p.y) * i) / l)];
      const n = dedans(g, x, y) ? regionEn(r, y * g.cote + x) : 0;
      if (!n) continue;
      if (!premiere) premiere = racine(unions, n);
      else if (racine(unions, n) !== racine(unions, premiere)) unions.set(racine(unions, n), racine(unions, premiere));
    }
  }
  return unions;
}
/** Une galerie qui traverse la montagne réunit ses deux versants. */
function percer(g: Grille, unions: Map<number, number>, cases: ReadonlyMap<string, Vec> = creuseDe(g.etat).cases): Map<number, number> {
  const r = blocsDe(g);
  const vues = new Set<string>();
  for (const [cle, c] of cases) {
    if (vues.has(cle)) continue;
    let premiere = 0;
    const suite = new Map([[cle, { x: c.x, y: c.y }]]);
    for (const [k, q] of suite) {
      vues.add(k);
      for (const v of voisines(q)) {
        const u = cleRoche(v.x, v.y);
        if (cases.has(u)) { suite.set(u, v); continue; }
        const n = dedans(g, v.x, v.y) ? regionEn(r, v.y * g.cote + v.x) : 0;
        if (!n) continue;
        if (!premiere) premiere = racine(unions, n);
        else if (racine(unions, n) !== racine(unions, premiere)) unions.set(racine(unions, n), racine(unions, premiere));
      }
    }
  }
  return unions;
}
/** Faux si l'eau ou la montagne séparent à coup sûr deux cases, ponts compris (et gués, s'ils sont ouverts). Vrai ne promet rien : un mur ou un rocher peuvent encore gêner. */
export function peutEtreRelie(g: Grille, a: number, b: number, gues = false): boolean {
  if (g.etage !== undefined) return true;
  const r = blocsDe(g);
  const [ra, rb] = [regionEn(r, a), regionEn(r, b)];
  if (!ra || !rb) return true; // sur un pont
  if (ra === rb) return true;
  // L'eau comblée réunit aussi ses deux bords.
  g.unions ??= percer(g, percer(g, unir(g, new Map(), pontsEnService(g.etat))), new Map(terreDe(g.etat).remblais.map((c) => [cleRoche(c.x, c.y), c])));
  const u = gues ? (g.unionsGues ??= unir(g, new Map(g.unions), guesDe(g.carte))) : g.unions;
  return racine(u, ra) === racine(u, rb);
}
/** De la terre ferme, d'après la carte seule (sans ponts, ni rien de bâti). */
export const auSecSelonCarte = (g: Grille, x: number, y: number): boolean => (g.etage !== undefined ? coutCase(g, x, y) > 0 : dedans(g, x, y) && blocsDe(g).coutDe(y * g.cote + x) > 0);
const racine = (u: ReadonlyMap<number, number>, n: number): number => {
  while (u.has(n)) n = u.get(n)!;
  return n;
};

let derniere: Grille | null = null;
const laboursVus = new WeakMap<readonly Parcelle[], Labours>();
const profondes = new Map<number, Grille>();
/** Un étage profond de la mine : ni mur, ni porte, ni objet, seulement des cases ouvertes. */
function grilleProfonde(etat: EtatJeu, carte: Carte, etage: number): Grille {
  const ouvertes = creuseesA(etat, etage);
  const d = profondes.get(etage);
  if (d && d.carte === carte && d.ouvertes === ouvertes) return d;
  const nb = Math.ceil(carte.cote / T);
  const g: Grille = {
    numero: ++grilles, etat, carte, cote: carte.cote, nb, tuiles: new Array<Tuile | undefined>(nb * nb), liens: new Map(), unions: null, unionsGues: null, labours: SANS_LABOURS, glace: false, suivi: null, ponts: '', etage, ouvertes,
    anciennes: d?.carte === carte ? Array.from(d.tuiles, (t, i) => t ?? d.anciennes[i]) : [],
  };
  profondes.set(etage, g);
  return g;
}
const hautes = new Map<number, Grille>();
/** Un niveau de maison (`solDuNiveau`, `etages-maisons.ts`) : ses planchers, ses murs et ses meubles ; le vide partout ailleurs. */
function grilleHaute(etat: EtatJeu, carte: Carte, etage: number): Grille {
  const vue = etatDuNiveau(etat, etage);
  const d = hautes.get(etage);
  if (d && d.carte === carte && d.etat.maisons === vue.maisons && d.etat.meubles === vue.meubles && d.etat.simulation?.faits === vue.simulation?.faits && d.etat.simulation?.batis === vue.simulation?.batis) return d;
  const nb = Math.ceil(carte.cote / T);
  const g: Grille = {
    numero: ++grilles, etat: vue, carte, cote: carte.cote, nb, tuiles: new Array<Tuile | undefined>(nb * nb), liens: null, unions: null, unionsGues: null, labours: SANS_LABOURS, glace: false, suivi: null, ponts: '', etage,
    anciennes: d?.carte === carte ? Array.from(d.tuiles, (t, i) => t ?? d.anciennes[i]) : [],
  };
  hautes.set(etage, g);
  return g;
}
const estHaute = (g: Grille): boolean => g.etage !== undefined && g.etage > 0;
/** La grille d'un état. Elle ne dépend que de l'état : la garder en mémoire ne change aucun résultat. `etage` : −2 à −5 ; sinon la surface et la mine de plain-pied, qui n'en font qu'une. */
export function grilleDe(recu: EtatJeu, labours?: Labours, etage?: number): Grille {
  // Ce que les familles ont bâti arrête aussi les pas. Sans elles, c'est l'état reçu lui-même.
  const etat = avecObstacles(recu);
  const carte = carteDe(etat);
  if (!carte) throw new Error('La simulation ne marche que sur la carte.');
  if (etage !== undefined && etage < -1) return grilleProfonde(etat, carte, etage);
  if (etage !== undefined && etage > 0) return grilleHaute(etat, carte, etage);
  if (!labours) {
    const p = etat.simulation?.parcelles;
    labours = p && laboursVus.get(p);
    if (!labours) {
      labours = laboursDe(p);
      if (p) laboursVus.set(p, labours);
    }
  }
  const glace = climatDe(etat).gel >= GEL_PORTEUR;
  const d = derniere;
  const e = d?.etat;
  if (
    d && e && d.carte === carte && e.maisons === etat.maisons && e.enceintes === etat.enceintes && e.exterieurs === etat.exterieurs && e.meubles === etat.meubles && e.traces === etat.traces && e.dallages === etat.dallages && e.ponts === etat.ponts &&
    e.carte!.sauvages === etat.carte!.sauvages && e.simulation?.faits === etat.simulation?.faits && e.simulation?.batis === etat.simulation?.batis && e.simulation?.ouvrages === etat.simulation?.ouvrages && e.simulation?.sentiers?.cases === etat.simulation?.sentiers?.cases && creuseesA(e) === creuseesA(etat) && memeTerre(e, etat) && d.labours.texte === labours.texte && d.glace === glace
  ) return d;
  const nb = Math.ceil(carte.cote / T);
  const meme = d?.carte === carte ? d : null;
  derniere = {
    numero: ++grilles, etat, carte, cote: carte.cote, nb, tuiles: new Array<Tuile | undefined>(nb * nb), liens: null, unions: null, unionsGues: null, labours, glace, suivi: null,
    ponts: pontsEnService(etat).map((p) => `${p.id}:${p.a.x},${p.a.y},${p.b.x},${p.b.y}`).join() + (glace ? '/glace' : '') + (etat.simulation?.montagne ? creuseesA(etat).length : '') + (etat.simulation?.montagne?.revision ? `/r${etat.simulation.montagne.revision}` : '') + terreDe(etat).remblais.map((c) => `;${c.x},${c.y}`).join(''),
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
  if (!b) batis.set(maison, (b = murer(maison)));
  return b;
}
/** `pleins` : les parties levées d'un segment, en mètres depuis son début (absent : tout). `posee` : cette porte y est-elle ? */
function murer(maison: PlanMaison, pleins?: (s: SegmentMur) => readonly (readonly [number, number])[], posee: (o: OuverturePlacee) => boolean = () => true): Bati {
  // Une rangée de poteaux laisse passer. Un muret arrête autant qu'un mur ; son portillon est une porte.
  const segments = segmentsMur(maison).filter((s) => s.genre !== 'poteaux');
  const toutes = placerOuvertures(maison, segments).filter((o) => o.ouverture.type === 'porte');
  const portes = toutes.filter(posee);
  const murs: Mur[] = [];
  const seuils: Mur[] = [];
  const seuilsDe: string[] = [];
  for (const s of segments) {
    const l = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const en = (t: number): Vec => versMonde(maison, { x: s.a.x + ((s.b.x - s.a.x) * t) / l, y: s.a.y + ((s.b.y - s.a.y) * t) / l });
    const trous = toutes.filter((x) => x.segment === s).sort((x, y) => x.s - y.s);
    for (const [debut, fin] of pleins?.(s) ?? [[0, l]]) {
      // Un peu plus long que le mur : deux murs qui se rejoignent ne laissent pas de jour.
      let t = debut - 0.05;
      for (const o of trous) {
        if (o.s + o.largeur / 2 < debut || o.s - o.largeur / 2 > fin) continue;
        if (o.s - o.largeur / 2 > t) murs.push([en(t), en(o.s - o.largeur / 2)]);
        t = Math.max(t, o.s + o.largeur / 2);
      }
      if (fin + 0.05 > t) murs.push([en(t), en(fin + 0.05)]);
    }
    for (const o of trous) if (posee(o)) {
      seuils.push([en(o.s - o.largeur / 2), en(o.s + o.largeur / 2)]);
      seuilsDe.push(o.ouverture.id);
    }
  }
  const o = versMonde(maison, { x: 0, y: 0 });
  return {
    murs,
    seuils,
    seuilsDe,
    portes: portes.map((x) => {
      const n = versMonde(maison, x.segment.normale);
      return { id: x.ouverture.id, centre: versMonde(maison, x.centre), normale: { x: n.x - o.x, y: n.y - o.y }, libre: !!x.ouverture.libre };
    }),
    boite: boiteMaison(maison),
  };
}
/** Le dernier bâti partiel d'un plan : le même objet tant que rien n'y a changé, pour ne refaire que les tuiles touchées. */
const partiels = new WeakMap<object, { bouts: unknown; debout: boolean; texte: string; bati: Bati }>();
const enTexte = (b: Bati): string => JSON.stringify([b.murs, b.seuils]);
function partiel(de: object, bouts: unknown, debout: boolean, faire: () => Bati): Bati {
  const connu = partiels.get(de);
  if (connu && connu.bouts === bouts && connu.debout === debout) return connu.bati;
  const neuf = faire();
  const texte = enTexte(neuf);
  const bati = connu && connu.texte === texte ? connu.bati : neuf;
  partiels.set(de, { bouts, debout, texte, bati });
  return bati;
}
/** Ce qui est vraiment debout d'une maison ou d'une enceinte ; null : rien. Ses murs libres comptent là où ils sont bâtis. */
function deboutDe(etat: EtatJeu, h: PlanMaison): Bati | null {
  const bouts = etat.simulation?.ouvrages?.bouts;
  const debout = estDebout(etat, h);
  if (!bouts) return debout ? batiDe(h) : null;
  const b = partiel(h, bouts, debout, () => {
    const levees = bouts.filter((x) => familleDe(x.cle) === 'mur');
    const portes = bouts.filter((x) => familleDe(x.cle) === 'porte');
    const monde = (s: { a: Vec; b: Vec }): { a: Vec; b: Vec } => ({ a: versMonde(h, s.a), b: versMonde(h, s.b) });
    return murer(h, (s) => (s.type === 'libre' ? plagesCouvertes(monde(s), levees) : debout ? [[0, Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y)]] : []),
      ({ segment, centre }) => (segment.type !== 'libre' ? debout : h.pieces.length ? plagesCouvertes(monde(segment), levees).length > 0 : portes.some((x) => memePlace(x, monde({ a: centre, b: centre })))));
  });
  return b.murs.length || b.seuils.length ? b : null;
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
/** Ce qui est debout d'une clôture ; null : rien. Une haie qui pousse n'arrête personne. */
function clotureDebout(etat: EtatJeu, t: TracePose): Bati | null {
  const bouts = etat.simulation?.ouvrages?.bouts;
  if (!bouts || estDeFamille(t.id)) return estFait(etat, t.id) ? clotureDe(t) : null;
  const tout = clotureDe(t);
  const b = partiel(t, bouts, true, () => {
    const siens = bouts.filter((x) => x.cle === `trace/${t.type}` && x.plante === undefined);
    const portails = bouts.filter((x) => familleDe(x.cle) === 'portail');
    const pose = tout.seuils.map(([a, b]) => portails.some((x) => memePlace(x, { a, b })));
    return {
      ...tout, seuils: tout.seuils.filter((_, i) => pose[i]), seuilsDe: tout.seuilsDe.filter((_, i) => pose[i]), portes: tout.portes.filter((_, i) => pose[i]),
      murs: tout.murs.flatMap(([a, b]) => {
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return plagesCouvertes({ a, b }, siens).map(([p, q]): Mur => [{ x: a.x + ((b.x - a.x) * p) / l, y: a.y + ((b.y - a.y) * p) / l }, { x: a.x + ((b.x - a.x) * q) / l, y: a.y + ((b.y - a.y) * q) / l }]);
      }),
    };
  });
  return b.murs.length || b.seuils.length ? b : null;
}
/** Tout ce qui ferme un enclos dans cette boîte : clôtures, haies, murets et murs debout, portes et portails compris. */
export function barrieres(etat: EtatJeu, b: Boite): { murs: Mur[]; portes: Mur[] } {
  const bati = [...tracesAutour(etat, b).filter((t) => acceptePortail(t.type) && touche(boiteTrace(t), b, 0)).flatMap((t) => clotureDebout(etat, t) ?? []), ...batisAutour(etat, b, 1).flatMap((h) => deboutDe(etat, h) ?? [])];
  return { murs: bati.flatMap((x) => x.murs), portes: bati.flatMap((x) => x.seuils) };
}
/** Ce qui a des portes près de là : maisons debout, et clôtures à portails (sans maison). */
function percesAutour(g: Grille, z: Boite): { maisonId: string; bati: Bati }[] {
  if (g.etage !== undefined && !estHaute(g)) return [];
  return [
    ...batisAutour(g.etat, z, 1).flatMap((m) => ((bati) => (bati ? [{ maisonId: m.id, bati }] : []))(deboutDe(g.etat, m))),
    ...tracesAutour(g.etat, elargir(z, 1)).filter((t) => t.portails?.length).flatMap((t) => ((bati) => (bati ? [{ maisonId: '', bati }] : []))(clotureDebout(g.etat, t))),
  ];
}
const percesVus = new WeakMap<Grille, Map<number, readonly Perce[]>>();
type Perce = { maisonId: string; bati: Bati };
const AUCUN_PERCE: readonly Perce[] = [];
/** Au-delà de cette distance (m), une porte ne compte pour personne : ni à portée de main, ni sur un pas. */
const LOIN_DES_PORTES = 4;
/** La même chose, sans ce qui n'a ni porte ni seuil tout près, et gardée avec la grille. Les index de l'état rangent par blocs aux bords entiers : deux boîtes qui touchent les mêmes mètres ont la même réponse. */
function percesPres(g: Grille, z: Boite): readonly Perce[] {
  const [x0, y0] = [Math.floor(z.x0), Math.floor(z.y0)];
  const [l, h] = [Math.floor(z.x1) - x0, Math.floor(z.y1) - y0];
  if (!dedans(g, x0, y0) || l > 7 || h > 7) return percesAutour(g, z);
  let par = percesVus.get(g);
  if (!par) percesVus.set(g, (par = new Map()));
  const cle = (y0 * g.cote + x0) * 64 + h * 8 + l;
  let r = par.get(cle);
  if (!r) {
    const large = elargir({ x0, y0, x1: x0 + l + 1, y1: y0 + h + 1 }, LOIN_DES_PORTES);
    const tout = percesAutour(g, z).filter(({ bati }) => bati.portes.some(({ centre: c }) => c.x >= large.x0 && c.x <= large.x1 && c.y >= large.y0 && c.y <= large.y1) || bati.seuils.some(([a, b]) => Math.min(a.x, b.x) <= large.x1 && Math.max(a.x, b.x) >= large.x0 && Math.min(a.y, b.y) <= large.y1 && Math.max(a.y, b.y) >= large.y0));
    if (par.size > 20_000) par.clear();
    par.set(cle, (r = tout.length ? tout : AUCUN_PERCE));
  }
  return r;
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
  /** Murs levés, et clôtures debout. */
  leves: readonly Bati[];
  traces: readonly { basse: boolean; bati: Bati }[];
  objets: readonly ExterieurPose[];
  meubles: readonly MeublePose[];
  ponts: readonly PontPose[];
  dallages: ReturnType<typeof solsEnService>;
  champs: Labours['parcelles'];
}
const touche = (a: Boite, b: Boite, m: number): boolean => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
/** Un tapis se marche dessus, un lustre pend, un trophée est au mur. */
const encombre = (m: MeublePose): boolean => !estAPlat(m.type) && !MEUBLES[m.type]!.suspendu && !estMeubleMural(m);
function voisinage(g: Grille, b: Boite): Voisinage {
  const { etat } = g;
  const proches = batisAutour(etat, b, 3).filter((m) => touche(boiteMaison(m), b, 3));
  const batis = proches.filter((m) => estDebout(etat, m));
  const pres = (p: Vec, r: number): boolean => touche({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r }, b, 3);
  return {
    batis,
    leves: proches.flatMap((m) => deboutDe(etat, m) ?? []),
    traces: tracesAutour(etat, b).filter((t) => acceptePortail(t.type) && touche(boiteTrace(t), b, 3)).flatMap((t) => ((bati) => (bati ? [{ basse: CLOTURES_BASSES.has(t.type), bati }] : []))(clotureDebout(etat, t))),
    objets: objetsAutour(etat, b).filter((e) => pres(e, 4) && estFait(etat, e.id)),
    meubles: [...batis.flatMap((m) => meublesDuBas(etat, m.id)), ...meublesDehorsAutour(etat, b).filter((m) => m.maisonId === null && pres(m, 2))].filter((m) => encombre(m) && estFait(etat, m.id)),
    ponts: pontsEnService(etat).filter((p) => touche({ x0: Math.min(p.a.x, p.b.x), y0: Math.min(p.a.y, p.b.y), x1: Math.max(p.a.x, p.b.x), y1: Math.max(p.a.y, p.b.y) }, b, 3)),
    dallages: solsEnService(etat).filter((d) => {
      const k = boiteDallage({ ...d, graine: 0 });
      return k && touche(k, b, 0);
    }),
    champs: g.labours.parcelles.filter((p) => touche(p.boite, b, 0)),
  };
}
/** Ce bloc de la carte a-t-il une case de rivière ? */
function aUneRiviere({ cote, eaux }: Carte, tx: number, ty: number): boolean {
  for (let y = ty * T; y < Math.min(cote, ty * T + T); y++) for (let x = tx * T; x < Math.min(cote, tx * T + T); x++) if (eaux[y * cote + x] === RIVIERE) return true;
  return false;
}
/** Un rocher de la montagne ne gêne plus là où l'on a creusé dessous ou devant lui. */
const surRocheOuverte = (g: Grille, s: { x: number; y: number }): boolean => {
  const { cases } = creuseDe(g.etat);
  if (!cases.size || !estRoche(g.etat, Math.floor(s.x), Math.floor(s.y))) return false;
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (cases.has(cleRoche(Math.floor(s.x) + x, Math.floor(s.y) + y))) return true;
  return false;
};
const rochersPres = (g: Grille, b: Boite) => sauvagesPres(g.etat, b, 4).filter((s) => s.sorte === 'rocher' && !surRocheOuverte(g, s));
function dependances(g: Grille, tx: number, ty: number, v: Voisinage): unknown[] {
  const r: unknown[] = [g.glace && aUneRiviere(g.carte, tx, ty), v.batis.length, ...v.batis, v.leves.length, ...v.leves, v.traces.length, ...v.traces.map((t) => t.bati), v.objets.length, ...v.objets, v.meubles.length, ...v.meubles, v.ponts.length, ...v.ponts, v.champs.map((p) => p.id).join(), ...v.champs.map((p) => p.cases)];
  for (const c of creuseesDans(g, tx, ty)) r.push(c);
  const terre = texteTerre(g.etat, g.carte, tx, ty);
  r.push(terre && g.glace ? `${terre}/glace` : terre);
  for (const f of facadesPres(g, { x0: tx * T, y0: ty * T, x1: tx * T + T, y1: ty * T + T })) r.push(`${f.x},${f.y}`);
  // D'un sol peint, seulement les lignes de la tuile.
  for (const d of v.dallages) r.push(d.id, ...d.cases.lignes.slice((ty * T) / COTE_DALLE, ((ty + 1) * T) / COTE_DALLE));
  // Des sauvages, seuls les rochers prennent des cases ; les troncs se frôlent au moment de tracer le chemin (`rondsPres`).
  for (const s of rochersPres(g, { x0: tx * T, y0: ty * T, x1: tx * T + T, y1: ty * T + T })) r.push(s.id, s.x, s.y, rayonSauvage(s));
  return r;
}

/** La façade maçonnée d'une demeure creusée arrête comme un mur ; on passe par sa porte. */
const facadesPres = (g: Grille, b: Boite) => facadesDe(g.etat).murs.filter((f) => touche({ x0: f.x - 0.5, y0: f.y - 0.5, x1: f.x + 0.5, y1: f.y + 0.5 }, b, 3));
const creuseesDans = (g: Grille, tx: number, ty: number) => creuseesA(g.etat).filter((c) => c.x >> 5 === tx && c.y >> 5 === ty);
function tuile(g: Grille, tx: number, ty: number): Tuile {
  const k = ty * g.nb + tx;
  g.suivi?.add(k);
  const connue = g.tuiles[k];
  if (connue) return connue;
  if (g.etage !== undefined) return (g.tuiles[k] = estHaute(g) ? tuileHaute(g, tx, ty, g.anciennes[k]) : tuileProfonde(g, tx, ty, g.anciennes[k]));
  const v = voisinage(g, { x0: tx * T, y0: ty * T, x1: tx * T + T, y1: ty * T + T });
  const de = dependances(g, tx, ty, v);
  // Les sentiers viennent en dernier : la nuit où eux seuls ont changé, on garde tout le reste de la tuile.
  const herbe = foulesDe(g, k);
  de.push(herbe?.texte);
  const avant = g.anciennes[k];
  const meme = !!avant && avant.de.length === de.length && de.every((x, i) => x === avant.de[i] || i === de.length - 1);
  const t = !meme ? fabriquer(g, tx, ty, v, de, herbe) : avant.de[de.length - 1] === herbe?.texte ? avant : { ...avant, de, foule: foulees(g, tx, ty, v, avant.couts, herbe) };
  g.tuiles[k] = t;
  return t;
}
function tuileProfonde(g: Grille, tx: number, ty: number, avant: Tuile | undefined): Tuile {
  const de = g.ouvertes!.filter((c) => c.x >> 5 === tx && c.y >> 5 === ty);
  if (avant && avant.de.length === de.length && avant.de.every((x, i) => x === de[i])) return avant;
  const couts = new Uint8Array(T * T);
  for (const c of de) couts[((c.y & 31) << 5) | (c.x & 31)] = Math.round(MARCHE_ROCHE * FIN);
  return { couts, foule: null, murs: [], bas: [], seuils: [], mous: [], pas: null, pres: null, points: new Map(), de };
}
function tuileHaute(g: Grille, tx: number, ty: number, avant: Tuile | undefined): Tuile {
  const v = voisinage(g, { x0: tx * T, y0: ty * T, x1: tx * T + T, y1: ty * T + T });
  const de = [v.batis.length, ...v.batis, v.leves.length, ...v.leves, ...v.meubles, ...carresOuverts(g.etat).filter((c) => c.x >> 5 === tx && c.y >> 5 === ty)];
  return avant && avant.de.length === de.length && avant.de.every((x, i) => x === de[i]) ? avant : fabriquer(g, tx, ty, v, de, undefined);
}
/** La tuile est-elle restée la même ? */
export const memeTuile = (g: Grille, k: number, t: unknown): boolean => tuile(g, k % g.nb, Math.floor(k / g.nb)) === t;
export const tuileNumero = (g: Grille, k: number): unknown => g.tuiles[k];

const foulesDe = (g: Grille, k: number): CarreFoule | undefined => {
  const cases = g.etat.simulation?.sentiers?.cases;
  return cases?.length ? carresFoules(cases, g.cote).get(k) : undefined;
};
/** Un sentier ne compte que là où l'herbe est encore à nu : ni sol peint, ni champ, ni maison bâtis depuis. */
function foulees(g: Grille, tx: number, ty: number, v: Voisinage, couts: Uint8Array, herbe: CarreFoule | undefined): Uint8Array | null {
  if (!herbe) return null;
  const r = herbe.etats.slice();
  const dedans = v.batis.flatMap((m) => contoursMonde(m));
  for (let i = 0; i < r.length; i++) if (r[i]) {
    const [x, y] = [tx * T + (i & 31), ty * T + (i >> 5)];
    if (couts[i] !== COUT_SOL[g.carte.sols[y * g.cote + x]!] || dedans.some((c) => contient(c, { x: x + 0.5, y: y + 0.5 }))) r[i] = 0;
  }
  return r;
}
function fabriquer(g: Grille, tx: number, ty: number, v: Voisinage, de: readonly unknown[], herbe: CarreFoule | undefined): Tuile {
  const { etat, carte, cote } = g;
  const [x0, y0] = [tx * T, ty * T];
  const b = { x0, y0, x1: x0 + T, y1: y0 + T };
  const couts = new Uint8Array(T * T);
  // En l'air, il n'y a que les planchers des maisons.
  const haute = estHaute(g);
  if (!haute) for (let j = 0; j < T && y0 + j < cote; j++) for (let i = 0; i < T && x0 + i < cote; i++) couts[j * T + i] = COUT_SOL[carte.sols[(y0 + j) * cote + x0 + i]!]!;
  if (g.glace) for (let j = 0; j < T && y0 + j < cote; j++) for (let i = 0; i < T && x0 + i < cote; i++) if (carte.eaux[(y0 + j) * cote + x0 + i] === RIVIERE) couts[j * T + i] = Math.round(MARCHE.glace * FIN);
  const autour = (p: Boite, f: (i: number, c: Vec) => void): void => {
    for (let y = Math.max(y0, Math.floor(p.y0)); y < Math.min(y0 + T, cote, Math.ceil(p.y1)); y++) for (let x = Math.max(x0, Math.floor(p.x0)); x < Math.min(x0 + T, cote, Math.ceil(p.x1)); x++) f((y - y0) * T + x - x0, { x: x + 0.5, y: y + 0.5 });
  };
  const boiteDe = (pts: readonly Vec[], m: number): Boite => ({ x0: Math.min(...pts.map((p) => p.x)) - m, y0: Math.min(...pts.map((p) => p.y)) - m, x1: Math.max(...pts.map((p) => p.x)) + m, y1: Math.max(...pts.map((p) => p.y)) + m });
  const octet = (c: number): number => Math.round(c * FIN);

  // Le sol, du plus profond au plus visible : terrain, champ, sol peint, pont ; puis l'intérieur des maisons.
  for (const p of v.champs) for (const c of p.cases) if (c.x >= x0 && c.y >= y0 && c.x < x0 + T && c.y < y0 + T) couts[(c.y - y0) * T + c.x - x0] = Math.max(couts[(c.y - y0) * T + c.x - x0]!, octet(MARCHE.champ));
  for (const d of v.dallages) {
    const cout = octet(SOLS_PEINTS[d.sol]?.marche ?? MARCHE.pave);
    autour(boiteDallage({ ...d, graine: 0 })!, (i, c) => {
      const [u, w] = [Math.floor((c.x - 0.25) / COTE_DALLE), Math.floor((c.y - 0.25) / COTE_DALLE)];
      let n = 0;
      for (const [k, l] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) if (contientCase(d.cases, u + k, w + l)) n++;
      if (couts[i] && n >= 2) couts[i] = cout;
    });
  }
  // Ce qu'on a creusé coupe un chemin comme un pré ; un canal pris par la glace porte comme une rivière.
  if (!haute) for (const c of coutsTerre(etat, carte, tx, ty)) couts[(c.y - y0) * T + c.x - x0] = octet(c.gelee && g.glace ? MARCHE.glace : c.cout);
  // Un pont ouvre l'eau qu'il couvre, et un peu de ses rives.
  for (const p of v.ponts) {
    const demi = Math.max(PONT_LARGEUR_MIN, p.largeur / 2);
    const cout = octet(SOLS_PEINTS[p.sol]?.marche ?? MARCHE.pave);
    autour(boiteDe([p.a, p.b], demi), (i, c) => { if (projeter(c, p.a, p.b).d <= demi) couts[i] = cout; });
  }
  for (const m of v.batis) {
    // Sous une halle, on est dehors : le chemin y passe.
    contoursMonde(m).forEach((c, k) => {
      if (!estHalle(m, m.pieces[k]!.id)) autour(boiteDe(c, 0), (i, p) => { if ((haute || couts[i]) && contient(c, p)) couts[i] = octet(MARCHE.dedans); });
    });
    if (haute) for (const c of plancherDehors(m)) if (c.x >= x0 && c.y >= y0 && c.x < x0 + T && c.y < y0 + T) couts[(c.y - y0) * T + c.x - x0] = octet(MARCHE.dedans);
  }
  if (haute) for (const c of carresOuverts(etat)) if (c.x >> 5 === tx && c.y >> 5 === ty) couts[(c.y - y0) * T + c.x - x0] = octet(MARCHE.dedans);
  // Ce qui prend toute une case.
  for (const s of haute ? [] : rochersPres(g, b)) {
    const r = rayonSauvage(s);
    autour({ x0: s.x - r, y0: s.y - r, x1: s.x + r, y1: s.y + r }, (i, c) => { if (Math.hypot(c.x - s.x, c.y - s.y) < r) couts[i] = 0; });
  }
  if (!haute) for (const c of creuseesDans(g, tx, ty)) couts[(c.y - y0) * T + c.x - x0] = octet(MARCHE_ROCHE);
  const mous: Mou[] = [];
  const encombrer = (forme: readonly Vec[]): void => void mous.push({ forme, boite: boiteDe(forme, 0) });
  for (const e of v.objets) {
    const forme = empriseObjet(e);
    if (!forme) continue;
    encombrer(forme);
    autour(boiteDe(forme, 0), (i, c) => { if (contient(forme, c)) couts[i] = 0; });
  }
  for (const m of v.meubles) {
    const p = poseMonde(etat, m);
    const t = tailleMeuble(m);
    encombrer(rectangle(p.x, p.y, t.l, t.h, p.angle));
  }
  // Une échelle, un escalier se contournent, à chaque niveau qu'ils relient.
  for (const m of v.batis) for (const forme of placesDesVolees(m)) encombrer(forme);
  const pres2 = (m: Mur): boolean => touche(boiteDe(m, 0), b, 3);
  const murs = [...[...v.leves, ...v.traces.filter((t) => !t.basse).map((t) => t.bati)].flatMap((m) => m.murs).filter(pres2), ...(haute ? [] : facadesPres(g, b)).map((f): Mur => [f.a, f.b])];
  const bas = v.traces.filter((t) => t.basse).flatMap((t) => t.bati.murs).filter(pres2);
  const seuils = [...v.leves, ...v.traces.map((t) => t.bati)].flatMap((m) => m.seuils).filter(pres2);
  const points = new Map<number, Vec>();
  const foule = foulees(g, tx, ty, v, couts, herbe);
  if (!murs.length && !bas.length && !mous.length) return { couts, foule, murs, bas, seuils, mous, pas: null, pres: null, points, de };

  // Près d'un mur ou d'un meuble, le point de passage s'en écarte.
  const pres = new Uint8Array(T * T);
  const traits = [...murs, ...bas, ...seuils];
  const boites = boitesDe(traits);
  const marquer = (k: Boite): void => autour(k, (i) => void (pres[i] = 1));
  for (const m of traits) marquer(boiteDe(m, 1.6));
  for (const f of mous) marquer(elargir(f.boite, 1.2));
  autour(b, (i, c) => {
    if (!pres[i] || !couts[i]) return;
    const proches: Mur[] = [];
    for (let m = 0, k = 0; m < traits.length; m++, k += 4) {
      if (boites[k]! < c.x + 1.4 && boites[k + 1]! > c.x - 1.4 && boites[k + 2]! < c.y + 1.4 && boites[k + 3]! > c.y - 1.4 && projeter(c, traits[m]![0], traits[m]![1]).d < 1.4) proches.push(traits[m]!);
    }
    const gros: (readonly Vec[])[] = [];
    for (const { boite: k, forme } of mous) if (k.x0 < c.x + 1.1 && k.x1 > c.x - 1.1 && k.y0 < c.y + 1.1 && k.y1 > c.y - 1.1) gros.push(forme);
    const note = (p: Vec): number => {
      let n = 0.35;
      for (const [u, w] of proches) n = Math.min(n, projeter(p, u, w).d);
      let o = 0.25;
      for (const f of gros) {
        if (contient(f, p)) { o = Math.min(o, -1); continue; }
        for (let k = 0; k < f.length; k++) o = Math.min(o, projeter(p, f[k]!, f[(k + 1) % f.length]!).d);
      }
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
  return { couts, foule, murs, bas, seuils, mous, pas: new Uint16Array(T * T), pres, points, de };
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
    if (g.suivi === vues) g.suivi = null;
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
  const i = ((y & 31) << 5) | (x & 31);
  return t.foule?.[i] ? (t.couts[i]! / FIN) * MARCHE_SENTIER[t.foule[i]!]! : t.couts[i]! / FIN;
}
/** Ce que l'herbe foulée fait gagner sur cette case : 1, rien. La boue l'efface (`meteo.ts`). */
export function gainDuSentier(g: Grille, p: Vec): number {
  const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
  const e = dedans(g, x, y) ? g.tuiles[(y >> 5) * g.nb + (x >> 5)]?.foule?.[((y & 31) << 5) | (x & 31)] : 0;
  return e ? MARCHE_SENTIER[e]! : 1;
}
export const coutEn = (g: Grille, p: Vec): number => coutCase(g, Math.floor(p.x), Math.floor(p.y));
export function pointCase(g: Grille, x: number, y: number): Vec {
  return tuile(g, x >> 5, y >> 5).points.get(((y & 31) << 5) | (x & 31)) ?? { x: x + 0.5, y: y + 0.5 };
}
export function presDunMur(g: Grille, x: number, y: number): boolean {
  return dedans(g, x, y) && tuile(g, x >> 5, y >> 5).pres?.[((y & 31) << 5) | (x & 31)]! > 0;
}
/** Les huit pas d'une case à ses voisines, dans l'ordre des directions : dx, dy, longueur. */
export const PAS: readonly (readonly [number, number, number])[] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
export const LIBRE = 0;
export const ENCOMBRE = 1;
export const CLOTURE = 2;
export const MUR = 3;
/**
 * Ce qui gêne chacun des huit pas depuis une case : deux bits par pas (`LIBRE`, `ENCOMBRE`, `CLOTURE` basse, `MUR`). Tout ce qui y compte est
 * à moins de trois mètres, donc connu de la tuile : elle garde la réponse tant qu'elle vit.
 */
export function pasDepuis(g: Grille, x: number, y: number): number {
  const t = tuile(g, x >> 5, y >> 5);
  const i = ((y & 31) << 5) | (x & 31);
  if (!t.pas || !t.pres![i]) return 0;
  const connu = t.pas[i]!;
  // Tout libre ne se distingue pas de « pas encore vu » : on le note à part, dans `pres`.
  if (t.pres![i] === 2) return connu;
  const p = pointCase(g, x, y);
  let r = 0;
  for (let d = 0; d < 8; d++) {
    const [u, v] = [x + PAS[d]![0], y + PAS[d]![1]];
    if (!coutCase(g, u, v)) continue;
    const q = pointCase(g, u, v);
    const gene = voieLibre(g, p, q) ? (encombree(g, p, q) ? ENCOMBRE : LIBRE) : voieLibre(g, p, q, false, true) ? CLOTURE : MUR;
    r |= gene << (2 * d);
  }
  t.pas[i] = r;
  t.pres![i] = 2;
  return r;
}
/** Prépare d'un coup le carré de 32 m où se trouve cette case, pas compris. */
export function lireLeSol(g: Grille, x: number, y: number): void {
  if (!dedans(g, x, y)) return;
  const t = tuile(g, x >> 5, y >> 5);
  if (t.pres) for (let i = 0; i < T * T; i++) if (t.pres[i] && t.couts[i]) pasDepuis(g, ((x >> 5) << 5) | (i & 31), ((y >> 5) << 5) | (i >> 5));
}
/** Un meuble ou un objet est-il sur ce trait ? */
export function encombree(g: Grille, a: Vec, b: Vec): boolean {
  const borne = (v: number): number => Math.max(0, Math.min(g.nb - 1, Math.floor(v / T)));
  const [x0, x1, y0, y1] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
  for (let y = borne(y0); y <= borne(y1); y++) {
    for (let x = borne(x0); x <= borne(x1); x++) {
      for (const { forme: f, boite: k } of tuile(g, x, y).mous) if (x0 <= k.x1 && x1 >= k.x0 && y0 <= k.y1 && y1 >= k.y0 && (contient(f, a) || contient(f, b) || f.some((p, i) => croise(a, b, [p, f[(i + 1) % f.length]!])))) return true;
    }
  }
  return false;
}
/** Distance au mur ou à la clôture la plus proche, plafonnée à 1 m. */
export function ecartAuMur(g: Grille, p: Vec): number {
  let d = 1;
  if (!dedans(g, Math.floor(p.x), Math.floor(p.y))) return 0;
  const t = tuile(g, Math.floor(p.x / T), Math.floor(p.y / T));
  // Un trait dont la boîte est plus loin que `d` ne peut pas être plus près.
  for (const l of [t.murs, t.bas, t.seuils]) for (const [a, b] of l) {
    if (Math.min(a.x, b.x) - p.x > d || p.x - Math.max(a.x, b.x) > d || Math.min(a.y, b.y) - p.y > d || p.y - Math.max(a.y, b.y) > d) continue;
    d = Math.min(d, projeter(p, a, b).d);
  }
  return d;
}
/** Une clôture passe-t-elle par là ? Pour dire ce qui ferme un endroit. */
export const aCote = (g: Grille, p: Vec, type: 'cloture' | 'bati', rayon: number): boolean =>
  g.etage !== undefined ? false : type === 'bati'
    ? batisAutour(g.etat, { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, rayon).some((m) => touche(boiteMaison(m), { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, rayon))
    : tracesAutour(g.etat, { x0: p.x - rayon, y0: p.y - rayon, x1: p.x + rayon, y1: p.y + rayon }).some((t) => ficheExterieur(t.type)?.categorie === 'cloture' && bordTrace(t, p) < rayon);
const boitesDe = (murs: readonly Mur[]): Float64Array => {
  const r = new Float64Array(murs.length * 4);
  murs.forEach(([c, d], i) => r.set([Math.min(c.x, d.x), Math.max(c.x, d.x), Math.min(c.y, d.y), Math.max(c.y, d.y)], 4 * i));
  return r;
};
/** Ce trait, tenu dans cette boîte, coupe-t-il un de ces murs ? Le même test que `croise`, sans regarder les points des murs qui sont loin. */
function coupe(a: Vec, b: Vec, x0: number, y0: number, x1: number, y1: number, murs: readonly Mur[], boites: Float64Array): boolean {
  for (let i = 0, k = 0; i < murs.length; i++, k += 4) {
    if (x1 < boites[k]! || boites[k + 1]! < x0 || y1 < boites[k + 2]! || boites[k + 3]! < y0) continue;
    if (croise(a, b, murs[i]!)) return true;
  }
  return false;
}
/** Aucun mur ni porte entre deux points proches ? `parPorte` : une porte ne compte pas (on est en train de la franchir) ; `enjambe` : une clôture basse non plus. */
export function voieLibre(g: Grille, a: Vec, b: Vec, parPorte = false, enjambe = false): boolean {
  const borne = (v: number): number => Math.max(0, Math.min(g.nb - 1, Math.floor(v / T)));
  const [x0, x1, y0, y1] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
  for (let y = borne(y0); y <= borne(y1); y++) {
    for (let x = borne(x0); x <= borne(x1); x++) {
      const t = tuile(g, x, y);
      const k = (t.boites ??= { murs: boitesDe(t.murs), bas: boitesDe(t.bas), seuils: boitesDe(t.seuils) });
      if (coupe(a, b, x0, y0, x1, y1, t.murs, k.murs) || (!enjambe && coupe(a, b, x0, y0, x1, y1, t.bas, k.bas)) || (!parPorte && coupe(a, b, x0, y0, x1, y1, t.seuils, k.seuils))) return false;
    }
  }
  return true;
}

/** Les clôtures basses autour d'un trait. */
export function cloturesBasses(g: Grille, a: Vec, b: Vec): Mur[] {
  const borne = (v: number): number => Math.max(0, Math.min(g.nb - 1, Math.floor(v / T)));
  const r: Mur[] = [];
  for (let y = borne(Math.min(a.y, b.y)); y <= borne(Math.max(a.y, b.y)); y++) for (let x = borne(Math.min(a.x, b.x)); x <= borne(Math.max(a.x, b.x)); x++) r.push(...tuile(g, x, y).bas);
  return r;
}
/** Une rivière ou un canal : ce que l'hiver fait prendre assez pour porter. */
const eauQuiGele = (g: Grille, p: Vec): boolean => { const t = terreEn(g.etat, p); return t === 'canal' || (t === null && g.carte.eaux[Math.floor(p.y) * g.cote + Math.floor(p.x)] === RIVIERE); };
/** Marche-t-on sur une rivière gelée ? Un pont n'en est pas une. */
export const surGlace = (g: Grille, p: Vec): boolean => g.etage === undefined && (surGlaceFondue(g, p) || (g.glace && dedans(g, Math.floor(p.x), Math.floor(p.y)) && eauQuiGele(g, p) && Math.abs(coutEn(g, p) - MARCHE.glace) < 1e-6));

/** Le gué où l'on a les pieds dans l'eau, s'il y en a un. */
export const gueEn = (g: Grille, p: Vec): Gue | null => (g.etage === undefined && dedans(g, Math.floor(p.x), Math.floor(p.y)) && !coutEn(g, p) ? gueSous(g.carte, p) : null);
/** A-t-on sous les pieds une rivière qui ne porte plus ? Le dégel a surpris quelqu'un sur la glace : il regagne la rive. */
export const surGlaceFondue = (g: Grille, p: Vec): boolean => g.etage === undefined && dedans(g, Math.floor(p.x), Math.floor(p.y)) && !coutEn(g, p) && eauQuiGele(g, p) && !gueSous(g.carte, p);
/** Coût là où l'on se trouve vraiment, gué compris ; 0 : on ne peut pas y être. */
export const coutSurPlace = (g: Grille, p: Vec): number => coutEn(g, p) || (gueEn(g, p) ? MARCHE.gue : surGlaceFondue(g, p) ? MARCHE.glace : 0);
const auSec = (g: Grille, a: Vec, b: Vec): boolean => [0, 0.25, 0.5, 0.75].every((t) => coutEn(g, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) > 0);
/** Peut-on, de `a`, venir se tenir devant `b` en quelques pas ? Rien entre les deux ; et s'il y a de l'eau, un gué ou un pont tout près. */
export function jointAPied(g: Grille, a: Vec, b: Vec, loin: number): boolean {
  if (!voieLibre(g, a, b)) return false;
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.ceil(d / 0.25);
  // Pas `coutSurPlace` : il compte l'eau dégelée, d'où l'on doit pouvoir sortir.
  const passe = (q: Vec): boolean => coutEn(g, q) > 0 || gueEn(g, q) !== null;
  const sec = (t: number): boolean => passe({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  // À moins d'un pas et demi, on se touche presque.
  if (d <= PRES || Array.from({ length: n }, (_, i) => (i + 0.5) / n).every(sec)) return true;
  // De case en case, sans s'éloigner : la recherche reste courte, même d'une rive à l'autre.
  let bord = [{ q: { x: a.x, y: a.y }, x: Math.floor(a.x), y: Math.floor(a.y), fait: 0 }];
  const vues = new Map([[`${bord[0]!.x},${bord[0]!.y}`, 0]]);
  while (bord.length) {
    const suite: typeof bord = [];
    for (const c of bord) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [x, y] = [c.x + dx, c.y + dy];
      if (!dedans(g, x, y)) continue;
      const q = pointCase(g, x, y);
      const fait = c.fait + Math.hypot(q.x - c.q.x, q.y - c.q.y);
      if (fait > loin || (vues.get(`${x},${y}`) ?? Infinity) <= fait || !passe(q) || !voieLibre(g, c.q, q, true)) continue;
      if (Math.hypot(q.x - b.x, q.y - b.y) <= PRES && voieLibre(g, q, b)) return true;
      vues.set(`${x},${y}`, fait);
      suite.push({ q, x, y, fait });
    }
    bord = suite;
  }
  return false;
}
/** La porte dont un pas franchit l'embrasure, s'il y en a une. */
export function porteFranchie(g: Grille, a: Vec, b: Vec): Porte | null {
  for (const { maisonId, bati } of percesPres(g, { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) })) {
    const i = bati.seuils.findIndex((s) => croise(a, b, s));
    if (i < 0) continue;
    const id = bati.seuilsDe[i]!;
    return { maisonId, ouvertureId: id, ...(bati.portes.find((o) => o.id === id)!.libre && { libre: true as const }) };
  }
  return null;
}
/** Une porte à portée de main d'un point, parmi celles que l'on veut. */
export function porteProche(g: Grille, p: Vec, rayon = 0.75, voulue: (id: string, centre: Vec) => boolean = () => true): { porte: Porte; centre: Vec } | null {
  for (const { maisonId, bati } of (rayon <= LOIN_DES_PORTES ? percesPres : percesAutour)(g, { x0: p.x, y0: p.y, x1: p.x, y1: p.y })) {
    const x = bati.portes.find((o) => !o.libre && Math.hypot(o.centre.x - p.x, o.centre.y - p.y) <= rayon && voulue(o.id, o.centre));
    if (x) return { porte: { maisonId, ouvertureId: x.id }, centre: x.centre };
  }
  return null;
}
type LienDe = readonly [number, Lien];
/** Passages déjà trouvés autour d'une maison, d'une clôture ou d'un gué. Ils ne servent que si les tuiles regardées sont les mêmes : un arbre abattu à l'autre bout du pays n'oblige pas à tout refaire. */
const passages = new WeakMap<object, { carte: Carte; tuiles: readonly (readonly [number, unknown])[]; liens: readonly LienDe[] }>();
function memoriserLiens(g: Grille, de: object, trouver: (ajouter: (k: number, l: Lien) => void) => void): readonly LienDe[] {
  const connu = passages.get(de);
  if (connu?.carte === g.carte && connu.tuiles.every(([k, t]) => memeTuile(g, k, t))) return connu.liens;
  const liens: LienDe[] = [];
  const arreter = suivre(g);
  trouver((k, l) => void liens.push([k, l]));
  passages.set(de, { carte: g.carte, tuiles: [...arreter()].map((k) => [k, g.tuiles[k]] as const), liens });
  return liens;
}
/** Les passages de portes, par case de départ. */
export function liensDe(g: Grille): Map<number, Lien[]> {
  if (g.liens) return g.liens;
  const liens = new Map<number, Lien[]>();
  const tous = (liste: readonly LienDe[]): void => { for (const [de, l] of liste) if (!liens.get(de)?.push(l)) liens.set(de, [l]); };
  const perces = [
    ...batisDe(g.etat).flatMap((m) => ((bati) => (bati ? [{ maisonId: m.id, bati }] : []))(deboutDe(g.etat, m))),
    ...g.etat.traces.filter((t) => t.portails?.length).flatMap((t) => ((bati) => (bati ? [{ maisonId: '', bati }] : []))(clotureDebout(g.etat, t))),
  ];
  for (const { maisonId, bati } of perces) tous(memoriserLiens(g, bati, (ajouter) => {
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
  }));
  // Les gués : d'une tête à l'autre, au prix d'un long détour.
  if (!estHaute(g)) for (const gue of guesDe(g.carte)) tous(memoriserLiens(g, gue, (ajouter) => {
    const [a, b] = [gue.a, gue.b].map((p) => {
      const c = caseVisible(g, p, 1);
      return c && { p, k: c.y * g.cote + c.x, q: pointCase(g, c.x, c.y) };
    });
    if (!a || !b || a.k === b.k || !voieLibre(g, gue.a, gue.b)) return;
    const longueur = gue.longueur * MARCHE.gue + DETOUR.gue + Math.hypot(a.p.x - a.q.x, a.p.y - a.q.y) + Math.hypot(b.p.x - b.q.x, b.p.y - b.q.y);
    const porte: Porte = { maisonId: '', ouvertureId: gue.id, libre: true };
    ajouter(a.k, { vers: b.k, points: [a.p, b.p], longueur, porte, gue: true });
    ajouter(b.k, { vers: a.k, points: [b.p, a.p], longueur, porte, gue: true });
  }));
  return (g.liens = liens);
}

const PIEDS: ReadonlySet<string> = new Set(['buisson', 'rocher', 'bac_fleurs', 'lampadaire']);
/** Un objet sans emprise que l'on contourne : un arbre planté, un lampadaire. Les fleurs et les herbes se piétinent. */
const aUnPied = (e: ExterieurPose): boolean => ficheExterieur(e.type)?.categorie === 'arbre' || PIEDS.has(e.type);
/** Obstacles ronds près d'un trait : troncs, rochers, buissons. On les frôle, on ne les traverse pas. */
export function rondsPres(g: Grille, b: Boite): { x: number; y: number; r: number }[] {
  if (g.etage !== undefined) return [];
  const res = sauvagesPres(g.etat, b, 1).filter((s) => gene(s) && !surRocheOuverte(g, s)).map((s) => ({ x: s.x, y: s.y, r: rayonSauvage(s) }));
  for (const e of objetsAutour(g.etat, b)) if (aUnPied(e) && touche({ x0: e.x, y0: e.y, x1: e.x, y1: e.y }, b, 1) && estFait(g.etat, e.id)) res.push({ x: e.x, y: e.y, r: rayonPied(e) });
  return res;
}

/** Bouts de murs et de clôtures près d'un trait : un chemin ne doit pas les toucher du coude. Comme un rond minuscule. */
export function boutsPres(g: Grille, b: Boite): { x: number; y: number; r: number }[] {
  const borne = (v: number): number => Math.max(0, Math.min(g.nb - 1, Math.floor(v / T)));
  const vus = new Map<string, { x: number; y: number; r: number }>();
  for (let y = borne(b.y0 - 0.2); y <= borne(b.y1 + 0.2); y++) for (let x = borne(b.x0 - 0.2); x <= borne(b.x1 + 0.2); x++) {
    const t = tuile(g, x, y);
    for (const m of [...t.murs, ...t.bas]) for (const p of m) if (p.x > b.x0 - 0.2 && p.x < b.x1 + 0.2 && p.y > b.y0 - 0.2 && p.y < b.y1 + 0.2) vus.set(`${p.x},${p.y}`, { x: p.x, y: p.y, r: 0 });
  }
  return [...vus.values()];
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
// ───────────── Ni dans un mur, ni dans un objet ─────────────

/** À moins de tant (m) d'un mur, d'une clôture ou d'une porte, on est dedans : quelqu'un a l'épaisseur de ses épaules. */
export const EPAULES = 0.2;
const contourDe = (f: readonly Vec[], p: Vec): number => Math.min(...f.map((q, k) => projeter(p, q, f[(k + 1) % f.length]!).d));
/** Est-on dans un meuble, un objet, un tronc, un rocher ou l'eau ? */
export function dansUneChose(g: Grille, p: Vec): boolean {
  if (!coutSurPlace(g, p) || surGlaceFondue(g, p) || encombree(g, p, p)) return true;
  return rondsPres(g, { x0: p.x, y0: p.y, x1: p.x, y1: p.y }).some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r);
}
export const coince = (g: Grille, p: Vec, marge = EPAULES): boolean => ecartAuMur(g, p) < marge || dansUneChose(g, p);

/** Anneaux où l'on cherche une place autour de quelqu'un (m). */
const ANNEAUX = [0.3, 0.45, 0.6, 0.8, 1, 1.3, 1.6, 2, 2.5, 3];
/**
 * Où se ranger quand on vient de bâtir ou de poser quelque chose sur soi : la place libre la plus proche, de préférence du côté d'où l'on peut
 * encore aller partout. On ne traverse pas pour cela un mur dont on était à l'écart. Null : la terre entière est occupée.
 */
export function placeLibre(g: Grille, p: Vec): Vec | null {
  // Le mur dans lequel il se trouve ne compte pas : les deux côtés s'offrent.
  const loin = dedans(g, Math.floor(p.x), Math.floor(p.y))
    ? ((t) => [...t.murs, ...t.bas, ...t.seuils])(tuile(g, Math.floor(p.x / T), Math.floor(p.y / T))).filter(([a, b]) => projeter(p, a, b).d >= EPAULES)
    : [];
  const clos = new Map<number, number>();
  let secours: { q: Vec; n: number } | null = null;
  const juger = (q: Vec): boolean => {
    if (coince(g, q, 0.3) || !coutEn(g, q)) return false;
    const c = caseVisible(g, q, 1);
    if (!c) return false;
    const k = c.y * g.cote + c.x;
    let n = clos.get(k);
    if (n === undefined) {
      const vues = tourDe(g, k);
      n = vues ? vues.size : Infinity;
      if (vues) for (const v of vues) clos.set(v, n);
      else clos.set(k, n);
    }
    if (n === Infinity) return true;
    if (!secours || n > secours.n * 1.5) secours = { q, n };
    return false;
  };
  for (const rayon of ANNEAUX) {
    for (let i = 0; i < 16; i++) {
      // Les quatre côtés d'abord : devant un mur, on se range tout droit.
      const a = ((i % 4) * Math.PI) / 2 + (Math.floor(i / 4) * Math.PI) / 8;
      const q = { x: p.x + Math.cos(a) * rayon, y: p.y + Math.sin(a) * rayon };
      if (!loin.some((m) => croise(p, q, m)) && juger(q)) return q;
    }
  }
  if (secours) return (secours as { q: Vec }).q;
  // Une grande chose, ou de l'eau : la case libre la plus proche, où qu'elle soit.
  const [cx, cy] = [Math.floor(p.x), Math.floor(p.y)];
  for (let rayon = 1; rayon <= 60; rayon++) {
    const anneau: Vec[] = [];
    for (let y = cy - rayon; y <= cy + rayon; y++) for (let x = cx - rayon; x <= cx + rayon; x += y === cy - rayon || y === cy + rayon ? 1 : 2 * rayon) if (coutCase(g, x, y)) anneau.push(pointCase(g, x, y));
    anneau.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const q = anneau.find(juger);
    if (q) return q;
    if (secours && rayon > 6) return (secours as { q: Vec }).q;
  }
  return secours ? (secours as { q: Vec }).q : caseLibre(g, p);
}
/** Ce qui entoure une case, toutes portes comprises, si l'on n'en sort pas ; null sinon. */
const PETIT = 400;
function tourDe(g: Grille, depart: number): ReadonlySet<number> | null {
  const vues = new Set([depart]);
  const liens = liensDe(g);
  for (const k of vues) {
    if (vues.size > PETIT) return null;
    const x = k % g.cote;
    const y = (k - x) / g.cote;
    const genes = pasDepuis(g, x, y);
    for (let d = 0; d < 8; d++) {
      const [dx, dy] = PAS[d]!;
      if (((genes >> (2 * d)) & 3) < CLOTURE && coutCase(g, x + dx, y + dy) && (!dx || !dy || (coutCase(g, x + dx, y) && coutCase(g, x, y + dy)))) vues.add((y + dy) * g.cote + x + dx);
    }
    for (const l of liens.get(k) ?? []) if (!l.gue) vues.add(l.vers);
  }
  return vues;
}

/** La même chose, pour un tas : le lieu clos où il se trouve ; null : on en sort. */
export const enclosDe = (g: Grille, k: number): ReadonlySet<number> | null => tourDe(g, k);

/** Les cases tout autour d'une chose posée à cet endroit (puits, banc, meuble, tronc) : là où se tenir pour s'en servir. Vide s'il n'y a rien. */
export function autourDeLaChose(g: Grille, p: Vec): number[] {
  if (!dedans(g, Math.floor(p.x), Math.floor(p.y))) return [];
  const forme = tuile(g, Math.floor(p.x / T), Math.floor(p.y / T)).mous.find((m) => contient(m.forme, p))?.forme;
  const rond = forme ? undefined : rondsPres(g, { x0: p.x, y0: p.y, x1: p.x, y1: p.y }).find((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 0.05);
  if (!forme && !rond) return [];
  const ecart = (q: Vec): number => (forme ? contourDe(forme, q) : Math.hypot(rond!.x - q.x, rond!.y - q.y) - rond!.r);
  const b = forme ? { x0: Math.min(...forme.map((q) => q.x)), y0: Math.min(...forme.map((q) => q.y)), x1: Math.max(...forme.map((q) => q.x)), y1: Math.max(...forme.map((q) => q.y)) } : { x0: rond!.x - rond!.r, y0: rond!.y - rond!.r, x1: rond!.x + rond!.r, y1: rond!.y + rond!.r };
  const res: number[] = [];
  for (let y = Math.floor(b.y0 - 1.2); y <= Math.floor(b.y1 + 1.2); y++) {
    for (let x = Math.floor(b.x0 - 1.2); x <= Math.floor(b.x1 + 1.2); x++) {
      if (!coutCase(g, x, y)) continue;
      const q = pointCase(g, x, y);
      if (!coince(g, q) && ecart(q) <= 1.15 && voieLibre(g, q, p)) res.push(y * g.cote + x);
    }
  }
  return res;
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

// ───────────── Pour les longs trajets (`traversee.ts`) ─────────────

/** Peut-on faire ce pas (`PAS[d]`) ? La même règle que la recherche de chemin. */
export function pasPossible(g: Grille, x: number, y: number, d: number, enjambe: boolean): boolean {
  const [dx, dy] = PAS[d]!;
  if (!coutCase(g, x, y) || !coutCase(g, x + dx, y + dy) || (dx && dy && (!coutCase(g, x + dx, y) || !coutCase(g, x, y + dy)))) return false;
  const gene = (pasDepuis(g, x, y) >> (2 * d)) & 3;
  return gene !== MUR && (gene !== CLOTURE || enjambe);
}
/**
 * Les blocs où la carte seule ne dit pas où l'on passe : ponts, terre creusée ou comblée, galeries, maisons et clôtures. Tout ce qui OUVRE un passage doit
 * y être ; ce qui en ferme un (un rocher) peut manquer : la recherche le découvre en route.
 */
export function blocsBatis(g: Grille): ReadonlySet<number> {
  if (g.batis) return g.batis;
  const r = new Set<number>();
  const { nb } = blocsDe(g);
  const borne = (v: number): number => Math.max(0, Math.min(nb - 1, Math.floor(v / B)));
  const noter = (b: Boite): void => { for (let y = borne(b.y0); y <= borne(b.y1); y++) for (let x = borne(b.x0); x <= borne(b.x1); x++) r.add(y * nb + x); };
  const trait = (a: Vec, b: Vec, m: number): void => {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
    for (let i = 0; i <= n; i++) {
      const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
      noter({ x0: p.x - m, y0: p.y - m, x1: p.x + m, y1: p.y + m });
    }
  };
  for (const p of pontsEnService(g.etat)) trait(p.a, p.b, Math.max(PONT_LARGEUR_MIN, p.largeur / 2) + 1);
  for (const c of [...terreDe(g.etat).remblais, ...terreDe(g.etat).canaux, ...creuseesA(g.etat)]) noter({ x0: c.x - 1, y0: c.y - 1, x1: c.x + 2, y1: c.y + 2 });
  for (const m of batisDe(g.etat)) noter(elargir(boiteMaison(m), 1));
  for (const t of g.etat.traces) if (acceptePortail(t.type)) for (const [a, b] of segmentsTrace(t)) trait(a, b, 1);
  return (g.batis = r);
}
