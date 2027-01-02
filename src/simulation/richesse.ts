import { MEUBLES_MAISONS } from '../donnees/meubles';
import type { IdRessource } from '../donnees/ressources';
import { fetePartagee } from './lignee';
import { entrainDeFete } from './metiers';
import { type ChoixVin, offreVin, vinDeFete } from './vin';
import { nombre } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import { type Avoir, type FamilleAvoir, avoirDe, terresAJour, terresReconstituees } from './avoir';
import type { Lettre, Simulation } from './contrat';
import { type FamilleObjet, NIVEAUX_OBJETS, type NiveauObjet } from './donnees/niveaux-objets';
import { NOURRITURE } from './donnees/ressources';
import { AVANCE, FETE, LIVRES_DU_RANG, NIVEAUX_RICHESSE, PAR_RANG, RANGS, RYTHME_RICHESSE } from './donnees/richesse';
import { aDuFeu } from './lecture';
import { MINUTES_JOUR, type Monde, noter, quantite, vue } from './monde';
import { seGate } from './rangement';
import { type EtatRichesse, PARTS_REPERE, type Repere } from './richesse-etat';
import { livresChezSoi } from './roles';
import { prendre, rationsDe, rationsUnite } from './stocks';
import { deplaire, leSeigneur, refusDeTenue } from './tenue';
import { type ResultatTache, commander } from './taches';

/**
 * Les trente niveaux et les six rangs. L'avoir (`avoir.ts`) donne le niveau ; on monte aussitôt, on descend après une saison entière sous le
 * seuil, d'un niveau à la fois. Changer de rang se propose et peut se refuser ; un rang ne se perd jamais. Rien ne tourne tant que
 * `simulation.richesse` est absent. État et relecture : `richesse-etat.ts`. Ce que l'écran voit : `facades/niveaux.ts`.
 */

const PAS_ACTIF = 'On ne compte pas encore les niveaux ici.';
const enPieces = (x: number): string => ((n) => `${nombre(n, 0)} ${n > 1 ? 'pièces' : 'pièce'}`)(Math.max(1, Math.ceil(x - 1e-6)));
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;

// ───────────── L'échelle ─────────────

const fiche = (niveau: number): (typeof NIVEAUX_RICHESSE)[number] => NIVEAUX_RICHESSE[Math.max(1, Math.min(NIVEAUX_RICHESSE.length, niveau)) - 1]!;
/** Le niveau que vaut un avoir, de 1 à 30. Sous le premier seuil, on est quand même au premier niveau. */
export const niveauPour = (avoir: number): number => Math.max(1, NIVEAUX_RICHESSE.filter((n) => avoir >= n.seuil).length);
export const rangDuNiveau = (niveau: number): number => Math.ceil(niveau / PAR_RANG);
const premierDuRang = (rang: number): number => (rang - 1) * PAR_RANG + 1;
const dernierDuRang = (rang: number): number => rang * PAR_RANG;

// ───────────── Ce que l'on voit et ce que l'on peut poser ─────────────

/** « famille/identifiant » : `mur/marbre`, `garniture/bain/dore`. Un identifiant seul est cherché parmi les meubles, puis dehors, les clôtures et les plantes. */
function objet(id: string): NiveauObjet | undefined {
  const i = id.indexOf('/');
  const dans = (f: string, x: string): NiveauObjet | undefined => (Object.hasOwn(NIVEAUX_OBJETS, f) && Object.hasOwn(NIVEAUX_OBJETS[f as FamilleObjet], x) ? NIVEAUX_OBJETS[f as FamilleObjet][x] : undefined);
  if (i >= 0) return dans(id.slice(0, i), id.slice(i + 1));
  return dans('meuble', id) ?? dans('dehors', id) ?? dans('cloture', id) ?? dans('nature', id);
}
const jusqua = (id: string, niveau: number, avance: number): boolean => { const o = objet(id); return !o || !!o.libre || (!o.attend && o.niveau <= niveau + avance); };
/** Le niveau 1 à 30 d'une chose ; null si la table ne la connaît pas (elle est alors toujours montrée et permise : on ne cache rien par erreur). */
export const niveauObjet = (id: string): number | null => objet(id)?.niveau ?? null;
/** Le montre-t-on ? Jusqu'à trois niveaux au-dessus du sien, et toujours ce qui sert à vivre. Ce que l'on possède déjà reste visible : à l'appelant de le savoir, ou `estOffert`. */
export const visibleAuNiveau = (idObjet: string, niveauDuJoueur: number): boolean => jusqua(idObjet, niveauDuJoueur, AVANCE.visible);
/** Peut-on l'acheter, le poser ou le bâtir, si l'on a de quoi le payer ? Oui dès qu'on le voit : ni cadenas, ni ligne grisée. */
export const achetableAuNiveau = (idObjet: string, niveauDuJoueur: number): boolean => jusqua(idObjet, niveauDuJoueur, AVANCE.permis);

