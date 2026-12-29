import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { contourDentele, courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { boiseries, borderFini, couronneFinie, decorTraverse, metalBati, metalDe, sertir } from './finir';
import { flacon } from './objets';
import { baguette, bouquet, dorure, etoile, galonner, gemme, gland, lys, marbre, metal, rinceau, velours } from './ornements';
import { type Ctx, type Plan, boule, etoffe, filet, fleuron, latte, objetMeuble, onduler, rivet } from './outils';
import { eau } from './tonnellerie';
import { cuillere, pelote, pichet } from './vaisselle';

/** Accessoires de décor, du balai du paysan à la harpe du roi. Ceux qui pendent au mur ont leur dos du côté y négatif. */

const v = (pts: readonly (readonly [number, number])[]): Vec[] => pts.map(([x, y]) => ({ x, y }));
const cercle = (r: number, x = 0, y = 0, n = 44): Vec[] => ovale(x, y, r, r, 1, 0.003, 0, n);
/** Moitié droite donnée de haut en bas ; la gauche se déduit par symétrie. */
const symetrique = (pts: readonly (readonly [number, number])[], n = 5): Vec[] => {
  const d = courbe(v(pts), n);
  return [...d, ...d.map((q) => ({ x: -q.x, y: q.y })).reverse()];
};

// ---------------------------------------------------------------- Niveaux 1 à 3

function seau(ctx: Ctx, x: number, y: number, r: number, bois: string, plein: boolean, graine: number): void {
  const bord = cercle(r, x, y);
  ombreContact(ctx, bord, 0.05, 0.55);
  remplir(ctx, bord, bois);
  for (let i = 0; i < 18; i++) filet(ctx, [{ x: x + Math.cos(i * 0.349) * r * 0.76, y: y + Math.sin(i * 0.349) * r * 0.76 }, { x: x + Math.cos(i * 0.349) * r, y: y + Math.sin(i * 0.349) * r }], alpha(PALETTE.encre, 0.6), 0.008);
  dorure(ctx, cercle(r * 0.95, x, y), '#8a8e9a', 0.014, true);
  contourEncre(ctx, bord, { ep: 0.024, graine });
  const creux = cercle(r * 0.77, x, y);
  remplir(ctx, creux, assombrir(bois, 0.55));
  if (plein) {
    ctx.save();
    tracer(ctx, creux);
    ctx.clip();
    eau(ctx, x, y, r * 0.8, r * 0.8, graine);
    ctx.restore();
  }
  ombreInterne(ctx, creux, 0.05, 0.55);
  contourEncre(ctx, creux, { ep: 0.016, graine });
  // Anse rabattue sur le bord.
  const anse = Array.from({ length: 13 }, (_, i) => ({ x: x + Math.cos((i / 12) * Math.PI) * r * 0.98, y: y + Math.sin((i / 12) * Math.PI) * r * 0.62 }));
  dorure(ctx, anse, '#70737f', 0.018);
}

export function balaiSeau(p: Plan) {
  const { l, h, modele, graine } = p;
  const s = modele ? -1 : 1;
  const manche = p.nuance('#b98a52', 1, 0.09);
  const contour = rectangleArrondi(0, 0, l * 0.9, h * 0.8, 0.12);
  return [objetMeuble({ ...p, fiche: { ...p.fiche, hauteur: 0.15 } }, contour, (ctx) => {
    const sx = s * l * 0.24;
    if (modele) {
      // Serpillière mouillée, à côté du seau vide.
      const forme = onduler(ovale(-sx * 0.75, h * 0.24, 0.15, 0.085, graine, 0.1, 0.1, 26), 0.014, graine);
      etoffe(ctx, forme, { graine, teinte: '#a9b0a8', plis: 1.2, usure: 0.4, epaisseur: 0.025 });
    }
    seau(ctx, sx, h * 0.13, 0.13, p.nuance('#a5713f', 2, 0.09), !modele, graine);
    // Balai couché en travers : manche, ligature, éventail de brins.
    ctx.save();
    ctx.translate(-s * 0.02, -h * 0.13);
    ctx.rotate(s * -0.42);
    ctx.scale(s * 0.92, 0.92);
    filet(ctx, v([[-0.1, 0.018], [0.32, 0.018]]), alpha(PALETTE.fondOmbre, 0.4), 0.04);
    filet(ctx, v([[-0.1, 0], [0.32, 0]]), PALETTE.encre, 0.046);
    filet(ctx, v([[-0.1, 0], [0.32, 0]]), manche, 0.028);
    filet(ctx, v([[-0.08, -0.006], [0.31, -0.006]]), alpha(PALETTE.jour, 0.45), 0.007);
    const paille = modele ? '#a8824a' : '#d9b257';
    const eventail = v([[-0.06, -0.032], [-0.16, -0.085], [-0.29, -0.125], [-0.275, -0.07], [-0.305, -0.03], [-0.28, 0.005], [-0.3, 0.05], [-0.275, 0.08], [-0.29, 0.125], [-0.16, 0.085], [-0.06, 0.032]]);
    ombreContact(ctx, eventail, 0.04, 0.5);
    remplir(ctx, eventail, paille);
    for (let i = 0; i < 13; i++) {
      const w = (i / 12 - 0.5) * 2;
      filet(ctx, v([[-0.08, w * 0.026], [-0.16, w * 0.07], [-0.285, w * 0.112]]), alpha(i % 3 ? assombrir(paille, 0.5) : eclaircir(paille, 0.6), 0.75), 0.008);
    }
    contourEncre(ctx, eventail, { ep: 0.022, graine });
    for (const u of [-0.075, -0.11]) dorure(ctx, v([[u, u === -0.075 ? -0.034 : -0.052], [u, u === -0.075 ? 0.034 : 0.052]]), '#a5342b', 0.015);
    ctx.restore();
  })];
}

export function crucheBols(p: Plan) {
  const { l, h, modele, graine } = p;
  const natte = ovale(0, 0, l / 2 - 0.01, h / 2 - 0.01, graine, 0.012, 0, 50);
  const terre = p.nuance(['#b5683f', '#5f7f92', '#c9b48c'][modele]!, 1, 0.07);
  return [objetMeuble({ ...p, fiche: { ...p.fiche, hauteur: 0.12 } }, natte, (ctx) => {
    // Natte de paille tressée en spirale.
    remplir(ctx, natte, '#cfa75a');
    for (let k = 1; k < 7; k++) filet(ctx, ovale(0, 0, (l / 2 - 0.01) * (1 - k * 0.145), (h / 2 - 0.01) * (1 - k * 0.145), graine, 0.012, 0, 44), alpha('#6f4a22', 0.75), 0.011, true);
    for (let i = 0; i < 40; i++) {
      const [c, s] = [Math.cos(i * 0.157), Math.sin(i * 0.157)];
      filet(ctx, v([[c * l * 0.41, s * h * 0.41], [c * l * 0.47, s * h * 0.47]]), alpha('#6f4a22', 0.55), 0.007);
    }
    contourEncre(ctx, natte, { ep: 0.024, graine });
    const s = modele === 1 ? -1 : 1;
    pichet(ctx, -s * 0.085, -0.04, 0.105, terre, graine, s > 0 ? -2.2 : -0.9);
    for (const [i, [x, y, r]] of ([[0.12, -0.065, 0.062], [0.105, 0.085, 0.066], [-0.045, 0.115, 0.052]] as const).entries()) {
      if (i === 2 && modele !== 2) {
        cuillere(ctx, -s * 0.05, 0.12, 0.15, s * 0.15, '#b98a52');
        continue;
      }
      const bord = ovale(s * x, y, r, r, graine + i, 0.015, 0, 28);
      ombreContact(ctx, bord, 0.03, 0.5);
      remplir(ctx, bord, eclaircir(terre, 0.12));
      bomber(ctx, bord, 0.4);
      contourEncre(ctx, bord, { ep: 0.019, graine });
      const creux = ovale(s * x, y, r * 0.76, r * 0.76, graine + i, 0.015, 0, 24);
      remplir(ctx, creux, ['#f7f0dc', '#c98f3a', '#6d2434'][(i + modele) % 3]!);
      ombreInterne(ctx, creux, 0.025, 0.45);
      filet(ctx, creux, PALETTE.encre, 0.011, true);
    }
  })];
}

/** Peau de bête étalée au sol : elle se pose sous les meubles, comme un tapis. Tête vers x négatif. */
export function peauBete(p: Plan): ObjetScene[] {
  const { l, h, modele, graine } = p;
  const [a, b] = [l / 2, h / 2];
  // Moitié haute, de la tête à la queue ; la moitié basse en miroir.
  const demi = v([[-a * 0.7, -b * 0.2], [-a * 0.56, -b * 0.46], [-a * 0.66, -b * 0.92], [-a * 0.42, -b * 0.96], [-a * 0.24, -b * 0.58], [a * 0.16, -b * 0.55], [a * 0.42, -b * 0.66], [a * 0.62, -b * 0.96], [a * 0.8, -b * 0.8], [a * 0.68, -b * 0.42], [a * 0.72, -b * 0.13], [a * 0.96, -b * 0.05]]);
  const haut = courbe(demi, 6);
  const nu = [...haut, ...haut.map((q) => ({ x: q.x, y: -q.y })).reverse()];
  const teinte = p.nuance(['#efe4cb', '#f3ebdc', '#7a5236', '#8b8378'][modele]!, 1, 0.05);
  // L'ours et le loup : long poil couché. Le loup est gris, l'échine sombre, le museau fin et les oreilles pointues.
  const poilu = modele >= 2;
  const forme = modele === 0 ? contourDentele(nu, 0.022, graine, 0.055) : poilu ? contourDentele(nu, 0.014, graine, 0.035) : onduler(nu, 0.01, graine);
  return [{
    couche: 'tapis',
    dessiner(ctx) {
      ombreContact(ctx, forme, 0.07, 0.42);
      remplir(ctx, forme, teinte);
      ctx.save();
      tracer(ctx, forme);
      ctx.clip();
      if (modele === 1) for (let i = 0; i < 9; i++) remplir(ctx, ovale(-a * 0.45 + (i % 5) * a * 0.3 + hacher(graine, i) * 0.08, (hacher(graine, i, 1) - 0.5) * h * 0.85, 0.09 + hacher(graine, i, 2) * 0.08, 0.07 + hacher(graine, i, 3) * 0.05, graine + i, 0.16, i, 22), i % 4 ? '#7a4630' : '#4a322b');
      if (modele === 0) {
        // Boucles de laine.
        for (const [c, d] of [[alpha('#8f7c5c', 0.6), 0], [alpha('#fffdf4', 0.9), 0.008]] as const) {
          ctx.strokeStyle = c;
          ctx.lineWidth = 0.011;
          ctx.beginPath();
          for (let j = -8; j <= 8; j++) for (let i = -12; i <= 12; i++) {
            const [x, y] = [(i + (j & 1) * 0.5) * 0.068 + (hacher(graine, i, j) - 0.5) * 0.03 - d, j * 0.07 + (hacher(graine, j, i) - 0.5) * 0.03 - d];
            ctx.moveTo(x + 0.02, y);
            ctx.arc(x, y, 0.02, 0, 4.4);
          }
          ctx.stroke();
        }
      } else {
        // Poil couché, de l'échine vers les bords.
        for (const [c, k] of [[alpha(assombrir(teinte, 0.6), 0.42), 0], [alpha(eclaircir(teinte, 0.5), 0.5), 90]] as const) {
          ctx.strokeStyle = c;
          ctx.lineWidth = 0.009;
          ctx.beginPath();
          for (let i = 0; i < (poilu ? 330 : 150); i++) {
            const [x, y] = [(hacher(graine, i, k) - 0.5) * l, (hacher(graine, i, k + 1) - 0.5) * h];
            const t = poilu ? 0.05 : 0.03;
            ctx.moveTo(x, y);
            ctx.lineTo(x + t * 0.7, y + Math.sign(y) * t * 0.6);
          }
          ctx.stroke();
        }
        if (poilu) for (const w of modele === 3 ? [0.2, 0.13, 0.06] : [0.09, 0.045]) filet(ctx, v([[-a * 0.6, 0], [a * 0.75, 0]]), alpha(assombrir(teinte, 0.6), 0.22), w);
      }
      ombreInterne(ctx, forme, 0.1, 0.26);
      ctx.restore();
      biseau(ctx, forme, 0.022, 0.6);
      contourEncre(ctx, forme, { ep: 0.03, graine });
      if (modele !== 1) for (const [x, y, dx] of [[-0.56, -0.95, -1], [0.72, -0.9, 1], [-0.56, 0.95, -1], [0.72, 0.9, 1]] as const) for (const k of [-1, 0, 1]) filet(ctx, v([[x * a + k * 0.028, y * b], [x * a + k * 0.034 + dx * 0.008, y * b + Math.sign(y) * 0.022]]), PALETTE.encre, 0.013);
      // Tête aplatie : oreilles, museau.
      const cx = -a * 0.76;
      const poil = modele === 0 ? '#5a4a44' : modele === 1 ? '#7a4630' : teinte;
      for (const s of [-1, 1]) {
        const o = modele === 3 ? v([[cx + 0.03, s * 0.06], [cx + 0.15, s * 0.165], [cx + 0.115, s * 0.05]]) : ovale(cx + 0.07, s * 0.115, modele === 2 ? 0.042 : 0.03, modele === 2 ? 0.042 : 0.062, graine, 0.03, s * 0.5, 18);
        remplir(ctx, o, poil);
        filet(ctx, o, PALETTE.encre, 0.017, true);
        remplir(ctx, ovale(cx + 0.066, s * 0.115, 0.018, 0.024, 1, 0, s * 0.5, 12), '#c99884');
      }
      const tete = courbe(v([[cx + 0.14, 0], [cx + 0.1, -0.1], [cx - 0.02, -0.09], [cx - 0.13, -0.055], [cx - 0.16, 0], [cx - 0.13, 0.055], [cx - 0.02, 0.09], [cx + 0.1, 0.1], [cx + 0.14, 0]]), 5);
      ombreContact(ctx, tete, 0.04, 0.5);
      remplir(ctx, tete, poil);
      if (modele === 1) remplir(ctx, v([[cx + 0.12, -0.022], [cx - 0.15, -0.035], [cx - 0.15, 0.035], [cx + 0.12, 0.022]]), '#f3ebdc');
      bomber(ctx, tete, 0.55);
      contourEncre(ctx, tete, { ep: 0.022, graine });
      const nez = ovale(cx - 0.125, 0, 0.03, 0.038, 1, 0.02, 0, 16);
      remplir(ctx, nez, modele === 1 ? '#d9a08f' : '#2b2228');
      filet(ctx, nez, PALETTE.encre, 0.011, true);
      for (const s of [-1, 1]) filet(ctx, v([[cx - 0.035, s * 0.05], [cx + 0.0, s * 0.066]]), PALETTE.encre, 0.014);
    },
  }];
}

export function vaseFleurs(p: Plan) {
  const { l, h, modele, graine } = p;
  const R = Math.min(l, h) / 2 - 0.008;
  const bois = p.nuance('#9a6a3e', 1, 0.08);
  return [objetMeuble(p, cercle(R), (ctx) => {
    // Sellette ronde et napperon festonné.
    remplir(ctx, cercle(R), bois);
    biseau(ctx, cercle(R), 0.018, 1);
    contourEncre(ctx, cercle(R), { ep: 0.026, graine });
    const napperon = Array.from({ length: 72 }, (_, i) => ({ x: Math.cos(i * 0.08727) * R * (0.84 + 0.05 * Math.abs(Math.cos(i * 0.5236))), y: Math.sin(i * 0.08727) * R * (0.84 + 0.05 * Math.abs(Math.cos(i * 0.5236))) }));
    etoffe(ctx, napperon, { graine, teinte: ['#f1e6cc', '#dfe6ec', '#efd9d3'][modele]!, plis: 0.1, usure: 0, epaisseur: 0.012, ep: 0.014 });
    bouquet(ctx, 0, 0, R * 0.79, [['#f1c14e', '#5f86c4', '#fbf4e4'], ['#b8263e', '#e8899a', '#d8546a'], ['#8f5fae', '#fbf4e4', '#c9a6dc']][modele]!, ['#b5683f', '#3f6a92', '#c9b48c'][modele]!, graine);
  })];
}

// ---------------------------------------------------------------- Niveaux 4 à 7

/** Oiseau vu du dessus, tête vers x négatif. */
function oiseau(ctx: Ctx, x: number, y: number, t: number, angle: number, plume: string, aile: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const queue = v([[t * 0.25, -t * 0.09], [t * 0.68, -t * 0.13], [t * 0.62, 0], [t * 0.68, t * 0.13], [t * 0.25, t * 0.09]]);
  remplir(ctx, queue, aile);
  filet(ctx, queue, PALETTE.encre, 0.012, true);
  const corps = ovale(0, 0, t * 0.36, t * 0.23, graine, 0.02, 0, 24);
  remplir(ctx, corps, plume);
  bomber(ctx, corps, 0.5);
  filet(ctx, corps, PALETTE.encre, 0.015, true);
  for (const s of [-1, 1]) {
    const a = ovale(t * 0.1, s * t * 0.16, t * 0.3, t * 0.1, graine, 0.02, s * -0.18, 20);
    remplir(ctx, a, aile);
    filet(ctx, a, PALETTE.encre, 0.011, true);
  }
  const bec = v([[-t * 0.52, -t * 0.05], [-t * 0.68, 0], [-t * 0.52, t * 0.05]]);
  remplir(ctx, bec, '#e58a2b');
  filet(ctx, bec, PALETTE.encre, 0.009, true);
  const tete = ovale(-t * 0.37, 0, t * 0.17, t * 0.16, graine, 0.01, 0, 20);
  remplir(ctx, tete, eclaircir(plume, 0.12));
  filet(ctx, tete, PALETTE.encre, 0.013, true);
  for (const s of [-1, 1]) remplir(ctx, ovale(-t * 0.42, s * t * 0.09, 0.0065, 0.0065, 1, 0, 0, 8), PALETTE.encre);
  ctx.restore();
}

export function cageOiseau(p: Plan) {
  const { l, h, modele, graine } = p;
  const R = Math.min(l, h) / 2 - 0.02;
  const carre = modele === 1;
  const tour = (k: number): Vec[] => (carre ? rectangleArrondi(0, 0, 2 * R * k, 2 * R * k, 0.03 * k) : cercle(R * k));
  const barre = carre ? '#8a8e9a' : p.nuance('#d9a441', 1, 0.05);
  return [objetMeuble(p, tour(1), (ctx) => {
    remplir(ctx, tour(1), p.nuance('#8a5d3b', 2, 0.07));
    const fond = tour(0.86);
    remplir(ctx, fond, '#e8d6a0');
    for (let i = 0; i < 60; i++) remplir(ctx, ovale((hacher(graine, i) - 0.5) * R * 1.5, (hacher(graine, i, 1) - 0.5) * R * 1.5, 0.007, 0.0045, 1, 0, i, 7), i % 3 ? '#b98a3f' : '#fff6da');
    ombreInterne(ctx, fond, 0.06, 0.4);
    // Abreuvoir et perchoir.
    for (const [x, c] of [[0.085, '#5fa6c4'], [-0.085, '#c9803a']] as const) {
      const pot = cercle(0.026, x, R * 0.43, 20);
      remplir(ctx, pot, c);
      filet(ctx, pot, PALETTE.encre, 0.015, true);
    }
    filet(ctx, v([[-R * 0.72, 0.015], [R * 0.72, 0.015]]), PALETTE.encre, 0.034);
    filet(ctx, v([[-R * 0.72, 0.015], [R * 0.72, 0.015]]), '#b07a45', 0.018);
    if (modele === 2) {
      oiseau(ctx, -0.075, -0.015, 0.16, 1.5, '#6fa860', '#3f7a4a', graine);
      oiseau(ctx, 0.075, -0.015, 0.16, 1.7, '#5f93c9', '#34648f', graine + 1);
    } else oiseau(ctx, 0.0, -0.01, 0.23, carre ? 2.1 : 1.1, carre ? '#4a4656' : '#f3cf45', carre ? '#f3efe6' : '#dba62f', graine);
    // Barreaux : du bord au cercle du sommet, dont la trappe est ouverte ; on voit l'oiseau en entier.
    const n = carre ? 16 : 18;
    const haut = 0.66;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (carre ? 0 : 0.11);
      const k = carre ? 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : 1;
      dorure(ctx, v([[Math.cos(a) * R * 0.95 * k, Math.sin(a) * R * 0.95 * k], [Math.cos(a) * R * haut * k, Math.sin(a) * R * haut * k]]), barre, 0.011);
    }
    dorure(ctx, tour(0.95), barre, 0.022, true);
    dorure(ctx, tour(haut), barre, 0.018, true);
    contourEncre(ctx, tour(1), { ep: 0.022, graine });
    // Crochet de suspension, rabattu.
    dorure(ctx, cercle(0.034, R * 0.6, -R * 0.6, 20), barre, 0.013, true);
  })];
}

