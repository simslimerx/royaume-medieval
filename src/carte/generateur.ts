/** Du pays à la carte : sols au mètre, eaux, relief, variétés, terrain de départ. */
import { creerAlea, type Alea } from '../rendu/alea';
import { COTE_CARTE, COTE_DEPART, EAUX, ESSENCES, ROCHES, SOLS, type Carte, type Essence, type Roche, type TailleCarte } from './contrat';
import { placerGisements } from './gisements';
import { distanceDepart } from './lecture';
import { placerLieux } from './lieux';
import {
  PAS, TOUR, ajouterGrain, borner, bruit, cosinus, distancesA, etirerLigne, hasard, lireChamp, longueur, marche, sinus, taches,
} from './outils';
import { AMPLEUR, NIVEAU_MER, SEUIL_MONTAGNE, dessinerPays, eloignement, lacEn, type Pays } from './pays';

const S = Object.fromEntries(SOLS.map((s, i) => [s, i])) as Record<(typeof SOLS)[number], number>;
const O = Object.fromEntries(EAUX.map((s, i) => [s, i])) as Record<(typeof EAUX)[number], number>;

/** Demi-côté du terrain de départ, et rayon du disque dégagé autour de son centre. */
const DEMI = COTE_DEPART / 2;
const RAYON_CLAIRIERE = 50;
/** Distance souhaitée du centre du départ à l'eau : la berge est alors à moins de 40 m du terrain, pour l'osier, l'argile et le sable. */
const RIVE_A_PORTEE = 56;

/** Le résultat complet, avec ce que la carte ne garde pas (utile aux tests et aux aperçus). */
export interface Fabrication {
  carte: Carte;
  pays: Pays;
  /** Nombre de tirages rejetés avant d'obtenir un pays où s'installer. */
  rejets: number;
}

/** Le tirage du n-ième essai d'une graine. */
export const tirageDe = (graine: number, essai: number): number => (essai === 0 ? graine : graine + essai * 7919.531);

export function fabriquer(graine: number, taille: TailleCarte): Fabrication {
  for (let essai = 0; ; essai++) {
    // Une graine malchanceuse (aucune place pour le départ) passe à un tirage voisin, toujours le même.
    const resultat = tenter(graine, tirageDe(graine, essai), taille);
    if (resultat) return { ...resultat, rejets: essai };
    if (essai > 40) throw new Error(`Aucun pays habitable pour la graine ${graine} (${taille})`);
  }
}

function tenter(graine: number, tirage: number, taille: TailleCarte): Omit<Fabrication, 'rejets'> | null {
  const cote = COTE_CARTE[taille];
  const pays = dessinerPays(tirage, taille);
  const alea = creerAlea(tirage + 0.5);
  const g = Math.floor(alea.suivant() * 1e9);

  const grain = new Float32Array(cote * cote);
  ajouterGrain(grain, cote, 13, 0.62, g + 1);
  ajouterGrain(grain, cote, 6, 0.38, g + 2);

  const eaux = repandreEau(pays, grain);
  let dEau = distancesA((i) => eaux[i]! > 0, cote);
  const centre = choisirDepart(pays, dEau, g);
  if (!centre) return null;
  const minimum = 45; // en dessous, une tache de sol n'est qu'une miette
  const etendre = (): { champs: Champs; sols: Uint8Array } | null => {
    const champs = champsDuSol(alea, pays, dEau, g, taille, centre);
    if (!champs) return null;
    const sols = classer(pays, champs, eaux, dEau, grain);
    effacerMiettes(sols, cote, minimum);
    return { champs, sols };
  };
  let fond = etendre();
  // L'eau du pays est trop loin, ou au fond d'une gorge (rare) : une mare près du départ, pour l'osier, l'argile et le sable.
  if (fond && dEau[0]! < 65000 && rivePres(fond.sols, cote, centre) < 60) {
    if (!creuserMare(pays, eaux, centre, g)) return null;
    dEau = distancesA((i) => eaux[i]! > 0, cote);
    fond = etendre();
  }
  if (!fond) return null;
  const { champs, sols } = fond;
  let roche = 0;
  for (let i = 0; i < sols.length; i++) if (sols[i] === S.montagne) roche++;
  if (roche < sols.length * 0.045) return null; // toutes les mines sont en montagne : il en faut une vraie

  const depart = { x: centre.x - DEMI, y: centre.y - DEMI };
  for (let y = depart.y; y < depart.y + COTE_DEPART; y++) {
    for (let x = depart.x; x < depart.x + COTE_DEPART; x++) {
      if (sols[y * cote + x] === S.eau) return null;
      sols[y * cote + x] = S.plaine;
    }
  }

  const relief = etalerRelief(pays, eaux);
  const varietes = choisirVarietes(alea, pays, champs, sols, dEau, grain, g, taille);
  const base = { graine, taille, cote, sols, eaux, relief, varietes, depart };
  const lieux = placerLieux(alea, base, pays, dEau);
  const gisements = placerGisements(alea, base);
  return { carte: { ...base, lieux, gisements }, pays };
}

