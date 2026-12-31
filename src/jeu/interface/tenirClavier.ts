/**
 * À qui est le clavier, quand une fenêtre se redessine ou s'ouvre. La règle, pour toutes : un bouton refait ne reprend le clavier que si l'on navigue AU CLAVIER.
 * Après un clic, le navigateur a laissé le clavier au bouton cliqué ; le lui rendre ferait qu'Espace, qui relance ou arrête le temps, appuierait dessus une seconde fois.
 */
let auClavier = false;
const NAVIGUE: ReadonlySet<string> = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']);

/** Un appui de touche : naviguer, ou appuyer sur ce que l'on a choisi. Espace dans le vide, Échap, un raccourci : ce n'est pas naviguer, rien ne change. */
export function noterTouche(touche: string, surUnBouton: boolean): void {
  if (NAVIGUE.has(touche) || (surUnBouton && (touche === 'Enter' || touche === ' '))) auClavier = true;
}
/** La souris ou le doigt s'est posé. */
export function noterPointeur(): void { auClavier = false; }
/** Écoute la page, avant tout le monde : quand une fenêtre se redessine pendant un clic, on sait déjà d'où il vient. */
export function suivreLeClavier(signal: AbortSignal): void {
  const o = { capture: true, signal };
  addEventListener('keydown', (e) => noterTouche(e.key, !!(e.target as Element | null)?.closest?.('button, a[href], [role="button"]')), o);
  addEventListener('pointerdown', noterPointeur, o);
  // Un clic sans pointeur (`detail` à zéro) vient du clavier ou d'un lecteur d'écran ; celui que le jeu fait lui-même ne dit rien.
  addEventListener('click', (e) => { if (e.isTrusted) auClavier = e.detail === 0; }, o);
}

/** Avant de redessiner : la clé (`data-cle`) du bouton de cette fenêtre qui tient le clavier. Rien si l'on joue à la souris ou au doigt. */
export function cleTenue(fenetre: HTMLElement): string | undefined {
  const actif = document.activeElement as HTMLElement | null;
  return auClavier && actif && fenetre.contains(actif) ? actif.closest<HTMLElement>('[data-cle]')?.dataset['cle'] : undefined;
}
/** Après avoir redessiné : le clavier revient au même bouton. `sinon` : à qui il va si ce bouton n'est plus là. */
export function rendreLeClavier(fenetre: HTMLElement, cle: string | undefined, sinon?: HTMLElement): void {
  if (cle === undefined) return;
  ([...fenetre.querySelectorAll<HTMLElement>('[data-cle]')].find((x) => x.dataset['cle'] === cle) ?? sinon)?.focus({ preventScroll: true });
}
/** Ce qui se referme rend le clavier à ce qui l'avait ouvert ; à la souris, à personne. */
export function revenirA(e: HTMLElement | undefined): void {
  if (auClavier) e?.focus({ preventScroll: true });
}
/**
 * Une fenêtre s'ouvre. Au clavier, `premier` est prêt à être appuyé. À la souris, c'est la fenêtre qui prend le clavier, et aucun de ses boutons : un lecteur d'écran y entre
 * quand même, les flèches et Tab partent de là, Espace n'y choisit rien. `entree` : Entrée vaut toujours ce bouton-là.
 */
export function entrerDans(fenetre: HTMLElement, premier: HTMLElement | null | undefined, entree = false): void {
  if (auClavier && premier) return premier.focus({ preventScroll: true });
  fenetre.tabIndex = -1;
  fenetre.style.outline = 'none';
  if (entree && premier) fenetre.onkeydown = (e) => { if (e.key === 'Enter' && e.target === fenetre) { e.preventDefault(); premier.click(); } };
  fenetre.focus({ preventScroll: true });
}
