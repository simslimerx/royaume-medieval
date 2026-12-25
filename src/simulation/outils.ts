import { ficheExterieur } from '../donnees/exterieur';
import { MEUBLES } from '../donnees/meubles';
import type { Quantites } from '../donnees/recettes';
import { type Cout, coutRecette, quantiteEnClair } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import { estFait } from './bati';
import type { GenreTravail, Personne, Stock } from './contrat';
import { MAITRE } from './donnees/legendes';
import { COMMANDES_OUTILS_MAX, FACONS, IDS_OUTILS, MEULE_AFFUTER, type IdObjetAPart, type IdOutil, type IdQualite, MIEUX, OBJETS_A_PART, OUTILS_VRAIS, OUTIL_DU_GESTE, OUTIL_ORDINAIRE, type OutilDuGeste, QUALITES, REPARER_OUTIL, USURE_PIOCHE } from './donnees/outils';
import { PECHE } from './donnees/peche';
import { HEURES_JOURNEE, TRAVAUX } from './donnees/travaux';
import { lire } from './lecture';
import { MINUTES_JOUR, type Monde, changer, entrees, noter, nouvelId, quantite, remplacer } from './monde';
import type { CommandeOutil, EtatOutils, OutilReel } from './outils-etat';
import { abordStock, deposer, poserASol, prendre } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type Travail, estInaccessible, nombreOutils, sourceDe, travailDe } from './travaux';

/**
 * De vrais outils : hache, pelle, faux, pioche, marteau. ÉTEINT par défaut : sans `simulation.outils`, rien ici ne tourne et l'on garde la
 * ressource unique et `outillage`. Allumé, la ressource `outils` reste ce qui est rangé, porté, vendu et acheté : un outil réel compte pour
 * un. `liste` dit lesquels ce sont, et `accorderOutils` les remet d'accord à chaque minute. Réglages : `donnees/outils.ts`.
 */

// ───────────── Les mots ─────────────

export const nomOutil = (o: { outil: IdOutil; qualite: IdQualite }): string => `${OUTILS_VRAIS[o.outil].nom} ${QUALITES[o.qualite].de}`;
const un = (o: IdOutil): string => `${OUTILS_VRAIS[o].feminin ? 'une' : 'un'} ${OUTILS_VRAIS[o].nom.toLowerCase()}`;
const ton = (o: IdOutil): string => `${OUTILS_VRAIS[o].feminin ? 'Ta' : 'Ton'} ${OUTILS_VRAIS[o].nom.toLowerCase()}`;
const tailler = (o: IdOutil): string => `en taille ${OUTILS_VRAIS[o].feminin ? 'une' : 'un'} en bois`;

// ───────────── Le registre ─────────────

