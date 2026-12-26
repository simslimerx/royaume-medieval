import { type Carte, type Climat, ROCHES, type Roche, SOLS } from '../../carte/contrat';
import type { Filon, VueRoche } from '../../simulation/montagne';
import { hacher } from '../alea';
import type { Lumiere, Vec } from '../contrat';
import { TRAIT, contourEncre, polygoneEncre, remplir } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { type Boite, ovale, rectangle } from '../formes';
import { clarte, lumiereAmbiance, lumiereFlamme } from '../lumieres';
import { PALETTE, alpha, assombrir, eclaircir, lireCouleur, varierDe } from '../palette';
import { planches } from '../textures';
import { biseau, ombreContact } from '../volume';
import { TABLE, borner01, bruitDoux, palier, tablesDeBruit, tirer } from './bruit';
import { dessinerCarriere } from './carriere';
import { Champs, ROCHE, pasDuReseau } from './champs';
import { type LampeMine, PORTEE_LAMPE, PORTEE_PUITS, type PuitsMine, aspectEtage, dessinerLampeMine, dessinerPiedEchelle, dessinerPuitsMine, intensiteLampe } from './etages';
import { dessinerDeblais, dessinerEntreeMine } from './mine';
import { BERGE, DEMI, MATIERES, NEIGE, css, gammeAnnee, gammeFixe } from './teintes';
import { type Toile, grille, poserImage } from './toile';

/**
 * La montagne creusée, telle que la rend `roche(etat)` de la simulation. Trois dessins, chacun par rectangle et sans couture :
 * DEHORS (carrière, bouches de mine, portes de demeure), DESSOUS (galeries et demeures, comme une maison au toit ouvert)
 * et PROJETS (ce qui reste à creuser). Voir `clesRoche` pour savoir quand les repeindre.
 */

type Ctx = CanvasRenderingContext2D;
type Case = { x: number; y: number };
export type FilonVu = Pick<Filon, 'ressource' | 'x' | 'y' | 'rayon' | 'richesse'> & {
  /** 0..1 : ce qu'il reste du filon. Il s'éclaircit à mesure qu'on le vide. Absent = plein. */
  reste?: number;
};

export interface OptionsRoche {
  /** Pixels par mètre : le même que pour `dessinerTerrain`. */
  echelle: number;
  climat: Climat;
  /** `filons(etat)` : ce que l'on a trouvé, et rien d'autre. */
  filons?: readonly FilonVu[];
  /** 0..1 (`env.nuit`) : la neige bleuit ; sous la roche, le noir se fait. */
  nuit?: number;
  /** Vue de loin : signes au lieu de dessins ; rien sous la roche. */
  simplifie?: boolean;
  /** Voir `OptionsDessinTerrain`. */
  grossissement?: number;
}
export interface OptionsSousRoche extends OptionsRoche {
  /** Ce qui éclaire la nuit : le résultat de `lumieresRoche`. Sans lui, tout est noir. */
  lumieres?: readonly Lumiere[];
  /** Étage regardé, -1 (défaut) à -5 : la roche fonce et froidit, les étais grossissent. Dès -2, il fait noir à toute heure hors des lampes. */
  etage?: number;
  /** Torches et lanternes pendues aux parois : peintes, avec leur rond de lumière, de jour comme de nuit. Voir `soutenementsEtage`. */
  lampes?: readonly LampeMine[];
  /** Puits qui descendent, et pieds d'échelle qui arrivent à cet étage. */
  puits?: readonly PuitsMine[];
  /** L'étage du dessus, en très pâle sur le noir : gris, sans filons ni lampes. À peindre avant l'étage choisi. */
  estompe?: boolean;
  /** Secondes : flammes des torches. */
  temps?: number;
}
/** Ce qu'un étage ajoute à la clé `dessous` de `clesRoche`. */
export type EtageVu = Pick<OptionsSousRoche, 'etage' | 'lampes' | 'puits' | 'estompe'>;
/** Force de l'étage estompé. */
const PALEUR_ESTOMPE = 0.2;

/** Teintes des filons : minerai, puis éclat. */
const FILONS: Readonly<Record<string, readonly [string, string]>> = {
  charbon: ['#2c2a33', '#77778a'], fer: ['#7d4338', '#c98d72'], cuivre: ['#c26a37', '#69b08c'], etain: ['#a9b1bb', '#eaf0f4'], plomb: ['#5f6778', '#a4aec0'],
  argent: ['#ccd5de', '#ffffff'], or: ['#dda42f', '#fff0a8'], emeraude: ['#23935f', '#a5f0c6'], diamant: ['#bfe6f3', '#ffffff'], lapis_lazuli: ['#2c50ad', '#94b2f0'],
  marbre: ['#e9e3da', '#ffffff'], ardoise: ['#434d61', '#8794a8'], pierre: ['#b9b2a6', '#e5dfd2'],
};
const DENSITE = { pauvre: 0.3, bon: 0.5, riche: 0.75 } as const;

/** Les règles nomment les filons d'après le minerai brut : même teinte que le métal. */
const NOM_FILON: Readonly<Record<string, string>> = { minerai_fer: 'fer', minerai_cuivre: 'cuivre', minerai_etain: 'etain', minerai_plomb: 'plomb', minerai_argent: 'argent', minerai_or: 'or', lapis_brut: 'lapis_lazuli', emeraude_brute: 'emeraude', diamant_brut: 'diamant' };
const teinteFilon = (r: string): readonly [string, string] | undefined => FILONS[NOM_FILON[r] ?? r];
/** Un filon se vide par huitièmes : on ne repeint pas à chaque coup de pic. */
const resteVu = (f: FilonVu): number => Math.ceil(Math.max(0, Math.min(1, f.reste ?? 1)) * 8) / 8;

/** Gradins d'une carrière : étroits, pour que le sol soit plat et libre dès le deuxième mètre. */
const [GRADINS, LARGEUR_GRADIN] = [2, 0.8] as const;
/** Épaisseur de la tranche de roche autour du creux. */
const TRANCHE = 0.32;
/** Le front avance par quarts de case : on ne repeint pas à chaque coup de pic. */
const QUARTS = 4;
const SOL_MONTAGNE = SOLS.indexOf('montagne');
const MASQUE = TABLE - 1;
const RECUL = TABLE * 64;

// ───────────── Lecture ─────────────

const [GALERIE, SALLE] = [1, 2] as const;
interface Front extends Case {
  part: number;
  forme: 'carriere' | 'galerie' | 'salle';
  /** Direction où l'on creuse : du côté ouvert vers la roche. */
  dx: number;
  dy: number;
  /** Rien n'est encore ouvert derrière : on entame la montagne depuis dehors. */
  premier: boolean;
}
interface Bouche extends Vec {
  angle: number;
  de: 'galerie' | 'salle';
  /** Cases ouvertes côte à côte. */
  largeur: number;
}
interface Lu {
  carte: Carte;
  ouvert: Map<number, 1 | 2>;
  fronts: Front[];
  bouches: Bouche[];
}
const lus = new WeakMap<VueRoche, Lu>();
const COTES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

const enCarriere = (vue: VueRoche, x: number, y: number): boolean => {
  const l = vue.carriere?.lignes[y];
  if (l) for (let k = 0; k < l.length; k += 2) if (x >= l[k]! && x < l[k + 1]!) return true;
  return false;
};
const estMontagne = (c: Carte, x: number, y: number): boolean => x >= 0 && y >= 0 && x < c.cote && y < c.cote && c.sols[y * c.cote + x] === SOL_MONTAGNE;

