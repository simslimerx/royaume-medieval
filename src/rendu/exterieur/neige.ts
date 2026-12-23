import { bruitFractal, hacher } from '../alea';
import { creerCanevas } from '../canevas';
import type { Env, ObjetScene, Vec } from '../contrat';
import { ajouter, angleCtx } from '../encre';
import type { Boite } from '../formes';
import { lireCouleur, melanger } from '../palette';
import type { ObjetDehors } from './registre';
import { etatDe, pendant } from './saisons';

/**
 * La neige : une seule matière pour tout le jeu.
 *
 *   - `motifNeige` : un carreau peint où la neige tient par plaques, qui grandissent et se rejoignent avec son
 *     épaisseur. Sert à remplir une forme ou à tirer un trait.
 *   - `enneiger` : pose cette neige sur n'importe quel objet déjà dessiné, en laissant transparaître son encre.
 *   - `blanc` : la couleur seule, pour les touffes et les branches.
 *
 * La nuit, la neige est assombrie et bleutée avant la teinte du pipeline : elle ne doit pas luire.
 */

type Ctx = CanvasRenderingContext2D;

const borne = (x: number): number => Math.max(0, Math.min(1, x));
const OMBRE = '#a3b5d6';
const CORPS = '#e4ebf6';
const LUMIERE = '#fffdf7';
const NOCTURNE = '#74829f';
const PART_NUIT = 0.42;
/** Trait qui cerne les objets sur la neige. */
export const ENCRE_HIVER = '#33262f';

/** 0 = creux bleuté, 0.6 = corps, 1 = pleine lumière. */
export function blanc(k: number, nuit: number): string {
  const q = borne(k);
  const c = q < 0.6 ? melanger(OMBRE, CORPS, q / 0.6) : melanger(CORPS, LUMIERE, (q - 0.6) / 0.4);
  return nuit > 0.004 ? melanger(c, NOCTURNE, PART_NUIT * nuit) : c;
}

// ---------------------------------------------------------------- Carreau

const N = 384;
/** Côté du carreau, en mètres. */
const COTE = 3.4;
let champ: { rang: Float32Array; grain: Float32Array } | null = null;

/** Champ répétable dont les valeurs sont réparties également : à l'épaisseur n, la part couverte est n. */
function champNeige(): { rang: Float32Array; grain: Float32Array } {
  if (champ) return champ;
  const brut = new Float32Array(N * N);
  const grain = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      brut[y * N + x] = bruitFractal((x / N) * 7, (y / N) * 7, 31, 4, 7);
      grain[y * N + x] = bruitFractal((x / N) * 16, (y / N) * 16, 32, 2, 16);
    }
  }
  const trie = Float32Array.from(brut).sort();
  const paliers = Array.from({ length: 257 }, (_, i) => trie[Math.min(N * N - 1, Math.floor((i / 256) * N * N))]!);
  const rang = brut.map((v) => {
    let [a, b] = [0, 256];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (paliers[m]! <= v) a = m;
      else b = m;
    }
    return (a + (v - paliers[a]!) / (paliers[b]! - paliers[a]! || 1)) / 256;
  });
  champ = { rang, grain };
  return champ;
}

const carreaux = new Map<string, HTMLCanvasElement>();