// ───────────── Eau ─────────────

function repandreEau(pays: Pays, grain: Float32Array): Uint8Array {
  const { cote, n, ocean, lac } = pays;
  const eaux = new Uint8Array(cote * cote);
  const ligne = new Float32Array(cote);
  for (const [champ, sorte, tremble] of [[lac, O.lac, 0.07], [ocean, O.ocean, 5]] as const) {
    if (!champ) continue;
    for (let y = 0; y < cote; y++) {
      etirerLigne(champ, n, y, cote, ligne);
      for (let x = 0, i = y * cote; x < cote; x++, i++) if (ligne[x]! + tremble * grain[i]! > 0) eaux[i] = sorte;
    }
  }
  // Étangs parasites et îlots minuscules, avant de tracer les rivières.
  const plein = new Uint8Array(eaux.length);
  for (let i = 0; i < eaux.length; i++) plein[i] = eaux[i]! > 0 ? 1 : 0;
  if (lac || ocean) {
    const { racine, aire } = taches(plein, cote);
    for (let i = 0; i < eaux.length; i++) {
      if (plein[i] && aire[racine[i]!]! < 250) eaux[i] = 0;
      else if (!plein[i] && aire[racine[i]!]! < 60) eaux[i] = ocean ? O.ocean : O.lac;
    }
  }
  for (const r of pays.rivieres) {
    for (let k = 0; k < r.xs.length; k++) {
      const cx = r.xs[k]!;
      const cy = r.ys[k]!;
      const d = r.demis[k]!;
      for (let y = Math.max(0, Math.floor(cy - d)); y <= Math.min(cote - 1, cy + d); y++) {
        for (let x = Math.max(0, Math.floor(cx - d)); x <= Math.min(cote - 1, cx + d); x++) {
          const i = y * cote + x;
          const ex = x + 0.5 - cx;
          const ey = y + 0.5 - cy;
          if (eaux[i] === 0 && ex * ex + ey * ey <= d * d) eaux[i] = O.riviere;
        }
      }
    }
  }
  return eaux;
}

/** Surface de rive à moins de 40 m du terrain de départ, en m². */
function rivePres(sols: Uint8Array, cote: number, centre: { x: number; y: number }): number {
  let n = 0;
  const loin = DEMI + 40;
  for (let y = Math.max(0, centre.y - loin); y < Math.min(cote, centre.y + loin); y++) {
    for (let x = Math.max(0, centre.x - loin); x < Math.min(cote, centre.x + loin); x++) {
      if (sols[y * cote + x] === S.rive && distanceDepart({ depart: { x: centre.x - DEMI, y: centre.y - DEMI } }, x + 0.5, y + 0.5) < 40) n++;
    }
  }
  return n;
}

