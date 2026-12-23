import { ficheExterieur } from '../../donnees/exterieur';
import { MURS, TOITS } from '../../donnees/materiaux';
import { FENETRES, PORTES } from '../../donnees/ouvertures';
import type { PlanMaison } from '../../modele/plan';
import { creerCanevas } from '../../rendu/canevas';
import type { Couche, Env, Lumiere, ObjetScene, Vec } from '../../rendu/contrat';
import { envPourHeure } from '../../rendu/env';
import { creerExterieur, creerTrace } from '../../rendu/exterieur';
import { silhouetteFeuillage } from '../../rendu/exterieur/feuillage';
import { type Boite, boite, rectangle, tourner } from '../../rendu/formes';
import { creerMaison } from '../../rendu/maison';
import { porteBrillante } from '../../rendu/maison/ouvertures-styles';
import { dessinerSol } from '../../rendu/maison/sols';
import { toitBrillant } from '../../rendu/maison/toits-riches';
import { dessinerCheminee, dessinerFumee } from '../../rendu/maison/toit';
import { creerMeuble } from '../../rendu/meubles';
import { peindreReflet } from '../../rendu/metaux';
import { herbe } from '../../rendu/textures';
import { placer } from '../../rendu/volume';
import { TUILE, grilleDe, palierEntier } from './camera';
import { type Maillage, type Tampon, enregistrerOmbre, enregistrerPastilles } from './enregistreur';
import { MARGE_SOL, type Sujet, angleDe, clePlan, groupeOmbre, suffixeLumiere } from './sujets';

/**
 * L'atelier fabrique les images et les mesures d'un sujet. Il tourne dans un ouvrier (Web Worker), donc
 * hors du fil qui suit le doigt ; à défaut, dans la page. Il ne connaît ni l'écran ni l'état du jeu.
 */

export type Variante = 'jour' | 'nuit';

/** Une couche peinte d'un sujet. */
export interface Partie {
  /** Noms de ses images en cache, de jour et de nuit (les vitres d'une maison dépendent aussi de la clarté des pièces). */
  cles: Record<Variante, string>;
  /** Rang parmi les parties du sujet. */
  rang: number;
  couche: Couche;
  /** S'efface avec le toit de la maison. */
  avecToit: boolean;
  /** Reflet des métaux : image ajoutée à la précédente, la nuit seulement (voir `src/rendu/metaux.ts`). */
  reflet: boolean;
  /** Emprise peinte, en mètres autour de l'origine du sujet. */
  boite: Boite;
  /** Le dessin change la nuit (vitres, lanternes, feuillage bleu) : deux images, mélangées selon l'heure. */
  nuit: boolean;
  /** Vitesse du passage jour → nuit de l'image : 1, ou 3 pour les bougies qu'on allume tôt. */
  facteurNuit: number;
  /** Dessins successifs d'une chose qui bouge (flammes, fumée), de jour et de nuit. 1 = immobile. */
  phases: Record<Variante, number>;
  /** Durée d'une phase, en secondes. */
  pas: number;
  /** Au-delà de ce palier, l'image n'apporte plus rien. */
  palierMax: number;
  /** Palier de l'image d'un seul morceau, qui sert de secours tant que mieux n'est pas prêt. */
  palierBase: number;
}

export interface TamponFait extends Omit<Tampon, 'feuillage'> {
  /** Silhouette, sous forme d'image. */
  cle: string;
  boite: Boite;
}

export interface OmbreFaite {
  groupe: 'A' | 'B';
  /** `mur` : coupée dans les pièces sous un toit fermé ; `toit` : suit le fondu du toit. */
  role: 'normal' | 'mur' | 'toit';
  maillage: Maillage | null;
  tampons: TamponFait[];
}

export interface Pastille {
  poly: Vec[];
  couleur: string;
  force: number;
}

export interface Fiche {
  /** Angle auquel tout a été peint. Il voyage avec les images : le deviner à l'arrivée les ferait tourner deux fois. */
  angle: number;
  parties: Partie[];
  ombres: OmbreFaite[];
  /** Lumières toit ouvert (ou sans toit), autour de l'origine du sujet. */
  lumieres: Lumiere[];
  /** Lumières toit fermé (maisons). */
  lumieresFermees: Lumiere[];
  /** Fenêtres qui luisent au pied d'un toit fermé. */
  pastilles: Pastille[];
}

