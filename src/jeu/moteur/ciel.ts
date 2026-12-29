import { hacher } from '../../rendu/alea';
import type { Env, Vec } from '../../rendu/contrat';
import { type Temps, cielVu } from '../../simulation';
import type { Affichage, EtatJeu } from '../contrat';
import type { Atelier3D, Image } from './gl';
import { versRvb } from './lumieres-gl';

/**
 * Le temps qu'il fait, à l'écran : le ciel pâlit ou s'assombrit, les ombres s'effacent ; la pluie, la neige, la brume et les feuilles passent PAR-DESSUS
 * l'image déjà composée. Rien n'est jamais repeint dans le pays pour elles : ni bloc, ni tuile, ni arbre. Tout tient dans une image, un tampon et un appel.
 * Force 0 tant que `cielVu(etat)` ne dit rien : l'écran reste tel quel.
 */
export type EffetsCiel = NonNullable<Affichage['ciel']>;

/** Couleur dont la pleine tempête teinte tout ; part d'ombre qui reste alors. */
const [GRIS, OMBRE] = ['#98a1b0', 0.12] as const;
/** Ombres : par crans, car chacun fait repeindre les blocs de l'écran, comme quand le soleil tourne. La teinte, elle, ne coûte rien. */
const CRANS_OMBRE = 3;
/** Part de la force gagnée ou perdue par seconde, pour qu'un saut d'heure ne claque pas. */
const ELAN = 0.6;
/** Entre deux lectures (ms). */
const CADENCE = 300;
/** Au repos, écart entre deux images (ms) : vingt par seconde sous la pluie ; la brume et les feuilles se contentent de douze. */
const PAS = { serre: 48, lent: 80 } as const;
/** Pixels CSS² par particule au plus fort, et combien au plus (conception : 900 gouttes, 300 sous la pluie fine, 500 flocons). */
export const PLAFOND = { gouttes: 900, fine: 300, flocons: 500, feuilles: 36 } as const;
const SERRE = { gouttes: 620, fine: 1100, flocons: 900, feuilles: 11000 } as const;
/** Trait d'une goutte (px CSS) ; durée de sa chute et de son éclaboussure (s). */
const [TRAIT, VIE] = [30, 0.42] as const;
/** « Légères » : le tiers des particules, une seule nappe de brume, ni feuilles ni éclair. */
const PART_LEGERE = 1 / 3;
/** La brume : côté du motif dans le pays (m), et le moins qu'il mesure à l'écran (px CSS). */
const BRUME = { cote: 46, min: 420, voile: 0.5 } as const;
/** L'éclair : une lueur au plus toutes les tant de secondes ; elle monte et retombe sans jamais claquer. */
const ECLAIR = { toutes: 17, chance: 0.6, monte: 0.18, tombe: 1.1, lueur: 0.15, trait: 0.5 } as const;

/** Ce que chaque temps fait au ciel : `sombre`, la teinte ; `ombre`, la part des ombres qu'il efface. */
const TEINTES: Readonly<Record<Temps, { sombre: number; ombre: number }>> = {
  beau: { sombre: 0, ombre: 0 }, sec: { sombre: 0, ombre: 0 }, nuage: { sombre: 0.3, ombre: 0.34 }, vent: { sombre: 0.1, ombre: 0 }, brume: { sombre: 0.25, ombre: 1 },
  neige: { sombre: 0.3, ombre: 0.67 }, pluie: { sombre: 0.85, ombre: 1 }, orage: { sombre: 1.15, ombre: 1 }, tempete: { sombre: 1, ombre: 1 },
};
export interface Voile { sombre: number; ombre: number }
export const assombrir = (env: Env, { sombre, ombre }: Voile): Env => {
  if (sombre <= 0 && ombre <= 0) return env;
  const [a, b] = [versRvb(env.ambiance), versRvb(GRIS)];
  const q = a.map((v, i) => Math.round(255 * v * (1 + (b[i]! - 1) * sombre)));
  return { ...env, ambiance: `rgb(${q.join()})`, ombre: { ...env.ombre, force: env.ombre.force * (1 - (1 - OMBRE) * ombre) } };
};
/** Le voile d'un temps à cette force, par crans : la teinte ne change pas à chaque image. */
export const voileDe = (temps: Temps, force: number): Voile => ({ sombre: Math.round(TEINTES[temps].sombre * force * 32) / 32, ombre: Math.round(TEINTES[temps].ombre * force * CRANS_OMBRE) / CRANS_OMBRE });

