import { nombre } from '../../../economie';
import type { EtatJeu } from '../../contrat';
import { indiquerSuite } from '../defilement';
import { bouton, h } from '../dom';
import { type LettreRecue, lireCourrier } from './donnees';
import { icone } from '../icones';
import { lireRichesse } from '../lectures';
import type { Outils } from './outils';
import { reponsesAuRang } from './rang';

/** Pourquoi l'on est là : lu une fois en arrivant, puis relu depuis la page Royaume. */
export const ARRIVEE = {
  id: 'arrivee', titre: 'Mon arrivée',
  texte: [
    'Tu as quitté ton village au dernier dégel. La terre de ton père ne pouvait plus nourrir tout le monde, et elle est revenue à ton aîné.',
    'Tu as chargé sur une charrette ce que tu as pu bâtir de tes mains pendant l’hiver : des pans de mur, des planches, de quoi couvrir un toit, une porte, deux volets et un lit.',
    'On dit qu’ici, le seigneur laisse la terre à qui la fait vivre. Te voilà arrivé. Il n’y a encore rien : tout est à faire.',
  ],
} as const;

/** Une lettre ouverte, sur son parchemin. Elle montre ce que la simulation a écrit ; ce qui change l'état passe par les fonctions données. */
export interface VueLettre {
  element: HTMLElement;
  /** Ouvre cette lettre, ou la première qui n'est pas lue ; faux s'il n'y a rien à lire. */
  ouvrir(etat: EtatJeu, id?: string): boolean;
  /** Le récit de l'arrivée. `bouton` : ce que dit le seul bouton. */
  raconter(bouton: string): void;
  fermer(): void;
}

export interface OptionsLettre {
  /** La lettre vient d'être ouverte pour la première fois : `lireLettre(etat, id)`. */
  lue(id: string): void;
  /** « Choisir ma terre » : ouvrir le pinceau du terrain. */
  choisirTerrain(): void;
  /** Répond au rang proposé : applique la commande et montre la phrase. Absent : la lettre dit où répondre. */
  repondre?: Outils['agir'];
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
  const montrer = (titreDit: string, sous: string | null, paragraphes: readonly string[], signature: string | null, sceau: SVGElement, pied: (HTMLElement | null)[], principal: HTMLElement): void => {
    const titre = h('h2', '', titreDit);
    titre.id = 'titre-lettre';
    const texte = h('div', 'texte-lettre', ...paragraphes.map((p) => h('p', '', p)), signature ? h('p', 'signature-r', signature) : null);
    texte.tabIndex = 0;
    const boite = h('article', 'parchemin', h('span', 'sceau-r', sceau), h('header', '', titre, sous ? h('p', '', sous) : null), texte, h('footer', '', ...pied));
    boite.setAttribute('role', 'dialog');
    boite.setAttribute('aria-modal', 'true');
    boite.setAttribute('aria-labelledby', titre.id);
    element.replaceChildren(boite);
    element.hidden = false;
    indiquerSuite(texte);
    principal.focus({ preventScroll: true });
  };
  const raconter = (mot: string): void => {
    const b = bouton('principal', o.ferme, mot);
    montrer(ARRIVEE.titre, null, ARRIVEE.texte, null, icone('maison'), [b], b);
  };
  return {
    element, raconter,
    ouvrir(etat, id) {
      if (id === ARRIVEE.id) {
        raconter('Refermer');
        return true;
      }
      const courrier = lireCourrier(etat);
      const l = id === undefined ? courrier.find((x) => !x.lue) : courrier.find((x) => x.id === id);
      if (!l) return false;
      const rang = lireRichesse(etat)?.rangPropose;
      if (rang?.lettreId === l.id) {
        const [tard, oui] = o.repondre ? reponsesAuRang((c, dit) => { o.ferme(); return o.repondre!(c, dit); }, rang.nom).map(([texte, classe, faire]) => bouton(classe === 'plat-r' ? 'plus-tard cerne-r' : classe, faire, texte)) : [];
        const principal = oui ?? bouton('principal', o.ferme, 'Refermer la lettre');
        montrer(l.titre, `Reçue : ${l.date}`, l.texte, l.de, icone('royaume'), [h('p', 'note-lettre', oui ? 'Rien ne presse : « plus tard », et je te l’écrirai de nouveau dans un an.' : 'Pour répondre : Royaume, puis Mon rang.'), tard ? h('div', 'reponses-r', tard, principal) : principal], principal);
        if (!l.lue) o.lue(l.id);
        return true;
      }
      const aChoisir = !!l.reste;
      const principal = aChoisir ? bouton('principal', () => { o.ferme(); o.choisirTerrain(); }, 'Choisir ma terre') : bouton('principal', o.ferme, 'Refermer la lettre');
      montrer(l.titre, `Reçue : ${l.date}`, l.texte, l.de, icone('royaume'), [l.surface ? encadreBon(l) : null, principal, aChoisir ? bouton('plus-tard', o.ferme, 'Plus tard : le bon ne se perd pas') : null], principal);
      if (!l.lue) o.lue(l.id);
      return true;
    },
    fermer() {
      element.hidden = true;
      element.replaceChildren();
    },
  };
}