export interface ImageFaite {
  cle: string;
  image: ImageBitmap | HTMLCanvasElement;
  l: number;
  h: number;
  /** Pixels de bord ajoutés tout autour, pris chez les voisines, pour des raccords sans couture. */
  bord: number;
}

export type Demande =
  /** Mesure le sujet et peint ses parties d'un seul morceau, au plus fin possible jusqu'à `palier`. */
  | { type: 'fiche'; cle: string; sujet: Sujet; palier: number; variantes: Variante[]; deja: string[]; roles?: Couche[] }
  /** Peint une case d'une partie déjà mesurée. */
  | { type: 'image'; cle: string; sujet: Sujet; partie: Partie; variante: Variante; phase: number; palier: number; colonne: number; ligne: number };

export interface Livraison {
  cle: string;
  fiche?: Fiche;
  images: ImageFaite[];
  /** Temps de fabrication, ms. */
  ms: number;
  erreur?: string;
}

export const cleImage = (p: Pick<Partie, 'cles'>, variante: Variante, phase: number, palier: number, colonne: number, ligne: number): string =>
  `${p.cles[variante]}#${variante[0]}${phase}@${palier}:${colonne},${ligne}`;

const JOUR = envPourHeure(13);
/** Environnement de peinture : l'ombre au sol n'est jamais peinte dans l'image (elle tourne avec l'heure). */
const envPeinture = (palier: number, variante: Variante, temps: number, heure = JOUR.heure): Env => ({ ...JOUR, heure, ombre: { ...JOUR.ombre, force: 0 }, nuit: variante === 'nuit' ? 1 : 0, pxParM: palier, temps });

const NUIT_NOIRE: Env = { ...JOUR, nuit: 1 };

// ---------------------------------------------------------------- Ce que contient un sujet

interface Contenu {
  /** Objets à peindre, regroupés : un groupe = une partie. */
  groupes: { cle: string; objets: ObjetScene[]; boite?: Boite; pas?: number; phases?: number; palierMax?: number; nuit?: boolean;
    /** Reflet nocturne des métaux du groupe précédent. */ reflet?: boolean; /** Suit le toit : visible toit fermé, s'efface avec lui. */ avecToit?: boolean; /** La nuit, dépend de la clarté des pièces. */ clarte?: boolean }[];
  heure?: number;
  ombres: { groupe: 'A' | 'B'; role: OmbreFaite['role']; objets: ObjetScene[] }[];
  lumieres: Lumiere[];
  lumieresFermees: Lumiere[];
  pastilles: Pastille[];
}

function regrouper(cle: string, objets: ObjetScene[], options: { boite?: Boite; pas?: number } = {}): Contenu {
  const groupes: Contenu['groupes'] = [];
  for (const o of objets) {
    const dernier = groupes[groupes.length - 1];
    if (dernier && !dernier.reflet && !o.brille && !dernier.objets[0]!.brille && dernier.objets[0]!.couche === o.couche) dernier.objets.push(o);
    else groupes.push({ cle: `${cle}/${groupes.length}`, objets: [o], ...options });
    // Le reflet d'un métal se pose juste après l'objet qui le porte.
    if (o.brille && groupeOmbre(o.couche) === 'B') groupes.push({ cle: `${cle}/${groupes.length}`, objets: [o], ...options, nuit: false, phases: 1, reflet: true });
  }
  return {
    groupes,
    ombres: (['A', 'B'] as const).map((groupe) => ({ groupe, role: 'normal' as const, objets: objets.filter((o) => o.dessinerOmbre && groupeOmbre(o.couche) === groupe) })).filter((g) => g.objets.length),
    lumieres: objets.flatMap((o) => o.lumieres?.(NUIT_NOIRE) ?? []),
    lumieresFermees: [],
    pastilles: [],
  };
}

const agrandir = (b: Boite, d: number): Boite => ({ x0: b.x0 - d, y0: b.y0 - d, x1: b.x1 + d, y1: b.y1 + d });

/** Durée d'une image de flamme, et nombre d'images avant de reboucler. */
const PAS_FLAMME = 0.12;
const PHASES = 8;
const PERIODE_FUMEE = 1 / 0.35;
const PHASES_FUMEE = 12;

