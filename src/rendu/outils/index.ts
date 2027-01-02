import { FINITIONS } from '../../donnees/finitions';
import type { IdFinition } from '../../donnees/finitions';
import { MEUBLES } from '../../donnees/meubles';
import { hacher } from '../alea';
import { creerAraireAuRepos } from '../attelage';
import { objet } from '../chantiers/outils';
import type { Couche, Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { boiseries, decorTraverse, metalBati } from '../meubles/finir';
import { type Plan, filet, latte, moellon, onduler, plateau, rivet, rondin } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { voilePeint } from '../textures';
import { bomber, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { DESSINS } from './dessins';
import { type Ctx, OUTILS, type Outil, type Pinceau, type QualiteOutil, type TypeOutil, brille, cordon, lame, manche, matiereDe, palier, v } from './matieres';

/**
 * Les vrais outils : cinq outils et quelques objets à part, en six qualités, qui s'usent. Trois présentations : l'icône
 * (`iconeOutil`), posé à terre ou contre un mur (`creerOutil`), rangé (`garnirRatelier`). Aucune règle de jeu ici.
 */
export { type OptionsIcone, type PeintreIcone, iconeOutil } from './icones';
export { type Matiere, OBJETS_A_PART, OUTILS, type ObjetAPart, type Outil, QUALITES, type QualiteOutil, TYPES_OUTILS, type TypeOutil, matiereDe } from './matieres';

export interface OptionsOutil {
  /** `pose` : à plat par terre (par défaut). `appuye` : dressé contre un mur, le pied vers -x ; sans effet sur ce qui ne se dresse pas. */
  presentation?: 'pose' | 'appuye';
  /** 0 neuf .. 1 à bout, par quatre paliers. */
  usure?: number;
  graine?: number;
  /** `meuble` dans une pièce ; dehors, `exterieurBas` (par défaut) prend la neige. */
  couche?: Extract<Couche, 'exterieurBas' | 'meuble'>;
}

const pinceau = (ctx: Ctx, env: Env, type: TypeOutil, qualite: QualiteOutil, usure: number, g: number): Pinceau =>
  ({ ctx, env, m: matiereDe(type, qualite), g, usure: palier(usure), e: 0.02, court: 1, gros: 1 });

/** Ce qui se dresse contre un mur. */
const SE_DRESSE: ReadonlySet<TypeOutil> = new Set<TypeOutil>([...OUTILS, 'ligne_peche']);

/** L'outil à sa vraie taille, couché selon x et centré sur (0, 0). */
export function creerOutil(type: TypeOutil, qualite: QualiteOutil, o: OptionsOutil = {}): ObjetScene[] {
  const graine = o.graine ?? 1;
  const couche = o.couche ?? 'exterieurBas';
  const m = matiereDe(type, qualite);
  const neige = couche === 'meuble' ? false as const : { force: 0.35, cerne: false };
  if (type === 'araire') {
    // L'araire au repos de l'attelage, avec le soc de cette qualité par-dessus le sien.
    const soc = objet(couche, (ctx, env) => {
      ctx.translate(-0.28, 0);
      const p = pinceau(ctx, env, type, qualite, o.usure ?? 0, graine);
      lame(p, v([-0.13, 0.085], [-0.25, 0.066], [-0.25, -0.066], [-0.13, -0.085]), v([-0.13, -0.085], [-0.02, -0.045], [0.075, 0], [-0.02, 0.045], [-0.13, 0.085]));
    }, { emprise: 0.8, graine, neige });
    if (brille(m)) soc.brille = true;
    return [...creerAraireAuRepos(graine).map((r) => (couche === r.couche ? r : Object.assign(Object.create(r) as ObjetScene, { couche }))), soc];
  }
  const f = DESSINS[type];
  const dresse = o.presentation === 'appuye' && SE_DRESSE.has(type);
  const [x0, y0, x1, y1] = f.boite;
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const [l, h] = [x1 - x0, y1 - y0];
  const res = objet(couche, (ctx, env) => {
    if (dresse) ctx.scale(0.6, 1);
    ctx.translate(-cx, -cy);
    f.dessiner({ ...pinceau(ctx, env, type, qualite, o.usure ?? 0, graine), e: type === 'marteau' || type === 'collet' ? 0.016 : 0.021 });
  }, {
    emprise: Math.max(l, h) / 2 + 0.25, graine, neige,
    ombre(ctx, env) {
      if (f.haut) return ombreVolume(ctx, ovale(0, 0, l * 0.44, h * 0.44), f.haut, env);
      if (!dresse) return;
      // Dressé : du pied au sol jusqu'à la tête, haute contre le mur.
      const H = l * 0.5;
      const [dx, dy] = [env.ombre.dx * H, env.ombre.dy * H];
      const tete = l * 0.3;
      tracer(ctx, [{ x: -tete, y: -0.03 }, { x: tete + dx, y: -0.03 + dy }, { x: tete + dx, y: 0.03 + dy }, { x: -tete, y: 0.03 }]);
      ctx.fill();
      tracer(ctx, ovale(tete + dx * 0.95, dy * 0.95, 0.07, h * 0.3));
      ctx.fill();
    },
  });
  if (brille(m)) res.brille = true;
  return [res];
}

// ---------------------------------------------------------------- Râtelier

export interface OutilRange {
  type: TypeOutil;
  qualite: QualiteOutil;
  usure?: number;
}
export interface OptionsRatelier {
  /** Celles du râtelier qu'on garnit : la planche repeinte dessous sera exactement la sienne. */
  graine?: number;
  finition?: IdFinition;
}
/** Trop gros pour un clou : ils restent à terre. */
const NON_PENDUS: ReadonlySet<TypeOutil> = new Set<TypeOutil>(['araire', 'selle']);
/** Clous du râtelier ; au-delà, on serre, jusqu'au double. */
const CLOUS = 6;

/**
 * Couche à poser par-dessus le meuble `ratelier_outils` (même place, même angle) : elle repeint sa planche nue, puis pend les outils
 * de la liste, dans l'ordre. Liste vide : râtelier vide. L'araire et la selle n'y tiennent pas et sont ignorés.
 */
export function garnirRatelier(liste: readonly OutilRange[], o: OptionsRatelier = {}): ObjetScene[] {
  const fiche = MEUBLES['ratelier_outils']!;
  const { l, h } = fiche;
  const graine = o.graine ?? 1;
  const tirage = (k: number): number => hacher(graine, k, 771);
  const origine = FINITIONS[fiche.finition ?? 'brut'];
  const p: Plan = {
    fiche, l, h, graine, modele: 0, finition: origine, bati: o.finition ? FINITIONS[o.finition] : origine, garniture: 0, usure: 0.15 + 0.7 * tirage(0), tirage,
    nuance: (c, k, force = 0.1) => varierDe(c, tirage(k + 100), tirage(k + 200), force),
  };
  const pendus = liste.filter((q) => !NON_PENDUS.has(q.type)).slice(0, CLOUS * 2);
  const contour = rectangleArrondi(0, 0, l, h - 0.02, 0.015);
  const res: ObjetScene = {
    couche: 'meuble',
    dessiner(ctx, env) {
      const { bois, moulure } = boiseries(p, [1, 2], [0.1, 0.08]);
      const fer = metalBati(p, env, 3);
      // Un cheveu plus large que la planche : les fers du dessin d'origine dépassent à peine.
      plateau(ctx, 0, 0.012, l, h - 0.024, 3, assombrir(bois, 0.42), { graine, usure: 0.4 });
      ombreInterne(ctx, contour, 0.04, 0.35);
      latte(ctx, 0, -h / 2 + 0.035, l, 0.06, moulure, { graine: graine + 2, usure: 0.4, ep: 0.024 });
      if (p.bati.ornement > 0) decorTraverse(ctx, p, 0, -h / 2 + 0.035, l - 0.08, 0.05, fer);
      const n = Math.max(CLOUS, pendus.length);
      const pas = (l - 0.08) / n;
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 - n / 2) * pas;
        for (const s of [-1, 1]) rivet(ctx, x + s * Math.min(0.024, pas * 0.2), -h / 2 + 0.06, 0.01, fer);
        const q = pendus[i];
        if (!q) continue;
        const f = DESSINS[q.type as keyof typeof DESSINS];
        const [x0, y0, x1, y1] = f.boiteCourte;
        const k = Math.min((h - 0.045) / (x1 - x0), (pas * 0.98) / (y1 - y0));
        ctx.save();
        ctx.translate(x, -h / 2 + 0.024);
        // Manche au mur, tête vers la pièce.
        ctx.rotate(Math.PI / 2);
        ctx.scale(k, k);
        ctx.translate(-x0, -(y0 + y1) / 2);
        f.dessiner({ ...pinceau(ctx, env, q.type, q.qualite, q.usure ?? 0, graine + i), e: 0.0125 / k, court: f.court, gros: 1.3 });
        ctx.restore();
      }
      contourEncre(ctx, contour, { ep: 0.03, graine });
    },
  };
  if (pendus.some((q) => brille(matiereDe(q.type, q.qualite)))) res.brille = true;
  return [res];
}

