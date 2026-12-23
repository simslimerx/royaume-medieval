import type { MateriauSol } from '../../donnees/materiaux';
import { bruit2, hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, echelleCtx, tracer } from '../encre';
import { tourner } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { voilePeint } from '../textures';
import { versLumiere } from '../volume';
import { bordsDe } from './geometrie-toit';
import { coeur, dallePolie, dansRepere, fond, losange, lustre, rentrer, veiner } from './textures-riches';

type Ctx = CanvasRenderingContext2D;

/** Pièce à couvrir : `contour` jusqu'à l'axe des murs, `pied` jusqu'à leur pied. */
interface Salle {
  contour: readonly Vec[];
  pied: readonly Vec[];
  angle: number;
  graine: number;
  /** Point le plus loin des murs, et cette distance : le motif y est centré. */
  c: Vec;
  r: number;
}

/** Peint l'anneau qui longe les murs, de `d0` à `d1` mètres de leur pied (0 : depuis l'axe des murs). */
function anneau(ctx: Ctx, s: Salle, d0: number, d1: number, couleur: string): void {
  ctx.beginPath();
  ajouter(ctx, d0 <= 0 ? s.contour : rentrer(s.pied, d0));
  ajouter(ctx, rentrer(s.pied, d1));
  ctx.fillStyle = couleur;
  ctx.fill('evenodd');
}

/** Bordure en trois bandes, cernées d'encre. Elle s'amincit dans un réduit. */
function bordure(ctx: Ctx, m: MateriauSol, s: Salle, fondBande: string, filet: string, a: number, b: number): number {
  const l = Math.min(m.bordure ?? 0, s.r * 0.3);
  anneau(ctx, s, 0, l, varierDe(fondBande, 0.45, hacher(s.graine, 4), 0.06));
  anneau(ctx, s, l * a, l * b, filet);
  for (const d of [l * a, l * b, l]) contourEncre(ctx, rentrer(s.pied, d), { ep: TRAIT.detail * 1.3, graine: s.graine + d * 9, couleur: assombrir(PALETTE.encreDouce, 0.2) });
  return l;
}

/** Cases carrées d'un quadrillage centré sur l'origine, qui touchent la boîte. */
function* cases(b: { x0: number; y0: number; x1: number; y1: number }, T: number): Generator<[number, number]> {
  for (let i = Math.ceil(b.x0 / T - 0.5); (i - 0.5) * T < b.x1; i++) for (let j = Math.ceil(b.y0 / T - 0.5); (j - 0.5) * T < b.y1; j++) yield [i, j];
}
const carre = (x: number, y: number, e: number): Vec[] => [{ x: x - e, y: y - e }, { x: x + e, y: y - e }, { x: x + e, y: y + e }, { x: x - e, y: y + e }];

/** Lames en chevrons, comme un point de Hongrie : une rangée sur deux prend la lumière autrement. */
function parquet(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { graine } = s;
  const W = m.taille;
  const pas = m.taille * 0.27;
  const h = W * 0.8;
  dansRepere(ctx, s.contour, s.c, s.angle, (b, px) => {
    fond(ctx, b, assombrir(m.teinte, 0.6));
    const joint = Math.max(TRAIT.detail * 0.9, 0.5 / px);
    const veines = new Path2D();
    const aretes = new Path2D();
    for (let k = Math.floor(b.x0 / W + 0.5); (k - 0.5) * W < b.x1; k++) {
      const x0 = (k - 0.5) * W;
      const x1 = x0 + W;
      const sens = k & 1 ? 1 : -1;
      for (let i = Math.floor((b.y0 - h) / pas) - 1; i * pas < b.y1 + h; i++) {
        const y0 = i * pas + (sens > 0 ? 0 : h);
        const y1 = y0 + sens * h;
        if (Math.max(y0, y1) + pas < b.y0 || Math.min(y0, y1) > b.y1) continue;
        const v = hacher(k, i, graine, 1);
        let t = varierDe(m.teinte, v, hacher(k, i, graine, 2), 0.1);
        t = sens > 0 ? eclaircir(t, 0.12) : assombrir(t, 0.1);
        if (v > 0.9) t = assombrir(t, 0.14);
        ctx.fillStyle = t;
        ctx.beginPath();
        ctx.moveTo(x0 + joint / 2, y0 + joint / 2);
        ctx.lineTo(x1 - joint / 2, y1 + joint / 2);
        ctx.lineTo(x1 - joint / 2, y1 + pas - joint / 2);
        ctx.lineTo(x0 + joint / 2, y0 + pas - joint / 2);
        ctx.fill();
        aretes.moveTo(x0 + joint, y0 + joint * 1.6);
        aretes.lineTo(x1 - joint, y1 + joint * 1.6);
        const e = pas * (0.3 + 0.4 * v);
        veines.moveTo(x0 + W * 0.1, y0 + sens * h * 0.1 + e);
        veines.lineTo(x0 + W * (0.5 + 0.4 * v), y0 + sens * h * (0.5 + 0.4 * v) + e);
      }
    }
    if (px < 26) return;
    ctx.strokeStyle = alpha(PALETTE.jour, 0.28);
    ctx.lineWidth = Math.max(0.012, 0.6 / px);
    ctx.stroke(aretes);
    ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.16);
    ctx.stroke(veines);
  });
  // Cadre de lames droites, plus sombres, avec un filet clair.
  bordure(ctx, m, s, m.teintes?.[0] ?? assombrir(m.teinte, 0.4), eclaircir(m.teinte, 0.2), 0.52, 0.7);
  voilePeint(ctx, s.contour, { graine, force: 0.2 + m.usure * 0.15, taille: 4 });
  lustre(ctx, s.pied, graine, 0.26);
}