const solsBrillants = new Map<string, boolean>();

/**
 * Ce sol change-t-il d'aspect la nuit (filets d'or) ? Aucune donnée du catalogue ne le dit : on le demande au dessin,
 * une fois par matériau, en peignant une petite pièce et en regardant s'il consulte la nuit.
 */
export function solBrillant(sol: string): boolean {
  let brillant = solsBrillants.get(sol);
  if (brillant === undefined) {
    const contour = rectangle(1.5, 1.5, 3, 3);
    const { env, lu } = espionner(NUIT_NOIRE);
    const ctx = contexte(24, 24);
    ctx.setTransform(8, 0, 0, 8, 0, 0);
    dessinerSol(ctx, { id: '', contour, sol, mur: '' }, contour, 1, env);
    solsBrillants.set(sol, (brillant = lu.nuit));
  }
  return brillant;
}

function contenuMaison(plan: PlanMaison, puissances: readonly number[]): Contenu {
  const base = clePlan(plan).cle;
  const source = (p: number): ObjetScene => ({ couche: 'meuble', dessiner() {}, lumieres: () => [{ x: 0, y: 0, rayon: 1, couleur: '#fff', intensite: p }] });
  // Seule la puissance compte pour la clarté : les vrais meubles sont peints à part.
  const meubles = Object.fromEntries(plan.pieces.map((p, i) => [p.id, puissances[i] ? [source(puissances[i]!)] : []]));
  const piecesEclairees = plan.pieces.map((p) => p.id);
  const ouverte = creerMaison(plan, { opaciteToit: 0, piecesEclairees, meubles });
  const fermee = creerMaison(plan, { opaciteToit: 1, piecesEclairees, meubles });
  const saillies = plan.ouvertures.some((o) => !!FENETRES[o.style ?? '']?.saillie);
  // La lueur sous l'égout est la même pour une avancée : on l'enregistre sans son petit toit, peint à part.
  const sansSaillie = saillies ? creerMaison({ ...plan, ouvertures: plan.ouvertures.map((o) => (FENETRES[o.style ?? '']?.saillie ? { ...o, style: undefined } : o)) }, { opaciteToit: 1, piecesEclairees, meubles }) : fermee;
  const de = (liste: ObjetScene[], couche: Couche): ObjetScene => liste.find((o) => o.couche === couche)!;
  const b = boite(plan.pieces.flatMap((p) => p.contour.map((q) => tourner(q, plan.angle))));
  const debord = TOITS[plan.toit]?.debord ?? 0.44;
  return {
    groupes: [
      { cle: `${base}/plancher`, objets: [de(ouverte, 'plancher')], boite: agrandir(b, 1.55), nuit: plan.pieces.some((p) => solBrillant(p.sol)) },
      { cle: `${base}/mur`, objets: [de(ouverte, 'mur')], boite: agrandir(b, saillies ? 1 : 0.45), clarte: true, nuit: plan.ouvertures.some((o) => o.type === 'fenetre' || porteBrillante(PORTES[o.style ?? ''])) || plan.pieces.some((p) => !!MURS[p.mur]?.filet) },
      // De jour, sous un toit fermé, les murs ne montrent que les petits toits des avancées.
      ...(saillies ? [{ cle: `${base}/saillies`, objets: [de(fermee, 'mur')], boite: agrandir(b, 1), nuit: false, avecToit: true }] : []),
      { cle: `${base}/toit`, objets: [de(fermee, 'toit')], boite: agrandir(b, debord + 0.35), nuit: toitBrillant(TOITS[plan.toit]!) },
      ...(de(fermee, 'toit').brille ? [{ cle: `${base}/reflet`, objets: [de(fermee, 'toit')], boite: agrandir(b, debord + 0.35), nuit: false, reflet: true }] : []),
    ],
    ombres: [
      { groupe: 'B', role: 'mur', objets: [de(ouverte, 'mur')] },
      { groupe: 'B', role: 'toit', objets: [de(fermee, 'toit')] },
    ],
    lumieres: de(ouverte, 'mur').lumieres!(NUIT_NOIRE),
    lumieresFermees: de(fermee, 'mur').lumieres!(NUIT_NOIRE),
    pastilles: enregistrerPastilles(de(sansSaillie, 'mur'), NUIT_NOIRE).map((p) => ({ poly: p.poly, couleur: p.couleur, force: Number(p.couleur.match(/,([\d.]+)\)$/)?.[1] ?? 1) })),
  };
}

