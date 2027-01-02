import type { Carte } from '../carte/contrat';
import { SOL_EAU, SOL_MONTAGNE } from '../carte/lecture';
import { COTE_DALLE, type EtatJeu, type SauvageChange } from '../jeu/contrat';
import { chezUneFamille } from './familles-union';
import { type Case, PONT_MAX, carteDe, casesPinceauSol, constructible, contientCase, contoursMonde, estAMoi, peindreSol, poseMonde, tailleMeuble } from '../modele';
import { contient, distancePolygone, projeter } from '../modele/geometrie';
import { LOIN_DE_LEAU, RAISONS_TERRAIN, sousSolDessous } from '../modele/sous-sol-terrain';
import { batisAutour, meublesDehorsAutour, objetsAutour, tracesAutour } from '../modele/index-spatial';
import { gene, pointChezSoi, rayonSauvage, sauvagesPres } from '../modele/monde';
import { mursMonde } from '../modele/murs-monde';
import { rayonGenant, segmentsTrace } from '../modele/regles';
import { type ResultatDetaille, echec } from '../modele/resultat';
import { accorderPonts, batirPonts, sousTablier } from '../modele/tabliers';
import type { Vec } from '../rendu/contrat';
import type { ActionRecolte } from './actions';
import type { Priorite } from './contrat';
import { TERRASSEMENT } from './donnees/terrassement';
import { HEURES_JOURNEE } from './donnees/travaux';
import { degager } from './gens';
import { caseLibre, coutCase } from './grille';
import { lire } from './lecture';
import { type Monde, grille, nouvelId, mettre } from './monde';
import { type ResultatTache, commander } from './taches';
import { type CaseTerre, type GenreTerre, type ProjetTerre, TERRE_VIERGE, type Terrassement } from './terrassement-etat';
import { type EauxCreusees, type IndexTerre, cotesDe, eauIci, eauxCreusees as vueDesEaux, indexTerre, refusCombler, suivreTerre, terreDe, terreEn, voisines4 } from './terre';
import { type Travail, raisonBlocage, travailDe } from './travaux';

/**
 * Creuser et remblayer : canaux, fossés, étangs, douves. Rien ne tourne tant que `simulation.terrassement` est absent. Un tracé est un projet
 * (`terre-N`), un travail à la pelle qui avance case par case ; l'eau vient ensuite d'elle-même, de proche en proche, et ne sort jamais de ce
 * qui est creusé. La carte générée n'est jamais touchée.
 */

const PAS_ACTIF = 'On ne sait pas encore creuser la terre.';
/** RÉGLAGE. L'état lui-même si c'est déjà fait. À appeler une fois, après `commencer`. Va aux pays déjà créés. */
export const activerTerrassement = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.terrassement ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: PAS_ACTIF };
    ecrire(m, TERRE_VIERGE);
    return undefined;
  });
export const terrassementActif = (etat: EtatJeu): boolean => !!etat.simulation?.terrassement;
/** Le monde a changé : la marche et les champs doivent le voir aussitôt. */
function ecrire(m: Monde, o: Partial<Terrassement>, cases?: Parameters<typeof suivreTerre>[3]): void {
  const avant = m.sim.terrassement ?? TERRE_VIERGE;
  m.sim.terrassement = { ...avant, ...o };
  if (cases) suivreTerre(avant, m.sim.terrassement, carteDe(m.etat)!, cases);
  m.etat = { ...m.etat, simulation: { ...m.etat.simulation!, terrassement: m.sim.terrassement } };
}
/** Heures par case, l'outillage de l'âge compris. */
const heuresCase = (genre: GenreTerre, avecDeblais = true): number => (TERRASSEMENT.heures[genre] * (genre === 'remblayer' && !avecDeblais ? TERRASSEMENT.sansDeblais : 1)) / TERRASSEMENT.allure;
const HEURES = { get creuser(): number { return heuresCase('creuser'); }, get remblayer(): number { return heuresCase('remblayer'); } };

// ───────────── Où l'on peut ─────────────

