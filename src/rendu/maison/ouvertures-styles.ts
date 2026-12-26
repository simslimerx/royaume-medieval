import { FENETRES, type ModeleFenetre, type ModelePorte, PORTES, PORTILLONS } from '../../donnees/ouvertures';
import type { OuverturePlacee } from '../../modele/plan';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, echelleCtx, ligneEncre, petitsTraits, polygoneEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { eclatMetal } from '../metaux';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { planches, tissu, voilePeint } from '../textures';
import { biseau, bomber, ombreContact } from '../volume';
import { type MurTrace, dansMur } from './murs';
import { estMaconne, peindreMontant, teinteTaille } from './murs-riches';
import { battantPortillon, cadrePortillon } from './portillons';
import { losange, veiner } from './textures-riches';
import { type EtatOuverture, auxGonds, battants } from './vantaux';

/** Portes et fenêtres choisies par le champ facultatif `style` d'une ouverture. Sans style : dessin d'origine, dans `ouvertures.ts`. */
type Ctx = CanvasRenderingContext2D;

const styleDe = (o: OuverturePlacee): string => o.ouverture.style ?? '';
export const modelePorte = (o: OuverturePlacee): ModelePorte | undefined => [PORTES, PORTILLONS].find((x) => Object.hasOwn(x, styleDe(o)))?.[styleDe(o)];
/** La fenêtre à croisillons est celle d'origine : elle garde son dessin. */
export const modeleFenetre = (o: OuverturePlacee): ModeleFenetre | undefined => {
  const f = Object.hasOwn(FENETRES, styleDe(o)) ? FENETRES[styleDe(o)] : undefined;
  return f?.garniture === 'croisillons' ? undefined : f;
};
/** Portes à ferrures de laiton ou d'or ; le fer, lui, reste terne. */
export const porteBrillante = (s: ModelePorte | undefined): boolean => s?.decor === 'sculpte' || s?.decor === 'ferrures';
const porteDeNuit = (s: ModelePorte, env: Env): ModelePorte => (porteBrillante(s) && (env.nuit > 0.004 || env.metal) ? { ...s, ferrures: eclatMetal(s.ferrures, env, 0.6) } : s);
/** Lumière qui passe la nuit : part (1 par défaut) et teintes éventuelles. */
export const lueurDe = (o: OuverturePlacee): ModeleFenetre['lueur'] => modeleFenetre(o)?.lueur ?? { part: 1 };

/** Pierre assortie : celle du mur s'il est bâti, sinon une pierre claire ordinaire. */
const pierreDe = (m: MurTrace): string => (estMaconne(m.materiau.texture) ? teinteTaille(m.materiau) : PALETTE.pierreClaire);

/** Bloc de pierre ou de marbre taillé : seuil, appui, marche. */
function bloc(ctx: Ctx, q: readonly Vec[], m: MurTrace, graine: number, relief = 0.05): void {
  remplir(ctx, q, varierDe(eclaircir(pierreDe(m), 0.14), hacher(graine, 21), 0.5, 0.05));
  if (m.materiau.teinteVeine && q.length === 4) veiner(ctx, [q], m.materiau.teinteVeine, graine, echelleCtx(ctx), 0.7);
  voilePeint(ctx, q, { graine, force: 0.2, taille: 1.4 });
  biseau(ctx, q, relief, 0.8);
  contourEncre(ctx, q, { ep: TRAIT.moyen * 0.9, graine });
}

// ---------------------------------------------------------------- Portes

