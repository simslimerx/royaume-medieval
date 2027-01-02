import { JOURS_ANNEE } from '../carte/contrat';
import { IDS_BIJOUX } from '../donnees/recettes';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { coutRessource, nombre } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import { hacher } from '../rendu/alea';
import { gardeEnGage } from './bijoux';
import type { Contenu, Etal, MeubleEtal, Personne } from './contrat';
import { type MeubleAVendre, meublesAVendre, meublesDuMarchand } from './mobilier';
import { outilsAVendre, vendreOutils } from './outils';
import { aFiler, champDans } from './champs';
import { manqueEnTout } from './chantiers';
import { ATTENDUES, PRODUITES_ICI, COFFRE, COFFRE_ATTENDU, COFFRE_METAL, COFFRE_RARE, HALTE, MARCHAND, MOBILIER } from './donnees/commerce';
import { ID_JOUEUR } from './donnees/depart';
import { IDS_HABITS } from './donnees/habits';
import { COUPLE, ELEVAGE, type EspeceElevage } from './donnees/elevage';
import type { Enclos } from './elevage-etat';
import { babillardDe } from './embauche';
import { aDuFeu, lire } from './lecture';
import { contoursMonde } from '../modele';
import { contient, projeter } from '../modele/geometrie';
import { maisonsAutour } from '../modele/index-spatial';
import type { Vec } from '../rendu/contrat';
import { coince, coutEn } from './grille';
import { type Monde, MINUTES_JOUR, changer, entrees, grille, nouvelId, noter, quantite, remplacer, saisonLe, vue, ajouterA } from './monde';
import { devantLEtal } from './ordres';
import { misDeCote, prendreLibre } from './cote';
import { direNonAVendre } from './fours';
import { LINGOT, prixDesLingots } from './lingots';
import { estNourriture, poserASol, rationsDe } from './stocks';
import { type ResultatTache, commander } from './taches';
import { NIVEAUX_RICHESSE } from './donnees/richesse';
import { attraitsDe, marchandVient } from './estime';
import { estOffert, niveauDesChoses } from './richesse';
import { cireParAn } from './ruches';
import { VIN } from './donnees/vin';
import { ouvrirVin, qualiteDuVin, seMetAuVin, vendreVin } from './vin';
import { rejoindreEnVisite, trouverEntree } from './visites';

/** Vendre et acheter au marchand ambulant. Une vraie personne : elle entre à pied, tient son étal jusqu'au soir, et repart. */

