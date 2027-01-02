/** Glisser de côté : le contenu d'un écran, pour passer à l'onglet voisin ; une alerte, pour l'écarter. Au doigt seulement : la souris garde ses clics. */

/** Le bord de l'écran appartient au geste « retour » d'Android. */
export const BORD = 24;
/** Avant cela, le doigt n'a pas encore choisi entre défiler et tourner la page. */
const DEBUT = 12;

/** Ce que fait un doigt qui a bougé de tant : de côté, il emporte la page ; de haut en bas, elle défile et on ne s'en mêle plus. */
export function direction(dx: number, dy: number): 'attendre' | 'cote' | 'defile' {
  const [x, y] = [Math.abs(dx), Math.abs(dy)];
  if (Math.max(x, y) < DEBUT) return 'attendre';
  return x > 1.6 * y ? 'cote' : 'defile';
}
/** Le doigt se lève : 1 vers l'onglet de droite, -1 vers celui de gauche, 0 : la page revient. `vitesse` en pixels par milliseconde. */
export function choisir(dx: number, vitesse: number, largeur: number): -1 | 0 | 1 {
  const sens = dx < 0 ? 1 : -1;
  // Un retour vif du doigt annule, même parti loin.
  if (Math.abs(vitesse) > 0.3 && Math.sign(vitesse) !== Math.sign(dx)) return 0;
  return Math.abs(dx) > Math.min(80, largeur * 0.22) || (Math.abs(dx) > 30 && Math.abs(vitesse) > 0.4) ? sens : 0;
}
/** Au bout de la rangée, la page résiste. */
export const butee = (dx: number): number => Math.sign(dx) * Math.min(40, Math.abs(dx) * 0.25);

