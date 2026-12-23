/** Montre par un fondu, du côté où il reste des choses à voir, qu'une barre défile. */
export function indiquerSuite(el: HTMLElement): void {
  let prevu = false;
  const mesurer = (): void => {
    prevu = false;
    const [x, y] = [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight];
    const enLigne = x > 1 && getComputedStyle(el).overflowX !== 'hidden';
    const [place, total] = enLigne ? [el.scrollLeft, x] : [el.scrollTop, y];
    el.dataset.sens = enLigne ? 'x' : 'y';
    el.classList.toggle('suite-avant', total > 1 && place > 4);
    el.classList.toggle('suite-apres', total > 1 && place < total - 4);
  };
  const planifier = (): void => {
    if (prevu) return;
    prevu = true;
    requestAnimationFrame(mesurer);
  };
  el.addEventListener('scroll', planifier, { passive: true });
  new ResizeObserver(planifier).observe(el);
  new MutationObserver(planifier).observe(el, { childList: true });
}
