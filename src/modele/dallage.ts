import { ficheExterieur } from '../donnees/exterieur';
import { SOLS } from '../donnees/materiaux';
import { type Cout, additionner, coutRecette, recettePoste } from '../economie/couts';
import { COTE_DALLE, type Dallage, type EtatJeu, type Masque } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { contoursMonde, numeros } from './etat';
import { boite, contient, croix, moins, projeter } from './geometrie';
import { batisAutour, objetsAutour, tracesAutour } from './index-spatial';
import { type Case, ajouterPlages, boiteMasque, casesDes, contientCase, masqueVide, nombreCases, plagesDe, retirerPlages } from './masque';
import { LIEU_PROTEGE, gene, lieuxDe, rayonSauvage, sauvagesPres } from './monde';
import { mursMonde } from './murs-monde';
import { SANS_SOL } from './plan';
import { estRoute } from './ponts';
import { rayonPied, segmentsTrace } from './regles';
import { POSITION_ILLISIBLE, type ResultatDetaille, echec } from './resultat';

/**
 * Sol peint dehors : terrasse, cour pavée, parvis. Il ne dépend d'aucune pièce. Les cases font un demi-mètre (`COTE_DALLE`) ;
 * partout ici, une `Case` se compte dans cette grille, pas en mètres.
 *
 * Une maison posée sur un sol peint le cache sans l'effacer : si elle s'en va, la terrasse est toujours là.
 */

const K = COTE_DALLE;
const enCase = (v: number): number => Math.floor(v / K);
const centre = (c: Case): Vec => ({ x: (c.x + 0.5) * K, y: (c.y + 0.5) * K });
const carreau = (c: Case): Vec[] => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => ({ x: (c.x + x!) * K, y: (c.y + y!) * K }));
const grilleDe = (etat: EtatJeu): { largeur: number; hauteur: number } => ({ largeur: Math.floor(etat.terrain.largeur / K), hauteur: Math.floor(etat.terrain.hauteur / K) });

/** Largeurs de pinceau proposées (m). */
export const PINCEAUX_SOL = [0.5, 1, 2, 4] as const;
export const RAISONS_SOL = {
  chezSoi: 'On ne peint que sur ton terrain.',
  piece: 'Le sol d’une pièce se change dans son menu.',
  pied: 'Le sol se peint autour des arbres et des rochers.',
  lieu: LIEU_PROTEGE,
  ouverte: 'Cette zone n’est pas fermée.',
  vide: 'Il n’y a pas de sol peint ici.',
  inconnu: 'Ce sol n’existe pas.',
} as const;

/** Cases sous un pinceau de cette largeur (m), promené sans trou le long des points du doigt. */
export function casesPinceauSol(etat: EtatJeu, points: readonly Vec[], largeurM: number): Case[] {
  const { largeur, hauteur } = grilleDe(etat);
  const r = Math.max(K, Math.min(20, largeurM)) / 2;
  const vues = new Set<number>();
  points.forEach((b, i) => {
    const a = points[i - 1] ?? b;
    if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) return;
    const [y0, y1] = [Math.max(0, enCase(Math.min(a.y, b.y) - r)), Math.min(hauteur - 1, enCase(Math.max(a.y, b.y) + r))];
    const [x0, x1] = [Math.max(0, enCase(Math.min(a.x, b.x) - r)), Math.min(largeur - 1, enCase(Math.max(a.x, b.x) + r))];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      // La case touchée est toujours prise, même par le plus petit pinceau.
      if (projeter(centre({ x, y }), a, b).d <= r + 1e-9 || (enCase(b.x) === x && enCase(b.y) === y)) vues.add(y * largeur + x);
    }
  });
  return [...vues].map((k) => ({ x: k % largeur, y: Math.floor(k / largeur) }));
}

