import { devantLEtal } from './ordres';
import { JOURS_ANNEE, SOLS, type Sol } from '../carte/contrat';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { carteDe, contoursMonde, lieuSous, pieceSous } from '../modele';
import { projeter } from '../modele/geometrie';
import { ficheExterieur } from '../donnees/exterieur';
import { objetsAutour } from '../modele/index-spatial';
import { rayonGenant } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import { etatDebout } from './agrandir';
import { estCouverte, estFait } from './bati';
import { type But, type Trajet, chercherChemin, longueurChemin } from './chemin';
import type { Activite, Charrette, Conduite, Attelage, Simulation, Bete, Contenu, EspeceBete, Mene, Personne, Stock } from './contrat';
import { ABRIS } from './donnees/chantiers';
import { ACHATS, ALLURES, ATTELAGE, BETES, BROUETTE, CHARIOT, EQUIPEMENTS, NOMS_BETES, PLACE, SOINS, TRAIN } from './donnees/attelage';
import { ALLURE, CAPACITE_PORTAGE, FROIDEUR_FEU, ROUTE } from './donnees/besoins';
import { ID_JOUEUR } from './donnees/depart';
import { MARCHE } from './donnees/travaux';
import { MARCHE_TERRE } from './donnees/terrassement';
import { LIBRE_CARAVANE, pasEncoreVide } from './caravane';
import { type Grille, caseLibre, coutEn, coutSurPlace, CLOTURE, PAS, caseVisible, coutCase, grilleDe, pasDepuis, pointCase, porteProche, voieLibre } from './grille';
import { DT, type Monde, changer, entrees, coucher, estVide, froideur, grille, remplacer, retirer, nouvelId, memoire, mettre, noter, quantite, total, version, vue, ajouterA } from './monde';
import { allureFerree, chargesEnPlus, forceDe } from './metiers';
import { type Porte, portes } from './portes';
import { eauIci, indexTerre } from './terre';
import { guesOuverts } from '../carte/gues';
import { retenuPour } from './cote';
import { direMisDeCote } from './fours';
import { recetteTenue } from './peche';
import { ENTIERES, abordStock, chargeDe, conteneursDe, deposer, phraseSansPlace, placePour, poidsDe, poserASol, prendre, sansCouper, stockDe, tientDansLeSac } from './stocks';
import { reservePour } from './travaux';
import { type ResultatTache, commander } from './taches';

/**
 * L'âne, le cheval et la charrette au travail. Rien ne tourne tant que `simulation.attelage` est absent. La charge reste dans les bras de
 * celui qui mène (`Personne.porte`) : les comptes ne changent pas, il en porte seulement davantage. L'âne au bât sort tout seul quand on y gagne ; la charrette, sur ordre.
 */
const PAS_ACTIF = 'L’âne ne travaille pas encore.';
const maj = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const ecrireAttelage = (m: Monde, o: Partial<Attelage>): void => {
  // Rien ne le lit par `m.etat` : l'état n'a donc pas « changé », et rien ne se recalcule quand une bête fait un pas.
  m.sim.attelage = { ...m.sim.attelage!, ...o };
};
/** Menée, ou arrivée : elle ne va plus nulle part d'elle-même. */
const sansVa = ({ va, ...b }: Bete): Bete => (va?.length && b.meneur === undefined ? { ...b, va } : b);
const changerBete = (m: Monde, id: string, o: Partial<Bete>): void => ecrireAttelage(m, { betes: m.sim.attelage!.betes.map((b) => (b.id === id ? sansVa({ ...b, ...o }) : b)) });
const changerCharrette = (m: Monde, id: string, o: Partial<Charrette>): void => ecrireAttelage(m, { charrettes: m.sim.attelage!.charrettes.map((c) => (c.id === id ? { ...c, ...o } : c)) });
export const charretteDe = (sim: { attelage?: Attelage }, id: string | undefined): Charrette | undefined => sim.attelage?.charrettes.find((c) => c.id === id);
export const brouetteDe = (sim: { attelage?: Attelage }, id: string | undefined): Charrette | undefined => sim.attelage?.brouettes?.find((c) => c.id === id);
const changerBrouette = (m: Monde, id: string, o: Partial<Charrette>): void => ecrireAttelage(m, { brouettes: (m.sim.attelage!.brouettes ?? []).map((c) => (c.id === id ? { ...c, ...o } : c)) });
export const beteDe = (sim: { attelage?: Attelage }, id: string | undefined): Bete | undefined => sim.attelage?.betes.find((b) => b.id === id);

/** RÉGLAGE. L'état lui-même si c'est déjà fait. À appeler une fois, après `commencer`. Va aux pays déjà créés. */
export const activerAttelage = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.attelage ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: PAS_ACTIF };
    // Là où attend la caravane ; sinon, un pays déjà commencé les trouve près de sa maison.
    const h = m.etat.maisons.find((x) => estCouverte(m.etat, x));
    const c = m.etat.exterieurs.some((e) => e.id === m.sim.caravane?.objetId) || !h ? m.sim.caravane : undefined;
    const o: Vec = c ?? (h ? contoursMonde(h)[0]![0]! : m.sim.personnes.find((p) => p.id === ID_JOUEUR)!);
    const g = grille(m);
    const dehors = (p: Vec, d: number): Vec => { for (let k = 0; k < 24; k++) { const r_ = d + Math.floor(k / 8) * 2; const q = caseLibre(g, { x: p.x + Math.cos((k * Math.PI) / 4) * r_, y: p.y + Math.sin((k * Math.PI) / 4) * r_ }, 2); if (q && lieuSous(m.etat, q) === 'dehors') return q; } return caseLibre(g, p, 12) ?? p; };
    const ici = dehors(o, 3);
    const chariot = c ?? dehors(o, 6);
    m.sim.attelage = { betes: [], charrettes: [{ id: CHARIOT, x: chariot.x, y: chariot.y, angle: -Math.PI / 2 }] };
    ecrireAttelage(m, { betes: [neuve(m, 'ane', ici)] });
    return undefined;
  });
function neuve(m: Monde, espece: EspeceBete, ou: Vec): Bete {
  const id = nouvelId(m, 'bete');
  const noms = NOMS_BETES[espece];
  return { id, espece, nom: noms[((m.etat.carte?.graine ?? 0) + m.sim.attelage!.betes.filter((b) => b.espece === espece).length) % noms.length]!, x: ou.x, y: ou.y, angle: 0, faim: 0.1, fatigue: 0, etat: 1, piquet: { x: ou.x, y: ou.y } };
}

// ───────────── Ce qu'elle porte, où elle passe, à quelle allure ─────────────

/** Ce que porterait quelqu'un avec cela, en un voyage : ses bras compris. */
export function forceAvec(sim: { attelage?: Attelage }, avec: Mene['avec'], bete: string | undefined): number {
  const b = beteDe(sim, bete);
  return CAPACITE_PORTAGE * (1 + (avec === 'brouette' ? BROUETTE.charges : b && (avec === 'bat' || avec === 'charrette') ? BETES[b.espece].charges[avec] : 0));
}
/** Ce que quelqu'un porte en un voyage, avec la bête qu'il mène ou la brouette qu'il pousse. */
export function portage(m: Pick<Monde, 'sim'>, p: Personne): number {
  if (p.mene?.avec === 'brouette') return forceAvec(m.sim, 'brouette', undefined);
  const b = beteDe(m.sim, p.mene?.bete);
  return CAPACITE_PORTAGE * (1 + (b && (p.mene!.avec === 'bat' || p.mene!.avec === 'charrette') ? BETES[b.espece].charges[p.mene!.avec] + chargesEnPlus(m, p) : 0));
}
/** Peut-il encore prendre de cette sorte ? Quatre sur la charrette et dans la brouette, deux au bât ; dans les bras, comme avant. */
export const prendSorte = (p: Personne, porte: Contenu, r: string): boolean => {
  const avec = p.mene?.avec;
  return (avec !== 'bat' && avec !== 'charrette' && avec !== 'brouette') || Object.hasOwn(porte, r) || Object.keys(porte).length < ATTELAGE.sortes[avec];
};
/** Une bête lasse ou mal soignée traîne. */
const entrain = (b: Bete): number => (b.etat < SOINS.las || b.fatigue > 0.7 ? 1.4 : 1);
/** Ce que coûte un mètre à qui mène ou monte une bête, par rapport à quelqu'un à pied. */
export function lenteur(sim: Simulation, p: Personne, cout: number): number {
  if (p.mene?.avec === 'brouette') return BROUETTE.allure[cout <= MARCHE.pave + 1e-6 ? 0 : 1];
  const b = beteDe(sim, p.mene?.bete);
  return b ? ALLURES[p.mene!.avec as keyof typeof ALLURES][b.espece][cout <= MARCHE.pave + 1e-6 ? 0 : 1] * entrain(b) * allureFerree({ sim }, b.espece) : 1;
}
/** Ni roue ni cavalier dans les bois, sur la glace, ni par une porte de maison ; la charrette veut un portail assez large et pas de gué. */
export const trainDe = (p: Personne): 'roues' | 'selle' | undefined => (p.mene?.avec === 'charrette' || p.mene?.avec === 'brouette' ? 'roues' : p.mene?.avec === 'selle' ? 'selle' : undefined);
export function passeAvec(m: Pick<Monde, 'etat' | 'heure'>, p: Personne, train: ReturnType<typeof trainDe>, porte: Porte): boolean {
  if (p.mene && porte.maisonId) return false;
  if (train === 'roues' && p.mene?.avec !== 'brouette') for (const t of m.etat.traces) for (const q of t.portails ?? []) if (q.id === porte.ouvertureId && q.largeur < ATTELAGE.largeur) return false;
  return portes().peutPasser(vue(m as Monde), p.id, porte, m.heure);
}
const chemin = (m: Monde, p: Personne, avec: Mene['avec'] | 'pied', de: Vec, but: But, max = avec === 'pied' ? 12_000 : 8000, loin = false): Trajet => {
  const { mene: _mene, ...pied } = p;
  const q: Personne = avec === 'pied' ? pied : { ...pied, mene: { bete: '', avec } };
  const train = trainDe(q);
  const r = chercherChemin(grille(m), de, but, (x) => passeAvec(m, q, train, x), m.climat.neige, { gues: train !== 'roues' && guesOuverts(m.climat), ...(train && { train }), ...(loin && { loin }) }, max);
  m.budget -= r.cases;
  return r;
};

const longueur = (de: Vec, t: Trajet): number => (t.points ? longueurChemin(de, t.points) : Infinity);

/** Les charrettes que cette personne peut prendre. */
function libres(m: Pick<Monde, 'etat' | 'sim'>, p?: Personne): Charrette[] {
  const prises = new Set(m.sim.personnes.flatMap((q) => {
    if (q.id === p?.id) return [];
    const vers = q.activite.attele && q.activite.attele !== 'non' ? q.activite.attele.charrette : undefined;
    return [q.mene?.charrette, vers].filter((x) => x !== undefined);
  }));
  return (m.sim.attelage?.charrettes ?? []).filter((c) => !prises.has(c.id) && (!p || (detenteur(m.sim, c.id)?.id ?? p.id) === p.id) && !(c.id === CHARIOT && pasEncoreVide(m.etat, m.sim)));
}
// ───────────── Confier ─────────────

/** Ce qu'on lui a confié ; rien s'il a changé de métier ou n'est plus à sa solde : on le reprend sans y penser. */
export const confieDe = (p: Personne): Personne['confie'] => (p.confie && p.statut === 'solde' && (p.vocation === 'transporteur' || p.vocation === 'charretier') ? p.confie : undefined);
/** À qui cette bête ou cette charrette est confiée. */
export const detenteur = (sim: Pick<Simulation, 'personnes' | 'attelage'>, id: string): Personne | undefined => (sim.attelage?.confie ? sim.personnes.find((p) => { const c = p.confie && confieDe(p); return !!c && (c.bete === id || c.charrette === id); }) : undefined);
/** Le joueur les lui confie : lui seul s'en sert, et de lui-même. Une charrette vient avec une bête pour la tirer. */
export const confier = (etat: EtatJeu, personneId: string, quoi: { bete: string } | { charrette: string }): ResultatTache =>
  commander(etat, (m) => {
    const p = m.sim.personnes.find((x) => x.id === personneId);
    if (!m.sim.attelage) return { raison: PAS_ACTIF };
    if (!p || p.statut !== 'solde' || (p.vocation !== 'transporteur' && p.vocation !== 'charretier')) return { raison: 'On ne confie une bête ou une charrette qu’à un transporteur.' };
    const id = 'bete' in quoi ? quoi.bete : quoi.charrette;
    const autre = detenteur(m.sim, id);
    if (autre && autre.id !== p.id) return { raison: `C’est déjà confié à ${autre.nom} : reprends-le d’abord.` };
    const la = confieDe(p);
    if ('bete' in quoi) {
      if (!beteDe(m.sim, id)) return { raison: 'Cette bête n’est plus là.' };
      remplacer(m.sim.personnes, { ...p, confie: { ...la, bete: id } });
      ecrireAttelage(m, { confie: true });
      return undefined;
    }
    if (!charretteDe(m.sim, id)) return { raison: 'Cette charrette n’est plus là.' };
    if (id === CHARIOT && pasEncoreVide(m.etat, m.sim)) return { raison: 'La charrette porte encore les pièces de ta maison : elle sera libre quand la maison sera montée.' };
    // Le cheval tire mieux ; une bête bien portante d'abord.
    const bete = la?.bete ?? [...m.sim.attelage.betes].filter((b) => !detenteur(m.sim, b.id)).sort((a, b) => Number(a.malade !== undefined) - Number(b.malade !== undefined) || Number(b.espece === 'cheval') - Number(a.espece === 'cheval'))[0]?.id;
    if (bete === undefined) return { raison: 'Il faut une bête pour la tirer, et toutes sont déjà confiées.' };
    remplacer(m.sim.personnes, { ...p, confie: { bete, charrette: id } });
    ecrireAttelage(m, { confie: true });
    return undefined;
  });
/** Il ne s'en sert plus. Sans bête, la charrette ne roule pas : on reprend les deux. */
export const reprendre = (etat: EtatJeu, personneId: string, quoi: 'bete' | 'charrette'): ResultatTache =>
  commander(etat, (m) => {
    const p = m.sim.personnes.find((x) => x.id === personneId);
    if (!p?.confie || (quoi === 'charrette' && p.confie.charrette === undefined)) return { raison: 'Rien ne lui est confié.' };
    const { confie, ...reste } = p;
    remplacer(m.sim.personnes, quoi === 'charrette' ? { ...reste, confie: { bete: confie!.bete } } : reste);
    if (!m.sim.personnes.some((q) => q.confie)) { const { confie: _confie, ...a } = m.sim.attelage!; m.sim.attelage = a; }
    return undefined;
  });

