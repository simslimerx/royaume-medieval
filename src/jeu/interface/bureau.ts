import type { Boite } from '../../rendu/formes';
import type { Vec } from '../../rendu/contrat';
import type { Action } from './actions';
import type { Barres } from './barre';
import type { Commandes } from './commandes';
import { bouton, boutonIcone, h, presser } from './dom';
import { icone, type NomIcone } from './icones';
import type { ModeDeJeu } from './mode';
import type { Onglet } from './outils/types';
import { etiqueterTout, marquer } from './pastilles';
import type { Session } from './session';

/**
 * La présentation de l'ordinateur : une petite colonne de cinq boutons au bord droit, toujours là, et les panneaux à sa gauche (`styles/bureau.css`).
 * Seulement au clavier et à la souris, dans une fenêtre assez grande : un téléphone couché, une tablette au doigt et une très petite fenêtre gardent
 * la barre d'avant. Tout ce qui en dépend demande `s.bureau` (ou `enBureau()` hors de la session).
 */
const GRAND = '(orientation: landscape) and (min-width: 800px) and (min-height: 500px)';
let courant = false;
export const enBureau = (): boolean => courant;
/** À refaire quand la fenêtre ou la façon de jouer change ; pose `bureau` sur <html>. */
export function reglerBureau(mode: ModeDeJeu | null): boolean {
  courant = mode === 'clavier' && matchMedia(GRAND).matches;
  document.documentElement.classList.toggle('bureau', courant);
  return courant;
}

/** Entre la chose et sa fenêtre, entre la fenêtre et le bord (px) ; et le haut de la fenêtre au-dessus du milieu de la chose. */
const ECART = 12;
const BORD = 8;
const AU_DESSUS = 44;
/** Une chose plus large que cela (un champ, une maison) : on se met à côté du point cliqué, pas au bout d'elle (px). */
const DEMI = { min: 14, max: 70 };
const borner = (v: number, bas: number, haut: number): number => Math.max(bas, Math.min(Math.max(bas, haut), v));

/** Ce qu'il faut contourner autour du point cliqué (px) : la chose elle-même, si elle n'est pas trop grande. */
export function autourDe(p: Vec, chose: Boite | null): { x0: number; x1: number; y: number } {
  const demi = (d: number): number => borner(d, DEMI.min, DEMI.max);
  return { x0: p.x - demi(chose ? p.x - chose.x0 : 0), x1: p.x + demi(chose ? chose.x1 - p.x : 0), y: p.y };
}
/** À droite de la chose, à gauche s'il n'y a pas la place ; jamais hors de `zone`, la part de la carte que rien ne cache. */
export function poserACote(a: { x0: number; x1: number; y: number }, l: number, haut: number, zone: Boite): Vec {
  const [min, max] = [zone.x0 + BORD, zone.x1 - BORD - l];
  const [droite, gauche] = [a.x1 + ECART, a.x0 - ECART - l];
  const x = droite <= max ? droite : gauche >= min ? gauche : borner(zone.x1 - a.x1 >= a.x0 - zone.x0 ? droite : gauche, min, max);
  return { x, y: borner(a.y - AU_DESSUS, zone.y0 + BORD, zone.y1 - BORD - haut) };
}

export interface Bureau {
  /** Un des cinq modes, par son bouton ou sa touche : la page ouverte se referme d'abord. */
  choisir(id: string): void;
  rafraichir(): void;
  /** Depuis le bord droit (px) : ce que prend la colonne, et ce que prend le panneau ouvert avec elle ; 0 : aucun panneau. */
  place(large: number): { colonne: number; panneau: number };
}

