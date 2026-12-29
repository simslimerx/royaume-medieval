import type { Carte, Climat } from '../../carte/contrat';
import type { Boite } from '../../rendu/formes';
import { SEUILS_SENTIER, type SentierHerbe, dessinerSentiersHerbe } from '../../rendu/terrain/sentiers';
import { type Traces, dessinerTraces, empriseTraces, milieuDuTerrain, tassement } from '../../rendu/nature/traces';
import type { EtatJeu } from '../contrat';
import { herbeANu, sentiersHerbe } from '../../simulation';
import { PASSAGES_MAX, SEUILS_PASSAGES } from '../../simulation/donnees/sentiers';
import { unir } from './blocs';
import { seTouchent } from './camera';
import { type Atelier3D, Flux, type Surface } from './gl';
import { casesTuiles } from './pavage';

/**
 * Sentiers dans l'herbe, puis pas dans la neige et leurs sentiers, sur les mêmes tuiles, entre le sol et tout le reste. Une tuile sans trace n'existe pas ;
 * une trace qui s'allonge ne repeint que la tuile où elle passe, une seule par image.
 */

interface Piste {
  graine: number;
  chemin: readonly { x: number; y: number }[];
  age: readonly number[];
  qui: 'personne';
  allure: 'marche';
  taille: number;
  depart: number;
}
interface Trajet {
  graine: number;
  chemin: readonly { x: number; y: number }[];
  nombre: number;
  age: number;
}
export interface TracesLues {
  pistes: readonly Piste[];
  sentiers: readonly Trajet[];
}

/**
 * De passages en foulure pour le dessin. L'échelle est celle des RÈGLES (6, 20, 45 passages) : à chacun de ses seuils, l'état du dessin est à demi
 * sorti ; au plus foulé, la terre est nue d'un bord à l'autre. La `foulure` du dessin, qui comptait autrement, ne sert plus qu'à ses planches.
 */
const PALIERS_FOULURE: readonly (readonly [number, number])[] = [
  [0, 0], ...(['couchee', 'clairsemee', 'terre'] as const).map((e, i) => [SEUILS_PASSAGES[i]!, (SEUILS_SENTIER[e][0] + SEUILS_SENTIER[e][1]) / 2] as const), [PASSAGES_MAX, 0.92],
];
export function foulureDe(passages: number): number {
  const i = Math.max(1, PALIERS_FOULURE.findIndex(([n]) => n >= passages));
  const [[n0, f0], [n1, f1]] = [PALIERS_FOULURE[i - 1]!, PALIERS_FOULURE[i]!];
  return passages >= PASSAGES_MAX ? PALIERS_FOULURE.at(-1)![1] : f0 + ((f1 - f0) * Math.max(0, passages - n0)) / (n1 - n0);
}

const PERTE = [0.15, 0.4, 0.65, 0.85];
/** On passe d'une herbe à la suivante en quelques pas, pas d'un mètre à l'autre ; un bout qui ne mène à rien se perd. */
function etaler(l: readonly number[], [debut, fin]: readonly [boolean, boolean]): readonly number[] {
  l = l.map((q, i) => q * Math.min(debut ? 1 : PERTE[i] ?? 1, fin ? 1 : PERTE[l.length - 1 - i] ?? 1));
  for (let n = 0; n < 3; n++) l = l.map((q, i) => ((l[i - 1] ?? q) + 2 * q + (l[i + 1] ?? q)) / 4);
  return l;
}