export const estJourDeMarche = (jour: number): boolean => {
  const c = saisonLe(jour);
  return MARCHAND.saisons.includes(c.saison) && (MARCHAND.jours as readonly number[]).includes(c.jourDeSaison);
};
/** Jours avant son prochain passage (0 : aujourd'hui), et jour de la partie. Mal vu au loin (`reputation`), il en saute : on dit le jour où il viendra vraiment. */
export function prochainPassage(jour: number, reputation?: number): { jour: number; dans: number } {
  const auj = Math.floor(jour);
  for (let j = auj; j <= auj + JOURS_ANNEE; j++) if (estJourDeMarche(j) && (j > auj || (jour % 1) * 24 < MARCHAND.heures[1]) && (reputation === undefined || marchandVient(reputation, rangDuPassage(j)))) return { jour: j, dans: j - auj };
  return { jour: Infinity, dans: Infinity };
}
export const prixAchat = (r: IdRessource): number => coutRessource(r) * MARCHAND.achat;
export const prixVente = (r: IdRessource): number => coutRessource(r) * (ATTENDUES.has(r) ? MARCHAND.cher : MARCHAND.vente);
/** `vin` : le pays s'est mis au vin (`Simulation.vin`) ; il en achète alors, au prix de son âge. */
export const ilAchete = (r: IdRessource, vin = false): boolean => (r === 'vin' || r === 'vin_bouteille' ? vin : r === LINGOT || RESSOURCES[r].niveau <= MARCHAND.niveau && RESSOURCES[r].groupe !== 'importee') || MARCHAND.prix.includes(r);
const jusqua = (n: number): number => Math.min(n, MARCHAND.abondance) + Math.max(0, n - MARCHAND.abondance) * MARCHAND.part;
/** Ce qu'il donne pour `n` unités de plus, quand il en a déjà acheté `deja` à ce passage. */
export const recette = (r: IdRessource, n: number, deja = 0): number => (r === LINGOT ? prixDesLingots(n) : prixAchat(r) * (jusqua(deja + n) - jusqua(deja)));
/** Un lingot est de l'argent fondu : mille pièces, ni plus ni moins. Ni la réputation, ni le nombre, ni les trois quarts du marchand n'y changent rien ; sinon fondre ses pièces puis les revendre en ferait naître. */
const faveurPour = (r: IdRessource, f: Faveur): number => (r === LINGOT ? 1 : enPlus(r, f) * f.vente);
/** Ce qu'il dit de ses lingots, et pourquoi il n'en prend plus ce jour-là. */
const UN_LINGOT = 'Il en prend un à chaque passage';
/** Lingots qu'il reprendrait encore à ce passage. */
const lingotsEncore = (achetes: Contenu): number => Math.max(0, MARCHAND.lingots - quantite(achetes, LINGOT));
/** Aimé chez soi et bien vu au loin, on vend un peu mieux et l'on paie un peu moins : un dixième au plus (`attraitsDe`). */
export interface Faveur { achat: number; vente: number; /** Combien de fois sa valeur ordinaire il paie le vin qui a vieilli. Absent : une. */ vin?: number; /** De même, ses bouteilles. */ bouteilles?: number }
const SANS_FAVEUR: Faveur = { achat: 1, vente: 1 };
const faveurDe = (m: Pick<Monde, 'sim'>): Faveur => { const v = m.sim.familles?.village; const vin = m.sim.vin && { vin: qualiteDuVin(m.sim.vin), ...(m.sim.vin.bouteilles && { bouteilles: qualiteDuVin(m.sim.vin, 'vin_bouteille') }) }; if (!v) return vin ? { ...SANS_FAVEUR, ...vin } : SANS_FAVEUR; const { achat, vente } = attraitsDe(v.estime, v.reputation); return { achat, vente, ...vin }; };
const enPlus = (r: IdRessource, f: Faveur): number => (r === 'vin' ? (f.vin ?? 1) : r === 'vin_bouteille' ? (f.bouteilles ?? 1) : 1);
/** Le compte d'un échange, en pièces entières : ce qu'on reçoit s'arrondit en dessous, ce qu'on paie au-dessus. */
export function compter(vendre: Contenu, acheter: Contenu, deja: Contenu = {}, faveur: Faveur = SANS_FAVEUR): { recu: number; paye: number } {
  const recu = entrees(vendre).reduce((s, [r, n]) => s + (r === LINGOT ? 0 : recette(r, n, quantite(deja, r)) * enPlus(r, faveur)), 0) * faveur.vente + prixDesLingots(quantite(vendre, LINGOT));
  const paye = entrees(acheter).reduce((s, [r, n]) => s + prixVente(r) * n, 0) * faveur.achat;
  return { recu: Math.floor(recu + 1e-6), paye: Math.max(0, Math.ceil(paye - 1e-6)) };
}
/**
 * Ce qu'il peut payer pour ce panier. Sa bourse est la même pour tous, quoi que l'on possède ; mais une fois par passage, UN bijou plus cher qu'elle, que l'on met vraiment
 * en vente, il le paie à part : il le revendra à la ville. Ce qu'on lui a vendu d'autre avant ou avec n'y change rien.
 * Un lingot aussi, à chaque passage (`MARCHAND.lingots`) : il porte de quoi le changer, hors de sa bourse.
 */
