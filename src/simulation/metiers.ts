import { aDesRangs } from './treilles';
import { trouve } from './avis';
import { METIERS_VILLAGE, PRETEURS } from './donnees/prets';
import { type IdMetier, METIERS } from '../donnees/metiers';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { quantiteEnClair } from '../economie';
import type { Vec } from '../rendu/contrat';
import { ecrireAttelage } from './attelage';
import { estCouverte, estFait } from './bati';
import { besoinDe, manqueEnTout } from './chantiers';
import type { Contenu, EspeceBete, IdCulture, Personne, Simulation } from './contrat';
import { BETES } from './donnees/attelage';
import { APPRENTISSAGE, SANTE } from './donnees/besoins';
import { CUISINIER } from './donnees/cuisine';
import { SANS_METIER } from './donnees/chantiers';
import { ID_JOUEUR } from './donnees/depart';
import { METIERS_A_LEUR_TOUR, TOUR } from './donnees/embauche';
import type { IdAtelier } from './donnees/fours';
import { MAITRE } from './donnees/legendes';
import { AIDES, CARRIERE, CHANTIERS_DE, EFFETS, OUVRAGES, PRESENCE, RECONNUS } from './donnees/metiers';
import { QUALITES, USURE_PIOCHE } from './donnees/outils';
import { TOITS_USES } from './donnees/usure';
import { BABILLARD } from './donnees/vocations';
import { ardeurDuBlesse, emporter, prendreSonTour } from './chasse';
import { moutonsEtChevres, ouvragesElevage } from './elevage-etat';
import { estFemme, metierPour } from './embauche';
import { entrer } from './garde-manger';
import { ardeurDApprenti } from './lecons';
import { lire } from './lecture';
import { DT, type Monde, noter, quantite, remplacer, mettre, vue } from './monde';
import { entend } from './ordres';
import { outilDuTravail, outilPour } from './outils';
import { santeDeLaSoif } from './soif';
import { conteneursDe, poserASol } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type Travail, habilete, metierDe } from './travaux';

/**
 * Les métiers nouveaux : ce que chacun aide à faire (chiffres : `donnees/metiers.ts`), les heures de chacun, sa spécialité, son tablier, et les
 * journaliers utiles. Aucun n'est obligatoire pour vivre, et aucune recette ne change de métier : tout s'ajoute par-dessus.
 *
 * Le reste du jeu n'appelle ce fichier que si `simulation.metiersNouveaux` est là. Trois rythmes : à chaque minute d'ouvrage (`aideDuMetier`, puis
 * `noterOuvrage`, `gens.ts`), à chaque minute (`minuteDesMetiers`, `lecons.ts`), à chaque heure (`tenirMetiers`, `embauche.ts`). Ce que l'écran
 * voit : `facades/metiers.ts`.
 */

const PAS_ACTIF = 'Ces métiers n’existent pas encore ici.';
/** Ce qu'il suffit de connaître pour savoir qui sait quoi. */
type Chez = { readonly sim: Pick<Simulation, 'personnes' | 'metiersNouveaux'> };
const siens = (m: Chez): Personne[] => m.sim.personnes.filter((p) => p.statut !== 'libre');
/** 0 : personne chez soi ne le sait ; 1 : un homme du métier ; entre les deux, un débutant. Le meilleur compte. */
export const forceDe = (m: Chez, metier: IdMetier): number => (m.sim.metiersNouveaux ? siens(m).reduce((n, p) => Math.max(n, Math.min(1, p.metiers[metier] ?? 0)), 0) : 0);
/** Un effet plein (« deux fois ») ramené à ce que l'on sait : 1, rien. */
const selon = (force: number, plein: number): number => 1 + (plein - 1) * force;

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés : qui tenait la cuisine la garde, et sait désormais le métier de cuisinier. */
export const activerMetiers = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.metiersNouveaux ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: 'Ce n’est pas encore utile : pour le moment, personne n’a besoin d’un métier.' };
    m.sim.metiersNouveaux = true;
    accorderCuisiniers(m);
    return undefined;
  });

// ───────────── De qui est cet ouvrage ? ─────────────