/** `page` : la page ouverte (Royaume, ou l'Aide et le catalogue) ; `fermerPages` la referme. */
export function creerBureau(s: Session, commandes: Commandes, barres: Barres, bas: HTMLElement, tiroir: HTMLElement, o: { page(): HTMLElement | null; fermerPages(): void }): Bureau {
  const rangeeDe = (l: readonly (readonly [string, NomIcone, string])[], faire: (id: string) => void): HTMLButtonElement[] => l.map(([id, ic, nom]) => marquer(boutonIcone('', ic, nom, () => {
    s.arreterGeste();
    faire(id);
    s.version++;
  }), id, nom));

  // ── Les cinq modes
  const royaume = (): boolean => !!o.page()?.classList.contains('royaume');
  const choisir = (id: string): void => {
    const la = royaume();
    if (o.page()) o.fermerPages();
    // Retoucher Royaume, comme retoucher Menu : on revient à la carte, en Agir.
    if (la && id === 'royaume') return s.changerOutil('agir');
    commandes[id]!();
  };
  const cinq = rangeeDe(barres.modes().map((a: Action) => [a.id, a.icone, a.libelle] as const), choisir);
  const modes = h('nav', 'outils modes', h('div', 'rangee', ...cinq));
  modes.setAttribute('aria-label', 'Modes');

  // ── Le panneau de Construire
  const titre = h('h2', '');
  const croix = bouton('fermer', () => {
    s.arreterGeste();
    fermer();
    s.version++;
  }, icone('croix'));
  croix.setAttribute('aria-label', 'Fermer');
  const onglets = rangeeDe(barres.onglets().map((a: Action) => [a.id, a.icone, a.libelle] as const), (id) => {
    // Recliquer l'onglet ouvert ne referme rien : c'est la croix, ou Construire, qui ferme.
    if (id === `onglet.${s.onglet}` && !s.main && !s.selection.cible && (s.tiroir === 'meubles' || s.tiroir === 'jardin')) return;
    commandes[id]!();
  });
  const barreOnglets = h('nav', 'outils onglets-bureau', h('div', 'rangee', ...onglets));
  barreOnglets.setAttribute('aria-label', 'Construire');
  const tete = h('div', 'tete-bureau', h('div', 'tete', titre, croix), barreOnglets);
  /** La croix quitte ce que montre le panneau : la chose choisie, ce que l'on tient, ou les outils de l'onglet. */
  const fermer = (): void => {
    const tient = !!s.main || !!s.selection.cible || !!s.nature || !!s.solChoisi || !!s.trace.questions.length || !!s.familles.trace;
    if (!tient) s.quitterActions();
    else s.revenir();
  };
  const nomDuPanneau = (): string => {
    if (s.familles.trace) return s.familles.trace.zone ? 'Zone commune' : 'Choisir où';
    if (s.tiroir) return s.tiroir === 'meubles' || s.tiroir === 'jardin' ? 'Construire' : (tiroir.querySelector('h2')?.textContent ?? '');
    return barres.titre() || 'Construire';
  };

  /** Ailleurs que sur ordinateur, ni la colonne ni les onglets ne sont dans la page : il n'y a qu'une barre. */
  const loger = (oui: boolean): void => {
    if (oui === modes.isConnected) return;
    if (!oui) {
      modes.remove();
      return tete.remove();
    }
    bas.prepend(tete);
    bas.after(modes);
    for (const e of [tete, modes]) etiqueterTout(e, 'clavier');
  };

  return {
    choisir,
    rafraichir() {
      loger(s.bureau);
      const page = o.page();
      const construit = !s.visite && s.tiroir !== 'menu';
      const actions = !s.tiroir && barres.outils.dataset.etage === 'actions';
      const ouvert = !page && (!!s.tiroir || actions);
      const enTete = s.bureau && ouvert && (construit || actions);
      bas.classList.toggle('vide', s.bureau && !ouvert);
      bas.classList.toggle('avec-tete', enTete);
      if (!s.bureau) return;
      tete.hidden = !enTete;
      const choisi = page ? (royaume() ? 'royaume' : '') : s.tiroir === 'menu' ? 'menu' : s.visite ? `outil.${s.outil}` : 'construire';
      for (const b of cinq) presser(b, b.dataset.commande === choisi);
      if (!enTete) return;
      const nom = nomDuPanneau();
      if (titre.textContent !== nom) titre.textContent = nom;
      croix.hidden = !!s.tiroir;
      barreOnglets.hidden = !construit;
      for (const b of onglets) presser(b, b.dataset.commande === `onglet.${s.onglet satisfies Onglet}`);
    },
    place(large) {
      const bord = (e: HTMLElement | null): number => (e?.offsetParent ? Math.ceil(large - e.getBoundingClientRect().left) : 0);
      return { colonne: bord(modes) + BORD, panneau: bord(bas) };
    },
  };
}

/** Les cinq modes : leurs touches (1, 9, 2, 7 et M) marchent aussi quand Royaume, l'Aide ou le catalogue est ouvert à côté. */
export const MODES: ReadonlySet<string> = new Set(['outil.regarder', 'outil.agir', 'construire', 'royaume', 'menu']);
const autour = (p: Vec, r: number): Boite => ({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });

/** Tient une petite carte (une famille, une rencontre) à côté de la personne ou du lieu cliqué, même quand la carte du pays bouge dessous. */
export function tenirACote(s: Session, cartes: readonly HTMLElement[]): () => void {
  let vu = '';
  return () => {
    const e = cartes.find((x) => !x.hidden);
    if (!e || !s.bureau || !s.ancre) {
      if (vu) for (const x of cartes) x.removeAttribute('style');
      vu = '';
      return;
    }
    const { vue, zone } = s.camera;
    const [l, haut] = [e.offsetWidth, e.offsetHeight];
    const cle = [cartes.indexOf(e), l, haut, s.ancre.x, s.ancre.y, vue.cx, vue.cy, vue.echelle, zone.x1, zone.y1].join();
    if (cle === vu) return;
    vu = cle;
    const p = poserACote(autourDe(s.camera.versEcran(s.ancre), autour(s.camera.versEcran(s.ancre), 0.6 * vue.echelle)), l, haut, zone);
    Object.assign(e.style, { left: `${Math.round(p.x)}px`, top: `${Math.round(p.y)}px`, right: 'auto', bottom: 'auto' });
  };
}
