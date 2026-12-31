import type { Action } from '../actions';
import { petitMenu } from '../actions';
import { bouton, h } from '../dom';
import { icone } from '../icones';
import { type Boite, placer } from '../meubler/place';
import { insecables } from '../mode';
import { prises, vuePrise } from '../outils/poignees';
import { marquer } from '../pastilles';
import { dessinerQuestion } from '../questionCarte';
import type { Session } from '../session';
import { contourNature } from '../../../modele';
import { boite } from '../../../rendu/formes';

/** Le petit menu de ce qui est bâti : le nom, la taille, puis des cases, une icône et un mot. Il se tient à côté de la chose et la suit. */
export interface PetitMenuVue {
  element: HTMLElement;
  /** À chaque image. */
  suivre(): void;
}
/** Autour d'une chose sans contour, ou plus petite que cela (px). */
const DOIGT = 24;
/** Le doigt sur une poignée, de son milieu au bord (px). */
const ROND = 18;

export function creerPetitMenu(s: Session): PetitMenuVue {
  const { construire: k } = s;
  const element = h('div', 'modif-k');
  element.setAttribute('role', 'dialog');
  element.hidden = true;
  // Le toucher qui choisit une chose fait paraître le menu sous le doigt : le « clic » que le navigateur envoie ensuite n'est pas pour lui.
  let commence = false;
  element.addEventListener('pointerdown', () => { commence = true; }, true);
  element.addEventListener('click', (e) => {
    // `detail` à zéro : le clavier.
    if (e.detail > 0 && !commence) {
      e.stopPropagation();
      e.preventDefault();
    }
    commence = false;
  }, true);
  let vu = '';
  let place = '';

  /** On touche une chose, sans rien tenir ni régler : c'est là qu'il se montre. */
  const montrable = (): boolean => !s.visite && s.outil !== 'terrain' && !s.main && !s.tiroir && !k.retouche && !s.ecriture && !s.geste && !s.trace.questions.length && !!(s.selection.cible || s.nature || s.solChoisi || s.champChoisi);
  function ancre(): Boite {
    const { camera } = s;
    const { partie: p, ici } = s.selection;
    // Un mur ou un coin : là où on l'a touché, sans quoi une grande maison le chasserait au loin.
    const b = !p && s.selection.cible ? s.boiteDe(s.selection.cible) : s.nature ? ((c) => c && boite([...c.points]))(contourNature(s.partie.etat, s.nature)) : null;
    const point = ici ?? s.solChoisi?.ici ?? s.ouChamp;
    const q = b ? null : point && camera.versEcran(point);
    if (q) return { x0: q.x - DOIGT, y0: q.y - DOIGT, x1: q.x + DOIGT, y1: q.y + DOIGT };
    if (!b) { const z = camera.zone; return { x0: z.x0, y0: z.y0, x1: z.x1, y1: z.y0 }; }
    const [a, c] = [camera.versEcran({ x: b.x0, y: b.y0 }), camera.versEcran({ x: b.x1, y: b.y1 })];
    // Ses poignées restent sous le doigt : le menu ne les couvre pas.
    const ronds = !p && s.selection.cible ? prises(s, s.partie.etat, s.selection.cible).map((r) => camera.versEcran(vuePrise(r))) : [];
    const bord = (sens: 1 | -1, v: number, axe: 'x' | 'y'): number => sens * Math.max(sens * v, ...ronds.map((r) => sens * r[axe] + ROND));
    return { x0: bord(-1, a.x, 'x'), y0: bord(-1, a.y, 'y'), x1: bord(1, c.x, 'x'), y1: bord(1, c.y, 'y') };
  }
  /** La place qui reste entre les barres : ni sous le bandeau, ni sur la ligne du prix, quand ils se montrent. */
  function libre(): Boite {
    const z = { ...s.camera.zone };
    const jeu = element.parentElement;
    const [haut, bas] = ['.consigne', '.ligne-prix-k'].map((x) => jeu?.querySelector<HTMLElement>(x)).map((e) => (e?.offsetParent ? e.getBoundingClientRect() : null));
    if (haut?.height) z.y0 = Math.max(z.y0, haut.bottom);
    if (bas?.height) z.y1 = Math.min(z.y1, bas.top);
    return z;
  }
  const caseDe = (a: Action): HTMLElement => {
    const b = marquer(bouton(`case-m${a.danger ? ' oter-k' : ''}`, () => {
      s.arreterGeste();
      // L'état a pu changer depuis que la case est là : on prend l'action du moment.
      petitMenu(s)?.actions.find((x) => x.id === a.id)?.faire();
      s.version++;
    }, icone(a.icone), h('b', '', a.libelle)), a.commande ?? (a.id === 'ecrire' ? 'valider' : a.id), a.libelle);
    b.dataset.cle = a.id;
    return b;
  };
  return {
    element,
    suivre() {
      const m = montrable() ? petitMenu(s) : null;
      if (!m) {
        if (!element.hidden) element.hidden = true;
        vu = place = '';
        k.question = null;
        return;
      }
      const cle = JSON.stringify([m.titre, m.sous, !!m.details, m.actions.map((a) => [a.id, a.libelle]), k.question?.titre]);
      if (cle !== vu) {
        const garde = element.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.cle : undefined;
        vu = cle;
        place = '';
        if (element.hidden) commence = false;
        element.hidden = false;
        element.setAttribute('aria-label', m.titre);
        const n = m.actions.length;
        // Une ou deux cases sur une rangée, quatre en carré, trois par rangée jusqu'à six, quatre au-delà.
        element.dataset.rang = String(n < 3 ? n : n === 4 ? 2 : n > 6 ? 4 : 3);
        // Pas de croix, comme sur la carte : on touche à côté, Échap ou le retour du téléphone. Ce bouton n'est que pour le lecteur d'écran.
        const fermer = bouton('fermer-voix', () => s.ouvrirConstruire());
        fermer.setAttribute('aria-label', 'Fermer');
        fermer.tabIndex = -1;
        const i = m.details && bouton('rond-k info-k', m.details, h('i', '', 'i'));
        i?.setAttribute('aria-label', `À quoi sert : ${m.titre}`);
        element.replaceChildren(h('div', 'tete-m', h('p', '', h('b', '', m.titre), m.sous ? h('span', '', insecables(m.sous)) : null), i || null), h('div', 'cases-m', ...m.actions.map(caseDe)), ...dessinerQuestion(k.question, () => k.repondre()), fermer);
        if (garde) [...element.querySelectorAll<HTMLElement>('button')].find((b) => b.dataset.cle === garde)?.focus({ preventScroll: true });
      }
      const z = libre();
      const p = placer(ancre(), z, element.offsetWidth, element.offsetHeight);
      const ou = `${Math.round(p.x)},${Math.round(p.y)}`;
      if (ou === place) return;
      place = ou;
      element.style.left = `${Math.round(p.x)}px`;
      element.style.top = `${Math.round(p.y)}px`;
    },
  };
}
