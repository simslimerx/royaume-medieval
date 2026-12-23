import { bruit1 } from './alea';
import type { Couche, Env, Lumiere, ObjetScene, Vec } from './contrat';
import { tracer } from './encre';
import { REFLET_METAL, peindreReflet } from './metaux';
import { PALETTE, alpha, lireCouleur, melanger } from './palette';

/**
 * Ordre de rendu :
 *   sol, plancher, tapis
 *   -> ombres A : objets des couches sol/plancher/tapis/meuble (les meubles sur leur plancher)
 *   meuble
 *   -> ombres B : mur, exterieurBas, exterieurHaut, toit (elles couvrent le sol ET les meubles)
 *   mur, exterieurBas, exterieurHaut, toit
 *   -> la nuit, couleurs pâlies, sauf dans les pièces éclairées et au cœur des flammes
 *   -> carte de lumière multipliée sur tout, reflet des métaux brillants, puis halos additifs.
 * Chaque groupe d'ombres est peint dans un calque puis posé une seule fois :
 * deux ombres qui se croisent n'assombrissent pas deux fois.
 */

/** Fenêtre d'affichage : zone du canevas (pixels) et point du monde montré en son centre. */
export interface Vue {
  /** Point du monde (m) au centre de la zone. */
  cx: number;
  cy: number;
  /** Pixels de canevas par mètre. */
  echelle: number;
  /** Zone du canevas, en pixels de canevas. */
  px: number;
  py: number;
  largeur: number;
  hauteur: number;
}

export function mondeVersEcran(vue: Vue, p: Vec): Vec {
  return {
    x: vue.px + vue.largeur / 2 + (p.x - vue.cx) * vue.echelle,
    y: vue.py + vue.hauteur / 2 + (p.y - vue.cy) * vue.echelle,
  };
}

export function ecranVersMonde(vue: Vue, p: Vec): Vec {
  return {
    x: vue.cx + (p.x - vue.px - vue.largeur / 2) / vue.echelle,
    y: vue.cy + (p.y - vue.py - vue.hauteur / 2) / vue.echelle,
  };
}

const SOUS_OMBRES_A: readonly Couche[] = ['sol', 'plancher', 'tapis'];
const GROUPE_A: readonly Couche[] = ['sol', 'plancher', 'tapis', 'meuble'];
const SOUS_OMBRES_B: readonly Couche[] = ['meuble'];
const GROUPE_B: readonly Couche[] = ['mur', 'exterieurBas', 'exterieurHaut', 'toit'];

/** Calques d'ombre et de lumière en demi-résolution : plus rapides, et des bords naturellement doux. */
const REDUCTION = 0.5;
const GRIS = '#808080';
export const VOILE_NUIT = '#0a0920';
/**
 * Part de couleur que l'œil perd la nuit. AVANT la teinte bleue : peu partout, beaucoup sous les
 * lumières du dehors, sinon une lanterne rend l'herbe fluo. APRÈS : surtout pour les objets bleus et
 * violets, que la teinte de la nuit rendrait électriques.
 */
export const PALEUR_AVANT = 0.1;
export const PALEUR_LUEUR = 0.55;
export const PALEUR_APRES = 0.32;

/** Une flamme avec `decoupe` est enfermée dans une pièce ; sans, elle est dehors. */
export const estDedans = (l: Lumiere): boolean => !!l.decoupe && (!!l.remplit || !!l.scintille);

/** Scintillement d'une flamme à un instant donné, autour de 1. */
export const vacillement = (l: Lumiere, temps: number): number =>
  l.scintille ? 1 + 0.09 * bruit1(temps * 7 + l.x * 3.7, 5) + 0.05 * bruit1(temps * 17 + l.y * 5.3, 9) : 1;