/** Une mare d'une quinzaine de mètres, à une vingtaine de mètres du terrain de départ. Rend false s'il n'y a de place nulle part. */
function creuserMare(pays: Pays, eaux: Uint8Array, centre: { x: number; y: number }, g: number): boolean {
  const { cote, n, hauteur, montagne } = pays;
  let mieux: { x: number; y: number } | null = null;
  let bas = Infinity;
  for (let k = 0; k < 16; k++) {
    const x = centre.x + cosinus((k * TOUR) / 16) * 50;
    const y = centre.y + sinus((k * TOUR) / 16) * 50;
    if (lireChamp(montagne, n, x, y) > -0.05) continue;
    const h = lireChamp(hauteur, n, x, y) + 0.01 * hasard(k, 0, g + 70);
    if (h < bas) {
      bas = h;
      mieux = { x, y };
    }
  }
  if (!mieux) return false;
  let niveau = Infinity;
  for (let y = Math.floor(mieux.y - 12); y <= mieux.y + 12; y++) {
    for (let x = Math.floor(mieux.x - 12); x <= mieux.x + 12; x++) {
      const d = longueur(x + 0.5 - mieux.x, y + 0.5 - mieux.y) + 3.4 * bruit(x / 8, y / 8, g + 71);
      if (d >= 7.5) continue;
      eaux[y * cote + x] = O.lac;
      niveau = Math.min(niveau, lireChamp(hauteur, n, x, y));
    }
  }
  pays.lacs.push({ ...mieux, r: 7.5, niveau: Math.max(NIVEAU_MER, niveau - 0.008) });
  return true;
}

// ───────────── Départ ─────────────

function choisirDepart(pays: Pays, dEau: Uint16Array, g: number): { x: number; y: number } | null {
  const { cote, n, montagne, hauteur } = pays;
  const c = cote / 2;
  const portee = cote === 200 ? 58 : cote * 0.2;
  const aDeLEau = pays.ocean !== null || pays.lac !== null || pays.rivieres.length > 0;
  let mieux: { x: number; y: number } | null = null;
  let note = Infinity;
  for (let y = Math.ceil((c - portee) / PAS) * PAS; y <= c + portee; y += PAS) {
    for (let x = Math.ceil((c - portee) / PAS) * PAS; x <= c + portee; x += PAS) {
      const dc = longueur(x - c, y - c);
      const eau = dEau[y * cote + x]! / 3;
      if (dc > portee || eau < 37 || x < 34 || y < 34 || x > cote - 34 || y > cote - 34) continue;
      let pierre = Infinity;
      let rude = -1;
      for (let k = 0; k < 16; k++) {
        const ca = cosinus((k * TOUR) / 16);
        const sa = sinus((k * TOUR) / 16);
        rude = Math.max(rude, lireChamp(montagne, n, x + ca * 34, y + sa * 34));
        for (let d = 50; d < pierre && d <= 130; d += 20) if (lireChamp(montagne, n, x + ca * d, y + sa * d) > SEUIL_MONTAGNE) pierre = d;
      }
      if (rude > 0.12) continue;
      const v =
        (0.9 * dc) / portee +
        (aDeLEau ? Math.max(0, eau - 65) / 60 + Math.max(0, eau - RIVE_A_PORTEE) / 6 : 0) +
        (Math.min(pierre, 140) - 50) / 150 +
        2 * lireChamp(hauteur, n, x, y) +
        0.25 * bruit(x / 40, y / 40, g + 9);
      if (v < note) {
        note = v;
        mieux = { x, y };
      }
    }
  }
  return mieux;
}

// ───────────── Sols ─────────────

interface Champs {
  /** Chacun est positif là où ce sol veut s'installer. */
  montagne: Float32Array;
  coteau: Float32Array;
  foret: Float32Array;
  humide: Float32Array;
}

