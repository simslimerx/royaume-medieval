import { ficheExterieur } from '../donnees/exterieur';
import { MEUBLES } from '../donnees/meubles';
import type { Quantites } from '../donnees/recettes';
import { type Cout, coutRecette, quantiteEnClair } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import { carteDe, poseMonde } from '../modele';
import type { Alerte } from './alertes';
import { estFait } from './bati';
import type { GenreTravail, Personne, Stock } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { MAITRE } from './donnees/legendes';
import { COMMANDES_OUTILS_MAX, FACONS, FACONS_AUX_BARRES, FORGE, IDS_OUTILS, MEULE_AFFUTER, type IdObjetAPart, type IdOutil, type IdQualite, MIEUX, OBJETS_A_PART, OUTILS_VRAIS, OUTIL_DU_GESTE, OUTIL_ORDINAIRE, type OutilDuGeste, QUALITES, REPARER_OUTIL, USURE_PIOCHE } from './donnees/outils';
import { PECHE } from './donnees/peche';
import { HEURES_JOURNEE, TRAVAUX } from './donnees/travaux';
import { libreDe, libreLa, prendreLibre, retenuPour } from './cote';
import { combustiblePour, direMisDeCote } from './fours';
import { estFemme } from './embauche';
import { lire } from './lecture';
import { MINUTES_JOUR, type Monde, cachetDe, changer, entrees, fermer, memoire, noter, nouvelId, ouvrir, quantite, rangDe, remplacer, version } from './monde';
import type { CommandeOutil, EtatOutils, OutilReel } from './outils-etat';
import { abordStock, deposer, poserASol, prendre, horsDesFeux } from './stocks';
import { type ResultatTache, commander } from './taches';
import { travailDeLOrdre } from './outils-attente';
import { estPrive, peutSeServir, prendAutour } from './terres';
import { type Travail, estInaccessible, nombreOutils, oterUnOutil, pres, raisonBlocage, sourceDe, travailDe } from './travaux';

/**
 * De vrais outils : hache, pelle, faux, pioche, marteau. ÉTEINT par défaut : sans `simulation.outils`, rien ici ne tourne et l'on garde la
 * ressource unique et `outillage`. Allumé, la ressource `outils` reste ce qui est rangé, porté, vendu et acheté : un outil réel compte pour
 * un. `liste` dit lesquels ce sont, et `accorderOutils` les remet d'accord à chaque minute. Réglages : `donnees/outils.ts`.
 */

// ───────────── Les mots ─────────────

export const nomOutil = (o: { outil: IdOutil; qualite: IdQualite }): string => `${OUTILS_VRAIS[o.outil].nom} ${QUALITES[o.qualite].de}`;
const un = (o: IdOutil): string => `${OUTILS_VRAIS[o].feminin ? 'une' : 'un'} ${OUTILS_VRAIS[o].nom.toLowerCase()}`;
const ton = (o: IdOutil): string => `${OUTILS_VRAIS[o].feminin ? 'Ta' : 'Ton'} ${OUTILS_VRAIS[o].nom.toLowerCase()}`;
/** Le nom du bouton. */
const TAILLER = 'Tailler un outil de bois';

// ───────────── Le registre ─────────────

const etat = (m: Monde): EtatOutils => m.sim.outils!;
const ecrire = (m: Monde, o: Partial<EtatOutils>): void => void (m.sim.outils = { ...etat(m), ...o });
const sansEntretien = ({ entretien: _entretien, ...o }: EtatOutils): EtatOutils => o;
const deMetal = (o: { qualite: IdQualite }): boolean => QUALITES[o.qualite].rang > 1;
/** 0 : neuf ; 1 : il casse. */
const useA = (o: OutilReel): number => Math.min(1, o.usure / QUALITES[o.qualite].duree);
const de = (m: Monde, outil: IdOutil): OutilReel[] => etat(m).liste.filter((o) => o.outil === outil);
/** Ce qui vaut le plus d'abord. */
const valeur = (o: OutilReel): number => QUALITES[o.qualite].rang * 10 - useA(o) - o.reparations / 10;
/** L'outil dont on a le moins ; à égalité, le plus utile. */
const plusRare = (liste: readonly OutilReel[], ordre = IDS_OUTILS): IdOutil => [...ordre].sort((a, b) => liste.filter((o) => o.outil === a).length - liste.filter((o) => o.outil === b).length)[0]!;
const ajouter = (m: Monde, outil: IdOutil, qualite: IdQualite, usure = 0, a?: string): void =>
  ecrire(m, { ...(etat(m).casse?.outil === outil && { casse: undefined }), liste: [...etat(m).liste, { id: nouvelId(m, 'outil'), outil, qualite, usure, reparations: 0, ...(a !== undefined && { a }) }], ...(deMetal({ qualite }) && !etat(m).metal && { metal: true as const, premier: { outil, qualite, pas: m.sim.pas } }) });

/** Un outil de légende forgé au four : il quitte le compte de `legendes` pour devenir un vrai. La runite va à la pioche d'abord. */
function deLegende(m: Monde): boolean {
  const l = m.sim.legendes;
  const metal = l && (['mithril', 'runite'] as const).find((x) => l.outils[x].nombre > 0);
  if (!l || !metal) return false;
  const { nombre, usure } = l.outils[metal];
  ajouter(m, plusRare(etat(m).liste.filter((o) => o.qualite === metal), metal === 'runite' ? ['pioche', 'pelle', 'hache', 'marteau', 'faux'] : IDS_OUTILS), metal, usure);
  m.sim.legendes = { ...l, outils: { ...l.outils, [metal]: { nombre: nombre - 1, usure: 0 } } };
  return true;
}
/** Il est parti : ses outils sont à qui en a besoin, et personne ne finit celui qu'il se taillait. */
function rendreLesOutils(m: Monde): void {
  const { liste, commandes, permis } = etat(m);
  if (!permis && !liste.some((o) => o.a !== undefined) && !commandes.some((c) => c.pour !== undefined)) return;
  const la = (id: string): boolean => m.sim.personnes.some((p) => p.id === id && p.statut !== 'libre');
  if (liste.some((o) => o.a !== undefined && !la(o.a))) ecrire(m, { liste: liste.map((o) => { if (o.a === undefined || la(o.a)) return o; const { a: _a, ...x } = o; return x; }) });
  if (commandes.some((c) => c.pour !== undefined && !la(c.pour))) ecrire(m, { commandes: commandes.filter((c) => c.pour === undefined || la(c.pour)) });
  if (permis && Object.keys(permis).some((id) => !la(id))) { const { permis: _p, ...reste } = etat(m); const l = Object.entries(permis).filter(([id]) => la(id)); m.sim.outils = { ...reste, ...(l.length && { permis: Object.fromEntries(l) }) }; }
}
/**
 * Où est chaque outil. Les réserves n'en comptent que le nombre : on suit donc qui part et qui arrive, de minute en minute. La première fois, ce qui
 * est à ses gens et le moins bon vont au commun ; le meilleur, à ce que le joueur garde pour lui.
 */
