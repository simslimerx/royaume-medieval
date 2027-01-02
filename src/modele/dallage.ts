import { ficheExterieur } from '../donnees/exterieur';
import { SOLS } from '../donnees/materiaux';
import { type Cout, additionner, coutRecette, recettePoste } from '../economie/couts';
import { COTE_DALLE, type Dallage, type EtatJeu, type Masque, type PontPose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { contoursMonde, numeros } from './etat';
import { boite, contient, croix, distance, estPoint, moins, projeter, versLocal, versMonde } from './geometrie';
import { batisAutour, boitePoint, maisonsAutour, objetsAutour, tracesAutour } from './index-spatial';
import { type Case, ajouterPlages, boiteMasque, casesDes, contientCase, masqueVide, nombreCases, plagesDe, retirerPlages } from './masque';
import { gene, rayonSauvage, sauvagesPres } from './monde';
import { mursMonde } from './murs-monde';
import { type PlanMaison, SANS_SOL } from './plan';
import { versMurs } from './pont';
import { direPortails, ouvrirClotures } from './portails';
import { direPassages, ouvrirAuDoigt, ouvrirMurets } from './portails-chemin';
import { accorderPonts, avecTabliers, batirPonts, caseMouillee, pontSous, pontsGommes, pontsPraticables, repartir, sousTablier, surfacePont, traversees, vieuxPontPres } from './tabliers';
import { PROPRIETAIRE_JOUEUR, proprietaireDe } from './portes';
import { rayonPied, segmentsTrace } from './regles';
import { POSITION_ILLISIBLE, type ResultatDetaille, echec } from './resultat';
import {
  type Carreaux, type LieuSol, MONDE, type Repere, avecCarreaux, caseDe, caseEn, centreCase, cleCase, dansLieu, lieuEn, lieuxSol, lireCarreaux, sansPeinture, solsDedans, surfaceSol, transposer,
} from './sols-dedans';

/**
 * Sol au pinceau. Dehors (terrasse, cour pavée, parvis), il est dans `etat.dallages` et tient au terrain ; dedans, il se pose par-dessus
 * le sol de la pièce et tient à la maison (`sols-dedans.ts`). Les commandes servent aux deux : chaque case va d'elle-même au bon
 * endroit. Les cases font un demi-mètre (`COTE_DALLE`) ; partout ici, une `Case` se compte dans la grille du monde, pas en mètres.
 *
 * Une maison posée sur un sol peint dehors le cache sans l'effacer : si elle s'en va, la terrasse est toujours là.
 */

const K = COTE_DALLE;
const enCase = (v: number): number => Math.floor(v / K);
const centre = (c: Case): Vec => ({ x: (c.x + 0.5) * K, y: (c.y + 0.5) * K });
const carreau = (c: Case): Vec[] => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => ({ x: (c.x + x!) * K, y: (c.y + y!) * K }));
const grilleDe = (etat: EtatJeu): { largeur: number; hauteur: number } => ({ largeur: Math.floor(etat.terrain.largeur / K), hauteur: Math.floor(etat.terrain.hauteur / K) });

/** Largeurs de pinceau proposées (m). */
export const PINCEAUX_SOL = [0.5, 1, 2, 3, 4] as const;
export const RAISONS_SOL = {
  chezSoi: 'On ne peint que sur ton terrain.',
  /** Ne sert plus : on peint aussi dedans. */
  piece: 'Le sol d’une pièce se change dans son menu.',
  autrui: 'Cette maison n’est pas à toi.',
  ancienne: 'Cette vieille maison ne peut pas être peinte.',
  pied: 'Le sol se peint autour des arbres et des rochers.',
  eau: 'On ne peint pas sur l’eau : va d’une rive à l’autre pour bâtir un pont.',
  ouverte: 'Cette zone n’est pas fermée.',
  vide: 'Il n’y a pas de sol peint ici.',
  inconnu: 'Ce sol n’existe pas.',
} as const;

/**
 * Cases sous un pinceau de cette largeur (m), promené sans trou le long des points du doigt. Près d'une maison, chacune dit de quelle
 * pièce (ou du dehors) elle est peinte : un gros pinceau ne déborde pas de l'autre côté d'un mur. Une case à cheval peut alors venir deux fois.
 */