/** Un sentier dans l'herbe, prêt à peindre : `cle` change dès que son image change, `places` suit ses bouts. */
export interface HerbeFoulee { q: SentierHerbe; cle: string; b: Boite; places: readonly Boite[] }
export interface SolFoule { sentiers: readonly HerbeFoulee[]; herbe: (x: number, y: number) => number }
let foulee: { de: readonly unknown[]; sol: SolFoule } | null = null;
/** Les sentiers dans l'herbe de cet état ; null : aucun. Refait la nuit, ou quand on peint un sol, laboure ou creuse. */
export function solFoule(etat: EtatJeu): SolFoule | null {
  const liste = sentiersHerbe(etat);
  if (!liste.length) return null;
  const s = etat.simulation!;
  const de = [liste, s.ouvrages ? s.ouvrages.sols : etat.dallages, s.parcelles, s.terrassement];
  if (foulee && foulee.de.every((x, i) => x === de[i])) return foulee.sol;
  const herbe = herbeANu(etat);
  const sentiers = liste.map((t): HerbeFoulee => {
    const vu = t.chemin.map((p, i) => { const a = t.chemin[i - 1] ?? p; return `${herbe(p.x, p.y)}${herbe((a.x + p.x) / 2, (a.y + p.y) / 2)}`; }).join('');
    const q = { graine: t.graine, chemin: t.chemin, passages: etaler(t.passages, t.joints).map(foulureDe), joints: t.joints };
    return { q, cle: `h${t.graine}:${t.chemin.map((p, i) => `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${Math.round(q.passages[i]! * 50)}`).join()}:${t.joints.join()}:${vu}`, b: empriseTraces(q), places: t.chemin.slice(1).map((p, i) => empriseTraces({ chemin: [t.chemin[i]!, p] })) };
  });
  foulee = { de, sol: { sentiers, herbe } };
  return foulee.sol;
}

const SANS_NEIGE: TracesLues = { pistes: [], sentiers: [] };
const COTE_TUILE = 256;
const FINESSES = [16, 32, 64] as const;
const GARDEES = 48;
/** Entre deux retouches d'une même tuile (ms) : les derniers pas sont de toute façon sous les pieds. */
const PATIENCE = 220;
/** Crans de vieillissement : au-delà, on repeint. */
const CRANS_AGE = 10;

interface Tuile {
  s: Surface;
  r: Boite;
  /** Bouts de traces qu'elle montre, et leur place : on ne repeint des blocs que ce qui change. */
  bouts: ReadonlyMap<string, Boite>;
  a: number;
  vu: number;
}

export class Empreintes {
  readonly flux: Flux;
  /** Tuiles à dessiner : image, premier sommet, place. */
  poses: { tex: WebGLTexture; premier: number; r: Boite }[] = [];
  private readonly tuiles = new Map<string, Tuile>();
  private readonly toile: CanvasRenderingContext2D;
  private image = 0;

  constructor(private readonly outils: Atelier3D) {
    this.flux = new Flux(outils.gl, 4, [4]);
    this.toile = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    this.toile.canvas.width = this.toile.canvas.height = COTE_TUILE;
  }

  get octets(): number {
    return this.tuiles.size * COTE_TUILE * COTE_TUILE * 4;
  }

  /** Met à jour les tuiles d'une zone. Rend les places à repeindre dans les blocs. */
  suivre(t: TracesLues, zone: Boite, px: number, carte: Carte, climat: Climat, cleClimat: string, temps: number, sol: SolFoule | null = null): Boite[] {
    if (climat.neige <= 0) t = SANS_NEIGE;
    if (!t.pistes.length && !t.sentiers.length && !sol) {
      if (!this.poses.length) return [];
      const sales = this.poses.map((p) => p.r);
      this.poses = [];
      return sales;
    }
    this.image++;
    const finesse = FINESSES.find((f) => f >= px * 0.8) ?? 64;
    const pistes = t.pistes.map((q) => ({ q, b: empriseTraces(q) }));
    const sentiers = t.sentiers.map((q) => ({ q, b: empriseTraces(q) }));
    const sales: Boite[] = [];
    const avant = new Map(this.poses.map((p) => [`${p.r.x0},${p.r.y0},${p.r.x1}`, p]));
    this.poses = [];
    this.flux.vider();
    let peinte = false;
    this.reste = false;
    for (const { i, j, r } of casesTuiles(zone, finesse, carte.cote)) {
      const ici = pistes.filter((p) => seTouchent(p.b, r));
      const la = sentiers.filter((p) => seTouchent(p.b, r));
      const foules = sol?.sentiers.filter((p) => seTouchent(p.b, r) && p.places.some((z) => seTouchent(z, r))) ?? [];
      if (!ici.length && !la.length && !foules.length) continue;
      const nom = `${finesse}/${i}/${j}`;
      const bouts = new Map<string, Boite>();
      for (const { q } of ici) decouper(q.chemin, q.age, `${cleClimat}${q.graine}`, r, bouts);
      for (const { q, b } of la) bouts.set(`${cleClimat}s${q.graine}:${Math.round(q.nombre)}:${Math.round(q.age * CRANS_AGE)}`, b);
      for (const p of foules) bouts.set(`${cleClimat}${p.cle}`, p.b);
      let u = this.tuiles.get(nom);
      const neuve = !u;
      const change = u ? difference(u.bouts, bouts) : r;
      if (!u || (change && temps - u.a >= PATIENCE)) {
        if (!peinte) {
          peinte = true;
          u ??= { s: this.outils.surface(false), r, bouts: new Map(), a: 0, vu: 0 };
          this.peindre(u, { pistes: ici.map((p) => p.q), sentiers: la.map(({ q }) => ({ graine: q.graine, chemin: q.chemin, age: q.age, passages: tassement(q.nombre) })) }, foules.map((p) => p.q), sol?.herbe, finesse, carte, climat);
          Object.assign(u, { bouts, a: temps });
          sales.push(couper(change!, r));
        } else this.reste = true;
      } else if (change) this.reste = true;
      if (!u) continue;
      this.tuiles.delete(nom);
      this.tuiles.set(nom, u);
      u.vu = this.image;
      const k = `${r.x0},${r.y0},${r.x1}`;
      if (!avant.delete(k) && !neuve) sales.push(r);
      const premier = this.flux.sommets;
      const p = (x: number, y: number): void => this.flux.ajouter(x, y, ((x - r.x0) * finesse) / COTE_TUILE, ((y - r.y0) * finesse) / COTE_TUILE);
      p(r.x0, r.y0); p(r.x1, r.y0); p(r.x1, r.y1);
      p(r.x0, r.y0); p(r.x1, r.y1); p(r.x0, r.y1);
      this.poses.push({ tex: u.s.tex, premier, r });
    }
    this.flux.envoyer();
    for (const p of avant.values()) if (seTouchent(p.r, zone)) sales.push(p.r);
    for (const [nom, u] of this.tuiles) {
      if (this.tuiles.size <= GARDEES || u.vu >= this.image) break;
      this.outils.liberer(u.s);
      this.tuiles.delete(nom);
    }
    return sales;
  }
  /** Des tuiles attendent encore leur tour. */
  reste = false;