function situerLesOutils(m: Monde): void {
  const places = m.sim.stocks.filter((s) => quantite(s.contenu, 'outils') >= 1 - 1e-6);
  const { liste } = etat(m);
  const reste = new Map(places.map((s) => [s.id, Math.floor(quantite(s.contenu, 'outils') + 1e-6)]));
  const sans: OutilReel[] = [];
  for (const o of liste) { const n = o.ou === undefined ? 0 : reste.get(o.ou) ?? 0; if (n > 0) reste.set(o.ou!, n - 1); else sans.push(o); }
  const libres = places.filter((s) => reste.get(s.id)! > 0);
  if (!sans.some((o) => o.ou !== undefined) && !libres.length) return;
  const ferme = (s: Stock): number => Number(estPrive(m, s));
  libres.sort((a, b) => ferme(a) - ferme(b));
  const ou = new Map<string, string>();
  const rang = (o: OutilReel): number => (o.a !== undefined && o.a !== ID_JOUEUR ? 0 : 100) + valeur(o);
  for (const o of sans.sort((a, b) => rang(a) - rang(b))) { const s = libres.find((x) => reste.get(x.id)! > 0); if (!s) break; ou.set(o.id, s.id); reste.set(s.id, reste.get(s.id)! - 1); }
  const perdus = new Set(sans.map((o) => o.id));
  if (!sans.some((o) => o.ou !== ou.get(o.id))) return;
  ecrire(m, { liste: liste.map((o) => { if (!perdus.has(o.id)) return o; const { ou: _ou, ...x } = o; const la = ou.get(o.id); return la === undefined ? x : { ...x, ou: la }; }) });
}
/** Rangé là où cette personne n'a pas le droit de se servir (décision du créateur : « Non, comme tes autres affaires »). */
function horsDeSaPortee(m: Monde, p: Personne, o: OutilReel): boolean {
  const s = m.sim.terres && o.ou !== undefined ? m.sim.stocks.find((x) => x.id === o.ou) : undefined;
  return !!s && !peutSeServir(m, p, s, 'outils');
}
/** Achetés, forgés au four, vendus : le registre suit les réserves. Un outil inconnu est de fer, et c'est celui qui manque le plus ; on vend le moins bon de ce qu'on a en double. */
export function accorderOutils(m: Monde): void {
  if (!m.sim.outils) return;
  rendreLesOutils(m);
  const n = nombreOutils(m);
  while (etat(m).liste.length < n) if (!deLegende(m)) ajouter(m, plusRare(etat(m).liste), 'fer');
  while (etat(m).liste.length > n) {
    const { liste } = etat(m);
    const double = (o: OutilReel): number => (liste.some((x) => x !== o && x.outil === o.outil) ? 0 : 100);
    const parti = [...liste].sort((a, b) => double(a) + valeur(a) - double(b) - valeur(b))[0]!;
    ecrire(m, { liste: liste.filter((o) => o !== parti) });
  }
  if (m.sim.terres) situerLesOutils(m);
}
/** Combien le marchand en prend : il ne veut pas de ceux de bois. */
export const outilsAVendre = (m: Monde): number => etat(m).liste.filter((o) => deMetal(o) && o.a === undefined).length;
/** Vendus : les moins bons de métal, d'abord ceux qu'on a en double, pris là où chacun est rangé. Rend combien sont sortis des réserves. */
export function vendreOutils(m: Monde, n: number): number {
  let pris = 0;
  for (let i = 0; i < n; i++) {
    const { liste } = etat(m);
    const seul = (o: OutilReel): number => (liste.some((x) => x !== o && x.outil === o.outil) ? 0 : 100);
    const parti = liste.filter((o) => deMetal(o) && o.a === undefined).sort((a, b) => seul(a) + valeur(a) - seul(b) - valeur(b))[0];
    if (parti) ecrire(m, { liste: liste.filter((o) => o !== parti) });
    const s = parti?.ou === undefined ? undefined : m.sim.stocks.find((x) => x.id === parti.ou && quantite(x.contenu, 'outils') >= 1 - 1e-6);
    if (s) { prendre(m, s, 'outils', 1); pris++; } else pris += prendreLibre(m, 'outils', 1);
  }
  return pris;
}
/** Un de plus dans les réserves, là où sont déjà les autres. */
function ranger(m: Monde, n: number): void {
  const s = m.sim.stocks.find((x) => quantite(x.contenu, 'outils') > 0);
  const ou = m.sim.personnes[0]!;
  if (s) deposer(m, s, 'outils', n);
  else poserASol(m, 'outils', n, ou.x, ou.y);
}
function casser(m: Monde, o: OutilReel): void {
  ecrire(m, { liste: etat(m).liste.filter((x) => x.id !== o.id), casse: { outil: o.outil, qualite: o.qualite, pas: m.sim.pas } });
  oterUnOutil(m, o.ou);
}
/** À l'ouverture d'une partie : un outil que l'ancien rangement avait coupé en morceaux se recolle, par terre près du plus gros. Rien ne se crée ni ne se perd ; l'état lui-même si tout est entier. */
export function recollerOutils(etat0: EtatJeu): ResultatTache {
  const s0 = etat0.simulation;
  const morceau = (q: number): number => { const n = q - Math.floor(q + 1e-6); return n > 1e-6 ? n : 0; };
  if (!s0 || !carteDe(etat0) || ![...s0.stocks.map((s) => s.contenu), ...s0.personnes.map((p) => p.porte)].some((c) => morceau(quantite(c, 'outils')))) return { ok: true, etat: etat0 };
  const m = ouvrir(etat0);
  const la = [...m.sim.stocks.map((s) => ({ x: s.x, y: s.y, etage: s.etage, n: morceau(quantite(s.contenu, 'outils')) })), ...m.sim.personnes.map((p) => ({ x: p.x, y: p.y, etage: p.etage, n: morceau(quantite(p.porte, 'outils')) }))].filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  for (const s of [...m.sim.stocks]) { const n = morceau(quantite(s.contenu, 'outils')); if (n) prendre(m, s, 'outils', n); }
  for (const p of [...m.sim.personnes]) { const n = morceau(quantite(p.porte, 'outils')); if (n) remplacer(m.sim.personnes, { ...p, porte: changer(p.porte, 'outils', -n) }); }
  const tout = la.reduce((n, x) => n + x.n, 0);
  const entiers = Math.abs(tout - Math.round(tout)) < 1e-5 ? Math.round(tout) : tout;
  poserASol(m, 'outils', entiers, la[0]!.x, la[0]!.y, la[0]!.etage);
  return { ok: true, etat: fermer(m) };
}

/**
 * RÉGLAGE. À l'ouverture de tout pays, neuf ou ancien ; l'état lui-même si c'est déjà fait. Un pays neuf reçoit la trousse : les cinq outils, en
 * bois (décision du créateur). Un ancien garde les siens, le fer reste du fer, avec leur usure : d'abord la hache et le marteau. Ce qui lui
 * manque pour en avoir cinq lui est donné en bois.
 */
export const activerOutils = (etat0: EtatJeu): ResultatTache =>
  etat0.simulation?.outils ? { ok: true, etat: etat0 } : commander(etat0, (m) => {
    const { fortune, usureFer, usureFortune } = m.sim.outillage;
    const neuf = m.sim.pas === 0 && !fortune && !usureFer;
    const n = nombreOutils(m);
    const bois = neuf ? n : Math.min(n, fortune);
    m.sim.outils = { liste: [], commandes: [] };
    while (etat(m).liste.length < n - bois && deLegende(m));
    for (let i = 0; etat(m).liste.length < n - bois; i++) ajouter(m, plusRare(etat(m).liste), 'fer', i ? 0 : usureFer);
    for (let i = 0; i < bois; i++) ajouter(m, plusRare(etat(m).liste), 'bois', i ? 0 : usureFortune);
    const manquent = IDS_OUTILS.filter((o) => !de(m, o).length);
    for (const o of manquent) ajouter(m, o, 'bois');
    // Rien à annoncer de ce qu'on avait déjà.
    const { premier: _premier, ...reste } = etat(m);
    m.sim.outils = reste;
    if (manquent.length) {
      ranger(m, manquent.length);
      noter(m, 'depart', 'outils', manquent.length);
    }
  });

