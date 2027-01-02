import { contientCase } from '../modele/masque';
import { lesZones } from './terres';
import { JOURS_ANNEE, JOURS_SAISON } from '../carte/contrat';
import { MEUBLES } from '../donnees/meubles';
import type { IdMetier } from '../donnees/metiers';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { coutRessource, quantiteEnClair } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import { poseMonde } from '../modele';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { deService, enPanne, lieuxCommuns, revenuEnPanne } from './communs';
import { PARTAGES } from './donnees/communs';
import { CHARGEMENT, IMPOTS, JOURS_VERSEMENT, POIDS } from './donnees/impots';
import { REPOS_TOUS_LES } from './donnees/familles';
import { AIDE, type AnneeRecolte, BONHEUR, COMPTE_FAMILLE, CREDIT, DOUBLE, LOYER_EN, PATIENCES, PORTEE_COMMUN, RECOLTES, TOIT } from './donnees/village';
import { ARTISANS, CLIENTS, GARDE_PIECES } from './donnees/marche';
import { DETTE, METIERS_VILLAGE } from './donnees/prets';
import { VIN_FAMILLES } from './donnees/vin';
import { degreDe, valeurMaison } from './familles-maisons';
import { produitDe } from './familles';
import { type AnneeFamille, ANNEE_VIDE, type CauseDepart, type CompteFamille, type EtatFamilles, type EtatVillage, type Famille, type LivreVillage, VILLAGE_NEUF } from './familles-etat';
import { ageDe } from './familles-vie';
import { estFait } from './bati';
import { type Taux, avancerColere, jugementDe, leverImpots, lireTable, preavis, tauxLeves } from './impots';
import { maisonsPrises } from './familles-union';
import { MINUTES_JOUR, type Monde, noter } from './monde';
import { conteneursDe, deposer, placePour, poserASol } from './stocks';

/**
 * Le compte d'une famille installée (chapitre 5, lots A3 à A5) : ce qu'elle produit, mange, met de côté, porte chez le joueur, et ce qu'elle en pense. Tout s'y compte en
 * pièces, au prix des choses, mais ce n'est pas de l'argent : c'est du grain et de l'ouvrage. Le grand livre (`village.livre`) retient tout ce qui entre et tout ce qui sort.
 */

export const villageDe = (s: EtatFamilles | undefined): EtatVillage => s?.village ?? VILLAGE_NEUF;
export const tousDe = (f: Pick<Famille, 'membres'>, pas: number): number => f.membres.reduce((s, m) => s + (ageDe(m, pas) < COMPTE_FAMILLE.petit ? 0.5 : 1), 0);
/** Ce qu'elle mange en un jour ; ce qu'il lui faut de bois, de sel et d'habits. */
export const nourritureDe = (f: Pick<Famille, 'membres'>, pas: number): number => COMPTE_FAMILLE.nourriture * tousDe(f, pas);
export const besoinsDe = (f: Pick<Famille, 'membres'>): number => (COMPTE_FAMILLE.besoins * f.membres.length) / JOURS_ANNEE;
/** Quelqu'un tient-il ce métier au village : une famille chez elle, ou l'un des gens du joueur ? */
export const metierAuVillage = (m: Pick<Monde, 'sim'>, metier: IdMetier): Famille | 'toi' | null =>
  m.sim.familles?.familles.find((f) => vitIci(f) && f.metier === metier) ?? (m.sim.personnes.some((p) => p.statut === 'solde' && p.vocation === metier && p.metiers[metier] !== undefined) ? 'toi' : null);
/** Vit-elle de son travail en ce moment ? */
export const vitIci = (f: Famille): f is Famille & { compte: CompteFamille } => f.etape === 'installee' && !!f.compte;

/** L'année des récoltes où l'on est, d'un été au suivant. Celle d'un pays est écrite d'avance ; la toute première est toujours ordinaire. */
export function anneeDe(graine: number, jour: number): AnneeRecolte {
  const a = Math.floor((jour - JOURS_SAISON.printemps) / JOURS_ANNEE);
  const tirage = (n: number): number => hacher(graine, n, 5050);
  if (a < 1) return 'ordinaire';
  return tirage(a) < RECOLTES.disette ? (tirage(a - 1) < RECOLTES.disette ? 'ordinaire' : 'disette') : tirage(a) >= RECOLTES.bonne ? 'bonne' : 'ordinaire';
}

