import { JOURS_ANNEE } from '../carte/contrat';
import { METIERS } from '../donnees/metiers';
import type { Recette } from '../donnees/recettes';
import type { IdRessource } from '../donnees/ressources';
import { coutExterieur, coutRecette, coutRessource, recettePoste } from '../economie';
import { COTE_DALLE, type EtatJeu } from '../jeu/contrat';
import { type PlanMaison, carteDe, prixCase } from '../modele';
import { casesDes, nombreCases } from '../modele/masque';
import { batiMaisonDe, estFait } from './bati';
import { pieceDe } from './caravane';
import { type GenrePoste, finitionDe, planDe } from './chantiers';
import { matiereAuFeu, piecesAuFour } from './lingots';
import type { Bout, Contenu, EspeceBete, Pieces, Simulation } from './contrat';
import { ACHATS, EQUIPEMENTS } from './donnees/attelage';
import { LIT_CARAVANE, PIECES } from './donnees/caravane';
import { MODELES_SIMPLES, OUVRAGES } from './donnees/chantiers';
import { PORTE_ROCHE, ROCHE } from './donnees/montagne';
import { FACONS, QUALITES } from './donnees/outils';
import { SALE } from './donnees/rangement';
import { COMPTE, DURABLES, SANS_VALEUR, SE_GARDENT } from './donnees/richesse';
import { TERRASSEMENT } from './donnees/terrassement';
import { HEURES_JOURNEE } from './donnees/travaux';
import { valeurElevage } from './elevage';
import type { EspeceElevage } from './donnees/elevage';
import { valeur as valeurMeuble } from './mobilier';
import { MINUTES_JOUR, entrees, memoire } from './monde';
import type { EtatRichesse, TerresComptees } from './richesse-etat';
import { creuseDe } from './roche';
import { detteTotale } from './prets-etat';
import type { TerreFamille } from './familles-etat';
import { occupants } from './familles-union';
import { entier, familleDe, ouvrageDe } from './troncons';

/**
 * L'AVOIR TOTAL du joueur, en pièces : tout ce qu'il possède, au prix où cela vaut encore quelque chose. Lecture seule. À ne pas confondre avec
 * `richesseDe` (`mobilier.ts`), qui ne sert qu'au marchand. Construire, acheter une terre ou monter la caravane change la forme de l'avoir, pas son total.
 */

export type FamilleAvoir = 'maisons' | 'meubles' | 'terres' | 'betes' | 'reserves' | 'pieces';
export interface Avoir {
  total: number;
  /** `maisons` : avec les demeures creusées, les murs, clôtures, ponts, sols, canaux et objets du dehors. `betes` : avec charrettes et araire. `reserves` : avec les outils et les métaux. */
  familles: Readonly<Record<FamilleAvoir, number>>;
  /** Ce que l'usure ôte en ce moment : réparer le rend. */
  use: { toits: number; outils: number; clotures: number };
}
const borne = (x: number): number => Math.max(0, Math.min(1, x));
/** De tout à une part, selon l'état (1 : neuf). */
const selonEtat = (etat: number, auMoins: number): number => auMoins + (1 - auMoins) * borne(etat);
/** Un calcul gardé tant que son objet est le même. */
function garder<K extends object, V>(f: (k: K) => V): (k: K) => V {
  const connus = new WeakMap<K, { v: V }>();
  return (k) => {
    let r = connus.get(k);
    if (!r) connus.set(k, (r = { v: f(k) }));
    return r.v;
  };
}
const salaireHeure = (metier: Recette['metier']): number => METIERS[metier].salaire / HEURES_JOURNEE;
const prixDe = (c: Contenu): number => entrees(c).reduce((s, [r, q]) => s + q * coutRessource(r), 0);
const prixFacon = (r: Recette): number => coutRecette(r).total;

// ───────────── Maisons ─────────────

