import { type PlanMaison, segmentsMur } from '../../modele/plan';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, polygoneEncre } from '../encre';
import { creerExterieur } from '../exterieur';
import { type Boite, aire, boite, ovale, rectangle } from '../formes';
import { fougeres, touffes } from '../nature/outils';
import { PALETTE, assombrir } from '../palette';
import { herbe, planches } from '../textures';
import { ombreContact, placer } from '../volume';
import { type PanUse, debris, lierres, tourDe } from './decrepit';
import { epaisseurDe } from './murs';
import { creerMaison } from './index';

/**
 * Une maison tombée, vue d'en haut. Elle garde le tracé de ses murs, quelle que soit sa forme, même après dix ans de friche. La friche se peint avec les
 * plantes du jeu : les herbes et le lierre d'abord, puis les fougères et les buissons, enfin un bouleau et un jeune chêne.
 */
type Ctx = CanvasRenderingContext2D;
export interface OptionsRuine {
  /** 0 fraîche, 1 deux ans, 2 cinq ans, 3 dix ans. */
  friche?: 0 | 1 | 2 | 3;
  /** Ses étages sont tombés avec elle. */
  hauts?: boolean;
  /** Tout ce qu'on pouvait y reprendre est parti. */
  vide?: boolean;
}
const poutre = (c: Ctx, x: number, y: number, l: number, e: number, a: number, teinte: string, g: number, ombre = 0.08, trait: number = TRAIT.fin): void => {
  const q = rectangle(x, y, l, e, a);
  ombreContact(c, q, ombre, 0.5);
  planches(c, q, { angle: a, teinte, largeur: e + 0.03, longueur: 3, graine: g, usure: 0.8 });
  contourEncre(c, q, { ep: trait, graine: g });
};
/** Les étages tombés les uns sur les autres : pans de plancher, solives, l'échelle couchée, et les meubles d'en haut brisés, sauf si on les a ramassés. */
function effondrer(c: Ctx, mur: string, ici: (i: number, k: number) => Vec | null, n: number, g: number, vide: boolean): void {
  for (let i = 0; i < 46 * n; i++) { const p = ici(i, 200); if (p) debris(c, mur, p.x, p.y, 0.08 + 0.1 * hacher(g, i, 202), i + 300); }
  for (let i = 0; i < Math.max(2, Math.round(4 * n)); i++) {
    const p = ici(i, 230);
    if (!p) continue;
    const [l, h] = [1.2 + 0.7 * hacher(g, i, 232), 0.8 + 0.25 * hacher(g, i, 233)];
    c.save();
    c.translate(p.x, p.y);
    c.rotate((hacher(g, i, 234) - 0.5) * 1.3);
    const rangs = Math.round(h / 0.17);
    for (const s of [-0.32, 0.3]) poutre(c, s * l, 0, h + 0.35, 0.13, Math.PI / 2, assombrir(PALETTE.bois, 0.25), i, 0.1);
    // Chaque planche casse à sa longueur.
    for (let j = 0; j < rangs; j++) if (hacher(g, i, j, 210) >= 0.16) poutre(c, (hacher(g, i, j, 212) - 0.5) * 0.3, (j - (rangs - 1) / 2) * 0.17, l * (0.6 + 0.4 * hacher(g, i, j, 211)), 0.15, (hacher(g, i, j, 213) - 0.5) * 0.09, ['#9a7a54', '#8a6c4c', '#a88860'][j % 3]!, i * 9 + j, 0.06);
    c.restore();
  }
  const la = ici(3, 240);
  if (la) {
    c.save();
    c.translate(la.x, la.y);
    c.rotate(0.95);
    for (let i = 0; i < 7; i++) poutre(c, (i - 3) * 0.3, 0, 0.42, 0.06, Math.PI / 2, PALETTE.boisClair, i, 0.03, TRAIT.detail);
    for (const s of [-1, 1]) poutre(c, 0, s * 0.2, 2.2, 0.08, 0, PALETTE.boisClair, 4, 0.06);
    c.restore();
  }
  if (!vide) for (let i = 0; i < 2; i++) { const p = ici(i, 250); if (p) paillasse(c, p, hacher(g, i, 252) * 3, i); }
  for (let i = 0; i < 18 * n; i++) { const p = ici(i, 220); if (p) debris(c, mur, p.x, p.y, 0.07 + 0.07 * hacher(g, i, 222), i + 400); }
}
/** Ce qui reste d'un lit ou d'un coffre sous les débris : de quoi voir qu'il y a quelque chose à reprendre. */
function paillasse(c: Ctx, p: Vec, a: number, i: number): void {
  c.save();
  c.translate(p.x, p.y);
  c.rotate(a);
  poutre(c, 0, 0, 0.95, 0.62, Math.PI / 2, PALETTE.bois, i, 0.1, TRAIT.moyen);
  polygoneEncre(c, rectangle(0.03, 0.14, 0.5, 0.55, 0.1), i % 2 ? '#7a3a3a' : '#4f6f86', { ep: TRAIT.fin, graine: 3 });
  c.restore();
}
/** Ce qui pousse : à partir de quelle friche, quoi, et à quelle taille. */
const PLANTES: readonly (readonly [des: number, type: string, echelle: number, modele: number])[] = [
  [1, 'herbes_hautes', 0.7, 0], [1, 'herbes_hautes', 0.75, 1], [1, 'marguerites', 0.6, 0], [1, 'coquelicots', 0.55, 0], [2, 'herbes_hautes', 0.8, 2], [2, 'buisson', 0.6, 1], [2, 'buisson', 0.6, 2], [2, 'fougere', 0.75, 0], [2, 'bouleau', 0.42, 0],
  [3, 'buisson', 0.6, 0], [3, 'buisson', 0.55, 2], [3, 'fougere', 0.8, 1], [3, 'chene', 0.3, 0], [3, 'marguerites', 0.6, 1],
];
export function pansDuDehors(plan: PlanMaison): PanUse[] {
  return segmentsMur(plan).filter((s) => s.type === 'exterieur' && !s.genre).map((s) => ({ a: s.a, b: s.b, n: s.normale, mur: s.mur, epaisseur: epaisseurDe(s), ouvertures: [] }));
}
/** La ruine, à la place de la maison. `plan` : ses murs d'avant. */
export function creerRuine(plan: PlanMaison, { friche = 0, hauts = false, vide = false }: OptionsRuine = {}): ObjetScene[] {
  // Ni porte ni fenêtre ne tient encore : leurs trous se perdent dans les murs tombés.
  const nue: PlanMaison = { ...plan, ouvertures: [] };
  const g = plan.graine % 9973;
  const pans = pansDuDehors(nue);
  const { tour } = tourDe(pans);
  const b: Boite = boite(nue.pieces.flatMap((p) => p.contour));
  const [L, H] = [b.x1 - b.x0, b.y1 - b.y0];
  const n = Math.max(0.5, Math.min(4, nue.pieces.reduce((s, p) => s + Math.abs(aire(p.contour)), 0) / 20));
  const mur = pans[0]?.mur ?? 'bois';
  const dedans = (p: Vec, marge = 0): boolean => [[0, 0], [marge, 0], [-marge, 0], [0, marge], [0, -marge]].every(([u, v]) => nue.pieces.some((x) => dansConvexe(x.contour, { x: p.x + u!, y: p.y + v! })));
  /** Un point tiré au hasard dans les murs ; null : il tombe dehors. */
  const ici = (i: number, k: number, marge = 0.35): Vec | null => { for (let t = 0; t < 4; t++) { const p = { x: b.x0 + hacher(g, i, k, t) * L, y: b.y0 + hacher(g, i, k + 1, t) * H }; if (dedans(p, marge)) return p; } return null; };
  const entre = (c: Ctx, f: () => void): void => { c.save(); c.beginPath(); for (const p of nue.pieces) ajouter(c, p.contour); c.clip(); f(); c.restore(); };
  const maison = creerMaison({ ...nue, x: 0, y: 0, angle: 0 }, { opaciteToit: 0, vantaux: false, etatToit: { palier: 'neuf', murs: 4 } });
  const sous: ObjetScene = {
    couche: 'tapis',
    dessiner(c) {
      entre(c, () => {
        for (let i = 0; i < Math.round(2 * Math.max(1, n)); i++) { const p = ici(i, 260, 0.6); if (p) poutre(c, p.x, p.y, 2.2 + 0.8 * hacher(g, i, 262), 0.19, (i % 2 ? -0.7 : 0.5) + 0.4 * (hacher(g, i, 263) - 0.5), assombrir(PALETTE.bois, 0.15), i, 0.1, TRAIT.moyen); }
        if (hauts) effondrer(c, mur, ici, n, g, vide);
        else if (!vide) { const p = ici(1, 250, 0.5); if (p) paillasse(c, p, 0.6, 1); }
      });
      if (!friche) return;
      // Dedans seulement : le tracé des murs et la forme du bâtiment restent lisibles.
      entre(c, () => {
        for (let i = 0; i < [0, 5, 10, 15][friche]! * n; i++) {
          const p = ici(i, 300, 0);
          if (!p) continue;
          const z = ovale(p.x, p.y, 0.55 + 0.3 * hacher(g, i, 302), 0.45 + 0.2 * hacher(g, i, 303), i, 0.25, 0, 26);
          c.save(); c.beginPath(); ajouter(c, z); c.clip(); c.globalAlpha = 0.8; herbe(c, z, { graine: i, teinte: PALETTE.herbe, fleurs: 0.3 }); c.restore();
        }
        const brins = Math.round([0, 50, 95, 130][friche]! * n);
        for (const [k, t] of [[0, undefined], [1, '#8fa64a'], [2, '#5f8f3a']] as const) touffes(c, Array.from({ length: Math.round(brins / 3) }, (_, i) => ici(i * 3 + k, 310, 0.15)).filter((p) => p !== null), 0.15 + 0.035 * friche, k + 7, undefined, t);
      });
    },
  };
  const verdure: ObjetScene = {
    couche: 'mur',
    dessiner(c) {
      const k = pans.reduce((s, p) => s + Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y), 0) / 18;
      touffes(c, Array.from({ length: Math.round(friche * 22 * k) }, (_, i) => tour(hacher(g, i, 330), 0.3 + 0.3 * hacher(g, i, 331))), 0.16 + 0.03 * friche, 9);
      for (let tourne = 0; tourne < friche; tourne++) lierres(c, pans.map((p) => ({ ...p, mur: 'pierre' })), 4, g + tourne * 37, 0.17);
      if (friche > 1) fougeres(c, Array.from({ length: Math.round((friche * 7 - 5) * k) }, (_, i) => { const p = tour(hacher(g, i, 320), i % 2 ? -0.42 : 0.42); return { x: p.x, y: p.y, r: 0.24 + 0.14 * hacher(g, i, 321) }; }), 5);
    },
  };
  const plantes = PLANTES.flatMap(([des, type, k, modele], i) => {
    const p = des <= friche ? ici(i, 340, 0.45) : null;
    return p ? [{ p, type, modele, i, k: type === 'bouleau' && friche === 3 ? 0.52 : k }] : [];
  }).sort((x, y) => Number(/bouleau|chene/.test(x.type)) - Number(/bouleau|chene/.test(y.type)) || x.p.y - y.p.y)
    .flatMap(({ p, type, modele, i, k }) => creerExterieur(type, p.x, p.y, 0, { modele, graine: 11 + i, echelle: k }));
  const de = (couche: string): ObjetScene[] => maison.filter((o) => o.couche === couche);
  return [...de('plancher'), sous, ...de('mur'), ...(friche ? [verdure, ...plantes] : [])].map((o) => placer(o, plan.x, plan.y, plan.angle));
}
const dansConvexe = (c: readonly Vec[], p: Vec): boolean => { const s = Math.sign(aire(c)); return c.every((a, i) => { const q = c[(i + 1) % c.length]!; return s * ((q.x - a.x) * (p.y - a.y) - (q.y - a.y) * (p.x - a.x)) > 0; }); };