export function casesPinceauSol(etat: EtatJeu, points: readonly Vec[], largeurM: number): Case[] {
  const { largeur, hauteur } = grilleDe(etat);
  const r = Math.max(K, Math.min(20, largeurM)) / 2;
  const bons = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!bons.length) return [];
  const pres = maisonsAutour(etat, boite(bons), r + 1).filter((m) => lieuxSol(m).some((l) => !l.ouverte));
  const ou = (p: Vec): string => {
    for (const m of pres) {
      const l = lieuEn(m, versLocal(m, p));
      if (l && !l.ouverte) return l.id;
    }
    return '';
  };
  const vues = new Map<string, Case>();
  points.forEach((b, i) => {
    const a = points[i - 1] ?? b;
    if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) return;
    // Où passe le doigt, tous les quarts de mètre au moins.
    const pas = pres.length ? Math.max(1, Math.ceil(distance(a, b) / (K / 2))) : 0;
    const lieux = Array.from({ length: pas + 1 }, (_, k) => { const p = { x: a.x + ((b.x - a.x) * k) / (pas || 1), y: a.y + ((b.y - a.y) * k) / (pas || 1) }; return { p, lieu: pas ? ou(p) : '' }; });
    const [y0, y1] = [Math.max(0, enCase(Math.min(a.y, b.y) - r)), Math.min(hauteur - 1, enCase(Math.max(a.y, b.y) + r))];
    const [x0, x1] = [Math.max(0, enCase(Math.min(a.x, b.x) - r)), Math.min(largeur - 1, enCase(Math.max(a.x, b.x) + r))];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = centre({ x, y });
      // La case touchée est toujours prise, même par le plus petit pinceau.
      if (projeter(c, a, b).d > r + 1e-9 && !(enCase(b.x) === x && enCase(b.y) === y)) continue;
      if (!pas) vues.set(`${x},${y}`, { x, y });
      else for (const l of lieux) if (distance(l.p, c) <= r + K) vues.set(`${x},${y},${l.lieu}`, { x, y, lieu: l.lieu });
    }
  });
  return [...vues.values()];
}

