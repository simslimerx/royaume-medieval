import { type Carte, COTE_DEPART, EAUX, ESSENCES, ROCHES, SOLS, type TailleCarte, constructible, genererCarte, lieuEn, solEn } from '../carte';
import { LIEUX } from '../donnees/nature';
import type { Vec } from '../rendu/contrat';
import { courbe } from '../rendu/formes';
import type { Raccourci, RouteExemple } from './messages';
import { RAYON_RUE, type Village, creerVillage } from './village';

/** Ce que l'aperçu ajoute à la carte générée : une route d'exemple avec son pont, et les endroits à aller voir. */

const RIVIERE = EAUX.indexOf('riviere');
const centreDepart = (c: Carte): Vec => ({ x: c.depart.x + COTE_DEPART / 2, y: c.depart.y + COTE_DEPART / 2 });
const eau = (c: Carte, x: number, y: number): boolean => solEn(c, x, y) === 'eau';
const ferme = (c: Carte, x: number, y: number): boolean => constructible(c, x, y) && !lieuEn(c, x, y, 2);


/** Plus court chemin sur la terre ferme, en pas de 2 m ; null s'il n'y en a pas. */
function chemin(c: Carte, de: Vec, vers: Vec, interdit: (x: number, y: number) => boolean): Vec[] | null {
  const P = 2;
  const M = 60;
  const x0 = Math.min(de.x, vers.x) - M;
  const y0 = Math.min(de.y, vers.y) - M;
  const nx = Math.ceil((Math.abs(de.x - vers.x) + 2 * M) / P);
  const ny = Math.ceil((Math.abs(de.y - vers.y) + 2 * M) / P);
  const cout = new Float32Array(nx * ny).fill(Infinity);
  const venu = new Int32Array(nx * ny).fill(-1);
  const fait = new Uint8Array(nx * ny);
  const case_ = (p: Vec): number => Math.floor((p.y - y0) / P) * nx + Math.floor((p.x - x0) / P);
  const [depart, but] = [case_(de), case_(vers)];
  // File par seaux d'un demi-mètre : assez fine pour une route, et sans tas à entretenir.
  const seaux: number[][] = [];
  const mettre = (n: number, d: number): void => void (seaux[Math.floor(d * 2)] ??= []).push(n);
  cout[depart] = 0;
  mettre(depart, 0);
  for (let s = 0; s < seaux.length; s++) {
    for (const n of seaux[s] ?? []) {
      if (fait[n]) continue;
      fait[n] = 1;
      if (n === but) {
        const r: Vec[] = [vers];
        for (let k = venu[n]!; k >= 0 && k !== depart; k = venu[k]!) r.push({ x: x0 + ((k % nx) + 0.5) * P, y: y0 + (Math.floor(k / nx) + 0.5) * P });
        return [...r, de].reverse();
      }
      const [i, j] = [n % nx, Math.floor(n / nx)];
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const [a, b] = [i + di, j + dj];
          if ((!di && !dj) || a < 0 || b < 0 || a >= nx || b >= ny) continue;
          const [x, y] = [x0 + (a + 0.5) * P, y0 + (b + 0.5) * P];
          const m = b * nx + a;
          if (m !== but && (interdit(x, y) || !ferme(c, x, y) || [[3, 0], [-3, 0], [0, 3], [0, -3]].some(([u, v]) => eau(c, x + u!, y + v!)))) continue;
          const d = cout[n]! + Math.hypot(di, dj) * P * (solEn(c, x, y) === 'foret' ? 1.7 : solEn(c, x, y) === 'coteau' ? 1.3 : 1);
          if (d >= cout[m]!) continue;
          cout[m] = d;
          venu[m] = n;
          mettre(m, d);
        }
      }
    }
  }
  return null;
}

/** Garde un point sur trois et arrondit : une route ne suit pas une grille. */
const adoucir = (p: readonly Vec[]): Vec[] => courbe(p.filter((_, i) => i === 0 || i === p.length - 1 || (i % 4 === 0 && i < p.length - 2)), 6);

