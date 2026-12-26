import { METAUX, PIERRES } from '../../donnees/finitions';
import { bruit1, hacher } from '../alea';
import type { Vec } from '../contrat';
import { ajouter, contourEncre, remplir, tracer } from '../encre';
import { boite, decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { tissu, voilePeint } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne, versLumiere } from '../volume';
import { flacon, serviettes } from './objets';
import { boiseries, couronneFinie, metalDe } from './finir';
import { baguette, bouquet, dorure, etoile, galonner, gemme, lys, marbre, metal, perles, rinceau } from './ornements';
import { type Ctx, type Plan, boule, etoffe, filet, latte, leLong, moellon, objetMeuble, onduler, patine } from './outils';
import { couronne, cuve, douelles, drapDeBain, eau, mousse, savon, vapeur } from './tonnellerie';
import { bougie, bouteille, coupe } from './vaisselle';

/** Bains des niveaux 5 à 9 : la cuve doublée de drap, une baignoire de métal (cuivre, étain), un bassin (pierre, marbre). */

const CARRURE = 2.8;

/** Pétales de rose qui flottent. */
function petales(ctx: Ctx, rx: number, ry: number, n: number, teintes: readonly string[], graine: number): void {
  for (let i = 0; i < n; i++) {
    const a = hacher(graine, i, 1) * 6.283;
    const d = 0.35 + 0.6 * hacher(graine, i, 2);
    const q = ovale(Math.cos(a) * rx * d, Math.sin(a) * ry * d, 0.026, 0.017, graine + i, 0.08, hacher(graine, i, 3) * 6, 12);
    remplir(ctx, q, teintes[i % teintes.length]!);
    filet(ctx, q, alpha(PALETTE.encre, 0.65), 0.007, true);
  }
}

export function cuveDrap(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois } = boiseries(p, [1, 1], [0.07, 0.07]);
  const cuivre = p.nuance(p.bati.metal, 2, 0.05);
  const [rx, ry] = [l / 2 - 0.01, h / 2 - 0.01];
  const bord = couronne(rx, ry, 0, graine, CARRURE);
  const toile = p.nuance(['#f3ecdb', '#e2d2a8'][modele]!, 3, 0.03);
  const lisere = p.nuance(p.teinte ?? ['#b0322d', '#34648f'][modele]!, 4, 0.06);
  return [
    objetMeuble(p, bord, (ctx, env) => {
      cuve(ctx, p, rx, ry, bois, cuivre, 46, CARRURE);
      douelles(ctx, rx, ry, 0, 0.05, 46, eclaircir(bois, 0.05), graine, 1, CARRURE);
      if (p.bati !== p.finition) couronneFinie(ctx, p, couronne(rx, ry, 0.024, graine, CARRURE), 0.044, cuivre);
      // Drap rabattu tout autour du bord, froncé, lié par quatre rubans.
      const exterieur = couronne(rx, ry, 0.052, graine, CARRURE).map((q, i) => {
        const k = 1 + 0.022 * Math.sin(i * 1.9) + 0.012 * bruit1(i * 0.7, graine);
        return { x: q.x * k, y: q.y * k };
      });
      const dedans = couronne(rx, ry, 0.205, graine, CARRURE);
      ombreContact(ctx, exterieur, 0.035, 0.5);
      tissu(ctx, exterieur, { graine, teinte: toile, plis: 0.3, usure: 0 });
      filet(ctx, exterieur.map((q) => ({ x: q.x * 0.965, y: q.y * 0.94 })), lisere, 0.024, true);
      filet(ctx, exterieur.map((q) => ({ x: q.x * 0.94, y: q.y * 0.9 })), lisere, 0.009, true);
      // Fronces rayonnantes : creux puis dos clairs.
      for (const [c, ep, d] of [[alpha(assombrir(toile, 0.6), 0.42), 0.014, 0], [alpha('#fffdf4', 0.75), 0.012, 0.35]] as const) {
        ctx.strokeStyle = c;
        ctx.lineWidth = ep;
        ctx.beginPath();
        const n = exterieur.length;
        for (let i = 0; i < n; i++) {
          const [a, b] = [exterieur[i]!, dedans[i]!];
          const [a2, b2] = [exterieur[(i + 1) % n]!, dedans[(i + 1) % n]!];
          const k = 0.12 + 0.35 * hacher(graine, i, 9);
          ctx.moveTo(a.x + (a2.x - a.x) * d + (b.x - a.x) * k * 0.4, a.y + (a2.y - a.y) * d + (b.y - a.y) * k * 0.4);
          ctx.lineTo(b.x + (b2.x - b.x) * d, b.y + (b2.y - b.y) * d);
        }
        ctx.stroke();
      }
      biseau(ctx, exterieur, 0.02, 0.6);
      contourEncre(ctx, exterieur, { ep: 0.022, graine });
      eau(ctx, 0, 0, rx - 0.205, ry - 0.205, graine + 4, CARRURE);
      mousse(ctx, -rx * 0.42, -ry * 0.12, 0.12, graine, 13);
      mousse(ctx, -rx * 0.2, ry * 0.24, 0.065, graine + 1, 8);
      mousse(ctx, rx * 0.36, -ry * 0.22, 0.075, graine + 2, 9);
      for (const [sx, sy] of [[-0.55, -1], [0.55, -1], [-0.55, 1], [0.55, 1]] as const) noeud(ctx, sx * rx, sy * (ry - 0.115), lisere, sy);
      savon(ctx, rx - 0.13, 0.02, 1.5, graine);
      patine(ctx, bord, p, 0.04);
      vapeur(ctx, env, ry * 0.75, graine);
    }),
  ];
}