const METAL_FIN: readonly string[] = ['bronze', 'acier'];
/** Les métiers nouveaux qui aident à ce travail ; le premier est le sien. Vide : c'est l'affaire d'un métier d'avant. */
export function ouvragesDe(m: Pick<Monde, 'etat' | 'sim'>, t: Pick<Travail, 'cle' | 'genre'>): readonly IdMetier[] {
  const id = t.cle.slice(2);
  switch (t.cle[0]) {
    case 'u': return t.genre === 'cuisiner' ? ['cuisinier'] : [];
    case 'e': return ['terrassier'];
    case 'h': return ['charron'];
    case 'j': return METAL_FIN.includes(m.sim.outils?.commandes.find((c) => c.id === id)?.qualite ?? '') ? ['armurier'] : [];
    case 'x': return conteneursDe(m.etat).get(id)?.type === 'sechoir_herbes' ? ['herboriste'] : ['saunier'];
    case 'p': {
      const culture = t.genre === 'recolter' ? m.sim.parcelles.find((p) => p.id === id)?.culture : undefined;
      return culture === 'lin' ? ['fileuse'] : culture === 'herbes' ? ['herboriste'] : [];
    }
    case 't': return t.genre === 'poser_collet' ? ['cordier'] : t.genre === 'relever_collet' ? ['boucher']
      : t.genre === 'reparer' && m.sim.taches.find((x) => x.id === id)?.objetId?.startsWith('toit:') ? ['couvreur'] : [];
    case 'c': {
      const c = m.sim.chantiers.find((x) => x.id === id);
      if (c?.etape === 'toit' || c?.etape === 'toit_bas') return ['couvreur'];
      if (c?.etape === 'fondations') return ['terrassier'];
      return (Object.keys(CHANTIERS_DE) as IdMetier[]).filter((x) => c?.type !== undefined && CHANTIERS_DE[x]!.includes(c.type));
    }
    case 'd': return t.genre === 'chasser' ? ['chasseur'] : ouvragesElevage(m.sim.elevage, t);
    default: return [];
  }
}

/** Juste avant une minute d'ouvrage : de quoi mesurer ce qu'elle a donné. Ne sert que d'`aideDuMetier` à `noterOuvrage`, dans la même minute. */
interface Avant { m: Monde; cle: string; metiers: readonly IdMetier[]; recolte: Contenu; ou: Vec; culture?: IdCulture; outil?: string; ligne?: number }
let avant: Avant | null = null;

/** Combien de fois plus vite il fait ce travail grâce à son métier (`travailler`, `gens.ts`). 1 : comme avant. */
export function aideDuMetier(m: Monde, p: Personne, t: Travail): number {
  const metiers = ouvragesDe(m, t);
  const parcelle = t.cle[0] === 'p' ? m.sim.parcelles.find((x) => x.id === t.cle.slice(2)) : undefined;
  const outil = forceDe(m, 'armurier') > 0 && m.sim.outils && outilDuTravail(m, t)?.requis ? outilPour(m, p, t) : null;
  const ligne = t.genre === 'pecher' ? m.sim.peche?.ligne?.usure : undefined;
  avant = { m, cle: t.cle, metiers, recolte: m.sim.bilan.recolte, ou: parcelle ?? t, ...(parcelle && { culture: parcelle.culture }), ...(outil && METAL_FIN.includes(outil.qualite) && { outil: outil.id }), ...(ligne !== undefined && { ligne }) };
  const h = habilete(p, t);
  let aide = 1;
  for (const x of metiers) {
    const [sien, vitesse] = [p.metiers[x], AIDES[x]!.vitesse];
    if (sien === undefined || vitesse === undefined) continue;
    // Il travaille de la main de son métier, si elle est meilleure que celle que demande la recette.
    aide = Math.max(aide, (selon(Math.min(1, sien), vitesse) * Math.max(h, sien)) / h);
  }
  if (m.sim.chasse) prendreSonTour(p.id);
  return aide * ardeurDuBlesse(m, p.id);
}
/** Il vient de travailler une minute à cet ouvrage : ce que les métiers en tirent de plus, ses heures, son tablier. */
export function noterOuvrage(m: Monde, p: Personne, t: Travail): Personne {
  // Il revient de la chasse les bras chargés.
  if (t.genre === 'chasser') p = emporter(m, p);
  const a = avant?.m === m && avant.cle === t.cle ? avant : null;
  avant = null;
  if (t.genre === 'apprendre') return p;
  if (a) tirerPlus(m, a, t);
  const metiers = a?.metiers ?? ouvragesDe(m, t);
  const metier = metiers.find((x) => p.metiers[x] !== undefined) ?? metiers.find((x) => RECONNUS.includes(x)) ?? metierDe(t);
  return compter(pratiquer(m, p, metier, metier === metierDe(t) ? 0 : DT), metier, 1);
}
/** Un peu plus d'habileté dans un métier qu'il connaît. Au feu de cuisine, on apprend à chaque plat servi (`cuisine.ts`). */
function pratiquer(m: Monde, p: Personne, metier: IdMetier, heures: number): Personne {
  const h = p.metiers[metier];
  if (!heures || h === undefined || h >= APPRENTISSAGE.max || (metier === 'cuisinier' && m.sim.cuisine?.cuisiniers[p.id] !== undefined)) return p;
  return { ...p, metiers: { ...p.metiers, [metier]: Math.min(APPRENTISSAGE.max, h + APPRENTISSAGE.heure * heures * ardeurDApprenti(m, p, metier)) } };
}
/** Compte ces minutes. À chaque heure ronde d'un métier, il en met le tablier : il ne change donc pas d'habit pour un coup de main. */
function compter(p: Personne, metier: IdMetier, minutes: number, tablier = true): Personne {
  const faites = Math.round((p.heures?.[metier] ?? 0) * 60);
  const heure = Math.floor((faites + minutes) / 60) > Math.floor(faites / 60);
  return { ...p, heures: { ...p.heures, [metier]: (faites + minutes) / 60 }, ...(tablier && heure && { tenue: metier }) };
}