/** Le niveau qui ouvre les choses : celui que l'on tient ; et pour qui a refusé un rang, ou rattrape ses niveaux, celui que vaut son avoir. */
function pourLesChoses(r: EtatRichesse, avoir: number): number {
  const vaut = niveauPour(avoir);
  return r.rattrape !== undefined || r.niveau >= dernierDuRang(r.rang) ? Math.max(r.niveau, vaut) : r.niveau;
}
export const niveauDesChoses = (etat: EtatJeu): number | null => { const r = etat.simulation?.richesse; return r ? pourLesChoses(r, avoirDe(etat).total) : null; };
/** Ce que le joueur a déjà, posé, rangé ou bâti. */
function possede(etat: EtatJeu, id: string): boolean {
  const i = id.indexOf('/');
  const [famille, x] = i < 0 ? ['', id] : [id.slice(0, i), id.slice(i + 1)];
  const sim = etat.simulation;
  switch (famille) {
    case 'mur': case 'sol': case 'toit': case 'ouverture': {
      const postes = famille === 'ouverture' ? ['porte', 'fenetre'] : famille === 'mur' ? ['mur', 'cloison'] : [famille];
      return !!sim?.batis?.some((b) => Object.keys(b.postes).some((k) => { const [, poste, m] = k.split('/'); return m === x && postes.includes(poste!); })) || (famille === 'sol' && !!sim?.ouvrages?.sols.some((s) => s.id === x));
    }
    case '': case 'meuble': case 'dehors': case 'nature': case 'cloture':
      return (famille !== 'dehors' && (etat.meubles.some((m) => m.type === x) || !!sim?.ranges?.some((r) => r.type === x))) || (famille !== 'meuble' && (etat.exterieurs.some((e) => e.type === x) || etat.traces.some((t) => t.type === x)));
    default: return false;
  }
}
/** Une seule fonction pour tous les menus et le marchand : faut-il le montrer, et peut-on en prendre un neuf ? Les deux vont ensemble, sauf pour ce que l'on possède déjà de bien plus riche : cela se voit, se pose et se déplace, sans se racheter. Tout, tant que le réglage est éteint. */
export function estOffert(etat: EtatJeu, id: string): { visible: boolean; permis: boolean } {
  if (MEUBLES_MAISONS.has(id.slice(id.indexOf('/') + 1)) && etat.simulation && !etat.simulation.demeures) return { visible: false, permis: false };
  const n = niveauDesChoses(etat);
  if (n === null) return { visible: true, permis: true };
  const permis = achetableAuNiveau(id, n);
  return { visible: permis || visibleAuNiveau(id, n) || possede(etat, id), permis };
}
export interface Ouverture {
  /** « famille/identifiant ». */
  id: string;
  famille: FamilleObjet;
  nom: string;
  /** Libre depuis toujours : ce niveau dit seulement que c'est le bon moment. */
  conseil: boolean;
}
/** Tout ce que l'échelle place à ce niveau, ce qui n'est pas libre d'abord. On le voit et on le pose déjà trois niveaux plus tôt. */
export const ouvertesAuNiveau = (niveau: number): Ouverture[] =>
  (Object.entries(NIVEAUX_OBJETS) as [FamilleObjet, Readonly<Record<string, NiveauObjet>>][])
    .flatMap(([famille, l]) => Object.entries(l).flatMap(([id, o]): Ouverture[] => (o.niveau === niveau && !o.attend && !o.maisons ? [{ id: `${famille}/${id}`, famille, nom: o.nom, conseil: !!o.libre }] : [])))
    .sort((a, b) => Number(a.conseil) - Number(b.conseil));

// ───────────── Monter, descendre ─────────────

const passes = (sim: Pick<Simulation, 'pas'>, depuis: number): number => (sim.pas - depuis) / MINUTES_JOUR;
/** Le rang que l'on pourrait prendre, d'après la seule richesse, une fois au dernier niveau du sien. */
const rangAPortee = (r: EtatRichesse, avoir: number): number | null => (r.rang < RANGS.length && r.niveau >= dernierDuRang(r.rang) && avoir >= fiche(premierDuRang(r.rang + 1)).seuil ? r.rang + 1 : null);
/** Jours à attendre avant que le seigneur repropose un rang refusé. */
const attente = (sim: Pick<Simulation, 'pas'>, r: EtatRichesse, rang: number): number => (r.refus?.rang === rang ? Math.max(0, RYTHME_RICHESSE.refus - passes(sim, r.refus.pas)) : 0);