// ───────────── Qui tient quoi ─────────────

/** L'outil d'un travail ; null : à mains nues. Un chantier en change selon l'étape. */
export function outilDuTravail(m: Pick<Monde, 'sim'>, t: Pick<Travail, 'cle' | 'genre'>): OutilDuGeste | null {
  const c = t.cle[0] === 'c' ? m.sim.chantiers.find((x) => x.id === t.cle.slice(2)) : undefined;
  if (t.genre === 'batir' && c) {
    const plante = c.genre === 'exterieur' && ['arbre', 'vegetation', 'fleurs'].includes(ficheExterieur(c.type ?? '')?.categorie ?? '');
    if (c.etape === 'fondations' || plante || ['trace/haie', 'trace/bordure_fleurs', 'trace/rang_vigne'].includes(c.type ?? '')) return { outil: 'pelle', requis: true };
    if (c.genre === 'meuble' && MEUBLES[c.type ?? '']?.categorie !== 'cuisson') return { outil: 'hache', requis: true };
  }
  return OUTIL_DU_GESTE[t.genre] ?? (TRAVAUX[t.genre].outil ? OUTIL_ORDINAIRE : null);
}
const vitesse = (o: OutilReel, roche?: boolean): number => QUALITES[o.qualite][roche ? 'roche' : 'ailleurs'];
/** Du plus rapide au plus lent ; à égalité, on finit celui qui est entamé. */
const dansLOrdre = (m: Monde, g: OutilDuGeste): readonly OutilReel[] => {
  const cle = `${g.outil}${g.roche ? '/roche' : ''}`;
  let l = ordresParListe.get(etat(m).liste);
  if (!l) ordresParListe.set(etat(m).liste, (l = new Map()));
  let r = l.get(cle);
  if (!r) l.set(cle, (r = de(m, g.outil).sort((a, b) => vitesse(b, g.roche) - vitesse(a, g.roche) || useA(b) - useA(a))));
  return r;
};
/** Le registre est immuable : son classement se garde avec lui. */
const ordresParListe = new WeakMap<readonly OutilReel[], Map<string, readonly OutilReel[]>>();
/** De la plus simple à la plus belle. */
const ORDRE_QUALITES = Object.keys(QUALITES) as readonly IdQualite[];
/** La meilleure qualité qu'elle prend d'elle-même dans ce qui n'est à personne. */
export const qualitePermise = (m: Monde, id: string): IdQualite => etat(m).permis?.[id] ?? 'bois';
/**
 * Ce qu'elle peut prendre pour ce geste, du plus rapide au plus lent (décision du créateur : chacun garde le sien et ne le prête pas).
 * Le personnage du joueur : le sien, et tout ce qui n'est à personne. Les autres : les leurs ; à défaut, ce qui n'est à personne, dans la
 * qualité qu'on leur permet, en laissant toujours le meilleur au joueur.
 */
function aPortee(m: Monde, p: Personne, g: OutilDuGeste): readonly OutilReel[] {
  const l = dansLOrdre(m, g);
  if (p.statut === 'joueur') return l.filter((o) => o.a === undefined || o.a === p.id);
  const siens = l.filter((o) => o.a === p.id);
  if (siens.length) return siens;
  const sansMaitre = l.filter((o) => o.a === undefined);
  const libres = sansMaitre.filter((o) => !horsDeSaPortee(m, p, o));
  const jusqua = ORDRE_QUALITES.indexOf(qualitePermise(m, p.id));
  // Un outil que le joueur garde chez lui est déjà le sien.
  return (l.some((o) => o.a === ID_JOUEUR) || libres.length < sansMaitre.length ? libres : libres.slice(1)).filter((o) => ORDRE_QUALITES.indexOf(o.qualite) <= jusqua);
}
/** L'outil que cette personne prend pour ce travail. Null : à mains nues, ou elle n'en a pas. */
export function outilPour(m: Monde, p: Personne, t: Pick<Travail, 'cle' | 'genre'>): OutilReel | null {
  const g = outilDuTravail(m, t);
  return (g && aPortee(m, p, g)[0]) ?? null;
}
/** Au premier coup, l'outil devient le sien. Celui du joueur reste à prendre : il n'a pas à le réclamer. */
export function prendrePourSoi(m: Monde, p: Personne, o: OutilReel): OutilReel {
  if (p.statut === 'joueur' || o.a !== undefined) return o;
  const sien = { ...o, a: p.id };
  ecrire(m, { liste: etat(m).liste.map((x) => (x.id === o.id ? sien : x)) });
  return sien;
}
/** Il n'y a plus un seul outil pour ce geste ; null : on en a, même si quelqu'un le tient. */
export function plusUnOutil(m: Monde, genre: GenreTravail): string | null {
  const g = outilDuTravail(m, { cle: '-', genre });
  return g?.requis && !de(m, g.outil).length ? `Il te faut ${un(g.outil)}, et tu n’en as plus : ${conseilTailler(m, g.outil)}` : null;
}
/** Pourquoi on ne peut pas s'y mettre faute d'outil ; null : on le peut. `sauf` : la personne qui demande. */
export function raisonOutil(m: Monde, t: Pick<Travail, 'cle' | 'genre'>, sauf?: string): string | null {
  const g = outilDuTravail(m, t);
  if (!g?.requis) return null;
  const p = sauf === undefined ? undefined : m.sim.personnes.find((q) => q.id === sauf);
  if (p ? aPortee(m, p, g).length : de(m, g.outil).length) return null;
  if (p && p.statut !== 'joueur') return `Il lui manque ${un(g.outil)} : ${estFemme(p) ? 'elle' : 'il'} s’en taille ${OUTILS_VRAIS[g.outil].feminin ? 'une' : 'un'} en bois.`;
  if (!de(m, g.outil).length) return `Il te faut ${un(g.outil)}, et tu n’en as plus : ${conseilTailler(m, g.outil)}`;
  const f = OUTILS_VRAIS[g.outil];
  return `${f.les[0]!.toUpperCase()}${f.les.slice(1)} sont à tes gens : ${conseilTailler(m, g.outil)}`;
}
/** On en a, mais ils sont tous pris : un ordre attend son tour, au lieu d'être refusé. */
export const raisonOutilPris = (m: Monde, t: Travail, qui: string): boolean => { const r = m.sim.outils && t.cle[0] !== 'j' ? raisonOutil(m, t, qui) : null; return !!r && !plusUnOutil(m, t.genre) && raisonBlocage(m, t, qui) === r; };
/** Outils de cette sorte que personne ne tient, sans compter `sauf`. */
/** Il lui faut un outil, et il n'en reste pas. */
export const sansSonOutil = (m: Monde, t: Travail, o: OutilReel | null): boolean => !o && !!outilDuTravail(m, t)?.requis;
/** Peut-elle se mettre à un de ces travaux avec ce qu'il reste d'outils ? Pour un avis, avant d'avoir un travail précis. */
export const outilLibre = (m: Monde, p: Personne, travaux: readonly GenreTravail[]): boolean => !travaux.some((genre) => outilDuTravail(m, { cle: '-', genre })?.requis) || travaux.some((genre) => !!outilDuTravail(m, { cle: '-', genre })?.requis && !!outilPour(m, p, { cle: '-', genre }));
/** Ce que l'outil tenu fait gagner de temps : 1, ce qu'on fait avec un outil de bois. */
export function vitesseOutil(m: Monde, o: OutilReel | null, t: Travail): number {
  const g = outilDuTravail(m, t);
  return o && g?.requis ? vitesse(o, g.roche) : 1;
}
/** Il s'use à l'ouvrage, puis casse : vrai, et l'ouvrage s'arrête là (décision du créateur). */
export function userVraiOutil(m: Monde, o: OutilReel, t: Travail, heures: number): boolean {
  const g = outilDuTravail(m, t);
  const la = etat(m).liste.find((x) => x.id === o.id);
  if (!g?.requis || !la) return false;
  const usure = la.usure + heures * (g.roche && QUALITES[la.qualite].rang < 4 ? USURE_PIOCHE : 1);
  if (usure >= QUALITES[la.qualite].duree) return casser(m, la), true;
  ecrire(m, { liste: etat(m).liste.map((x) => (x === la ? { ...la, usure } : x)) });
  return false;
}

