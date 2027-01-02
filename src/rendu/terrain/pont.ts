import type { Climat } from '../../carte/contrat';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, ligneEncre, polygoneEncre, remplir } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { boite, ovale, rectangle } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { blocsPierre, dallesIrregulieres, planches } from '../textures';
import { biseau, bomber, ombreContact } from '../volume';
import type { Toile } from './toile';

export type MateriauPont = 'bois' | 'pierre';
export interface OptionsPont {
  graine?: number;
  /** Neige sur le tablier et les parapets. */
  climat?: Pick<Climat, 'neige'>;
  /** 0..1, pour bleuter la neige la nuit (env.nuit). */
  nuit?: number;
}

/** Écart entre deux piles, en mètres. */
const TRAVEE = { bois: 2.6, pierre: 3.6 } as const;
/** Appui du pont sur chaque rive, au-delà du segment : le tablier repose sur la terre. */
export const APPUI_PONT = 0.7;

type Ctx = CanvasRenderingContext2D;

/** Pierre isolée, arrondie. */
function moellon(ctx: Ctx, p: readonly Vec[], teinte: string, g: number): void {
  remplir(ctx, p, varierDe(teinte, hacher(g, 1), hacher(g, 2), 0.13));
  biseau(ctx, p, 0.07, 0.9);
  contourEncre(ctx, p, { ep: TRAIT.fin * 1.3, graine: g });
}

/**
 * Pont droit au-dessus de l'eau, du point `segment.a` au point `segment.b` (les deux rives), pour une route large de
 * `largeur` mètres. Le contexte est dans le repère où sont donnés les points, en mètres. À peindre APRÈS le terrain et
 * la route, sous les objets. Rien d'autre à préparer : ombre sur l'eau, piles, culées, tablier et parapets sont compris.
 */
