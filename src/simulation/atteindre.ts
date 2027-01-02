import { MEUBLES } from '../donnees/meubles';
import { pieceSous } from '../modele';
import type { Vec } from '../rendu/contrat';
import { placerOuvertures } from '../modele/plan';
import { versMonde } from '../modele/geometrie';
import { aSesOuvertures } from './bati';
import { type But, CLOS_MAX, type Facons, type Motif, arrive, caseDeDepart, casesDuBut, grandLieuClos, lieuClos, relier } from './chemin';
import { guesOuverts } from '../carte/gues';
import type { Personne, Stock } from './contrat';
import { ATELIERS, type IdAtelier } from './donnees/fours';
import { RESERVES_ARTICLE } from './donnees/ressources';
import { etageDuChantier } from './etages';
import { peutYMonter } from './niveaux-marche';
import { type Pose, abordDuFour, atelierDe, poste } from './fours';
import { SANTE } from './donnees/besoins';
import { CLOTURE, type Grille, PAS, aCote, auSecSelonCarte, coutCase, liensDe, pasDepuis, peutEtreRelie } from './grille';
import { type Monde, grille, vue } from './monde';
import { portes } from './portes';
import { abordStock, conteneursDe, stockDe } from './stocks';
import { estEau } from './terre';
import type { Travail } from './travaux';
import { arroseDesArbres } from './arbres-eau';

/**
 * Ce que personne ne peut atteindre (décision du créateur : « ils n'essaient plus »). Un atelier dans une pièce sans porte, un bûcher derrière une clôture sans portail, un four
 * sur l'autre rive : on n'y porte rien, on n'y travaille pas, et l'alerte dit pourquoi. Dès qu'un chemin existe, tout repart.
 *
 * La recherche de chemin le découvrait trop tard, une fois la matière dans les bras, et recommençait chaque heure. Ici, on le sait avant de partir, en faisant le tour du lieu
 * depuis le but. Ce n'est jamais une supposition : on ne dit « hors d'atteinte » que là où la recherche échouerait à coup sûr, avec le même but, les mêmes pas (`chemin.ts`) et les mêmes derniers recours (`dernierRecours`).
 * Rien n'est écrit dans la partie. La réponse se garde avec la grille du sol : un mur, une porte, un pont de plus, et elle se refait.
 */

/** Ce qui ferme un lieu, et donc le remède. En plus des motifs de la marche : une porte bouchée, des choses autour, ou l'on ne sait pas mieux dire. */
export type Ferme = Motif | 'porte' | 'obstacle' | 'passage';

/** La faim ou le froid lui prend sa santé. */
export const aBout = (p: Pick<Personne, 'besoins'>): boolean => Math.max(p.besoins.faim, p.besoins.froid) >= SANTE.bout;
/**
 * Ce que l'on tente quand le chemin ordinaire est fermé, et rien d'autre : la marche (`rejoindre`, `gens.ts`) et `horsDAtteinte` lisent cette règle-ci, pour ne jamais se contredire.
 * À bout, l'hiver, il passe le gué dans l'eau glacée plutôt que de mourir en vue de son feu ; enfermé par une clôture basse, il l'enjambe. Avec une bête, il l'attache d'abord.
 */
export function dernierRecours(p: Partial<Pick<Personne, 'besoins' | 'mene'>>, motif: Motif | undefined, gues: boolean): Facons | null {
  if (p.mene) return null;
  if (motif === 'gue') return p.besoins && aBout({ besoins: p.besoins }) ? { gues: true } : null;
  return motif === 'enferme' ? { gues, enjambe: true } : null;
}