function lireVue(carte: Carte, vue: VueRoche): Lu {
  const connu = lus.get(vue);
  if (connu && connu.carte === carte) return connu;
  const cle = (x: number, y: number): number => y * carte.cote + x;
  const ouvert = new Map<number, 1 | 2>(vue.galeries.map((c) => [cle(c.x, c.y), GALERIE]));
  for (const d of vue.demeures) for (const c of d.cases) ouvert.set(cle(c.x, c.y), SALLE);
  const dehors = (x: number, y: number): boolean => !estMontagne(carte, x, y) || enCarriere(vue, x, y);
  const fronts = vue.projets.flatMap((p): Front[] => {
    const f = p.front;
    if (!f) return [];
    const part = Math.floor(f.part * QUARTS + 1e-6) / QUARTS;
    if (part <= 0) return [];
    const dedans = p.forme === 'carriere' ? undefined : COTES.find(([dx, dy]) => ouvert.has(cle(f.x + dx, f.y + dy)));
    const cote = dedans ?? COTES.find(([dx, dy]) => dehors(f.x + dx, f.y + dy)) ?? COTES[0];
    return [{ x: f.x, y: f.y, part, forme: p.forme, dx: -cote[0], dy: -cote[1], premier: !dedans }];
  });
  // Une seule bouche par percée, au milieu des cases ouvertes côte à côte ; une demeure garde sa porte sur la première.
  const bouches: Bouche[] = [];
  const prises = new Set<string>();
  for (const b of vue.bouches) {
    const [ax, ay] = [Math.round(Math.cos(b.angle)), Math.round(Math.sin(b.angle))];
    const c = { x: Math.floor(b.x - ax * 0.5), y: Math.floor(b.y - ay * 0.5) };
    const type = b.de === 'salle' ? SALLE : GALERIE;
    const ici = (k: number): boolean => ouvert.get(cle(c.x - ay * k, c.y + ax * k)) === type && dehors(c.x - ay * k + ax, c.y + ax * k + ay);
    let [k0, k1] = [0, 0];
    while (k0 > -6 && ici(k0 - 1)) k0--;
    while (k1 < 6 && ici(k1 + 1)) k1++;
    const nom = `${c.x - ay * k0},${c.y + ax * k0},${ax},${ay}`;
    if (prises.has(nom)) continue;
    prises.add(nom);
    const m = b.de === 'salle' ? 0 : (k0 + k1) / 2;
    bouches.push({ x: b.x - ay * m, y: b.y + ax * m, angle: b.angle, de: b.de, largeur: b.de === 'salle' ? 1 : k1 - k0 + 1 });
  }
  const lu = { carte, ouvert, fronts, bouches };
  lus.set(vue, lu);
  return lu;
}

const typeRoche = (c: Carte, x: number, y: number): Roche => ROCHES[c.varietes[Math.max(0, Math.min(c.cote - 1, Math.floor(y))) * c.cote + Math.max(0, Math.min(c.cote - 1, Math.floor(x)))]!] ?? 'granit';
const pres = (p: Vec, z: Boite, m: number): boolean => p.x > z.x0 - m && p.x < z.x1 + m && p.y > z.y0 - m && p.y < z.y1 + m;
const filonPres = (f: FilonVu, z: Boite): boolean => pres(f, z, f.rayon + 1);

/** Un puits se creuse par quarts, comme le reste. */
const partPuits = (p: PuitsMine): number => ((p.part ?? 1) >= 1 ? 1 : Math.max(0.12, Math.floor((p.part ?? 1) * QUARTS + 1e-6) / QUARTS));

/** Portées : jusqu'où une case creusée se voit dans chaque dessin. */
const [PORTEE_CARRIERE, PORTEE_BOUCHE, PORTEE_JOUR] = [9, 4, 7] as const;

/**
 * Ce qui décide de chaque dessin dans un rectangle, en trois clés. '' : rien à y dessiner. Clé inchangée : image toujours bonne
 * (à même échelle, même climat, même nuit). Coûte quelques microsecondes : à relire quand `simulation.montagne` ou les chantiers changent.
 */
export function clesRoche(carte: Carte, vue: VueRoche, filons: readonly FilonVu[], x: number, y: number, largeur: number, hauteur: number, etage: EtageVu = {}): { dehors: string; dessous: string; projets: string } {
  const z = { x0: x, y0: y, x1: x + largeur, y1: y + hauteur };
  const { ouvert, fronts, bouches } = lireVue(carte, vue);
  const [dehors, dessous, projets]: string[][] = [[], [], []];
  if (vue.carriere) {
    for (let j = Math.max(0, Math.floor(y) - PORTEE_CARRIERE); j < Math.min(carte.cote, z.y1 + PORTEE_CARRIERE); j++) {
      const l = vue.carriere.lignes[j]!;
      for (let k = 0; k < l.length; k += 2) {
        const [a, b] = [Math.max(l[k]!, Math.floor(x) - PORTEE_CARRIERE), Math.min(l[k + 1]!, Math.ceil(z.x1) + PORTEE_CARRIERE)];
        if (a < b) dehors!.push(`c${j}:${a}-${b}`);
      }
    }
  }
  for (const b of bouches) if (pres(b, z, PORTEE_BOUCHE)) dehors!.push(`b${b.x},${b.y},${b.angle.toFixed(1)}${b.de}${b.largeur}`);
  for (const f of fronts) {
    if (!pres({ x: f.x + 0.5, y: f.y + 0.5 }, z, 2.5)) continue;
    const c = `f${f.x},${f.y},${f.part},${f.dx},${f.dy}${f.forme}`;
    if (f.forme === 'carriere' || f.premier) dehors!.push(c);
    if (f.forme !== 'carriere') dessous!.push(c);
    projets!.push(c);
  }
  const cote = carte.cote;
  if (ouvert.size) {
    for (let j = Math.floor(y) - 2; j < z.y1 + 2; j++) for (let i = Math.floor(x) - 2; i < z.x1 + 2; i++) {
      const t = i >= 0 && i < cote ? ouvert.get(j * cote + i) : undefined;
      if (t) dessous!.push(`${i},${j},${t}`);
    }
  }
  if (dessous!.length) {
    for (const e of vue.etais) if (pres(e, z, 1.5)) dessous!.push(`e${e.x},${e.y},${e.angle.toFixed(1)}`);
    for (const b of bouches) if (pres(b, z, PORTEE_JOUR)) dessous!.push(`b${b.x},${b.y}${b.de}${b.largeur}`);
    // Une carrière voisine ouvre un mur : le dessous en dépend aussi.
    if (vue.carriere) dessous!.push(...dehors!.filter((c) => c[0] === 'c'));
    if (etage.etage !== undefined || etage.estompe) dessous!.push(`n${etage.etage ?? -1}${etage.estompe ? 'p' : ''}`);
    for (const l of etage.lampes ?? []) if (pres(l, z, PORTEE_LAMPE[l.sorte])) dessous!.push(`l${l.x},${l.y}${l.sorte}`);
    for (const p of etage.puits ?? []) if (pres(p, z, PORTEE_PUITS)) dessous!.push(`p${p.x},${p.y}${p.sens}${partPuits(p)}`);
  }
  for (const f of filons) if (filonPres(f, z)) for (const l of [dehors!, dessous!]) if (l.length) l.push(`v${f.ressource}${f.x},${f.y},${f.richesse}${resteVu(f) < 1 ? resteVu(f) : ''}`);
  for (const p of vue.projets) for (const c of p.reste) if (pres({ x: c.x + 0.5, y: c.y + 0.5 }, z, 1)) projets!.push(`${c.x},${c.y}${p.forme[0]}`);
  return { dehors: dehors!.join(), dessous: dessous!.join(), projets: projets!.join() };
}

/** Cadre commun : origine au coin (x, y), en mètres ; `peindre` travaille en coordonnées du monde. */
function cadrer(ctx: Toile, x: number, y: number, largeur: number, hauteur: number, peindre: (c: Ctx, z: Boite) => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, largeur, hauteur);
  ctx.clip();
  ctx.translate(-x, -y);
  peindre(ctx as Ctx, { x0: x, y0: y, x1: x + largeur, y1: y + hauteur });
  ctx.restore();
}

// ───────────── Filons ─────────────