/** Grands carreaux polis, noirs et blancs, sur la pointe. */
function damier(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { graine } = s;
  const T = m.taille;
  const noir = m.teintes?.[0] ?? PALETTE.encre;
  dansRepere(ctx, s.contour, s.c, s.angle + Math.PI / 4, (b, px) => {
    const L = versLumiere(ctx);
    fond(ctx, b, assombrir(noir, 0.45));
    const lots: [Vec[][], Vec[][]] = [[], []];
    for (const [i, j] of cases(b, T)) {
      const sombre = (i + j) & 1;
      const q = carre(i * T, j * T, T / 2 - 0.011);
      dallePolie(ctx, q, varierDe(sombre ? noir : m.teinte, hacher(i, j, graine, 1), hacher(i, j, graine, 2), sombre ? 0.16 : 0.055), L, px, sombre ? 0.6 : 1);
      lots[sombre ? 1 : 0].push(q);
    }
    if (px < 20) return;
    veiner(ctx, lots[0], melanger(PALETTE.pierreGrise, PALETTE.encreDouce, 0.3), graine, px, 0.6);
    veiner(ctx, lots[1], eclaircir(noir, 0.6), graine + 3, px, 0.45);
  });
  bordure(ctx, m, s, m.teinte, noir, 0.3, 0.62);
  voilePeint(ctx, s.contour, { graine, force: 0.16 + m.usure * 0.12, taille: 4 });
  lustre(ctx, s.pied, graine, 0.24);
}

/** Grandes dalles veinées, séparées par des filets de marbre de couleur, avec un cabochon à chaque croisée. */
function marbre(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { graine } = s;
  const T = m.taille;
  const [filet = m.teinte, cabochon = m.teinte, veines = m.teinte, autre = m.teinte] = m.teintes ?? [];
  dansRepere(ctx, s.contour, s.c, s.angle, (b, px) => {
    const L = versLumiere(ctx);
    fond(ctx, b, filet);
    const dalles: Vec[][] = [];
    for (const [i, j] of cases(b, T)) {
      const q = carre(i * T, j * T, T / 2 - 0.034);
      dallePolie(ctx, q, varierDe((i + j) & 1 ? autre : m.teinte, hacher(i, j, graine, 1), hacher(i, j, graine, 2), 0.05), L, px);
      dalles.push(q);
    }
    veiner(ctx, dalles, veines, graine, px);
    ctx.beginPath();
    for (const [i, j] of cases({ x0: b.x0 - T, y0: b.y0 - T, x1: b.x1, y1: b.y1 }, T)) losange(ctx, (i + 0.5) * T, (j + 0.5) * T, 0.145);
    ctx.fillStyle = cabochon;
    ctx.fill();
    ctx.strokeStyle = assombrir(cabochon, 0.65);
    ctx.lineWidth = Math.max(TRAIT.detail * 1.2, 0.7 / px);
    ctx.stroke();
  });
  bordure(ctx, m, s, filet, cabochon, 0.22, 0.8);
  voilePeint(ctx, s.contour, { graine, force: 0.15 + m.usure * 0.1, taille: 4.5 });
  lustre(ctx, s.pied, graine, 0.42);
}