const demandeDesLivres = (rang: number): boolean => LIVRES_DU_RANG.rangs[rang] !== undefined;
/**
 * À l'ouverture. Une partie d'avant les livres : le rang qu'elle vise à ce moment garde ses conditions d'avant. On la reconnaît à ce que rien n'est écrit dans `savoir` : dans
 * une partie qui connaît les livres, ce champ vient avec le rang d'avant (`accepterRang`). L'état lui-même si ce rang n'en demande pas, ou si c'est déjà fait.
 */
export const dispenserDesLivres = (etat: EtatJeu): ResultatTache => {
  const { roles, richesse: r } = etat.simulation ?? {};
  if (!roles || !r || r.savoir || !demandeDesLivres(r.rang + 1)) return { ok: true, etat };
  return commander(etat, (m) => { m.sim.richesse = { ...r, savoir: { rang: r.rang + 1, dispense: true } }; return undefined; });
};
/** Le rang dont la lettre tarde faute de livres, combien il en faut et combien on en a ; null : rien ne la retient. */
function livresAttendus(m: Pick<Monde, 'etat' | 'sim'>, r: EtatRichesse, avoir: number): { rang: number; faut: number; la: number; jours: number } | null {
  const rang = rangAPortee(r, avoir);
  const faut = rang === null ? undefined : LIVRES_DU_RANG.rangs[rang];
  if (rang === null || faut === undefined || !m.sim.roles || r.savoir?.rang !== rang || r.savoir.dispense || r.refus?.rang === rang || lettreDuRang(m.sim, r, true)) return null;
  const [la, jours] = [livresChezSoi(m), LIVRES_DU_RANG.attente - (r.savoir.pas === undefined ? 0 : passes(m.sim, r.savoir.pas))];
  return la >= faut || jours <= 0 ? null : { rang, faut, la, jours };
}
function monter(r: EtatRichesse, vaut: number, pas: number): EtatRichesse {
  const { rattrape, ...sansRattrapage } = r;
  if (rattrape !== undefined && vaut <= r.niveau) return sansRattrapage;
  const attend = rattrape !== undefined && (pas - rattrape) / MINUTES_JOUR < RYTHME_RICHESSE.rattrapage;
  const niveau = attend ? r.niveau : Math.min(vaut, dernierDuRang(r.rang), rattrape === undefined ? Infinity : r.niveau + 1);
  if (niveau <= r.niveau) return r;
  const { sousDepuis: _sousDepuis, annonce, ...reste } = r;
  // Remonter là d'où l'on vient de descendre ne se fête pas deux fois.
  const retour = !!annonce?.baisse && niveau <= annonce.niveau + 1;
  return { ...reste, ...(rattrape !== undefined && { rattrape: pas }), niveau, annonce: { niveau, pas }, ...(!retour && { fetes: [...(r.fetes ?? []), niveau] }) };
}
/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés : niveau et rang d'office, une seule annonce, une seule fête. */
export const activerNiveaux = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.richesse ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: PAS_ACTIF };
    const e = vue(m);
    const niveau = niveauPour(avoirDe(e).total);
    m.sim.richesse = {
      niveau, rang: rangDuNiveau(niveau), terres: terresReconstituees(e),
      // Un pays tout neuf n'a rien à apprendre.
      ...((m.sim.pas > 0 || niveau > 1) && { annonce: { niveau, pas: m.sim.pas, office: true as const } }), ...(niveau > 1 && { fetes: [niveau] }),
    };
    return undefined;
  });
