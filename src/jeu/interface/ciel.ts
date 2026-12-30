import type { EffetsCiel } from '../moteur/ciel';
import type { EtatJeu } from '../contrat';
import type { ResultatTache, Temps, VueJour, VueMeteo } from '../../simulation';
import { envPourHeure } from '../../rendu/env';
import { type Climat, JOURS_SAISON } from '../../carte/contrat';
import { climatDe } from '../../modele';
import { direDate, texteDate } from './barre';
import { bouton, h, presser } from './dom';
import type { LigneFiche } from './fiches';
import { type NomIcone, icone } from './icones';
import { type Alerte, ID_JOUEUR, couvrirChamp, disponible, gelDuChamp, lireMeteo, ordonner, secheresse, tempete } from './lectures';
import { insecables } from './mode';
import { creerStandard } from './royaume/standard';
import type { Offre } from './vivres';

/** Le temps qu'il fait, dans l'interface : l'icône près de l'heure, sa petite fiche, le réglage du Menu, et ce qu'on peut faire contre la gelée et la pluie sur le foin. */

const ICONES: Readonly<Record<Temps, NomIcone>> = { beau: 'soleil', sec: 'soleil', nuage: 'ciel_nuage', pluie: 'nuage', orage: 'ciel_orage', tempete: 'ciel_orage', vent: 'ciel_vent', brume: 'ciel_brume', neige: 'ciel_neige' };
/** La nuit, un ciel clair montre la lune. */
export const iconeDuTemps = (t: Temps, nuit = false): NomIcone => (nuit && ICONES[t] === 'soleil' ? 'lune' : ICONES[t]);
export const iconeDuMoment = (etat: EtatJeu, v: VueMeteo): NomIcone => iconeDuTemps(v.maintenant, envPourHeure(etat.horloge.heure).nuit > 0.5);

// ───────────── Le réglage du Menu ─────────────

const CLE = 'royaume.ciel';
const CHOIX: readonly [EffetsCiel, string][] = [['completes', 'Complètes'], ['legeres', 'Légères'], ['coupees', 'Coupées']];
let choix: EffetsCiel | null = null;
/** Retenu dans cet appareil, pour tous les pays : cela ne change que le dessin, jamais les règles. */
export function effetsCiel(): EffetsCiel {
  if (choix) return choix;
  let lu: string | null = null;
  try { lu = localStorage.getItem(CLE); } catch { /* Rien à retrouver ici. */ }
  return (choix = CHOIX.find(([x]) => x === lu)?.[0] ?? 'completes');
}
export function choisirEffetsCiel(x: EffetsCiel): void {
  choix = x;
  try { localStorage.setItem(CLE, x); } catch { /* Il vaut au moins jusqu'à la fermeture. */ }
}
/** Complètes, Légères, Coupées : les trois boutons du Menu. */
export function choixCiel(): { element: HTMLElement; rafraichir(): void } {
  const boutons = CHOIX.map(([x, nom]) => ({ x, b: bouton('', () => { choisirEffetsCiel(x); rafraichir(); }, nom) }));
  const rafraichir = (): void => boutons.forEach(({ x, b }) => presser(b, x === effetsCiel()));
  const element = h('div', 'segments', ...boutons.map((x) => x.b));
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'Pluie et neige à l’écran');
  return { element, rafraichir };
}

// ───────────── La petite fiche ─────────────

