import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { ovale, rectangle } from '../formes';
import { filet, latte, moellon } from '../meubles/outils';
import { bosse, herbes } from '../mobilier/outils';
import { PALETTE, alpha } from '../palette';
import { tissu } from '../textures';
import { biseau, ombreContact, ombreVolume } from '../volume';
import { BLASONS, type Blason, fanion } from './blasons';

/** Ce qu'une famille plante sur sa terre : bornes, cordeau, fanion (planches 7 et 8), et la toile des premiers soirs. */
export { BLASONS, fanion } from './blasons';

const P = (x: number, y: number): Vec => ({ x, y });
/** Borne de pierre aux coins, tête peinte aux couleurs de la famille. */
export const creerBorne = (g: number, tete = '#f3ead6'): ObjetScene[] => [{
  couche: 'exterieurBas',
  dessiner(c) {
    const f = ovale(0, 0, 0.2, 0.19, g, 0.08);
    herbes(c, ovale(0, 0, 0.23, 0.21), g, 0.9);
    ombreContact(c, f, 0.08, 0.45);
    moellon(c, f, PALETTE.pierreGrise, g, { rond: true, ep: 0.032 });
    bosse(c, ovale(-0.01, -0.02, 0.115, 0.105, g, 0.05), tete, g, { ep: 0.02, ombre: 0.01 });
  },
  dessinerOmbre: (c, e) => ombreVolume(c, ovale(0, 0, 0.18, 0.17), 0.5, e),
}];
/** Cordeau tendu entre deux bornes, un peu mou. */
function tendre(c: CanvasRenderingContext2D, a: Vec, b: Vec): void {
  const n = 26;
  const q = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return P(a.x + (b.x - a.x) * t + 0.03 * Math.sin(t * 9), a.y + (b.y - a.y) * t + 0.05 * Math.sin(Math.PI * t)); });
  filet(c, q, alpha(PALETTE.fondOmbre, 0.25), 0.07);
  filet(c, q, PALETTE.encre, 0.055);
  filet(c, q, '#e9d6a4', 0.03);
}
/** Le cordeau d'une parcelle de `l` sur `h` m, son milieu en (0, 0), et sa bande claire au sol. */
export const creerCordeau = (l: number, h: number, teinte = '#c8dc9a'): ObjetScene[] => {
  const [a, b, c, d] = [P(-l / 2, -h / 2), P(l / 2, -h / 2), P(l / 2, h / 2), P(-l / 2, h / 2)] as const;
  return [
    { couche: 'sol', dessiner(k) { const f = rectangle(0, 0, l, h); remplir(k, f, alpha(teinte, 0.2)); filet(k, f, alpha(teinte, 0.5), 0.14, true); } },
    { couche: 'exterieurBas', dessiner(k) { tendre(k, a, b); tendre(k, b, c); tendre(k, c, d); tendre(k, d, a); } },
  ];
};
/** La toile des premiers soirs : une bâche écrue sur une perche, tendue par quatre cordes. On dort dessous. Le faîte suit l'axe des x. */
export const creerToile = (g: number): ObjetScene[] => {
  const [l, h] = [2.7, 2.1];
  const pan = (s: number): Vec[] => [P(-l / 2, 0), P(-l / 4, s * 0.03), P(l / 4, -s * 0.02), P(l / 2, 0), P(l / 2 - 0.06, (s * h) / 2), P(l / 4, s * (h / 2 - 0.09)), P(0, s * (h / 2 + 0.02)), P(-l / 4, s * (h / 2 - 0.08)), P(-l / 2 + 0.07, (s * h) / 2)];
  const piquets = [P(-l / 2 - 0.3, -h / 2 - 0.28), P(l / 2 + 0.3, -h / 2 - 0.3), P(l / 2 + 0.28, h / 2 + 0.3), P(-l / 2 - 0.3, h / 2 + 0.28)];
  const coins = [P(-l / 2 + 0.07, -h / 2), P(l / 2 - 0.06, -h / 2), P(l / 2 - 0.06, h / 2), P(-l / 2 + 0.07, h / 2)];
  return [{
    couche: 'exterieurHaut',
    dessiner(c) {
      piquets.forEach((p, i) => { filet(c, [coins[i]!, p], PALETTE.encre, 0.05); filet(c, [coins[i]!, p], '#d9c598', 0.026); bosse(c, ovale(p.x, p.y, 0.055, 0.05, g + i, 0.1), '#8a5f3a', g + i, { ep: 0.018 }); });
      for (const s of [-1, 1]) {
        const f = pan(s);
        tissu(c, f, { teinte: s < 0 ? '#d9cba6' : '#bca97f', graine: g + s });
        // Plis tirés vers les cordes, et une pièce cousue.
        for (const x of [-0.85, -0.3, 0.35, 0.9]) filet(c, [P(x, s * 0.08), P(x * 1.12, s * (h / 2 - 0.12))], alpha(PALETTE.fondOmbre, 0.2), 0.05);
        biseau(c, f, 0.04, 0.5);
        contourEncre(c, f, { ep: 0.04, graine: g + s });
      }
      const piece = rectangle(0.55, 0.52, 0.42, 0.36, 0.12);
      tissu(c, piece, { teinte: '#a98a63', graine: g + 7 });
      contourEncre(c, piece, { ep: 0.02, graine: g });
      latte(c, 0, 0, l + 0.34, 0.075, '#7d5636', { graine: g, ep: 0.026, relief: 1 });
    },
    dessinerOmbre: (c, e) => ombreVolume(c, rectangle(0, 0, l - 0.1, h - 0.1), 0.9, e),
  }];
};
/** Le fanion d'une famille, d'après la couleur qu'elle aime : un des huit blasons de la planche. */
const PAR_COULEUR: Readonly<Record<string, number>> = { bleu: 0, vert: 1, rouge: 2, violet: 4, orange: 5, or: 7 };
export const creerFanion = (couleur: string, g = 1): ObjetScene[] => { const b: Blason = BLASONS[PAR_COULEUR[couleur] ?? 2]!; return fanion(b, 0, 0, 0.85, g); };