// ───────────── Les lieux communs ─────────────

export interface LieuCommun { id: string; type: string; x: number; y: number; quoi: 'four' | 'moulin' | 'puits' | 'fumoir'; etat: number }
/** Tout ce qui sert à tous : ce qui se partage dans une zone tracée, et ce que l'on avait déclaré commun à la main. */
export function lieuxCommunsDe(etat: EtatJeu): LieuCommun[] {
  const v = etat.simulation?.familles?.village;
  const declares = etat.simulation?.cuisine?.communs ?? [];
  const communes = lesZones(etat)?.filter((z) => z.sorte === 'commune');
  if (!v?.zones?.length && !declares.length && !communes?.length) return [];
  // Les zones peintes ont pris la place des rectangles d'avant (`terres.ts`).
  const zones: { dans(p: Vec): boolean }[] = communes ? communes.map((z) => ({ dans: (p) => contientCase(z.masque, Math.floor(p.x), Math.floor(p.y)) })) : (v?.zones ?? []).map((z) => ({ dans: (p) => p.x >= z.x && p.x < z.x + z.l && p.y >= z.y && p.y < z.y + z.h }));
  const faits = [...etat.exterieurs, ...etat.meubles.filter((m) => Object.hasOwn(PARTAGES, m.type)).map((m) => { const p = poseMonde(etat, m); return { id: m.id, type: m.type, x: p.x, y: p.y }; })].filter((x) => Object.hasOwn(PARTAGES, x.type) && estFait(etat, x.id));
  return lieuxCommuns(faits, [], declares).concat(faits.filter((x) => !declares.includes(x.id) && zones.some((z) => z.dans(x))))
    .map((x) => ({ id: x.id, type: x.type, x: x.x, y: x.y, quoi: PARTAGES[x.type]!, etat: v?.communs?.[x.id] ?? 1 })).sort((a, b) => (a.id < b.id ? -1 : 1));
}
const porteDe = (f: Famille): Vec => f.chemins?.['entree']?.[0] ?? f.maison ?? f.sortie;
/** Ceux dont une famille se sert : à portée de pas de sa porte. */
export const communsPres = (l: readonly LieuCommun[], f: Famille): LieuCommun[] => { const p = porteDe(f); return l.filter((x) => Math.hypot(x.x - p.x, x.y - p.y) <= PORTEE_COMMUN); };
/** Celle dont c'est le tour de l'entretenir ; null : personne ne s'en sert, ou personne n'en a le cœur. */
export function gardienDe(x: LieuCommun, familles: readonly Famille[], jour: number): Famille | null {
  const usagers = familles.filter((f) => vitIci(f) && communsPres([x], f).length);
  const id = deService(usagers.map((f) => f.id), jour);
  const f = usagers.find((u) => u.id === id);
  // Qui a faim ou va partir ne s'en occupe pas.
  return f?.compte && !f.compte.part && f.compte.faim === 0 && f.compte.bonheur >= BONHEUR.triste ? f : null;
}

// ───────────── Ce qu'on lui prend ─────────────