export function peutPayer(bourse: number, vendre: Contenu, deja: Contenu = {}, faveur: Faveur = SANS_FAVEUR): number {
  const aPart = (c: Contenu): number => Math.max(0, ...IDS_BIJOUX.filter((r) => quantite(c, r) > 0).map((r) => Math.floor(recette(r, 1) * faveur.vente + 1e-6)).filter((n) => n > MARCHAND.bourse));
  const change = prixDesLingots(quantite(vendre, LINGOT));
  return (aPart(deja) > 0 ? bourse : bourse + aPart(vendre)) + change;
}
/** Ce qu'il peut devoir pour ce panier : l'habit le plus cher qu'on y met en vente, un seul, comme un chef-d'œuvre. Tout le reste tient dans sa bourse. */
const enCredit = (vendre: Contenu, faveur: Faveur): number => Math.max(0, ...IDS_HABITS.filter((r) => quantite(vendre, r) > 0).map((r) => Math.floor(recette(r, 1) * faveur.vente + 1e-6)));
/** Ce qu'il doit, en six passages au plus. */
export const dette = (reste: number): { reste: number; part: number } => ({ reste, part: Math.min(reste, Math.max(MARCHAND.versement, Math.ceil(reste / MARCHAND.passages))) });
export const direCredit = (comptant: number, reste: number): string => `Il te donne ${enPieces(comptant)}, et te doit encore ${enPieces(reste)}. Il t’en rendra ${dette(reste).part} à chaque passage, en six passages au plus.`;
export const dejaEnDette = (reste: number): string => `Il te doit encore ${enPieces(reste)} : il ne prendra rien d’aussi cher avant de te les avoir rendues.`;
/** Ses choses rares de ce passage : chacune vient une fois par saison, jamais deux ni zéro ; laquelle vient d'abord dépend du pays et de la saison. */
function raretes(graine: number, jour: number): Contenu {
  const { jourDeSaison } = saisonLe(jour);
  const tour = (MARCHAND.jours as readonly number[]).indexOf(jourDeSaison) + (hacher(graine, jour + 1 - jourDeSaison, 0, 43) < 0.5 ? 0 : 1);
  return Object.fromEntries(COFFRE_RARE.filter((_, i) => (i + tour) % MARCHAND.jours.length === 0));
}
/** Ce qu'il apporte ce jour-là : toujours la même chose pour le même jour et le même pays. `rares` : avec les fours. */
export const marchandises = (graine: number, jour: number, metal: boolean, rares = false): Contenu => ({
  ...(metal && Object.fromEntries(COFFRE_METAL)),
  ...Object.fromEntries(COFFRE.map(([r, q], i) => ({ r, q, rang: hacher(graine, jour, i, 41) })).sort((a, b) => a.rang - b.rang).filter(({ r }) => !metal || !COFFRE_METAL.some(([x]) => x === r)).slice(0, MARCHAND.sortes).map(({ r, q }) => [r, q])),
  ...(rares && raretes(graine, jour)),
});
/** Rang de ce passage depuis le premier jour du pays (0). */
const rangDuPassage = (jour: number): number => {
  let n = Math.floor(jour / JOURS_ANNEE) * MARCHAND.saisons.length * MARCHAND.jours.length;
  for (let j = jour - (jour % JOURS_ANNEE); j < jour; j++) if (estJourDeMarche(j)) n++;
  return n;
};
/** Ce que l'on ne sait pas encore faire au pays, à tour de rôle ; ce que les chantiers attendent passe devant ; ce que ce pays-ci produit maintenant (`sans`) a quitté la charrette. `niveau` : ce que l'on voit (1 à 30). */
export function attendues(jour: number, niveau: number, manque: ReadonlySet<IdRessource> = new Set(), sans: ReadonlySet<IdRessource> = new Set()): Contenu {
  const l = COFFRE_ATTENDU.filter(([r]) => !sans.has(r)).flatMap(([r, paliers]): [IdRessource, number][] => { const q = paliers.filter(([des]) => des <= niveau).at(-1)?.[1]; return q ? [[r, q]] : []; });
  const tour = l.map((_, i) => l[(i + rangDuPassage(jour) * MARCHAND.attendues) % l.length]!);
  return Object.fromEntries(tour.sort(([a], [b]) => Number(manque.has(b)) - Number(manque.has(a))).slice(0, MARCHAND.attendues));
}
/** Ce qu'il en apporte d'un coup à ce niveau. */
const apportee = (r: IdRessource, niveau: number): number => COFFRE_ATTENDU.find(([x]) => x === r)?.[1].filter(([des]) => des <= niveau).at(-1)?.[1] ?? 0;
/** Ce que ses bêtes en donnent en un an, bien soignées. */
function parAn(enclos: readonly Enclos[], r: IdRessource, especes: readonly EspeceElevage[]): number {
  // Tout un pays ne fait qu'un troupeau : deux bêtes de deux enclos ne comptent pas moins.
  return especes.reduce((n, x) => {
    const adultes = enclos.reduce((k, e) => k + (e.troupes.find((t) => t.espece === x)?.adultes ?? 0), 0);
    const { parJour, parAn: an, boucherie, naissance: { pour, parCouple } } = ELEVAGE[x];
    if (an?.ressource === r) return n + adultes * an.quantite;
    if (parJour?.ressource === r) return n + (adultes * Object.values(parJour.quantite).reduce((k, q) => k + q, 0) * JOURS_ANNEE) / 4;
    // Chez le boucher : autant de bêtes par an qu'il en naît, sans entamer le troupeau.
    return n + (adultes < COUPLE ? 0 : parCouple ? Math.floor(adultes / 2) * parCouple : Math.max(1, Math.floor(adultes / pour))) * quantite(boucherie, r);
  }, 0);
}
/**
 * Celles que le joueur produit vraiment : elles quittent l'étal dans SON pays, après sa première récolte (décision du créateur : « le jour où un métier en donne une »), et tant
 * qu'il a encore les bêtes qui la donnent. Un joueur sans mouton, ou qui n'en a plus, en trouve toujours : sans cela, il ne pourrait plus faire un seul lit en bois.
 * Et seulement quand ce pays en donne en un an autant que le marchand en apporte à la fois : un mouton donne deux toisons par an, et un lit en veut six ; une ruche, un pain de
 * cire, et un beau meuble en veut trois ou quatre.
 */