export function perronStyle(ctx: Ctx, m: MurTrace, o: OuverturePlacee, s: ModelePorte, graine: number): void {
  const l = o.largeur;
  dansMur(ctx, m, () => {
    ctx.translate(o.s, -m.epaisseur / 2);
    if (s.perron === 'terre') {
      // Terre tassée par les allées et venues, un peu de paille.
      for (const [k, a] of [[1.25, 0.35], [1, 0.55], [0.72, 0.6]] as const) remplir(ctx, ovale(0, -0.3, (l * 0.5 + 0.25) * k, 0.62 * k, graine, 0.16), alpha(PALETTE.terre, a));
      const zone = ovale(0, -0.3, l * 0.5 + 0.2, 0.55, graine, 0.16);
      voilePeint(ctx, zone, { graine, force: 0.4, taille: 1.4 });
      petitsTraits(ctx, zone, { graine, densite: 24, longueur: 0.15, desordre: 3, ep: 0.018, couleur: PALETTE.paille, opacite: 0.85 });
    } else if (s.perron === 'dalle') {
      const p = ovale(0.02, -0.36, l * 0.5 + 0.12, 0.33, graine, 0.07, 0.03);
      ombreContact(ctx, p, 0.1, 0.4);
      polygoneEncre(ctx, p, varierDe(PALETTE.pierreGrise, 0.6, 0.7, 0.12), { ep: TRAIT.moyen, graine });
      voilePeint(ctx, p, { graine, force: 0.3, taille: 1.2 });
      biseau(ctx, p, 0.07, 0.6);
    } else if (s.perron === 'arrondi') {
      // Deux degrés en demi-lune.
      for (const [r, k] of [[l / 2 + 0.55, 0], [l / 2 + 0.2, 1]] as const) {
        const demi = Array.from({ length: 25 }, (_, i) => ({ x: -Math.cos((i / 24) * Math.PI) * r, y: -Math.sin((i / 24) * Math.PI) * r * 0.78 }));
        const q = [{ x: -r, y: 0.1 }, ...demi, { x: r, y: 0.1 }];
        ombreContact(ctx, q, 0.12, 0.4);
        bloc(ctx, q, m, graine + k, 0.07);
        const filet = Array.from({ length: 25 }, (_, i) => ({ x: -Math.cos((i / 24) * Math.PI) * (r - 0.13), y: -Math.sin((i / 24) * Math.PI) * (r * 0.78 - 0.13) }));
        for (let i = 0; i < 24; i++) ligneEncre(ctx, filet[i]!, filet[i + 1]!, { ep: TRAIT.detail, graine, effile: false, couleur: alpha(PALETTE.encreDouce, 0.6) });
      }
    } else {
      const degres = s.perron === 'marche' ? [[l + 0.8, 0.62]] : [[l + 0.7, 0.8], [l + 0.3, 0.46]];
      degres.forEach(([large, h], k) => {
        const q = rectangle(0, -h! / 2 + 0.1, large!, h! + 0.2);
        ombreContact(ctx, q, 0.12, 0.4);
        bloc(ctx, q, m, graine + k, 0.06);
        // Joints entre les pierres de la marche, et nez mouluré.
        const n = Math.max(2, Math.round(large! / 0.7));
        for (let i = 1; i < n; i++) ligneEncre(ctx, { x: -large! / 2 + (i * large!) / n, y: -h! }, { x: -large! / 2 + (i * large!) / n, y: 0 }, { ep: TRAIT.detail * 1.2, graine: graine + i, effile: false });
        if (s.perron === 'marche') ligneEncre(ctx, { x: -large! / 2, y: -h! + 0.11 }, { x: large! / 2, y: -h! + 0.11 }, { ep: TRAIT.fin * 0.8, graine, effile: false });
      });
    }
  });
}

