import type { Travail } from './roles';

/**
 * Le corps en mouvement. Une pose est une fonction pure d'une phase 0 → 1 qui rend un squelette de nombres,
 * rien d'autre : deux poses se mélangent donc nombre à nombre, et l'on passe de l'une à l'autre sans saut
 * (`melangerSquelettes`). Repère : x devant, y à droite, origine entre les pieds, ou au centre du siège une fois assis.
 */
export interface Squelette {
  /** Hanches. */
  hx: number; hy: number;
  /** Milieu des épaules et rotation du buste. */
  x: number; y: number; a: number;
  /** Tête : décalage depuis les épaules, et regard. */
  tx: number; ty: number; ta: number;
  /** Main gauche, main droite : position, hauteur (0 = sous le buste, 1 = au-dessus de la tête), écart du coude. */
  gx: number; gy: number; gh: number; gc: number;
  dx: number; dy: number; dh: number; dc: number;
  /** Pieds. */
  pgx: number; pgy: number; pga: number;
  pdx: number; pdy: number; pda: number;
  /** Genoux : décalage commun du milieu des jambes ; `ecart` les ouvre (tailleur). */
  kx: number; ky: number; ecart: number;
  /** Déplacement et rotation de tout le corps. */
  ox: number; oy: number; rot: number;
  /** 1 = allongé : l'ombre se couche. */
  couche: number;
  /** Souffle : le buste gonfle. */
  souffle: number;
  /** Outil au travail : point de prise, direction, longueur vue du dessus (négative = passé derrière), hauteur. */
  ux: number; uy: number; ua: number; uk: number; uh: number;
}

const REPOS: Readonly<Squelette> = {
  hx: -0.01, hy: 0, x: 0, y: 0, a: 0, tx: 0.03, ty: 0, ta: 0,
  gx: 0.07, gy: -0.25, gh: 0, gc: 0.03, dx: 0.07, dy: 0.25, dh: 0, dc: 0.03,
  pgx: 0.035, pgy: -0.085, pga: -0.15, pdx: 0.035, pdy: 0.085, pda: 0.15,
  kx: 0, ky: 0, ecart: 0, ox: 0, oy: 0, rot: 0, couche: 0, souffle: 0,
  ux: 0.2, uy: 0, ua: 0, uk: 1, uh: 0,
};

export type Pose =
  | 'debout' | 'attendre' | 'marcher' | 'courir' | 'retourner' | 'fatigue' | 'malade' | 'grelotter' | 'porter'
  | 'asseoir' | 'assis' | 'assis_sol' | 'manger' | 'manger_debout' | 'boire' | 'boire_outre' | 'boire_rive' | 'dormir' | 'dormir_lit' | 'laver' | 'chauffer' | 'prier'
  | Travail
  | 'parler' | 'ecouter' | 'saluer' | 'ordonner' | 'obeir' | 'donner' | 'recevoir' | 'main_gauche' | 'main_droite' | 'porter_a_deux'
  | 'marcher_gue' | 'marcher_glace' | 'enjamber'
  | 'grimper_echelle' | 'monter_piece' | 'couvrir_toit' | 'clouer_charpente' | 'tailler_pierre' | 'gacher_torchis' | 'maconner'
  | 'mener_bete' | 'labourer_araire' | 'monter_en_selle' | 'cavalier' | 'petrir' | 'servir'
  | 'pecher_ligne' | 'pecher_assis' | 'ferrer' | 'poser_collet' | 'relever_collet' | 'creuser_pelle' | 'remblayer' | 'arroser' | 'puiser_riviere'
  | 'guetter' | 'tirer_arc' | 'tourner_fronde' | 'tenir_epieu'
  | 'ouvrir_coffre' | 'puiser' | 'pousser' | 'tenir_etal' | 'ouvrir_porte' | 'lire';

export interface FichePose {
  nom: string;
  /** Durée d'un cycle, en secondes ; pour un geste `unique`, durée du geste. */
  duree: number;
  /** Geste joué une seule fois de 0 à 1, au lieu d'un cycle. */
  unique?: boolean;
  /** Ce que la personne garde de ses attributs : tout, ce qu'elle a sur le dos et à la ceinture, ou rien. */
  garde: 'tout' | 'dos' | 'rien';
  /** Avance à faire en un cycle (m, taille 1), pour que les pieds ne glissent pas. */
  avance?: number;
}

