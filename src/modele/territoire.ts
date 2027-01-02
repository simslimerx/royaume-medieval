import { COTE_BLOC_SAUVAGES, COTE_CARTE, COTE_CELLULE_BROUILLARD, COTE_DEPART, RAYON_VUE, type Sauvage, type TailleCarte, VERSION_GENERATEUR } from '../carte/contrat';
import type { EtatJeu, Masque, PartieCarte } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { etatInitial } from './etat';
import { projeter } from './geometrie';
import { rognerDallages } from './dallage';
import { accorderPonts } from './tabliers';
import { batisAutour, meublesDehorsAutour, objetsAutour, tracesAutour } from './index-spatial';
import { type Case, ajouterPlages, boiteMasque, casesDes, contientCase, difference, garderReferences, masqueRectangle, masqueVide, morceaux, nombreCases, plagesDe, retirerPlages } from './masque';
import { PHRASES_SAUVAGES, constructible, coteBrouillard, coteDe, estAMoi, estBuisson, genererCarte, sauvageDe, sauvagesPres } from './monde';
import { prixZone } from './prix-terrain';
import { horsDeChezSoi } from './regles';
import { type ResultatDetaille, echec } from './resultat';
import { RAISONS_TERRAIN, sousSolDessous } from './sous-sol-terrain';

/** Partie sur la carte : la créer, agrandir ou rendre son terrain, dissiper le brouillard. */

/** Nouvelle partie sur la carte, avec 40 × 40 m de terrain. `graine` : un entier quelconque, choisi par l'appelant. */
export function nouvellePartieCarte(options: { taille: TailleCarte; graine: number }): EtatJeu {
  const { taille, graine } = options;
  const cote = COTE_CARTE[taille];
  const { depart } = genererCarte({ graine, taille });
  const base = etatInitial(graine);
  const possede = masqueRectangle(cote, cote, depart.x, depart.y, COTE_DEPART, COTE_DEPART);
  const n = coteBrouillard(cote);
  return {
    ...base,
    terrain: { largeur: cote, hauteur: cote, graine },
    horloge: { ...base.horloge, jour: 0 },
    carte: { graine, taille, generateur: VERSION_GENERATEUR, possede, decouvert: dissiper(masqueVide(n, n), possede, null), sauvages: [] },
  };
}

/** Découvre tout ce qui est à `RAYON_VUE` mètres des cases de `possede` absentes d'`avant`. Ce qui est découvert le reste. */
export function dissiper(decouvert: Masque, possede: Masque, avant: Masque | null): Masque {
  // Les nouvelles cases sont résumées par cellule du brouillard : une boîte chacune suffit.
  const boites = new Map<number, { x0: number; y0: number; x1: number; y1: number }>();
  const c = COTE_CELLULE_BROUILLARD;
  const plages = avant ? difference(possede, avant) : new Map(possede.lignes.map((l, y) => [y, l] as const));
  for (const [y, l] of plages) {
    for (let i = 0; i < l.length; i += 2) {
      for (let bx = Math.floor(l[i]! / c); bx * c < l[i + 1]!; bx++) {
        const k = Math.floor(y / c) * 4096 + bx;
        const [x0, x1] = [Math.max(l[i]!, bx * c), Math.min(l[i + 1]!, bx * c + c)];
        const b = boites.get(k);
        if (b) [b.x0, b.y0, b.x1, b.y1] = [Math.min(b.x0, x0), Math.min(b.y0, y), Math.max(b.x1, x1), Math.max(b.y1, y + 1)];
        else boites.set(k, { x0, y0: y, x1, y1: y + 1 });
      }
    }
  }
  const lignes = new Map<number, number[]>();
  for (const b of boites.values()) {
    for (let y = Math.max(0, Math.floor((b.y0 - RAYON_VUE) / c)); y < decouvert.hauteur && y * c < b.y1 + RAYON_VUE; y++) {
      const cy = (y + 0.5) * c;
      const dy = Math.max(b.y0 - cy, 0, cy - b.y1);
      if (dy > RAYON_VUE) continue;
      // Centres de cellule à portée sur cette ligne.
      const dx = Math.sqrt(RAYON_VUE ** 2 - dy ** 2);
      const x0 = Math.max(0, Math.ceil((b.x0 - dx) / c - 0.5));
      const x1 = Math.min(decouvert.largeur, Math.floor((b.x1 + dx) / c - 0.5) + 1);
      if (x1 <= x0) continue;
      const l = lignes.get(y);
      if (l) l.push(x0, x1);
      else lignes.set(y, [x0, x1]);
    }
  }
  return ajouterPlages(decouvert, new Map([...lignes].map(([y, l]) => [y, fondre(l)])));
}