/** Ce qu'il a laissé sur la charrette qu'on lui a confiée, s'il y a où le ranger : la rentrer. */
export function chargeARentrer(m: Monde, p: Personne): Activite | null {
  const la = p.confie && confieDe(p);
  if (la?.charrette === undefined || !p.autonome) return null;
  const s = m.sim.stocks.find((x) => x.charrette === la.charrette);
  const b = s && beteDe(m.sim, la.bete);
  if (!b || refusDe(m, b, 'charrette', p) || !entrees(s.contenu).some(([r, q]) => reservePour(m, r, q, s)?.genre === 'reserve')) return null;
  return { genre: 'conduire', etape: 'aller', quoi: 'decharger', attele: { bete: b.id, avec: 'charrette', charrette: la.charrette } };
}
/** Pourquoi cette bête ne travaillera pas ; null si elle est prête. */
export function refusDe(m: Pick<Monde, 'etat' | 'sim' | 'climat'>, b: Bete, avec?: Mene['avec'], p?: Personne): string | null {
  const dit = maj(BETES[b.espece].dit);
  // Quelqu'un la mène, ou va déjà la chercher.
  if ((b.meneur !== undefined && b.meneur !== p?.id) || m.sim.personnes.some((q) => q.id !== p?.id && q.activite.attele && q.activite.attele !== 'non' && q.activite.attele.bete === b.id)) return `${dit} est déjà au travail.`;
  // Son cavalier s'est arrêté en route : il l'attend.
  if (m.sim.personnes.some((q) => q.id !== p?.id && q.cheval === b.id)) return `${dit} attend ton personnage.`;
  // Confiée : à lui seul, tant qu'on ne l'a pas reprise. Sans `p`, on ne parle que de la bête.
  const lui = p && detenteur(m.sim, b.id);
  if (lui && lui.id !== p.id) return `${dit} est confié à ${lui.nom} : reprends-le d’abord.`;
  if (b.malade !== undefined) return `${dit} est malade : garde-le à l’abri et nourris-le quelques jours, ou attends le printemps.`;
  if (b.etat < SOINS.refus) return `${dit} est trop faible pour travailler : du foin, un abri, et il reprendra des forces.`;
  if (b.faim >= 0.95) return `${dit} a trop faim : mets du foin ou de la paille près de son piquet.`;
  if (b.fatigue >= SOINS.fatigue) return `${dit} est épuisé : laisse-le se reposer.`;
  if (avec === 'charrette') {
    const l = m.sim.attelage?.charrettes ?? [];
    if (!l.length) return 'Tu n’as pas de charrette.';
    if (l.length === 1 && l[0]!.id === CHARIOT && pasEncoreVide(m.etat, m.sim)) return 'La charrette porte encore les pièces de ta maison : elle sera libre quand la maison sera montée.';
    if (m.climat.neige > ATTELAGE.neige) return 'Il y a trop de neige pour la charrette.';
    const a = p && l.length === 1 ? detenteur(m.sim, l[0]!.id) : undefined;
    if (a && a.id !== p!.id) return `La charrette est confiée à ${a.nom} : reprends-la d’abord.`;
    if (!libres(m, p).length) return l.length > 1 ? 'Toutes tes charrettes sont déjà prises.' : 'La charrette est déjà prise.';
  }
  if (avec === 'araire' && m.sim.personnes.some((q) => q.id !== p?.id && q.mene?.avec === 'araire')) return 'L’araire est déjà pris.';
  if (avec === 'araire' && !m.sim.attelage?.araire) return 'Il te faut un araire : six bûches, et une journée d’ouvrage.';
  if (avec === 'selle' && b.espece === 'ane') return 'Ton âne ne se laisse pas monter.';
  return null;
}

// ───────────── La prendre, la laisser ─────────────

export type Rejoindre = (m: Monde, p: Personne, but: But) => { ou: 'la' | 'route' | 'impossible'; p: Personne };
type Attele = Exclude<NonNullable<Activite['attele']>, 'non'>;
const dehorsIci = (m: Monde, p: Vec): boolean => lieuSous(etatDebout(m.etat), p) !== 'dedans';
type Quai = NonNullable<Attele['quai']>;
/** Une réserve dans la maison : la bête s'arrête devant la porte, et l'on finit à bras. */
function quaiSur(m: Monde, de: Vec, pas: readonly Vec[], vers: Vec): Quai | undefined {
  const seuil = pas.findIndex((x) => !dehorsIci(m, x));
  if (seuil < 0 && dehorsIci(m, vers)) return undefined;
  const k = (seuil < 0 ? pas.length : seuil) - 1;
  const q = k < 0 ? { x: de.x, y: de.y } : pas[k]!;
  return { x: q.x, y: q.y, portee: 2.5, reste: longueurChemin(q, pas.slice(k + 1)) };
}
/** Une seconde livraison du même voyage : où s'arrêter pour celle-ci. */
export function suiteDuVoyage(m: Monde, p: Personne, vers: But): Attele {
  const pas = chemin(m, p, 'pied', p, vers).points;
  const quai = pas ? quaiSur(m, p, pas, vers) : undefined;
  return { bete: p.mene!.bete, avec: p.mene!.avec, ...(p.mene!.brouette !== undefined && { brouette: p.mene!.brouette }), ...(quai && { quai }) };
}
/** Mètres à marcher de là jusqu'à ce but, à pied ; null : on n'y va pas, ou l'on a assez cherché pour cette minute. */
export function longueurAPied(m: Monde, p: Personne, de: Vec, but: But): number | null {
  if (m.budget <= 0) return null;
  const { points } = chemin(m, p, 'pied', de, but);
  return points && longueurChemin(de, points);
}
/** Les brouettes que personne ne pousse ni ne va prendre. */
const brouettesLibres = (m: Pick<Monde, 'sim'>, p: Personne): Charrette[] => (m.sim.attelage?.brouettes ?? []).filter((c) => !m.sim.personnes.some((q) => q.id !== p.id && (q.mene?.brouette === c.id || (q.activite.attele && q.activite.attele !== 'non' && q.activite.attele.brouette === c.id))));
/** Ce qu'il peut prendre pour porter : avec quoi, et où c'est. */
interface Facon extends Vec { avec: 'bat' | 'charrette' | 'brouette'; bete?: Bete; id?: string }
/**
 * Avec quoi il a le droit de porter, de lui-même. Un transporteur : une brouette, et la bête ou la charrette qu'on lui a CONFIÉES, rien d'autre
 * (décision du créateur pour la charrette). Les autres : une bête au bât, comme avant, sauf celles qui sont confiées ; et la charrette, si on la leur confie.
 */
function facons(m: Monde, p: Personne): Facon[] {
  const a = m.sim.attelage!;
  const la = confieDe(p);
  const transporteur = p.statut === 'solde' && p.vocation === 'transporteur';
  const l: Facon[] = a.betes.filter((b) => (b.id === la?.bete || (!transporteur && a.seul !== false)) && !refusDe(m, b, 'bat', p)).map((b) => ({ avec: 'bat', bete: b, x: b.x, y: b.y }));
  const c = la?.charrette !== undefined ? charretteDe(m.sim, la.charrette) : undefined;
  const b = c && beteDe(m.sim, la!.bete);
  if (b && !refusDe(m, b, 'charrette', p) && libres(m, p).includes(c)) l.push({ avec: 'charrette', bete: b, id: c.id, x: c.x, y: c.y });
  if (transporteur && a.brouettes && m.climat.neige <= ATTELAGE.neige) {
    const pres = brouettesLibres(m, p).sort((x, y) => Number(y.id === p.mene?.brouette) - Number(x.id === p.mene?.brouette) || Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0];
    if (pres) l.push({ avec: 'brouette', id: pres.id, x: pres.x, y: pres.y });
  }
  return l;
}
/** Vaut-il la peine de prendre une bête au bât, ou une brouette, pour ce transport ? La charrette ne sort que sur ordre (`conduire`), ou confiée. `charges` : charges d'homme en tout. */
export function pourPorter(m: Monde, p: Personne, de: But, vers: But, charges: number): NonNullable<Activite['attele']> {
  const a = m.sim.attelage;
  if (!a || (a.seul === false && !p.confie && !a.brouettes) || charges < (a.brouettes ? BROUETTE.min : ATTELAGE.min) || m.budget <= 0) return 'non';
  const l = facons(m, p).filter((f) => f.avec === 'brouette' || charges >= ATTELAGE.min);
  if (!l.length || !dehorsIci(m, de)) return 'non';
  const pas = chemin(m, p, 'pied', de, vers).points;
  if (!pas) return 'non';
  const pied = longueurChemin(de, pas);
  const quai = quaiSur(m, de, pas, vers);
  const but = quai ?? vers;
  /** À pied, la bête restée devant la porte, ou à l'entrée d'une cour encombrée, d'un côté comme de l'autre. */
  const bras = quai ? { x: quai.x, y: quai.y } : undefined;
  const jusque = bras ? pas.slice(0, Math.max(1, pas.findIndex((x) => x.x === bras.x && x.y === bras.y) + 1)) : pas;
  const cours = a.betes.length ? Math.min(pied, (quai?.reste ?? 0) + aPiedDepuis(m, de, pas) + aPiedDepuis(m, jusque[jusque.length - 1] ?? de, [...jusque.slice(0, -1)].reverse().concat(de))) : 0;
  let mieux: Attele | null = null;
  let duree = 2 * pied * Math.ceil(charges - 1e-6) * (1 - ATTELAGE.gain);
  const parMinute = 0.5;
  for (const { avec, bete: b, id, x, y } of l) {
    const dedans = avec === 'brouette' ? quai?.reste ?? 0 : cours;
    const menee = avec === 'brouette' ? p.mene?.brouette === id : p.mene?.bete === b!.id;
    const attelee = menee && p.mene!.avec === avec;
    // Pour la charrette : la bête d'abord, puis la charrette où elle attend.
    const chercher = attelee ? 0 : (menee ? 0 : Math.hypot((b?.x ?? x) - p.x, (b?.y ?? y) - p.y)) + (avec === 'charrette' ? Math.hypot(b!.x - x, b!.y - y) : 0);
    if (chercher > ATTELAGE.loin) continue;
    const detour = Math.hypot(x - de.x, y - de.y);
    const voyages = Math.ceil((charges * CAPACITE_PORTAGE) / forceAvec(m.sim, avec, b?.id) - 1e-6);
    const allure = avec === 'brouette' ? (BROUETTE.allure[0] + BROUETTE.allure[1]) / 2 : ((ALLURES[avec][b!.espece][0] + ALLURES[avec][b!.espece][1]) / 2) * entrain(b!);
    // La brouette est souvent sur sa route : on ne compte que le détour.
    const approche = avec === 'brouette' ? Math.max(0, chercher + detour * 1.1 - Math.hypot(p.x - de.x, p.y - de.y)) : chercher + detour * 1.1;
    const temps = approche + (attelee ? 0 : ATTELAGE.minutes[avec] * parMinute) + 2 * ATTELAGE.charger * charges * parMinute + 2 * Math.max(0, pied - dedans) * voyages * allure + 2 * dedans * Math.ceil(charges - 1e-6);
    if (temps >= duree) continue;
    // Passe-t-elle vraiment, de là où elle est jusqu'au tas, puis du tas à la réserve ?
    const depuis = menee && (attelee || avec === 'bat') ? p : { x, y };
    const la = chemin(m, p, avec, caseLibre(grille(m), depuis) ?? depuis, { ...de, portee: Math.max(de.portee, 1.2) });
    if (!la.points || !chemin(m, p, avec, la.points.at(-1) ?? depuis, but).points) continue;
    [mieux, duree] = [{ bete: b?.id ?? '', avec, ...(avec === 'charrette' && { charrette: id! }), ...(avec === 'brouette' && { brouette: id! }), ...(quai && { quai }) }, temps];
  }
  return mieux ?? 'non';
}
/** Une minute pour aller chercher la bête, la harnacher. `pret` : c'est fait. */
export function prendreBete(m: Monde, p: Personne, voulu: Attele, rejoindre: Rejoindre): { p: Personne; pret: boolean } {
  const rate = (q: Personne): { p: Personne; pret: boolean } => ({ p: { ...detacher(m, q), chemin: [], activite: { ...sansReste(q.activite), attele: 'non' } }, pret: false });
  if (p.mene?.bete === voulu.bete && p.mene.avec === voulu.avec && p.mene.charrette === voulu.charrette && p.mene.brouette === voulu.brouette) return { p, pret: true };
  if (voulu.avec === 'brouette') {
    const la = brouettesLibres(m, p).find((c) => c.id === voulu.brouette);
    if (!la) return rate(p);
    if (p.mene) p = detacher(m, p);
    const r = rejoindre(m, p, { x: la.x, y: la.y, portee: 1.2 });
    if (r.ou !== 'la') return r.ou === 'route' ? { p: r.p, pret: false } : rate(p);
    return { p: { ...r.p, chemin: [], mene: { bete: '', avec: 'brouette', brouette: la.id } }, pret: false };
  }
  const b = beteDe(m.sim, voulu.bete);
  if (!b || refusDe(m, b, voulu.avec, p)) return rate(p);
  const a = p.activite;
  if (a.reste !== undefined && a.reste > 0) {
    if (a.reste > DT) return { p: { ...p, activite: { ...a, reste: a.reste - DT } }, pret: false };
    // Le harnais est prêt, mais elle n'y est pas encore : on ne l'y pose pas, elle finit d'y marcher.
    const la = p.mene?.bete === b.id ? placeAttelee(m, p, b) : null;
    if (la && (Math.hypot(la.x - b.x, la.y - b.y) > PLACE.arrivee || Math.abs(Math.sin((la.angle - b.angle) / 2)) > 0.02)) return { p, pret: false };
    changerBete(m, b.id, { meneur: p.id });
    if (voulu.avec === 'charrette') {
      atteler(m, b, voulu.charrette!);
      p = { ...p, porte: reprendreCharge(m, voulu.charrette!, p.porte) };
    }
    return { p: { ...p, activite: sansReste(a), mene: { bete: b.id, avec: voulu.avec, ...(voulu.charrette !== undefined && { charrette: voulu.charrette }) } }, pret: false };
  }
  // La charrette et l'araire restent où on les a laissés : il y mène la bête d'abord.
  if (voulu.avec === 'charrette' && !libres(m, p).some((c) => c.id === voulu.charrette)) return rate(p);
  if (voulu.charrette === CHARIOT) libererCharrette(m);
  const la = voulu.avec === 'charrette' ? charretteDe(m.sim, voulu.charrette)! : voulu.avec === 'araire' ? m.sim.attelage!.araire! : null;
  if (p.mene?.bete !== b.id) {
    if (p.mene) p = detacher(m, p);
    const r = rejoindre(m, p, { x: b.x, y: b.y, portee: 1.3 });
    if (r.ou === 'impossible') return rate(p);
    if (r.ou === 'route') return { p: r.p, pret: false };
    p = r.p;
    if (la) {
      changerBete(m, b.id, { meneur: p.id });
      return { p: { ...p, chemin: [], mene: { bete: b.id, avec: 'bat' } }, pret: false };
    }
  }
  if (la) {
    const devant = voulu.avec === 'charrette' ? devantLaCharrette(m, p, b.espece, voulu.charrette!) : { x: la.x, y: la.y, portee: 1.6 };
    if (!devant) return rate(p);
    const r = rejoindre(m, p, devant);
    if (r.ou === 'impossible') return rate(p);
    if (r.ou === 'route') return { p: r.p, pret: false };
    p = r.p;
  }
  return { p: { ...p, chemin: [], activite: { ...p.activite, reste: ATTELAGE.minutes[voulu.avec] / 60 } }, pret: false };
}
/** Là où il se tient, la bête derrière lui, quand elle entre à reculons entre les brancards. On tourne la charrette à la main si le devant est pris. */
function devantLaCharrette(m: Monde, p: Personne, espece: EspeceBete, id: string): But | null {
  const c = charretteDe(m.sim, id)!;
  const d = TRAIN.pivot + TRAIN.brancards[espece] + TRAIN.menee[espece];
  const g = grille(m);
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const angle = c.angle + (k * Math.PI) / 4;
    const la = { x: c.x + u(angle).x * d, y: c.y + u(angle).y * d };
    if (!coutEn(g, la) || !voieLibre(g, c, la) || !chemin(m, p, 'bat', p, { ...la, portee: 0.45 }).points) continue;
    if (k) changerCharrette(m, id, { angle });
    return { ...la, portee: 0.45 };
  }
  return null;
}
const sansReste = ({ reste: _reste, ...a }: Activite): Activite => a;
/** La caravane enfin vide devient sa charrette : ce qu'elle gardait au sec reste là, sous sa bâche. */
function libererCharrette(m: Monde): void {
  const o = m.etat.exterieurs.find((e) => e.id === m.sim.caravane?.objetId);
  if (!o) return;
  const s = m.sim.stocks.find((x) => x.objetId === o.id);
  if (s && !estVide(s.contenu)) {
    const la = caseLibre(grille(m), { x: o.x + LIBRE_CARAVANE.x, y: o.y + LIBRE_CARAVANE.y }, 6) ?? o;
    ajouterA(m.sim.stocks, { id: nouvelId(m, 'bache'), genre: 'sol', x: la.x, y: la.y, contenu: s.contenu, baluchon: true });
    remplacer(m.sim.stocks, { ...s, contenu: {} });
  }
  m.etat = { ...m.etat, exterieurs: m.etat.exterieurs.filter((e) => e !== o) };
  changerCharrette(m, CHARIOT, { x: o.x, y: o.y, angle: o.angle - Math.PI / 2 });
}
const u = (a: number): Vec => ({ x: Math.cos(a), y: Math.sin(a) });
/** La bête prend sa place entre les brancards. */
/** Où elle se place pour être attelée, tournée comme il faut : entre les brancards, ou devant l'araire et lui derrière. Null : ce n'est pas ce qu'on lui fait. */
function placeAttelee(m: Pick<Monde, 'sim' | 'etat' | 'labours'>, p: Personne, b: Bete): Pose3 | null {
  const { attele, reste, etape } = p.activite;
  if (reste === undefined || etape === 'faire' || p.mene?.avec !== 'bat' || !attele || attele === 'non' || attele.bete !== b.id) return null;
  const c = attele.avec === 'charrette' ? charretteDe(m.sim, attele.charrette) : undefined;
  if (c) {
    const d = TRAIN.pivot + TRAIN.brancards[b.espece];
    return { x: c.x + u(c.angle).x * d, y: c.y + u(c.angle).y * d, angle: c.angle };
  }
  const ar = attele.avec === 'araire' ? m.sim.attelage?.araire : undefined;
  if (!ar) return null;
  const vers = Math.hypot(ar.x - p.x, ar.y - p.y) > 0.3 ? Math.atan2(ar.y - p.y, ar.x - p.x) : ar.angle;
  const d = TRAIN.soc + TRAIN.araire[b.espece];
  const g = grilleDe(m.etat, m.labours);
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const angle = vers + (k * Math.PI) / 4;
    const la = { x: p.x + u(angle).x * d, y: p.y + u(angle).y * d };
    if (coutEn(g, la) && voieLibre(g, p, la)) return { ...la, angle };
  }
  return { x: b.x, y: b.y, angle: b.angle };
}
/** Elle y marche, puis s'y tourne. */
function sePlacerAttelee(b: Pose3, la: Pose3, minutes: number): Pose3 {
  if (Math.hypot(la.x - b.x, la.y - b.y) > PLACE.arrivee) return versSaPlace(b, la, minutes);
  return { x: b.x, y: b.y, angle: tourner(b.angle, la.angle, TRAIN.virage.bat * minutes) };
}
function atteler(m: Monde, b: Bete, id: string): void {
  const c = charretteDe(m.sim, id)!;
  const d = TRAIN.pivot + TRAIN.brancards[b.espece];
  changerBete(m, b.id, { x: c.x + u(c.angle).x * d, y: c.y + u(c.angle).y * d, angle: c.angle });
}
/** Ce que gardait la charrette passe à qui la mène. */
function reprendreCharge(m: Monde, id: string, porte: Contenu): Contenu {
  const s = m.sim.stocks.find((x) => x.charrette === id);
  if (!s) return porte;
  retirer(m.sim.stocks, s.id);
  return entrees(s.contenu).reduce((c, [r, q]) => changer(c, r, q), porte);
}
/** Il l'attache là où elle est, et laisse là ce qu'elle tirait. Ce qui ne tient pas dans ses bras reste à terre. */
export function detacher(m: Monde, p: Personne): Personne {
  if (p.monture !== undefined) p = oublierMonture(m, p);
  if (!p.mene) return p;
  const { mene, ...libre } = p;
  const g = grille(m);
  const b = beteDe(m.sim, mene.bete);
  if (b) {
    const loin = Math.hypot(b.x - p.x, b.y - p.y);
    // Elle reste où elle est, une clôture ou une porte entre eux compris : on ne la pose pas à ses pieds. Sauf si l'on n'y tient pas debout, ou enfermée dans une maison.
    const bonne = coutEn(g, b) > 0 && (dehorsIci(m, b) || ouAttendre(m, b)) && (mene.avec === 'bat' || mene.avec === 'charrette' || loin < 6) ? b : ((dehorsIci(m, p) ? caseLibre(g, p, 3) : dehorsPres(m, p)) ?? p);
    // Elle attendra à côté du tas ou du chantier, pas dessus : elle y va à son pas.
    // Au ras de l'eau ou d'un tronc, où l'on ne tient pas debout : elle regagne à pied la case d'à côté, sans y être posée.
    const pied = !coutEn(g, b) && (mene.avec === 'bat' || mene.avec === 'charrette') ? caseVisible(g, b, 2) : null;
    if (pied) {
      const la = pointCase(g, pied.x, pied.y);
      changerBete(m, mene.bete, { meneur: undefined, va: [la, ...(ouAttendre(m, { ...b, ...la }) ?? [])] });
    } else changerBete(m, mene.bete, { meneur: undefined, x: bonne.x, y: bonne.y, va: ouAttendre(m, { ...b, x: bonne.x, y: bonne.y }) });
  }
  // La brouette reste devant lui, ou à ses pieds s'il y a un mur.
  const br = brouetteDe(m.sim, mene.brouette);
  if (br && (!coutEn(g, br) || !voieLibre(g, p, br))) changerBrouette(m, br.id, { x: p.x, y: p.y });
  const c = charretteDe(m.sim, mene.charrette);
  if (c && !coutEn(g, c)) changerCharrette(m, c.id, { x: p.x, y: p.y });
  let { porte } = libre;
  if (c && !estVide(porte)) {
    // Son chargement l'attend dessus.
    const la = charretteDe(m.sim, c.id)!;
    ajouterA(m.sim.stocks, { id: nouvelId(m, 'charge'), genre: 'sol', x: la.x, y: la.y, contenu: porte, charrette: c.id });
    porte = {};
  }
  for (const [r, q] of entrees(porte)) {
    let trop = Math.min(q, (chargeDe(porte) - CAPACITE_PORTAGE) / poidsDe(r));
    if (trop <= 1e-6) continue;
    if (ENTIERES.has(r)) trop = Math.min(q, Math.ceil(trop - 1e-6));
    poserASol(m, r, trop, p.x, p.y);
    porte = changer(porte, r, -trop);
  }
  let ici: Vec = p;
  if (mene.avec === 'selle' && b) {
    const q = { x: p.x + u(b.angle).y * TRAIN.flanc, y: p.y - u(b.angle).x * TRAIN.flanc };
    if (coutSurPlace(g, q) && voieLibre(g, p, q)) ici = q;
  }
  return { ...libre, porte, x: ici.x, y: ici.y };
}

