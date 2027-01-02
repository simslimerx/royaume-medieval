import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { courbe, ovale, rectangle } from '../formes';
import { hacher } from '../alea';
import { filet, latte, moellon } from '../meubles/outils';
import { chou, courge, jarre, miche } from '../mobilier/marchandises';
import { accessoire, bosse, herbes, sac } from '../mobilier/outils';
import { PALETTE, alpha, assombrir, varierDe } from '../palette';
import { tissu } from '../textures';
import { biseau, ombreContact, ombreVolume } from '../volume';
import { BLASONS, fanion, fanionDe } from './blasons';

/** Ce qu'une famille plante sur sa terre : bornes, cordeau, fanion (planches 7 et 8), et la toile des premiers soirs. */
export { BLASONS, fanion, fanionDe } from './blasons';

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
/** La limite d'une zone commune de `l` sur `h` m, son milieu en (0, 0) : des tirets verts (planche 7). Les bornes vertes sont à part. */
export const creerLimiteCommune = (l: number, h: number): ObjetScene[] => [{
  couche: 'exterieurBas',
  dessiner(c) {
    const f = rectangle(0, 0, l, h);
    c.save();
    c.setLineDash([0.42, 0.26]);
    filet(c, f, PALETTE.encre, 0.15, true);
    filet(c, f, '#4f9a62', 0.095, true);
    c.restore();
  },
}];
/** Le lierre d'une maison laissée (planche 6) : il grimpe du sol sur le toit d'une maison de `l` sur `h` m, son coin en (0, 0). `part` : de rien à tout, à mesure qu'elle s'abîme. */
export const creerLierre = (l: number, h: number, g: number, part = 1): ObjetScene[] => [{
  couche: 'toit',
  dessiner(c) {
    c.save();
    c.beginPath(); c.rect(-0.75, -0.7, l + 1.5, h + 1.9); c.clip();
    const f: { x: number; y: number; r: number; a: number; k: number }[] = [];
    const pieds: readonly (readonly [number, number, number, number])[] = [[-0.3, h + 0.45, 3.1, -0.95], [l + 0.4, h * 0.3, 2.2, Math.PI * 0.9], [l * 0.95, h + 0.45, 2.3, -1.9]];
    pieds.forEach(([px, py, L0, a], n) => {
      const L = L0 * part;
      for (let b = 0; b < 7; b++) {
        const da = (b - 3) * 0.24 + (hacher(g, n, b) - 0.5) * 0.2;
        const q = Array.from({ length: 9 }, (_, i) => { const t = i / 8; const aa = a + da * (0.4 + t) + 0.22 * Math.sin(t * 7 + b + g); return P(px + Math.cos(aa) * L * t * (0.55 + 0.55 * hacher(g, n, b, 2)), py + Math.sin(aa) * L * t * (0.55 + 0.55 * hacher(g, n, b, 2))); });
        const t = courbe(q, 7);
        filet(c, t, '#3a2a1c', 0.045);
        t.forEach((o, i) => { const u = i / t.length; for (let k = 0; k < 2; k++) f.push({ x: o.x + (hacher(g + n, b, i, k) - 0.5) * 0.3, y: o.y + (hacher(g + n, b, i, k + 5) - 0.5) * 0.3, r: (0.1 + 0.07 * hacher(b, i, k)) * (1 - u * 0.45), a: hacher(i, b, k, n) * 6.28, k: hacher(i, k, b) }); });
      }
    });
    const feuille = (o: (typeof f)[0], d: number, e: number): void => {
      c.save(); c.translate(o.x + d, o.y + d * 1.2); c.rotate(o.a); c.scale(o.r * e, o.r * e);
      c.beginPath(); c.moveTo(-0.7, 0); c.quadraticCurveTo(-0.9, -0.9, -0.1, -0.85); c.lineTo(0.25, -0.5); c.lineTo(1.1, 0); c.lineTo(0.25, 0.5); c.lineTo(-0.1, 0.85); c.quadraticCurveTo(-0.9, 0.9, -0.7, 0); c.closePath(); c.fill(); c.restore();
    };
    c.fillStyle = alpha(PALETTE.fondOmbre, 0.3);
    for (const o of f) feuille(o, 0.05, 1.05);
    f.forEach((o, i) => {
      c.fillStyle = '#15291c'; feuille(o, 0, 1.2);
      c.fillStyle = varierDe(o.k > 0.88 ? '#6f9a42' : i % 3 ? '#2f6b34' : assombrir('#2c5f2c', 0.15), o.k, hacher(i, 3), 0.16); feuille(o, 0, 1);
      c.strokeStyle = alpha('#b9d99a', 0.6); c.lineWidth = 0.01;
      c.beginPath(); c.moveTo(o.x - Math.cos(o.a) * o.r * 0.5, o.y - Math.sin(o.a) * o.r * 0.5); c.lineTo(o.x + Math.cos(o.a) * o.r * 0.7, o.y + Math.sin(o.a) * o.r * 0.7); c.stroke();
    });
    c.restore();
  },
}];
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
/** La planche de vente : deux tréteaux, un bout de toile, et ce que la maison sait faire. Le chaland est du côté des y positifs. */
export const creerPlanche = (quoi: string, g = 1): ObjetScene[] => {
  const table = rectangle(0, 0, 1.15, 0.5);
  return [{
    couche: 'exterieurBas',
    dessiner(c, env) {
      for (const x of [-0.42, 0.42]) latte(c, x, 0, 0.075, 0.6, '#8a5f3a', { graine: g + x, ep: 0.02 });
      ombreContact(c, table, 0.1, 0.45);
      for (const y of [-0.125, 0.125]) latte(c, 0, y, 1.15, 0.25, varierDe('#b98a55', hacher(g, y), hacher(g, 3), 0.12), { graine: g + y * 8, ep: 0.024, relief: 1 });
      const nappe = rectangle(0, 0.03, 0.46, 0.56, 0.02);
      tissu(c, nappe, { teinte: ['#c9573f', '#4f7fae', '#e0b04a', '#6f9a5a'][g % 4]!, graine: g });
      contourEncre(c, nappe, { ep: 0.018, graine: g });
      const place = (f: (x: number, y: number, i: number) => void): void => { for (let i = 0; i < 6; i++) f(-0.4 + (i % 3) * 0.4 + (hacher(g, i) - 0.5) * 0.06, i < 3 ? -0.1 : 0.12, g * 7 + i); };
      if (quoi === 'pain') place((x, y, i) => miche(c, x, y, 0.115, i));
      else if (quoi === 'poterie') place((x, y, i) => jarre(c, x, y, 0.1 + 0.02 * hacher(i, 2), ['#b0603a', '#c98352', '#8a5f45'][i % 3]!, i, 0, i % 2 > 0));
      else if (quoi === 'biere') for (const x of [-0.32, 0.32]) accessoire(c, env, 'tonneau', x, 0, hacher(g, x) * 6, 0.62, g + (x > 0 ? 1 : 0), 0);
      else if (quoi === 'tissu') [-0.36, 0, 0.36].forEach((x, i) => { const f = rectangle(x, 0, 0.27, 0.36, 0.05 * (i - 1)); tissu(c, f, { teinte: ['#3f6f9a', '#d9c598', '#8f3f55'][(i + g) % 3]!, graine: g + i }); filet(c, [P(x - 0.11, 0.05), P(x + 0.11, 0.05)], alpha(PALETTE.fondOmbre, 0.3), 0.02); contourEncre(c, f, { ep: 0.02, graine: g + i }); });
      else if (quoi === 'farine' || quoi === 'ble') { sac(c, -0.3, 0, 0.18, 0.2, g); sac(c, 0.3, 0.02, 0.17, 0.5, g + 1, '#efe6cf'); }
      else if (quoi === 'bois' || quoi === 'planches') for (let i = 0; i < 4; i++) latte(c, 0, -0.15 + i * 0.1, 0.85, 0.075, varierDe('#a8764a', hacher(g, i), 0.5, 0.2), { graine: g + i, ep: 0.018, relief: 1 });
      else if (quoi === 'legumes') [-0.32, 0.02, 0.34].forEach((x, i) => (i === 1 ? courge(c, x, 0, 0.13, g + i) : chou(c, x, 0.02, 0.13, g + i)));
      else place((x, y, i) => bosse(c, ovale(x, y, 0.07, 0.06, i, 0.1), '#8b909a', i, { ep: 0.018, ombre: 0.02 }));
    },
    dessinerOmbre: (c, e) => ombreVolume(c, table, 0.7, e),
  }];
};
/** Le fanion d'une famille, d'après la couleur qu'elle aime : un des huit blasons de la planche. */
const PAR_COULEUR: Readonly<Record<string, number>> = { bleu: 0, vert: 1, rouge: 2, violet: 4, orange: 5, or: 7 };
/** `couleur` : celle d'une famille ; ou « a|b|dessin|taille », les couleurs du joueur. */
export const creerFanion = (couleur: string, g = 1): ObjetScene[] => {
  const [a, b, dessin, taille] = couleur.split('|');
  if (b !== undefined && dessin !== undefined) return fanion(fanionDe(a!, b, dessin), 0, 0, Number(taille) || 0.85, g);
  return fanion(BLASONS[PAR_COULEUR[couleur] ?? 2]!, 0, 0, 0.85, g);
};
