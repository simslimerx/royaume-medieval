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
/** Un doigt qui glisse par ces points du monde, comme le ferait le joueur. */
async function glisser(c: Aide, points: readonly P[]): Promise<void> {
  const ecran = points.map((p) => c.session.camera.versEcran(p));
  const cible = document.elementFromPoint(ecran[0]!.x, ecran[0]!.y);
  const dire = (type: string, q: P): void => void cible?.dispatchEvent(new PointerEvent(type, { clientX: q.x, clientY: q.y, pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: type === 'pointerup' ? 0 : 1 }));
  dire('pointerdown', ecran[0]!);
  for (let i = 1; i < ecran.length; i++) for (let k = 1; k <= 8; k++) { const [a, b] = [ecran[i - 1]!, ecran[i]!]; dire('pointermove', { x: a.x + ((b.x - a.x) * k) / 8, y: a.y + ((b.y - a.y) * k) / 8 }); await c.attendre(25); }
  dire('pointerup', ecran.at(-1)!);
  await c.attendre(400);
}
/** Le plancher en main, à l'étage de la voisine, qui n'a pas de balcon ; puis, si on le veut, ce que le doigt y peint. */
const balconNeuf = (...trait: P[]): Situation => ({
  montrer: async (c) => {
    await autour(c, { x: VOISINE.x + 0.5, y: VOISINE.y + 1.6 }, 5);
    if (!neuf()) return;
    await toucher(c, '.etages.maison [data-niveau="1"]');
    if (!(await caseDe(c, 'k-sol'))) return;
    [...document.querySelectorAll<HTMLElement>('.ligne-k')].find((x) => x.textContent!.replace(/\u00a0/g, ' ').includes('Plancher de bois'))?.click();
    await c.attendre(250);
    await toucher(c, '.fort-k');
    if (trait.length) { await c.attendre(500); await glisser(c, trait.map((p) => ({ x: VOISINE.x + p.x, y: VOISINE.y + p.y }))); }
  },
});
/** Un étage commencé chez le joueur, et le doigt qui dépasse en peignant son sol. */
const zone: Situation = {
  montrer: async (c) => {
    await escalier('etage', true).montrer(c);
    if (!neuf()) return;
    [...document.querySelectorAll<HTMLElement>('.modif-k button')].find((x) => x.textContent!.trim() === 'Sol')?.click();
    await c.attendre(600);
    // Le menu s'en va, et la maison reste loin des bords : près d'un bord, la carte suivrait le doigt.
    await autour(c, CHEZ, 5.6);
    await glisser(c, [{ x: CHEZ.x - 2, y: CHEZ.y - 1.5 }, { x: CHEZ.x + 4, y: CHEZ.y - 1.5 }, { x: CHEZ.x + 4, y: CHEZ.y - 0.5 }, { x: CHEZ.x - 2, y: CHEZ.y - 0.5 }, { x: CHEZ.x - 2, y: CHEZ.y + 0.5 }, { x: CHEZ.x + 4, y: CHEZ.y + 0.5 }]);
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
  libre: balconNeuf({ x: -3.6, y: 3.1 }, { x: 3.7, y: 3.1 }, { x: 3.7, y: 0 }, { x: 4.2, y: 0 }, { x: 4.2, y: 3.6 }, { x: 0.5, y: 3.6 }, { x: 0.5, y: 4.6 }, { x: -1.5, y: 4.6 }, { x: -1.5, y: 3.7 }, { x: -3.2, y: 3.7 }),
  toi: balconNeuf(),
  zone,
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