const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const heureDite = (n: number): string => `${Math.floor(n)} h`;
/** « Pluie le matin, de 7 h à 12 h ». */
export const direJour = (j: VueJour): string => `${majuscule(j.dit)}${j.heures ? `, de ${heureDite(j.heures[0])} à ${heureDite(Math.ceil(j.heures[1]))}` : ''}`;
/** Minuit se dit, et ce qui tombe après aussi. */
const jusque = (n: number): string => (Math.ceil(n) === 24 ? 'minuit' : heureDite(Math.ceil(n) % 24));
/** « pluie jusqu'à 14 h », « pluie de 13 h à 18 h », « pluie, c'est fini » ; `heure` : maintenant, pour aujourd'hui seulement. */
export function direTemps(j: VueJour, heure?: number): string {
  if (!j.heures) return j.dit;
  const [nom, [debut, fin]] = [j.dit.split(' ')[0]!, j.heures];
  if (heure !== undefined && heure >= fin) return `${nom}, c’est fini`;
  return heure !== undefined && heure >= debut ? `${nom} jusqu’à ${jusque(fin)}` : `${nom} de ${heureDite(debut)} à ${jusque(fin)}`;
}
/** Ce que cela change, en quelques mots : la règle est dans `src/simulation/meteo.ts` (`EFFETS`). */
const EFFETS: Readonly<Partial<Record<Temps, string>>> = {
  pluie: 'Bon pour les champs, ouvrage ralenti',
  orage: 'On s’abrite, sentiers boueux après',
  tempete: 'On s’abrite, gare aux toits de chaume',
  vent: 'Le foin sèche deux fois plus vite',
  neige: 'Ouvrage ralenti dehors',
};
const SAISONS: readonly [Climat['saison'], string][] = [['printemps', 'le printemps'], ['ete', 'l’été'], ['automne', 'l’automne'], ['hiver', 'l’hiver']];
/** « l'hiver dans 3 jours » ; « l'hiver demain » le dernier jour. */
export function saisonSuivante(c: Pick<Climat, 'saison' | 'jourDeSaison'>): string {
  const dans = JOURS_SAISON[c.saison] - c.jourDeSaison + 1;
  const [, nom] = SAISONS[(SAISONS.findIndex(([x]) => x === c.saison) + 1) % SAISONS.length]!;
  return `${nom} ${dans > 1 ? `dans ${dans} jours` : 'demain'}`;
}
export interface LigneCiel {
  icone: NomIcone;
  titre: string;
  sous?: string;
  /** En rouge : cela presse. */
  mal?: boolean;
  /** Couvrir les champs qui craignent la gelée. */
  couvrir?: true;
}
/** « Une tempête approche : elle sera là demain… » : d'abord la chose, puis la suite dessous. */
function couper(phrase: string): Pick<LigneCiel, 'titre' | 'sous'> {
  const i = phrase.indexOf(' : ');
  return i < 0 ? { titre: phrase } : { titre: phrase.slice(0, i), sous: majuscule(phrase.slice(i + 3)) };
}
/** Ce que dit la ligne de la gelée. */
function ligneGelee(etat: EtatJeu, quand: string): LigneCiel {
  const { craignent, demandes, couverts, assez } = champsAuGel(etat);
  const l: LigneCiel = { icone: 'ciel_neige', titre: `Il va geler ${quand.replace('après-demain matin', 'après-demain')}` };
  if (!craignent.length && !demandes) return { ...l, sous: couverts ? (couverts > 1 ? 'Tes champs sont couverts' : 'Ton champ est couvert') : 'Aucun de tes champs ne craint' };
  if (!craignent.length) return { ...l, sous: demandes > 1 ? 'Il couvre tes champs' : 'Il couvre ton champ' };
  if (assez.length) return { ...l, mal: true, sous: 'Les jeunes pousses craignent', couvrir: true };
  return { ...l, mal: true, sous: demandes || couverts ? `Plus assez de paille pour ${craignent.length > 1 ? `${craignent.length} champs` : 'un champ'}` : 'Il faut de la paille : fauche des herbes hautes' };
}
/** Ce qu'il faut savoir en plus, ce qui presse en premier : la gelée, la tempête, le temps sec, la boue, les jours tranquilles. */
export function lignesDuCiel(etat: EtatJeu, v: VueMeteo): LigneCiel[] {
  const [sec, orage] = [secheresse(etat), tempete(etat)];
  return [
    ...(v.gelee ? [ligneGelee(etat, v.gelee)] : []),
    ...(orage?.phase === 'annoncee' ? [{ icone: 'ciel_orage' as const, ...couper(orage.phrase) }] : []),
    ...(sec ? [{ icone: 'soleil' as const, ...couper(sec.phrase) }] : []),
    ...(v.boue ? [{ icone: 'goutte' as const, titre: 'La terre colle', sous: 'Reste sur le gravier et les pavés' }] : []),
    ...(v.calme ? [{ icone: 'heure' as const, titre: `Encore ${v.calme} jour${v.calme > 1 ? 's' : ''} tranquille${v.calme > 1 ? 's' : ''}`, sous: 'Ni pluie ni gros temps' }] : []),
  ];
}
export interface FicheCiel {
  element: HTMLElement;
  ouverte(): boolean;
  basculer(): void;
  fermer(): void;
  /** À chaque image : ne relit l'état que deux fois par seconde, et seulement ouverte. */
  suivre(maintenant: number): void;
}
/** Sous l'heure, un toucher la montre ; un toucher ailleurs la referme. `commander` : applique un ordre, et dit cette phrase s'il passe. */
export function creerFicheCiel(lireEtat: () => EtatJeu, change: (ouverte: boolean) => void, commander: (ordre: (e: EtatJeu) => ResultatTache, dit: string) => void): FicheCiel {
  const std = creerStandard({ peindre() {}, voir: () => () => {} });
  const element = h('section', 'fiche-ciel hors-r');
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', 'Le temps qu’il fait');
  let vue = '';
  let prochain = 0;
  const ligne = (l: LigneCiel): HTMLElement => h('div', `ligne-ciel${l.mal ? ' mal-ciel' : ''}`, icone(l.icone), h('p', '', h('b', '', insecables(l.titre)), l.sous ? h('span', 'doux', insecables(l.sous)) : null),
    l.couvrir ? std.bouton({ cle: 'ciel/couvrir', texte: 'Couvrir', dit: 'Couvrir de paille les champs qui craignent la gelée', faire: () => { const { assez, craignent } = champsAuGel(lireEtat()); commander(couvrirTout, ditCouvrir(assez.length, craignent.length)); vue = ''; peindre(); } }) : null);
  const jour = (nom: string, j: VueJour, heure?: number): LigneCiel => {
    const fini = heure !== undefined && !!j.heures && heure >= j.heures[1];
    return { icone: iconeDuTemps(j.temps), titre: `${nom} : ${direTemps(j, heure)}`, ...(EFFETS[j.temps] && !fini && { sous: EFFETS[j.temps]! }) };
  };
  const peindre = (): void => {
    const etat = lireEtat();
    const v = lireMeteo(etat);
    if (!v) return;
    const c = climatDe(etat);
    const [titre, suite] = [texteDate(c), saisonSuivante(c)];
    const lignes = [jour('Aujourd’hui', v.aujourdhui, etat.horloge.heure), jour('Demain', v.demain), ...lignesDuCiel(etat, v)];
    const cle = JSON.stringify([titre, lignes]);
    if (cle === vue) return;
    vue = cle;
    const croix = bouton('fermer-ciel', () => poser(false), icone('croix'));
    croix.setAttribute('aria-label', 'Fermer');
    const tete = h('p', 'titre-ciel', h('b', '', titre), ' ', h('span', 'doux', suite));
    tete.setAttribute('role', 'heading');
    tete.setAttribute('aria-level', '2');
    tete.setAttribute('aria-label', `${direDate(c)}, ${suite}`);
    element.replaceChildren(croix, tete, ...lignes.map(ligne));
  };
  const poser = (oui: boolean): void => {
    if (oui === !(element.hidden as boolean) || (oui && !lireMeteo(lireEtat()))) return;
    if (oui) { vue = ''; peindre(); }
    element.hidden = !oui;
    change(oui);
  };
  return {
    element, ouverte: () => !element.hidden, basculer: () => poser(!!element.hidden), fermer: () => poser(false),
    suivre(maintenant) {
      if (element.hidden || maintenant < prochain) return;
      prochain = maintenant + 500;
      peindre();
    },
  };
}