/** L'herbe du terrain, puis une marge éteinte qui se fond dans le noir : le joueur voit où finit sa parcelle. */
export function objetSol(l: number, h: number, graine: number): ObjetScene {
  const M = MARGE_SOL;
  return {
    couche: 'sol',
    dessiner(ctx) {
      herbe(ctx, rectangle(l / 2, h / 2, l + 2 * M, h + 2 * M), { graine });
      const cadre = (x0: number, y0: number, x1: number, y1: number): void => {
        ctx.beginPath();
        ctx.rect(x0, y0, x1 - x0, y1 - y0);
      };
      ctx.save();
      cadre(-M, -M, l + M, h + M);
      ctx.rect(l, 0, -l, h);
      ctx.fillStyle = 'rgba(52,44,38,0.6)';
      ctx.fill('evenodd');
      // Fondu vers le vide, un bord après l'autre.
      ctx.globalCompositeOperation = 'destination-out';
      for (const [x, y, dx, dy, bx, by, bl, bh] of [
        [0, 0, -1, 0, -2 * M, -2 * M, 2 * M, h + 4 * M],
        [l, 0, 1, 0, l, -2 * M, 2 * M, h + 4 * M],
        [0, 0, 0, -1, -2 * M, -2 * M, l + 4 * M, 2 * M],
        [0, h, 0, 1, -2 * M, h, l + 4 * M, 2 * M],
      ] as const) {
        const g = ctx.createLinearGradient(x, y, x + dx * M, y + dy * M);
        g.addColorStop(0.1, 'rgba(0,0,0,0)');
        g.addColorStop(0.55, 'rgba(0,0,0,0.5)');
        g.addColorStop(0.96, 'rgba(0,0,0,1)');
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, bl, bh);
      }
      ctx.restore();
    },
  };
}

function preparer(cle: string, s: Sujet): Contenu {
  switch (s.genre) {
    case 'sol': {
      const M = MARGE_SOL;
      return { ...regrouper(cle, []), groupes: [{ cle: `${cle}/0`, objets: [objetSol(s.largeur, s.hauteur, s.graine)], boite: { x0: -M, y0: -M, x1: s.largeur + M, y1: s.hauteur + M }, nuit: false, phases: 1 }] };
    }
    case 'meuble':
      return regrouper(cle, creerMeuble(s.type, 0, 0, s.angle, s), { pas: s.type === 'baquet' ? 0.9 : PAS_FLAMME });
    case 'exterieur':
      return { ...regrouper(cle, creerExterieur(s.type, 0, 0, s.angle, s)), heure: s.heure };
    case 'trace':
      return regrouper(cle, creerTrace(s.type, s.trace, s));
    case 'maison':
      return contenuMaison(s.plan, s.puissances);
    case 'cheminee': {
      const o: ObjetScene = { couche: 'toit', dessiner: (ctx, env) => dessinerCheminee(ctx, env, { x: 0, y: 0 }, 0, s.graine) };
      return regrouper(cle, [placer(o, 0, 0, s.angle)], { boite: { x0: -0.85, y0: -0.85, x1: 0.85, y1: 0.85 } });
    }
    case 'fumee': {
      const o: ObjetScene = { couche: 'toit', dessiner: (ctx, env) => dessinerFumee(ctx, env, { x: 0, y: 0 }, s.graine) };
      const b = boite([{ x: -0.5, y: 0.5 }, { x: 2.3, y: 0.5 }, { x: 2.3, y: -2.1 }, { x: -0.5, y: -2.1 }].map((p) => tourner(p, s.angle)));
      return { ...regrouper(cle, []), groupes: [{ cle: `${cle}/0`, objets: [placer(o, 0, 0, s.angle)], boite: b, pas: PERIODE_FUMEE / PHASES_FUMEE, phases: PHASES_FUMEE, palierMax: 64, nuit: false }] };
    }
  }
}

const contenus = new Map<string, Contenu>();

/** Les objets d'un sujet, gardés un moment : ses cases sont peintes l'une après l'autre. */
function contenuDe(cle: string, s: Sujet): Contenu {
  let c = contenus.get(cle);
  if (!c) {
    c = preparer(cle, s);
    if (contenus.size >= 40) contenus.delete(contenus.keys().next().value!);
    contenus.set(cle, c);
  }
  return c;
}

