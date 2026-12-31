import { MEUBLES } from '../donnees/meubles';
import { pieceSous } from '../modele';
import type { Vec } from '../rendu/contrat';
import { type But, type Motif, arrive, caseDeDepart, casesDuBut, lieuClos, relier } from './chemin';
import { guesOuverts } from '../carte/gues';
import type { Personne, Stock } from './contrat';
import { ATELIERS, type IdAtelier } from './donnees/fours';
import { RESERVES_ARTICLE } from './donnees/ressources';
import { etageDuChantier } from './etages';
import { type Pose, abordDuFour, atelierDe, poste } from './fours';
import { CLOTURE, type Grille, PAS, aCote, coutCase, pasDepuis, peutEtreRelie } from './grille';
import { type Monde, grille, vue } from './monde';
import { portes } from './portes';
import { abordStock, conteneursDe, stockDe } from './stocks';
import { estEau } from './terre';
import type { Travail } from './travaux';

/**
 * Ce que personne ne peut atteindre (décision du créateur : « ils n'essaient plus »). Un atelier dans une pièce sans porte, un bûcher derrière une clôture sans portail, un four
 * sur l'autre rive : on n'y porte rien, on n'y travaille pas, et l'alerte dit pourquoi. Dès qu'un chemin existe, tout repart.
 *
 * La recherche de chemin le découvrait trop tard, une fois la matière dans les bras, et recommençait chaque heure. Ici, on le sait avant de partir, en faisant le tour du lieu
 * depuis le but. Ce n'est jamais une supposition : on ne dit « hors d'atteinte » que là où la recherche échouerait à coup sûr, avec le même but et les mêmes pas (`chemin.ts`).
 * Rien n'est écrit dans la partie. La réponse se garde avec la grille du sol : un mur, une porte, un pont de plus, et elle se refait.
 */

/** Ce que l'on sait d'un but, tant que le sol ne change pas. */
interface Abord {
  buts: readonly number[];
  /** Cases d'où l'on y va. */
  relies: Set<number>;
  /** Tout l'endroit, quand on n'en sort pas. */
  clos?: { cases: ReadonlySet<number>; motif: Motif };
  /** Trop grand pour en faire le tour : on ira voir, comme toujours. */
  large?: true;
}
const abords = new WeakMap<Grille, Map<string, Abord>>();

/** Les portes que le joueur a barrées lui-même : elles n'arrêtent pas tout le monde (`portes.ts`). Vide presque toujours. */
const vues = new WeakMap<object, string>();
const barrees = (m: Monde): string => {
  const l = m.etat.portes;
  if (!l) return '';
  let r = vues.get(l);
  if (r === undefined) vues.set(l, (r = Object.keys(l).filter((id) => l[id]!.barree).join()));
  return r;
};
type Passant = Vec & { etage?: number } & Partial<Pick<Personne, 'statut' | 'id' | 'lit'>>;