function champsDuSol(alea: Alea, pays: Pays, dEau: Uint16Array, g: number, taille: TailleCarte, centre: { x: number; y: number }): Champs | null {
  const { cote, n, ocean } = pays;
  const E = AMPLEUR[taille];
  const [montagne, coteau, foret, humide] = [0, 1, 2, 3].map(() => new Float32Array(n * n)) as [Float32Array, Float32Array, Float32Array, Float32Array];
  const boise = alea.entre(-0.1, 0.2);
  const bosses = alea.entre(-0.72, -0.5);
  const marais = alea.entre(-0.56, -0.38);
  for (let j = 0, i = 0; j < n; j++) {
    for (let k = 0; k < n; k++, i++) {
      const x = k * PAS;
      const y = j * PAS;
      const m = pays.montagne[i]!;
      const h = pays.hauteur[i]!;
      const eau = dEau[Math.min(cote - 1, y) * cote + Math.min(cote - 1, x)]! / 3;
      montagne[i] = m - SEUIL_MONTAGNE;
      coteau[i] = Math.max(m - 0.02 + 0.3 * bruit(x / (48 * E), y / (48 * E), g + 20), bruit(x / (88 * E), y / (88 * E), g + 21) + 0.35 * bruit(x / (34 * E), y / (34 * E), g + 22) + 0.3 * bruit(x / (210 * E), y / (210 * E), g + 28) + bosses);
      foret[i] =
        boise + 0.75 * bruit(x / (190 * E), y / (190 * E), g + 27) + 0.8 * bruit(x / (80 * E), y / (80 * E), g + 23) + 0.35 * bruit(x / (31 * E), y / (31 * E), g + 24) + 0.35 * marche(-0.5, 0.1, m) - 0.25 * (eau < 1e4 ? 1 - marche(0, 14, eau) : 0);
      const mer = ocean ? marche(-60, -15, ocean[i]!) : 0;
      humide[i] =
        marais + bruit(x / (52 * E), y / (52 * E), g + 25) * 0.9 + 0.25 * bruit(x / (23 * E), y / (23 * E), g + 26) +
        0.45 * (1 - marche(8, 34 + 14 * E, eau)) - 1.6 * Math.max(0, h - 0.24) - 0.8 * mer - 1.5 * marche(-0.35, -0.05, m);
    }
  }

  // Autour du départ : une clairière en plaine, un bois d'un côté, une butte pierreuse d'un autre (là où le pays s'y prête déjà).
  const direction = (champ: Float32Array, exclus: readonly number[], d: number): number => {
    let mieux = -1;
    let note = -Infinity;
    for (let k = 0; k < 16; k++) {
      if (exclus.some((e) => Math.min((k - e + 16) % 16, (e - k + 16) % 16) < 4)) continue;
      const x = centre.x + cosinus((k * TOUR) / 16) * d;
      const y = centre.y + sinus((k * TOUR) / 16) * d;
      if (x < 14 || y < 14 || x > cote - 14 || y > cote - 14) continue;
      const eau = dEau[Math.floor(y) * cote + Math.floor(x)]! / 3;
      const v = lireChamp(champ, n, x, y) - (eau < 24 ? (24 - eau) / 6 : 0) + 0.02 * hasard(k, exclus.length, g + 30);
      if (v > note && eau > 10) {
        note = v;
        mieux = k;
      }
    }
    return mieux;
  };
  const versPierre = direction(coteau, [], 63);
  const versBois = direction(foret, [versPierre], 65);
  if (versPierre < 0 || versBois < 0) return null;
  // Un pays sans eau garde un bas-fond humide près du départ : c'est là que pousse son osier.
  const sec = !ocean && pays.lacs.length === 0 && pays.rivieres.length === 0;
  const versCreux = sec ? direction(humide, [versPierre, versBois], 60) : -1;
  if (sec && versCreux < 0) return null;
  const poser = (k: number, d: number) => ({ x: centre.x + cosinus((k * TOUR) / 16) * d, y: centre.y + sinus((k * TOUR) / 16) * d });
  const butte = poser(versPierre, 63);
  const bois = poser(versBois, 65);
  const creux = sec ? poser(versCreux, 60) : null;
  for (let j = 0, i = 0; j < n; j++) {
    for (let k = 0; k < n; k++, i++) {
      const x = k * PAS;
      const y = j * PAS;
      const d = longueur(x - centre.x, y - centre.y);
      if (d > 110) continue;
      const flou = 9 * bruit(x / 24, y / 24, g + 31) + 4 * bruit(x / 11, y / 11, g + 32);
      const nu = 1 - marche(RAYON_CLAIRIERE - 13, RAYON_CLAIRIERE + 9, d + Math.min(3, 0.5 * flou) - 22 * Math.max(0, bruit(x / 42, y / 42, g + 34)));
      for (const champ of [montagne, coteau, foret, humide]) champ[i] = champ[i]! * (1 - nu) - 0.9 * nu;
      const versLaButte = 0.75 * (1 - (longueur(x - butte.x, y - butte.y) + flou) / 23);
      if (versLaButte > coteau[i]!) coteau[i] = versLaButte;
      if (versLaButte > 0) {
        foret[i] = Math.min(foret[i]!, -versLaButte);
        humide[i] = Math.min(humide[i]!, -versLaButte);
      }
      const versLeBois = 0.75 * (1 - (longueur(x - bois.x, y - bois.y) + flou) / 25);
      if (versLeBois > foret[i]!) foret[i] = versLeBois;
      if (versLeBois > 0) coteau[i] = Math.min(coteau[i]!, -versLeBois);
      if (creux) {
        const auCreux = 0.7 * (1 - (longueur(x - creux.x, y - creux.y) + 0.6 * flou) / 18);
        humide[i] = Math.max(humide[i]!, auCreux);
        if (auCreux > 0) montagne[i] = Math.min(montagne[i]!, -auCreux);
      }
    }
  }
  // Lisières : des clairières mordent dans les bois, des bosquets s'en détachent. Seuls les endroits indécis changent de sol.
  for (let i = 0; i < foret.length; i++) {
    const x = (i % n) * PAS;
    const y = Math.floor(i / n) * PAS;
    if (longueur(x - bois.x, y - bois.y) < 15) continue;
    foret[i] = foret[i]! - 0.42 * marche(0.2, 0.6, bruit(x / 29, y / 29, g + 35)) + 0.34 * marche(0.3, 0.65, bruit(x / 25, y / 25, g + 36)) * (longueur(x - centre.x, y - centre.y) < 62 ? 0 : 1);
  }
  const replis = replisDuSol(n, g);
  return { montagne: froisser(montagne, n, replis, 1.15), coteau: froisser(coteau, n, replis, 1), foret: froisser(foret, n, replis, -1), humide: froisser(humide, n, replis, 0.9) };
}

