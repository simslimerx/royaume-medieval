import { type IdMetier, METIERS } from '../donnees/metiers';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { finitionNeuve, quantiteEnClair } from '../economie';
import { MEUBLES } from '../donnees/meubles';
import { hacher } from '../rendu/alea';
import type { EtatJeu } from '../jeu/contrat';
import { contoursMonde, poseMonde, tailleMeuble } from '../modele';
import { croissanceDe } from '../modele/croissance';
import { distancePolygone } from '../modele/geometrie';
import { maisonsAutour, parIdentifiant } from '../modele/index-spatial';
import { sauvagesPres } from '../modele/monde';
import { rayonGenant } from '../modele/regles';
import { ficheExterieur } from '../donnees/exterieur';
import type { Vec } from '../rendu/contrat';
import type { Alerte } from './alertes';
import { estCouverte, estFait } from './bati';
import { manqueEnTout } from './chantiers';
import type { But } from './chemin';
import type { Contenu, Personne, Priorite } from './contrat';
import { FROIDEUR_FEU, SANTE } from './donnees/besoins';
import { OUVRAGES, OU_TROUVER } from './donnees/chantiers';
import { ID_JOUEUR } from './donnees/depart';
import { ELEVAGE } from './donnees/elevage';
import { ATELIERS, CHALEUR, COMBUSTIBLES, type Combustible, D_OU_VIENT, ENCORE_MAX, IDS_PIERRES, IDS_RECETTES_FOUR, type IdAtelier, type IdPierre, type IdRecetteFour, METIERS_PIERRES, type MotsAtelier, PIERRES, PIERRES_MAX, RECETTES_FOUR, type RecetteFour, SEULS, SURVEILLER } from './donnees/fours';
import { AVEC_ARTICLE } from './donnees/ressources';
import { TRAVAUX } from './donnees/travaux';
import { pointDEau } from './eau';
import { estEau } from './terre';
import { AVANCE } from './donnees/richesse';
import { BABILLARD } from './donnees/vocations';
import { estOffert, niveauObjet } from './richesse';
import type { EtapeFournee, EtatFours, Fournee } from './fours-etat';
import { type Monde, changer, entrees, estVide, froideur, noter, nouvelId, quantite, remplacer, vue } from './monde';
import { assezPartout, lancerCeQuiManque, mainDeLaFournee, triVoulu } from './production';
import { conteneursDe, placePour, poserASol, prendre, horsDesFeux } from './stocks';
import { type ResultatTache, commander } from './taches';
import { matiereTriee } from './roles';
import { type Travail, estInaccessible, sourceDe } from './travaux';
import { gardeEnTout } from './entrepots';
import { entrer } from './garde-manger';
import { aDesRangs, onVendange, vigneTropCourte } from './treilles';
import { SANS_SABLE, pasIci, paysSansSable } from './pays';
import { ouvrirVin } from './vin';
import { atelierFerme } from './atteindre';

/**
 * Meules et fours à minerai : charbon de bois, briques, tuiles, chaux, barres de métal ; et les pierres brutes que l'on dégrossit à terre.
 * LE MODÈLE des ateliers qui transforment. Une fournée passe par trois étapes : on y apporte matière et combustible, puis on l'allume
 * (`charger`) ; elle cuit seule, mais on y passe de temps en temps (`cuire`) ; on l'ouvre et on sort ce qui est cuit (`prete`). Tout le reste
 * est dans les tables de `donnees/fours.ts`.
 *
 * Les ateliers de l'élevage (chapitre 5) suivent le même chemin : la cuve du tanneur dehors, le rouet, l'égouttoir et le moule à chandelles dans
 * une pièce couverte. Sans attente (`cuisson` à 0), l'ouvrage fini donne aussitôt son produit. Qui a le métier les fait marcher sans un ordre (`allerSeuls`).
 *
 * COMPTES. `apporte` est toujours une vraie matière : ce qu'on a mis dedans, puis ce qui est cuit et attend d'être sorti. À l'allumage, tout
 * part (`utilise`, `brule`) ; à la fin de la cuisson, le produit naît (`fabrique`). Entre les deux, il n'y a rien à compter.
 *
 * Le reste du jeu n'appelle ce fichier que si `simulation.fours` est là. Travaux : clés « d:four/… » ; `id` est ce qui suit la barre, une
 * fournée ou `TRI`. Ce que l'écran voit : `facades/fours.ts`.
 */

const TRI = 'tri';
const PETIT = 1e-6;
const etat = (m: Monde): EtatFours => m.sim.fours!;
const ecrire = (m: Monde, e: Partial<EtatFours>): void => void (m.sim.fours = { ...etat(m), ...e });
const CLE = 'd:four/';
const cleDe = (id: string): string => CLE + id;
const idDe = (t: Pick<Travail, 'cle'>): string => t.cle.slice('d:four/'.length);
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const recetteDe = (id: string): RecetteFour | undefined => (Object.hasOwn(RECETTES_FOUR, id) ? RECETTES_FOUR[id as IdRecetteFour] : undefined);
const estAtelier = (type: string): type is IdAtelier => Object.hasOwn(ATELIERS, type);
const estCombustible = (r: IdRessource): r is Combustible => Object.hasOwn(CHALEUR, r);
const fourneeDe = (m: Monde, id: string): Fournee | undefined => etat(m).fournees.find((f) => f.id === id);
/** L'atelier posé, dehors ou dans une maison, dans le monde. `rayon` : ce qu'il prend au sol, autour de son centre. */
export interface Pose extends Vec { readonly id: string; readonly type: string; readonly rayon: number; readonly angle?: number; readonly maisonId?: string | null }
/** L'objet posé où elle se fait ; absent : enlevé, ou pas encore démoli. */
function objetDe(m: Monde, objetId: string): Pose | undefined {
  const e = m.etat.exterieurs.find((x) => x.id === objetId);
  if (e) return { id: e.id, type: e.type, x: e.x, y: e.y, rayon: rayonGenant(e), angle: e.angle };
  const f = m.etat.meubles.find((x) => x.id === objetId);
  if (!f) return undefined;
  const { x, y } = poseMonde(m.etat, f);
  const t = tailleMeuble(f);
  return { id: f.id, type: f.type, x, y, rayon: Math.hypot(t.l, t.h) / 2, maisonId: f.maisonId };
}
const changerFournee = (m: Monde, f: Fournee): void => ecrire(m, { fournees: etat(m).fournees.map((x) => (x.id === f.id ? f : x)) });

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés. */
export const activerFours = (recu: EtatJeu): ResultatTache =>
  recu.simulation?.fours ? { ok: true, etat: recu } : commander(recu, (m) => {
    if (m.sim.seulement) return { raison: 'On ne bâtit pas encore ici : rien à cuire pour le moment.' };
    m.sim.fours = { fournees: [] };
    return undefined;
  });

// ───────────── Le combustible ─────────────

/** Ce qu'on a en réserve ou à terre, sans le bois déjà près d'un feu. */
const enReserve = (m: Monde, r: IdRessource): number => horsDesFeux(m, r);
const chaleurDe = (c: Contenu): number => COMBUSTIBLES.reduce((s, r) => s + quantite(c, r) * CHALEUR[r], 0);
/** De quoi chauffer autant avec ce qu'on a : le charbon de bois d'abord, puis celui de la mine, par paniers entiers. Null : il n'y en a pas assez. Sert aussi à la forge (`outils.ts`). */
export function combustiblePour(m: Monde, chaleur: number): Contenu | null {
  let reste = chaleur;
  let res: Contenu = {};
  for (const r of COMBUSTIBLES) {
    const n = Math.min(enReserve(m, r), Math.ceil(reste / CHALEUR[r] - PETIT));
    if (n <= PETIT) continue;
    res = changer(res, r, n);
    reste -= n * CHALEUR[r];
  }
  return reste > PETIT ? null : res;
}
const direCombustible = (chaleur: number): string =>
  `${quantiteEnClair('charbon_bois', Math.ceil(chaleur / CHALEUR.charbon_bois - PETIT))}, ou ${quantiteEnClair('charbon', Math.ceil(chaleur / CHALEUR.charbon - PETIT))} de la mine`;

// ───────────── Le métier ─────────────

const sait = (p: Personne, metiers: RecetteFour['metiers']): boolean => metiers.some((x) => p.metiers[x] !== undefined);
const siens = (m: Monde): Personne[] => m.sim.personnes.filter((p) => p.statut !== 'libre');
const auTravail = (m: Monde, cle: string): Personne | undefined => m.sim.personnes.find((p) => p.activite.cle === cle && p.activite.genre === 'travailler');
/** Le métier sous lequel l'ouvrage se compte : celui de qui y est, sinon de qui pourrait venir. Qui n'en sait rien va plus lentement, et n'y apprend pas le métier (`gens.ts`). */
function metierPour(m: Monde, cle: string, metiers: RecetteFour['metiers']): Pick<Travail, 'metier'> {
  const la = auTravail(m, cle);
  return { metier: metiers.find((x) => (la ? [la] : siens(m)).some((p) => p.metiers[x] !== undefined)) ?? metiers[0]! };
}
const nommer = (metiers: RecetteFour['metiers']): string => metiers.map((x) => `un ${METIERS[x].nom}`).join(' ou ');
/**
 * L'aide d'un métier sur le rendement, en plus de ne rien casser. 1 : rien de plus, et c'est voulu. Le charbonnier, le tuilier et le chaufournier
 * tirent déjà un quart de plus qu'un joueur seul, car eux ne perdent rien (`casse`) : 26 paniers au lieu de 20. L'ajouter ici le compterait deux
 * fois. Le fondeur, lui, est seul à savoir allumer le grand four. L'aide sur la vitesse passe par `aideDuMetier` (`gens.ts`), comme pour tout ouvrage.
 */