/** Les peaux rapportées de la chasse, à étendre par terre : le loup et l'ours. */
export const peauLoup = (p: Plan): ObjetScene[] => peauBete({ ...p, modele: 3 });
export const peauOurs = (p: Plan): ObjetScene[] => peauBete({ ...p, modele: 2 });
/** Les bois du cerf sur leur écusson, sans la tête ; et la hure du sanglier. */
export const boisDeCerf = (p: Plan) => tropheeChasse({ ...p, modele: 3 });
export const hureDeSanglier = (p: Plan) => tropheeChasse({ ...p, modele: 1 });

/** Trophée de chasse : écusson au mur, tête empaillée tournée vers la pièce. */
export function tropheeChasse(p: Plan) {
  const { h, modele, graine } = p;
  const y0 = -h / 2;
  const bois = p.nuance('#7a4b2d', 1, 0.08);
  const poil = p.nuance(['#a06a3f', '#5b4a42', '#b59a72', '#e2d2ae'][modele]!, 2, 0.06);
  const masse = rectangleArrondi(0, y0 + h * 0.36, 0.34, h * 0.7, 0.1);
  const tete = (ctx: Ctx): void => peindreTete(ctx, modele, y0, poil, graine);
  if (p.decroche) {
    // Couché sur le dos : l'écusson se voit enfin de face, sous la tête.
    const a = (p.tirage(21) - 0.5) * 0.9;
    const m = symetrique([[0, y0 + 0.005], [0.1, y0 + 0.03], [0.2, y0 + 0.015], [0.215, y0 + 0.16], [0.2, y0 + 0.31], [0.12, y0 + 0.43], [0, y0 + 0.495]]);
    const tourne = (q: Vec): Vec => ({ x: Math.cos(a) * q.x - Math.sin(a) * q.y, y: Math.sin(a) * q.x + Math.cos(a) * q.y });
    return [objetMeuble({ ...p, fiche: { ...p.fiche, hauteur: 0.16 } }, m.map(tourne), (ctx) => {
      ctx.rotate(a);
      remplir(ctx, m, bois);
      ctx.save();
      tracer(ctx, m);
      ctx.clip();
      for (let i = 0; i < 20; i++) {
        const x = (i / 19 - 0.5) * 0.42;
        filet(ctx, v([[x, y0], [x + (hacher(graine, i, 51) - 0.5) * 0.02, y0 + 0.25], [x, y0 + 0.5]]), alpha(i % 3 ? assombrir(bois, 0.55) : eclaircir(bois, 0.5), 0.32), 0.007);
      }
      ctx.restore();
      biseau(ctx, m, 0.024, 1);
      const moulure = m.map((q) => ({ x: q.x * 0.84, y: y0 + 0.24 + (q.y - y0 - 0.24) * 0.86 }));
      filet(ctx, moulure.map((q) => ({ x: q.x + 0.005, y: q.y + 0.006 })), alpha(PALETTE.jour, 0.4), 0.01, true);
      filet(ctx, moulure, alpha(PALETTE.encre, 0.7), 0.011, true);
      contourEncre(ctx, m, { ep: 0.026, graine });
      tete(ctx);
    })];
  }
  return [objetMeuble(p, masse, (ctx) => {
    // L'écusson, vu par la tranche, et ses deux moulures.
    latte(ctx, 0, y0 + 0.03, 0.42, 0.06, bois, { graine, usure: 0.1, ep: 0.022 });
    latte(ctx, 0, y0 + 0.065, 0.32, 0.03, eclaircir(bois, 0.2), { graine: graine + 1, usure: 0.1, ep: 0.016 });
    tete(ctx);
  })];
}

