import type { OuverturePlacee } from '../../modele/plan';
import { hacher } from '../alea';
import type { Env, Lumiere, Vec } from '../contrat';
import { TRAIT, contourEncre, ligneEncre, polygoneEncre, remplir } from '../encre';
import { ovale, rectangle, rectangleArrondi, tourner } from '../formes';
import { lumiereOuverture } from '../lumieres';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { blocsPierre, planches } from '../textures';
import { biseau, ombreContact } from '../volume';
import { type MurTrace, dansMur, teinteSeuil } from './murs';
import { arche, estMaconne, peindreMontant, teinteTaille } from './murs-riches';
import { fenetreStyle, lueurDe, modeleFenetre, modelePorte, perronStyle, porteStyle, vantauxStyle, voletStyle } from './ouvertures-styles';
import { type EtatOuverture, auxGonds, battants, dessinerBarre } from './vantaux';

type Ctx = CanvasRenderingContext2D;

/** Vitre : bleutée le jour, dorée la nuit selon la clarté (0..1) de la pièce. Une bougie suffit à la faire luire. */
const verre = (env: Env, clair: number): string => {
  const jour = melanger(PALETTE.eauClaire, PALETTE.jour, 0.45);
  return melanger(jour, PALETTE.vitreEclairee, env.nuit * Math.min(1, 1.3 * Math.sqrt(clair)));
};

const enPierre = (m: MurTrace): boolean => estMaconne(m.segment.type === 'exterieur' ? m.materiau.texture : m.materiau.cloison);

/** Marche dehors, devant une porte extérieure (couche plancher, sous l'ombre du mur). */
export function dessinerPerron(ctx: Ctx, m: MurTrace, o: OuverturePlacee, graine: number): void {
  const style = modelePorte(o);
  if (style) return perronStyle(ctx, m, o, style, graine);
  const e = m.epaisseur / 2;
  dansMur(ctx, m, () => {
    ctx.translate(o.s, -e);
    if (estMaconne(m.materiau.texture)) {
      const teinte = m.materiau.texture === 'blocs' ? PALETTE.pierreClaire : teinteTaille(m.materiau);
      for (const [l, h, k] of [[o.largeur + 0.75, 0.86, 0], [o.largeur + 0.3, 0.52, 1]] as const) {
        const marche = rectangleArrondi(0, -h / 2 + 0.1, l, h + 0.2, 0.09);
        ombreContact(ctx, marche, 0.12, 0.4);
        ctx.save();
        ctx.translate(-l / 2, -h);
        blocsPierre(ctx, marche.map((p) => ({ x: p.x + l / 2, y: p.y + h })), { graine: graine + k, teinte: varierDe(teinte, 0.35, 0.5, 0.12), hauteur: h / (2 - k), largeur: 0.5, usure: 0.5 });
        ctx.restore();
        biseau(ctx, marche, 0.05, 0.7);
        contourEncre(ctx, marche, { ep: TRAIT.moyen, graine: graine + k });
      }
    } else {
      // Deux pierres plates et une planche usée.
      for (const [x, y, rx, ry, k] of [[-0.32, -0.42, 0.36, 0.24, 0], [0.34, -0.38, 0.33, 0.26, 1], [0.05, -0.86, 0.32, 0.21, 2]] as const) {
        const p = ovale(x, y, rx, ry, graine + k, 0.09);
        ombreContact(ctx, p, 0.08, 0.4);
        polygoneEncre(ctx, p, varierDe(PALETTE.pierreGrise, hacher(graine, k), 0.7, 0.12), { ep: TRAIT.moyen, graine: graine + k });
        biseau(ctx, p, 0.06, 0.55);
      }
    }
  });
}

/** Seuil et montants ; le battant se pose par-dessus (`dessinerVantaux`). */
export function dessinerPorte(ctx: Ctx, env: Env, m: MurTrace, o: OuverturePlacee, graine: number): void {
  const style = modelePorte(o);
  if (style) porteStyle(ctx, env, m, o, style, graine);
  else porteOrigine(ctx, m, o, graine);
  if (o.ouverture.libre && enPierre(m)) dansMur(ctx, m, () => arche(ctx, m.materiau, o.s, o.largeur, m.epaisseur, graine));
}