const gainDuMetier = (_m: Monde, _r: RecetteFour, _f: Fournee): number => 1;

// ───────────── La fournée ─────────────

const heuresAuFeu = (m: Monde, f: Fournee): number => (m.sim.pas - (f.allume ?? m.sim.pas)) / 60;
const entreVisites = (r: RecetteFour): number => r.cuisson / (r.visites + 1);
/** Visites déjà dues. */
const visitesDues = (m: Monde, r: RecetteFour, f: Fournee): number => Math.min(r.visites, Math.floor(heuresAuFeu(m, f) / entreVisites(r) + PETIT));
const visitesFaites = (r: RecetteFour, f: Fournee): number => (r.visites ? Math.min(r.visites, f.fait / r.visite) : 0);
/** Ce qui en sortira : entier, et jamais rien du tout. */
function sortie(m: Monde, r: RecetteFour, f: Fournee): number {
  const oubli = r.visites ? 1 - visitesFaites(r, f) / r.visites : 0;
  const q = r.produit.quantite * (f.main === undefined ? 1 - r.casse : 1) * (1 - SURVEILLER.perte * oubli) * gainDuMetier(m, r, f);
  const pas = r.pas ?? 1;
  return Math.max(1, Math.round((Math.floor(q / pas + PETIT) * pas) * 100) / 100);
}
/** Ce qu'il reste à y mettre : matière par matière, puis la chaleur. */
export const resteAMettre = (r: RecetteFour, f: Fournee): [IdRessource, number][] => entrees(r.materiaux).map(([x, q]): [IdRessource, number] => [x, q - quantite(f.apporte, x)]).filter(([, q]) => q > PETIT);
const resteAChauffer = (r: RecetteFour, f: Fournee): number => Math.max(0, r.chaleur - chaleurDe(f.apporte));
const estPleine = (r: RecetteFour, f: Fournee): boolean => !resteAMettre(r, f).length && resteAChauffer(r, f) <= PETIT;

/** L'hiver, les dernières bûches sont pour le feu de la maison, sauf mise en priorité. */
const boisGarde = (m: Monde, f: Fournee): boolean => f.priorite < 3 && froideur(m) >= FROIDEUR_FEU && m.sim.stocks.some((s) => s.genre === 'foyer') && enReserve(m, 'bois') < OUVRAGES.boisDuFeu;
/** La prochaine chose à y porter que l'on a quelque part. */
function aPorter(m: Monde, r: RecetteFour, f: Fournee, ou: Vec): Travail['transport'] | undefined {
  const voulus: IdRessource[] = [...resteAMettre(r, f).map(([x]) => x), ...(resteAChauffer(r, f) > PETIT ? COMBUSTIBLES : [])];
  for (const ressource of voulus) {
    if (ressource === 'bois' && boisGarde(m, f)) continue;
    // D'abord ce que personne ne garde. Le reste, seulement si c'est le joueur qui a lancé la fournée.
    const de = sourceDe(m, ressource, ou, undefined, true) ?? (f.auto || f.seule ? null : sourceDe(m, ressource, ou));
    if (de) return { ressource, de: de.id, vers: f.id };
  }
  return undefined;
}

/** Ce que les fournées lancées attendent encore, matière et combustible : les transporteurs le laissent à côté (`ramassage.ts`). Du combustible, la première sorte que l'on a. */
export function attentesDesFours(m: Monde): { id: string; x: number; y: number; manque: [IdRessource, number][] }[] {
  if (!m.sim.fours) return [];
  return etat(m).fournees.flatMap((f) => {
    const r = f.etape === 'charger' ? recetteDe(f.recette) : undefined;
    const e = r && objetDe(m, f.objetId);
    if (!r || !e) return [];
    const chaleur = resteAChauffer(r, f);
    const feu = chaleur > PETIT ? COMBUSTIBLES.find((x) => enReserve(m, x) > PETIT) : undefined;
    return [{ id: f.id, x: e.x, y: e.y, manque: [...resteAMettre(r, f), ...(feu ? [[feu, Math.ceil(chaleur / CHALEUR[feu] - PETIT)] as [IdRessource, number]] : [])] }];
  });
}

/** Ce qu'elle contient revient à terre, entier. Au feu, il n'y a plus rien à rendre. */
function vider(m: Monde, f: Fournee, ou: Vec): void {
  const culture = f.etape === 'prete' ? recetteDe(f.recette)?.culture : undefined;
  for (const [r, q] of entrees(f.apporte)) {
    poserASol(m, r, q, ou.x, ou.y);
    // Les herbes d'une serre : à terre, le garde-manger sait que c'en est.
    if (culture) entrer(m, culture, r, q);
  }
  ecrire(m, { fournees: etat(m).fournees.filter((x) => x.id !== f.id) });
}
const encoreUne = (m: Monde, f: Fournee): void => {
  if (f.encore) ecrire(m, { fournees: [...etat(m).fournees, { id: nouvelId(m, 'fournee'), objetId: f.objetId, recette: f.recette, etape: 'charger', priorite: f.priorite, apporte: {}, fait: 0, ...(f.encore > 1 && { encore: f.encore - 1 }) }] });
};
/** Le monde a changé (`accorder`, `temps.ts`) : un four enlevé rend ce qu'on y avait apporté. Tant que le joueur peut encore changer d'avis, rien ne bouge. */
export function accorderFours(m: Monde): void {
  for (const f of etat(m).fournees) {
    const e = objetDe(m, f.objetId);
    if (e && recetteDe(f.recette)?.atelier === e.type) continue;
    if (!e && m.sim.faits?.some((x) => x.id === f.objetId)) continue;
    vider(m, f, e ?? m.origine.faits?.find((x) => x.id === f.objetId) ?? m.sim.personnes[0]!);
  }
}
/** Une fois par heure de jeu (`temps.ts`) : ce qui cuit sans personne. */
export function tenirFours(m: Monde): void {
  accorderFours(m);
  allerSeuls(m, lancerCeQuiManque(m));
  for (const f of etat(m).fournees) {
    const r = recetteDe(f.recette);
    if (!r || f.etape !== 'cuire') continue;
    const passe = heuresAuFeu(m, f) - r.cuisson;
    if (passe < -PETIT || (visitesFaites(r, f) < r.visites - PETIT && passe < SURVEILLER.sursis - PETIT)) continue;
    const q = sortie(m, r, f);
    noter(m, 'fabrique', r.produit.ressource, q);
    // Le premier vin du pays : à partir de là, on y prend goût.
    if (r.produit.ressource === 'vin') ouvrirVin(m);
    const { allume: _allume, ...reste } = f;
    changerFournee(m, { ...reste, etape: 'prete', fait: 0, apporte: { [r.produit.ressource]: q } });
  }
}

// ───────────── Sans un ordre ─────────────

/** Un ouvrier de ce métier est-il à la solde du joueur ? C'est lui qui fait marcher l'atelier ; le personnage du joueur, lui, attend qu'on le lui dise. */
const tenuPar = (m: Monde, r: RecetteFour): boolean => m.sim.personnes.some((p) => p.statut === 'solde' && r.metiers.includes(p.vocation) && p.metiers[p.vocation] !== undefined);
/**
 * Un FROMAGER à la solde, un égouttoir libre ou qui attend son lait : ce qu'il lui en faut encore est mis de côté d'abord, et les gens boivent le reste. Sans cela, le lait se
 * buvait avant que six seaux soient réunis. Un éleveur, qui sait aussi le faire, ne met rien de côté.
 */