/** La case de chacun, et de chaque tas : les mêmes objets reviennent d'une question à l'autre. */
const departs = new WeakMap<object, { g: Grille; k: number | null }>();
function departDe(g: Grille, de: Passant): number | null {
  const v = departs.get(de);
  if (v?.g === g) return v.k;
  const k = caseDeDepart(g, de);
  departs.set(de, { g, k });
  return k;
}
/** Pourquoi l'on n'ira pas de là jusqu'à ce but ; null : on y va, ou l'on n'en sait rien d'avance. `de` : quelqu'un, ou un endroit (un tas à ranger), d'où toutes les portes s'ouvrent. */
export function horsDAtteinte(m: Monde, but: But, de: Passant): Motif | null {
  // Sous la montagne, on passe par les échelles.
  if (but.etage !== undefined || de.etage !== undefined) return null;
  const g = grille(m);
  const ici = departDe(g, de);
  if (ici === null) return null;
  const gues = guesOuverts(m.climat);
  const fermees = de.statut === undefined ? '' : barrees(m);
  const passe = (p: Parameters<ReturnType<typeof portes>['peutPasser']>[2]): boolean => !fermees || !!p.libre || portes().peutPasser(vue(m), de.id!, p, m.heure);
  let par = abords.get(g);
  if (!par) abords.set(g, (par = new Map()));
  const cle = `${but.x},${but.y},${but.portee},${gues ? 'g' : ''}${fermees && `${de.id}/${de.lit}/${fermees}`}`;
  let a = par.get(cle);
  if (!a) par.set(cle, (a = { buts: casesDuBut(g, but), relies: new Set() }));
  if (a.relies.has(ici) || a.large) return null;
  if (a.clos) return a.clos.cases.has(ici) || arrive(g, de, but) ? null : a.clos.motif;
  if (arrive(g, de, but)) return null;
  if (!a.buts.length) return (a.clos = { cases: new Set(), motif: 'place' }).motif;
  if (!a.buts.some((b) => peutEtreRelie(g, ici, b, gues))) return !gues && a.buts.some((b) => peutEtreRelie(g, ici, b, true)) ? 'gue' : 'eau';
  // C'est lui qui est enfermé : il s'en sort à sa façon (`evasion.ts`).
  if (lieuClos(g, ici, passe, { gues })) return null;
  const r = relier(g, a.buts, ici, { passe, gues });
  if (r.etat === 'loin') { a.large = true; return null; }
  if (r.etat === 'relie') { for (const k of r.vues) a.relies.add(k); return null; }
  a.clos = { cases: r.vues, motif: fermees && relier(g, a.buts, ici, { passe: () => true, gues }).etat !== 'clos' ? 'barree' : ceQuiFerme(m, g, but, r.vues) };
  return a.clos.motif;
}
/** Des murs, une clôture, l'eau, ou seulement trop de choses autour. */
function ceQuiFerme(m: Monde, g: Grille, but: But, cases: ReadonlySet<number>): Motif {
  if (pieceSous(m.etat, but)) return 'murs';
  let [mur, cloture, eau] = [false, false, false];
  for (const k of cases) {
    const x = k % g.cote;
    const y = (k - x) / g.cote;
    const genes = pasDepuis(g, x, y);
    for (let d = 0; d < 4; d++) {
      const [u, v] = [x + PAS[d]![0], y + PAS[d]![1]];
      if (cases.has(v * g.cote + u)) continue;
      if (coutCase(g, u, v)) {
        if (((genes >> (2 * d)) & 3) < CLOTURE) continue;
        const bord = { x: (x + u) / 2 + 0.5, y: (y + v) / 2 + 0.5 };
        if (!cloture && aCote(g, bord, 'cloture', 1.2)) cloture = true;
        else mur = true;
      } else if (estEau(m.etat, { x: u + 0.5, y: v + 0.5 })) eau = true;
    }
  }
  return cloture ? 'cloture' : mur ? 'murs' : eau ? 'eau' : 'place';
}

/** Où s'arrête celui qui porte là : devant une réserve ou un feu, un chantier, un four ou un atelier, un champ. Null : ce n'est plus rien. Le même endroit pour marcher (`porter`, `gens.ts`) et pour savoir d'avance s'il se rejoint. */
export function destination(m: Monde, vers: string | undefined): But | null {
  if (vers === undefined) return null;
  const s = stockDe(m, vers);
  if (s) return abordStock(m.etat, s);
  const k = m.sim.chantiers.find((x) => x.id === vers);
  if (k) return { x: k.x, y: k.y, portee: 2, ...(m.sim.montagne?.filons && etageDuChantier(m, k)) };
  const c = m.sim.parcelles.find((x) => x.id === vers);
  if (c) return { x: c.x, y: c.y, portee: Math.max(1.5, Math.sqrt(c.surface) / 2 + 1) };
  return m.sim.fours ? abordDuFour(m, vers) : null;
}
/** Cette réserve ou ce feu ne se rejoint pas de là. */
export const stockHorsDAtteinte = (m: Monde, s: Stock, de: Passant): boolean => horsDAtteinte(m, abordStock(m.etat, s), de) !== null;