// ───────────── Façonner ─────────────

const lieuDuBois = (m: Monde, pour?: string): { x: number; y: number; portee: number } => {
  const joueur = m.sim.personnes.find((p) => p.id === pour) ?? m.sim.personnes[0]!;
  return pres(m, sourceDe(m, 'bois', joueur, FACONS.bois.materiaux.bois, false, (s) => prendAutour(m, joueur, s, 'bois', 'fabriquer_outil')), joueur);
};
function livrer(m: Monde, outil: IdOutil, qualite: IdQualite, ou: { x: number; y: number }, a?: string): void {
  noter(m, 'fabrique', 'outils', 1);
  poserASol(m, 'outils', 1, ou.x, ou.y);
  ajouter(m, outil, qualite, 0, a);
}

// ───────────── Affûter et remmancher (`n:`) ─────────────

const reparable = (o: OutilReel): boolean => o.reparations < QUALITES[o.qualite].reparations;
const aReparer = (m: Monde): OutilReel | undefined => etat(m).liste.filter((o) => reparable(o) && useA(o) >= REPARER_OUTIL.seuil).sort((a, b) => useA(b) - useA(a))[0];
/** La meule la plus proche des outils, une fois bâtie : on y répare plus vite. */
const meuleDe = (m: Monde, ou: { x: number; y: number }): { x: number; y: number } | undefined => m.etat.exterieurs.filter((e) => e.type === MEULE_AFFUTER && estFait(m.etat, e.id)).sort((a, b) => Math.hypot(a.x - ou.x, a.y - ou.y) - Math.hypot(b.x - ou.x, b.y - ou.y))[0];
export function travailEntretien(m: Monde, id: string): Travail | null {
  const o = m.sim.outils?.liste.find((x) => x.id === id);
  if (!o || !reparable(o) || useA(o) < REPARER_OUTIL.seuil) return null;
  const s = m.sim.stocks.find((x) => x.genre === 'reserve' && quantite(x.contenu, 'outils') > 0) ?? m.sim.stocks.find((x) => quantite(x.contenu, 'outils') > 0);
  const { entretien } = etat(m);
  const joueur = m.sim.personnes[0]!;
  const meule = meuleDe(m, s ?? joueur);
  const ou = meule ? { x: meule.x, y: meule.y, portee: 1.6 } : s ? abordStock(m.etat, s) : { x: joueur.x, y: joueur.y, portee: 1.6 };
  return { cle: `n:${id}`, genre: 'entretenir_outil', priorite: 2, ...ou, heures: meule ? REPARER_OUTIL.meule : REPARER_OUTIL.heures, fait: entretien?.id === id ? entretien.fait : 0, ensemble: 1 };
}
const forgeron = (p: Personne): boolean => p.statut !== 'libre' && p.metiers.forgeron !== undefined;
export function entretenirOutil(m: Monde, t: Travail, heures: number): boolean {
  const id = t.cle.slice(2);
  const fait = t.fait + heures;
  if (fait < t.heures) return ecrire(m, { entretien: { id, fait } }), false;
  const aNeuf = m.sim.personnes.some((p) => p.activite.cle === t.cle && forgeron(p));
  m.sim.outils = sansEntretien({ ...etat(m), liste: etat(m).liste.map((o) => (o.id === id ? { ...o, usure: aNeuf ? 0 : Math.max(0, o.usure - QUALITES[o.qualite].duree * REPARER_OUTIL.rendu), reparations: o.reparations + 1 } : o)) });
  return true;
}

// ───────────── Commander un outil (`j:`) ─────────────