// ───────────── En tirer plus, et faire durer ─────────────

function tirerPlus(m: Monde, a: Avant, t: Travail): void {
  const donner = (metier: IdMetier, r: IdRessource, part: number, culture?: IdCulture): void => {
    const q = (quantite(m.sim.bilan.recolte, r) - quantite(a.recolte, r)) * part * forceDe(m, metier);
    if (q <= 1e-9) return;
    noter(m, 'recolte', r, q);
    poserASol(m, r, q, a.ou.x, a.ou.y);
    if (culture) entrer(m, culture, r, q);
  };
  if (t.genre === 'relever_collet' || t.genre === 'boucherie') donner('boucher', 'viande', EFFETS.boucher);
  if (t.genre === 'recolter' && a.culture === 'lin') { donner('fileuse', 'tissu', EFFETS.fileuse); donner('fileuse', 'lin', EFFETS.fileuse); }
  if (t.genre === 'recolter' && a.culture === 'herbes') donner('herboriste', 'legumes', EFFETS.herboriste, 'herbes');
  // Une ligne nouée par un cordier s'use moins : on lui rend sa part de cette minute.
  const peche = m.sim.peche;
  if (a.ligne !== undefined && peche?.ligne && peche.ligne.usure > a.ligne) m.sim.peche = { ...peche, ligne: { usure: a.ligne + (peche.ligne.usure - a.ligne) / selon(forceDe(m, 'cordier'), EFFETS.cordier) } };
  // De même pour l'outil d'acier ou de bronze qu'il tient.
  const outils = m.sim.outils;
  if (a.outil && outils) {
    const use = DT * (outilDuTravail(m, t)?.roche ? USURE_PIOCHE : 1);
    const rendu = use * (1 - 1 / selon(forceDe(m, 'armurier'), EFFETS.armurier));
    m.sim.outils = { ...outils, liste: outils.liste.map((o) => (o.id === a.outil ? { ...o, usure: Math.max(0, o.usure - rendu) } : o)) };
  }
}
/** Durée d'un outil de cette qualité, en heures, avec ce que l'on sait faire chez soi. */
export const dureeDOutil = (m: Pick<Monde, 'sim'>, qualite: keyof typeof QUALITES): number => QUALITES[qualite].duree * (METAL_FIN.includes(qualite) ? selon(forceDe(m, 'armurier'), EFFETS.armurier) : 1);

/** À chaque minute (`tenirLecons`) : le charretier charge et décharge deux fois plus vite. */
export function minuteDesMetiers(m: Monde): void {
  m.sim.personnes.forEach((p, i) => {
    const a = p.activite;
    // Son métier s'apprend en portant.
    if (p.vocation === 'transporteur' && a.genre === 'porter') mettre(m.sim.personnes, i, (p = pratiquer(m, compter(p, 'transporteur', 1), 'transporteur', DT)));
    if ((p.mene?.avec !== 'bat' && p.mene?.avec !== 'charrette') || (a.genre !== 'porter' && a.genre !== 'conduire' && !(a.genre === 'oisif' && a.reste !== undefined))) return;
    let q = compter(p, 'charretier', 1);
    // Harnacher n'est pas charger.
    const harnache = a.attele && a.attele !== 'non' && (a.attele.bete !== p.mene.bete || a.attele.avec !== p.mene.avec);
    const plus = DT * (EFFETS.charretier.vitesse - 1) * Math.min(1, p.metiers.charretier ?? 0);
    if (plus && a.reste !== undefined && !harnache) q = { ...q, activite: { ...a, reste: Math.max(DT / 2, a.reste - plus) } };
    mettre(m.sim.personnes, i, pratiquer(m, q, 'charretier', DT));
  });
}