export function quittees(m: Pick<Monde, 'sim' | 'etat' | 'climat'>, niveau: number = NIVEAUX_RICHESSE.length): ReadonlySet<IdRessource> {
  const enclos = m.sim.elevage?.enclos ?? [];
  const res = new Set((Object.entries(PRODUITES_ICI) as [IdRessource, readonly EspeceElevage[]][]).filter(([r, especes]) => quantite(m.sim.bilan.recolte, r) >= 1 - 1e-6 && enclos.some((e) => e.troupes.some((t) => especes.includes(t.espece))) && parAn(enclos, r, especes) >= apportee(r, niveau) - 1e-6).map(([r]) => r));
  const cire = m.sim.elevage?.ruches?.length ? cireParAn(m) : 0;
  // Les tapis : dès que l'on en a tissé un chez soi, et tant que l'on a son métier à tisser.
  if (quantite(m.sim.bilan.fabrique, 'tapis') >= 1 - 1e-6 && aFiler(m)) res.add('tapis');
  if (cire > 0 && cire >= apportee('cire', niveau) - 1e-6) res.add('cire');
  return res;
}
/** Du vin, une fois par saison, à qui s'est mis au vin. À part de ses tirages : le reste de sa charrette ne change pas. */
const leVin = (m: Monde, jour: number): Contenu => (seMetAuVin(m) && saisonLe(jour).jourDeSaison === MARCHAND.jours[0] ? { vin: VIN.marchand } : {});
/** Tout ce qu'il a dans sa charrette ce matin. */
function charger(m: Monde, jour: number): Contenu {
  const c = { ...offertes(m, marchandises(m.etat.carte!.graine, jour, !!m.sim.outils, !!m.sim.fours)), ...leVin(m, jour) };
  if (!m.sim.fours) return c;
  const etat = vue(m);
  const manque = new Set(manqueEnTout(etat).filter((x) => x.manque > 0).map((x) => x.ressource));
  const niveau = niveauDesChoses(etat) ?? NIVEAUX_RICHESSE.length;
  return { ...c, ...attendues(jour, niveau, manque, quittees(m, niveau)) };
}
/** Avec les trente niveaux, il n'apporte pas un métal bien au-dessus de son client. Éteints : tout, sans y toucher. */
const offertes = (m: Monde, c: Contenu): Contenu => {
  if (!m.sim.richesse) return c;
  const etat = vue(m);
  return Object.fromEntries(entrees(c).filter(([r]) => estOffert(etat, `matiere/${r}`).permis));
};

// ───────────── Sa journée ─────────────

