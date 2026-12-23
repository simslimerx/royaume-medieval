import { COTE_CARTE, type TailleCarte } from '../../carte/contrat';
import { climatDe, surfaceTerrain } from '../../modele';
import type { EtatJeu } from '../contrat';
import { texteJour } from './barre';
import { bouton, h } from './dom';
import { type NomIcone, icone } from './icones';
import { texteSurface } from './outils/pinceau';

/** L'écran de départ : reprendre une partie, dessiner en Atelier, ou créer un pays. */

export type Depart = { quoi: 'atelier' } | { quoi: 'pays' } | { quoi: 'nouveau'; taille: TailleCarte } | { quoi: 'copie' };

export interface Gardees {
  /** Parties lues dans l'appareil ; « abimee » : il y en a une, mais elle demande une réponse du joueur. */
  atelier: EtatJeu | 'abimee' | null;
  pays: EtatJeu | 'abimee' | null;
}

const NOMS: Record<TailleCarte, string> = { petite: 'Petit pays', moyenne: 'Pays moyen', grande: 'Grand pays' };
const cote = (t: TailleCarte): string => `${COTE_CARTE[t].toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0')} m de côté`;
const PHRASES: Record<TailleCarte, string> = {
  petite: 'Un coin de campagne, vite exploré.',
  moyenne: 'De la place pour un beau domaine, et des lieux à découvrir.',
  grande: 'Un vaste pays à explorer. Il demande quelques secondes de plus à créer.',
};

const entree = (classe: string, ic: NomIcone, titre: string, sous: string, faire: () => void, marque?: string): HTMLButtonElement =>
  bouton(`entree ${classe}`, faire, icone(ic), h('span', '', h('b', '', titre, marque ? h('em', '', marque) : null), h('span', 'sous', sous)));

const direAtelier = (e: EtatJeu): string => {
  const n = e.maisons.length;
  return n ? `Reprendre ton terrain, avec ${n > 1 ? `ses ${n} maisons` : 'sa maison'}.` : 'Reprendre ton terrain.';
};
const direPays = (e: EtatJeu): string => {
  const c = climatDe(e);
  return `${NOMS[e.carte!.taille]}. ${texteJour(c)}, année ${c.annee}. Terrain de ${texteSurface(surfaceTerrain(e))}.`;
};

/** Montre l'écran, et rend ce que le joueur a choisi. `gardees` arrive un peu plus tard : l'écran n'attend pas la lecture. */
export function montrerAccueil(racine: HTMLElement, gardees: Promise<Gardees>): Promise<Depart> {
  return new Promise((repondre) => {
    const contenu = h('div', 'contenu');
    const retour = bouton('retour', () => accueil(), icone('retour'), h('span', '', 'Retour'));
    const titre = h('h1', '', 'Royaume médiéval');
    const element = h('div', 'plein accueil', h('header', '', retour, titre), contenu);
    let lues: Gardees | null = null;
    const choisir = (d: Depart): void => {
      element.remove();
      repondre(d);
    };
    const tailles = (): void => {
      retour.hidden = false;
      titre.textContent = 'Nouveau pays';
      const cartes = (['petite', 'moyenne', 'grande'] as const).map((t) => entree(t === 'moyenne' ? 'vive' : '', 'mini', NOMS[t], `${cote(t)}. ${PHRASES[t]}`, () => choisir({ quoi: 'nouveau', taille: t }), t === 'moyenne' ? 'Conseillé' : undefined));
      contenu.replaceChildren(h('div', 'entrees', h('p', 'mot', 'Chaque pays est différent : forêts, montagnes, rivières. Tu y commences avec un terrain de 40\u00a0m sur\u00a040.'), ...cartes));
      contenu.scrollTo(0, 0);
      cartes[1]!.focus({ preventScroll: true });
    };
    const accueil = (): void => {
      retour.hidden = true;
      titre.textContent = 'Royaume médiéval';
      const { atelier = null, pays = null } = lues ?? {};
      const cartes = [
        pays && entree('vive', 'accueil', 'Continuer mon pays', pays === 'abimee' ? 'Cette partie n’a pas pu être lue en entier.' : direPays(pays), () => choisir({ quoi: 'pays' })),
        entree(lues && !pays ? 'vive' : '', 'mini', 'Nouveau pays', pays ? 'Une autre carte. Elle prendra la place du pays gardé.' : 'Bâtis ton domaine sur une grande carte, et agrandis ton terrain.', tailles),
        entree('', 'maison', 'Atelier', atelier === 'abimee' ? 'Cette partie n’a pas pu être lue en entier.' : atelier ? direAtelier(atelier) : 'Dessine une maison tranquillement, sur un petit terrain libre.', () => choisir({ quoi: 'atelier' })),
        entree('discrete', 'dupliquer', 'Reprendre une partie copiée', 'Colle le texte gardé dans une note.', () => choisir({ quoi: 'copie' })),
      ];
      contenu.replaceChildren(h('div', 'entrees', ...cartes.filter((x): x is HTMLButtonElement => !!x)));
    };
    accueil();
    racine.append(element);
    element.dataset.lu = 'non';
    void gardees.then((g) => {
      lues = g;
      element.dataset.lu = 'oui';
      if (retour.hidden) accueil();
    });
  });
}

/** Écran d'attente ; `faire` peut dire où il en est (0 à 1), et une barre avance alors. */
export async function patienter<T>(racine: HTMLElement, texte: string, faire: (avance: (part: number) => void) => T | Promise<T>): Promise<T> {
  const barre = h('span');
  const piste = h('div', 'avance', barre);
  piste.hidden = true;
  const element = h('div', 'plein patience', h('div', 'boussole'), h('p', '', texte), piste);
  element.setAttribute('role', 'status');
  racine.append(element);
  try {
    await peindre();
    return await faire((part) => {
      piste.hidden = false;
      barre.style.transform = `scaleX(${part})`;
    });
  } finally {
    element.remove();
  }
}
/** Attend que la page se soit peinte ; un onglet caché ne peint pas, on n'y reste pas bloqué. */
export const peindre = (): Promise<void> => new Promise((oui) => {
  const secours = setTimeout(oui, 250);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    clearTimeout(secours);
    setTimeout(oui, 30);
  }));
});
