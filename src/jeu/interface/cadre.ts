import type { Vec } from '../../rendu/contrat';

/**
 * Le jeu tient toujours dans ce que la fenêtre montre. Pincer un pavé tactile grossit la page entière dans certains
 * navigateurs, sans la redisposer : son bord droit, avec la barre, sort alors de la fenêtre. On empêche ce pincement sur le
 * jeu ; et si la page est déjà grossie en y arrivant, le jeu se loge dans la partie visible.
 */
const coin: Vec = { x: 0, y: 0 };

/** Position d'un pointeur dans le jeu (px). */
export const lieu = (e: { clientX: number; clientY: number }): Vec => ({ x: e.clientX - coin.x, y: e.clientY - coin.y });

/** Place du jeu dans une page grossie, ou null si elle ne l'est pas. */
export function placeVisible(v: { scale: number; offsetLeft: number; offsetTop: number; width: number; height: number }): { x: number; y: number; l: number; h: number } | null {
  if (v.scale < 1.01) return null;
  return { x: Math.ceil(v.offsetLeft), y: Math.ceil(v.offsetTop), l: Math.floor(v.width), h: Math.floor(v.height) };
}

export function tenirDansLaVue(racine: HTMLElement, signal: AbortSignal): void {
  racine.addEventListener('wheel', (e) => {
    // Un pincement de pavé arrive comme une molette avec Ctrl. Sur la carte, il zoome la carte ; ailleurs, rien.
    if (e.ctrlKey) e.preventDefault();
  }, { passive: false, signal });
  const v = window.visualViewport;
  if (!v) return;
  const loger = (): void => {
    const p = placeVisible(v);
    [coin.x, coin.y] = p ? [p.x, p.y] : [0, 0];
    Object.assign(racine.style, p ? { left: `${p.x}px`, top: `${p.y}px`, right: 'auto', bottom: 'auto', width: `${p.l}px`, height: `${p.h}px` } : { left: '', top: '', right: '', bottom: '', width: '', height: '' });
  };
  v.addEventListener('resize', loger, { signal });
  v.addEventListener('scroll', loger, { signal });
  loger();
}