const manque = (m: Monde, materiaux: Quantites): string[] => entrees(materiaux).flatMap(([r, q]) => { const n = q - libreDe(m, r); return n > 1e-6 ? [quantiteEnClair(r, Math.ceil(n - 1e-6))] : []; });
const estLegende = (q: IdQualite): q is 'mithril' | 'runite' => QUALITES[q].rang === 4;
/** Ce qu'un outil demande. Fours allumés : des barres, et le charbon de bois ou de la mine que l'on a. */
function matieresDe(m: Monde, q: IdQualite): Quantites {
  if (!m.sim.fours || q === 'bois' || estLegende(q)) return FACONS[q].materiaux;
  const { materiaux, chaleur } = FACONS_AUX_BARRES[q];
  return { ...materiaux, ...(combustiblePour(m, chaleur) ?? { charbon_bois: chaleur }) };
}
/** Un feu, avec de quoi forger soi-même autour : une enclume et un soufflet. `manque` : ce qu'il faut encore y poser. */
export function maForge(m: Monde): { feu: Stock | null; manque: string[] } {
  const poses = piecesDeForge([m.etat.meubles, m.etat.exterieurs, m.etat.maisons, m.etat.simulation?.faits], () => [...m.etat.meubles, ...m.etat.exterieurs].filter((x) => FORGE.pieces.some((q) => q.type === x.type) && estFait(m.etat, x.id)).map((x) => ('maisonId' in x ? { type: x.type, ...poseMonde(m.etat, x) } : x)));
  return forgeVue([poses, m.sim.stocks, version(m.sim.stocks)], () => choisirForge(m, poses));
}
const piecesDeForge = memoire<readonly { type: string; x: number; y: number }[]>();
const forgeVue = memoire<{ feu: Stock | null; manque: string[] }>();
function choisirForge(m: Monde, poses: readonly { type: string; x: number; y: number }[]): { feu: Stock | null; manque: string[] } {
  let mieux: { feu: Stock | null; manque: string[] } = { feu: null, manque: FORGE.pieces.map((q) => q.un) };
  for (const s of m.sim.stocks) {
    if (s.genre !== 'foyer') continue;
    const absents = FORGE.pieces.filter((q) => !poses.some((x) => x.type === q.type && Math.hypot(x.x - s.x, x.y - s.y) <= FORGE.rayon)).map((q) => q.un);
    if (!mieux.feu || absents.length < mieux.manque.length) mieux = { feu: s, manque: absents };
  }
  return mieux;
}
/** Où l'on forge : la forge du joueur, sinon n'importe quel feu ; le four à soufflets pour les métaux de légende. */
function forge(m: Monde, q: IdQualite): { x: number; y: number; portee: number } | null {
  if (estLegende(q)) return m.sim.legendes?.four?.fini ? { x: m.sim.legendes.four.x, y: m.sim.legendes.four.y, portee: 1.6 } : null;
  if (q === 'bois') return lieuDuBois(m);
  const { feu } = maForge(m);
  return feu && abordStock(m.etat, feu);
}
/** Pourquoi cette commande attend ; null : on peut s'y mettre. Un forgeron engagé a ses outils : un feu lui suffit. Le joueur, lui, forge à sa forge. */
function refusCommande(m: Monde, c: CommandeOutil, sauf?: string): string | null {
  const lui = m.sim.terres && c.pour !== undefined ? m.sim.personnes.find((p) => p.id === c.pour) : undefined;
  const materiaux = (): string | null => {
    // Celui qui se taille son outil ne prend pas ses bûches chez un autre : il ira en ramasser.
    if (lui && c.fait <= 0 && entrees(matieresDe(m, c.qualite)).some(([r, q]) => libreLa(m, r, (s) => prendAutour(m, lui, s, r, 'fabriquer_outil')) < q - 1e-6)) return 'Il n’a pas deux bûches dans une zone commune : il va ramasser des branches.';
    const l = c.fait > 0 ? [] : manque(m, matieresDe(m, c.qualite));
    const retenu = l.length ? retenuPour(m, matieresDe(m, c.qualite)) : undefined;
    if (retenu) return direMisDeCote(m, retenu);
    return l.length ? `Il manque ${l.join(', ')} pour ${un(c.outil)} ${QUALITES[c.qualite].de}${c.qualite === 'bois' ? ' : ramasse des branches au pied d’un arbre' : ''}.` : null;
  };
  if (c.qualite === 'bois') return materiaux();
  const quoi = `${un(c.outil)} ${QUALITES[c.qualite].de}`;
  const siens = m.sim.personnes.filter((p) => (sauf === undefined || p.id === sauf) && forgeron(p));
  if (estLegende(c.qualite)) {
    if (!siens.some((p) => p.metiers.forgeron! >= MAITRE.habilete)) return 'Il faut un maître forgeron.';
    return forge(m, c.qualite) ? materiaux() : 'Il faut d’abord un four à soufflets.';
  }
  if (!siens.length) return `Pour ${quoi}, il faut un forgeron : engage-en un, ou paie-lui une leçon pour apprendre son métier.`;
  const surs = siens.filter((p) => p.metiers.forgeron! >= FORGE.main[c.qualite as keyof typeof FORGE.main]);
  if (!surs.length) return `Tu n’as pas encore la main pour ${quoi} : forge d’abord des outils de fer.`;
  const { feu, manque: absents } = maForge(m);
  if (!feu) return 'Il faut un feu pour forger : pose un foyer.';
  if (absents.length && surs.every((p) => p.statut === 'joueur')) return `Pour forger toi-même, il te manque ${absents.join(' et ')} près de ton foyer.`;
  return materiaux();
}
/** Celles du joueur : ce que chacun se taille pour lui n'en est pas. */
const duJoueur = (m: Monde): CommandeOutil[] => etat(m).commandes.filter((c) => c.pour === undefined);
/** Celle qu'on a commencée ; sinon la première qui peut se faire ; sinon la première. */
const enCours = (m: Monde): CommandeOutil | undefined => { const l = duJoueur(m); return l.find((c) => c.fait > 0) ?? l.find((c) => !refusCommande(m, c)) ?? l[0]; };
export function travailCommande(m: Monde, id: string): Travail | null {
  const c = m.sim.outils?.commandes.find((x) => x.id === id);
  if (!c) return null;
  const bois = c.qualite === 'bois';
  return { cle: `j:${id}`, genre: bois ? 'fabriquer_outil' : 'forger_outil', priorite: 2, ...((bois ? lieuDuBois(m, c.pour) : forge(m, c.qualite)) ?? { x: m.sim.personnes[0]!.x, y: m.sim.personnes[0]!.y, portee: 1.6 }), heures: FACONS[c.qualite].jours * HEURES_JOURNEE, fait: c.fait, ensemble: 1, ...(c.pour !== undefined && { pour: c.pour }) };
}
export function blocageCommande(m: Monde, cle: string, sauf?: string): string | null {
  const c = etat(m).commandes.find((x) => x.id === cle.slice(2));
  return c ? refusCommande(m, c, sauf) : null;
}
/** Prend de quoi le faire, là où il en a le droit ; faux : il en manque, et rien n'est pris. */
function prendreDeQuoi(m: Monde, c: CommandeOutil): boolean {
  const materiaux = matieresDe(m, c.qualite);
  const lui = m.sim.terres && c.pour !== undefined ? m.sim.personnes.find((p) => p.id === c.pour) : undefined;
  if (manque(m, materiaux).length || (lui && refusCommande(m, c))) return false;
  for (const [r, q] of entrees(materiaux)) { prendreLibre(m, r, q, undefined, lui && ((s) => prendAutour(m, lui, s, r, 'fabriquer_outil'))); noter(m, 'utilise', r, q); }
  return true;
}
/** Il vient de ramasser ses bûches : elles vont tout de suite à l'outil qu'il se taille, avant qu'un autre ne les range chez le joueur. */
export function entamerSonOutil(m: Monde, id: string): void {
  const c = m.sim.terres && m.sim.outils?.commandes.find((x) => x.pour === id && x.fait <= 0 && x.qualite === 'bois');
  if (c && prendreDeQuoi(m, c)) ecrire(m, { commandes: etat(m).commandes.map((x) => (x === c ? { ...c, fait: 1e-3 } : x)) });
}
export function forgerOutil(m: Monde, t: Travail, heures: number): boolean {
  const c = etat(m).commandes.find((x) => x.id === t.cle.slice(2));
  if (!c) return true;
  if (c.fait <= 0) {
    if (!prendreDeQuoi(m, c)) return true;
  }
  const fait = c.fait + heures;
  if (fait < t.heures) return ecrire(m, { commandes: etat(m).commandes.map((x) => (x === c ? { ...c, fait } : x)) }), false;
  ecrire(m, { commandes: etat(m).commandes.filter((x) => x !== c) });
  livrer(m, c.outil, c.qualite, t, c.pour);
  return true;
}
/** Demande un outil : de bois, on le fait soi-même ; sinon c'est l'ouvrage du forgeron. */
export const commanderOutil = (etat0: EtatJeu, quoi: { outil: IdOutil; qualite: IdQualite }): ResultatTache =>
  quoi.qualite === 'bois' ? taillerOutilDeBois(etat0, quoi.outil) : commander(etat0, (m) => {
    if (!m.sim.outils) return { raison: 'Tes outils ne se comptent pas encore un à un.' };
    if (!Object.hasOwn(OUTILS_VRAIS, quoi.outil) || !Object.hasOwn(QUALITES, quoi.qualite) || (estLegende(quoi.qualite) && !m.sim.legendes)) return { raison: 'On ne sait pas faire cela.' };
    if (duJoueur(m).length >= COMMANDES_OUTILS_MAX) return { raison: 'Il y a déjà assez d’outils à faire.' };
    ecrire(m, { commandes: [...etat(m).commandes, { id: nouvelId(m, 'commande'), outil: quoi.outil, qualite: quoi.qualite, fait: 0 }] });
    return undefined;
  });