/** Grains de minerai, en traînées. `ici` : 0..1, où ils se voient. Chaque grain est ancré à une case du monde. */
function grains(ctx: Ctx, z: Boite, e: number, liste: readonly FilonVu[], ici: (x: number, y: number) => number): void {
  if (e < 7) return;
  const PAS = 0.27;
  for (const f of liste) {
    const tons = teinteFilon(f.ressource);
    const reste = resteVu(f);
    if (!tons || !filonPres(f, z)) continue;
    const [corps, eclats] = [new Path2D(), new Path2D()];
    const g = Math.round(f.x * 31 + f.y * 17);
    const a = tirer(g, 1, 5) * 3.14;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const m = 0.4;
    for (let j = Math.floor((Math.max(z.y0, f.y - f.rayon) - m) / PAS); j * PAS < Math.min(z.y1, f.y + f.rayon) + m; j++) {
      for (let i = Math.floor((Math.max(z.x0, f.x - f.rayon) - m) / PAS); i * PAS < Math.min(z.x1, f.x + f.rayon) + m; i++) {
        const h = tirer(i, j, g);
        const [x, y] = [(i + tirer(i, j, g + 1)) * PAS, (j + tirer(i, j, g + 2)) * PAS];
        const dans = palier(1, 0.8, Math.hypot(x - f.x, y - f.y) / f.rayon);
        if (dans <= 0) continue;
        // Veines étirées dans une direction propre au filon.
        const [u, v] = [x * ca + y * sa, y * ca - x * sa];
        const veine = palier(0.3, 0.05, Math.abs(bruitDoux(u / 3.2, v / 0.9, g + 3) - 0.5));
        const k = borner01((veine * (0.45 + DENSITE[f.richesse]) - h * 0.85) * 4) * dans * ici(x, y);
        if (k < 0.15 || (reste < 1 && tirer(i, j, g + 9) > reste * reste * 0.85 + 0.12 * reste)) continue;
        const r = (0.055 + 0.085 * tirer(i, j, g + 4)) * Math.sqrt(k);
        // Éclat anguleux : cinq pointes inégales.
        for (let q = 0; q < 5; q++) {
          const t = q * 1.2566 + h * 9;
          const d = r * (0.75 + 0.5 * tirer(i + q, j, g + 5));
          corps[q ? 'lineTo' : 'moveTo'](x + Math.cos(t) * d * 1.25, y + Math.sin(t) * d * 0.85);
        }
        corps.closePath();
        if (h < 0.6) {
          eclats.moveTo(x - r * 0.5, y - r * 0.35);
          eclats.lineTo(x + r * 0.15, y - r * 0.55);
          eclats.lineTo(x - r * 0.05, y - r * 0.02);
          eclats.closePath();
        }
      }
    }
    ctx.lineJoin = 'round';
    ctx.strokeStyle = alpha(PALETTE.encre, 0.85);
    ctx.lineWidth = Math.max(0.045, 0.9 / e);
    ctx.stroke(corps);
    ctx.fillStyle = tons[0];
    ctx.fill(corps);
    ctx.fillStyle = tons[1];
    ctx.fill(eclats);
  }
}

// ───────────── Dehors ─────────────

/**
 * Ce qu'on voit sans ouvrir la montagne : carrière, bouches de mine, portes de demeure, première entaille d'un creusement.
 * À peindre juste après `dessinerTerrain` et `dessinerGues`, dans le même repère : origine du contexte au coin (x, y).
 */
export function dessinerRocheDehors(ctx: Toile, carte: Carte, vue: VueRoche, x: number, y: number, largeur: number, hauteur: number, options: OptionsRoche): void {
  const { echelle: e, climat, filons = [], nuit = 0 } = options;
  const zone = { x0: x, y0: y, x1: x + largeur, y1: y + hauteur };
  const { fronts, bouches } = lireVue(carte, vue);
  const gros = (options.grossissement ?? 1) / e;
  if (options.simplifie) {
    cadrer(ctx, x, y, largeur, hauteur, (c) => signes(c, vue, bouches, zone, carte, climat, gros));
    return;
  }
  const taillee = touche(vue, zone, 1);
  if (taillee) {
    dessinerCarriere(ctx, carte, vue.carriere!, x, y, largeur, hauteur, { echelle: e, climat, gradins: GRADINS, largeurGradin: LARGEUR_GRADIN });
  }
  const vus = bouches.filter((b) => pres(b, zone, PORTEE_BOUCHE));
  const mordus = fronts.filter((f) => (f.forme === 'carriere' || f.premier) && pres({ x: f.x + 0.5, y: f.y + 0.5 }, zone, 2.5));
  if (!taillee && !vus.length && !mordus.length) return;
  cadrer(ctx, x, y, largeur, hauteur, (c) => {
    if (taillee) {
      // Le minerai affleure au pied du front, là où la roche est encore debout à côté.
      const debout = (X: number, Y: number): boolean => estMontagne(carte, Math.floor(X), Math.floor(Y)) && !enCarriere(vue, Math.floor(X), Math.floor(Y));
      grains(c, zone, e, filons, (X, Y) => {
        if (!enCarriere(vue, Math.floor(X), Math.floor(Y))) return 0;
        const pied = COTES.some(([dx, dy]) => debout(X + dx * 1.1, Y + dy * 1.1));
        return (pied ? 1 : 0.45) * (1 - climat.neige * 0.75);
      });
    }
    for (const f of mordus) entaille(c, f, carte, climat, nuit);
    for (const b of vus) {
      const o = { roche: typeRoche(carte, b.x - Math.cos(b.angle) * 0.5, b.y - Math.sin(b.angle) * 0.5), graine: 1 + Math.round(b.x * 7 + b.y * 13), climat, nuit };
      if (b.de === 'salle') dessinerPorteRoche(c, b.x, b.y, b.angle, o);
      else {
        // Le dessin de l'entrée est fait pour un passage de deux mètres : on l'ajuste au nombre de cases.
        const k = Math.min(1.7, 0.18 + 0.44 * b.largeur);
        c.save();
        c.translate(b.x, b.y);
        c.scale(k, k);
        dessinerEntreeMine(c, 0, 0, b.angle, { ...o, rails: 0 });
        // La neige couvre aussi le chemin devant la bouche, foulé au milieu.
        c.rotate(b.angle);
        if (climat.neige > 0) neigeSur(c, [ovale(1.45, -0.62, 0.75, 0.42, 3, 0.2), ovale(1.4, 0.68, 0.7, 0.38, 5, 0.2), ovale(1.95, 0.05, 0.42, 0.8, 7, 0.2)], climat.neige * 0.8, nuit, { graine: 3, taille: 0.6 });
        c.restore();
      }
    }
  });
}

/** La carrière a-t-elle une case à moins de `m` mètres du rectangle ? */
function touche(vue: VueRoche, z: Boite, m: number): boolean {
  if (!vue.carriere) return false;
  for (let j = Math.max(0, Math.floor(z.y0) - m); j < z.y1 + m; j++) {
    const l = vue.carriere.lignes[j];
    if (l) for (let k = 0; k < l.length; k += 2) if (l[k]! < z.x1 + m && l[k + 1]! > z.x0 - m) return true;
  }
  return false;
}

/** La case attaquée depuis dehors : fissures, trou sombre qui grandit, pierres abattues. */
function entaille(ctx: Ctx, f: Front, carte: Carte, climat: Climat, nuit: number): void {
  const [ox, oy] = [f.x + 0.5 - f.dx * 0.5, f.y + 0.5 - f.dy * 0.5];
  const angle = Math.atan2(f.dy, f.dx);
  const g = f.x * 7 + f.y * 13;
  const ton = MATIERES[ROCHE + ROCHES.indexOf(typeRoche(carte, f.x, f.y))]![0];
  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(angle);
  ctx.strokeStyle = alpha(PALETTE.encre, 0.7);
  ctx.lineWidth = 0.045;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    let [u, v] = [f.part * 0.7, -0.4 + i * 0.16];
    ctx.moveTo(u, v);
    for (let n = 0; n < 2; n++) ctx.lineTo((u += 0.1 + 0.12 * hacher(g, i, n)), (v += (hacher(g, i, n, 2) - 0.5) * 0.3));
  }
  ctx.stroke();
  if (f.forme !== 'carriere') {
    const trou = ovale(f.part * 0.4, 0, 0.16 + f.part * 0.42, 0.4, g, 0.12, 0, 14);
    remplir(ctx, trou, '#1a1020');
    contourEncre(ctx, trou, { ep: TRAIT.moyen, graine: g });
  } else {
    // Le banc se détache : une marche claire, puis son ombre.
    const banc = ovale(f.part * 0.38, 0, 0.14 + f.part * 0.42, 0.46, g, 0.14, 0, 12);
    polygoneEncre(ctx, banc, assombrir(ton[0], 0.12), { ep: TRAIT.moyen, graine: g });
  }
  ctx.restore();
  const s = { x: ox - f.dy * 0.12 + f.dx * 0.1, y: oy + f.dx * 0.12 + f.dy * 0.1 };
  dessinerDeblais(ctx, s.x, s.y, 0.2 + 0.24 * f.part, eclaircir(ton[1], 0.1), g);
  if (climat.neige > 0) neigeSur(ctx, [ovale(s.x - 0.03, s.y - 0.05, 0.13 + 0.12 * f.part, 0.1 + 0.08 * f.part, g)], climat.neige * 0.7, nuit, { graine: g, taille: 0.4 });
}