function carreau(n: number, nuit: number): HTMLCanvasElement {
  // Pas d'un centième et d'un seizième : l'œil ne voit aucune marche.
  const qn = Math.round(borne(n) * 100);
  const qj = Math.round(borne(nuit) * 16);
  const cle = `${qn}|${qj}`;
  let c = carreaux.get(cle);
  if (c) {
    carreaux.delete(cle);
    carreaux.set(cle, c);
    return c;
  }
  const { rang, grain } = champNeige();
  const part = qn / 100;
  const doux = 0.07;
  const haut = new Float32Array(N * N);
  for (let i = 0; i < haut.length; i++) {
    const t = part * (1 + 2 * doux) - doux - rang[i]!;
    // Bourrelet au bord de la plaque, puis un dessus presque plat qui ondule.
    haut[i] = t <= -doux ? 0 : borne((t + doux) / 0.2) * (1 + 0.35 * part) + grain[i]! * 0.75 + rang[i]! * -0.5 * part;
  }
  c = creerCanevas(N, N);
  const x = c.getContext('2d')!;
  const image = x.getImageData(0, 0, N, N);
  const tons = Array.from({ length: 65 }, (_, i) => lireCouleur(blanc(i / 64, qj / 16)));
  for (let y = 0; y < N; y++) {
    for (let k = 0; k < N; k++) {
      const i = y * N + k;
      const t = part * (1 + 2 * doux) - doux - rang[i]!;
      const a = borne((t + doux * 0.5) / doux);
      if (a <= 0) continue;
      const pente = (haut[y * N + ((k + 2) % N)]! - haut[y * N + ((k + N - 2) % N)]!) * 0.6 + (haut[((y + 2) % N) * N + k]! - haut[((y + N - 2) % N) * N + k]!) * 0.8;
      const [r, v, b] = tons[Math.round(borne(0.66 + pente * 1.5) * 64)]!;
      image.data[i * 4] = r;
      image.data[i * 4 + 1] = v;
      image.data[i * 4 + 2] = b;
      image.data[i * 4 + 3] = a * 250;
    }
  }
  x.putImageData(image, 0, 0);
  if (carreaux.size >= 24) carreaux.delete(carreaux.keys().next().value!);
  carreaux.set(cle, c);
  return c;
}

/**
 * Neige à peindre ou à tracer, ancrée sur l'origine du repère courant ; son relief est toujours éclairé du haut-gauche.
 * `n` : part couverte, 0..1. `taille` : 1 = plaques de 30 à 60 cm.
 */
export function motifNeige(ctx: Ctx, n: number, nuit: number, graine = 1, taille = 1): CanvasPattern {
  const motif = ctx.createPattern(carreau(n, nuit), 'repeat')!;
  const a = -angleCtx(ctx);
  const k = (COTE * taille) / N;
  motif.setTransform(new DOMMatrix([Math.cos(a) * k, Math.sin(a) * k, -Math.sin(a) * k, Math.cos(a) * k, hacher(graine, 71) * COTE, hacher(graine, 72) * COTE]));
  return motif;
}

/** Remplit des formes de neige (réunies ; `evenodd` pour percer un trou). */
export function neigeSur(ctx: Ctx, formes: readonly (readonly Vec[])[], n: number, nuit: number, o: { graine?: number; taille?: number; regle?: CanvasFillRule; opacite?: number } = {}): void {
  if (n <= 0.002) return;
  ctx.save();
  ctx.globalAlpha *= o.opacite ?? 1;
  ctx.fillStyle = motifNeige(ctx, n, nuit, o.graine, o.taille);
  ctx.beginPath();
  for (const f of formes) ajouter(ctx, f);
  ctx.fill(o.regle ?? 'nonzero');
  ctx.restore();
}

// ---------------------------------------------------------------- Objets quelconques

/** Endroit où la neige tient moins : `part` 0 = pas du tout, 1 = comme ailleurs. */
export interface Epargne {
  forme: readonly Vec[];
  part: number;
}

export interface OptionsNeige {
  /** Emprise peinte, dans le repère de l'objet. */
  boite: Boite;
  graine: number;
  /** Part de la neige que cet objet retient (1 par défaut). */
  force?: number;
  epargne?: (env: Env) => readonly Epargne[];
  /** Voile de givre sur toute la surface, 0..1 (verre). */
  givre?: number;
  /** Force des traits qui transparaissent (0,92). Moins sur une matière sombre et plate : la terre salirait la neige. */
  trace?: number;
  /** Faux : pas de cerne d'encre ajouté (herbes, brindilles). */
  cerne?: boolean;
}

const brouillons: Ctx[] = [];

/** Canevas de travail réutilisé, agrandi au besoin. Peint par le processeur, comme les images du moteur. */
function brouillon(k: number, l: number, h: number): Ctx {
  let c = brouillons[k];
  if (!c) brouillons[k] = c = creerCanevas(l, h).getContext('2d', { willReadFrequently: true }) as Ctx;
  if (c.canvas.width < l || c.canvas.height < h) {
    c.canvas.width = Math.max(l, c.canvas.width);
    c.canvas.height = Math.max(h, c.canvas.height);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, l, h);
  return c;
}

