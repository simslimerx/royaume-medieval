/**
 * Les gués : les endroits où une rivière se passe à pied, lentement, quand l'eau n'est ni gelée ni glaciale.
 * Une simple LECTURE de la carte : rien n'est ajouté à `Carte`, le pays généré ne change pas, et VERSION_GENERATEUR non plus.
 * Même carte → mêmes gués, y compris pour une copie venue d'un ouvrier.
 */
import { COTE_BLOC_SAUVAGES, EAUX, type Carte, type Climat } from './contrat';
import { tirageDe } from './generateur';
import { SOL_EAU, SOL_MONTAGNE, indiceSol } from './lecture';
import { angleDe, borner, hasard, longueur } from './outils';
import { dessinerPays, type Riviere } from './pays';
import { sauvagesDuBloc } from './sauvages';

type Point = { x: number; y: number };

export interface Gue {
  /** Stable d'un calcul à l'autre : « g:<rivière>:<n> », n croissant vers l'aval. */
  id: string;
  /** Milieu du passage, dans l'eau. */
  x: number;
  y: number;
  /** Les deux têtes, au sec, un mètre après la berge : comme les bouts d'un pont. */
  a: Point;
  b: Point;
  /** Direction de la traversée, de `a` vers `b`, en radians (sens horaire à l'écran). */
  angle: number;
  /** De `a` à `b`, en mètres. */
  longueur: number;
  /** Largeur praticable, de 2 à 5 m. */
  largeur: number;
  /** 0 = à sec, 1 = trop profond pour passer. Un gué va de 0,2 (aux chevilles) à 0,7 (à mi-cuisse). */
  profondeur: number;
}

/** Écart minimal entre deux gués d'une même rivière, là où elle est étroite, puis là où elle est large. */
const ECART: readonly [number, number] = [115, 230];
const ETROITE = 5;
const LARGE = 10;
/** En dessous, une rivière peut n'avoir aucun gué. */
export const RIVIERE_LONGUE = 100;

const ESSAIS_MAX = 8;

const RIVIERE = EAUX.indexOf('riviere');
const traces = new WeakMap<Carte, readonly Riviere[]>();
const gues = new WeakMap<Carte, readonly Gue[]>();

/** Le tracé des rivières ne fait pas partie de la carte : on le retrouve à partir de la graine, une seule fois par carte. */
function rivieresDe(carte: Carte): readonly Riviere[] {
  let r = traces.get(carte);
  if (!r) {
    r = [];
    if (carte.eaux.includes(RIVIERE)) {
      // Presque toujours le premier tirage ; sinon l'un des suivants, celui dont les rivières coulent bien sur cette carte.
      for (let essai = 0; essai < ESSAIS_MAX && r.length === 0; essai++) {
        const { rivieres } = dessinerPays(tirageDe(carte.graine, essai), carte.taille);
        if (rivieres.length > 0 && rivieres.every((q) => q.xs.every((x, k) => eauEn(carte, x, q.ys[k]!) !== 0))) r = rivieres;
      }
    }
    traces.set(carte, r);
  }
  return r;
}
/** Évite de refaire le tracé quand on vient de fabriquer la carte. */
export const retenirRivieres = (carte: Carte, rivieres: readonly Riviere[]): void => void traces.set(carte, rivieres);
/** Gués déjà cherchés ailleurs : l'ouvrier qui fabrique la carte les donne avec elle, et la page n'a plus rien à redessiner. */
export const retenirGues = (carte: Carte, liste: readonly Gue[]): void => void gues.set(carte, liste);

/** Tous les gués de la carte, calculés à la première demande. */
export function guesDe(carte: Carte): readonly Gue[] {
  let liste = gues.get(carte);
  if (!liste) gues.set(carte, (liste = chercherGues(carte, rivieresDe(carte))));
  return liste;
}

/** Le gué sur lequel se trouve ce point (têtes comprises), ou null. */
export function gueSous(carte: Carte, point: Point): Gue | null {
  for (const g of guesDe(carte)) {
    const l = g.longueur;
    const [ux, uy] = [(g.b.x - g.a.x) / l, (g.b.y - g.a.y) / l];
    const [dx, dy] = [point.x - g.a.x, point.y - g.a.y];
    const long = dx * ux + dy * uy;
    if (long >= 0 && long <= l && Math.abs(dy * ux - dx * uy) <= g.largeur / 2) return g;
  }
  return null;
}