/** Ruban noué. */
function noeud(ctx: Ctx, x: number, y: number, teinte: string, s: number): void {
  for (const [c, ep] of [[PALETTE.encre, 0.03], [teinte, 0.016]] as const) {
    filet(ctx, [{ x: x - 0.025, y: y + s * 0.075 }, { x, y }, { x: x + 0.03, y: y + s * 0.07 }], c, ep);
    for (const t of [-1, 1]) filet(ctx, ovale(x + t * 0.03, y, 0.026, 0.016, 1, 0, t * 0.3, 14), c, ep * 0.8, true);
  }
  boule(ctx, x, y, 0.013, teinte, 1);
}

/** Tablette posée en travers de la cuve : coupe, savon, flacons et chandelle. */
function planchette(ctx: Ctx, p: Plan, x: number, ry: number, bois: string): void {
  const { graine } = p;
  latte(ctx, x, 0, ry * 1.96, 0.25, eclaircir(bois, 0.2), { angle: Math.PI / 2, graine: graine + 20, usure: 0, ep: 0.026, arrondi: 0.03 });
  bougie(ctx, x, ry * 0.5, graine);
  savon(ctx, x - 0.05, 0.08, 0.2, graine);
  coupe(ctx, x, -ry * 0.42, 0.055, METAUX.argent, graine);
  flacon(ctx, x + 0.055, 0.03, 0.035, '#5aa37a', METAUX.argent, graine);
  flacon(ctx, x - 0.05, -0.06, 0.032, '#c98a3a', METAUX.argent, graine);
}

/** Coussin de tête, en travers du bout de la cuve. */
function reposeTete(ctx: Ctx, x: number, ry: number, teinte: string, galon: string, graine: number): void {
  const forme = onduler(rectangleArrondi(x - 0.05, 0, 0.15, ry * 1.15, 0.05), 0.005, graine);
  etoffe(ctx, forme, { graine, teinte, plis: 0.3, usure: 0, epaisseur: 0.03 }, () => {
    for (const s of [-1, 1]) for (const d of [0.4, 0.47]) filet(ctx, [{ x: x - 0.2, y: s * ry * d }, { x: x + 0.2, y: s * ry * d }], galon, 0.015);
  });
  bomber(ctx, forme, 0.35);
}

/** Guéridon d'argent au bout de la baignoire : serviettes, parfums, bouquet. */
function toilette(ctx: Ctx, p: Plan, x: number, or: string): void {
  const { h, modele, graine } = p;
  const forme = rectangleArrondi(x, 0, 0.29, h * 0.9, 0.08);
  ombreContact(ctx, forme, 0.06, 0.5);
  metal(ctx, forme, '#c3c9d1', graine, { ep: 0.028 });
  dorure(ctx, rectangleArrondi(x, 0, 0.24, h * 0.9 - 0.05, 0.06), or, 0.013, true);
  serviettes(ctx, x, h * 0.25, 0.21, modele ? ['#fbf4e4', '#a9c4dc', '#fbf4e4'] : ['#fbf4e4', '#c9434a', '#fbf4e4'], graine);
  bouquet(ctx, x, -h * 0.29, 0.105, modele ? ['#fbf4e4', '#d8546a', '#efa0a8'] : ['#f1c14e', '#fbf4e4', '#e88aa0'], or, graine);
  for (const [u, v, r, c] of [[-0.055, -0.05, 0.043, '#7f5fc0'], [0.05, -0.02, 0.05, '#c25a86'], [-0.045, 0.05, 0.036, '#3f9f8a']] as const) flacon(ctx, x + u, v * h * 1.1, r, c, or, graine);
}

