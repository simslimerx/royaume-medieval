import type { Climat } from '../../carte/contrat';
import { GEL_PORTEUR } from '../../simulation/donnees/travaux';
import { PALETTE, lireCouleur } from '../palette';
import { TABLE, borner01, palier, tablesDeBruit } from './bruit';
import { BOIS, C, type Champs, M, NB_MATIERES, ROCHE } from './champs';
import { BERGE, DEMI, EAUX_TONS, GLACE, GLACE_FERME, GLACE_MINCE, MATIERES, NEIGE, RETENUE, gammeAnnee, gammeFixe } from './teintes';

/**
 * Fond peint du terrain, pixel par pixel : tons, mélange des sols, berges, eau, neige et glace.
 * Fonction pure (aucun canevas) : la couleur d'un pixel ne dépend que de sa place dans le monde,
 * de la carte, de l'échelle et du climat. C'est ce qui garantit les raccords.
 */

const MASQUE = TABLE - 1;
/** Décalage qui garde les coordonnées de table positives. Multiple du côté : sans effet sur le motif. */
const RECUL = TABLE * 64;

// Tailles des motifs, en mètres : celles de `herbe` (9 m et 2,6 m), doublées avec la table.
const [TA, TA2, TB, TB2, TG] = [TABLE / 18, TABLE / 5.58, TABLE / 5.2, TABLE / 1.612, TABLE / 3.4] as const;

/**
 * Part couverte (0..1) d'un point de « rang » donné, quand l'épaisseur vaut `quantite`. Les points de rang bas
 * blanchissent d'abord : des plaques naissent et grandissent. 0 partout si quantite = 0, 1 partout si 1.
 */
export function couverture(quantite: number, rang: number): number {
  const k = 0.13;
  const t = borner01((quantite * (1 + 2 * k) - k - rang) / (2 * k) + 0.5);
  return quantite <= 0 ? 0 : t * t * (3 - 2 * t);
}

/** Rang de fonte d'un point : plaques de quelques mètres, bords découpés. */
export const rangNeige = (a: number, b: number, plage: number): number => borner01(0.5 + a * 0.3 + b * 0.11 + plage * 0.12);
/** La glace part des berges. */
const rangGlace = (a: number, b: number, large: number): number => borner01(0.42 + a * 0.24 + b * 0.08 + (large < -4 ? -4 : large > 9 ? 9 : large) * 0.034);

/**
 * Les rivières ont deux glaces. Tant qu'elle ne porte pas, elle est mince et sombre, et l'eau reste libre au milieu du lit ;
 * au seuil de la simulation, elle est blanche et opaque d'une rive à l'autre. 0 = mince, 1 = porte.
 * Le chenal se referme juste avant le seuil, et se rouvre juste après l'avoir repassé.
 */
export const glaceFerme = (gel: number): number => palier(GEL_PORTEUR - 0.05, GEL_PORTEUR, gel);
/** Quantité de glace d'une rivière : elle gagne lentement depuis les berges, puis se referme d'un coup. */
export const glaceDeRiviere = (gel: number): number => {
  const lente = gel * 0.57;
  return lente + (1 - lente) * glaceFerme(gel);
};
/** La glace d'une rivière part des berges ; `milieu` : voir `C.milieu`. */
export const rangRiviere = (a: number, b: number, milieu: number): number => borner01(0.1 + milieu * 0.72 + a * 0.13 + b * 0.05);

/** Les deux bruits qui dessinent les plaques, en un point du monde. */
function bruitsEn(champs: Champs, x: number, y: number): [number, number] {
  const { taches } = tablesDeBruit();
  const X = x + champs.lire(C.glisseX, x, y);
  const Y = y + champs.lire(C.glisseY, x, y);
  const n = (f: number, d: number): number => taches[(((Y * f + d + RECUL) & MASQUE) << 9) | ((X * f + d + RECUL) & MASQUE)]!;
  const tourne = taches[(((Y * COS - X * SIN + RECUL) & MASQUE) << 9) | ((X * COS + Y * SIN + RECUL) & MASQUE)]!;
  return [n(TA, 0) * PART1 + tourne * PART2, n(TB, 190)];
}

