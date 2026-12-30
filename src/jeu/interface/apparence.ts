import { bouton, h, presser } from './dom';
import { icone } from './icones';
import { CLE_MOMENT, type Moment, retenirMoment } from '../../catalogue/moment';

/**
 * L'habillage de l'interface, choisi dans le Menu : clair, sombre, ou selon l'heure du jeu. Un seul réglage pour tout : c'est celui que lisent
 * déjà le catalogue et le guide de style ; sans choix, eux suivent le téléphone, et le jeu suit son heure. La lumière du monde n'en dépend jamais.
 */
export type Apparence = Moment | 'heure';

let choix: Apparence | null = null;
export function apparence(): Apparence {
  if (choix) return choix;
  try {
    const lu = localStorage.getItem(CLE_MOMENT);
    choix = lu === 'jour' || lu === 'nuit' ? lu : 'heure';
  } catch {
    choix = 'heure';
  }
  return choix;
}
export function choisirApparence(a: Apparence): void {
  choix = a;
  if (a !== 'heure') return retenirMoment(a);
  try {
    localStorage.removeItem(CLE_MOMENT);
  } catch {
    // Rien à oublier ici.
  }
}
/** Hors d'une partie, il n'y a pas d'heure : sans choix, on suit le téléphone. */
export const momentHorsJeu = (): Moment => {
  const a = apparence();
  return a !== 'heure' ? a : matchMedia('(prefers-color-scheme: dark)').matches ? 'nuit' : 'jour';
};

/** Clair, Sombre, Selon l'heure : les trois boutons du Menu, dans un pays comme en Atelier. */
export function choixApparence(): { element: HTMLElement; rafraichir(): void } {
  const boutons = ([['jour', 'soleil', 'Clair'], ['nuit', 'lune', 'Sombre'], ['heure', 'heure', 'Selon l’heure']] as const).map(([a, ic, nom]) => {
    const b = bouton('', () => { choisirApparence(a); rafraichir(); }, icone(ic), h('span', '', nom));
    if (a === 'heure') b.setAttribute('aria-label', 'Selon l’heure du jeu');
    return { a, b };
  });
  const rafraichir = (): void => boutons.forEach(({ a, b }) => presser(b, a === apparence()));
  const element = h('div', 'segments apparence', ...boutons.map((x) => x.b));
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'Apparence des boutons et des pages');
  return { element, rafraichir };
}