/** Plages en vrac → plages croissantes et disjointes. */
function fondre(l: readonly number[]): number[] {
  const p = Array.from({ length: l.length / 2 }, (_, i) => [l[2 * i]!, l[2 * i + 1]!] as const).sort((a, b) => a[0] - b[0]);
  const res: number[] = [];
  for (const [a, b] of p) {
    if (res.length && a <= res[res.length - 1]!) res[res.length - 1] = Math.max(res[res.length - 1]!, b);
    else res.push(a, b);
  }
  return res;
}

const PAS_DE_CARTE = 'Dans l’Atelier, le terrain ne change pas de taille.';
const carreau = (c: Case): Vec[] => [{ x: c.x, y: c.y }, { x: c.x + 1, y: c.y }, { x: c.x + 1, y: c.y + 1 }, { x: c.x, y: c.y + 1 }];

/** Cases sous un pinceau rond (rayon en mètres) promené le long des points du doigt. */
export function casesDuPinceau(etat: EtatJeu, points: readonly Vec[], rayon: number): Case[] {
  const { largeur, hauteur } = etat.terrain;
  const r = Math.max(0.5, Math.min(20, rayon));
  const vues = new Set<number>();
  points.forEach((b, i) => {
    const a = points[i - 1] ?? b;
    for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y) - r)); y < Math.min(hauteur, Math.max(a.y, b.y) + r); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x) - r)); x < Math.min(largeur, Math.max(a.x, b.x) + r); x++) {
        const k = y * largeur + x;
        if (!vues.has(k) && (projeter({ x: x + 0.5, y: y + 0.5 }, a, b).d <= r || (Math.floor(b.x) === x && Math.floor(b.y) === y))) vues.add(k);
      }
    }
  });
  return [...vues].map((k) => ({ x: k % largeur, y: Math.floor(k / largeur) }));
}

export interface Devis {
  /** Cases qui rejoindraient le terrain. */
  acceptees: Case[];
  /** Cases peintes impossibles : eau, montagne, ou sans lien avec le terrain. Celles qu'on possède déjà n'y sont pas. */
  refusees: Case[];
  /** Prix total, en pièces. PROVISOIRE : affiché, jamais payé à l'étape 2. */
  prix: number;
  /** Pourquoi rien, ou pas tout, n'est accepté. */
  raison?: string;
}

function examiner(carte: PartieCarte, cases: Iterable<Case>): { possede: Masque; refusees: Case[]; raison?: string } {
  const cote = coteDe(carte);
  const monde = genererCarte(carte);
  const peintes = plagesDe(cases, cote, cote);
  const impossibles: Case[] = [];
  const bonnes: Case[] = [];
  for (const c of casesDes(peintes)) if (!contientCase(carte.possede, c.x, c.y)) (constructible(monde, c.x, c.y) ? bonnes : impossibles).push(c);
  // Ce qui touche le terrain, de proche en proche, fait un seul morceau avec lui.
  const voulu = ajouterPlages(carte.possede, plagesDe(bonnes, cote, cote));
  const possede = voulu === carte.possede ? voulu : garderReferences(morceaux(voulu).find((m) => toucheMasque(m, carte.possede)) ?? carte.possede, carte.possede);
  const detachees = bonnes.filter((c) => !contientCase(possede, c.x, c.y));
  const raison = detachees.length ? 'Ton terrain s’agrandit de proche en proche : pars d’une case qui le touche.' : impossibles.length ? 'On ne peut pas acheter l’eau ni la montagne.' : undefined;
  return { possede, refusees: [...impossibles, ...detachees], ...(raison && { raison }) };
}
function toucheMasque(m: Masque, autre: Masque): boolean {
  const y = autre.lignes.findIndex((l) => l.length);
  return y >= 0 && contientCase(m, autre.lignes[y]![0]!, y);
}

/** Ce que donnerait `agrandirTerrain`, avec le prix : à montrer pendant que le doigt peint. */
export function devisTerrain(etat: EtatJeu, cases: Iterable<Case>): Devis {
  if (!etat.carte) return { acceptees: [], refusees: [], prix: 0, raison: PAS_DE_CARTE };
  const r = examiner(etat.carte, cases);
  const acceptees = [...casesDes(difference(r.possede, etat.carte.possede))];
  return { acceptees, refusees: r.refusees, prix: prixZone(etat, acceptees), ...(r.raison && { raison: r.raison }) };
}