/** Épaisseur de neige 0..1 en un point du monde : la même que celle peinte au sol. */
export function neigeEn(champs: Champs, x: number, y: number, neige: number): number {
  if (neige <= 0) return 0;
  const [a, b] = bruitsEn(champs, x, y);
  return couverture(neige, rangNeige(a, b, champs.lire(C.plage, x, y)));
}
/** Glace 0..1 en un point d'eau. */
export function glaceEn(champs: Champs, x: number, y: number, gel: number): number {
  if (gel <= 0) return 0;
  const [a, b] = bruitsEn(champs, x, y);
  const lac = couverture(gel, rangGlace(a, b, champs.lire(C.large, x, y)));
  if (!champs.rivieres()) return lac;
  return lac + (couverture(glaceDeRiviere(gel), rangRiviere(a, b, champs.lire(C.milieu, x, y))) - lac) * champs.lire(C.riviere, x, y);
}

/** Direction du vent d'hiver, qui couche les congères. */
const VENT = [Math.cos(0.5), Math.sin(0.5)] as const;
/** Écart d'altitude entre deux ressauts de rocher. */
const RESSAUT = 15;
/**
 * Le grand motif est la somme de deux carreaux, le second plus large et tourné d'un angle quelconque :
 * leurs répétitions ne tombent jamais ensemble, et l'œil ne voit pas de grille.
 */
const [COS, SIN] = [(TABLE / 25.3) * Math.cos(0.65), (TABLE / 25.3) * Math.sin(0.65)] as const;
const [PART1, PART2] = [0.72, 0.66] as const;

/** Quel bruit fait avancer ou reculer chaque matière sur ses voisines. */
const LISIERE = [0, 2, 3, 4, 1, 5, 0, 4, 2, 5, 1, 3, 0] as const;

/**
 * Peint `l` × `h` pixels. Le pixel (i, j) couvre la case monde [(px0 + i) / e, ...] : la grille de pixels
 * est celle du monde. `champs` doit couvrir le rectangle.
 */
