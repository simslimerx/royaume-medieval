import { type Image, batirImage, env } from './etages-dessin';
import type { PlanMaison } from './modele/plan';
import { hacher } from './rendu/alea';
import type { ObjetScene, Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, polyligneEncre, TRAIT, tracer } from './rendu/encre';
import { boite, decaler, ovale, rectangle } from './rendu/formes';
import { creerMaison } from './rendu/maison';
import { materiauMur } from './rendu/maison/murs';
import { creerMeuble } from './rendu/meubles';
import { PALETTE, alpha, assombrir, eclaircir } from './rendu/palette';
import { herbe, planches, terreBattue } from './rendu/textures';
import { ombreContact } from './rendu/volume';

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
function touffe(c: Ctx, x: number, y: number, r: number, g: number): void {
  for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.3 + (hacher(g, i) - 0.5) * 0.3; const l = r * (0.7 + 0.5 * hacher(g, i, 2)); polyligneEncre(c, [{ x, y }, { x: x + Math.cos(a) * l * 0.6, y: y + Math.sin(a) * l * 0.7 }, { x: x + Math.cos(a) * l, y: y + Math.sin(a) * l * 0.9 }], { couleur: i % 3 ? PALETTE.herbeFoncee : PALETTE.herbeClaire, ep: 0.035, graine: g + i }); }
}
function lierre(c: Ctx, x: number, y: number, r: number, g: number): void {
  for (let i = 0; i < 22; i++) { const a = hacher(g, i) * 6.28; const d = r * Math.sqrt(hacher(g, i, 3)); polygoneEncre(c, ovale(x + Math.cos(a) * d * 1.3, y + Math.sin(a) * d * 0.7, 0.085, 0.065, i, 0.18, 0, 9), [PALETTE.herbeFoncee, '#4f7a32', '#6a9440'][i % 3]!, { ep: TRAIT.detail, graine: i }); }
}