/** Une fois par heure (`tenirLesContrats`). */
export function tenirMetiers(m: Monde): void {
  accorderCuisiniers(m);
  menagerLesToits(m);
  menagerLesBetes(m);
  menagerLesCollets(m);
  guerir(m);
  tenirLesPanneaux(m);
  etreLa(m);
}
/** Une fois par jour, juste après que les toits ont vieilli (`passerUsure`). */
function menagerLesToits(m: Monde): void {
  const f = forceDe(m, 'couvreur');
  const u = m.sim.usure;
  if (!f || !u?.toits.length || Math.floor(m.heure) !== 0) return;
  m.sim.usure = { ...u, toits: u.toits.map((t) => (t.etat <= 0 || t.etat >= 1 ? t : { ...t, etat: Math.min(1, t.etat + (EFFETS.couvreur * f) / (TOITS_USES[t.type] ?? TOITS_USES['tuiles']!).jours) })) };
}
/** Une bête bien harnachée se fatigue moins : juste après `soigner`. */
function menagerLesBetes(m: Monde): void {
  const f = forceDe(m, 'bourrelier');
  const a = m.sim.attelage;
  if (!f || !a?.betes.some((b) => b.meneur !== undefined)) return;
  const auTravail = new Set(m.sim.personnes.flatMap((p) => p.mene?.bete ?? []));
  ecrireAttelage(m, { betes: a.betes.map((b) => (auTravail.has(b.id) ? { ...b, fatigue: Math.max(0, b.fatigue - BETES[b.espece].peine * EFFETS.bourrelier.fatigue * f) } : b)) });
}
/** Une prise use un collet d'un cran (`passerCollets`, juste avant) : celui d'un cordier, d'un demi. */
function menagerLesCollets(m: Monde): void {
  const f = forceDe(m, 'cordier');
  const s = m.sim.peche;
  if (!f || !s?.collets.some((c) => c.prise?.pas === m.sim.pas)) return;
  m.sim.peche = { ...s, collets: s.collets.map((c) => (c.prise?.pas === m.sim.pas ? { ...c, usure: Math.max(0, c.usure - 1 + 1 / selon(f, EFFETS.cordier)) } : c)) };
}
/** On guérit plus vite, quand rien n'épuise : ce que `subir` donne à chacun (`gens.ts`), une part de plus. */
function guerir(m: Monde): void {
  const plus = (EFFETS.guerison.herboriste - 1) * forceDe(m, 'herboriste') + (EFFETS.guerison.soigneur - 1) * forceDe(m, 'soigneur') + (EFFETS.guerison.barbier - 1) * (m.sim.familles?.familles.some((f) => f.compte && f.metier === 'barbier') ? 1 : forceDe(m, 'barbier'));
  if (!plus) return;
  m.sim.personnes.forEach((p, i) => {
    if (p.statut === 'libre' || p.sante >= 1 || (['faim', 'froid', 'sommeil'] as const).some((k) => p.besoins[k] >= SANTE.bout) || (m.sim.soif && santeDeLaSoif(m, p.besoins) > 0)) return;
    mettre(m.sim.personnes, i, { ...p, sante: Math.min(1, p.sante + plus / SANTE.guerison / 24) });
  });
}
const intendantDe = (m: Pick<Monde, 'sim'>): Personne | undefined => m.sim.personnes.find((p) => p.statut === 'solde' && p.vocation === 'intendant');
/** Un panneau que personne ne tient : l'intendant s'en charge de lui-même. */
function tenirLesPanneaux(m: Monde): void {
  const p = intendantDe(m);
  const libres = p ? m.etat.exterieurs.filter((e) => e.type === BABILLARD.type && estFait(m.etat, e.id) && m.sim.intendants?.[e.id] === undefined) : [];
  if (p && libres.length) m.sim.intendants = { ...m.sim.intendants, ...Object.fromEntries(libres.map((e) => [e.id, p.id])) };
}
/** Ceux qui servent par leur présence se font aussi la main. Pour ses gens, ces heures comptent ; le joueur, lui, garde le tablier de ce qu'il fait. */
function etreLa(m: Monde): void {
  if (m.heure < PRESENCE.heures[0] || m.heure >= PRESENCE.heures[1]) return;
  m.sim.personnes.forEach((p, i) => {
    if (p.statut === 'libre') return;
    let q = p;
    for (const x of PRESENCE.metiers) {
      if (p.metiers[x] === undefined || (p.statut === 'solde' && p.vocation !== x) || !UTILES[x]!(m)) continue;
      q = pratiquer(m, q, x, PRESENCE.part);
      if (p.statut === 'solde') q = compter(q, x, PRESENCE.part * 60, false);
    }
    if (q !== p) mettre(m.sim.personnes, i, q);
  });
}

