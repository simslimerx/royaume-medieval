import type { EffetsCiel } from '../moteur/ciel';
import type { EtatJeu } from '../contrat';
import type { ResultatTache, Temps, VueJour, VueMeteo } from '../../simulation';
import { envPourHeure } from '../../rendu/env';
import { bouton, h, presser } from './dom';
import type { LigneFiche } from './fiches';
import { type NomIcone, icone } from './icones';
import { type Alerte, ID_JOUEUR, couvrirChamp, gelDuChamp, lireMeteo, ordonner, secheresse, tempete } from './lectures';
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
/** « Pluie et neige : complètes, légères, coupées ». */
export function sectionCiel(): { element: HTMLElement; rafraichir(): void } {
  const boutons = CHOIX.map(([x, nom]) => ({ x, b: bouton('', () => { choisirEffetsCiel(x); rafraichir(); }, nom) }));
  const rafraichir = (): void => boutons.forEach(({ x, b }) => presser(b, x === effetsCiel()));
  const groupe = h('div', 'segments', ...boutons.map((x) => x.b));
  groupe.setAttribute('role', 'group');
  groupe.setAttribute('aria-label', 'Pluie et neige à l’écran');
  const element = h('div', 'reglage-ciel', h('p', 'sous', 'Pluie et neige à l’écran. Si le jeu ralentit, choisis Légères ou Coupées : le temps change quand même.'), groupe);
  rafraichir();
  return { element, rafraichir };
}

// ───────────── La petite fiche ─────────────

const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const heureDite = (n: number): string => `${Math.floor(n)} h`;
/** « Pluie le matin, de 7 h à 12 h ». */
export const direJour = (j: VueJour): string => `${majuscule(j.dit)}${j.heures ? `, de ${heureDite(j.heures[0])} à ${heureDite(Math.ceil(j.heures[1]))}` : ''}`;
/** Ce qu'il faut savoir en plus, une ligne chacun : la gelée, la boue, le temps sec, les jours tranquilles. */
export function lignesDuCiel(etat: EtatJeu, v: VueMeteo): { icone: NomIcone; texte: string }[] {
  const [sec, orage] = [secheresse(etat), tempete(etat)];
  return [
    ...(v.gelee ? [{ icone: 'ciel_neige' as const, texte: `Il va geler ${v.gelee} : les jeunes pousses craignent. Couvre-les de paille.` }] : []),
    ...(orage?.phase === 'annoncee' ? [{ icone: 'ciel_orage' as const, texte: orage.phrase }] : []),
    ...(sec ? [{ icone: 'soleil' as const, texte: sec.phrase }] : []),
    ...(v.boue ? [{ icone: 'goutte' as const, texte: 'La terre colle : les sentiers ne font plus gagner de temps, les charrettes vont moins vite. Le gravier et les pavés restent bons.' }] : []),
    ...(v.calme ? [{ icone: 'heure' as const, texte: `Encore ${v.calme} jour${v.calme > 1 ? 's' : ''} tranquille${v.calme > 1 ? 's' : ''}, sans pluie ni gros temps.` }] : []),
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
/** Sous l'heure, un toucher la montre ; un toucher ailleurs la referme. */
export function creerFicheCiel(lireEtat: () => EtatJeu, change: (ouverte: boolean) => void): FicheCiel {
  const element = h('section', 'fiche-ciel');
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', 'Le temps qu’il fait');
  let vue = '';
  let prochain = 0;
  const jour = (nom: string, j: VueJour): HTMLElement => h('div', 'jour-ciel', icone(iconeDuTemps(j.temps)), h('div', '', h('b', '', nom), h('span', '', direJour(j)), j.effet ? h('span', 'doux', j.effet) : null));
  const peindre = (): void => {
    const etat = lireEtat();
    const v = lireMeteo(etat);
    if (!v) return;
    const plus = lignesDuCiel(etat, v);
    const cle = JSON.stringify([v.aujourdhui, v.demain, plus]);
    if (cle === vue) return;
    vue = cle;
    const croix = bouton('fermer-ciel', () => poser(false), icone('croix'));
    croix.setAttribute('aria-label', 'Fermer');
    element.replaceChildren(croix, jour('Aujourd’hui', v.aujourdhui), jour('Demain', v.demain), ...plus.map((x) => h('p', 'plus-ciel', icone(x.icone), h('span', '', x.texte))));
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