export interface OptionsPorteRoche {
  roche: Roche;
  graine?: number;
  climat?: Pick<Climat, 'neige'>;
  nuit?: number;
}
/** Porte d'une demeure creusée, à flanc de montagne : arc de pierres taillées, battant de bois ferré, dalle de seuil. (x, y) : milieu du seuil ; `angle` : vers dehors. */
export function dessinerPorteRoche(toile: Toile, x: number, y: number, angle: number, o: OptionsPorteRoche): void {
  const ctx = toile as Ctx;
  const g = o.graine ?? 1;
  const ton = MATIERES[ROCHE + ROCHES.indexOf(o.roche)]![0];
  const blancs: Vec[][] = [];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Dalle de seuil, usée.
  const dalle = rectangle(0.42, 0, 0.62, 1.24, (hacher(g, 1) - 0.5) * 0.05);
  ombreContact(ctx, dalle, 0.1, 0.45);
  polygoneEncre(ctx, dalle, eclaircir(ton[1], 0.22), { ep: TRAIT.moyen, graine: g });
  biseau(ctx, dalle, 0.07, 0.8);
  blancs.push(dalle);
  // Embrasure, puis battant vu de biais, comme si la façade penchait un peu vers nous.
  remplir(ctx, rectangle(-0.24, 0, 0.62, 1.06), '#1a1020');
  const battant = rectangle(-0.06, 0, 0.36, 0.96);
  planches(ctx, battant, { graine: g, angle: 0, largeur: 0.19, longueur: 3, teinte: varierDe(PALETTE.bois, hacher(g, 2), 0.5, 0.12) });
  contourEncre(ctx, battant, { ep: TRAIT.moyen, graine: g });
  for (const v of [-0.26, 0.26]) polygoneEncre(ctx, rectangle(-0.06, v, 0.36, 0.06), PALETTE.fer, { ep: TRAIT.detail, graine: g });
  polygoneEncre(ctx, ovale(0.05, 0.36, 0.045, 0.045, g), PALETTE.fer, { ep: TRAIT.detail, graine: g });
  // Arc : pierres taillées de part et d'autre, claveaux au-dessus.
  const pierres: Vec[][] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) pierres.push(rectangle(0.12 - i * 0.29, s * (0.63 + (i % 2) * 0.03), 0.27, 0.3, (hacher(g, i, s) - 0.5) * 0.08));
  for (let i = 0; i < 6; i++) {
    const v = (i - 2.5) * 0.25;
    pierres.push(rectangle(-0.46 - Math.cos(v * 1.5) * 0.12, v, 0.34, 0.24, v * 0.5));
  }
  pierres.push(rectangle(-0.63, 0, 0.42, 0.26));
  for (const [i, p] of pierres.entries()) {
    ombreContact(ctx, p, 0.07, 0.4);
    polygoneEncre(ctx, p, varierDe(eclaircir(ton[1], 0.26), hacher(g, i, 5), 0.5, 0.1), { ep: TRAIT.moyen, graine: g + i });
    biseau(ctx, p, 0.06, 0.9);
    blancs.push(p);
  }
  const neige = o.climat?.neige ?? 0;
  if (neige > 0) neigeSur(ctx, blancs, neige * 0.85, o.nuit ?? 0, { graine: g, taille: 0.5 });
  ctx.restore();
}

/** Vue de loin : carrière claire cernée d'encre du côté de la roche, bouches et portes en petits signes toujours lisibles. */
function signes(ctx: Ctx, vue: VueRoche, bouches: readonly Bouche[], z: Boite, carte: Carte, climat: Climat, px: number): void {
  if (touche(vue, z, 2)) {
    const [sol, bord] = [new Path2D(), new Path2D()];
    for (let j = Math.max(0, Math.floor(z.y0) - 2); j < Math.min(carte.cote, z.y1 + 2); j++) {
      const l = vue.carriere!.lignes[j]!;
      for (let k = 0; k < l.length; k += 2) for (let i = Math.max(l[k]!, Math.floor(z.x0) - 2); i < Math.min(l[k + 1]!, z.x1 + 2); i++) {
        sol.rect(i - 0.02, j - 0.02, 1.04, 1.04);
        for (const [dx, dy] of COTES) {
          if (enCarriere(vue, i + dx, j + dy) || !estMontagne(carte, i + dx, j + dy)) continue;
          const [mx, my] = [i + 0.5 + dx / 2, j + 0.5 + dy / 2];
          bord.moveTo(mx - dy / 2, my - dx / 2);
          bord.lineTo(mx + dy / 2, my + dx / 2);
        }
      }
    }
    const [a, b] = [lireCouleur('#dcc9a2'), lireCouleur('#eceef0')];
    ctx.fillStyle = css([0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * climat.neige * 0.8) as [number, number, number]);
    ctx.fill(sol);
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.encre;
    ctx.lineWidth = Math.max(0.12, 1.4 * px);
    ctx.stroke(bord);
  }
  for (const b of bouches) {
    const r = Math.max(0.6, 4 * px);
    if (!pres(b, z, r * 2)) continue;
    const arc = (k: number): void => {
      ctx.beginPath();
      ctx.moveTo(b.x - r * k, b.y + r * 0.7 * k);
      ctx.lineTo(b.x - r * k, b.y);
      ctx.arc(b.x, b.y, r * k, Math.PI, 0);
      ctx.lineTo(b.x + r * k, b.y + r * 0.7 * k);
      ctx.closePath();
    };
    arc(1.28);
    ctx.fillStyle = PALETTE.encre;
    ctx.fill();
    arc(1);
    ctx.fillStyle = b.de === 'salle' ? eclaircir(PALETTE.pierre, 0.3) : PALETTE.boisClair;
    ctx.fill();
    arc(0.6);
    ctx.fillStyle = b.de === 'salle' ? PALETTE.bois : '#1a1020';
    ctx.fill();
  }
}

// ───────────── Sous la roche ─────────────

/** Le creux relevé autour d'un rectangle, sur un réseau fixé au monde. */
export interface Creux {
  pas: number;
  i0: number;
  j0: number;
  nx: number;
  ny: number;
  /** Distance signée à la paroi : > 0 dans le creux. */
  bord: Float32Array;
  /** 0 : galerie brute ; 1 : salle dressée. */
  dresse: Float32Array;
  /** 1 sous la montagne, 0 dehors et dans une carrière. */
  roche: Float32Array;
  /** Noir 0..1 : le fond des galeries, et la nuit loin des lumières. */
  noir: Float32Array;
  /** Neige soufflée par les bouches de mine. */
  neige: Float32Array;
  /** Lueur des lampes de mine, 0..1. */
  chaud: Float32Array | null;
  etage: number;
  estompe: boolean;
  ch: Champs;
}