// ───────────── Les aides que d'autres fichiers appliquent ─────────────

/** Charges d'homme en plus par voyage, pour qui mène une bête au bât ou une charrette (`portage`, `attelage.ts`). */
export const chargesEnPlus = (m: Pick<Monde, 'sim'>, p: Personne): number =>
  m.sim.metiersNouveaux && (p.mene?.avec === 'bat' || p.mene?.avec === 'charrette') ? EFFETS.charretier.charges * Math.min(1, p.metiers.charretier ?? 0) : 0;
/** Ce que coûte un mètre à un cheval ferré, comparé à celui qui ne l'est pas (`lenteur`, `attelage.ts`). 1 pour un âne. */
export const allureFerree = (m: Chez, espece: EspeceBete): number => (espece === 'cheval' ? 1 - EFFETS.marechal_ferrant * forceDe(m, 'marechal_ferrant') : 1);
/** Combien de fois plus longtemps se garde ce qui est au saloir ou au tonneau (`perteDe`, `rangement.ts`). */
export const gardeAuSel = (m: Pick<Monde, 'sim'>, r: IdRessource, type: string | undefined): number => ((type === 'saloir' || type === 'tonneau') && (r === 'viande' || r === 'poisson') ? selon(forceDe(m, 'saunier'), EFFETS.saunier) : 1);
/** Combien de fois plus d'entrain donne une fête (`lancerFete`, `richesse.ts`). */
export const entrainDeFete = (m: Pick<Monde, 'sim'>): number => selon(forceDe(m, 'menestrel'), EFFETS.menestrel);
/** Gorgées que tient une outre cousue aujourd'hui ; `ordinaire` : sans bourrelier (`soif.ts`). */
export const gorgeesDOutre = (m: Pick<Monde, 'sim'>, ordinaire: number): number => Math.max(ordinaire, Math.round(ordinaire + (EFFETS.bourrelier.outre - ordinaire) * forceDe(m, 'bourrelier')));

// ───────────── Le cuisinier ─────────────

/** Il se met au fourneau chaque jour (`cuisine.cuisiniers`), avec ce qu'il sait déjà du métier. */
export function prendreLaCuisine(m: Monde, id: string): void {
  const c = m.sim.cuisine;
  const p = m.sim.personnes.find((x) => x.id === id);
  if (c && p && p.statut === 'solde') m.sim.cuisine = { ...c, cuisiniers: { ...c.cuisiniers, [id]: Math.min(CUISINIER.max, Math.max(c.cuisiniers[id] ?? 0, p.metiers.cuisinier ?? CUISINIER.depart)) } };
}
/** La charge d'avant et le métier disent la même chose : la plus grande habileté vaut pour les deux, rien ne se perd. */
function accorderCuisiniers(m: Monde): void {
  const c = m.sim.cuisine;
  if (!c) return;
  for (const [id, h] of Object.entries(c.cuisiniers)) {
    const p = m.sim.personnes.find((x) => x.id === id);
    if (!p || p.statut === 'libre') continue;
    const su = p.metiers.cuisinier ?? 0;
    if (h > su) remplacer(m.sim.personnes, { ...p, metiers: { ...p.metiers, cuisinier: h } });
    else if (su > h && h < CUISINIER.max) prendreLaCuisine(m, id);
  }
}

// ───────────── Qui vient, qui change ─────────────