const TAUX_DEPART: Taux = { loyer: IMPOTS.loyer.depart };
export const tauxVoulus = (s: EtatFamilles | undefined): Taux => s?.village?.taux ?? TAUX_DEPART;
/** Est-ce qu'on lui fait grâce en ce moment ? */
export const enGrace = (s: EtatFamilles | undefined, pas: number): boolean => (s?.village?.grace ?? -Infinity) > pas;
/** Un loyer convenu, en part de ce qu'elle gagne. Un artisan qui a perdu ses clients n'en porte jamais plus que `PART_AU_PLUS` : il lui faut encore de quoi manger. */
const PART_AU_PLUS = 42;
const partDuLoyer = (f: Famille): number => Math.min(PART_AU_PLUS, (100 * (f.terre?.loyer ?? 0)) / Math.max(1, produitDe(f)));
/** Ce qui pèse sur son humeur : un loyer qu'elle a accepté ne la fâche jamais au-delà de ce qui est supportable. */
export const poidsRessenti = (f: Famille, poids: number): number => (f.terre?.loyer && f.terre.facon !== 'vendue' && !f.terre.vendue ? Math.max(0, poids - Math.max(0, partDuLoyer(f) - POIDS.supportable)) : poids);
/** Les impôts qu'elle doit vraiment : ceux de ce rang ; chez elle, plus de loyer ; prévenue depuis peu, rien encore. */
export function tauxPour(f: Pick<Famille, 'terre' | 'compte'>, voulus: Taux, rang: number, pas: number, grace: boolean): Taux {
  if (f.compte?.libre !== undefined && pas < f.compte.libre) return {};
  // Un loyer convenu à l'année se porte comme une part de ce qu'elle gagne : six jours à la fois, et jamais plus qu'elle n'a.
  const convenu = f.terre?.loyer;
  const leves = tauxLeves(convenu ? { ...voulus, loyer: 1 } : convenu === undefined ? voulus : { ...voulus, loyer: 0 }, rang, grace);
  const plein = convenu && leves.loyer ? { ...leves, loyer: partDuLoyer(f as Famille) } : leves;
  const t = f.terre?.rabais && plein.loyer ? { ...plein, loyer: plein.loyer * (1 - f.terre.rabais) } : plein;
  if (f.terre?.facon !== 'vendue' && !f.terre?.vendue) return t;
  const { loyer: _loyer, ...autres } = t;
  return autres;
}
/** La part prise en tout sur ce qu'elle gagne, 0 à 100. `cuit` : elle se sert d'un four de tous. */
export const poidsPour = (f: Famille, taux: Taux, cuit: boolean): number => { const an = produitDe(f); return leverImpots({ revenu: an, banalites: cuit ? (nourritureDe(f, 0) * JOURS_ANNEE) / 3 : 0 }, taux).poids; };
/** Du plus pressé (0) au plus patient (1). */
export const patienceDe = (f: Pick<Famille, 'caractere' | 'numero'>): number => (f.caractere === 'patient' ? PATIENCES.patient : PATIENCES.ordinaire[0] + (PATIENCES.ordinaire[1] - PATIENCES.ordinaire[0]) * hacher(f.numero, 5060));
/** Son loyer se porte tous les six jours ; chaque famille a son jour. */
export const jourDeVersement = (f: Pick<Famille, 'numero'>, jour: number): boolean => (jour + f.numero) % JOURS_VERSEMENT === 0;
const ressourceDe = (f: Pick<Famille, 'metier'>): IdRessource => LOYER_EN[f.metier] ?? 'ble';
export const enClair = (r: IdRessource, q: number): string => quantiteEnClair(r, q);
export const nomRessource = (r: IdRessource): string => RESSOURCES[r].nom.toLowerCase();

// ───────────── Le bonheur ─────────────