function relever(carte: Carte, vue: VueRoche, z: Boite, options: OptionsSousRoche): Creux | null {
  const { ouvert, fronts, bouches } = lireVue(carte, vue);
  const e = options.echelle;
  const [cx0, cy0] = [Math.floor(z.x0) - 3, Math.floor(z.y0) - 3];
  const [cn, cm] = [Math.ceil(z.x1) + 4 - cx0, Math.ceil(z.y1) + 4 - cy0];
  // État des cases : 0 roche, 1 galerie, 2 salle, 3 dehors.
  const etat = new Uint8Array(cn * cm);
  let vide = true;
  for (let j = 0; j < cm; j++) for (let i = 0; i < cn; i++) {
    const [X, Y] = [cx0 + i, cy0 + j];
    const o = X >= 0 && X < carte.cote ? ouvert.get(Y * carte.cote + X) : undefined;
    etat[j * cn + i] = o ?? (!estMontagne(carte, X, Y) || enCarriere(vue, X, Y) ? 3 : 0);
    if (o && i > 0 && j > 0 && i < cn - 1 && j < cm - 1) vide = false;
  }
  // La case attaquée est ouverte sur une part de sa longueur : [ouvert, reste].
  const partiels = new Map<number, { o: Boite; r: Boite; t: 1 | 2 }>();
  for (const f of fronts) {
    const [i, j] = [f.x - cx0, f.y - cy0];
    if (f.forme === 'carriere' || i < 0 || j < 0 || i >= cn || j >= cm) continue;
    const c = { x0: f.x, y0: f.y, x1: f.x + 1, y1: f.y + 1 };
    const [o, r] = [{ ...c }, { ...c }];
    if (f.dx > 0) o.x1 = r.x0 = f.x + f.part;
    else if (f.dx < 0) o.x0 = r.x1 = f.x + 1 - f.part;
    else if (f.dy > 0) o.y1 = r.y0 = f.y + f.part;
    else o.y0 = r.y1 = f.y + 1 - f.part;
    partiels.set(j * cn + i, { o, r, t: f.forme === 'salle' ? SALLE : GALERIE });
    vide = false;
  }
  if (vide) return null;
  const pas = e >= 16 ? 0.125 : 0.25;
  const [i0, j0] = [Math.floor(z.x0 / pas) - 1, Math.floor(z.y0 / pas) - 1];
  const [nx, ny] = [Math.ceil(z.x1 / pas) - i0 + 3, Math.ceil(z.y1 / pas) - j0 + 3];
  const champ = (): Float32Array => new Float32Array(nx * ny);
  const [bord, dresse, roche, noir, neige] = [champ(), champ(), champ(), champ(), champ()];
  const ecart = (x: number, y: number, b: Boite): number => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1));
  const plein = { x0: 0, y0: 0, x1: 0, y1: 0 };
  const lampes = options.lumieres ?? [];
  const nuit = options.nuit ?? 0;
  const etage = Math.round(options.etage ?? -1);
  const { sombre } = aspectEtage(etage);
  const estompe = !!options.estompe;
  const feux = estompe ? [] : feuxDeMine(carte, ouvert, fronts, options, etage).filter((q) => pres(q, z, q.rayon + 1));
  const chaud = feux.length ? champ() : null;
  for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
    // Un cheveu à côté de l'arête : un point du réseau n'appartient jamais à deux cases.
    const [x, y] = [(i0 + a) * pas + 1e-4, (j0 + b) * pas + 1e-4];
    const [ci, cj] = [Math.floor(x) - cx0, Math.floor(y) - cy0];
    const n = b * nx + a;
    let [mur, creux, type, proche] = [1.5, 9, 0, 0];
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const k = (cj + v) * cn + ci + u;
      const t = etat[k]!;
      const p = partiels.get(k);
      plein.x1 = (plein.x0 = cx0 + ci + u) + 1;
      plein.y1 = (plein.y0 = cy0 + cj + v) + 1;
      if (t === 0) mur = Math.min(mur, ecart(x, y, p ? p.r : plein));
      if (t === GALERIE || t === SALLE || p) {
        const d = ecart(x, y, p ? p.o : plein);
        if (d < creux) [creux, type, proche] = [d, p ? p.t : t, (cj + v + cy0) * carte.cote + ci + u + cx0];
      }
    }
    roche[n] = etat[cj * cn + ci] === 3 ? 0 : 1;
    bord[n] = mur > 0 ? mur : -creux;
    dresse[n] = type === SALLE ? 1 : 0;
    if (creux > 1) continue;
    let jour = 0;
    let souffle = 0;
    for (const q of bouches) {
      if (Math.abs(q.x - x) > PORTEE_JOUR || Math.abs(q.y - y) > PORTEE_JOUR) continue;
      const d = Math.hypot(q.x - x, q.y - y);
      jour = Math.max(jour, palier(PORTEE_JOUR - 1, 0.5, d) * (q.de === 'salle' ? 0.35 : 1));
      if (q.de === 'galerie') souffle = Math.max(souffle, palier(1.9, 0.3, Math.max(0, d - (q.largeur - 1) / 2)));
    }
    // De jour, une demeure reste claire : on y vit ; une galerie s'assombrit en s'éloignant de la bouche.
    let ombre = (type === SALLE ? 0.1 : 0.4) * (1 - jour);
    if (nuit > 0) {
      let eclaire = 0;
      for (const q of lampes) {
        const d = Math.hypot(q.x - x, q.y - y);
        if (q.remplit ? d > 40 : d > q.rayon) continue;
        if (q.decoupe && !dansPolygone(x, y, q.decoupe, 0.35)) continue;
        eclaire = Math.max(eclaire, q.remplit ? q.intensite * q.remplit : borner01(q.intensite * 1.3) * palier(q.rayon, q.rayon * 0.2, d));
      }
      ombre = ombre * (1 - nuit) + nuit * 0.86 * (1 - borner01(eclaire * 1.15));
    }
    // Au fond, ni jour ni nuit : seules les lampes comptent.
    if (etage <= -2) ombre = sombre;
    if (chaud) {
      let clair = 0;
      for (const q of feux) {
        const d = Math.hypot(q.x - x, q.y - y);
        if (d < q.rayon && q.cases.has(proche)) clair = 1 - (1 - clair) * (1 - q.force * palier(q.rayon, 0, d) ** 1.35);
      }
      chaud[n] = clair;
      ombre *= 1 - 0.92 * clair;
    }
    noir[n] = estompe ? 0.15 : ombre;
    neige[n] = estompe || etage <= -2 ? 0 : souffle * options.climat.neige;
  }
  return { pas, i0, j0, nx, ny, bord, dresse, roche, noir, neige, chaud, etage, estompe, ch: new Champs(carte, z.x0 - 1, z.y0 - 1, z.x1 + 1, z.y1 + 1, pasDuReseau(e), true) };
}

interface FeuDeMine extends Vec {
  rayon: number;
  force: number;
  /** Cases que la lueur atteint, de proche en proche : elle ne traverse pas la roche. */
  cases: ReadonlySet<number>;
}
/** Cases ouvertes reliées à (x, y), à moins de `portee`. */
function atteintes(ouvert: ReadonlyMap<number, 1 | 2>, cote: number, x: number, y: number, portee: number): Case[] {
  const res = [{ x: Math.floor(x), y: Math.floor(y) }];
  const vues = new Set([res[0]!.y * cote + res[0]!.x]);
  for (const c of res) for (const [dx, dy] of COTES) {
    const n = { x: c.x + dx, y: c.y + dy };
    const k = n.y * cote + n.x;
    if (vues.has(k) || !ouvert.has(k) || Math.hypot(n.x + 0.5 - x, n.y + 0.5 - y) > portee) continue;
    vues.add(k);
    res.push(n);
  }
  return res;
}
/** Lampes, ronds de lumière sous les puits et, au fond, lanterne de celui qui creuse. */
function feuxDeMine(carte: Carte, ouvert: ReadonlyMap<number, 1 | 2>, fronts: readonly Front[], o: EtageVu, etage: number): FeuDeMine[] {
  const feu = (x: number, y: number, rayon: number, force: number): FeuDeMine => ({ x, y, rayon, force, cases: new Set(atteintes(ouvert, carte.cote, x, y, rayon).map((c) => c.y * carte.cote + c.x)) });
  return [
    ...(o.lampes ?? []).map((l) => feu(l.x, l.y, PORTEE_LAMPE[l.sorte], l.sorte === 'torche' ? 0.9 : 1)),
    ...(o.puits ?? []).filter((p) => p.sens === 'arrive').map((p) => feu(p.x, p.y, PORTEE_PUITS, 0.75 * partPuits(p))),
    ...(etage <= -2 ? fronts : []).map((f) => { const q = lampeDuFront(f); return feu(q.x, q.y, 2.6, 0.85); }),
  ];
}

function dansPolygone(x: number, y: number, p: readonly Vec[], marge: number): boolean {
  let dedans = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = [p[i]!, p[j]!];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
    if (x > Math.min(a.x, b.x) - marge && x < Math.max(a.x, b.x) + marge && y > Math.min(a.y, b.y) - marge && y < Math.max(a.y, b.y) + marge) return true;
  }
  return dedans;
}

const lireCreux = (c: Creux, a: Float32Array, x: number, y: number): number => {
  const [u, v] = [x / c.pas - c.i0, y / c.pas - c.j0];
  const [i, j] = [Math.max(0, Math.min(c.nx - 2, Math.floor(u))), Math.max(0, Math.min(c.ny - 2, Math.floor(v)))];
  const k = j * c.nx + i;
  const p = a[k]! + (a[k + 1]! - a[k]!) * (u - i);
  return p + (a[k + c.nx]! + (a[k + c.nx + 1]! - a[k + c.nx]!) * (u - i) - p) * (v - j);
};