// ───────────── La charrette, sur ordre ─────────────

const NE_PASSE_PAS = 'La charrette ne passe pas par là : ni bois, ni gué, ni portail étroit.';
/** La bête qui la tirera : celle qu'il mène, sinon le cheval, sinon l'âne. Ou pourquoi aucune ne le peut. */
export function beteDeTrait(m: Monde, p: Personne, quoi: Conduite = 'conduire', voulue?: string, lieu?: Vec): { bete: string; charrette: string } | { raison: string } {
  const l = [...(m.sim.attelage?.betes ?? [])].sort((x, y) => Number(y.id === p.mene?.bete) - Number(x.id === p.mene?.bete) || Number(y.espece === 'cheval') - Number(x.espece === 'cheval'));
  const bonne = l.find((b) => !refusDe(m, b, 'charrette', p));
  if (bonne) {
    // Celle qu'on a dite, celle qu'il mène, sinon la plus proche ; pour décharger, une qui porte quelque chose.
    const pleine = (c: Charrette): boolean => m.sim.stocks.some((s) => s.charrette === c.id) || (p.mene?.charrette === c.id && !estVide(p.porte));
    const o = lieu ?? p;
    const lc = libres(m, p).filter((c) => voulue === undefined || c.id === voulue);
    const c = lc.sort((x, y) => Number(y.id === p.mene?.charrette) - Number(x.id === p.mene?.charrette) || (quoi === 'decharger' ? Number(pleine(y)) - Number(pleine(x)) : 0) || Math.hypot(x.x - o.x, x.y - o.y) - Math.hypot(y.x - o.x, y.y - o.y))[0];
    return c ? { bete: bonne.id, charrette: c.id } : { raison: 'Cette charrette est déjà prise, ou n’est plus là.' };
  }
  return { raison: (l.length && refusDe(m, l.at(-1)!, 'charrette', p)) || PAS_ACTIF };
}
const vivresDuSac = (s: Stock): boolean => entrees(s.contenu).every(([r]) => tientDansLeSac(r));
/** La réserve ou le foyer que l'on a touché, plein ou vide. */
const toucheReserve = (m: Monde, o: Vec): Stock | undefined => m.sim.stocks.filter((s) => s.genre !== 'sol' && Math.hypot(s.x - o.x, s.y - o.y) <= (conteneursDe(m.etat).get(s.id)?.rayon ?? 0.3) + 0.4).sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))[0];
/**
 * Ce que l'on charge en touchant là : la réserve touchée ; sinon les tas des alentours et le sac du départ ; à défaut, la réserve la plus
 * proche. Du sac, on laisse les vivres et les graines au sec tant qu'il y a autre chose à prendre.
 */
function aCharger(m: Monde, o: Vec): { s: Stock; charge: [IdRessource, number][] }[] {
  const loin = (s: Stock): number => Math.hypot(s.x - o.x, s.y - o.y);
  const touchee = toucheReserve(m, o);
  if (touchee) return touchee.genre === 'reserve' && !estVide(touchee.contenu) ? [{ s: touchee, charge: entrees(touchee.contenu) }] : [];
  // Un tas resté au fond de la mine est sous ses pieds, pas à portée de bras.
  const autour = m.sim.stocks.filter((s) => !s.charrette && s.etage === undefined && s.genre !== 'foyer' && !estVide(s.contenu) && loin(s) <= ATTELAGE.ramasse).sort((a, b) => loin(a) - loin(b));
  const tas = autour.filter((s) => s.genre === 'sol' && !(s.baluchon && vivresDuSac(s)));
  const l = tas.length ? tas : autour.slice(0, 1);
  return l.map((s) => ({ s, charge: entrees(s.contenu).filter(([r]) => !s.baluchon || vivresDuSac(s) || !tientDansLeSac(r)) }));
}
/** Pourquoi il n'y a rien à charger là : à dire au joueur. */
function rienACharger(m: Monde, o: Vec): string {
  const s = toucheReserve(m, o);
  return s?.genre === 'foyer' ? 'Ce bois est gardé pour le feu : touche plutôt un tas, ton sac ou une réserve.' : s ? 'Cette réserve est vide : il n’y a rien à y charger.' : 'Il n’y a rien à charger ici : touche un tas, ton sac ou une réserve.';
}
const chargee = (m: Pick<Monde, 'sim'>): boolean => m.sim.stocks.some((s) => s.charrette) || m.sim.personnes.some((p) => p.mene?.avec === 'charrette' && !estVide(p.porte));
/** Pourquoi cet ordre est impossible ; null : il peut le donner. */
export function refusDeConduire(m: Monde, p: Personne, quoi: Conduite, lieu: Vec | undefined, vers: string | undefined, charrette?: string): string | null {
  const b = beteDeTrait(m, p, quoi, charrette, lieu);
  if ('raison' in b) return b.raison;
  const charge = quoi === 'charger' && lieu && Number.isFinite(lieu.x) && Number.isFinite(lieu.y) ? aCharger(m, lieu) : [];
  if (lieu && !charge.length && quoi === 'charger' && toucheReserve(m, lieu)) return rienACharger(m, lieu);
  if (lieu && !charge.length && !(Number.isFinite(lieu.x) && Number.isFinite(lieu.y) && coutEn(grille(m), lieu) > 0)) return 'La charrette ne peut pas aller là.';
  if (quoi !== 'decharger' && !lieu) return 'Touche l’endroit où mener la charrette.';
  if (quoi === 'charger' && !charge.length) return rienACharger(m, lieu!);
  if (quoi === 'decharger' && !chargee(m) && !p.ordres.some((o) => o.quoi === 'charger')) return 'La charrette est vide.';
  return vers !== undefined && !m.sim.stocks.some((s) => s.id === vers && s.genre === 'reserve') ? 'Cette réserve n’existe plus.' : null;
}
/** Une minute à mener la charrette. `refus` : ce qui l'en empêche, à dire. */
export function conduire(m: Monde, p0: Personne, rejoindre: Rejoindre): { p: Personne; fini?: true; refus?: string } {
  const a = p0.activite;
  if (!a.attele || a.attele === 'non') return { p: p0, fini: true, refus: NE_PASSE_PAS };
  if (a.etape === 'faire') return a.reste! > DT ? { p: { ...p0, activite: { ...a, reste: a.reste! - DT } } } : a.quoi === 'charger' ? { p: p0, fini: true } : { p: { ...p0, activite: sansReste({ ...a, etape: 'aller' }) } };
  const pris = prendreBete(m, p0, a.attele, rejoindre);
  if (!pris.pret) return { p: pris.p };
  let { p } = pris;
  const pause = (charges: number, plus = 0): Personne => ({ ...p, chemin: [], activite: { ...p.activite, etape: 'faire', reste: Math.max(DT, (charges * ATTELAGE.charger) / 60 + plus) } });
  let quaiDeCharge: Quai | undefined;
  if (a.quoi !== 'decharger' || a.lieu) {
    // Une réserve se charge du bord ; si elle est dans la maison, la charrette attend devant la porte.
    const reserve = a.quoi === 'charger' ? aCharger(m, a.lieu!).find((x) => x.s.genre === 'reserve')?.s : undefined;
    if (reserve && (a.vers !== reserve.id || p.activite.attele === undefined)) {
      const { quai } = suiteDuVoyage(m, p, abordStock(m.etat, reserve));
      const { quai: _quai, ...attele } = a.attele;
      p = { ...p, activite: { ...p.activite, vers: reserve.id, attele: { ...attele, ...(quai && { quai }) } } };
    }
    quaiDeCharge = reserve && p.activite.attele !== 'non' ? p.activite.attele?.quai : undefined;
    const bord = reserve && abordStock(m.etat, reserve);
    const r = rejoindre(m, p, quaiDeCharge ? { x: quaiDeCharge.x, y: quaiDeCharge.y, portee: quaiDeCharge.portee } : bord ? { ...bord, portee: Math.max(2.5, bord.portee) } : { ...a.lieu!, portee: a.quoi === 'conduire' ? 1 : 2.5 });
    if (r.ou === 'impossible') return { p: r.p, fini: true, refus: NE_PASSE_PAS };
    if (r.ou === 'route') return { p: r.p };
    p = r.p;
    if (a.quoi === 'conduire') return { p, fini: true };
    if (a.quoi === 'decharger') {
      for (const [r2, q] of entrees(p.porte)) poserASol(m, r2, q, p.x, p.y);
      return { p: { ...p, porte: {} }, fini: true };
    }
    let { porte } = p;
    const avant = chargeDe(porte);
    let libre = portage(m, p) - avant;
    for (const { s, charge } of aCharger(m, a.lieu!)) for (const [res, q0] of charge) {
      const q = sansCouper(res, Math.min(q0, libre / poidsDe(res)));
      if (q <= 1e-6 || !prendSorte(p, porte, res)) continue;
      const la = m.sim.stocks.find((x) => x.id === s.id);
      if (!la) break;
      prendre(m, la, res, q);
      porte = changer(porte, res, q);
      libre -= q * poidsDe(res);
    }
    const charges = (chargeDe(porte) - avant) / CAPACITE_PORTAGE;
    if (charges <= 1e-6) return { p, fini: true, refus: libre < 0.5 ? 'La charrette est pleine : décharge-la d’abord.' : aCharger(m, a.lieu!).length ? 'La charrette porte déjà quatre sortes de choses : décharge-la d’abord.' : rienACharger(m, a.lieu!) };
    p = { ...p, porte };
    return { p: pause(charges, quaiDeCharge ? (2 * quaiDeCharge.reste * Math.ceil(charges - 1e-6)) / ALLURE : aBras(m, p, charges)) };
  }
  if (estVide(p.porte)) return { p, fini: true };
  // Décharger : la réserve choisie, sinon celle qui convient à chaque sorte, l'une après l'autre.
  const vers = a.vers !== undefined ? stockDe(m, a.vers) : entrees(p.porte).map(([r, q]) => reservePour(m, r, q, p)).find((s) => s && s.genre === 'reserve');
  const prend = vers ? entrees(p.porte).filter(([r]) => placePour(m.etat, vers, r) > 0.01) : [];
  if (!vers || !prend.length) return { p, fini: true, refus: phraseSansPlace(m.etat, m.sim.stocks, entrees(p.porte)[0]![0]) };
  if (p.activite.vers !== vers.id || !a.attele.quai) {
    // Où s'arrêter, si elle est dans la maison.
    const { quai } = suiteDuVoyage(m, p, abordStock(m.etat, vers));
    if (quai && p.activite.attele !== 'non') p = { ...p, activite: { ...p.activite, attele: { ...a.attele, quai } } };
  }
  const quai = p.activite.attele !== 'non' ? p.activite.attele?.quai : undefined;
  const r = rejoindre(m, p, quai ? { x: quai.x, y: quai.y, portee: quai.portee } : { ...abordStock(m.etat, vers), portee: Math.max(2, abordStock(m.etat, vers).portee) });
  if (r.ou === 'impossible') return { p: r.p, fini: true, refus: NE_PASSE_PAS };
  if (r.ou === 'route') return { p: r.p };
  p = r.p;
  let { porte } = p;
  for (const [res, q0] of prend) {
    const la = stockDe(m, vers.id)!;
    const q = Math.min(q0, placePour(m.etat, la, res));
    if (q <= 1e-9) continue;
    deposer(m, la, res, q);
    porte = changer(porte, res, -q);
  }
  const charges = (chargeDe(p.porte) - chargeDe(porte)) / CAPACITE_PORTAGE;
  p = { ...p, porte, activite: { ...p.activite, attele: { bete: a.attele.bete, avec: 'charrette', charrette: a.attele.charrette! } } };
  return { p: pause(charges, quai ? (2 * quai.reste * Math.ceil(charges - 1e-6)) / ALLURE : aBras(m, p, charges)) };
}