type Raison = 'chezSoi' | 'eau' | 'autrui' | 'ancienne' | 'pied';
/** Trie les cases du dehors : celles où l'on peut peindre, et les autres avec la raison. Celles d'une pièce n'y sont pas. */
function trier(etat: EtatJeu, cases: Iterable<Case>): { bonnes: Case[]; refusees: { c: Case; raison: Raison }[] } {
  const { largeur, hauteur } = grilleDe(etat);
  const plages = plagesDe(cases, largeur, hauteur);
  const toutes = [...casesDes(plages)];
  if (!toutes.length) return { bonnes: [], refusees: [] };
  const refus = new Map<number, Raison | 'dedans'>();
  const possede = etat.carte?.possede;
  if (possede) for (const c of toutes) if (!contientCase(possede, Math.floor(c.x * K), Math.floor(c.y * K))) refus.set(c.y * largeur + c.x, caseMouillee(etat, c) ? 'eau' : 'chezSoi');
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const c of toutes) [b.x0, b.y0, b.x1, b.y1] = [Math.min(b.x0, c.x * K), Math.min(b.y0, c.y * K), Math.max(b.x1, (c.x + 1) * K), Math.max(b.y1, (c.y + 1) * K)];
  /** Refuse les cases dont le centre est dans cette forme ; on ne regarde que son cadre. */
  const ecarter = (z: { x0: number; y0: number; x1: number; y1: number }, dedans: (p: Vec) => boolean, raison: Raison | 'dedans'): void => {
    for (let y = Math.max(enCase(b.y0), enCase(z.y0)); y <= enCase(z.y1) && y * K < b.y1; y++) for (let x = Math.max(enCase(b.x0), enCase(z.x0)); x <= enCase(z.x1) && x * K < b.x1; x++) {
      const k = y * largeur + x;
      if (!refus.has(k) && dedans(centre({ x, y }))) refus.set(k, raison);
    }
  };
  const rond = (o: Vec, r: number, raison: Raison): void => ecarter({ x0: o.x - r, y0: o.y - r, x1: o.x + r, y1: o.y + r }, (p) => Math.hypot(p.x - o.x, p.y - o.y) < r, raison);
  // Sous un toit sans sol (une halle), on peint comme dehors.
  for (const m of maisonsAutour(etat, b)) contoursMonde(m).forEach((c, i) => { if (m.pieces[i]!.sol !== SANS_SOL) ecarter(boite(c), (p) => contient(c, p), aMoi(m) ? 'dedans' : 'autrui'); });
  for (const e of objetsAutour(etat, b)) if (ficheExterieur(e.type)?.categorie === 'arbre' || e.type === 'rocher') rond(e, rayonPied(e), 'pied');
  // Un chemin mène à un lieu à découvrir et le traverse, comme les routes d'avant.
  if (etat.carte) for (const s of sauvagesPres(etat, b)) if (gene(s)) rond(s, rayonSauvage(s), 'pied');
  const bonnes: Case[] = [];
  const refusees: { c: Case; raison: Raison }[] = [];
  for (const c of toutes) {
    const raison = refus.get(c.y * largeur + c.x);
    if (!raison) bonnes.push(c);
    else if (raison !== 'dedans') refusees.push({ c, raison });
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
  /** Ponts qui seraient bâtis ou refaits. */
  ponts?: readonly PontPose[];
  /** Combien de portails seraient posés. */
  portails?: number;
  /** Combien de passages seraient ouverts dans des murets. */
  passages?: number;
}
export interface OptionsPeinture {
  /** Chemin du doigt, dans le monde : sans lui, pas de pont. */
  trait?: readonly Vec[];
  /** Largeur du pinceau (m) : celle du pont. */
  largeur?: number;
  /**
   * Vrai : tracé de point en point, un portail partout où le trait croise une clôture. Absent : à main levée, seulement là où il passe pour
   * de bon de l'autre côté. Faux : jamais, ni passage dans un muret.
   */
  portails?: boolean;
}
/** Coût d'une surface de sol (m²), dedans comme dehors. */
export const coutSol = (sol: string, surface: number): Cout => coutRecette(recettePoste('sol', sol), surface);
const RIEN: Cout = { materiaux: {}, coutMateriaux: 0, jours: 0, mainDoeuvre: 0, total: 0 };

interface Coup {
  etat: EtatJeu;
  /** Cases où quelque chose change. */
  changees: Case[];
  refusees: { c: Case; raison: Raison }[];
  /** m² qui prennent ce sol, ou qui perdent le leur. */
  surface: number;
  ponts: PontPose[];
  portails: string[];
  passages: number;
  /** Le chemin passe par un vieux pont, déjà là. */
  vieux: boolean;
  /** Pourquoi un pont ne s'est pas bâti. */
  sansPont?: { raison: string; zone?: Vec[] };
}
const aMoi = (m: PlanMaison): boolean => proprietaireDe(m) === PROPRIETAIRE_JOUEUR;
const cleDe = (c: Case): string => `${c.x},${c.y}`;