interface PartBatie { cle: string; quantite: number; prix: number; toit: boolean }
const prixPostes = new Map<string, number>();
const prixPoste = (poste: string, materiau: string): number => {
  const k = `${poste}/${materiau}`;
  let p = prixPostes.get(k);
  if (p === undefined) prixPostes.set(k, (p = prixFacon(recettePoste(poste as GenrePoste, materiau))));
  return p;
};
/** Le prix de chaque poste du devis, partagé entre ses étapes d'après leur matière et leur travail : une maison à moitié bâtie vaut sa moitié. */
const partsDe = garder((h: PlanMaison): PartBatie[] => {
  const plan = [...planDe(h).values()];
  const poids = (p: (typeof plan)[number]): number => prixDe(p.materiaux) + p.heures * salaireHeure(p.metier);
  const de = (cle: string): string => cle.slice(cle.indexOf('/') + 1);
  return plan.map((p) => {
    const [poste, materiau] = de(p.cle).split('/') as [string, string];
    const tout = plan.reduce((s, q) => s + (de(q.cle) === de(p.cle) ? poids(q) : 0), 0);
    return { cle: p.cle, quantite: p.quantite, prix: prixPoste(poste, materiau) * (tout > 0 ? poids(p) / tout : 0), toit: poste === 'toit' };
  });
});
/** Ce que le joueur a vendu à des familles n'est plus dans son avoir : maisons, leurs meubles, et la part de sa terre. Vendu à crédit : seulement ce qui est déjà payé. */
const vendues = (sim: Simulation): { maisons: ReadonlyMap<string, number>; surface: number } => {
  const l = occupants({ simulation: sim });
  if (!l.length) return RIEN_VENDU;
  const payee = (t: TerreFamille): number => (t.du && t.prix ? Math.max(0, 1 - t.du / t.prix) : 1);
  return { maisons: new Map(l.flatMap((f) => (f.terre?.vendue && f.terre.maisonId ? [[f.terre.maisonId, payee(f.terre)] as const] : []))), surface: l.reduce((s, f) => s + (f.terre?.facon === 'vendue' ? f.terre.parcelle!.l * f.terre.parcelle!.h * payee(f.terre) : 0), 0) };
};
const RIEN_VENDU: { maisons: ReadonlyMap<string, number>; surface: number } = { maisons: new Map(), surface: 0 };
/** Ce que vaut, neuf, ce qu'une famille a bâti : sa maison, ses meubles, son jardin. */
export function valeurChezEux(etat: EtatJeu, l: { maison: PlanMaison; meubles: EtatJeu['meubles']; exterieurs: EtatJeu['exterieurs'] }): number {
  const seule: EtatJeu = { ...etat, maisons: [l.maison], meubles: [...l.meubles], exterieurs: [...l.exterieurs] };
  const { batis: _batis, faits: _faits, usure: _usure, familles: _familles, ranges: _ranges, ...sim } = etat.simulation!;
  const nue = { ...seule, simulation: sim };
  return maisons(nue, sim).valeur + compterMeubles(nue, sim) + l.exterieurs.reduce((s, e) => s + prixObjet(e.type), 0);
}
/** Ce que perd une maison quand son toit passe d'un état à l'autre. */
export const perteDuToit = (h: PlanMaison, de: number, a: number): number => partsDe(h).reduce((s, p) => s + (p.toit ? p.quantite * p.prix * (selonEtat(de, COMPTE.toitUse) - selonEtat(a, COMPTE.toitUse)) : 0), 0);
/** Une maison bâtie, telle qu'elle compte dans l'avoir, avec les meubles qui y sont. */
export function valeurDeLaMaison(etat: EtatJeu, id: string): number {
  const sim = etat.simulation;
  const seule = { ...etat, maisons: etat.maisons.filter((h) => h.id === id) };
  return sim ? maisons(seule, { ...sim, familles: undefined as never }).valeur + compterMeubles({ ...etat, meubles: etat.meubles.filter((m) => m.maisonId === id) }, { ...sim, ranges: [], familles: undefined as never }) : 0;
}
function maisons(etat: EtatJeu, sim: Simulation): { valeur: number; use: number } {
  let [valeur, use] = [0, 0];
  const vendu = vendues(sim).maisons;
  for (const h of etat.maisons) {
    const reste = 1 - (vendu.get(h.id) ?? 0);
    if (reste <= 0) continue;
    const bati = batiMaisonDe(etat, h.id)?.postes;
    if (!bati && sim.batis) continue;
    const etatDuToit = sim.usure?.toits.find((t) => t.id === h.id)?.etat ?? 1;
    for (const p of partsDe(h)) {
      const v = (bati ? Math.min(p.quantite, bati[p.cle] ?? 0) : p.quantite) * p.prix * reste;
      const perdu = p.toit ? v * (1 - selonEtat(etatDuToit, COMPTE.toitUse)) : 0;
      valeur += v - perdu;
      use += perdu;
    }
  }
  return { valeur, use };
}
/** Les demeures creusées, même commencées : chaque case au travail du mineur, et une porte. Mines et carrières ne sont que des trous : rien (décision du créateur). */
function demeuresUneParUne(etat: EtatJeu, sim: Simulation): [cases: number, porte: number][] {
  if (!sim.montagne) return [];
  const { heures, bois, tous } = ROCHE.salle;
  const travail = salaireHeure('mineur');
  const parCase = heures * travail + (bois / tous) * coutRessource('bois');
  const porte = PORTE_ROCHE.heures * travail + PORTE_ROCHE.bois * coutRessource('bois');
  const l = creuseDe(etat);
  return [...l.demeures, ...l.ebauches].map((d) => [d.cases.length * parCase, porte]);
}
const demeures = (etat: EtatJeu, sim: Simulation): number => demeuresUneParUne(etat, sim).reduce((s, [cases, porte]) => s + cases + porte, 0);
/** Ce qui n'est pas encore monté de la maison en pièces, et son lit. */
function caravane(etat: EtatJeu, sim: Simulation): { maison: number; lit: number } {
  const c = sim.caravane;
  if (!c) return { maison: 0, lit: 0 };
  const reste: Pieces = { ...c.lot };
  for (const x of c.maisons) {
    const h = etat.maisons.find((y) => y.id === x.id);
    for (const p of h ? partsDe(h) : []) {
      const s = pieceDe(p.cle);
      const [, poste, materiau] = p.cle.split('/') as [string, string, string];
      const entiere = prixPoste(poste, materiau);
      if (s && entiere > 0) reste[s] -= ((x.montes[p.cle] ?? 0) * p.prix) / entiere;
    }
  }
  const maison = (Object.keys(PIECES) as (keyof typeof PIECES)[]).reduce((s, k) => s + Math.max(0, reste[k]) * prixPoste(PIECES[k].poste, PIECES[k].poste === 'sol' ? PIECES[k].materiaux[0]! : MODELES_SIMPLES[PIECES[k].poste as 'mur']), 0);
  const sortis = c.lits.filter((id) => estFait(etat, id) || sim.ranges?.some((r) => r.id === id)).length;
  return { maison, lit: Math.max(0, c.lot.lit - sortis) * valeurMeuble({ type: LIT_CARAVANE, finition: 'brut' }) };
}