/**
 * Ajoute des cases à son terrain. Celles qui ne peuvent pas l'être (eau, montagne, sans lien avec le terrain) sont laissées ;
 * refusé seulement s'il n'en reste aucune. Le brouillard se dissipe autour des nouvelles.
 */
export function agrandirTerrain(etat: EtatJeu, cases: Iterable<Case>): ResultatDetaille {
  const { carte } = etat;
  if (!carte) return echec(PAS_DE_CARTE);
  const r = examiner(carte, cases);
  if (r.possede === carte.possede) return r.raison ? echec(r.raison, r.refusees[0] && carreau(r.refusees[0])) : { ok: true, etat };
  const suivante: PartieCarte = { ...carte, possede: r.possede, decouvert: dissiper(carte.decouvert, r.possede, carte.possede) };
  return { ok: true, etat: { ...etat, carte: suivante }, ...(r.raison && { avis: r.raison, zone: carreau(r.refusees[0]!) }) };
}

/** Rend des cases. Refusé si le terrain serait coupé en deux ou vidé, ou si quelque chose est posé dessus. Le sol peint part avec. */
export function rendreTerrain(etat: EtatJeu, cases: Iterable<Case>): ResultatDetaille {
  const { carte } = etat;
  if (!carte) return echec(PAS_DE_CARTE);
  const cote = coteDe(carte);
  const possede = retirerPlages(carte.possede, plagesDe(cases, cote, cote));
  if (possede === carte.possede) return { ok: true, etat };
  const parts = morceaux(possede);
  if (!parts.length) return echec('Garde au moins une case de ton terrain.');
  if (parts.length > 1) {
    const y = parts[1]!.lignes.findIndex((l) => l.length);
    return echec('Ton terrain serait coupé en morceaux.', carreau({ x: parts[1]!.lignes[y]![0]!, y }));
  }
  for (const c of casesDes(difference(carte.possede, possede))) if (sousSolDessous(etat, c.x, c.y)) return echec(RAISONS_TERRAIN.rendre, carreau(c));
  const suivant: EtatJeu = { ...etat, carte: { ...carte, possede } };
  // Ce qui était chez soi et ne le serait plus : on ne regarde qu'autour des cases rendues.
  const rendues = boiteMasque({ ...possede, lignes: masqueDe(difference(carte.possede, possede), cote) })!;
  const occupant =
    batisAutour(etat, rendues, 1).map((m) => horsDeChezSoi(suivant, { maison: m })).find(Boolean) ??
    objetsAutour(etat, rendues).map((objet) => horsDeChezSoi(etat, { objet }) ? null : horsDeChezSoi(suivant, { objet })).find(Boolean) ??
    meublesDehorsAutour(etat, rendues).map((meuble) => (meuble.maisonId === null && !horsDeChezSoi(etat, { meuble }) ? horsDeChezSoi(suivant, { meuble }) : null)).find(Boolean) ??
    tracesAutour(etat, rendues).map((trace) => horsDeChezSoi(suivant, { trace })).find(Boolean);
  if (occupant) return echec('Quelque chose est posé sur cette partie du terrain.', occupant);
  const rogne = accorderPonts(rognerDallages(suivant));
  return { ok: true, etat: rogne, ...(rogne !== suivant && { avis: 'Le sol peint sur cette partie est parti avec le terrain.' }) };
}
const masqueDe = (plages: ReadonlyMap<number, readonly number[]>, hauteur: number): (readonly number[])[] => Array.from({ length: hauteur }, (_, y) => plages.get(y) ?? []);

/** Surface du terrain, en m². En Atelier : tout le terrain. */
export const surfaceTerrain = (etat: EtatJeu): number => (etat.carte ? nombreCases(etat.carte.possede) : etat.terrain.largeur * etat.terrain.hauteur);
/** Boîte de son terrain : pour cadrer la caméra sur chez soi. */
export function boiteTerrain(etat: EtatJeu): { x0: number; y0: number; x1: number; y1: number } {
  return (etat.carte && boiteMasque(etat.carte.possede)) || { x0: 0, y0: 0, x1: etat.terrain.largeur, y1: etat.terrain.hauteur };
}

/** Ce que l'étape 3 demandera pour débroussailler. À l'étape 2, c'est immédiat et gratuit : à montrer, au plus. */
export interface DevisDebroussaillage {
  buissons: number;
  /** Ressources (identifiants de `donnees/ressources.ts`) à avoir sous la main : une serpe suffit, elle ne s'use pas. */
  materiaux: { outils: number };
  /** Durée du travail, en jours de jeu. */
  jours: number;
}
/** PROVISOIRE : une vingtaine de buissons par jour. */
const JOURS_PAR_BUISSON = 0.05;