/** Carreaux émaillés : quatre carreaux forment une rosace, les quatre suivants un bouquet de fleurs de lys, en couleurs inversées. */
function emailles(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { graine } = s;
  const T = m.taille;
  const [ocre = m.teinte, brun = m.teinte] = m.teintes ?? [];
  dansRepere(ctx, s.contour, s.c, s.angle, (b, px) => {
    const L = versLumiere(ctx);
    fond(ctx, b, assombrir(m.teinte, 0.6));
    // Une croisée de carreaux au centre de la pièce.
    for (let i = Math.floor(b.x0 / T); i * T < b.x1; i++) {
      for (let j = Math.floor(b.y0 / T); j * T < b.y1; j++) {
        const clair = (Math.floor((i + 1) / 2) + Math.floor((j + 1) / 2)) & 1;
        dallePolie(ctx, carre((i + 0.5) * T, (j + 0.5) * T, T / 2 - 0.009), varierDe(clair ? ocre : m.teinte, hacher(i, j, graine, 1), hacher(i, j, graine, 2), 0.11), L, px, 0.8);
      }
    }
    const surRouge = new Path2D();
    const surOcre = new Path2D();
    const traits = [new Path2D(), new Path2D()] as const;
    const D = 2 * T;
    const petale = (p: Path2D, x: number, y: number, a: number, r0: number, r1: number, w: number): void => {
      const [c, si] = [Math.cos(a), Math.sin(a)];
      const m1 = (r0 + r1) / 2;
      p.moveTo(x + c * r0, y + si * r0);
      p.quadraticCurveTo(x + c * m1 - si * w, y + si * m1 + c * w, x + c * r1, y + si * r1);
      p.quadraticCurveTo(x + c * m1 + si * w, y + si * m1 - c * w, x + c * r0, y + si * r0);
    };
    const cercle = (p: Path2D, x: number, y: number, r: number): void => {
      p.moveTo(x + r, y);
      p.arc(x, y, r, 0, 7);
    };
    for (const [i, j] of cases(b, D)) {
      const [x, y] = [i * D, j * D];
      if (!((i + j) & 1)) {
        for (let k = 0; k < 8; k++) petale(surRouge, x, y, (k * Math.PI) / 4, T * 0.16, T * 0.66, T * 0.2);
        cercle(surRouge, x, y, T * 0.12);
        cercle(traits[0], x, y, T * 0.79);
        for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) cercle(surRouge, x + u * T * 0.82, y + v * T * 0.82, T * 0.09);
      } else {
        // Quatre fleurs de lys dos à dos : pétale droit, deux pétales qui s'ouvrent, un lien.
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + (k * Math.PI) / 2;
          petale(surOcre, x, y, a, T * 0.3, T * 1.16, T * 0.2);
          for (const c of [-1, 1]) {
            const pied = { x: x + Math.cos(a) * T * 0.46, y: y + Math.sin(a) * T * 0.46 };
            petale(surOcre, pied.x, pied.y, a + c * 0.85, 0, T * 0.5, T * 0.16);
          }
          const [c, si] = [Math.cos(a), Math.sin(a)];
          traits[1].moveTo(x + c * T * 0.46 - si * T * 0.17, y + si * T * 0.46 + c * T * 0.17);
          traits[1].lineTo(x + c * T * 0.46 + si * T * 0.17, y + si * T * 0.46 - c * T * 0.17);
        }
        losangeDans(surOcre, x, y, T * 0.2);
      }
    }
    ctx.lineWidth = Math.max(0.05, 1.2 / px);
    ctx.strokeStyle = eclaircir(ocre, 0.12);
    ctx.stroke(traits[0]);
    ctx.fillStyle = eclaircir(ocre, 0.12);
    ctx.fill(surRouge);
    ctx.fillStyle = brun;
    ctx.fill(surOcre);
    ctx.strokeStyle = brun;
    ctx.stroke(traits[1]);
    // Les joints repassent sur le dessin : on voit bien quatre carreaux.
    ctx.strokeStyle = alpha(assombrir(brun, 0.6), 0.6);
    ctx.lineWidth = Math.max(TRAIT.detail, 0.6 / px);
    ctx.beginPath();
    for (let i = Math.ceil(b.x0 / T); i * T < b.x1; i++) {
      ctx.moveTo(i * T, b.y0);
      ctx.lineTo(i * T, b.y1);
    }
    for (let j = Math.ceil(b.y0 / T); j * T < b.y1; j++) {
      ctx.moveTo(b.x0, j * T);
      ctx.lineTo(b.x1, j * T);
    }
    ctx.stroke();
  });
  bordure(ctx, m, s, brun, ocre, 0.28, 0.72);
  voilePeint(ctx, s.contour, { graine, force: 0.2 + m.usure * 0.15, taille: 3.6 });
  lustre(ctx, s.pied, graine, 0.2);
}