const fromagerLa = (m: Monde): boolean => m.sim.personnes.some((p) => p.statut === 'solde' && p.vocation === 'fromager' && p.metiers.fromager !== undefined);
export function laitDeCote(m: Monde): number {
  if (!m.sim.fours || !fromagerLa(m)) return 0;
  const r: RecetteFour = RECETTES_FOUR.fromage;
  const l = etat(m).fournees.filter((f) => f.recette === 'fromage' && f.etape === 'charger');
  if (l.length) return l.reduce((n, f) => n + Math.max(0, quantite(r.materiaux, 'lait') - quantite(f.apporte, 'lait')), 0);
  return ateliersPoses(m).some((e) => e.type === r.atelier && !etat(m).arretes?.includes(e.id) && !refusDeLancer(m, e, r)) ? quantite(r.materiaux, 'lait') : 0;
}
/** Seaux de lait que cette personne peut boire : ce que le fromager n'a pas mis de côté. À bout de faim, tout. */
export const partDuLait = (m: Monde, p: Personne): number => { const n = p.besoins.faim >= SANTE.bout ? 0 : laitDeCote(m); return n ? Math.max(0, horsDesFeux(m, 'lait') - n) : Infinity; };
export const sansLait = (c: Contenu, part: number): Contenu => { const q = quantite(c, 'lait'); return q > part ? changer(c, 'lait', part - q) : c; };
/** Seaux que donnent les bêtes du pays par jour, en cette saison. */
const laitParJour = (m: Monde): number => (m.sim.elevage?.enclos ?? []).reduce((n, e) => n + e.troupes.reduce((k, t) => { const d = ELEVAGE[t.espece].parJour; return k + (d?.ressource === 'lait' && t.malade === undefined ? t.adultes * d.quantite[m.climat.saison] : 0); }, 0), 0);
/** Il n'y a qu'à attendre : le fromager remplit son égouttoir à mesure que les bêtes donnent. Ce n'est pas un travail arrêté (`bloques`). */
export function attendSonLait(m: Monde, cle: string): boolean {
  const f = cle.startsWith(CLE) ? fourneeDe(m, cle.slice(CLE.length)) : undefined;
  return f?.recette === 'fromage' && f.etape === 'charger' && fromagerLa(m) && laitParJour(m) > PETIT;
}
/** De même au pressoir : le raisin y attend la vendange suivante, d'une année à l'autre s'il le faut. */
export function attendSaVendange(m: Monde, cle: string): boolean {
  const f = cle.startsWith(CLE) ? fourneeDe(m, cle.slice(CLE.length)) : undefined;
  return f?.recette === 'vin' && f.etape === 'charger' && !estPleine(RECETTES_FOUR.vin, f) && aDesRangs(m);
}
/** Ce qui manque au pressoir, et d'où cela viendra. */
function phraseRaisin(m: Monde, f: Fournee, manque: number): string {
  const n = Math.ceil(manque - PETIT);
  const court = vigneTropCourte(m.etat);
  return `${quantite(f.apporte, 'raisin') > PETIT ? `Le raisin attend dans ton pressoir, sans se perdre : il en manque encore ${quantiteEnClair('raisin', n)}, que la prochaine vendange apportera.` : `Il manque ${quantiteEnClair('raisin', n)} : la prochaine vendange ${n > 1 ? 'les ' : 'l’'}apportera.`}${court ? ` ${court}` : ''}`;
}
/** Pourquoi le fromager n'a pas encore commencé, avec ce que donnent les bêtes. */
function phraseLait(m: Monde, manque: number): string {
  const n = laitParJour(m);
  const donne = n > PETIT ? `Tes bêtes en donnent ${n < 1 ? 'moins d’un' : `environ ${Math.round(n)}`} par jour.` : m.sim.elevage?.enclos.some((e) => e.troupes.some((t) => ELEVAGE[t.espece].parJour?.ressource === 'lait')) ? 'Tes bêtes n’en donnent pas en ce moment.' : 'Il te faut une vache ou des chèvres.';
  return `Ton fromager met le lait de côté : il en manque encore ${quantiteEnClair('lait', Math.ceil(manque - PETIT))}. ${donne}`;
}
/** Le moment où la main compte : c'est à lui de s'y mettre, et personne ne perd de la matière à sa place. Sauf si le joueur a dit à quelqu'un de s'en occuper. */
function reserve(m: Monde, r: RecetteFour, cle: string, f: Fournee): Pick<Travail, 'pour'> {
  if (f.auto && !m.sim.personnes.some((p) => p.ordres.some((o) => o.cle === cle))) { const qui = auTravail(m, cle)?.id ?? mainDeLaFournee(m, f); return qui === undefined ? {} : { pour: qui }; }
  if (!ATELIERS[r.atelier].seul || m.sim.personnes.some((p) => p.ordres.some((o) => o.cle === cle))) return {};
  const l = m.sim.personnes.filter((p) => p.statut === 'solde' && r.metiers.includes(p.vocation) && p.metiers[p.vocation] !== undefined);
  const qui = l.find((p) => p.activite.cle === cle) ?? l.sort((a, b) => Math.max(...r.metiers.map((x) => b.metiers[x] ?? 0)) - Math.max(...r.metiers.map((x) => a.metiers[x] ?? 0)))[0];
  return qui ? { pour: qui.id } : {};
}
/** Ce qu'il reste à brûler une fois servis les chantiers (`voulus`), ce que le joueur garde et les fournées déjà lancées. */
const chaleurLibre = (m: Monde, voulus: Contenu, clos: (objetId: string) => boolean): number =>
  COMBUSTIBLES.reduce((s, x) => s + Math.max(0, enReserve(m, x) - quantite(voulus, x) - gardeEnTout(m, x)) * CHALEUR[x], 0)
  - etat(m).fournees.reduce((s, f) => { const q = f.etape === 'charger' && !clos(f.objetId) ? recetteDe(f.recette) : undefined; return s + (q ? resteAChauffer(q, f) : 0); }, 0);
/** Un atelier libre, quelqu'un du métier, et de quoi faire un tour entier : il s'y met. Il laisse toujours ce que les chantiers attendent, et de quoi faire encore un meuble (`SEULS`). */
function allerSeuls(m: Monde, retenu: Contenu): void {
  const [des, a] = SEULS.heures;
  if (m.heure < des || m.heure > a) return;
  const poses = ateliersPoses(m);
  const libres = poses.filter((e) => ATELIERS[e.type as IdAtelier].seul && !etat(m).arretes?.includes(e.id) && !etat(m).fournees.some((f) => f.objetId === e.id) && estFait(m.etat, e.id));
  if (!libres.length) return;
  let voulus: Contenu | undefined;
  // Un atelier que personne ne rejoint (`atteindre.ts`) ne retient rien pour lui, et n'en prive pas un autre où l'on va.
  const fermes = new Map<string, boolean>();
  const clos = (id: string): boolean => {
    let r = fermes.get(id);
    if (r === undefined) { const e = poses.find((x) => x.id === id); fermes.set(id, (r = !!e && atelierFerme(m, e) !== null)); }
    return r;
  };
  for (const e of libres) for (const id of IDS_RECETTES_FOUR) {
    const r: RecetteFour = RECETTES_FOUR[id];
    if (r.atelier !== e.type || r.surOrdre || r.jamaisSeule || !(tenuPar(m, r) || (id === 'vin' && onVendange(m))) || refusDeLancer(m, e, r) || assezPartout(m, r.produit.ressource)) continue;
    // Ce que les quantités à garder demanderont encore n'est pas à lui non plus.
    voulus ??= entrees(retenu).reduce((c, [x, q]) => changer(c, x, q), Object.fromEntries(manqueEnTout(vue(m)).map((x) => [x.ressource, x.voulu])) as Contenu);
    // Ce qu'un autre atelier attend déjà n'est plus libre non plus.
    const promis = (x: IdRessource): number => etat(m).fournees.reduce((s, f) => { const q = recetteDe(f.recette); return s + (q && f.etape === 'charger' && !clos(f.objetId) ? Math.max(0, quantite(q.materiaux, x) - quantite(f.apporte, x)) : 0); }, 0);
    // Le fromager commence avec le premier seau : dans l'égouttoir, le lait attend les autres sans se perdre.
    const peu = id === 'fromage' && fromagerLa(m) && enReserve(m, 'lait') - promis('lait') - quantite(voulus!, 'lait') - gardeEnTout(m, 'lait') >= SEULS.lait;
    // Au pressoir aussi, dès le premier panier : à terre, le raisin d'un petit rang se perdrait avant de faire une cuvée. Sans vigneron, c'est celui qui vendange qui commence.
    const grappes = id === 'vin' && enReserve(m, 'raisin') - promis('raisin') - quantite(voulus!, 'raisin') - gardeEnTout(m, 'raisin') >= SEULS.raisin;
    if (!peu && !grappes && entrees(r.materiaux).some(([x, q]) => enReserve(m, x) - q - promis(x) < Math.max(quantite(SEULS.garde, x), quantite(r.garde ?? {}, x), quantite(voulus!, x) + gardeEnTout(m, x)) - PETIT)) continue;
    // Le charbon aussi doit être là en entier, sans toucher à ce qu'attendent les autres feux, les chantiers et ce que le joueur garde.
    if (r.chaleur && chaleurLibre(m, voulus!, clos) < r.chaleur - PETIT) continue;
    // Le seul de sa sorte commence quand même : c'est ainsi que l'alerte dit ce qui le ferme.
    if (clos(e.id) && poses.some((x) => x.id !== e.id && x.type === e.type && estFait(m.etat, x.id) && !clos(x.id))) break;
    ecrire(m, { fournees: [...etat(m).fournees, { id: nouvelId(m, 'fournee'), objetId: e.id, recette: id, etape: 'charger', priorite: 2, apporte: {}, fait: 0, ...(entrees(r.materiaux).some(([x]) => gardeEnTout(m, x)) && { seule: true as const }) }] });
    break;
  }
}

