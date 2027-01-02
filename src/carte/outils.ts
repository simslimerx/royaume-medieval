/**
 * Outils du générateur : bruit, distances, étiquetage, file de priorité.
 * La carte n'est jamais enregistrée, elle se refabrique : tout doit donner les MÊMES octets sur toute machine.
 * D'où la règle de ce dossier : + - * / Math.sqrt et Math.imul seulement. Math.sin, cos, pow, exp, hypot, atan2
 * ne sont pas arrondis pareil d'un navigateur à l'autre : utiliser `cosinus`, `sinus`, `angleDe` d'ici.
 */

export const TOUR = 6.283185307179586;

export const borner = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);
/** 0 sous `a`, 1 au-dessus de `b`, courbe lisse entre les deux. */
export const marche = (a: number, b: number, v: number): number => {
  const t = borner((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const longueur = (x: number, y: number): number => Math.sqrt(x * x + y * y);

/** Cosinus et sinus par séries : erreur inférieure au millionième, mêmes bits partout. */
export function cosinus(a: number): number {
  const t = a - TOUR * Math.round(a / TOUR);
  const q = (t * t) / 16;
  // cos(t/4) puis deux doublements d'angle.
  let c = 1 - (q / 2) * (1 - (q / 12) * (1 - (q / 30) * (1 - (q / 56) * (1 - q / 90))));
  c = 2 * c * c - 1;
  return 2 * c * c - 1;
}
export const sinus = (a: number): number => cosinus(a - TOUR / 4);

/** Angle du vecteur (x, y), en radians dans ]-π, π] (sens horaire à l'écran, comme tout le dessin). */
export function angleDe(x: number, y: number): number {
  const ax = x < 0 ? -x : x;
  const ay = y < 0 ? -y : y;
  if (ax + ay === 0) return 0;
  const z = ax > ay ? ay / ax : ax / ay;
  const q = z * z;
  const petit = z * (0.99997726 + q * (-0.33262347 + q * (0.19354346 + q * (-0.11643287 + q * (0.05265332 - q * 0.0118121)))));
  let a = ax > ay ? petit : TOUR / 4 - petit;
  if (x < 0) a = TOUR / 2 - a;
  return y < 0 ? -a : a;
}

// ───────────── Bruit ─────────────

function entierHache(i: number, j: number, g: number): number {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(g, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
/** Une valeur 0..1 pour un couple d'entiers. Plus rapide que `hacher` de rendu/alea, et propre à la carte. */
export const hasard = (i: number, j: number, g: number): number => entierHache(i, j, g) / 4294967296;

const GX = new Float64Array(32);
const GY = new Float64Array(32);
for (let k = 0; k < 32; k++) {
  GX[k] = cosinus((k * TOUR) / 32) * 1.5;
  GY[k] = sinus((k * TOUR) / 32) * 1.5;
}
const fondu = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/** Bruit à gradients, doux, d'environ -1 à 1, moyenne 0. (x, y) en longueurs d'onde. */
export function bruit(x: number, y: number, g: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const a = entierHache(i, j, g) & 31;
  const b = entierHache(i + 1, j, g) & 31;
  const c = entierHache(i, j + 1, g) & 31;
  const d = entierHache(i + 1, j + 1, g) & 31;
  const fu = fondu(u);
  const na = GX[a]! * u + GY[a]! * v;
  const nb = GX[b]! * (u - 1) + GY[b]! * v;
  const nc = GX[c]! * u + GY[c]! * (v - 1);
  const nd = GX[d]! * (u - 1) + GY[d]! * (v - 1);
  const h = na + (nb - na) * fu;
  return h + (nc + (nd - nc) * fu - h) * fondu(v);
}

/** Ajoute à `sortie` (cote × cote) un bruit de longueur d'onde entière `onde`, en mètres : le grain fin des contours. */
export function ajouterGrain(sortie: Float32Array, cote: number, onde: number, amplitude: number, g: number): void {
  const f = new Float64Array(onde);
  for (let k = 0; k < onde; k++) f[k] = fondu((k + 0.5) / onde);
  for (let j = 0; j * onde < cote; j++) {
    for (let i = 0; i * onde < cote; i++) {
      const a = entierHache(i, j, g) & 31;
      const b = entierHache(i + 1, j, g) & 31;
      const c = entierHache(i, j + 1, g) & 31;
      const d = entierHache(i + 1, j + 1, g) & 31;
      const finY = Math.min(onde, cote - j * onde);
      const finX = Math.min(onde, cote - i * onde);
      for (let q = 0; q < finY; q++) {
        const v = (q + 0.5) / onde;
        const fv = f[q]!;
        let o = (j * onde + q) * cote + i * onde;
        for (let p = 0; p < finX; p++, o++) {
          const u = (p + 0.5) / onde;
          const fu = f[p]!;
          const na = GX[a]! * u + GY[a]! * v;
          const nb = GX[b]! * (u - 1) + GY[b]! * v;
          const nc = GX[c]! * u + GY[c]! * (v - 1);
          const nd = GX[d]! * (u - 1) + GY[d]! * (v - 1);
          const h = na + (nb - na) * fu;
          sortie[o]! += amplitude * (h + (nc + (nd - nc) * fu - h) * fv);
        }
      }
    }
  }
}

// ───────────── Grille large ─────────────

/** Écart entre deux points de la grille large, en mètres : les grandes formes s'y calculent, puis s'étirent au mètre. */
export const PAS = 4;

/** Valeur d'un champ de la grille large (n × n points) au point (x, y) en mètres. */
export function lireChamp(champ: Float32Array, n: number, x: number, y: number): number {
  const gx = borner(x / PAS, 0, n - 1.001);
  const gy = borner(y / PAS, 0, n - 1.001);
  const i = Math.floor(gx);
  const j = Math.floor(gy);
  const u = gx - i;
  const o = j * n + i;
  const haut = champ[o]! + (champ[o + 1]! - champ[o]!) * u;
  const bas = champ[o + n]! + (champ[o + n + 1]! - champ[o + n]!) * u;
  return haut + (bas - haut) * (gy - j);
}

/** Étire une ligne de cases (centres à y + 0,5) d'un champ large vers `ligne` (cote valeurs). */
export function etirerLigne(champ: Float32Array, n: number, y: number, cote: number, ligne: Float32Array): void {
  const gy = (y + 0.5) / PAS;
  const j = Math.floor(gy);
  const v = gy - j;
  const o = j * n;
  let gauche = champ[o]! + (champ[o + n]! - champ[o]!) * v;
  for (let i = 0, x = 0; x < cote; i++) {
    const droite = champ[o + i + 1]! + (champ[o + n + i + 1]! - champ[o + i + 1]!) * v;
    const delta = (droite - gauche) / PAS;
    for (let k = 0; k < PAS && x < cote; k++, x++) ligne[x] = gauche + delta * (k + 0.5);
    gauche = droite;
  }
}

// ───────────── Distances et taches ─────────────

/**
 * Distance de chaque case à la plus proche case marquée, en tiers de mètre (3 = 1 m, diagonale 4), plafonnée à 65 000.
 * L'erreur reste sous 8 %, ce qui suffit pour des rives et des prix.
 */
export function distancesA(marque: (i: number) => boolean, cote: number): Uint16Array {
  const d = new Uint16Array(cote * cote);
  for (let i = 0; i < d.length; i++) d[i] = marque(i) ? 0 : 65000;
  for (let y = 0, i = 0; y < cote; y++) {
    for (let x = 0; x < cote; x++, i++) {
      let m = d[i]!;
      if (m === 0) continue;
      if (x > 0) m = Math.min(m, d[i - 1]! + 3);
      if (y > 0) {
        m = Math.min(m, d[i - cote]! + 3);
        if (x > 0) m = Math.min(m, d[i - cote - 1]! + 4);
        if (x < cote - 1) m = Math.min(m, d[i - cote + 1]! + 4);
      }
      d[i] = m;
    }
  }
  for (let y = cote - 1, i = d.length - 1; y >= 0; y--) {
    for (let x = cote - 1; x >= 0; x--, i--) {
      let m = d[i]!;
      if (m === 0) continue;
      if (x < cote - 1) m = Math.min(m, d[i + 1]! + 3);
      if (y < cote - 1) {
        m = Math.min(m, d[i + cote]! + 3);
        if (x < cote - 1) m = Math.min(m, d[i + cote + 1]! + 4);
        if (x > 0) m = Math.min(m, d[i + cote - 1]! + 4);
      }
      d[i] = m;
    }
  }
  return d;
}

/** Taches d'un seul tenant (4 voisins) : `racine[i]` désigne la tache de la case i, `aire[racine]` sa surface. */
export function taches(valeurs: Uint8Array, cote: number): { racine: Int32Array; aire: Int32Array } {
  const racine = new Int32Array(valeurs.length);
  const trouver = (i: number): number => {
    while (racine[i] !== i) {
      racine[i] = racine[racine[i]!]!;
      i = racine[i]!;
    }
    return i;
  };
  for (let y = 0, i = 0; y < cote; y++) {
    for (let x = 0; x < cote; x++, i++) {
      const v = valeurs[i]!;
      const gauche = x > 0 && valeurs[i - 1] === v ? trouver(i - 1) : -1;
      const haut = y > 0 && valeurs[i - cote] === v ? trouver(i - cote) : -1;
      if (gauche < 0 && haut < 0) racine[i] = i;
      else if (gauche < 0 || haut < 0) racine[i] = gauche < 0 ? haut : gauche;
      else {
        const m = gauche < haut ? gauche : haut;
        racine[gauche] = m;
        racine[haut] = m;
        racine[i] = m;
      }
    }
  }
  const aire = new Int32Array(valeurs.length);
  for (let i = 0; i < racine.length; i++) {
    racine[i] = racine[racine[i]!]!; // l'ordre des cases garantit que le parent est déjà aplati
    aire[racine[i]!]!++;
  }
  return { racine, aire };
}

/** File de priorité (tas binaire) : rend la clé la plus basse, à égalité le plus petit numéro. */
export class File {
  private cles: number[] = [];
  private noeuds: number[] = [];
  get vide(): boolean {
    return this.cles.length === 0;
  }
  private avant(a: number, b: number): boolean {
    const d = this.cles[a]! - this.cles[b]!;
    return d < 0 || (d === 0 && this.noeuds[a]! < this.noeuds[b]!);
  }
  private echanger(a: number, b: number): void {
    const c = this.cles[a]!;
    const n = this.noeuds[a]!;
    this.cles[a] = this.cles[b]!;
    this.noeuds[a] = this.noeuds[b]!;
    this.cles[b] = c;
    this.noeuds[b] = n;
  }
  ajouter(noeud: number, cle: number): void {
    let i = this.cles.length;
    this.cles.push(cle);
    this.noeuds.push(noeud);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.avant(i, p)) break;
      this.echanger(i, p);
      i = p;
    }
  }
  retirer(): number {
    const tete = this.noeuds[0]!;
    const fin = this.cles.length - 1;
    this.echanger(0, fin);
    this.cles.pop();
    this.noeuds.pop();
    for (let i = 0; ; ) {
      let m = i;
      const g = 2 * i + 1;
      if (g < fin && this.avant(g, m)) m = g;
      if (g + 1 < fin && this.avant(g + 1, m)) m = g + 1;
      if (m === i) break;
      this.echanger(i, m);
      i = m;
    }
    return tete;
  }
}