// ───────────── Dehors ─────────────

const prixCles = new Map<string, number>();
/** Un mètre (ou un mètre carré, ou une pièce) de ce qui se bâtit au mètre : la matière vraiment employée, et la journée de l'artisan. */
function prixOuvrage(cle: string): number {
  let p = prixCles.get(cle);
  if (p === undefined) {
    const o = ouvrageDe(cle);
    prixCles.set(cle, (p = o ? prixDe(o.materiaux) + (o.heures / OUVRAGES.rythme[familleDe(cle)]!) * salaireHeure(o.metier) : 0));
  }
  return p;
}
const LEGERES = ['trace/cloture_piquets', 'trace/cloture_tressee'];
const prixBouts = garder((bouts: readonly Bout[]): { solide: number; leger: number } => {
  let [solide, leger] = [0, 0];
  for (const b of bouts) {
    const v = prixOuvrage(b.cle) * (entier(b.cle) ? 1 : Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y));
    if (LEGERES.includes(b.cle)) leger += v;
    else solide += v;
  }
  return { solide, leger };
});
const prixObjets = new Map<string, number>();
function prixObjet(type: string): number {
  let p = prixObjets.get(type);
  if (p === undefined) {
    // Un objet sans recette ne vaut rien, mais ne gêne pas le compte.
    try { p = coutExterieur(type).total; } catch { p = 0; }
    prixObjets.set(type, p);
  }
  return p;
}
const surfaceSol = garder(nombreCases);
function dehors(etat: EtatJeu, sim: Simulation): { valeur: number; use: number } {
  // La caravane devenue simple charrette compte avec les bêtes.
  let valeur = dehorsVus([etat.exterieurs, etat.simulation?.faits, sim.caravane?.objetId], () => {
    let v = 0;
    for (const e of etat.exterieurs) if (e.id !== sim.caravane?.objetId && estFait(etat, e.id)) v += prixObjet(e.type);
    return v;
  });
  let use = 0;
  if (sim.ouvrages) {
    const { solide, leger } = prixBouts(sim.ouvrages.bouts);
    const clotures = sim.usure?.clotures ?? [];
    const moyenne = clotures.length ? clotures.reduce((s, c) => s + c.etat, 0) / clotures.length : 1;
    use = leger * (1 - selonEtat(moyenne, COMPTE.clotureUsee));
    valeur += solide + leger - use;
    for (const s of sim.ouvrages.sols) valeur += surfaceSol(s.cases) * COTE_DALLE * COTE_DALLE * prixOuvrage(`sol/${s.id}`);
  }
  const t = sim.terrassement;
  if (t) valeur += ((t.canaux.length + t.fosses.length) * TERRASSEMENT.heures.creuser + t.remblais.length * TERRASSEMENT.heures.remblayer) * salaireHeure('paysan');
  return { valeur, use };
}