function porteOrigine(ctx: Ctx, m: MurTrace, o: OuverturePlacee, graine: number): void {
  const e = m.epaisseur;
  const l = o.largeur;
  dansMur(ctx, m, () => {
    ctx.translate(o.s, 0);
    // Seuil usé, un peu plus profond que le mur.
    const seuil = rectangle(0, 0, l + 0.04, e + 0.06);
    if (enPierre(m)) {
      ctx.save();
      ctx.translate(-l / 2, -(e + 0.06) / 2);
      blocsPierre(ctx, seuil.map((p) => ({ x: p.x + l / 2, y: p.y + (e + 0.06) / 2 })), { graine, teinte: teinteSeuil(m.materiau), hauteur: e + 0.06, largeur: l * 0.55 });
      ctx.restore();
    } else {
      planches(ctx, seuil, { graine, teinte: assombrir(PALETTE.boisClair, 0.12), largeur: (e + 0.06) / 2, longueur: 3 });
    }
    contourEncre(ctx, seuil, { ep: TRAIT.fin, graine });
    // Montants.
    const j = Math.min(0.14, e * 0.6);
    for (const s of [-1, 1]) {
      const montant = rectangle(s * (l / 2 + j * 0.2), 0, j, e + 0.1);
      peindreMontant(ctx, montant, m.materiau, j * 1.5, graine + s);
      biseau(ctx, montant, 0.035, 0.9);
      contourEncre(ctx, montant, { ep: TRAIT.fin * 1.3, graine: graine + s });
    }
  });
}

/** Ce qui bouge : le battant d'une porte et sa barre, le volet d'une baie. Sans `etat` : porte entrouverte, volet rabattu. */
export function dessinerVantaux(ctx: Ctx, env: Env, m: MurTrace, o: OuverturePlacee, graine: number, etat?: EtatOuverture): void {
  if (o.ouverture.libre) return;
  if (o.ouverture.type === 'fenetre') return voletStyle(ctx, m, o, graine, etat);
  const style = modelePorte(o);
  dansMur(ctx, m, () => {
    ctx.translate(o.s, 0);
    ctx.save();
    if (style) vantauxStyle(ctx, env, m, o, style, graine, etat);
    else vantailOrigine(ctx, m, o, graine, etat);
    ctx.restore();
    dessinerBarre(ctx, m, o, style, graine, etat);
  });
}

function vantailOrigine(ctx: Ctx, m: MurTrace, o: OuverturePlacee, graine: number, etat?: EtatOuverture): void {
  // Ouvert vers l'intérieur : on voit surtout sa tranche.
  const battant = battants(m, o, undefined, graine)[0]!;
  auxGonds(ctx, m, o, battant, etat);
  const L = battant.longueur;
  const vantail = rectangle(L / 2, 0, L, 0.115);
  const ombre = vantail.map((p) => ({ x: p.x, y: p.y + 0.06 }));
  ombreContact(ctx, ombre, 0.14, 0.42);
  planches(ctx, vantail, { graine: graine + 9, teinte: melanger(PALETTE.bois, PALETTE.boisClair, 0.25), largeur: 0.06, longueur: 3, usure: 0.6 });
  biseau(ctx, vantail, 0.03, 0.8);
  contourEncre(ctx, vantail, { ep: TRAIT.fin * 1.5, graine });
  // Pentures et anneau de fer.
  for (const k of [0.2, 0.72]) remplir(ctx, rectangle(L * k, 0, 0.055, 0.135), PALETTE.fer);
  remplir(ctx, ovale(0, 0, 0.055, 0.055, 2), PALETTE.fer);
  ctx.strokeStyle = PALETTE.fer;
  ctx.lineWidth = 0.025;
  ctx.beginPath();
  ctx.arc(L * 0.88, 0.085, 0.045, 0, 7);
  ctx.stroke();
}