interface Replis {
  x: Float32Array;
  y: Float32Array;
}
/** Un décalage en mètres pour chaque point : de grands lobes et de petits festons. */
function replisDuSol(n: number, g: number): Replis {
  const replis = { x: new Float32Array(n * n), y: new Float32Array(n * n) };
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) * PAS;
    const y = Math.floor(i / n) * PAS;
    replis.x[i] = 13 * bruit(x / 34, y / 34, g + 60) + 7 * bruit(x / 14, y / 14, g + 61);
    replis.y[i] = 13 * bruit(x / 34, y / 34, g + 62) + 7 * bruit(x / 14, y / 14, g + 63);
  }
  return replis;
}
/** Relit un champ à travers les replis : toute frontière se festonne d'autant de mètres, qu'elle soit franche ou floue. */
function froisser(champ: Float32Array, n: number, replis: Replis, force: number): Float32Array {
  const sortie = new Float32Array(champ.length);
  for (let i = 0; i < champ.length; i++) sortie[i] = lireChamp(champ, n, (i % n) * PAS + force * replis.x[i]!, Math.floor(i / n) * PAS + force * replis.y[i]!);
  return sortie;
}

function classer(pays: Pays, champs: Champs, eaux: Uint8Array, dEau: Uint16Array, grain: Float32Array): Uint8Array {
  const { cote, n, ocean } = pays;
  const sols = new Uint8Array(cote * cote);
  const [lm, lc, lf, lh, lo] = [0, 1, 2, 3, 4].map(() => new Float32Array(cote)) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
  lo.fill(-1e6);
  for (let y = 0; y < cote; y++) {
    etirerLigne(champs.montagne, n, y, cote, lm);
    etirerLigne(champs.coteau, n, y, cote, lc);
    etirerLigne(champs.foret, n, y, cote, lf);
    etirerLigne(champs.humide, n, y, cote, lh);
    if (ocean) etirerLigne(ocean, n, y, cote, lo);
    for (let x = 0, i = y * cote; x < cote; x++, i++) {
      const v = grain[i]!;
      const eau = dEau[i]! / 3;
      // Plage large au bord de l'océan, étroite berge ailleurs ; pas de berge dans une gorge.
      const plage = lo[x]! > -30 ? 7 + 5 * v : 2.6 + 1.6 * v;
      if (eaux[i]! > 0) sols[i] = S.eau;
      else if (lm[x]! + 0.07 * v > 0) sols[i] = S.montagne;
      else if (eau <= plage) sols[i] = S.rive;
      else if (lh[x]! + 0.17 * v > 0) sols[i] = S.humide;
      else if (lc[x]! + 0.16 * v > 0 && lf[x]! < 0.42 + 0.1 * v) sols[i] = S.coteau;
      else if (lf[x]! + 0.22 * v > 0) sols[i] = S.foret;
      else sols[i] = S.plaine;
    }
  }
  return sols;
}