const REFUS = {
  a_toi: 'Ce terrain n’est pas à toi : achète-le pour creuser jusqu’à l’eau.', famille: 'C’est la terre d’une famille.', rive: 'Cette rive n’est pas à toi : achète-la d’abord.', hors: 'C’est le bord du monde.', deja: 'C’est déjà creusé.', prevu: 'C’est déjà prévu.', eau: 'Il y a déjà de l’eau ici.', roche: 'La roche ne se creuse pas à la pelle.', lieu: 'On ne creuse pas sur un lieu ancien.',
  mur: 'C’est trop près d’un mur ou d’une maison.', cloture: 'Une clôture passe ici : enlève-la d’abord.', objet: 'Un objet est posé ici : déplace-le d’abord.', meuble: 'Un meuble est posé ici : déplace-le d’abord.', pont: 'Un pont passe ici : enlève-le d’abord.',
  arbre: 'Un arbre est debout ici : abats-le d’abord.', rocher: 'Un rocher gêne : enlève-le d’abord.', buisson: 'Un buisson gêne : débroussaille-le d’abord.',
  rien: 'Il n’y a rien à combler ici.', comble: 'C’est déjà comblé.', loin: 'On comble depuis sa propre rive, de proche en proche.',
} as const;
/** Demi-côté d'une case, un peu en dedans : ce qui la touche la gêne. */
const DEMI = 0.5;
/** Ce qui gêne dans une zone, cherché une fois pour tout le tracé : on relit cela à chaque mouvement du doigt. */
function juge(etat: EtatJeu, carte: Carte, cases: readonly CaseTerre[]): { creuser: (c: CaseTerre) => string | null; pont: (c: CaseTerre) => boolean } {
  const z = { x0: Math.min(...cases.map((c) => c.x)), y0: Math.min(...cases.map((c) => c.y)), x1: Math.max(...cases.map((c) => c.x)) + 1, y1: Math.max(...cases.map((c) => c.y)) + 1 };
  const batis = batisAutour(etat, z, 2);
  const contours = etat.maisons.filter((h) => batis.includes(h)).flatMap((h) => contoursMonde(h));
  const murs = batis.flatMap(mursMonde);
  const clotures = tracesAutour(etat, z).flatMap((t) => segmentsTrace(t));
  const objets = objetsAutour(etat, z);
  const meubles = meublesDehorsAutour(etat, z).filter((f) => f.maisonId === null).map((f) => { const t = tailleMeuble(f); return { ...poseMonde(etat, f), r: Math.hypot(t.l, t.h) / 2 }; });
  const sauvages = sauvagesPres(etat, z, 2).filter(gene);
  const lieux = carte.lieux.filter((l) => l.x + l.rayon > z.x0 - 1 && l.x - l.rayon < z.x1 + 1 && l.y + l.rayon > z.y0 - 1 && l.y - l.rayon < z.y1 + 1);
  const milieu = (c: CaseTerre): Vec => ({ x: c.x + 0.5, y: c.y + 0.5 });
  const pont = (c: CaseTerre): boolean => !!etat.ponts?.some((q) => projeter(milieu(c), q.a, q.b).d < q.largeur / 2 + DEMI - 0.05);
  const pres = (p: Vec, q: Vec, r: number): boolean => Math.hypot(p.x - q.x, p.y - q.y) < r + DEMI;
  return {
    pont,
    creuser: (c) => {
      const p = milieu(c);
      if (murs.some(([a, b]) => projeter(p, a, b).d < 0.75) || contours.some((k) => distancePolygone(k, p) < DEMI)) return REFUS.mur;
      if (pont(c)) return REFUS.pont;
      if (sousSolDessous(etat, c.x, c.y, LOIN_DE_LEAU)) return RAISONS_TERRAIN.canal;
      if (lieux.some((l) => pres(l, p, l.rayon))) return REFUS.lieu;
      const s = sauvages.find((x) => pres(x, p, rayonSauvage(x)));
      if (s) return REFUS[s.sorte];
      if (meubles.some((f) => pres(f, p, f.r))) return REFUS.meuble;
      if (objets.some((e) => pres(e, p, rayonGenant(e)))) return REFUS.objet;
      return clotures.some(([a, b]) => projeter(p, a, b).d < DEMI) ? REFUS.cloture : null;
    },
  };
}
/**
 * L'eau de la carte ne se possède pas : on ne la comble que depuis sa propre rive, ou à la suite de ce qu'on a déjà comblé, et jamais contre
 * la terre d'un autre.
 */
function refusRive(etat: EtatJeu, carte: Carte, comblees: ReadonlySet<number>, c: CaseTerre): string | null {
  const autour = voisines4(c).filter((v) => v.x >= 0 && v.y >= 0 && v.x < carte.cote && v.y < carte.cote);
  if (autour.some((v) => carte.sols[v.y * carte.cote + v.x] !== SOL_EAU && carte.sols[v.y * carte.cote + v.x] !== SOL_MONTAGNE && !estAMoi(etat, v.x, v.y))) return REFUS.rive;
  return autour.some((v) => estAMoi(etat, v.x, v.y) || comblees.has(v.y * carte.cote + v.x)) ? null : REFUS.loin;
}