export interface CauseBonheur { quoi: string; points: number }
/** `barbier` : la porte de celui du village. */
export interface Alentours { barbier?: Vec; communs: readonly LieuCommun[]; voisins: readonly Famille[]; estime: number; poids: number; pas: number; /** Le jour du calendrier. */ jour: number }
/** Tout ce qui compte dans son bonheur, avec ses points ; la somme, plus `base`, est ce vers quoi il va. */
export function causesBonheur(f: Famille & { compte: CompteFamille }, a: Alentours, etat: EtatJeu): CauseBonheur[] {
  const c = f.compte;
  const l: CauseBonheur[] = [];
  const dire = (quoi: string, points: number): void => { if (Math.abs(points) >= 0.5) l.push({ quoi, points }); };
  dire(c.faim > 0 ? 'Ils ne mangent pas à leur faim' : 'Ils mangent à leur faim', c.faim > 0 ? BONHEUR.faim : BONHEUR.nourris);
  const lits = f.maison ? (f.meubles ?? []).filter((m) => MEUBLES[m.type]?.categorie === 'lit').length : etat.meubles.filter((m) => m.maisonId === f.terre?.maisonId && MEUBLES[m.type]?.categorie === 'lit').length;
  if (c.toit >= TOIT.fuit) dire('Leur toit fuit', BONHEUR.fuite);
  else if (lits >= Math.min(f.membres.length, 3)) dire('Ils sont bien logés', BONHEUR.toit);
  dire(a.poids > 0 ? `L’impôt est ${jugementDe(a.poids)}` : 'Ils ne paient pas d’impôt', Math.round(lireTable(BONHEUR.impots, a.poids)));
  const peu = !!ARTISANS[f.metier]?.sert && c.clients !== undefined && c.clients < CLIENTS.peu;
  dire(peu ? 'Ils n’ont pas de clients' : 'Ils ont du travail', peu ? BONHEUR.sansClients : BONHEUR.travail);
  const pres = communsPres(a.communs, f);
  dire('Ils se servent des lieux communs', Math.min(BONHEUR.communs, pres.filter((x) => !enPanne(x.etat)).length) * BONHEUR.commun);
  dire('Un lieu commun est en panne', pres.filter((x) => enPanne(x.etat)).length * BONHEUR.panne);
  const [ici, proches] = [porteDe(f), a.voisins.filter((v) => v.id !== f.id && vitIci(v))];
  const voisin = proches.map((v) => ({ v, d: Math.hypot(porteDe(v).x - ici.x, porteDe(v).y - ici.y) })).filter((x) => x.d <= BONHEUR.voisins).sort((x, y) => x.d - y.d)[0]?.v;
  if (voisin) { const [p, q] = [Math.min(f.numero, voisin.numero), Math.max(f.numero, voisin.numero)]; const fache = hacher(p, q, 5070) < BONHEUR.brouille; dire(`${fache ? 'Ils sont brouillés avec' : 'Ils s’entendent avec'} les ${voisin.nom}`, fache ? BONHEUR.querelle : BONHEUR.amis); }
  if (a.barbier && f.metier !== 'barbier' && Math.hypot(a.barbier.x - ici.x, a.barbier.y - ici.y) <= METIERS_VILLAGE.barbier.portee) dire('Le barbier est tout près', METIERS_VILLAGE.barbier.bonheur);
  if (c.dette && a.pas - c.dette.depuis > DETTE.vend * MINUTES_JOUR) dire('Leur dette leur pèse', -5);
  if (c.cadeau !== undefined) dire(c.aime ? 'Ton cadeau était à leur goût' : 'Ton cadeau les a touchés', Math.round(BONHEUR.cadeau * (c.aime ? (c.fois ?? DOUBLE) : 1) * Math.max(0, 1 - (a.pas - c.cadeau) / (BONHEUR.oubli * MINUTES_JOUR))));
  const e = ((a.estime - 50) / 50) * BONHEUR.estime * (f.caractere === 'mefiant' ? 0.5 : 1);
  dire(e > 0 ? 'Ils t’estiment' : 'Ils ne t’estiment pas', Math.round(e));
  // Du vin, dès qu'ils y ont goûté. Le manque ne pèse que sur les maisons aisées, et ne les rend jamais malheureux.
  if (c.vin !== undefined && etat.simulation?.vin) {
    const jours = (a.pas - c.vin) / MINUTES_JOUR;
    if (jours <= VIN_FAMILLES.jours) dire('Ils ont du vin à table', VIN_FAMILLES.bonheur);
    else if (jours <= VIN_FAMILLES.oubli && f.maison && degreDe(valeurMaison(etat, f)) >= VIN_FAMILLES.degre) dire('Le vin manque à leur table', -Math.min(VIN_FAMILLES.bonheur, Math.max(0, BONHEUR.base + l.reduce((s, x) => s + x.points, 0) - VIN_FAMILLES.plancher)));
  }
  return l;
}
export const versOuVa = (l: readonly CauseBonheur[]): number => Math.max(0, Math.min(100, BONHEUR.base + l.reduce((s, c) => s + c.points, 0)));

// ───────────── Un jour, un versement ─────────────