// ───────────── Meubles, bêtes, outils, réserves ─────────────

const [meublesVus, dehorsVus, typesVus] = [memoire<number>(), memoire<number>(), memoire<ReadonlyMap<string, string>>()];
/** Rien ne change de prix tant qu'aucun meuble n'est posé, rangé, fini ni amélioré. */
const meubles = (etat: EtatJeu, sim: Simulation): number => meublesVus([etat.meubles, etat.simulation?.faits, sim.ranges, sim.familles], () => compterMeubles(etat, sim));
const compterMeubles = (etat: EtatJeu, sim: Simulation): number => meublesComptes(etat, sim).reduce((s, m) => s + m.valeur, 0);
/** Un par un : ceux que l'on a rangés, puis ceux qui sont posés et finis. */
function meublesComptes(etat: EtatJeu, sim: Simulation): { type: string; valeur: number }[] {
  const l = (sim.ranges ?? []).map((r) => ({ type: r.type, valeur: valeurMeuble(r) }));
  const vendu = vendues(sim).maisons;
  for (const m of etat.meubles) if (!(m.maisonId !== null && (vendu.get(m.maisonId) ?? 0) >= 1) && estFait(etat, m.id) && !sim.ranges?.some((r) => r.id === m.id)) l.push({ type: m.type, valeur: (1 - (m.maisonId === null ? 0 : (vendu.get(m.maisonId) ?? 0))) * valeurMeuble({ type: m.type, finition: finitionDe(etat, m), ...(m.l !== undefined && { l: m.l }), ...(m.h !== undefined && { h: m.h }) }) });
  return l;
}
function betes(sim: Simulation): number {
  const a = sim.attelage;
  const basseCour = sim.elevage ? valeurElevage(sim.elevage, (x) => selonEtat(x, COMPTE.beteUsee)) : 0;
  if (!a) return basseCour;
  const { araire, brouette } = EQUIPEMENTS;
  return basseCour + a.betes.reduce((s, b) => s + ACHATS.prix[b.espece] * selonEtat(b.etat, COMPTE.beteUsee), 0) + a.charrettes.length * ACHATS.prix.charrette + (a.araire ? prixDe(araire.materiaux) + araire.heures * salaireHeure('paysan') : 0) + (a.brouettes?.length ? a.brouettes.length * (prixDe(brouette.materiaux) + brouette.heures * salaireHeure('paysan')) : 0);
}
/** Ce que portent les siens : habits, manteaux, coiffes et bijoux (`roles`). */
function portes(sim: Simulation): { contenu: Contenu }[] {
  const r = sim.roles;
  if (!r) return [];
  return sim.personnes.flatMap((p) => (p.statut === 'libre' ? [] : [r.habits?.[p.id], r.fourres?.[p.id], ...Object.values(r.parures?.[p.id] ?? {})].flatMap((o) => (o ? [{ contenu: { [o]: 1 } }] : []))));
}
/** Ce qu'une mise à jour a donné ne fait pas la fortune : autant de moins, tant qu'on l'a encore (`dons`, `roles-etat.ts`). */
function dons(sim: Simulation, l: readonly { contenu: Contenu }[]): { contenu: Contenu }[] {
  const recus = Object.entries(sim.roles?.dons ?? {}) as [IdRessource, number][];
  return recus.flatMap(([r, q]) => { const n = Math.min(q, l.reduce((s, x) => s + (x.contenu[r] ?? 0), 0)); return n > 0 ? [{ contenu: { [r]: -n } }] : []; });
}
/** Tous les tas du joueur : à terre, dans les meubles, dans les bras des siens, sur les chantiers et dans les fours. `ou` : le meuble qui le garde. */
function tas(etat: EtatJeu, sim: Simulation): { contenu: Contenu; ou?: string }[] {
  const types = typesVus([etat.meubles, etat.exterieurs], () => new Map([...etat.meubles, ...etat.exterieurs].map((x) => [x.id, x.type])));
  const l = [
    // Le bois près du feu est bientôt brûlé.
    ...sim.stocks.flatMap((s) => { const ou = s.objetId !== undefined ? types.get(s.objetId) : undefined; return s.genre === 'foyer' ? [] : [{ contenu: s.contenu, ...(ou !== undefined && { ou }) }]; }),
    ...sim.personnes.flatMap((p) => (p.statut === 'libre' ? [] : [{ contenu: p.porte }])),
    // Un bijou, un habit que l'on porte reste à soi : le mettre ne fait pas baisser la fortune.
    ...portes(sim),
    ...sim.chantiers.map((c) => ({ contenu: c.apporte })),
    ...(sim.fours?.fournees ?? []).map((f) => ({ contenu: f.apporte })), ...matiereAuFeu(sim).map((contenu) => ({ contenu })),
  ];
  return [...l, ...dons(sim, l)];
}
/** `metaux` : dans `durables`, ce qui n'est pas un outil ; `vivres` : dans `reserves`, ce qui se mange. Ces deux-là ne servent qu'au détail. */
function reserves(etat: EtatJeu, sim: Simulation): { durables: number; reserves: number; use: number; metaux: number; vivres: number; outils: number } {
  let [durables, garde, use, outils, metaux, vivres] = [0, 0, 0, 0, 0, 0];
  const au = (r: IdRessource, ou: string | undefined): number => (SANS_VALEUR.has(r) ? (ou !== undefined && SALE[ou]?.[r] !== undefined ? COMPTE.vivres : 0) : SE_GARDENT.has(r) ? COMPTE.vivres : COMPTE.materiaux);
  for (const { contenu, ou } of tas(etat, sim)) for (const [r, q] of entrees(contenu)) {
    if (r === 'outils') outils += q;
    else if (DURABLES.has(r)) durables += q * coutRessource(r);
    else {
      const v = q * coutRessource(r) * au(r, ou);
      garde += v;
      if (SANS_VALEUR.has(r) || SE_GARDENT.has(r)) vivres += v;
    }
  }
  metaux = durables;
  if (sim.outils) {
    for (const o of sim.outils.liste) {
      const v = prixFacon(FACONS[o.qualite]);
      const perdu = v * borne(o.usure / QUALITES[o.qualite].duree);
      durables += v - perdu;
      use += perdu;
    }
  } else {
    const bois = Math.min(outils, sim.outillage.fortune);
    durables += bois * prixFacon(FACONS.bois) + (outils - bois) * coutRessource('outils');
  }
  return { durables, reserves: garde, use, metaux, vivres, outils: sim.outils ? sim.outils.liste.length : outils };
}