const losangeDans = (p: Path2D, x: number, y: number, a: number): void => {
  p.moveTo(x + a, y);
  p.lineTo(x, y + a);
  p.lineTo(x - a, y);
  p.lineTo(x, y - a);
  p.closePath();
};

/** Tesselles groupées par couleur : une mosaïque entière ne coûte que quelques remplissages. */
class Tesselles {
  private readonly lots = new Map<string, Path2D>();
  poser(x: number, y: number, a: number, b: number, angle: number, couleur: string): void {
    let p = this.lots.get(couleur);
    if (!p) this.lots.set(couleur, (p = new Path2D()));
    const c = Math.cos(angle) / 2;
    const s = Math.sin(angle) / 2;
    p.moveTo(x - a * c + b * s, y - a * s - b * c);
    p.lineTo(x + a * c + b * s, y + a * s - b * c);
    p.lineTo(x + a * c - b * s, y + a * s + b * c);
    p.lineTo(x - a * c - b * s, y - a * s + b * c);
    p.closePath();
  }
  peindre(ctx: Ctx): void {
    for (const [c, p] of this.lots) {
      ctx.fillStyle = c;
      ctx.fill(p);
    }
  }
}

/**
 * Mosaïque de lapis : champ bleu semé d'étoiles d'or, frise le long des murs, médaillon posé au point
 * le plus dégagé de la pièce. Une pièce allongée reçoit deux petits médaillons de plus.
 */
