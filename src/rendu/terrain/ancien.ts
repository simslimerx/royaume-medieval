import type { Climat } from '../../carte/contrat';
import type { Boite } from '../formes';
import { PALETTE, lireCouleur } from '../palette';
import { TABLE, borner01, palier, tablesDeBruit, tirer } from './bruit';
import { BOIS, C, type Champs, M, ROCHE } from './champs';
import { couverture, glaceDeRiviere, glaceFerme, neigeEn, rangRiviere } from './sol';
import { MATIERES, RETENUE, type Rvb, css, dosage, parSaison, plusClair, plusSombre, teinte, vers } from './teintes';
import type { Toile } from './toile';

/**
 * Vue de loin, façon carte ancienne : aplats aquarellés sur parchemin, traits de côte répétés au large,
 * hachures à l'ombre des monts, et petits symboles. Fait pour 1 à 6 px/m.
 */

const PARCHEMIN: Rvb = [233, 217, 180];
const MASQUE = TABLE - 1;
const RECUL = TABLE * 64;

/** Écart entre deux symboles, en mètres : une puissance de deux, pour que la grille reste ancrée au monde. */
const ecartSymboles = (e: number): number => 2 ** Math.round(Math.log2(13 / e));
/** Traits et symboles se règlent sur `e / gros` : `gros` vaut le nombre de pixels de canevas par pixel d'écran. */