const plus = (a: AnneeFamille, b: Partial<AnneeFamille>): AnneeFamille => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, (v as number) + (b[k as keyof AnneeFamille] ?? 0)])) as unknown as AnneeFamille;
export type Ecriture = Partial<LivreVillage>;
/** Le compte tout neuf d'une famille qui vient de finir sa maison : ce que portait sa charrette. */
export const ouvrirCompte = (f: Famille, pas: number, libre: boolean): { compte: CompteFamille; livre: Ecriture } => {
  const grenier = (nourritureDe(f, pas) + besoinsDe(f)) * COMPTE_FAMILLE.arrivee;
  return { compte: { depuis: pas, grenier, cote: 0, gagne: 0, cuit: 0, repere: grenier, poids: 0, reste: 0, bonheur: 60, triste: 0, faim: 0, toit: 0, colere: 0, an: ANNEE_VIDE, ...(libre && { libre: Number.MAX_SAFE_INTEGER }) }, livre: { apporte: grenier, piecesVenues: f.bourse + (f.terre?.prix ?? 0) - (f.terre?.du ?? 0) } };
};
/** Prend dans le grenier, puis dans ce qui est mis de côté. */
const puiser = (c: { grenier: number; cote: number }, q: number): { grenier: number; cote: number; pris: number } => {
  const a = Math.min(c.grenier, q);
  const b = Math.min(c.cote, q - a);
  return { grenier: c.grenier - a, cote: c.cote - b, pris: a + b };
};
/** Un jour de sa vie, le soir venu : elle a travaillé, mangé, entretenu sa maison. */
export function unJour(f: Famille & { compte: CompteFamille }, a: Alentours, etat: EtatJeu): { f: Famille; livre: Ecriture } {
  const c = f.compte;
  const pres = communsPres(a.communs, f);
  const produit = produitDuJour(f, a, etat);
  const [faim, besoin] = [nourritureDe(f, a.pas), besoinsDe(f)];
  const table = puiser({ grenier: c.grenier + produit, cote: c.cote }, faim);
  const soin = puiser(table, besoin);
  const four = pres.some((x) => x.quoi === 'four' && !enPanne(x.etat));
  const manque = table.pris < faim * 0.99;
  const an = plus(c.an, { produit, mange: table.pris, besoins: soin.pris });
  const neuf: CompteFamille = {
    ...c, grenier: soin.grenier, cote: soin.cote, gagne: c.gagne + produit, cuit: c.cuit + (four ? table.pris / 3 : 0), faim: manque ? c.faim + 1 : 0, toit: soin.pris < besoin * 0.99 ? c.toit + 1 : Math.max(0, c.toit - 2), an,
    colere: avancerColere(c.colere, a.poids, 1, patienceDe(f)),
  };
  const vise = versOuVa(causesBonheur({ ...f, compte: neuf }, a, etat));
  const bonheur = c.bonheur + Math.max(-BONHEUR.pas, Math.min(BONHEUR.pas, vise - c.bonheur));
  const triste = bonheur < BONHEUR.triste ? c.triste + 1 : 0;
  // Un an plus tard, la page tourne.
  const age = Math.floor((a.pas - c.depuis) / MINUTES_JOUR);
  const tourne = age > 0 && age % JOURS_ANNEE === 0;
  return { f: { ...f, compte: { ...neuf, bonheur, triste, ...suiteDe({ ...neuf, bonheur, triste }, a, f), ...(tourne && { avant: an, an: ANNEE_VIDE }) } }, livre: { produit, mange: table.pris, besoins: soin.pris } };
}
/** Ce qu'elle gagne aujourd'hui : rien un jour de repos. */
function produitDuJour(f: Famille, { jour, communs }: Alentours, etat: EtatJeu): number {
  if ((jour + f.numero) % REPOS_TOUS_LES === 0) return 0;
  return (produitDe(f) / COMPTE_FAMILLE.jours) * RECOLTES.part[anneeDe(etat.carte!.graine, jour)] * revenuEnPanne(communsPres(communs, f).filter((x) => enPanne(x.etat)).length);
}
/** Ce qui lui manque pour manger aujourd'hui, une fois son grenier et ses économies vides ; 0 presque toujours. */
export const manqueDuJour = (f: Famille & { compte: CompteFamille }, a: Alentours, etat: EtatJeu): number =>
  Math.max(0, nourritureDe(f, a.pas) - f.compte.grenier - f.compte.cote - produitDuJour(f, a, etat));