export const POSES: Readonly<Record<Pose, FichePose>> = {
  debout: { nom: 'Debout', duree: 3.6, garde: 'tout' },
  attendre: { nom: 'Attendre', duree: 7, garde: 'dos' },
  marcher: { nom: 'Marcher', duree: 1.1, garde: 'tout', avance: 1.3 },
  marcher_gue: { nom: 'Passer à gué', duree: 1.9, garde: 'tout', avance: 0.85 },
  marcher_glace: { nom: 'Marcher sur la glace', duree: 1.7, garde: 'tout', avance: 0.62 },
  enjamber: { nom: 'Enjamber une clôture', duree: 2.4, garde: 'tout', unique: true },
  courir: { nom: 'Courir', duree: 0.72, garde: 'dos', avance: 2 },
  retourner: { nom: 'Se retourner', duree: 0.8, garde: 'tout', unique: true },
  fatigue: { nom: 'Fatigué', duree: 2, garde: 'dos', avance: 0.85 },
  malade: { nom: 'Malade', duree: 3, garde: 'rien' },
  grelotter: { nom: 'Grelotter', duree: 2, garde: 'rien' },
  porter: { nom: 'Porter', duree: 1.3, garde: 'tout', avance: 1.2 },
  asseoir: { nom: "S'asseoir", duree: 1.1, garde: 'rien', unique: true },
  assis: { nom: 'Assis', duree: 4, garde: 'rien' },
  assis_sol: { nom: 'Assis par terre', duree: 4, garde: 'rien' },
  manger: { nom: 'Manger à table', duree: 2.6, garde: 'rien' },
  manger_debout: { nom: 'Manger debout', duree: 2.6, garde: 'dos' },
  boire: { nom: 'Boire', duree: 3, garde: 'dos' },
  boire_outre: { nom: "Boire à l'outre", duree: 3.4, garde: 'dos' },
  boire_rive: { nom: "Boire au bord de l'eau", duree: 3.2, garde: 'dos' },
  dormir: { nom: 'Dormir au sol', duree: 4.5, garde: 'rien' },
  dormir_lit: { nom: 'Dormir au lit', duree: 4.5, garde: 'rien' },
  laver: { nom: 'Se laver', duree: 2.2, garde: 'rien' },
  chauffer: { nom: 'Se chauffer', duree: 2.4, garde: 'rien' },
  prier: { nom: 'Prier', duree: 5, garde: 'rien' },
  bucheronner: { nom: 'Bûcheronner', duree: 1.7, garde: 'rien' },
  piocher: { nom: 'Piocher', duree: 1.6, garde: 'rien' },
  becher: { nom: 'Bêcher', duree: 2.4, garde: 'rien' },
  faucher: { nom: 'Faucher', duree: 1.9, garde: 'rien' },
  marteler: { nom: 'Marteler', duree: 0.8, garde: 'rien' },
  semer: { nom: 'Semer', duree: 1.8, garde: 'rien', avance: 1 },
  cueillir: { nom: 'Ramasser', duree: 2.4, garde: 'dos' },
  cuisiner: { nom: "Cuisiner à l'âtre", duree: 2, garde: 'rien' },
  scier: { nom: 'Scier', duree: 1.1, garde: 'rien' },
  traire: { nom: 'Traire', duree: 1.2, garde: 'rien' },
  tisser: { nom: 'Tisser', duree: 1.8, garde: 'rien' },
  jouer: { nom: 'Jouer du luth', duree: 1, garde: 'rien' },
  parler: { nom: 'Parler', duree: 2.8, garde: 'dos' },
  ecouter: { nom: 'Écouter', duree: 3.2, garde: 'dos' },
  saluer: { nom: 'Saluer', duree: 1.2, garde: 'dos' },
  ordonner: { nom: 'Donner un ordre', duree: 2.4, garde: 'dos' },
  obeir: { nom: 'Recevoir un ordre', duree: 2.4, garde: 'dos' },
  donner: { nom: 'Donner', duree: 2, garde: 'dos', unique: true },
  recevoir: { nom: 'Recevoir', duree: 2, garde: 'dos', unique: true },
  main_gauche: { nom: 'Main dans la main (gauche)', duree: 1.3, garde: 'dos', avance: 1 },
  main_droite: { nom: 'Main dans la main (droite)', duree: 1.3, garde: 'dos', avance: 1 },
  porter_a_deux: { nom: 'Porter à deux', duree: 1.3, garde: 'rien', avance: 1.1 },
  grimper_echelle: { nom: "Grimper à l'échelle", duree: 1.6, garde: 'dos' },
  monter_piece: { nom: 'Monter une pièce', duree: 2.2, garde: 'dos' },
  couvrir_toit: { nom: 'Couvrir le toit', duree: 3.4, garde: 'rien' },
  clouer_charpente: { nom: 'Clouer la charpente', duree: 0.95, garde: 'rien' },
  tailler_pierre: { nom: 'Tailler la pierre', duree: 0.85, garde: 'rien' },
  gacher_torchis: { nom: 'Gâcher le torchis', duree: 1.8, garde: 'rien' },
  maconner: { nom: 'Maçonner', duree: 2.8, garde: 'rien' },
  mener_bete: { nom: 'Mener une bête', duree: 1.15, garde: 'dos', avance: 1.2 },
  labourer_araire: { nom: "Labourer à l'araire", duree: 1.5, garde: 'rien', avance: 0.95 },
  monter_en_selle: { nom: 'Monter en selle', duree: 2, garde: 'dos', unique: true },
  cavalier: { nom: 'En selle', duree: 1.1, garde: 'dos' },
  petrir: { nom: 'Pétrir', duree: 1.5, garde: 'rien' },
  servir: { nom: 'Servir', duree: 1.2, garde: 'dos', avance: 1.15 },
  pecher_ligne: { nom: 'Pêcher à la ligne', duree: 5, garde: 'rien' },
  pecher_assis: { nom: 'Pêcher, assis sur la berge', duree: 5, garde: 'rien' },
  ferrer: { nom: 'Ferrer', duree: 1.5, garde: 'rien', unique: true },
  poser_collet: { nom: 'Poser un collet', duree: 3.4, garde: 'dos' },
  relever_collet: { nom: 'Relever un collet', duree: 2.8, garde: 'dos' },
  creuser_pelle: { nom: 'Creuser à la pelle', duree: 2.6, garde: 'rien' },
  remblayer: { nom: 'Remblayer', duree: 2.8, garde: 'rien' },
  arroser: { nom: 'Arroser', duree: 2, garde: 'rien', avance: 0.7 },
  puiser_riviere: { nom: 'Remplir un seau', duree: 3, garde: 'rien' },
  ouvrir_coffre: { nom: 'Ouvrir un coffre', duree: 1.4, garde: 'dos', unique: true },
  puiser: { nom: "Puiser de l'eau", duree: 1.6, garde: 'rien' },
  pousser: { nom: 'Pousser', duree: 1.3, garde: 'rien', avance: 1.05 },
  tenir_etal: { nom: 'Tenir un étal', duree: 4, garde: 'rien' },
  ouvrir_porte: { nom: 'Ouvrir une porte', duree: 1.2, garde: 'dos', unique: true },
  lire: { nom: 'Lire le babillard', duree: 4, garde: 'dos' },
  guetter: { nom: 'Guetter, accroupi', duree: 6, garde: 'dos' },
  tirer_arc: { nom: 'Tirer à l’arc', duree: 5, garde: 'dos' },
  tourner_fronde: { nom: 'Tourner la fronde', duree: 3.2, garde: 'rien' },
  tenir_epieu: { nom: 'Tenir l’épieu', duree: 4, garde: 'dos' },
};
export const IDS_POSES = Object.keys(POSES) as Pose[];

const TOUR = Math.PI * 2;
const lisse = (a: number, b: number, t: number): number => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
/** Aller puis retour : 0 → 1 entre a et b, 1 → 0 entre c et d. */
const cloche = (a: number, b: number, c: number, d: number, t: number): number => lisse(a, b, t) * (1 - lisse(c, d, t));

function pas(s: Squelette, t: number, e: number, bras: number): void {
  const o = Math.sin(TOUR * t);
  s.pgx = 0.03 + e * o;
  s.pdx = 0.03 - e * o;
  s.gx = 0.06 - bras * o;
  s.dx = 0.06 + bras * o;
  s.a = -0.5 * e * o;
  s.ta = -s.a * 0.8;
  s.y = s.hy = 0.012 * Math.cos(TOUR * t);
}

/** Mètres du monde parcourus pendant tout le geste d'enjamber, la clôture au milieu. */
export const FRANCHISSEMENT = 1.5;
/**
 * Phase de la pose `enjamber`, d'après le chemin déjà fait au-delà de la clôture (m, négatif avant elle). Pendant
 * le geste, la personne continue d'avancer ; ses pieds posés, eux, ne bougent pas par rapport à la clôture.
 * `taille` : celle de l'apparence ; un enfant fait le même geste sur un trajet plus court.
 */
export const phaseEnjamber = (depasse: number, taille = 1): number => Math.max(0, Math.min(1, 0.5 + depasse / (FRANCHISSEMENT * taille)));

/** Frappe : lever lentement, abattre vite, un temps d'arrêt. Rend l'élévation du manche, en radians. */
const frappe = (t: number, haut: number): number => haut * lisse(0.02, 0.45, t) * (1 - lisse(0.5, 0.62, t));

/** Le manche va de la prise vers le fer ; les deux mains le tiennent. `e` : 0 = droit devant, > π/2 = passé derrière la tête. */
function manche(s: Squelette, e: number, x: number, y: number, a: number, ecart: number): void {
  s.ux = x;
  s.uy = y;
  s.ua = a;
  s.uk = Math.cos(e);
  s.uh = lisse(0.5, 1, e);
  const c = Math.cos(a);
  const n = Math.sin(a);
  s.dx = x + 0.02 * c;
  s.dy = y + 0.02 * n;
  s.gx = x + ecart * c * s.uk;
  s.gy = y + ecart * n * s.uk;
  s.gh = s.dh = s.uh;
  s.gc = s.dc = 0.07;
}

/** Sur l'échelle, face au mur (+x) : main et pied opposés montent ensemble, d'un barreau. */
function grimpe(s: Squelette, t: number, o: number): void {
  s.hx = -0.07;
  s.x = 0.04;
  s.tx = 0.03;
  s.gx = 0.31 + 0.06 * o;
  s.dx = 0.31 - 0.06 * o;
  s.gy = -0.13;
  s.dy = 0.13;
  s.gc = s.dc = 0.06;
  // Le pied qui monte se rapproche du mur ; l'autre dépasse derrière.
  s.pgx = -0.08 - 0.11 * o;
  s.pdx = -0.08 + 0.11 * o;
  s.pgy = -0.13;
  s.pdy = 0.13;
  s.kx = 0.05;
  s.ecart = 0.05;
  s.a = 0.1 * o;
  s.ta = -0.1 * o;
  s.y = s.hy = 0.018 * Math.cos(TOUR * t);
}

