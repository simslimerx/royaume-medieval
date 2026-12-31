import { bouton, h } from './dom';
import { LETTRES_NOM, sorteDuLieu } from './lectures';
import { avisDuNom, texteDuChamp } from './lieux';
import { insecables } from './mode';
import type { Session } from './session';

/** Le clavier du téléphone couvre le bas : la carte où l'on écrit monte, juste ce qu'il faut. Rend de quoi refaire ce calcul. */
export function auDessusDuClavier(carte: () => HTMLElement | null, ecrit: () => boolean, champs: readonly HTMLElement[]): () => void {
  const suivre = (): void => {
    const [v, c] = [window.visualViewport, carte()];
    if (!v || !c) return;
    c.style.translate = '';
    if (!ecrit()) return;
    const b = c.getBoundingClientRect();
    const trop = b.bottom + 8 - (v.offsetTop + v.height);
    if (trop > 0) c.style.translate = `0 ${-Math.min(trop, Math.max(0, b.top - v.offsetTop - 4))}px`;
  };
  window.visualViewport?.addEventListener('resize', suivre);
  for (const x of champs) {
    x.addEventListener('focus', suivre);
    x.addEventListener('blur', () => setTimeout(suivre, 60));
  }
  return suivre;
}
/** « Son nom » et « Garder », et rien d'autre : aucun nom proposé. Le même champ dans le petit menu d'un lieu et dans la carte d'une famille. */
export interface ChampNom {
  element: HTMLElement;
  /** `cle` : le lieu que l'on nomme ; null : le champ s'en va. Ce qui est tapé reste tant que c'est le même. */
  montrer(cle: string | null, avis: string): void;
}
export function creerChampNom(s: Session, o: { change(avis: string): void; garder(cle: string, texte: string): void; fermer(): void; /** Ce qui monte au-dessus du clavier ; sinon, ce qui porte le champ. */ carte?(): HTMLElement | null }): ChampNom {
  const champ = h('input', 'nom-lieu');
  Object.assign(champ, { type: 'text', maxLength: LETTRES_NOM.lieu, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'Son nom' });
  champ.setAttribute('autocapitalize', 'sentences');
  const avis = h('p', 'avis-nom');
  avis.setAttribute('role', 'status');
  let lieu: string | null = null;
  const garder = (): void => { if (lieu !== null) o.garder(lieu, champ.value); };
  const garde = bouton('garder-nom', garder, 'Garder');
  const element = h('div', 'champ-nom', h('div', 'ligne-nom', champ, garde), avis);
  element.hidden = true;
  garde.setAttribute('aria-label', 'Garder ce nom');
  const dire = (): void => { if (lieu !== null) o.change(avisDuNom(s.partie.etat, lieu, champ.value)); };
  champ.addEventListener('input', dire);
  // Les raccourcis du jeu ne se déclenchent pas pendant que l'on écrit.
  champ.addEventListener('keydown', (t) => {
    t.stopPropagation();
    if (t.isComposing) return;
    if (t.key === 'Enter') { t.preventDefault(); garder(); }
    if (t.key === 'Escape') { t.preventDefault(); o.fermer(); }
  });
  const suivreClavier = auDessusDuClavier(() => o.carte?.() ?? element.parentElement, () => lieu !== null && document.activeElement === champ, [champ]);
  return {
    element,
    montrer(cle, dit) {
      avis.textContent = insecables(dit);
      avis.hidden = !dit;
      if (cle === lieu) return;
      lieu = cle;
      element.hidden = cle === null;
      suivreClavier();
      if (cle === null) return;
      champ.value = texteDuChamp(s.partie.etat, cle);
      champ.setAttribute('aria-label', `Le nom de ce lieu, ${sorteDuLieu(s.partie.etat, cle)}`);
      dire();
      // À la souris, on écrit tout de suite ; au doigt, le clavier ne vient que si l'on touche le champ.
      if (window.matchMedia?.('(hover: hover)').matches) requestAnimationFrame(() => champ.focus({ preventScroll: true }));
    },
  };
}