/** Couronne de métal roulé, entre les retraits d0 et d1 : l'éclat court autour du bord. */
function levre(ctx: Ctx, rx: number, ry: number, d0: number, d1: number, teinte: string, graine: number, pente: number): void {
  const L = versLumiere(ctx);
  const [e, i] = [couronne(rx, ry, d0, graine, CARRURE), couronne(rx, ry, d1, graine, CARRURE)];
  const n = e.length;
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    const a = Math.atan2(e[k]!.y / ry, e[k]!.x / rx);
    const face = (Math.cos(a) * L.x + Math.sin(a) * L.y) * pente;
    const eclat = Math.max(0, Math.cos(3 * a + 0.8)) ** 6 * 0.45;
    const c = face > 0 ? eclaircir(teinte, face * 0.45 + eclat * 0.6) : melanger(assombrir(teinte, -face * 0.42), '#fff3d0', eclat * 0.7);
    remplir(ctx, [e[k]!, e[j]!, i[j]!, i[k]!], c);
    filet(ctx, [e[k]!, i[k]!], c, 0.006);
  }
  filet(ctx, i, PALETTE.encre, 0.012, true);
}

export function baignoireMetal(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const etain = p.fiche.id === 'baignoire_etain';
  const teinte = p.nuance(p.teinte ?? (etain ? '#bcc3cc' : ['#d77c40', '#c4603a'][modele]!), 1, 0.05);
  const serviette = !etain && modele === 1;
  // Le guéridon d'argent du notable prend un peu de longueur : la cuve se resserre, l'encombrement ne change pas.
  const gueridon = etain ? 0.33 : 0;
  const [rx, ry] = [(l - gueridon) / 2 - 0.045, h / 2 - (serviette ? 0.085 : 0.045)];
  const y0 = serviette ? -0.04 : 0;
  const x0 = -gueridon / 2;
  const bord = couronne(rx, ry, 0, graine, CARRURE);
  return [
    objetMeuble(p, bord.map((q) => ({ x: q.x + x0, y: q.y + y0 })), (ctx, env) => {
      const or = metalDe(p, env, 2);
      if (etain) toilette(ctx, p, l / 2 - 0.17, or);
      ctx.save();
      ctx.translate(x0, y0);
      // Pattes griffues qui dépassent aux quatre coins.
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const [x, y] = [sx * rx * 0.76, sy * ry * 0.73];
        const a = Math.atan2(sy, sx);
        for (const d of [-0.75, 0.75, 0]) boule(ctx, x + Math.cos(a + d) * (d ? 0.06 : 0.075), y + Math.sin(a + d) * (d ? 0.06 : 0.075), etain ? 0.034 : 0.028, etain ? or : assombrir(teinte, 0.12), graine);
      }
      ombreContact(ctx, bord, 0.06, 0.5);
      remplir(ctx, bord, teinte);
      levre(ctx, rx, ry, 0, 0.06, teinte, graine, 1);
      levre(ctx, rx, ry, 0.06, 0.1, eclaircir(teinte, 0.18), graine, 0.35);
      levre(ctx, rx, ry, 0.1, 0.17, assombrir(teinte, 0.16), graine, -1);
      ctx.save();
      ctx.beginPath();
      ajouter(ctx, bord);
      ajouter(ctx, couronne(rx, ry, 0.1, graine, CARRURE));
      ctx.clip('evenodd');
      voilePeint(ctx, bord, { graine, force: 0.18, taille: 1.4 });
      if (!etain) {
        // Coups de marteau.
        for (const [c, d] of [[alpha(assombrir(teinte, 0.6), 0.4), 0.004], [alpha('#ffe9c4', 0.55), -0.003]] as const) {
          ctx.strokeStyle = c;
          ctx.lineWidth = 0.007;
          ctx.beginPath();
          leLong(couronne(rx, ry, 0.028, graine, CARRURE), 0.042, (x, y, _a, i) => {
            const r = 0.013;
            const k = 1 - (i % 3) * 0.012;
            ctx.moveTo(x * k + d + r, y * k + d);
            ctx.arc(x * k + d, y * k + d, r, 0, 4);
          });
          ctx.stroke();
        }
      }
      ctx.restore();
      if (etain) {
        if (modele === 0) perles(ctx, couronne(rx, ry, 0.032, graine, CARRURE), 0.062, 0.0165, eclaircir(teinte, 0.2));
        else {
          // Frise gravée : vagues et fleurons.
          ctx.strokeStyle = alpha(PALETTE.encre, 0.75);
          ctx.lineWidth = 0.01;
          ctx.beginPath();
          leLong(couronne(rx, ry, 0.032, graine, CARRURE), 0.085, (x, y, a) => {
            ctx.moveTo(x - Math.cos(a) * 0.036, y - Math.sin(a) * 0.036);
            ctx.quadraticCurveTo(x - Math.sin(a) * -0.036, y + Math.cos(a) * -0.036, x + Math.cos(a) * 0.036, y + Math.sin(a) * 0.036);
            ctx.arc(x, y, 0.009, 0, 7);
          });
          ctx.stroke();
        }
        dorure(ctx, couronne(rx, ry, 0.062, graine, CARRURE), or, 0.014, true);
      }
      contourEncre(ctx, bord, { ep: 0.032, graine });
      const [ex, ey] = [rx - 0.165, ry - 0.165];
      eau(ctx, 0, 0, ex, ey, graine + 4, CARRURE);
      if (etain && modele === 1) petales(ctx, ex, ey, 42, ['#d8546a', '#efa0a8', '#f6dcd2'], graine);
      else {
        mousse(ctx, -ex * 0.3, -ey * 0.3, 0.12, graine, 13);
        mousse(ctx, -ex * 0.1, ey * 0.42, 0.07, graine + 1, 8);
        mousse(ctx, ex * 0.66, -ey * 0.3, 0.075, graine + 2, 9);
        if (etain) petales(ctx, ex, ey, 26, ['#f1c14e', '#fbf0d2', '#e88aa0'], graine);
      }
      // Anneaux de levage aux deux bouts.
      for (const s of [-1, 1]) {
        const anneau = ovale(s * (rx + 0.003), 0, 0.034, 0.07, 1, 0, 0, 24);
        dorure(ctx, anneau, etain ? or : eclaircir(teinte, 0.15), 0.018, true);
        for (const t of [-1, 1]) boule(ctx, s * (rx - 0.02), t * 0.075, 0.018, etain ? or : teinte, graine);
      }
      // Bec verseur : col de cygne au milieu du long côté.
      if (etain) {
        dorure(ctx, [{ x: 0, y: -ry + 0.0 }, { x: 0, y: -ry + 0.23 }], or, 0.036);
        for (const s of [-1, 1]) boule(ctx, s * 0.075, -ry + 0.05, 0.028, or, graine);
        boule(ctx, 0, -ry + 0.04, 0.036, or, graine);
      } else savon(ctx, rx * 0.45, -ry + 0.05, 0.03, graine);
      if (!etain) planchette(ctx, p, rx * 0.34, ry, '#a5673a');
      reposeTete(ctx, -rx + 0.2, ey, etain ? (modele ? '#27549a' : '#7c1c3f') : modele ? '#efe4c9' : '#2f6b5c', etain ? or : '#f0dda8', graine);
      if (serviette) drapDeBain(ctx, p, -l * 0.12, ry - 0.06, -0.04, 0.42, 0.16, 0.165);
      patine(ctx, bord, p, 0.03);
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * ex * 0.42, 0);
        vapeur(ctx, env, ey * 0.95, graine + s);
        ctx.restore();
      }
      ctx.restore();
    }),
  ];
}