/** Cases d'une maison sous un coup de pinceau : numéro de case dans son repère, et la case du monde qui l'a touchée. */
function toucheesDans(m: PlanMaison, cases: readonly Case[]): Map<number, { c: Case; lieu: LieuSol }> {
  const res = new Map<number, { c: Case; lieu: LieuSol }>();
  const lieux = lieuxSol(m).filter((l) => !l.ouverte);
  const b = boite(contoursMonde(m).flat());
  for (const c of cases) {
    const o = centre(c);
    if (o.x < b.x0 - K || o.y < b.y0 - K || o.x > b.x1 + K || o.y > b.y1 + K) continue;
    const l0 = versLocal(m, o);
    const ici = caseEn(l0);
    let proche: { k: number; d: number; lieu: LieuSol } | null = null;
    let prise = false;
    const chez = c.lieu === undefined ? undefined : lieux.find((l) => l.id === c.lieu);
    if (c.lieu !== undefined && !chez) continue;
    for (let y = ici.y - 1; y <= ici.y + 1; y++) for (let x = ici.x - 1; x <= ici.x + 1; x++) {
      const p = centreCase(x, y);
      const lieu = chez ? (dansLieu(chez, p) ? chez : undefined) : lieux.find((l) => dansLieu(l, p));
      if (!lieu) continue;
      const w = versMonde(m, p);
      if (enCase(w.x + 1e-9) === c.x && enCase(w.y + 1e-9) === c.y) {
        if (!res.has(cleCase(x, y))) res.set(cleCase(x, y), { c, lieu });
        prise = true;
      }
      const d = distance(p, l0);
      if (!proche || d < proche.d - 1e-9) proche = { k: cleCase(x, y), d, lieu };
    }
    // Maison de travers : le doigt touche toujours au moins une case, si le centre est dans la pièce.
    const q = proche as { k: number; lieu: LieuSol } | null;
    if (!prise && q && dansLieu(q.lieu, l0) && !res.has(q.k)) res.set(q.k, { c, lieu: q.lieu });
  }
  return res;
}
const remplacer = (etat: EtatJeu, m: PlanMaison): EtatJeu => ({ ...etat, maisons: etat.maisons.map((x) => (x.id === m.id ? m : x)) });