/**
 * Peint sur un calque à part, dans le repère de `ctx`, puis pose le calque : pour retirer de la neige là où elle a
 * glissé sans toucher au dessin du dessous. `boite` : emprise, dans le repère courant.
 */
export function surCalque(ctx: Ctx, { x0, y0, x1, y1 }: Boite, peindre: (c: Ctx) => void): void {
  const m = ctx.getTransform();
  const coins = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [m.a * x! + m.c * y! + m.e, m.b * x! + m.d * y! + m.f] as const);
  const px = Math.max(0, Math.floor(Math.min(...coins.map((c) => c[0]))));
  const py = Math.max(0, Math.floor(Math.min(...coins.map((c) => c[1]))));
  const l = Math.min(ctx.canvas.width, Math.ceil(Math.max(...coins.map((c) => c[0])))) - px;
  const h = Math.min(ctx.canvas.height, Math.ceil(Math.max(...coins.map((c) => c[1])))) - py;
  if (l <= 0 || h <= 0) return;
  const c = brouillon(5, l, h);
  c.save();
  c.setTransform(m.a, m.b, m.c, m.d, m.e - px, m.f - py);
  peindre(c);
  c.restore();
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(c.canvas, 0, 0, l, h, px, py, l, h);
  ctx.restore();
}