/**
 * Le bouton « Tailler un outil de bois ». Rien ne se taille autrement : le personnage du joueur s'y met tout de suite, avant ses autres ordres.
 * Permis aussi quand on en a déjà un, pour en avoir d'avance. Ce qu'il faut montrer : `tailleOutil`.
 */
export const taillerOutilDeBois = (etat0: EtatJeu, outil: IdOutil): ResultatTache =>
  commander(etat0, (m) => {
    if (!m.sim.outils) return { raison: 'Tes outils ne se comptent pas encore un à un.' };
    if (!Object.hasOwn(OUTILS_VRAIS, outil)) return { raison: 'On ne sait pas faire cela.' };
    const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
    const deja = duJoueur(m).find((c) => c.outil === outil && c.qualite === 'bois');
    if (!deja && duJoueur(m).length >= COMMANDES_OUTILS_MAX) return { raison: 'Il y a déjà assez d’outils à faire.' };
    const c: CommandeOutil = deja ?? { id: nouvelId(m, 'commande'), outil, qualite: 'bois', fait: 0 };
    const raison = refusCommande(m, c);
    if (raison) return { raison };
    if (!deja) ecrire(m, { commandes: [...etat(m).commandes, c] });
    const cle = `j:${c.id}`;
    if (joueur) remplacer(m.sim.personnes, { ...joueur, ordres: [{ id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis: true, presse: true, genre: 'travailler', cle }, ...joueur.ordres.filter((o) => o.cle !== cle)] });
    return undefined;
  });
/** « Réparer » : le travail que les gens font d'eux-mêmes, demandé au personnage du joueur, avant ses autres ordres. */
export const reparerOutil = (etat0: EtatJeu, id: string): ResultatTache =>
  commander(etat0, (m) => {
    if (!m.sim.outils) return { raison: 'Tes outils ne se comptent pas encore un à un.' };
    const o = etat(m).liste.find((x) => x.id === id);
    if (!o) return { raison: 'Cet outil n’est plus là.' };
    if (!reparable(o)) return { raison: 'Cet outil ne se répare plus : il en faut un autre.' };
    const t = travailEntretien(m, id);
    if (!t) return { raison: 'Cet outil n’a pas besoin d’être réparé.' };
    const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
    const raison = raisonBlocage(m, t, ID_JOUEUR);
    if (raison) return { raison };
    if (joueur) remplacer(m.sim.personnes, { ...joueur, ordres: [{ id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis: true, presse: true, genre: 'travailler', cle: t.cle }, ...joueur.ordres.filter((x) => x.cle !== t.cle)] });
    return undefined;
  });
/** Retire une commande pas encore entamée. */
export const annulerCommandeOutil = (etat0: EtatJeu, id: string): ResultatTache =>
  commander(etat0, (m) => {
    const c = m.sim.outils?.commandes.find((x) => x.id === id);
    if (!c) return { raison: 'Cette commande n’existe plus.' };
    if (c.fait > 0) return { raison: 'L’ouvrage est commencé : il faut finir.' };
    ecrire(m, { commandes: etat(m).commandes.filter((x) => x !== c) });
    return undefined;
  });

/** L'outil de bois qu'elle se taille : celui qu'elle a commencé d'abord, un à la fois ; sinon celui-ci, noté s'il ne l'est pas. */
export function seTailler(m: Monde, p: Personne, outil: IdOutil): Travail | null {
  const siennes = etat(m).commandes.filter((c) => c.pour === p.id);
  let c = siennes.find((x) => x.fait > 0) ?? siennes.find((x) => x.outil === outil);
  if (!c) {
    c = { id: nouvelId(m, 'commande'), outil, qualite: 'bois', fait: 0, pour: p.id };
    // Un seul à la fois : ce qu'il pensait faire avant sans l'avoir commencé s'oublie.
    ecrire(m, { commandes: [...etat(m).commandes.filter((x) => x.pour !== p.id), c] });
  }
  return travailCommande(m, c.id);
}
/** « Lui donner » cet outil ; sans personne : il est à qui en a besoin. */
export const donnerOutil = (etat0: EtatJeu, id: string, personneId?: string): ResultatTache =>
  commander(etat0, (m) => {
    if (!m.sim.outils) return { raison: 'Tes outils ne se comptent pas encore un à un.' };
    const o = etat(m).liste.find((x) => x.id === id);
    if (!o) return { raison: 'Cet outil n’est plus là.' };
    if (personneId !== undefined && !m.sim.personnes.some((p) => p.id === personneId && p.statut !== 'libre')) return { raison: 'Cette personne ne travaille pas pour toi.' };
    const { a: _a, ...reste } = o;
    // Celui de la même sorte qu'il avait déjà, il le rend.
    const rend = (x: OutilReel): OutilReel => { if (personneId === undefined || x.a !== personneId || x.outil !== o.outil) return x; const { a: _sien, ...y } = x; return y; };
    ecrire(m, { liste: etat(m).liste.map((x) => (x === o ? { ...reste, ...(personneId !== undefined && { a: personneId }) } : rend(x))) });
    return undefined;
  });
/** La meilleure qualité qu'elle prend d'elle-même. */
export const reglerQualite = (etat0: EtatJeu, personneId: string, qualite: IdQualite): ResultatTache =>
  commander(etat0, (m) => {
    if (!m.sim.outils) return { raison: 'Tes outils ne se comptent pas encore un à un.' };
    if (!Object.hasOwn(QUALITES, qualite) || !m.sim.personnes.some((p) => p.id === personneId && p.statut === 'solde')) return { raison: 'Cette personne ne travaille pas pour toi.' };
    ecrire(m, { permis: { ...etat(m).permis, [personneId]: qualite } });
    return undefined;
  });
/** Avant une file d'ordres : l'outil va casser, une heure pour le réparer vaut mieux que l'ouvrage arrêté. */
export function entretienPresse(m: Monde): Travail | null {
  const o = m.sim.outils && aReparer(m);
  return o && useA(o) >= REPARER_OUTIL.presse ? travailEntretien(m, o.id) : null;
}
/** Ce que les outils donnent à faire : réparer celui qui s'use, puis la commande en cours. */
export function travauxOutils(m: Monde): Travail[] {
  const [use, c] = [aReparer(m), enCours(m)];
  return [use && travailEntretien(m, use.id), c && travailCommande(m, c.id)].filter((t): t is Travail => !!t);
}

// ───────────── Prévenir ─────────────