// ───────────── Dégrossir les pierres ─────────────

/** La première pierre dont on n'a pas assez, et de quoi la faire. */
const pierreVoulue = (m: Monde): IdPierre | undefined => {
  const voulus = etat(m).tri?.voulus ?? {};
  return IDS_PIERRES.find((p) => (enReserve(m, p) < quantite(voulus, p) - PETIT || triVoulu(m, p)) && enReserve(m, PIERRES[p].brute) >= PIERRES[p].nombre - PETIT);
};
function travailTri(m: Monde): Travail | null {
  const pierre = pierreVoulue(m);
  if (!pierre) return null;
  const { brute, heures } = PIERRES[pierre];
  // Là où il y en a le plus.
  const s = m.sim.stocks.filter((x) => x.genre !== 'foyer').sort((a, b) => quantite(b.contenu, brute) - quantite(a.contenu, brute))[0]!;
  return { cle: cleDe(TRI), genre: 'trier', priorite: 2, x: s.x, y: s.y, portee: 1.8, heures, fait: Math.min(etat(m).tri?.fait ?? 0, heures), ...(enReserve(m, pierre) >= quantite(etat(m).tri?.voulus ?? {}, pierre) - PETIT && { fabrique: true as const }), ensemble: TRAVAUX.trier.ensemble, ...metierPour(m, cleDe(TRI), METIERS_PIERRES), ...(s.etage !== undefined && { etage: s.etage }) };
}
function degrossir(m: Monde, t: Travail, heures: number): boolean {
  const pierre = pierreVoulue(m);
  const { tri = { voulus: {}, fait: 0 } } = etat(m);
  if (!pierre) return true;
  const fait = t.fait + heures;
  if (fait < t.heures) return ecrire(m, { tri: { ...tri, fait } }), false;
  const { brute, nombre } = PIERRES[pierre];
  consommer(m, brute, nombre);
  noter(m, 'utilise', brute, nombre);
  noter(m, 'fabrique', pierre, 1);
  poserASol(m, pierre, 1, t.x, t.y);
  if (estVide(tri.voulus)) { const { tri: _tri, ...reste } = etat(m); m.sim.fours = reste; }
  else ecrire(m, { tri: { ...tri, fait: 0 } });
  return true;
}
function consommer(m: Monde, r: IdRessource, q: number): void {
  let reste = q;
  for (const s of [...m.sim.stocks]) {
    const n = s.genre === 'foyer' ? 0 : Math.min(reste, quantite(s.contenu, r));
    if (n > 0) prendre(m, s, r, n);
    reste -= Math.max(0, n);
  }
}

// ───────────── Le travail ─────────────

/** La matière déjà triée à côté : on charge plus vite. Le minerai au parc, l'argile et le sable au tas de sable et d'argile, la pierre au tas de pierres. */
const trie = (m: Monde, r: RecetteFour, e: Pose): number => {
  const [x] = entrees(r.materiaux)[0]!;
  return x.startsWith('minerai_') ? matiereTriee(m, 'parc_minerai', e) : x === 'argile' || x === 'sable' ? matiereTriee(m, 'tas_sable', e) : x === 'marbre' || x === 'calcaire' ? matiereTriee(m, 'tas_pierres', e) : 0;
};

/** Où l'on se tient pour y travailler, et pour y déposer. */
export const poste = (e: Pose): But => ({ x: e.x, y: e.y, portee: e.rayon + 0.95 });
/** Le geste : celui du four, ou celui de l'atelier. */
const gesteDe = (r: RecetteFour): 'fondre' | 'ouvrager' => (ATELIERS[r.atelier].mots ? 'ouvrager' : 'fondre');
/** Charger, allumer, surveiller, sortir, dégrossir… dans leur état du moment ; null : plus rien à y faire. */
export function travailFour(m: Monde, id: string): Travail | null {
  if (id === TRI) return travailTri(m);
  const f = fourneeDe(m, id);
  const r = f && recetteDe(f.recette);
  const e = f && objetDe(m, f.objetId);
  if (!f || !r || !e || !estFait(m.etat, e.id)) return null;
  const cle = cleDe(id);
  const base = { cle, priorite: f.priorite, ...poste(e), ...(f.auto && { fabrique: true as const }) };
  if (f.etape === 'charger' && !estPleine(r, f)) {
    const transport = aPorter(m, r, f, e);
    return { ...base, genre: 'apporter_materiaux', heures: 0, fait: 0, ensemble: TRAVAUX.apporter_materiaux.ensemble, ...(transport && { transport }) };
  }
  const heures = f.etape === 'charger' ? r.ouvrage * (1 - trie(m, r, e)) : f.etape === 'cuire' ? visitesDues(m, r, f) * r.visite : r.sortir;
  if (f.etape === 'cuire' && f.fait >= heures - PETIT) return null;
  // Un feu n'attend pas.
  return { ...base, genre: gesteDe(r), heures, fait: f.fait, ensemble: TRAVAUX[gesteDe(r)].ensemble, ...metierPour(m, cle, r.metiers), ...(f.etape === 'charger' && reserve(m, r, cle, f)), ...(f.etape === 'cuire' && { presse: true as const }) };
}
/** Tous ceux du moment, y compris ceux qui sont bloqués. */
export const travauxFours = (m: Monde): Travail[] => [...etat(m).fournees.map((f) => f.id), ...(etat(m).tri || pierreVoulue(m) ? [TRI] : [])].flatMap((id) => travailFour(m, id) ?? []);

/** Ajoute des heures d'ouvrage. Vrai : fini, ou plus moyen d'avancer. */
export function ouvrerFour(m: Monde, t: Travail, heures: number, _soin: number): boolean {
  const id = idDe(t);
  if (id === TRI) return degrossir(m, t, heures);
  const f = fourneeDe(m, id);
  const r = f && recetteDe(f.recette);
  const e = f && objetDe(m, f.objetId);
  if (!f || !r || !e || t.genre !== gesteDe(r)) return true;
  const qui = auTravail(m, t.cle);
  const duMetier = qui && sait(qui, r.metiers);
  const fait = Math.min(t.heures, f.fait + heures);
  const fini = fait >= t.heures - PETIT;
  if (!fini || f.etape === 'cuire') return changerFournee(m, { ...f, fait }), fini;
  if (f.etape === 'prete') {
    vider(m, f, e);
    encoreUne(m, f);
    return true;
  }
  if (!estPleine(r, f)) return true;
  // On allume : tout ce qui est dedans part.
  for (const [x, q] of entrees(f.apporte)) noter(m, estCombustible(x) ? 'brule' : 'utilise', x, q);
  const main = duMetier ? Math.max(...r.metiers.map((x) => qui.metiers[x] ?? 0)) : undefined;
  if (!r.cuisson) {
    // Rien à attendre : la matière est devenue l'ouvrage.
    const q = sortie(m, r, { ...f, ...(main !== undefined && { main }) });
    if (r.meuble) {
      changerFournee(m, { ...f, apporte: {} });
      vider(m, fourneeDe(m, f.id)!, e);
      rangerNeuf(m, r.meuble, e, qui?.metiers[r.metiers[0]!] ?? 0.7);
      encoreUne(m, f);
      return true;
    }
    noter(m, 'fabrique', r.produit.ressource, q);
    vider(m, { ...f, apporte: { [r.produit.ressource]: q } }, e);
    encoreUne(m, f);
    return true;
  }
  changerFournee(m, { ...f, etape: 'cuire', apporte: {}, fait: 0, allume: m.sim.pas, ...(main !== undefined && { main }) });
  return true;
}