/** L'appareil peine : on allège, puis on coupe ce qui tombe du ciel. Le reste (teinte, ombres) est gratuit et reste. Aucun écran ici : tout se teste seul. */
const [NIVEAUX, LOT, LENT, TRES_LENT] = [[1, 0.4, 0], 45, 1.45, 2] as const;
export class Allegement {
  private rang = 0;
  private n = 0;
  private somme = 0;
  private lent = 0;
  private attente = 20_000;
  private depuis = 0;
  private monteeA = -Infinity;
  get part(): number { return NIVEAUX[this.rang]!; }
  /** `ecart` : ms depuis l'image d'avant ; `periode` : ce que l'écran accorde (0 : inconnu), jamais mieux que 60 par seconde. */
  noter(ecart: number, periode: number, t: number): void {
    if (ecart <= 0) return;
    const p = Math.max(1000 / 60, periode);
    this.somme += Math.min(ecart, 5 * p);
    if (++this.n < LOT) return;
    const moyen = this.somme / this.n;
    this.n = this.somme = 0;
    if (moyen > p * LENT) {
      // Deux mesures de suite : un à-coup ne compte pas.
      if (++this.lent < 2 || this.rang === NIVEAUX.length - 1) return;
      // Une remontée qui échoue triple l'attente avant la suivante.
      if (t - this.monteeA < 15_000) this.attente = Math.min(300_000, this.attente * 3);
      this.rang = moyen > p * TRES_LENT ? NIVEAUX.length - 1 : this.rang + 1;
      [this.lent, this.depuis] = [0, t];
      return;
    }
    this.lent = 0;
    if (this.rang > 0 && t - this.depuis > this.attente) [this.rang, this.depuis, this.monteeA] = [this.rang - 1, t, t];
  }
}

/** Où sont les petits dessins dans leur image de 256 × 64 : goutte, éclaboussure, flocon, trois feuilles, lueur unie, trait d'éclair. */
const CASES = { goutte: [0, 0, 32, 32], rond: [32, 0, 64, 32], flocon: [64, 0, 96, 32], feuille0: [96, 0, 128, 32], feuille1: [128, 0, 160, 32], feuille2: [160, 0, 192, 32], uni: [4, 40, 8, 44], eclair: [192, 0, 256, 64] } as const;
const [L_IMAGE, H_IMAGE] = [256, 64] as const;
/** Flottants par sommet, sommets par dessin. */
const [PAR_SOMMET, SOMMETS] = [4, 6] as const;
const frac = (v: number): number => v - Math.floor(v);
const mod = (v: number, m: number): number => ((v % m) + m) % m;

export interface VueCiel { l: number; h: number; ratio: number; ox: number; oy: number; k: number }

export class Ciel {
  /** Faux : rien ne se coupe tout seul (essais, captures). */
  regule = true;
  voile: Voile = { sombre: 0, ombre: 0 };
  temps: Temps = 'beau';
  /** 0..1, lissée. */
  force = 0;
  /** Où va le vent (rad). */
  vers = 0;
  readonly allegement = new Allegement();
  private effets: EffetsCiel = 'completes';
  private vise = 0;
  private voulu: Temps = 'beau';
  private luA = -Infinity;
  private t = 0;
  private hiver = false;
  private image: Image | null = null;
  private nappe: Image | null = null;
  private tampon: WebGLBuffer | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  /** Assez pour la pluie la plus serrée, les feuilles et l'éclair : réservé une fois, jamais agrandi. */
  private readonly donnees = new Float32Array((PLAFOND.gouttes + PLAFOND.feuilles + 4) * SOMMETS * PAR_SOMMET);
  private n = 0;
  /** Cinq hasards par particule, tirés une fois. */
  private readonly sorts = Float32Array.from({ length: PLAFOND.gouttes * 5 }, (_, i) => hacher(Math.floor(i / 5), i % 5, 19));