export interface DevisTerrassement {
  /** Ce qui sera fait, dans l'ordre où on le fera. */
  bonnes: CaseTerre[];
  refusees: (CaseTerre & { raison: string })[];
  /** Cases à acheter d'abord (`devisAchat`, `acheterTerrain`) : on ne creuse et l'on ne comble que sur sa terre. */
  aAcheter: CaseTerre[];
  valide: boolean;
  /** Pourquoi rien ne peut se faire, ou ce qui écarte le plus de cases. */
  raison?: string;
  /** Heures d'ouvrage d'une personne, et journées. */
  heures: number;
  jours: number;
  /** Cases de terre : ce qu'on en sortira, ce qu'il en faut, ce qu'on a de côté, et ce qu'il faudra aller gratter alentour. */
  deblais: { donne: number; prend: number; reserve: number; manque: number };
  /** Creuser : combien de ces cases se rempliront, car elles sont reliées à l'eau. */
  enEau: number;
  /** Mètres carrés de champ et de chemin que l'on perd. */
  champ: number;
  chemin: number;
  /** Ce qu'il faut savoir avant de lever le doigt, en une phrase. */
  avis?: string;
}
const vide = (refusees: DevisTerrassement['refusees'], raison?: string): DevisTerrassement => ({ bonnes: [], refusees, aAcheter: [], valide: false, ...(raison && { raison }), heures: 0, jours: 0, deblais: { donne: 0, prend: 0, reserve: 0, manque: 0 }, enEau: 0, champ: 0, chemin: 0 });
/** Un sol est-il peint sur cette case ? */
const pavee = (etat: EtatJeu, c: CaseTerre): boolean => {
  let n = 0;
  for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) if (etat.dallages?.some((d) => contientCase(d.cases, Math.floor(c.x / COTE_DALLE) + u, Math.floor(c.y / COTE_DALLE) + v))) n++;
  return n >= 2;
};
/** Distance en cases de chacune à la première rangée ; `Infinity` pour celles qui n'y sont pas reliées. */
function rangees(cote: number, cases: ReadonlySet<number>, premiere: (k: number) => boolean): Map<number, number> {
  const d = new Map<number, number>();
  for (const k of cases) if (premiere(k)) d.set(k, 0);
  for (const [k, n] of d) for (const v of cotesDe(cote, k)) if (cases.has(v) && !d.has(v)) d.set(v, n + 1);
  return d;
}
/** On creuse à sec, en gardant pour la fin le bouchon qui retient l'eau ; on comble depuis la terre ferme. Rang par rang, en revenant sur ses pas. */
function enOrdre(cote: number, genre: GenreTerre, cles: readonly number[], index: IndexTerre, carte: Carte): number[] {
  const la = new Set(cles);
  const mouille = (k: number): boolean => eauIci(index, carte, k);
  const d = rangees(cote, genre === 'creuser' ? new Set([...la, ...index.fosses.keys()]) : la, (k) => cotesDe(cote, k).some((v) => (genre === 'creuser' ? mouille(v) : !la.has(v) && !mouille(v))));
  const rang = (k: number): number => { const n = d.get(k); return genre === 'creuser' ? (n === undefined ? -1e9 : -n) : (n ?? 1e9); };
  const y0 = Math.min(...cles.map((k) => Math.floor(k / cote)));
  return [...cles].sort((a, b) => {
    const [ya, yb, xa, xb] = [Math.floor(a / cote), Math.floor(b / cote), a % cote, b % cote];
    return rang(a) - rang(b) || ya - yb || ((ya - y0) % 2 ? xb - xa : xa - xb);
  });
}
/** Ce que donnerait ce tracé, sans rien changer : la même règle que `terrasser`. À relire à chaque mouvement du doigt. */
export function devisTerrassement(etat: EtatJeu, cases: Iterable<Case>, genre: GenreTerre): DevisTerrassement {
  const carte = carteDe(etat);
  const t = etat.simulation?.terrassement;
  const uniques = new Map<string, CaseTerre>();
  for (const c of cases) if (Number.isFinite(c.x) && Number.isFinite(c.y)) uniques.set(`${Math.floor(c.x)},${Math.floor(c.y)}`, { x: Math.floor(c.x), y: Math.floor(c.y) });
  const toutes = [...uniques.values()];
  if (!t || !carte) return vide(toutes.map((c) => ({ ...c, raison: PAS_ACTIF })), PAS_ACTIF);
  if (!toutes.length) return vide([]);
  const { cote } = carte;
  const index = indexTerre(etat, carte);
  const prevues = new Set(t.projets.flatMap((p) => p.cases.map((c) => c.y * cote + c.x)));
  const comblees = new Set([...index.remblais, ...t.projets.flatMap((p) => (p.genre === 'remblayer' ? p.cases.map((c) => c.y * cote + c.x) : []))]);
  const j = juge(etat, carte, toutes);
  const refusees: DevisTerrassement['refusees'] = [];
  const prises: number[] = [];
  const refuser = (c: CaseTerre, raison: string): void => void refusees.push({ ...c, raison });
  /** Eau de la carte : jugée ensuite, du bord vers le large. */
  let natures: CaseTerre[] = [];
  for (const c of toutes) {
    const k = c.y * cote + c.x;
    if (c.x < 0 || c.y < 0 || c.x >= cote || c.y >= cote) { refuser(c, REFUS.hors); continue; }
    if (prevues.has(k)) { refuser(c, REFUS.prevu); continue; }
    const fait = index.canaux.has(k) || index.fosses.has(k);
    const naturelle = carte.sols[k] === SOL_EAU;
    if (genre === 'creuser') {
      const raison = fait ? REFUS.deja : index.remblais.has(k) ? j.creuser(c) : naturelle ? REFUS.eau : carte.sols[k] === SOL_MONTAGNE ? REFUS.roche : chezUneFamille(etat, c.x, c.y) ? REFUS.famille : !estAMoi(etat, c.x, c.y) ? REFUS.a_toi : j.creuser(c);
      if (raison) refuser(c, raison);
      else prises.push(k);
    } else if (j.pont(c)) refuser(c, REFUS.pont);
    else if (fait) prises.push(k);
    else if (!naturelle) refuser(c, REFUS.rien);
    else if (index.remblais.has(k)) refuser(c, REFUS.comble);
    else natures.push(c);
  }
  const refusNature = (c: CaseTerre): string | null => refusRive(etat, carte, comblees, c) ?? refusCombler(carte, (q) => comblees.has(q), c.y * cote + c.x);
  // Une anse se comble de proche en proche : chaque case prise peut en permettre une autre.
  for (let change = true; change && natures.length;) {
    change = false;
    natures = natures.filter((c) => {
      const k = c.y * cote + c.x;
      if (refusNature(c)) return true;
      comblees.add(k);
      prises.push(k);
      return !(change = true);
    });
  }
  for (const c of natures) refuser(c, refusNature(c)!);
  const compte = new Map<string, number>();
  for (const r of refusees) compte.set(r.raison, (compte.get(r.raison) ?? 0) + 1);
  const principale = [...compte].sort((a, b) => b[1] - a[1])[0]?.[0];
  // Ce qu'il suffirait d'acheter : l'eau et la roche, elles, ne se vendent pas.
  const vendues = new Map<number, CaseTerre>();
  const aVendre = (c: CaseTerre): void => { if (constructible(carte, c.x, c.y) && !estAMoi(etat, c.x, c.y)) vendues.set(c.y * cote + c.x, { x: c.x, y: c.y }); };
  for (const r of refusees) if (r.raison === REFUS.a_toi) aVendre(r);
  else if (r.raison === REFUS.rive) voisines4(r).forEach(aVendre);
  const aAcheter = [...vendues.values()];
  if (!prises.length) return { ...vide(refusees, principale), aAcheter };
  if (prises.length > TERRASSEMENT.max) return { ...vide(refusees), aAcheter, raison: `C’est trop d’un coup : ${TERRASSEMENT.max} mètres carrés au plus.` };
  const ordre = enOrdre(cote, genre, prises, index, carte);
  const bonnes = ordre.map((k): CaseTerre => ({ x: k % cote, y: Math.floor(k / cote) }));
  const n = bonnes.length;
  const reserve = Math.floor(t.deblais + 1e-6);
  const manque = genre === 'remblayer' ? Math.max(0, n - reserve) : 0;
  const heures = genre === 'creuser' ? n * heuresCase('creuser') : (n - manque) * heuresCase('remblayer') + manque * heuresCase('remblayer', false);
  const la = new Set(prises);
  const enEau = genre === 'creuser' ? [...rangees(cote, new Set([...la, ...index.fosses.keys()]), (k) => (index.remblais.has(k) && la.has(k)) || cotesDe(cote, k).some((v) => eauIci(index, carte, v))).keys()].filter((k) => la.has(k)).length : 0;
  const champ = genre === 'creuser' ? (etat.simulation?.parcelles ?? []).reduce((s, p) => s + p.cases.filter((c) => la.has(c.y * cote + c.x)).length, 0) : 0;
  const chemin = genre === 'creuser' ? bonnes.filter((c) => pavee(etat, c)).length : 0;
  const pertes = [champ ? `${champ} m² de ton champ` : '', chemin ? 'ton chemin' : ''].filter(Boolean).join(' et ');
  const avis = champ || chemin ? `Ce tracé coupe ${pertes}${chemin ? ' : il faudra un pont' : ''}.` : genre === 'creuser' && !enEau ? 'Rien ne relie ce tracé à l’eau : il restera à sec.' : manque ? 'Tu n’as pas assez de terre de côté : il ira en chercher alentour, c’est plus long.' : undefined;
  return {
    bonnes, refusees, aAcheter, valide: true, ...(principale && { raison: principale }), heures, jours: Math.max(0.5, Math.ceil((heures / HEURES_JOURNEE) * 2) / 2),
    deblais: { donne: genre === 'creuser' ? n : 0, prend: genre === 'remblayer' ? n : 0, reserve, manque }, enEau, champ, chemin, ...(avis && { avis }),
  };
}