/** Peint, ou gomme si `sol` est null : dehors sur le terrain, dedans par-dessus le sol de la pièce. */
function donner(etat: EtatJeu, cases: Iterable<Case>, sol: string | null, options: OptionsPeinture = {}): Coup {
  const { largeur, hauteur } = grilleDe(etat);
  // Sous la terre, pas de pont : l'eau est au-dessus.
  const eau = sol !== null && options.trait?.length && !etat.carte?.sousTerre ? traversees(etat, options.trait) : null;
  const { neufs, raccords } = repartir(etat, eau?.ponts ?? [], options.largeur ?? 1);
  const liaisons = raccords.flatMap((r) => casesPinceauSol(etat, [r.a, r.b], options.largeur ?? 1)).filter((c) => !c.lieu);
  const toutes = [...cases, ...liaisons].map((c) => ({ ...c, x: Math.floor(c.x), y: Math.floor(c.y) })).filter((c) => c.x >= 0 && c.y >= 0 && c.x < largeur && c.y < hauteur);
  if (!toutes.length) return { etat, changees: [], refusees: [], surface: 0, ponts: [], portails: [], passages: 0, vieux: false };
  const changees = new Map<string, Case>();
  const { bonnes, refusees } = trier(etat, toutes.filter((c) => !c.lieu));
  let surface = 0;
  let suite = etat;
  // ── Dehors. On gomme même là où l'on ne pourrait plus peindre.
  const dehors = (sol === null ? [...bonnes, ...refusees.filter((r) => r.raison !== 'autrui').map((r) => r.c)] : bonnes).filter((c) => (dallageDe(etat, c)?.sol ?? null) !== sol);
  if (dehors.length) {
    for (const c of dehors) changees.set(cleDe(c), c);
    surface += dehors.length * K * K;
    suite = etalerDehors(suite, new Map([[sol, dehors]]));
  }
  // ── Dedans.
  const b = boite(toutes.flatMap((c) => [{ x: c.x * K, y: c.y * K }, { x: (c.x + 1) * K, y: (c.y + 1) * K }]));
  for (const m of maisonsAutour(etat, b)) {
    if (!aMoi(m)) {
      const lieux = new Set(lieuxSol(m).map((l) => l.id));
      for (const c of toutes) if (c.lieu && lieux.has(c.lieu)) refusees.push({ c, raison: 'autrui' });
      continue;
    }
    const touchees = toucheesDans(m, toutes);
    if (!touchees.size) continue;
    const carreaux = lireCarreaux(m.dalles);
    const avant = carreaux.size;
    let bouge = false;
    for (const [k, { c, lieu }] of touchees) {
      // Peindre avec le sol de la pièce, c'est gommer.
      const voulu = sol === lieu.sol ? undefined : (sol ?? undefined);
      if (carreaux.get(k) === voulu) continue;
      if (voulu === undefined) carreaux.delete(k);
      else carreaux.set(k, voulu);
      changees.set(cleDe(c), { x: c.x, y: c.y });
      bouge = true;
    }
    if (!bouge) continue;
    const n = numeros(suite);
    const murs = versMurs(m, (genre) => n.id(genre === 'salle' ? 'piece' : genre));
    if (!murs) {
      for (const { c } of touchees.values()) refusees.push({ c, raison: 'ancienne' });
      continue;
    }
    const neuve = avecCarreaux(murs, carreaux);
    surface += sol === null ? (avant - carreaux.size) * K * K : surfaceSol(neuve, sol) - surfaceSol(m, sol);
    suite = { ...remplacer(suite, neuve), compteur: n.compteur };
  }
  // ── Au-dessus de l'eau, et à travers les clôtures.
  let ponts: PontPose[] = [];
  let portails: string[] = [];
  let passages = 0;
  let sansPont: Coup['sansPont'];
  let vieux = false;
  if (sol === null) {
    const partis = pontsGommes(suite, toutes.filter((c) => !c.lieu));
    if (partis.length) {
      suite = avecTabliers(suite, suite.ponts!.filter((p) => !partis.includes(p)));
      surface += partis.reduce((s, p) => s + surfacePont(p), 0);
      for (const c of toutes) if (caseMouillee(etat, c)) changees.set(cleDe(c), c);
    }
  } else if (eau && options.trait) {
    const t = eau;
    const parLeVieux = !!t.raison && !!t.zone?.[0] && vieuxPontPres(etat, t.zone[0], options.largeur ?? 1);
    vieux = raccords.length > 0 || parLeVieux;
    if (t.raison && !parLeVieux) sansPont = { raison: t.raison, ...(t.zone && { zone: t.zone }) };
    const r = batirPonts(suite, neufs, options.largeur ?? 1, sol);
    // Un pont sans sol au bout (un arbre sur la rive) ne tient pas.
    suite = accorderPonts(r.etat);
    ponts = r.faits.filter((p) => suite.ponts?.includes(p));
    surface += ponts.reduce((s, p) => s + surfacePont(p), 0);
    const largeur = options.largeur ?? 1;
    if (options.portails) for (let i = 1; i < options.trait.length; i++) {
      const o = ouvrirClotures(suite, options.trait[i - 1]!, options.trait[i]!, largeur);
      suite = o.etat;
      portails = [...portails, ...o.portails];
    } else if (options.portails === undefined) ({ etat: suite, portails } = ouvrirAuDoigt(suite, options.trait, largeur));
    if (options.portails !== false) ({ etat: suite, passages } = ouvrirMurets(suite, options.trait, largeur, options.portails === true));
    // L'eau que le pont franchit n'est pas un refus.
    if (t.ponts.length || sansPont || vieux) for (let i = refusees.length - 1; i >= 0; i--) if (refusees[i]!.raison === 'eau') refusees.splice(i, 1);
  }
  const accorde = accorderPonts(suite);
  if (accorde !== suite) suite = accorde;
  return { ponts, portails, passages, vieux, ...(sansPont && { sansPont }), etat: suite, changees: [...changees.values()].map(({ x, y }) => ({ x, y })), refusees: refusees.map(({ c, raison }) => ({ c: { x: c.x, y: c.y }, raison })), surface };
}

/** Pose ces cases sur le terrain, sol par sol ; la clé `null` les efface. Rien n'est vérifié. */
function etalerDehors(etat: EtatJeu, parSol: ReadonlyMap<string | null, readonly Case[]>): EtatJeu {
  const { largeur, hauteur } = grilleDe(etat);
  const n = numeros(etat);
  let dallages = [...(etat.dallages ?? [])];
  for (const [sol, cases] of parSol) {
    if (!cases.length) continue;
    const plages = plagesDe(cases, largeur, hauteur);
    const mien = dallages.find((d) => d.sol === sol);
    dallages = dallages.map((d) => (d === mien ? { ...d, cases: ajouterPlages(d.cases, plages) } : sans(d, plages)));
    if (mien || sol === null) continue;
    const id = n.id('dallage');
    dallages.push({ id, sol, graine: n.graine(id), cases: ajouterPlages(masqueVide(largeur, hauteur), plages) });
  }
  return { ...avecDallages(etat, dallages), compteur: n.compteur };
}