/** Bâti pour de bon, meuble ou objet du dehors. */
const possede = (m: Monde, ...types: readonly string[]): boolean => [...m.etat.exterieurs, ...m.etat.meubles].some((x) => types.includes(x.type) && estFait(m.etat, x.id));
const four = (m: Monde, ...types: readonly IdAtelier[]): boolean => !!m.sim.fours && possede(m, ...types);
const enChantier = (m: Monde, metier: IdMetier): boolean => m.sim.chantiers.some((c) => c.type !== undefined && CHANTIERS_DE[metier]!.includes(c.type));
const voisins = (m: Monde): number => m.sim.familles?.familles.filter((f) => f.compte).length ?? 0;
/** Ce qui appelle quelqu'un de ce métier. Dans l'ordre où ils se présentent. */
const UTILES: Readonly<Partial<Record<IdMetier, (m: Monde) => boolean>>> = {
  eleveur: (m) => !!m.sim.elevage?.enclos.some((e) => e.troupes.length > 0),
  cuisinier: (m) => !!m.sim.cuisine && !Object.keys(m.sim.cuisine.cuisiniers).length && siens(m).length > 1 && m.sim.stocks.some((s) => s.genre === 'foyer'),
  charbonnier: (m) => four(m, 'meule_charbon'),
  marechal_ferrant: (m) => !!m.sim.attelage?.betes.some((b) => b.espece === 'cheval'),
  couvreur: (m) => m.etat.maisons.some((h) => estCouverte(m.etat, h)),
  fondeur: (m) => four(m, 'bas_fourneau', 'four_fondeur'),
  tuilier: (m) => four(m, 'meule_briques'),
  puisatier: (m) => enChantier(m, 'puisatier') || (!!m.sim.soif && !possede(m, 'puits', 'puits_fortune')) || (!!m.sim.montagne?.filons && m.sim.montagne.creusees.length > 0),
  charretier: (m) => !!m.sim.attelage?.betes.length && m.sim.attelage.charrettes.length > 0,
  soigneur: (m) => siens(m).length > 3 || siens(m).some((p) => p.sante < 0.7),
  terrassier: (m) => !!m.sim.terrassement?.projets.length || m.sim.chantiers.some((c) => c.etape === 'piquets' || c.etape === 'fondations'),
  tonnelier: (m) => enChantier(m, 'tonnelier'),
  boucher: (m) => !!m.sim.peche?.collets.length || !!m.sim.elevage?.enclos.some((e) => e.abattre),
  chaufournier: (m) => four(m, 'meule_briques'),
  bourrelier: (m) => !!m.sim.attelage?.betes.length,
  cordier: (m) => !!m.sim.peche && (m.sim.peche.collets.length > 0 || !!m.sim.peche.ligne),
  intendant: (m) => possede(m, BABILLARD.type),
  saunier: (m) => possede(m, 'saloir', 'fumoir') || (!!m.sim.roles && possede(m, 'tonneau')),
  charron: (m) => !!m.sim.attelage?.betes.length && (!m.sim.attelage.araire || !!m.sim.attelage.ouvrage),
  herboriste: (m) => m.sim.parcelles.some((p) => p.culture === 'herbes'),
  fileuse: (m) => m.sim.parcelles.some((p) => p.culture === 'lin') || four(m, 'rouet'),
  menestrel: (m) => !!m.sim.richesse?.fetes?.length,
  tanneur: (m) => four(m, 'cuve_tanneur'),
  cirier: (m) => four(m, 'moule_chandelles'),
  fromager: (m) => four(m, 'egouttoir'),
  meunier: (m) => four(m, 'meule_bras', 'moulin_eau', 'moulin_vent'),
  boulanger: (m) => four(m, 'four_banal'),
  brasseur: (m) => four(m, 'cuve_biere'),
  vigneron: (m) => aDesRangs(m) || four(m, 'pressoir'),
  tisserand: (m) => four(m, 'metier_tisser'),
  tailleur: (m) => four(m, 'table_couture'),
  potier: (m) => four(m, 'four_potier'),
  tapissier: (m) => four(m, 'metier_tapisserie'),
  marbrier: (m) => four(m, 'banc_polisseur'),
  verrier: (m) => four(m, 'four_verrier'),
  jardinier: (m) => four(m, 'petite_serre', 'grande_serre'),
  copiste: (m) => four(m, 'pupitre_copiste'),
  apiculteur: (m) => !!m.sim.elevage?.ruches?.length,
  chasseur: (m) => !!m.sim.chasse?.equipement.length,
  transporteur: (m) => !!m.sim.entrepots?.length,
  // Un grand troupeau : à moins, l'éleveur suffit.
  berger: (m) => !!m.sim.elevage?.enclos.some((e) => moutonsEtChevres(e) >= 8),
  armurier: (m) => !!m.sim.outils && [...m.sim.outils.liste, ...m.sim.outils.commandes].some((o) => METAL_FIN.includes(o.qualite)),
  orfevre: (m) => four(m, 'etabli_orfevre') || m.sim.stocks.some((s) => (['lapis_brut', 'emeraude_brute', 'diamant_brut'] as const).some((r) => quantite(s.contenu, r) > 0)),
  // Avec un vrai village autour de soi.
  barbier: (m) => voisins(m) >= METIERS_VILLAGE.barbier.familles,
  boutiquier: (m) => voisins(m) >= METIERS_VILLAGE.boutiquier.familles,
  banquier: (m) => voisins(m) >= METIERS_VILLAGE.banquier.familles && (m.sim.richesse?.rang ?? 1) >= PRETEURS.banquier.rang,
};
/** Un chantier ouvert que seul quelqu'un de ce métier peut faire. Tout l'ouvrage du vannier se fait aussi sans métier : le moindre panier l'appelle, comme un tonneau le tonnelier. */
const attendu = (m: Monde, x: IdMetier): boolean => { const e = vue(m); return m.sim.chantiers.some((c) => { const b = besoinDe(e, c); return b?.metier === x && (x === 'vannier' || b.niveau > SANS_METIER.niveau); }); };
/** Les métiers qui serviraient aujourd'hui, et que personne à la solde du joueur ne sait déjà. Jamais un métier qui attend son ouvrage. */
export const metiersUtiles = (m: Monde): IdMetier[] => {
  const manque = (x: IdMetier): boolean => METIERS[x].attend === undefined && !m.sim.personnes.some((p) => p.statut === 'solde' && (p.metiers[x] ?? 0) >= 1);
  return [...(Object.keys(UTILES) as IdMetier[]).filter((x) => manque(x) && UTILES[x]!(m)), ...(TOUR.voie === 'ouvrage' ? METIERS_A_LEUR_TOUR.filter((x) => manque(x) && attendu(m, x)) : [])];
};
/** Le métier du prochain journalier utile, à tour de rôle ; null : personne ne servirait. */
export function journalierUtile(m: Monde, tour: number): IdMetier | null {
  const l = metiersUtiles(m);
  return l.length ? l[tour % l.length]! : null;
}
/** Ce qu'il sait d'autre en arrivant. */
export const voisinsDe = (metier: IdMetier): Personne['metiers'] => AIDES[metier]?.connait ?? {};