function buissonsDe(etat: EtatJeu, ou: string | Iterable<Case>): Sauvage[] | string {
  if (!etat.carte) return 'Dans l’Atelier, il n’y a pas de buisson sauvage.';
  if (typeof ou === 'string') {
    const s = sauvageDe(etat, ou);
    if (!s) return 'Il n’y a plus rien ici.';
    if (s.sorte !== 'buisson') return PHRASES_SAUVAGES[s.sorte];
    if (!estBuisson(s)) return 'Pas besoin de débroussailler : ces herbes disparaissent quand on bâtit dessus.';
    return estAMoi(etat, s.x, s.y) ? [s] : 'Ce buisson n’est pas sur ton terrain.';
  }
  const cote = coteDe(etat.carte);
  const zone = ajouterPlages(masqueVide(cote, cote), plagesDe(ou, cote, cote));
  const b = boiteMasque(zone);
  const res = b ? sauvagesPres(etat, b, 0).filter((s) => estBuisson(s) && contientCase(zone, Math.floor(s.x), Math.floor(s.y)) && estAMoi(etat, s.x, s.y)) : [];
  return res.length ? res : 'Il n’y a pas de buisson à débroussailler ici.';
}
const devisPour = (n: number): DevisDebroussaillage => ({ buissons: n, materiaux: { outils: n ? 1 : 0 }, jours: Math.round(n * JOURS_PAR_BUISSON * 100) / 100 });

/** Ce que `debroussailler` ferait, sans rien changer : à montrer pendant que le doigt peint. */
export function devisDebroussaillage(etat: EtatJeu, ou: string | Iterable<Case>): DevisDebroussaillage {
  const b = buissonsDe(etat, ou);
  return devisPour(typeof b === 'string' ? 0 : b.length);
}

/**
 * Enlève un buisson sauvage de son terrain (son identifiant), ou tous ceux d'une zone peinte (ses cases, voir `casesDuPinceau`).
 * Le résultat porte le devis de l'étape 3.
 */
export function debroussailler(etat: EtatJeu, ou: string | Iterable<Case>): ResultatDetaille & { devis?: DevisDebroussaillage } {
  const b = buissonsDe(etat, ou);
  if (typeof b === 'string') return echec(b);
  const partis = new Set(b.map((s) => s.id));
  const carte = etat.carte!;
  const sauvages = [...carte.sauvages.filter((c) => !partis.has(c.id)), ...b.map((s) => ({ id: s.id }))];
  return { ok: true, etat: { ...etat, carte: { ...carte, sauvages } }, devis: devisPour(b.length) };
}

/** Enlever un arbre ou un rocher sauvage : impossible avant l'étape 3, et le résultat dit pourquoi. Un buisson se débroussaille. */
export function enleverSauvage(etat: EtatJeu, id: string): ResultatDetaille {
  const s = sauvageDe(etat, id);
  if (s?.sorte === 'buisson') return debroussailler(etat, id);
  return s ? echec(PHRASES_SAUVAGES[s.sorte], [{ x: s.x, y: s.y }]) : echec('Il n’y a plus rien ici.');
}
/** Déplacer un rocher sauvage : impossible avant l'étape 3 (un arbre ne se déplacera jamais). */
export const deplacerSauvage = (etat: EtatJeu, id: string, _point: Vec): ResultatDetaille =>
  sauvageDe(etat, id)?.sorte === 'buisson' ? echec('Un buisson ne se déplace pas, mais tu peux le débroussailler.') : enleverSauvage(etat, id);

/** Blocs de la carte (sauvages, animaux) qui touchent un rectangle du monde : ce que le moteur doit dessiner. */
export function blocsVisibles(etat: EtatJeu, b: { x0: number; y0: number; x1: number; y1: number }): { bx: number; by: number }[] {
  if (!etat.carte) return [];
  const max = Math.ceil(coteDe(etat.carte) / COTE_BLOC_SAUVAGES);
  const de = (v: number): number => Math.max(0, Math.floor(v / COTE_BLOC_SAUVAGES));
  const res: { bx: number; by: number }[] = [];
  for (let by = de(b.y0); by < max && by * COTE_BLOC_SAUVAGES < b.y1; by++) for (let bx = de(b.x0); bx < max && bx * COTE_BLOC_SAUVAGES < b.x1; bx++) res.push({ bx, by });
  return res;
}