// ---------------------------------------------------------------- Trousse du baluchon

const PLACES_TROUSSE: Readonly<Record<Outil, readonly [x: number, y: number, a: number, k: number]>> = {
  faux: [-0.12, -0.14, 0.06, 0.92], hache: [-0.42, 0.35, -0.1, 0.95], pelle: [0.3, 0.36, 0.04, 0.92], pioche: [0.52, -0.16, -1.45, 0.84], marteau: [-0.52, -0.36, -0.12, 1],
};

/** La toile du baluchon dépliée, les cinq outils du départ étalés dessus, manches démontés. `outils` : ceux qui y sont encore. */
export function creerTrousse(o: { outils?: readonly OutilRange[]; graine?: number } = {}): ObjetScene[] {
  const graine = o.graine ?? 1;
  const outils = o.outils ?? OUTILS.map((type): OutilRange => ({ type, qualite: 'fer' }));
  const toile = varierDe('#a8564a', hacher(graine, 1), hacher(graine, 2), 0.08);
  const [l, h] = [1.74, 1.24];
  const f = onduler([{ x: -l / 2, y: -h / 2 + 0.05 }, { x: l / 2 - 0.06, y: -h / 2 }, { x: l / 2, y: h / 2 - 0.04 }, { x: -l / 2 + 0.05, y: h / 2 }], 0.025, graine, 0.12);
  return [objet('exterieurBas', (ctx, env) => {
    ombreContact(ctx, f, 0.08, 0.45);
    remplir(ctx, f, toile);
    ctx.save();
    tracer(ctx, f);
    ctx.clip();
    for (let i = -8; i <= 8; i++) {
      filet(ctx, v([i * 0.1 - 0.02, -0.7], [i * 0.1 + 0.02, 0.7]), alpha('#e9cfa2', 0.34), 0.028);
      filet(ctx, v([-0.9, i * 0.1 + 0.02], [0.9, i * 0.1 - 0.02]), alpha('#5c2a2c', 0.28), 0.028);
    }
    // Plis du ballot : la toile a gardé sa forme.
    for (const [a, b] of [[v([-0.75, -0.18], [0.75, -0.2]), 1], [v([-0.75, 0.2], [0.75, 0.17]), 1], [v([-0.26, -0.6], [-0.24, 0.6]), 0], [v([0.24, -0.6], [0.27, 0.6]), 0]] as const) {
      filet(ctx, a, alpha(PALETTE.fondOmbre, 0.2), 0.05);
      filet(ctx, a.map((q) => ({ x: q.x - (b ? 0 : 0.02), y: q.y - (b ? 0.02 : 0) })), alpha(PALETTE.jour, 0.2), 0.02);
    }
    const piece = rectangle(0.72, 0.18, 0.14, 0.12, 0.2);
    remplir(ctx, piece, '#6f86a0');
    ctx.setLineDash([0.018, 0.014]);
    filet(ctx, piece, '#f1e6cc', 0.01, true);
    ctx.setLineDash([]);
    ctx.restore();
    voilePeint(ctx, f, { graine, force: 0.25, taille: 1 });
    contourEncre(ctx, f, { ep: 0.032, graine });
    // Cordon de serrage, défait dans un coin.
    const p0 = pinceau(ctx, env, 'collet', 'bois', 0, graine);
    cordon(p0, courbe(v([-0.84, -0.46], [-0.96, -0.36], [-0.97, -0.16], [-0.88, -0.1], [-0.93, 0.05]), 6), 0.02, '#cbb07a');
    for (const q of outils) {
      const place = PLACES_TROUSSE[q.type as Outil];
      if (!place) continue;
      const d = DESSINS[q.type as Outil];
      const [x0, y0, x1, y1] = d.boiteCourte;
      ctx.save();
      ctx.translate(place[0], place[1]);
      ctx.rotate(place[2]);
      ctx.scale(place[3], place[3]);
      ctx.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
      d.dessiner({ ...pinceau(ctx, env, q.type, q.qualite, q.usure ?? 0, graine + 3), court: d.court, gros: 1.1 });
      ctx.restore();
    }
  }, { emprise: 1.15, graine, neige: { force: 0.5 } })];
}

