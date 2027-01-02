import type { EtatJeu } from './jeu/contrat';
import { batiTout } from './jeu/banc/ferme';
import * as M from './modele';
import type { Session } from './jeu/interface/session';

/** L'essai des étages : le vrai jeu en ligne à gauche, celui du lot 1 à droite, sur le même hameau. */
interface Aide { session: Session; attendre(ms: number): Promise<void>; cle(k: string): Promise<boolean>; ici(): boolean }
export interface Situation { etat?(e: EtatJeu): EtatJeu; montrer(c: Aide): Promise<unknown> }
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
/** Ouvre une case de Construire, section Maison ; rien de tel dans le jeu d'aujourd'hui : on reste sur les cases. */
async function caseDe(c: Aide, cle: string): Promise<boolean> {
  await toucher(c, '.outils button[data-commande="construire"]');
  await toucher(c, '.sections-k [data-section="maison"]');
  await c.attendre(250);
  return !!visible(`.case-k[data-cle="${cle}"]`) && toucher(c, `.case-k[data-cle="${cle}"]`);
}
const neuf = (): boolean => 'vueDuNiveau' in M;
/** L'escalier sur la maison du joueur, prêt à bâtir ; `mene` : où il mène ; `bati` : on l'a commandé, et l'écran est monté. */
const escalier = (mene: 'etage' | 'grenier', bati: boolean): Situation => ({
  montrer: async (c) => {
    await autour(c, CHEZ, 4.5);
    if (!(await caseDe(c, 'h-escalier'))) return;
    await toucher(c, '.look-k[data-cle="look/1"]');
    await toucher(c, '.fort-k');
    await c.attendre(500);
    if (mene !== 'etage') await toucher(c, `.outils [data-commande="mene-${mene}"]`);
    if (bati) { await toucher(c, '.outils .terminer'); await c.attendre(500); }
  },
});
/** Le sol en main, à l'étage de la voisine, qui n'a pas de balcon. */
const balconNeuf: Situation = {
  montrer: async (c) => {
    await autour(c, { x: VOISINE.x, y: VOISINE.y + 2 }, 4.6);
    if (neuf()) await toucher(c, '.etages.maison [data-niveau="1"]');
    if (!neuf() || !(await caseDe(c, 'k-sol'))) return;
    const l = [...document.querySelectorAll<HTMLElement>('.ligne-k')].find((x) => x.textContent!.replace(/\u00a0/g, ' ').includes('Plancher de bois'));
    l?.click();
    await c.attendre(250);
    await toucher(c, '.fort-k');
  },
};
/** La maison à balcon, finie, avec ce modèle de balustrade ; le jeu d'aujourd'hui n'a pas d'étage et n'y change rien. */
const avecBalustrade = (modele?: string) => (e: EtatJeu): EtatJeu => batiTout({ ...e, maisons: e.maisons.map((m) => {
  const { etages } = m as { etages?: readonly { n: number; dalles?: unknown }[] };
  return etages?.some((x) => x.dalles) ? { ...m, etages: etages.map((x) => (x.n === 1 && x.dalles && modele ? { ...x, balustrade: { modele } } : x)) } as typeof m : m;
}) });
const balustrade = (modele?: string): Situation => ({ etat: avecBalustrade(modele), montrer: async (c) => { await autour(c, { x: 104.1, y: 109.6 }, 2.3); await toucher(c, '.etages.maison [data-niveau="1"]'); } });
export const SITUATIONS: Record<string, Situation> = {
  hameau: niveau({ x: 111, y: 103 }, undefined, 10),
  etage: niveau(VOISINE, 1),
  grenier: niveau(VOISINE, 3),
  balcon: niveau(BALCON, 1),
  simple: balustrade(),
  sculpte: balustrade('sculpte'),
  pierre: balustrade('pierre'),
  fer: balustrade('fer'),
  escalier: escalier('etage', false),
  vide: escalier('etage', true),
  combles: escalier('grenier', true),
  balconneuf: balconNeuf,
  poteaux: { montrer: async (c) => {
    await autour(c, { x: 105.5, y: 109 }, 5);
    if (!neuf()) return;
    await toucher(c, '.outils button[data-commande="construire"]');
    // Le tiroir fermé, à l'étage : la balustrade se touche.
    const s = c.session as unknown as { ouvrir(x: null): void; niveaux: { montrer(n: number): void } };
    s.ouvrir(null); s.niveaux.montrer(1);
    await c.attendre(600);
    await autour(c, { x: 105.5, y: 109 }, 5);
    const q = c.session.camera.versEcran({ x: 103.5, y: 112 });
    const la = document.elementFromPoint(q.x, q.y);
    for (const type of ['pointerdown', 'pointerup']) la?.dispatchEvent(new PointerEvent(type, { clientX: q.x, clientY: q.y, pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: type === 'pointerdown' ? 1 : 0 }));
    await c.attendre(500);
  } },
};