/** Ce qui s'est cassé ou qui manque, avec le bouton pour y remédier ; ce qui va casser sans qu'on puisse le réparer ; le premier outil de métal, pendant un jour. */
export function alertesOutils(m: Monde, travaux: readonly Travail[]): Alerte[] {
  const { premier } = etat(m);
  if (premier && m.sim.pas - premier.pas < MINUTES_JOUR) return [{ id: 'premier_outil', niveau: 'info', phrase: phrasePremier(premier) }, ...manques(m, travaux)];
  return manques(m, travaux);
}
function phrasePremier(o: { outil: IdOutil; qualite: IdQualite }): string {
  const [q, bois, f] = [QUALITES[o.qualite], QUALITES.bois, OUTILS_VRAIS[o.outil]];
  const plus = Math.round(((q.ailleurs / bois.ailleurs) - 1) * 100);
  return `${f.feminin ? 'Ta première' : 'Ton premier'} ${nomOutil(o).toLowerCase()} : ${f.feminin ? 'elle' : 'il'} travaille ${plus} % plus vite que le bois et dure ${Math.round(q.duree / bois.duree)} fois plus longtemps.`;
}
/** Le geste exact à faire, pour finir une phrase. */
function conseilTailler(m: Monde, outil: IdOutil): string {
  const [e, le] = OUTILS_VRAIS[outil].feminin ? ['une', 'la'] : ['un', 'le'];
  if (duJoueur(m).some((c) => c.outil === outil && c.qualite === 'bois')) return `il est en train de ${le} tailler en bois.`;
  return manque(m, FACONS.bois.materiaux).length ? `il faut deux bûches pour en tailler ${e} en bois. Tiens le doigt sur un arbre et choisis « Ramasser des branches ».` : 'touche « Tailler un outil de bois » : deux bûches et trois heures.';
}
function manques(m: Monde, travaux: readonly Travail[]): Alerte[] {
  const voulus = new Set(travaux.flatMap((t) => { const g = m.sim.importances[t.genre] !== 0 && !estInaccessible(m, t.cle) ? outilDuTravail(m, t) : null; return g?.requis ? [g.outil] : []; }));
  // Un ordre qui attend son outil n'est pas toujours dans la liste : scier, par exemple.
  for (const p of m.sim.personnes) for (const o of p.ordres) { const t = o.attend !== undefined ? travailDeLOrdre(m, o) : null; const g = t && outilDuTravail(m, t); if (g?.requis) voulus.add(g.outil); }
  const { casse } = etat(m);
  const res: Alerte[] = [];
  const dit = (outil: IdOutil, niveau: Alerte['niveau'], phrase: string): void => void res.push({ id: `outil:${outil}`, niveau, phrase, action: { genre: 'tailler_outil', outil, nom: TAILLER } });
  for (const o of IDS_OUTILS) {
    const f = OUTILS_VRAIS[o];
    const l = de(m, o);
    if (!l.length) {
      // Cassé, on le dit même si le travail est passé à autre chose ; jamais eu ou vendu, seulement s'il manque.
      if (casse?.outil === o) dit(o, voulus.has(o) ? 'attention' : 'info', `${ton(o)} s’est cassé${f.feminin ? 'e' : ''}${voulus.has(o) ? ', l’ouvrage s’arrête' : ''} : ${conseilTailler(m, o)}`);
      else if (voulus.has(o)) dit(o, 'attention', `Il te faut ${un(o)}, et tu n’en as plus : ${conseilTailler(m, o)}`);
    } else if (l.length === 1 && useA(l[0]!) > REPARER_OUTIL.seuil && !reparable(l[0]!)) dit(o, 'attention', `${ton(o)} ne se répare plus et va bientôt casser. Pour en avoir ${f.feminin ? 'une' : 'un'} d’avance, ${conseilTailler(m, o)}`);
    else if (casse?.outil === o && m.sim.pas - casse.pas < MINUTES_JOUR / 4) res.push({ id: `outil:${o}`, niveau: 'info', phrase: `${ton(o)} ${QUALITES[casse.qualite].de} s’est cassé${f.feminin ? 'e' : ''} : il t’en reste ${l.length}.` });
  }
  return res;
}

// ───────────── Lectures (gardées dans `lectures.ts`) ─────────────