/** Un meuble sorti d'un atelier de la maison : il attend sous ce toit, parmi les meubles en réserve. */
function rangerNeuf(m: Monde, type: string, e: Pose, qualite: number): void {
  m.sim.ranges = [...(m.sim.ranges ?? []), { id: nouvelId(m, 'occasion'), type, modele: Math.floor(hacher(m.etat.carte!.graine, m.sim.pas, 0, 6501) * MEUBLES[type]!.modeles.length), graine: Math.floor(hacher(m.etat.carte!.graine, m.sim.pas, 1, 6501) * 1e6), finition: finitionNeuve(type), qualite: Math.max(0.5, Math.min(1, qualite)), maisonId: e.maisonId!, depuis: m.sim.pas }];
}
/** Ce que donnent les bêtes, dès qu'on a un enclos. */
const DES_BETES: Readonly<Partial<Record<IdRessource, string>>> = {
  plumes: 'les oies en donnent chaque été, et le marchand en apporte de temps en temps', laine: 'les moutons en donnent au printemps, et le marchand en apporte de temps en temps',
  cire: 'les ruches en donnent à la fin de l’été, et le marchand en apporte de temps en temps',
  lait: 'les vaches et les chèvres en donnent chaque jour', suif: 'un cochon, un mouton ou une vache en donne chez le boucher', peaux: 'une bête en donne chez le boucher, et les collets aussi',
};
const desBetes = (sim: unknown, r: IdRessource): boolean => { const l = (sim as { elevage?: { enclos: readonly unknown[]; ruches?: readonly unknown[] } } | undefined)?.elevage; return !!(r === 'cire' ? l?.ruches : l?.enclos)?.length; };
/** Où trouver ce qui manque, après deux points. Ce qui se cuit ou se fond ne se dit que si les fours sont allumés. */
export const ouTrouver = (etat: { readonly carte?: EtatJeu['carte']; readonly simulation?: { readonly fours?: unknown } }, r: IdRessource): string | undefined => pasIci(etat, r) ?? (desBetes(etat.simulation, r) ? DES_BETES[r] : undefined) ?? OU_TROUVER[r] ?? (etat.simulation?.fours ? D_OU_VIENT[r] : undefined);
/** Ces métiers ne sont pas de ceux des journaliers à tour de rôle : sans avis au babillard, ils peuvent mettre des années à se présenter. On le dit, sans rien changer à qui vient. */
const RARES: Partial<Record<IdAtelier, IdMetier>> = { pupitre_copiste: 'copiste', etabli_orfevre: 'orfevre', table_couture: 'tailleur' };
const sansAvis = (m: Monde): boolean => !!m.sim.visiteurs && !m.sim.avis?.some((a) => a.etat === 'affiche');
const clouer = (m: Monde): string => (m.etat.exterieurs.some((x) => x.type === BABILLARD.type && estFait(m.etat, x.id)) ? 'cloue un avis au babillard' : 'pose un babillard et cloues-y un avis');
/** « Cloue un avis au babillard pour faire venir un copiste. » ; null : on en a un, ou un avis est déjà là. */
const conseilArtisan = (m: Monde, type: IdAtelier): string | null => {
  const metier = RARES[type];
  return metier && sansAvis(m) && !siens(m).some((p) => sait(p, [metier])) ? `${majuscule(clouer(m))} pour faire venir un ${METIERS[metier].nom}.` : null;
};
/** Personne ici ne sait l'allumer ; null : si. */
const fauteDeMetier = (m: Monde, r: RecetteFour, sauf?: string): string | null =>
  r.metierObligatoire && !siens(m).some((p) => (sauf === undefined || p.id === sauf) && sait(p, r.metiers)) ? `Il faut ${nommer(r.metiers)} pour ${ATELIERS[r.atelier].mots ? 'cet ouvrage' : 'allumer ce four'} : ${RARES[r.atelier] && sansAvis(m) ? `${clouer(m)} pour en faire venir un` : 'engage-en un'}, ou prends une leçon.` : null;
/** La première chose qu'on ne trouve nulle part. */
function phraseManque(m: Monde, r: RecetteFour, f: Fournee): string {
  const [matiere] = resteAMettre(r, f);
  if (matiere) {
    const [x, q] = matiere;
    if (x === 'lait' && f.recette === 'fromage' && fromagerLa(m)) return phraseLait(m, q);
    if (x === 'raisin' && aDesRangs(m)) return phraseRaisin(m, f, q);
    if (x === 'bois' && enReserve(m, x) > PETIT && boisGarde(m, f)) return 'Le bois qui reste est gardé pour ton feu : abats un arbre, ou mets cette fournée en priorité.';
    const ou = ATELIERS[r.atelier].mots ? ouTrouver(m.etat, x) : (pasIci(m.etat, x) ?? D_OU_VIENT[x] ?? OU_TROUVER[x]);
    return `Il manque ${quantiteEnClair(x, Math.ceil(q - PETIT))} pour ${ATELIERS[r.atelier].mots ? ATELIERS[r.atelier].ton : 'cette fournée'}${ou ? ` : ${ou}` : ''}.`;
  }
  return `Plus de charbon pour ${ATELIERS[r.atelier].ton} : il faut encore ${direCombustible(resteAChauffer(r, f))}. Une meule à charbon en fait avec du bois.`;
}
/**
 * PAS DE PRESSAGE SANS TONNEAU (décision du créateur) : ce qu'il reste de place pour le vin dans les rangements qui le prennent, une fois rentré celui qui
 * traîne, que l'on porte, ou qui se fait déjà. Le sac du départ ne compte pas.
 */
export function placeDuVin(m: Monde, sauf?: string): number {
  const libre = m.sim.stocks.reduce((s, x) => s + (x.genre === 'reserve' && !x.baluchon && !estInaccessible(m, x.id) ? placePour(m.etat, x, 'vin') : 0), 0);
  const dehors = m.sim.stocks.reduce((s, x) => s + (x.genre === 'sol' ? quantite(x.contenu, 'vin') : 0), 0) + m.sim.personnes.reduce((s, p) => s + (p.statut === 'libre' ? 0 : quantite(p.porte, 'vin')), 0);
  const promis = etat(m).fournees.reduce((s, f) => { const r = f.id !== sauf && (f.etape !== 'charger' || f.fait > 0) ? recetteDe(f.recette) : undefined; return s + (r?.produit.ressource === 'vin' ? (f.etape === 'prete' ? quantite(f.apporte, 'vin') : attendue(m, r, f)) : 0); }, 0);
  return libre - dehors - promis;
}
/** Le raisin attend dans le pressoir, le vin dans la cuve : ni l'un ni l'autre ne s'y perd. */
function fauteDeTonneau(m: Monde, r: RecetteFour, f: Fournee): string | null {
  if (r.produit.ressource !== 'vin' || f.etape === 'cuire') return null;
  if (f.etape === 'prete') return placeDuVin(m, f.id) >= quantite(f.apporte, 'vin') - PETIT ? null : 'Pose un tonneau pour ranger ce vin : il attend dans la cuve, sans se perdre.';
  return placeDuVin(m, f.id) >= attendue(m, r, f) - PETIT ? null : 'Pose un tonneau pour presser : le vin n’aurait nulle part où aller. Le raisin attend dans le pressoir, sans se perdre.';
}
/** Pourquoi il n'avance pas, en une phrase ; null : il peut se faire. `sauf` : la personne qui demande. L'outil est déjà vérifié. */
export function blocageFour(m: Monde, t: Travail, sauf?: string): string | null {
  if (t.genre === 'trier') return siens(m).some((p) => (sauf === undefined || p.id === sauf) && sait(p, METIERS_PIERRES)) ? null : `Il faut ${nommer(METIERS_PIERRES)} pour dégrossir ces pierres.`;
  const f = fourneeDe(m, idDe(t));
  const r = f && recetteDe(f.recette);
  if (!f || !r) return null;
  // Inutile d'y porter ce que personne ne saura cuire ; mais chacun peut porter, surveiller et sortir.
  const faute = f.etape === 'charger' ? fauteDeMetier(m, r, t.genre !== 'apporter_materiaux' ? sauf : undefined) : null;
  return faute ?? (t.genre === 'apporter_materiaux' ? (t.transport ? null : phraseManque(m, r, f)) : fauteDeTonneau(m, r, f));
}

// ───────────── Y porter ─────────────

/**
 * Porter à un four (`porter`, `gens.ts`) : un travail de genre `apporter_materiaux`, « d:four/… », dont `transport.vers` est l'identifiant de la
 * fournée. Combien elle prend encore de cette matière ; 0 : rien, ou ce n'est pas une fournée.
 */
export function placeAuFour(m: Monde, fourneeId: string, r: IdRessource): number {
  const f = fourneeDe(m, fourneeId);
  const recette = f && recetteDe(f.recette);
  if (!f || !recette || f.etape !== 'charger' || !objetDe(m, f.objetId)) return 0;
  // Un panier entier de charbon, même s'il chauffe un peu trop.
  if (estCombustible(r)) return Math.ceil(resteAChauffer(recette, f) / CHALEUR[r] - PETIT);
  return Math.max(0, quantite(recette.materiaux, r) - quantite(f.apporte, r));
}
/** Où s'arrêter pour y déposer ; null : ce n'est pas une fournée. */
export function abordDuFour(m: Monde, fourneeId: string): But | null {
  const f = fourneeDe(m, fourneeId);
  const e = f && objetDe(m, f.objetId);
  return e ? poste(e) : null;
}
/** Le type de l'atelier où elle se fait ; absent : ce n'est pas une fournée. */
export const atelierDe = (m: Monde, fourneeId: string): string | undefined => { const f = fourneeDe(m, fourneeId); return f && objetDe(m, f.objetId)?.type; };
/** Cette fournée s'est lancée toute seule : elle laisse ce que le joueur garde dans un entrepôt. */
export const seLanceSeule = (m: Monde, fourneeId: string | undefined): boolean => fourneeId !== undefined && !!m.sim.fours && ((f) => !!f?.auto || !!f?.seule)(fourneeDe(m, fourneeId));
/** Dépose cette quantité : jamais plus que `placeAuFour`. Elle est déjà retirée des bras. */
export function livrerAuFour(m: Monde, fourneeId: string, r: IdRessource, q: number): void {
  const f = fourneeDe(m, fourneeId);
  if (f) changerFournee(m, { ...f, apporte: changer(f.apporte, r, q) });
}