/** À cheval : les cuisses serrent la bête, les pieds pendent dans les étriers. */
function enSelle(s: Squelette): void {
  s.hx = -0.05;
  s.x = -0.01;
  s.tx = 0.035;
  s.pgx = s.pdx = 0.09;
  s.pgy = -0.36;
  s.pdy = 0.36;
  s.pga = -0.12;
  s.pda = 0.12;
  s.kx = 0.13;
  s.ecart = 0.09;
  s.gx = s.dx = 0.25;
  s.gy = -0.055;
  s.dy = 0.055;
  s.gc = s.dc = 0.1;
}

/** La gaule en main : `ux`, `uy`, `ua` la situent, `uk` dit sa longueur vue du dessus. La gauche la tient plus haut. */
function gaule(s: Squelette, x: number, y: number, a: number, k: number): void {
  s.ux = s.dx = x;
  s.uy = s.dy = y;
  s.ua = a;
  s.uk = k;
  s.gx = x + 0.13 * Math.cos(a);
  s.gy = y + 0.13 * Math.sin(a) - 0.015;
  s.gc = s.dc = 0.08;
}
/** Le petit coup de poignet du pêcheur qui attend : deux tressaillements par cycle. */
const poignet = (t: number): number => cloche(0.3, 0.33, 0.35, 0.4, t) + 0.7 * cloche(0.44, 0.47, 0.49, 0.54, t);

/** Accroupi, les mains au ras du sol. */
function accroupi(s: Squelette): void {
  s.hx = -0.13;
  s.x = 0.09;
  s.tx = 0.095;
  s.pgx = 0.02;
  s.pdx = -0.05;
  s.pgy = -0.14;
  s.pdy = 0.14;
  s.kx = 0.12;
  s.ecart = 0.06;
}

function assise(s: Squelette): void {
  s.hx = -0.04;
  s.x = 0;
  s.pgx = s.pdx = 0.36;
  s.pgy = -0.1;
  s.pdy = 0.1;
  s.kx = 0.08;
  s.gx = s.dx = 0.2;
  s.gy = -0.13;
  s.dy = 0.13;
  s.gc = s.dc = 0.07;
}