/** Peint l'objet à part, le couvre de neige en gardant ses traits d'encre, puis le pose. */
function peindreEnneige(ctx: Ctx, env: Env, dessiner: (c: Ctx) => void, n: number, o: OptionsNeige, chaleurs: readonly { x: number; y: number; rayon: number }[]): void {
  const m = ctx.getTransform();
  const { x0, y0, x1, y1 } = o.boite;
  const coins = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [m.a * x! + m.c * y! + m.e, m.b * x! + m.d * y! + m.f] as const);
  const px = Math.max(0, Math.floor(Math.min(...coins.map((c) => c[0]))));
  const py = Math.max(0, Math.floor(Math.min(...coins.map((c) => c[1]))));
  const l = Math.min(ctx.canvas.width, Math.ceil(Math.max(...coins.map((c) => c[0])))) - px;
  const h = Math.min(ctx.canvas.height, Math.ceil(Math.max(...coins.map((c) => c[1])))) - py;
  if (l <= 0 || h <= 0) return;
  const repere = (c: Ctx): void => c.setTransform(m.a, m.b, m.c, m.d, m.e - px, m.f - py);
  const copier = (de: Ctx, vers: Ctx): void => vers.drawImage(de.canvas, 0, 0, l, h, 0, 0, l, h);

  const objet = brouillon(0, l, h);
  objet.save();
  repere(objet);
  dessiner(objet);
  objet.restore();

  // Où la neige se pose : la silhouette pleine, sans les ombres douces peintes autour.
  const place = brouillon(1, l, h);
  copier(objet, place);
  // Le verre, transparent, compte au contraire pour plein.
  place.globalCompositeOperation = o.givre ? 'source-over' : 'destination-in';
  for (let i = 0; i < 3; i++) copier(place, place);

  const cerne = o.givre || o.cerne === false ? null : brouillon(4, l, h);
  if (cerne) copier(place, cerne);

  const encre = brouillon(2, l, h);
  if (!o.givre) {
    // Sur la neige, l'ombre douce au pied des choses s'éclaircit : sinon elle ferait un cerne sale.
    const garde = 1 - 0.6 * n;
    encre.fillStyle = `rgba(0,0,0,${garde})`;
    encre.fillRect(0, 0, l, h);
    copier(place, encre);
    objet.globalCompositeOperation = 'destination-in';
    copier(encre, objet);
    objet.globalCompositeOperation = 'source-over';
    encre.clearRect(0, 0, l, h);
  }
  place.globalCompositeOperation = 'destination-out';
  place.save();
  repere(place);
  for (const { forme, part } of o.epargne?.(env) ?? []) {
    place.globalAlpha = borne(1 - part);
    place.fillStyle = '#000';
    place.beginPath();
    ajouter(place, forme);
    place.fill();
  }
  place.globalAlpha = 1;
  for (const c of chaleurs) {
    // Le feu fait fondre la neige autour de lui.
    const g = place.createRadialGradient(c.x, c.y, c.rayon * 0.6, c.x, c.y, c.rayon);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    place.fillStyle = g;
    place.beginPath();
    place.arc(c.x, c.y, c.rayon, 0, 7);
    place.fill();
  }
  place.restore();

  // Encre et creux seuls : tout ce qui n'est pas sombre blanchit, puis perd sa couleur.
  copier(objet, encre);
  encre.globalCompositeOperation = 'color-dodge';
  encre.fillStyle = '#929292';
  encre.fillRect(0, 0, l, h);
  encre.globalCompositeOperation = 'saturation';
  encre.globalAlpha = 0.8;
  encre.fillStyle = '#808080';
  encre.fillRect(0, 0, l, h);

  const neige = brouillon(3, l, h);
  neige.save();
  repere(neige);
  const motif = motifNeige(neige, n, env.nuit, o.graine, 0.62);
  const remplir = (): void => {
    neige.fillStyle = motif;
    neige.fillRect(x0, y0, x1 - x0, y1 - y0);
  };
  remplir();
  neige.setTransform(1, 0, 0, 1, 0, 0);
  neige.globalCompositeOperation = 'multiply';
  neige.globalAlpha = o.trace ?? 0.92;
  copier(encre, neige);
  neige.globalAlpha = 1;
  neige.globalCompositeOperation = 'destination-in';
  repere(neige);
  remplir();
  neige.restore();
  neige.globalCompositeOperation = 'destination-in';
  copier(place, neige);

  if (o.givre) {
    place.globalCompositeOperation = 'source-in';
    place.fillStyle = blanc(0.7, env.nuit);
    place.fillRect(0, 0, l, h);
    objet.globalAlpha = o.givre * n;
    copier(place, objet);
    objet.globalAlpha = 1;
  }
  copier(neige, objet);

  // Cerne d'encre autour de l'objet : blanc sur blanc, c'est lui qui le détache du sol.
  if (cerne) {
    cerne.globalCompositeOperation = 'source-in';
    cerne.fillStyle = ENCRE_HIVER;
    cerne.fillRect(0, 0, l, h);
    objet.globalCompositeOperation = 'destination-over';
    objet.globalAlpha = Math.min(1, n * 1.15);
    const d = Math.max(0.8, Math.hypot(m.a, m.b) * 0.016);
    for (let i = 0; i < 8; i++) objet.drawImage(cerne.canvas, 0, 0, l, h, Math.cos((i * Math.PI) / 4) * d, Math.sin((i * Math.PI) / 4) * d, l, h);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(objet.canvas, 0, 0, l, h, px, py, l, h);
  ctx.restore();
}

let enCours = false;

/** Le même objet, couvert de neige selon `env.climat`. Sans neige, son dessin est appelé tel quel. */
export function enneiger(objet: ObjetDehors, o: OptionsNeige): ObjetScene {
  const res = Object.create(objet) as ObjetScene;
  res.dessiner = (ctx, env) => {
    const t = etatDe(env);
    if (!t) return objet.dessiner(ctx, env);
    // Même au cœur de l'hiver, un peu de matière reste à nu : l'objet garde sa couleur et se reconnaît.
    const n = t.neige ** 0.9 * 0.8 * (o.force ?? 1);
    pendant(t, () => {
      if (n <= 0.004 || enCours) {
        objet.dessiner(ctx, env);
        return objet.surNeige?.(ctx, env);
      }
      const chaleurs = (objet.lumieres?.(env) ?? []).map((q) => ({ x: q.x, y: q.y, rayon: Math.min(0.5, q.rayon * 0.11) }));
      enCours = true;
      try {
        peindreEnneige(ctx, env, (c) => objet.dessiner(c, env), n, o, chaleurs);
      } finally {
        enCours = false;
      }
      objet.surNeige?.(ctx, env);
    });
  };
  return res;
}