/**
 * Le sol peint suit le lieu où il se trouve. `reste` : cases d'une maison, dans son `repere`, qui ne sont plus dans aucune pièce ; elles
 * deviennent un sol du dehors. `sansSol` : halles sans sol d'avant ; si l'une est maintenant une pièce avec un sol, ce qu'on y avait
 * peint par terre passe dans la maison.
 */
export function suivreSols(etat: EtatJeu, repere: Repere, reste: Carreaux, maisons: readonly PlanMaison[], sansSol: ReadonlySet<string>): EtatJeu {
  let suite = etat;
  if (reste.size) {
    const poses = transposer(reste, repere, MONDE);
    const { bonnes } = trier(etat, [...poses.keys()].map(caseDe));
    const parSol = new Map<string, Case[]>();
    for (const c of bonnes) { const sol = poses.get(cleCase(c.x, c.y))!; parSol.set(sol, [...(parSol.get(sol) ?? []), c]); }
    if (bonnes.length) suite = etalerDehors(suite, parSol);
  }
  for (const m of sansSol.size && etat.dallages ? maisons : []) {
    const lieux = lieuxSol(m).filter((l) => !l.ouverte && sansSol.has(l.id));
    if (!lieux.length) continue;
    const pris: Carreaux = new Map();
    const b = boite(contoursMonde(m).flat());
    for (let y = enCase(b.y0); y <= enCase(b.y1); y++) for (let x = enCase(b.x0); x <= enCase(b.x1); x++) {
      const p = versLocal(m, centre({ x, y }));
      const sol = lieux.some((l) => dansLieu(l, p)) ? dallageDe(suite, { x, y })?.sol : undefined;
      if (sol !== undefined) pris.set(cleCase(x, y), sol);
    }
    if (!pris.size) continue;
    const carreaux = lireCarreaux(m.dalles);
    for (const [k, sol] of transposer(pris, MONDE, m)) {
      const c = caseDe(k);
      const l = lieux.find((x) => dansLieu(x, centreCase(c.x, c.y)));
      if (l && l.sol !== sol) carreaux.set(k, sol);
    }
    suite = remplacer(etalerDehors(suite, new Map([[null, [...pris.keys()].map(caseDe)]])), avecCarreaux(m, carreaux));
  }
  return suite;
}

/** Ce que ferait `peindreSol`, ou `gommerSol` si `sol` est null : à montrer pendant que le doigt peint. */
export function devisSol(etat: EtatJeu, cases: Iterable<Case>, sol: string | null, options: OptionsPeinture = {}): DevisSol {
  if (sol !== null && !Object.hasOwn(SOLS, sol)) return { acceptees: [], refusees: [], surface: 0, cout: RIEN, raison: RAISONS_SOL.inconnu };
  const { changees, refusees, surface, ponts, portails, passages, sansPont } = donner(etat, cases, sol, options);
  if (sol === null) return { acceptees: changees, refusees: [], surface, cout: RIEN, ...(!changees.length && { raison: RAISONS_SOL.vide }) };
  const [premiere] = refusees;
  return { acceptees: changees, refusees: refusees.map((r) => r.c), surface, cout: coutSol(sol, surface), ...(ponts.length && { ponts }), ...(portails.length && { portails: portails.length }), ...(passages && { passages }), ...((sansPont || premiere) && { raison: sansPont?.raison ?? RAISONS_SOL[premiere!.raison] }) };
}