/** Vantail posé le long de l'axe x, gonds en (0, 0). */
function vantail(ctx: Ctx, L: number, s: ModelePorte, graine: number): void {
  const e = s.epaisseur;
  const forme = rectangle(L / 2, 0, L, e);
  const px = echelleCtx(ctx);
  ombreContact(ctx, forme.map((p) => ({ x: p.x, y: p.y + 0.06 })), 0.14, 0.42);
  planches(ctx, forme, { graine, teinte: s.teinte, largeur: s.decor === 'planches' ? e / 2 : e, longueur: 3, usure: s.decor === 'planches' ? 0.9 : 0.3 });
  biseau(ctx, forme, 0.032, 0.85);
  const metal = (q: readonly Vec[]): void => {
    remplir(ctx, q, s.ferrures);
    biseau(ctx, q, 0.016, 1);
    contourEncre(ctx, q, { ep: TRAIT.detail, graine });
  };
  const clous = (pas: number, r: number): void => {
    const n = Math.max(2, Math.round((L - 0.12) / pas));
    const points = (dx: number, rr: number, c: string): void => {
      ctx.fillStyle = c;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        for (const y of [-e * 0.26, e * 0.26]) {
          const x = 0.06 + ((L - 0.12) * i) / n + dx;
          ctx.moveTo(x + rr, y + dx);
          ctx.arc(x, y + dx, rr, 0, 7);
        }
      }
      ctx.fill();
    };
    points(0, r, assombrir(s.ferrures, 0.5));
    points(-r * 0.3, r * 0.5, eclaircir(s.ferrures, 0.6));
  };
  if (s.decor === 'planches') {
    // Traverses clouées de travers, loquet de bois.
    for (const k of [0.22, 0.74]) {
      const t = rectangle(L * k, 0, 0.09, e + 0.05, (hacher(graine, k) - 0.5) * 0.3);
      remplir(ctx, t, eclaircir(s.teinte, 0.18));
      contourEncre(ctx, t, { ep: TRAIT.detail * 1.3, graine });
    }
    const loquet = rectangle(L * 0.9, e * 0.62, 0.24, 0.055, 0.06);
    remplir(ctx, loquet, s.ferrures);
    contourEncre(ctx, loquet, { ep: TRAIT.detail * 1.2, graine });
  } else if (s.decor === 'clous') {
    for (const k of [0.13, 0.5, 0.87]) metal(rectangle(L * k, 0, 0.06, e + 0.03));
    if (px > 24) clous(0.125, 0.018);
  } else {
    // Panneaux en creux ; un losange sculpté dans ceux des portes riches.
    const n = s.vantaux === 2 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const cx = ((i + 0.5) / n) * L;
      const q = rectangle(cx, 0, L / n - 0.075, e * 0.6);
      remplir(ctx, q, eclaircir(s.teinte, 0.2));
      biseau(ctx, q, 0.02, -0.9);
      contourEncre(ctx, q, { ep: TRAIT.detail * 1.2, graine: graine + i, couleur: assombrir(s.teinte, 0.7) });
      if (s.decor === 'panneaux') continue;
      ctx.beginPath();
      losange(ctx, cx, 0, L / n * 0.3, e * 0.24);
      ctx.fillStyle = s.decor === 'ferrures' ? s.ferrures : eclaircir(s.teinte, 0.45);
      ctx.fill();
      ctx.strokeStyle = assombrir(s.teinte, 0.7);
      ctx.lineWidth = TRAIT.detail;
      ctx.stroke();
    }
    if (s.decor === 'ferrures') for (const k of [0.04, 0.5, 0.95]) metal(rectangle(L * k, 0, 0.07, e + 0.045));
  }
  contourEncre(ctx, forme, { ep: TRAIT.fin * 1.5, graine });
  metal(ovale(0, 0, 0.06, 0.06, 2));
  if (s.decor === 'planches') return;
  // Heurtoir du côté du dehors.
  const y = e / 2 + 0.05;
  for (const [w, c] of [[0.042, assombrir(s.ferrures, 0.7)], [0.022, s.ferrures]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(L * 0.86, y, 0.052, 0, 7);
    ctx.stroke();
  }
}

export function porteStyle(ctx: Ctx, env: Env, m: MurTrace, o: OuverturePlacee, modele: ModelePorte, graine: number): void {
  const s = porteDeNuit(modele, env);
  const e = m.epaisseur;
  const l = o.largeur;
  dansMur(ctx, m, () => {
    ctx.translate(o.s, 0);
    if (s.muret) return cadrePortillon(ctx, m, o, s, graine);
    const seuil = rectangle(0, 0, l + 0.04, e + 0.06);
    if (s.seuil === 'pierre') bloc(ctx, seuil, m, graine);
    else if (s.seuil === 'bois') planches(ctx, seuil, { graine, teinte: assombrir(PALETTE.boisClair, 0.12), largeur: (e + 0.06) / 2, longueur: 3 });
    else {
      remplir(ctx, seuil, assombrir(PALETTE.terreClaire, 0.1));
      voilePeint(ctx, seuil, { graine, force: 0.5, taille: 1.1 });
      petitsTraits(ctx, seuil, { graine, densite: 40, longueur: 0.12, desordre: 2, ep: 0.016, couleur: PALETTE.paille, opacite: 0.8 });
    }
    contourEncre(ctx, seuil, { ep: TRAIT.fin, graine });
    const j = s.montant;
    for (const c of [-1, 1]) {
      const x = c * (l / 2 + j * 0.2);
      if (s.mouluree) {
        const socle = rectangle(x + c * j * 0.35, 0, j * 1.2, e + 0.2);
        bloc(ctx, socle, m, graine + c);
        const filet = rectangle(x + c * j * 0.32, 0, 0.05, e + 0.12);
        remplir(ctx, filet, s.ferrures);
        contourEncre(ctx, filet, { ep: TRAIT.detail, graine });
      }
      const montant = rectangle(x, 0, s.mouluree ? j * 0.6 : j, e + 0.1);
      peindreMontant(ctx, montant, m.materiau, j * 1.5, graine + c);
      biseau(ctx, montant, 0.04, 0.9);
      contourEncre(ctx, montant, { ep: TRAIT.fin * 1.3, graine: graine + c });
    }
  });
}

