import type { Carte, Climat } from '../../carte/contrat';
import type { Boite } from '../../rendu/formes';
import { type Traces, dessinerTraces, empriseTraces, milieuDuTerrain, tassement } from '../../rendu/nature/traces';
import { unir } from './blocs';
import { seTouchent } from './camera';
import { type Atelier3D, Flux, type Surface } from './gl';
import { casesTuiles } from './pavage';

/**
 * Pas dans la neige et sentiers, sur leurs propres tuiles, entre le sol et tout le reste. Une tuile sans trace n'existe pas ;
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
  suivre(t: TracesLues, zone: Boite, px: number, carte: Carte, climat: Climat, cleClimat: string, temps: number): Boite[] {
    if ((!t.pistes.length && !t.sentiers.length) || climat.neige <= 0) {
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
      if (!ici.length && !la.length) continue;
      const nom = `${finesse}/${i}/${j}`;
      const bouts = new Map<string, Boite>();
      for (const { q } of ici) decouper(q.chemin, q.age, `${cleClimat}${q.graine}`, r, bouts);
      for (const { q, b } of la) bouts.set(`${cleClimat}s${q.graine}:${Math.round(q.nombre)}:${Math.round(q.age * CRANS_AGE)}`, b);
      let u = this.tuiles.get(nom);
      const neuve = !u;
      const change = u ? difference(u.bouts, bouts) : r;
      if (!u || (change && temps - u.a >= PATIENCE)) {
        if (!peinte) {
          peinte = true;
          u ??= { s: this.outils.surface(false), r, bouts: new Map(), a: 0, vu: 0 };
          this.peindre(u, { pistes: ici.map((p) => p.q), sentiers: la.map(({ q }) => ({ graine: q.graine, chemin: q.chemin, age: q.age, passages: tassement(q.nombre) })) }, finesse, carte, climat);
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

  private peindre(u: Tuile, traces: Traces, px: number, carte: Carte, climat: Climat): void {
    const { gl } = this.outils;
    const c = this.toile;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, COTE_TUILE, COTE_TUILE);
    c.setTransform(px, 0, 0, px, -u.r.x0 * px, -u.r.y0 * px);
    dessinerTraces(c, traces, u.r, { echelle: px, milieu: milieuDuTerrain(carte, climat, u.r, { echelle: px }) });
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