const dallageDe = (etat: EtatJeu, c: Case): Dallage | undefined => etat.dallages?.find((d) => contientCase(d.cases, c.x, c.y));
/** Matériau peint sous ce point du monde, dehors ou dedans, ou null. Dans une pièce, null veut dire son sol de base. */
export function solPeintEn(etat: EtatJeu, p: Vec): string | null {
  const m = maisonsAutour(etat, boitePoint(p)).find((x) => lieuEn(x, versLocal(x, p)));
  if (!m) return dallageDe(etat, { x: enCase(p.x), y: enCase(p.y) })?.sol ?? pontSous(etat, p)?.sol ?? null;
  const l = versLocal(m, p);
  const s = solsDedans(m).find((x) => x.salleId === lieuEn(m, l)!.id);
  const c = caseEn(l);
  return s?.peints.find((d) => contientCase(d.cases, c.x - d.x, c.y - d.y))?.sol ?? null;
}
/** Matériau peint par terre sous ce point, dehors ; null dans une pièce, même si on y a peint. */
export const solDehorsEn = (etat: EtatJeu, p: Vec): string | null =>
  dallageDe(etat, { x: enCase(p.x), y: enCase(p.y) })?.sol === undefined || maisonsAutour(etat, boitePoint(p)).some((x) => lieuxSol(x).some((l) => !l.ouverte && dansLieu(l, versLocal(x, p)))) ? null : dallageDe(etat, { x: enCase(p.x), y: enCase(p.y) })!.sol;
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

/** Peint ces cases, dehors et dedans. Ce qui ne peut pas l'être est laissé ; refusé seulement s'il ne reste rien. Un autre sol peint là est remplacé. */
export function peindreSol(etat: EtatJeu, cases: Iterable<Case>, sol: string, options: OptionsPeinture = {}): ResultatDetaille {
  if (!Object.hasOwn(SOLS, sol)) return echec(RAISONS_SOL.inconnu);
  const liste = [...cases];
  const { etat: suite, refusees, changees, ponts, portails, passages, vieux, sansPont } = donner(etat, liste, sol, options);
  // Contourner un arbre va de soi ; sortir du terrain se dit.
  const dit = refusees.find((r) => r.raison !== 'pied');
  if (!changees.length && !ponts.length && !portails.length && !passages) {
    if (sansPont) return echec(sansPont.raison, sansPont.zone);
    const { largeur, hauteur } = grilleDe(etat);
    const dansGrille = plagesDe(liste, largeur, hauteur).size > 0;
    if (!dansGrille) return echec(RAISONS_SOL.chezSoi);
    // Rien à changer parce que tout y est déjà : ce n'est pas un refus.
    const [r] = refusees;
    return r && !liste.some((c) => !refusees.some((x) => x.c.x === Math.floor(c.x) && x.c.y === Math.floor(c.y))) ? echec(RAISONS_SOL[r.raison], carreau(r.c)) : { ok: true, etat };
  }
  // Du plus important au moins : ce qui n'a pas pu se faire, puis ce qui s'est ajouté.
  const phrases = [sansPont?.raison, dit && RAISONS_SOL[dit.raison], ponts.length ? (ponts.length > 1 ? `${ponts.length} ponts passeront ici.` : 'Un pont passera ici.') : undefined, vieux ? 'Ton chemin passe par le vieux pont.' : undefined, direPortails(portails.length), direPassages(passages)].filter((x): x is string => !!x);
  const [avis, ...autresAvis] = phrases;
  const zone = sansPont ? sansPont.zone : dit && carreau(dit.c);
  return { ok: true, etat: suite, ...(avis && { avis }), ...(autresAvis.length && { autresAvis }), ...(zone && { zone }) };
}
/** Un chemin droit de `a` à `b`, pour le tracé de point en point : il ne peint que les endroits où sont ses deux bouts, pas la maison qu'il longe ou traverse. */
export function peindreChemin(etat: EtatJeu, a: Vec, b: Vec, largeur: number, sol: string): ResultatDetaille {
  const bouts = new Set([a, b].flatMap((p) => casesPinceauSol(etat, [p], K).map((c) => c.lieu ?? '')));
  return peindreSol(etat, casesPinceauSol(etat, [a, b], largeur).filter((c) => bouts.has(c.lieu ?? '')), sol, { trait: [a, b], largeur, portails: true });
}
/**
 * Une ancienne route en sol : mêmes cases que le pinceau, seulement dehors. Ce qui dépasse du terrain n'est pas repris. L'axe est poussé
 * d'un rien : posé juste sur la grille, il prendrait une case de trop, et 3,5 m deviendraient 4.
 */