/** Battants d'une porte, ouverts vers l'intérieur, dans le repère du mur centré sur l'ouverture. */
export function vantauxStyle(ctx: Ctx, env: Env, m: MurTrace, o: OuverturePlacee, modele: ModelePorte, graine: number, etat?: EtatOuverture): void {
  const s = porteDeNuit(modele, env);
  battants(m, o, s, graine).forEach((b, k) => {
    ctx.save();
    auxGonds(ctx, m, o, b, etat);
    (s.muret ? battantPortillon : vantail)(ctx, b.longueur, s, graine + 9 + k);
    ctx.restore();
  });
}

// ---------------------------------------------------------------- Fenêtres

const allumer = (jour: string, env: Env, clair: number, vif: string = PALETTE.vitreEclairee, max = 1): string => melanger(jour, vif, env.nuit * Math.min(1, 1.3 * Math.sqrt(clair)) * max);

/** Avancée d'une fenêtre en saillie, repère du mur centré sur l'ouverture ; `marge` l'élargit (toiture). */
function trapeze(m: MurTrace, o: OuverturePlacee, saillie: number, marge = 0): Vec[] {
  const f = -m.epaisseur / 2;
  const l = o.largeur / 2 + marge;
  const x = l - saillie * 0.62;
  return [{ x: -l, y: f }, { x: -x, y: f - saillie - marge }, { x, y: f - saillie - marge }, { x: l, y: f }];
}

/** Emprise au sol d'une avancée, dans le repère de la maison ; null pour les autres ouvertures. */
export function empriseSaillie(m: MurTrace, o: OuverturePlacee): Vec[] | null {
  const s = modeleFenetre(o);
  if (!s?.saillie) return null;
  const c = Math.cos(m.angle);
  const si = Math.sin(m.angle);
  const { a } = m.segment;
  return trapeze(m, o, s.saillie).map((p) => ({ x: a.x + (o.s + p.x) * c - p.y * si, y: a.y + (o.s + p.x) * si + p.y * c }));
}

/** Petit toit de plomb d'une avancée : elle dépasse sous l'égout quand le toit est en place. */
export function toitSaillie(ctx: Ctx, m: MurTrace, o: OuverturePlacee, graine: number): void {
  const s = modeleFenetre(o);
  if (!s?.saillie) return;
  dansMur(ctx, m, () => {
    ctx.translate(o.s, 0);
    const q = trapeze(m, o, s.saillie!, 0.07);
    remplir(ctx, q, melanger(PALETTE.toitArdoise, PALETTE.pierreGrise, 0.4));
    voilePeint(ctx, q, { graine, force: 0.3, taille: 1.4 });
    biseau(ctx, q, 0.09, 0.9);
    for (const k of [-0.2, 0.2]) ligneEncre(ctx, { x: k * o.largeur, y: 0 }, { x: k * o.largeur * 0.9, y: q[1]!.y }, { ep: TRAIT.fin, graine, effile: false });
    contourEncre(ctx, q, { ep: TRAIT.moyen, graine });
  });
}

/** Jambages accordés au mur : blocs de pierre ou montants de bois. */
function jambages(ctx: Ctx, m: MurTrace, l: number, graine: number, large = 0.2): void {
  const pierre = estMaconne(m.materiau.texture);
  const j = pierre ? large : large * 0.65;
  for (const s of [-1, 1]) {
    const p = rectangleArrondi(s * (l / 2 + j * 0.42), 0, j, m.epaisseur + (pierre ? 0.12 : 0.08), pierre ? 0.03 : 0.01);
    if (pierre) remplir(ctx, p, varierDe(eclaircir(pierreDe(m), 0.25), hacher(graine, s, 1), 0.5, 0.06));
    else planches(ctx, p, { graine: graine + s, angle: Math.PI / 2, teinte: m.materiau.poteau.teinte, largeur: 0.2, longueur: 4 });
    biseau(ctx, p, 0.045, 0.85);
    contourEncre(ctx, p, { ep: TRAIT.moyen, graine: graine + s });
  }
}