// ───────────── À cheval ─────────────

/** On n'y passe pas monté : un bois, la glace, un gué, une maison. */
const pasEnSelle = (m: Monde, g: Grille, q: Vec): boolean => { const c = coutEn(g, q); return !c || Math.abs(c - MARCHE.foret) < 0.03 || Math.abs(c - MARCHE.glace) < 0.03 || !dehorsIci(m, q); };
/** Ce chemin à pied, fait à cheval jusqu'à la première porte de maison ; et ce qu'il coûte `a` pied, puis en selle, les bois à la longe. */
function aCheval(m: Monde, p: Vec, pas: readonly Vec[]): { points: Vec[]; a: number; cheval: number } {
  const g = grille(m);
  const r = { points: [] as Vec[], a: 0, cheval: 0 };
  /** Le morceau dégagé en cours : il ne remonte pas pour une clairière. */
  let clair = { c: 0, l: 0 };
  const finir = (): void => {
    r.cheval += clair.l < ATTELAGE.clair ? clair.c * ALLURES.bat.cheval[1] : clair.c * ALLURES.selle.cheval[1] + 2 * ATTELAGE.minutes.selle * ALLURE_MINUTE;
    clair = { c: 0, l: 0 };
  };
  let dehors = true;
  let de = p;
  for (const q of pas) {
    const l = Math.hypot(q.x - de.x, q.y - de.y);
    const n = Math.max(1, Math.ceil(l));
    for (let i = 1; i <= n; i++) {
      const x = { x: de.x + ((q.x - de.x) * i) / n, y: de.y + ((q.y - de.y) * i) / n };
      if (dehors && !dehorsIci(m, x)) {
        dehors = false;
        const avant = Math.max(0, i - 2) / n;
        if (i > 2) r.points.push({ x: de.x + (q.x - de.x) * avant, y: de.y + (q.y - de.y) * avant });
      }
      const libre = dehors && !pasEnSelle(m, g, x);
      const c = (coutEn(g, x) || MARCHE.gue) * (l / n);
      r.a += c;
      if (libre) clair = { c: clair.c + c, l: clair.l + l / n };
      else {
        finir();
        r.cheval += c * (dehors ? ALLURES.bat.cheval[1] : 1);
      }
    }
    if (dehors) r.points.push(q);
    de = q;
  }
  finir();
  return r;
}
/** Mètres faits à pied en une minute. */
const ALLURE_MINUTE = ALLURE / 60;
/** Un point barré à cheval, dans les `d` prochains mètres de son chemin ? */
function bienTotBarre(m: Monde, p: Personne, d: number): boolean {
  const g = grille(m);
  let de: Vec = p;
  let reste = d;
  for (const q of p.chemin) {
    const l = Math.hypot(q.x - de.x, q.y - de.y);
    const la = Math.min(l, reste);
    for (let s = Math.min(1, la); s > 0; s = s < la ? Math.min(la, s + 1) : 0) if (pasEnSelle(m, g, { x: de.x + ((q.x - de.x) * s) / l, y: de.y + ((q.y - de.y) * s) / l })) return true;
    reste -= la;
    if (reste <= 1e-6) return false;
    de = q;
  }
  return false;
}
/** En plein trajet : devant un bois, il met pied à terre et mène son cheval ; de l'autre côté, il remonte. */
export function monterOuMener(m: Monde, p: Personne): Personne {
  const { mene } = p;
  if (!mene || mene.geste || !p.chemin.length) return p;
  if (mene.avec === 'selle') return mene.bois && bienTotBarre(m, p, 2) ? { ...p, mene: { ...mene, geste: ATTELAGE.minutes.selle, descend: true, longe: true } } : p;
  const b = mene.longe && beteDe(m.sim, mene.bete);
  if (!b || pasEnSelle(m, grille(m), b) || pasEnSelle(m, grille(m), p) || refusDe(m, b, 'selle', p) || longueurChemin(p, p.chemin) < ATTELAGE.clair || Math.hypot(b.x - p.x, b.y - p.y) > 4) return p;
  // Il recule d'un pas jusqu'à la selle : de là aussi, la voie doit être libre.
  const q = { ...p, x: b.x, y: b.y, chemin: [{ x: p.x, y: p.y }, ...p.chemin] };
  return bienTotBarre(m, q, ATTELAGE.clair) ? p : { ...q, mene: { bete: b.id, avec: 'selle', bois: true, geste: ATTELAGE.minutes.selle } };
}
/** Le voyageur et son cheval, en selle ou à la longe. */
export const aSonCheval = (p: Personne): boolean => p.mene?.avec === 'selle' || p.mene?.longe === true;
/** Il quitte son cheval : en mettant pied à terre, ou en l'attachant s'il le menait. */
export const quitterCheval = (m: Monde, p: Personne): Personne => (p.mene?.avec === 'selle' ? descendre(p) : { ...detacher(m, p), chemin: [] });
/** Un chemin à cheval ; `bois` : il en traverse, le cheval à la longe. */
interface Monte { points: Vec[]; bois?: true }
/** Il s'y engage. */
export const suivreEnSelle = (p: Personne, { points, bois }: Monte): Personne => { const { bois: _bois, ...mene } = p.mene!; return { ...p, chemin: points, mene: { ...mene, ...(bois && { bois }) } }; };
/** Le chemin à cheval vers cet endroit, ou jusqu'au plus près où il passe : devant la porte, à la lisière. Null : à pied, cela vaut mieux. */
export function cheminMonte(m: Monde, p: Personne, but: But, min = ATTELAGE.trajet / 2): Monte | null {
  // Aussi loin qu'il irait à pied : c'est là que le cheval sert le plus.
  const pas = chemin(m, p, 'pied', p, but, 12_000, true).points;
  const pied = pas ? longueurChemin(p, pas) : 0;
  if (!pas || pied < min) return null;
  const gagne = (l: Vec[], reste: number): boolean => l.length > 0 && longueurChemin(p, l) * ALLURES.selle.cheval[1] + reste < pied * 0.9;
  if (dehorsIci(m, but)) {
    const r = chemin(m, p, 'selle', p, but, 6000).points;
    if (r && gagne(r, 0)) return { points: r };
  }
  // Une maison, un bois au bout : il suit le même chemin qu'à pied, et descend là où le cheval ne passe plus.
  const g = grille(m);
  // Arrêtés ensemble en plein voyage, ils repartent ensemble, même s'il reste surtout du bois.
  const ensemble = p.cheval !== undefined || p.mene?.longe === true || (!!p.mene && pied >= ATTELAGE.longue);
  if (pied >= ATTELAGE.longue || ensemble) {
    // Un long trajet : il garde son cheval jusqu'au bout, ou jusqu'à la porte d'une maison.
    const { points, a, cheval } = aCheval(m, p, pas);
    if (points.length && cheval < a * (ensemble ? 1.3 : 0.9)) return { points, bois: true };
  }
  const barre = (q: Vec): boolean => pasEnSelle(m, g, q);
  const la: Vec[] = [];
  let de: Vec = p;
  for (const q of pas) {
    const l = Math.hypot(q.x - de.x, q.y - de.y);
    const n = Math.ceil(l);
    let bon = 0;
    while (bon < n && !barre({ x: de.x + ((q.x - de.x) * (bon + 1)) / n, y: de.y + ((q.y - de.y) * (bon + 1)) / n })) bon++;
    if (bon < n) {
      if (bon > 1) la.push({ x: de.x + ((q.x - de.x) * (bon - 1)) / n, y: de.y + ((q.y - de.y) * (bon - 1)) / n });
      break;
    }
    la.push(q);
    de = q;
  }
  return gagne(la, pied - longueurChemin(p, la)) ? { points: la } : null;
}
/** Celui qui l'attend depuis sa halte, même un peu loin ; un cheval prêt tout près ; ou celui qu'il a laissé au loin, si le détour en vaut la peine pour aller à `but`. */
export function chevalPret(m: Monde, p: Personne, but: Vec): Bete | undefined {
  const montoir = (x: Bete): number => (resteAuLoin(x) ? Math.max(ATTELAGE.montoir, 0.5 * Math.hypot(but.x - p.x, but.y - p.y)) : ATTELAGE.montoir);
  const l = (m.sim.attelage?.betes ?? []).filter((x) => x.espece === 'cheval' && (x.id === p.cheval || Math.hypot(x.x - p.x, x.y - p.y) <= montoir(x)) && !refusDe(m, x, 'selle', p));
  return l.find((x) => x.id === p.cheval) ?? l[0];
}
/** Un cheval prêt tout près, pour un long trajet : il va d'abord à lui. Null : il part à pied. */
export function enSelle(m: Monde, p: Personne, but: But): Personne | null {
  const a = m.sim.attelage;
  if (!a || a.seul === false || p.statut !== 'joueur' || p.mene || p.monture !== undefined || p.aDeux || p.perche || p.visite || p.etal || Math.hypot(but.x - p.x, but.y - p.y) < ATTELAGE.trajet * 0.7 || chargeDe(p.porte) > CAPACITE_PORTAGE + 1e-6) return null;
  const b = chevalPret(m, p, but);
  // Il rentre du côté de son piquet : il le ramène, même si le chemin n'est presque que du bois.
  if (b && resteAuLoin(b) && Math.hypot(but.x - b.piquet.x, but.y - b.piquet.y) < 0.5 * Math.hypot(b.x - b.piquet.x, b.y - b.piquet.y)) p = { ...p, cheval: b.id };
  if (!b || !cheminMonte(m, { ...p, x: b.x, y: b.y }, but, ATTELAGE.trajet)) return null;
  const la = chemin(m, p, 'pied', p, { x: b.x, y: b.y, portee: 1.1 }).points;
  if (!la) return null;
  changerBete(m, b.id, { meneur: p.id });
  const q = { ...p, monture: b.id, chemin: la };
  return la.length ? q : aSaMonture(m, q);
}
export function oublierMonture(m: Monde, p: Personne): Personne {
  const { monture, ...q } = p;
  if (monture !== undefined && beteDe(m.sim, monture)?.meneur === p.id) changerBete(m, monture, { meneur: undefined });
  return q;
}
/** Il est arrivé à son cheval : il monte. S'il n'y est pas, il y renonce. */
export function aSaMonture(m: Monde, p: Personne): Personne {
  const b = beteDe(m.sim, p.monture);
  if (!b || Math.hypot(b.x - p.x, b.y - p.y) > 1.5 || refusDe(m, b, 'selle', p)) return oublierMonture(m, p);
  const { monture: _monture, ...q } = p;
  return { ...q, x: b.x, y: b.y, chemin: [], mene: { bete: b.id, avec: 'selle', geste: ATTELAGE.minutes.selle } };
}
export const descendre = (p: Personne): Personne => ({ ...p, chemin: [], mene: { ...p.mene!, geste: ATTELAGE.minutes.selle, descend: true } });
/** Une minute à monter, ou à mettre pied à terre. */
export function gesteDeSelle(m: Monde, p: Personne): Personne {
  const { geste, descend, ...mene } = p.mene!;
  if (geste! > 1) return { ...p, mene: { ...p.mene!, geste: geste! - 1 } };
  // Il garde la longe en main : le bois passé, il remontera.
  if (descend && mene.longe) {
    const b = beteDe(m.sim, mene.bete);
    const q = b && { x: p.x + u(b.angle).y * TRAIN.flanc, y: p.y - u(b.angle).x * TRAIN.flanc };
    const g = grille(m);
    return { ...p, ...(q && coutSurPlace(g, q) && voieLibre(g, p, q) && { x: q.x, y: q.y }), mene: { bete: mene.bete, avec: 'bat', longe: true } };
  }
  return descend ? detacher(m, { ...p, mene }) : { ...p, mene };
}

// ───────────── Ce qui suit, derrière lui ou devant ─────────────

interface Pose3 { x: number; y: number; angle: number }
const tourner = (de: number, vers: number, max: number): number => de + Math.max(-max, Math.min(max, Math.atan2(Math.sin(vers - de), Math.cos(vers - de))));
/** Où sont la bête et ce qu'elle tire quand son meneur arrive en `p`, après `minutes` (0..1) : elle suit à la longe, la charrette suit la bête, sans jamais glisser de côté. */
export function suivreMeneur(avec: Exclude<Mene['avec'], 'brouette'>, espece: EspeceBete, b: Pose3, c: Pose3 | undefined, p: Vec, minutes: number): { bete: Pose3; charrette?: Pose3; araire?: Pose3 } {
  if (avec === 'selle' || avec === 'araire') {
    const d = avec === 'selle' ? 0 : TRAIN.soc + TRAIN.araire[espece];
    const avant = { x: b.x - u(b.angle).x * d, y: b.y - u(b.angle).y * d };
    const l = Math.hypot(p.x - avant.x, p.y - avant.y);
    const angle = l > 0.005 && l < 3 ? tourner(b.angle, Math.atan2(p.y - avant.y, p.x - avant.x), TRAIN.virage[avec] * minutes) : b.angle;
    return { bete: { x: p.x + u(angle).x * d, y: p.y + u(angle).y * d, angle }, ...(avec === 'araire' && { araire: { x: p.x + u(angle).x * TRAIN.soc, y: p.y + u(angle).y * TRAIN.soc, angle } }) };
  }
  const longe = TRAIN.menee[espece];
  const loin = Math.hypot(p.x - b.x, p.y - b.y);
  // Elle tourne à son rythme, puis avance : elle ne recule ni ne glisse, et rattrape son retard en allongeant le pas.
  const vers = Math.atan2(p.y - b.y, p.x - b.x);
  // S'il la frôle, elle ne se tourne pas ; et peu à peu à mesure qu'il s'écarte, sans quoi la charrette, au bout, pivotait d'un coup.
  const angle = tourner(b.angle, vers, TRAIN.virage[avec] * minutes * Math.max(0, Math.min(1, (loin - 0.5) / 0.5)));
  const pas = Math.min(Math.max(0, loin - longe) * Math.max(0, Math.cos(vers - angle)), TRAIN.pas * minutes);
  const bete = { x: b.x + u(angle).x * pas, y: b.y + u(angle).y * pas, angle };
  if (avec !== 'charrette' || !c) return { bete };
  const br = TRAIN.brancards[espece];
  const pivot = { x: bete.x - u(angle).x * br, y: bete.y - u(angle).y * br };
  let caisse = Math.hypot(pivot.x - c.x, pivot.y - c.y) > 0.3 ? Math.atan2(pivot.y - c.y, pivot.x - c.x) : c.angle;
  caisse = angle + Math.max(-TRAIN.braquage, Math.min(TRAIN.braquage, Math.atan2(Math.sin(caisse - angle), Math.cos(caisse - angle))));
  return { bete, charrette: { x: pivot.x - u(caisse).x * TRAIN.pivot, y: pivot.y - u(caisse).y * TRAIN.pivot, angle: caisse } };
}
/** Où est la brouette quand il arrive en `p` : devant lui, dans le sens où il va. */
export function pousser(b: Pose3, p: Vec, minutes: number): Pose3 {
  const avant = { x: b.x - u(b.angle).x * BROUETTE.devant, y: b.y - u(b.angle).y * BROUETTE.devant };
  const l = Math.hypot(p.x - avant.x, p.y - avant.y);
  // Tout juste prise, elle peut être de travers : il se met derrière sans qu'elle saute.
  const angle = l > 0.005 ? tourner(b.angle, Math.atan2(p.y - avant.y, p.x - avant.x), l > 3 ? Math.PI : BROUETTE.virage * minutes) : b.angle;
  return { x: p.x + u(angle).x * BROUETTE.devant, y: p.y + u(angle).y * BROUETTE.devant, angle };
}
// ───────────── Où elle a le droit de se tenir ─────────────