const reperer = (niveau: number, { familles, use }: Avoir): Repere => {
  const parts: Omit<Repere, 'niveau'> = { ...familles, ...use };
  return { niveau, ...(Object.fromEntries(PARTS_REPERE.map((x) => [x, Math.round(parts[x])])) as typeof parts) };
};
/** Le plus haut avoir depuis que l'on tient ce niveau. Sous le seuil, il ne bouge pas : c'est à lui que l'on compare. */
function tenirRepere(r: EtatRichesse, a: Avoir): EtatRichesse {
  if (a.total < fiche(r.niveau).seuil) return r;
  const n = reperer(r.niveau, a);
  const total = (x: Repere): number => Object.keys(a.familles).reduce((s, f) => s + x[f as FamilleAvoir], 0);
  if (r.repere?.niveau === r.niveau && (total(r.repere) > total(n) || PARTS_REPERE.every((x) => r.repere![x] === n[x]))) return r;
  return { ...r, repere: n };
}
/** Une fois par heure de jeu (`temps.ts`). */
export function tenirRichesse(m: Monde): void {
  const e = vue(m);
  const terres = terresAJour(e, m.sim.richesse!.terres);
  let r: EtatRichesse = terres === m.sim.richesse!.terres ? m.sim.richesse! : { ...m.sim.richesse!, terres };
  const avoir = avoirDe(e);
  const { total } = avoir;
  r = monter(r, niveauPour(total), m.sim.pas);
  // Au premier niveau de son rang, on ne descend plus : le rang est acquis.
  if (r.niveau <= premierDuRang(r.rang) || total >= fiche(r.niveau).seuil) {
    if (r.sousDepuis !== undefined) { const { sousDepuis: _sousDepuis, ...reste } = r; r = reste; }
  } else if (r.sousDepuis === undefined) r = { ...r, sousDepuis: m.sim.pas };
  else if (passes(m.sim, r.sousDepuis) >= RYTHME_RICHESSE.chute) {
    const niveau = r.niveau - 1;
    const { sousDepuis: _sousDepuis, ...reste } = r;
    // La fête d'un niveau que l'on n'a plus n'a plus lieu d'être.
    const fetes = r.fetes?.filter((n) => n <= niveau);
    r = { ...reste, niveau, annonce: { niveau, pas: m.sim.pas, baisse: true }, ...(fetes && { fetes }), ...(niveau > premierDuRang(r.rang) && total < fiche(niveau).seuil && { sousDepuis: m.sim.pas }) };
  }
  r = tenirRepere(r, avoir);
  if (m.sim.roles && r.savoir?.rang !== r.rang + 1 && demandeDesLivres(r.rang + 1) && rangAPortee(r, total) === null) r = { ...r, savoir: { rang: r.rang + 1 } };
  if (r.savoir?.pas === undefined && livresAttendus(m, r, total)) r = { ...r, savoir: { rang: r.rang + 1, pas: m.sim.pas } };
  if (r !== m.sim.richesse) m.sim.richesse = r;
}

// ───────────── Les commandes ─────────────

/** Le rang pour lequel le messager doit partir (`visites.ts`) : une lettre par proposition, une autre un an après chaque refus. */
export function rangAPorter(m: Monde): number | null {
  const r = m.sim.richesse;
  if (!r || r.rang >= RANGS.length || attente(m.sim, r, r.rang + 1) > 0 || lettreDuRang(m.sim, r, true)) return null;
  const { total } = avoirDe(vue(m));
  return livresAttendus(m, r, total) ? null : rangAPortee(r, total);
}
/** La lettre qui propose le rang suivant, et qui attend une réponse. Celle d'avant un refus ne compte plus. */
const lettreDuRang = (sim: Pick<Simulation, 'lettres'>, r: EtatRichesse, enRoute = false): Lettre | undefined =>
  sim.lettres.find((l) => l.genre === 'rang' && l.rang === r.rang + 1 && (l.recue === undefined ? enRoute : !(r.refus?.rang === l.rang && l.recue <= r.refus.pas)));
/** Le rang proposé, ou la phrase qui dit pourquoi il n'y en a pas. */
function propose(m: Monde, total: number): { rang: number; lettre: Lettre } | { raison: string } {
  const r = m.sim.richesse;
  if (!r) return { raison: PAS_ACTIF };
  const rang = rangAPortee(r, total);
  if (rang === null) return { raison: 'Le seigneur ne te propose pas de rang en ce moment.' };
  const [reste, lettre] = [Math.ceil(attente(m.sim, r, rang)), lettreDuRang(m.sim, r)];
  return reste > 0 ? { raison: `Tu as refusé ce rang : le seigneur te le proposera de nouveau dans ${jours(reste)}.` } : lettre ? { rang, lettre } : { raison: 'Le seigneur ne t’a pas encore écrit : attends son messager.' };
}
/** Répondre, c'est avoir lu. */
const lue = (m: Monde, l: Lettre): void => void (m.sim.lettres = m.sim.lettres.map((x) => (x.id === l.id && !x.lue ? { ...x, lue: true as const } : x)));
/** « J'accepte. » Le niveau suit aussitôt l'avoir ; après un refus, il n'en gagne qu'un, puis un par saison. */
export const accepterRang = (etat: EtatJeu): ResultatTache =>
  commander(etat, (m) => {
    const { total } = avoirDe(vue(m));
    const p = propose(m, total);
    if ('raison' in p) return p;
    const tenue = refusDeTenue(m, leSeigneur(m));
    if (tenue) return { raison: tenue };
    deplaire(m, leSeigneur(m));
    const { refus, savoir: _savoir, ...r } = m.sim.richesse!;
    const enRetard = refus?.rang === p.rang || r.rattrape !== undefined;
    // Le premier niveau du rang vient avec lui.
    m.sim.richesse = monter({ ...r, rang: p.rang, ...(m.sim.roles && demandeDesLivres(p.rang + 1) && { savoir: { rang: p.rang + 1 } }), ...(enRetard && { rattrape: -Infinity }) }, niveauPour(total), m.sim.pas);
    lue(m, p.lettre);
    return undefined;
  });