/** Route du départ jusqu'à l'autre rive de la rivière la plus proche ; null si aucune n'est à portée. */
export function routeExemple(c: Carte, village: Village): RouteExemple | null {
  const occupe = (x: number, y: number): boolean => village.pris.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + 1.9);
  const o = centreDepart(c);
  const PORTEE = 170;
  const gues: { a: Vec; b: Vec; u: Vec; note: number }[] = [];
  for (let y = Math.max(8, Math.floor(o.y - PORTEE)); y < Math.min(c.cote - 8, o.y + PORTEE); y += 3) {
    for (let x = Math.max(8, Math.floor(o.x - PORTEE)); x < Math.min(c.cote - 8, o.x + PORTEE); x += 3) {
      if (c.eaux[y * c.cote + x] !== RIVIERE) continue;
      for (let k = 0; k < 8; k++) {
        const u = { x: Math.cos((k * Math.PI) / 8), y: Math.sin((k * Math.PI) / 8) };
        const bord = (s: number): number => {
          let d = 0;
          while (d < 16 && eau(c, x + 0.5 + u.x * d * s, y + 0.5 + u.y * d * s)) d += 0.5;
          return d;
        };
        const [d0, d1] = [bord(-1), bord(1)];
        const large = d0 + d1;
        if (d0 >= 16 || d1 >= 16 || large > 20 || Math.abs(d0 - d1) > 2.5) continue;
        // La rivière doit rester une rivière des deux côtés du pont, et les rives être franches.
        const pt = (d: number, e = 0): Vec => ({ x: x + 0.5 + u.x * d - u.y * e, y: y + 0.5 + u.y * d + u.x * e });
        const franche = [2, 5, 8].every((r) => [-d0 - r, d1 + r].every((d) => [-2, 0, 2].every((e) => ferme(c, pt(d, e).x, pt(d, e).y) && !occupe(pt(d, e).x, pt(d, e).y))));
        if (!franche) continue;
        let [a, b] = [pt(-d0 - 0.6), pt(d1 + 0.6)];
        let v = u;
        if (Math.hypot(b.x - o.x, b.y - o.y) < Math.hypot(a.x - o.x, a.y - o.y)) {
          [a, b] = [b, a];
          v = { x: -u.x, y: -u.y };
        }
        gues.push({ a, b, u: v, note: Math.hypot(a.x - o.x, a.y - o.y) + large * 5 });
      }
    }
  }
  gues.sort((p, q) => p.note - q.note);
  for (const { a, b, u } of gues.slice(0, 12)) {
    const approche = { x: a.x - u.x * 6, y: a.y - u.y * 6 };
    // Elle part de la rue qui fait le tour du village, là où celle-ci passe au plus près et sans traverser un jardin.
    const sorties = Array.from({ length: 36 }, (_, k) => ({ x: o.x + Math.cos(k * 0.1745) * RAYON_RUE, y: o.y + Math.sin(k * 0.1745) * RAYON_RUE }))
      .filter((q) => ferme(c, q.x, q.y))
      .sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y));
    let aller: Vec[] | null = null;
    for (const q of sorties.slice(0, 8)) if ((aller = chemin(c, q, approche, occupe))) break;
    if (!aller) continue;
    // Au-delà du pont, la route continue tant que la terre le permet.
    const suite: Vec[] = [b];
    let cap = Math.atan2(u.y, u.x);
    for (let n = 0; n < 16; n++) {
      const p = suite[suite.length - 1]!;
      const essai = [0, 0.3, -0.3, 0.6, -0.6].map((d) => ({ d, q: { x: p.x + Math.cos(cap + d) * 5, y: p.y + Math.sin(cap + d) * 5 } }))
        .find(({ d, q }) => (n < 2 ? d === 0 : true) && ferme(c, q.x, q.y) && ferme(c, q.x + Math.cos(cap + d) * 4, q.y + Math.sin(cap + d) * 4));
      if (!essai) break;
      cap += essai.d;
      suite.push(essai.q);
    }
    return {
      troncons: [[...adoucir(aller), a], ...(suite.length > 1 ? [courbe(suite, 6)] : [])],
      pont: { a, b, materiau: c.graine % 2 ? 'pierre' : 'bois' },
    };
  }
  return null;
}

const NOMS: Record<string, string> = {
  feuillus: 'Forêt de feuillus', coniferes: 'Forêt de conifères', bouleaux: 'Forêt de bouleaux', mixte: 'Forêt mêlée', vieille_foret: 'Vieille forêt',
  granit: 'Montagne de granit', calcaire: 'Montagne calcaire', ardoise: 'Montagne d’ardoise', gres_rouge: 'Montagne de grès rouge',
};