/** De quoi reconnaître une liste d'une image à l'autre : `ouvrir` la recopie à chaque lecture. Tant que rien n'y a changé, c'est celle de l'état. */
const memeListe = (m: Pick<Monde, 'sim'> & Partial<Pick<Monde, 'origine'>>, quoi: 'stocks' | 'parcelles'): readonly [unknown, number] => { const l = m.sim[quoi]; const n = version(l); return [n ? l : m.origine?.[quoi] ?? l, n]; };
const rangees = memoire<ReadonlyMap<number, readonly Stock[]>>();
const COTE_RANGEE = 4;
const rangee = (x: number, y: number): number => Math.floor(y / COTE_RANGEE) * 4096 + Math.floor(x / COTE_RANGEE);
/** Les tas à terre, par carrés de quatre mètres : une cour en a des centaines. */
const tasParCarre = (m: Pick<Monde, 'sim'>): ReadonlyMap<number, readonly Stock[]> => rangees(memeListe(m, 'stocks'), () => {
  const r = new Map<number, Stock[]>();
  for (const s of m.sim.stocks) if (s.genre === 'sol' && !s.charrette && s.etage === undefined && !estVide(s.contenu)) { const k = rangee(s.x, s.y); const l = r.get(k); if (l) l.push(s); else r.set(k, [s]); }
  return r;
});
function tasPres(m: Pick<Monde, 'sim'>, p: Vec, d: number): { s: Stock; l: number }[] {
  const r: { s: Stock; l: number }[] = [];
  const par = tasParCarre(m);
  if (par.size) for (let y = p.y - d; ; y = Math.min(y + COTE_RANGEE, p.y + d)) {
    for (let x = p.x - d; ; x = Math.min(x + COTE_RANGEE, p.x + d)) {
      for (const s of par.get(rangee(x, y)) ?? []) { const l = Math.hypot(s.x - p.x, s.y - p.y); if (l < d && !r.some((q) => q.s === s)) r.push({ s, l }); }
      if (x >= p.x + d) break;
    }
    if (y >= p.y + d) break;
  }
  return r;
}
/** Y a-t-il un tas à terre à moins de `d` mètres ? */
const tasSous = (m: Pick<Monde, 'sim'>, p: Vec, d: number): boolean => tasPres(m, p, d).length > 0;
const semes = memoire<ReadonlySet<number>>();
/** Les cases des champs. */
const casesDeChamp = (m: Pick<Monde, 'sim'>): ReadonlySet<number> => semes(memeListe(m, 'parcelles'), () => new Set(m.sim.parcelles.flatMap((c) => c.cases.map((k) => k.y * 65536 + k.x))));
/** Une bête s'arrête-t-elle là ? Sur du sol libre : ni tas, ni objet, ni champ, ni maison ou chantier, ni devant une porte, ni sur une autre bête (décision du créateur). */
export function placeDeBete(m: Monde, p: Vec, sauf?: string): boolean {
  const g = grille(m);
  if (!coutEn(g, p) || casesDeChamp(m).has(Math.floor(p.y) * 65536 + Math.floor(p.x)) || tasSous(m, p, PLACE.tas) || porteProche(g, p, PLACE.porte)) return false;
  if (m.sim.attelage!.betes.some((b) => b.id !== sauf && Math.abs(b.x - p.x) < PLACE.bete && Math.hypot(b.x - p.x, b.y - p.y) < PLACE.bete)) return false;
  return ![[0, 0], [PLACE.mur, 0], [-PLACE.mur, 0], [0, PLACE.mur], [0, -PLACE.mur]].some(([dx, dy]) => pieceSous(m.etat, { x: p.x + dx!, y: p.y + dy! }));
}
/** Va-t-on tout droit de là à là, sans clôture ni mur (une porte passe), sans quitter la terre ferme ? */
function toutDroit(m: Monde, a: Vec, b: Vec): boolean {
  const g = grille(m);
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 4));
  if (!voieLibre(g, a, b, true)) return false;
  for (let i = 1; i < n; i++) if (!coutSurPlace(g, { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false;
  return true;
}
/** Le sol libre le plus proche où ELLE peut aller d'elle-même, de case en case : ni par une porte, ni par-dessus une clôture, ni dans l'eau. Dehors, elle n'entre pas dans une cour pour cela. */
function solLibre(m: Monde, b: Bete): Vec | null {
  const g = grille(m);
  const c = caseVisible(g, b, 1);
  if (!c) return null;
  const dehors = !encombre(m, b);
  const vues = new Set([c.y * g.cote + c.x]);
  for (const k of vues) {
    const [x, y] = [k % g.cote, Math.floor(k / g.cote)];
    const la = pointCase(g, x, y);
    if (dehors && vues.size > 1 && encombre(m, la)) continue;
    if (placeDeBete(m, la, b.id)) return la;
    const genes = pasDepuis(g, x, y);
    for (let d = 0; d < 4; d++) {
      const [u1, v] = [x + PAS[d]![0], y + PAS[d]![1]];
      if (((genes >> (2 * d)) & 3) < CLOTURE && coutCase(g, u1, v) && Math.hypot(u1 + 0.5 - b.x, v + 0.5 - b.y) <= PLACE.attente) vues.add(v * g.cote + u1);
    }
  }
  return null;
}
/** Elle se tourne vers cette place, puis y marche droit : de travers, elle avance à peine, sans quoi elle tournerait autour. */
function versSaPlace(b: Pose3, la: Vec, minutes: number): Pose3 {
  const cap = Math.atan2(la.y - b.y, la.x - b.x);
  const angle = tourner(b.angle, cap, TRAIN.virage.bat * minutes);
  const pas = Math.min(Math.hypot(la.x - b.x, la.y - b.y), TRAIN.pas * minutes) * Math.max(0, Math.cos(cap - angle)) ** 8;
  return { x: b.x + u(angle).x * pas, y: b.y + u(angle).y * pas, angle };
}
/** Une cour encombrée : trois choses ou plus autour de là, tas à terre et objets posés. Un tas seul, un puits seul n'en font pas une. */
export function encombre(m: Monde, p: Vec): boolean {
  const r = PLACE.cour;
  let n = tasPres(m, p, r).length;
  if (n < PLACE.choses) for (const e of objetsAutour(m.etat, { x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r })) if (ficheExterieur(e.type)?.categorie !== 'arbre' && Math.hypot(e.x - p.x, e.y - p.y) < r + rayonGenant(e) && estFait(m.etat, e.id)) n++;
  return n >= PLACE.choses;
}
/**
 * Le morceau de terrain d'un seul tenant autour de cette case, sans passer ni clôture, ni porte, ni portail, tient-il dans un carré de `cote` mètres ? La réponse ne dépend que du
 * terrain : c'est la même pour toutes ses cases, quel que soit l'ordre où on les demande. `vues` peut donc la garder pour toutes celles qu'on a parcourues.
 */
function tientDans(g: Grille, depart: number, cote: number, vues: Map<number, boolean>, libre: (x: number, y: number) => boolean): boolean {
  const connu = vues.get(depart);
  if (connu !== undefined) return connu;
  const file = new Set([depart]);
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  let petit = true;
  for (const k of file) {
    const [x, y] = [k % g.cote, Math.floor(k / g.cote)];
    [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    if (x1 - x0 >= cote || y1 - y0 >= cote) { petit = false; break; }
    const genes = pasDepuis(g, x, y);
    for (let d = 0; d < 4; d++) {
      const [u1, v] = [x + PAS[d]![0], y + PAS[d]![1]];
      if (((genes >> (2 * d)) & 3) < CLOTURE && coutCase(g, u1, v) && libre(u1, v)) file.add(v * g.cote + u1);
    }
  }
  for (const k of file) vues.set(k, petit);
  return petit;
}
const casesEncombrees = memoire<Map<number, boolean>>();
const casesEnserrees = memoire<Map<number, boolean>>();
const decor = (m: Monde): readonly unknown[] => [...memeListe(m, 'stocks'), m.etat.exterieurs, m.sim.faits, m.etat.simulation?.faits, grille(m).numero];
/**
 * De là, gagne-t-on le large sans traverser rien d'encombré, ni clôture, ni porte ? Sinon (`PLACE.large`) c'est l'intérieur d'une cour, si vide qu'en soit le milieu.
 * Des réserves bien espacées ne font pas une cour : on passe entre elles.
 */
export function degage(m: Monde, p: Vec): boolean {
  const g = grille(m);
  const de = decor(m);
  const [vues, pleines] = [casesEnserrees(de, () => new Map()), casesEncombrees(de, () => new Map())];
  const libre = (x: number, y: number): boolean => { const k = y * g.cote + x; let r = pleines.get(k); if (r === undefined) pleines.set(k, (r = encombre(m, pointCase(g, x, y)))); return !r; };
  const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
  const large = (u1: number, v: number): boolean => !tientDans(g, v * g.cote + u1, PLACE.large, vues, libre);
  if (libre(x, y)) return large(x, y);
  // Au bord : le milieu de sa case est encombré, elle non. Ce sont ses voisines qui répondent.
  const genes = pasDepuis(g, x, y);
  return PAS.slice(0, 4).some(([dx, dy], d) => ((genes >> (2 * d)) & 3) < CLOTURE && coutCase(g, x + dx, y + dy) > 0 && libre(x + dx, y + dy) && large(x + dx, y + dy));
}
const casesCloses = memoire<Map<number, boolean>>();
/**
 * Une cour FERMÉE : un terrain de `PLACE.pays` mètres de côté au plus, dont on ne sort que par un portail, une porte, un pont ou un gué ; clôtures, murs et eau l'entourent. Les choses posées ne
 * comptent pas. La bête a le droit d'y entrer (décision du créateur) : dehors, son meneur porterait tout à bras.
 */
export function cloture(m: Monde, p: Vec): boolean {
  const g = grille(m);
  // Contre une réserve, sa case n'est pas du sol où l'on marche : celle d'à côté répond pour elle.
  const la = coutEn(g, p) ? { x: Math.floor(p.x), y: Math.floor(p.y) } : caseVisible(g, p, 2);
  if (!la) return false;
  const { x, y } = la;
  // Un pont est un passage, comme un portail ou un gué ; la glace aussi : la réponse est la même été comme hiver. Un canal étroit, lui, s'enjambe : il ne ferme rien.
  const index = indexTerre(m.etat, g.carte);
  const surLEau = (u1: number, v: number): boolean => eauIci(index, g.carte, v * g.cote + u1) && Math.abs(coutCase(g, u1, v) - MARCHE_TERRE.enjambe) > 0.01;
  return coutCase(g, x, y) > 0 && !surLEau(x, y) && tientDans(g, y * g.cote + x, PLACE.pays, casesCloses([g.numero], () => new Map()), (u1, v) => !surLEau(u1, v));
}
/** Où il va sur ce trajet, avant d'entrer dans une maison : est-ce dans une cour fermée ? */
function vaDansUnClos(m: Monde, l: readonly Vec[], bout: number): boolean {
  for (let d = bout; d > 0; d -= 2 * PLACE.pas) { const q = surLaLigne(l, d); if (dehorsIci(m, q)) return cloture(m, q); }
  return false;
}
/** Attend-elle là ? Sur du sol libre, et hors de toute cour encombrée. */
const attendLa = (m: Monde, p: Vec, id: string): boolean => placeDeBete(m, p, id) && !encombre(m, p);
/** Le point d'une ligne à `d` mètres de son début. */
function surLaLigne(l: readonly Vec[], d: number): Vec {
  for (let i = 1; i < l.length; i++) {
    const n = Math.hypot(l[i]!.x - l[i - 1]!.x, l[i]!.y - l[i - 1]!.y);
    if (d <= n && n > 0) return { x: l[i - 1]!.x + ((l[i]!.x - l[i - 1]!.x) * d) / n, y: l[i - 1]!.y + ((l[i]!.y - l[i - 1]!.y) * d) / n };
    d -= n;
  }
  return l[l.length - 1]!;
}
/**
 * Ce qu'il lui reste à parcourir sur `suite`, avant l'entrée de la cour où il va, aussi loin que ce soit (décision du créateur : toujours hors de la cour) ;
 * Infinity : rien ne l'empêche de suivre jusqu'au bout. On cherche depuis le bout la première place libre d'où l'on gagne le large (`degage`) : une place au milieu
 * d'une cour ne compte pas, un endroit encombré que l'on ne fait que traverser n'arrête pas. Dans une cour FERMÉE (`cloture`), la première place libre suffit : elle y entre.
 */
function jusquALArret(m: Monde, suite: readonly Vec[], b: Bete, c: Charrette | undefined): number {
  const l: Vec[] = [b, ...suite];
  const bout = longueurChemin(b, suite) - TRAIN.menee[b.espece];
  if (bout <= 0) return Infinity;
  const recul = TRAIN.pivot + TRAIN.brancards[b.espece];
  const sur = (d: number): Vec => { if (!c || d >= 0) return surLaLigne(l, Math.max(0, d)); const k = 1 + d / recul; return { x: c.x + (b.x - c.x) * k, y: c.y + (b.y - c.y) * k }; };
  const libre = (d: number): boolean => placeDeBete(m, sur(d), b.id) && (!c || !tasSous(m, sur(d - recul), PLACE.caisse));
  /** Dégagé tout autour : un trou entre deux tas n'est pas une place, elle n'y serait plus la minute d'après. */
  const ouvert = (q: Vec): boolean => !encombre(m, q) && ![[PLACE.pas, 0], [-PLACE.pas, 0], [0, PLACE.pas], [0, -PLACE.pas]].some(([dx, dy]) => encombre(m, { x: q.x + dx!, y: q.y + dy! })) && degage(m, q);
  const clos = vaDansUnClos(m, l, longueurChemin(b, suite));
  /** Elle est dans une cour fermée, et lui va dehors : elle en sort avec lui. */
  const sort = !clos && cloture(m, b);
  /** Faute de sol libre : hors de la cour, au moins, dans un champ s'il le faut. */
  let faute = -1;
  for (let d = bout; ; d = d === bout ? Math.floor((bout - 1e-6) / PLACE.pas) * PLACE.pas : d - PLACE.pas) {
    const ici = Math.max(0, d);
    // À un pas du bord : arrivée de travers, elle le toucherait.
    if (sort && cloture(m, sur(ici))) break;
    if (clos ? libre(ici) : ouvert(sur(ici)) && !encombre(m, sur(Math.min(bout, ici + PLACE.pas)))) {
      if (libre(ici)) return ici === bout ? Infinity : ici;
      if (faute < 0) faute = ici;
    }
    if (ici < 1e-6) break;
  }
  if (faute >= 0) return faute;
  // Des tas juste devant le portail : elle attend de son côté à lui, sur la première place libre.
  if (sort) for (let d = bout; d > 0 && !cloture(m, sur(d)); d -= PLACE.pas) if (libre(d)) return d === bout ? Infinity : d;
  // Elle est dans la même cour que lui, d'un bout à l'autre : elle n'y va pas plus loin, sauf pour quitter un tas.
  return sort || tasSous(m, b, PLACE.sous) ? Infinity : 0;
}
/** Ce qu'il fera à pied à un bout de ce trajet, la bête restée à l'entrée (m) : `de` le bout, puis la ligne qui en part. */
function aPiedDepuis(m: Monde, de: Vec, l: readonly Vec[]): number {
  const ligne = [de, ...l];
  const total_ = longueurChemin(de, l);
  const clos = cloture(m, de);
  for (let d = PLACE.longe; d < total_; d += 2 * PLACE.pas) {
    const q = surLaLigne(ligne, d);
    if ((clos || (!encombre(m, q) && degage(m, q))) && placeDeBete(m, q)) return d > PLACE.detendue ? d - PLACE.longe : 0;
  }
  return 0;
}
/**
 * `suivreMeneur`, et où elle s'arrête (décision du créateur) : pas de sol libre là où il va, elle attend à l'entrée, sur le dernier de son trajet, et il finit à pied. Elle ne
 * cherche pas de place ailleurs. `depuis` : lui, au début de la minute. Le même calcul pour la minute et pour le dessin.
 */
function suivre(m: Monde, depuis: Personne, b: Bete, c: Charrette | undefined, ou: Vec, minutes: number): ReturnType<typeof suivreMeneur> {
  const avec = depuis.mene!.avec as Exclude<Mene['avec'], 'brouette'>;
  const s = suivreMeneur(avec, b.espece, b, c, ou, minutes);
  if (avec !== 'bat' && avec !== 'charrette') return s;
  const harnais = placeAttelee(m, depuis, b);
  if (harnais) return { bete: sePlacerAttelee(b, harnais, minutes) };
  const { attend, par, jusque } = decider(m, depuis, b, c);
  if (attend) return { bete: { x: b.x, y: b.y, angle: b.angle }, ...(c && s.charrette && { charrette: { x: c.x, y: c.y, angle: c.angle } }) };
  // Un meneur supposé un peu plus loin sur cette ligne : elle va jusque-là, pas au-delà.
  if (par && avec === 'bat') return { bete: versSaPlace(b, par, minutes) };
  if (par) {
    const l = Math.hypot(par.x - b.x, par.y - b.y);
    return suivreMeneur(avec, b.espece, b, c, { x: par.x + ((par.x - b.x) / l) * TRAIN.menee[b.espece], y: par.y + ((par.y - b.y) / l) * TRAIN.menee[b.espece] }, minutes);
  }
  const va = toutDroit(m, b, s.bete) ? s : suivreMeneur(avec, b.espece, b, c, depuis, minutes);
  if (Math.hypot(va.bete.x - b.x, va.bete.y - b.y) <= jusque) return va;
  const d = jusque + TRAIN.menee[b.espece];
  return suivreMeneur(avec, b.espece, b, c, { x: b.x + u(va.bete.angle).x * d, y: b.y + u(va.bete.angle).y * d }, minutes);
}
/** Ce qu'elle fera de cette minute : attendre là, passer `par` un point, ou le suivre, `jusque` tant de mètres. */
interface Decision { attend?: true; par?: Vec; jusque: number }
const decisions = new WeakMap<Personne, { de: readonly unknown[]; d: Decision }>();
/** Une fois par minute : le dessin, qui le demande à chaque image, relit la réponse. */
function decider(m: Monde, depuis: Personne, b: Bete, c: Charrette | undefined): Decision {
  const de = [b, c, ...decor(m), ...memeListe(m, 'parcelles'), m.sim.attelage!.betes];
  const vu = decisions.get(depuis);
  if (vu && vu.de.every((x, i) => x === de[i])) return vu.d;
  const d = decision(m, depuis, b, c);
  decisions.set(depuis, { de, d });
  return d;
}
/** Ce trajet passe-t-il tout près d'elle dans ses `d` premiers mètres ? */
function repasse(b: Vec, de: Vec, l: readonly Vec[], d: number): boolean {
  for (const q of l) {
    const n = Math.hypot(q.x - de.x, q.y - de.y);
    const t = n > 0 ? Math.max(0, Math.min(1, d / n, ((b.x - de.x) * (q.x - de.x) + (b.y - de.y) * (q.y - de.y)) / (n * n))) : 0;
    if (Math.hypot(de.x + (q.x - de.x) * t - b.x, de.y + (q.y - de.y) * t - b.y) < PLACE.cote) return true;
    if ((d -= n) <= 0) return false;
    de = q;
  }
  return false;
}
function decision(m: Monde, depuis: Personne, b: Bete, c: Charrette | undefined): Decision {
  const loin = Math.hypot(depuis.x - b.x, depuis.y - b.y);
  // Il la mène aux brancards ou à l'araire : elle va jusque-là, où que ce soit, sans quoi on l'attellerait d'un saut.
  const { attele } = depuis.activite;
  const atteler = depuis.mene!.avec === 'bat' && attele !== undefined && attele !== 'non' && attele.bete === b.id && (attele.avec === 'charrette' || attele.avec === 'araire');
  if (atteler && toutDroit(m, b, depuis)) return { jusque: Infinity };
  if (!depuis.chemin.length && !atteler) return loin > PLACE.detendue || attendLa(m, b, b.id) || (encombre(m, depuis) && !tasSous(m, b, PLACE.sous)) ? { attend: true, jusque: 0 } : { jusque: Infinity };
  const fin = depuis.chemin[depuis.chemin.length - 1] ?? depuis;
  // Restée un peu avant : elle attend s'il revient la prendre.
  if (!atteler && loin > PLACE.detendue && Math.hypot(fin.x - b.x, fin.y - b.y) < 1.7) return { attend: true, jusque: 0 };
  // Il fait demi-tour et repasse à côté d'elle : elle l'attend sur place, sans un pas dans la cour d'où il sort.
  if (!atteler && encombre(m, depuis) && repasse(b, depuis, depuis.chemin, 2 * loin + PLACE.longe)) return { attend: true, jusque: 0 };
  // Une clôture, un mur ou l'eau entre eux : elle ne coupe pas, elle passe où il est passé.
  if (!toutDroit(m, b, depuis)) {
    const t = chercherChemin(grille(m), b, { x: depuis.x, y: depuis.y, portee: 0.8 }, () => true, 0, { gues: true, presse: true }, 3000);
    // Le plus loin qu'elle voit de ce chemin : visant le premier point, sous ses pieds, elle tournerait autour.
    const loins = (t.points ?? []).filter((q) => Math.hypot(q.x - b.x, q.y - b.y) > 0.15);
    const par = [...loins].reverse().find((q) => toutDroit(m, b, q)) ?? loins[0];
    if (!par) return { attend: true, jusque: 0 };
    // Là aussi, elle s'arrête à l'entrée de la cour.
    const d = atteler ? Infinity : jusquALArret(m, [...loins.slice(loins.indexOf(par)), depuis, ...depuis.chemin], b, c);
    return d <= PLACE.pas ? { attend: true, jusque: 0 } : { par: surLaLigne([b, par], Math.min(d, Math.hypot(par.x - b.x, par.y - b.y))), jusque: Infinity };
  }
  const jusque = jusquALArret(m, [depuis, ...depuis.chemin], b, c);
  return jusque <= PLACE.pas ? { attend: true, jusque: 0 } : { jusque };
}
/** Restée un peu avant, elle attend qu'il revienne : il va la reprendre avant de repartir, sans quoi elle le rejoindrait à travers une clôture. Où elle est ; null : il la tient. */
export function aReprendre(m: Pick<Monde, 'sim'>, p: Personne): But | null {
  const b = p.mene && (p.mene.avec === 'bat' || p.mene.avec === 'charrette') ? beteDe(m.sim, p.mene.bete) : undefined;
  return b && Math.hypot(b.x - p.x, b.y - p.y) > PLACE.detendue ? { x: b.x, y: b.y, portee: 1.3 } : null;
}
/** Elle est restée un peu avant : les heures qu'il passe, au-delà de son premier voyage, à porter le reste à bras jusque-là, ou de là jusqu'à elle. */
export function aBras(m: Monde, p: Personne, charges: number): number {
  const b = p.mene && p.mene.avec !== 'brouette' ? beteDe(m.sim, p.mene.bete) : undefined;
  const loin = b ? Math.hypot(b.x - p.x, b.y - p.y) - PLACE.detendue : 0;
  return loin > 0 && charges > 1 ? (2 * loin * (Math.ceil(charges - 1e-6) - 1)) / ALLURE : 0;
}
/** Lâchée là où elle ne doit pas attendre : le chemin jusqu'au sol libre d'à côté, qu'elle fait à son pas. Rien : elle est bien là, ou n'a nulle part où aller. */
function ouAttendre(m: Monde, b: Bete): readonly Vec[] | undefined {
  if (placeDeBete(m, b, b.id)) return undefined;
  const la = solLibre(m, b);
  const t = la && chercherChemin(grille(m), b, { ...la, portee: 0.5 }, () => false, 0, { presse: true }, 600);
  return la && t?.points && longueurChemin(b, t.points) <= 2 * PLACE.attente ? [...t.points.slice(0, -1).map((x) => ({ x: x.x, y: x.y })), la] : undefined;
}
/** Marche-t-elle vers sa place ? Pas si quelqu'un vient de la rejoindre pour la harnacher. */
const seRange = (m: Pick<Monde, 'sim'>, b: Bete): boolean =>
  !!b.va?.length && b.meneur === undefined && !m.sim.personnes.some((p) => p.activite.attele && p.activite.attele !== 'non' && p.activite.attele.bete === b.id && Math.hypot(p.x - b.x, p.y - b.y) < 2);
/** Une minute de marche pour les bêtes lâchées sur un tas, un champ, un chantier. */
export function rangerLesBetes(m: Monde): void {
  for (const b of m.sim.attelage?.betes ?? []) {
    if (b.meneur === undefined && !b.va && tasSous(m, b, PLACE.sous)) {
      // On vient de poser un tas sur elle.
      const va = ouAttendre(m, b);
      if (va) changerBete(m, b.id, { va });
      continue;
    }
    if (!seRange(m, b)) continue;
    const s = versSaPlace(b, b.va![0]!, 1);
    const loin = Math.hypot(b.va![0]!.x - s.x, b.va![0]!.y - s.y);
    const reste = loin < PLACE.arrivee ? b.va!.slice(1) : b.va!;
    changerBete(m, b.id, { ...s, va: reste.length ? reste : undefined });
  }
}
/** Il l'a lâchée pendant cette minute, où elle se rangeait à côté de lui : elle finit ce pas, que l'on voyait déjà. */
export function finirSonPas(m: Monde, avant: Personne): void {
  const b = beteDe(m.sim, avant.mene?.bete);
  const { avec, charrette } = avant.mene ?? {};
  if (!b || b.meneur !== undefined || avant.chemin.length || (avec !== 'bat' && avec !== 'charrette')) return;
  const c = charretteDe(m.sim, charrette);
  const s = suivre(m, avant, b, c, avant, 1);
  changerBete(m, b.id, { ...s.bete, va: b.va ?? ouAttendre(m, { ...b, ...s.bete }) });
  if (c && s.charrette) {
    changerCharrette(m, c.id, s.charrette);
    // Son chargement, laissé dessus à l'instant, avec elle.
    const i = m.sim.stocks.findIndex((x) => x.charrette === c.id);
    if (i >= 0) mettre(m.sim.stocks, i, { ...m.sim.stocks[i]!, x: s.charrette.x, y: s.charrette.y });
  }
}
/** À la fin de sa minute, la bête et la charrette l'ont suivi. */
export function trainer(m: Monde, p: Personne, avant: Personne): void {
  const br = brouetteDe(m.sim, p.mene?.brouette);
  if (br) {
    const s = pousser(br, p, 1);
    if (s.x !== br.x || s.y !== br.y || s.angle !== br.angle) changerBrouette(m, br.id, s);
    return;
  }
  const b = beteDe(m.sim, p.mene?.bete);
  if (!b || p.mene!.geste) return;
  const s = suivre(m, avant.mene === p.mene ? avant : avant.mene?.bete === b.id ? { ...avant, mene: p.mene! } : p, b, charretteDe(m.sim, p.mene!.charrette), p, 1);
  if (s.bete.x !== b.x || s.bete.y !== b.y || s.bete.angle !== b.angle || b.meneur !== p.id) changerBete(m, b.id, { ...s.bete, meneur: p.id });
  if (s.charrette) changerCharrette(m, p.mene!.charrette!, s.charrette);
  if (s.araire) ecrireAttelage(m, { araire: s.araire });
}
/** Il lâche la bête dès qu'il fait autre chose que ce pour quoi il l'a prise. */
export function gardeLaBete(p: Personne, laboure: boolean): boolean {
  const { avec } = p.mene!;
  const a = p.activite;
  if (aSonCheval(p)) return p.chemin.length > 0 || p.cherche !== undefined || a.etape !== 'faire';
  if (a.genre === 'oisif') return !a.halte;
  if (a.genre === 'conduire') return true;
  if (a.genre === 'porter') return a.attele !== 'non' && a.cle?.[0] !== 'c';
  return a.genre === 'travailler' && (a.cle?.[0] === 'z' || (a.attele !== undefined && a.attele !== 'non' && laboure));
}
/** Labourer à l'araire : seulement s'il reste de l'ouvrage. */
export function pourLabourer(m: Monde, p: Personne, heures: number): NonNullable<Activite['attele']> {
  const a = m.sim.attelage;
  if (!a?.araire || a.seul === false || heures < ATTELAGE.labour) return 'non';
  const b = a.betes.filter((x) => !refusDe(m, x, 'araire', p) && Math.hypot(x.x - p.x, x.y - p.y) <= ATTELAGE.loin).sort((x, y) => BETES[y.espece].labour - BETES[x.espece].labour)[0];
  return b ? { bete: b.id, avec: 'araire' } : 'non';
}
export const rendementAraire = (m: Pick<Monde, 'sim'>, p: Personne): number => { const b = p.mene?.avec === 'araire' ? beteDe(m.sim, p.mene.bete) : undefined; return b ? BETES[b.espece].labour / entrain(b) : 1; };

// ───────────── La soigner ─────────────

/** Une maison couverte, une halle ou une hutte tout près. */
export function abritee(etat: EtatJeu, p: Vec): boolean {
  const pres = (c: readonly Vec[]): boolean => c.some((a, i) => projeter(p, a, c[(i + 1) % c.length]!).d <= SOINS.abri);
  return etat.maisons.some((h) => estCouverte(etat, h) && contoursMonde(h).some(pres)) || etat.exterieurs.some((e) => Object.hasOwn(ABRIS, e.type) && estFait(etat, e.id) && Math.hypot(e.x - p.x, e.y - p.y) <= SOINS.abri + 1);
}
const dansLHerbe = (m: Pick<Monde, 'etat' | 'climat'>, p: Vec, sousBois = false): boolean => {
  const c = carteDe(m.etat);
  return !!c && m.climat.neige < 0.2 && m.climat.saison !== 'hiver' && [...SOINS.herbe, ...(sousBois ? ['foret' as const] : [])].includes(SOLS[c.sols[Math.floor(p.y) * c.cote + Math.floor(p.x)]!] as Sol);
};
const foinDans = (c: Contenu): number => quantite(c, 'fourrage') + quantite(c, 'paille') * SOINS.paille;
const foin = (m: Pick<Monde, 'sim'>, b: Vec) => m.sim.stocks.filter((s) => s.genre !== 'foyer' && foinDans(s.contenu) > 0.05 && Math.hypot(s.x - b.x, s.y - b.y) <= SOINS.longe).sort((x, y) => Number(quantite(y.contenu, 'fourrage') > 0.05) - Number(quantite(x.contenu, 'fourrage') > 0.05) || Math.hypot(x.x - b.x, x.y - b.y) - Math.hypot(y.x - b.x, y.y - b.y))[0];
/** Les places contre un mur couvert, dehors, la plus proche d'abord. */
function abris(m: Monde, o: Vec): Vec[] {
  const g = grille(m);
  return m.etat.maisons.filter((h) => estCouverte(m.etat, h)).flatMap((h) => contoursMonde(h).flatMap((c) => c.flatMap((p, i) => {
    const q = c[(i + 1) % c.length]!;
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const n = Math.max(1, Math.floor(l / ACHATS.mur));
    return Array.from({ length: n }, (_, k) => (k + 0.5) / n).flatMap((t) => [1.8, -1.8].map((d) => ({ x: p.x + (q.x - p.x) * t - ((q.y - p.y) / l) * d, y: p.y + (q.y - p.y) * t + ((q.x - p.x) / l) * d })));
  }))).filter((p) => coutEn(g, p) > 0 && dehorsIci(m, p)).sort((p, q) => Math.hypot(p.x - o.x, p.y - o.y) - Math.hypot(q.x - o.x, q.y - o.y));
}
/** L'hiver, ou là où il n'y a pas d'herbe : son piquet va de lui-même près du foin et d'un mur. Celui que tu as choisi ne bouge pas. */
function hiverner(m: Monde, b: Bete): Bete {
  if (b.choisi || resteAuLoin(b) || dansLHerbe(m, b.piquet) || (foin(m, b.piquet) && abritee(m.etat, b.piquet))) return b;
  // Chacune sa place le long du mur.
  const autres = m.sim.attelage!.betes.filter((x) => x.id !== b.id);
  const l = abris(m, b.piquet).filter((p) => !autres.some((x) => Math.hypot(x.piquet.x - p.x, x.piquet.y - p.y) < 1.5)).slice(0, 12);
  const tas = m.sim.stocks.filter((s) => s.genre !== 'foyer' && foinDans(s.contenu) > 1).sort((x, y) => Math.hypot(x.x - b.x, x.y - b.y) - Math.hypot(y.x - b.x, y.y - b.y))[0];
  const la = l.find((p) => foin(m, p)) ?? (tas && !foin(m, b.piquet) ? caseLibre(grille(m), { x: tas.x + 2, y: tas.y }, 6) : undefined) ?? (abritee(m.etat, b.piquet) || foin(m, b.piquet) ? undefined : l[0]);
  return la && dehorsIci(m, la) && Math.hypot(la.x - b.piquet.x, la.y - b.piquet.y) > 1 ? { ...b, piquet: { x: la.x, y: la.y }, demande: true } : b;
}
/** La place libre la plus proche, hors des maisons. */
function dehorsPres(m: Monde, p: Vec): Vec | null {
  const g = grille(m);
  for (let r = 1; r <= 20; r++) for (let i = 0; i < 16; i++) { const q = { x: p.x + Math.cos((i * Math.PI) / 8) * r, y: p.y + Math.sin((i * Math.PI) / 8) * r }; if (coutEn(g, q) > 0 && dehorsIci(m, q)) return q; }
  return null;
}
/** Une fois par heure : l'herbe, le foin, la fatigue, le froid. */
export function soigner(m: Monde): void {
  if (!m.sim.attelage) return;
  // La bâche s'en va une fois vide.
  for (const s of m.sim.stocks.filter((x) => x.id.startsWith('bache-') && estVide(x.contenu))) retirer(m.sim.stocks, s.id);
  // On a bâti là où elles attendaient : elles se rangent à côté.
  const g = grille(m);
  const ranger = <T extends Vec>(x: T): T => { const la = coutEn(g, x) > 0 && dehorsIci(m, x) ? null : dehorsPres(m, x); return la ? { ...x, x: la.x, y: la.y } : x; };
  for (const c of m.sim.attelage.charrettes) {
    const la = m.sim.personnes.some((p) => p.mene?.charrette === c.id) ? c : ranger(c);
    if (la === c) continue;
    changerCharrette(m, c.id, la);
    const s = m.sim.stocks.find((x) => x.charrette === c.id);
    if (s) remplacer(m.sim.stocks, { ...s, x: la.x, y: la.y });
  }
  for (const b0 of m.sim.attelage.betes) {
    let b: Bete = b0.meneur === undefined ? ranger(b0) : b0;
    if (!coutEn(g, b.piquet) || !dehorsIci(m, b.piquet)) b = { ...b, piquet: { x: b.x, y: b.y } };
    const meneur = m.sim.personnes.find((p) => p.id === b.meneur);
    if (b.meneur !== undefined && meneur?.mene?.bete !== b.id && meneur?.monture !== b.id) { const { meneur: _meneur, ...libre } = b; b = libre; }
    const mene = meneur?.mene?.bete === b.id;
    const f = BETES[b.espece];
    let { faim, fatigue, etat } = b;
    if (mene) [faim, fatigue] = [faim + SOINS.faimOuvrage, fatigue + f.peine];
    else {
      fatigue -= SOINS.repos;
      // En voyage, ou laissé au loin, il se contente de ce qui pousse sous les arbres.
      if (dansLHerbe(m, b, attendue(m, b) || resteAuLoin(b))) faim -= SOINS.brouter;
      else {
        faim += SOINS.faim;
        const s = faim > 0.3 ? foin(m, b) : undefined;
        if (s) {
          const r = quantite(s.contenu, 'fourrage') > 0.05 ? 'fourrage' as const : 'paille' as const;
          // Une journée à ne rien faire creuse de 24 × `faim` : c'est ce que rendent ses bottes du jour.
          const parBotte = ((24 * SOINS.faim) / f.bottes) * (r === 'paille' ? SOINS.paille : 1);
          const q = Math.min(quantite(s.contenu, r), faim / parBotte);
          prendre(m, s, r, q);
          noter(m, 'mange', r, q);
          faim -= q * parBotte;
        }
      }
    }
    [faim, fatigue] = [Math.max(0, Math.min(1, faim)), Math.max(0, Math.min(1, fatigue))];
    const froid = froideur(m) >= FROIDEUR_FEU && !mene && !abritee(m.etat, b);
    etat = Math.max(SOINS.plancher, Math.min(1, etat + (faim >= 1 || froid ? -(faim >= 1 ? SOINS.perte.faim : 0) - (froid ? SOINS.perte.froid * froideur(m) : 0) : SOINS.reprise) / 24));
    b = { ...b, faim, fatigue, etat };
    // L'hiver, sans foin ni abri, elle finit par tomber malade ; quelques jours de soins, ou le printemps, la remettent sur pied.
    if (b.malade !== undefined) {
      const { malade, ...saine } = b;
      const soins = malade + (faim < 0.7 && !froid ? 1 : 0);
      b = soins >= SOINS.guerison || m.climat.saison === 'printemps' ? { ...saine, etat: Math.max(etat, SOINS.gueri) } : { ...b, malade: soins };
    } else if (etat < SOINS.refus && m.climat.saison === 'hiver') b = { ...b, malade: 0 };
    if (Math.floor(m.heure) === 6 && !attendue(m, b)) b = hiverner(m, b);
    ecrireAttelage(m, { betes: m.sim.attelage!.betes.map((x) => (x.id === b.id ? b : x)) });
  }
}
const foinGarde = (m: Monde): number => m.sim.stocks.reduce((s, x) => s + foinDans(x.contenu), 0);
/** Bottes pour passer l'hiver, toutes ses bêtes ensemble. */
const foinDHiver = (m: Monde): number => Math.ceil((m.sim.attelage?.betes ?? []).reduce((n, b) => n + BETES[b.espece].bottes, 0) * SOINS.hiver.jours);
/** Bottes de paille à ramasser pour elles, du jour où le jeu en prévient jusqu'au printemps. */
export const pailleDesBetes = (m: Monde): number => (m.jour % JOURS_ANNEE < SOINS.hiver.prevenir ? 0 : Math.max(0, Math.ceil((foinDHiver(m) - foinGarde(m)) / SOINS.paille - 1e-6)));
/** Ce qu'il faut savoir de ses bêtes, bien avant qu'elles ne s'affaiblissent. */
export function alertesBetes(m: Monde): { id: string; niveau: 'info' | 'attention'; phrase: string; ou: Vec }[] {
  const l: { id: string; niveau: 'info' | 'attention'; phrase: string; ou: Vec }[] = [];
  const [garde, besoin] = [foinGarde(m), foinDHiver(m)];
  const jour = m.jour % JOURS_ANNEE;
  for (const b of m.sim.attelage?.betes ?? []) {
    const [ou, dit] = [{ x: b.x, y: b.y }, maj(BETES[b.espece].dit)];
    const dire = (id: string, niveau: 'info' | 'attention', phrase: string): void => void l.push({ id: `${id}:${b.id}`, niveau, phrase, ou });
    if (b.malade !== undefined) dire('malade', 'attention', `${dit} est malade et ne travaille plus : ${b.faim > 0.6 ? 'donne-lui du foin' : 'garde-le à l’abri'} quelques jours, ou attends le printemps.`);
    else if (b.etat < SOINS.las && m.climat.saison === 'hiver') dire('bete', 'attention', `${dit} va tomber malade : ${b.faim > 0.6 ? 'donne-lui du foin' : 'mets-le à l’abri'} sans attendre.`);
    else if (b.etat < SOINS.las) dire('bete', 'attention', `${dit} s’affaiblit et travaille moins : ${b.faim > 0.6 ? 'donne-lui du foin' : 'mets-le à l’abri'}.`);
    else if (resteAuLoin(b) && b.meneur === undefined && !attendue(m, b) && !m.sim.personnes.some((p) => p.id === ID_JOUEUR && Math.hypot(p.x - b.x, p.y - b.y) <= ROUTE.pres)) dire('bete_loin', 'attention', `${dit} est resté au loin : touche-le, puis « Attacher ailleurs » près de chez toi, et ton personnage ira le chercher.`);
    else if (b.faim > 0.6) dire('bete', 'attention', `${dit} a faim : ${garde > 1 ? 'attache-le près du foin' : 'fauche des herbes hautes, ou garde de la paille'}.`);
    else if (froideur(m) >= FROIDEUR_FEU && b.meneur === undefined && !abritee(m.etat, b)) dire('bete', 'info', `${dit} a froid dehors : attache-le contre un mur, sous un toit.`);
    else if (jour >= SOINS.hiver.prevenir && jour < 36 && garde < besoin && b === m.sim.attelage!.betes[0]) dire('foin', 'info', `${m.sim.attelage!.betes.length > 1 ? 'Tes bêtes mangeront' : `${dit} mangera`} ${besoin} bottes de fourrage cet hiver : fauche des herbes hautes, ou garde de la paille.`);
  }
  return l;
}
/** Elle attend son cavalier, arrêté en plein voyage (`voyage.ts`) : elle broute et se repose là, sans rentrer. */
const attendue = (m: Pick<Monde, 'sim'>, b: Bete): boolean => m.sim.personnes.some((p) => p.cheval === b.id);
/** Trop loin de son piquet pour qu'on aille la chercher en passant. */
const resteAuLoin = (b: Bete): boolean => Math.hypot(b.x - b.piquet.x, b.y - b.piquet.y) > ROUTE.chez;
/** Le soir, ou quand elle a faim, elle rentre à son piquet : quelqu'un la ramène. */
export function aRamener(m: Monde, b: Bete): boolean {
  // Si loin, personne n'y va de soi-même : son cavalier le ramène en rentrant, ou le joueur le demande (`placerPiquet`).
  if (resteAuLoin(b)) return b.meneur === undefined && m.sim.personnes.some((p) => p.ordres.some((o) => o.cle === `z:${b.id}`));
  return b.meneur === undefined && !attendue(m, b) && Math.hypot(b.x - b.piquet.x, b.y - b.piquet.y) > (b.demande ? 1.5 : 4) && (m.heure >= coucher(m) - 2 || b.faim > 0.6 || b.demande === true);
}
/** Une minute pour ramener la bête à son piquet ; null : c'est fait, ou impossible. */
export function ramener(m: Monde, p: Personne, id: string, rejoindre: Rejoindre): Personne | null {
  const b = beteDe(m.sim, id);
  if (!b || (b.meneur !== undefined && b.meneur !== p.id)) return null;
  // Il n'y a pas moyen d'y aller : son piquet est là où elle est.
  const rester = (): null => (changerBete(m, id, { piquet: { x: b.x, y: b.y }, demande: undefined }), null);
  if (p.mene?.bete !== id || p.mene.avec !== 'bat') {
    if (p.mene) p = detacher(m, p);
    const r = rejoindre(m, p, { x: b.x, y: b.y, portee: 1.3 });
    if (r.ou === 'impossible') return rester();
    if (r.ou === 'route') return r.p;
    changerBete(m, id, { meneur: p.id });
    return { ...r.p, chemin: [], mene: { bete: id, avec: 'bat' } };
  }
  const r = rejoindre(m, p, { x: b.piquet.x, y: b.piquet.y, portee: 1.5 });
  if (r.ou === 'route') return r.p;
  const q = detacher(m, r.p);
  if (r.ou !== 'la') return rester();
  // Les derniers pas jusqu'au piquet, elle les fait toute seule.
  changerBete(m, id, { va: [{ x: b.piquet.x, y: b.piquet.y }], demande: undefined });
  return { ...q, activite: { genre: 'oisif', etape: 'faire' } };
}

// ───────────── Les gestes du joueur ─────────────

/** « Attache-le ici », « Mets-le à l'abri » : son piquet. Quelqu'un l'y mène. */
export const placerPiquet = (etat: EtatJeu, id: string, point: Vec): ResultatTache =>
  commander(etat, (m) => {
    const b = beteDe(m.sim, id);
    if (!b) return { raison: 'Cette bête n’est plus là.' };
    const g = grille(m);
    const p = Number.isFinite(point.x) && Number.isFinite(point.y) && coutEn(g, point) > 0 ? point : null;
    if (!p) return { raison: 'On ne peut pas planter de piquet ici.' };
    changerBete(m, id, { piquet: { x: p.x, y: p.y }, choisi: true, demande: true });
    // Restée au loin : personne n'irait de soi-même. Le personnage y va, comme sur un ordre, avec des vivres.
    const moi = m.sim.personnes.find((q) => q.id === ID_JOUEUR);
    if (moi && b.meneur === undefined && resteAuLoin({ ...b, piquet: p })) {
      if (!moi.ordres.some((o) => o.cle === `z:${id}`)) remplacer(m.sim.personnes, { ...moi, ordres: [...moi.ordres, { id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis: true, genre: 'travailler', cle: `z:${id}` }] });
      return { avis: `${maj(BETES[b.espece].dit)} est resté loin d’ici : ton personnage ira le chercher.` };
    }
    return dansLHerbe(m, p) || abritee(m.etat, p) || foin(m, p) ? undefined : { avis: 'Ni herbe, ni foin, ni abri ici : il n’y restera pas longtemps en bonne santé.' };
  });
/** Vrai : on sort la bête de soi-même quand on y gagne. Faux : elle reste à son piquet. */
export const reglerAttelage = (etat: EtatJeu, seul: boolean): ResultatTache => commander(etat, (m) => (m.sim.attelage ? (ecrireAttelage(m, { seul }), undefined) : { raison: PAS_ACTIF }));
export const fabriquerEquipement = (etat: EtatJeu, quoi: keyof typeof EQUIPEMENTS): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.attelage) return { raison: PAS_ACTIF };
    if (!Object.hasOwn(EQUIPEMENTS, quoi)) return { raison: 'On ne sait pas fabriquer cela.' };
    if (quoi === 'araire' && m.sim.attelage.araire) return { raison: 'Tu as déjà un araire.' };
    if (quoi === 'charrette' && !forceDe(m, 'charron')) return { raison: 'Il faut un charron pour faire une charrette : engage-en un, ou achète-la au marchand.' };
    const retenu = retenuPour(m, EQUIPEMENTS[quoi].materiaux);
    if (retenu) return { raison: direMisDeCote(m, retenu) };
    if (quoi === 'charrette' && !recetteTenue(m, [EQUIPEMENTS.charrette.materiaux])) return { raison: 'Pour une charrette, il faut seize planches et quatre barres de fer.' };
    if (quoi === 'brouette' && !recetteTenue(m, [EQUIPEMENTS.brouette.materiaux])) return { raison: 'Pour une brouette, il faut cinq planches et deux bûches.' };
    if (m.sim.attelage.ouvrage) return { raison: 'On y travaille déjà.' };
    ecrireAttelage(m, { ouvrage: { quoi, fait: 0 } });
    return undefined;
  });