/** Octogone allongé, coins coupés de `c`. */
const octogone = (l: number, h: number, c: number): Vec[] => {
  const [a, b] = [l / 2, h / 2];
  return [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]].map(([x, y]) => ({ x: x!, y: y! }));
};

/** Eau claire d'un bassin : le fond se voit au travers, rides et reflets par-dessus. */
function eauClaire(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number): void {
  const b = boite(forme);
  const [rx, ry] = [(b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2];
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  remplir(ctx, forme, alpha(teinte, 0.34));
  for (const [couleur, d, ep] of [[alpha('#0f3f5c', 0.35), 0.014, 0.013], [alpha('#eafcf6', 0.8), 0, 0.012]] as const) {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = ep;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const [x, y] = [(hacher(graine, i, 1) - 0.5) * 1.7 * rx, (hacher(graine, i, 2) - 0.5) * 1.7 * ry];
      const t = 0.07 + 0.12 * hacher(graine, i, 3);
      ctx.moveTo(x - t + d, y + d);
      ctx.bezierCurveTo(x - t * 0.4 + d, y - 0.03 + d, x + t * 0.3 + d, y + 0.03 + d, x + t + d, y - 0.006 + d);
    }
    ctx.stroke();
  }
  const L = versLumiere(ctx);
  for (const k of [1, 0.6]) remplir(ctx, ovale(-L.x * rx * 0.4, -L.y * ry * 0.4, rx * 0.34 * k, ry * 0.1 * k, graine, 0.15, -0.5, 24), alpha('#f4fff8', 0.2));
  ombreInterne(ctx, forme, 0.13, 0.42);
  // Ombre de la margelle, côté lumière.
  ctx.beginPath();
  ajouter(ctx, rectangle(0, 0, rx * 4, ry * 4));
  ajouter(ctx, forme.map((q) => ({ x: q.x - L.x * 0.09, y: q.y - L.y * 0.09 })));
  ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.36);
  ctx.fill('evenodd');
  ctx.restore();
  contourEncre(ctx, forme, { ep: 0.022, graine });
}