// ---------------------------------------------------------------- Meule à affûter

/** Meule à affûter : roue de grès sur son bâti, auge d'eau dessous ; manivelle (modèle 0) ou pédale (1). 1,1 × 0,75 m. `neige: false` quand l'appelant pose la neige lui-même. */
export function creerMeuleAffuter(o: { graine?: number; modele?: number; couche?: Extract<Couche, 'exterieurBas' | 'meuble'>; neige?: false } = {}): ObjetScene[] {
  const graine = o.graine ?? 1;
  const bois = varierDe('#96683f', hacher(graine, 1), hacher(graine, 2), 0.12);
  const pedale = o.modele === 1;
  const emprise = rectangle(0, 0, 1, 0.5);
  return [objet(o.couche ?? 'exterieurBas', (ctx, env) => {
    // Bâti : deux longerons sur quatre pieds écartés.
    for (const x of [-0.42, 0.42]) latte(ctx, x, 0, 0.66, 0.085, assombrir(bois, 0.18), { angle: Math.PI / 2, graine: graine + x, usure: 0.6, ep: 0.028 });
    const auge = rectangleArrondi(0, 0, 0.72, 0.24, 0.05);
    ombreContact(ctx, auge, 0.04, 0.5);
    remplir(ctx, auge, assombrir(bois, 0.45));
    remplir(ctx, rectangleArrondi(0, 0, 0.66, 0.18, 0.04), '#3a7f9a');
    for (const [x, y] of [[-0.24, -0.05], [0.22, 0.055], [-0.18, 0.06]] as const) filet(ctx, v([x - 0.05, y], [x, y - 0.008], [x + 0.05, y + 0.003]), alpha('#d8f3ea', 0.85), 0.012);
    contourEncre(ctx, auge, { ep: 0.022, graine });
    for (const s of [-1, 1]) latte(ctx, 0, s * 0.2, 1.06, 0.09, eclaircir(bois, 0.12), { graine: graine + 4 + s, usure: 0.5, ep: 0.028, relief: 1 });
    // Axe de fer, et de quoi le tourner.
    const p: Pinceau = { ...pinceau(ctx, env, 'hache', 'fer', 0, graine), e: 0.018 };
    if (pedale) {
      // La planche au sol, tirée par une bielle.
      latte(ctx, -0.02, 0.33, 0.62, 0.13, eclaircir(bois, 0.25), { graine: graine + 11, usure: 0.7, ep: 0.026 });
      for (const x of [-0.16, 0.12]) rivet(ctx, x, 0.33, 0.014, '#6a6d77');
      cordon(p, v([0, -0.27], [0, 0.27], [0.1, 0.32]), 0.034, '#6a6d77');
    } else {
      cordon(p, v([0, -0.27], [0, 0.3], [0.14, 0.3]), 0.034, '#6a6d77');
      manche(p, v([0.13, 0.27], [0.13, 0.4]), 0.05);
    }
    // La roue, vue par sa tranche : bombée, creusée au milieu par l'usage, mouillée.
    const roue = rectangleArrondi(0, 0, 0.62, 0.13, 0.05);
    ombreContact(ctx, roue, 0.06, 0.6);
    moellon(ctx, roue, pedale ? '#b87a58' : '#b6a184', graine, { ep: 0.014 });
    remplir(ctx, rectangle(0, 0, 0.5, 0.05), alpha(pedale ? '#8a5540' : '#8f7c64', 0.55));
    for (let i = -4; i <= 4; i++) filet(ctx, v([i * 0.065, -0.055], [i * 0.065 + 0.012, 0.055]), alpha(PALETTE.encreDouce, 0.28), 0.008);
    filet(ctx, v([-0.24, -0.032], [0.1, -0.036]), alpha('#fff8e2', 0.75), 0.014);
    bomber(ctx, roue, 0.35);
    contourEncre(ctx, roue, { ep: 0.032, graine });
    // Gouttière : un cornet qui goutte sur la pierre, et la pierre à main posée sur le longeron.
    rondin(ctx, -0.36, -0.2, 0.2, 0.075, '#c99a5c', { graine: graine + 7, angle: 0.5 });
    const pierre: Vec[] = rectangleArrondi(0.33, -0.2, 0.17, 0.06, 0.012, 0.08);
    ombreContact(ctx, pierre, 0.02, 0.5);
    moellon(ctx, pierre, '#8e98a0', graine + 9, { ep: 0.018 });
  }, { emprise: 0.8, graine, pieds: [emprise], neige: o.neige === false || o.couche === 'meuble' ? false : {}, ombre: (ctx, env) => {
    ombreVolume(ctx, rectangle(0, 0, 1.02, 0.48), 0.5, env);
    ombreVolume(ctx, rectangle(0, 0, 0.6, 0.12), 0.85, env);
  } })];
}