type Achat = keyof typeof ACHATS.prix;
/** Payé au marchand : ces pièces entrent dans sa bourse, et il a d'autant plus de quoi t'acheter ce jour-là. */
function payerLeMarchand(m: Monde, vendeur: Personne, prix: number): void {
  m.sim.pieces -= prix;
  remplacer(m.sim.personnes, { ...vendeur, etal: { ...vendeur.etal!, bourse: vendeur.etal!.bourse + prix } });
}
/** Pourquoi on ne peut pas l'acheter aujourd'hui ; null : on le peut. Autant de bêtes qu'on peut en loger et en nourrir. */
function refusAchat(m: Monde, quoi: Achat): string | null {
  const a = m.sim.attelage;
  if (!a) return PAS_ACTIF;
  const vendeur = m.sim.personnes.find((p) => p.etal?.etape === 'tenir');
  if (!vendeur) return 'Seul le marchand ambulant en vend : attends son passage.';
  // En dernier : de loin, on lit d'abord ce qu'il faut préparer.
  const loin = devantLEtal(m, vendeur) ? null : 'Approche-toi du marchand.';
  const manque = Math.ceil(ACHATS.prix[quoi] - m.sim.pieces);
  if (manque > 0) return `Il te manque ${manque} pièce${manque > 1 ? 's' : ''}.`;
  if (quoi === 'charrette') return loin;
  const murs = m.etat.maisons.filter((h) => estCouverte(m.etat, h)).flatMap((h) => contoursMonde(h)).reduce((n, c) => n + c.reduce((s, p, i) => s + Math.hypot(c[(i + 1) % c.length]!.x - p.x, c[(i + 1) % c.length]!.y - p.y), 0), 0);
  const places = Math.floor(murs / ACHATS.mur);
  if (places <= a.betes.length) return places ? `Tu as de quoi abriter ${places} bête${places > 1 ? 's' : ''}, pas davantage : bâtis une halle, ou une autre maison.` : 'Il lui faut un abri : une maison couverte ou une halle.';
  const bottes = Math.ceil((a.betes.reduce((n, b) => n + BETES[b.espece].bottes, 0) + BETES[quoi].bottes) * ACHATS.jours);
  const la = m.sim.stocks.reduce((s, x) => s + foinDans(x.contenu), 0);
  return la < bottes ? `Il faut de quoi nourrir toutes tes bêtes : garde au moins ${bottes} bottes de fourrage, ou ${Math.ceil(bottes / SOINS.paille)} de paille.` : loin;
}
const offreDe = (m: Monde, quoi: Achat): OffreBete => { const raison = refusAchat(m, quoi); return { prix: ACHATS.prix[quoi], possible: !raison, ...(raison && { raison }) }; };
/** Un âne ou un cheval de plus, chez le marchand. */
export const acheterBete = (etat: EtatJeu, espece: EspeceBete): ResultatTache =>
  commander(etat, (m) => {
    const raison = refusAchat(m, espece);
    if (raison) return { raison };
    const vendeur = m.sim.personnes.find((p) => p.etal?.etape === 'tenir')!;
    const b = neuve(m, espece, dehorsPres(m, { x: vendeur.x + 1.5, y: vendeur.y + 1.5 }) ?? vendeur);
    const chez = m.sim.attelage!.betes[0]?.piquet;
    // Son piquet près des autres, mais pas au même endroit.
    const piquet = (chez && dehorsPres(m, { x: chez.x + 3 * m.sim.attelage!.betes.length, y: chez.y })) || b.piquet;
    payerLeMarchand(m, vendeur, ACHATS.prix[espece]);
    ecrireAttelage(m, { betes: [...m.sim.attelage!.betes, { ...b, piquet: { x: piquet.x, y: piquet.y }, demande: true }] });
    return undefined;
  });