const GESTES: Readonly<Record<Pose, (s: Squelette, t: number, o: number) => void>> = {
  debout(s, _t, o) {
    s.gx += 0.006 * o;
    s.dx += 0.006 * o;
  },
  attendre(s, t, o) {
    // Mains au dos, le regard va d'un côté puis de l'autre.
    s.gx = s.dx = -0.15;
    s.gy = -0.03;
    s.dy = 0.04;
    // Bien droit, coudes écartés, d'une jambe sur l'autre.
    s.gc = s.dc = 0.15;
    s.y = 0.025 * o;
    s.ta = 0.75 * Math.sin(TOUR * t + 0.6) * Math.abs(o);
    s.pdx = 0.1;
    s.pdy = 0.12;
    s.pda = 0.4;
  },
  marcher: (s, t) => pas(s, t, 0.19, 0.14),
  marcher_gue(s, t) {
    // De l'eau jusqu'aux genoux : pas courts, buste qui force, bras relevés pour rester au sec.
    pas(s, t, 0.125, 0.05);
    s.hx = -0.04;
    s.x = 0.035;
    s.tx = 0.045;
    s.gy = -0.3;
    s.dy = 0.3;
    s.gx += 0.07;
    s.dx += 0.07;
    s.gc = s.dc = 0.08;
    s.pgy = -0.1;
    s.pdy = 0.1;
    s.y = s.hy = 0.022 * Math.cos(TOUR * t);
  },
  marcher_glace(s, t) {
    // Petits pas à plat, pieds écartés en canard, bras en balancier.
    pas(s, t, 0.085, 0.03);
    const v = Math.sin(TOUR * t + 0.9);
    s.pgy = -0.125;
    s.pdy = 0.125;
    s.pga = -0.45;
    s.pda = 0.45;
    s.gx = 0.04 - 0.05 * v;
    s.dx = 0.04 + 0.05 * v;
    s.gy = -0.385 + 0.025 * v;
    s.dy = 0.385 + 0.025 * v;
    s.gc = s.dc = 0.025;
    s.hx = -0.035;
    s.x = 0.015;
    s.tx = 0.055;
    s.y = 0.022 * v;
    s.a = 0.07 * v;
    s.ta = -0.07 * v;
  },
  enjamber(s, t) {
    // Tout est calculé dans le repère de la clôture (x = 0), puis ramené à celui du corps, qui avance sans s'arrêter.
    const corps = (t - 0.5) * (FRANCHISSEMENT / 1.25);
    const passeD = lisse(0.18, 0.46, t);
    const passeG = lisse(0.54, 0.82, t);
    // Le pied gauche s'approche, la jambe droite passe, la gauche suit, puis le pied droit reprend la marche.
    s.pgx = -0.57 + 0.29 * lisse(0, 0.16, t) + 0.9 * passeG - corps;
    s.pdx = -0.57 + 0.87 * passeD + 0.32 * lisse(0.85, 1, t) - corps;
    const leveD = Math.sin(Math.PI * passeD);
    const leveG = Math.sin(Math.PI * passeG);
    s.pdy += 0.25 * leveD;
    s.pgy -= 0.25 * leveG;
    s.pda += 0.5 * leveD;
    s.pga -= 0.5 * leveG;
    // Les mains prennent appui sur la lisse : la droite la lâche une fois la première jambe passée.
    const appuiD = cloche(0.03, 0.16, 0.46, 0.6, t);
    const appuiG = cloche(0.03, 0.16, 0.62, 0.78, t);
    const lisseX = -corps;
    s.dx += (lisseX - s.dx) * appuiD;
    s.gx += (lisseX - s.gx) * appuiG;
    s.dy += (0.2 - s.dy) * appuiD;
    s.gy += (-0.2 - s.gy) * appuiG;
    const penche = cloche(0.03, 0.2, 0.5, 0.75, t);
    s.hx = -0.01 - 0.09 * penche;
    s.x = 0.065 * penche;
    s.tx = 0.03 + 0.045 * penche;
    s.a = -0.16 * leveD + 0.22 * leveG;
    s.ta = -0.6 * s.a;
    s.y = s.hy = -0.03 * leveD + 0.03 * leveG;
  },
  grimper_echelle: (s, t, o) => grimpe(s, t, o),
  monter_piece(s, t, o) {
    // La gauche seule va d'un barreau à l'autre ; la droite tient la charge (voir `dessin.ts`).
    grimpe(s, t, o);
    s.gx = 0.33 + 0.05 * o;
    s.gy = -0.09;
    s.a = 0.05 * o - 0.08;
    s.tx = 0.04;
  },
  couvrir_toit(s, t) {
    // À genoux, le faîte devant : poser la botte, la lier, la tasser du plat de la main.
    const pose = lisse(0, 0.28, t) * (1 - lisse(0.94, 1, t));
    const lie = cloche(0.3, 0.36, 0.66, 0.72, t);
    const tasse = cloche(0.72, 0.76, 0.94, 0.99, t) * (0.5 + 0.5 * Math.sin(TOUR * t * 13));
    s.hx = -0.13;
    s.x = 0.05 + 0.03 * pose;
    s.tx = 0.085;
    s.pgx = s.pdx = -0.33;
    s.pga = Math.PI - 0.15;
    s.pda = Math.PI + 0.15;
    s.kx = 0.15;
    s.ecart = 0.04;
    s.gx = 0.27 + 0.12 * pose;
    s.gy = -0.14 + 0.03 * lie;
    s.dx = 0.27 + 0.12 * pose + 0.05 * lie * Math.cos(TOUR * t * 5) - 0.05 * tasse;
    s.dy = 0.14 - 0.08 * lie * (0.6 + 0.4 * Math.sin(TOUR * t * 5));
    s.gc = s.dc = 0.06;
    s.a = 0.05 * lie;
  },
  clouer_charpente(s, t) {
    // Assis à cheval sur la poutre, une jambe de chaque côté.
    const e = frappe(t, 1.5);
    const k = lisse(0, 1.4, e);
    manche(s, e, 0.27 - 0.13 * k, 0.09 + 0.05 * k, -0.35, 0);
    s.uh = s.dh = 0.75 * lisse(0.5, 1, e);
    s.gh = 0;
    s.gx = 0.38;
    s.gy = -0.09;
    s.gc = 0.05;
    s.hx = -0.1;
    s.x = 0.06 - 0.02 * k;
    s.tx = 0.06;
    s.a = 0.1 * k;
    s.pgx = -0.02;
    s.pdx = 0.03;
    s.pgy = -0.3;
    s.pdy = 0.3;
    s.pga = -0.35;
    s.pda = 0.35;
    s.kx = 0.13;
    s.ecart = 0.06;
  },
  tailler_pierre(s, t) {
    // Le ciseau dans la gauche, le maillet dans la droite : de petits coups serrés.
    const e = frappe(t, 1.25);
    const k = lisse(0, 1.2, e);
    manche(s, e, 0.27 - 0.1 * k, 0.12 + 0.04 * k, -0.45, 0);
    s.uh = s.dh = 0;
    s.gh = 0;
    s.gx = 0.37;
    s.gy = -0.05;
    s.gc = 0.08;
    s.hx = -0.09;
    s.x = 0.06 - 0.01 * k;
    s.tx = 0.07;
    s.ta = -0.12;
    s.pgx = 0.1;
    s.pdx = -0.07;
    s.pgy = -0.13;
    s.pdy = 0.13;
  },
  gacher_torchis(s, t, o) {
    // La bêche va et vient dans la boue et la paille, et tourne un peu.
    manche(s, 0, 0.17 + 0.05 * o, 0.09, -0.16 + 0.2 * Math.cos(TOUR * t), 0.22);
    s.uk = 0.68;
    s.hx = -0.09;
    s.x = 0.05 + 0.03 * o;
    s.tx = 0.06;
    s.a = 0.1 * Math.cos(TOUR * t);
    s.pgx = 0.13;
    s.pdx = -0.1;
    s.pgy = -0.14;
    s.pdy = 0.14;
  },
  maconner(s, t) {
    // Étaler le mortier à la truelle, puis poser la pierre et l'ajuster.
    const etale = cloche(0.02, 0.1, 0.4, 0.48, t);
    const pose = cloche(0.48, 0.6, 0.86, 0.98, t);
    s.hx = -0.09;
    s.x = 0.04 + 0.03 * pose;
    s.tx = 0.07;
    s.pgx = 0.08;
    s.pgy = -0.12;
    s.pdy = 0.12;
    s.dx = 0.26 + 0.12 * etale + 0.04 * pose;
    s.dy = 0.17 - (0.09 + 0.12 * Math.sin(TOUR * 3 * t)) * etale;
    s.dc = 0.07;
    s.gx = 0.2 + 0.2 * pose;
    s.gy = -0.24 + 0.18 * pose;
    s.gc = 0.07;
    s.a = 0.1 * pose - 0.08 * etale;
  },
  mener_bete(s, t) {
    // La main droite, en arrière, tient la longe ; un coup d'œil à la bête de temps en temps.
    pas(s, t, 0.17, 0.12);
    s.dx = -0.1 + 0.015 * Math.sin(TOUR * t);
    s.dy = 0.3;
    s.dc = 0.05;
    s.a += 0.1;
    s.x = 0.02;
  },
  labourer_araire(s, t, o) {
    // Penché sur les mancherons, qui tirent d'un côté puis de l'autre.
    pas(s, t, 0.15, 0);
    s.hx = -0.13;
    s.x = 0.06;
    s.tx = 0.07;
    s.a = 0.06 * o;
    s.ta = 0;
    s.gx = 0.38 + 0.012 * o;
    s.dx = 0.38 - 0.012 * o;
    s.gy = -0.17;
    s.dy = 0.17;
    s.gc = s.dc = 0.03;
    s.pgy = -0.11;
    s.pdy = 0.11;
  },
  monter_en_selle(s, t) {
    // Debout au flanc gauche de la bête, face à elle ; à la fin, en selle, face à sa tête.
    const k = lisse(0.3, 0.86, t);
    const appui = cloche(0.02, 0.2, 0.6, 0.86, t);
    const b: Squelette = { ...REPOS };
    enSelle(b);
    for (const c of Object.keys(b) as (keyof Squelette)[]) if (c !== 'souffle') s[c] += (b[c] - s[c]) * k;
    // Les mains au pommeau, le pied gauche à l'étrier, puis la jambe droite passe par-dessus la croupe.
    s.gx += (0.34 - s.gx) * appui;
    s.dx += (0.32 - s.dx) * appui;
    s.gy += (-0.1 - s.gy) * appui;
    s.dy += (0.12 - s.dy) * appui;
    const etrier = cloche(0.12, 0.28, 0.34, 0.6, t);
    s.pgx += 0.2 * etrier;
    const passe = Math.sin(Math.PI * lisse(0.34, 0.84, t));
    s.pdx -= 0.42 * passe;
    s.pdy += 0.1 * passe;
    s.x += 0.06 * Math.sin(Math.PI * k);
    s.rot = (Math.PI / 2) * (1 - k);
    // Le déplacement se compte dans le repère déjà tourné : du flanc (0,415 à gauche) au milieu du dos.
    const flanc = 0.415 * (1 - lisse(0.26, 0.74, t));
    s.ox = -flanc * Math.sin(s.rot);
    s.oy = -flanc * Math.cos(s.rot);
  },
  cavalier(s, t, o) {
    // Le corps suit le pas de la bête : deux petits élans par cycle.
    enSelle(s);
    const v = Math.sin(TOUR * 2 * t);
    s.x += 0.012 * v;
    s.tx += 0.006 * v;
    s.gx += 0.012 * v;
    s.dx += 0.012 * v;
    s.y = 0.01 * o;
    s.a = 0.025 * o;
  },
  petrir(s, t, o) {
    // Pousser de tout son poids, replier, recommencer.
    s.hx = -0.1;
    s.x = 0.045 + 0.035 * o;
    s.tx = 0.06;
    s.gx = 0.35 + 0.065 * o;
    s.dx = 0.35 + 0.065 * o;
    s.gy = -0.065 - 0.02 * Math.cos(TOUR * t);
    s.dy = 0.065 + 0.02 * Math.cos(TOUR * t);
    s.gc = s.dc = 0.08;
    s.pgx = 0.09;
    s.pdx = -0.04;
    s.pgy = -0.11;
    s.pdy = 0.11;
  },
  servir(s, t) {
    // Bien droit, le plat devant soi, à petits pas égaux.
    pas(s, t, 0.15, 0);
    s.x = -0.01;
    s.tx = 0.02;
    s.a *= 0.4;
    s.ta = 0;
  },
  pecher_ligne(s, t, o) {
    const p = poignet(t);
    gaule(s, 0.23 - 0.02 * p, 0.07, -0.1 + 0.04 * o - 0.05 * p, 1 - 0.07 * p);
    s.x = 0.012 * o * 0.5;
    s.tx = 0.045;
    s.pgx = 0.09;
    s.pdx = -0.02;
    s.ta = 0.1 * o;
  },
  pecher_assis(s, t, o) {
    assise(s);
    const p = poignet(t);
    gaule(s, 0.23 - 0.02 * p, 0.07, -0.1 + 0.04 * o - 0.05 * p, 1 - 0.07 * p);
    s.pgx = 0.3;
    s.pdx = 0.34;
    s.pgy = -0.13;
    s.ecart = 0.06;
    s.tx = 0.045;
  },
  ferrer(s, t) {
    // Un temps d'arrêt, la gaule se dresse d'un coup, puis la main gauche cueille le poisson.
    const leve = lisse(0.18, 0.36, t);
    const prend = lisse(0.62, 0.92, t);
    gaule(s, 0.23 - 0.09 * leve, 0.07 + 0.06 * leve, -0.1 + 0.32 * leve, 1 - 0.62 * leve);
    s.hx = -0.01 + 0.03 * leve;
    s.x = -0.05 * leve + 0.05 * prend;
    s.a = 0.2 * leve;
    s.tx = 0.045 - 0.02 * leve;
    s.pgx = 0.09;
    s.pdx = -0.02 - 0.07 * leve;
    s.gx += (0.33 - s.gx) * prend;
    s.gy += (-0.12 - s.gy) * prend;
    s.ta = -0.35 * prend;
  },
  poser_collet(s, t) {
    // Les mains s'écartent en tendant le nœud entre les deux piquets, puis le règlent du bout des doigts.
    accroupi(s);
    const tend = lisse(0.05, 0.5, t) * (1 - lisse(0.92, 1, t));
    const regle = 0.012 * Math.sin(TOUR * 6 * t) * cloche(0.52, 0.58, 0.84, 0.9, t);
    s.x = 0.06;
    s.gx = 0.49 + regle;
    s.dx = 0.49 - regle;
    s.gy = -0.045 - 0.085 * tend;
    s.dy = 0.045 + 0.085 * tend;
    s.gc = s.dc = 0.06;
  },
  relever_collet(s, t) {
    // Une main tient la bête, l'autre défait le lien à petits gestes.
    accroupi(s);
    const defait = cloche(0.08, 0.18, 0.72, 0.85, t);
    s.x = 0.06;
    s.gx = 0.47;
    s.gy = -0.13;
    s.dx = 0.49 + 0.03 * defait * Math.sin(TOUR * 4 * t);
    s.dy = 0.12 - 0.05 * defait + 0.03 * defait * Math.cos(TOUR * 4 * t);
    s.gc = s.dc = 0.06;
    s.ta = 0.15;
  },
  guetter(s, t) {
    // Accroupi dans l'herbe, il ne bouge que la tête, lentement.
    accroupi(s);
    s.x = 0.05;
    s.gx = 0.2;
    s.gy = -0.12;
    s.dx = 0.24;
    s.dy = 0.13;
    s.gc = s.dc = 0.08;
    s.ta = 0.5 * Math.sin(TOUR * t) * Math.abs(Math.sin(TOUR * t));
  },
  tirer_arc(s, t) {
    // De côté : la gauche tient l'arc devant lui, la droite tire la corde à la joue, tient, et lâche d'un coup.
    const tire = lisse(0.12, 0.45, t) * (1 - lisse(0.72, 0.76, t));
    s.a = 0.75;
    s.ta = -0.7;
    s.pgx = 0.13;
    s.pgy = -0.06;
    s.pdx = -0.13;
    s.pdy = 0.1;
    s.gx = 0.4;
    s.gy = -0.02;
    s.dx = 0.31 - 0.24 * tire;
    s.dy = -0.005 + 0.05 * tire;
    s.gc = 0;
    s.dc = 0.14;
  },
  tourner_fronde(s, t) {
    // Trois tours au-dessus de la tête, puis le bras part devant.
    const lance = cloche(0.7, 0.78, 0.86, 1, t);
    const u = TOUR * 3 * Math.min(0.72, t) / 0.72;
    s.dx = 0.07 + 0.06 * Math.cos(u) + 0.32 * lance;
    s.dy = 0.27 + 0.05 * Math.sin(u) - 0.16 * lance;
    s.dh = 1;
    s.dc = 0.05;
    s.a = 0.2 - 0.42 * lance;
    s.ta = -0.15;
    s.gx = 0.22;
    s.gy = -0.2;
    s.pgx = 0.1;
    s.pdx = -0.09;
  },
  tenir_epieu(s, t, o) {
    // Bien campé, le talon de l'épieu calé sous le bras, la pointe basse vers la bête.
    s.pgx = 0.15;
    s.pdx = -0.13;
    s.pgy = -0.12;
    s.pdy = 0.14;
    s.x = 0.03 + 0.008 * o;
    s.hx = -0.03;
    s.ux = 0.17 + 0.012 * o;
    s.uy = 0.1;
    s.ua = -0.12 + 0.05 * Math.sin(TOUR * t);
    s.uk = 1;
    s.dx = s.ux;
    s.dy = s.uy;
    s.gx = s.ux + 0.2;
    s.gy = s.uy - 0.035;
    s.gc = s.dc = 0.07;
  },
  creuser_pelle(s, t) {
    // Planter du pied, faire levier, puis jeter la terre loin sur la gauche.
    const plante = cloche(0.02, 0.16, 0.26, 0.38, t);
    const jette = cloche(0.42, 0.58, 0.68, 0.96, t);
    s.hx = -0.12 + 0.05 * jette;
    s.x = 0.07 + 0.04 * plante - 0.04 * jette;
    s.tx = 0.07;
    s.a = -0.75 * jette;
    s.ta = -0.3 * jette;
    s.pgx = 0.1 + 0.16 * plante;
    s.pgy = -0.12 + 0.07 * plante;
    s.pdx = -0.08;
    s.pdy = 0.14;
    manche(s, 0, 0.15 + 0.06 * plante - 0.05 * jette, 0.11 - 0.13 * jette, -0.2 - 1.45 * jette, 0.23);
    s.uk = 0.77 - 0.27 * plante + 0.05 * jette;
  },
  remblayer(s, t) {
    // Pousser le tas devant soi, puis tasser à plat, trois fois.
    const pousse = cloche(0.02, 0.32, 0.42, 0.56, t);
    const tasse = cloche(0.56, 0.6, 0.92, 0.98, t) * (0.5 - 0.5 * Math.cos(TOUR * 8 * t));
    s.hx = -0.13;
    s.x = 0.04 + 0.06 * pousse;
    s.tx = 0.07;
    s.pgx = 0.05 + 0.1 * pousse;
    s.pdx = -0.1;
    s.pgy = -0.13;
    s.pdy = 0.13;
    manche(s, 0, 0.105 + 0.07 * pousse - 0.03 * tasse, 0.1, -0.17, 0.22);
    s.uk = 0.7 + 0.05 * pousse - 0.14 * tasse;
  },
  arroser(s, t, o) {
    // Le seau penché à deux mains, à petits pas le long du rang.
    pas(s, t, 0.09, 0);
    s.hx = -0.07;
    s.x = 0.04;
    s.tx = 0.06;
    s.a = 0.12 + 0.03 * o;
    s.gx = 0.27;
    s.gy = -0.02 + 0.015 * o;
    s.dx = 0.23;
    s.dy = 0.23 + 0.015 * o;
    s.gc = s.dc = 0.06;
  },
  puiser_riviere(s, t) {
    // Un genou près de l'eau : plonger le seau, le laisser s'emplir, le remonter.
    accroupi(s);
    const plonge = cloche(0.05, 0.28, 0.58, 0.8, t);
    s.x = 0.05 + 0.06 * plonge;
    s.gx = 0.29 + 0.17 * plonge;
    s.dx = 0.29 + 0.17 * plonge;
    s.gy = -0.1;
    s.dy = 0.1;
    s.gc = s.dc = 0.05;
  },
  courir(s, t) {
    pas(s, t, 0.29, 0.2);
    s.hx = -0.06;
    s.x = 0.06;
    s.tx = 0.05;
    s.gy = -0.22;
    s.dy = 0.22;
    s.gc = s.dc = 0.09;
    s.gx += 0.06;
    s.dx += 0.06;
  },
  retourner(s, t) {
    const v = Math.sin(Math.PI * t);
    s.rot = Math.PI * lisse(0.05, 0.95, t);
    s.ta = 0.85 * Math.sin(Math.PI * Math.min(1, t * 1.25));
    s.a = 0.35 * v;
    s.pgx = 0.035 + 0.12 * v;
    s.pdx = 0.035 - 0.12 * v;
    s.pga += 0.7 * v;
    s.pda += 0.4 * v;
    s.gx -= 0.1 * v;
    s.dx += 0.1 * v;
  },
  fatigue(s, t) {
    pas(s, t, 0.1, 0.05);
    // Plié en deux, tête basse, les bras qui pendent loin devant.
    s.hx = -0.17;
    s.x = 0.09;
    s.tx = 0.12;
    s.gx += 0.25;
    s.dx += 0.25;
    s.gy = -0.17;
    s.dy = 0.17;
    s.gc = s.dc = 0.02;
    s.y += 0.02 * Math.sin(TOUR * t);
  },
  malade(s, t, o) {
    // Une main au ventre, l'autre à la bouche ; une quinte de toux le secoue.
    const toux = cloche(0.6, 0.65, 0.8, 0.88, t) * (0.6 + 0.4 * Math.sin(t * 95));
    s.hx = -0.08;
    s.x = 0.04 + 0.05 * toux;
    // Il chancelle.
    s.y = 0.045 * o;
    s.a = 0.12 * o;
    s.tx = 0.08 + 0.03 * toux;
    s.ta = 0.45 + 0.15 * o;
    s.gx = 0.17;
    s.gy = 0.06;
    s.gc = 0.09;
    s.dx = 0.24 + 0.05 * toux;
    s.dy = 0.04;
    s.dc = 0.1;
  },
  grelotter(s, t) {
    const v = Math.sin(TOUR * 9 * t);
    s.x = 0.02;
    s.y = 0.006 * v;
    s.tx = 0.045;
    s.ty = 0.004 * v;
    s.gx = 0.14;
    s.gy = 0.13 + 0.008 * v;
    s.gc = 0.05;
    s.dx = 0.16;
    s.dy = -0.12 + 0.008 * v;
    s.dc = 0.06;
    s.pgx = s.pdx = 0.02;
    s.pgy = -0.06;
    s.pdy = 0.06;
  },
  porter: (s, t) => pas(s, t, 0.17, 0.09),
  asseoir(s, t) {
    // Le siège est à l'origine : debout, on est devant ; on se penche, puis on recule les hanches.
    const k = lisse(0.1, 0.95, t);
    const b: Squelette = { ...REPOS };
    assise(b);
    for (const c of Object.keys(b) as (keyof Squelette)[]) if (c !== 'souffle') s[c] += (b[c] - s[c]) * k;
    const v = Math.sin(Math.PI * t);
    s.ox = 0.36 * (1 - k);
    s.pgx = s.pdx = 0.035 + 0.325 * k;
    s.x += 0.13 * v;
    s.tx += 0.03 * v;
    s.gx += 0.1 * v;
    s.dx += 0.1 * v;
  },
  assis(s, t, o) {
    assise(s);
    s.ta = 0.3 * Math.sin(TOUR * t) * Math.max(0, o);
  },
  assis_sol(s, t, o) {
    assise(s);
    s.pgx = 0.24;
    s.pgy = 0.07;
    s.pdx = 0.3;
    s.pdy = -0.08;
    s.kx = 0.1;
    s.ecart = 0.3;
    s.gx = 0.2;
    s.dx = 0.22;
    s.gy = -0.2;
    s.dy = 0.18;
    s.ta = 0.25 * Math.sin(TOUR * t) * Math.max(0, o);
  },
  manger(s, t) {
    assise(s);
    // De l'écuelle (droit devant) à la bouche, puis retour.
    const b = cloche(0.15, 0.42, 0.58, 0.85, t);
    s.x = 0.03 + 0.02 * b;
    s.tx = 0.045 + 0.02 * b;
    s.dx = 0.42 - 0.22 * b;
    s.dy = 0.05 - 0.02 * b;
    s.dc = 0.1;
    s.gx = 0.36;
    s.gy = -0.17;
    s.gc = 0.06;
  },
  manger_debout(s, t) {
    const b = cloche(0.15, 0.42, 0.58, 0.85, t);
    s.gx = 0.24;
    s.gy = -0.03;
    s.gc = 0.1;
    s.dx = 0.27 - 0.07 * b;
    s.dy = 0.06 - 0.03 * b;
    s.dc = 0.11;
    s.tx = 0.04 + 0.02 * b;
  },
  boire(s, t) {
    const b = cloche(0.15, 0.4, 0.68, 0.9, t);
    s.dx = 0.28 - 0.08 * b;
    s.dy = 0.13 - 0.12 * b;
    s.dc = 0.11;
    s.tx = 0.03 - 0.04 * b;
  },
  boire_outre(s, t) {
    // On lève l'outre à deux mains, la tête bascule en arrière, on boit, on redescend.
    const b = cloche(0.08, 0.34, 0.72, 0.94, t);
    s.x = -0.025 * b;
    s.tx = 0.03 - 0.085 * b;
    s.gx = 0.2 - 0.02 * b;
    s.dx = 0.36 - 0.03 * b;
    s.gy = -0.085;
    s.dy = 0.1;
    s.gh = s.dh = 0.9 * b;
    s.gc = s.dc = 0.13;
    s.pgy = -0.11;
    s.pdy = 0.11;
  },
  boire_rive(s, t) {
    // À genoux au bord : les mains en coupe plongent, remontent à la bouche, la tête se penche dessus.
    accroupi(s);
    const plonge = cloche(0.04, 0.2, 0.3, 0.46, t);
    const bois = cloche(0.42, 0.56, 0.76, 0.94, t);
    s.x = 0.07 + 0.07 * plonge;
    s.tx = 0.095 + 0.015 * bois;
    s.gx = s.dx = 0.36 + 0.12 * plonge - 0.05 * bois;
    s.gy = -0.036;
    s.dy = 0.036;
    s.gc = s.dc = 0.08;
    s.pgx = s.pdx = -0.09;
  },
  dormir(s) {
    // En chien de fusil, la joue sur la main.
    s.couche = 1;
    s.hx = -0.2;
    s.hy = -0.02;
    s.x = 0.13;
    s.a = -0.18;
    s.tx = 0.2;
    s.ty = 0.05;
    s.ta = 1.1;
    s.gx = 0.33;
    s.gy = 0.21;
    s.gc = 0.02;
    s.dx = 0.15;
    s.dy = 0.31;
    s.dc = 0.05;
    s.pgx = -0.5;
    s.pgy = 0.1;
    s.pdx = -0.46;
    s.pdy = 0.2;
    s.pga = 2.4;
    s.pda = 2.4;
    s.kx = 0.12;
    s.ky = 0.32;
  },
  dormir_lit(s, t) {
    s.couche = 1;
    s.hx = -0.2;
    s.x = 0.22;
    s.tx = 0.215;
    s.ta = 1.25 + 0.05 * Math.sin(TOUR * t);
    s.gx = -0.02;
    s.gy = -0.19;
    s.dx = 0.02;
    s.dy = 0.22;
    s.pgx = s.pdx = -0.66;
    s.pga = Math.PI - 0.4;
    s.pda = Math.PI + 0.4;
  },
  laver(s, t, o) {
    // Assis dans le baquet : une main frotte l'autre bras.
    assise(s);
    s.pgx = s.pdx = 0.26;
    s.gx = 0.27;
    s.gy = -0.2;
    s.dx = 0.22 + 0.07 * o;
    s.dy = -0.12 - 0.03 * o;
    s.dc = 0.05;
    s.tx = 0.045;
    s.ta = -0.3;
    s.x = 0.01 * Math.cos(TOUR * t);
  },
  chauffer(s, _t, o) {
    s.hx = -0.05;
    s.x = 0.04;
    s.gx = 0.36 + 0.012 * o;
    s.dx = 0.36 - 0.012 * o;
    s.gy = -0.075;
    s.dy = 0.075;
    s.gc = s.dc = 0.05;
  },
  prier(s, _t, o) {
    // À genoux.
    s.hx = -0.07;
    s.x = 0.02;
    s.tx = 0.075 + 0.006 * o;
    s.pgx = s.pdx = -0.27;
    s.pga = s.pda = Math.PI;
    s.kx = 0.16;
    s.gx = s.dx = 0.25;
    s.gy = -0.022;
    s.dy = 0.022;
    s.gc = s.dc = 0.1;
  },
  bucheronner(s, t) {
    s.ox = -0.18;
    const e = frappe(t, 2.35);
    const k = lisse(0, 1.8, e);
    s.hx = -0.07 + 0.05 * k;
    s.x = 0.08 - 0.09 * k;
    s.tx = 0.05 - 0.03 * k;
    s.a = -0.12;
    s.pgx = 0.13;
    s.pdx = -0.09;
    s.pgy = -0.13;
    s.pdy = 0.13;
    manche(s, e, 0.3 - 0.26 * k, 0.05, -0.12, 0.15);
  },
  piocher(s, t) {
    s.ox = -0.08;
    const e = frappe(t, 2.1);
    const k = lisse(0, 1.7, e);
    s.hx = -0.13 + 0.1 * k;
    s.x = 0.1 - 0.1 * k;
    s.tx = 0.07 - 0.04 * k;
    s.pgx = 0.12;
    s.pdx = -0.1;
    s.pgy = -0.14;
    s.pdy = 0.14;
    manche(s, e, 0.28 - 0.22 * k, 0.03, 0.08, 0.16);
  },
  becher(s, t) {
    // Enfoncer, lever la motte, la verser sur le côté.
    const plante = cloche(0, 0.18, 0.3, 0.42, t);
    const verse = cloche(0.45, 0.65, 0.78, 0.98, t);
    s.ox = -0.08;
    s.hx = -0.1;
    s.x = 0.06 + 0.04 * plante;
    s.tx = 0.06;
    s.a = 0.55 * verse;
    s.pgx = 0.14 + 0.12 * plante;
    s.pgy = -0.05 - 0.05 * (1 - plante);
    s.pdx = -0.08;
    manche(s, 0, 0.14 + 0.05 * plante, 0.12, -0.25 + 1.05 * verse, 0.24);
    s.uk = 0.72 - 0.18 * plante + 0.22 * verse;
  },
  faucher(s, t) {
    // La lame balaie de droite à gauche, puis revient au-dessus de l'herbe.
    const b = Math.cos(TOUR * t);
    s.a = 0.5 * b;
    s.ta = -0.2 * b;
    s.hx = -0.04;
    s.x = 0.03;
    s.pgx = 0.08;
    s.pdx = -0.04;
    s.pgy = -0.15;
    s.pdy = 0.15;
    manche(s, 0, 0.19 - 0.02 * b, 0.02 + 0.1 * b, 0.62 * b + 0.12, 0.2);
    s.uk = 0.8;
  },
  marteler(s, t) {
    const e = frappe(t, 1.5);
    const k = lisse(0, 1.4, e);
    s.hx = -0.06;
    s.x = 0.05 - 0.02 * k;
    s.tx = 0.06;
    s.a = 0.1 * k;
    manche(s, e, 0.25 - 0.14 * k, 0.1 + 0.06 * k, -0.35, 0);
    s.uh = s.dh = 0.75 * lisse(0.5, 1, e);
    s.gh = 0;
    s.gx = 0.36;
    s.gy = -0.09;
    s.gc = 0.05;
  },
  semer(s, t) {
    pas(s, t, 0.13, 0);
    // La main puise à gauche, puis s'ouvre en grand arc.
    const b = cloche(0.3, 0.55, 0.7, 0.98, t);
    s.gx = 0.17;
    s.gy = -0.2;
    s.gc = 0.09;
    s.dx = 0.2 + 0.2 * Math.sin(Math.PI * Math.min(1, b * 0.8)) - 0.05 * b;
    s.dy = -0.08 + 0.48 * b;
    s.dc = 0.07;
    s.a = -0.12 + 0.35 * b;
  },
  cueillir(s, t, o) {
    // Penché : le dos se voit en long, une main au sol, l'autre va de la récolte au côté.
    s.hx = -0.17;
    s.x = 0.13;
    s.tx = 0.1;
    s.pgx = -0.02;
    s.pdx = 0.05;
    s.pgy = -0.12;
    s.pdy = 0.12;
    s.dx = 0.4 + 0.05 * o;
    s.dy = 0.08;
    const b = cloche(0.3, 0.5, 0.6, 0.85, t);
    s.gx = 0.4 - 0.13 * b;
    s.gy = -0.08 - 0.2 * b;
    s.gc = 0.05;
    s.ta = -0.35 * b;
  },
  cuisiner(s, t) {
    // Une main tient l'anse, l'autre tourne la louche.
    s.hx = -0.08;
    s.x = 0.06;
    s.tx = 0.06;
    s.gx = 0.34;
    s.gy = -0.19;
    s.gc = s.dc = 0.05;
    s.dx = 0.38 + 0.05 * Math.cos(TOUR * t);
    s.dy = 0.09 + 0.055 * Math.sin(TOUR * t);
  },
  scier(s, _t, o) {
    // La main gauche tient la bûche, la droite va et vient.
    s.hx = -0.08;
    s.x = 0.05 + 0.025 * o;
    s.tx = 0.06;
    s.a = -0.18 - 0.08 * o;
    s.pgx = 0.13;
    s.pdx = -0.1;
    s.pgy = -0.13;
    s.pdy = 0.13;
    s.gx = 0.38;
    s.gy = -0.16;
    s.gc = 0.05;
    s.dx = 0.24 + 0.09 * o;
    s.dy = 0.13;
    s.dc = 0.05;
  },
  traire(s, _t, o) {
    // Assis bas, la tête contre le flanc de la bête, une main puis l'autre.
    assise(s);
    s.x = 0.07;
    s.hx = -0.07;
    s.tx = 0.07;
    s.ta = 0.35;
    s.pgy = -0.19;
    s.pdy = 0.19;
    s.ecart = 0.06;
    s.gx = 0.38 + 0.03 * o;
    s.dx = 0.38 - 0.03 * o;
    s.gy = -0.06;
    s.dy = 0.06;
  },
  tisser(s, t, o) {
    // La navette passe d'une main à l'autre, le corps suit.
    assise(s);
    s.x = 0.05 + 0.02 * Math.cos(TOUR * 2 * t);
    s.tx = 0.05;
    s.ta = 0.22 * o;
    s.gx = s.dx = 0.37;
    s.gy = -0.24 + 0.07 * o;
    s.dy = 0.24 + 0.07 * o;
  },
  jouer(s, t, o) {
    s.gx = 0.3;
    s.gy = -0.25 + 0.025 * o;
    s.gc = 0.06;
    s.dx = 0.22;
    s.dy = 0.09 + 0.035 * Math.sin(TOUR * 2 * t);
    s.dc = 0.09;
    s.ta = -0.18 + 0.1 * o;
    s.y = 0.012 * o;
    s.a = 0.05 * o;
  },
  parler(s, t, o) {
    s.dx = 0.24 + 0.05 * o;
    s.dy = 0.2 + 0.05 * Math.sin(TOUR * 2 * t);
    s.dc = 0.08;
    s.gx = 0.14;
    s.gy = -0.18;
    s.gc = 0.06;
    s.ta = 0.1 * Math.sin(TOUR * 2 * t);
    s.tx = 0.035 + 0.008 * o;
  },
  ecouter(s, t, o) {
    s.gx = s.dx = 0.17;
    s.gy = -0.03;
    s.dy = 0.04;
    s.gc = s.dc = 0.09;
    s.tx = 0.035 + 0.02 * Math.max(0, Math.sin(TOUR * 2 * t)) * Math.max(0, o);
  },
  saluer(s, _t, o) {
    s.dx = 0.17;
    s.dy = 0.4 + 0.05 * o;
    s.dc = 0.05;
    s.a = 0.06;
  },
  ordonner(s, _t, o) {
    // Bras droit tendu vers le travail à faire, poing gauche sur la hanche.
    s.dx = 0.55 + 0.02 * o;
    s.dy = 0.13;
    s.dc = 0;
    s.a = -0.22;
    s.ta = 0.15;
    s.gx = -0.02;
    s.gy = -0.2;
    s.gc = 0.15;
    s.pdx = 0.09;
  },
  obeir(s, t) {
    // La tête s'incline, la main au cœur.
    const b = cloche(0.05, 0.35, 0.65, 0.95, t);
    s.hx = -0.03 - 0.06 * b;
    s.x = 0.06 * b;
    s.tx = 0.035 + 0.055 * b;
    s.dx = 0.16;
    s.dy = -0.03;
    s.dc = 0.09;
    s.gx = 0.05 - 0.1 * b;
  },
  donner(s, t) {
    const b = cloche(0.05, 0.42, 0.62, 0.95, t);
    s.dx = 0.16 + 0.34 * b;
    s.dy = 0.17 - 0.09 * b;
    s.dc = 0.05;
    s.a = -0.16 * b;
    s.x = 0.03 * b;
  },
  recevoir(s, t) {
    const b = cloche(0.05, 0.4, 0.62, 0.95, t);
    s.dx = 0.12 + 0.3 * b;
    s.gx = 0.12 + 0.28 * b;
    s.dy = 0.2 - 0.17 * b;
    s.gy = -0.2 + 0.14 * b;
    s.gc = s.dc = 0.06;
    s.tx = 0.035 + 0.02 * b;
  },
  main_gauche(s, t) {
    pas(s, t, 0.15, 0.12);
    s.gx = 0.02;
    s.gy = -0.39;
    s.gc = 0;
  },
  main_droite(s, t) {
    pas(s, t, 0.15, 0.12);
    s.dx = 0.02;
    s.dy = 0.39;
    s.dc = 0;
  },
  porter_a_deux(s, t) {
    pas(s, t, 0.15, 0.08);
    s.dx = 0.13;
    s.dy = 0.27;
    s.dc = 0.06;
  },
  ouvrir_coffre(s, t) {
    const b = lisse(0, 0.35, t);
    const l = lisse(0.4, 0.95, t);
    s.hx = -0.01 - 0.13 * b;
    s.x = 0.13 * b - 0.05 * l;
    s.tx = 0.03 + 0.05 * b;
    s.gx = s.dx = 0.07 + 0.36 * b - 0.02 * l;
    s.gy = -0.25 + 0.09 * b;
    s.dy = 0.25 - 0.09 * b;
    s.pgx = 0.035 - 0.06 * b;
  },
  puiser(s, _t, o) {
    // Main après main sur la corde.
    s.hx = -0.06;
    s.x = 0.03 - 0.03 * o;
    s.gx = 0.3 + 0.1 * o;
    s.dx = 0.3 - 0.1 * o;
    s.gy = -0.03;
    s.dy = 0.03;
    s.gc = s.dc = 0.07;
    s.pgx = 0.13;
    s.pdx = -0.08;
    s.pgy = -0.12;
    s.pdy = 0.12;
  },
  pousser(s, t) {
    pas(s, t, 0.17, 0);
    s.hx = -0.12;
    s.x = 0.05;
    s.tx = 0.055;
    s.a = s.ta = 0;
    s.gx = s.dx = 0.38;
    s.gy = -0.2;
    s.dy = 0.2;
    s.gc = s.dc = 0.03;
  },
  tenir_etal(s, t, o) {
    s.x = 0.03;
    s.gx = 0.3;
    s.gy = -0.24;
    const b = Math.max(0, o);
    s.dx = 0.24 + 0.16 * b;
    s.dy = 0.2 + 0.08 * Math.sin(TOUR * 2 * t) * b;
    s.ta = 0.35 * Math.sin(TOUR * t + 2);
  },
  ouvrir_porte(s, t) {
    const b = lisse(0, 0.3, t);
    const p = lisse(0.35, 0.9, t);
    s.dx = 0.07 + 0.36 * b - 0.03 * p;
    s.dy = 0.25 - 0.1 * b - 0.22 * p;
    s.dc = 0.04;
    s.a = -0.3 * p;
    s.x = 0.04 * b;
    s.pgx = 0.035 + 0.16 * p;
  },
  lire(s, t, o) {
    // Le doigt suit la ligne.
    s.dx = 0.36;
    s.dy = 0.05 + 0.1 * Math.sin(TOUR * 2 * t);
    s.dc = 0.07;
    s.gx = 0.1;
    s.gy = -0.19;
    s.gc = 0.08;
    s.ta = 0.22 * Math.sin(TOUR * 2 * t);
    s.tx = 0.04 + 0.006 * o;
  },
};