// ───────────── Les terres ─────────────

/** Mètres carrés des lettres que l'on a déjà changés en terre. */
const prisSurLesBons = (sim: Simulation): number => Math.max(0, sim.lettres.reduce((s, l) => s + (l.recue !== undefined ? l.surface : 0), 0) - sim.terrainOffert);
const surfacePossedee = garder(nombreCases);
/** Enlève tant de mètres carrés aux dernières terres reçues. */
function oterRecues(l: TerresComptees['recues'], surface: number): TerresComptees['recues'] {
  const res = [...l];
  let trop = surface;
  while (trop > 1e-6 && res.length) {
    const x = res.pop()!;
    if (x.surface > trop) res.push({ ...x, surface: x.surface - trop });
    trop -= x.surface;
  }
  return res;
}
/**
 * Le compte des terres remis d'accord avec celles que l'on a vraiment : « annuler » un achat, ou rendre un terrain, ne passe pas par ici. Le même
 * objet si tout est juste. Une terre dont on ne sait rien compte au prix moyen de celles que l'on a achetées, à défaut au forfait.
 */
export function terresAJour(etat: EtatJeu, t: TerresComptees): TerresComptees {
  const sim = etat.simulation;
  if (!sim || !etat.carte) return t;
  const possede = surfacePossedee(etat.carte.possede);
  const depart = Math.min(COMPTE.depart, possede);
  const bons = Math.min(possede - depart, prisSurLesBons(sim));
  const notees = t.recues.reduce((s, x) => s + x.surface, 0);
  const achetee = possede - depart - bons;
  if (depart === t.depart && Math.abs(notees - bons) < 1e-6 && achetee === t.achetees.surface) return t;
  const recues = notees > bons ? oterRecues(t.recues, notees - bons) : notees < bons ? [...t.recues, { surface: bons - notees, pas: sim.pas }] : t.recues;
  const auMetre = t.achetees.surface > 0 ? t.achetees.payees / t.achetees.surface : COMPTE.forfait;
  return { depart, recues, achetees: { surface: achetee, payees: t.achetees.payees + (achetee - t.achetees.surface) * auMetre } };
}
/** Les terres d'un pays déjà commencé, reconstituées une seule fois : le départ au forfait, celles des lettres à leur date, tout le reste au prix du jour. */
export function terresReconstituees(etat: EtatJeu): TerresComptees {
  const [sim, carte] = [etat.simulation, carteDe(etat)];
  if (!sim || !carte || !etat.carte) return { depart: 0, achetees: { surface: 0, payees: 0 }, recues: [] };
  const { possede } = etat.carte;
  const surface = surfacePossedee(possede);
  const depart = Math.min(COMPTE.depart, surface);
  let bons = Math.min(surface - depart, prisSurLesBons(sim));
  const recues: { surface: number; pas: number }[] = [];
  for (const l of [...sim.lettres].filter((x) => x.recue !== undefined).sort((a, b) => a.recue! - b.recue!)) {
    const s = Math.min(bons, l.surface);
    if (s > 0) recues.push({ surface: s, pas: l.recue! });
    bons -= s;
  }
  const achetee = surface - depart - recues.reduce((s, x) => s + x.surface, 0);
  const { x, y } = carte.depart;
  const cote = Math.sqrt(COMPTE.depart);
  let [n, prix] = [0, 0];
  if (achetee > 0) for (const c of casesDes(possede.lignes.entries())) if (c.x < x || c.y < y || c.x >= x + cote || c.y >= y + cote) { n++; prix += prixCase(etat, c.x, c.y); }
  return { depart, recues, achetees: { surface: achetee, payees: n ? Math.round((prix * achetee) / n) : 0 } };
}
/** Un achat de terrain : ce que le bon a donné, ce que l'on a payé. */
export function noterAchat(r: EtatRichesse, a: { offerts: number; surface: number; payees: number; pas: number }): EtatRichesse {
  const t = r.terres;
  const derniere = t.recues.at(-1);
  // Peindre un bon en dix gestes ne fait pas dix lignes.
  const meme = derniere && a.pas - derniere.pas < MINUTES_JOUR;
  const recues = !a.offerts ? t.recues : meme ? [...t.recues.slice(0, -1), { surface: derniere.surface + a.offerts, pas: derniere.pas }] : [...t.recues, { surface: a.offerts, pas: a.pas }];
  return { ...r, terres: { ...t, recues, achetees: { surface: t.achetees.surface + a.surface, payees: t.achetees.payees + a.payees } } };
}
function terres(etat: EtatJeu, sim: Simulation): { tenues: number; payees: number; compte: TerresComptees; mures: number; garde: number } {
  const t = sim.richesse ? terresAJour(etat, sim.richesse.terres) : terresReconstituees(etat);
  const mures = t.recues.reduce((s, x) => s + x.surface * borne((sim.pas - x.pas) / (COMPTE.recue * JOURS_ANNEE * MINUTES_JOUR)), 0);
  const { surface } = vendues(sim);
  // On vend au prix de la terre : la part vendue s'en va, les pièces arrivent.
  const garde = surface ? Math.max(0, 1 - surface / Math.max(1, etat.carte ? surfacePossedee(etat.carte.possede) : 1)) : 1;
  return { tenues: (t.depart + mures) * COMPTE.forfait * garde, payees: t.achetees.payees * garde, compte: t, mures, garde };
}