  private peindre(u: Tuile, traces: Traces, foules: readonly SentierHerbe[], herbe: SolFoule['herbe'] | undefined, px: number, carte: Carte, climat: Climat): void {
    const { gl } = this.outils;
    const c = this.toile;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, COTE_TUILE, COTE_TUILE);
    c.setTransform(px, 0, 0, px, -u.r.x0 * px, -u.r.y0 * px);
    if (foules.length) dessinerSentiersHerbe(c, foules, u.r, { climat, echelle: px, ...(herbe && { herbe }) });
    if (traces.pistes?.length || traces.sentiers?.length) dessinerTraces(c, traces, u.r, { echelle: px, milieu: milieuDuTerrain(carte, climat, u.r, { echelle: px }) });
    if (!u.s.l) this.outils.viser(u.s, COTE_TUILE, COTE_TUILE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, u.s.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }
}

/** Largeur d'un sentier et des congères de ses bords (m). */
const MARGE = 1;
function decouper(chemin: readonly { x: number; y: number }[], age: readonly number[], graine: string, r: Boite, bouts: Map<string, Boite>): void {
  for (let i = 1; i < chemin.length; i++) {
    const [a, b] = [chemin[i - 1]!, chemin[i]!];
    const z = { x0: Math.min(a.x, b.x) - MARGE, y0: Math.min(a.y, b.y) - MARGE, x1: Math.max(a.x, b.x) + MARGE, y1: Math.max(a.y, b.y) + MARGE };
    if (seTouchent(z, r)) bouts.set(`${graine},${a.x.toFixed(1)} ${a.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)} ${Math.round((age[i] ?? 0) * CRANS_AGE)}`, z);
  }
}
/** Place de tout ce qui n'est que dans l'une des deux listes ; null si elles disent pareil. */
function difference(a: ReadonlyMap<string, Boite>, b: ReadonlyMap<string, Boite>): Boite | null {
  let res: Boite | null = null;
  for (const [x, y] of [[a, b], [b, a]] as const) for (const [cle, z] of x) if (!y.has(cle)) res = unir(res, z);
  return res;
}
const couper = (a: Boite, r: Boite): Boite => ({ x0: Math.max(a.x0, r.x0), y0: Math.max(a.y0, r.y0), x1: Math.min(a.x1, r.x1), y1: Math.min(a.y1, r.y1) });