  /** `neige` : ce qu'il y en a au sol ; plus de feuilles au vent quand tout est blanc. */
  suivre(etat: EtatJeu, t: number, neige: number, effets: EffetsCiel = 'completes'): void {
    const dt = Math.min(0.1, (t - this.t) / 1000);
    this.t = t;
    this.effets = effets;
    if (!etat.simulation?.meteo) {
      if (this.force) [this.force, this.vise, this.voile] = [0, 0, { sombre: 0, ombre: 0 }];
      return;
    }
    if (t - this.luA >= CADENCE) {
      const premier = this.luA === -Infinity;
      this.luA = t;
      this.hiver = neige > 0.25;
      const q = cielVu(etat);
      this.vers = q.vers;
      this.voulu = q.temps;
      this.vise = q.force;
      // Un pays que l'on ouvre montre aussitôt son temps.
      if (premier) [this.temps, this.force] = [q.temps, q.force];
    }
    // Un temps s'en va avant que l'autre ne vienne.
    const but = this.temps === this.voulu ? this.vise : 0;
    this.force += Math.max(-ELAN * dt, Math.min(ELAN * dt, but - this.force));
    if (this.force <= 0 && this.temps !== this.voulu) this.temps = this.voulu;
    const v = voileDe(this.temps, this.force);
    if (v.sombre !== this.voile.sombre || v.ombre !== this.voile.ombre) this.voile = v;
  }

  /** Part des particules montrées : le réglage du Menu, et ce que l'appareil supporte. */
  get part(): number {
    return this.effets === 'coupees' ? 0 : (this.effets === 'legeres' ? PART_LEGERE : 1) * (this.regule ? this.allegement.part : 1);
  }
  /** Quelque chose passe à l'écran : il faut le recomposer. Rien : il se repose comme par beau temps. */
  get bouge(): boolean {
    return this.force > 0.01 && this.part > 0 && (this.pleut || this.temps === 'neige' || this.temps === 'brume' || (this.temps === 'vent' && this.effets === 'completes'));
  }
  private get pleut(): boolean { return this.temps === 'pluie' || this.temps === 'orage' || this.temps === 'tempete'; }
  /** Écart entre deux images au repos (ms). */
  get pas(): number { return this.pleut || this.temps === 'neige' ? PAS.serre : PAS.lent; }

  private quad(x: number, y: number, ax: number, ay: number, bx: number, by: number, c: readonly [number, number, number, number]): void {
    const d = this.donnees;
    if (this.n + SOMMETS * PAR_SOMMET > d.length) return;
    let { n } = this;
    const [u0, v0, u1, v1] = [c[0] / L_IMAGE, c[1] / H_IMAGE, c[2] / L_IMAGE, c[3] / H_IMAGE];
    d[n++] = x - ax - bx; d[n++] = y - ay - by; d[n++] = u0; d[n++] = v0;
    d[n++] = x + ax - bx; d[n++] = y + ay - by; d[n++] = u1; d[n++] = v0;
    d[n++] = x + ax + bx; d[n++] = y + ay + by; d[n++] = u1; d[n++] = v1;
    d[n++] = x - ax - bx; d[n++] = y - ay - by; d[n++] = u0; d[n++] = v0;
    d[n++] = x + ax + bx; d[n++] = y + ay + by; d[n++] = u1; d[n++] = v1;
    d[n++] = x - ax + bx; d[n++] = y - ay + by; d[n++] = u0; d[n++] = v1;
    this.n = n;
  }

  /** Combien de particules pour cette surface d'écran. */
  combien(l: number, h: number, ratio: number): number {
    const quoi = this.temps === 'neige' ? 'flocons' : this.temps === 'pluie' ? 'fine' : 'gouttes';
    if (!this.pleut && quoi !== 'flocons') return 0;
    // Une pluie ordinaire se situe entre la fine et l'averse.
    const [serre, max] = this.temps === 'pluie' ? [SERRE.fine - (SERRE.fine - SERRE.gouttes) * this.force, PLAFOND.fine + (PLAFOND.gouttes - PLAFOND.fine) * this.force * 0.6] : [SERRE[quoi], PLAFOND[quoi]];
    return Math.round(Math.min(max, ((l * h) / ratio ** 2 / serre) * this.force) * this.part);
  }