function mosaique(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { graine } = s;
  const px = echelleCtx(ctx);
  // De loin, des tesselles plus grosses : sinon le motif vire à la bouillie.
  const T = m.taille * (px < 34 ? 1.5 : 1);
  const [or = m.teinte, clair = m.teinte, creme = m.teinte] = m.teintes ?? [];
  const bleus = [assombrir(m.teinte, 0.34), assombrir(m.teinte, 0.16), m.teinte, melanger(m.teinte, clair, 0.22), melanger(m.teinte, clair, 0.4)];
  const ors = [assombrir(or, 0.16), or, eclaircir(or, 0.3)];
  const bleu = (x: number, y: number, h: number): string => bleus[Math.min(4, Math.floor((bruit2(x * 1.3, y * 1.3, graine) * 0.62 + h * 0.42) * 5))]!;
  const dore = (h: number): string => ors[Math.floor(h * 2.99)]!;
  const joint = assombrir(m.teinte, 0.62);
  const j = Math.max(0.014, 0.45 / px);

  const nbFrise = Math.max(3, Math.min(5, Math.floor(Math.min(m.bordure ?? 0, s.r * 0.36) / T + 0.01)));
  const frise = nbFrise * T;
  const R = Math.max(T * 2, Math.min(1.75, (s.r - frise) * 0.68));
  const axe = tourner({ x: 1, y: 0 }, s.angle);
  const medaillons: { c: Vec; R: number }[] = [{ c: s.c, R }];
  const champ = rentrer(s.pied, frise);
  // Médaillons secondaires : deux ou aucun, et seulement s'ils tiennent entièrement dans le champ.
  const bords = bordsDe(champ);
  const satellites = [1, -1].map((k) => {
    const libre = Math.min(...bords.map((f) => ({ v: -(f.a * axe.x + f.b * axe.y) * k, d: f.a * s.c.x + f.b * s.c.y + f.c })).filter(({ v }) => v > 0.01).map(({ v, d }) => d / v));
    const c = { x: s.c.x + (axe.x * k * (R + libre)) / 2, y: s.c.y + (axe.y * k * (R + libre)) / 2 };
    return { c, R: Math.min(R * 0.55, (libre - R) * 0.42, Math.min(...bords.map((f) => f.a * c.x + f.b * c.y + f.c)) - T) };
  });
  if (satellites.every((d) => d.R > 0.3)) medaillons.push(...satellites);

  dansRepere(ctx, s.contour, s.c, s.angle, (b) => {
    fond(ctx, b, joint);
    const t = new Tesselles();
    const locaux = medaillons.map((d) => ({ R: d.R, c: tourner({ x: d.c.x - s.c.x, y: d.c.y - s.c.y }, -s.angle) }));
    const pas = 2 * Math.max(2, Math.round(0.3 / T));
    for (const [i, k] of cases(b, T)) {
      const x = i * T;
      const y = k * T;
      if (locaux.some((d) => Math.hypot(d.c.x - x, d.c.y - y) < d.R - T)) continue;
      const h = hacher(i, k, graine, 1);
      // Étoiles à quatre branches, en quinconce.
      const ligne = Math.round(k / pas);
      const dec = ligne & 1 ? pas / 2 : 0;
      const di = Math.abs(i - Math.round((i - dec) / pas) * pas - dec);
      const ecart = di + Math.abs(k - ligne * pas);
      const couleur = ecart === 0 ? creme : ecart === 1 || h > 0.988 ? dore(h) : bleu(x, y, h);
      t.poser(x + (h - 0.5) * 0.008, y, T - j, T - j, (hacher(i, k, graine, 2) - 0.5) * 0.12, couleur);
    }
    t.peindre(ctx);
  });

  // Frise : deux filets d'or, et entre eux des losanges clairs sur fond de nuit.
  ctx.save();
  tracer(ctx, s.contour);
  ctx.clip();
  anneau(ctx, s, 0, frise, joint);
  const t = new Tesselles();
  const milieu = (nbFrise - 1) / 2;
  for (let rang = 0; rang < nbFrise; rang++) {
    const ligne = rentrer(s.pied, (rang + 0.5) * T);
    ligne.forEach((a, i) => {
      const b = ligne[(i + 1) % ligne.length]!;
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      // Nombre impair : un losange tombe toujours au milieu.
      const n = 2 * Math.max(0, Math.round((l / T - 1) / 2)) + 1;
      const cap = Math.atan2(b.y - a.y, b.x - a.x);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n;
        const h = hacher(k + i * 97, rang, graine, 6);
        // Compté depuis le milieu du mur : la frise est symétrique.
        const q = Math.abs(k - (n - 1) / 2) % 6;
        const phase = Math.min(q, 6 - q);
        const ecart = phase + Math.abs(rang - milieu);
        const c = rang === 0 || rang === nbFrise - 1 || (phase === 3 && ecart < 3.6) ? dore(h) : ecart < 0.6 ? creme : ecart < 1.1 ? clair : bleus[0]!;
        t.poser(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, l / n - j, T - j, cap, c);
      }
    });
  }
  t.peindre(ctx);

  // Médaillons : anneaux de tesselles autour d'une étoile à huit branches.
  medaillons.forEach((d, numero) => {
    const nb = Math.max(3, Math.round(d.R / T));
    const e = d.R / nb;
    const lot = new Tesselles();
    ctx.beginPath();
    ctx.arc(d.c.x, d.c.y, d.R + j, 0, 7);
    ctx.fillStyle = joint;
    ctx.fill();
    for (let r = 0; r < nb; r++) {
      const rayon = (r + 0.5) * e;
      const n = Math.max(8, Math.round((rayon * 2 * Math.PI) / T / 8) * 8);
      const u = rayon / d.R;
      for (let k = 0; k < n; k++) {
        const a = ((k + 0.5) / n) * 2 * Math.PI;
        const h = hacher(k, r, graine + numero, 7);
        // 1 dans l'axe d'une branche, 0 entre deux branches.
        const w = Math.abs(((a / (Math.PI / 4)) % 1) - 0.5) * 2;
        const pointe = 0.44 + 0.38 * w;
        const c =
          r === nb - 1 ? dore(h)
          : r === nb - 2 && nb > 5 ? (Math.floor((k / n) * n * 0.5) & 1 ? creme : clair)
          : u < 0.16 ? creme
          : u < pointe - 0.1 ? dore(h)
          : u < pointe ? clair
          : bleus[h < 0.5 ? 0 : 1]!;
        lot.poser(d.c.x + Math.cos(a + s.angle) * rayon, d.c.y + Math.sin(a + s.angle) * rayon, e - j, (rayon * 2 * Math.PI) / n - j, a + s.angle, c);
      }
    }
    lot.peindre(ctx);
    ctx.strokeStyle = alpha(PALETTE.encre, 0.7);
    ctx.lineWidth = Math.max(TRAIT.detail, 0.6 / px);
    ctx.beginPath();
    ctx.arc(d.c.x, d.c.y, d.R + j, 0, 7);
    ctx.stroke();
  });
  ctx.restore();
  contourEncre(ctx, champ, { ep: TRAIT.detail * 1.3, graine });
  voilePeint(ctx, s.contour, { graine, force: 0.2 + m.usure * 0.12, taille: 4 });
  lustre(ctx, s.pied, graine, 0.24);
}