/** Fond dans leur voisinage les taches de sol trop petites pour compter (ni l'eau ni les rives, naturellement minces). */
function effacerMiettes(sols: Uint8Array, cote: number, minimum: number): void {
  const { racine, aire } = taches(sols, cote);
  const remplace = new Map<number, number>(); // racine de la miette → case du meilleur voisin
  const fixe = (s: number): boolean => s === S.eau || s === S.rive;
  for (let y = 0, i = 0; y < cote; y++) {
    for (let x = 0; x < cote; x++, i++) {
      const r = racine[i]!;
      if (aire[r]! >= minimum || fixe(sols[i]!)) continue;
      const essayer = (v: number): void => {
        const rv = racine[v]!;
        if (rv === r || fixe(sols[v]!)) return;
        const ancien = remplace.get(r);
        if (ancien === undefined || aire[rv]! > aire[ancien]!) remplace.set(r, rv);
      };
      if (x > 0) essayer(i - 1);
      if (x < cote - 1) essayer(i + 1);
      if (y > 0) essayer(i - cote);
      if (y < cote - 1) essayer(i + cote);
    }
  }
  if (remplace.size === 0) return;
  const avant = new Map<number, number>();
  for (const [r, v] of remplace) avant.set(r, sols[v]!);
  for (let i = 0; i < sols.length; i++) {
    const s = avant.get(racine[i]!);
    if (s !== undefined) sols[i] = s;
  }
}

// ───────────── Relief ─────────────