// ---------------------------------------------------------------- Peinture

function peindre(ctx: CanvasRenderingContext2D, objets: readonly ObjetScene[], b: Boite, palier: number, px: number, py: number, env: Env): void {
  for (const o of objets) {
    ctx.save();
    ctx.setTransform(palier, 0, 0, palier, px - b.x0 * palier, py - b.y0 * palier);
    o.dessiner(ctx, env);
    ctx.restore();
  }
}

/**
 * Peinture par le processeur (`willReadFrequently`), jamais par la carte graphique : dans un ouvrier elle ne gêne
 * personne, alors que des milliers de petits tracés confiés à la carte feraient hoqueter l'affichage.
 */
function contexte(l: number, h: number): CanvasRenderingContext2D {
  return creerCanevas(l, h).getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
}

const enImage = (ctx: CanvasRenderingContext2D): ImageBitmap | HTMLCanvasElement => {
  const c = ctx.canvas as unknown as OffscreenCanvas;
  return typeof c.transferToImageBitmap === 'function' ? c.transferToImageBitmap() : ctx.canvas;
};

/** Marge de sécurité autour d'une case, en mètres : les motifs à cheval sur deux cases y sont peints des deux côtés. */
const MARGE_CASE = 0.3;

function peindrePartie(ctx: CanvasRenderingContext2D, p: Partie, objets: readonly ObjetScene[], palier: number, px: number, py: number, env: Env): void {
  if (!p.reflet) return peindre(ctx, objets, p.boite, palier, px, py, env);
  peindreReflet(ctx, contexte(ctx.canvas.width, ctx.canvas.height), (c, metal) => peindre(c, objets, p.boite, palier, px, py, { ...env, nuit: 1, metal }));
}

function peindreCase(p: Partie, objets: readonly ObjetScene[], heure: number | undefined, variante: Variante, phase: number, palier: number, colonne: number, ligne: number): ImageFaite {
  const g = grilleDe(p.boite, palier);
  const cle = cleImage(p, variante, phase, palier, colonne, ligne);
  const env = envPeinture(palier, variante, phase * p.pas + 0.4, heure);
  if (g.colonnes * g.lignes === 1) {
    const ctx = contexte(g.l, g.h);
    peindrePartie(ctx, p, objets, palier, 0, 0, env);
    return { cle, image: enImage(ctx), l: g.l, h: g.h, bord: 0 };
  }
  const T = TUILE;
  const l = Math.min(T, g.l - colonne * T);
  const h = Math.min(T, g.h - ligne * T);
  const m = Math.ceil(MARGE_CASE * palier);
  const large = contexte(l + 2 * m, h + 2 * m);
  peindrePartie(large, p, objets, palier, m - colonne * T, m - ligne * T, env);
  const ctx = contexte(l + 2, h + 2);
  ctx.drawImage(large.canvas, 1 - m, 1 - m);
  return { cle, image: enImage(ctx), l: l + 2, h: h + 2, bord: 1 };
}

/** Place à explorer pour trouver l'emprise peinte d'un sujet qui ne la connaît pas d'avance. */
function rayonEssai(s: Sujet): Boite {
  if (s.genre === 'trace') return agrandir(boite(s.trace), 1.2);
  if (s.genre === 'exterieur') {
    const f = ficheExterieur(s.type);
    const r = f?.mode === 'pose' ? Math.max(1.7, f.rayon * 1.7 + (f.portee ?? 0)) : 2;
    return agrandir({ x0: 0, y0: 0, x1: 0, y1: 0 }, r * s.echelle);
  }
  if (s.genre === 'meuble') return agrandir({ x0: 0, y0: 0, x1: 0, y1: 0 }, Math.hypot(s.l ?? 0, s.h ?? 0) / 2 + 1.5);
  return { x0: -2, y0: -2, x1: 2, y1: 2 };
}

/** Un environnement qui retient si le dessin a consulté la nuit ou le temps. */
function espionner(vrai: Env): { env: Env; lu: { nuit: boolean; temps: boolean } } {
  const lu = { nuit: false, temps: false };
  const env = Object.defineProperties({ ...vrai }, {
    nuit: { enumerable: true, get: () => ((lu.nuit = true), vrai.nuit) },
    temps: { enumerable: true, get: () => ((lu.temps = true), vrai.temps) },
  });
  return { env, lu };
}