// ───────────── Les commandes du joueur ─────────────

const PAS_ACTIF = 'On ne cuit ni ne fond encore rien ici.';
const PARTIE = 'Cette fournée n’existe plus.';
/** Trop près d'un toit : une meule couve deux jours. */
const presDUnToit = (m: Monde, e: Pose, d: number): boolean =>
  d > 0 && maisonsAutour(m.etat, { x0: e.x - d, y0: e.y - d, x1: e.x + d, y1: e.y + d }, 1).some((h) => contoursMonde(h).some((c) => distancePolygone(c, e) < d + e.rayon));
/** Une pièce couverte, pour le rouet, l'égouttoir et le moule. */
const aCouvert = (m: Monde, e: Pose): boolean => { const h = e.maisonId ? parIdentifiant(m.etat.maisons).get(e.maisonId) : undefined; return !!h && estCouverte(m.etat, h); };
const presDuFeu = (m: Monde, e: Pose, d: number): boolean => [...conteneursDe(m.etat).values()].some((k) => k.genre === 'foyer' && Math.hypot(k.x - e.x, k.y - e.y) <= d);
/** Au-delà, la glace tient la roue. */
const GEL = 0.5;
/** L'eau sous la roue, à un mètre près. */
const roueDansLEau = (m: Monde, e: Pose, d: number): boolean => {
  const [c, s] = [Math.cos(e.angle ?? 0), Math.sin(e.angle ?? 0)];
  return [[0, 0], [0.8, 0], [0.4, 0.8], [0.4, -0.8]].some(([x, y]) => estEau(m.etat, { x: e.x + (d + x!) * c - y! * s, y: e.y + (d + x!) * s + y! * c }));
};
/** La roue du moulin cherche l'eau toute seule : le quart de tour, puis le pas, qui l'y mettent, au plus près du doigt. Null : pas d'eau à portée. `peut` : la place est-elle libre ? */
export function versLEau(etat: EtatJeu, type: string, point: Vec, angle: number, peut: (p: Vec, angle: number) => boolean): { point: Vec; angle: number } | null {
  const d = ATELIERS[type as IdAtelier]?.roue;
  if (!d) return null;
  // La roue entière dans l'eau si c'est possible ; sur une rive tordue, son milieu suffit.
  for (const points of [[[0, 0], [0.8, 0], [0.4, 0.8], [0.4, -0.8]], [[0.2, 0]]]) {
    const dans = (e: { x: number; y: number }, a: number): boolean => { const [c, s] = [Math.cos(a), Math.sin(a)]; return points.every(([x, y]) => estEau(etat, { x: e.x + (d + x!) * c - y! * s, y: e.y + (d + x!) * s + y! * c })); };
    // Du plus près du doigt au plus loin ; déjà bien mis, on n'y touche pas.
    for (const r of [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]) for (let q = 0; q < 24; q++) {
      // De l'angle voulu vers les autres, à gauche puis à droite.
      const a = angle + (q % 2 ? -1 : 1) * Math.ceil(q / 2) * (Math.PI / 12);
      for (let k = 0; k < (r ? 12 : 1); k++) { const p = { x: point.x + r * Math.cos((k * Math.PI) / 6), y: point.y + r * Math.sin((k * Math.PI) / 6) }; if (dans(p, a) && peut(p, a)) return { point: p, angle: a }; }
    }
  }
  return null;
}
/** Un arbre debout, sauvage ou planté, trop près des ailes. Une jeune pousse ne prend pas encore le vent. */
export const arbrePres = (m: Monde, e: Vec, d: number): boolean =>
  m.etat.exterieurs.some((x) => ficheExterieur(x.type)?.categorie === 'arbre' && Math.hypot(x.x - e.x, x.y - e.y) < d && (croissanceDe(m.etat, x.id)?.fiche.vent ?? true)) || (!!m.etat.carte && sauvagesPres(m.etat, { x0: e.x - d, y0: e.y - d, x1: e.x + d, y1: e.y + d }, 0).some((s) => s.sorte === 'arbre' && Math.hypot(s.x - e.x, s.y - e.y) < d));
/** Tous les ateliers posés, dehors puis dans les maisons. */
export const ateliersPoses = (m: Monde): Pose[] => [...m.etat.exterieurs, ...m.etat.meubles].filter((x) => estAtelier(x.type)).flatMap((x) => objetDe(m, x.id) ?? []);
/** Ce que sa place empêche ; null : il est bien là. */
export function malPlace(m: Monde, e: Pose): string | null {
  const a = ATELIERS[e.type as IdAtelier];
  if (presDUnToit(m, e, a.loinDesToits)) return `${majuscule(a.ton)} est trop près d’un toit : il faut ${a.loinDesToits === 4 ? 'quatre' : a.loinDesToits} mètres, ${a.raisonDesToits ?? 'à cause des étincelles'}.`;
  if (a.dedans && !aCouvert(m, e)) return `${majuscule(a.ton)} doit être dans une maison couverte.`;
  if (a.eau && !pointDEau(m, e, a.eau)) return `${majuscule(a.ton)} est trop loin de l’eau : il faut un puits ou une rive à moins de ${a.eau} m.`;
  if (a.roue && !roueDansLEau(m, e, a.roue)) return `La roue de ton moulin ne touche pas l’eau : pose-le au bord d’une rivière ou d’un canal, la roue du côté de l’eau.`;
  if (a.roue && m.climat.gel > GEL) return 'L’eau est gelée : la roue ne tourne plus jusqu’au redoux.';
  if (a.vent && arbrePres(m, e, a.vent)) return `Un arbre prend le vent de ton moulin : coupe ceux qui sont à moins de ${a.vent} m, ou pose-le ailleurs.`;
  if (a.feu && !presDuFeu(m, e, a.feu)) return `${majuscule(a.ton)} est trop loin d’un feu ${a.raisonDuFeu ?? ''} : pose-le à moins de ${a.feu} m d’un foyer.`;
  return null;
}
function refusDeLancer(m: Monde, e: Pose, r: RecetteFour): string | null {
  const a = ATELIERS[r.atelier];
  if (!estFait(m.etat, e.id)) return `${majuscule(a.ton)} n’est pas encore ${a.feminin ? 'bâtie' : 'bâti'}.`;
  if (etat(m).fournees.some((f) => f.objetId === e.id)) return `${majuscule(a.ton)} ${a.mots ? 'sert déjà : attends que ce soit fini' : 'a déjà une fournée : attends qu’elle soit finie'}.`;
  return pasEncore(m, r) ?? malPlace(m, e) ?? fauteDeMetier(m, r);
}
/** Cet ouvrage attend un niveau plus haut ; null : on sait le faire, ou les niveaux sont éteints. */
export const pasEncore = (m: Monde, r: RecetteFour): string | null => (r.ouvre === undefined || estOffert(vue(m), r.ouvre).permis ? null : `Cet ouvrage attend le niveau ${(niveauObjet(r.ouvre) ?? 1) - AVANCE.permis}.`);
const fourneesEnPlus = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(ENCORE_MAX, Math.floor(n))) : 0);
/** Demande une fournée. On y porte ce qu'il faut à mesure qu'on le trouve. `encore` : combien d'autres à la suite. */
export const lancerFournee = (recu: EtatJeu, demande: { objetId: string; recette: string; encore?: number; priorite?: Priorite }): ResultatTache =>
  commander(recu, (m) => {
    if (!m.sim.fours) return { raison: PAS_ACTIF };
    const e = objetDe(m, demande.objetId);
    const r = recetteDe(demande.recette);
    if (!e || !r || r.atelier !== e.type) return { raison: 'On ne sait pas faire cela ici.' };
    const raison = refusDeLancer(m, e, r);
    if (raison) return { raison };
    const encore = fourneesEnPlus(demande.encore ?? 0);
    ecrire(m, { fournees: [...etat(m).fournees, { id: nouvelId(m, 'fournee'), objetId: e.id, recette: demande.recette, etape: 'charger', priorite: demande.priorite ?? 2, apporte: {}, fait: 0, ...(encore && { encore }) }] });
    return undefined;
  });
/** Y renoncer, tant que ce n'est pas au feu : ce qu'on y avait porté revient à terre, juste à côté. */
export const annulerFournee = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const f = m.sim.fours && fourneeDe(m, id);
    if (!f) return { raison: PARTIE };
    if (f.etape !== 'charger' && ATELIERS[recetteDe(f.recette)?.atelier ?? 'meule_charbon'].mots) return { raison: f.etape === 'cuire' ? 'C’est commencé : il faut attendre la fin.' : 'C’est prêt : il n’y a plus qu’à le sortir.' };
    if (f.etape !== 'charger') return { raison: f.etape === 'cuire' ? 'C’est au feu : il faut attendre la fin.' : 'C’est cuit : il n’y a plus qu’à sortir la fournée.' };
    vider(m, f, objetDe(m, f.objetId) ?? m.sim.personnes[0]!);
    return undefined;
  });