/** Couleur des ombres portées : violette sur l'herbe, plus claire et plus bleue à mesure que la neige couvre le sol. */
export const teinteOmbre = (env: Env): string => (env.climat && env.climat.neige > 0 ? melanger(PALETTE.ombre, '#94a5d2', 0.85 * Math.min(1, env.climat.neige)) : PALETTE.ombre);

const calques = new Map<string, CanvasRenderingContext2D>();

function calque(nom: string, l: number, h: number): CanvasRenderingContext2D {
  let c = calques.get(nom);
  const largeur = Math.max(1, Math.ceil(l));
  const hauteur = Math.max(1, Math.ceil(h));
  if (!c) {
    c = document.createElement('canvas').getContext('2d')!;
    calques.set(nom, c);
  }
  if (c.canvas.width !== largeur || c.canvas.height !== hauteur) {
    c.canvas.width = largeur;
    c.canvas.height = hauteur;
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, largeur, hauteur);
  return c;
}

/** Repère en mètres, dans un calque réduit de `r` ou dans le canevas (avec px/py). */
function repere(c: CanvasRenderingContext2D, vue: Vue, r: number, px = 0, py = 0): void {
  const e = vue.echelle * r;
  c.setTransform(e, 0, 0, e, px + (vue.largeur * r) / 2 - vue.cx * e, py + (vue.hauteur * r) / 2 - vue.cy * e);
}

const lampes = new Map<string, HTMLCanvasElement>();

/** Disque de lumière préparé une fois par couleur, puis simplement étiré. S'éteint vite, comme une vraie flamme. */
function lampe(couleur: string): HTMLCanvasElement {
  let c = lampes.get(couleur);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      g.addColorStop(t, alpha(couleur, (1 - t * t) ** 2 / (1 + 5 * t * t)));
    }
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    lampes.set(couleur, c);
  }
  return c;
}

function poserLampe(c: CanvasRenderingContext2D, l: Lumiere, rayon: number, force: number): void {
  if (force <= 0.004 || rayon <= 0) return;
  const image = lampe(l.couleur);
  if (l.decoupe) {
    c.save();
    tracer(c, l.decoupe);
    c.clip();
  }
  for (let reste = force; reste > 0.004; reste -= 1) {
    c.globalAlpha = Math.min(1, reste);
    c.drawImage(image, l.x - rayon, l.y - rayon, rayon * 2, rayon * 2);
  }
  if (l.decoupe) c.restore();
}