// ───────────── Le total ─────────────

const RIEN_DU_TOUT: Avoir = { total: 0, familles: { maisons: 0, meubles: 0, terres: 0, betes: 0, reserves: 0, pieces: 0 }, use: { toits: 0, outils: 0, clotures: 0 } };
/** L'avoir total, par grandes familles, non arrondi. Tout à zéro sans simulation (Atelier). Gardé pour un même état ; ailleurs, au plus une fois par heure de jeu. */
export const avoirDe = garder((etat: EtatJeu): Avoir => {
  const sim = etat.simulation;
  if (!sim) return RIEN_DU_TOUT;
  const [m, c, d, r, t] = [maisons(etat, sim), caravane(etat, sim), dehors(etat, sim), reserves(etat, sim), terres(etat, sim)];
  const [bati, mobilier, animaux] = [m.valeur + demeures(etat, sim) + c.maison + d.valeur, meubles(etat, sim) + c.lit, betes(sim)];
  // Au plus un cinquième du tout : un quart de ce qui n'est pas en réserve. La terre payée y compte comme les pièces qu'elle a coûtées, pour qu'un achat ne change rien.
  // Ce que l'on doit n'est pas à soi : emprunter ne fait pas monter de niveau.
  // Ce que le marchand te doit est à toi : vendre un chef-d'œuvre à crédit ne fait pas tomber de niveau.
  // Les pièces que l'on fond sont toujours à soi, du jour de la commande à la sortie du lingot.
  const pieces = (sim.prets?.liste.length ? sim.pieces - detteTotale(sim) : sim.pieces) + (sim.marchandDoit?.reste ?? 0) + piecesAuFour(sim);
  const plafond = Math.max(0, (bati + mobilier + animaux + r.durables + pieces + t.payees) * COMPTE.reserves) / (1 - COMPTE.reserves);
  const familles = { maisons: bati, meubles: mobilier, terres: t.tenues + t.payees, betes: animaux, reserves: r.durables + Math.min(r.reserves, plafond), pieces };
  return { total: Object.values(familles).reduce((s, v) => s + v, 0), familles, use: { toits: m.use, outils: r.use, clotures: d.use } };
});