/** Où ce travail oblige à aller avec quelque chose dans les bras, ou à quel atelier ; null : rien à y porter, la recherche de chemin suffit. */
function butDuTravail(m: Monde, t: Travail): But | null {
  // Ranger : la réserve a déjà été choisie parmi celles que l'on rejoint (`reservePour`), sauf une porte barrée, qui n'arrête pas tout le monde.
  if ((t.genre === 'ranger' || t.genre === 'approvisionner') && !barrees(m)) return null;
  if (t.transport) return destination(m, t.transport.vers);
  return t.cle.startsWith('d:four/') && t.genre !== 'trier' || t.genre === 'poser' || t.genre === 'arroser' ? { x: t.x, y: t.y, portee: t.portee, ...(t.etage !== undefined && { etage: t.etage }) } : null;
}
/** Pourquoi personne n'ira y travailler, en une phrase ; null : on y va. `sauf` : la personne qui demande ; sans elle, il faut que tous en soient coupés. */
export function lieuFerme(m: Monde, t: Travail, sauf?: string): string | null {
  const but = butDuTravail(m, t);
  if (!but) return null;
  // Quelqu'un est dedans, mais plus rien à y prendre : c'est encore ce qui le ferme qu'il faut dire.
  const vide = t.genre === 'apporter_materiaux' && !t.transport;
  let motif: Motif | null = null;
  for (const p of m.sim.personnes) {
    if (sauf === undefined ? p.statut === 'libre' : p.id !== sauf) continue;
    const x = horsDAtteinte(m, but, p);
    if (!x && !(sauf === undefined && vide)) return null;
    motif ??= x;
  }
  return motif && direFerme(nomDuLieu(m, t), motif);
}

/** Pourquoi personne n'ira à cet atelier ; null : quelqu'un y va. */
export function atelierFerme(m: Monde, e: Pose): string | null {
  let motif: Motif | null = null;
  for (const p of m.sim.personnes) if (p.statut !== 'libre' && !(motif = horsDAtteinte(m, poste(e), p))) return null;
  return motif && direFerme(nomDuType(e.type), motif);
}

interface Nom { nom: string; feminin?: boolean; pluriel?: boolean }
/** « le rouet », « l’égouttoir », « la huche à pain ». */
function defini(nom: string): Nom {
  const [, article, mot] = /^(ton|ta|un|une|des) (.+)$/.exec(nom) ?? [];
  if (!mot) return { nom };
  const feminin = article === 'ta' || article === 'une';
  return article === 'des' ? { nom: `les ${mot}`, pluriel: true } : { nom: /^[aeiouyéèêâîôûœ]/i.test(mot) ? `l’${mot}` : `${feminin ? 'la' : 'le'} ${mot}`, feminin };
}
const nomDuType = (type: string): Nom => {
  if (Object.hasOwn(ATELIERS, type)) { const { ton, feminin } = ATELIERS[type as IdAtelier]; return { ...defini(ton), feminin }; }
  if (MEUBLES[type]?.categorie === 'cuisson') return { nom: 'ce feu' };
  return Object.hasOwn(RESERVES_ARTICLE, type) ? defini(RESERVES_ARTICLE[type]!) : { nom: 'ce rangement' };
};
export const nomDuStock = (m: Monde, s: Stock): Nom => nomDuType(conteneursDe(m.etat).get(s.id)?.type ?? '');
function nomDuLieu(m: Monde, t: Travail): Nom {
  const vers = t.transport?.vers;
  const s = stockDe(m, vers);
  if (s) return nomDuStock(m, s);
  const atelier = t.cle.startsWith('d:four/') ? atelierDe(m, t.cle.slice('d:four/'.length)) : undefined;
  if (atelier) return nomDuType(atelier);
  return t.genre === 'arroser' || m.sim.parcelles.some((x) => x.id === vers) ? { nom: 'ce champ' } : { nom: 'ce chantier' };
}
const majuscule = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
/** « Le rouet est enfermé : perce une porte. » */
export function direFerme({ nom, feminin = false, pluriel = false }: Nom, motif: Motif): string {
  const est = pluriel ? 'sont' : 'est';
  const accord = `${feminin ? 'e' : ''}${pluriel ? 's' : ''}`;
  const le = pluriel ? 'les' : feminin ? 'la' : 'le';
  switch (motif) {
    case 'cloture': return `${majuscule(nom)} ${est} enfermé${accord} : pose un portail dans la clôture.`;
    case 'eau': return `${majuscule(nom)} ${est} de l’autre côté de l’eau ou de la montagne : bâtis un pont.`;
    case 'gue': return `${majuscule(nom)} ${est} de l’autre côté du gué, fermé par l’hiver : bâtis un pont, ou attends le redoux.`;
    case 'barree': return `${majuscule(nom)} ${est} derrière une porte barrée : débarre-la.`;
    case 'place': return `${majuscule(nom)} ${pluriel ? 'n’ont' : 'n’a'} pas de place autour : dégage un côté, ou déplace-${le}.`;
    default: return `${majuscule(nom)} ${est} enfermé${accord} : perce une porte.`;
  }
}