/**
 * Peint un petit essai et rend les pixels. Il note aussi ce que le dessin a consulté : un dessin qui n'a lu ni la nuit
 * ni le temps n'en dépend pas, inutile de le repeindre cinq fois pour s'en assurer.
 */
function essai(objets: readonly ObjetScene[], b: Boite, palier: number, variante: Variante, temps: number): { data: Uint8ClampedArray; l: number; h: number; litNuit: boolean; litTemps: boolean } {
  const l = Math.max(1, Math.ceil((b.x1 - b.x0) * palier));
  const h = Math.max(1, Math.ceil((b.y1 - b.y0) * palier));
  const ctx = contexte(l, h);
  const { env, lu } = espionner(envPeinture(palier, variante, temps));
  peindre(ctx, objets, b, palier, 0, 0, env);
  return { data: ctx.getImageData(0, 0, l, h).data, l, h, litNuit: lu.nuit, litTemps: lu.temps };
}

const differents = (a: Uint8ClampedArray, b: Uint8ClampedArray): boolean => {
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i]! - b[i]!) > 10) return true;
  return false;
};

/** Pour chaque famille d'objet, ce qui change dans son dessin : trouvé une fois en comparant des essais. */
const habitudes = new Map<string, { nuit: boolean; phases: Record<Variante, number> }>();

function mesurer(s: Sujet, contenu: Contenu, voulu: number): Partie[] {
  return contenu.groupes.map((g, rang) => {
    const couche = g.objets[0]!.couche;
    const palier = s.genre === 'trace' ? 12 : 20;
    let b = g.boite;
    if (!b) {
      const zone = rayonEssai(s);
      const { data, l, h } = essai(g.objets, zone, palier, 'jour', 0.4);
      let [x0, y0, x1, y1] = [l, h, 0, 0];
      for (let y = 0, i = 3; y < h; y++) {
        for (let x = 0; x < l; x++, i += 4) {
          if (data[i]! < 3) continue;
          if (x < x0) x0 = x;
          if (x >= x1) x1 = x + 1;
          if (y < y0) y0 = y;
          y1 = y + 1;
        }
      }
      if (x1 <= x0) [x0, y0, x1, y1] = [0, 0, 1, 1];
      b = { x0: zone.x0 + (x0 - 1.5) / palier, y0: zone.y0 + (y0 - 1.5) / palier, x1: zone.x0 + (x1 + 1.5) / palier, y1: zone.y0 + (y1 + 1.5) / palier };
    }
    const famille = s.genre === 'meuble' || s.genre === 'exterieur' ? `${s.type}|${s.modele}|${s.genre === 'meuble' ? (s.teinte ?? '') : ''}|${rang}` : s.genre;
    let habitude = g.nuit === undefined || g.phases === undefined ? habitudes.get(famille) : undefined;
    if (!habitude) {
      if (g.phases !== undefined || s.genre === 'maison') habitude = { nuit: !!g.nuit, phases: { jour: g.phases ?? 1, nuit: g.phases ?? 1 } };
      else {
        const voir = (v: Variante, t: number): ReturnType<typeof essai> => essai(g.objets, b!, Math.min(32, 200 / Math.max(b!.x1 - b!.x0, b!.y1 - b!.y0)), v, t);
        const jour = voir('jour', 0.4);
        const nuit = jour.litNuit ? voir('nuit', 0.4) : jour;
        // Seuls les meubles et les feux du dehors ont des flammes ou de la vapeur.
        const bougePeutEtre = s.genre === 'meuble' || (s.genre === 'exterieur' && couche !== 'sol' && !!ficheExterieur(s.type)?.lumiere);
        const bouge = (v: Variante, a: ReturnType<typeof essai>): number => (bougePeutEtre && a.litTemps && (differents(a.data, voir(v, 1.9).data) || differents(a.data, voir(v, 3.1).data)) ? PHASES : 1);
        const phases = bouge('jour', jour);
        habitude = { nuit: nuit !== jour && differents(jour.data, nuit.data), phases: { jour: phases, nuit: nuit === jour ? phases : bouge('nuit', nuit) } };
        habitudes.set(famille, habitude);
      }
    }
    const palierMax = g.palierMax ?? 256;
    return {
      cles: { jour: g.cle, nuit: s.genre === 'maison' && g.clarte ? `${g.cle}|${suffixeLumiere(s.puissances)}` : g.cle },
      rang, couche, avecToit: !!g.avecToit || couche === 'toit', reflet: !!g.reflet, boite: b, ...habitude, facteurNuit: couche === 'meuble' ? 3 : 1, pas: g.pas ?? PAS_FLAMME,
      palierMax, palierBase: Math.min(palierEntier(b, voulu), palierMax),
    };
  });
}

