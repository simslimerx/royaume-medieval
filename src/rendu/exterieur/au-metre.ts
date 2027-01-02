import { BOIS_NEUF, CORDE, bout, perche } from '../chantiers/outils';
import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { ovale } from '../formes';
import { filet, latte, moellon } from '../meubles/outils';
import { PALETTE, alpha, assombrir, melanger, varierDe } from '../palette';
import { terreBattue } from '../textures';
import { bomber, ombreContact } from '../volume';

/**
 * Ce qui se bâtit au mètre : clôtures, haies, portails et ponts partiellement faits. Le dessin fini est celui de toujours, découpé là où
 * l'ouvrier est passé : rien ne bouge ni ne change de place quand il avance. Le reste est en piquets et cordeau.
 */
type Ctx = CanvasRenderingContext2D;

/**
 * Un morceau d'ouvrage : exactement ce que rend `troncons(etat, id)` de la simulation. Seuls `de` et la longueur de `a` à `b` comptent
 * ici ; le repère de `a` et `b` est donc indifférent.
 */
export interface MorceauBati {
  famille: string;
  a: Vec;
  b: Vec;
  /** Mètres depuis le début du tracé. */
  de: number;
  etat: 'fait' | 'pousse' | 'en_cours' | 'a_faire';
  part: number;
}

/** L'avancement se montre par quarts : entre deux, l'image est la même. */
export const cran = (part: number): number => Math.max(0, Math.min(3, Math.floor(part * 4 + 1e-6))) / 4;
/** Résumé de ce qui se voit : tant qu'il ne change pas, il n'y a rien à repeindre. Vide : dessin de toujours. */
export const cleBati = (bati?: readonly MorceauBati[] | null): string =>
  bati ? bati.map((m) => `${m.famille}${m.de.toFixed(2)}+${longueur(m).toFixed(2)}${m.etat[0]}${m.etat === 'fait' ? '' : m.etat[1]}${m.etat === 'fait' || m.etat === 'a_faire' ? '' : cran(m.part) * 4}`).join('|') : '';
export const longueur = (m: { a: Vec; b: Vec }): number => Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);

export interface Plage {
  de: number;
  a: number;
}
/** Réunit les plages qui se touchent. */
export function unir(plages: readonly Plage[]): Plage[] {
  const res: Plage[] = [];
  for (const p of [...plages].sort((x, y) => x.de - y.de)) {
    const d = res[res.length - 1];
    if (d && p.de <= d.a + 0.06) d.a = Math.max(d.a, p.a);
    else if (p.a > p.de + 1e-6) res.push({ ...p });
  }
  return res;
}
/** Ce qui est fait, morceau en cours compris : il pousse depuis son voisin déjà fait. */
export function faites(bati: readonly MorceauBati[], familles: readonly string[]): Plage[] {
  const siens = bati.filter((m) => familles.includes(m.famille));
  const plage = (m: MorceauBati): Plage => ({ de: m.de, a: m.de + longueur(m) });
  const sures = siens.filter((m) => m.etat === 'fait').map(plage);
  const encours = siens.filter((m) => m.etat === 'en_cours').map((m) => {
    const { de, a } = plage(m);
    const l = (a - de) * cran(m.part);
    const apres = sures.some((p) => Math.abs(p.de - a) < 0.06) && !sures.some((p) => Math.abs(p.a - de) < 0.06);
    return apres ? { de: a - l, a } : { de, a: de + l };
  });
  return unir([...sures, ...encours]);
}
/** Le complément de ces plages entre 0 et `total`. */
export function manques(plages: readonly Plage[], total: number): Plage[] {
  const res: Plage[] = [];
  let t = 0;
  for (const p of [...plages, { de: total, a: total }]) {
    if (p.de > t + 0.06) res.push({ de: t, a: p.de });
    t = Math.max(t, p.a);
  }
  return res;
}

/** Un piquet fraîchement taillé, et son ombre. */
export function piquet(ctx: Ctx, p: Vec, graine: number): void {
  ombreContact(ctx, ovale(p.x + 0.03, p.y + 0.05, 0.06, 0.06, 1, 0, 0, 8), 0.07, 0.5);
  bout(ctx, p.x, p.y, 0.05, BOIS_NEUF, graine);
}
/** Cordeau tendu le long d'une ligne, un piquet à chaque angle et tous les deux mètres au plus. */
export function tendre(ctx: Ctx, ligne: readonly Vec[], graine: number, pas = 2): void {
  if (ligne.length < 2) return;
  filet(ctx, ligne.map((p) => ({ x: p.x + 0.03, y: p.y + 0.05 })), alpha(PALETTE.fondOmbre, 0.3), 0.03);
  filet(ctx, ligne, PALETTE.encre, 0.034);
  filet(ctx, ligne, CORDE, 0.018);
  piquet(ctx, ligne[0]!, graine);
  for (let i = 1; i < ligne.length; i++) {
    const [a, b] = [ligne[i - 1]!, ligne[i]!];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / pas));
    for (let k = 1; k <= n; k++) piquet(ctx, { x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }, graine + i * 7 + k);
  }
}