/** Tête empaillée, cou, oreilles, bois ou cornes, museau vers y positif. `y0` : le dos de l'écusson. */
function peindreTete(ctx: Ctx, modele: number, y0: number, poil: string, graine: number): void {
  const os = (pts: readonly (readonly [number, number])[], w: number, teinte: string): void => {
    for (const s of [-1, 1]) {
      const q = courbe(v(pts.map(([x, y]) => [s * x, y] as const)), 6);
      filet(ctx, q.map((t) => ({ x: t.x + 0.014, y: t.y + 0.02 })), alpha(PALETTE.fondOmbre, 0.35), w);
      filet(ctx, q, PALETTE.encre, w + 0.022);
      filet(ctx, q, teinte, w);
      filet(ctx, q.map((t) => ({ x: t.x - w * 0.15, y: t.y - w * 0.18 })), alpha('#fff4d6', 0.55), w * 0.25);
    }
  };
  if (modele === 3) {
    // Rien que l'os du front, et les grands bois qui en partent.
    const front = symetrique([[0, y0 + 0.13], [0.05, y0 + 0.15], [0.058, y0 + 0.21], [0.03, y0 + 0.27], [0, y0 + 0.285]]);
    ombreContact(ctx, front, 0.04, 0.5);
    const [b, w] = ['#d8b98a', 0.024];
    for (const q of [[[0.13, y0 + 0.17], [0.15, y0 + 0.33]], [[0.23, y0 + 0.13], [0.26, y0 + 0.3]], [[0.33, y0 + 0.13], [0.36, y0 + 0.28]], [[0.36, y0 + 0.13], [0.43, y0 + 0.18]]] as const) os(q, w, b);
    os([[0.03, y0 + 0.2], [0.1, y0 + 0.155], [0.23, y0 + 0.11], [0.36, y0 + 0.13], [0.425, y0 + 0.065]], 0.036, b);
    remplir(ctx, front, poil);
    bomber(ctx, front, 0.4);
    contourEncre(ctx, front, { ep: 0.02, graine });
    for (const s of [-1, 1]) remplir(ctx, ovale(s * 0.024, y0 + 0.225, 0.009, 0.012, 1, 0, 0, 10), '#6a5236');
    return;
  }
  const cou = symetrique([[0, y0 + 0.06], [0.125, y0 + 0.08], [0.115, y0 + 0.17], [0.07, y0 + 0.25]]);
  ombreContact(ctx, cou, 0.04, 0.5);
  remplir(ctx, cou, assombrir(poil, 0.12));
  for (let i = 0; i < 16; i++) filet(ctx, v([[(hacher(graine, i) - 0.5) * 0.18, y0 + 0.09 + hacher(graine, i, 1) * 0.1], [(hacher(graine, i) - 0.5) * 0.15, y0 + 0.13 + hacher(graine, i, 1) * 0.1]]), alpha(assombrir(poil, 0.6), 0.6), 0.008);
  bomber(ctx, cou, 0.5);
  contourEncre(ctx, cou, { ep: 0.02, graine });
  // Oreilles.
  for (const s of [-1, 1]) {
    const o = ovale(s * 0.115, y0 + 0.235, 0.062, 0.027, graine, 0.02, s * (modele === 1 ? -0.7 : -0.2), 20);
    remplir(ctx, o, poil);
    filet(ctx, o, PALETTE.encre, 0.015, true);
    remplir(ctx, ovale(s * 0.115, y0 + 0.238, 0.036, 0.012, 1, 0, s * (modele === 1 ? -0.7 : -0.2), 14), '#d9b79a');
  }
  const large = modele === 1 ? 1.35 : 1;
  const tete = symetrique([[0, y0 + 0.19], [0.062 * large, y0 + 0.21], [0.066 * large, y0 + 0.275], [0.043 * large, y0 + 0.36], [0.036 * large, y0 + 0.43], [0, y0 + 0.455]]);
  ombreContact(ctx, tete, 0.045, 0.55);
  remplir(ctx, tete, poil);
  bomber(ctx, tete, 0.5);
  contourEncre(ctx, tete, { ep: 0.022, graine });
  for (const s of [-1, 1]) remplir(ctx, ovale(s * 0.047 * large, y0 + 0.29, 0.011, 0.014, 1, 0, 0, 10), PALETTE.encre);
  if (modele === 1) {
    // Sanglier : crinière hérissée, boutoir, défenses.
    for (let i = 0; i < 9; i++) filet(ctx, v([[0, y0 + 0.08 + i * 0.022], [(i % 2 ? 1 : -1) * 0.03, y0 + 0.07 + i * 0.022]]), '#2c2426', 0.013);
    const groin = ovale(0, y0 + 0.44, 0.045, 0.026, 1, 0.01, 0, 20);
    remplir(ctx, groin, '#c08d80');
    filet(ctx, groin, PALETTE.encre, 0.015, true);
    for (const s of [-1, 1]) remplir(ctx, ovale(s * 0.016, y0 + 0.443, 0.007, 0.009, 1, 0, 0, 8), PALETTE.encre);
    os([[0.045, y0 + 0.375], [0.095, y0 + 0.4], [0.105, y0 + 0.45]], 0.02, '#f4ead0');
  } else {
    const nez = ovale(0, y0 + 0.435, 0.03, 0.02, 1, 0.01, 0, 18);
    remplir(ctx, nez, '#2b2228');
    if (modele === 0) {
      // Grands bois de cerf, étalés.
      const bois2 = '#d8b98a';
      os([[0.12, y0 + 0.17], [0.15, y0 + 0.29]], 0.022, bois2);
      os([[0.21, y0 + 0.125], [0.25, y0 + 0.27]], 0.022, bois2);
      os([[0.31, y0 + 0.13], [0.35, y0 + 0.26]], 0.02, bois2);
      os([[0.33, y0 + 0.14], [0.42, y0 + 0.17]], 0.018, bois2);
      os([[0.035, y0 + 0.215], [0.1, y0 + 0.165], [0.22, y0 + 0.115], [0.34, y0 + 0.135], [0.415, y0 + 0.075]], 0.03, bois2);
    } else {
      // Bouquetin : deux longues cornes annelées, recourbées.
      const c = '#8d7355';
      os([[0.032, y0 + 0.225], [0.11, y0 + 0.13], [0.24, y0 + 0.1], [0.35, y0 + 0.17], [0.375, y0 + 0.285]], 0.045, c);
      for (const s of [-1, 1]) {
        const q = courbe(v([[s * 0.032, y0 + 0.225], [s * 0.11, y0 + 0.13], [s * 0.24, y0 + 0.1], [s * 0.35, y0 + 0.17], [s * 0.375, y0 + 0.285]]), 6);
        for (let i = 2; i < q.length - 2; i += 2) {
          const a = Math.atan2(q[i + 1]!.y - q[i]!.y, q[i + 1]!.x - q[i]!.x) + Math.PI / 2;
          filet(ctx, [{ x: q[i]!.x - Math.cos(a) * 0.021, y: q[i]!.y - Math.sin(a) * 0.021 }, { x: q[i]!.x + Math.cos(a) * 0.021, y: q[i]!.y + Math.sin(a) * 0.021 }], alpha(PALETTE.encre, 0.75), 0.009);
        }
      }
    }
  }
  if (modele === 2) for (const s of [-1, 1]) filet(ctx, v([[s * 0.012, y0 + 0.455], [s * 0.004, y0 + 0.485]]), '#5a4636', 0.014);
}