export const mouvementReduit = (): boolean => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Ces choses-là gardent le doigt pour elles : un champ, un curseur, une rangée qui défile de côté. */
function garde(cible: Element, limite: HTMLElement): boolean {
  if (cible.closest('input, select, textarea, .compteur-r, .compteur-std, [role="slider"]')) return true;
  for (let e: Element | null = cible; e && e !== limite; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true;
  return false;
}

export interface Glissement {
  /** Vrai s'il y a quelque chose à tourner ici ; sinon le geste ne fait rien du tout. */
  permis(): boolean;
  /** Y a-t-il un onglet de ce côté ? Sinon, la page bute. */
  voisin(sens: 1 | -1): boolean;
  /** La page suit le doigt ; 0 : elle est à sa place. */
  suivre(dx: number): void;
  /** Le doigt s'est levé trop tôt, ou au bout de la rangée : la page revient de là. */
  revenir(dx: number): void;
  tourner(sens: 1 | -1, dx: number): void;
}

export function glisserDeCote(el: HTMLElement, o: Glissement): void {
  let depart: { id: number; x: number; y: number } | null = null;
  let emporte = false;
  /** Un doigt qui vient de glisser n'a rien touché. */
  let glisseA = -Infinity;
  let dx = 0;
  /** Les derniers instants du geste, pour sa vitesse. */
  let traces: { x: number; t: number }[] = [];
  const montre = (): number => (o.voisin(dx < 0 ? 1 : -1) ? dx : butee(dx));
  const lacher = (): void => {
    if (emporte) o.revenir(montre());
    depart = null;
    emporte = false;
  };
  const bouger = (e: PointerEvent): void => {
    dx = e.clientX - depart!.x;
    traces = [...traces.filter((p) => e.timeStamp - p.t < 90), { x: e.clientX, t: e.timeStamp }];
    if (!emporte) {
      const d = direction(dx, e.clientY - depart!.y);
      if (d === 'defile') depart = null;
      emporte = d === 'cote';
    }
  };
  el.addEventListener('pointerdown', (e) => {
    // Un deuxième doigt : ce n'est plus un glissé.
    if (depart) return lacher();
    if (e.pointerType === 'mouse' || !e.isPrimary || e.clientX < BORD || e.clientX > innerWidth - BORD || !o.permis() || garde(e.target as Element, el)) return;
    depart = { id: e.pointerId, x: e.clientX, y: e.clientY };
    dx = 0;
    traces = [{ x: e.clientX, t: e.timeStamp }];
  });
  el.addEventListener('pointermove', (e) => {
    if (depart?.id !== e.pointerId) return;
    bouger(e);
    if (emporte) o.suivre(montre());
  });
  // Le navigateur a pris le geste pour défiler.
  el.addEventListener('pointercancel', (e) => { if (depart?.id === e.pointerId) lacher(); });
  el.addEventListener('pointerup', (e) => {
    if (depart?.id !== e.pointerId) return;
    bouger(e);
    if (!emporte) return void (depart = null);
    glisseA = performance.now();
    const t = e.timeStamp - traces[0]!.t;
    const sens = choisir(dx, t > 0 ? (e.clientX - traces[0]!.x) / t : 0, el.clientWidth);
    if (!sens || !o.voisin(sens)) return lacher();
    depart = null;
    emporte = false;
    o.tourner(sens, dx);
  });
  el.addEventListener('click', (e) => {
    if (performance.now() - glisseA > 350) return;
    e.stopPropagation();
    e.preventDefault();
  }, { capture: true });
}

/** De combien ce qui paraît peut être dessiné loin de sa place (px) : si l'écran se fige sur cette image, le doigt touche quand même ce qu'il voit. */
const PRES = 6;
/** `el` paraît, venu d'un peu à côté : du signe de `de`, et jamais de plus loin que `PRES`. */
export function arriver(el: Element | null, de: number, duree: number, fondu = false): void {
  if (!el || !de || mouvementReduit()) return;
  const dx = Math.max(-PRES, Math.min(PRES, de * PRES));
  el.animate([{ transform: `translateX(${dx}px)`, ...(fondu && { opacity: 0.3 }) }, { transform: 'none', ...(fondu && { opacity: 1 }) }], { duration: duree, easing: 'ease-out' });
}

/** Assez loin pour changer de page (px). Plus court, la page revient. */
const PAGE = 40;
/**
 * Des pages l'une à côté de l'autre, dont le contenu peut lui-même défiler de côté : le doigt fait d'abord défiler, et la page tourne au bout.
 * Écrit sur les touchers et non les pointeurs : le navigateur garde ceux-ci dès qu'il défile, ou croit pouvoir défiler.
 * Rend de quoi abandonner le geste, quand le doigt emporte autre chose.
 */
export function tournerLesPages(el: HTMLElement, o: Glissement): () => void {
  let depart: { x: number; y: number; reste: { gauche: number; droite: number } } | null = null;
  let emporte = false;
  let dx = 0;
  let traces: { x: number; t: number }[] = [];
  let glisseA = -Infinity;
  const montre = (): number => (o.voisin(dx < 0 ? 1 : -1) ? dx : butee(dx));
  const abandonner = (): void => {
    if (emporte) o.revenir(montre());
    depart = null;
    emporte = false;
  };
  /** Ce que le contenu sous le doigt peut encore défiler de chaque côté (px). */
  const resteDe = (cible: Element): { gauche: number; droite: number } => {
    for (let e: Element | null = cible; e && el.contains(e); e = e.parentElement) if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return { gauche: e.scrollLeft, droite: e.scrollWidth - e.clientWidth - e.scrollLeft };
    return { gauche: 0, droite: 0 };
  };
  const passif = { passive: true } as const;
  el.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) return abandonner();
    const [d] = [e.touches[0]!];
    const cible = e.target as Element;
    if (d.clientX < BORD || d.clientX > innerWidth - BORD || !o.permis() || cible.closest('input, select, textarea')) return;
    depart = { x: d.clientX, y: d.clientY, reste: resteDe(cible) };
    dx = 0;
    traces = [{ x: d.clientX, t: e.timeStamp }];
  }, passif);
  el.addEventListener('touchmove', (e) => {
    if (!depart) return;
    const d = e.touches[0]!;
    dx = d.clientX - depart.x;
    traces = [...traces.filter((p) => e.timeStamp - p.t < 90), { x: d.clientX, t: e.timeStamp }];
    if (!emporte) {
      const vers = direction(dx, d.clientY - depart.y);
      if (vers === 'attendre') return;
      if (vers === 'defile' || (dx < 0 ? depart.reste.droite : depart.reste.gauche) > 1) return void (depart = null);
      emporte = true;
    }
    o.suivre(montre());
  }, passif);
  el.addEventListener('touchcancel', abandonner, passif);
  el.addEventListener('touchend', (e) => {
    if (!depart || !emporte) return void (depart = null);
    glisseA = performance.now();
    const sens = dx < 0 ? 1 : -1;
    const [a, z] = [traces[0]!, traces.at(-1)!];
    const vitesse = e.timeStamp - z.t < 90 && z.t > a.t ? (z.x - a.x) / (z.t - a.t) : 0;
    // Un retour vif du doigt annule, même parti loin.
    if (Math.abs(dx) < PAGE || !o.voisin(sens) || (Math.abs(vitesse) > 0.3 && Math.sign(vitesse) !== Math.sign(dx))) return abandonner();
    depart = null;
    emporte = false;
    o.tourner(sens, dx);
  }, passif);
  // Un doigt qui vient de glisser n'a rien touché.
  el.addEventListener('click', (e) => {
    if (performance.now() - glisseA > 350) return;
    e.stopPropagation();
    e.preventDefault();
  }, { capture: true });
  return abandonner;
}