const attente = (metier: IdMetier): string | undefined => { const { attend } = METIERS[metier]; return attend && `attend ${attend}`; };
/** Un de ses gens change de métier. Il garde ce qu'il savait ; dans le nouveau, il commence débutant, sauf s'il le connaît déjà. */
export const changerMetier = (etat: EtatJeu, personneId: string, metier: IdMetier): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.metiersNouveaux) return { raison: PAS_ACTIF };
    if (!Object.hasOwn(METIERS, metier)) return { raison: 'Ce métier n’existe pas.' };
    const p = m.sim.personnes.find((x) => x.id === personneId);
    if (p?.id === ID_JOUEUR) return { raison: 'Toi, tu apprends un métier en prenant une leçon.' };
    if (p?.statut !== 'solde') return { raison: 'Cette personne ne travaille pas pour toi.' };
    if (attente(metier)) return { raison: `Ce métier n’a pas encore d’ouvrage : il ${attente(metier)}.` };
    if (p.vocation === metier) return { raison: 'C’est déjà son métier.' };
    if (!entend(m, p, ID_JOUEUR)) return { raison: `${estFemme(p) ? 'Elle' : 'Il'} n’entend pas : approche-toi.` };
    const { tenue: _tenue, ...reste } = p;
    const c = m.sim.cuisine;
    if (c && p.vocation === 'cuisinier') {
      const { [p.id]: _charge, ...autres } = c.cuisiniers;
      m.sim.cuisine = { ...c, cuisiniers: autres, commandes: c.commandes.filter((x) => x.pour !== p.id || !x.auto) };
    }
    if (p.vocation === 'intendant' && m.sim.intendants) m.sim.intendants = Object.fromEntries(Object.entries(m.sim.intendants).filter(([, id]) => id !== p.id));
    remplacer(m.sim.personnes, { ...reste, vocation: metier, metiers: { ...p.metiers, [metier]: p.metiers[metier] ?? CARRIERE.debutant } });
    trouve(m, { [metier]: 1 });
    if (metier === 'cuisinier') prendreLaCuisine(m, p.id);
    return undefined;
  });

// ───────────── Pour l'écran ─────────────