/** « Plus tard. » On garde son rang et son nom ; les choses, elles, continuent de s'ouvrir avec l'avoir. */
export const refuserRang = (etat: EtatJeu): ResultatTache =>
  commander(etat, (m) => {
    const p = propose(m, avoirDe(vue(m)).total);
    if ('raison' in p) return p;
    m.sim.richesse = { ...m.sim.richesse!, refus: { rang: p.rang, pas: m.sim.pas } };
    lue(m, p.lettre);
    return undefined;
  });
const siens = (m: Pick<Monde, 'sim'>): Monde['sim']['personnes'] => m.sim.personnes.filter((p) => p.statut !== 'libre');
export const rationsEnReserve = (m: Monde, feu: boolean): number => m.sim.stocks.filter((s) => s.genre !== 'foyer').reduce((s, x) => s + rationsDe(x.contenu, feu), 0);
/** Prend tant de rations dans les réserves, ce qui se garde le moins d'abord. Rend ce qui a manqué. */
export function servir(m: Monde, rations: number, feu: boolean): number {
  let faim = rations;
  const tables = m.sim.stocks.filter((s) => s.genre !== 'foyer');
  for (const [res] of Object.entries(NOURRITURE) as [IdRessource, unknown][]) for (const { id } of tables) {
    const s = m.sim.stocks.find((x) => x.id === id);
    const unite = rationsUnite(res, feu);
    if (!s || faim <= 1e-9 || unite <= 0) continue;
    const q = Math.min(quantite(s.contenu, res), faim / unite);
    if (q <= 0) continue;
    prendre(m, s, res, q);
    noter(m, 'mange', res, q);
    faim -= q * unite;
  }
  return Math.max(0, faim);
}
/** Ceux qui viennent à la fête d'un niveau. */
export const convivesDeLaFete = (m: Pick<Monde, 'sim'>): number => siens(m).length;
/** Le joueur donne la fête d'un niveau gagné, la plus ancienne d'abord. Chacun mange à sa faim. Seul au pays : un bon repas, et c'est tout. `choix` : le vin servi ; sans rien dire, aucun. */
export const lancerFete = (etat: EtatJeu, choix: ChoixVin = 'aucun'): ResultatTache =>
  commander(etat, (m) => {
    const r = m.sim.richesse;
    if (!r) return { raison: PAS_ACTIF };
    const [niveau, ...reste] = r.fetes ?? [];
    if (niveau === undefined) return { raison: 'Tu n’as pas de niveau à fêter.' };
    const gens = siens(m);
    const feu = aDuFeu(vue(m));
    const faim = gens.length * FETE.rations;
    if (rationsEnReserve(m, feu) < faim - 1e-6) return { raison: `Il faut de quoi manger pour une fête : garde ${Math.ceil(faim)} ${faim > 1 ? 'rations' : 'ration'}.` };
    const { raison } = offreVin(m, choix, gens.length);
    if (raison) return { raison };
    servir(m, faim, feu);
    if (m.sim.lignee?.cours) fetePartagee(m);
    const vin = vinDeFete(m, gens.length, choix);
    m.sim.personnes = m.sim.personnes.map((p) => (p.statut === 'libre' ? p : { ...p, besoins: { ...p.besoins, faim: 0 }, moral: Math.min(1, p.moral + FETE.entrain * entrainDeFete(m) * vin) }));
    const { fetes: _fetes, ...garde } = r;
    m.sim.richesse = { ...garde, ...(reste.length > 0 && { fetes: reste }) };
    return { avis: gens.length > 1 ? `On fête ton niveau : te voilà ${fiche(niveau).nom} ! Tout le monde mange à sa faim${vin > 1 ? (choix === 'meilleur' ? ', et l’on ouvre tes vieilles bouteilles' : ', et le vin coule') : ''}.` : `Te voilà ${fiche(niveau).nom} ! Tu t’offres un bon repas.` };
  });

// ───────────── Ce qu'il faut en dire ─────────────