/** Fond en aplats, pixel par pixel. Mêmes règles de raccord que `peindreSol`. */
export function peindreAplats(ch: Champs, px0: number, py0: number, l: number, h: number, e: number, climat: Climat, gros = 1): Uint8ClampedArray<ArrayBuffer> {
  const vue = e / gros;
  const image = new Uint8ClampedArray(l * h * 4);
  const { taches } = tablesDeBruit();
  const { canaux, pas, nx, presentes } = ch;
  const encre = lireCouleur(PALETTE.encre);
  const tons = MATIERES.map((m, i): Rvb => vers(teinte(m, i >= BOIS && i < ROCHE ? 2 : 1, climat), PARCHEMIN, i >= ROCHE ? 0.34 : i === M.rive ? 0.45 : 0.3));
  const eauDouce = parSaison(['#79b0ba', '#7eb2b6', '#78a5ab', '#7da0ac'], climat);
  const eauLarge = parSaison(['#4f8fae', '#5291ae', '#4a87a3', '#50829d'], climat);
  const glace: Rvb = [150, 192, 210];
  // Les deux glaces des rivières, comme de près : sombre tant qu'elle ne porte pas, blanche ensuite.
  const rivieres = climat.gel > 0 && ch.rivieres();
  const ferme = glaceFerme(climat.gel);
  const quantite = glaceDeRiviere(climat.gel);
  const glaceRiv = vers([62, 108, 130], [214, 230, 238], ferme);
  const neige: Rvb = [244, 243, 238];
  const trait = Math.max(0.06, 0.62 / vue);
  // Traits de côte : l'écart suit l'échelle, par puissances de deux.
  const pasCote = 2 ** Math.round(Math.log2(5 / vue));
  const pasHachure = pasCote;

  // Motifs d'autant plus larges qu'on est loin, sinon ils grésillent.
  const recul = 2 ** Math.min(0, Math.round(Math.log2(vue / 4)));
  const [fA, fB] = [14 * recul, 47 * recul];

  // Chaque ligne de pixels lit ses champs d'avance, déjà interpolés.
  const col = new Int32Array(l);
  const frac = new Float32Array(l);
  for (let i = 0; i < l; i++) {
    const u = (px0 + i + 0.5) / e / pas - ch.i0;
    col[i] = Math.floor(u);
    frac[i] = u - col[i]!;
  }
  let lig = 0;
  let fv = 0;
  const lireLigne = (canal: number, vers: Float32Array): boolean => {
    let max = 0;
    const a = canaux[canal]!;
    const base = lig * nx;
    for (let i = 0; i < l; i++) {
      const k = base + col[i]!;
      const f = frac[i]!;
      const p = a[k]! + (a[k + 1]! - a[k]!) * f;
      const q = p + (a[k + nx]! + (a[k + nx + 1]! - a[k + nx]!) * f - p) * fv;
      vers[i] = q;
      if (q > max) max = q;
    }
    return max > 0.002;
  };
  const lignes = new Map<number, Float32Array>([C.berge, C.large, C.ocean, C.lac, C.jour, C.montagne, C.glisseX, C.glisseY, C.plage, ...(rivieres ? [C.riviere, C.milieu] : [])].map((q) => [q, new Float32Array(l)]));
  const de = (q: number): Float32Array => lignes.get(q)!;
  const [lGx, lGy, lPlage, lBerge, lLarge, lOcean, lLac, lJour, lMont] = [de(C.glisseX), de(C.glisseY), de(C.plage), de(C.berge), de(C.large), de(C.ocean), de(C.lac), de(C.jour), de(C.montagne)];
  const [lRiv, lMil] = [lignes.get(C.riviere), lignes.get(C.milieu)];
  const lCoteau = new Float32Array(l);
  const tousSols = presentes.map((m) => ({ m, part: m === M.coteau ? lCoteau : new Float32Array(l), ton: tons[m]!, tient: 0.3 + 0.6 * RETENUE[m]!, signe: m & 1 ? 0.3 : -0.3 }));
  const poids = new Float32Array(tousSols.length);

  for (let j = 0; j < h; j++) {
    const wy = (py0 + j + 0.5) / e;
    const v = wy / pas - ch.j0;
    lig = Math.floor(v);
    fv = v - lig;
    for (const [q, ligne] of lignes) lireLigne(q, ligne);
    const lSols = tousSols.filter((q) => lireLigne(q.m, q.part));
    for (let i = 0; i < l; i++) {
      const wx = (px0 + i + 0.5) / e;
      const [X, Y] = [wx + lGx[i]!, wy + lGy[i]!];
      const A = taches[(((Y * fA + RECUL) & MASQUE) << 9) | ((X * fA + RECUL) & MASQUE)]!;
      const B = taches[(((Y * fB + 190 + RECUL) & MASQUE) << 9) | ((X * fB + 190 + RECUL) & MASQUE)]!;
      const plage = lPlage[i]!;
      const d = lBerge[i]! + B * 0.25;
      let r: number;
      let g: number;
      let b: number;
      if (d < 0) {
        r = g = b = 0;
        let total = 0;
        let max = 0;
        for (let q = 0; q < lSols.length; q++) {
          const p = lSols[q]!.part[i]!;
          poids[q] = p * (1 + A * lSols[q]!.signe * (1 - p));
          if (poids[q]! > max) max = poids[q]!;
        }
        for (let q = 0; q < lSols.length; q++) {
          const p = poids[q]! - max + 0.2;
          if (p <= 0) continue;
          const t = lSols[q]!.ton;
          total += p;
          r += t[0] * p;
          g += t[1] * p;
          b += t[2] * p;
        }
        r /= total;
        g /= total;
        b /= total;
        const mont = lMont[i]!;
        const jour = lJour[i]!;
        const cov = climat.neige > 0 ? borner01((climat.neige * 1.26 - 0.13 - borner01(0.5 + A * 0.3 + B * 0.11 + plage * 0.12)) / 0.26 + 0.5) : 0;
        // Forêts, marais et rochers gardent un peu de leur couleur : de loin aussi, on doit les reconnaître.
        let tient = 0;
        if (cov > 0) for (let q = 0; q < lSols.length; q++) tient += (Math.max(0, poids[q]! - max + 0.2) / total) * lSols[q]!.tient;
        r += (neige[0] - r) * cov * tient;
        g += (neige[1] - g) * cov * tient;
        b += (neige[2] - b) * cov * tient;
        // Ombre des pentes, puis hachures couchées dans l'ombre des monts.
        const fort = 0.12 + mont * 0.5 + lCoteau[i]! * 0.2;
        const lum = 1 + (jour > 0 ? jour * 0.22 : jour * 0.55) * fort + (A * 0.05 + B * 0.035 + plage * 0.04);
        r *= lum;
        g *= lum;
        b *= lum - (lum - 1) * 0.3;
        if (mont > 0.3 && jour < -0.1) {
          const w = (wx + wy + A * 0.3) / pasHachure;
          const dist = Math.abs(w - Math.floor(w) - 0.5) * pasHachure * 0.707;
          const p = borner01(0.5 + (trait * 0.42 - dist) * e) * borner01((-jour - 0.1) * 2.4) * borner01(mont * 2 - 0.6) * 0.42;
          r += (encre[0] - r) * p;
          g += (encre[1] - g) * p;
          b += (encre[2] - b) * p;
        }
        // Léger lavis d'encre le long des côtes.
        const bord = borner01(1 + d / (4 / vue + 0.4)) * 0.18;
        r += (encre[0] - r) * bord;
        g += (encre[1] - g) * bord;
        b += (encre[2] - b) * bord;
      } else {
        const oc = lOcean[i]!;
        const large = Math.max(d, lLarge[i]!);
        const p = borner01(large / 11) * (0.55 + 0.45 * oc);
        const lum = 1 + A * 0.03 + B * 0.02;
        r = (eauDouce[0] + (eauLarge[0] - eauDouce[0]) * p) * lum;
        g = (eauDouce[1] + (eauLarge[1] - eauDouce[1]) * p) * lum;
        b = (eauDouce[2] + (eauLarge[2] - eauDouce[2]) * p) * lum;
        // Traits de côte répétés, de plus en plus pâles vers le large.
        const vaste = oc + lLac[i]!;
        if (vaste > 0.05 && large < pasCote * 4.5) {
          const w = (large + A * 0.4) / pasCote;
          const n = Math.round(w);
          if (n > 0) {
            const q = borner01(0.5 + (trait * 0.4 - Math.abs(w - n) * pasCote * 0.8) * e) * borner01(1 - n / 4.6) * vaste * 0.5 * (1 - climat.gel * 0.7);
            r += (encre[0] - r) * q;
            g += (encre[1] - g) * q;
            b += (encre[2] + 30 - b) * q;
          }
        }
        if (climat.gel > 0) {
          const q = borner01((climat.gel * 1.26 - 0.13 - borner01(0.42 + A * 0.24 + B * 0.08 + Math.min(9, large) * 0.034)) / 0.26 + 0.5) * 0.85;
          const ri = lRiv ? lRiv[i]! : 0;
          const qr = ri > 0 ? couverture(quantite, rangRiviere(A, B, lMil![i]!)) * (0.8 + 0.15 * ferme) : 0;
          const [pl, pr] = [q * (1 - ri), qr * ri];
          r += (glace[0] - r) * pl + (glaceRiv[0] - r) * pr;
          g += (glace[1] - g) * pl + (glaceRiv[1] - g) * pr;
          b += (glace[2] - b) * pl + (glaceRiv[2] - b) * pr;
        }
      }
      const enc = borner01(0.5 + (trait * (0.62 + A * 0.2) - Math.abs(d)) * e) * 0.8;
      const o = (j * l + i) * 4;
      image[o] = r + (encre[0] - r) * enc;
      image[o + 1] = g + (encre[1] - g) * enc;
      image[o + 2] = b + (encre[2] - b) * enc;
      image[o + 3] = 255;
    }
  }
  return image;
}