export function instrument(p: Plan) {
  const { l, h, modele, graine } = p;
  const coussin = rectangleArrondi(0, 0, l - 0.04, h - 0.03, 0.09);
  const tissu = p.nuance(p.teinte ?? ['#7c1c3f', '#2f5f8a'][modele]!, 3, 0.05);
  return [objetMeuble(p, coussin, (ctx, env) => {
    const or = metalDe(p, env, 4);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) gland(ctx, sx * (l / 2 - 0.045), sy * (h / 2 - 0.04), 0.045, Math.atan2(sy, sx), or);
    velours(ctx, coussin, tissu, graine);
    bomber(ctx, coussin, 0.4);
    galonner(ctx, 0, 0, l - 0.13, h - 0.12, 0.03, assombrir(tissu, 0.35), or);
    contourEncre(ctx, coussin, { ep: 0.028, graine });
    ctx.save();
    ctx.rotate(modele ? 0.16 : -0.16);
    const table = p.nuance('#e0b26a', 1, 0.06);
    const sombre = p.nuance('#6a3a24', 2, 0.06);
    // Manche, touches et chevillier.
    const bout = modele ? 0.36 : 0.33;
    const manche = v([[0.0, -0.026], [bout, -0.02], [bout, 0.02], [0.0, 0.026]]);
    if (!modele) {
      const tete = v([[bout - 0.012, -0.024], [bout + 0.045, -0.13], [bout + 0.08, -0.12], [bout + 0.028, 0.022]]);
      ombreContact(ctx, tete, 0.03, 0.5);
      remplir(ctx, tete, sombre);
      filet(ctx, tete, PALETTE.encre, 0.017, true);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) boule(ctx, bout + 0.022 + i * 0.013 + s * 0.031, -0.03 - i * 0.025, 0.0095, '#e9dcc0', graine + i);
    }
    const caisse = modele
      ? [...courbe(v([[0.06, 0], [0.05, -0.07], [0.0, -0.1], [-0.06, -0.088], [-0.13, -0.072], [-0.2, -0.108], [-0.28, -0.125], [-0.345, -0.075], [-0.36, 0]]), 5), ...courbe(v([[-0.36, 0], [-0.345, 0.075], [-0.28, 0.125], [-0.2, 0.108], [-0.13, 0.072], [-0.06, 0.088], [0.0, 0.1], [0.05, 0.07], [0.06, 0]]), 5)]
      : [...courbe(v([[0.09, -0.02], [0.02, -0.055], [-0.08, -0.125], [-0.21, -0.15], [-0.32, -0.1], [-0.355, 0]]), 6), ...courbe(v([[-0.355, 0], [-0.32, 0.1], [-0.21, 0.15], [-0.08, 0.125], [0.02, 0.055], [0.09, 0.02]]), 6)];
    ombreContact(ctx, caisse, 0.06, 0.6);
    remplir(ctx, caisse, table);
    ctx.save();
    tracer(ctx, caisse);
    ctx.clip();
    for (let i = -7; i <= 7; i++) filet(ctx, v([[-0.4, i * 0.022], [0.1, i * 0.022 + 0.004]]), alpha(assombrir(table, 0.5), 0.35), 0.006);
    ctx.restore();
    biseau(ctx, caisse, 0.018, 0.8);
    filet(ctx, caisse.map((q) => ({ x: -0.14 + (q.x + 0.14) * 0.93, y: q.y * 0.9 })), sombre, 0.011, true);
    contourEncre(ctx, caisse, { ep: 0.026, graine });
    remplir(ctx, manche, sombre);
    filet(ctx, manche, PALETTE.encre, 0.017, true);
    if (modele) {
      // Vièle : ouïes en croissant, volute, archet posé à côté.
      for (const s of [-1, 1]) filet(ctx, courbe(v([[-0.085, s * 0.052], [-0.12, s * 0.036], [-0.155, s * 0.052]]), 5), PALETTE.encre, 0.015);
      boule(ctx, bout + 0.022, 0, 0.032, sombre, graine);
      for (const s of [-1, 1]) for (const u of [0.0, 0.035]) boule(ctx, bout - 0.03 - u, s * 0.036, 0.011, '#e9dcc0', graine);
    } else {
      // Luth : rosace ajourée.
      remplir(ctx, cercle(0.052, -0.1, 0, 28), '#3a2218');
      etoile(ctx, -0.1, 0, 0.046, 8, 0.55, or, assombrir(or, 0.35));
      filet(ctx, cercle(0.052, -0.1, 0, 28), or, 0.009, true);
      for (let i = 0; i < 6; i++) filet(ctx, v([[0.12 + i * 0.034, -0.024], [0.12 + i * 0.034, 0.024]]), '#e6cf9a', 0.007);
    }
    const chevalet = rectangle(-0.25, 0, 0.022, 0.12);
    remplir(ctx, chevalet, sombre);
    filet(ctx, chevalet, PALETTE.encre, 0.01, true);
    for (let i = 0; i < 4; i++) filet(ctx, v([[-0.25, (i - 1.5) * 0.02], [bout, (i - 1.5) * 0.009]]), '#fff6dc', 0.0055);
    ctx.restore();
    if (modele) {
      const archet = v([[-0.33, -0.155], [0.3, -0.115]]);
      filet(ctx, courbe(v([[-0.33, -0.155], [0.0, -0.172], [0.3, -0.115]]), 7), PALETTE.encre, 0.026);
      filet(ctx, courbe(v([[-0.33, -0.155], [0.0, -0.172], [0.3, -0.115]]), 7), '#a8643a', 0.013);
      filet(ctx, archet, '#fff6dc', 0.008);
    }
  })];
}

/** Miroir sur pied, incliné vers la pièce : on voit la glace de biais et sa tablette. */
export function miroir(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.07, 0.06]);
  const cy = -0.055;
  const glace = (d: number): Vec[] => (modele ? rectangleArrondi(0, cy, l - 0.13 - 2 * d, h - 0.17 - 2 * d, 0.03) : ovale(0, cy, (l - 0.13) / 2 - d, (h - 0.17) / 2 - d, 1, 0, 0, 56));
  const contour = rectangleArrondi(0, 0, l - 0.02, h - 0.02, 0.04);
  return [objetMeuble(p, contour, (ctx, env) => {
    const fer = metalBati(p, env, 3);
    // Patins, montants, tablette de devant.
    for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.035), 0, h - 0.02, 0.055, moulure, { angle: Math.PI / 2, graine: graine + s, usure: 0.1, ep: 0.022 });
    latte(ctx, 0, h / 2 - 0.075, l - 0.05, 0.12, bois, { graine, usure: 0.1, ep: 0.024 });
    decorTraverse(ctx, p, 0, h / 2 - 0.028, l - 0.12, 0.026, fer);
    const cadre = glace(0);
    ombreContact(ctx, cadre, 0.06, 0.6);
    remplir(ctx, cadre, moulure);
    biseau(ctx, cadre, 0.02, 1);
    contourEncre(ctx, cadre, { ep: 0.026, graine });
    if (modele) borderFini(ctx, p, cadre, 0.045, fer);
    else if (p.bati.ornement > 1 || p.bati.peinture) couronneFinie(ctx, p, glace(0.024), 0.04, fer);
    else filet(ctx, glace(0.022), fer, 0.013, true);
    const verre = glace(0.05);
    remplir(ctx, verre, '#9fc3cf');
    ctx.save();
    tracer(ctx, verre);
    ctx.clip();
    remplir(ctx, ovale(-0.05, cy + 0.11, 0.42, 0.13, graine, 0.06, 0, 30), '#7ba6b8');
    // Reflets obliques.
    for (const [x, w, a] of [[-0.14, 0.075, 0.62], [-0.03, 0.028, 0.5], [0.17, 0.045, 0.4]] as const) remplir(ctx, v([[x, cy + 0.2], [x + w, cy + 0.2], [x + w + 0.17, cy - 0.2], [x + 0.17, cy - 0.2]]), alpha('#ffffff', a));
    ctx.restore();
    ombreInterne(ctx, verre, 0.03, 0.4);
    contourEncre(ctx, verre, { ep: 0.018, graine });
    for (const s of [-1, 1]) boule(ctx, s * (l / 2 - 0.052), cy, 0.026, fer, graine);
    // Peigne d'os, brosse et flacon sur la tablette.
    const y = h / 2 - 0.088;
    const peigne = rectangleArrondi(-0.17, y, 0.13, 0.046, 0.008);
    remplir(ctx, peigne, '#efe2c0');
    for (let i = 0; i < 9; i++) filet(ctx, v([[-0.22 + i * 0.0125, y - 0.002], [-0.22 + i * 0.0125, y + 0.021]]), PALETTE.encre, 0.005);
    filet(ctx, peigne, PALETTE.encre, 0.013, true);
    flacon(ctx, 0.05, y, 0.034, modele ? '#3f9f8a' : '#c25a86', metalDe(p, env, 4), graine);
    flacon(ctx, 0.14, y + 0.004, 0.028, '#7f5fc0', metalDe(p, env, 4), graine + 1);
  })];
}

