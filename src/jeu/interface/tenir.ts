import { DUREE_LONG } from './gestes';

/** Un doigt qui dort bouge un peu ; au-delà du bord du bouton (px), il est parti. */
const MARGE = 10;

/**
 * Tenir un bouton : au bout du même temps que tous les appuis longs du jeu, `faire` agit, une fois, et lever le doigt ne fait plus rien.
 * Le doigt sorti du bouton renonce : ni l'appui long, ni le toucher. `si` : rien à attendre en ce moment ; le lever ne fait rien non plus.
 */
export function tenir(b: HTMLElement, faire: () => void, si: () => boolean = () => true): void {
  let minuteur = 0;
  let doigt: number | null = null;
  /** Le « clic » qui suit cet appui n'est plus un toucher. */
  let servi = false;
  const lacher = (): void => {
    clearTimeout(minuteur);
    doigt = null;
    b.classList.remove('tenu');
  };
  b.classList.add('se-tient');
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    lacher();
    servi = false;
    doigt = e.pointerId;
    if (si()) b.classList.add('tenu');
    minuteur = window.setTimeout(() => {
      servi = true;
      b.classList.remove('tenu');
      if (si()) faire();
    }, DUREE_LONG);
  });
  b.addEventListener('pointermove', (e) => {
    if (e.pointerId !== doigt || servi) return;
    const r = b.getBoundingClientRect();
    if (e.clientX >= r.left - MARGE && e.clientX <= r.right + MARGE && e.clientY >= r.top - MARGE && e.clientY <= r.bottom + MARGE) return;
    lacher();
    servi = true;
  });
  // À la souris, le navigateur ne suit plus le pointeur hors du bouton : en sortir, c'est renoncer.
  b.addEventListener('pointerleave', (e) => {
    if (e.pointerId !== doigt || e.pointerType !== 'mouse') return;
    lacher();
    servi = true;
  });
  const fin = (): void => {
    lacher();
    // Le clic vient juste après le lever ; plus tard, ce serait un autre appui (le clavier).
    setTimeout(() => { if (doigt === null) servi = false; }, 350);
  };
  for (const nom of ['pointerup', 'pointercancel'] as const) addEventListener(nom, (e) => { if (e.pointerId === doigt) fin(); }, { capture: true });
  b.addEventListener('click', (e) => {
    if (!servi || !e.detail) return;
    servi = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, { capture: true });
  // Le menu du navigateur, au bout d'un long appui.
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