// ───────────── Commander ─────────────

const minuscule = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
/** Ouvre le projet dans ce plan de travail. Une phrase si rien ne peut se faire. */
export function ouvrirProjet(m: Monde, genre: GenreTerre, cases: Iterable<Case>, priorite: Priorite = 2): { projetId: string; avis?: string } | { raison: string } {
  if (!m.sim.terrassement) return { raison: PAS_ACTIF };
  const d = devisTerrassement(m.etat, cases, genre);
  if (!d.valide) return { raison: d.raison ?? (genre === 'creuser' ? 'Montre d’abord où creuser.' : 'Montre d’abord où remblayer.') };
  const id = nouvelId(m, 'terre');
  ecrire(m, { projets: [...m.sim.terrassement.projets, { id, genre, cases: d.bonnes, total: d.bonnes.length, fait: 0, priorite }] });
  const avis = d.aAcheter.length ? `Une partie n’est pas prévue. ${d.refusees.find((x) => x.raison === REFUS.a_toi || x.raison === REFUS.rive)!.raison}` : d.avis ?? (d.refusees.length ? `Une partie a été laissée : ${minuscule(d.raison!)}` : undefined);
  return { projetId: id, ...(avis && { avis }) };
}
/** Désigne ces cases (`casesDuPinceau`) à creuser ou à remblayer. Ce qui ne peut pas l'être est laissé, et `avis` le dit. */
export const terrasser = (etat: EtatJeu, genre: GenreTerre, cases: Iterable<Case>, priorite: Priorite = 2): ResultatTache & { projetId?: string } => {
  let projetId: string | undefined;
  const r = commander(etat, (m) => {
    const p = ouvrirProjet(m, genre, cases, priorite);
    if ('raison' in p) return p;
    projetId = p.projetId;
    return p.avis ? { avis: p.avis } : undefined;
  });
  return r.ok && projetId !== undefined ? { ...r, projetId } : r;
};
const sansCases = (projets: readonly ProjetTerre[], id: string | null, la: ReadonlySet<string>): ProjetTerre[] => projets.flatMap((p) => {
  if (id !== null && p.id !== id) return [p];
  const cases = p.cases.filter((c) => !la.has(`${c.x},${c.y}`));
  if (cases.length === p.cases.length) return [p];
  return cases.length ? [{ ...p, cases, total: p.total - p.cases.length + cases.length, fait: cases[0] === p.cases[0] ? p.fait : 0 }] : [];
});
/** Oublie un tracé. Ne coûte rien ; ce qui est déjà creusé ou comblé le reste. */
export const annulerTerrassement = (etat: EtatJeu, projetId: string): ResultatTache =>
  commander(etat, (m) => {
    const projets = m.sim.terrassement?.projets ?? [];
    if (!projets.some((p) => p.id === projetId)) return { raison: 'Ce tracé n’existe plus.' };
    return ecrire(m, { projets: projets.filter((p) => p.id !== projetId) });
  });
