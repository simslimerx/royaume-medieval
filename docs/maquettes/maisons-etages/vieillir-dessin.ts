import { type Image, batirImage, env } from './etages-dessin';
import type { PlanMaison } from './modele/plan';
import { hacher } from './rendu/alea';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, polyligneEncre, TRAIT, tracer } from './rendu/encre';
import { boite, decaler, ovale, rectangle } from './rendu/formes';
import { creerMaison } from './rendu/maison';
import { materiauMur } from './rendu/maison/murs';
import { PALETTE, alpha, assombrir, eclaircir } from './rendu/palette';
import { creerExterieur } from './rendu/exterieur';
import { fougeres, touffes } from './rendu/nature/outils';
import { herbe, planches, terreBattue } from './rendu/textures';
import { ombreContact } from './rendu/volume';
import { MEUBLES } from './donnees/meubles';
import { ageMeuble, dessinerVieux } from './meubles-vieux';
import { type Sol, lierreMur, plaie, rosette, ternirMur, vieillirSol, vivres } from './decrepit-dessin';

/** MAQUETTE SEULEMENT. Une petite maison qui vieillit, de neuve à ruine, selon la matière de ses murs. Les durées sont des propositions. */
type Ctx = CanvasRenderingContext2D;
export type Matiere = 'torchis' | 'bois' | 'colombages' | 'pierre' | 'marbre';
export const AGES = ['Neuve', 'Patinée', 'Usée', 'Délabrée', 'Ruine'] as const;
/** Années sans aucun soin, de neuve à ruine. */
export const VIES: Record<Matiere, { nom: string; ans: number; toit: string; signes: readonly [string, string, string, string, string]; soin: string; /** Ce que l'on tire de la ruine, un tiers environ. */ recup: string }> = {
  torchis: { nom: 'Torchis', ans: 6, toit: 'chaume', signes: ['L’enduit est lisse.', 'L’enduit ternit.', 'Des fissures, et des plaques qui tombent.', 'Des trous dans les murs : on voit dehors.', 'Il reste des tas de terre et quelques piquets.'], soin: '12 paniers d’argile et 6 bottes de paille', recup: '4 bûches et 8 paniers d’argile' },
  bois: { nom: 'Bois', ans: 10, toit: 'bardeaux', signes: ['Le bois est clair.', 'Le bois grisonne.', 'Des planches se fendent.', 'Des planches manquent, le vent passe.', 'Il reste des poutres couchées.'], soin: '14 bûches et 8 planches', recup: '20 bûches et 9 planches' },
  colombages: { nom: 'Colombage', ans: 14, toit: 'tuiles', signes: ['Les poutres et l’enduit sont nets.', 'L’enduit ternit entre les poutres.', 'L’enduit se fend entre les poutres.', 'L’enduit tombe, les poutres tiennent.', 'Il reste des poutres et de la terre.'], soin: '8 bûches et 8 paniers d’argile', recup: '24 bûches et 6 paniers d’argile' },
  pierre: { nom: 'Pierre', ans: 30, toit: 'tuiles_brunes', signes: ['Les joints sont pleins.', 'La mousse s’installe.', 'Les joints se creusent.', 'Des pierres tombent du haut des murs.', 'Il reste le bas des murs, pris par le lierre.'], soin: '20 pierres et 4 sacs de chaux', recup: '70 pierres et 8 planches' },
  marbre: { nom: 'Marbre', ans: 60, toit: 'tuiles_vernissees', signes: ['Le marbre brille.', 'Le marbre ternit un peu.', 'De fines fentes et du lierre.', 'Des dalles se détachent.', 'Il reste de beaux murs blancs à demi debout.'], soin: '6 dalles de marbre et 4 sacs de chaux', recup: '60 dalles de marbre et 30 pierres' },
};
/** Ce que coûte une réparation : un quart quand elle est patinée, la moitié usée, tout quand elle est délabrée. */
export const REPARER = [0, 0.25, 0.5, 1] as const;
export const JOURS_REPARER = [0, 1, 2, 4] as const;
const partDuSoin = (m: Matiere, part: number): string => VIES[m].soin.replace(/(\d+) (\S+)/g, (_, n: string, mot: string) => { const q = Math.ceil(Number(n) * part); return `${q} ${q < 2 ? mot.replace(/s$/, '') : mot}`; });
export const soinDe = (m: Matiere, age: number): string => partDuSoin(m, REPARER[age] ?? 1);
/** La visite de chaque année, qui empêche la maison de vieillir. */
export const visiteDe = (m: Matiere): string => partDuSoin(m, 1 / 12);
const suivre = (c: Ctx, z: readonly Vec[]): void => { c.beginPath(); z.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); };