export type QuoiBaisse = FamilleAvoir | 'toits' | 'outils' | 'clotures' | 'inconnu';
/** Ce qui a baissé depuis le repère, du plus gros au plus petit. Ce que l'on a bâti ou acheté entre-temps n'est pas perdu : c'est ôté des pièces, puis des réserves. */
function baisses(m: Monde, a: Avoir, avant: Repere): [number, string, QuoiBaisse][] {
  const ici = reperer(avant.niveau, a);
  const perdu = (x: (typeof PARTS_REPERE)[number]): number => Math.max(0, avant[x] - ici[x]);
  const use = (x: 'toits' | 'outils' | 'clotures'): number => Math.max(0, ici[x] - avant[x]);
  let gagne = (Object.keys(a.familles) as FamilleAvoir[]).reduce((s, x) => s + Math.max(0, ici[x] - avant[x]), 0);
  const net = (q: number): number => { const n = Math.max(0, q - gagne); gagne = Math.max(0, gagne - q); return n; };
  const pieces = net(perdu('pieces'));
  const reserves = net(Math.max(0, perdu('reserves') - use('outils')));
  return ([
    [pieces, 'tes pièces sont parties. Vends ta récolte au marchand pour en regagner', 'pieces'],
    [reserves, m.sim.cuisine && seGate(m).length ? 'tes réserves baissent, et certaines se gâtent. Mets-les à l’abri, ou vends-les' : 'tes réserves baissent. Récolte et range de quoi les remplir', 'reserves'],
    [use('toits'), USURE.toits, 'toits'], [use('outils'), USURE.outils, 'outils'], [use('clotures'), USURE.clotures, 'clotures'],
    [perdu('maisons') - use('toits') - use('clotures'), 'tu as moins de bâtiments qu’avant. Bâtis, et ta fortune remontera', 'maisons'],
    [perdu('meubles'), 'tu as moins de meubles qu’avant. Fais-en de nouveaux', 'meubles'],
    [perdu('terres'), 'tu as moins de terre qu’avant. Achètes-en quand tu pourras', 'terres'],
    [perdu('betes'), 'tes bêtes et tes charrettes valent moins qu’avant. Prends soin d’elles', 'betes'],
  ] as [number, string, QuoiBaisse][]).filter(([n]) => n >= 1).sort((x, y) => y[0] - x[0]);
}
const USURE = { toits: 'tes toits vieillissent. Répare-les, et ils reprennent leur valeur', outils: 'tes outils s’usent. Entretiens-les, ou fais-en de neufs', clotures: 'tes clôtures vieillissent. Redresse-les' } as const;
/** Pourquoi l'avoir a baissé, et quoi faire : la plus grosse baisse. Pays d'avant, sans repère : l'usure si elle pèse, sinon on n'accuse rien de précis. */
function causeDe(m: Monde, a: Avoir): { phrase: string; quoi: QuoiBaisse } {
  const avant = m.sim.richesse?.repere;
  const vraie = avant && baisses(m, a, avant)[0];
  if (vraie) return { phrase: vraie[1], quoi: vraie[2] };
  const [perte, phrase, quoi] = ([[a.use.toits, USURE.toits, 'toits'], [a.use.outils, USURE.outils, 'outils'], [a.use.clotures, USURE.clotures, 'clotures']] as [number, string, QuoiBaisse][]).sort((x, y) => y[0] - x[0])[0]!;
  return perte >= 20 ? { phrase, quoi } : { phrase: 'tu as dépensé ou usé plus que tu n’as gagné. Bâtis, ou vends ta récolte', quoi: 'inconnu' };
}
const liste = (l: readonly Ouverture[], n = 4): string => l.slice(0, n).map((o) => o.nom.toLowerCase()).join(', ') + (l.length > n ? '…' : '');
/** Matières et plats ne se posent pas : l'annonce n'en parle pas. */
const aMontrer = (niveau: number): Ouverture[] => ouvertesAuNiveau(niveau).filter((o) => !['matiere', 'plat', 'culture', 'bete', 'structure'].includes(o.famille));
function phraseAnnonce(r: EtatRichesse): string {
  const { niveau, baisse, office } = r.annonce!;
  const { nom } = fiche(niveau);
  if (baisse) return `Ta fortune est restée trop basse toute une saison : te voilà ${nom}. Rien de ce que tu as n’est perdu.`;
  if (office) return `On compte désormais tout ce que tu possèdes : te voilà ${nom}, ${RANGS[r.rang - 1]!.nom}. Rien de ce que tu as bâti ne change.`;
  // Ce qui vient de paraître est trois niveaux plus haut ; tout en bas, où tout est libre, un conseil.
  const neuf = aMontrer(niveau + AVANCE.visible).filter((o) => !o.conseil);
  const l = neuf.length ? neuf : aMontrer(niveau);
  return `Te voilà ${nom} !${l.length ? ` Regarde ce que tu peux avoir : ${liste(l)}${l.length > 4 ? '' : '.'}` : ''}`;
}
/** Ce qu'il faut en dire au joueur (`alertes.ts`). */
export function alertesRichesse(m: Monde): Alerte[] {
  const r = m.sim.richesse!;
  const a = avoirDe(vue(m));
  const res: Alerte[] = [];
  // À l'ouverture d'un ancien pays, elle attend que l'on ait lu ce que l'on dit de l'eau : une chose à la fois.
  if (r.annonce && passes(m.sim, r.annonce.pas) < RYTHME_RICHESSE.annonce * (r.annonce.office && m.sim.soif ? 2 : 1)) res.push({ id: `niveau:${r.annonce.niveau}`, niveau: r.annonce.baisse ? 'attention' : 'info', phrase: phraseAnnonce(r) });
  const { nom, seuil } = fiche(r.niveau);
  if (r.sousDepuis !== undefined && a.total < seuil) {
    const reste = Math.max(1, Math.ceil(RYTHME_RICHESSE.chute - passes(m.sim, r.sousDepuis)));
    const presse = reste <= RYTHME_RICHESSE.chute / 2;
    res.push({ id: 'sous_le_seuil', niveau: presse ? 'attention' : 'info', phrase: `Ta fortune baisse : ${causeDe(m, a).phrase}. Il te manque ${enPieces(seuil - a.total)}${presse ? ` : encore ${jours(reste)}, et tu ne seras plus ${nom}` : ` pour rester ${nom}`}.` });
  }
  const p = propose(m, a.total);
  if ('rang' in p) res.push({ id: `rang:${p.rang}`, niveau: 'info', phrase: `Le seigneur te propose un rang : ${RANGS[p.rang - 1]!.nom}. Lis sa lettre et réponds-lui.` });
  const l = livresAttendus(m, r, a.total);
  if (l) res.push({ id: `rang_livres:${l.rang}`, niveau: 'info', phrase: `Le seigneur aime les maisons où l’on sait lire : range ${l.faut} livres chez toi (tu en as ${l.la}) et sa lettre viendra aussitôt. Sinon, dans ${jours(Math.ceil(l.jours))}.` });
  if (r.fetes?.length && (!r.annonce || passes(m.sim, r.annonce.pas) < RYTHME_RICHESSE.fete)) res.push({ id: 'fete', niveau: 'info', phrase: siens(m).length > 1 ? `Tu es devenu ${fiche(r.fetes[0]!).nom} : donne une fête quand tu veux.` : `Tu es devenu ${fiche(r.fetes[0]!).nom} : offre-toi un bon repas quand tu veux.` });
  return res;
}