export function squelette(pose: Pose, phase: number): Squelette {
  const s: Squelette = { ...REPOS };
  const t = POSES[pose].unique ? Math.max(0, Math.min(1, phase)) : phase - Math.floor(phase);
  const o = Math.sin(TOUR * t);
  s.souffle = 0.018 * o;
  GESTES[pose](s, t, o);
  return s;
}

/**
 * Points où le corps touche ce que dessinent les autres (échelle, bête, araire), en mètres du monde pour une taille
 * de 1, dans le repère de la personne (x devant, y à droite). À multiplier par `apparenceDe(p).taille` au besoin.
 */
export const ATTACHES = {
  /** Origine de `cavalier` : le milieu de la selle, sur l'échine. La tête de la bête est vers +x. */
  selle: { x: 0, y: 0 },
  /** Largeur du dos de la bête sous la selle : les cuisses passent juste au-dessus de ses flancs. */
  largeurDos: 0.56,
  /** Bouts de pied, de chaque côté (± y). */
  etriers: { x: 0.11, y: 0.45 },
  /** Où finissent les rênes, de chaque côté de la bouche ou de l'encolure (± y). */
  renes: { x: 0.92, y: 0.1 },
  /** Debout au flanc gauche, au début de `monter_en_selle`. */
  flanc: { x: 0, y: -0.52 },
  /** Où est le licol de la bête que mène `mener_bete`, quand elle suit droit derrière. La corde se dessine à part, de la main au vrai licol (`mainDroite`, `src/jeu/moteur/attelages.ts`). */
  longe: { x: -0.86, y: 0.3 },
  /** Poignées de l'araire (± y). */
  mancherons: { x: 0.48, y: 0.21 },
  /** Mains sur le barreau de l'échelle ; le mur est vers +x. */
  barreau: { x: 0.39, y: 0.16 },
} as const;

/** Sa main droite, en mètres pour une taille de 1, dans le repère de la personne : elle tient la corde d'une bête. */
export function mainDroite(pose: Pose, phase = 0): { x: number; y: number } {
  const s = squelette(pose, phase);
  return { x: s.ox + s.dx, y: s.oy + s.dy };
}

/** À mi-chemin de deux attitudes : `k` = 0 donne `a`, 1 donne `b`. */
export function melangerSquelettes(a: Squelette, b: Squelette, k: number): Squelette {
  const r: Squelette = { ...a };
  const u = k * k * (3 - 2 * k);
  for (const c of Object.keys(r) as (keyof Squelette)[]) r[c] += (b[c] - r[c]) * u;
  return r;
}