/** Un débris de la matière des murs. */
function debris(c: Ctx, m: Matiere, x: number, y: number, r: number, g: number): void {
  const teinte = materiauMur(m).teinte;
  const a = hacher(g, 1) * 6.28;
  const boisson = m === 'bois' || (m === 'colombages' && g % 3 === 0) || (m === 'torchis' && g % 5 === 0);
  c.fillStyle = alpha('#1a1030', 0.3); c.beginPath(); c.ellipse(x + 0.05, y + 0.06, r * 1.15, r * 0.8, a, 0, 7); c.fill();
  if (boisson) { const q = rectangle(x, y, r * 3.6, r * 0.62, a); planches(c, q, { angle: a, teinte: m === 'bois' ? assombrir(teinte, 0.1) : PALETTE.bois, largeur: 0.2, longueur: 3, graine: g, usure: 0.7 }); contourEncre(c, q, { ep: TRAIT.fin, graine: g }); return; }
  if (m === 'pierre' || m === 'marbre') { polygoneEncre(c, rectangle(x, y, r * 1.9, r * 1.3, a), eclaircir(teinte, 0.16 * hacher(g, 2)), { ep: TRAIT.moyen, graine: g }); polygoneEncre(c, rectangle(x - 0.015, y - 0.02, r * 1.3, r * 0.75, a), eclaircir(teinte, 0.3), { ep: TRAIT.detail, graine: g }); return; }
  polygoneEncre(c, ovale(x, y, r, r * 0.75, g, 0.24, 0, 14), m === 'torchis' ? '#b08a5c' : '#d3bd92', { ep: TRAIT.fin, graine: g });
}
const touffe = (c: Ctx, x: number, y: number, r: number, g: number): void => rosette(c, x, y, r * 0.8, g, g % 7 === 0);