export const marchandDe = (m: Pick<Monde, 'sim'>): Personne | undefined => m.sim.personnes.find((p) => p.etal);
/** Une fois par heure : est-ce le matin de son passage ? */
export function envoyerMarchand(m: Monde): void {
  const jour = Math.floor(m.jour);
  if (m.heure < MARCHAND.depart || m.heure > MARCHAND.heures[1] - 6 || m.sim.marche === jour || !estJourDeMarche(jour) || marchandDe(m)) return;
  const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
  const entree = joueur && trouverEntree(m, joueur);
  m.sim.marche = jour;
  // Mal vu au loin, il saute certains passages ; ordinaire, il vient toujours.
  const v = m.sim.familles?.village;
  if (!entree || (v && !marchandVient(v.reputation, rangDuPassage(jour)))) return;
  ajouterA(m.sim.personnes, {
    id: nouvelId(m, 'marchand'), nom: MARCHAND.nom, statut: 'libre', vocation: 'copiste', ordres: [], consignes: [], autonome: false, x: entree.x, y: entree.y, metiers: {}, porte: {},
    besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, moral: 1, regime: [], sante: 1, activite: { genre: 'oisif', etape: 'faire' }, chemin: [],
    etal: { etape: 'aller', sortie: entree, depuis: m.sim.pas, bourse: MARCHAND.bourse, coffre: charger(m, jour), achetes: {}, ...(MOBILIER.etal && m.sim.ranges && { meubles: meublesDuMarchand(m) }) },
  });
}
/** Toute la halte tient-elle là ? Dehors, au sec, sans mur, objet, arbre, champ ni maison en projet dessous. */
function placeOuverte(m: Monde, c: Vec, reduite = false): boolean {
  const g = grille(m);
  const { x0, y0, x1, y1 } = reduite ? HALTE.reduite : HALTE.emprise;
  const boite = { x0: c.x + x0, y0: c.y + y0, x1: c.x + x1, y1: c.y + y1 };
  const maisons = maisonsAutour(m.etat, boite, 0.5).flatMap((h) => contoursMonde(h));
  for (let k = 0; k <= 8; k++) for (let l = 0; l <= 8; l++) {
    const p = { x: boite.x0 + ((x1 - x0) * k) / 8, y: boite.y0 + ((y1 - y0) * l) / 8 };
    // `maisonsAutour` rend parfois toute la liste : on mesure. Dedans, ou à moins d'un demi-mètre d'un mur, même encore en projet.
    if (!coutEn(g, p) || coince(g, p, 0.2) || maisons.some((h) => contient(h, p) || h.some((a, i) => projeter(p, a, h[(i + 1) % h.length]!).d < 0.5))) return false;
  }
  return !m.sim.parcelles.some((q) => champDans(q, boite));
}
/** La place libre la plus proche de ce point ; null s'il n'y en a pas à portée. Le marchand s'y tient au milieu d'une case. */
export function trouverHalte(m: Monde, o: Vec): { halte: Vec; reduite?: true } | null {
  const n = HALTE.loin;
  const essais: { c: Vec; d: number }[] = [];
  for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) {
    const c = { x: Math.floor(o.x) + dx + 0.5 - HALTE.marchand.x, y: Math.floor(o.y) + dy + 0.5 - HALTE.marchand.y };
    // Le joueur ou le panneau reste devant la toile, jamais dessous.
    const d = Math.hypot(c.x + HALTE.client.x - o.x, c.y + HALTE.client.y - o.y);
    if (d <= n) essais.push({ c, d });
  }
  const { x0, y0, x1, y1 } = HALTE.emprise;
  const dessous = (c: Vec): boolean => o.x > c.x + x0 && o.x < c.x + x1 && o.y > c.y + y0 && o.y < c.y + y1;
  essais.sort((a, b) => a.d - b.d);
  const entiere = essais.find(({ c }) => !dessous(c) && placeOuverte(m, c));
  if (entiere) return { halte: entiere.c };
  const toile = essais.find(({ c }) => !dessous(c) && placeOuverte(m, c, true));
  return toile ? { halte: toile.c, reduite: true } : null;
}
/** Où un client s'arrête : devant la toile, ou près de lui s'il n'a pas pu s'installer. */
export const placeDuClient = (p: Personne): Vec & { portee: number } =>
  p.etal?.halte ? { x: p.etal.halte.x + HALTE.client.x, y: p.etal.halte.y + HALTE.client.y, portee: 0.8 } : { x: p.x, y: p.y, portee: 3 };
const sansHalte = ({ halte: _halte, reduite: _reduite, ...e }: Etal): Etal => e;
/** L'heure où il remballe : le soir ; arrivé tard, d'un pays où la route est longue, il reste au moins trois heures. */
export const fermeture = (m: Pick<Monde, 'sim' | 'heure'>, e: Etal): number =>
  e.etape === 'aller' ? MARCHAND.tard - MARCHAND.reste : Math.min(MARCHAND.tard, Math.max(MARCHAND.heures[1], Math.round(m.heure - (m.sim.pas - e.depuis) / 60) + MARCHAND.reste));
export const enPieces = (n: number): string => `${nombre(n)} pièce${n >= 2 ? 's' : ''}`;
/** « il t’a rendu 107 pièces, et t’en doit encore 533 ». */
export const direDette = (doit?: { readonly reste: number; readonly part: number }, rendu = 0): string =>
  !doit ? `il t’a rendu ${enPieces(rendu)} : il ne te doit plus rien` : rendu ? `il t’a rendu ${enPieces(rendu)}, et t’en doit encore ${nombre(doit.reste)}` : `il te doit encore ${enPieces(doit.reste)}, et t’en rend ${nombre(Math.min(doit.part, doit.reste))} à chaque passage`;