/** Sol et parois du creux, pixel par pixel. Fonction pure ; transparent partout ailleurs. */
export function peindreCreuxRoche(c: Creux, px0: number, py0: number, l: number, h: number, e: number, climat: Climat): Uint8ClampedArray<ArrayBuffer> {
  const image = new Uint8ClampedArray(l * h * 4);
  const { taches, grain } = tablesDeBruit();
  // Sous terre, pas de saison : les tons de l'été.
  const roches = [0, 1, 2, 3].map((q) => gammeFixe(MATIERES[ROCHE + q]![1]));
  const la4 = [0, 1, 2, 3].filter((m) => c.ch.contient(ROCHE + m, 0.005));
  const terre = gammeFixe(BERGE[1]);
  const [gNeige, encre, ombre, clair] = [gammeFixe(NEIGE), lireCouleur(PALETTE.encre), lireCouleur(PALETTE.fondOmbre), lireCouleur(PALETTE.jour)];
  const trait = Math.max(0.035, 0.6 / e);
  const [fr, fv, fb] = aspectEtage(c.etage).roche;
  const fin = borner01((e - 9) / 10);
  for (let j = 0; j < h; j++) {
    const y = (py0 + j + 0.5) / e;
    for (let i = 0; i < l; i++) {
      const x = (px0 + i + 0.5) / e;
      const brut = lireCreux(c, c.bord, x, y);
      if (brut < -0.7) continue;
      const dedans = lireCreux(c, c.roche, x, y);
      if (dedans <= 0.01) continue;
      const n = (f: number, d: number): number => taches[(((y * f + d + RECUL) & MASQUE) << 9) | ((x * f + d * 1.7 + RECUL) & MASQUE)]!;
      const [A, B, F] = [n(74, 19), n(140, 83), n(330, 31)];
      const s = lireCreux(c, c.dresse, x, y);
      // Paroi bosselée dans une galerie, d'aplomb dans une salle.
      const bosse = (1 - s) * (0.05 + A * 0.075 + B * 0.035) + s * B * 0.008;
      const d = brut + bosse;
      const couvre = borner01(0.5 + (d + TRANCHE) * e) * dedans;
      if (couvre <= 0.004) continue;
      let r = 0;
      let v = 0;
      let b = 0;
      let total = 0;
      const mur = d < 0;
      // Roche en place : claire sur la tranche ; polie et dallée dans une salle, mêlée de terre foulée dans une galerie.
      let ton = mur ? 0.42 - A * 0.2 - B * 0.2 : 0.2 * s - A * (0.24 - 0.12 * s) - B * (0.24 - 0.1 * s) - F * 0.08;
      ton = ton < -1 ? -1 : ton > 1 ? 1 : ton;
      const q = (((ton + 1) * DEMI) | 0) * 3;
      for (const m of la4) {
        // Une seule roche ici, le cas courant : inutile de peser.
        const w = la4.length === 1 ? 1 : c.ch.lire(ROCHE + m, x, y);
        if (w < 0.01) continue;
        total += w;
        r += roches[m]![q]! * w;
        v += roches[m]![q + 1]! * w;
        b += roches[m]![q + 2]! * w;
      }
      if (total > 0) [r, v, b] = [r / total, v / total, b / total];
      else [r, v, b] = [roches[0]![q]!, roches[0]![q + 1]!, roches[0]![q + 2]!];
      const vers = (t: ArrayLike<number>, k: number, w: number): void => {
        r += (t[k]! - r) * w;
        v += (t[k + 1]! - v) * w;
        b += (t[k + 2]! - b) * w;
      };
      let enc = borner01(0.5 + (trait - Math.abs(d + TRANCHE)) * e) * 0.9;
      if (mur) {
        // Tranche : lit de pierres taillées dans une salle, éclats dans une galerie.
        vers(clair, 0, 0.12 + 0.1 * s);
        if (s > 0.5) {
          const le = Math.floor((x + y) * 1.6 + 0.5 * Math.floor((d + TRANCHE) * 6));
          const f = (x + y) * 1.6 + 0.5 * Math.floor((d + TRANCHE) * 6) - le;
          if (f < 0.09) enc = Math.max(enc, 0.4 * fin);
        }
      } else {
        const tt = ((borner01(0.46 - A * 0.14 - B * 0.12 - F * 0.06) * 2 * DEMI) | 0) * 3;
        vers(terre, tt, (1 - s) * 0.62);
        if (s > 0) {
          // Grandes dalles d'un mètre, posées en quinconce ; joints fins et ternis.
          const rang = Math.floor(y / 0.8);
          const [u, w] = [x / 1.2 + (rang & 1) * 0.5, y / 0.8];
          const joint = Math.min((u - Math.floor(u)) * 1.2, (1 - u + Math.floor(u)) * 1.2, (w - rang) * 0.8, (1 - w + rang) * 0.8) + B * 0.012;
          vers(ombre, 0, borner01(1.3 - joint / Math.max(0.03, 0.7 / e)) * 0.42 * s * (0.35 + 0.65 * fin));
          const dalle = tirer(Math.floor(u), rang, 71) - 0.5;
          vers(dalle > 0 ? clair : ombre, 0, Math.abs(dalle) * 0.24 * s);
        }
        // Ombre de la paroi : elle tombe vers le bas et la droite.
        const la = lireCreux(c, c.bord, x - 0.2, y - 0.28) + bosse;
        const pied = palier(0.2, -0.12, la) * 0.5 + palier(0.32, 0, d) * 0.3;
        vers(ombre, 0, pied > 0.62 ? 0.62 : pied);
        const cov = lireCreux(c, c.neige, x, y);
        if (cov > 0) vers(gNeige, ((borner01(0.62 - B * 0.12) * 2 * DEMI) | 0) * 3, palier(0.35, 0.75, cov + A * 0.12 + B * 0.1) * 0.9);
      }
      enc = Math.max(enc, borner01(0.5 + (trait * 1.15 - Math.abs(d)) * e) * 0.92);
      if (c.etage <= -2) [r, v, b] = [r * fr, v * fv, b * fb];
      vers(encre, 0, enc);
      const g = grain[(((y * 150 + RECUL) & MASQUE) << 9) | ((x * 150 + RECUL) & MASQUE)]! * 5 * fin;
      const lum = 1 - lireCreux(c, c.noir, x, y);
      const o = (j * l + i) * 4;
      if (c.estompe) {
        // Un souvenir de l'étage : du gris, à peine violet.
        const gris = 0.3 * r + 0.55 * v + 0.15 * b;
        image[o] = gris * 0.92 + 14;
        image[o + 1] = gris * 0.86 + 12;
        image[o + 2] = gris * 0.92 + 22;
        image[o + 3] = 255 * couvre * PALEUR_ESTOMPE;
        continue;
      }
      const lueur = c.chaud ? lireCreux(c, c.chaud, x, y) : 0;
      if (lueur > 0.004) {
        // La flamme dore : le bleu se perd, et tout près la pierre prend la couleur du feu.
        const w = lueur * lueur * 0.2;
        r = r * (1 + 0.3 * lueur) * (1 - w) + 255 * w;
        v = v * (1 + 0.1 * lueur) * (1 - w) + 196 * w;
        b = b * (1 - 0.22 * lueur) * (1 - w) + 104 * w;
      }
      image[o] = (r - g) * lum + 10 * (1 - lum);
      image[o + 1] = (v - g) * lum + 8 * (1 - lum);
      image[o + 2] = (b - g) * lum + 16 * (1 - lum);
      image[o + 3] = 255 * couvre;
    }
  }
  return image;
}

/** Creux d'un rectangle, prêt pour `peindreCreuxRoche` ; null s'il n'y en a pas. */
export const creuxEn = (carte: Carte, vue: VueRoche, z: Boite, options: OptionsSousRoche): Creux | null => relever(carte, vue, z, options);

/**
 * Galeries et demeures « toit ouvert », sur fond transparent : à montrer et à effacer comme l'intérieur d'une maison, sous les
 * meubles et les gens. Même repère que `dessinerTerrain`. Ne peint rien en vue de loin, ni là où rien n'est creusé.
 */