/** `ouvert` : toit ôté. Une ruine n'a plus de toit. */
export function peindreAgee(plan: PlanMaison, meubles: readonly { type: string; x: number; y: number; angle: number; modele: number }[], m: Matiere, age: number, ouvert: boolean, etat: 'debout' | 'ramassee' | 'deblayee' | 'laissee' = 'debout'): Image {
  const o = { x: plan.x, y: plan.y };
  const contour = plan.pieces[0]!.contour.map((q) => ({ x: q.x + o.x, y: q.y + o.y }));
  const b = boite(contour);
  const nu: PlanMaison = { id: plan.id, x: plan.x, y: plan.y, angle: 0, graine: plan.graine, toit: VIES[m].toit, pieces: plan.pieces.map(({ id, contour: q }) => ({ id, contour: q, sol: 'terre_battue', mur: m })), ouvertures: plan.ouvertures.map((x) => x) };
  const ruine = age === 4;
  const dedans = ouvert || ruine;
  const [L, H] = [b.x1 - b.x0, b.y1 - b.y0];
  /** Un point du tour de la maison, `u` de 0 à 1 ; `d` : vers le dehors. */
  const tour = (u: number, d = 0): Vec & { h: boolean } => { const s = ((u % 1) + 1) % 1 * 2 * (L + H); if (s < L) return { x: b.x0 + s, y: b.y0 - d, h: true }; if (s < L + H) return { x: b.x1 + d, y: b.y0 + s - L, h: false }; if (s < 2 * L + H) return { x: b.x1 - (s - L - H), y: b.y1 + d, h: true }; return { x: b.x0 - d, y: b.y1 - (s - 2 * L - H), h: false }; };
  return batirImage(b, 2.6, (c, scene) => {
    if (etat === 'deblayee') {
      // La place nette : la terre tassée, et ce que l'on a mis de côté.
      for (const [d, a] of [[0.95, 0.3], [0.72, 0.6], [0.5, 1]] as const) {
        const z = Array.from({ length: 72 }, (_, i) => { const p = tour(i / 72, d + 0.16 * (hacher(i, 90) - 0.3)); return { x: p.x, y: p.y + (p.y > b.y1 ? 0.35 : 0) }; });
        c.save(); suivre(c, z); c.clip(); c.globalAlpha = a; terreBattue(c, rectangle((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, L + 4, H + 5), { teinte: '#8a6b42', graine: 5 }); c.restore();
      }
      for (let i = 0; i < 26; i++) debris(c, m, b.x0 + 0.9 + (i % 7) * 0.24 + hacher(i, 91) * 0.1, b.y0 + 0.8 + Math.floor(i / 7) * 0.24 + hacher(i, 92) * 0.1, 0.13, i);
      for (let i = 0; i < 6; i++) { const q = rectangle(b.x1 - 1.35, b.y0 + 0.75 + i * 0.2, 1.9, 0.17, (hacher(i, 93) - 0.5) * 0.06); ombreContact(c, q, 0.06, 0.4); planches(c, q, { angle: 0, teinte: PALETTE.bois, largeur: 0.2, longueur: 3, graine: i, usure: 0.6 }); contourEncre(c, q, { ep: TRAIT.fin, graine: i }); }
      return;
    }
    const objets: ObjetScene[] = (etat === 'ramassee' || etat === 'laissee' ? [] : meubles).flatMap((x, i) => creerMeuble(x.type, x.x, x.y, x.angle, { modele: x.modele, graine: i * 7 + 3, ...(age > 2 && /foyer|atre/.test(x.type) && { feu: 'vide' as const }) }));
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
      if (age > 1) for (let i = 0; i < (m === 'pierre' || m === 'marbre' ? age * 2 : age - 1); i++) { const p = tour(0.07 + i * 0.19, 0.3); lierre(c, p.x, p.y, 0.3 + 0.1 * age, i); }
      return;
    }
    if (ruine) { c.save(); c.globalAlpha = 0.9; ombreContact(c, contour, 0.4, 0.5); c.restore(); }
    scene([...creerMaison(nu, { opaciteToit: 0, piecesEclairees: [nu.pieces[0]!.id], meubles: { [nu.pieces[0]!.id]: objets } })], decaler(contour, 0.16));
    // L'usure des murs : elle ternit, se tache de mousse, se fend.
    c.save(); tracer(c, decaler(contour, 0.16)); c.clip();
    for (let i = 0; i < age * 16; i++) { const p = tour(hacher(i, 41), (hacher(i, 42) - 0.5) * 0.22); const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 0.3); g.addColorStop(0, alpha(i % 3 ? '#3a2c20' : PALETTE.mousse, 0.2 + 0.07 * age)); g.addColorStop(1, alpha('#3a2c20', 0)); c.fillStyle = g; c.fillRect(p.x - 0.3, p.y - 0.3, 0.6, 0.6); }
    c.restore();
    if (age > 1) for (let i = 0; i < age * 9; i++) { const u = hacher(i, 51); const [p, q] = [tour(u, 0.15), tour(u + 0.006, -0.14)]; const k = tour(u + (hacher(i, 52) - 0.5) * 0.016, 0); polyligneEncre(c, [p, k, q], { couleur: '#1d120c', ep: 0.045, graine: i }); }
    if (age === 3 || ruine) {
      // Les brèches : le mur n'y est plus, la terre du dehors entre.
      const larges = ruine ? [[0.03, 2.1], [0.19, 1.9], [0.34, 2.4], [0.5, 1.5], [0.63, 2.2], [0.79, 2], [0.92, 1.7]] : [[0.12, 0.95], [0.41, 1.2], [0.86, 0.9]];
      for (const [i, [u, l]] of larges.entries()) {
        const p = tour(u!); const z = ovale(p.x, p.y, p.h ? l! / 2 : 0.27, p.h ? 0.27 : l! / 2, i + 2, 0.13, 0, 26);
        c.save(); suivre(c, z); c.clip(); terreBattue(c, rectangle(p.x, p.y, 3, 3), { teinte: '#7d6a3f', graine: i }); c.restore();
        contourEncre(c, z, { ep: TRAIT.fin, graine: i });
        for (let w = 0; w < (ruine ? 9 : 6); w++) { const a = hacher(i, w, 61) - 0.5; const d = (hacher(i, w, 62) - 0.35) * 1.1; debris(c, m, p.x + (p.h ? a * l! : d * (p.x < b.x0 + 1 ? 1 : -1)), p.y + (p.h ? d * (p.y < b.y0 + 1 ? 1 : -1) : a * l!), 0.1 + 0.1 * hacher(i, w, 63), i * 11 + w); }
      }
    }
    if (ruine) {
      // L'herbe a gagné le sol, et les poutres du toit sont couchées dedans.
      c.save(); tracer(c, decaler(contour, -0.15)); c.clip();
      for (let i = 0; i < 7; i++) { const z = ovale(b.x0 + 0.7 + hacher(i, 71) * (L - 1.4), b.y0 + 0.6 + hacher(i, 72) * (H - 1.2), 0.75, 0.5, i, 0.25, 0, 24); c.save(); suivre(c, z); c.clip(); c.globalAlpha = 0.85; herbe(c, z, { graine: i, teinte: PALETTE.herbe }); c.restore(); }
      c.restore();
      for (const [x, y, l, a] of [[1.9, 1.6, 3.2, 0.5], [3.3, 2.4, 2.9, -0.7], [2.5, 3, 2.3, 0.12]] as const) { const q = rectangle(o.x + x, o.y + y, l, 0.19, a); ombreContact(c, q, 0.1, 0.5); planches(c, q, { angle: a, teinte: assombrir(PALETTE.bois, 0.15), largeur: 0.25, longueur: 3, graine: 5, usure: 0.8 }); contourEncre(c, q, { ep: TRAIT.moyen, graine: 3 }); }
      for (let i = 0; i < 14; i++) touffe(c, b.x0 + 0.5 + hacher(i, 81) * (L - 1), b.y0 + 0.6 + hacher(i, 82) * (H - 1), 0.26, i + 40);
    }
    dehors();
    if (age > 1 && (m === 'pierre' || m === 'marbre')) for (let i = 0; i < age * 2; i++) { const p = tour(0.07 + i * 0.13); lierre(c, p.x, p.y, 0.24 + 0.08 * age, i); }
    if (etat === 'laissee') {
      // Dix ans plus tard : l'herbe, le lierre et un jeune arbre.
      for (let i = 0; i < 60; i++) touffe(c, b.x0 - 0.4 + hacher(i, 95) * (L + 0.8), b.y0 - 0.2 + hacher(i, 96) * (H + 0.6), 0.3, i + 70);
      for (let i = 0; i < 16; i++) { const p = tour(i / 16); lierre(c, p.x, p.y, 0.48, i + 9); }
      const a = { x: b.x0 + 3.4, y: b.y0 + 1.5 }; c.fillStyle = alpha('#1a1030', 0.3); c.beginPath(); c.ellipse(a.x + 0.2, a.y + 0.3, 0.85, 0.75, 0, 0, 7); c.fill();
      for (let i = 0; i < 90; i++) { const w = hacher(i, 97) * 6.28; const d = 0.78 * Math.sqrt(hacher(i, 98)); polygoneEncre(c, ovale(a.x + Math.cos(w) * d, a.y + Math.sin(w) * d, 0.14, 0.11, i, 0.15, 0, 9), ['#4c8a2c', '#69a83a', '#86c04c'][i % 3]!, { ep: TRAIT.detail, graine: i }); }
    }
    void env;
  });
}