export type Maitrise = 'débutant' | 'confirmé' | 'maître';
const maitrise = (h: number): Maitrise => (h >= MAITRE.habilete ? 'maître' : h >= 1 ? 'confirmé' : 'débutant');
export interface SavoirFaire { metier: IdMetier; nom: string; habilete: number; maitrise: Maitrise; /** Heures faites dans ce métier. */ heures: number }
export interface VueCarriere {
  metier: IdMetier;
  nom: string;
  /** Ce qu'il a fait le plus, dès quarante heures : à écrire dans sa fiche. */
  specialite?: { metier: IdMetier; nom: string; heures: number };
  /** Le métier dont il porte le tablier. */
  tenue: IdMetier;
  /** Tous ses métiers, le mieux su d'abord. */
  savoirs: readonly SavoirFaire[];
}
const nomDe = (x: IdMetier): string => METIERS[x].nom;
/** Ce qu'il a fait le plus, dès `CARRIERE.specialiste` heures ; null : pas encore. */
export function specialiteDe(p: Pick<Personne, 'heures'>): { metier: IdMetier; heures: number } | null {
  const [mieux] = (Object.entries(p.heures ?? {}) as [IdMetier, number][]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return mieux && mieux[1] >= CARRIERE.specialiste - 1e-9 ? { metier: mieux[0], heures: mieux[1] } : null;
}
export function vueCarriere(etat: EtatJeu, personneId: string): VueCarriere | null {
  const m = lire(etat);
  const p = m?.sim.personnes.find((x) => x.id === personneId);
  if (!m?.sim.metiersNouveaux || !p) return null;
  const s = specialiteDe(p);
  const savoirs = (Object.entries(p.metiers) as [IdMetier, number][]).map(([x, h]): SavoirFaire => ({ metier: x, nom: metierPour(x, p), habilete: h, maitrise: maitrise(h), heures: p.heures?.[x] ?? 0 })).sort((a, b) => b.habilete - a.habilete);
  return { metier: p.vocation, nom: metierPour(p.vocation, p), ...(s && { specialite: { ...s, nom: metierPour(s.metier, p) } }), tenue: p.tenue ?? p.vocation, savoirs };
}
export interface VueMetier {
  id: IdMetier;
  nom: string;
  /** Pièces par jour, à titre de repère. */
  salaire: number;
  /** « Il couvre et répare les toits plus vite… » Absent : un métier grisé, ou le pêcheur. */
  dit?: string;
  /** Le même en chiffres. Absent : un métier d'avant. */
  chiffre?: string;
  /** Son ouvrage n'existe pas encore : à montrer en gris, sans réponse au doigt. `raison` : « attend la chasse ». */
  grise: boolean;
  raison?: string;
  /** Il servirait aujourd'hui, et personne ne le sait : quelqu'un pourrait se présenter. */
  utile: boolean;
  /** Ceux qui le savent, le joueur compris. */
  gens: readonly { id: string; nom: string; maitrise: Maitrise; femme: boolean }[];
}
export interface VueMetiers {
  metiers: readonly VueMetier[];
  /** Ce que dit l'intendant de ce qui manque aux chantiers ; absent : on n'en a pas. */
  intendant?: { id: string; nom: string; phrase: string };
}
/** Tous les métiers du jeu, dans l'ordre des données ; null : réglage éteint. */
export function vueMetiers(etat: EtatJeu): VueMetiers | null {
  const m = lire(etat);
  if (!m?.sim.metiersNouveaux) return null;
  const utiles = new Set(metiersUtiles(m));
  const metiers = (Object.keys(METIERS) as IdMetier[]).map((id): VueMetier => {
    const [aide, raison] = [AIDES[id], attente(id)];
    const fait = aide?.dit ?? OUVRAGES[id];
    const la = siens(m).filter((p) => p.metiers[id] !== undefined);
    // Le nom va avec ceux qui le savent, s'ils sont tous hommes, ou toutes femmes ; sinon, le nom courant.
    const femme = (p: Personne): boolean => p.id !== ID_JOUEUR && estFemme(p);
    const accorde = la.length && la.every((p) => femme(p) === femme(la[0]!)) ? la[0] : undefined;
    return {
      id, nom: accorde ? metierPour(id, accorde) : nomDe(id), salaire: METIERS[id].salaire, ...(fait !== undefined && { dit: `${(accorde ? femme(accorde) : id === 'fileuse') ? 'Elle' : 'Il'} ${fait}.` }), ...(aide && { chiffre: aide.chiffre }), grise: raison !== undefined, ...(raison !== undefined && { raison }), utile: utiles.has(id),
      gens: la.map((p) => ({ id: p.id, nom: p.nom, maitrise: maitrise(p.metiers[id]!), femme: femme(p) })),
    };
  });
  const moi = m.sim.personnes.find((p) => p.id === ID_JOUEUR && p.metiers.intendant !== undefined);
  const p = intendantDe(m) ?? moi;
  return { metiers, ...(p && { intendant: { id: p.id, nom: p.nom, phrase: ceQuiManque(m) } }) };
}
/** Les trois plus gros manques de tous les chantiers. */
function ceQuiManque(m: Monde): string {
  const l = manqueEnTout(m.etat).filter((x) => x.manque > 0).slice(0, 3).map((x) => quantiteEnClair(x.ressource, Math.ceil(x.manque)));
  return l.length ? `Il manque ${l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : l[0]} pour finir tes chantiers.` : 'Rien ne manque à tes chantiers.';
}