/** Grands carreaux de terre cuite aux angles rabattus, un petit carreau sombre sur la pointe à chaque croisée. */
function cabochons(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { graine } = s;
  const T = m.taille;
  const [pierre = PALETTE.encre, mortier = PALETTE.pierreClaire] = m.teintes ?? [];
  const D = T * 0.225;
  dansRepere(ctx, s.contour, s.c, s.angle, (b, px) => {
    const L = versLumiere(ctx);
    fond(ctx, b, mortier);
    const e = T / 2 - 0.01;
    const c = D + 0.004;
    const pores = new Path2D();
    for (const [i, j] of cases(b, T)) {
      const x = i * T;
      const y = j * T;
      const h = (k: number): number => hacher(i, j, graine, k);
      const q = [[-e + c, -e], [e - c, -e], [e, -e + c], [e, e - c], [e - c, e], [-e + c, e], [-e, e - c], [-e, -e + c]].map(([u, w]) => ({ x: x + u!, y: y + w! }));
      // Cuisson inégale : du brun rouge au rose orangé.
      const t = varierDe(h(3) > 0.8 ? eclaircir(m.teinte, 0.16) : h(3) < 0.2 ? assombrir(m.teinte, 0.14) : m.teinte, h(1), h(2), 0.12);
      dallePolie(ctx, q, t, L, px, 0.75);
      for (let k = 0; k < 7; k++) {
        const [u, w] = [x + (h(10 + k) - 0.5) * T * 0.7, y + (h(20 + k) - 0.5) * T * 0.7];
        pores.moveTo(u + 0.009, w);
        pores.arc(u, w, 0.009, 0, 7);
      }
    }
    if (px > 26) {
      ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.28);
      ctx.fill(pores);
    }
    for (const [i, j] of cases({ x0: b.x0 - T, y0: b.y0 - T, x1: b.x1, y1: b.y1 }, T)) {
      const [x, y, r] = [(i + 0.5) * T, (j + 0.5) * T, D - 0.012];
      dallePolie(ctx, [{ x: x + r, y }, { x, y: y + r }, { x: x - r, y }, { x, y: y - r }], varierDe(pierre, hacher(i, j, graine, 31), hacher(i, j, graine, 32), 0.14), L, px, 0.7);
    }
  });
  bordure(ctx, m, s, assombrir(m.teinte, 0.16), pierre, 0.45, 0.72);
  voilePeint(ctx, s.contour, { graine, force: 0.2 + m.usure * 0.2, taille: 3.6 });
  lustre(ctx, s.pied, graine, 0.1);
}

const PEINTRES: Partial<Record<MateriauSol['texture'], (ctx: Ctx, m: MateriauSol, s: Salle) => void>> = { parquet, damier, marbre, emailles, mosaique, cabochons };

/** Peint le sol si c'est l'un des sols ajoutés ; sinon ne fait rien et renvoie faux. */
export function dessinerSolRiche(ctx: Ctx, m: MateriauSol, contour: readonly Vec[], pied: readonly Vec[], angle: number, graine: number): boolean {
  const peindre = PEINTRES[m.texture];
  if (!peindre) return false;
  ctx.save();
  peindre(ctx, m, { contour, pied, angle, graine, ...coeur(pied) });
  ctx.restore();
  return true;
}