/** Jours de vivres qui lui restent. */
export const joursDeVivres = (f: Famille & { compte: CompteFamille }, pas: number): number => (f.compte.grenier + f.compte.cote) / nourritureDe(f, pas);
/** Demander de l'aide, annoncer un départ, ou y renoncer. */
function suiteDe(c: CompteFamille, a: Alentours, f: Famille): Pick<CompteFamille, 'part' | 'demande'> {
  const { pas } = a;
  const reste = preavis(c.colere, a.poids, patienceDe(f));
  const cause: CauseDepart = c.faim > 0 ? 'faim' : c.toit >= TOIT.fuit ? 'toit' : a.poids > 25 ? 'impots' : 'malheur';
  // L'impôt presse plus que le malheur : il fixe le jour. Le malheur, une fois dit, ne s'efface que s'ils vont mieux.
  // Renvoyée, ou partie pour un loyer, elle s'en ira au jour dit : rien ne l'avance ni ne l'efface.
  const part = c.part?.cause === 'renvoi' || c.part?.cause === 'loyer' || (c.part?.cause === 'dette' && c.dette) ? c.part : c.colere >= 1 ? { pas, cause: 'impots' as const } : reste !== null ? { pas: pas + Math.ceil(reste) * MINUTES_JOUR, cause: 'impots' as const }
    : c.part && c.part.cause !== 'impots' && c.triste > 0 ? c.part : c.triste >= BONHEUR.patience ? { pas: pas + BONHEUR.preavis * MINUTES_JOUR, cause } : undefined;
  const d = c.demande;
  const bas = joursDeVivres({ ...f, compte: c }, pas) < AIDE.jours && (c.faim > 0 || c.an.produit < c.an.mange + c.an.besoins + c.an.impots);
  const demande = d && d.ouverte ? { pas: d.pas, ouverte: bas && pas - d.pas < AIDE.attente * MINUTES_JOUR } : bas && (!d || pas - d.pas >= AIDE.ecart * MINUTES_JOUR) ? { pas, ouverte: true } : d;
  return { part, demande };
}