/** Ce que l'on sait d'un but, tant que le sol ne change pas. */
interface Abord {
  buts: readonly number[];
  /** Cases d'où l'on y va. */
  relies: Set<number>;
  /** Tout l'endroit, quand on n'en sort pas. */
  clos?: { cases: ReadonlySet<number>; motif: Ferme };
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
type Passant = Vec & { etage?: number; auNiveau?: number } & Partial<Pick<Personne, 'statut' | 'id' | 'lit' | 'besoins' | 'mene'>>;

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
export function horsDAtteinte(m: Monde, but: But, de: Passant): Ferme | null {
  // Sous la montagne, on passe par les échelles.
  if (but.etage !== undefined && but.etage > 0) return peutYMonter(m, but) ? null : 'passage';
  if (but.etage !== undefined || de.etage !== undefined || de.auNiveau) return null;
  const g = grille(m);
  const ici = departDe(g, de);
  if (ici === null) return null;
  const gues = guesOuverts(m.climat);
  const motif = selon(m, g, but, de, ici, gues);
  if (motif !== 'gue') return motif;
  // Une bête l'arrêterait, mais il l'attache et finit à pied : c'est à pied que l'on juge.
  const autre = dernierRecours({ besoins: de.besoins }, motif, gues);
  return autre ? selon(m, g, but, de, ici, autre.gues === true) : motif;
}
/**
 * Il est enfermé, et ce but est dehors : même en enjambant ce qui s'enjambe, il n'en sort pas. `horsDAtteinte` regarde depuis le but ; quand le but est au large et que c'est LUI qui est
 * enfermé, elle n'en sait rien et le laisse essayer.
 */
export function enfermeLoinDe(m: Monde, but: But, p: Personne): boolean {
  // Là-haut, ce qui est au sol sous lui ne dit rien de sa route.
  if (but.etage !== undefined || p.etage !== undefined || p.auNiveau) return false;
  const g = grille(m);
  const ici = departDe(g, p);
  if (ici === null || arrive(g, p, but)) return false;
  const fermees = barrees(m);
  const gues = guesOuverts(m.climat) || aBout(p);
  const cle = `${gues}${fermees && `/${p.id}/${Math.floor(m.heure)}/${fermees}`}`;
  let par = enclos.get(g);
  if (!par) enclos.set(g, (par = new Map()));
  let vus = par.get(cle);
  if (!vus) par.set(cle, (vus = { large: new Set(), clos: [] }));
  if (vus.large.has(ici)) return false;
  let la = vus.clos.find((x) => x.has(ici));
  if (!la) {
    const r = grandLieuClos(g, ici, (x) => !fermees || !!x.libre || portes().peutPasser(vue(m), p.id, x, m.heure), { gues, enjambe: true });
    if (!r.clos) { for (const k of r.cases) vus.large.add(k); return false; }
    vus.clos.push((la = new Set(r.cases)));
  }
  const dedans = la;
  return !casesDuBut(g, but).some((k) => dedans.has(k));
}
/** Les lieux dont on a déjà fait le tour : ceux d'où l'on ne sort pas, et les cases d'où l'on est au large. */
const enclos = new WeakMap<Grille, Map<string, { large: Set<number>; clos: ReadonlySet<number>[] }>>();
/** La même question, les gués ouverts ou non. */
function selon(m: Monde, g: Grille, but: But, de: Passant, ici: number, gues: boolean): Ferme | null {
  const fermees = de.statut === undefined ? '' : barrees(m);
  const passe = (p: Parameters<ReturnType<typeof portes>['peutPasser']>[2]): boolean => !fermees || !!p.libre || portes().peutPasser(vue(m), de.id!, p, m.heure);
  let par = abords.get(g);
  if (!par) abords.set(g, (par = new Map()));
  const cle = `${but.x},${but.y},${but.portee},${gues ? 'g' : ''}${fermees && `${de.id}/${de.lit}/${fermees}`}`;
  let a = par.get(cle);
  if (!a) par.set(cle, (a = { buts: casesDuBut(g, but), relies: new Set() }));
  if (a.relies.has(ici) || a.large) return null;
  if (a.clos?.cases.has(ici) || arrive(g, de, but)) return null;
  if (!a.buts.length) return 'place';
  if (!a.buts.some((b) => peutEtreRelie(g, ici, b, gues))) return !gues && a.buts.some((b) => peutEtreRelie(g, ici, b, true)) ? 'gue' : 'eau';
  if (!a.clos) {
    const r = relier(g, a.buts, ici, { passe, gues });
    if (r.etat === 'loin') { a.large = true; return null; }
    if (r.etat === 'relie') { for (const k of r.vues) a.relies.add(k); return null; }
    a.clos = { cases: r.vues, motif: fermees && relier(g, a.buts, ici, { passe: () => true, gues }).etat !== 'clos' ? 'barree' : ceQuiFerme(m, g, but, r.vues) };
  }
  // Un petit lieu clos arrête la marche tout de suite. Devant un grand, c'est lui qu'elle trouve enfermé s'il l'est aussi : il enjambe alors ce qui le retient, et le reste (`dernierRecours`).
  return a.clos.cases.size > CLOS_MAX && lieuClos(g, ici, passe, { gues }) ? null : a.clos.motif;
}
/** Le plus loin que l'on regarde de l'autre côté de ce qui ferme (m) : un mur, un rocher ; une rivière. */
const EPAISSEUR = { chose: 4, eau: 40 };
/** Ce qui ferme VRAIMENT ce lieu : là où, l'obstacle ôté, on serait au large. Une porte bouchée, une clôture sans portail, des choses, un mur sans porte, l'eau ; à défaut, on ne donne pas de faux conseil. */
function ceQuiFerme(m: Monde, g: Grille, but: But, cases: ReadonlySet<number>): Ferme {
  const petits = new Set<number>();
  const auLarge = (k: number): boolean => {
    if (petits.has(k)) return false;
    const clos = lieuClos(g, k, () => true, { gues: true });
    if (clos) for (const x of clos) petits.add(x);
    return !clos;
  };
  if (porteBouchee(m, g, but, cases, auLarge)) return 'porte';
  const vers: Record<'cloture' | 'obstacle' | 'murs' | 'eau', Set<number>> = { cloture: new Set(), obstacle: new Set(), murs: new Set(), eau: new Set() };
  for (const k of cases) {
    const x = k % g.cote;
    const y = (k - x) / g.cote;
    const genes = pasDepuis(g, x, y);
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = PAS[d]!;
      if (coutCase(g, x + dx, y + dy) && ((genes >> (2 * d)) & 3) < CLOTURE) continue;
      let [n, eau, cloture, roche] = [1, false, false, false];
      for (; n <= (eau ? EPAISSEUR.eau : EPAISSEUR.chose); n++) {
        const [u, v] = [x + n * dx, y + n * dy];
        cloture ||= aCote(g, { x: u + 0.5 - dx / 2, y: v + 0.5 - dy / 2 }, 'cloture', 0.8);
        if (coutCase(g, u, v)) break;
        if (estEau(m.etat, { x: u + 0.5, y: v + 0.5 })) eau = true;
        else if (!auSecSelonCarte(g, u, v)) roche = true;
      }
      const la = (y + n * dy) * g.cote + x + n * dx;
      // La montagne ne se perce pas d'un conseil.
      if (roche || n > (eau ? EPAISSEUR.eau : EPAISSEUR.chose) || cases.has(la)) continue;
      const piece = (i: number): unknown => pieceSous(m.etat, { x: x + i * dx + 0.5, y: y + i * dy + 0.5 })?.piece;
      vers[eau ? 'eau' : cloture ? 'cloture' : n === 1 || piece(0) !== piece(n) ? 'murs' : 'obstacle'].add(la);
    }
  }
  for (const f of ['cloture', 'obstacle', 'murs', 'eau'] as const) for (const k of vers[f]) if (auLarge(k)) return f;
  return 'passage';
}
/** Sa maison a une porte qui donne dehors, mais on ne passe plus par là : un rocher, un coffre devant le seuil. */
function porteBouchee(m: Monde, g: Grille, but: But, cases: ReadonlySet<number>, auLarge: (k: number) => boolean): boolean {
  const h = pieceSous(m.etat, but)?.maison;
  if (!h || !aSesOuvertures(m.etat, h, 'porte')) return false;
  const passent = new Set([...liensDe(g).values()].flatMap((l) => l.map((x) => x.porte.ouvertureId)));
  return placerOuvertures(h).some((o) => {
    if (o.ouverture.type !== 'porte' || passent.has(o.ouverture.id)) return false;
    const c = versMonde(h, o.centre);
    let [dedans, dehors] = [false, false];
    for (let y = Math.floor(c.y) - 3; y <= c.y + 3; y++) for (let x = Math.floor(c.x) - 3; x <= c.x + 3; x++) {
      if (!coutCase(g, x, y)) continue;
      const k = y * g.cote + x;
      if (cases.has(k)) dedans ||= Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) < 2;
      else dehors ||= auLarge(k);
    }
    return dedans && dehors;
  });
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