  /** Sur l'image déjà composée. `abri` : dans une maison ouverte, rien ne tombe ; null : aucun toit ouvert. `coin` : place (px) du point (0, 0) du monde. */
  peindre(outils: Atelier3D, vue: VueCiel, env: Env, temps: number, part: number, abri: ((p: Vec) => boolean) | null): void {
    if (!this.bouge || part <= 0) return;
    const { gl } = outils;
    const { l, h, ratio, ox, oy, k } = vue;
    this.n = 0;
    this.preparer(outils);
    const nuit = 1 - 0.6 * env.nuit;
    if (this.temps === 'brume') return this.embrumer(outils, vue, temps, part, nuit);
    const [c, s] = [Math.cos(this.vers), Math.sin(this.vers)];
    const n = this.combien(l, h, ratio);
    const o = this.sorts;
    if (this.pleut) for (let i = 0; i < n; i++) {
      const j = i * 5;
      const T = temps / (VIE * (0.8 + 0.4 * o[j]!)) + o[j + 1]!;
      const tour = Math.floor(T) % 9973;
      const u = T - Math.floor(T);
      // Chaque goutte tombe en un point du pays : quand la carte glisse, elle glisse avec lui.
      const x = mod(frac(o[j + 2]! + tour * 0.7548777) * l + ox, l);
      const y = mod(frac(o[j + 3]! + tour * 0.5698403) * h + oy, h);
      if (abri?.({ x: (x - ox) / k, y: (y - oy) / k })) continue;
      if (u < 0.6) {
        const long = TRAIT * ratio * (0.7 + 0.6 * o[j + 4]!) * (this.temps === 'pluie' ? 0.72 : 1);
        const d = (0.6 - u) * 5 * long + long / 2;
        // Elle vient de biais : son trait ne passe pas non plus au-dessus d'une pièce ouverte.
        if (abri && [0, long].some((q) => abri({ x: (x - c * (d - long / 2 + q) - ox) / k, y: (y - s * (d - long / 2 + q) - oy) / k }))) continue;
        this.quad(x - c * d, y - s * d, (c * long) / 2, (s * long) / 2, -s * 1.4 * ratio, c * 1.4 * ratio, CASES.goutte);
      } else {
        const r = ratio * (1.2 + 6 * (u - 0.6));
        this.quad(x, y, r, 0, 0, r, CASES.rond);
      }
    } else if (this.temps === 'neige') for (let i = 0; i < n; i++) {
      const j = i * 5;
      // Vu du dessus, un flocon dérive et rapetisse en approchant du sol.
      const T = temps / (5 + 4 * o[j]!) + o[j + 1]!;
      const tour = Math.floor(T) % 9973;
      const u = T - Math.floor(T);
      const derive = (u - 1) * (70 + 60 * o[j + 4]!) * ratio;
      const onde = Math.sin(u * 9 + o[j + 4]! * 6) * 7 * ratio;
      const x = mod(frac(o[j + 2]! + tour * 0.7548777) * l + ox + c * derive - s * onde, l);
      const y = mod(frac(o[j + 3]! + tour * 0.5698403) * h + oy + s * derive + c * onde, h);
      if (abri?.({ x: (x - ox) / k, y: (y - oy) / k })) continue;
      const r = ratio * (1.5 + 1.9 * o[j]!) * (1.25 - 0.5 * u) * Math.min(1, u * 8, (1 - u) * 6);
      this.quad(x, y, r, 0, 0, r, CASES.flocon);
    }
    // Les feuilles, par grand vent.
    if (this.effets === 'completes' && !this.hiver && (this.temps === 'vent' || this.temps === 'orage' || this.temps === 'tempete')) {
      const m = Math.round(Math.min(PLAFOND.feuilles, (l * h) / ratio ** 2 / SERRE.feuilles) * this.force * this.part);
      for (let i = 0; i < m; i++) {
        const [a, b, d, e] = [o[i * 5 + 3]!, o[i * 5 + 4]!, o[i * 5]!, o[i * 5 + 1]!];
        const court = temps * (90 + 120 * d) * ratio;
        const onde = Math.sin(temps * (1.4 + d) + e * 9) * 22 * ratio;
        const x = mod(a * l + ox + c * court - s * onde, l + 40) - 20;
        const y = mod(b * h + oy + s * court + c * onde, h + 40) - 20;
        if (abri?.({ x: (x - ox) / k, y: (y - oy) / k })) continue;
        const [r, tourne] = [ratio * (3 + 2.4 * e), temps * (2 + 3 * d) + e * 6];
        // Elle se montre de face, puis de tranche.
        const plat = 0.35 + 0.65 * Math.abs(Math.cos(temps * (3 + 2 * e) + a * 6));
        this.quad(x, y, Math.cos(tourne) * r, Math.sin(tourne) * r, -Math.sin(tourne) * r * plat, Math.cos(tourne) * r * plat, CASES[`feuille${i % 3}` as 'feuille0']);
      }
    }
    if (this.n) this.poser(outils, this.image!, l, h, nuit, part * (this.temps === 'vent' ? 1 : this.temps === 'neige' ? 0.95 : 0.75 - 0.3 * env.nuit), gl.CLAMP_TO_EDGE);
    if (this.temps === 'orage' && this.effets === 'completes') this.eclairer(outils, l, h, temps, part);
  }