/** Métier à tapisser : la tapisserie avance de la gauche vers la droite, les fils de chaîne attendent. */
export function metierTapisserie(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.07, 0.06]);
  const e = 0.075;
  const [L, H] = [l - 2 * e, h - 2 * e];
  const contour = rectangle(0, 0, l, h);
  return [objetMeuble(p, contour, (ctx, env) => {
    const fer = metalBati(p, env, 3);
    const zone = rectangle(0, 0, L + 0.02, H + 0.02);
    remplir(ctx, zone, '#4b372d');
    // Fils de chaîne.
    ctx.strokeStyle = '#efe2c2';
    ctx.lineWidth = 0.007;
    ctx.beginPath();
    for (let i = 0; i <= 34; i++) {
      const y = (i / 34 - 0.5) * (H - 0.02);
      ctx.moveTo(-L / 2, y);
      ctx.lineTo(L / 2, y);
    }
    ctx.stroke();
    ombreInterne(ctx, zone, 0.07, 0.5);
    // Partie tissée : lisière en escalier, là où l'on travaille.
    const fin = L * 0.2;
    const marches = Array.from({ length: 13 }, (_, i) => ({ x: fin + (hacher(graine, Math.floor(i / 2), 5) - 0.4) * 0.16, y: (i / 12 - 0.5) * H }));
    const tisse = [{ x: -L / 2, y: -H / 2 }, ...marches, { x: -L / 2, y: H / 2 }];
    const fond = p.nuance(p.teinte ?? ['#24476e', '#8a2338'][modele]!, 4, 0.05);
    ombreContact(ctx, tisse, 0.02, 0.5);
    remplir(ctx, tisse, fond);
    ctx.save();
    tracer(ctx, tisse);
    ctx.clip();
    if (modele === 0) {
      // Mille-fleurs : un arbre chargé d'oranges, un oiseau de chaque côté.
      for (let i = 0; i < 46; i++) fleuron(ctx, (hacher(graine, i) - 0.5) * L, (hacher(graine, i, 1) - 0.5) * H, 0.024 + 0.008 * (i % 2), 5, ['#e9b9c0', '#f1dfa4', '#8fb7d8', '#d8705a'][i % 4]!, '#f6f0dc', i);
      const x = -L * 0.16;
      remplir(ctx, v([[x - 0.02, 0.0], [x + 0.02, 0.0], [x + 0.03, H * 0.42], [x - 0.03, H * 0.42]]), '#8f5f38');
      remplir(ctx, ovale(x, H * 0.44, 0.27, 0.05, 1, 0.08, 0, 24), '#4f8a48');
      for (const [u, w, r] of [[0, -0.12, 0.125], [-0.11, -0.05, 0.095], [0.11, -0.05, 0.095]] as const) {
        remplir(ctx, ovale(x + u, w, r, r * 0.86, graine, 0.08, 0, 24), '#3f7a45');
        filet(ctx, ovale(x + u, w, r * 0.72, r * 0.6, graine, 0.1, 0, 20), '#6fa85a', 0.011, true);
      }
      for (const [u, w] of [[-0.05, -0.17], [0.05, -0.12], [-0.13, -0.05], [0.13, -0.04], [0, -0.04]] as const) remplir(ctx, cercle(0.021, x + u, w, 14), '#eb9a33');
      for (const s of [-1, 1]) oiseau(ctx, x + s * 0.23, 0.13, 0.17, s > 0 ? 0 : Math.PI, '#f3ead2', '#d9b45a', graine);
    } else {
      // Semis de lys, grand écu au milieu.
      for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) lys(ctx, -L / 2 + 0.08 + i * 0.145 + (j & 1) * 0.072, (j - 1.5) * H * 0.245, 0.042, '#e2b64c', false);
      const x = -L * 0.15;
      const ecu = [...courbe(v([[x - 0.14, -0.17], [x - 0.14, 0.02], [x - 0.08, 0.13], [x, 0.18]]), 5), ...courbe(v([[x, 0.18], [x + 0.08, 0.13], [x + 0.14, 0.02], [x + 0.14, -0.17]]), 5)];
      remplir(ctx, ecu, '#24476e');
      remplir(ctx, v([[x - 0.2, 0.02], [x + 0.2, -0.14], [x + 0.2, -0.05], [x - 0.2, 0.11]]), '#e2b64c');
      filet(ctx, ecu, '#f3e3b0', 0.02, true);
    }
    // Bordure tissée, puis côtes de la trame.
    for (const s of [-1, 1]) {
      const b = rectangle(0, s * (H / 2 - 0.028), L, 0.056);
      remplir(ctx, b, modele ? '#24476e' : '#8a2338');
      for (let i = 0; i < 20; i++) remplir(ctx, v([[-L / 2 + i * 0.075, s * (H / 2 - 0.028)], [-L / 2 + 0.024 + i * 0.075, s * (H / 2 - 0.028) - 0.017], [-L / 2 + 0.048 + i * 0.075, s * (H / 2 - 0.028)], [-L / 2 + 0.024 + i * 0.075, s * (H / 2 - 0.028) + 0.017]]), '#e2b64c');
    }
    ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.2);
    ctx.lineWidth = 0.007;
    ctx.beginPath();
    for (let x = -L / 2; x < fin + 0.15; x += 0.021) {
      ctx.moveTo(x, -H / 2);
      ctx.lineTo(x, H / 2);
    }
    ctx.stroke();
    ctx.restore();
    filet(ctx, marches, PALETTE.encre, 0.016);
    // Navettes et pelotes sur les fils.
    for (const [i, [u, w, c]] of ([[0.31, -0.14, '#d8705a'], [0.42, 0.04, '#e2b64c'], [0.33, 0.17, '#5f93c9']] as const).entries()) pelote(ctx, u * L, w, 0.046, c, graine + i);
    const navette = ovale(L * 0.41, -0.17, 0.07, 0.022, 1, 0, 0.3, 18);
    remplir(ctx, navette, '#c99a5c');
    filet(ctx, navette, PALETTE.encre, 0.014, true);
    // Ensouples et montants, chevilles aux coins.
    for (const s of [-1, 1]) {
      latte(ctx, 0, s * (h / 2 - e / 2), l, e, bois, { graine: graine + s, usure: 0.1, ep: 0.024 });
      decorTraverse(ctx, p, 0, s * (h / 2 - e / 2), l - 0.24, e * 0.8, fer);
    }
    for (const s of [-1, 1]) latte(ctx, s * (l / 2 - e / 2), 0, h, e, moulure, { angle: Math.PI / 2, graine: graine + 4 + s, usure: 0.1, ep: 0.024 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) boule(ctx, sx * (l / 2 - e / 2), sy * (h / 2 - e / 2), 0.024, fer, graine);
    contourEncre(ctx, contour, { ep: 0.03, graine });
  })];
}

/** Horloge astronomique : grand cadran couché sur une table ronde ; heures, zodiaque, soleil et lune. */
export function horloge(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois } = boiseries(p, [1, 2], [0.07, 0.06]);
  const R = Math.min(l, h) / 2 - 0.01;
  const nuit = modele ? '#5a1f3a' : '#23406e';
  return [objetMeuble(p, cercle(R), (ctx, env) => {
    const fer = metalBati(p, env, 3);
    const or = metalDe(p, env, 4);
    remplir(ctx, cercle(R), bois);
    biseau(ctx, cercle(R), 0.02, 1);
    contourEncre(ctx, cercle(R), { ep: 0.03, graine });
    couronneFinie(ctx, p, cercle(R * 0.91), R * 0.13, fer);
    sertir(ctx, p, cercle(R * 0.91), 0.3, 0.018, fer);
    const bord = cercle(R * 0.8);
    ombreContact(ctx, bord, 0.04, 0.5);
    metal(ctx, bord, or, graine, { ep: 0.022, relief: 0.015 });
    remplir(ctx, cercle(R * 0.74), '#f6eedb');
    filet(ctx, cercle(R * 0.74), PALETTE.encre, 0.012, true);
    // Heures : chiffres figurés par un, deux ou trois traits.
    for (let i = 0; i < 12; i++) {
      const a = i * 0.5236;
      const n = i % 3 ? 1 : 3;
      for (let k = 0; k < n; k++) {
        const b = a + (k - (n - 1) / 2) * 0.075;
        filet(ctx, v([[Math.cos(b) * R * 0.7, Math.sin(b) * R * 0.7], [Math.cos(b) * R * 0.57, Math.sin(b) * R * 0.57]]), PALETTE.encre, 0.011);
      }
    }
    const ciel = cercle(R * 0.53);
    remplir(ctx, ciel, nuit);
    ombreInterne(ctx, ciel, 0.02, 0.35);
    dorure(ctx, ciel, or, 0.013, true);
    for (let i = 0; i < 12; i++) etoile(ctx, Math.cos(i * 0.5236 + 0.26) * R * 0.44, Math.sin(i * 0.5236 + 0.26) * R * 0.44, 0.017, 4, 0.4, '#f8e6a8', '#d9a441');
    dorure(ctx, cercle(R * 0.35), or, 0.009, true);
    // Soleil au centre, lune sur son anneau.
    etoile(ctx, 0, 0, R * 0.27, 12, 0.6, '#f3c64a', '#c9872c');
    const t = p.tirage(9) * 6.283;
    const [mx, my] = [Math.cos(t) * R * 0.35, Math.sin(t) * R * 0.35];
    remplir(ctx, cercle(0.027, mx, my, 20), '#f4f1e4');
    remplir(ctx, cercle(0.022, mx + 0.012, my - 0.006, 18), nuit);
    filet(ctx, cercle(0.027, mx, my, 20), PALETTE.encre, 0.01, true);
    for (const [k, L2, w] of [[0.12, 0.5, 0.026], [0.67, 0.68, 0.017]] as const) {
      const a = (p.tirage(10) + k) * 6.283;
      const aiguille = v([[-Math.cos(a) * R * 0.14, -Math.sin(a) * R * 0.14], [Math.cos(a) * R * L2, Math.sin(a) * R * L2]]);
      filet(ctx, aiguille, PALETTE.encre, w + 0.012);
      filet(ctx, aiguille, k < 0.5 ? or : '#e8d9b0', w * 0.6);
    }
    boule(ctx, 0, 0, 0.024, or, graine);
  })];
}