/** Où ce travail oblige à aller avec quelque chose dans les bras, à quel atelier ou à quel champ ; rien : la recherche de chemin suffit. Plusieurs endroits : un seul que l'on rejoint suffit. */
function butsDuTravail(m: Monde, t: Travail): readonly But[] {
  // Ranger : la réserve a déjà été choisie parmi celles que l'on rejoint (`reservePour`), sauf une porte barrée, qui n'arrête pas tout le monde.
  if ((t.genre === 'ranger' || t.genre === 'approvisionner') && !barrees(m)) return RIEN;
  if (t.transport) { const la = destination(m, t.transport.vers); return la ? [la] : RIEN; }
  const la: But = { x: t.x, y: t.y, portee: t.portee, ...(t.etage !== undefined && { etage: t.etage }) };
  // Les arbres à arroser : chacun est son propre lieu, `arbres-eau.ts` le sait.
  // Un champ : la prochaine case à faire, ou le milieu ; une clôture qui le coupe en deux n'arrête que l'autre moitié.
  if (t.cle.startsWith('p:')) { const c = destination(m, t.cle.slice(2)); return c ? [la, c] : [la]; }
  return t.chevalet || (t.cle.startsWith('d:four/') && t.genre !== 'trier') || t.genre === 'poser' || t.cle.startsWith('f:') || (t.genre === 'arroser' && !arroseDesArbres(t.cle)) ? [la] : RIEN;
}
const RIEN: readonly But[] = [];
/** Pourquoi personne n'ira y travailler, en une phrase ; null : on y va. `sauf` : la personne qui demande ; sans elle, il faut que tous en soient coupés. */
export function lieuFerme(m: Monde, t: Travail, sauf?: string): string | null {
  const buts = butsDuTravail(m, t);
  if (!buts.length) return null;
  // Quelqu'un est dedans, mais plus rien à y prendre : c'est encore ce qui le ferme qu'il faut dire.
  const vide = t.genre === 'apporter_materiaux' && !t.transport;
  let motif: Ferme | null = null;
  for (const p of m.sim.personnes) {
    if (sauf === undefined ? p.statut === 'libre' : p.id !== sauf) continue;
    let x: Ferme | null = null;
    for (const but of buts) if (!(x = horsDAtteinte(m, but, p))) break;
    if (!x && !(sauf === undefined && vide)) return null;
    motif ??= x;
  }
  return motif && direFerme(nomDuLieu(m, t), motif);
}