export const acheterCheval = (etat: EtatJeu): ResultatTache => acheterBete(etat, 'cheval');
export const acheterCharrette = (etat: EtatJeu): ResultatTache =>
  commander(etat, (m) => {
    const raison = refusAchat(m, 'charrette');
    if (raison) return { raison };
    const vendeur = m.sim.personnes.find((p) => p.etal?.etape === 'tenir')!;
    const la = dehorsPres(m, { x: vendeur.x + 4, y: vendeur.y + 2 }) ?? vendeur;
    payerLeMarchand(m, vendeur, ACHATS.prix.charrette);
    ecrireAttelage(m, { charrettes: [...m.sim.attelage!.charrettes, { id: nouvelId(m, 'charrette'), x: la.x, y: la.y, angle: -Math.PI / 2 }] });
    return undefined;
  });

// ───────────── Lire ─────────────

export interface VueBete {
  id: string;
  espece: EspeceBete;
  nom: string;
  /** Son milieu, et où elle regarde. À la longe et `broute` : c'est le piquet ; dessine-la avec `creerBeteAuPiquet`. */
  x: number;
  y: number;
  angle: number;
  /** À passer tel quel à `creerBete` ; `attele` : `creerCharretteAttelee` la dessine déjà. */
  dessin: 'marche' | 'arret' | 'broute' | 'couche' | 'attele' | 'bate' | 'selle' | 'araire';
  allure: 'arret' | 'marche' | 'trot';
  /** Avancement du pas (1 : un cycle), d'après les mètres vraiment faits. */
  phase: number;
  /** Quelqu'un est dessus. */
  monte: boolean;
  avec: Mene['avec'] | 'longe';
  piquet?: Vec;
  /** Qui la mène, ou la monte. */
  meneur?: string;
  /** Ce qu'elle porte au bât : une ou deux sortes. `charges` : 0 à 3, pour le dessin. */
  charge: { ressource: string; quantite: number }[];
  charges: number;
  /** 0..1, 1 au pire ; `etat` : 1 au mieux. */
  faim: number;
  fatigue: number;
  etat: number;
  /** « Broute près de son piquet ». */
  phrase: string;
  /** Pourquoi elle ne travaillera pas. */
  refus?: string;
  /** Malade : part de la guérison, 0..1, avec un abri et du foin. */
  malade?: number;
}
/** Une charrette. `charge`, `plein` (quantité totale d'une charrette pleine), `braquage`, `chemin` (m) : à passer tels quels à `creerCharretteAttelee`. `bete` null : dételée. */
export interface VueCharrette {
  id: string;
  x: number;
  y: number;
  angle: number;
  bete: EspeceBete | null;
  beteId?: string;
  roule: boolean;
  braquage: number;
  chemin: number;
  charge: { ressource: string; quantite: number }[];
  plein: number;
  /** Part remplie, 0..1. */
  part: number;
}
/** Une brouette. `x`, `y` : le milieu de sa caisse. `charge`, `plein` et `chemin` : à passer tels quels à `creerBrouette`. */
export interface VueBrouette { id: string; x: number; y: number; angle: number; meneur?: string; roule: boolean; chemin: number; charge: { ressource: string; quantite: number }[]; plein: number; part: number }
export interface OffreBete { prix: number; possible: boolean; raison?: string }
export interface VueAttelage {
  betes: VueBete[];
  /** Toutes, sauf celle de la caravane tant qu'elle est pleine de sa maison. */
  charrettes: VueCharrette[];
  /** Celle qui roule, sinon la première ; null : aucune. */
  charrette: (Omit<VueCharrette, 'id'> & { id?: string }) | null;
  /** Pourquoi la charrette ne sert pas en ce moment. */
  refusCharrette?: string;
  /** `null` : pas encore fait. `x`, `y` : la pointe du soc ; `bete` : l'espèce attelée, absente au repos. */
  araire: { x: number; y: number; angle: number; bete?: EspeceBete; chemin: number } | null;
  /** Part faite, pendant qu'on le fabrique. */
  araireEnCours?: number;
  brouettes: VueBrouette[];
  brouetteEnCours?: number;
  seul: boolean;
  /** Chez le marchand (`acheterBete`, `acheterCharrette`). `cheval` : la même offre, à part. */
  achats: { ane: OffreBete; cheval: OffreBete; charrette: OffreBete };
  cheval: OffreBete;
}
/** L'angle de qui monte ou laboure, et le geste de monter : ils viennent de la bête. Null : rien à changer. */
export function dessinDuMeneur(m: Pick<Monde, 'sim'>, p: Personne, ou: Vec, minutes: number, bouge: boolean, metres: number): { angle?: number; pose: 'mener_bete' | 'labourer_araire' | 'cavalier' | 'monter_en_selle'; phase?: number } | null {
  const br = brouetteDe(m.sim, p.mene?.brouette);
  // Les deux mains sur les brancards, comme au mancheron ; à l'arrêt, il attend sans marcher sur place.
  if (br) return { angle: pousser(br, ou, minutes).angle, pose: 'labourer_araire', ...(!bouge && { phase: 0 }) };
  const b = beteDe(m.sim, p.mene?.bete);
  if (!b) return null;
  const { geste, descend } = p.mene!;
  const avec = p.mene!.avec as Exclude<Mene['avec'], 'brouette'>;
  if (geste) {
    const t = Math.min(1, (ATTELAGE.minutes.selle - geste + minutes) / ATTELAGE.minutes.selle);
    return { angle: b.angle, pose: 'monter_en_selle', phase: descend ? 1 - t : t };
  }
  // Elle attend plus loin : il a les mains libres.
  if (avec === 'bat' || avec === 'charrette') return bouge && Math.hypot(b.x - p.x, b.y - p.y) < PLACE.detendue ? { pose: 'mener_bete' } : null;
  const { angle } = suivreMeneur(avec, b.espece, b, undefined, ou, minutes).bete;
  const f = TRAIN.foulee[b.espece];
  return avec === 'araire' ? (p.activite.etape === 'faire' || bouge ? { angle, pose: 'labourer_araire' } : null) : { angle, pose: 'cavalier', phase: bouge ? (metres / (trotte(b) ? f.trot : f.marche)) % 1 : 0 };
}
const trotte = (b: Bete): boolean => b.espece === 'cheval' && entrain(b) === 1;
const liste = (c: Contenu): { ressource: string; quantite: number }[] => entrees(c).map(([ressource, q]) => ({ ressource, quantite: q }));
/** Ce que porte la charrette, dans les mots du dessin. */
function chargement(c: Contenu, capacite: number): { charge: { ressource: string; quantite: number }[]; plein: number; part: number } {
  const part = Math.min(1, chargeDe(c) / capacite);
  return { charge: liste(c), plein: part > 0 ? total(c) / part : 1, part };
}
/** `gens` : ceux que l'on dessine à cet instant. La bête suit le sien ; attelée, la charrette suit la bête. */
export function attelage(m: Monde, gens: readonly { id: string; x: number; y: number }[], metresDe: (p: Personne) => { bouge: boolean; metres: number }): VueAttelage | null {
  const a = m.sim.attelage;
  if (!a) return null;
  const caravane = m.etat.exterieurs.some((e) => e.id === m.sim.caravane?.objetId);
  const charrettes = a.charrettes.filter((c) => c.id !== CHARIOT || !caravane).map((c): VueCharrette => ({ ...c, bete: null, roule: false, braquage: 0, chemin: 0, ...chargement(m.sim.stocks.find((s) => s.charrette === c.id)?.contenu ?? {}, CAPACITE_PORTAGE * (1 + BETES.ane.charges.charrette)) }));
  let araire: VueAttelage['araire'] = a.araire ? { ...a.araire, chemin: 0 } : null;
  const minute = m.etat.horloge.heure * 60;
  const t = Math.max(0, minute - Math.floor(minute + 1e-6));
  const betes = a.betes.map((b): VueBete => {
    const p = m.sim.personnes.find((q) => q.id === b.meneur && q.mene?.bete === b.id);
    const g = p && gens.find((x) => x.id === p.id);
    const nuit = m.heure < 5 || m.heure >= 22;
    if (!p || !g) {
      if (seRange(m, b)) {
        const s = versSaPlace(b, b.va![0]!, t);
        return { id: b.id, espece: b.espece, nom: b.nom, ...s, dessin: 'marche', allure: 'marche', phase: (b.va!.length + Math.hypot(b.va![0]!.x - s.x, b.va![0]!.y - s.y)) / TRAIN.foulee[b.espece].marche, monte: false, avec: 'longe', piquet: { x: s.x, y: s.y }, charge: [], charges: 0, faim: b.faim, fatigue: b.fatigue, etat: b.etat, phrase: 'Se range à côté' };
      }
      const dessin = b.malade !== undefined || nuit || b.fatigue > 0.7 || b.etat < SOINS.refus ? 'couche' : dansLHerbe(m, b) || (b.faim > 0.3 && foin(m, b)) ? 'broute' : 'arret';
      const refus = refusDe(m, b);
      const phrase = b.malade !== undefined ? 'Est malade' : attendue(m, b) ? (dessin === 'broute' ? 'Broute en attendant ton personnage' : 'Attend ton personnage') : dessin === 'couche' ? 'Se repose' : dessin === 'arret' ? 'Attend à son piquet' : dansLHerbe(m, b) ? 'Broute près de son piquet' : 'Mange son foin';
      return { id: b.id, espece: b.espece, nom: b.nom, x: b.x, y: b.y, angle: b.angle, dessin, allure: 'arret', phase: 0, monte: false, avec: 'longe', piquet: { x: b.x, y: b.y }, charge: [], charges: 0, faim: b.faim, fatigue: b.fatigue, etat: b.etat, phrase, ...(refus && { refus }), ...(b.malade !== undefined && { malade: Math.min(1, b.malade / SOINS.guerison) }) };
    }
    const { geste } = p.mene!;
    const avec = p.mene!.avec as Exclude<Mene['avec'], 'brouette'>;
    const { bouge, metres } = metresDe(p);
    const s: ReturnType<typeof suivreMeneur> = geste ? { bete: { x: b.x, y: b.y, angle: b.angle } } : suivre(m, p, b, charretteDe(m.sim, p.mene!.charrette), g, t);
    // Elle marche un peu à la droite de son meneur : c'est là qu'il tient la longe.
    if (avec === 'bat' || avec === 'charrette') for (const x of [s.bete, s.charrette]) if (x) [x.x, x.y] = [x.x - Math.sin(s.bete.angle) * TRAIN.droite, x.y + Math.cos(s.bete.angle) * TRAIN.droite];
    const charge = (avec === 'bat' && !p.mene!.longe) || avec === 'charrette' ? liste(p.porte) : [];
    const c = s.charrette ? charrettes.findIndex((x) => x.id === p.mene!.charrette) : -1;
    if (s.charrette && c >= 0) {
      charrettes[c] = { id: charrettes[c]!.id, ...s.charrette, bete: b.espece, beteId: b.id, roule: bouge, braquage: s.bete.angle - s.charrette.angle, chemin: metres, ...chargement(p.porte, portage(m, p)) };
    }
    if (s.araire && araire) araire = { ...s.araire, bete: b.espece, chemin: metres };
    // Il s'est arrêté, elle finit de se ranger.
    const metresBete = !bouge && avec === 'bat' && !geste ? Math.hypot(s.bete.x + Math.sin(s.bete.angle) * TRAIN.droite - b.x, s.bete.y - Math.cos(s.bete.angle) * TRAIN.droite - b.y) : 0;
    const range = metresBete > 1e-6;
    const immobile = bouge && s.bete.x === b.x && s.bete.y === b.y && s.bete.angle === b.angle && t > 0 && !geste;
    // Elle n'a pas bougé de cette minute : elle l'attend.
    const attendIci = !geste && s.bete.angle === b.angle;
    const allure = range ? 'marche' : !bouge || immobile ? 'arret' : avec === 'selle' && trotte(b) ? 'trot' : 'marche';
    return {
      id: b.id, espece: b.espece, nom: b.nom, ...s.bete, dessin: ({ bat: p.mene!.longe ? 'selle' : 'bate', charrette: 'attele', araire: 'araire', selle: 'selle' } as const)[avec], allure, phase: (range ? metresBete : metres) / TRAIN.foulee[b.espece][allure === 'trot' ? 'trot' : 'marche'], monte: avec === 'selle' && !geste, avec, meneur: p.id,
      charge: avec === 'bat' ? charge : [], charges: avec === 'bat' && charge.length ? Math.min(3, Math.ceil(chargeDe(p.porte) / CAPACITE_PORTAGE - 1e-6)) : 0, faim: b.faim, fatigue: b.fatigue, etat: b.etat,
      phrase: (avec === 'bat' || avec === 'charrette') && Math.hypot(s.bete.x - g.x, s.bete.y - g.y) > PLACE.detendue + TRAIN.droite && attendIci ? 'Attend à l’écart' : { charrette: 'Tire la charrette', bat: charge.length ? 'Porte sur son dos' : 'Suit à la longe', araire: 'Tire l’araire', selle: 'Porte son cavalier' }[avec],
    };
  });
  const brouettes = (a.brouettes ?? []).map((c): VueBrouette => {
    const p = m.sim.personnes.find((q) => q.mene?.brouette === c.id);
    const g = p && gens.find((x) => x.id === p.id);
    if (!p || !g) return { ...c, roule: false, chemin: 0, ...chargement({}, 1) };
    const { bouge, metres } = metresDe(p);
    return { id: c.id, ...pousser(c, g, t), meneur: p.id, roule: bouge, chemin: metres, ...chargement(p.porte, portage(m, p)) };
  });
  const refusC = a.betes[0] && refusDe(m, a.betes[0], 'charrette');
  const achats = { ane: offreDe(m, 'ane'), cheval: offreDe(m, 'cheval'), charrette: offreDe(m, 'charrette') };
  return {
    betes, charrettes, charrette: charrettes.find((c) => c.bete) ?? charrettes[0] ?? null, ...(refusC && !a.betes[0]!.meneur && { refusCharrette: refusC }), araire, ...(a.ouvrage?.quoi === 'araire' && { araireEnCours: a.ouvrage.fait / EQUIPEMENTS[a.ouvrage.quoi].heures }),
    brouettes, ...(a.ouvrage?.quoi === 'brouette' && { brouetteEnCours: a.ouvrage.fait / EQUIPEMENTS.brouette.heures }),
    seul: a.seul !== false, achats, cheval: achats.cheval,
  };
}
export interface DemandeBete {
  id: 'attacher' | 'abri' | 'foin';
  nom: string;
  possible: boolean;
  raison?: string;
  /** Pour `abri` et `foin` : où planter son piquet (`placerPiquet`). Pour `attacher` : le joueur touche l'endroit. */
  ou?: Vec;
}
/** Ce qu'on peut demander pour cette bête, et pourquoi pas. */
export function demandesBete(m: Monde, id: string): DemandeBete[] {
  const b = beteDe(m.sim, id);
  if (!b) return [];
  const de = (x: DemandeBete['id'], nom: string, raison: string | null, ou?: Vec): DemandeBete => ({ id: x, nom, possible: !raison, ...(raison && { raison }), ...(ou && { ou }) });
  const l = abris(m, b);
  const abri = l.find((p) => foin(m, p)) ?? l[0];
  const tas = m.sim.stocks.filter((s) => foinDans(s.contenu) > 1 && s.genre !== 'foyer').sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
  const pres = tas && caseLibre(grille(m), { x: tas.x + 2, y: tas.y }, 6);
  return [
    de('attacher', 'L’attacher ailleurs', null),
    de('abri', 'Le mettre à l’abri', abri ? null : 'Il lui faut un mur sous un toit : finis d’abord ta maison.', abri),
    de('foin', 'Le mener au foin', pres ? null : 'Tu n’as ni fourrage ni paille : fauche des herbes hautes, ou moissonne du blé.', pres ?? undefined),
  ];
}