/** Portrait sur chevalet, vu de biais : la toile penchée, les trois pieds, la palette du peintre. */
export function portrait(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.07, 0.06]);
  const [L, H, cy] = [l - 0.12, h - 0.17, -0.04];
  const cadre = rectangle(0, cy, L, H);
  return [objetMeuble(p, cadre, (ctx, env) => {
    const fer = metalBati(p, env, 3);
    // Pieds du chevalet, qui dépassent dessous.
    for (const [x0, y0, x1, y1] of [[-0.1, -0.1, -l / 2 + 0.05, h / 2 - 0.035], [0.1, -0.1, l / 2 - 0.05, h / 2 - 0.035], [0, 0, 0, -h / 2 + 0.02]] as const) {
      filet(ctx, v([[x0, y0], [x1, y1]]), PALETTE.encre, 0.062);
      filet(ctx, v([[x0, y0], [x1, y1]]), bois, 0.04);
    }
    latte(ctx, 0, h / 2 - 0.105, l - 0.06, 0.055, bois, { graine, usure: 0.1, ep: 0.022 });
    ombreContact(ctx, cadre, 0.07, 0.6);
    const w = 0.062;
    remplir(ctx, cadre, moulure);
    biseau(ctx, cadre, 0.02, 1);
    if (p.bati.ornement >= 4) for (const s of [-1, 1]) {
      baguette(ctx, 0, cy + s * (H / 2 - w / 2), L, w, fer, graine);
      baguette(ctx, s * (L / 2 - w / 2), cy, H, w, fer, graine, { angle: Math.PI / 2 });
    } else borderFini(ctx, p, cadre, w * 0.85, fer);
    if (p.bati.pierres) for (const sx of [-1, 1]) for (const sy of [-1, 1]) gemme(ctx, sx * (L / 2 - w / 2), cy + sy * (H / 2 - w / 2), 0.022, p.bati.pierres[sx > 0 ? 0 : 1], fer);
    contourEncre(ctx, cadre, { ep: 0.028, graine });
    const toile = rectangle(0, cy, L - 2 * w, H - 2 * w);
    remplir(ctx, toile, modele ? '#3f5a4a' : '#5c3a34');
    ctx.save();
    tracer(ctx, toile);
    ctx.clip();
    ctx.translate(0, cy);
    remplir(ctx, ovale(-0.07, -0.05, 0.2, 0.17, graine, 0.08, 0, 26), alpha('#e8c98a', 0.35));
    const [robe, chev] = modele ? ['#24476e', '#6a4128'] : ['#a3283f', '#c98a3a'];
    // Buste, cou, visage, coiffe : une figure simple, en aplats.
    const buste = symetrique([[0, 0.03], [0.06, 0.07], [0.145, 0.115], [0.17, 0.26], [0, 0.27]], 4);
    if (!modele) remplir(ctx, ovale(0, 0.0, 0.088, 0.115, graine, 0.03, 0, 26), chev);
    remplir(ctx, buste, robe);
    filet(ctx, buste, PALETTE.encre, 0.013, true);
    remplir(ctx, symetrique([[0, 0.03], [0.028, 0.04], [0.045, 0.09], [0, 0.12]], 4), '#efc9a4');
    const visage = ovale(0, -0.022, 0.056, 0.068, 1, 0.01, 0, 26);
    remplir(ctx, visage, '#f3d0ab');
    filet(ctx, visage, PALETTE.encre, 0.011, true);
    for (const s of [-1, 1]) {
      remplir(ctx, ovale(s * 0.021, -0.026, 0.0065, 0.005, 1, 0, 0, 8), PALETTE.encre);
      remplir(ctx, ovale(s * 0.032, 0.0, 0.012, 0.008, 1, 0, 0, 10), alpha('#d9705a', 0.5));
    }
    filet(ctx, v([[-0.011, 0.021], [0.011, 0.021]]), '#a8333a', 0.008);
    if (modele) {
      const barbe = symetrique([[0, 0.012], [0.05, -0.01], [0.045, 0.04], [0, 0.075]], 4);
      remplir(ctx, barbe, chev);
      filet(ctx, v([[-0.011, 0.022], [0.011, 0.022]]), '#c25a4a', 0.008);
      const toque = symetrique([[0, -0.115], [0.06, -0.105], [0.075, -0.062], [0, -0.055]], 4);
      remplir(ctx, toque, '#7c1c3f');
      filet(ctx, toque, PALETTE.encre, 0.011, true);
      filet(ctx, courbe(v([[0.03, -0.075], [0.09, -0.12], [0.14, -0.1]]), 5), '#f6efe0', 0.018);
      filet(ctx, courbe(v([[-0.08, 0.1], [0, 0.165], [0.08, 0.1]]), 6), '#e2b64c', 0.014);
    } else {
      filet(ctx, courbe(v([[-0.052, -0.055], [0, -0.09], [0.052, -0.055]]), 6), chev, 0.03);
      filet(ctx, courbe(v([[-0.055, -0.075], [0, -0.108], [0.055, -0.075]]), 6), '#f0c85a', 0.014);
      filet(ctx, courbe(v([[-0.04, 0.078], [0, 0.115], [0.04, 0.078]]), 6), '#f6eddc', 0.011);
    }
    ctx.restore();
    ombreInterne(ctx, toile, 0.03, 0.35);
    contourEncre(ctx, toile, { ep: 0.018, graine });
    // Palette et pinceaux sur la réglette.
    const [px, py] = [(modele ? -1 : 1) * l * 0.29, h / 2 - 0.075];
    const palette = ovale(px, py, 0.095, 0.058, graine, 0.05, 0.1, 26);
    ombreContact(ctx, palette, 0.03, 0.5);
    remplir(ctx, palette, '#d8ab6c');
    contourEncre(ctx, palette, { ep: 0.018, graine });
    for (const [i, c] of ['#b8263e', '#e2b03c', '#34648f', '#f6efe0', '#3f7a45'].entries()) remplir(ctx, ovale(px + (i - 2) * 0.031, py - 0.012 + (i % 2) * 0.026, 0.013, 0.011, i, 0.1, 0, 12), c);
    for (const [i, c] of ['#b8263e', '#34648f'].entries()) {
      const x = -px * (0.75 + i * 0.3);
      filet(ctx, v([[x - 0.06, py], [x + 0.06, py - 0.012 + i * 0.012]]), PALETTE.encre, 0.02);
      filet(ctx, v([[x - 0.055, py], [x + 0.03, py - 0.008 + i * 0.009]]), '#c99a5c', 0.01);
      filet(ctx, v([[x + 0.035, py - 0.009 + i * 0.01], [x + 0.06, py - 0.012 + i * 0.012]]), c, 0.012);
    }
  })];
}

// ---------------------------------------------------------------- Niveaux 8 et 9

/** Plumet : barbes ondulées, de `a` vers l'arrière. */
function plumet(ctx: Ctx, pts: readonly (readonly [number, number])[], w: number, teinte: string, graine: number): void {
  const axe = courbe(v(pts), 7);
  const n = axe.length;
  const cote = (s: number): Vec[] => axe.map((q, i) => {
    const r = axe[Math.min(i + 1, n - 1)]!;
    const o = axe[Math.max(i - 1, 0)]!;
    const a = Math.atan2(r.y - o.y, r.x - o.x) + Math.PI / 2;
    const k = s * w * Math.sin(Math.PI * (0.12 + 0.86 * (i / (n - 1)))) * (i % 2 ? 1 : 0.8);
    return { x: q.x + Math.cos(a) * k, y: q.y + Math.sin(a) * k };
  });
  const forme = [...cote(1), ...cote(-1).reverse()];
  ombreContact(ctx, forme, 0.03, 0.5);
  remplir(ctx, forme, teinte);
  bomber(ctx, forme, 0.35);
  filet(ctx, axe, eclaircir(teinte, 0.45), 0.012);
  contourEncre(ctx, forme, { ep: 0.018, graine });
}