export function dessinerSousRoche(ctx: Toile, carte: Carte, vue: VueRoche, x: number, y: number, largeur: number, hauteur: number, options: OptionsSousRoche): void {
  if (options.simplifie) return;
  const { echelle: e, climat, filons = [], nuit = 0 } = options;
  const { ouvert, fronts, bouches } = lireVue(carte, vue);
  const zone = { x0: x, y0: y, x1: x + largeur, y1: y + hauteur };
  // Le rectangle utile : les cases creusées qui s'y trouvent, et leur tranche.
  const u = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const voir = (i: number, j: number): void => {
    if (i > zone.x1 + 1 || i < x - 2 || j > zone.y1 + 1 || j < y - 2) return;
    [u.x0, u.y0, u.x1, u.y1] = [Math.min(u.x0, i - 0.75), Math.min(u.y0, j - 0.75), Math.max(u.x1, i + 1.75), Math.max(u.y1, j + 1.75)];
  };
  for (const k of ouvert.keys()) voir(k % carte.cote, Math.floor(k / carte.cote));
  for (const f of fronts) if (f.forme !== 'carriere') voir(f.x, f.y);
  const z = { x0: Math.max(u.x0, x), y0: Math.max(u.y0, y), x1: Math.min(u.x1, zone.x1), y1: Math.min(u.y1, zone.y1) };
  if (z.x0 >= z.x1 || z.y0 >= z.y1) return;
  const c = relever(carte, vue, z, options);
  if (!c) return;
  const { etage, estompe } = c;
  const [gx, gy] = [grille(z.x0, z.x1 - z.x0, e), grille(z.y0, z.y1 - z.y0, e)];
  const image = peindreCreuxRoche(c, gx.p0, gy.p0, gx.n, gy.n, e, climat);
  cadrer(ctx, x, y, largeur, hauteur, (t) => {
    poserImage(t, image, gx.n, gy.n, gx.p0, gy.p0, e, 0, 0);
    const noirEn = (p: Vec): number => (pres(p, z, 0) ? lireCreux(c, c.noir, p.x, p.y) : lireCreux(c, c.noir, Math.max(z.x0, Math.min(z.x1, p.x)), Math.max(z.y0, Math.min(z.y1, p.y))));
    // Minerai dans la tranche, tout autour du creux, et quelques éclats au pied des parois.
    if (!estompe && (etage <= -2 || nuit < 0.9 || options.lumieres?.length || options.lampes?.length)) {
      grains(t, z, e, filons, (X, Y) => {
        const p = { x: X, y: Y };
        if (!pres(p, z, 0.4) || lireCreux(c, c.roche, X, Y) < 0.5) return 0;
        const d = lireCreux(c, c.bord, X, Y);
        return palier(-0.46, -0.3, d) * (d > 0.05 ? palier(0.4, 0.1, d) * 0.7 : 1) * (etage <= -2 ? palier(1.1, 0.25, noirEn(p)) : palier(0.72, 0.35, noirEn(p)));
      });
    }
    if (estompe) {
      t.globalAlpha *= PALEUR_ESTOMPE;
      for (const s of vue.etais) if (pres(s, z, 1.4)) etai(t, s, 0.2, carte.cote, ouvert, etage, true);
      for (const p of options.puits ?? []) if (p.sens === 'descend' && pres(p, z, 1)) dessinerPuitsMine(t, p.x, p.y, { part: partPuits(p), etage });
      return;
    }
    for (const p of options.puits ?? []) if (pres(p, z, 1.2)) (p.sens === 'descend' ? dessinerPuitsMine : dessinerPiedEchelle)(t, p.x, p.y, { part: partPuits(p), etage });
    // Façade d'une demeure : maçonnerie partout où une salle s'ouvre dehors, sauf à la porte.
    for (const b of bouches) if (pres(b, z, 7)) facade(t, b, carte, vue, ouvert, z, noirEn);
    // Le puits a déjà ses madriers : pas de cadre par-dessus.
    const surPuits = (s: Vec): boolean => !!options.puits?.some((p) => Math.floor(p.x) === Math.floor(s.x) && Math.floor(p.y) === Math.floor(s.y));
    for (const s of vue.etais) if (pres(s, z, 1.4) && !surPuits(s)) etai(t, s, noirEn(s), carte.cote, ouvert, etage);
    for (const f of fronts) if (f.forme !== 'carriere' && pres({ x: f.x + 0.5, y: f.y + 0.5 }, z, 1.5)) {
      const [m, w] = [f.part - 0.28, 0.26];
      const o = { x: f.x + 0.5 + f.dx * (m - 0.5), y: f.y + 0.5 + f.dy * (m - 0.5) };
      const ton = MATIERES[ROCHE + ROCHES.indexOf(typeRoche(carte, f.x, f.y))]![0];
      dessinerDeblais(t, o.x - f.dy * w * 0.6, o.y + f.dx * w * 0.6, 0.27, assombrir(eclaircir(ton[1], 0.1), noirEn(o) * 0.8), f.x + f.y);
      const q = lampeDuFront(f);
      lanterne(t, q.x, q.y, nuit);
    }
    for (const l of options.lampes ?? []) if (pres(l, z, 0.6)) dessinerLampeMine(t, l.x, l.y, l.sorte, options.temps);
  });
}

/** Cadre de bois en travers de la galerie (une poutre, deux poteaux) ; un gros poteau seul là où elle s'élargit en chambre. */
function etai(ctx: Ctx, pose: { x: number; y: number; angle: number }, noir: number, cote: number, ouvert: ReadonlyMap<number, 1 | 2>, etage = -1, gris = false): void {
  const g = Math.round(pose.x * 7 + pose.y * 13);
  // Plus bas, la montagne pèse davantage : poutres plus grosses, puis cerclées de fer.
  const gros = 1 + 0.12 * (-Math.max(-5, Math.min(-1, etage)) - 1);
  const sombre = (c: string): string => assombrir(gris ? '#9a909a' : c, noir * 0.85);
  const libre = (dx: number, dy: number): boolean => ouvert.has((Math.floor(pose.y) + dy) * cote + Math.floor(pose.x) + dx);
  const [enX, enY] = [libre(-1, 0) || libre(1, 0), libre(0, -1) || libre(0, 1)];
  if (enX && enY) {
    const pied = rectangle(pose.x, pose.y, 0.34 * gros, 0.34 * gros, (hacher(g, 1) - 0.5) * 0.3);
    ombreContact(ctx, pied.map((q) => ({ x: q.x + 0.1, y: q.y + 0.14 })), 0.12, 0.5);
    polygoneEncre(ctx, pied, sombre(PALETTE.bois), { ep: TRAIT.moyen, graine: g });
    polygoneEncre(ctx, rectangle(pose.x, pose.y, 0.6, 0.17, (g % 2) * (Math.PI / 2)), sombre(PALETTE.boisClair), { ep: TRAIT.fin * 1.3, graine: g });
    return;
  }
  // La direction vient de la galerie elle-même ; `angle` tranche pour une case isolée.
  const s = { ...pose, angle: enX ? 0 : enY ? Math.PI / 2 : pose.angle };
  const poutre = rectangle(s.x, s.y, 0.2 * gros, 1.36, s.angle + (hacher(g, 1) - 0.5) * 0.08);
  ombreContact(ctx, poutre.map((q) => ({ x: q.x + 0.09, y: q.y + 0.13 })), 0.1, 0.5);
  polygoneEncre(ctx, poutre, sombre(varierDe(PALETTE.boisClair, hacher(g, 2), 0.5, 0.12)), { ep: TRAIT.moyen, graine: g });
  if (noir < 0.6) biseau(ctx, poutre, 0.06, 0.9);
  for (const c of [-1, 1]) {
    const q = { x: s.x - Math.sin(s.angle) * c * 0.6, y: s.y + Math.cos(s.angle) * c * 0.6 };
    polygoneEncre(ctx, rectangle(q.x, q.y, 0.25 * gros, 0.25, s.angle), sombre(PALETTE.bois), { ep: TRAIT.moyen, graine: g + c });
    if (etage <= -4 && !gris) polygoneEncre(ctx, rectangle(s.x - Math.sin(s.angle) * c * 0.3, s.y + Math.cos(s.angle) * c * 0.3, 0.2 * gros + 0.03, 0.09, s.angle), sombre('#6d6c78'), { ep: TRAIT.fin, graine: g });
  }
}

function facade(ctx: Ctx, b: Bouche, carte: Carte, vue: VueRoche, ouvert: ReadonlyMap<number, 1 | 2>, z: Boite, noirEn: (p: Vec) => number): void {
  const [ax, ay] = [Math.round(Math.cos(b.angle)), Math.round(Math.sin(b.angle))];
  if (b.de === 'galerie') {
    // Le premier cadre de la mine, au seuil.
    const chapeau = rectangle(b.x - ax * 0.12, b.y - ay * 0.12, 0.24, b.largeur + 0.5, b.angle);
    ombreContact(ctx, chapeau, 0.12, 0.5);
    polygoneEncre(ctx, chapeau, assombrir(PALETTE.boisClair, noirEn(b) * 0.85), { ep: TRAIT.moyen, graine: b.x + b.y });
    return;
  }
  const c = { x: Math.floor(b.x - ax * 0.5), y: Math.floor(b.y - ay * 0.5) };
  const ici = (k: number): boolean => {
    const [X, Y] = [c.x - ay * k, c.y + ax * k];
    return ouvert.get(Y * carte.cote + X) === SALLE && (!estMontagne(carte, X + ax, Y + ay) || enCarriere(vue, X + ax, Y + ay));
  };
  const ton = MATIERES[ROCHE + ROCHES.indexOf(typeRoche(carte, c.x, c.y))]![0];
  for (const s of [-1, 1]) for (let k = s; Math.abs(k) <= 12 && ici(k); k += s) for (const m of [-0.25, 0.25]) {
    const p = { x: b.x - ax * 0.15 - ay * (k + m), y: b.y - ay * 0.15 + ax * (k + m) };
    if (!pres(p, z, 0.6)) continue;
    const g = Math.round(p.x * 40 + p.y * 70);
    const bloc = rectangle(p.x, p.y, 0.32, 0.5, b.angle);
    polygoneEncre(ctx, bloc, assombrir(varierDe(eclaircir(ton[1], 0.22), hacher(g, 1), 0.5, 0.1), noirEn(p) * 0.85), { ep: TRAIT.moyen, graine: g });
  }
  // Porte entrouverte vers dedans.
  const gond = { x: b.x - ax * 0.12 + ay * 0.46, y: b.y - ay * 0.12 - ax * 0.46 };
  const a = b.angle + Math.PI - 0.5;
  const battant = rectangle(gond.x + Math.cos(a) * 0.45, gond.y + Math.sin(a) * 0.45, 0.92, 0.1, a);
  ombreContact(ctx, battant, 0.1, 0.45);
  polygoneEncre(ctx, battant, assombrir(PALETTE.bois, noirEn(b) * 0.85), { ep: TRAIT.moyen, graine: 3 });
}