/**
 * Pourquoi personne n'ira à cet atelier ; null : quelqu'un y va. Une pièce sans issue est fermée même si l'artisan est resté dedans : rien ne lui parvient. Une cour close, elle,
 * peut tenir toute la ferme : ceux qui y sont y travaillent.
 */
export function atelierFerme(m: Monde, e: Pose): string | null {
  let [motif, dedans]: [Ferme | null, boolean] = [null, false];
  for (const p of m.sim.personnes) {
    if (p.statut === 'libre') continue;
    const x = horsDAtteinte(m, poste(e), p);
    if (e.maisonId && (x === 'murs' || x === 'porte')) return direFerme(nomDuType(e.type), x);
    if (x) motif ??= x; else dedans = true;
  }
  return motif && !dedans ? direFerme(nomDuType(e.type), motif) : null;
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
  if (t.cle.startsWith('f:')) return { nom: m.etat.traces.some((x) => `f:${x.id}` === t.cle) ? 'ce rang de vigne' : 'cet arbre' };
  const atelier = t.cle.startsWith('d:four/') ? atelierDe(m, t.cle.slice('d:four/'.length)) : undefined;
  if (atelier) return nomDuType(atelier);
  return t.genre === 'arroser' || t.cle.startsWith('p:') || m.sim.parcelles.some((x) => x.id === vers) ? { nom: 'ce champ' } : { nom: 'ce chantier' };
}
const majuscule = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
/** « Le rouet est enfermé : perce une porte. » */
export function direFerme({ nom, feminin = false, pluriel = false }: Nom, motif: Ferme): string {
  const est = pluriel ? 'sont' : 'est';
  const accord = `${feminin ? 'e' : ''}${pluriel ? 's' : ''}`;
  const le = pluriel ? 'les' : feminin ? 'la' : 'le';
  switch (motif) {
    case 'cloture': return `${majuscule(nom)} ${est} enfermé${accord} : pose un portail dans la clôture.`;
    case 'eau': return `${majuscule(nom)} ${est} de l’autre côté de l’eau ou de la montagne : bâtis un pont.`;
    case 'gue': return `${majuscule(nom)} ${est} de l’autre côté du gué, fermé par l’hiver : bâtis un pont, ou attends le redoux.`;
    case 'barree': return `${majuscule(nom)} ${est} derrière une porte barrée : débarre-la.`;
    case 'porte': return `${majuscule(nom)} ${est} enfermé${accord} : dégage la porte, elle est bouchée.`;
    case 'obstacle': return `${majuscule(nom)} ${est} enfermé${accord} : dégage ce qui ${pluriel ? 'les' : 'l’'}${pluriel ? ' ' : ''}entoure.`;
    case 'passage': return `Personne ne peut atteindre ${nom} : ouvre un passage.`;
    case 'place': return `${majuscule(nom)} ${pluriel ? 'n’ont' : 'n’a'} pas de place autour : dégage un côté, ou déplace-${le}.`;
    default: return `${majuscule(nom)} ${est} enfermé${accord} : perce une porte.`;
  }
}