/** Petits carrés posés en rangs, tous un peu différents. */
function mosaique(ctx: Ctx, forme: readonly Vec[], teintes: readonly string[], pas: number, graine: number): void {
  const b = boite(forme);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  remplir(ctx, forme, assombrir(teintes[0]!, 0.45));
  const lots = teintes.flatMap((t) => [varierDe(t, 0.2, 0.4, 0.14), varierDe(t, 0.8, 0.6, 0.14)]).map((c) => ({ c, chemin: new Path2D() }));
  for (let j = 0; b.y0 + j * pas < b.y1; j++) for (let i = 0; b.x0 + i * pas < b.x1; i++) lots[Math.floor(hacher(graine, i, j) ** 1.7 * lots.length)]!.chemin.rect(b.x0 + i * pas + 0.004, b.y0 + j * pas + 0.004, pas - 0.008, pas - 0.008);
  for (const { c, chemin } of lots) {
    ctx.fillStyle = c;
    ctx.fill(chemin);
  }
  ctx.restore();
}

export function bassin(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const royal = p.fiche.id === 'bassin_marbre';
  const pierres = f.pierres ?? [PIERRES.emeraude, PIERRES.lapis, PIERRES.diamant];
  const pierre = p.nuance(p.teinte ?? (royal ? '#f1ebde' : ['#dcc9a0', '#b7b3ac'][modele]!), 1, 0.04);
  const fond = royal ? (modele ? ['#1f8a68', '#2fae84', '#0f6a50'] : ['#2a56b4', '#3f78d0', '#1d3f8f']) : modele ? ['#4f94a0', '#6fb3b4', '#3f7a8a'] : ['#5fb0a0', '#86c9b4', '#4a978c'];
  const marge = royal ? 0.29 : 0.23;
  const c = Math.min(l, h) * 0.24;
  const contour = octogone(l, h, c);
  const dedans = octogone(l - 2 * marge, h - 2 * marge, c * 0.72);
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const or = metalDe(p, env, 2);
      // Margelle : huit grandes pierres d'onglet.
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        const bloc = [contour[i]!, contour[j]!, dedans[j]!, dedans[i]!];
        if (royal) marbre(ctx, bloc, p.nuance(pierre, 20 + i, 0.025), '#97899c', graine + i, { n: 4, ep: 0.018, reflet: 0.3 });
        else if (i % 2) moellon(ctx, bloc, p.nuance(pierre, 20 + i, 0.05), graine + i, { ep: 0.022 });
        else {
          // Longs côtés en deux ou trois blocs.
          const n = i === 0 || i === 4 ? 3 : 2;
          const pt = (a: Vec, b: Vec, u: number): Vec => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
          for (let k = 0; k < n; k++) moellon(ctx, [pt(bloc[0]!, bloc[1]!, k / n), pt(bloc[0]!, bloc[1]!, (k + 1) / n), pt(bloc[3]!, bloc[2]!, (k + 1) / n), pt(bloc[3]!, bloc[2]!, k / n)], p.nuance(pierre, 30 + i + k, 0.06), graine * 3 + i * 5 + k, { ep: 0.02 });
        }
      }
      // Fond de mosaïque, étoile au centre, deux marches qui descendent.
      mosaique(ctx, dedans, fond, royal ? 0.05 : 0.062, graine);
      const [il, ih] = [l - 2 * marge, h - 2 * marge];
      const clair = royal ? or : modele ? '#e8dfc0' : '#f0dba4';
      dorure(ctx, octogone(il - 0.16, ih - 0.16, c * 0.62), clair, royal ? 0.02 : 0.014, true);
      if (royal) {
        etoile(ctx, 0, -0.02, ih * 0.3, 16, 0.62, or, assombrir(or, 0.35), 0, 1.35);
        etoile(ctx, 0, -0.02, ih * 0.2, 8, 0.45, '#f6ecd2', fond[2]!, 0, 1.35);
        for (const s of [-1, 1]) rinceau(ctx, s * il * 0.27, -0.02, s * il * 0.41, -0.02, 0.06, 2, or);
      } else etoile(ctx, 0, -0.02, ih * 0.26, 8, 0.45, clair, assombrir(clair, 0.35), 0, 1.3);
      for (const [k, w] of [[0, 0.62], [1, 0.5]] as const) {
        const marche = rectangleArrondi(0, ih / 2 - 0.05 - k * 0.1, il * w, 0.11, 0.02);
        ombreContact(ctx, marche, 0.03, 0.5);
        remplir(ctx, marche, assombrir(pierre, 0.06 + k * 0.1));
        biseau(ctx, marche, 0.015, 0.9);
        filet(ctx, marche, PALETTE.encre, 0.013, true);
      }
      eauClaire(ctx, dedans, royal ? '#39b9c9' : '#3fa3b8', graine);
      if (royal) petales(ctx, il * 0.42, ih * 0.4, 20, ['#d8546a', '#f3b7b4', '#fbeee2'], graine);
      else {
        mousse(ctx, -il * 0.3, -ih * 0.2, 0.13, graine, 13);
        mousse(ctx, il * 0.28, ih * 0.1, 0.09, graine + 1, 10);
      }
      biseau(ctx, contour, 0.03, 0.9);
      if (royal) {
        // Liserés d'or, pierres aux angles.
        dorure(ctx, decaler(contour, -0.05), or, 0.024, true);
        perles(ctx, decaler(contour, -0.09), 0.075, 0.013, or);
        dorure(ctx, decaler(dedans, 0.035), or, 0.026, true);
        contour.forEach((q, i) => {
          const r = dedans[i]!;
          gemme(ctx, q.x + (r.x - q.x) * 0.52, q.y + (r.y - q.y) * 0.52, 0.036, pierres[modele ? (i & 1 ? 2 : 0) : i & 1 ? 2 : 1]!, or);
        });
      } else dorure(ctx, decaler(dedans, 0.03), or, 0.014, true);
      patine(ctx, contour, p, 0.03);
      contourEncre(ctx, contour, { ep: 0.04, graine });
      jets(ctx, p, -h / 2 + marge, or, royal);
      margelle(ctx, p, l / 2 - marge / 2, h / 2 - marge / 2, or, royal);
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * il * 0.24, 0);
        vapeur(ctx, { ...env, temps: 0 }, ih * 0.36, graine + s);
        ctx.restore();
      }
    }),
  ];
}