const lampeDuFront = (f: Front): Vec => ({ x: f.x + 0.5 + f.dx * (f.part - 0.9) + f.dy * 0.3, y: f.y + 0.5 + f.dy * (f.part - 0.9) - f.dx * 0.3 });
function lanterne(ctx: Ctx, x: number, y: number, nuit: number): void {
  const corps = ovale(x, y, 0.11, 0.11, 2, 0.03);
  ombreContact(ctx, corps, 0.08, 0.5);
  remplir(ctx, corps, PALETTE.fer);
  remplir(ctx, ovale(x, y, 0.07, 0.07, 3, 0.03), nuit > 0.02 ? PALETTE.vitreEclairee : eclaircir(PALETTE.lumiereChaude, 0.1));
  contourEncre(ctx, corps, { ep: TRAIT.fin * 1.3 });
}

/** Contour extérieur d'un groupe de cases, dans l'ordre. */
export function contourCases(cases: readonly Case[]): Vec[] {
  const dedans = new Set(cases.map((c) => `${c.x},${c.y}`));
  const suite = new Map<string, Vec[]>();
  const cote = (ax: number, ay: number, bx: number, by: number): void => void (suite.get(`${ax},${ay}`)?.push({ x: bx, y: by }) ?? suite.set(`${ax},${ay}`, [{ x: bx, y: by }]));
  for (const { x, y } of cases) {
    if (!dedans.has(`${x},${y - 1}`)) cote(x, y, x + 1, y);
    if (!dedans.has(`${x + 1},${y}`)) cote(x + 1, y, x + 1, y + 1);
    if (!dedans.has(`${x},${y + 1}`)) cote(x + 1, y + 1, x, y + 1);
    if (!dedans.has(`${x - 1},${y}`)) cote(x, y + 1, x, y);
  }
  let mieux: Vec[] = [];
  let max = 0;
  while (suite.size) {
    const [debut] = suite.keys();
    let p = { x: Number(debut!.split(',')[0]), y: Number(debut!.split(',')[1]) };
    let sens = { x: 1, y: 0 };
    const boucle: Vec[] = [];
    let aire = 0;
    for (;;) {
      const k = `${p.x},${p.y}`;
      const choix = suite.get(k);
      if (!choix) break;
      // Deux cases qui se touchent par un coin : on tourne vers l'intérieur, pour ne pas sauter dans l'autre.
      const q = choix.length > 1 ? choix.reduce((m, c) => (sens.x * (c.y - p.y) - sens.y * (c.x - p.x) > sens.x * (m.y - p.y) - sens.y * (m.x - p.x) ? c : m)) : choix[0]!;
      if (choix.length > 1) choix.splice(choix.indexOf(q), 1);
      else suite.delete(k);
      const s = { x: q.x - p.x, y: q.y - p.y };
      if (!boucle.length || s.x !== sens.x || s.y !== sens.y) boucle.push(p);
      sens = s;
      aire += p.x * q.y - q.x * p.y;
      p = q;
    }
    if (aire > max) [mieux, max] = [boucle, aire];
  }
  return mieux;
}

/**
 * Lumières de la montagne ouverte. `sources` : celles des meubles posés dans la roche (`lumieres(env)` de leurs dessins), que
 * les parois arrêtent ; une salle éclairée est claire jusque dans les coins, une salle sans feu ni bougie reste noire.
 * S'y ajoutent la lanterne de ceux qui creusent, les lampes de mine et le rond de lumière sous les puits (`etage`). À ne donner au moteur que si la montagne est ouverte.
 */
export function lumieresRoche(carte: Carte, vue: VueRoche, sources: readonly Lumiere[] = [], etage: EtageVu = {}): Lumiere[] {
  const { ouvert, fronts } = lireVue(carte, vue);
  const res: Lumiere[] = [];
  for (const d of vue.demeures) {
    const dedans = new Set(d.cases.map((c) => `${c.x},${c.y}`));
    const ici = sources.filter((s) => dedans.has(`${Math.floor(s.x)},${Math.floor(s.y)}`));
    if (!ici.length) continue;
    const decoupe = contourCases(d.cases);
    res.push(lumiereAmbiance(decoupe, clarte(ici, d.surface)), ...ici.map((s) => ({ ...s, decoupe })));
  }
  for (const f of fronts) {
    if (f.forme === 'carriere' || f.premier) continue;
    // La lueur suit le creux : les cases ouvertes de proche en proche, sur quatre mètres.
    const cases = atteintes(ouvert, carte.cote, f.x + 0.5, f.y + 0.5, 4);
    const p = lampeDuFront(f);
    res.push({ ...lumiereFlamme(p.x, p.y, 3.6, 0.95), decoupe: contourCases(cases) });
  }
  const lampe = (x: number, y: number, rayon: number, intensite: number): void => void res.push({ ...lumiereFlamme(x, y, rayon, intensite), decoupe: contourCases(atteintes(ouvert, carte.cote, x, y, rayon)) });
  for (const l of etage.lampes ?? []) lampe(l.x, l.y, PORTEE_LAMPE[l.sorte], intensiteLampe(l.sorte));
  for (const p of etage.puits ?? []) if (p.sens === 'arrive' && partPuits(p) >= 1) lampe(p.x, p.y, PORTEE_PUITS, intensiteLampe('puits'));
  return res;
}

// ───────────── Projets ─────────────

const TEINTES = { carriere: '#ffd987', galerie: '#ffe9c4', salle: '#c9ecff' } as const;

/** Ce qui reste à creuser : un voile clair et son pourtour en pointillé ; la case attaquée se remplit. Se pose sur les deux autres dessins, montagne ouverte ou non. */
export function dessinerProjetsRoche(ctx: Toile, vue: VueRoche, x: number, y: number, largeur: number, hauteur: number, options: Pick<OptionsRoche, 'echelle' | 'grossissement'>): void {
  const zone = { x0: x, y0: y, x1: x + largeur, y1: y + hauteur };
  const px = (options.grossissement ?? 1) / options.echelle;
  const utiles = vue.projets.filter((p) => p.reste.some((c) => pres({ x: c.x + 0.5, y: c.y + 0.5 }, zone, 1)));
  if (!utiles.length) return;
  cadrer(ctx, x, y, largeur, hauteur, (t) => {
    t.lineCap = 'round';
    for (const p of utiles) {
      const la = new Set(p.reste.map((c) => `${c.x},${c.y}`));
      const [voile, tirets, fait] = [new Path2D(), new Path2D(), new Path2D()];
      // De loin, un tiret par mètre se fondrait dans le suivant : le trait devient plein.
      const plein = px > 0.16;
      for (const c of p.reste) {
        if (!pres({ x: c.x + 0.5, y: c.y + 0.5 }, zone, 1)) continue;
        voile.rect(c.x, c.y, 1, 1);
        for (const [dx, dy] of COTES) {
          if (la.has(`${c.x + dx},${c.y + dy}`)) continue;
          const [mx, my] = [c.x + 0.5 + dx * 0.5, c.y + 0.5 + dy * 0.5];
          for (const [a, b] of plein ? [[-0.5, 0.5]] as const : [[-0.42, -0.12], [0.12, 0.42]] as const) {
            tirets.moveTo(mx + Math.abs(dy) * a, my + Math.abs(dx) * a);
            tirets.lineTo(mx + Math.abs(dy) * b, my + Math.abs(dx) * b);
          }
        }
      }
      const f = p.front;
      if (f && pres({ x: f.x + 0.5, y: f.y + 0.5 }, zone, 1)) {
        const q = Math.floor(f.part * QUARTS + 1e-6) / QUARTS;
        fait.rect(f.x + 0.1, f.y + 0.9 - 0.8 * q, 0.8, 0.8 * q);
      }
      t.fillStyle = alpha(TEINTES[p.forme], 0.16);
      t.fill(voile);
      t.fillStyle = alpha(TEINTES[p.forme], 0.32);
      t.fill(fait);
      t.strokeStyle = alpha(PALETTE.encre, 0.75);
      t.lineWidth = Math.max(0.13, 3 * px);
      t.stroke(tirets);
      t.strokeStyle = TEINTES[p.forme];
      t.lineWidth = Math.max(0.065, 1.5 * px);
      t.stroke(tirets);
    }
  });
}