/** Armure debout sur son socle, vue d'en haut : heaume et plumet, épaulières, gantelets sur l'arme. */
export function armure(p: Plan) {
  const { l, h, modele, graine } = p;
  const socle = rectangleArrondi(0, 0, l, h, 0.03);
  const plume = p.nuance(p.teinte ?? ['#b3242f', '#27549a'][modele]!, 3, 0.05);
  return [objetMeuble(p, socle, (ctx, env) => {
    const or = metalDe(p, env, 4);
    const acier = '#b4bcc8';
    marbre(ctx, socle, '#4a4450', '#9a93a8', graine, { n: 5, ep: 0.028 });
    galonner(ctx, 0, 0, l - 0.05, h - 0.05, 0.022, '#4a4450', or);
    // Solerets, devant.
    for (const s of [-1, 1]) metal(ctx, ovale(s * 0.085, 0.165, 0.042, 0.085, graine, 0.01, s * -0.12, 24), acier, graine, { ep: 0.018 });
    // Bras repliés vers l'avant.
    for (const s of [-1, 1]) {
      const main = modele && s > 0 ? [0.255, 0.1] as const : [s * 0.032, 0.175] as const;
      const bras = courbe(v([[s * 0.22, -0.01], [s * 0.225, 0.08], main]), 6);
      filet(ctx, bras, PALETTE.encre, 0.1);
      filet(ctx, bras, acier, 0.076);
      filet(ctx, bras.map((q) => ({ x: q.x - 0.012, y: q.y - 0.012 })), alpha('#ffffff', 0.5), 0.016);
      boule(ctx, s * 0.225, 0.08, 0.042, eclaircir(acier, 0.1), graine);
    }
    const plastron = ovale(0, -0.02, 0.2, 0.135, graine, 0.01, 0, 36);
    ombreContact(ctx, plastron, 0.05, 0.55);
    metal(ctx, plastron, acier, graine, { ep: 0.022 });
    rinceau(ctx, -0.13, 0.082, 0.13, 0.082, 0.02, 5, or);
    for (const s of [-1, 1]) {
      const epaule = ovale(s * 0.215, -0.035, 0.105, 0.115, graine, 0.01, s * 0.2, 32);
      ombreContact(ctx, epaule, 0.04, 0.55);
      metal(ctx, epaule, acier, graine + s, { ep: 0.022 });
      for (const k of [0.72, 0.42]) filet(ctx, ovale(s * 0.215, -0.035, 0.105 * k, 0.115 * k, graine, 0.01, s * 0.2, 26), k > 0.6 ? or : alpha(PALETTE.encre, 0.6), k > 0.6 ? 0.014 : 0.009, true);
      rivet(ctx, s * 0.215, -0.035, 0.014, or);
    }
    if (modele) {
      // Écu au bras gauche, vu de biais.
      const ecu = [...courbe(v([[-0.37, -0.12], [-0.39, 0.03], [-0.33, 0.16], [-0.26, 0.21]]), 5), ...courbe(v([[-0.26, 0.21], [-0.21, 0.1], [-0.215, -0.02], [-0.24, -0.12]]), 5)];
      ombreContact(ctx, ecu, 0.04, 0.55);
      remplir(ctx, ecu, plume);
      bomber(ctx, ecu, 0.4);
      dorure(ctx, ecu, or, 0.016, true);
      lys(ctx, -0.305, 0.03, 0.062, or);
    }
    // Heaume : dôme, crête, visière pointue vers l'avant.
    const visiere = symetrique([[0, -0.02], [0.092, 0.01], [0.062, 0.085], [0, 0.135]], 5);
    ombreContact(ctx, visiere, 0.04, 0.5);
    metal(ctx, visiere, eclaircir(acier, 0.06), graine, { ep: 0.02 });
    for (const s of [-1, 1]) for (const k of [0, 1, 2]) remplir(ctx, ovale(s * (0.02 + k * 0.016), 0.09 - k * 0.012, 0.0055, 0.009, 1, 0, 0, 8), PALETTE.encre);
    for (const s of [-1, 1]) filet(ctx, v([[s * 0.014, 0.053], [s * 0.066, 0.036]]), PALETTE.encre, 0.016);
    const heaume = ovale(0, -0.035, 0.104, 0.108, graine, 0.006, 0, 36);
    ombreContact(ctx, heaume, 0.045, 0.55);
    metal(ctx, heaume, acier, graine, { ep: 0.022 });
    dorure(ctx, v([[0, 0.066], [0, -0.13]]), or, 0.024);
    plumet(ctx, modele ? [[0, -0.05], [-0.05, -0.15], [-0.14, -0.21], [-0.23, -0.2]] : [[0, -0.045], [0.05, -0.15], [0.15, -0.21], [0.25, -0.185]], 0.05, plume, graine);
    if (modele) {
      // Hallebarde tenue de biais.
      const [a, b] = [{ x: 0.24, y: 0.26 }, { x: 0.325, y: -0.2 }];
      filet(ctx, [a, b], PALETTE.encre, 0.042);
      filet(ctx, [a, b], '#8a5230', 0.024);
      const fer = v([[0.315, -0.17], [0.23, -0.19], [0.215, -0.105], [0.3, -0.11]]);
      const pointe = v([[0.312, -0.19], [0.336, -0.29], [0.35, -0.185]]);
      const bec = v([[0.33, -0.165], [0.385, -0.15], [0.327, -0.12]]);
      for (const q of [fer, pointe, bec]) metal(ctx, q, eclaircir(acier, 0.15), graine, { ep: 0.015, relief: 0.008 });
      boule(ctx, 0.258, 0.13, 0.046, acier, graine);
    } else {
      // Mains jointes sur le pommeau de l'épée, plantée devant.
      dorure(ctx, v([[-0.115, 0.205], [0.115, 0.205]]), or, 0.03);
      for (const s of [-1, 1]) boule(ctx, s * 0.117, 0.205, 0.021, or, graine);
      for (const s of [-1, 1]) boule(ctx, s * 0.034, 0.185, 0.043, acier, graine);
      boule(ctx, 0, 0.17, 0.03, or, graine);
      remplir(ctx, cercle(0.012, 0, 0.17, 12), '#b8263e');
    }
  })];
}

/** Buste sur piédouche : épaules drapées, chevelure, couronne de laurier. */
export function buste(p: Plan) {
  const { l, h, modele, graine } = p;
  const socle = rectangleArrondi(0, 0, l, h, 0.02);
  return [objetMeuble(p, socle, (ctx, env) => {
    const or = metalDe(p, env, 4);
    const corps = modele ? '#a8713f' : '#eee9df';
    const ombre = modele ? '#5f3a22' : '#9c96a2';
    marbre(ctx, socle, modele ? '#e6dfd2' : '#2f5f52', modele ? '#8d8794' : '#cfe4d2', graine, { n: 5, ep: 0.028 });
    dorure(ctx, rectangle(0, 0, l - 0.075, h - 0.075), or, 0.018, true);
    ctx.translate(0, -0.025);
    ctx.scale(1.08, 1.08);
    // Épaules et drapé.
    const epaules = symetrique([[0, -0.115], [0.12, -0.105], [0.215, -0.05], [0.225, 0.04], [0.15, 0.1], [0, 0.135]]);
    ombreContact(ctx, epaules, 0.06, 0.6);
    remplir(ctx, epaules, corps);
    ctx.save();
    tracer(ctx, epaules);
    ctx.clip();
    for (let i = 0; i < 8; i++) {
      const u = -0.24 + i * 0.05;
      filet(ctx, courbe(v([[u, -0.13], [u + 0.06, 0.0], [u + 0.17, 0.14]]), 5), alpha(ombre, 0.8), 0.013);
      filet(ctx, courbe(v([[u + 0.016, -0.13], [u + 0.076, 0.0], [u + 0.186, 0.14]]), 5), alpha('#ffffff', modele ? 0.28 : 0.7), 0.009);
    }
    ctx.restore();
    bomber(ctx, epaules, 0.5);
    contourEncre(ctx, epaules, { ep: 0.024, graine });
    // Agrafe sur l'épaule.
    boule(ctx, 0.15, -0.02, 0.026, or, graine);
    // Visage tourné vers la pièce : front, nez, menton dépassent sous la chevelure.
    const visage = symetrique([[0, 0.0], [0.078, 0.03], [0.074, 0.1], [0.05, 0.15], [0.02, 0.165], [0, 0.168]], 4);
    remplir(ctx, visage, eclaircir(corps, 0.08));
    bomber(ctx, visage, 0.4);
    contourEncre(ctx, visage, { ep: 0.017, graine });
    for (const s of [-1, 1]) {
      filet(ctx, courbe(v([[s * 0.014, 0.098], [s * 0.036, 0.108], [s * 0.058, 0.096]]), 4), alpha(PALETTE.encre, 0.8), 0.011);
      filet(ctx, courbe(v([[s * 0.018, 0.116], [s * 0.035, 0.123], [s * 0.05, 0.114]]), 4), alpha(PALETTE.encre, 0.65), 0.008);
    }
    // Nez, vu d'en haut, plus clair que les joues.
    const nez = v([[-0.01, 0.09], [0.01, 0.09], [0.017, 0.142], [0, 0.152], [-0.017, 0.142]]);
    remplir(ctx, nez, eclaircir(corps, 0.35));
    filet(ctx, nez, alpha(PALETTE.encre, 0.7), 0.008, true);
    const crane = ovale(0, -0.02, 0.095, 0.1, graine, 0.02, 0, 32);
    ombreContact(ctx, crane, 0.04, 0.55);
    remplir(ctx, crane, corps);
    // Boucles en spirale.
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4 + graine;
      const d = 0.082 * Math.sqrt(i / 26);
      const [x, y] = [Math.cos(a) * d, -0.02 + Math.sin(a) * d];
      const boucle = Array.from({ length: 8 }, (_, k) => ({ x: x + Math.cos(k * 0.75 + a) * 0.017 * (1 - k * 0.09), y: y + Math.sin(k * 0.75 + a) * 0.017 * (1 - k * 0.09) }));
      filet(ctx, boucle, alpha(ombre, 0.95), 0.008);
    }
    bomber(ctx, crane, 0.45);
    contourEncre(ctx, crane, { ep: 0.022, graine });
    // Laurier d'or, ouvert sur la nuque.
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + s * (0.35 + i * 0.31);
      const [x, y] = [Math.cos(a) * 0.082, -0.02 + Math.sin(a) * 0.088];
      const feuille = ovale(x, y, 0.028, 0.0125, 1, 0, a + s * 1.05, 14);
      remplir(ctx, feuille, i % 2 ? or : eclaircir(or, 0.25));
      filet(ctx, feuille, PALETTE.encre, 0.009, true);
    }
  })];
}

