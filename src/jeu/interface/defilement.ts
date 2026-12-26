/** Montre par un fondu, du côté où il reste des choses à voir, qu'une barre défile. */
export function indiquerSuite(el: HTMLElement): void {
  tirerALaSouris(el);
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

/** À la souris, une rangée qui déborde de côté suit la molette et se tire comme au doigt. */
export function tirerALaSouris(el: HTMLElement): void {
  const deborde = (): boolean => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'hidden';
  el.addEventListener('wheel', (e) => {
    if (e.ctrlKey || !deborde()) return;
    e.preventDefault();
    el.scrollLeft += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  }, { passive: false });
  let depart: { x: number; gauche: number } | null = null;
  let tiree = false;
  el.addEventListener('pointerdown', (e) => {
    tiree = false;
    if (e.pointerType === 'mouse' && e.button === 0 && deborde()) depart = { x: e.clientX, gauche: el.scrollLeft };
  });
  addEventListener('pointermove', (e) => {
    if (!depart || !(e.buttons & 1)) return void (depart = null);
    if (Math.abs(e.clientX - depart.x) > 6) tiree = true;
    if (tiree) el.scrollLeft = depart.gauche - (e.clientX - depart.x);
  });
  addEventListener('pointerup', () => { depart = null; });
  // Lâcher après avoir tiré n'est pas un clic.
  el.addEventListener('click', (e) => {
    if (!tiree) return;
    tiree = false;
    e.stopPropagation();
    e.preventDefault();
  }, { capture: true });
}
