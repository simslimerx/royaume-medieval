import type { Vec } from '../contrat';
import { contourEncre, petitsTraits, remplir } from '../encre';
import { ovale, rectangle } from '../formes';
import { bords, brins, ferrure, latte, plateau, rondin } from '../meubles/outils';
import { PALETTE, eclaircir } from '../palette';
import { bardeaux, paille } from '../textures';
import { eclairerPan, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { tasDeFoin } from './marchandises';
import { type Ctx, bloc, bosse, objet, ombreEntre } from './outils';
import type { DessinPose } from './registre';

/**
 * Le poulailler et la mangeoire : trait pour trait ceux de la planche approuvée (`docs/croquis-chapitre-5/03-elevage-chasse-batiments.jpg`). Le poulailler
 * s'ouvre comme une maison : toit ôté, on voit les nids, les œufs qui attendent et les perchoirs. Les volailles qui y dorment sont au moteur.
 */
const P = (x: number, y: number): Vec => ({ x, y });
const R = rectangle;
const BOIS = '#97683f';

/** Toit à deux pans de bardeaux, faîte le long de x. */
function toitBardeaux(c: Ctx, l: number, h: number, g: number, teinte: string = PALETTE.toitBardeau, usure = 0.4): void {
  for (const s of [-1, 1]) { const f = [P(-l / 2, 0), P(l / 2, 0), P(l / 2, (s * h) / 2), P(-l / 2, (s * h) / 2)]; bardeaux(c, f, { angle: (s * Math.PI) / 2, teinte, graine: g + s, rang: 0.2, largeur: 0.16, usure }); eclairerPan(c, f, (s * Math.PI) / 2, 0.45); contourEncre(c, f, { ep: 0.042, graine: g + s }); }
  latte(c, 0, 0, l + 0.06, 0.12, eclaircir(teinte, 0.24), { graine: g, ep: 0.03, relief: 1 });
}

/** Où sont les trois nids et les deux perchoirs, toit ouvert (m, repère de l'objet). */
export const NIDS: readonly Vec[] = [-0.42, 0, 0.42].map((y) => P(-0.71, y));
export const PERCHOIRS: readonly number[] = [0.15, 0.5];
/** Où débouche la rampe : c'est par là qu'elles sortent et qu'elles rentrent. */
export const RAMPE: Vec = P(0.45, 1.75);

export const poulailler: DessinPose = (d) => {
  const g = d.graine;
  if (d.stock?.['ouvert']) return ouvert(g, d.stock['oeufs'] ?? 0);
  const [l, h] = [d.fiche.l, d.fiche.h];
  const corps = R(0, 0, l - 0.3, h - 0.3);
  const teinte = d.modele === 1 ? '#8d8a86' : PALETTE.toitBardeau;
  return [
    objet('exterieurBas', [corps], (c) => {
      // Pondoir en appentis, rampe à tasseaux, trappe.
      plateau(c, -l / 2 - 0.12, 0.05, 0.46, 1.0, 3, '#a8794c', { graine: g, angle: 0 });
      contourEncre(c, R(-l / 2 - 0.12, 0.05, 0.46, 1.0), { ep: 0.032, graine: g });
      const r = R(0.45, h / 2 + 0.36, 0.42, 1.0);
      ombreContact(c, r, 0.08, 0.4);
      plateau(c, 0.45, h / 2 + 0.36, 0.42, 1.0, 2, '#b08050', { graine: g + 1 });
      for (let i = 0; i < 6; i++) latte(c, 0.45, h / 2 + 0.02 + i * 0.15, 0.42, 0.05, '#8a5f3a', { graine: g + i, ep: 0.02 });
      contourEncre(c, r, { ep: 0.03, graine: g });
      paille(c, ovale(0.45, h / 2 + 0.98, 0.4, 0.16, g, 0.2), { graine: g });
    }, (c, e) => ombreVolume(c, corps, 1.1, e)),
    objet('exterieurHaut', [], (c) => {
      ombreContact(c, R(0, 0, l, h), 0.12, 0.5);
      toitBardeaux(c, l, h, g, teinte);
      ferrure(c, -l / 2 + 0.02, -0.2, 0.25, 0.05);
    }, (c, e) => ombreEntre(c, R(0, 0, l, h), 0.9, 1.4, e)),
  ];
};
/** Le même, toit ôté : perchoirs, nids garnis, et les œufs qui attendent. */
function ouvert(g: number, oeufs: number): ReturnType<DessinPose> {
  const [l, h] = [1.9, 1.4];
  const plancher = R(0, 0, l, h);
  return [objet('exterieurBas', [plancher], (c) => {
    ombreContact(c, plancher, 0.14, 0.4);
    plateau(c, 0, 0, l, h, 7, '#8f6a45', { graine: g });
    paille(c, R(0, 0, l - 0.1, h - 0.1), { graine: g, desordre: 0.9 });
    ombreInterne(c, plancher, 0.2, 0.4);
    NIDS.forEach(({ x, y }, k) => {
      bloc(c, R(x, y, 0.42, 0.4), '#7c5636', g, { ep: 0.026 });
      const n = ovale(x, y, 0.15, 0.14, g, 0.1);
      brins(c, bords(n, 0.04), PALETTE.paille, g, 0.06);
      paille(c, n, { graine: g + y * 9, desordre: 1 });
      ombreInterne(c, n, 0.06, 0.5);
      // Jusqu'à quatre par nid : au-delà, ils se cachent dans la paille.
      const ici = Math.min(4, Math.floor((oeufs + 2 - k) / 3));
      for (const [dx, dy, t] of ([[-0.03, -0.02, '#f3e3c8'], [0.035, 0, '#dcb592'], [0, 0.04, '#efd9ba'], [0.005, -0.055, '#e9caa4']] as const).slice(0, ici)) bosse(c, ovale(x + dx, y + dy, 0.033, 0.025, 1, 0, dx * 9), t, g, { ep: 0.012, ombre: 0.02 });
    });
    for (const x of PERCHOIRS) rondin(c, x, -0.05, h - 0.2, 0.075, '#a87a4c', { angle: Math.PI / 2, graine: g + x });
    for (const [x, y, w, k] of [[0, -h / 2, l + 0.1, 0], [-l / 2, 0, h, 1], [l / 2, 0, h, 1]] as const) latte(c, x, y, w, 0.1, '#7c5636', { graine: g, angle: (k * Math.PI) / 2, ep: 0.032, relief: 1 });
    latte(c, -0.38, h / 2, 1.14, 0.1, '#7c5636', { graine: g, ep: 0.032, relief: 1 });
    latte(c, 0.84, h / 2, 0.24, 0.1, '#7c5636', { graine: g + 1, ep: 0.032, relief: 1 });
  }, (c, e) => ombreVolume(c, plancher, 0.5, e))];
}

export const mangeoire: DessinPose = (d) => {
  const g = d.graine;
  const pied = R(0, 0, d.fiche.l, d.fiche.h);
  const plein = d.plein ?? 1;
  return [objet('exterieurBas', [pied], (c) => {
    ombreContact(c, pied, 0.14, 0.4);
    for (const x of [-0.62, 0.62]) for (const a of [0.9, -0.9]) rondin(c, x, 0, 0.74, 0.07, '#7c5636', { angle: a, graine: g + x });
    // Le second modèle est un tronc creusé : bouts ronds, écorce au bord.
    const tronc = d.modele === 1;
    const f = tronc ? ovale(0, 0, 0.76, 0.2, g, 0.05, 0, 30) : R(0, 0, 1.5, 0.44);
    if (tronc) {
      const ecorce = ovale(0, 0, 0.84, 0.29, g, 0.06, 0, 34);
      remplir(c, ecorce, '#8a6440');
      petitsTraits(c, ecorce, { densite: 120, longueur: 0.14, desordre: 0.3, couleur: '#4d3522', graine: g, opacite: 0.6 });
      contourEncre(c, ecorce, { ep: 0.034, graine: g });
    }
    remplir(c, f, '#5b3d28');
    ombreInterne(c, f, 0.1, 0.5);
    // Vide, il n'en reste que quelques brins au fond.
    if (plein > 0) tasDeFoin(c, ovale(0, 0, 0.35 + 0.35 * plein, 0.11 + 0.08 * plein, g, 0.12), '#c8b25a', g);
    else petitsTraits(c, f, { densite: 60, longueur: 0.07, desordre: 3, couleur: '#c8b25a', graine: g, opacite: 0.7 });
    if (tronc) contourEncre(c, f, { ep: 0.022, graine: g });
    else for (const s of [-1, 1]) {
      latte(c, 0, s * 0.22, 1.6, 0.075, BOIS, { graine: g + s, ep: 0.028, relief: 1 });
      latte(c, s * 0.76, 0, 0.5, 0.07, BOIS, { graine: g + 3 + s, angle: Math.PI / 2, ep: 0.028, relief: 1 });
    }
  }, (c, e) => ombreVolume(c, pied, d.fiche.hauteur, e))];
};