/** Bouches d'eau en or au bord du fond : têtes rondes d'où tombe un filet, ou grande coquille. */
function jets(ctx: Ctx, p: Plan, y: number, or: string, royal: boolean): void {
  const { l, graine } = p;
  for (const u of royal ? [-0.24, 0, 0.24] : [-0.2, 0.2]) {
    const x = u * l;
    const t = 0.18;
    // Filet d'eau et ronds.
    for (const [c, ep] of [[alpha('#d8f6f2', 0.75), 0.05], ['#fbfffb', 0.018]] as const) filet(ctx, [{ x, y: y - 0.02 }, { x, y: y + t }], c, ep);
    for (const k of [0.045, 0.085]) filet(ctx, ovale(x, y + t, k, k * 0.7, graine, 0.05, 0, 22), alpha('#f4fffb', 0.75), 0.011, true);
    if (royal && u === 0) {
      const coquille = Array.from({ length: 41 }, (_, i) => {
        const a = Math.PI + (i / 40) * Math.PI;
        const r = 0.15 * (1 + 0.08 * Math.abs(Math.sin((i / 40) * Math.PI * 7)));
        return { x: x + Math.cos(a) * r, y: y + 0.03 + Math.sin(a) * r };
      });
      ombreContact(ctx, coquille, 0.04, 0.5);
      metal(ctx, coquille, or, graine);
      for (let i = 1; i < 7; i++) filet(ctx, [{ x, y: y + 0.03 }, { x: x + Math.cos(Math.PI + (i / 7) * Math.PI) * 0.15, y: y + 0.03 + Math.sin(Math.PI + (i / 7) * Math.PI) * 0.15 }], alpha(PALETTE.encre, 0.65), 0.009);
      gemme(ctx, x, y + 0.01, 0.034, PIERRES.diamant, eclaircir(or, 0.2));
      continue;
    }
    const criniere = Array.from({ length: 24 }, (_, i) => ({ x: x + Math.cos((i / 24) * 6.283) * (i & 1 ? 0.094 : 0.078), y: y - 0.07 + Math.sin((i / 24) * 6.283) * (i & 1 ? 0.094 : 0.078) }));
    ombreContact(ctx, criniere, 0.04, 0.5);
    metal(ctx, criniere, or, graine, { ep: 0.018 });
    const mufle = ovale(x, y - 0.045, 0.045, 0.052, graine, 0.02, 0, 22);
    remplir(ctx, mufle, eclaircir(or, 0.25));
    bomber(ctx, mufle, 0.6);
    filet(ctx, mufle, PALETTE.encre, 0.012, true);
    // Museau, arcades et gueule ouverte sur le jet.
    remplir(ctx, [{ x: x - 0.016, y: y - 0.035 }, { x: x + 0.016, y: y - 0.035 }, { x, y: y - 0.018 }], PALETTE.encre);
    for (const s of [-1, 1]) filet(ctx, [{ x: x + s * 0.008, y: y - 0.062 }, { x: x + s * 0.03, y: y - 0.072 }], PALETTE.encre, 0.01);
  }
}