type Raison = 'chezSoi' | 'piece' | 'pied' | 'lieu';
/** Trie des cases : celles où l'on peut peindre, et les autres avec la raison. */
function trier(etat: EtatJeu, cases: Iterable<Case>): { bonnes: Case[]; refusees: { c: Case; raison: Raison }[] } {
  const { largeur, hauteur } = grilleDe(etat);
  const plages = plagesDe(cases, largeur, hauteur);
  const toutes = [...casesDes(plages)];
  if (!toutes.length) return { bonnes: [], refusees: [] };
  const refus = new Map<number, Raison>();
  const possede = etat.carte?.possede;
  if (possede) for (const c of toutes) if (!contientCase(possede, Math.floor(c.x * K), Math.floor(c.y * K))) refus.set(c.y * largeur + c.x, 'chezSoi');
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const c of toutes) [b.x0, b.y0, b.x1, b.y1] = [Math.min(b.x0, c.x * K), Math.min(b.y0, c.y * K), Math.max(b.x1, (c.x + 1) * K), Math.max(b.y1, (c.y + 1) * K)];
  /** Refuse les cases dont le centre est dans cette forme ; on ne regarde que son cadre. */
  const ecarter = (z: { x0: number; y0: number; x1: number; y1: number }, dedans: (p: Vec) => boolean, raison: Raison): void => {
    for (let y = Math.max(enCase(b.y0), enCase(z.y0)); y <= enCase(z.y1) && y * K < b.y1; y++) for (let x = Math.max(enCase(b.x0), enCase(z.x0)); x <= enCase(z.x1) && x * K < b.x1; x++) {
      const k = y * largeur + x;
      if (!refus.has(k) && dedans(centre({ x, y }))) refus.set(k, raison);
    }
  };
  const rond = (o: Vec, r: number, raison: Raison): void => ecarter({ x0: o.x - r, y0: o.y - r, x1: o.x + r, y1: o.y + r }, (p) => Math.hypot(p.x - o.x, p.y - o.y) < r, raison);
  // Sous un toit sans sol (une halle), on peint comme dehors.
  for (const m of batisAutour(etat, b)) contoursMonde(m).forEach((c, i) => { if (m.pieces[i]!.sol !== SANS_SOL) ecarter(boite(c), (p) => contient(c, p), 'piece'); });
  for (const e of objetsAutour(etat, b)) if (ficheExterieur(e.type)?.categorie === 'arbre' || e.type === 'rocher') rond(e, rayonPied(e), 'pied');
  if (etat.carte) {
    for (const s of sauvagesPres(etat, b)) if (gene(s)) rond(s, rayonSauvage(s), 'pied');
    for (const l of lieuxDe(etat)) rond(l, l.rayon, 'lieu');
  }
  const bonnes: Case[] = [];
  const refusees: { c: Case; raison: Raison }[] = [];
  for (const c of toutes) {
    const raison = refus.get(c.y * largeur + c.x);
    if (raison) refusees.push({ c, raison });
    else bonnes.push(c);
  }
  return { bonnes, refusees };
}

export interface DevisSol {
  /** Cases qui changeraient ; celles qui ont déjà ce sol n'y sont pas. */
  acceptees: Case[];
  /** Cases peintes où rien ne se posera. */
  refusees: Case[];
  /** m² */
  surface: number;
  /** Au mètre carré, le même prix que le sol d'une pièce. Nul pour la gomme. */
  cout: Cout;
  /** Pourquoi rien, ou pas tout, n'est accepté. */
  raison?: string;
}
/** Coût d'une surface de sol (m²), dedans comme dehors. */
export const coutSol = (sol: string, surface: number): Cout => coutRecette(recettePoste('sol', sol), surface);
const RIEN: Cout = { materiaux: {}, coutMateriaux: 0, jours: 0, mainDoeuvre: 0, total: 0 };

/** Ce que ferait `peindreSol`, ou `gommerSol` si `sol` est null : à montrer pendant que le doigt peint. */
export function devisSol(etat: EtatJeu, cases: Iterable<Case>, sol: string | null): DevisSol {
  if (sol === null) {
    const { largeur, hauteur } = grilleDe(etat);
    const acceptees = [...casesDes(plagesDe(cases, largeur, hauteur))].filter((c) => dallageDe(etat, c));
    return { acceptees, refusees: [], surface: acceptees.length * K * K, cout: RIEN, ...(!acceptees.length && { raison: RAISONS_SOL.vide }) };
  }
  if (!Object.hasOwn(SOLS, sol)) return { acceptees: [], refusees: [], surface: 0, cout: RIEN, raison: RAISONS_SOL.inconnu };
  const { bonnes, refusees } = trier(etat, cases);
  const acceptees = bonnes.filter((c) => dallageDe(etat, c)?.sol !== sol);
  const surface = acceptees.length * K * K;
  const [premiere] = refusees;
  return { acceptees, refusees: refusees.map((r) => r.c), surface, cout: coutSol(sol, surface), ...(premiere && { raison: RAISONS_SOL[premiere.raison] }) };
}

const dallageDe = (etat: EtatJeu, c: Case): Dallage | undefined => etat.dallages?.find((d) => contientCase(d.cases, c.x, c.y));
/** Matériau peint sous ce point du monde, ou null. Vrai même sous une maison posée dessus : `pieceSous` passe avant. */
export const solPeintEn = (etat: EtatJeu, p: Vec): string | null => dallageDe(etat, { x: enCase(p.x), y: enCase(p.y) })?.sol ?? null;
/** Boîte d'un dallage dans le monde (m), ou null s'il est vide. */
export function boiteDallage(d: Dallage): { x0: number; y0: number; x1: number; y1: number } | null {
  const b = boiteMasque(d.cases);
  return b && { x0: b.x0 * K, y0: b.y0 * K, x1: b.x1 * K, y1: b.y1 * K };
}