// ───────────── L'écran ─────────────

export const NOMS_AVOIR: Readonly<Record<FamilleAvoir, string>> = { maisons: 'Maisons et ouvrages', meubles: 'Meubles', terres: 'Terres', betes: 'Bêtes et charrettes', reserves: 'Réserves et outils', pieces: 'Pièces' };
export interface VueRichesse {
  /** 1 à 30, et son nom : « Fermier ». */
  niveau: number;
  nom: string;
  /** 1 à 6 : « Paysans libres ». */
  rang: number;
  nomRang: string;
  /** Avoir total, en pièces entières, et ce dont il est fait (la somme tombe juste à une pièce ou deux près). */
  avoir: number;
  familles: readonly { id: FamilleAvoir; nom: string; valeur: number }[];
  /** Le niveau d'après ; null au sommet. */
  prochain: {
    niveau: number;
    nom: string;
    seuil: number;
    /** Pièces qu'il manque. 0 : assez riche, mais il faut d'abord accepter le rang, ou attendre (`joursDeRattrapage`). */
    manque: number;
    /** 0..1, depuis le seuil du niveau tenu : pour la barre. */
    part: number;
    /** Ce que l'échelle y place : déjà visible, et déjà posable. */
    ouvre: readonly Ouverture[];
    /** Combien de choses, trois niveaux plus haut, il fera paraître : un nombre, jamais des noms. */
    aDecouvrir: number;
    /** Il faut changer de rang : « Paysans libres ». */
    nouveauRang?: string;
    /** Rang accepté après un refus : jours avant ce niveau. */
    joursDeRattrapage?: number;
    /** Assez riche pour ce rang, mais il manque des livres : combien il en faut, combien on en a, et dans combien de jours la lettre vient quand même. */
    livres?: { faut: number; la: number; jours: number };
  } | null;
  /** L'avoir est sous le seuil du niveau tenu. */
  sousLeSeuil: { manque: number; joursAvantDeDescendre: number; cause: string; /** De quoi parle la cause : une famille de l'avoir, ou ce qui s'use. */ quoi: QuoiBaisse } | null;
  /** Une lettre reçue attend sa réponse : `accepterRang(etat)` ou `refuserRang(etat)`. `lettreId` : la même dans `lettres(etat)`. */
  rangPropose: { rang: number; nom: string; lettreId: string; titre: string; texte: readonly string[]; dejaRefuse: boolean } | null;
  /** Rang refusé, et jours avant qu'il soit reproposé. */
  rangRefuse: { rang: number; nom: string; jours: number } | null;
  /** Le niveau à fêter (`lancerFete(etat)`), et combien de fêtes attendent. `seul` : ce sera un simple bon repas. */
  feteDue: { niveau: number; nom: string; nombre: number; seul: boolean } | null;
  /** La dernière montée ou descente. */
  annonce: { niveau: number; phrase: string; baisse: boolean; office: boolean; jours: number } | null;
  /** À passer à `visibleAuNiveau` et `achetableAuNiveau`. Au-dessus de `niveau` quand un rang attend. */
  niveauDesChoses: number;
}
/** Lue par `lireRichesse` (`lectures.ts`) ; null : réglage éteint. */
export function vueRichesse(m: Monde): VueRichesse | null {
  const r = m.sim.richesse;
  if (!r) return null;
  const a = avoirDe(vue(m));
  const ici = fiche(r.niveau);
  const apres = r.niveau < NIVEAUX_RICHESSE.length ? fiche(r.niveau + 1) : null;
  const choses = pourLesChoses(r, a.total);
  const p = propose(m, a.total);
  const refuse = r.refus && r.refus.rang === r.rang + 1 ? attente(m.sim, r, r.refus.rang) : 0;
  const fete = r.fetes?.[0];
  const l = livresAttendus(m, r, a.total);
  return {
    niveau: r.niveau, nom: ici.nom, rang: r.rang, nomRang: RANGS[r.rang - 1]!.nom, avoir: Math.floor(a.total + 1e-6),
    familles: (Object.keys(NOMS_AVOIR) as FamilleAvoir[]).map((id) => ({ id, nom: NOMS_AVOIR[id], valeur: Math.round(a.familles[id]) })),
    prochain: apres && {
      niveau: apres.niveau, nom: apres.nom, seuil: apres.seuil, manque: Math.max(0, Math.ceil(apres.seuil - a.total - 1e-6)), part: Math.max(0, Math.min(1, (a.total - ici.seuil) / (apres.seuil - ici.seuil))),
      ouvre: ouvertesAuNiveau(apres.niveau), aDecouvrir: ouvertesAuNiveau(apres.niveau + AVANCE.visible).filter((o) => !o.conseil).length, ...(rangDuNiveau(apres.niveau) > r.rang && { nouveauRang: RANGS[r.rang]!.nom }),
      ...(l && { livres: { faut: l.faut, la: l.la, jours: Math.ceil(l.jours) } }),
      ...(r.rattrape !== undefined && r.niveau < dernierDuRang(r.rang) && niveauPour(a.total) > r.niveau && { joursDeRattrapage: Math.max(1, Math.ceil(RYTHME_RICHESSE.rattrapage - passes(m.sim, r.rattrape))) }),
    },
    sousLeSeuil: r.sousDepuis !== undefined && a.total < ici.seuil ? { manque: Math.ceil(ici.seuil - a.total), joursAvantDeDescendre: Math.max(1, Math.ceil(RYTHME_RICHESSE.chute - passes(m.sim, r.sousDepuis))), ...((c) => ({ cause: c.phrase, quoi: c.quoi }))(causeDe(m, a)) } : null,
    rangPropose: 'rang' in p ? { rang: p.rang, nom: RANGS[p.rang - 1]!.nom, lettreId: p.lettre.id, titre: `Un rang pour toi : ${RANGS[p.rang - 1]!.nom}`, texte: RANGS[p.rang - 1]!.lettre, dejaRefuse: r.refus?.rang === p.rang } : null,
    rangRefuse: refuse > 0 ? { rang: r.refus!.rang, nom: RANGS[r.refus!.rang - 1]!.nom, jours: Math.ceil(refuse) } : null,
    feteDue: fete === undefined ? null : { niveau: fete, nom: fiche(fete).nom, nombre: r.fetes!.length, seul: siens(m).length <= 1 },
    annonce: r.annonce ? { niveau: r.annonce.niveau, phrase: phraseAnnonce(r), baisse: !!r.annonce.baisse, office: !!r.annonce.office, jours: Math.floor(passes(m.sim, r.annonce.pas)) } : null,
    niveauDesChoses: choses,
  };
}