export function dessinerPont(toile: Toile, segment: { a: Vec; b: Vec }, largeur: number, materiau: MateriauPont, options: OptionsPont = {}): void {
  const ctx = toile as Ctx;
  const { a, b } = segment;
  const graine = options.graine ?? 1 + Math.round(a.x * 13 + a.y * 7);
  const neige = options.climat?.neige ?? 0;
  const L = Math.hypot(b.x - a.x, b.y - a.y) + APPUI_PONT * 2;
  const W = largeur;
  const pierre = materiau === 'pierre';
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  ctx.save();
  // Ombre portée sur l'eau, vers le bas à droite de l'écran : dans le repère du monde.
  ctx.save();
  const recul = { x: Math.cos(angle) * APPUI_PONT, y: Math.sin(angle) * APPUI_PONT };
  ctx.translate(a.x + recul.x * 0.6, a.y + recul.y * 0.6);
  const ombre = rectangle(0, 0, 1, 1).map((p) => {
    const [u, v] = [(p.x + 0.5) * (L - APPUI_PONT * 3.2), p.y * (W + 0.3)];
    return { x: u * Math.cos(angle) - v * Math.sin(angle) + 0.32, y: u * Math.sin(angle) + v * Math.cos(angle) + 0.5 };
  });
  remplir(ctx, ombre, alpha(PALETTE.fondOmbre, 0.3));
  ombreContact(ctx, ombre, 0.3, 0.3);
  ctx.restore();

  ctx.translate(a.x - recul.x, a.y - recul.y);
  ctx.rotate(angle);
  const n = Math.max(1, Math.round((L - APPUI_PONT * 2) / TRAVEE[materiau]));
  const piles = Array.from({ length: n - 1 }, (_, i) => APPUI_PONT + ((L - APPUI_PONT * 2) * (i + 1)) / n);
  const tablier = rectangle(L / 2, 0, L, W);
  const enneigees: Vec[][] = [];

  if (pierre) {
    const ton = eclaircir(PALETTE.pierre, 0.12);
    const D = W / 2 + 0.34;
    // Avant-becs : chaque pile fend le courant des deux côtés.
    for (const [i, x] of piles.entries()) {
      for (const s of [-1, 1]) {
        const bec = [{ x: x - 0.62, y: s * D * 0.92 }, { x: x - 0.5, y: s * (D + 0.3) }, { x, y: s * (D + 0.85) }, { x: x + 0.5, y: s * (D + 0.3) }, { x: x + 0.62, y: s * D * 0.92 }];
        ombreContact(ctx, bec, 0.18, 0.5);
        // Remous clair au pied de la pile.
        contourEncre(ctx, bec.map((p) => ({ x: x + (p.x - x) * 1.22, y: p.y + s * 0.14 })), { ep: 0.05, graine: graine + i, couleur: 'rgba(240,246,240,0.55)', tremblement: 0.05 });
        remplir(ctx, bec, ton);
        blocsPierre(ctx, bec, { graine: graine + i * 3 + s, teinte: ton, largeur: 0.42, hauteur: 0.26 });
        biseau(ctx, bec, 0.12, 0.8);
        contourEncre(ctx, bec, { ep: TRAIT.moyen * 1.2, graine: graine + i });
        enneigees.push(bec);
      }
    }
    // Culées évasées : le pont s'ouvre sur la rive.
    for (const s of [0, 1]) {
      const [x0, x1] = s ? [L - APPUI_PONT * 0.9, L + 0.3] : [APPUI_PONT * 0.9, -0.3];
      for (const c of [-1, 1]) {
        const aile = [{ x: x0, y: c * (W / 2 - 0.02) }, { x: x0, y: c * D }, { x: x1, y: c * (D + 0.45) }, { x: x1, y: c * (D + 0.08) }];
        ombreContact(ctx, aile, 0.16, 0.45);
        moellon(ctx, aile, ton, graine + s * 7 + c);
        enneigees.push(aile);
      }
    }
    ombreContact(ctx, rectangle(L / 2, 0, L - 0.3, D * 2), 0.14, 0.5);
    remplir(ctx, rectangle(L / 2, 0, L, D * 2), assombrir(ton, 0.5));
    dallesIrregulieres(ctx, tablier, { graine: graine + 5, taille: 0.42, teinte: PALETTE.pave });
    // Dos d'âne : le milieu prend la lumière, les bouts s'assombrissent un peu.
    const g = ctx.createLinearGradient(0, 0, L, 0);
    g.addColorStop(0, alpha(PALETTE.fondOmbre, 0.16));
    g.addColorStop(0.5, alpha(PALETTE.jour, 0.16));
    g.addColorStop(1, alpha(PALETTE.fondOmbre, 0.16));
    ctx.fillStyle = g;
    ctx.fillRect(0, -W / 2, L, W);
    // Parapets : gros blocs posés bout à bout, ombre au pied vers le tablier.
    for (const s of [-1, 1]) {
      const y = s * (W / 2 + 0.16);
      ombreContact(ctx, rectangle(L / 2, y, L, 0.34), 0.16, 0.5);
      const nb = Math.max(2, Math.round(L / 0.62));
      for (let i = 0; i < nb; i++) {
        const [u, v] = [(L * i) / nb + 0.012 + hacher(i, graine, 3) * 0.01, (L * (i + 1)) / nb - 0.012];
        moellon(ctx, rectangle((u + v) / 2, y, v - u, 0.33 + hacher(i, graine, 4) * 0.03), eclaircir(ton, 0.14), graine + i * 5 + s);
      }
      enneigees.push(rectangle(L / 2, y, L, 0.34));
      // Une borne carrée aux deux bouts et au-dessus de chaque pile.
      for (const x of [0.1, ...piles, L - 0.1]) {
        const borne = rectangle(x, y, 0.5, 0.5, (hacher(x, graine) - 0.5) * 0.06);
        ombreContact(ctx, borne, 0.1, 0.5);
        moellon(ctx, borne, eclaircir(ton, 0.24), graine + x * 3 + s);
        polygoneEncre(ctx, rectangle(x, y, 0.27, 0.27), eclaircir(ton, 0.42), { ep: TRAIT.fin, graine });
        enneigees.push(borne);
      }
    }
  } else {
    const D = W / 2;
    // Pieux plantés dans le lit : ils dépassent des deux côtés, coiffés d'une traverse sous le tablier.
    for (const [i, x] of piles.entries()) {
      const traverse = rectangle(x, 0, 0.24, W + 0.75);
      ombreContact(ctx, traverse, 0.14, 0.5);
      polygoneEncre(ctx, traverse, assombrir(PALETTE.bois, 0.22), { ep: TRAIT.moyen, graine: graine + i });
      for (const s of [-1, 1]) {
        const y = s * (D + 0.24);
        contourEncre(ctx, ovale(x, y, 0.28, 0.25, graine + i + s, 0.08), { ep: 0.045, couleur: 'rgba(240,246,240,0.5)', graine: graine + i, tremblement: 0.05 });
        const pieu = ovale(x, y, 0.17, 0.17, graine + i * 3 + s, 0.05);
        ombreContact(ctx, pieu, 0.12, 0.6);
        remplir(ctx, pieu, varierDe(PALETTE.boisClair, hacher(i, s, graine), 0.5, 0.12));
        bomber(ctx, pieu, 0.35);
        contourEncre(ctx, ovale(x, y, 0.09, 0.09, graine + i, 0.08), { ep: TRAIT.detail, graine, couleur: alpha(PALETTE.encre, 0.5) });
        contourEncre(ctx, pieu, { ep: TRAIT.moyen, graine: graine + i });
        enneigees.push(pieu);
      }
    }
    // Pierres d'appui sur les rives.
    for (const x of [0.12, L - 0.12]) {
      for (let k = 0; k < 4; k++) {
        const y = -D - 0.1 + ((W + 0.2) * k) / 3;
        const p = ovale(x + (hacher(x, k, graine) - 0.5) * 0.2, y, 0.3, 0.24, graine + k + x, 0.1, hacher(k, graine) * 3);
        ombreContact(ctx, p, 0.1, 0.5);
        moellon(ctx, p, eclaircir(PALETTE.pierreGrise, 0.15), graine + k * 3 + x);
        enneigees.push(p);
      }
    }
    ombreContact(ctx, rectangle(L / 2, 0, L - 0.5, W + 0.1), 0.16, 0.5);
    remplir(ctx, tablier, assombrir(PALETTE.bois, 0.55));
    // Planches en travers, aux bouts inégaux.
    const nb = Math.round(L / 0.3);
    for (let i = 0; i < nb; i++) {
      const l = L / nb;
      const [h1, h2] = [hacher(i, graine, 7), hacher(i, graine, 8)];
      const p = rectangle(l * (i + 0.5), (h1 - 0.5) * 0.08, l - 0.022, W + 0.02 + h2 * 0.12, (h2 - 0.5) * 0.018);
      const c = varierDe(PALETTE.boisDore, h1, h2, 0.16);
      remplir(ctx, p, h1 < 0.08 ? assombrir(c, 0.2) : c);
      const q = boite(p);
      ctx.fillStyle = alpha(PALETTE.jour, 0.18);
      ctx.fillRect(q.x0 + 0.015, q.y0, 0.05, q.y1 - q.y0);
      ctx.strokeStyle = alpha(PALETTE.encre, 0.22);
      ctx.lineWidth = TRAIT.detail;
      ctx.beginPath();
      for (const k of [0.4, 0.68]) {
        ctx.moveTo(q.x0 + l * k, q.y0 + W * h2 * 0.3);
        ctx.quadraticCurveTo(q.x0 + l * (k + 0.08), 0, q.x0 + l * k, q.y1 - W * h1 * 0.3);
      }
      ctx.stroke();
      contourEncre(ctx, p, { ep: TRAIT.fin, graine: graine + i, couleur: alpha(PALETTE.encre, 0.8) });
      ctx.fillStyle = alpha(PALETTE.encre, 0.7);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(l * (i + 0.5), s * (D - 0.16), 0.022, 0, 7);
        ctx.fill();
      }
    }
    // Usure au milieu du passage.
    const g = ctx.createLinearGradient(0, -D, 0, D);
    g.addColorStop(0, alpha(PALETTE.fondOmbre, 0.22));
    g.addColorStop(0.28, alpha(PALETTE.jour, 0.12));
    g.addColorStop(0.72, alpha(PALETTE.jour, 0.12));
    g.addColorStop(1, alpha(PALETTE.fondOmbre, 0.16));
    ctx.fillStyle = g;
    ctx.fillRect(0, -D, L, W);
    // Garde-corps : lisse de bois rond portée par des poteaux.
    for (const s of [-1, 1]) {
      const y = s * (D - 0.02);
      const lisse = rectangle(L / 2, y, L - 0.2, 0.13);
      ombreContact(ctx, lisse.map((p) => ({ x: p.x + 0.05, y: p.y + 0.09 })), 0.08, 0.45);
      const nbP = Math.max(2, Math.round(L / 1.35));
      const poteaux = Array.from({ length: nbP + 1 }, (_, i) => 0.16 + ((L - 0.32) * i) / nbP);
      planches(ctx, lisse, { graine: graine + s, largeur: 0.14, longueur: 2.4, teinte: PALETTE.boisClair });
      biseau(ctx, lisse, 0.04, 0.9);
      contourEncre(ctx, lisse, { ep: TRAIT.fin * 1.3, graine: graine + s });
      for (const [i, x] of poteaux.entries()) {
        const p = rectangle(x, y, 0.2, 0.2, (hacher(i, graine, 9) - 0.5) * 0.2);
        ombreContact(ctx, p, 0.07, 0.5);
        polygoneEncre(ctx, p, varierDe(PALETTE.bois, hacher(i, graine, 10), 0.6, 0.14), { ep: TRAIT.fin * 1.4, graine: graine + i });
        biseau(ctx, p, 0.05, 0.9);
        if (i) ligneEncre(ctx, { x: poteaux[i - 1]! + 0.12, y: y - 0.02 }, { x: x - 0.12, y: y - 0.02 }, { ep: TRAIT.detail, graine: graine + i, couleur: alpha(PALETTE.encre, 0.3) });
        enneigees.push(p);
      }
      enneigees.push(lisse);
    }
  }
  if (neige > 0) {
    // Le passage garde une trace foulée ; parapets et piles blanchissent tout à fait.
    neigeSur(ctx, [tablier], neige * 0.82, options.nuit ?? 0, { graine, taille: 0.8, opacite: 0.92 });
    ctx.save();
    ctx.beginPath();
    for (const p of enneigees) ajouter(ctx, p);
    ctx.clip();
    neigeSur(ctx, [rectangle(L / 2, 0, L + 3, W + 4)], neige * 0.94, options.nuit ?? 0, { graine: graine + 1, taille: 0.7 });
    ctx.restore();
  }
  ctx.restore();
}