/** « Pas en hiver » (décision du créateur) : fermés tout l'hiver, puis tant qu'il reste de la glace au début du printemps. */
export const guesOuverts = (climat: Pick<Climat, 'saison' | 'gel'>): boolean => climat.saison !== 'hiver' && climat.gel < 0.1;

interface Candidat {
  k: number;
  note: number;
  /** Largeur de l'eau à cet endroit. */
  eau: number;
  gue: Omit<Gue, 'id'>;
}

function chercherGues(carte: Carte, rivieres: readonly Riviere[]): Gue[] {
  const chutes: Point[] = [];
  const confluents: Point[] = [];
  for (const r of rivieres) {
    const fin = r.xs.length - 1;
    for (let k = 0; k + 2 <= fin; k++) if (r.niveaux[k]! - r.niveaux[k + 2]! > 0.03) chutes.push({ x: r.xs[k]!, y: r.ys[k]! });
    for (const autre of rivieres) {
      if (autre !== r && autre.xs.some((x, i) => longueur(x - r.xs[fin]!, autre.ys[i]! - r.ys[fin]!) < 2)) confluents.push({ x: r.xs[fin]!, y: r.ys[fin]! });
    }
  }
  const pris: Gue[] = [];
  rivieres.forEach((r, rang) => {
    const choisis: Candidat[] = [];
    // D'abord les beaux endroits ; dans les longs vides qui restent, on se contente d'un passage plus large ou moins droit.
    for (const exigence of [1, 0.6, 0.3]) {
      const candidats: Candidat[] = [];
      for (let k = 10; k < r.xs.length - 10; k += 2) {
        const c = examiner(carte, r, rang, k, exigence, chutes, confluents);
        if (c) candidats.push(c);
      }
      candidats.sort((p, q) => p.note - q.note || p.k - q.k);
      for (const c of candidats) {
        if (choisis.some((d) => Math.abs(d.k - c.k) < Math.max(ecart(Math.max(c.eau, d.eau)), exigence < 1 ? ECART[1] : 0))) continue;
        if (pris.some((g) => longueur(g.x - c.gue.x, g.y - c.gue.y) < 45) || encombre(carte, c.gue)) continue;
        choisis.push(c);
      }
      if (r.xs.length < RIVIERE_LONGUE || (exigence < 1 && choisis.length > 0)) break;
    }
    choisis.sort((p, q) => p.k - q.k).forEach((c, n) => pris.push({ id: `g:${rang}:${n}`, ...c.gue }));
  });
  return pris;
}

const ecart = (eau: number): number => ECART[0] + (ECART[1] - ECART[0]) * borner((eau - ETROITE) / (LARGE - ETROITE), 0, 1);