/** Change la priorité, ou le nombre de fournées à la suite (0 : celle-ci est la dernière). */
export const reglerFournee = (recu: EtatJeu, id: string, choix: { priorite?: Priorite; encore?: number }): ResultatTache =>
  commander(recu, (m) => {
    const f = m.sim.fours && fourneeDe(m, id);
    if (!f) return { raison: PARTIE };
    const { encore: avant, ...reste } = f;
    const encore = choix.encore === undefined ? (avant ?? 0) : fourneesEnPlus(choix.encore);
    changerFournee(m, { ...reste, priorite: choix.priorite ?? f.priorite, ...(encore && { encore }) });
    return undefined;
  });
/** « Le laisser faire » : l'atelier marche-t-il de lui-même, entre les mains de qui a le métier ? Oui, tant que le joueur ne dit pas non. */
export const reglerAtelier = (recu: EtatJeu, objetId: string, seul: boolean): ResultatTache =>
  commander(recu, (m) => {
    const e = m.sim.fours && objetDe(m, objetId);
    if (!e || !estAtelier(e.type) || !ATELIERS[e.type].seul) return { raison: 'Cet atelier ne marche pas tout seul.' };
    const { arretes, ...reste } = etat(m);
    const l = (arretes ?? []).filter((id) => id !== objetId && objetDe(m, id));
    m.sim.fours = seul ? { ...reste, ...(l.length && { arretes: l }) } : { ...reste, arretes: [...l, objetId] };
    return undefined;
  });
/** « M'en occuper maintenant » : le personnage du joueur s'y met, avant ses autres ordres. */
export const menerFournee = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const t = m.sim.fours ? travailFour(m, id) : null;
    const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
    if (!t || !joueur) return { raison: 'Il n’y a rien à y faire pour le moment.' };
    const raison = blocageFour(m, t, joueur.id);
    if (raison) return { raison };
    remplacer(m.sim.personnes, { ...joueur, ordres: [{ id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis: true, presse: true, genre: 'travailler', cle: t.cle }, ...joueur.ordres.filter((o) => o.cle !== t.cle)] });
    return undefined;
  });
/** Combien garder en réserve d'une pierre fine, comme pour la pierre taillée. 0 : on n'en dégrossit plus. */
export const reglerTri = (recu: EtatJeu, pierre: IdPierre, garder: number): ResultatTache =>
  commander(recu, (m) => {
    if (!m.sim.fours) return { raison: PAS_ACTIF };
    if (!Object.hasOwn(PIERRES, pierre)) return { raison: 'Cette pierre ne se dégrossit pas.' };
    const { tri, ...reste } = etat(m);
    const { [pierre]: _avant, ...autres } = tri?.voulus ?? {};
    const n = Number.isFinite(garder) ? Math.max(0, Math.min(PIERRES_MAX, Math.floor(garder))) : 0;
    const voulus: Contenu = n ? { ...autres, [pierre]: n } : autres;
    m.sim.fours = estVide(voulus) ? reste : { ...reste, tri: { voulus, fait: tri?.fait ?? 0 } };
    return undefined;
  });

// ───────────── Prévenir ─────────────

/** Heures de retard de la visite la plus ancienne qui n'est pas faite. */
function retard(m: Monde, r: RecetteFour, f: Fournee): number {
  const faites = Math.floor(visitesFaites(r, f) + PETIT);
  return faites >= r.visites ? 0 : Math.max(0, heuresAuFeu(m, f) - (faites + 1) * entreVisites(r));
}
const sansSurveillance = (m: Monde, r: RecetteFour, f: Fournee): boolean => f.etape === 'cuire' && retard(m, r, f) >= SURVEILLER.alerte && !auTravail(m, cleDe(f.id));
/** Fournée prête, feu que personne ne surveille, plus de charbon. */
export function alertesFours(m: Monde): Alerte[] {
  return etat(m).fournees.flatMap((f): Alerte[] => {
    const r = recetteDe(f.recette);
    const e = objetDe(m, f.objetId);
    if (!r || !e) return [];
    const { ton, feminin, mots } = ATELIERS[r.atelier];
    const ou = { x: e.x, y: e.y };
    if (f.etape === 'prete') return [{ id: `four_pret:${f.id}`, niveau: 'info', phrase: `${majuscule(ton)} est ${feminin ? 'prête' : 'prêt'} : il reste à ${mots ? 'sortir' : 'en sortir'} ${quantiteEnClair(r.produit.ressource, quantite(f.apporte, r.produit.ressource))}.`, ou }];
    if (sansSurveillance(m, r, f)) return [{ id: `four_seul:${f.id}`, niveau: 'attention', phrase: `Personne ne surveille ${ton} : envoie quelqu’un${mots?.passer ? ` ${mots.passer}` : ''}, ou une part ${mots ? 'sera perdue' : 'de la fournée sera perdue'}.`, ou }];
    const chaleur = resteAChauffer(r, f);
    if (f.etape !== 'charger' || chaleur <= PETIT || combustiblePour(m, chaleur)) return [];
    // Dit d'avance, pendant que l'on porte encore le reste. S'il ne manque plus que lui, l'alerte des travaux arrêtés le dit déjà (`alertes.ts`).
    const phrase = phraseManque(m, r, { ...f, apporte: { ...f.apporte, ...r.materiaux } });
    const t = travailFour(m, f.id);
    if (t && blocageFour(m, t) !== phrase) return [{ id: `four_froid:${f.id}`, niveau: 'attention', phrase, ou }];
    return [];
  });
}

// ───────────── Lire ─────────────