export interface VueOutil {
  id: string;
  outil: IdOutil;
  qualite: IdQualite;
  /** « Hache de fer ». */
  nom: string;
  /** 1 : neuf ; 0 : il casse. */
  etat: number;
  /** Réparations qu'il supporte encore. */
  reparations: number;
  /** « Comme neuve », « Bien usée : il va la réparer »… */
  phrase: string;
  /** Qui s'en sert en ce moment. */
  tenuPar?: string;
}
export interface FamilleOutil {
  outil: IdOutil;
  nom: string;
  sert: string;
  /** Du meilleur au moins bon. */
  outils: readonly VueOutil[];
  /** Pourquoi il manque et quoi faire ; absent : on en a un. */
  manque?: string;
  /** Le bouton « Tailler un outil de bois ». */
  taille: VueTaille;
}
/** Tailler cet outil en bois : `taillerOutilDeBois(etat, outil)`. */
export interface VueTaille {
  outil: IdOutil;
  /** « Tailler un outil de bois ». */
  nom: string;
  /** « Hache de bois ». */
  donne: string;
  faisable: boolean;
  raison?: string;
  cout: Cout;
  /** Heures de travail. */
  heures: number;
  /** 0..1 : c'est demandé. */
  avancement?: number;
}
export interface OffreOutil {
  outil: IdOutil;
  qualite: IdQualite;
  nom: string;
  cout: Cout;
  possible: boolean;
  raison?: string;
}
export interface VueOutils {
  /** Les cinq, toujours, dans le même ordre. */
  familles: readonly FamilleOutil[];
  commandes: readonly { id: string; outil: IdOutil; qualite: IdQualite; nom: string; avancement: number; raison?: string }[];
  /** Ce qu'on peut demander (`commanderOutil`). Rien de mithril ni de runite tant que les légendes sont éteintes. */
  offres: readonly OffreOutil[];
  /** Ce que serait un outil acheté au marchand : il vend « un outil », de fer, celui qui manque le plus. */
  prochainAchat: { outil: IdOutil; qualite: 'fer'; nom: string };
  /** Une meule à affûter est bâtie : on répare deux fois plus vite. */
  meule: boolean;
  objets: readonly { objet: IdObjetAPart; nom: string; sert: string; facon: string; nombre: number; /** 1 : neuf. */ etat?: number }[];
}
function taille(m: Monde, outil: IdOutil): VueTaille {
  const deja = duJoueur(m).find((c) => c.outil === outil && c.qualite === 'bois');
  const heures = FACONS.bois.jours * HEURES_JOURNEE;
  const raison = refusCommande(m, deja ?? { id: '', outil, qualite: 'bois', fait: 0 }) ?? (!deja && duJoueur(m).length >= COMMANDES_OUTILS_MAX ? 'Il y a déjà assez d’outils à faire.' : null);
  return { outil, nom: TAILLER, donne: nomOutil({ outil, qualite: 'bois' }), faisable: !raison, ...(raison && { raison }), cout: coutRecette(FACONS.bois), heures, ...(deja && { avancement: Math.min(1, deja.fait / heures) }) };
}
/** Le bouton d'un outil ; null : réglage éteint. */
export const tailleOutil = (recu: EtatJeu, outil: IdOutil): VueTaille | null => ((m) => (m?.sim.outils && Object.hasOwn(OUTILS_VRAIS, outil) ? taille(m, outil) : null))(lire(recu));
function phraseEtat(o: OutilReel): string {
  const e = OUTILS_VRAIS[o.outil].feminin ? 'e' : '';
  const u = useA(o);
  if (u < 0.05) return o.reparations ? `Bien réparé${e}` : `Neu${e ? 've' : 'f'}`;
  if (u < 0.5) return 'En bon état';
  if (u < REPARER_OUTIL.seuil) return `Usé${e}`;
  return reparable(o) ? `Très usé${e} : à réparer` : 'Va casser, ne se répare plus';
}
const vue = (o: OutilReel, tenuPar?: string): VueOutil => ({ id: o.id, outil: o.outil, qualite: o.qualite, nom: nomOutil(o), etat: 1 - useA(o), reparations: Math.max(0, QUALITES[o.qualite].reparations - o.reparations), phrase: phraseEtat(o), ...(tenuPar !== undefined && { tenuPar }) });
/** L'outil en main, pour le dessin : absent les mains nues, ou quand elle ne travaille pas. */
export function enMain(m: Monde, p: Personne, t: Pick<Travail, 'cle' | 'genre'> | null): { outil: IdOutil; qualite: IdQualite } | null {
  const o = m.sim.outils && t && p.activite.genre === 'travailler' ? outilPour(m, p, t) : null;
  return o && { outil: o.outil, qualite: o.qualite };
}
/** Tout pour la page Royaume ; null tant que ce réglage est éteint. */
export function outils(recu: EtatJeu): VueOutils | null {
  const m = lire(recu);
  if (!m?.sim.outils) return null;
  const qui = new Map(m.sim.personnes.flatMap((p) => { const t = p.activite.genre === 'travailler' ? travailDe(m, p.activite.cle) : null; const o = t && outilPour(m, p, t); return o ? [[o.id, p.id] as const] : []; }));
  const offre = (outil: IdOutil, qualite: IdQualite): OffreOutil => {
    const raison = refusCommande(m, { id: '', outil, qualite, fait: 0 });
    return { outil, qualite, nom: nomOutil({ outil, qualite }), cout: { ...coutRecette(FACONS[qualite]), materiaux: matieresDe(m, qualite) }, possible: !raison, ...(raison && { raison }) };
  };
  const { peche, cuisine } = m.sim;
  const nombres: Partial<Record<IdObjetAPart, { nombre: number; etat?: number }>> = {
    ...(peche && { ligne_peche: peche.ligne ? { nombre: 1, etat: 1 - Math.min(1, peche.ligne.usure / PECHE.duree) } : { nombre: 0 }, collet: { nombre: peche.prets + peche.collets.length } }),
    ...(cuisine && { seau: { nombre: 1 } }),
  };
  const prochain = plusRare(etat(m).liste);
  return {
    familles: IDS_OUTILS.map((outil) => {
      const l = de(m, outil).sort((a, b) => valeur(b) - valeur(a));
      return { outil, nom: OUTILS_VRAIS[outil].nom, sert: OUTILS_VRAIS[outil].sert, outils: l.map((o) => vue(o, qui.get(o.id))), taille: taille(m, outil), ...(!l.length && { manque: `Tu n’as plus de ${OUTILS_VRAIS[outil].nom.toLowerCase()} : ${conseilTailler(m, outil)}` }) };
    }),
    commandes: duJoueur(m).map((c) => { const raison = refusCommande(m, c); return { id: c.id, outil: c.outil, qualite: c.qualite, nom: nomOutil(c), avancement: Math.min(1, c.fait / (FACONS[c.qualite].jours * HEURES_JOURNEE)), ...(raison && { raison }) }; }),
    offres: IDS_OUTILS.flatMap((o) => (['bois', 'fer', MIEUX[o], ...(m.sim.legendes ? (['mithril', 'runite'] as const) : [])] as const).map((q) => offre(o, q))),
    prochainAchat: { outil: prochain, qualite: 'fer', nom: nomOutil({ outil: prochain, qualite: 'fer' }) },
    meule: !!meuleDe(m, m.sim.personnes[0]!),
    objets: (Object.keys(nombres) as IdObjetAPart[]).map((objet) => ({ objet, nom: OBJETS_A_PART[objet].nom, sert: OBJETS_A_PART[objet].sert, facon: OBJETS_A_PART[objet].facon, ...nombres[objet]! })),
  };
}
/** La trousse d'une personne : pour chacun des cinq, celui qu'elle prendrait. `raison` : il manque, ou d'autres l'ont en main. Vide : éteint, ou elle ne travaille pas pour toi. */
export function trousse(recu: EtatJeu, personneId: string): { outil: IdOutil; nom: string; prend?: VueOutil; enMain?: true; raison?: string }[] {
  const m = lire(recu);
  const p = m?.sim.personnes.find((x) => x.id === personneId);
  if (!m?.sim.outils || !p || p.statut === 'libre') return [];
  const t = p.activite.genre === 'travailler' ? travailDe(m, p.activite.cle) : null;
  const tenu = t && outilPour(m, p, t);
  return IDS_OUTILS.map((outil) => {
    const geste = { hache: 'abattre', marteau: 'batir', pelle: 'becher', faux: 'recolter', pioche: 'enlever_rocher' } as const satisfies Record<IdOutil, GenreTravail>;
    const essai = { cle: '-', genre: geste[outil] } as Travail;
    const raison = raisonOutil(m, essai, p.id);
    const o = tenu?.outil === outil ? tenu : raison ? null : outilPour(m, p, essai);
    return { outil, nom: o ? nomOutil(o) : OUTILS_VRAIS[outil].nom, ...(o ? { prend: vue(o) } : raison && { raison }), ...(o && o === tenu && { enMain: true as const }) };
  });
}
export interface VueSesOutils {
  siens: readonly VueOutil[];
  /** La meilleure qualité qu'il prend de lui-même. */
  jusqua: IdQualite;
  /** À personne : `prendra` dit s'il le prendrait de lui-même, le jour où il en a besoin. */
  libres: readonly (VueOutil & { prendra: boolean; /** Rangé hors d'une zone commune : il n'y touche pas. */ ferme?: true })[];
}
/** « Ses outils », dans sa fiche ; null : éteint, ou ce n'est pas un de ses gens. */
export function sesOutils(recu: EtatJeu, personneId: string): VueSesOutils | null {
  const m = lire(recu);
  const p = m?.sim.personnes.find((x) => x.id === personneId);
  if (!m?.sim.outils || p?.statut !== 'solde') return null;
  const { liste } = etat(m);
  const range = (l: readonly OutilReel[]): OutilReel[] => [...l].sort((a, b) => IDS_OUTILS.indexOf(a.outil) - IDS_OUTILS.indexOf(b.outil) || valeur(b) - valeur(a));
  return {
    siens: range(liste.filter((o) => o.a === p.id)).map((o) => vue(o)), jusqua: qualitePermise(m, p.id),
    libres: range(liste.filter((o) => o.a === undefined)).map((o) => ({ ...vue(o), prendra: aPortee(m, p, { outil: o.outil, requis: true }).includes(o), ...(horsDeSaPortee(m, p, o) && { ferme: true as const }) })),
  };
}
/** L'outil qu'elle tient pour le geste en cours ; null : aucun. */
export function outilTenu(recu: EtatJeu, personneId: string): VueOutil | null {
  const m = lire(recu);
  const p = m?.sim.personnes.find((x) => x.id === personneId);
  const t = m?.sim.outils && p?.activite.genre === 'travailler' ? travailDe(m, p.activite.cle) : null;
  const o = m && p && t && outilPour(m, p, t);
  return o ? vue(o, p.id) : null;
}
