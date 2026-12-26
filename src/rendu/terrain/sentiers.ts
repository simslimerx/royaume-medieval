import type { Climat } from '../../carte/contrat';
import { bruit1, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { echelleCtx } from '../encre';
import type { Boite } from '../formes';
import { Trajet } from '../nature/traces';
import { rampe } from '../nature/outils';
import { alpha, melanger } from '../palette';

/**
 * L'herbe foulée : à force de passer, elle se couche, s'éclaircit, puis laisse la terre battue.
 *
 *   dessinerSentiersHerbe(ctx, sentiers, zone, { climat, herbe })   ctx en mètres du monde ; à peindre après le terrain et les sols
 *                                                                   peints, avant les traces dans la neige
 *
 * Mêmes entrées que les sentiers de neige (`nature/traces.ts`) : un chemin, et une foulure 0..1 en tout ou par point (`foulure`).
 * Tout dépend de la place le long du chemin : deux blocs voisins peignent la même chose, et allonger un chemin ne déplace rien.
 * Les couches se peignent l'une après l'autre pour TOUS les sentiers, chacune d'un seul remplissage : un croisement ne fonce pas.
 */

export interface SentierHerbe {
  graine: number;
  chemin: readonly Vec[];
  /** Foulure, 0..1, en tout ou par point : voir `foulure`. */
  passages: number | readonly number[];
}

/** Pour les planches seulement ; le jeu compte autrement (`foulureDe`, `moteur/empreintes.ts`, d'après les seuils des règles). Foulure après `n` passages : herbe couchée vers 15, clairsemée vers 45, terre battue passé 110. */
export const foulure = (n: number): number => 1 - Math.exp(-Math.max(0, n) / 75);
/** RÉGLAGE. Foulure où commence chaque état, et où il est entier. */
export const SEUILS_SENTIER = { couchee: [0.08, 0.25], clairsemee: [0.35, 0.55], terre: [0.65, 0.85] } as const;
export type EtatSentier = keyof typeof SEUILS_SENTIER;
/** L'état que l'on voit à cette foulure ; null : rien encore. */
export const etatSentier = (f: number): EtatSentier | null => (f >= SEUILS_SENTIER.terre[0] ? 'terre' : f >= SEUILS_SENTIER.clairsemee[0] ? 'clairsemee' : f >= SEUILS_SENTIER.couchee[0] ? 'couchee' : null);

export interface OptionsSentiers {
  climat?: Pick<Climat, 'neige' | 'poids'>;
  /** 1 sur l'herbe, 0 ailleurs (sol peint, champ, eau, plancher) : le sentier s'y arrête en s'effrangeant. Absent : de l'herbe partout. */
  herbe?: (x: number, y: number) => number;
  /** Pixels par mètre ; lu sur `ctx` par défaut. */
  echelle?: number;
}

const PAS = 0.1;
/** Demi-largeurs entières de chaque couche (m). */
const DEMI = { couchee: 0.38, clairsemee: 0.27, terre: 0.25 } as const;
/** Herbe couchée, au fil des saisons : elle prend le jour, plus pâle que le pré. */
const PALE = { printemps: '#c2d47a', ete: '#cfd384', automne: '#d0b878', hiver: '#c3b88e' } as const;
const VERT = { printemps: '#5c8f33', ete: '#588432', automne: '#7d7a36', hiver: '#77754a' } as const;

interface Travers {
  o: Vec;
  nx: number;
  ny: number;
  /** Demi-largeurs à gauche et à droite, par couche. */
  c: readonly [number, number];
  s: readonly [number, number];
  t: readonly [number, number];
}
interface Brin { x: number; y: number; a: number; l: number; k: number }

type Ctx = CanvasRenderingContext2D;

function saison(poids: Climat['poids'] | undefined, tons: Readonly<Record<keyof Climat['poids'], string>>): string {
  if (!poids) return tons.ete;
  let [c, total] = [tons.ete, 0];
  for (const s of ['printemps', 'ete', 'automne', 'hiver'] as const) {
    const w = poids[s];
    if (w <= 0) continue;
    total += w;
    c = melanger(c, tons[s], w / total);
  }
  return c;
}

/** Peint ce qui tombe dans `zone` (m). `ctx` est en mètres du monde ; il doit être rogné au bloc par l'appelant. */
export function dessinerSentiersHerbe(toile: Ctx | OffscreenCanvasRenderingContext2D, sentiers: readonly SentierHerbe[], zone: Boite, o: OptionsSentiers = {}): void {
  const ctx = toile as Ctx;
  // Sous la neige, l'herbe foulée disparaît : les sentiers de neige prennent la suite.
  const force = 1 - rampe(0.15, 0.6, o.climat?.neige ?? 0);
  if (force < 0.02 || !sentiers.length) return;
  const e = o.echelle ?? echelleCtx(ctx);
  const herbe = o.herbe ?? ((): number => 1);
  const bandes: Travers[][] = [];
  const [couches, touffes]: [Brin[], Brin[]] = [[], []];
  const cailloux: { x: number; y: number; r: number }[] = [];
  const detail = e >= 14;
  for (const q of sentiers) {
    if (q.chemin.length < 2) continue;
    const g = q.graine;
    const t = new Trajet(q.chemin);
    for (const [s0, s1] of t.proches(zone, 1.2)) {
      const bande: Travers[] = [];
      const lus = new Map<number, number>();
      const lire = (i: number): number => {
        let h = lus.get(i);
        if (h === undefined) {
          const p = t.en(Math.max(0, Math.min(t.long, i * PAS)));
          lus.set(i, (h = herbe(p.x, p.y)));
        }
        return h;
      };
      for (let i = Math.floor(s0 / PAS); i <= Math.ceil(s1 / PAS); i++) {
        const s = Math.min(t.long, i * PAS);
        const p = t.en(s);
        const cap = t.cap(s, 0.35);
        const f = t.valeur(q.passages, s);
        // Contre un sol peint, il garde sa largeur jusqu'au bord ; à ses propres bouts, il s'effile.
        const ici = lire(i);
        const bout = 0.3 + 0.7 * rampe(0, 0.8, Math.min(s, t.long - s));
        const [nx, ny] = [-Math.sin(cap), Math.cos(cap)];
        const [rc, rs, rt] = [rampe(...SEUILS_SENTIER.couchee, f), rampe(...SEUILS_SENTIER.clairsemee, f), rampe(...SEUILS_SENTIER.terre, f)];
        const bord = (k: number, l: number, mou: number): number => Math.max(0, l * (1 + mou * bruit1(s * 1.3, g + k) + mou * 0.7 * bruit1(s * 4.6, g + k + 1) + mou * 0.55 * bruit1(s * 9.7, g + k + 2)));
        const large = ici < 0.05 ? 0 : bout * Math.min(1, ici * 1.4);
        const c = DEMI.couchee * rc * large;
        // Clairsemée : la terre perce par plaques, qui se rejoignent quand on passe davantage.
        const perce = rs * Math.max(rt, rampe(-0.25 - 0.3 * rs, 0.35, 0.8 * bruit1(s * 0.95, g + 4) + 0.6 * bruit1(s * 2.7, g + 5)));
        const m = DEMI.clairsemee * perce * large;
        const derive = 0.45 * m * bruit1(s * 0.8, g + 6) * (1 - rt);
        const n = DEMI.terre * rt * large;
        bande.push({
          o: p, nx, ny, c: [bord(10, c, 0.24), bord(20, c, 0.24)],
          s: [bord(30, m, 0.26) - derive, bord(40, m, 0.26) + derive], t: [bord(50, n, 0.17), bord(60, n, 0.17)],
        });
        if (detail && large > 0.2) {
          // Brins couchés dans le sens de la marche ; suite du nombre d'or : toute la largeur, sans rangs ni vides.
          for (let k = 0; k < 4; k++) {
            const v = (((i * 0.618034 + k * 0.29) % 1) - 0.5) * 2 * c * 1.05;
            if (c < 0.03 || Math.abs(v) < n * 0.95 || hacher(g, i, k, 1) > 0.35 + 0.65 * rc) continue;
            couches.push({ x: p.x + nx * v, y: p.y + ny * v, a: cap + (hacher(g, i, k, 2) - 0.5) * 0.7, l: 0.09 + 0.07 * hacher(g, i, k, 3), k: hacher(g, i, k, 4) });
          }
          // Touffes debout : au milieu tant qu'il en reste, puis seulement au bord de la terre.
          if (rs > 0.02 && (m > 0.07 || rt > 0.3)) for (const cote of [-3, -2, -1, 1, 2, 3]) {
            const v = (rt > 0.3 ? n * (0.88 + 0.3 * hacher(g, i, cote, 5)) : m * 1.15 * hacher(g, i, cote, 5)) * Math.sign(cote);
            if (hacher(g, i, cote, 6) < (rt > 0.3 ? 0.3 : 0.36)) touffes.push({ x: p.x + nx * v, y: p.y + ny * v, a: cap + (Math.sign(cote) * Math.PI) / 2 + (hacher(g, i, cote, 7) - 0.5) * (rt > 0.3 ? 1.6 : 6.2), l: 0.06 + 0.05 * hacher(g, i, cote, 8), k: hacher(g, i, cote, 9) });
          }
          if (m > 0.05 && hacher(g, i, 11) < 0.16 + 0.12 * rt) cailloux.push({ x: p.x + nx * m * (hacher(g, i, 12) - 0.5) * 1.5, y: p.y + ny * m * (hacher(g, i, 12) - 0.5) * 1.5, r: 0.014 + 0.022 * hacher(g, i, 13) });
        }
        if (s >= t.long) break;
      }
      bandes.push(bande);
    }
  }
  if (!bandes.length) return;
  /** Tous les sentiers dans un seul tracé : chaque morceau tourne dans le même sens, ils se réunissent sans trou ni doublon. */
  const ruban = (couleur: string, a: number, cote: (q: Travers) => readonly [number, number], k = 1, plus = 0, d = 0): void => {
    ctx.beginPath();
    let vide = true;
    const l = (x: number): number => (x > 0.012 ? x * k + plus : 0);
    for (const b of bandes) for (let i = 1; i < b.length; i++) {
      const [u, w] = [b[i - 1]!, b[i]!];
      const [[g0, d0], [g1, d1]] = [cote(u), cote(w)];
      if (g0 + d0 <= 0.012 && g1 + d1 <= 0.012) continue;
      vide = false;
      ctx.moveTo(u.o.x - u.nx * l(g0) + d, u.o.y - u.ny * l(g0) + d);
      ctx.lineTo(w.o.x - w.nx * l(g1) + d, w.o.y - w.ny * l(g1) + d);
      ctx.lineTo(w.o.x + w.nx * l(d1) + d, w.o.y + w.ny * l(d1) + d);
      ctx.lineTo(u.o.x + u.nx * l(d0) + d, u.o.y + u.ny * l(d0) + d);
      ctx.closePath();
    }
    if (vide) return;
    ctx.fillStyle = alpha(couleur, a * force);
    ctx.fill();
  };
  const brins = (liste: readonly Brin[], ton: (k: number) => boolean, couleur: string, a: number, ep: number): void => {
    ctx.beginPath();
    for (const b of liste) {
      if (!ton(b.k)) continue;
      const [c, s] = [Math.cos(b.a) * b.l, Math.sin(b.a) * b.l];
      ctx.moveTo(b.x - c / 2, b.y - s / 2);
      ctx.quadraticCurveTo(b.x - s * 0.18, b.y + c * 0.18, b.x + c / 2, b.y + s / 2);
    }
    ctx.strokeStyle = alpha(couleur, a * force);
    ctx.lineWidth = Math.max(ep, 0.7 / e);
    ctx.stroke();
  };
  ctx.save();
  ctx.lineCap = 'round';
  const [pale, vert] = [saison(o.climat?.poids, PALE), saison(o.climat?.poids, VERT)];
  // 1. Herbe couchée.
  ruban(pale, 0.13, (q) => q.c, 1.15);
  ruban(pale, 0.2, (q) => q.c, 0.82);
  brins(couches, (k) => k < 0.4, melanger(vert, '#22301e', 0.25), 0.42, 0.018);
  brins(couches, (k) => k >= 0.4, pale, 0.62, 0.02);
  // 2. La terre perce.
  ruban('#7a6236', 0.2, (q) => q.s, 1, 0.05);
  ruban('#94724a', 0.42, (q) => q.s);
  ruban('#a5835a', 0.5, (q) => q.s, 0.66);
  // 3. Terre battue : bord creusé à l'ombre en haut à gauche, éclairé en bas à droite, milieu poli par les pas.
  ruban('#5b4a2c', 0.34, (q) => q.t, 1, 0.045);
  ruban('#d9bd86', 0.4, (q) => q.t, 1, 0.012, 0.02);
  ruban('#6f5434', 0.8, (q) => q.t);
  ruban('#a5835a', 1, (q) => q.t, 0.94, 0, 0.016);
  ruban('#c3a274', 0.5, (q) => q.t, 0.52, 0, 0.004);
  if (cailloux.length) for (const [d, c, a] of [[0.006, '#4a3822', 0.6], [0, '#cdb894', 0.9]] as const) {
    ctx.beginPath();
    for (const q of cailloux) {
      ctx.moveTo(q.x + d + q.r, q.y + d);
      ctx.ellipse(q.x + d, q.y + d, q.r, q.r * 0.75, 0, 0, 7);
    }
    ctx.fillStyle = alpha(c, a * force);
    ctx.fill();
  }
  // Les touffes mordent sur la terre : le bord s'effrange.
  brins(touffes, () => true, melanger(vert, '#22301e', 0.35), 0.75, 0.034);
  brins(touffes, (k) => k > 0.3, melanger(vert, pale, 0.3), 0.95, 0.018);
  ctx.restore();
}

/** Les mêmes, en objet de scène, pour une planche ou une maquette. */
export const creerSentiersHerbe = (sentiers: readonly SentierHerbe[], zone: Boite, o: OptionsSentiers = {}): ObjetScene => ({
  couche: 'sol', dessiner: (ctx, env) => dessinerSentiersHerbe(ctx, sentiers, zone, { ...(env.climat && { climat: env.climat }), ...o }),
});