export function rendreScene(ctx: CanvasRenderingContext2D, objets: readonly ObjetScene[], envRecu: Env, vue: Vue): void {
  const env = envRecu.pxParM === vue.echelle ? envRecu : { ...envRecu, pxParM: vue.echelle };
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.beginPath();
  ctx.rect(vue.px, vue.py, vue.largeur, vue.hauteur);
  ctx.clip();

  const couches = (liste: readonly Couche[]): void => {
    for (const nom of liste) {
      for (const o of objets) {
        if (o.couche !== nom) continue;
        const opacite = o.opacite ?? 1;
        if (opacite <= 0.003) continue;
        if (opacite >= 0.997) {
          ctx.save();
          repere(ctx, vue, 1, vue.px, vue.py);
          o.dessiner(ctx, env);
          ctx.restore();
        } else {
          // Un calque, pour que l'objet s'efface d'un seul bloc.
          const c = calque('fondu', vue.largeur, vue.hauteur);
          c.save();
          repere(c, vue, 1);
          o.dessiner(c, env);
          c.restore();
          ctx.globalAlpha = opacite;
          ctx.drawImage(c.canvas, vue.px, vue.py);
          ctx.globalAlpha = 1;
        }
      }
    }
  };

  const ombres = (liste: readonly Couche[]): void => {
    if (env.ombre.force <= 0.01) return;
    let c: CanvasRenderingContext2D | null = null;
    for (const o of objets) {
      if (!o.dessinerOmbre || !liste.includes(o.couche) || (o.opacite ?? 1) <= 0.003) continue;
      c ??= calque('ombre', vue.largeur * REDUCTION, vue.hauteur * REDUCTION);
      c.save();
      repere(c, vue, REDUCTION);
      c.globalAlpha = o.opacite ?? 1;
      c.fillStyle = c.strokeStyle = '#000';
      o.dessinerOmbre(c, env);
      c.restore();
    }
    if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = teinteOmbre(env);
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = env.ombre.force;
    ctx.drawImage(c.canvas, vue.px, vue.py, c.canvas.width / REDUCTION, c.canvas.height / REDUCTION);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  couches(SOUS_OMBRES_A);
  ombres(GROUPE_A);
  couches(SOUS_OMBRES_B);
  ombres(GROUPE_B);
  couches(GROUPE_B);
  eclairer(ctx, objets, env, vue);
  ctx.restore();
}

interface LumierePosee {
  l: Lumiere;
  rayon: number;
  force: number;
}

/** Retire une part de couleur à la scène, à luminosité égale, sauf là où un feu l'éclaire vraiment. */
function palir(ctx: CanvasRenderingContext2D, lumieres: readonly LumierePosee[], nuit: number, vue: Vue, etape: 'avant' | 'apres'): void {
  if (nuit <= 0.004) return;
  const avant = etape === 'avant';
  const m = calque('paleur', vue.largeur * REDUCTION, vue.hauteur * REDUCTION);
  m.globalAlpha = (avant ? PALEUR_AVANT : PALEUR_APRES) * nuit;
  m.fillStyle = GRIS;
  m.fillRect(0, 0, m.canvas.width, m.canvas.height);
  repere(m, vue, REDUCTION);
  if (avant) for (const { l, rayon, force } of lumieres) if (!estDedans(l)) poserLampe(m, { ...l, couleur: GRIS }, rayon * 1.15, Math.min(1, force * 1.6) * PALEUR_LUEUR);
  m.globalCompositeOperation = 'destination-out';
  for (const { l, rayon, force } of lumieres) {
    if (l.decoupe && l.remplit) {
      m.globalAlpha = Math.min(1, force * l.remplit * 1.2);
      m.fillStyle = GRIS;
      tracer(m, l.decoupe);
      m.fill();
    }
    // Dedans, la flamme rend leurs couleurs aux meubles. Dehors, seul le feu lui-même garde les siennes.
    if (!avant || estDedans(l)) poserLampe(m, l, rayon, Math.min(2, force * 1.5));
    else if (l.scintille) poserLampe(m, l, rayon * 0.1, Math.min(2, force * 1.5));
  }
  // « saturation » avec un gris : la teinte s'efface, la valeur reste.
  ctx.globalCompositeOperation = 'saturation';
  ctx.globalAlpha = 1;
  ctx.drawImage(m.canvas, vue.px, vue.py, m.canvas.width / REDUCTION, m.canvas.height / REDUCTION);
}

/** Ce que les métaux brillants apportent à l'image, une fois cachés par ce qui passe devant ; null s'il n'y en a pas. */
function refleter(objets: readonly ObjetScene[], env: Env, vue: Vue): CanvasRenderingContext2D | null {
  const ordre = GROUPE_B.flatMap((nom) => objets.filter((o) => o.couche === nom && (o.opacite ?? 1) > 0.003));
  const premier = ordre.findIndex((o) => o.brille);
  if (premier < 0) return null;
  const total = calque('reflet', vue.largeur, vue.hauteur);
  total.fillStyle = '#000';
  total.fillRect(0, 0, total.canvas.width, total.canvas.height);
  for (const o of ordre.slice(premier)) {
    // L'objet cache d'abord les reflets de ceux qu'il recouvre : on pose sa silhouette, en noir.
    const s = calque('silhouette', vue.largeur, vue.hauteur);
    s.save();
    repere(s, vue, 1);
    o.dessiner(s, env);
    s.restore();
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalAlpha = 1;
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = '#000';
    s.fillRect(0, 0, s.canvas.width, s.canvas.height);
    total.globalCompositeOperation = 'source-over';
    total.globalAlpha = o.opacite ?? 1;
    total.drawImage(s.canvas, 0, 0);
    if (!o.brille) continue;
    const vif = calque('metal-vif', vue.largeur, vue.hauteur);
    peindreReflet(vif, calque('metal-noir', vue.largeur, vue.hauteur), (x, metal) => {
      repere(x, vue, 1);
      o.dessiner(x, { ...env, metal });
    });
    total.globalCompositeOperation = 'lighter';
    total.drawImage(vif.canvas, 0, 0);
  }
  return total;
}

function eclairer(ctx: CanvasRenderingContext2D, objets: readonly ObjetScene[], env: Env, vue: Vue): void {
  const [r, v, b] = lireCouleur(env.ambiance);
  if (r + v + b >= 764) return;

  const c = calque('lumiere', vue.largeur * REDUCTION, vue.hauteur * REDUCTION);
  c.fillStyle = env.ambiance;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);

  const lumieres: LumierePosee[] = [];
  if (env.nuit > 0.02) {
    for (const o of objets) {
      if (!o.lumieres) continue;
      for (const l of o.lumieres(env)) {
        const vacille = vacillement(l, env.temps);
        lumieres.push({ l, rayon: l.rayon * (0.5 + 0.5 * vacille), force: l.intensite * env.nuit * vacille });
      }
    }
  }
  palir(ctx, lumieres, env.nuit, vue, 'avant');

  repere(c, vue, REDUCTION);
  // La flamme REMPLACE peu à peu la couleur de la nuit au lieu de s'y ajouter : bleu + orange
  // donnerait du rose, alors qu'on veut passer du lavande au doré. Les sources se cumulent quand même.
  for (const { l, rayon, force } of lumieres) {
    if (l.decoupe && l.remplit) {
      c.globalAlpha = Math.min(1, force * l.remplit);
      c.fillStyle = l.couleur;
      tracer(c, l.decoupe);
      c.fill();
    }
    poserLampe(c, l, rayon, force);
  }

  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 1;
  ctx.drawImage(c.canvas, vue.px, vue.py, c.canvas.width / REDUCTION, c.canvas.height / REDUCTION);

  palir(ctx, lumieres, env.nuit, vue, 'apres');

  // Reflet des métaux : il traverse les mêmes étapes que la scène, puis s'y ajoute. Hors d'une lampe, il reste discret.
  const reflet = env.nuit > 0.004 ? refleter(objets, env, vue) : null;
  if (reflet) {
    const chezLui = { ...vue, px: 0, py: 0 };
    palir(reflet, lumieres, env.nuit, chezLui, 'avant');
    reflet.globalCompositeOperation = 'multiply';
    reflet.globalAlpha = 1;
    reflet.drawImage(c.canvas, 0, 0, c.canvas.width / REDUCTION, c.canvas.height / REDUCTION);
    palir(reflet, lumieres, env.nuit, chezLui, 'apres');
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = env.nuit * REFLET_METAL;
    ctx.drawImage(reflet.canvas, vue.px, vue.py);
  }

  // Voile lavande : la nuit, les noirs tirent vers le bleu-violet au lieu de se boucher.
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = env.nuit;
  ctx.fillStyle = VOILE_NUIT;
  ctx.fillRect(vue.px, vue.py, vue.largeur, vue.hauteur);

  // Halos : un voile chaud dans l'air, puis un cœur brillant.
  ctx.save();
  repere(ctx, vue, 1, vue.px, vue.py);
  ctx.globalCompositeOperation = 'lighter';
  for (const { l, rayon, force } of lumieres) {
    poserLampe(ctx, l, rayon * 0.6, force * 0.1);
    poserLampe(ctx, l, Math.min(rayon * 0.18, 0.55), force * 0.42);
  }
  ctx.restore();
}