/** Réseau de plomb en losanges, découpé dans la vitre. */
function plombs(ctx: Ctx, vitre: readonly Vec[], x0: number, x1: number, h: number, pas: number): void {
  const px = echelleCtx(ctx);
  ctx.save();
  tracer(ctx, vitre);
  ctx.clip();
  ctx.strokeStyle = assombrir(PALETTE.fer, 0.35);
  ctx.lineWidth = Math.max(TRAIT.detail * 1.5, 0.8 / px);
  ctx.beginPath();
  for (let x = Math.floor(x0 / pas) * pas - pas; x < x1 + pas; x += pas) {
    ctx.moveTo(x, -h / 2);
    ctx.lineTo(x + pas, h / 2);
    ctx.moveTo(x + pas, -h / 2);
    ctx.lineTo(x, h / 2);
  }
  ctx.stroke();
  ctx.restore();
}

function fenetreSaillie(ctx: Ctx, env: Env, m: MurTrace, o: OuverturePlacee, s: ModeleFenetre, clair: number, graine: number): void {
  const e = m.epaisseur;
  const l = o.largeur;
  const q = trapeze(m, o, s.saillie ?? 0.5);
  const dedans = [...q, { x: l / 2, y: e / 2 + 0.05 }, { x: -l / 2, y: e / 2 + 0.05 }];
  ombreContact(ctx, q, 0.14, 0.4);
  // Socle, puis banquette de bois et long coussin.
  remplir(ctx, dedans, PALETTE.boisClair);
  planches(ctx, dedans, { graine, teinte: PALETTE.boisClair, largeur: 0.2, longueur: 3 });
  const k = 0.76;
  const assise = [{ x: q[0]!.x * 0.84, y: e * 0.32 }, { x: q[0]!.x * 0.84, y: q[0]!.y * 0.7 }, { x: q[1]!.x * k, y: q[1]!.y * 0.82 }, { x: q[2]!.x * k, y: q[2]!.y * 0.82 }, { x: q[3]!.x * 0.84, y: q[3]!.y * 0.7 }, { x: q[3]!.x * 0.84, y: e * 0.32 }];
  ombreContact(ctx, assise, 0.05, 0.35);
  tissu(ctx, assise, { graine, teinte: s.coussin, plis: 0.4 });
  bomber(ctx, assise, 0.3);
  contourEncre(ctx, assise, { ep: TRAIT.fin * 1.1, graine });
  for (const c of [-1, 1]) {
    const coussin = rectangleArrondi(c * l * 0.29, -e * 0.42, 0.25, 0.23, 0.07, c * 0.5);
    remplir(ctx, coussin, c < 0 ? PALETTE.or : PALETTE.tissuCreme);
    bomber(ctx, coussin, 0.45);
    contourEncre(ctx, coussin, { ep: TRAIT.fin, graine: graine + c });
  }
  // Trois vitres dans un châssis de bois ou de pierre, le long du trapèze.
  const verre = allumer(s.verre, env, clair);
  const chassis = estMaconne(m.materiau.texture) ? eclaircir(pierreDe(m), 0.2) : m.materiau.poteau.teinte;
  for (let i = 0; i < 3; i++) {
    const a = q[i]!;
    const b = q[i + 1]!;
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    const cadre = rectangle(0, 0, long + 0.04, 0.17);
    remplir(ctx, cadre, chassis);
    biseau(ctx, cadre, 0.04, 0.8);
    contourEncre(ctx, cadre, { ep: TRAIT.moyen, graine: graine + i });
    const vitre = rectangle(0, 0, long - 0.1, 0.085);
    remplir(ctx, vitre, verre);
    contourEncre(ctx, vitre, { ep: TRAIT.detail * 1.3, graine: graine + i });
    const n = Math.max(2, Math.round(long / 0.24));
    for (let t = 1; t < n; t++) remplir(ctx, rectangle(-long / 2 + (t * long) / n, 0, 0.035, 0.1), assombrir(PALETTE.boisFonce, 0.1));
    ctx.restore();
  }
  for (const p of q) {
    const montant = ovale(p.x, p.y, 0.085, 0.085, graine, 0.02);
    remplir(ctx, montant, eclaircir(chassis, 0.1));
    biseau(ctx, montant, 0.03, 0.8);
    contourEncre(ctx, montant, { ep: TRAIT.fin * 1.2, graine });
  }
  jambages(ctx, m, l + 0.06, graine, 0.16);
}