// ───────────── Agir ─────────────

/** Couvrir ce champ, et s'y mettre avant le reste. */
function couvrir(e: EtatJeu, parcelleId: string): ResultatTache {
  const r = couvrirChamp(e, parcelleId);
  if (!r.ok) return r;
  const q = ordonner(r.etat, ID_JOUEUR, { genre: 'reprendre', cle: `d:meteo/paille/${parcelleId}` }, { devant: true });
  return q.ok ? q : r;
}
/** Sous cette perte, on ne dérange personne : c'est aussi le seuil de l'alerte (`alertesMeteo`). */
const PERTE_DITE = 0.02;
/** Les champs devant la gelée : ceux qui craignent, le plus à perdre d'abord ; et parmi eux, ceux que la paille d'aujourd'hui suffit à couvrir, une fois servis ceux qui sont déjà demandés. */
export function champsAuGel(etat: EtatJeu): { craignent: string[]; assez: string[]; demandes: number; couverts: number } {
  const vus = (etat.simulation?.parcelles ?? []).flatMap((p) => { const g = gelDuChamp(etat, p.id); return g && (g.etat !== 'craint' || g.perte >= PERTE_DITE) ? [{ id: p.id, ...g, perte: g.perte * p.surface }] : []; });
  const demandes = vus.filter((x) => x.etat === 'demande');
  let reste = (disponible(etat).paille ?? 0) - demandes.filter((x) => !etat.simulation?.meteo?.paille?.[x.id]?.pris).reduce((n, x) => n + x.bottes, 0);
  const craignent = vus.filter((x) => x.etat === 'craint').sort((a, b) => b.perte - a.perte);
  const assez = craignent.filter((x) => { const oui = x.possible && x.bottes <= reste + 1e-6; if (oui) reste -= x.bottes; return oui; });
  return { craignent: craignent.map((x) => x.id), assez: assez.map((x) => x.id), demandes: demandes.length, couverts: vus.filter((x) => x.etat === 'couvert').length };
}
/** Couvrir tous ceux que la paille permet : le même ordre que pour un seul champ, celui qui a le plus à perdre en premier. */
export function couvrirTout(etat: EtatJeu): ResultatTache {
  const { assez } = champsAuGel(etat);
  if (!assez.length) return { ok: false, raison: 'Aucun champ à couvrir, ou pas assez de paille.' };
  let r: ResultatTache = { ok: true, etat };
  for (const id of [...assez].reverse()) {
    const q = couvrir(r.etat, id);
    if (!q.ok) return r.etat === etat ? q : r;
    r = q;
  }
  return r;
}
const ditCouvrir = (n: number, sur: number): string => (n < sur ? `Il va couvrir ${n > 1 ? `${n} champs` : 'un champ'} sur ${sur} : la paille manque pour le reste.` : n > 1 ? `Il va couvrir tes ${n} champs de paille.` : 'Il va couvrir ce champ de paille.');
/** Ce qu'un champ montre quand une gelée est annoncée. */
export function lignesGelee(etat: EtatJeu, parcelleId: string): LigneFiche[] {
  const g = etat.simulation?.meteo ? gelDuChamp(etat, parcelleId) : null;
  if (!g) return [];
  const l = { id: 'pailler', nom: 'Couvrir de paille', bouton: 'Couvrir', donne: 'paille' as const };
  if (g.etat === 'couvert') return [{ ...l, sorte: 'etat', bouton: '', court: 'Couvert', detail: `Il gèlera ${g.quand} : ce champ ne craint plus rien.` }];
  if (g.etat === 'demande') return [{ ...l, sorte: 'demandee', bouton: 'Arrêter', detail: 'C’est demandé.', ordre: (e) => couvrirChamp(e, parcelleId, false) }];
  const perte = Math.max(1, Math.round(g.perte * 100));
  const detail = `Il va geler ${g.quand}. Sans paille, il perdra ${perte} % de sa récolte. Il en faut ${g.bottes} botte${g.bottes > 1 ? 's' : ''}.`;
  return [{ ...l, court: `${g.bottes} botte${g.bottes > 1 ? 's' : ''}`, sous: `${g.bottes} botte${g.bottes > 1 ? 's' : ''} de paille`, detail: g.possible ? detail : `${detail} Fauche des herbes hautes pour en avoir.`, sorte: g.possible ? 'proposee' : 'refusee', dit: () => 'Il va couvrir ce champ.', ordre: (e) => couvrir(e, parcelleId) }];
}
/** Le bouton qui va avec l'alerte : couvrir le champ, rentrer le foin. */
export function offresCiel(etat: EtatJeu, alertes: readonly Alerte[]): Offre[] {
  return alertes.flatMap((a): Offre[] => {
    const id = a.id.slice(a.id.indexOf(':') + 1);
    const commun = { cle: a.id, texte: a.phrase, ...(a.ou && { ou: a.ou }) };
    if (a.id.startsWith('gelee:')) return gelDuChamp(etat, id)?.possible ? [{ ...commun, bouton: 'Couvrir', dit: 'Il va couvrir ce champ de paille.', ordre: (e) => couvrir(e, id) }] : [];
    if (!a.id.startsWith('foin_pluie:')) return [];
    const cle = `d:elevage/pre/${id}`;
    if (etat.simulation?.personnes.some((p) => p.activite.cle === cle || p.ordres.some((o) => o.cle === cle))) return [];
    return [{ ...commun, bouton: 'Rentrer le foin', dit: 'Il va mettre le foin en bottes.', ordre: (e) => ordonner(e, ID_JOUEUR, { genre: 'reprendre', cle }, { devant: true }) }];
  });
}