/** La gomme : retire ces cases de tous les tracés. */
export const effacerTerrassement = (etat: EtatJeu, cases: Iterable<Case>): ResultatTache =>
  commander(etat, (m) => {
    const la = new Set([...cases].map((c) => `${Math.floor(c.x)},${Math.floor(c.y)}`));
    const avant = m.sim.terrassement?.projets ?? [];
    const projets = sansCases(avant, null, la);
    if (projets.length === avant.length && projets.every((p, i) => p === avant[i])) return { raison: 'Aucun tracé à effacer ici.' };
    return ecrire(m, { projets });
  });
/** Priorité d'un projet. Faux s'il n'existe pas : `prioriser` s'en sert. */
export function prioriserTerre(m: Monde, id: string, priorite: Priorite): boolean {
  const projets = m.sim.terrassement?.projets ?? [];
  if (!projets.some((p) => p.id === id)) return false;
  ecrire(m, { projets: projets.map((p) => (p.id === id ? { ...p, priorite } : p)) });
  return true;
}

// ───────────── À la pelle ─────────────

/** À portée de pelle, une case voisine comprise. Au milieu de l'eau, on jette la terre d'un peu plus loin. */
const PELLE = 1.5;
const JET = 3;
const auPied = (m: Monde, c: CaseTerre, r: number): boolean => {
  const g = grille(m);
  for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) if (coutCase(g, c.x + u, c.y + v)) return true;
  return false;
};
/** La case à faire maintenant : la première près de laquelle on peut se tenir. */
const aFaire = (m: Monde, p: ProjetTerre): CaseTerre => p.cases.find((c) => auPied(m, c, 1)) ?? p.cases[0]!;
export function travailTerre(m: Monde, id: string): Travail | null {
  const p = m.sim.terrassement?.projets.find((x) => x.id === id);
  if (!p) return null;
  const c = aFaire(m, p);
  const h = heuresCase(p.genre, m.sim.terrassement!.deblais >= 1);
  return {
    cle: `e:${id}`, genre: p.genre === 'creuser' ? 'creuser_terre' : 'remblayer', priorite: p.priorite, x: c.x + 0.5, y: c.y + 0.5, portee: auPied(m, c, 1) ? PELLE : JET + 0.5,
    heures: p.total * h, fait: Math.min(p.total * h, (p.total - p.cases.length) * h + p.fait), ensemble: Math.max(1, Math.min(3, p.cases.length)), ...(p.priorite < 3 && { confort: true as const }),
  };
}
export const travauxTerre = (m: Monde): Travail[] => (m.sim.terrassement?.projets ?? []).flatMap((p) => travailTerre(m, p.id) ?? []);
/** Pourquoi ce travail attend ; null : il peut se faire. */
export const blocageTerre = (m: Pick<Monde, 'climat'>): string | null => (m.climat.gel >= TERRASSEMENT.gelTerre ? 'La terre est gelée dur : on y retournera au dégel.' : null);