/** L'état avec ces dallages ; sans le champ quand il n'y en a plus. */
export function avecDallages(etat: EtatJeu, dallages: readonly Dallage[]): EtatJeu {
  const pleins = dallages.filter((d) => d.cases.lignes.some((l) => l.length));
  const { dallages: _avant, ...reste } = etat;
  return pleins.length ? { ...reste, dallages: pleins } : reste;
}
const sans = (d: Dallage, plages: ReadonlyMap<number, readonly number[]>): Dallage => {
  const cases = retirerPlages(d.cases, plages);
  return cases === d.cases ? d : { ...d, cases };
};

/** Peint ces cases. Ce qui ne peut pas l'être est laissé ; refusé seulement s'il ne reste rien. Un autre sol déjà là est remplacé. */
export function peindreSol(etat: EtatJeu, cases: Iterable<Case>, sol: string): ResultatDetaille {
  if (!Object.hasOwn(SOLS, sol)) return echec(RAISONS_SOL.inconnu);
  const { bonnes, refusees } = trier(etat, cases);
  if (!bonnes.length) return refusees[0] ? echec(RAISONS_SOL[refusees[0].raison], carreau(refusees[0].c)) : echec(RAISONS_SOL.chezSoi);
  const { largeur, hauteur } = grilleDe(etat);
  const plages = plagesDe(bonnes, largeur, hauteur);
  const avant = etat.dallages ?? [];
  const mien = avant.find((d) => d.sol === sol);
  const peint = ajouterPlages(mien?.cases ?? masqueVide(largeur, hauteur), plages);
  if (mien && peint === mien.cases) return { ok: true, etat };
  const n = numeros(etat);
  let neuf: Dallage;
  if (mien) neuf = { ...mien, cases: peint };
  else {
    const id = n.id('dallage');
    neuf = { id, sol, graine: n.graine(id), cases: peint };
  }
  const autres = avant.map((d) => (d === mien ? neuf : sans(d, plages)));
  // Contourner un arbre va de soi ; sortir du terrain ou entrer dans une pièce se dit.
  const dit = refusees.find((r) => r.raison !== 'pied');
  return { ok: true, etat: { ...avecDallages(etat, mien ? autres : [...autres, neuf]), compteur: n.compteur }, ...(dit && { avis: RAISONS_SOL[dit.raison], zone: carreau(dit.c) }) };
}

/** Efface le sol peint de ces cases. */
export function gommerSol(etat: EtatJeu, cases: Iterable<Case>): ResultatDetaille {
  const { largeur, hauteur } = grilleDe(etat);
  const plages = plagesDe(cases, largeur, hauteur);
  const avant = etat.dallages ?? [];
  const apres = avant.map((d) => sans(d, plages));
  return { ok: true, etat: apres.every((d, i) => d === avant[i]) ? etat : avecDallages(etat, apres) };
}