/** Volet de planches rabattu dehors, du côté du mur où il y a le plus de place. Il tourne par le dehors pour venir fermer la baie. */
function volet(ctx: Ctx, m: MurTrace, o: OuverturePlacee, graine: number, etat?: EtatOuverture): void {
  const plein = (c: number): number => Math.max(0, ...m.pleins.filter(([a, b]) => (c < 0 ? Math.abs(b - (o.s - o.largeur / 2)) : Math.abs(a - (o.s + o.largeur / 2))) < 0.02).map(([a, b]) => b - a));
  const c = plein(-1) > plein(1) ? -1 : 1;
  const ferme = 1 - Math.max(0, Math.min(1, etat?.ouverture ?? 1));
  // Rabattu contre un mur trop court, il est raccourci ; fermé, il couvre toute la baie.
  const place = Math.min(o.largeur * 0.95, plein(c) - 0.15);
  const L = place + (o.largeur - place) * ferme;
  if (L < 0.2) return;
  if (ferme) {
    // En fin de course, il rentre dans l'embrasure et masque la baie.
    const rentre = Math.max(0, ferme * 4 - 3) ** 2;
    const [x, y] = [o.largeur / 2 + 0.06, -m.epaisseur / 2 - 0.1];
    ctx.translate(c * (x - 0.06 * ferme), y - (y + 0.03) * rentre);
    ctx.rotate(-c * (Math.PI + 0.05) * ferme);
    ctx.translate(-c * x, -y);
  }
  const q = rectangle(c * (o.largeur / 2 + 0.06 + L / 2), -m.epaisseur / 2 - 0.1, L, 0.115, c * 0.05);
  ombreContact(ctx, q, 0.08, 0.4);
  planches(ctx, q, { graine, teinte: varierDe(PALETTE.bois, 0.6, 0.4, 0.15), largeur: 0.058, longueur: 2, usure: 0.8 });
  biseau(ctx, q, 0.025, 0.8);
  for (const k of [0.2, 0.75]) remplir(ctx, rectangle(c * (o.largeur / 2 + 0.06 + L * k), -m.epaisseur / 2 - 0.1, 0.07, 0.15), eclaircir(PALETTE.bois, 0.25));
  contourEncre(ctx, q, { ep: TRAIT.fin * 1.4, graine });
}