/** Ajoute des heures à la pelle. Rend vrai quand le projet est fini. */
export function ouvrerTerre(m: Monde, id: string, heures: number): boolean {
  let reste = heures;
  for (;;) {
    const t = m.sim.terrassement!;
    const p = t.projets.find((x) => x.id === id);
    if (!p) return true;
    // On a pu bâtir ou planter là depuis : la case est laissée, une fois les autres faites.
    const seul = { ...m.etat, simulation: { ...m.etat.simulation!, terrassement: { ...t, projets: [] } } };
    const refusDe = (x: CaseTerre): string | undefined => devisTerrassement(seul, [x], p.genre).raison;
    const premiere = aFaire(m, p);
    const refus = refusDe(premiere);
    const c = refus ? (p.cases.find((x) => x !== premiere && auPied(m, x, 1) && !refusDe(x)) ?? premiere) : premiere;
    if (refus && c === premiere) {
      ecrire(m, { projets: sansCases(t.projets, id, new Set([`${c.x},${c.y}`])), laisse: { pas: m.sim.pas, raison: refus, x: c.x, y: c.y } });
      continue;
    }
    const besoin = heuresCase(p.genre, t.deblais >= 1);
    // S'il a dû changer de case, il finit d'abord celle-ci : l'ouvrage entamé le suit.
    const fait = p.fait + reste;
    if (fait < besoin - 1e-9) {
      const cases = c === p.cases[0] ? p.cases : [c, ...p.cases.filter((x) => x !== c)];
      m.sim.terrassement = { ...t, projets: t.projets.map((x) => (x === p ? { ...p, cases, fait } : x)) };
      return false;
    }
    reste = 0;
    achever(m, p, c, fait - besoin);
  }
}
const sauf = <T extends CaseTerre>(l: readonly T[], c: CaseTerre): readonly T[] => (l.some((x) => x.x === c.x && x.y === c.y) ? l.filter((x) => x.x !== c.x || x.y !== c.y) : l);
function achever(m: Monde, p: ProjetTerre, c: CaseTerre, plus: number): void {
  const t = m.sim.terrassement!;
  const cases = p.cases.filter((x) => x !== c);
  const projets = cases.length ? t.projets.map((x) => (x === p ? { ...p, cases, fait: plus } : x)) : t.projets.filter((x) => x !== p);
  const etait = terreEn(m.etat, c);
  if (p.genre === 'remblayer') {
    const creusee = etait === 'canal' || etait === 'fosse';
    ecrire(m, { projets, canaux: sauf(t.canaux, c), fosses: sauf(t.fosses, c), ...(!creusee && { remblais: [...t.remblais, { x: c.x, y: c.y, depuis: m.sim.pas }] }), deblais: Math.max(0, t.deblais - 1) }, [{ c, en: creusee ? null : 'remblai' }]);
    return;
  }
  const neuve = { x: c.x, y: c.y, depuis: m.sim.pas };
  // Rouvrir ce qu'on avait comblé rend son eau à la carte.
  ecrire(m, { projets, ...(etait === 'remblai' ? { remblais: sauf(t.remblais, c) } : { fosses: [...t.fosses, neuve] }), deblais: t.deblais + 1 }, [{ c: neuve, en: etait === 'remblai' ? null : 'fosse' }]);
  if (etait === 'remblai') pousserLesTas(m);
  // Fougères et hautes herbes partent avec la terre ; une souche aussi.
  const carte = m.etat.carte!;
  const partis = sauvagesPres(m.etat, { x0: c.x, y0: c.y, x1: c.x + 1, y1: c.y + 1 }, 0).filter((s) => Math.floor(s.x) === c.x && Math.floor(s.y) === c.y);
  if (partis.length) m.etat = { ...m.etat, carte: { ...carte, sauvages: [...carte.sauvages.filter((s) => !partis.some((q) => q.id === s.id)), ...partis.map((s): SauvageChange => ({ id: s.id, parTravail: true }))] } };
  if (m.sim.marques.some((x) => Math.floor(x.x) === c.x && Math.floor(x.y) === c.y)) m.sim.marques = m.sim.marques.filter((x) => Math.floor(x.x) !== c.x || Math.floor(x.y) !== c.y);
}

// ───────────── L'eau vient ─────────────

/** Une minute de plus : l'eau gagne une rangée de ce qui est creusé et relié à elle, `eauParMinute` cases au plus. Jamais ailleurs. */
export function couler(m: Monde): void {
  const t = m.sim.terrassement;
  if (!t?.fosses.length || m.climat.gel >= TERRASSEMENT.gelEau) return;
  const { front } = indexTerre(m.etat, carteDe(m.etat)!);
  if (!front.length) return;
  const prises = new Set(front.slice(0, TERRASSEMENT.eauParMinute));
  ecrire(m, { fosses: t.fosses.filter((c) => !prises.has(c)), canaux: [...t.canaux, ...[...prises].map((c) => ({ x: c.x, y: c.y, depuis: m.sim.pas }))] }, [...prises].map((c) => ({ c, en: 'canal' as const })));
  pousserLesTas(m);
  // Qui se tenait là sort de l'eau aussitôt.
  if (m.sim.personnes.some((p) => terreEn(m.etat, p) === 'canal')) degager(m);
}
/** Un tas laissé là où l'eau arrive est tiré au sec. */
function pousserLesTas(m: Monde): void {
  const g = grille(m);
  m.sim.stocks.forEach((s, i) => {
    if (s.genre !== 'sol' || terreEn(m.etat, s) !== 'canal' && (terreEn(m.etat, s) !== null || coutCase(g, Math.floor(s.x), Math.floor(s.y)))) return;
    const la = auSec(m, s);
    if (la) mettre(m.sim.stocks, i, { ...s, x: la.x, y: la.y });
  });
}
/** La case de terre libre la plus proche, à douze mètres au plus. */
function auSec(m: Monde, p: Vec): Vec | null {
  const g = grille(m);
  let mieux: Vec | null = null;
  let d = Infinity;
  for (let y = Math.floor(p.y) - 12; y <= p.y + 12; y++) for (let x = Math.floor(p.x) - 12; x <= p.x + 12; x++) {
    const e = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
    if (e < d && coutCase(g, x, y) && terreEn(m.etat, { x, y }) === null) [mieux, d] = [{ x: x + 0.5, y: y + 0.5 }, e];
  }
  return mieux ?? caseLibre(g, p);
}