/** Arbres, monts, joncs et vagues, à la plume. `ctx` est en mètres du monde. */
export function peindreSymboles(ctx: Toile, ch: Champs, z: Boite, echelle: number, climat: Climat, graine: number, gros = 1): void {
  const e = echelle / gros;
  const g = (graine % 100003) * 7 + 500;
  const G = ecartSymboles(e);
  const encre = css(lireCouleur(PALETTE.encre), 0.85);
  const encreFine = css(lireCouleur(PALETTE.encre), 0.5);
  const fin = 0.75 / e;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const cases = (pas: number, marge: number, k: number, faire: (x: number, y: number, h: number, i: number, j: number) => void): void => {
    for (let j = Math.floor((z.y0 - marge) / pas); j * pas < z.y1 + marge; j++) {
      for (let i = Math.floor((z.x0 - marge) / pas); i * pas < z.x1 + marge; i++) faire((i + 0.15 + 0.7 * tirer(i, j, g + k)) * pas, (j + 0.15 + 0.7 * tirer(i, j, g + k + 1)) * pas, tirer(i, j, g + k + 2), i, j);
    }
  };
  const sec = (x: number, y: number): number => palier(0, -1.2, ch.lire(C.berge, x, y));

  // Petits signes : herbe, joncs, bosses des coteaux, points du sable, vagues.
  const [herbe, joncs, bosses, points, vagues] = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  cases(G * 1.25, G, 0, (x, y, h) => {
    const t = G * 0.16;
    const d = ch.lire(C.berge, x, y);
    if (d > 0.5) {
      const k = borner01((ch.lire(C.ocean, x, y) + ch.lire(C.lac, x, y)) * 1.5 - 0.6) * palier(3, 7, ch.lire(C.large, x, y)) * (1 - climat.gel) * (h < 0.45 ? 1 : 0);
      if (k < 0.1) return;
      const l = t * 1.7 * k;
      vagues.moveTo(x - l, y);
      vagues.quadraticCurveTo(x - l * 0.5, y - l * 0.6, x, y);
      vagues.quadraticCurveTo(x + l * 0.5, y - l * 0.6, x + l, y);
      return;
    }
    const s = sec(x, y);
    const nu = 1 - neigeEn(ch, x, y, climat.neige) * 0.8;
    const humide = palier(0.4, 0.8, ch.lire(M.humide, x, y)) * s;
    const coteau = palier(0.45, 0.8, ch.lire(M.coteau, x, y)) * s;
    const plaine = palier(0.7, 1, ch.lire(M.plaine, x, y)) * s * nu * (h < 0.3 ? 1 : 0);
    const rive = palier(0.35, 0.7, ch.lire(M.rive, x, y));
    if (humide > 0.1) {
      const l = t * 1.5 * humide;
      joncs.moveTo(x - l, y);
      joncs.lineTo(x + l, y);
      for (const u of [-0.5, 0, 0.5]) {
        joncs.moveTo(x + u * l * 0.7, y);
        joncs.lineTo(x + u * l * 1.2, y - l * (1.1 - Math.abs(u) * 0.6));
      }
    }
    if (coteau > 0.1) {
      const l = t * 2.4 * coteau;
      bosses.moveTo(x - l, y);
      bosses.quadraticCurveTo(x - l * 0.2, y - l * 1.1, x + l, y);
      for (const u of [0.25, 0.5, 0.75]) {
        bosses.moveTo(x + l * u, y - l * 0.42 * (1 - u) - l * 0.05);
        bosses.lineTo(x + l * u * 0.9, y);
      }
    }
    if (plaine > 0.1) {
      const l = t * plaine;
      for (const u of [-0.6, 0, 0.6]) {
        herbe.moveTo(x + u * l * 0.4, y);
        herbe.lineTo(x + u * l, y - l * (1 - Math.abs(u) * 0.4));
      }
    }
    if (rive > 0.1) {
      for (let q = 0; q < 4; q++) {
        const [u, v] = [x + (tirer(q, h * 1e6, 3) - 0.5) * G, y + (tirer(q, h * 1e6, 4) - 0.5) * G];
        if (ch.lire(M.rive, u, v) < 0.4 || ch.lire(C.berge, u, v) > -0.3) continue;
        points.moveTo(u + 0.7 / e, v);
        points.arc(u, v, 0.7 / e, 0, 7);
      }
    }
  });
  ctx.lineWidth = fin;
  ctx.strokeStyle = encreFine;
  ctx.stroke(herbe);
  ctx.stroke(bosses);
  ctx.strokeStyle = css(parSaison(['#3d5f38', '#4a6a3a', '#5f5528', '#5c5a40'], climat), 0.95);
  ctx.stroke(joncs);
  ctx.strokeStyle = 'rgba(240,248,244,0.6)';
  ctx.lineWidth = fin * 1.2;
  ctx.stroke(vagues);
  ctx.fillStyle = encreFine;
  ctx.fill(points);

  // Monts : un versant clair, un versant hachuré.
  if (ch.contient(C.montagne)) {
    const roches = [0, 1, 2, 3].map((q) => {
      const t = MATIERES[ROCHE + q]!;
      return [css(vers(teinte(t, 2, climat), PARCHEMIN, 0.25)), css(vers(plusSombre(teinte(t, 1, climat), 0.18), PARCHEMIN, 0.1))] as const;
    });
    // Quelques grands sommets sur les hauteurs, des petits autour.
    for (const [ecart, grand] of [[1.7, 0], [3.1, 1]] as const) cases(G * ecart, G * 5, 20 + grand * 10, (x, y, h, i, j) => {
      const m = ch.lire(C.montagne, x, y);
      const altitude = borner01((ch.lire(C.relief, x, y) - 70) / 150);
      const k = palier(0.55, 0.95, m) * (h < (grand ? 0.95 : 0.62) ? 1 : 0) * (0.72 + 0.28 * tirer(i, j, g + 24)) * (grand ? palier(0.15, 0.5, altitude) : 1);
      if (k < 0.1) return;
      let q = 0;
      for (let p = 1; p < 4; p++) if (ch.lire(ROCHE + p, x, y) > ch.lire(ROCHE + q, x, y)) q = p;
      const haut = G * (grand ? 1.5 + altitude * 1.3 : 0.65 + altitude * 0.4 + h * 0.3) * k;
      // Un mont ne cache jamais une rivière.
      if (ch.lire(C.berge, x, y) > -0.6 || ch.lire(C.berge, x, y - haut * 0.5) > -0.2 || ch.lire(C.berge, x, y - haut) > 0 || ch.lire(C.berge, x - haut * 0.6, y) > 0 || ch.lire(C.berge, x + haut * 0.6, y) > 0) return;
      const l = haut * 0.72;
      const s = (h - 0.4) * 0.35 * l;
      const pt = { x: x + s, y: y - haut };
      const arete = [x + s * 0.4 + l * 0.12, y - haut * 0.55, x + l * 0.02, y - haut * 0.25, x + l * 0.16, y + l * 0.06] as const;
      const [clair, sombre] = roches[q]!;
      const versant = (dx: number, c: string): void => {
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(x + dx * 0.45 + s * 0.4, y - haut * 0.5);
        ctx.lineTo(x + dx, y);
        ctx.quadraticCurveTo(x + dx * 0.4, y + l * 0.12, arete[4], arete[5]);
        ctx.lineTo(arete[2], arete[3]);
        ctx.lineTo(arete[0], arete[1]);
        ctx.closePath();
        ctx.fillStyle = c;
        ctx.fill();
      };
      versant(-l, clair);
      versant(l, sombre);
      const n = neigeEn(ch, x, y, climat.neige);
      const calotte = Math.max(n, borner01(altitude * 2 - 1.1) * 0.4);
      if (calotte > 0.02) {
        const c = calotte * 0.75;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - l * c * 0.8, y - haut * (1 - c));
        ctx.lineTo(pt.x - l * c * 0.3, y - haut * (1 - c * 0.75));
        ctx.lineTo(pt.x, y - haut * (1 - c * 1.05));
        ctx.lineTo(pt.x + l * c * 0.35, y - haut * (1 - c * 0.7));
        ctx.lineTo(pt.x + l * c * 0.75, y - haut * (1 - c * 0.95));
        ctx.closePath();
        ctx.fillStyle = 'rgb(247,246,241)';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(x - l, y);
      ctx.lineTo(x - l * 0.45 + s * 0.4, y - haut * 0.5);
      ctx.lineTo(pt.x, pt.y);
      ctx.lineTo(x + l * 0.45 + s * 0.4, y - haut * 0.5);
      ctx.lineTo(x + l, y);
      ctx.strokeStyle = encre;
      ctx.lineWidth = fin * 1.35;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(arete[0], arete[1]);
      ctx.lineTo(arete[2], arete[3]);
      for (const t of [0.3, 0.48, 0.66, 0.84]) {
        ctx.moveTo(x + s * (1 - t) + l * t * 0.9, y - haut * (1 - t));
        ctx.lineTo(x + s * (1 - t) + l * t * 0.9 - l * 0.26 * t, y - haut * (1 - t) + haut * 0.22);
      }
      ctx.lineWidth = fin * 0.8;
      ctx.stroke();
    });
  }

  // Arbres : couronne ronde, fuseau clair ou sapin selon l'essence.
  if (ch.contient(C.foret)) {
    const feuillage: readonly Rvb[] = [
      parSaison(['#6f9f42', '#5f8f3c', '#cf7f33', '#8d7a58'], climat),
      parSaison(['#3f6f4a', '#3c6a46', '#3f6845', '#466a50'], climat),
      parSaison(['#9cbf5a', '#93b252', '#e0b848', '#a3946c'], climat),
      parSaison(['#5f8f42', '#54803c', '#b57c38', '#7d7655'], climat),
      parSaison(['#467a38', '#417234', '#8f6d30', '#6d6a48'], climat),
    ];
    const nus = dosage([0, 0, 0.1, 1], climat);
    cases(G * 0.72, G * 1.4, 40, (x, y, h, i, j) => {
      const f = ch.lire(C.foret, x, y);
      const k = palier(0.3, 0.7, f) * sec(x, y);
      if (k < 0.15 || h > 0.92) return;
      let u = tirer(i, j, g + 44) * f;
      let q = 0;
      for (; q < 4; q++) if ((u -= ch.lire(BOIS + q, x, y)) < 0) break;
      const essence = q === 3 && h < 0.45 ? 1 : q;
      const c = vers(feuillage[essence]!, PARCHEMIN, 0.1 + tirer(i, j, g + 45) * 0.16);
      const r = G * (0.24 + 0.09 * tirer(i, j, g + 46) + (q === 4 ? 0.08 : 0)) * k;
      const blanc = neigeEn(ch, x, y, climat.neige);
      const [cx, cy] = [x, y - r * 1.25];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, cy);
      ctx.strokeStyle = encre;
      ctx.lineWidth = fin * 1.5;
      ctx.stroke();
      const couronne = (s: number, dx: number, dy: number): void => {
        ctx.beginPath();
        if (essence === 1) {
          ctx.moveTo(cx + dx, cy - r * 1.25 * s + dy);
          ctx.lineTo(cx + dx + r * 0.78 * s, cy + r * 0.75 * s + dy);
          ctx.quadraticCurveTo(cx + dx, cy + r * 1.05 * s + dy, cx + dx - r * 0.78 * s, cy + r * 0.75 * s + dy);
          ctx.closePath();
        } else ctx.ellipse(cx + dx, cy + dy, r * (essence === 2 ? 0.66 : 1) * s, r * (essence === 2 ? 1.05 : 0.92) * s, 0, 0, 7);
      };
      couronne(1, 0, 0);
      ctx.fillStyle = css(plusSombre(c, 0.24 * (1 - nus * 0.4)));
      ctx.fill();
      ctx.lineWidth = fin;
      ctx.stroke();
      couronne(0.72, -r * 0.14, -r * 0.16);
      ctx.fillStyle = css(plusClair(c, 0.12));
      ctx.fill();
      if (blanc > 0.03) {
        couronne(0.74 * Math.sqrt(blanc), -r * 0.12, -r * 0.2 * (essence === 1 ? 0.5 : 1));
        ctx.fillStyle = 'rgba(246,247,246,0.92)';
        ctx.fill();
      }
    });
  }

}