export type Fourniture = 'perches' | 'planches' | 'pierres' | 'plants' | 'terre';
/** Quelques matériaux posés là où l'on travaillera ensuite : moins d'un mètre, à cheval sur `p`, couchés selon `angle`. */
export function fournir(ctx: Ctx, quoi: Fourniture, p: Vec, angle: number, graine: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  if (quoi === 'perches' || quoi === 'planches') {
    for (let i = 0; i < 4; i++) {
      const y = (i < 3 ? i - 1 : 0.1) * 0.11;
      const x = (hacher(graine, i, 1) - 0.5) * 0.12;
      const t = varierDe(BOIS_NEUF, hacher(graine, i, 2), hacher(graine, i, 3), 0.14);
      if (quoi === 'planches') latte(ctx, x, y, 0.95, 0.13, t, { graine: graine + i, ep: 0.022, angle: (hacher(graine, i, 4) - 0.5) * 0.1 });
      else perche(ctx, [{ x: x - 0.48, y }, { x: x + 0.48, y: y + (hacher(graine, i, 4) - 0.5) * 0.08 }], 0.07, t);
    }
  } else if (quoi === 'terre') {
    const f = ovale(0, 0, 0.34, 0.25, graine, 0.16, 0, 14);
    ombreContact(ctx, f, 0.08, 0.45);
    terreBattue(ctx, f, { graine, teinte: PALETTE.terreClaire });
    bomber(ctx, f, 0.7);
    contourEncre(ctx, f, { ep: 0.028, graine });
    for (let i = 0; i < 22; i++) {
      const [d, t] = [Math.sqrt(hacher(graine, i, 1)) * 1.05, i * 2.4];
      const c = ovale(Math.cos(t) * d * 0.32, Math.sin(t) * d * 0.23, 0.026 + 0.02 * hacher(graine, i, 2), 0.024, i, 0.1, 0, 7);
      remplir(ctx, c, melanger(PALETTE.pierreClaire, PALETTE.terreClaire, hacher(graine, i, 3)));
      contourEncre(ctx, c, { ep: 0.012, graine: i });
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const [x, y] = [(hacher(graine, i, 1) - 0.5) * 0.75, (hacher(graine, i, 2) - 0.5) * 0.4];
      const r = 0.075 + 0.045 * hacher(graine, i, 3);
      const f = ovale(x, y, r, r * 0.8, graine + i, 0.14, hacher(graine, i, 4) * 3, 9);
      ombreContact(ctx, f, 0.05, 0.45);
      if (quoi === 'pierres') moellon(ctx, f, melanger(PALETTE.pierreClaire, PALETTE.pierreGrise, hacher(graine, i, 6)), graine + i, { rond: true, ep: 0.024 });
      else {
        // Jeunes plants, racines dans leur motte.
        const motte = ovale(x, y, r * 1.15, r * 1.05, graine + i, 0.1, 0, 10);
        remplir(ctx, motte, PALETTE.terreClaire);
        contourEncre(ctx, motte, { ep: 0.024, graine: graine + i });
        for (let k = 0; k < 4; k++) {
          const t = k * 1.6 + hacher(graine, i, 5) * 6;
          const g = ovale(x + Math.cos(t) * r * 0.45, y + Math.sin(t) * r * 0.45, r * 0.5, r * 0.42, k, 0.1, t, 8);
          remplir(ctx, g, varierDe(assombrir(PALETTE.herbeFoncee, 0.15), hacher(graine, i, k), 0.5, 0.25));
          contourEncre(ctx, g, { ep: 0.012, graine: k });
        }
      }
    }
  }
  ctx.restore();
}

/** Le même objet, peint seulement à l'intérieur de ces formes. L'ombre, qui tombe à côté, se fait à part. */
export const decoupe = (o: ObjetScene, chemin: (ctx: Ctx) => void): ObjetScene => ({
  couche: o.couche,
  dessiner(ctx: Ctx, env: Env) {
    ctx.save();
    ctx.beginPath();
    chemin(ctx);
    ctx.clip();
    o.dessiner(ctx, env);
    ctx.restore();
  },
});
/** Bande de demi-largeur `r` autour d'une ligne, coudes pleins, bouts francs : à ajouter au chemin courant (règle « nonzero »). */
export function bandeAutour(ctx: Ctx, ligne: readonly Vec[], r: number): void {
  for (let i = 1; i < ligne.length; i++) {
    const [a, b] = [ligne[i - 1]!, ligne[i]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-6) continue;
    const [nx, ny] = [(-(b.y - a.y) / l) * r, ((b.x - a.x) / l) * r];
    ctx.moveTo(a.x - nx, a.y - ny);
    ctx.lineTo(b.x - nx, b.y - ny);
    ctx.lineTo(b.x + nx, b.y + ny);
    ctx.lineTo(a.x + nx, a.y + ny);
    ctx.closePath();
    if (i > 1) {
      ctx.moveTo(a.x + r, a.y);
      ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      ctx.closePath();
    }
  }
}