/** Plus grande zone qu'on remplit d'un coup (cases) : 5 000 m². */
const ZONE_MAX = 20_000;
/** Cases d'une zone fermée par des murs, des murets ou des clôtures, autour d'un point ; ou la phrase qui dit pourquoi il n'y en a pas. */
export function casesZone(etat: EtatJeu, point: Vec): Case[] | string {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return POSITION_ILLISIBLE;
  const { largeur, hauteur } = grilleDe(etat);
  const depart = { x: enCase(point.x), y: enCase(point.y) };
  if (depart.x < 0 || depart.y < 0 || depart.x >= largeur || depart.y >= hauteur) return RAISONS_SOL.chezSoi;
  const possede = etat.carte?.possede;
  const chezMoi = (x: number, y: number): boolean => !possede || contientCase(possede, Math.floor(x * K), Math.floor(y * K));
  if (!chezMoi(depart.x, depart.y)) return RAISONS_SOL.chezSoi;
  const cadre = { x0: 0, y0: 0, x1: etat.terrain.largeur, y1: etat.terrain.hauteur };
  // Passages barrés : vers la droite (2k) et vers le bas (2k + 1) de chaque case.
  const barres = new Set<number>();
  const barrer = (a: Vec, b: Vec): void => {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const pas = Math.max(1, Math.ceil(l / (K / 2)));
    for (let i = 0; i <= pas; i++) {
      const [cx, cy] = [enCase(a.x + ((b.x - a.x) * i) / pas), enCase(a.y + ((b.y - a.y) * i) / pas)];
      for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
        const k = 2 * (y * largeur + x);
        const p = centre({ x, y });
        if (x < 0 || y < 0) continue;
        if (!barres.has(k) && touche(a, b, p, { x: p.x + K, y: p.y })) barres.add(k);
        if (!barres.has(k + 1) && touche(a, b, p, { x: p.x, y: p.y + K })) barres.add(k + 1);
      }
    }
  };
  for (const m of batisAutour(etat, cadre)) for (const [a, b] of mursMonde(m)) barrer(a, b);
  for (const t of tracesAutour(etat, cadre)) if (!estRoute(t.type)) for (const [a, b] of segmentsTrace(t)) barrer(a, b);
  const vues = new Set([depart.y * largeur + depart.x]);
  const file = [depart];
  for (let i = 0; i < file.length; i++) {
    const { x, y } = file[i]!;
    const k = y * largeur + x;
    for (const [dx, dy, mur] of [[1, 0, 2 * k], [-1, 0, 2 * (k - 1)], [0, 1, 2 * k + 1], [0, -1, 2 * (k - largeur) + 1]] as const) {
      if (barres.has(mur)) continue;
      const [u, v] = [x + dx, y + dy];
      // Atteindre le bord de son terrain : rien ne ferme la zone de ce côté.
      if (u < 0 || v < 0 || u >= largeur || v >= hauteur || !chezMoi(u, v) || file.length > ZONE_MAX) return RAISONS_SOL.ouverte;
      const c = v * largeur + u;
      if (vues.has(c)) continue;
      vues.add(c);
      file.push({ x: u, y: v });
    }
  }
  return file;
}
/** Se touchent-ils ? Un simple contact suffit : la peinture ne fuit pas par un coin. */
function touche(a: Vec, b: Vec, p: Vec, q: Vec): boolean {
  const cote = (u: Vec, v: Vec, w: Vec): number => croix(moins(v, u), moins(w, u));
  const e = 1e-9;
  return cote(a, b, p) * cote(a, b, q) <= e && cote(p, q, a) * cote(p, q, b) <= e;
}

/** Remplit la zone fermée où se trouve ce point (un jardin entre des murets, par exemple) ; `sol` null : l'efface. */
export function remplirSol(etat: EtatJeu, point: Vec, sol: string | null): ResultatDetaille {
  const zone = casesZone(etat, point);
  if (typeof zone === 'string') return echec(zone, [point].filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  return sol === null ? gommerSol(etat, zone) : peindreSol(etat, zone, sol);
}

/** Surface visible (m²) et coût de chaque sol peint : ce qu'une maison recouvre ne compte pas. */
export function devisDallages(etat: EtatJeu): { lignes: { sol: string; surface: number; cout: Cout }[]; total: Cout } {
  const lignes = (etat.dallages ?? []).map((d) => {
    const surface = nombreVisible(etat, d) * K * K;
    return { sol: d.sol, surface, cout: coutSol(d.sol, surface) };
  }).filter((l) => l.surface > 0);
  return { lignes, total: lignes.length ? additionner(lignes.map((l) => l.cout)) : RIEN };
}
function nombreVisible(etat: EtatJeu, d: Dallage): number {
  const b = boiteDallage(d);
  if (!b) return 0;
  const caches = new Set<number>();
  for (const m of batisAutour(etat, b)) contoursMonde(m).forEach((c, i) => {
    if (m.pieces[i]!.sol === SANS_SOL) return;
    const z = boite(c);
    for (let y = Math.max(0, enCase(z.y0)); y <= enCase(z.y1); y++) for (let x = Math.max(0, enCase(z.x0)); x <= enCase(z.x1); x++) if (contientCase(d.cases, x, y) && contient(c, centre({ x, y }))) caches.add(y * d.cases.largeur + x);
  });
  return nombreCases(d.cases) - caches.size;
}

/** Sols peints qui restent quand le terrain a rétréci. Rend l'état lui-même si rien ne dépasse. */
export function rognerDallages(etat: EtatJeu): EtatJeu {
  const possede: Masque | undefined = etat.carte?.possede;
  if (!etat.dallages || !possede) return etat;
  const apres = etat.dallages.map((d): Dallage => {
    const dehors = new Map<number, number[]>();
    d.cases.lignes.forEach((l, y) => {
      if (!l.length) return;
      const res: number[] = [];
      for (let i = 0; i < l.length; i += 2) for (let x = l[i]!; x < l[i + 1]!; x++) {
        if (contientCase(possede, Math.floor(x * K), Math.floor(y * K))) continue;
        if (res[res.length - 1] === x) res[res.length - 1] = x + 1;
        else res.push(x, x + 1);
      }
      if (res.length) dehors.set(y, res);
    });
    return dehors.size ? sans(d, dehors) : d;
  });
  return apres.every((d, i) => d === etat.dallages![i]) ? etat : avecDallages(etat, apres);
}
/** Taille de la grille des cases de sol, pour relire une sauvegarde. */
export const grilleSol = grilleDe;