/** Il s'installe, et rend d'abord une part de ce qu'il doit, à part de sa bourse du jour. */
function installe(m: Monde, p: Personne, e: Etal): Personne {
  const doit = m.sim.marchandDoit;
  const rendu = doit && e.rendu === undefined ? Math.min(doit.reste, doit.part) : 0;
  if (doit && rendu > 0) {
    m.sim.pieces += rendu;
    if (doit.reste > rendu) m.sim.marchandDoit = { ...doit, reste: doit.reste - rendu }; else delete m.sim.marchandDoit;
  }
  return { ...p, chemin: [], etal: { ...e, etape: 'tenir', depuis: m.sim.pas, ...(rendu > 0 && { rendu }) } };
}
/** Une minute du marchand ; null quand il a quitté le pays. */
export function tenirEtal(m: Monde, p: Personne, avancer: (p: Personne) => Personne): Personne | null {
  const e = p.etal!;
  if (e.etape !== 'repartir' && m.heure >= fermeture(m, e)) return { ...p, chemin: [], etal: { ...sansHalte(e), etape: 'repartir', depuis: m.sim.pas } };
  if (e.etape === 'tenir') {
    // On a bâti ou posé quelque chose sur sa place : il remballe et reste debout là.
    const bouge = e.halte && Math.hypot(p.x - e.halte.x - HALTE.marchand.x, p.y - e.halte.y - HALTE.marchand.y) > 0.6;
    return e.halte && (bouge || (m.sim.pas % 10 === 0 && !placeOuverte(m, e.halte, e.reduite))) ? { ...p, etal: sansHalte(e) } : p;
  }
  if (e.etape === 'repartir') {
    const r = rejoindreEnVisite(m, p, { ...e.sortie, portee: 1.5 }, avancer);
    return r === 'arrive' || m.sim.pas - e.depuis > MINUTES_JOUR ? null : r;
  }
  const joueur = m.sim.personnes.find((q) => q.id === ID_JOUEUR) ?? p;
  if (e.halte) {
    if (m.sim.pas % 10 === 0 && !placeOuverte(m, e.halte, e.reduite)) return { ...p, chemin: [], etal: sansHalte(e) };
    const r = rejoindreEnVisite(m, p, { x: e.halte.x + HALTE.marchand.x, y: e.halte.y + HALTE.marchand.y, portee: 0.45 }, avancer);
    return r === 'arrive' ? installe(m, p, e) : r;
  }
  const but: Vec = babillardDe(m.etat, joueur) ?? joueur;
  // À vue du but, il cherche où s'installer ; sans place, il se tient debout, jamais au milieu d'un gué.
  const pres = coutEn(grille(m), p) > 0 ? 3 : 1.2;
  if (Math.hypot(p.x - but.x, p.y - but.y) < 25 && m.sim.pas % 10 === 0) {
    const halte = trouverHalte(m, but);
    if (halte) return { ...p, chemin: [], etal: { ...e, ...halte } };
  }
  const r = rejoindreEnVisite(m, p, { x: but.x, y: but.y, portee: pres }, avancer);
  return r === 'arrive' ? installe(m, p, e) : r;
}

// ───────────── L'écran ─────────────