export function dessinerFenetre(ctx: Ctx, env: Env, m: MurTrace, o: OuverturePlacee, clair: number, graine: number): void {
  const style = modeleFenetre(o);
  if (style) return fenetreStyle(ctx, env, m, o, style, clair, graine);
  const e = m.epaisseur;
  const l = o.largeur;
  const pierre = enPierre(m);
  dansMur(ctx, m, () => {
    ctx.translate(o.s, 0);
    // Appui : pierre ou planche, qui dépasse dehors.
    const appui = rectangle(0, -0.05, l + 0.02, e + 0.13);
    if (pierre) {
      remplir(ctx, appui, eclaircir(teinteTaille(m.materiau), 0.2));
      biseau(ctx, appui, 0.05, 0.6);
    } else {
      planches(ctx, appui, { graine, teinte: PALETTE.boisClair, largeur: 0.18, longueur: 4 });
    }
    contourEncre(ctx, appui, { ep: TRAIT.moyen, graine });
    // Creux de la baie, puis châssis et vitre au milieu.
    const creux = rectangle(0, 0, l, e * 0.62);
    remplir(ctx, creux, assombrir(PALETTE.boisFonce, 0.35));
    const vitre = rectangle(0, 0, l - 0.05, Math.max(0.12, e * 0.4));
    remplir(ctx, vitre, verre(env, clair));
    // Reflets obliques.
    ctx.fillStyle = alpha(PALETTE.jour, 0.5);
    for (const k of [-0.3, 0.14]) {
      const x = k * l;
      ctx.beginPath();
      ctx.moveTo(x, e * 0.2);
      ctx.lineTo(x + 0.09, -e * 0.2);
      ctx.lineTo(x + 0.19, -e * 0.2);
      ctx.lineTo(x + 0.1, e * 0.2);
      ctx.fill();
    }
    // Croisillons : une traverse, et un montant tous les 25 cm environ.
    const bois = melanger(PALETTE.boisFonce, PALETTE.bois, 0.6);
    const n = Math.max(2, Math.round(l / 0.27));
    for (let i = 0; i <= n; i++) {
      const x = -l / 2 + (l * i) / n;
      remplir(ctx, rectangle(x, 0, 0.045, e * 0.5), bois);
      ligneEncre(ctx, { x: x + 0.024, y: -e * 0.25 }, { x: x + 0.024, y: e * 0.25 }, { ep: TRAIT.detail, graine: graine + i });
    }
    remplir(ctx, rectangle(0, 0, l, 0.03), bois);
    contourEncre(ctx, creux, { ep: TRAIT.fin * 1.2, graine: graine + 3 });
    // Jambages : gros blocs clairs, ou montants de bois.
    const j = pierre ? 0.2 : 0.13;
    for (const s of [-1, 1]) {
      const p = rectangleArrondi(s * (l / 2 + j * 0.42), 0, j, e + (pierre ? 0.12 : 0.08), pierre ? 0.035 : 0.01);
      if (pierre) remplir(ctx, p, varierDe(eclaircir(teinteTaille(m.materiau), 0.25), hacher(graine, s, 1), 0.5, 0.06));
      else planches(ctx, p, { graine: graine + s, angle: Math.PI / 2, teinte: m.materiau.poteau.teinte, largeur: 0.2, longueur: 4 });
      biseau(ctx, p, 0.045, 0.85);
      contourEncre(ctx, p, { ep: TRAIT.moyen, graine: graine + s });
    }
  });
}

/**
 * Toit en place : on devine la fenêtre au pied du toit. Bande de lumière sur l'appui,
 * juste au-delà de l'égout ; invisible le jour, faible si la pièce est peu éclairée.
 */
export function dessinerLueurFenetre(ctx: Ctx, env: Env, m: MurTrace, o: OuverturePlacee, debord: number, clair: number, passe = 1): void {
  const { part, teintes } = lueurDe(o);
  const force = env.nuit * Math.min(1, 1.3 * Math.sqrt(clair)) * part * passe;
  if (force < 0.05) return;
  dansMur(ctx, m, () => {
    ctx.translate(o.s, -debord);
    ctx.fillStyle = alpha(PALETTE.vitreEclairee, 0.85 * force);
    ctx.fillRect(-o.largeur / 2, -0.05, o.largeur, 0.2);
    ctx.fillStyle = alpha(PALETTE.lumiereChaude, 0.35 * force);
    ctx.fillRect(-o.largeur / 2 - 0.08, -0.12, o.largeur + 0.16, 0.2);
    teintes?.forEach((c, k) => {
      ctx.fillStyle = alpha(c, 0.7 * force);
      ctx.fillRect(-o.largeur / 2 + (k * o.largeur) / teintes.length, -0.05, o.largeur / teintes.length, 0.2);
    });
  });
}

/**
 * Lueur au sol devant une ouverture. Plusieurs éventails emboîtés au lieu d'un seul :
 * les bords de la tache sont doux.
 */
export function lueurs(p: Vec, angle: number, largeur: number, portee: number, force = 1, teintes?: readonly string[]): Lumiere[] {
  if (teintes?.length) {
    // Verre coloré : un faisceau par teinte, côte à côte.
    const part = largeur / teintes.length;
    return teintes.flatMap((couleur, k) => {
      const d = (k + 0.5) * part - largeur / 2;
      return lueurs({ x: p.x - Math.sin(angle) * d, y: p.y + Math.cos(angle) * d }, angle, part, portee, force).map((l) => ({ ...l, couleur }));
    });
  }
  const n = 4;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const pt = (avant: number, cote: number): Vec => ({ x: p.x + c * avant - s * cote, y: p.y + s * avant + c * cote });
  return Array.from({ length: n }, (_, k) => {
    const l = lumiereOuverture(p.x, p.y, angle, largeur, portee);
    const evase = largeur / 2 + portee * (0.3 + 0.24 * k);
    return { ...l, intensite: (l.intensite * force * 1.35) / n, decoupe: [pt(0, -largeur / 2), pt(portee, -evase), pt(portee, evase), pt(0, largeur / 2)] };
  });
}

/** Point dans le repère de la maison, à `dehors` mètres de l'axe du mur, du côté extérieur. */
export function devant(m: MurTrace, o: OuverturePlacee, dehors: number): Vec {
  const p = tourner({ x: o.s, y: -dehors }, m.angle);
  return { x: m.segment.a.x + p.x, y: m.segment.a.y + p.y };
}