const etat = (m: Monde): EtatOutils => m.sim.outils!;
const ecrire = (m: Monde, o: Partial<EtatOutils>): void => void (m.sim.outils = { ...etat(m), ...o });
const sansFacon = ({ facon: _facon, ...o }: EtatOutils): EtatOutils => o;
const sansEntretien = ({ entretien: _entretien, ...o }: EtatOutils): EtatOutils => o;
const deMetal = (o: { qualite: IdQualite }): boolean => QUALITES[o.qualite].rang > 1;
/** 0 : neuf ; 1 : il casse. */
const useA = (o: OutilReel): number => Math.min(1, o.usure / QUALITES[o.qualite].duree);
const de = (m: Monde, outil: IdOutil): OutilReel[] => etat(m).liste.filter((o) => o.outil === outil);
/** Ce qui vaut le plus d'abord. */
const valeur = (o: OutilReel): number => QUALITES[o.qualite].rang * 10 - useA(o) - o.reparations / 10;
/** L'outil dont on a le moins ; à égalité, le plus utile. */
const plusRare = (liste: readonly OutilReel[], ordre = IDS_OUTILS): IdOutil => [...ordre].sort((a, b) => liste.filter((o) => o.outil === a).length - liste.filter((o) => o.outil === b).length)[0]!;
const ajouter = (m: Monde, outil: IdOutil, qualite: IdQualite, usure = 0): void =>
  ecrire(m, { liste: [...etat(m).liste, { id: nouvelId(m, 'outil'), outil, qualite, usure, reparations: 0 }], ...(deMetal({ qualite }) && !etat(m).metal && { metal: true as const, premier: { outil, qualite, pas: m.sim.pas } }) });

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
/** Achetés, forgés au four, vendus : le registre suit les réserves. Un outil inconnu est de fer, et c'est celui qui manque le plus ; on vend le moins bon de ce qu'on a en double. */
export function accorderOutils(m: Monde): void {
  if (!m.sim.outils) return;
  const n = nombreOutils(m);
  while (etat(m).liste.length < n) if (!deLegende(m)) ajouter(m, plusRare(etat(m).liste), 'fer');
  while (etat(m).liste.length > n) {
    const { liste } = etat(m);
    const double = (o: OutilReel): number => (liste.some((x) => x !== o && x.outil === o.outil) ? 0 : 100);
    const parti = [...liste].sort((a, b) => double(a) + valeur(a) - double(b) - valeur(b))[0]!;
    ecrire(m, { liste: liste.filter((o) => o !== parti) });
  }
}
/** Combien le marchand en prend : il ne veut pas de ceux de bois. */
export const outilsAVendre = (m: Monde): number => etat(m).liste.filter(deMetal).length;
/** Vendus : les moins bons de métal, d'abord ceux qu'on a en double. */
export function vendreOutils(m: Monde, n: number): void {
  for (let i = 0; i < n; i++) {
    const { liste } = etat(m);
    const seul = (o: OutilReel): number => (liste.some((x) => x !== o && x.outil === o.outil) ? 0 : 100);
    const parti = liste.filter(deMetal).sort((a, b) => seul(a) + valeur(a) - seul(b) - valeur(b))[0];
    if (parti) ecrire(m, { liste: liste.filter((o) => o !== parti) });
  }
}
/** Un de plus dans les réserves, là où sont déjà les autres. */
function ranger(m: Monde, n: number): void {
  const s = m.sim.stocks.find((x) => quantite(x.contenu, 'outils') > 0);
  const ou = m.sim.personnes[0]!;
  if (s) deposer(m, s, 'outils', n);
  else poserASol(m, 'outils', n, ou.x, ou.y);
}
function casser(m: Monde, o: OutilReel): void {
  ecrire(m, { liste: etat(m).liste.filter((x) => x.id !== o.id) });
  const s = m.sim.stocks.find((x) => quantite(x.contenu, 'outils') >= 1 - 1e-6);
  const p = m.sim.personnes.find((x) => quantite(x.porte, 'outils') >= 1 - 1e-6);
  if (s) prendre(m, s, 'outils', 1);
  else if (p) remplacer(m.sim.personnes, { ...p, porte: changer(p.porte, 'outils', -1) });
  else return;
  noter(m, 'use', 'outils', 1);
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
const dansLOrdre = (m: Monde, g: OutilDuGeste): OutilReel[] => de(m, g.outil).sort((a, b) => vitesse(b, g.roche) - vitesse(a, g.roche) || useA(b) - useA(a));
const auTravail = (m: Monde, p: Personne): OutilDuGeste | null => {
  // Tailler, réparer ou forger n'en demande pas ; et ces travaux-là regardent eux-mêmes ce qui est tenu.
  const t = p.activite.genre === 'travailler' && !'onj'.includes(p.activite.cle?.[0] ?? 'o') ? travailDe(m, p.activite.cle) : null;
  return t && outilDuTravail(m, t);
};
/** Ceux qui tiennent déjà cet outil pour de bon. */
const tenus = (m: Monde, outil: IdOutil, sauf?: string): number => m.sim.personnes.filter((p) => { const g = p.id === sauf ? null : auTravail(m, p); return g?.requis && g.outil === outil; }).length;
/** L'outil que cette personne prend pour ce travail : les meilleurs vont aux premiers servis. Null : à mains nues, ou il n'en reste pas. */
export function outilPour(m: Monde, p: Personne, t: Pick<Travail, 'cle' | 'genre'>): OutilReel | null {
  const g = outilDuTravail(m, t);
  if (!g) return null;
  if (!g.requis) return dansLOrdre(m, g)[tenus(m, g.outil, p.id)] ?? null;
  const avant = m.sim.personnes.slice(0, Math.max(0, m.sim.personnes.findIndex((q) => q.id === p.id)));
  let libres = dansLOrdre(m, g);
  for (const q of avant) {
    const h = auTravail(m, q);
    if (!h?.requis || h.outil !== g.outil) continue;
    const pris = dansLOrdre(m, h).find((o) => libres.includes(o));
    libres = libres.filter((o) => o !== pris);
  }
  return libres[0] ?? null;
}
/** Pourquoi on ne peut pas s'y mettre faute d'outil ; null : on le peut. `sauf` : la personne qui demande. */
export function raisonOutil(m: Monde, t: Travail, sauf?: string): string | null {
  const g = outilDuTravail(m, t);
  if (!g?.requis) return null;
  const n = de(m, g.outil).length;
  if (!n) return `Il te faut ${un(g.outil)}, et tu n’en as plus : avec deux bûches, on ${tailler(g.outil)}.`;
  if (tenus(m, g.outil, sauf) < n) return null;
  const f = OUTILS_VRAIS[g.outil];
  return n > 1 ? `${f.les[0]!.toUpperCase()}${f.les.slice(1)} sont ${f.feminin ? 'toutes prises' : 'tous pris'}.` : `${f.le[0]!.toUpperCase()}${f.le.slice(1)} est déjà ${f.feminin ? 'prise' : 'pris'}.`;
}
/** Il lui faut un outil, et il n'en reste pas. */
export const sansSonOutil = (m: Monde, t: Travail, o: OutilReel | null): boolean => !o && !!outilDuTravail(m, t)?.requis;
/** Peut-elle se mettre à un de ces travaux avec ce qu'il reste d'outils ? Pour un avis, avant d'avoir un travail précis. */
export const outilLibre = (m: Monde, p: Personne, travaux: readonly GenreTravail[]): boolean => !travaux.some((genre) => outilDuTravail(m, { cle: '-', genre })?.requis) || travaux.some((genre) => !!outilDuTravail(m, { cle: '-', genre })?.requis && !!outilPour(m, p, { cle: '-', genre }));
/** Ce que l'outil tenu fait gagner de temps : 1, ce qu'on fait avec un outil de bois. */
export function vitesseOutil(m: Monde, o: OutilReel | null, t: Travail): number {
  const g = outilDuTravail(m, t);
  return o && g?.requis ? vitesse(o, g.roche) : 1;
}
/** Il s'use à l'ouvrage, puis casse. */
export function userVraiOutil(m: Monde, o: OutilReel, t: Travail, heures: number): void {
  const g = outilDuTravail(m, t);
  const la = etat(m).liste.find((x) => x.id === o.id);
  if (!g?.requis || !la) return;
  const usure = la.usure + heures * (g.roche && QUALITES[la.qualite].rang < 4 ? USURE_PIOCHE : 1);
  if (usure >= QUALITES[la.qualite].duree) casser(m, la);
  else ecrire(m, { liste: etat(m).liste.map((x) => (x === la ? { ...la, usure } : x)) });
}

// ───────────── En tailler un en bois (`o:`) ─────────────

const bras = (m: Monde): number => m.sim.personnes.filter((p) => p.statut !== 'libre').length;
const lieuDuBois = (m: Monde): { x: number; y: number } => {
  const joueur = m.sim.personnes[0]!;
  const { x, y } = sourceDe(m, 'bois', joueur, FACONS.bois.materiaux.bois) ?? joueur;
  return { x, y };
};
/** Le travail de tailler cet outil ; null si l'on en a assez pour ceux qui s'en servent. */
export function travailFacon(m: Monde, id: string): Travail | null {
  const outil = IDS_OUTILS.find((x) => x === id);
  if (!outil || !m.sim.outils) return null;
  const { facon } = etat(m);
  const n = de(m, outil).length;
  if (n && (n >= bras(m) || (facon?.outil !== outil && tenus(m, outil) < n))) return null;
  const ou = lieuDuBois(m);
  return { cle: `o:${outil}`, genre: 'fabriquer_outil', priorite: 2, x: ou.x, y: ou.y, portee: 1.6, heures: FACONS.bois.jours * HEURES_JOURNEE, fait: facon?.outil === outil ? facon.fait : 0, ensemble: 1 };
}
/** Le prochain à tailler : seulement si un travail le réclame. */
function faconVoulue(m: Monde, travaux: readonly Travail[]): Travail | null {
  const { facon } = etat(m);
  if (facon && travailFacon(m, facon.outil)) return travailFacon(m, facon.outil);
  const place = new Map<IdOutil, number>();
  for (const t of travaux) {
    const g = outilDuTravail(m, t);
    if (g?.requis && m.sim.importances[t.genre] !== 0 && !estInaccessible(m, t.cle)) place.set(g.outil, (place.get(g.outil) ?? 0) + t.ensemble);
  }
  for (const o of IDS_OUTILS) if ((place.get(o) ?? 0) > tenus(m, o)) { const t = travailFacon(m, o); if (t) return t; }
  return null;
}
export function taillerOutil(m: Monde, t: Travail, heures: number): boolean {
  const outil = t.cle.slice(2) as IdOutil;
  const fait = t.fait + heures;
  ecrire(m, { facon: { outil, fait } });
  if (fait < t.heures) return false;
  const voulu = FACONS.bois.materiaux.bois!;
  const s = sourceDe(m, 'bois', t, voulu);
  if (!s) return true;
  m.sim.outils = sansFacon(etat(m));
  prendre(m, s, 'bois', voulu);
  noter(m, 'utilise', 'bois', voulu);
  livrer(m, outil, 'bois', t);
  return true;
}
function livrer(m: Monde, outil: IdOutil, qualite: IdQualite, ou: { x: number; y: number }): void {
  noter(m, 'fabrique', 'outils', 1);
  poserASol(m, 'outils', 1, ou.x, ou.y);
  ajouter(m, outil, qualite);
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

const enStock = (m: Monde, r: Parameters<typeof quantite>[1]): number => m.sim.stocks.reduce((s, x) => s + (x.genre === 'foyer' ? 0 : quantite(x.contenu, r)), 0);
const manque = (m: Monde, materiaux: Quantites): string[] => entrees(materiaux).flatMap(([r, q]) => { const n = q - enStock(m, r); return n > 1e-6 ? [quantiteEnClair(r, Math.ceil(n - 1e-6))] : []; });
const estLegende = (q: IdQualite): q is 'mithril' | 'runite' => QUALITES[q].rang === 4;
/** Où l'on forge : près d'un feu ; au four à soufflets pour les métaux de légende. */
function forge(m: Monde, q: IdQualite): { x: number; y: number; portee: number } | null {
  if (estLegende(q)) return m.sim.legendes?.four?.fini ? { x: m.sim.legendes.four.x, y: m.sim.legendes.four.y, portee: 1.6 } : null;
  if (q === 'bois') return { ...lieuDuBois(m), portee: 1.6 };
  const feu = m.sim.stocks.find((s): s is Stock => s.genre === 'foyer');
  return feu ? abordStock(m.etat, feu) : null;
}
/** Pourquoi cette commande attend ; null : on peut s'y mettre. */
function refusCommande(m: Monde, c: CommandeOutil, sauf?: string): string | null {
  const qui = (p: Personne): boolean => sauf === undefined || p.id === sauf;
  if (estLegende(c.qualite) && !m.sim.personnes.some((p) => qui(p) && p.statut !== 'libre' && (p.metiers.forgeron ?? 0) >= MAITRE.habilete)) return 'Il faut un maître forgeron.';
  if (c.qualite !== 'bois' && !m.sim.personnes.some((p) => qui(p) && forgeron(p))) return `Il faut un forgeron pour ${un(c.outil)} ${QUALITES[c.qualite].de} : seul, tu sais ${OUTILS_VRAIS[c.outil].feminin ? 'la' : 'le'} tailler en bois.`;
  if (!forge(m, c.qualite)) return estLegende(c.qualite) ? 'Il faut d’abord un four à soufflets.' : 'Il faut un feu pour forger : pose un foyer.';
  const l = c.fait > 0 ? [] : manque(m, FACONS[c.qualite].materiaux);
  return l.length ? `Il manque ${l.join(', ')} pour ${un(c.outil)} ${QUALITES[c.qualite].de}.` : null;
}
/** Celle qu'on a commencée ; sinon la première qui peut se faire ; sinon la première. */
const enCours = (m: Monde): CommandeOutil | undefined => { const l = etat(m).commandes; return l.find((c) => c.fait > 0) ?? l.find((c) => !refusCommande(m, c)) ?? l[0]; };
export function travailCommande(m: Monde, id: string): Travail | null {
  const c = m.sim.outils?.commandes.find((x) => x.id === id);
  if (!c) return null;
  const bois = c.qualite === 'bois';
  return { cle: `j:${id}`, genre: bois ? 'fabriquer_outil' : 'forger_outil', priorite: 2, ...(forge(m, c.qualite) ?? { x: m.sim.personnes[0]!.x, y: m.sim.personnes[0]!.y, portee: 1.6 }), heures: FACONS[c.qualite].jours * HEURES_JOURNEE, fait: c.fait, ensemble: 1 };
}
export function blocageCommande(m: Monde, cle: string, sauf?: string): string | null {
  const c = etat(m).commandes.find((x) => x.id === cle.slice(2));
  return c ? refusCommande(m, c, sauf) : null;
}
export function forgerOutil(m: Monde, t: Travail, heures: number): boolean {
  const c = etat(m).commandes.find((x) => x.id === t.cle.slice(2));
  if (!c) return true;
  if (c.fait <= 0) {
    const { materiaux } = FACONS[c.qualite];
    if (manque(m, materiaux).length) return true;
    for (const [r, q] of entrees(materiaux)) {
      let reste = q;
      for (const s of [...m.sim.stocks]) {
        const n = s.genre === 'foyer' ? 0 : Math.min(reste, quantite(m.sim.stocks.find((x) => x.id === s.id)?.contenu ?? {}, r));
        if (n <= 0) continue;
        prendre(m, m.sim.stocks.find((x) => x.id === s.id)!, r, n);
        reste -= n;
      }
      noter(m, 'utilise', r, q);
    }
  }
  const fait = c.fait + heures;
  if (fait < t.heures) return ecrire(m, { commandes: etat(m).commandes.map((x) => (x === c ? { ...c, fait } : x)) }), false;
  ecrire(m, { commandes: etat(m).commandes.filter((x) => x !== c) });
  livrer(m, c.outil, c.qualite, t);
  return true;
}
/** Demande un outil : de bois, on le fait soi-même ; sinon c'est l'ouvrage du forgeron. */
export const commanderOutil = (etat0: EtatJeu, quoi: { outil: IdOutil; qualite: IdQualite }): ResultatTache =>
  commander(etat0, (m) => {
    if (!m.sim.outils) return { raison: 'Tes outils ne se comptent pas encore un à un.' };
    if (!Object.hasOwn(OUTILS_VRAIS, quoi.outil) || !Object.hasOwn(QUALITES, quoi.qualite) || (estLegende(quoi.qualite) && !m.sim.legendes)) return { raison: 'On ne sait pas faire cela.' };
    if (etat(m).commandes.length >= COMMANDES_OUTILS_MAX) return { raison: 'Il y a déjà assez d’outils à faire.' };
    ecrire(m, { commandes: [...etat(m).commandes, { id: nouvelId(m, 'commande'), outil: quoi.outil, qualite: quoi.qualite, fait: 0 }] });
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

/** Tout ce que les outils donnent à faire, une fois connus les autres travaux. */
export function travauxOutils(m: Monde, travaux: readonly Travail[]): Travail[] {
  const [use, c] = [aReparer(m), enCours(m)];
  return [use && travailEntretien(m, use.id), c && travailCommande(m, c.id), faconVoulue(m, travaux)].filter((t): t is Travail => !!t);
}

// ───────────── Prévenir ─────────────

/** L'outil qui manque, sinon celui qui va casser sans qu'on puisse le réparer ; et le premier de métal, pendant un jour. */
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
function manques(m: Monde, travaux: readonly Travail[]): Alerte[] {
  const voulus = new Set(travaux.flatMap((t) => { const g = outilDuTravail(m, t); return g?.requis ? [g.outil] : []; }));
  const bois = !!sourceDe(m, 'bois', m.sim.personnes[0]!, FACONS.bois.materiaux.bois);
  const absent = IDS_OUTILS.find((o) => voulus.has(o) && !de(m, o).length);
  if (absent) return [{ id: 'outil', niveau: bois ? 'info' : 'attention', phrase: bois ? `Il te faut ${un(absent)} : avec deux bûches, il s’${tailler(absent)} tout seul.` : `Il te faut ${un(absent)} : ramasse deux bûches, il s’${tailler(absent)} tout seul.` }];
  const fini = etat(m).liste.find((o) => useA(o) > REPARER_OUTIL.seuil && !reparable(o) && de(m, o.outil).length === 1);
  return fini ? [{ id: 'outil', niveau: 'attention', phrase: `${ton(fini.outil)} ne se répare plus et va bientôt casser : garde deux bûches pour en tailler ${OUTILS_VRAIS[fini.outil].feminin ? 'une' : 'un'} en bois.` }] : [];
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
    return { outil, qualite, nom: nomOutil({ outil, qualite }), cout: coutRecette(FACONS[qualite]), possible: !raison, ...(raison && { raison }) };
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
      return { outil, nom: OUTILS_VRAIS[outil].nom, sert: OUTILS_VRAIS[outil].sert, outils: l.map((o) => vue(o, qui.get(o.id))), ...(!l.length && { manque: `Tu n’as plus de ${OUTILS_VRAIS[outil].nom.toLowerCase()} : il s’${tailler(outil)} dès qu’il en a besoin, avec deux bûches.` }) };
    }),
    commandes: etat(m).commandes.map((c) => { const raison = refusCommande(m, c); return { id: c.id, outil: c.outil, qualite: c.qualite, nom: nomOutil(c), avancement: Math.min(1, c.fait / (FACONS[c.qualite].jours * HEURES_JOURNEE)), ...(raison && { raison }) }; }),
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
/** L'outil qu'elle tient pour le geste en cours ; null : aucun. */
export function outilTenu(recu: EtatJeu, personneId: string): VueOutil | null {
  const m = lire(recu);
  const p = m?.sim.personnes.find((x) => x.id === personneId);
  const t = m?.sim.outils && p?.activite.genre === 'travailler' ? travailDe(m, p.activite.cle) : null;
  const o = m && p && t && outilPour(m, p, t);
  return o ? vue(o, p.id) : null;
}