// ───────────── Le détail, pour l'écran ─────────────

/** Ce que vaut chaque chose de l'avoir. Dans chaque famille, les parts font son total (`avoirDe`) ; ce que l'usure ôte est à part, en `use`. */
export interface DetailAvoir {
  /** Neuves : l'usure de leur toit est dans `use.toits`. `vendue` : à crédit, il ne compte que ce qui reste à payer. Vendues pour de bon : absentes. */
  maisons: { id: string; valeur: number; vendue?: true }[];
  demeures: number[];
  /** Ce qui attend encore dans la caravane. */
  caravane: { maison: number; lit: number };
  /** Objets du dehors, par type ; puis ce qui se bâtit au mètre, les sols et les canaux. */
  dehors: { objets: { type: string; valeur: number }[]; clotures: number; sols: number; canaux: number };
  meubles: { type: string; valeur: number }[];
  betes: { espece: EspeceElevage | EspeceBete; adultes: number; petits: number; valeur: number }[];
  materiel: { quoi: 'charrette' | 'araire' | 'brouette'; nombre: number; valeur: number }[];
  terres: { depart: { surface: number; valeur: number }; recues: { surface: number; valeur: number }; achetees: { surface: number; valeur: number }; /** Une part est vendue à des familles. */ vendue: boolean };
  /** `plafond` : matériaux et vivres dépassent le cinquième de l'avoir ; leurs parts sont déjà réduites. */
  reserves: { nombreOutils: number; outils: number; metaux: number; materiaux: number; vivres: number; plafond: boolean };
  pieces: { bourse: number; dette: number; /** Ce que doit le marchand. */ du?: number; /** Données au four, pour des lingots. */ four?: number };
  use: Avoir['use'];
}
/** Lecture seule, gardée pour un même état. Null sans simulation. */
export const detaillerAvoir = garder((etat: EtatJeu): DetailAvoir | null => {
  const sim = etat.simulation;
  if (!sim) return null;
  const { familles, use } = avoirDe(etat);
  const vendu = vendues(sim).maisons;
  const chaque = etat.maisons.filter((h) => (vendu.get(h.id) ?? 0) < 1).map((h) => { const v = maisons({ ...etat, maisons: [h] }, sim); return { id: h.id, valeur: v.valeur + v.use, ...(vendu.has(h.id) && { vendue: true as const }) }; });
  const salle = demeuresUneParUne(etat, sim).map(([cases, porte]) => cases + porte);
  const objets = new Map<string, number>();
  for (const e of etat.exterieurs) if (e.id !== sim.caravane?.objetId && estFait(etat, e.id)) objets.set(e.type, (objets.get(e.type) ?? 0) + prixObjet(e.type));
  const bouts = sim.ouvrages ? prixBouts(sim.ouvrages.bouts) : { solide: 0, leger: 0 };
  const sols = (sim.ouvrages?.sols ?? []).reduce((s, x) => s + surfaceSol(x.cases) * COTE_DALLE * COTE_DALLE * prixOuvrage(`sol/${x.id}`), 0);
  const c = sim.terrassement;
  const canaux = c ? ((c.canaux.length + c.fosses.length) * TERRASSEMENT.heures.creuser + c.remblais.length * TERRASSEMENT.heures.remblayer) * salaireHeure('paysan') : 0;
  const troupeaux = new Map<EspeceElevage | EspeceBete, { adultes: number; petits: number; valeur: number }>();
  const compter = (espece: EspeceElevage | EspeceBete, adultes: number, petits: number, valeur: number): void => { const t = troupeaux.get(espece) ?? { adultes: 0, petits: 0, valeur: 0 }; troupeaux.set(espece, { adultes: t.adultes + adultes, petits: t.petits + petits, valeur: t.valeur + valeur }); };
  for (const e of sim.elevage?.enclos ?? []) for (const t of e.troupes) compter(t.espece, t.adultes, (t.petits ?? []).reduce((n, p) => n + p.nombre, 0), valeurElevage({ ...sim.elevage!, enclos: [{ ...e, troupes: [t] }] }, (x) => selonEtat(x, COMPTE.beteUsee)));
  const a = sim.attelage;
  for (const b of a?.betes ?? []) compter(b.espece, 1, 0, ACHATS.prix[b.espece] * selonEtat(b.etat, COMPTE.beteUsee));
  const { araire, brouette } = EQUIPEMENTS;
  const materiel: DetailAvoir['materiel'] = [
    { quoi: 'charrette', nombre: a?.charrettes.length ?? 0, valeur: (a?.charrettes.length ?? 0) * ACHATS.prix.charrette },
    { quoi: 'araire', nombre: a?.araire ? 1 : 0, valeur: a?.araire ? prixDe(araire.materiaux) + araire.heures * salaireHeure('paysan') : 0 },
    { quoi: 'brouette', nombre: a?.brouettes?.length ?? 0, valeur: (a?.brouettes?.length ?? 0) * (prixDe(brouette.materiaux) + brouette.heures * salaireHeure('paysan')) },
  ];
  const [r, t] = [reserves(etat, sim), terres(etat, sim)];
  const gardees = familles.reserves - r.durables;
  const part = r.reserves > 0 ? gardees / r.reserves : 0;
  return {
    maisons: chaque, demeures: salle, caravane: caravane(etat, sim), dehors: { objets: [...objets].map(([type, valeur]) => ({ type, valeur })), clotures: bouts.solide + bouts.leger, sols, canaux },
    meubles: meublesComptes(etat, sim), betes: [...troupeaux].map(([espece, x]) => ({ espece, ...x })), materiel: materiel.filter((x) => x.nombre > 0),
    terres: {
      depart: { surface: t.compte.depart, valeur: t.compte.depart * COMPTE.forfait * t.garde }, recues: { surface: t.compte.recues.reduce((s, x) => s + x.surface, 0), valeur: t.mures * COMPTE.forfait * t.garde },
      achetees: { surface: t.compte.achetees.surface, valeur: t.payees }, vendue: t.garde < 1,
    },
    reserves: { nombreOutils: r.outils, outils: r.durables - r.metaux + r.use, metaux: r.metaux, materiaux: (r.reserves - r.vivres) * part, vivres: r.vivres * part, plafond: part < 1 - 1e-6 && r.reserves > 0 },
    pieces: { bourse: sim.pieces, dette: sim.prets?.liste.length ? detteTotale(sim) : 0, ...(sim.marchandDoit && { du: sim.marchandDoit.reste }), ...((four) => four > 0 && { four })(piecesAuFour(sim)) }, use,
  };
});