/** Les étages tombés les uns sur les autres : pans de plancher, solives, l'échelle couchée, et les meubles d'en haut brisés, sauf si on les a ramassés. */
function effondrer(c: Ctx, m: Matiere, b: { x0: number; y0: number; x1: number; y1: number }, vide: boolean): void {
  const ici = (i: number, k: number): Vec => ({ x: b.x0 + 0.7 + hacher(i, k) * (b.x1 - b.x0 - 1.4), y: b.y0 + 0.6 + hacher(i, k + 1) * (b.y1 - b.y0 - 1.2) });
  for (let i = 0; i < 46; i++) { const p = ici(i, 200); debris(c, m, p.x, p.y, 0.08 + 0.1 * hacher(i, 202), i + 300); }
  for (const [i, [x, y, l, h, a]] of ([[1.35, 1.3, 1.7, 1, 0.35], [3.55, 1.35, 1.9, 0.9, -0.28], [2.3, 2.75, 1.8, 0.95, -0.12], [3.95, 2.75, 1.2, 0.8, 0.6]] as const).entries()) {
    c.save(); c.translate(b.x0 + x, b.y0 + y); c.rotate(a); const n = Math.round(h / 0.17);
    for (const s of [-0.32, 0.3]) { const q = rectangle(s * l, 0, 0.13, h + 0.35); ombreContact(c, q, 0.1, 0.55); planches(c, q, { angle: Math.PI / 2, teinte: assombrir(PALETTE.bois, 0.25), largeur: 0.14, longueur: 3, graine: i, usure: 0.8 }); contourEncre(c, q, { ep: TRAIT.fin, graine: i }); }
    // Chaque planche casse à sa longueur.
    for (let j = 0; j < n; j++) { if (hacher(i, j, 210) < 0.16) continue; const w = l * (0.6 + 0.4 * hacher(i, j, 211)); const q = rectangle((hacher(i, j, 212) - 0.5) * 0.3, (j - (n - 1) / 2) * 0.17, w, 0.15, (hacher(i, j, 213) - 0.5) * 0.09); ombreContact(c, q, 0.06, 0.5); planches(c, q, { angle: 0, teinte: ['#9a7a54', '#8a6c4c', '#a88860'][j % 3]!, largeur: 0.15, longueur: 3, graine: i * 9 + j, usure: 0.8 }); contourEncre(c, q, { ep: TRAIT.fin, graine: j }); }
    c.restore();
  }
  // L'échelle, couchée en travers.
  c.save(); c.translate(b.x0 + 2.75, b.y0 + 1.95); c.rotate(0.95);
  for (let i = 0; i < 7; i++) { const q = rectangle((i - 3) * 0.3, 0, 0.06, 0.42); planches(c, q, { angle: Math.PI / 2, teinte: PALETTE.boisClair, largeur: 0.06, longueur: 1, graine: i }); contourEncre(c, q, { ep: TRAIT.detail, graine: i }); }
  for (const s of [-1, 1]) { const q = rectangle(0, s * 0.2, 2.2, 0.08); ombreContact(c, q, 0.06, 0.5); planches(c, q, { angle: 0, teinte: PALETTE.boisClair, largeur: 0.08, longueur: 3, graine: 4 }); contourEncre(c, q, { ep: TRAIT.fin, graine: 2 }); }
  c.restore();
  if (!vide) for (const [i, [x, y, a]] of ([[1.2, 2.9, 0.5], [4.15, 1.05, -0.7]] as const).entries()) { c.save(); c.translate(b.x0 + x, b.y0 + y); c.rotate(a); const q = rectangle(0, 0, 0.62, 0.95); ombreContact(c, q, 0.1, 0.5); planches(c, q, { angle: Math.PI / 2, teinte: PALETTE.bois, largeur: 0.2, longueur: 2, graine: i, usure: 0.9 }); contourEncre(c, q, { ep: TRAIT.moyen, graine: i }); const d = rectangle(0.03, 0.14, 0.5, 0.55, 0.1); polygoneEncre(c, d, i ? '#7a3a3a' : '#4f6f86', { ep: TRAIT.fin, graine: 3 }); c.restore(); }
  for (let i = 0; i < 18; i++) { const p = ici(i, 220); debris(c, m, p.x, p.y, 0.07 + 0.07 * hacher(i, 222), i + 400); }
}

