import { ficheExterieur } from '../../donnees/exterieur';
import { texteLibreDe } from '../../donnees/mobilier';
import { longueurTexte, texteDe } from '../../modele';
import { bouton, h } from './dom';
import { LETTRES_NOM } from './lectures';
import { empiler, depiler } from './retour';
import type { Choisie } from './selection';
import type { Session } from './session';

/** Écrire sur une pancarte : un champ en haut de l'écran, le clavier du téléphone couvrant le bas. */

export interface PanneauEcriture {
  element: HTMLElement;
  /** À appeler quand l'état de l'interface change : ouvre ou ferme le champ. */
  rafraichir(): void;
  /** Place prise en haut par le champ et en bas par le clavier (px). */
  masque(hauteur: number): { haut: number; bas: number };
}

export function creerEcriture(s: Session): PanneauEcriture {
  const titre = h('b');
  const compteur = h('span', 'compteur');
  const place = h('div', 'champ');
  const element = h('form', 'ecriture', h('div', 'ligne', titre, compteur), place,
    h('div', 'choix', bouton('', () => effacer(), 'Effacer'), bouton('principal', () => s.finirEcriture(true), 'Valider')));
  element.hidden = true;
  element.addEventListener('submit', (e) => {
    e.preventDefault();
    s.finirEcriture(true);
  });

  let ouverte: Session['ecriture'] = null;
  let champ: HTMLInputElement | HTMLTextAreaElement | null = null;
  let max = 0;
  const couche = {
    reculer: () => {
      s.finirEcriture(false);
      return true;
    },
  };

  const suivre = (): void => {
    if (!champ) return;
    compteur.textContent = `${champ.value.length} / ${max}`;
    s.apercuTexte(champ.value);
  };
  function effacer(): void {
    if (!champ) return;
    champ.value = '';
    suivre();
    champ.focus();
  }

  function ouvrir(cible: Choisie): void {
    const { etat } = s.partie;
    const objet = cible.genre === 'exterieur' ? etat.exterieurs.find((x) => x.id === cible.exterieurId) : cible.genre === 'trace' ? etat.traces.find((x) => x.id === cible.traceId) : undefined;
    if (!objet) return s.finirEcriture(false);
    const t = texteLibreDe(objet.type, objet.modele);
    max = Math.min(longueurTexte(objet.type), t?.longueurMax ?? Infinity, s.nommer.nomme ? LETTRES_NOM.lieu : Infinity);
    titre.textContent = ficheExterieur(objet.type)?.nom ?? 'Pancarte';
    if ((t?.lignes ?? 1) > 1) {
      champ = h('textarea');
      champ.rows = 2;
    } else {
      champ = h('input');
      champ.type = 'text';
    }
    champ.value = texteDe(etat, cible) ?? '';
    champ.maxLength = max;
    champ.placeholder = t?.exemple ?? '';
    champ.enterKeyHint = 'done';
    champ.setAttribute('autocapitalize', 'sentences');
    champ.setAttribute('autocomplete', 'off');
    champ.setAttribute('aria-label', 'Texte de la pancarte');
    // On ne réécrit jamais la valeur du champ : les claviers à suggestions composent leurs mots tranquilles.
    champ.addEventListener('input', suivre);
    champ.addEventListener('compositionend', suivre);
    champ.addEventListener('keydown', (e) => {
      const touche = e as KeyboardEvent;
      if (touche.isComposing || touche.keyCode === 229) return;
      if (touche.key === 'Enter' && !touche.shiftKey) {
        touche.preventDefault();
        s.finirEcriture(true);
      } else if (touche.key === 'Escape') s.finirEcriture(false);
    });
    compteur.textContent = `${champ.value.length} / ${max}`;
    place.replaceChildren(champ);
    element.hidden = false;
    champ.focus({ preventScroll: true });
    champ.setSelectionRange(champ.value.length, champ.value.length);
    empiler(couche);
  }

  return {
    element,
    rafraichir() {
      if (s.ecriture === ouverte) return;
      ouverte = s.ecriture;
      if (ouverte) return ouvrir(ouverte.cible);
      champ?.blur();
      champ = null;
      element.hidden = true;
      depiler(couche);
    },
    masque(hauteur) {
      const v = window.visualViewport;
      element.style.top = `${v?.offsetTop ?? 0}px`;
      return { haut: element.getBoundingClientRect().bottom, bas: v ? Math.max(0, hauteur - v.height - v.offsetTop) : 0 };
    },
  };
}