/** Tous les six jours, on fait les comptes, et elle porte ce qu'elle doit : impôts et loyer, puis la part de ce qu'elle achète à crédit. En grain ou en ouvrage, par unités entières ; jamais sur plus que ce qu'elle a. */
export function verser(m: Monde, f: Famille & { compte: CompteFamille }, taux: Taux): { f: Famille; livre: Ecriture } {
  const c = f.compte;
  const v = leverImpots({ revenu: c.gagne, banalites: c.cuit }, taux);
  const dette = f.terre?.du ?? 0;
  const credit = Math.min(dette, f.terre?.part ?? 0, c.gagne * CREDIT.plafond);
  const a = c.grenier + c.cote;
  const du = Math.min(a, c.reste + v.pris + credit);
  const r = ressourceDe(f);
  const prix = coutRessource(r);
  const n = Math.floor(du / prix + 1e-9);
  const { grenier, cote, pris } = puiser(c, n * prix);
  // Les impôts d'abord ; ce qui manque alors se rendra plus tard.
  const rendu = Math.max(0, Math.min(credit, a - c.reste - v.pris));
  // De vraies pièces d'abord, si la bourse suffit à tout ce versement ; sinon, en récolte ou en ouvrage.
  const comptant = Math.floor(du + 1e-9);
  if (comptant > 0 && f.bourse - comptant >= GARDE_PIECES) return payer(m, f, comptant, { du, credit, pris: v.pris, poids: v.poids, a });
  if (n > 0) livrer(m, f, r, n);
  const total = v.pris + rendu;
  const an = plus(c.an, { impots: total > 0 ? (pris * v.pris) / total : 0, rendu: total > 0 ? (pris * rendu) / total : 0 });
  const terre = f.terre && dette > 0 ? (({ du: _du, part: _part, ...t }) => (dette - rendu > 0.01 ? { ...t, du: dette - rendu, part: f.terre!.part! } : t))(f.terre) : f.terre;
  const partage = partager(f, { grenier, cote, repere: c.repere }, m.sim.pas);
  return { f: { ...f, ...(terre && { terre }), compte: { ...c, ...partage, repere: partage.grenier, poids: v.poids, gagne: 0, cuit: 0, reste: du - n * prix, an, ...(n > 0 && { dernier: { pas: m.sim.pas, ressource: r, quantite: n } }) } }, livre: { verse: pris } };
}
/** Le même versement, en pièces : rien ne quitte son grenier. */
function payer(m: Monde, f: Famille & { compte: CompteFamille }, n: number, v: { du: number; credit: number; pris: number; poids: number; a: number }): { f: Famille; livre: Ecriture } {
  const c = f.compte;
  const dette = f.terre?.du ?? 0;
  const rendu = Math.max(0, Math.min(v.credit, v.a - c.reste - v.pris));
  const total = v.pris + rendu;
  m.sim.pieces += n;
  const terre = f.terre && dette > 0 ? (({ du: _du, part: _part, ...t }) => (dette - rendu > 0.01 ? { ...t, du: dette - rendu, part: f.terre!.part! } : t))(f.terre) : f.terre;
  const an = plus(c.an, { impots: total > 0 ? (n * v.pris) / total : 0, rendu: total > 0 ? (n * rendu) / total : 0, depense: n });
  const { grenier, cote } = partager(f, c, m.sim.pas);
  return { f: { ...f, bourse: f.bourse - n, ...(terre && { terre }), compte: { ...c, grenier, cote, repere: grenier, poids: v.poids, gagne: 0, cuit: 0, reste: v.du - n, an, dernier: { pas: m.sim.pas, ressource: ressourceDe(f), quantite: 0, pieces: n } } }, livre: { piecesVersees: n } };
}
/** Ce qui s'est ajouté depuis la dernière fois, une fois tout payé, se partage entre le grenier et la maison. */
function partager(f: Famille, c: Pick<CompteFamille, 'grenier' | 'cote' | 'repere'>, pas: number): { grenier: number; cote: number } {
  const garde = (nourritureDe(f, pas) + besoinsDe(f)) * (f.caractere === 'econome' || f.caractere === 'depensier' ? COMPTE_FAMILLE.garde[f.caractere] : COMPTE_FAMILLE.garde.ordinaire);
  const gain = Math.max(0, Math.min(c.grenier - c.repere, c.grenier - garde)) * COMPTE_FAMILLE.cote;
  return { grenier: c.grenier - gain, cote: c.cote + gain };
}
/** Ce qu'elle a porté la dernière fois : « 7 pains », « 12 pièces ». */
export const direDernier = (d: NonNullable<CompteFamille['dernier']>): string => (d.pieces !== undefined ? `${d.pieces} pièce${d.pieces > 1 ? 's' : ''}` : enClair(d.ressource, d.quantite));
/** Rangé dans la réserve du joueur la plus proche de sa porte qui en veut ; à défaut, posé devant. */
function livrer(m: Monde, f: Famille, r: IdRessource, n: number): void {
  const ou = f.chemins?.['chezToi']?.at(-1) ?? m.sim.personnes.find((p) => p.id === 'joueur') ?? f.sortie;
  noter(m, 'achete', r, n);
  let reste = n;
  // Pas dans les coffres d'une maison à toi où vit une famille.
  const prises = maisonsPrises(m.etat);
  const chez = conteneursDe(m.etat);
  const reserves = m.sim.stocks.filter((s) => (s.genre === 'reserve' && !prises.has(chez.get(s.id)?.maisonId ?? '')) || s.baluchon).map((s) => ({ s, d: Math.hypot(s.x - ou.x, s.y - ou.y) })).filter((x) => x.d < 40).sort((x, y) => x.d - y.d || (x.s.id < y.s.id ? -1 : 1));
  for (const { s } of reserves) {
    const q = Math.min(reste, Math.floor(placePour(m.etat, s, r) + 1e-9));
    if (q > 0) { deposer(m, s, r, q); reste -= q; }
    if (reste <= 0) return;
  }
  poserASol(m, r, reste, ou.x, ou.y);
}
/** Une charrette ne porte pas tout : un grenier plein laisse un reste derrière. Le grain pèse un quart de ce qu'il vaut. */
export const quEmporte = (c: CompteFamille): { emporte: number; laisse: number } => { const tout = c.grenier + c.cote; const emporte = Math.min(tout, CHARGEMENT * 4); return { emporte, laisse: tout - emporte }; };
