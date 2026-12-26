import { hacher } from '../../rendu/alea';
import type { Env, Vec } from '../../rendu/contrat';
import { tempete } from '../../simulation';
import type { EtatJeu } from '../contrat';
import type { Atelier3D, Image } from './gl';
import { Flux } from './gl';
import { versRvb } from './lumieres-gl';

/**
 * La tempête à l'écran : le ciel s'assombrit, les ombres s'effacent, une pluie serrée passe en travers dans le sens du vent. Rien n'est
 * repeint dans le pays : tout se joue au moment de poser l'image. Force 0 tant que `tempete(etat)` ne dit rien : l'écran reste tel quel.
 */

/** Couleur dont la pleine tempête teinte tout ; part d'ombre qui reste alors. */
const [CIEL, OMBRE] = ['#98a1b0', 0.12] as const;
/** Part de la force gagnée ou perdue par seconde, pour qu'un saut d'heure ne claque pas. */
const ELAN = 0.6;
/** Entre deux lectures (ms). */
const CADENCE = 300;
/** Une goutte pour tant de pixels CSS² au plus fort ; longueur de son trait (px CSS) ; durée de sa chute et de son éclaboussure (s). */
const [SERREE, TRAIT, VIE] = [620, 30, 0.42] as const;
const GOUTTES_MAX = 900;

export function assombrir(env: Env, force: number): Env {
  if (force <= 0) return env;
  const [a, b] = [versRvb(env.ambiance), versRvb(CIEL)];
  const q = a.map((v, i) => Math.round(255 * v * (1 + (b[i]! - 1) * force)));
  return { ...env, ambiance: `rgb(${q.join()})`, ombre: { ...env.ombre, force: env.ombre.force * (1 - (1 - OMBRE) * force) } };
}

export class Orage {
  /** La météo visible vient au chapitre 4 (décision du créateur). D'ici là, rien n'est lu, assombri ni peint. */
  static montree = false;
  /** 0..1, par crans : la teinte ne change pas à chaque image. */
  force = 0;
  /** Où va le vent (rad). */
  vers = 0;
  private vise = 0;
  private douce = 0;
  private luA = -Infinity;
  private t = 0;
  private flux: Flux | null = null;
  private image: Image | null = null;

  suivre(etat: EtatJeu, t: number): void {
    if (!Orage.montree) {
      this.force = this.douce = this.vise = 0;
      return;
    }
    const dt = Math.min(0.1, (t - this.t) / 1000);
    this.t = t;
    if (!etat.simulation?.usure) this.vise = 0;
    else if (t - this.luA >= CADENCE) {
      this.luA = t;
      const q = tempete(etat);
      this.vise = q?.phase === 'en_cours' ? q.force : 0;
      if (this.vise) this.vers = q!.angle + Math.PI;
    }
    this.douce += Math.max(-ELAN * dt, Math.min(ELAN * dt, this.vise - this.douce));
    this.force = Math.round(this.douce * 32) / 32;
  }

  /** La pluie, sur l'image déjà composée. `abri` : dans une maison ouverte, il ne pleut pas. `coin` : place (px) du point (0, 0) du monde. */
  peindre(outils: Atelier3D, vue: { l: number; h: number; ratio: number; ox: number; oy: number; k: number }, env: Env, temps: number, part: number, abri: (p: Vec) => boolean): void {
    if (this.force <= 0 || part <= 0) return;
    const { gl } = outils;
    const { l, h, ratio, ox, oy, k } = vue;
    this.flux ??= new Flux(gl, 4, [4]);
    this.image ??= outils.charger(dessinerGoutte(), 64, 32, 0);
    const f = this.flux;
    f.vider();
    const n = Math.min(GOUTTES_MAX, Math.round(((l * h) / ratio ** 2 / SERREE) * this.force));
    const [c, s] = [Math.cos(this.vers), Math.sin(this.vers)];
    const mod = (v: number, m: number): number => ((v % m) + m) % m;
    const quad = (x: number, y: number, ax: number, ay: number, bx: number, by: number, u0: number, u1: number): void => {
      const p = (a: number, b: number, u: number, v: number): void => f.ajouter(x + ax * a + bx * b, y + ay * a + by * b, u, v);
      p(-1, -1, u0, 0); p(1, -1, u1, 0); p(1, 1, u1, 1);
      p(-1, -1, u0, 0); p(1, 1, u1, 1); p(-1, 1, u0, 1);
    };
    for (let i = 0; i < n; i++) {
      const T = temps / (VIE * (0.8 + 0.4 * hacher(i, 1))) + hacher(i, 2);
      const tour = Math.floor(T) % 9973;
      const u = T - Math.floor(T);
      // Chaque goutte tombe en un point du pays : quand la carte glisse, elle glisse avec lui.
      const x = mod(hacher(i, tour, 3) * l + ox, l);
      const y = mod(hacher(i, tour, 4) * h + oy, h);
      if (abri({ x: (x - ox) / k, y: (y - oy) / k })) continue;
      if (u < 0.6) {
        const long = TRAIT * ratio * (0.7 + 0.6 * hacher(i, 5));
        const d = (0.6 - u) * 5 * long;
        quad(x - c * (d + long / 2), y - s * (d + long / 2), (c * long) / 2, (s * long) / 2, -s * 1.5 * ratio, c * 1.5 * ratio, 0, 0.5);
      } else {
        const r = ratio * (1.2 + 6 * (u - 0.6));
        quad(x, y, r, 0, 0, r, 0.5, 1);
      }
    }
    f.envoyer();
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const { p, u } = outils.voile;
    gl.useProgram(p);
    gl.uniform4f(u.uCamera!, 2 / l, -2 / h, -1, 1);
    gl.uniform1i(u.uA!, 0);
    // La nuit, la pluie se voit à peine.
    const clair = 1 - 0.6 * env.nuit;
    gl.uniform3f(u.uAmbiance!, clair, clair, clair);
    gl.uniform1f(u.uPart!, part * (0.75 - 0.35 * env.nuit));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.image.tex);
    gl.bindVertexArray(f.vao);
    gl.drawArrays(gl.TRIANGLES, 0, f.sommets);
  }
}

/** Le trait d'une goutte (à gauche, tête vers +x) et le rond qu'elle fait en tombant (à droite). */
function dessinerGoutte(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  [c.width, c.height] = [64, 32];
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(1, 0, 31, 0);
  g.addColorStop(0, 'rgba(214,228,240,0)');
  g.addColorStop(1, 'rgba(232,242,250,0.95)');
  x.fillStyle = g;
  x.fillRect(1, 11, 30, 10);
  x.strokeStyle = 'rgba(226,238,248,0.55)';
  x.lineWidth = 4;
  x.beginPath();
  x.arc(48, 16, 12, 0, 7);
  x.stroke();
  return c;
}