// ───────────── Un pont sur un canal ─────────────

/**
 * Jette un pont là où le trait `a`→`b` franchit ce qu'on a creusé : un vrai pont du modèle (`etat.ponts`), avec un peu de sol peint à ses deux
 * têtes, qui le tient. Il se bâtit et s'enlève comme les autres. Le modèle, lui, ne connaît que l'eau de la carte : c'est pourquoi il faut
 * passer par ici.
 */
export function ponterCanal(etat: EtatJeu, a: Vec, b: Vec, options: { sol: string; largeur?: number }): ResultatDetaille {
  const carte = etat.simulation?.terrassement ? carteDe(etat) : null;
  if (!carte) return echec(PAS_ACTIF);
  if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) return echec('Trace le pont d’un bord à l’autre.');
  const largeur = options.largeur ?? 2;
  const index = indexTerre(etat, carte);
  const creux = (p: Vec): boolean => {
    const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
    const k = y * carte.cote + x;
    return x >= 0 && y >= 0 && x < carte.cote && y < carte.cote && (index.fosses.has(k) || eauIci(index, carte, k));
  };
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.ceil(l / 0.1));
  const [ux, uy] = [(b.x - a.x) / (l || 1), (b.y - a.y) / (l || 1)];
  const voulus: { a: Vec; b: Vec }[] = [];
  let bord: Vec | null = null;
  let dedans = false;
  for (let i = 0; i <= n; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
    if (creux(p)) { dedans = true; continue; }
    if (dedans && bord) voulus.push({ a: { x: bord.x - ux * 0.4, y: bord.y - uy * 0.4 }, b: { x: p.x + ux * 0.4, y: p.y + uy * 0.4 } });
    [bord, dedans] = [p, false];
  }
  if (!voulus.length) return echec(dedans ? 'Le pont doit arriver sur la terre ferme, de l’autre côté.' : 'Il n’y a ni canal ni fossé à franchir ici.');
  if (voulus.some((v) => Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y) > PONT_MAX)) return echec(`Ce pont serait trop long : ${PONT_MAX} m au plus.`);
  if (voulus.some((v) => creux(v.a) || creux(v.b) || !pointChezSoi(etat, v.a, 0.35) || !pointChezSoi(etat, v.b, 0.35))) return echec('Un pont part de ta terre et arrive sur ta terre, un pas après le bord.');
  // Le sol des têtes d'abord : sans lui, un pont ne tient pas.
  let suite = etat;
  for (const v of voulus) for (const [p, s] of [[v.a, -1], [v.b, 1]] as const) {
    const la = casesPinceauSol(suite, [p, { x: p.x + ux * s * 0.6, y: p.y + uy * s * 0.6 }], largeur).filter((c) => !creux({ x: (c.x + 0.5) * COTE_DALLE, y: (c.y + 0.5) * COTE_DALLE }));
    const r = la.length ? peindreSol(suite, la, options.sol, { portails: false }) : null;
    if (r && !r.ok) return r;
    if (r) suite = r.etat;
  }
  const { etat: bati, faits } = batirPonts(suite, voulus, largeur, options.sol);
  if (!faits.length) return { ok: true, etat: bati };
  const tenu = accorderPonts(bati);
  if (faits.some((f) => !tenu.ponts?.includes(f))) return echec('Une chose gêne au bout du pont : dégage-la d’abord.');
  return { ok: true, etat: tenu, avis: faits.length > 1 ? `${faits.length} ponts passent ici.` : 'Un pont passe ici.' };
}
/** Les cases creusées sous ce contour : non vide, on ne devrait pas y bâtir. Pour l'aperçu d'une maison ou d'un objet. */
export function creuseSous(etat: EtatJeu, contour: readonly Vec[]): CaseTerre[] {
  const t = terreDe(etat);
  return contour.length < 3 ? [] : [...t.canaux, ...t.fosses].filter((c) => contient(contour, { x: c.x + 0.5, y: c.y + 0.5 })).map(({ x, y }) => ({ x, y }));
}

// ───────────── L'écran ─────────────

export const eauxCreusees = (etat: EtatJeu): EauxCreusees => vueDesEaux(etat, HEURES);

/** Un tracé en cours, pour la page Royaume et la fiche. */
export interface VueTerrassement {
  id: string;
  genre: GenreTerre;
  /** « Canal », « Fossé », « Remblai ». */
  nom: string;
  /** Mètres carrés faits, et en tout. */
  fait: number;
  total: number;
  /** Heures d'ouvrage et journées qui restent, pour une personne. */
  heures: number;
  jours: number;
  priorite: Priorite;
  gens: number;
  raison?: string;
  ou: Vec;
}
export function terrassements(etat: EtatJeu): VueTerrassement[] {
  const m = etat.simulation?.terrassement ? lire(etat) : null;
  if (!m) return [];
  const index = indexTerre(m.etat, carteDe(m.etat)!);
  return m.sim.terrassement!.projets.flatMap((p): VueTerrassement[] => {
    const t = travailTerre(m, p.id);
    if (!t) return [];
    const gens = m.sim.personnes.filter((q) => q.activite.cle === t.cle).length;
    const raison = gens ? null : raisonBlocage(m, t);
    const heures = t.heures - t.fait;
    const mouille = p.cases.some((c) => voisines4(c).some((v) => v.x >= 0 && v.y >= 0 && v.x < index.cote && eauIci(index, carteDe(m.etat)!, v.y * index.cote + v.x)));
    return [{ id: p.id, genre: p.genre, nom: p.genre === 'remblayer' ? 'Remblai' : mouille ? 'Canal' : 'Fossé', fait: p.total - p.cases.length, total: p.total, heures, jours: Math.max(0.5, Math.ceil((heures / HEURES_JOURNEE) * 2) / 2), priorite: p.priorite, gens, ...(raison && { raison }), ou: { x: t.x, y: t.y } }];
  });
}
/** Cases de terre gardées de côté. */
export const deblais = (etat: EtatJeu): number => Math.floor(terreDe(etat).deblais + 1e-6);

