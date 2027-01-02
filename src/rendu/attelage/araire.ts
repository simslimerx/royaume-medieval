import { BOIS_NEUF, CORDE, bout, objet, perche } from '../chantiers/outils';
import { bruit2, hacher } from '../alea';
import type { ObjetScene } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { courbe, ovale, rectangle } from '../formes';
import { filet, rondin } from '../meubles/outils';
import { corde } from '../mobilier/outils';
import { neigeDe } from '../nature/outils';
import { ATTACHES } from '../personnages/poses';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { biseau, ombreContact, ombreSuspendue, ombreVolume } from '../volume';
import { type EspeceBete, REPERES } from './betes';
import { type Ctx, v } from './pinceaux';

/**
 * L'araire : un crochet de bois ferré qui fend la terre sans la retourner. Avant vers +x, l'origine à la pointe du soc, là où la terre
 * s'ouvre. Le laboureur le tient par le mancheron, derrière.
 */
export interface OptionsAraire {
  temps?: number;
  /** Mètres parcourus : fait rouler les mottes. Absent : tiré de `temps`, à 0,8 m/s. */
  chemin?: number;
  /** Longueur du sillon frais (m), 0 à 3. 2 si absent. */
  sillon?: number;
  /** Bête attelée : règle la longueur des traits. L'âne si absent. */
  bete?: EspeceBete;
}
/** Vitesse de labour de référence (m/s). */
export const VITESSE_LABOUR = 0.8;
/** Centre de la bête devant le soc. */
export const BETE_ARAIRE = { ane: 2.75, cheval: 2.98 } as const;
/** Bout des deux mancherons, derrière le soc. */
const X_POIGNEES = -0.98;
/** Le laboureur (pose `labourer_araire`) : ses mains tombent sur les poignées. */
export const PLACE_LABOUREUR = { x: X_POIGNEES - ATTACHES.mancherons.x, y: 0, angle: 0 } as const;
export const EMPRISE_ARAIRE = { x0: -3.1, y0: -0.6, x1: 2.3, y1: 0.6 } as const;

const PALONNIER = 1.55;

function corpsAraire(ctx: Ctx, g: number, traits: number | null): void {
  const bois = varierDe('#8f6239', hacher(g, 1), hacher(g, 2), 0.12);
  // Cep : la semelle qui glisse au fond du sillon, et son soc de fer.
  rondin(ctx, -0.26, 0, 0.62, 0.13, assombrir(bois, 0.18), { graine: g });
  const soc = v([[0.05, 0], [-0.1, -0.075], [-0.24, -0.06], [-0.24, 0.06], [-0.1, 0.075]]);
  ombreContact(ctx, soc, 0.05, 0.5);
  remplir(ctx, soc, '#8d8a8c');
  biseau(ctx, soc, 0.025, 1);
  contourEncre(ctx, soc, { ep: 0.024, graine: g });
  // Oreilles : deux chevilles qui écartent la terre.
  for (const s of [-1, 1]) perche(ctx, v([[-0.2, s * 0.05], [-0.38, s * 0.2]]), 0.05, eclaircir(bois, 0.1));
  // Age courbe, d'un seul brin, jusqu'au palonnier.
  const age = courbe(v([[-0.42, 0.005], [-0.1, -0.02], [0.45, 0.015], [1, 0], [PALONNIER, 0]]), 7);
  filet(ctx, age.map((p) => ({ x: p.x + 0.03, y: p.y + 0.06 })), alpha(PALETTE.fondOmbre, 0.3), 0.1);
  perche(ctx, age, 0.085, bois);
  for (const x of [0.12, 0.2]) filet(ctx, v([[x, -0.055], [x + 0.01, 0.055]]), CORDE, 0.024);
  // Deux mancherons, tenus par une traverse ; leurs poignées sont à la mesure du laboureur.
  const w = ATTACHES.mancherons.y;
  rondin(ctx, -0.72, 0, 0.26, 0.05, eclaircir(bois, 0.16), { angle: Math.PI / 2, graine: g + 3 });
  for (const s of [-1, 1]) {
    perche(ctx, courbe(v([[-0.4, s * 0.02], [-0.6, s * w * 0.42], [-0.8, s * w * 0.88], [X_POIGNEES - 0.07, s * w]]), 6), 0.06, eclaircir(bois, 0.08));
    bout(ctx, X_POIGNEES - 0.07, s * w, 0.034, BOIS_NEUF, g + s);
  }
  bout(ctx, -0.42, 0, 0.055, BOIS_NEUF, g + 4);
  if (traits === null) return;
  rondin(ctx, PALONNIER, 0, 0.56, 0.065, eclaircir(bois, 0.18), { angle: Math.PI / 2, graine: g + 5 });
  for (const s of [-1, 1]) {
    const t = v([[PALONNIER, s * 0.24], [traits, s * 0.22]]);
    filet(ctx, t, PALETTE.encre, 0.036);
    filet(ctx, t, '#6b4028', 0.02);
  }
}