/** Harpe de cour, penchée sur son support : caisse en fuseau, console courbe, colonne sculptée, cordes tendues. */
export function harpe(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.06, 0.05]);
  const contour = rectangleArrondi(0, 0, l - 0.06, h - 0.06, 0.12);
  const s = modele ? -1 : 1;
  const pose = (pts: readonly (readonly [number, number])[]): Vec[] => v(pts.map(([x, y]) => [x * s, y] as const));
  return [objetMeuble({ ...p, fiche: { ...p.fiche, hauteur: 0.5 } }, pose([[-0.46, 0.2], [-0.4, -0.12], [0.1, -0.27], [0.42, -0.2], [0.44, 0.05], [0.3, 0.27], [-0.3, 0.28]]), (ctx, env) => {
    const fer = metalBati(p, env, 3);
    const or = metalDe(p, env, 4);
    // Tapis de pied en velours.
    const tissu = p.nuance(p.teinte ?? ['#5b2c72', '#0f6f52'][modele]!, 5, 0.05);
    velours(ctx, contour, tissu, graine);
    galonner(ctx, 0, 0, l - 0.11, h - 0.11, 0.04, assombrir(tissu, 0.35), or);
    contourEncre(ctx, contour, { ep: 0.026, graine });
    // Trois côtés : caisse en bas, colonne à droite, console en haut.
    const bas = (t: number): readonly [number, number] => [-0.4 + t * 0.68, 0.15 + t * 0.08];
    const console_ = courbe(pose([[-0.4, 0.1], [-0.36, -0.09], [-0.2, -0.15], [-0.02, -0.1], [0.16, -0.12], [0.36, -0.235]]), 8);
    const n = 15;
    for (let i = 0; i < n; i++) {
      const t = 0.09 + (i / (n - 1)) * 0.84;
      const [x, y] = bas(t);
      const c = console_[Math.min(console_.length - 1, Math.round((0.17 + t * 0.78) * (console_.length - 1)))]!;
      const corde = [{ x: x * s, y }, c];
      filet(ctx, corde.map((q) => ({ x: q.x + 0.008, y: q.y + 0.012 })), alpha(PALETTE.fondOmbre, 0.4), 0.007);
      filet(ctx, corde, i % 7 === 0 ? '#d9483f' : i % 7 === 3 ? '#5f93d9' : '#fbf3dc', 0.0085);
    }
    const caisse = [...courbe(pose([[-0.45, 0.13], [-0.38, 0.115], [-0.05, 0.13], [0.34, 0.155]]), 5), ...courbe(pose([[0.38, 0.23], [0.33, 0.285], [0.0, 0.245], [-0.38, 0.19], [-0.45, 0.17]]), 5)];
    ombreContact(ctx, caisse, 0.06, 0.6);
    remplir(ctx, caisse, bois);
    bomber(ctx, caisse, 0.5);
    contourEncre(ctx, caisse, { ep: 0.026, graine });
    dorure(ctx, pose([[-0.4, 0.152], [0.31, 0.222]]), fer, 0.014);
    for (const t of [0.35, 0.6, 0.85]) {
      const [x, y] = bas(t);
      const ouie = cercle(0.015 + t * 0.008, x * s, y + 0.008, 16);
      remplir(ctx, ouie, '#2a1a1e');
      filet(ctx, ouie, or, 0.008, true);
    }
    // Colonne d'or torsadée.
    const [a, b] = pose([[0.355, 0.2], [0.385, -0.2]]) as [Vec, Vec];
    filet(ctx, [{ x: a.x + 0.02, y: a.y + 0.02 }, { x: b.x + 0.02, y: b.y + 0.02 }], alpha(PALETTE.fondOmbre, 0.45), 0.07);
    dorure(ctx, [a, b], fer, 0.055);
    for (let i = 1; i < 11; i++) {
      const u = i / 11;
      const [x, y] = [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u];
      filet(ctx, v([[x - 0.022, y + 0.013], [x + 0.022, y - 0.013]]), alpha(assombrir(fer, 0.55), 0.85), 0.008);
    }
    // Console en accolade, chevilles.
    filet(ctx, console_.map((q) => ({ x: q.x + 0.015, y: q.y + 0.02 })), alpha(PALETTE.fondOmbre, 0.45), 0.07);
    filet(ctx, console_, PALETTE.encre, 0.078);
    filet(ctx, console_, moulure, 0.055);
    filet(ctx, console_.map((q) => ({ x: q.x, y: q.y - 0.012 })), fer, 0.013);
    for (let i = 5; i < console_.length - 4; i += 3) rivet(ctx, console_[i]!.x, console_[i]!.y + 0.01, 0.0085, fer);
    // Chapiteau et pied.
    boule(ctx, b.x, b.y - 0.01, 0.052, fer, graine);
    etoile(ctx, b.x, b.y - 0.01, 0.042, 8, 0.5, eclaircir(fer, 0.3), assombrir(fer, 0.3));
    gemme(ctx, b.x, b.y - 0.01, 0.018, p.bati.pierres?.[1] ?? '#b8263e', fer);
    boule(ctx, a.x, a.y + 0.02, 0.043, fer, graine);
    const c0 = console_[0]!;
    boule(ctx, c0.x, c0.y + 0.03, 0.038, fer, graine);
    if (p.bati.pierres) for (const t of [0.2, 0.48, 0.73]) {
      const [x, y] = bas(t);
      gemme(ctx, x * s, y + 0.008, 0.016, p.bati.pierres[t > 0.5 ? 0 : 1], fer);
    }
  })];
}

/** Tapisserie finie, pendue à sa tringle et un peu penchée vers la pièce : on en lit le dessin, comme sur le métier. */
export function tapisserie(p: Plan) {
  const { l, h, modele, graine } = p;
  const [L, y0, H] = [l - 0.14, -h / 2 + 0.045, h - 0.1];
  const bas = Array.from({ length: 25 }, (_, i) => ({ x: L / 2 - (i / 24) * L, y: y0 + H + 0.012 * Math.sin(i * 1.05 + graine) }));
  const toile = [{ x: -L / 2, y: y0 }, { x: L / 2, y: y0 }, ...bas];
  const [fond, bord] = modele ? ['#8a2338', '#24476e'] : ['#24476e', '#8a2338'];
  return [objetMeuble({ ...p, fiche: { ...p.fiche, hauteur: 0.25 } }, toile, (ctx) => {
    ombreContact(ctx, toile, 0.05, 0.55);
    remplir(ctx, toile, p.nuance(p.teinte ?? fond!, 4, 0.05));
    ctx.save();
    tracer(ctx, toile);
    ctx.clip();
    const my = y0 + H / 2;
    if (modele) {
      for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) lys(ctx, -L / 2 + 0.1 + i * 0.145, my + (j - 0.5) * 0.15, 0.04, '#e2b64c', false);
      const ecu = [...courbe(v([[-0.12, my - 0.13], [-0.12, my + 0.02], [-0.07, my + 0.1], [0, my + 0.14]]), 5), ...courbe(v([[0, my + 0.14], [0.07, my + 0.1], [0.12, my + 0.02], [0.12, my - 0.13]]), 5)];
      remplir(ctx, ecu, '#24476e');
      remplir(ctx, v([[-0.16, my + 0.03], [0.16, my - 0.1], [0.16, my - 0.03], [-0.16, my + 0.1]]), '#e2b64c');
      filet(ctx, ecu, '#f3e3b0', 0.016, true);
    } else {
      for (let i = 0; i < 40; i++) fleuron(ctx, (hacher(graine, i) - 0.5) * L, my + (hacher(graine, i, 1) - 0.5) * H, 0.018 + 0.006 * (i % 2), 5, ['#e9b9c0', '#f1dfa4', '#8fb7d8', '#d8705a'][i % 4]!, '#f6f0dc', i);
      remplir(ctx, v([[-0.018, my], [0.018, my], [0.026, my + H * 0.42], [-0.026, my + H * 0.42]]), '#8f5f38');
      for (const [u, w, r] of [[0, -0.06, 0.1], [-0.1, -0.02, 0.075], [0.1, -0.02, 0.075]] as const) remplir(ctx, ovale(u, my + w, r, r * 0.86, graine, 0.08, 0, 24), '#3f7a45');
      for (const [u, w] of [[-0.05, -0.1], [0.05, -0.06], [-0.12, -0.02], [0.12, -0.01], [0, 0]] as const) remplir(ctx, cercle(0.017, u, my + w, 14), '#eb9a33');
      for (const s of [-1, 1]) oiseau(ctx, s * 0.36, my + 0.03, 0.15, s > 0 ? 0 : Math.PI, '#f3ead2', '#d9b45a', graine);
    }
    // Bordure, plis et côtes de la trame.
    for (const y of [y0 + 0.02, y0 + H - 0.02]) {
      remplir(ctx, rectangle(0, y, L, 0.04), bord!);
      for (let i = 0; i < 22; i++) remplir(ctx, ovale(-L / 2 + 0.035 + i * ((L - 0.07) / 21), y, 0.014, 0.011, i, 0, 0, 10), '#e2b64c');
    }
    for (const s of [-1, 1]) remplir(ctx, rectangle(s * (L / 2 - 0.02), my, 0.04, H), bord!);
    for (let i = 1; i < 6; i++) filet(ctx, v([[-L / 2 + (i * L) / 6, y0], [-L / 2 + (i * L) / 6 + 0.01, y0 + H]]), alpha(PALETTE.fondOmbre, 0.16), 0.045);
    ctx.restore();
    // Franges, puis la tringle et ses anneaux.
    for (let i = 0; i < 34; i++) filet(ctx, v([[-L / 2 + 0.02 + (i * (L - 0.04)) / 33, y0 + H - 0.004], [-L / 2 + 0.02 + (i * (L - 0.04)) / 33 + (hacher(graine, i, 3) - 0.5) * 0.012, y0 + H + 0.045]]), '#e2c98c', 0.009);
    filet(ctx, toile, PALETTE.encre, 0.016, true);
    latte(ctx, 0, -h / 2 + 0.03, l - 0.02, 0.045, p.nuance('#7a4b2d', 1, 0.08), { graine, usure: 0.1, ep: 0.02 });
    for (const s of [-1, 1]) boule(ctx, s * (l / 2 - 0.03), -h / 2 + 0.03, 0.028, '#c9a24a', graine);
  })];
}