  /** Une lueur douce, de temps en temps ; et, une fois sur deux, un trait pâle au loin. Jamais un flash : elle met un cinquième de seconde à venir, une seconde à partir. */
  private eclairer(outils: Atelier3D, l: number, h: number, temps: number, part: number): void {
    const no = Math.floor(temps / ECLAIR.toutes);
    if (hacher(no, 1, 23) > ECLAIR.chance) return;
    const t = temps - no * ECLAIR.toutes - 2 - hacher(no, 2, 23) * (ECLAIR.toutes - 5);
    if (t < 0 || t > ECLAIR.monte + ECLAIR.tombe) return;
    const f = (t < ECLAIR.monte ? t / ECLAIR.monte : (1 - (t - ECLAIR.monte) / ECLAIR.tombe) ** 2) * this.force * part;
    const { gl } = outils;
    this.n = 0;
    this.quad(l / 2, h / 2, l / 2, 0, 0, h / 2, CASES.uni);
    this.poser(outils, this.image!, l, h, 1, f * ECLAIR.lueur, gl.CLAMP_TO_EDGE);
    if (hacher(no, 3, 23) < 0.5) return;
    this.n = 0;
    const r = Math.min(l, h) * 0.3;
    this.quad(l * (0.2 + 0.6 * hacher(no, 4, 23)), h * 0.12 + r * 0.6, r * 0.6 * (hacher(no, 5, 23) < 0.5 ? -1 : 1), 0, 0, r, CASES.eclair);
    this.poser(outils, this.image!, l, h, 1, f * ECLAIR.trait, gl.CLAMP_TO_EDGE);
  }

  /** Deux nappes qui glissent l'une sur l'autre : un motif qui se répète, deux rectangles en tout. */
  private embrumer(outils: Atelier3D, { l, h, ratio, ox, oy, k }: VueCiel, temps: number, part: number, clair: number): void {
    const cote = Math.max(BRUME.cote * k, BRUME.min * ratio);
    for (const [i, vite] of (this.effets === 'completes' ? [0.35, -0.22] : [0.35]).entries()) {
      const c = cote * (i ? 1.7 : 1);
      const [dx, dy] = [ox + temps * vite * 14 * ratio, oy + temps * vite * 6 * ratio];
      const u = (x: number): number => ((x - dx) / c) * L_IMAGE;
      const v = (y: number): number => ((y - dy) / c) * H_IMAGE;
      this.n = 0;
      this.quad(l / 2, h / 2, l / 2, 0, 0, h / 2, [u(0), v(0), u(l), v(h)]);
      this.poser(outils, this.nappe!, l, h, clair, part * this.force * Math.min(1, this.part + 0.4) * BRUME.voile, outils.gl.REPEAT);
    }
  }