export function peindreSol(champs: Champs, px0: number, py0: number, l: number, h: number, e: number, climat: Climat): Uint8ClampedArray<ArrayBuffer> {
  const image = new Uint8ClampedArray(l * h * 4);
  const { taches, grain } = tablesDeBruit();
  const { canaux, pas, nx, presentes } = champs;
  const sols = MATIERES.map((m, i) => (presentes.includes(i) || i === M.rive ? gammeAnnee(m, climat) : null));
  const gBerge = gammeAnnee(BERGE, climat);
  const gSable = sols[M.rive]!;
  const [gRiv, gLac, gOce] = [gammeAnnee(EAUX_TONS.riviere, climat), gammeAnnee(EAUX_TONS.lac, climat), gammeAnnee(EAUX_TONS.ocean, climat)];
  const [gNeige, gGlace] = [gammeFixe(NEIGE), gammeFixe(GLACE)];
  const creusee = !!canaux[C.canal];
  const glaceRiv = climat.gel > 0 && champs.rivieres();
  const ferme = glaceFerme(climat.gel);
  const quantiteRiv = glaceDeRiviere(climat.gel);
  const gGlaceRiv = gammeFixe(GLACE_MINCE);
  if (ferme > 0) gammeFixe(GLACE_FERME).forEach((c, i) => (gGlaceRiv[i]! += (c - gGlaceRiv[i]!) * ferme));
  const encre = lireCouleur(PALETTE.encre);
  const ombre = lireCouleur(PALETTE.fondOmbre);
  const clarte = lireCouleur(PALETTE.jour);
  const { neige, gel } = climat;

  // De loin, les motifs plus fins qu'un pixel s'effacent au lieu de grésiller.
  const fin2 = borner01((e - 3) / 5);
  const fin3 = borner01((e - 10) / 12);
  const finGrain = borner01((e - 18) / 10);
  const doux = e > 30;
  const demiTrait = Math.max(0.021, 0.45 / e);

  // Colonnes de pixels : maille du réseau et fraction.
  const col = new Int32Array(l);
  const frac = new Float32Array(l);
  for (let i = 0; i < l; i++) {
    const u = (px0 + i + 0.5) / e / pas - champs.i0;
    col[i] = Math.floor(u);
    frac[i] = u - col[i]!;
  }

  const actifs = new Int32Array(NB_MATIERES);
  const parts = new Float32Array(NB_MATIERES);
  const debuts = new Float32Array(NB_MATIERES);
  const pentes = new Float32Array(NB_MATIERES);
  const bruits = new Float32Array(6);

  for (let j = 0; j < h; j++) {
    const wy = (py0 + j + 0.5) / e;
    const vv = wy / pas - champs.j0;
    const lig = Math.floor(vv);
    const fv = vv - lig;
    const g = (canal: number, k: number): number => {
      const a = canaux[canal]!;
      return a[k]! + (a[k + nx]! - a[k]!) * fv;
    };
    for (let i = 0; i < l; ) {
      const c0 = col[i]!;
      let fin = i + 1;
      while (fin < l && col[fin] === c0) fin++;
      const k = lig * nx + c0;
      const d0 = g(C.berge, k);
      const d1 = g(C.berge, k + 1);
      const terre = Math.min(d0, d1) < 0.6;
      const mouille = Math.max(d0, d1) > -1.5;
      let nb = 0;
      let aRoche = false;
      if (terre) {
        for (const s of presentes) {
          const a = g(s, k);
          const b = g(s, k + 1);
          if (a < 0.003 && b < 0.003) continue;
          actifs[nb] = s;
          debuts[nb] = a;
          pentes[nb] = b - a;
          if (s >= ROCHE) aRoche = true;
          nb++;
        }
      }
      const gx0 = g(C.glisseX, k);
      const gx1 = g(C.glisseX, k + 1);
      const gy0 = g(C.glisseY, k);
      const gy1 = g(C.glisseY, k + 1);
      const pl0 = g(C.plage, k);
      const pl1 = g(C.plage, k + 1);
      const jo0 = g(C.jour, k);
      const jo1 = g(C.jour, k + 1);
      const re0 = aRoche ? g(C.relief, k) : 0;
      const re1 = aRoche ? g(C.relief, k + 1) : 0;
      const ra0 = aRoche ? g(C.raideur, k) : 1;
      const ra1 = aRoche ? g(C.raideur, k + 1) : 1;
      const la0 = mouille ? g(C.large, k) : 0;
      const la1 = mouille ? g(C.large, k + 1) : 0;
      const oc0 = mouille ? g(C.ocean, k) : 0;
      const oc1 = mouille ? g(C.ocean, k + 1) : 0;
      const lc0 = mouille ? g(C.lac, k) : 0;
      const lc1 = mouille ? g(C.lac, k + 1) : 0;
      const ca0 = creusee && mouille ? g(C.canal, k) : 0;
      const ca1 = creusee && mouille ? g(C.canal, k + 1) : 0;
      const gele = glaceRiv && mouille;
      const ri0 = gele ? g(C.riviere, k) : 0;
      const ri1 = gele ? g(C.riviere, k + 1) : 0;
      const mi0 = gele ? g(C.milieu, k) : 0;
      const mi1 = gele ? g(C.milieu, k + 1) : 0;

      for (; i < fin; i++) {
        const f = frac[i]!;
        const X = (px0 + i + 0.5) / e + gx0 + (gx1 - gx0) * f;
        const Y = wy + gy0 + (gy1 - gy0) * f;
        const plage = pl0 + (pl1 - pl0) * f;
        const jour = jo0 + (jo1 - jo0) * f;

        // ── Les bruits, communs à tous les sols.
        let A: number;
        let B: number;
        {
          const x = X * TA + RECUL;
          const y = Y * TA + RECUL;
          const xi = x | 0;
          const yi = y | 0;
          const u = x - xi;
          const v = y - yi;
          const l0 = (yi & MASQUE) << 9;
          const l1 = ((yi + 1) & MASQUE) << 9;
          const xa = xi & MASQUE;
          const xb = (xi + 1) & MASQUE;
          const p = taches[l0 | xa]!;
          const q = taches[l1 | xa]!;
          const haut = p + (taches[l0 | xb]! - p) * u;
          A = (haut + (q + (taches[l1 | xb]! - q) * u - haut) * v) * PART1 + taches[(((Y * COS - X * SIN + RECUL) & MASQUE) << 9) | ((X * COS + Y * SIN + RECUL) & MASQUE)]! * PART2;
        }
        {
          const x = X * TB + 190 + RECUL;
          const y = Y * TB + 190 + RECUL;
          const xi = x | 0;
          const yi = y | 0;
          const l0 = (yi & MASQUE) << 9;
          if (doux) {
            const u = x - xi;
            const v = y - yi;
            const l1 = ((yi + 1) & MASQUE) << 9;
            const xa = xi & MASQUE;
            const xb = (xi + 1) & MASQUE;
            const p = taches[l0 | xa]!;
            const q = taches[l1 | xa]!;
            const haut = p + (taches[l0 | xb]! - p) * u;
            B = haut + (q + (taches[l1 | xb]! - q) * u - haut) * v;
          } else B = taches[l0 | (xi & MASQUE)]!;
        }
        const A2 = taches[(((Y * TA2 + 311 + RECUL) & MASQUE) << 9) | ((X * TA2 + 77 + RECUL) & MASQUE)]!;
        const B2 = taches[(((Y * TB2 + 45 + RECUL) & MASQUE) << 9) | ((X * TB2 + 260 + RECUL) & MASQUE)]!;

        // ── Le ton, composé comme les deux voiles peints de l'herbe : -1 creux, 0 moyen, 1 clair.
        let t = plage * 0.12;
        let a = A > 1 ? 1 : A < -1 ? -1 : A;
        t += a > 0 ? (-1 - t) * a * 0.78 : (1 - t) * -a * 0.62;
        if (A2 > 0) t += (-1 - t) * (A2 > 1 ? 1 : A2) * 0.4;
        a = (B > 1 ? 1 : B < -1 ? -1 : B) * fin2;
        t += a > 0 ? (-1 - t) * a * 0.56 : (1 - t) * -a * 0.45;
        if (B2 > 0) t += (-1 - t) * (B2 > 1 ? 1 : B2) * 0.28 * fin3;

        let r = 0;
        let v = 0;
        let b = 0;
        let d = mouille ? d0 + (d1 - d0) * f : -9;
        if (d > -1.6 && d < 1.6) d += A2 * 0.16 + B2 * 0.05 * fin3;

        if (d < 0.05) {
          // ── Terre ferme : chaque sol avance ou recule par taches, puis les plus forts se partagent le pixel.
          let total = 1;
          let montagne = 0;
          if (nb > 1) {
            bruits[0] = A2;
            bruits[1] = -A;
            bruits[2] = B;
            bruits[3] = A;
            bruits[4] = -B;
            bruits[5] = -A2;
            let max = 0;
            for (let s = 0; s < nb; s++) {
              const p = debuts[s]! + pentes[s]! * f;
              if (actifs[s]! >= ROCHE) montagne += p;
              const w = p * (1 + (0.95 * bruits[LISIERE[actifs[s]!]!]! + (s & 1 ? 0.3 : -0.3) * B2 * fin3) * (1 - p));
              parts[s] = w;
              if (w > max) max = w;
            }
            total = 0;
            for (let s = 0; s < nb; s++) {
              const w = parts[s]! - max + 0.15;
              parts[s] = w > 0 ? w * w : 0;
              total += parts[s]!;
            }
          } else parts[0] = 1;
          let roche = 0;
          let foret = 0;
          let relief = 0.2;
          let sable = 0;
          let raide = 1;
          let marche = 0;
          if (aRoche) {
            raide = (ra0 + (ra1 - ra0) * f) / RESSAUT;
            marche = (re0 + (re1 - re0) * f) / RESSAUT + A * 0.32 + A2 * 0.13;
          }
          for (let s = 0; s < nb; s++) {
            const p = parts[s]! / total;
            if (p <= 0) continue;
            const id = actifs[s]!;
            let ton = t;
            if (id >= ROCHE) {
              roche += p;
              ton = t * 0.6;
              if (id === M.granit) ton += (B2 > 0.35 ? -0.35 : B2 < -0.45 ? 0.35 : 0) * fin3;
              else if (id === M.calcaire) {
                // Strates : de minces bancs clairs séparés d'un joint sombre.
                const u = marche * 4;
                const w = u - Math.floor(u);
                ton += (w < 0.3 ? -0.55 * (1 - w / 0.3) : w * 0.35) * fin2;
              } else if (id === M.ardoise) {
                // Feuillets serrés, tous dans le même sens.
                const u = (X * 0.42 + Y * 0.91) * 2.3 + A * 0.7 + B * 0.25;
                const w = u - Math.floor(u);
                ton += (w * 0.8 - 0.45) * fin2;
              } else {
                // Lits de couleur du grès.
                const u = marche * 2.2 + B * 0.1;
                const w = u - Math.floor(u);
                ton += (w < 0.5 ? w * 2 - 0.5 : 1.5 - w * 2) * 0.9;
              }
            } else if (id === M.rive) {
              sable = p;
              // Le sable est plus calme que l'herbe.
              ton = t * 0.45 + B2 * 0.12 * fin3;
            } else if (id >= BOIS) foret += p;
            if (id === M.coteau) relief += p * 0.6;
            else if (id >= ROCHE) relief += p * 0.85;
            const c = sols[id]!;
            const q = (((ton < -1 ? 0 : ton > 1 ? 2 : ton + 1) * DEMI) | 0) * 3;
            r += c[q]! * p;
            v += c[q + 1]! * p;
            b += c[q + 2]! * p;
          }
          // Pente face à la lumière, ou à l'ombre.
          let lum = jour * relief;
          // Pied de la montagne : une ombre douce l'ancre dans l'herbe.
          if (montagne > 0) lum -= (montagne > 0.5 ? 1 : montagne * 2) * (1 - roche) * 0.42;
          let trait = 0;
          if (roche > 0.01) {
            // Ressauts : arête claire du replat, puis la paroi sombre et le trait d'encre qui la couronne.
            const u = marche - Math.floor(marche);
            const dist = (u < 0.5 ? u : 1 - u) / raide;
            const force = roche * borner01(raide * 9 - 0.3);
            if (u > 0.68) lum += force * ((u - 0.68) / 0.32) * (jour > 0 ? 0.1 : -0.55);
            if (u < 0.2) lum += force * (1 - u / 0.2) * 0.25;
            trait = force * borner01(0.5 + (demiTrait * (1.1 + A2 * 0.8) - dist) * e) * borner01(0.85 - B * 0.9);
          }
          if (lum !== 0) {
            const c = lum > 0 ? clarte : ombre;
            const q = lum > 0 ? (lum > 0.9 ? 0.45 : lum * 0.5) : lum < -0.9 ? 0.64 : -lum * 0.71;
            r += (c[0] - r) * q;
            v += (c[1] - v) * q;
            b += (c[2] - b) * q;
          }
          // Berge : la terre se découvre, puis se mouille.
          if (d > -1) {
            const p = borner01((d + 0.62 + A * 0.2) / 0.28) * (1 - sable) * (1 - roche * 0.8);
            if (p > 0) {
              const q = ((borner01(0.5 + t * 0.3 + B2 * 0.12) * 2 * DEMI) | 0) * 3;
              r += (gBerge[q]! - r) * p;
              v += (gBerge[q + 1]! - v) * p;
              b += (gBerge[q + 2]! - b) * p;
            }
            const eau = borner01((d + 0.5 + B * 0.12) / 0.4) * 0.3;
            r += (ombre[0] - r) * eau;
            v += (ombre[1] - v) * eau;
            b += (ombre[2] - b) * eau;
          }
          if (neige > 0) {
            const cov = couverture(neige, rangNeige(A, B, plage));
            if (cov > 0) {
              // Congères : de longues vagues couchées par le vent, éclairées d'un côté, bleues dans leurs creux.
              const vx = X * VENT[0] + Y * VENT[1];
              const vy = Y * VENT[0] - X * VENT[1];
              const lireVague = (e1: number, e2: number): number => taches[((((vy + e2) * 34 + 90 + RECUL) & MASQUE) << 9) | (((vx + e1) * 9 + 40 + RECUL) & MASQUE)]!;
              const vague = lireVague(0, 0);
              const pli = (vague - lireVague(-0.3, 0.22)) * 1.15;
              // Le bord d'une plaque est bleuté : la neige a une épaisseur.
              const bordure = cov * (1 - cov) * 4;
              // La couche s'amincit par endroits, plus ou moins selon ce qu'il y a dessous.
              const mince = borner01(0.5 + A2 * 0.75 + B * 0.45 + vague * 0.3);
              let garde = 0;
              for (let s = 0; s < nb; s++) garde += (parts[s]! / total) * RETENUE[actifs[s]!]!;
              const epais = garde + (0.97 - garde) * (1 - mince);
              let ton = 0.18 - pli - vague * 0.16 - B * 0.1 - A * 0.14 + (lum > 0 ? lum * 0.6 : lum * 1.3) - bordure * 0.5 - (1 - epais) * 0.3;
              ton = ton < -1 ? -1 : ton > 1 ? 1 : ton;
              const q = (((ton + 1) * DEMI) | 0) * 3;
              const p = cov * epais * (1 - roche * (lum < 0 ? -lum : 0) * 0.5 - (d > -0.45 ? borner01((d + 0.45) / 0.45) * 0.45 : 0));
              r += (gNeige[q]! - r) * p;
              v += (gNeige[q + 1]! - v) * p;
              b += (gNeige[q + 2]! - b) * p;
            }
          }
          if (trait > 0) {
            const p = trait * 0.8;
            r += (encre[0] - r) * p;
            v += (encre[1] - v) * p;
            b += (encre[2] - b) * p;
          }
        }

        if (d > -0.2) {
          const oc = oc0 + (oc1 - oc0) * f;
          if (d > -0.05) {
            // ── Eau : du fond clair des bords au bleu du large.
            const large = la0 + (la1 - la0) * f;
            const lc = lc0 + (lc1 - lc0) * f;
            const rv = oc + lc >= 1 ? 0 : 1 - oc - lc;
            const somme = rv + lc + oc;
            const dd = d < 0 ? 0 : d;
            const larg = borner01((large + 1) / (10 + oc * 3));
            let p = 0.6 * (1 - 1 / (1 + dd * dd * 0.55 + dd * 0.35)) + 0.42 * larg + (A * 0.07 + B * 0.035) * (dd > 1 ? 1 : dd);
            // Un canal est taillé droit : profond dès le bord, sans plage qui l'éclaircisse.
            const ca = ca0 + (ca1 - ca0) * f;
            if (ca > 0) p += ca * 0.4 * (1 - p) * (dd > 0.3 ? 1 : dd / 0.3);
            p = p < 0 ? 0 : p > 1 ? 1 : p;
            const q = ((p * 2 * DEMI) | 0) * 3;
            let er = (gRiv[q]! * rv + gLac[q]! * lc + gOce[q]! * oc) / somme;
            let ev = (gRiv[q + 1]! * rv + gLac[q + 1]! * lc + gOce[q + 1]! * oc) / somme;
            let eb = (gRiv[q + 2]! * rv + gLac[q + 2]! * lc + gOce[q + 2]! * oc) / somme;
            // Fond de sable qui transparaît tout au bord.
            if (dd < 0.7) {
              const s = (1 - dd / 0.7) * 0.4 * (1 - 0.7 * ca);
              const qs = ((borner01(0.4 + t * 0.2) * 2 * DEMI) | 0) * 3;
              er += (gSable[qs]! - er) * s;
              ev += (gSable[qs + 1]! - ev) * s;
              eb += (gSable[qs + 2]! - eb) * s;
            }
            // Ombre de la berge sur l'eau.
            if (dd < 0.45) {
              const s = (1 - dd / 0.45) * 0.28 * (1 - oc * 0.8);
              er += (ombre[0] - er) * s;
              ev += (ombre[1] - ev) * s;
              eb += (ombre[2] - eb) * s;
            }
            const ri = ri0 + (ri1 - ri0) * f;
            let glace = gel > 0 && ri < 1 ? couverture(gel, rangGlace(A, B, large)) : 0;
            if (ri > 0) glace += (couverture(quantiteRiv, rangRiviere(A, B, mi0 + (mi1 - mi0) * f)) - glace) * ri;
            // Écume : un liseré au bord, puis des vagues parallèles à la côte sur l'océan.
            if (dd < 3.6 && glace < 1) {
              const onde = dd + A2 * 0.22;
              let ecume = 0;
              const l1 = 1 - Math.abs(onde - 0.2) / (0.07 + 0.16 * oc);
              if (l1 > 0) ecume = (l1 > 0.4 ? 1 : l1 / 0.4) * (0.35 + 0.5 * oc) * borner01(0.75 + B * 1.2);
              if (oc > 0.02) {
                const l2 = 1 - Math.abs(onde - 1.15 - A * 0.25) / 0.13;
                const l3 = 1 - Math.abs(onde - 2.35 - A * 0.4) / 0.1;
                if (l2 > 0) ecume = Math.max(ecume, (l2 > 0.4 ? 1 : l2 / 0.4) * 0.62 * oc * borner01(0.6 + B * 1.5));
                if (l3 > 0) ecume = Math.max(ecume, (l3 > 0.4 ? 1 : l3 / 0.4) * 0.42 * oc * borner01(0.35 + B * 1.7));
              }
              if (ecume > 0) {
                const s = ecume * (1 - glace);
                er += (244 - er) * s;
                ev += (246 - ev) * s;
                eb += (238 - eb) * s;
              }
            }
            if (glace > 0) {
              const bordure = glace * (1 - glace) * 4;
              // Reflets : de longues traînées lisses, en biais, comme le ciel sur un parquet ciré.
              const reflet = taches[((((X * 0.45 + Y * 0.89) * 46 + 160 + RECUL) & MASQUE) << 9) | (((X * 0.89 - Y * 0.45) * 7 + 20 + RECUL) & MASQUE)]!;
              // Mince, elle n'a ni fêlures ni grands reflets, mais un liseré clair du côté de l'eau libre.
              const mince = ri * (1 - ferme);
              let ton = -0.12 + A * 0.2 + B * 0.12 - bordure * (0.7 - 1.35 * mince) - larg * 0.3 * (1 - ri);
              const vif = 1 - 0.8 * mince;
              if (reflet < -0.25) ton += (reflet < -0.75 ? 0.5 : -reflet - 0.25) * 1.7 * vif;
              // Fissures : un trait clair doublé d'un filet sombre.
              const fel = A2 - 0.12;
              if (fel > -0.03 && fel < 0.03) ton += (1 - Math.abs(fel) / 0.03) * 1.2 * fin2 * vif;
              else if (fel >= 0.03 && fel < 0.075) ton -= (1 - (fel - 0.03) / 0.045) * (0.45 + 0.9 * ri * ferme) * fin2 * vif;
              ton = ton < -1 ? -1 : ton > 1 ? 1 : ton;
              const qg = (((ton + 1) * DEMI) | 0) * 3;
              const s = glace * (0.93 - 0.2 * mince + 0.05 * ri * ferme);
              er += (gGlace[qg]! + (gGlaceRiv[qg]! - gGlace[qg]!) * ri - er) * s;
              ev += (gGlace[qg + 1]! + (gGlaceRiv[qg + 1]! - gGlace[qg + 1]!) * ri - ev) * s;
              eb += (gGlace[qg + 2]! + (gGlaceRiv[qg + 2]! - gGlace[qg + 2]!) * ri - eb) * s;
              // Un peu de neige soufflée sur la glace, jamais sur l'eau libre.
              const n = neige > 0 ? couverture(neige * 0.36, rangNeige(A, B, plage)) * glace * (1 - 0.85 * mince) : 0;
              if (n > 0) {
                const tn = 0.1 - B * 0.3 - n * (1 - n) * 2;
                const qn = (((tn < -1 ? 0 : tn > 1 ? 2 : tn + 1) * DEMI) | 0) * 3;
                const sn = n * 0.8;
                er += (gNeige[qn]! - er) * sn;
                ev += (gNeige[qn + 1]! - ev) * sn;
                eb += (gNeige[qn + 2]! - eb) * sn;
              }
              // Bord sombre : la glace est prise plus bas que la rive enneigée.
              if (dd < 0.6) {
                const o = (1 - dd / 0.6) * 0.5 * glace;
                er += (ombre[0] + 14 - er) * o;
                ev += (ombre[1] + 34 - ev) * o;
                eb += (ombre[2] + 50 - eb) * o;
              }
            }
            // Passage de la terre à l'eau sur un pixel.
            const w = borner01(0.5 + d * e);
            r += (er - r) * w;
            v += (ev - v) * w;
            b += (eb - b) * w;
          }
          // ── Trait d'encre de la rive, d'épaisseur irrégulière ; effacé par l'écume de l'océan.
          const dist = d < 0 ? -d : d;
          const enc = borner01(0.5 + (demiTrait * (1.1 + A * 0.5) - dist) * e) * (0.82 - 0.6 * oc);
          if (enc > 0) {
            r += (encre[0] - r) * enc;
            v += (encre[1] - v) * enc;
            b += (encre[2] - b) * enc;
          }
        }

        // ── Grain de la peinture.
        if (finGrain > 0) {
          const n = grain[(((Y * TG + RECUL) & MASQUE) << 9) | ((X * TG + RECUL) & MASQUE)]!;
          const c = n > 0 ? ombre : clarte;
          const q = (n > 0 ? (n > 1 ? 1 : n) * 0.2 : (n < -1 ? 1 : -n) * 0.17) * finGrain;
          r += (c[0] - r) * q;
          v += (c[1] - v) * q;
          b += (c[2] - b) * q;
        }
        const o = (j * l + i) * 4;
        image[o] = r;
        image[o + 1] = v;
        image[o + 2] = b;
        image[o + 3] = 255;
      }
    }
  }
  return image;
}