function silhouettes(cle: string, objets: ObjetScene[], palier: number, images: ImageFaite[], deja: ReadonlySet<string>): { maillage: Maillage | null; tampons: TamponFait[] } {
  let releve: ReturnType<typeof enregistrerOmbre>;
  try {
    releve = enregistrerOmbre(objets, JOUR);
  } catch (e) {
    // Mieux vaut un objet sans ombre qu'un objet invisible ; les tests, eux, refusent.
    console.error(`Moteur, ombre incomprise (${cle}) : ${String(e)}`);
    releve = { maillage: null, tampons: [] };
  }
  const { maillage, tampons } = releve;
  return {
    maillage,
    tampons: tampons.map(({ feuillage, ...t }, i) => {
      let b = boite([...feuillage.fond, ...feuillage.masses.flatMap((m) => m.touffes)].flatMap((q) => [{ x: q.x - q.r * 1.2, y: q.y - q.r * 1.2 }, { x: q.x + q.r * 1.2, y: q.y + q.r * 1.2 }]));
      b = agrandir(b, 0.05);
      const cleT = `${cle}/ombre${i}`;
      if (!deja.has(cleT)) {
        const px = Math.min(palier, 45, 512 / Math.max(b.x1 - b.x0, b.y1 - b.y0));
        const l = Math.ceil((b.x1 - b.x0) * px);
        const h = Math.ceil((b.y1 - b.y0) * px);
        const ctx = contexte(l, h);
        ctx.setTransform(l / (b.x1 - b.x0), 0, 0, h / (b.y1 - b.y0), (-b.x0 * l) / (b.x1 - b.x0), (-b.y0 * h) / (b.y1 - b.y0));
        ctx.fillStyle = '#fff';
        ctx.fill(silhouetteFeuillage(feuillage));
        images.push({ cle: cleT, image: enImage(ctx), l, h, bord: 0 });
      }
      return { ...t, cle: cleT, boite: b };
    }),
  };
}

/** Exécute une demande. Seul point d'entrée de l'atelier. */
export function fabriquer(d: Demande): Livraison {
  const debut = performance.now();
  const contenu = contenuDe(d.cle.split('§')[0]!, d.sujet);
  const cleSujet = d.cle.split('§')[0]!;
  const images: ImageFaite[] = [];
  if (d.type === 'image') {
    images.push(peindreCase(d.partie, contenu.groupes[d.partie.rang]!.objets, contenu.heure, d.variante, d.phase, d.palier, d.colonne, d.ligne));
    return { cle: d.cle, images, ms: performance.now() - debut };
  }
  const deja = new Set(d.deja);
  const parties = mesurer(d.sujet, contenu, d.palier);
  const ombres = contenu.ombres.map((o, i): OmbreFaite => ({ groupe: o.groupe, role: o.role, ...silhouettes(`${cleSujet}/${i}`, o.objets, d.palier, images, deja) }));
  for (const p of parties) {
    if (d.roles && !d.roles.includes(p.couche)) continue;
    if (p.reflet && !d.variantes.includes('nuit')) continue;
    for (const v of p.nuit ? d.variantes : (['jour'] as const)) {
      const cle = cleImage(p, v, 0, p.palierBase, 0, 0);
      if (!deja.has(cle)) images.push(peindreCase(p, contenu.groupes[p.rang]!.objets, contenu.heure, v, 0, p.palierBase, 0, 0));
    }
  }
  const { lumieres, lumieresFermees, pastilles } = contenu;
  return { cle: d.cle, fiche: { angle: angleDe(d.sujet), parties, ombres, lumieres, lumieresFermees, pastilles }, images, ms: performance.now() - debut };
}