  private preparer(outils: Atelier3D): void {
    if (this.vao) return;
    const { gl } = outils;
    this.image = outils.charger(dessinerImage(), L_IMAGE, H_IMAGE, 0);
    this.nappe = outils.charger(dessinerNappe(), 128, 128, 0);
    this.tampon = gl.createBuffer();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tampon);
    gl.bufferData(gl.ARRAY_BUFFER, this.donnees.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, PAR_SOMMET, gl.FLOAT, false, PAR_SOMMET * 4, 0);
  }
  private poser(outils: Atelier3D, image: Image, l: number, h: number, clair: number, part: number, bords: number): void {
    const { gl } = outils;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tampon);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.donnees, 0, this.n);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const { p, u } = outils.voile;
    gl.useProgram(p);
    gl.uniform4f(u.uCamera!, 2 / l, -2 / h, -1, 1);
    gl.uniform1i(u.uA!, 0);
    // La nuit, ce qui tombe se voit à peine.
    gl.uniform3f(u.uAmbiance!, clair, clair, clair);
    gl.uniform1f(u.uPart!, part);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, image.tex);
    if (bords !== gl.CLAMP_TO_EDGE) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, bords); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, bords); }
    gl.drawArrays(gl.TRIANGLES, 0, this.n / PAR_SOMMET);
  }
}

/** Tous les petits dessins, dans une seule image. */
function dessinerImage(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  [c.width, c.height] = [L_IMAGE, H_IMAGE];
  const x = c.getContext('2d')!;
  // Le trait d'une goutte, la tête à droite ; le rond qu'elle fait en tombant.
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
  // Le flocon : un point doux, cerné d'un rien de bleu pour se voir sur la neige.
  const f = x.createRadialGradient(80, 16, 2, 80, 16, 15);
  f.addColorStop(0, 'rgba(255,255,255,1)');
  f.addColorStop(0.5, 'rgba(250,253,255,0.95)');
  f.addColorStop(0.72, 'rgba(150,172,208,0.5)');
  f.addColorStop(1, 'rgba(150,172,208,0)');
  x.fillStyle = f;
  x.fillRect(64, 0, 32, 32);
  // Trois feuilles, cernées d'encre comme tout le reste.
  for (const [i, [clair, sombre]] of ([['#8fae3c', '#3f5a1e'], ['#c98a2e', '#5e3a12'], ['#a5612c', '#46240f']] as const).entries()) {
    x.save();
    x.translate(112 + i * 32, 16);
    x.beginPath();
    x.moveTo(-13, 0);
    x.quadraticCurveTo(-3, -10, 11, 0);
    x.quadraticCurveTo(-3, 10, -13, 0);
    x.fillStyle = clair;
    x.fill();
    x.lineWidth = 2;
    x.strokeStyle = sombre;
    x.stroke();
    x.beginPath();
    x.moveTo(-14, 0);
    x.lineTo(8, 0);
    x.stroke();
    x.restore();
  }
  // La lueur de l'éclair, un rien violette ; et son trait.
  x.fillStyle = '#e8e6ff';
  x.fillRect(0, 36, 14, 14);
  for (const [l, teinte] of [[6, 'rgba(190,196,255,0.28)'], [2.2, 'rgba(244,244,255,0.95)']] as const) {
    x.strokeStyle = teinte;
    x.lineWidth = l;
    x.lineJoin = 'round';
    x.beginPath();
    for (const [i, [a, b]] of ([[222, 4], [230, 14], [224, 22], [236, 34], [232, 42], [242, 59]] as const).entries()) i ? x.lineTo(a, b) : x.moveTo(a, b);
    x.moveTo(224, 22); x.lineTo(212, 32); x.lineTo(210, 41);
    x.moveTo(236, 34); x.lineTo(248, 40);
    x.stroke();
  }
  return c;
}
/** Un motif de brume qui se raccorde à lui-même sur ses quatre bords. */
function dessinerNappe(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(226,232,236,0.42)';
  x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 15; i++) {
    const [a, b, r] = [hacher(i, 1, 29) * 128, hacher(i, 2, 29) * 128, 22 + 26 * hacher(i, 3, 29)];
    for (const dx of [-128, 0, 128]) for (const dy of [-128, 0, 128]) {
      const g = x.createRadialGradient(a + dx, b + dy, 0, a + dx, b + dy, r);
      g.addColorStop(0, 'rgba(238,242,244,0.4)');
      g.addColorStop(1, 'rgba(238,242,244,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
    }
  }
  return c;
}
