import { nombre } from '../../../economie';
import type { EtatJeu } from '../../contrat';
import { indiquerSuite } from '../defilement';
import { bouton, h } from '../dom';
import { type LettreRecue, lireCourrier } from './donnees';
import { icone } from '../icones';
import { lireRichesse } from '../lectures';
import { phrasesDArrivee } from '../manques';
import type { Outils } from './outils';
import { reponsesAuRang } from './rang';
import { entrerDans } from '../tenirClavier';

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
  /** Le récit de l'arrivée. `bouton` : ce que dit le seul bouton. `manques` : ce que ce pays n'a pas, une phrase chacun. */
  raconter(bouton: string, manques?: readonly string[]): void;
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
  const detail = !reste ? 'Tu as déjà pris toute cette terre'
    : reste < surface ? `Il t’en reste ${nombre(reste)} à choisir`
    : Number.isInteger(cote) ? `Un carré de ${cote} mètres sur ${cote}` : 'À prendre à côté de chez toi';
  return h('div', `bon-r${reste ? '' : ' fini'}`, h('span', 'carre-r'), h('p', '', h('b', '', `${nombre(surface)} mètres carrés gratuits`), h('span', '', detail)));
}

/** Ce que dit d'abord une lettre sans cadeau : sa première phrase, passé le salut. */
function premieres(texte: readonly string[]): HTMLElement {
  const dit = texte.find((p) => !/salut\.$/.test(p)) ?? texte[0] ?? '';
  return h('p', 'dabord-lettre', /^.+?[.!?](?= |$)/.exec(dit)?.[0] ?? dit);
}

export function creerVueLettre(o: OptionsLettre): VueLettre {
  const element = h('div', 'voile voile-lettre');
  element.hidden = true;
  element.addEventListener('click', (e) => { if (e.target === element) o.ferme(); });
  /** Le titre et qui écrit, ce que la lettre donne ou dit d'abord, son texte à déplier (ouvert d'avance pour le récit), et les boutons. */
  const montrer = (l: { titre: string; sous?: string; texte: readonly string[]; signature?: string; sceau: SVGElement; dAbord?: HTMLElement; pied: readonly HTMLElement[]; principal: HTMLElement }): void => {
    const titre = h('h2', '', l.titre);
    titre.id = 'titre-lettre';
    const texte = h('div', 'texte-lettre', ...l.texte.map((p) => h('p', '', p)), l.signature ? h('p', 'signature-r', l.signature) : null);
    texte.id = 'texte-lettre';
    const corps = h('div', 'corps-lettre');
    if (l.dAbord) {
      const lire = bouton('rangee-r lire-lettre', () => {
        texte.hidden = !texte.hidden;
        lire.setAttribute('aria-expanded', String(!texte.hidden));
        // Ouverte sur un petit écran, elle commence en haut de la place qu'il y a.
        if (!texte.hidden) corps.scrollTop = lire.offsetTop - corps.offsetTop;
      }, h('b', '', 'Lire la lettre'), h('span', ''));
      lire.setAttribute('aria-expanded', 'false');
      lire.setAttribute('aria-controls', texte.id);
      texte.hidden = true;
      corps.append(l.dAbord, lire);
    }
    corps.append(texte);
    if (!l.dAbord) corps.tabIndex = 0;
    const boite = h('article', 'parchemin', h('span', 'sceau-r', l.sceau), h('header', '', titre, l.sous ? h('p', '', l.sous) : null), corps, h('footer', '', ...l.pied));
    boite.setAttribute('role', 'dialog');
    boite.setAttribute('aria-modal', 'true');
    boite.setAttribute('aria-labelledby', titre.id);
    element.replaceChildren(boite);
    element.hidden = false;
    indiquerSuite(corps);
    entrerDans(boite, l.principal, true);
  };
  const raconter = (mot: string, manques: readonly string[] = []): void => {
    const b = bouton('principal', o.ferme, mot);
    montrer({ titre: ARRIVEE.titre, texte: ARRIVEE.texte, sceau: icone('maison'), pied: [...(manques.length ? [h('div', 'manques-lettre', ...manques.map((x) => h('p', '', x)))] : []), b], principal: b });
  };
  return {
    element, raconter,
    ouvrir(etat, id) {
      if (id === ARRIVEE.id) {
        raconter('Refermer', phrasesDArrivee(etat));
        return true;
      }
      const courrier = lireCourrier(etat);
      const l = id === undefined ? courrier.find((x) => !x.lue) : courrier.find((x) => x.id === id);
      if (!l) return false;
      // Avant de la dire lue : l'état change ensuite.
      const rang = lireRichesse(etat)?.rangPropose;
      if (!l.lue) o.lue(l.id);
      const commun = { titre: l.titre, sous: `${l.de}, ${l.date.charAt(0).toLowerCase()}${l.date.slice(1)}`, texte: l.texte, signature: l.de, sceau: icone('royaume') };
      const tard = (faire: () => void, dit: string): HTMLElement => { const b = bouton('plus-tard cerne-r', faire, 'Plus tard'); b.setAttribute('aria-label', dit); return b; };
      const refermer = bouton('principal', o.ferme, 'Refermer');
      if (rang?.lettreId === l.id) {
        const [non, oui] = o.repondre ? reponsesAuRang((c, dit) => { o.ferme(); return o.repondre!(c, dit); }, rang.nom).map(([texte, classe, faire]) => (classe === 'principal' ? bouton(classe, faire, texte) : tard(faire, 'Plus tard : rien ne presse, le seigneur te l’écrira de nouveau dans un an'))) : [];
        montrer({ ...commun, dAbord: oui ? premieres(l.texte) : h('div', '', premieres(l.texte), h('p', 'note-lettre', 'Pour répondre : Royaume, puis Mon rang.')), pied: non && oui ? [non, oui] : [refermer], principal: oui ?? refermer });
        return true;
      }
      const terre = l.reste ? bouton('principal', () => { o.ferme(); o.choisirTerrain(); }, 'Choisir ma terre') : null;
      montrer({ ...commun, dAbord: l.surface ? encadreBon(l) : premieres(l.texte), pied: terre ? [tard(o.ferme, 'Plus tard : le bon ne se perd pas'), terre] : [refermer], principal: terre ?? refermer });
      return true;
    },
    fermer() {
      element.hidden = true;
      element.replaceChildren();
    },
  };
}