/** Ce qu'on remblaie d'un toucher : la case, et ce qui la touche, à tant de cases. */
const TOUCHER = 2;
/** Ce qu'on propose quand on touche un fossé, un canal, un remblai ou un tracé. Vide : ce n'en est pas un, ou le réglage est éteint. */
export function actionsTerre(m: Monde, point: Vec): ActionRecolte[] {
  const t = m.sim.terrassement;
  if (!t || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return [];
  const c = { x: Math.floor(point.x), y: Math.floor(point.y) };
  const la = terreEn(m.etat, c);
  const touche = (p: ProjetTerre, r: number): boolean => p.cases.some((q) => Math.abs(q.x - c.x) <= r && Math.abs(q.y - c.y) <= r);
  const dessus = t.projets.find((p) => touche(p, 0));
  if (!la && !dessus) return [];
  const res: ActionRecolte[] = [];
  const suivre = (p: ProjetTerre): ActionRecolte => {
    const w = travailDe(m, `e:${p.id}`)!;
    const raison = raisonBlocage(m, w, m.sim.personnes[0]!.id);
    return { id: p.genre, nom: p.genre === 'creuser' ? 'Continuer à creuser' : 'Continuer à remblayer', demande: { genre: 'terrasser', projetId: p.id }, possible: !raison, ...(raison && { raison }), donne: [], heures: w.heures - w.fait, avancement: w.fait / w.heures };
  };
  const nouveau = (genre: GenreTerre, nom: string, cases: CaseTerre[]): ActionRecolte => {
    const d = devisTerrassement(m.etat, cases, genre);
    return { id: genre, nom, demande: { genre: 'terrasser', quoi: genre, cases: d.bonnes }, possible: d.valide, ...(!d.valide && d.raison && { raison: d.raison }), donne: [], heures: d.heures };
  };
  if (dessus) res.push(suivre(dessus));
  if (la === 'canal' || la === 'fosse') {
    const pris = new Set([`${c.x},${c.y}`]);
    const suite: CaseTerre[] = [c];
    for (const q of suite) for (const v of voisines4(q)) {
      const k = `${v.x},${v.y}`;
      const e = pris.has(k) || Math.abs(v.x - c.x) + Math.abs(v.y - c.y) > TOUCHER ? null : terreEn(m.etat, v);
      if (e !== 'canal' && e !== 'fosse') continue;
      pris.add(k);
      suite.push(v);
    }
    if (!dessus) res.push(nouveau('remblayer', 'Remblayer', suite));
    const voisin = t.projets.find((p) => p.genre === 'creuser' && touche(p, 2));
    // Sans tracé à finir, l'écran rouvre le pinceau.
    if (voisin && voisin !== dessus) res.push(suivre(voisin));
    else if (!voisin) res.push({ id: 'creuser', nom: 'Continuer à creuser', demande: { genre: 'terrasser', quoi: 'creuser', cases: [] }, possible: true, donne: [], heures: heuresCase('creuser'), pinceau: 'creuser' });
  } else if (la === 'remblai' && !dessus) res.push(nouveau('creuser', 'Rouvrir l’eau', [c]));
  return res;
}
export interface AvisTerre {
  id: string;
  phrase: string;
  ou: Vec;
}
/** Un chemin que l'eau coupe, un tracé dont on a laissé une partie. */
export function alertesTerre(m: Monde): AvisTerre[] {
  const t = m.sim.terrassement;
  if (!t) return [];
  const res: AvisTerre[] = [];
  if (t.laisse && m.sim.pas - t.laisse.pas < TERRASSEMENT.annonce * 60) res.push({ id: 'terre_laissee', phrase: `Une partie du tracé a été laissée. ${t.laisse.raison}`, ou: { x: t.laisse.x + 0.5, y: t.laisse.y + 0.5 } });
  if (t.canaux.length && m.etat.dallages) {
    const g = grille(m);
    const coupe = t.canaux.find((c) => !coutCase(g, c.x, c.y) && pavee(m.etat, c) && !m.etat.ponts?.some((p) => sousTablier(p, { x: c.x + 0.5, y: c.y + 0.5 })));
    if (coupe) res.push({ id: 'chemin_coupe', phrase: 'Un canal coupe ton chemin : jette un pont, ou remblaye.', ou: { x: coupe.x + 0.5, y: coupe.y + 0.5 } });
  }
  return res;
}