/** Meilleur point de vue : celui dont le carré de `r` mètres autour contient la part voulue de ces cases, près du départ à qualité égale. */
function meilleur(c: Carte, r: number, est: (i: number) => boolean, part = 1): Vec | null {
  // Table de sommes : compter un carré ne coûte que quatre lectures.
  const n = c.cote + 1;
  const s = new Int32Array(n * n);
  for (let y = 0; y < c.cote; y++) {
    let ligne = 0;
    for (let x = 0; x < c.cote; x++) {
      if (est(y * c.cote + x)) ligne++;
      s[(y + 1) * n + x + 1] = s[y * n + x + 1]! + ligne;
    }
  }
  const o = centreDepart(c);
  let [note, res]: [number, Vec | null] = [-Infinity, null];
  for (let y = r; y <= c.cote - r; y += 4) {
    for (let x = r; x <= c.cote - r; x += 4) {
      const nb = s[(y + r) * n + x + r]! - s[(y - r) * n + x + r]! - s[(y + r) * n + x - r]! + s[(y - r) * n + x - r]!;
      if (!nb) continue;
      const q = nb / (4 * r * r);
      const v = -Math.abs(q - part) - Math.hypot(x - o.x, y - o.y) / (c.cote * 6);
      if (v > note) [note, res] = [v, { x, y }];
    }
  }
  return res;
}

export function raccourcis(c: Carte, route: RouteExemple | null, village: Village): Raccourci[] {
  const o = centreDepart(c);
  const r: Raccourci[] = [{ id: 'village', nom: 'Le village', groupe: 'village', ...o, large: 46 }];
  const ajouter = (id: string, nom: string, groupe: Raccourci['groupe'], p: Vec | null, large: number): void => {
    if (p) r.push({ id, nom, groupe, x: p.x, y: p.y, large });
  };
  for (const m of village.maisons) if (['Palais', 'Manoir', 'Auberge', 'Bibliothèque', 'Boulangerie'].includes(m.nom)) ajouter(`maison-${m.plan.id}`, m.nom, 'village', m.centre, m.rayon * 2.3);
  ajouter('depart', 'Ton terrain de départ', 'reperes', o, 44);
  if (route?.pont) ajouter('pont', 'La rivière et le pont', 'reperes', { x: (route.pont.a.x + route.pont.b.x) / 2, y: (route.pont.a.y + route.pont.b.y) / 2 }, 30);
  else ajouter('riviere', 'La rivière', 'reperes', meilleur(c, 12, (i) => c.eaux[i] === RIVIERE, 0.35), 36);
  for (const [e, nom] of [['ocean', 'L’océan'], ['lac', 'Le lac']] as const) {
    const k = EAUX.indexOf(e);
    if (c.eaux.includes(k)) ajouter(e, nom, 'reperes', meilleur(c, 16, (i) => c.eaux[i] === k, 0.5), 46);
  }
  if (c.sols.includes(SOLS.indexOf('humide'))) ajouter('marais', 'Le marais', 'reperes', meilleur(c, 10, (i) => c.sols[i] === SOLS.indexOf('humide')), 34);
  const foret = SOLS.indexOf('foret');
  const mont = SOLS.indexOf('montagne');
  // Une poignée de cases perdues ne fait pas une forêt : il en faut au moins un demi-hectare.
  const compte = (est: (i: number) => boolean): number => c.sols.reduce((n, _, i) => n + (est(i) ? 1 : 0), 0);
  for (const [k, e] of ESSENCES.entries()) {
    const est = (i: number): boolean => c.sols[i] === foret && c.varietes[i] === k;
    if (compte(est) > 500) ajouter(e, NOMS[e]!, 'forets', meilleur(c, 14, est, 0.92), 36);
  }
  for (const [k, e] of ROCHES.entries()) {
    const est = (i: number): boolean => c.sols[i] === mont && c.varietes[i] === k;
    if (compte(est) > 500) ajouter(e, NOMS[e]!, 'montagnes', meilleur(c, 24, est, 0.8), 70);
  }
  const proches = [...c.lieux].sort((p, q) => Math.hypot(p.x - o.x, p.y - o.y) - Math.hypot(q.x - o.x, q.y - o.y));
  const vus = new Set<string>();
  for (const l of proches) {
    if (vus.has(l.type)) continue;
    vus.add(l.type);
    ajouter(l.id, LIEUX[l.type].nom, 'lieux', l, l.rayon * 3.4);
  }
  return r;
}

export function fabriquerPays(graine: number, taille: TailleCarte): { carte: Carte; village: Village; route: RouteExemple | null; raccourcis: Raccourci[] } {
  const carte = genererCarte(graine, taille);
  const village = creerVillage(carte);
  const route = routeExemple(carte, village);
  return { carte, village, route, raccourcis: raccourcis(carte, route, village) };
}