export function convertirCases(etat: EtatJeu, points: readonly Vec[], largeur: number, sol: string): EtatJeu {
  const { bonnes } = trier(etat, casesPinceauSol(etat, points.map((p) => ({ x: p.x + 1e-3, y: p.y + 1e-3 })), largeur).filter((c) => !c.lieu));
  return bonnes.length ? etalerDehors(etat, new Map([[sol, bonnes]])) : etat;
}
/** Coût d'un mètre à pied sur le sol peint ou le pont qui se trouve là (herbe : 1) ; null s'il n'y en a pas, ou dans une pièce. */
export function coutMarche(etat: EtatJeu, p: Vec): number | null {
  if (maisonsAutour(etat, boitePoint(p)).some((x) => lieuEn(x, versLocal(x, p)))) return null;
  const sol = pontsPraticables(etat).find((x) => sousTablier(x, p))?.sol ?? dallageDe(etat, { x: enCase(p.x), y: enCase(p.y) })?.sol;
  return sol === undefined ? null : (SOLS[sol]?.marche ?? null);
}

/** Efface le sol peint de ces cases : dehors l'herbe revient, dedans le sol de la pièce. */
export function gommerSol(etat: EtatJeu, cases: Iterable<Case>): ResultatDetaille {
  const { etat: suite, changees } = donner(etat, cases, null);
  return { ok: true, etat: changees.length ? suite : etat };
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
  for (const t of tracesAutour(etat, cadre)) for (const [a, b] of segmentsTrace(t)) barrer(a, b);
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

/**
 * Remplit la zone fermée où se trouve ce point (un jardin entre des murets, par exemple). Dans une pièce, tout son sol change et ce qui
 * était peint dessus part. `sol` null : efface ce qui est peint.
 */
export function remplirSol(etat: EtatJeu, point: Vec, sol: string | null): ResultatDetaille {
  const m = estPoint(point) ? maisonsAutour(etat, boitePoint(point)).find((x) => lieuEn(x, versLocal(x, point))) : undefined;
  if (m) {
    if (!aMoi(m)) return echec(RAISONS_SOL.autrui, [point]);
    if (sol !== null && !Object.hasOwn(SOLS, sol)) return echec(RAISONS_SOL.inconnu);
    const lieu = lieuEn(m, versLocal(m, point))!;
    const net = sansPeinture(m, lieu.id);
    const suite = net === m ? etat : remplacer(etat, net);
    return sol === null || sol === lieu.sol ? { ok: true, etat: suite } : changerSolDe(suite, net, lieu.id, sol);
  }
  const zone = casesZone(etat, point);
  if (typeof zone === 'string') return echec(zone, [point].filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  // Seulement ce côté-ci des murs : pas les pièces voisines.
  const dehors = zone.map((c) => ({ ...c, lieu: '' }));
  return sol === null ? gommerSol(etat, dehors) : peindreSol(etat, dehors, sol);
}
/** Le sol de base d'une pièce, dans une maison en murs ou en pièces. */
function changerSolDe(etat: EtatJeu, m: PlanMaison, id: string, sol: string): ResultatDetaille {
  const change = <T extends { id: string; sol: string; salle?: string }>(x: T): T => ((x.salle ?? x.id) === id ? { ...x, sol } : x);
  return { ok: true, etat: remplacer(etat, { ...m, pieces: m.pieces.map(change), ...(m.salles && { salles: m.salles.map(change) }) }) };
}

/** Surface visible (m²) et coût de chaque sol peint dehors, ponts compris : ce qu'une maison recouvre ne compte pas. Dedans, voir `devisMaison`. */
export function devisDallages(etat: EtatJeu): { lignes: { sol: string; surface: number; cout: Cout }[]; total: Cout } {
  const surfaces = new Map((etat.dallages ?? []).map((d) => [d.sol, nombreVisible(etat, d) * K * K]));
  for (const p of etat.ponts ?? []) surfaces.set(p.sol, (surfaces.get(p.sol) ?? 0) + surfacePont(p));
  const lignes = [...surfaces].filter(([, surface]) => surface > 0).map(([sol, surface]) => ({ sol, surface, cout: coutSol(sol, surface) }));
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