function etalerRelief(pays: Pays, eaux: Uint8Array): Uint8Array {
  const { cote, n, hauteur, lacs, rivieres } = pays;
  // 0 = l'eau la plus basse du pays, ou son point le plus bas s'il est sec.
  let bas = Infinity;
  if (pays.ocean) bas = NIVEAU_MER;
  for (const l of lacs) bas = Math.min(bas, l.niveau);
  for (const r of rivieres) bas = Math.min(bas, r.niveaux[r.niveaux.length - 1]!);
  if (bas === Infinity) for (let i = 0; i < hauteur.length; i++) bas = Math.min(bas, hauteur[i]!);
  const echelle = 255 / 1.05;
  const octet = (h: number): number => borner(Math.round((h - bas) * echelle), 0, 255);

  const relief = new Uint8Array(cote * cote);
  const ligne = new Float32Array(cote);
  for (let y = 0; y < cote; y++) {
    etirerLigne(hauteur, n, y, cote, ligne);
    for (let x = 0, i = y * cote; x < cote; x++, i++) relief[i] = octet(ligne[x]!);
  }
  // L'eau est plate : la mer et chaque lac à leur niveau, chaque case de rivière à celui du point du lit le plus proche.
  const proche = new Float32Array(rivieres.length > 0 ? cote * cote : 0).fill(1e9);
  for (const r of rivieres) {
    for (let k = 0; k < r.xs.length; k++) {
      const cx = r.xs[k]!;
      const cy = r.ys[k]!;
      const d = r.demis[k]!;
      const h = octet(r.niveaux[k]!);
      for (let y = Math.max(0, Math.floor(cy - d)); y <= Math.min(cote - 1, cy + d); y++) {
        for (let x = Math.max(0, Math.floor(cx - d)); x <= Math.min(cote - 1, cx + d); x++) {
          const i = y * cote + x;
          const ex = x + 0.5 - cx;
          const ey = y + 0.5 - cy;
          const e = ex * ex + ey * ey;
          if (eaux[i] !== O.riviere || e >= proche[i]!) continue;
          proche[i] = e;
          relief[i] = h;
        }
      }
    }
  }
  for (let y = 0, i = 0; y < cote; y++) {
    for (let x = 0; x < cote; x++, i++) {
      if (eaux[i] === O.ocean) relief[i] = octet(NIVEAU_MER);
      else if (eaux[i] === O.lac) relief[i] = octet(lacEn(lacs, x, y).niveau);
    }
  }
  return relief;
}

// ───────────── Essences et roches ─────────────