export function fenetreStyle(ctx: Ctx, env: Env, m: MurTrace, o: OuverturePlacee, s: ModeleFenetre, clair: number, graine: number): void {
  const e = m.epaisseur;
  const l = o.largeur;
  dansMur(ctx, m, () => {
    ctx.translate(o.s, 0);
    if (s.garniture === 'saillie') {
      fenetreSaillie(ctx, env, m, o, s, clair, graine);
      return;
    }
    const riche = s.garniture === 'losanges' || s.garniture === 'vitrail';
    const appui = rectangle(0, -0.05, l + 0.02, e + 0.13);
    if (riche || estMaconne(m.materiau.texture)) bloc(ctx, appui, m, graine);
    else {
      planches(ctx, appui, { graine, teinte: s.garniture === 'volet' ? melanger(PALETTE.bois, PALETTE.boisClair, 0.4) : PALETTE.boisClair, largeur: 0.18, longueur: 4, usure: 0.7 });
      contourEncre(ctx, appui, { ep: TRAIT.moyen, graine });
    }
    const creux = rectangle(0, 0, l, e * 0.66);
    remplir(ctx, creux, assombrir(PALETTE.boisFonce, 0.35));
    const h = Math.max(0.14, e * (s.garniture === 'volet' ? 0.6 : 0.5));
    const vitre = rectangle(0, 0, l - 0.05, h);
    if (s.garniture === 'volet') {
      // Rien dans la baie : on voit le creux, et la lueur du feu la nuit.
      remplir(ctx, vitre, allumer(s.verre, env, clair, PALETTE.vitreEclairee, 0.85));
      remplir(ctx, rectangle(0, -h * 0.3, l - 0.05, h * 0.3), alpha(PALETTE.fondOmbre, 0.35));
      contourEncre(ctx, creux, { ep: TRAIT.fin * 1.2, graine: graine + 3 });
    } else if (s.garniture === 'toile') {
      remplir(ctx, vitre, allumer(s.verre, env, clair, '#f6deb0', 0.75));
      voilePeint(ctx, vitre, { graine, force: 0.4, taille: 0.8, sombre: PALETTE.toitChaume });
      biseau(ctx, vitre, 0.03, -0.6);
      const latte = melanger(PALETTE.bois, PALETTE.boisClair, 0.5);
      for (const q of [rectangle(0, -h / 2, l, 0.04), rectangle(0, h / 2, l, 0.04), rectangle(0, 0, 0.05, h)]) {
        remplir(ctx, q, latte);
        contourEncre(ctx, q, { ep: TRAIT.detail, graine });
      }
      ctx.fillStyle = PALETTE.encreDouce;
      ctx.beginPath();
      for (let x = -l / 2 + 0.07; x < l / 2; x += 0.11) for (const y of [-h / 2, h / 2]) {
        ctx.moveTo(x + 0.012, y);
        ctx.arc(x, y, 0.012, 0, 7);
      }
      ctx.fill();
    } else {
      if (s.garniture === 'vitrail' && s.verres) {
        // Pièces de verre symétriques autour d'un médaillon d'or.
        const n = Math.max(5, 2 * Math.round(l / 0.32) + 1);
        const p = (l - 0.05) / n;
        for (let i = 0; i < n; i++) {
          const x = -l / 2 + 0.025 + (i + 0.5) * p;
          const rang = Math.abs(i - (n - 1) / 2);
          const c = s.verres[rang % s.verres.length]!;
          const autre = s.verres[(rang + 2) % s.verres.length]!;
          remplir(ctx, rectangle(x, 0, p + 0.005, h), allumer(c, env, clair, melanger(c, PALETTE.vitreEclairee, 0.45)));
          ctx.beginPath();
          losange(ctx, x, 0, p * 0.36, h * 0.36);
          ctx.fillStyle = allumer(autre, env, clair, melanger(autre, PALETTE.vitreEclairee, 0.5));
          ctx.fill();
          ctx.strokeStyle = assombrir(PALETTE.fer, 0.5);
          ctx.lineWidth = TRAIT.detail * 1.6;
          ctx.moveTo(x + p / 2, -h / 2);
          ctx.lineTo(x + p / 2, h / 2);
          ctx.stroke();
        }
      } else {
        remplir(ctx, vitre, allumer(s.verre, env, clair));
        plombs(ctx, vitre, -l / 2, l / 2, h, h * 0.8);
        // Meneau de pierre au milieu des baies larges.
        if (l > 0.8) {
          const meneau = rectangle(0, 0, 0.075, e * 0.66);
          remplir(ctx, meneau, eclaircir(pierreDe(m), 0.2));
          contourEncre(ctx, meneau, { ep: TRAIT.detail * 1.3, graine });
        }
      }
      // Reflets obliques.
      ctx.fillStyle = alpha(PALETTE.jour, 0.4);
      ctx.beginPath();
      for (const k of [-0.3, 0.16]) ajouter(ctx, [{ x: k * l, y: h / 2 }, { x: k * l + 0.08, y: -h / 2 }, { x: k * l + 0.15, y: -h / 2 }, { x: k * l + 0.07, y: h / 2 }]);
      ctx.fill();
      contourEncre(ctx, vitre, { ep: TRAIT.fin * 1.1, graine: graine + 3 });
    }
    jambages(ctx, m, l, graine);
    if (s.garniture === 'vitrail' && m.materiau.filet) {
      for (const c of [-1, 1]) {
        const cabochon = ovale(c * (l / 2 + 0.084), 0, 0.055, 0.055, graine);
        remplir(ctx, cabochon, m.materiau.filet);
        bomber(ctx, cabochon, 0.6);
        contourEncre(ctx, cabochon, { ep: TRAIT.detail, graine });
      }
    }
  });
}

/** Volet d'une baie à volet de bois ; rien pour les autres fenêtres. */
export function voletStyle(ctx: Ctx, m: MurTrace, o: OuverturePlacee, graine: number, etat?: EtatOuverture): void {
  if (modeleFenetre(o)?.garniture !== 'volet') return;
  dansMur(ctx, m, () => {
    ctx.translate(o.s, 0);
    volet(ctx, m, o, graine, etat);
  });
}