export interface OffreMarchand {
  ressource: IdRessource;
  /** Pièces pour une unité. À vendre : celui de la prochaine, donc moitié prix s'il en a déjà trop pris. */
  prix: number;
  /** Ce que l'on a (à vendre), ou ce qu'il apporte (à acheter). */
  quantite: number;
  /** Il n'en prend pas davantage à ce passage ; et la phrase qui le dit. Absents : tout ce que l'on a. */
  auPlus?: number;
  regle?: string;
}
export interface VueMarchand {
  /** « Été, jour 4 ». */
  date: string;
  /** Jours à attendre ; 0 : aujourd'hui. */
  dans: number;
  /** Il tient son étal en ce moment. */
  la: boolean;
  /** Heure où il remballe, quand il est là : `MARCHAND.heures[1]`, ou plus tard s'il est arrivé tard. */
  jusqua?: number;
  /** Pourquoi on ne peut pas encore lui parler. */
  raison?: string;
  pieces: number;
  bourse: number;
  /** Ce qu'il te doit encore, pour un chef-d'œuvre ou un habit ; et ce qu'il vient d'en rendre, à ce passage. */
  doit?: { readonly reste: number; readonly part: number };
  rendu?: number;
  vendre: readonly OffreMarchand[];
  acheter: readonly OffreMarchand[];
  /** Ce qu'il achèterait, mais qui est mis de côté pour un ouvrage d'atelier : une phrase chacun. Absent : rien. */
  gardes?: readonly string[];
  /** Ce qu'il a déjà acheté à ce passage, et la faveur qu'il fait : à passer à `compter`. */
  achetes: Contenu;
  faveur: Faveur;
  /** Meubles : ceux qu'il propose, avec leur prix (`acheterMeuble`). Absent tant que ce réglage est inactif. */
  meubles?: readonly MeubleEtal[];
  /** Ce qu'il prendrait de ta maison, quand il est là (`conclureMarche`). */
  aVendre: readonly MeubleAVendre[];
}
const TROP_LOIN = 'Approche-toi du marchand.';
const SAISONS = { printemps: 'Printemps', ete: 'Été', automne: 'Automne', hiver: 'Hiver' } as const;
/** Ce que l'on peut vendre : réserves et tas, pas le bois des feux ni ce que les gens portent. */
function aVendre(m: Monde): Contenu {
  let c: Contenu = {};
  for (const s of m.sim.stocks) if (s.genre !== 'foyer') for (const [r, q] of entrees(s.contenu)) if (ilAchete(r, !!m.sim.vin)) c = changer(c, r, q);
  // Ce qui est mis de côté pour un ouvrage d'atelier ne se vend pas : on oublie d'abord l'ouvrage (`cote.ts`).
  for (const [r] of entrees(c)) { const n = misDeCote(m, r); if (n) c = changer(c, r, -Math.min(n, quantite(c, r))); }
  // Il ne prend pas les outils de bois.
  if (m.sim.outils && quantite(c, 'outils') > 0) c = changer(c, 'outils', Math.min(0, outilsAVendre(m) - quantite(c, 'outils')));
  // Un bijou en gage ne se vend pas.
  if (m.sim.prets) for (const r of IDS_BIJOUX) if (quantite(c, r) > 0) c = changer(c, r, -Math.min(quantite(c, r), gardeEnGage(m, r)));
  return c;
}
/** Tout l'onglet Commerce ; null tant que le jeu entier ne tourne pas. */
export function lireCommerce(etat: EtatJeu): VueMarchand | null {
  const m = lire(etat);
  if (!m || m.sim.seulement || !m.sim.visiteurs) return null;
  const p = marchandDe(m);
  const la = p?.etal?.etape === 'tenir' ? p : undefined;
  const { jour, dans } = prochainPassage(m.jour, m.sim.familles?.village?.reputation);
  const c = saisonLe(la ? m.jour : jour);
  const achetes = la?.etal!.achetes ?? {};
  const faveur = faveurDe(m);
  const vendre = entrees(aVendre(m)).filter(([, q]) => q >= 1).map(([ressource, q]) => ({ ressource, prix: recette(ressource, 1, quantite(achetes, ressource)) * faveurPour(ressource, faveur), quantite: Math.floor(q + 1e-6), ...(ressource === LINGOT && { auPlus: lingotsEncore(achetes), regle: UN_LINGOT }) })).sort((a, b) => b.prix * b.quantite - a.prix * a.quantite);
  const gardes = [...new Set(m.sim.stocks.flatMap((s) => (s.genre === 'foyer' ? [] : entrees(s.contenu).map(([r]) => r))))].filter((r) => ilAchete(r, !!m.sim.vin)).flatMap((r) => direNonAVendre(m, r) ?? []);
  return {
    ...(gardes.length && { gardes }), date: `${SAISONS[c.saison]}, jour ${c.jourDeSaison}`, dans: la ? 0 : dans, la: !!la, ...(la && { jusqua: fermeture(m, la.etal!) }), ...(la && !devantLEtal(m, la) && { raison: TROP_LOIN }),
    pieces: m.sim.pieces, bourse: la?.etal!.bourse ?? MARCHAND.bourse, ...(m.sim.marchandDoit && { doit: m.sim.marchandDoit }), ...(la?.etal!.rendu && { rendu: la.etal!.rendu }), vendre, acheter: la ? entrees(la.etal!.coffre).map(([ressource, q]) => ({ ressource, prix: prixVente(ressource) * faveur.achat, quantite: q })) : [], achetes, faveur, aVendre: la ? meublesAVendre(m, la.etal!.bourse) : [], ...(MOBILIER.etal && m.sim.ranges && { meubles: la?.etal!.meubles ?? [] }),
  };
}
/** Jours de nourriture qui resteraient après cet échange. */
export function nourritureApres(etat: EtatJeu, vendre: Contenu, acheter: Contenu): number {
  const m = lire(etat);
  if (!m) return 0;
  let c: Contenu = {};
  for (const x of [...m.sim.stocks.map((s) => s.contenu), ...m.sim.personnes.map((p) => p.porte), acheter]) for (const [r, q] of entrees(x)) c = changer(c, r, q);
  for (const [r, q] of entrees(vendre)) c = changer(c, r, -Math.min(q, quantite(c, r)));
  return rationsDe(c, aDuFeu(etat)) / Math.max(1, m.sim.personnes.filter((p) => p.statut !== 'libre').length);
}
const bonPanier = (p: Contenu): boolean => entrees(p).every(([r, q]) => Object.hasOwn(RESSOURCES, r) && Number.isInteger(q) && q > 0);
/** Conclut un échange, en bloc. Ce qu'on achète est posé à ses pieds : quelqu'un le rangera. */
export const echanger = (etat: EtatJeu, vendre: Contenu, acheter: Contenu): ResultatTache =>
  commander(etat, (m) => {
    const p = marchandDe(m);
    if (p?.etal?.etape !== 'tenir') return { raison: 'Le marchand n’est pas là.' };
    if (!devantLEtal(m, p)) return { raison: TROP_LOIN };
    if (!bonPanier(vendre) || !bonPanier(acheter) || (!entrees(vendre).length && !entrees(acheter).length)) return { raison: 'Choisis ce que tu échanges.' };
    const e = p.etal;
    const la = aVendre(m);
    for (const [r, q] of entrees(vendre)) if (!ilAchete(r, !!m.sim.vin) || quantite(la, r) < q - 1e-6) return { raison: (ilAchete(r, !!m.sim.vin) ? direNonAVendre(m, r) : null) ?? `Tu n’as plus assez de cela à vendre : ${RESSOURCES[r].nom.toLowerCase()}.` };
    for (const [r, q] of entrees(acheter)) if (quantite(e.coffre, r) < q) return { raison: `Il n’en a plus autant : ${RESSOURCES[r].nom.toLowerCase()}.` };
    if (quantite(vendre, LINGOT) > lingotsEncore(e.achetes ?? {})) return { raison: `${UN_LINGOT}.` };
    const { recu, paye } = compter(vendre, acheter, e.achetes, faveurDe(m));
    const max = peutPayer(e.bourse, vendre, e.achetes, faveurDe(m));
    // Un habit trop cher pour sa bourse se paie en plusieurs fois, s'il ne doit rien déjà.
    const comptant = Math.min(recu - paye, Math.floor(max));
    const reste = recu - paye - comptant;
    if (reste > enCredit(vendre, faveurDe(m))) return { raison: `Il n’a que ${max} pièces ${max > e.bourse ? 'pour cela' : 'dans sa bourse'}${enCredit(vendre, faveurDe(m)) ? ', et ne paie en plusieurs fois qu’un habit à la fois' : ''}.` };
    if (reste > 0 && m.sim.marchandDoit) return { raison: dejaEnDette(m.sim.marchandDoit.reste) };
    if (m.sim.pieces + recu - paye < 0) return { raison: `Il te manque ${Math.ceil(paye - recu - m.sim.pieces)} pièces.` };
    let { coffre, achetes } = e;
    for (const [r, q0] of entrees(vendre)) {
      if (r === 'vin' || r === 'vin_bouteille') vendreVin(m, q0, r);
      noter(m, 'vendu', r, r === 'outils' && m.sim.outils ? vendreOutils(m, q0) : prendreLibre(m, r, q0));
      achetes = changer(achetes, r, q0);
    }
    for (const [r, q] of entrees(acheter)) {
      coffre = changer(coffre, r, -q);
      noter(m, 'achete', r, q);
      if (r === 'vin') ouvrirVin(m);
      poserASol(m, r, q, p.x, p.y);
    }
    m.sim.pieces += comptant;
    if (reste > 0) m.sim.marchandDoit = dette(reste);
    remplacer(m.sim.personnes, { ...p, etal: { ...e, bourse: max - comptant, coffre, achetes } });
    const jours = entrees(vendre).some(([r]) => estNourriture(r)) ? nourritureApres({ ...m.etat, simulation: m.sim } as EtatJeu, {}, {}) : Infinity;
    const avis = [reste > 0 ? direCredit(comptant, reste) : '', jours < MARCHAND.vivres ? `Attention : il te reste ${Math.floor(jours)} jour${jours >= 2 ? 's' : ''} à manger.` : ''].filter(Boolean).join(' ');
    return avis ? { avis } : undefined;
  });