/** Peut-on passer au point `k` du lit ? `exigence` de 1 (bel endroit) à 0,3 (faute de mieux). */
function examiner(carte: Carte, r: Riviere, rang: number, k: number, exigence: number, chutes: readonly Point[], confluents: readonly Point[]): Candidat | null {
  const [x, y] = [r.xs[k]!, r.ys[k]!];
  if (Math.min(x, y, carte.cote - x, carte.cote - y) < 12) return null;
  const pres = (points: readonly Point[], d: number): boolean => points.some((p) => longueur(p.x - x, p.y - y) < d);
  if (pres(chutes, 22 * exigence) || pres(confluents, 24 * exigence)) return null;
  if (carte.lieux.some((l) => longueur(l.x - x, l.y - y) < l.rayon + (l.type === 'vieux_pont' ? 22 : 8) * exigence)) return null;

  // Le courant, et ce que le lit tourne sur une douzaine de mètres.
  const [cx, cy] = [r.xs[k + 5]! - r.xs[k - 5]!, r.ys[k + 5]! - r.ys[k - 5]!];
  const lc = longueur(cx, cy);
  const [ux, uy] = [cx / lc, cy / lc];
  const vers = (i: number, j: number): number => {
    const [dx, dy] = [r.xs[j]! - r.xs[i]!, r.ys[j]! - r.ys[i]!];
    return (dx * ux + dy * uy) / longueur(dx, dy);
  };
  const droit = Math.min(vers(k - 8, k - 2), vers(k + 2, k + 8));
  if (droit < 0.95 * exigence + 0.02) return null;
  const pente = r.niveaux[k - 6]! - r.niveaux[k + 6]!;
  if (pente > 0.03 / exigence) return null;

  // La traversée, perpendiculaire au courant, mesurée sur la carte elle-même : au milieu et aux deux bords du passage.
  const [nx, ny] = [-uy, ux];
  const largeur = 2.4 + 2.2 * hasard(k, rang, carte.graine * 1000 + 700);
  const max = Math.min(16, 12 / exigence);
  let avant = 0;
  let apres = 0;
  for (const cote of [-0.5, -0.25, 0, 0.25, 0.5]) {
    const [px, py] = [x + ux * cote * largeur, y + uy * cote * largeur];
    for (const sens of [-1, 1] as const) {
      let d = 0;
      while (d <= max && eauEn(carte, px + nx * sens * d, py + ny * sens * d) === RIVIERE) d += 0.25;
      if (d === 0 || d > max || indiceSol(carte, px + nx * sens * d, py + ny * sens * d) === SOL_EAU) return null;
      if (sens < 0) avant = Math.max(avant, d);
      else apres = Math.max(apres, d);
    }
  }
  const eau = avant + apres;
  if (eau > max) return null;
  avant += 1;
  apres += 1;
  // On doit prendre pied des deux côtés, sur toute la largeur et quelques pas plus loin.
  for (const cote of [-0.5, 0, 0.5]) {
    for (const d of [-avant - 2, -avant - 1, -avant, apres, apres + 1, apres + 2]) {
      const s = indiceSol(carte, x + ux * cote * largeur + nx * d, y + uy * cote * largeur + ny * d);
      if (s < 0 || s === SOL_EAU || s === SOL_MONTAGNE) return null;
    }
  }
  // Ni lac ni mer dans les parages.
  const loin = exigence === 1 ? 12 : 8;
  for (let j = -loin; j <= loin; j += 2) {
    for (let i = -loin; i <= loin; i += 2) {
      const e = eauEn(carte, x + i, y + j);
      if (e > 0 && e !== RIVIERE) return null;
    }
  }

  // Le meilleur passage est plus étroit que ses voisins, droit et sans courant.
  let autour = 0;
  let n = 0;
  for (let i = Math.max(0, k - 40); i <= Math.min(r.xs.length - 1, k + 40); i += 8, n++) autour += r.demis[i]!;
  const hasardeux = hasard(k, rang, carte.graine * 1000 + 701);
  const note = r.demis[k]! / (autour / n) + 0.03 * eau + 8 * pente + 2 * (1 - droit) + 0.12 * hasardeux;
  const a = { x: x - nx * avant, y: y - ny * avant };
  const b = { x: x + nx * apres, y: y + ny * apres };
  return {
    k, note, eau,
    gue: {
      x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a, b, angle: angleDe(nx, ny), longueur: avant + apres, largeur,
      profondeur: borner(0.12 + 0.05 * eau + 0.1 * hasardeux, 0.2, 0.7),
    },
  };
}

/** Sorte d'eau d'un point (indice dans EAUX), 0 à terre, -1 hors de la carte. */
const eauEn = (carte: Carte, x: number, y: number): number => (indiceSol(carte, x, y) < 0 ? -1 : carte.eaux[Math.floor(y) * carte.cote + Math.floor(x)]!);

/** Un arbre, un rocher ou un buisson barre-t-il l'entrée ? (Roseaux, fougères et herbes se piétinent.) */
function encombre(carte: Carte, g: Omit<Gue, 'id'>): boolean {
  const B = COTE_BLOC_SAUVAGES;
  const portee = g.longueur / 2 + 4;
  const [ux, uy] = [(g.b.x - g.a.x) / g.longueur, (g.b.y - g.a.y) / g.longueur];
  for (let by = Math.floor((g.y - portee) / B); by <= Math.floor((g.y + portee) / B); by++) {
    for (let bx = Math.floor((g.x - portee) / B); bx <= Math.floor((g.x + portee) / B); bx++) {
      for (const s of sauvagesDuBloc(carte, bx, by)) {
        if (s.sorte === 'buisson' && s.type !== 'buisson') continue;
        const pied = s.sorte === 'rocher' ? 1.5 : 0.8;
        const [dx, dy] = [s.x - g.x, s.y - g.y];
        if (Math.abs(dx * ux + dy * uy) < g.longueur / 2 + 1.5 + pied && Math.abs(dy * ux - dx * uy) < g.largeur / 2 + pied) return true;
      }
    }
  }
  return false;
}