/** Sillon ouvert et ses deux bourrelets de mottes fraîches. Les mottes sont fixées au sol : elles défilent avec `chemin`. */
function sillon(ctx: Ctx, l: number, chemin: number, g: number, neige: number): void {
  const n = 14;
  const bord = (s: number, w: number): { x: number; y: number }[] => Array.from({ length: n + 1 }, (_, i) => {
    const x = -0.02 - (l * i) / n;
    return { x, y: s * w * Math.min(1, (i + 0.4) / 4) * (1 - 0.45 * (i / n) ** 2) * (0.8 + 0.5 * bruit2((x + chemin) * 3, s, g)) };
  });
  const forme = (w: number) => [...bord(-1, w), ...bord(1, w).reverse()];
  const fondu = (c: string, a: number): CanvasGradient => {
    const d = ctx.createLinearGradient(-l, 0, -l * 0.35, 0);
    d.addColorStop(0, alpha(c, 0));
    d.addColorStop(1, alpha(c, a));
    return d;
  };
  for (const [w, c, a] of [[0.3, '#8a6440', 0.55], [0.22, '#6d4b31', 0.8], [0.085, '#38241c', 0.9]] as const) {
    ctx.beginPath();
    forme(w).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = fondu(c, a);
    ctx.fill();
  }
  const pas = 0.085;
  const k0 = Math.ceil((chemin - l) / pas);
  for (let k = k0; k * pas < chemin - 0.06; k++) for (const s of [-1, 1]) {
    const x = k * pas - chemin + (hacher(g, k, s, 1) - 0.5) * 0.07;
    // Elles roulent de la pointe vers le bord, puis se tassent au loin.
    const sort = Math.min(1, -x / 0.35);
    const reste = Math.min(1, (x + l) / (l * 0.3));
    const r = (0.03 + 0.04 * hacher(g, k, s, 2)) * (0.5 + 0.5 * sort) * reste;
    if (r < 0.012) continue;
    const y = s * (0.05 + sort * (0.09 + 0.1 * hacher(g, k, s, 3)));
    const f = ovale(x, y, r, r * 0.8, g + k, 0.16, hacher(g, k, s, 4) * 3, 8);
    remplir(ctx, f, varierDe(neige > 0.4 ? '#8f7456' : '#7d5a3a', hacher(g, k, s, 5), hacher(g, k, s, 6), 0.22));
    contourEncre(ctx, f, { ep: 0.013, graine: k });
    filet(ctx, v([[x - r * 0.5, y - r * 0.25], [x - r * 0.05, y - r * 0.5]]), alpha('#d0a878', 0.75), 0.012);
  }
}

/** L'araire au travail : le sillon (sol), puis l'araire et ses traits. La bête se place à `BETE_ARAIRE[bete]`, état `araire`. */
export function creerAraire(graine: number, o: OptionsAraire = {}): ObjetScene[] {
  const chemin = o.chemin ?? (o.temps ?? 0) * VITESSE_LABOUR;
  const l = Math.max(0, Math.min(3, o.sillon ?? 2));
  const bete = o.bete ?? 'ane';
  const traits = BETE_ARAIRE[bete] + REPERES[bete].croupe + 0.06;
  // Il tressaute dans la terre.
  const [y, a] = [0.012 * Math.sin(chemin * 9), 0.018 * Math.sin(chemin * 5.3)];
  const res: ObjetScene[] = l > 0.05 ? [{ couche: 'sol', dessiner: (ctx, env) => sillon(ctx, l, chemin, graine, neigeDe(env.climat)) }] : [];
  return [...res, {
    couche: 'exterieurBas',
    dessiner(ctx) {
      ctx.save();
      ctx.translate(0, y);
      ctx.rotate(a);
      corpsAraire(ctx, graine, traits);
      ctx.restore();
    },
    dessinerOmbre(ctx, env) {
      ombreSuspendue(ctx, rectangle(0.75, 0, 1.6, 0.08), 0.35, env);
      ombreSuspendue(ctx, rectangle(-0.7, 0, 0.6, 0.06), 0.6, env);
      for (const s of [-1, 1]) ombreSuspendue(ctx, rectangle(-0.88, s * ATTACHES.mancherons.y, 0.34, 0.05), 0.85, env);
    },
  }];
}

/** L'araire dételé, couché dans l'herbe avec sa corde. Fixe : une image suffit. */
export function creerAraireAuRepos(graine: number): ObjetScene[] {
  return [objet('exterieurBas', (ctx) => {
    ctx.save();
    ctx.translate(-0.28, 0);
    corpsAraire(ctx, graine, null);
    ctx.restore();
    for (let k = 0; k < 3; k++) corde(ctx, courbe([...ovale(0.62, 0.3, 0.17 - k * 0.035, 0.14 - k * 0.03, graine + k, 0.06, k, 14), { x: 0.79 - k * 0.035, y: 0.3 }], 3), 0.03);
  }, {
    emprise: { x0: -1.5, y0: -0.5, x1: 1.5, y1: 0.7 }, graine, neige: { force: 0.8 },
    ombre(ctx, env) {
      ombreVolume(ctx, rectangle(0.45, 0, 1.7, 0.08), 0.12, env);
      ombreVolume(ctx, rectangle(-0.55, 0, 0.6, 0.1), 0.2, env);
      for (const s of [-1, 1]) ombreVolume(ctx, rectangle(-1.16, s * ATTACHES.mancherons.y, 0.34, 0.05), 0.3, env);
    },
  })];
}
