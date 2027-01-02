import type { Session } from './jeu/interface/session';

/** L'essai des étages : le vrai jeu en ligne à gauche, celui du lot 1 à droite, sur le même hameau. */
interface Aide { session: Session; attendre(ms: number): Promise<void>; cle(k: string): Promise<boolean>; ici(): boolean }
export interface Situation { montrer(c: Aide): Promise<unknown> }
type P = { x: number; y: number };
const [CHEZ, VOISINE, BALCON]: P[] = [{ x: 105.5, y: 97 }, { x: 115, y: 96.5 }, { x: 105.5, y: 107.5 }];
const visible = (sel: string): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>(sel)].find((x) => x.getClientRects().length > 0);
async function toucher(c: Aide, sel: string): Promise<boolean> {
  for (let i = 0; i < 20; i++) {
    const b = visible(sel);
    if (b) { b.click(); await c.attendre(280); return true; }
    await c.attendre(70);
  }
  return false;
}
async function autour(c: Aide, q: P, k = 4.5): Promise<void> {
  c.session.camera.recadrer({ x0: q.x - k, y0: q.y - k, x1: q.x + k, y1: q.y + k }, { marge: 0, anime: false });
  await c.attendre(600);
}
const niveau = (q: P, n?: number, k?: number): Situation => ({ montrer: async (c) => { await autour(c, q, k); if (n !== undefined) await toucher(c, `.etages.maison [data-niveau="${n}"]`); } });
const construire = (cle: string, q: P, n?: number): Situation => ({
  montrer: async (c) => {
    await autour(c, q);
    if (n !== undefined) await toucher(c, `.etages.maison [data-niveau="${n}"]`);
    await toucher(c, '.outils button[data-commande="construire"]');
    await toucher(c, '.sections-k [data-section="maison"]');
    await c.attendre(250);
    if (document.querySelector('.case-k[data-cle="h-etage"]')) await toucher(c, `.case-k[data-cle="${cle}"]`);
  },
});
export const SITUATIONS: Record<string, Situation> = {
  hameau: niveau({ x: 111, y: 103 }, undefined, 10),
  etage: niveau(VOISINE, 1),
  grenier: niveau(VOISINE, 3),
  balcon: niveau(BALCON, 1),
  batir: construire('h-etage', CHEZ),
  escalier: construire('h-escalier', VOISINE, 1),
  lucarne: construire('h-lucarne', VOISINE),
};