export interface LigneFour {
  ressource: IdRessource;
  nom: string;
  /** Déjà dedans, et combien il en faut en tout. */
  dedans: number;
  voulu: number;
  /** Ce qu'on en a ailleurs. */
  enReserve: number;
}
export interface CombustibleFour {
  /** En paniers de charbon de bois ; un panier de la mine en vaut deux. */
  dedans: number;
  voulu: number;
  enReserve: number;
  /** « 3 paniers de charbon de bois, ou 2 paniers de charbon de la mine » : ce qu'il reste à y mettre. Vide : c'est bon. */
  phrase: string;
}
export interface ProduitFour { ressource: IdRessource; nom: string; quantite: number; /** C'est un meuble tout fait, et non une matière. */ meuble?: string }
export interface VueFournee {
  id: string;
  recette: string;
  nom: string;
  etape: EtapeFournee;
  priorite: Priorite;
  /** Fournées à la suite de celle-ci. */
  encore: number;
  matieres: readonly LigneFour[];
  combustible?: CombustibleFour;
  /** 0..1, dans son étape ; pendant la cuisson, le temps passé au feu. */
  avancement: number;
  /** Heures de jeu avant la fin de la cuisson. */
  heures?: number;
  /** Ce qui en sortira, si l'on ne change rien. */
  sort: ProduitFour;
  /** Qui s'en occupe en ce moment. */
  personneId?: string;
  /** Où elle en est, en une phrase. */
  phrase: string;
  /** Pourquoi elle n'avance pas. */
  raison?: string;
  /** On peut encore y renoncer. */
  annulable: boolean;
}
export interface OffreFour {
  recette: string;
  nom: string;
  matieres: readonly LigneFour[];
  combustible?: CombustibleFour;
  /** Ce qu'en tireraient ceux qu'on a ; et un homme du métier, si c'est mieux. */
  sort: ProduitFour;
  avecLeMetier?: { quantite: number; metier: string };
  /** Heures au feu, ou d'attente ; 0 : rien à attendre, tout est dans l'ouvrage. */
  cuisson: number;
  /** Heures de travail en tout. */
  ouvrage: number;
  possible: boolean;
  raison?: string;
}
export interface VueFour {
  objetId: string;
  type: IdAtelier;
  nom: string;
  x: number;
  y: number;
  /** Faux : encore en chantier. */
  bati: boolean;
  /** Pour le dessin : `vide`, ou l'étape de la fournée. Au feu : `cuire`. */
  etat: 'vide' | EtapeFournee;
  fournee?: VueFournee;
  /** Il marche tout seul : « oui » s'il y a quelqu'un du métier, « attend » s'il en manque un, « non » si le joueur l'a arrêté. Absent : un four. */
  seul?: 'oui' | 'attend' | 'non';
  /** Le métier qui le tient. */
  metier?: IdMetier;
  /** Libre, et tenu par quelqu'un qui n'a pas de quoi commencer : ce qui manque. */
  attend?: string;
  /** Personne du métier ici, et il se fait rare : comment le faire venir. */
  conseil?: string;
  /** Les mots de cet atelier, s'ils ne sont pas ceux d'un four. */
  mots?: MotsAtelier;
  offres: readonly OffreFour[];
}
export interface VuePierre {
  pierre: IdPierre;
  nom: string;
  brute: IdRessource;
  /** Brutes pour une pierre finie, et ce qu'on a des deux. */
  nombre: number;
  brutes: number;
  finies: number;
  /** Ce qu'on veut en garder (`reglerTri`). */
  garder: number;
  raison?: string;
}
/** Les fours, pour l'écran et le moteur. */
export interface VueFours {
  fours: readonly VueFour[];
  /** Seulement celles dont on a une brute ou une demande. */
  pierres: readonly VuePierre[];
}
const lignes = (m: Monde, r: RecetteFour, dedans: Contenu): LigneFour[] => entrees(r.materiaux).map(([x, voulu]) => ({ ressource: x, nom: RESSOURCES[x].nom, dedans: quantite(dedans, x), voulu, enReserve: enReserve(m, x) }));
function combustibleVu(m: Monde, r: RecetteFour, dedans: Contenu): { combustible?: CombustibleFour } {
  if (!r.chaleur) return {};
  const reste = Math.max(0, r.chaleur - chaleurDe(dedans));
  return { combustible: { dedans: chaleurDe(dedans), voulu: r.chaleur, enReserve: COMBUSTIBLES.reduce((s, x) => s + enReserve(m, x) * CHALEUR[x], 0), phrase: reste > PETIT ? direCombustible(reste) : '' } };
}
const produitVu = (r: RecetteFour, q: number): ProduitFour => ({ ressource: r.produit.ressource, nom: r.meuble ? MEUBLES[r.meuble]!.nom : RESSOURCES[r.produit.ressource].nom, quantite: q, ...(r.meuble && { meuble: r.meuble }) });
const duree = (h: number): string => { const n = Math.max(1, Math.ceil(h - PETIT)); return n < 24 ? `${n} heure${n > 1 ? 's' : ''}` : n < 36 ? 'un jour' : `${Math.round(n / 24)} jours`; };
/** Comme si elle finissait bien, menée par qui l'a allumée, ou par le plus habile de ceux qu'on a. */
export function attendue(m: Monde, r: RecetteFour, f?: Fournee): number {
  const fait = r.visites * r.visite;
  if (f && f.etape !== 'charger') return sortie(m, r, { ...f, fait });
  const main = siens(m).some((p) => sait(p, r.metiers)) ? 1 : undefined;
  return sortie(m, r, { id: '', objetId: '', recette: '', etape: 'cuire', priorite: 2, apporte: {}, fait, ...(main && { main }) });
}
function vueFournee(m: Monde, f: Fournee, r: RecetteFour): VueFournee {
  const t = travailFour(m, f.id);
  const raison = t && blocageFour(m, t);
  const cle = cleDe(f.id);
  const qui = m.sim.personnes.find((p) => p.activite.cle === cle && (p.activite.genre === 'travailler' || p.activite.genre === 'porter'))?.id;
  const auFeu = heuresAuFeu(m, f);
  const reste = Math.max(0, r.cuisson - auFeu);
  const pleine = estPleine(r, f);
  const pret = f.etape === 'prete' ? quantite(f.apporte, r.produit.ressource) : attendue(m, r, f);
  const voulu = entrees(r.materiaux).reduce((s, [, q]) => s + q, r.chaleur);
  const manque = resteAMettre(r, f).reduce((s, [, q]) => s + q, resteAChauffer(r, f));
  const { mots } = ATELIERS[r.atelier];
  const phrase = mots ? (f.etape === 'prete' ? `C’est prêt : ${mots.sortir}.`
    : f.etape === 'cuire' ? (sansSurveillance(m, r, f) ? `${mots.attente}, mais personne ne vient ${mots.passer}.` : reste > PETIT ? `${mots.attente} : encore ${duree(reste)}.` : `${mots.attente} : quelqu’un doit encore ${mots.passer}.`)
    : pleine ? `Tout est là : ${mots.commencer}.` : 'On y porte ce qu’il faut.')
    : f.etape === 'prete' ? 'C’est cuit : il reste à sortir la fournée.'
    : f.etape === 'cuire' ? (sansSurveillance(m, r, f) ? 'Au feu, mais personne ne la surveille.' : reste > PETIT ? `Au feu : encore ${duree(reste)}.` : 'Le feu couve encore : quelqu’un doit y passer.')
    : pleine ? 'Tout est là : il reste à couvrir et à allumer.' : 'On y porte ce qu’il faut.';
  return {
    id: f.id, recette: f.recette, nom: r.nom, etape: f.etape, priorite: f.priorite, encore: f.encore ?? 0,
    matieres: f.etape === 'charger' ? lignes(m, r, f.apporte) : [], ...(f.etape === 'charger' && combustibleVu(m, r, f.apporte)),
    avancement: Math.max(0, Math.min(1, f.etape === 'cuire' ? auFeu / r.cuisson : f.etape === 'prete' ? f.fait / (r.sortir || 1) : pleine ? f.fait / (t?.heures || r.ouvrage) : 1 - manque / voulu)),
    ...(f.etape === 'cuire' && { heures: reste }), sort: produitVu(r, pret), ...(qui !== undefined && { personneId: qui }), phrase, ...(raison && { raison }), annulable: f.etape === 'charger',
  };
}
/** Marche-t-il seul, et qui l'attend ? */
function tenu(m: Monde, e: Pose): Pick<VueFour, 'seul' | 'metier'> {
  const l = IDS_RECETTES_FOUR.map((id): RecetteFour => RECETTES_FOUR[id]).filter((r) => r.atelier === e.type && !r.surOrdre);
  return { seul: etat(m).arretes?.includes(e.id) ? 'non' : l.some((r) => tenuPar(m, r)) ? 'oui' : 'attend', metier: l[0]!.metiers[0]! };
}
/** Ce que contient chaque four ou meule, ce qui manque, où elle en est, qui s'en occupe, ce qui en sortira. Lue par `lireFours` (`lectures.ts`). */
export function vueFours(m: Monde): VueFours | null {
  if (!m.sim.fours) return null;
  return {
    fours: ateliersPoses(m).flatMap((e): VueFour[] => {
      if (!estAtelier(e.type)) return [];
      const a = ATELIERS[e.type];
      const f = etat(m).fournees.find((x) => x.objetId === e.id);
      const r = f && recetteDe(f.recette);
      const offres = IDS_RECETTES_FOUR.filter((id) => { const o: RecetteFour = RECETTES_FOUR[id]; return o.atelier === e.type && (o.ouvre === undefined || estOffert(vue(m), o.ouvre).visible); }).map((id): OffreFour => {
        const o: RecetteFour = RECETTES_FOUR[id];
        const raison = refusDeLancer(m, e, o);
        const sort = attendue(m, o);
        return { recette: id, nom: o.nom, matieres: lignes(m, o, {}), ...combustibleVu(m, o, {}), sort: produitVu(o, sort), ...(sort < o.produit.quantite && { avecLeMetier: { quantite: o.produit.quantite, metier: METIERS[o.metiers[0]!].nom } }), cuisson: o.cuisson, ouvrage: o.ouvrage + o.visites * o.visite + o.sortir, possible: !raison, ...(raison && { raison }) };
      });
      return [{ objetId: e.id, type: e.type, nom: a.nom, x: e.x, y: e.y, bati: estFait(m.etat, e.id), etat: f?.etape ?? 'vide', ...(f && r && { fournee: vueFournee(m, f, r) }), ...(a.mots && { mots: a.mots }), ...(a.seul && tenu(m, e)), ...((c) => (c === null ? {} : { conseil: c }))(conseilArtisan(m, e.type)), ...(!f && e.type === 'egouttoir' && fromagerLa(m) && !etat(m).arretes?.includes(e.id) && offres[0]!.possible && enReserve(m, 'lait') < quantite(RECETTES_FOUR.fromage.materiaux, 'lait') && { attend: phraseLait(m, quantite(RECETTES_FOUR.fromage.materiaux, 'lait') - enReserve(m, 'lait')) }), ...(!f && e.type === 'four_verrier' && paysSansSable(m.etat) && enReserve(m, 'sable') < quantite(RECETTES_FOUR.bouteilles.materiaux, 'sable') && { attend: SANS_SABLE }), offres }];
    }),
    pierres: IDS_PIERRES.flatMap((pierre): VuePierre[] => {
      const { brute, nombre } = PIERRES[pierre];
      const [brutes, finies, garder] = [enReserve(m, brute), enReserve(m, pierre), quantite(etat(m).tri?.voulus ?? {}, pierre)];
      if (brutes <= PETIT && !garder) return [];
      const raison = garder <= finies ? null : brutes < nombre - PETIT ? `Il manque ${quantiteEnClair(brute, Math.ceil(nombre - brutes - PETIT))} pour en tirer une pierre.` : siens(m).some((p) => sait(p, METIERS_PIERRES)) ? null : `Il faut ${nommer(METIERS_PIERRES)} pour dégrossir ${AVEC_ARTICLE[brute]}.`;
      return [{ pierre, nom: RESSOURCES[pierre].nom, brute, nombre, brutes, finies, garder, ...(raison && { raison }) }];
    }),
  };
}