/** `ouvert` : toit ôté. Une ruine n'a plus de toit. */
export function peindreAgee(plan: PlanMaison, meubles: readonly { type: string; x: number; y: number; angle: number; modele: number }[], m: Matiere, age: number, ouvert: boolean, etat: 'debout' | 'ramassee' | 'deblayee' | 'laissee' = 'debout', sol: Sol = 'terre_battue', etages = false, friche: 1 | 2 | 3 = 3): Image {
  const o = { x: plan.x, y: plan.y };
  const contour = plan.pieces[0]!.contour.map((q) => ({ x: q.x + o.x, y: q.y + o.y }));
  const b = boite(contour);
  const nu: PlanMaison = { id: plan.id, x: plan.x, y: plan.y, angle: 0, graine: plan.graine, toit: VIES[m].toit, pieces: plan.pieces.map(({ id, contour: q }) => ({ id, contour: q, sol, mur: m })), ouvertures: plan.ouvertures.map((x) => x) };
  const ruine = age === 4;
  const dedans = ouvert || ruine;
  const [L, H] = [b.x1 - b.x0, b.y1 - b.y0];
  /** Un point du tour de la maison, `u` de 0 à 1 ; `d` : vers le dehors. */
  const cotes = contour.map((p, i) => { const q = contour[(i + 1) % contour.length]!; const l = Math.hypot(q.x - p.x, q.y - p.y); return { p, l, x: (q.x - p.x) / l, y: (q.y - p.y) / l }; });
  const perimetre = cotes.reduce((s, q) => s + q.l, 0);
  /** `h` : le mur va plutôt d'ouest en est ; `n` : vers le dehors ; `a` : son angle. La forme du bâtiment, quelle qu'elle soit. */
  const tour = (u: number, d = 0): Vec & { h: boolean; n: Vec; a: number } => { let s = (((u % 1) + 1) % 1) * perimetre; let i = 0; while (i < cotes.length - 1 && s > cotes[i]!.l) s -= cotes[i++]!.l; const q = cotes[i]!; const n = { x: q.y, y: -q.x }; return { x: q.p.x + q.x * s + n.x * d, y: q.p.y + q.y * s + n.y * d, h: Math.abs(q.x) >= Math.abs(q.y), n, a: Math.atan2(q.y, q.x) }; };
  const dansMurs = (x: number, y: number): boolean => { let k = false; for (let i = 0, j = contour.length - 1; i < contour.length; j = i++) { const [p, q] = [contour[i]!, contour[j]!]; if (p.y > y !== q.y > y && x < ((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x) k = !k; } return k; };
  const entre = (d: number, f: () => void): void => { c0!.save(); tracer(c0!, decaler(contour, d)); c0!.clip(); f(); c0!.restore(); };
  let c0: Ctx | null = null;
  return batirImage(b, 2.6, (c, scene) => {
    c0 = c;
    if (etat === 'deblayee') {
      // La place nette : la terre tassée, et ce que l'on a mis de côté.
      for (const [d, a] of [[0.95, 0.3], [0.72, 0.6], [0.5, 1]] as const) {
        const z = Array.from({ length: 72 }, (_, i) => { const p = tour(i / 72, d + 0.16 * (hacher(i, 90) - 0.3)); return { x: p.x, y: p.y + (p.y > b.y1 ? 0.35 : 0) }; });
        c.save(); suivre(c, z); c.clip(); c.globalAlpha = a; terreBattue(c, rectangle((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, L + 4, H + 5), { teinte: '#8a6b42', graine: 5 }); c.restore();
      }
      for (let i = 0; i < (etages ? 46 : 26); i++) debris(c, m, b.x0 + 0.9 + (i % 7) * 0.24 + hacher(i, 91) * 0.1, b.y0 + 0.8 + Math.floor(i / 7) * 0.24 + hacher(i, 92) * 0.1, 0.13, i);
      for (let i = 0; i < 6; i++) { const q = rectangle(b.x1 - 1.35, b.y0 + 0.75 + i * 0.2, 1.9, 0.17, (hacher(i, 93) - 0.5) * 0.06); ombreContact(c, q, 0.06, 0.4); planches(c, q, { angle: 0, teinte: PALETTE.bois, largeur: 0.2, longueur: 3, graine: i, usure: 0.6 }); contourEncre(c, q, { ep: TRAIT.fin, graine: i }); }
      return;
    }
    const garde = etat === 'ramassee' || etat === 'laissee' ? [] : meubles;
    // Au pied des murs, dehors : ce qui est tombé, et l'herbe que l'on ne coupe plus.
    const egout = dedans ? 0.35 : 0.72;
    const dehors = (): void => {
      const n = [0, 0, 7, 20, 34][age]!;
      for (let i = 0; i < n; i++) { const p = tour(hacher(i, 21), egout + 0.1 + 0.45 * hacher(i, 22)); debris(c, m, p.x, p.y, 0.1 + 0.1 * hacher(i, 23), i); }
      for (let i = 0; i < [0, 3, 9, 16, 22][age]!; i++) { const p = tour(hacher(i, 31), egout + 0.12 + 0.3 * hacher(i, 32)); touffe(c, p.x, p.y + 0.1, 0.22 + 0.06 * age, i); }
    };
    if (!dedans) {
      scene(creerMaison(nu, { opaciteToit: 1, etatToit: age ? { palier: (['neuf', 'patine', 'vieilli', 'troue'] as const)[age]!, trous: age === 3 ? 3 : 0 } : null }), decaler(contour, 0.5));
      dehors();
      if (age > 1) for (let i = 0; i < (m === 'pierre' || m === 'marbre' ? age * 2 : age - 1); i++) lierreMur(c, tour, 0.07 + i * 0.19, 0.035 + 0.02 * age, age, i, 0.52);
      return;
    }
    if (ruine) { c.save(); c.globalAlpha = 0.9; ombreContact(c, contour, 0.4, 0.5); c.restore(); }
    // Le sol s'use sous les meubles : la pièce d'abord, puis son usure, puis les meubles, puis les murs.
    scene(creerMaison(nu, { opaciteToit: 0, piecesEclairees: [nu.pieces[0]!.id] }), decaler(contour, 0.16));
    const mur = 0.16;
    entre(-mur, () => vieillirSol(c, sol, age, b.x0 + mur, b.y0 + mur, L - 2 * mur, H - 2 * mur));
    if (ruine) entre(0.1, () => { for (const [x, y, l, a] of [[1.9, 1.5, 3, 0.5], [3.4, 2.5, 2.4, -0.7]] as const) { const q = rectangle(o.x + x, o.y + y, l, 0.19, a); ombreContact(c, q, 0.1, 0.5); planches(c, q, { angle: a, teinte: assombrir(PALETTE.bois, 0.15), largeur: 0.25, longueur: 3, graine: 5, usure: 0.8 }); contourEncre(c, q, { ep: TRAIT.moyen, graine: 3 }); } });
    // Chaque meuble a son propre état, selon sa matière.
    for (const [i, x] of garde.entries()) { const f = MEUBLES[x.type]; if (f && dansMurs(x.x + o.x, x.y + o.y) && dansMurs(x.x + o.x + 0.45, x.y + o.y + 0.45)) dessinerVieux(c, x.type, x.x + o.x, x.y + o.y, x.angle, ageMeuble(age), /foyer|atre/.test(x.type) ? ['pierre'] : /paillasse/.test(x.type) ? ['tissu'] : ['bois'], f.l, f.h, { modele: x.modele, graine: i * 7 + 3, eteint: age > 0 }); }
    if (etat === 'debout' && contour.length === 4) vivres(c, b.x0 + 3.75, b.y0 + 3.2, age);
    if (ruine && etages) entre(0.05, () => effondrer(c, m, b, etat !== 'debout'));
    // Les murs : ils ternissent, puis les mêmes plaies s'ouvrent et s'allongent.
    c.save(); tracer(c, decaler(contour, 0.2)); c.clip(); ternirMur(c, m, age, tour); c.restore();
    if (age > 1) for (const [i, u] of [0.1, 0.335, 0.44, 0.585, 0.83, 0.93, 0.2, 0.71].slice(0, [0, 0, 4, 6, 8][age]).entries()) {
      const p = tour(u); const l = [0, 0, 0.5, 0.95, 1.75][age]! * (0.8 + 0.5 * hacher(i, 53)); const degre = age === 2 ? 1 : age === 3 ? (i % 3 === 1 ? 3 : 2) : i % 3 ? 3 : 2;
      c.save(); c.translate(p.x, p.y); c.rotate(p.a); plaie(c, m, l, degre, i + 3, materiauMur(m).teinte); c.restore();
      if (m !== 'torchis') for (let w = 0; w < (age - 1) * 3; w++) { const a = (hacher(i, w, 61) - 0.5) * l * 1.2; const d = (hacher(i, w, 62) < 0.5 ? -1 : 1) * (0.28 + 0.4 * hacher(i, w, 64) * (age / 4)); debris(c, m, p.x + Math.cos(p.a) * a + p.n.x * d, p.y + Math.sin(p.a) * a + p.n.y * d, 0.06 + 0.07 * hacher(i, w, 63), i * 11 + w); }
    }
    dehors();
    if (age > 1 && (m === 'pierre' || m === 'marbre')) for (let i = 0; i < age * 2; i++) lierreMur(c, tour, 0.07 + i * 0.13, 0.025 + 0.018 * age, age, i);
    if (etat === 'laissee') {
      // La friche, avec les vraies plantes du jeu : les herbes d'abord, puis les fougères et les buissons, enfin les arbres.
      const pres = (i: number, k: number, d = 0.5): Vec => ({ x: b.x0 - d + hacher(i, k) * (L + 2 * d), y: b.y0 - d + hacher(i, k + 1) * (H + 2 * d) });
      // Dedans seulement : le tracé des murs et la forme du bâtiment restent lisibles.
      entre(-0.22, () => {
      for (let i = 0; i < [0, 5, 10, 15][friche]!; i++) { const p = pres(i, 300, -0.1); const z = ovale(p.x, p.y, 0.55 + 0.3 * hacher(i, 302), 0.45 + 0.2 * hacher(i, 303), i, 0.25, 0, 26); c.save(); suivre(c, z); c.clip(); c.globalAlpha = 0.8; herbe(c, z, { graine: i, teinte: PALETTE.herbe, fleurs: 0.3 }); c.restore(); }
      const n = [0, 50, 95, 130][friche]!; for (const [k, t] of [[0, undefined], [1, '#8fa64a'], [2, '#5f8f3a']] as const) touffes(c, Array.from({ length: Math.round(n / 3) }, (_, i) => pres(i * 3 + k, 310, -0.1)), 0.15 + 0.035 * friche, k + 7, undefined, t);
      });
      touffes(c, Array.from({ length: friche * 22 }, (_, i) => tour(hacher(i, 330), 0.3 + 0.3 * hacher(i, 331))), 0.16 + 0.03 * friche, 9);
      for (let i = 0; i < 16; i++) lierreMur(c, tour, i / 16, 0.03 + 0.014 * friche, friche + 1, i + 9);
      if (friche > 1) fougeres(c, Array.from({ length: friche * 7 - 5 }, (_, i) => { const p = tour(hacher(i, 320), i % 2 ? -0.42 : 0.42); return { x: p.x, y: p.y, r: 0.24 + 0.14 * hacher(i, 321) }; }), 5);
      type Plant = [des: number, type: string, x: number, y: number, k: number, modele: number];
      const plants: readonly Plant[] = [[1, 'herbes_hautes', 1.1, 3.1, 0.7, 0], [1, 'herbes_hautes', 4.1, 0.9, 0.75, 1], [1, 'marguerites', 2.1, 2.9, 0.6, 0], [1, 'coquelicots', 4.3, 2.3, 0.55, 0], [2, 'herbes_hautes', 2.7, 0.7, 0.8, 2], [2, 'buisson', 0.75, 0.8, 0.6, 1], [2, 'buisson', 4.3, 3.3, 0.6, 2], [2, 'fougere', 1.5, 1.2, 0.75, 0], [2, 'bouleau', 3.3, 1.75, 0.42, 0], [3, 'buisson', 4.35, 1.55, 0.6, 0], [3, 'buisson', 0.75, 3.35, 0.55, 2], [3, 'fougere', 2.2, 3.5, 0.8, 1], [3, 'chene', 1.15, 2.1, 0.3, 0], [3, 'marguerites', 3.9, 3.35, 0.6, 1]];
      const faits = plants.filter((q) => q[0] <= friche && [[-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.3]].every(([u, v]) => dansMurs(o.x + q[2] + u!, o.y + q[3] + v!))).sort((p, q) => (/bouleau|chene/.test(p[1]) ? 1 : 0) - (/bouleau|chene/.test(q[1]) ? 1 : 0) || p[3] - q[3]);
      scene(faits.flatMap(([, type, x, y, k, modele], i) => creerExterieur(type, o.x + x, o.y + y, 0, { modele, graine: 11 + i, echelle: type === 'bouleau' && friche === 3 ? 0.52 : k })), decaler(contour, 2));
    }
    void env;
  });
}