function choisirVarietes(
  alea: Alea, pays: Pays, champs: Champs, sols: Uint8Array, dEau: Uint16Array, grain: Float32Array, g: number, taille: TailleCarte,
): Uint8Array {
  const { cote, n, cretes, hauteur } = pays;
  const E = AMPLEUR[taille];
  const varietes = new Uint8Array(cote * cote);

  // Forêts : le pays est partagé en grands « bois » aux limites sinueuses ; chacun prend l'essence qui convient à son milieu.
  const maille = 72 * E;
  const cotes = Math.ceil(cote / maille) + 2;
  const bx = new Float32Array(cotes * cotes);
  const by = new Float32Array(cotes * cotes);
  const essence = new Uint8Array(cotes * cotes);
  const indice = (e: Essence): number => ESSENCES.indexOf(e);
  for (let j = 0, i = 0; j < cotes; j++) {
    for (let k = 0; k < cotes; k++, i++) {
      const x = (bx[i] = (k - 0.5 + 0.7 * (hasard(k, j, g + 40) - 0.5)) * maille);
      const y = (by[i] = (j - 0.5 + 0.7 * (hasard(k, j, g + 41) - 0.5)) * maille);
      const h = lireChamp(hauteur, n, x, y);
      const nord = 0.5 - y / cote;
      const px = borner(Math.floor(x), 0, cote - 1);
      const py = borner(Math.floor(y), 0, cote - 1);
      const eau = dEau[py * cote + px]! / 3;
      const mouille = lireChamp(champs.humide, n, x, y);
      let profondeur = Infinity;
      for (let a = 0; a < 8; a++) {
        const v = lireChamp(champs.foret, n, x + cosinus((a * TOUR) / 8) * 20 * E, y + sinus((a * TOUR) / 8) * 20 * E);
        profondeur = Math.min(profondeur, v);
      }
      const de = (q: number): number => hasard(k, j, g + 42 + q);
      const notes: Record<Essence, number> = {
        feuillus: 0.62 + 0.4 * de(0) - 1.1 * Math.max(0, h - 0.3),
        coniferes: 0.3 + 0.45 * de(1) + 1.8 * (h - 0.27) + 0.45 * nord,
        bouleaux: 0.32 + 0.45 * de(2) + 0.7 * marche(-0.3, 0.1, mouille) + 0.2 * (1 - marche(20, 60, eau)) - 1.2 * Math.max(0, h - 0.35),
        mixte: 0.5 + 0.4 * de(3),
        vieille_foret: profondeur > 0.08 && de(4) < 0.3 ? 2 : -1,
      };
      let choix: Essence = 'feuillus';
      for (const e of ESSENCES) if (notes[e] > notes[choix]) choix = e;
      essence[i] = indice(choix);
    }
  }

  // Montagnes : une roche par massif, parfois une seconde sur un de ses flancs.
  const tirerRoche = (sauf: number): number => {
    const poids: Record<Roche, number> = { granit: 0.33, calcaire: 0.3, ardoise: 0.2, gres_rouge: 0.17 };
    for (;;) {
      let r = alea.suivant();
      for (let i = 0; i < ROCHES.length; i++) {
        r -= poids[ROCHES[i]!];
        if (r < 0 && i !== sauf) return i;
        if (r < 0) break;
      }
    }
  };
  const massifs = cretes.map((c, rang) => {
    const premiere = tirerRoche(-1);
    const seconde = alea.chance(rang === 0 ? 0.55 : 0.2) ? tirerRoche(premiere) : premiere;
    const q = Math.floor(c.xs.length * alea.entre(0.35, 0.65));
    const a = c.xs.length - 1;
    const long = longueur(c.xs[a]! - c.xs[0]!, c.ys[a]! - c.ys[0]!) || 1;
    return { c, premiere, seconde, x: c.xs[q]!, y: c.ys[q]!, ux: (c.xs[a]! - c.xs[0]!) / long, uy: (c.ys[a]! - c.ys[0]!) / long };
  });
  const massifDe = new Uint8Array(n * n);
  for (let i = 0; i < massifDe.length; i++) {
    if (champs.montagne[i]! < -0.8) continue;
    let min = Infinity;
    massifs.forEach((m, k) => {
      const v = eloignement(m.c, (i % n) * PAS, Math.floor(i / n) * PAS);
      if (v < min) {
        min = v;
        massifDe[i] = k;
      }
    });
  }

  const ondeX = new Float32Array(n * n);
  const ondeY = new Float32Array(n * n);
  for (let i = 0; i < ondeX.length; i++) {
    const x = (i % n) * PAS;
    const y = Math.floor(i / n) * PAS;
    ondeX[i] = 15 * E * bruit(x / (37 * E), y / (37 * E), g + 50) + 8 * bruit(x / 17, y / 17, g + 52);
    ondeY[i] = 15 * E * bruit(x / (37 * E), y / (37 * E), g + 51) + 8 * bruit(x / 17, y / 17, g + 53);
  }
  const lx = new Float32Array(cote);
  const ly = new Float32Array(cote);
  for (let y = 0; y < cote; y++) {
    etirerLigne(ondeX, n, y, cote, lx);
    etirerLigne(ondeY, n, y, cote, ly);
    for (let x = 0, i = y * cote; x < cote; x++, i++) {
      const s = sols[i]!;
      if (s !== S.foret && s !== S.montagne) continue;
      const tx = x + lx[x]! + 5 * grain[i]!;
      const ty = y + ly[x]! - 5 * grain[i]!;
      if (s === S.montagne) {
        const m = massifs[massifDe[Math.round(borner(ty, 0, cote) / PAS) * n + Math.round(borner(tx, 0, cote) / PAS)]!]!;
        varietes[i] = (tx - m.x) * m.ux + (ty - m.y) * m.uy > 0 ? m.seconde : m.premiere;
        continue;
      }
      const k0 = Math.floor(tx / maille + 0.5);
      const j0 = Math.floor(ty / maille + 0.5);
      let min = Infinity;
      for (let j = Math.max(0, j0); j <= Math.min(cotes - 1, j0 + 1); j++) {
        for (let k = Math.max(0, k0); k <= Math.min(cotes - 1, k0 + 1); k++) {
          const b = j * cotes + k;
          const d = (tx - bx[b]!) * (tx - bx[b]!) + (ty - by[b]!) * (ty - by[b]!);
          if (d < min) {
            min = d;
            varietes[i] = essence[b]!;
          }
        }
      }
    }
  }
  return varietes;
}
