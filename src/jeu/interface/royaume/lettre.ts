import { nombre } from '../../../economie';
import type { EtatJeu } from '../../contrat';
import { indiquerSuite } from '../defilement';
import { bouton, h } from '../dom';
import { type LettreRecue, lireCourrier } from './donnees';
import { iconeRoyaume } from './icones';

/** Une lettre ouverte, sur son parchemin. Elle montre ce que la simulation a écrit ; ce qui change l'état passe par les fonctions données. */
export interface VueLettre {
  element: HTMLElement;
  /** Ouvre cette lettre, ou la première qui n'est pas lue ; faux s'il n'y a rien à lire. */
  ouvrir(etat: EtatJeu, id?: string): boolean;
  fermer(): void;
}

export interface OptionsLettre {
  /** La lettre vient d'être ouverte pour la première fois : `lireLettre(etat, id)`. */
  lue(id: string): void;
  /** « Choisir ma terre » : ouvrir le pinceau du terrain. */
  choisirTerrain(): void;
  /** On la referme. */
  ferme(): void;
}

/** Ce que donne un bon de terrain, et ce qu'il en reste. */
function encadreBon(l: LettreRecue): HTMLElement {
  const [surface, reste] = [l.surface!, l.reste ?? 0];
  const cote = Math.sqrt(surface);
  const detail = !reste ? 'Tu as déjà pris toute cette terre.'
    : reste < surface ? `Il t’en reste ${nombre(reste)} à choisir.`
    : Number.isInteger(cote) ? `Autant qu’un carré de ${cote} mètres sur ${cote}.` : 'À prendre à côté de chez toi.';
  return h('div', `bon-r${reste ? '' : ' fini'}`, h('span', 'carre-r'), h('p', '', h('b', '', `${nombre(surface)} mètres carrés gratuits`), h('span', '', detail)));
}

export function creerVueLettre(o: OptionsLettre): VueLettre {
  const element = h('div', 'voile voile-lettre');
  element.hidden = true;
  element.addEventListener('click', (e) => { if (e.target === element) o.ferme(); });
  return {
    element,
    ouvrir(etat, id) {
      const courrier = lireCourrier(etat);
      const l = id === undefined ? courrier.find((x) => !x.lue) : courrier.find((x) => x.id === id);
      if (!l) return false;
      const titre = h('h2', '', l.titre);
      titre.id = 'titre-lettre';
      const texte = h('div', 'texte-lettre', ...l.texte.map((p) => h('p', '', p)), h('p', 'signature-r', l.de));
      texte.tabIndex = 0;
      const aChoisir = !!l.reste;
      const principal = aChoisir ? bouton('principal', () => { o.ferme(); o.choisirTerrain(); }, 'Choisir ma terre') : bouton('principal', o.ferme, 'Refermer la lettre');
      const boite = h('article', 'parchemin', h('span', 'sceau-r', iconeRoyaume('royaume')),
        h('header', '', titre, h('p', '', `Reçue : ${l.date}`)), texte,
        h('footer', '', l.surface ? encadreBon(l) : null, principal, aChoisir ? bouton('plus-tard', o.ferme, 'Plus tard : le bon ne se perd pas') : null));
      boite.setAttribute('role', 'dialog');
      boite.setAttribute('aria-modal', 'true');
      boite.setAttribute('aria-labelledby', titre.id);
      element.replaceChildren(boite);
      element.hidden = false;
      indiquerSuite(texte);
      principal.focus({ preventScroll: true });
      if (!l.lue) o.lue(l.id);
      return true;
    },
    fermer() {
      element.hidden = true;
      element.replaceChildren();
    },
  };
}