/** Serviettes, huiles et fleurs posées sur la margelle. */
function margelle(ctx: Ctx, p: Plan, x: number, y: number, or: string, royal: boolean): void {
  const { modele, graine } = p;
  const linge = royal ? (modele ? '#f3ead4' : '#8e1a3c') : modele ? '#446f94' : '#a8322e';
  if (royal) {
    // Drap brodé qui retombe dans l'eau, sur le côté.
    const d = onduler(rectangle(-x, 0.02, 0.34, 0.42), 0.008, graine);
    etoffe(ctx, d, { graine, teinte: linge, plis: 0.5, usure: 0, epaisseur: 0.03 }, () => {
      galonner(ctx, -x, 0.02, 0.31, 0.39, 0.035, assombrir(linge, 0.3), or);
      lys(ctx, -x, 0.02, 0.07, or);
    });
    baguette(ctx, x, 0, 0.34, 0.2, or, graine, { angle: Math.PI / 2 });
    for (const [i, c] of ['#bf2440', '#2f9a72', '#8f5fae'].entries()) bouteille(ctx, x, (i - 1) * 0.105, 0.04, c, graine + i);
    bouquet(ctx, -x * 0.62, y, 0.11, ['#f3e6da', '#d8546a', '#f1c14e'], or, graine);
    bougie(ctx, x * 0.62, y, graine);
    return;
  }
  serviettes(ctx, -x, -0.02, 0.19, ['#fbf4e4', p.nuance(linge, 12), '#fbf4e4', p.nuance(linge, 13)], graine);
  const plateau = rectangleArrondi(x, 0, 0.19, 0.42, 0.05);
  ombreContact(ctx, plateau, 0.03, 0.5);
  metal(ctx, plateau, or, graine);
  for (const [i, c] of ['#5aa37a', '#c98a3a', '#7f5fc0'].entries()) flacon(ctx, x, (i - 1) * 0.125, 0.048, c, or, graine + i);
  bouquet(ctx, x * 0.42, y, 0.115, ['#fbf4e4', '#d8546a', '#f1c14e'], '#c9434a', graine);
  for (const u of [-0.52, -0.38]) bougie(ctx, x * u, y, graine);
  coupe(ctx, -x * 0.12, y, 0.055, or, graine);
}
