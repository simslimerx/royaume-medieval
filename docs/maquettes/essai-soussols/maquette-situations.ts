import type { EtatJeu } from './jeu/contrat';
import type { Session } from './jeu/interface/session';
import * as M from './modele';
import brutes from './maquette-bases.json';

/** L'essai des sous-sols : le jeu en ligne à gauche, celui du lot 2 à droite, sur le même hameau. */
interface Aide { session: Session; attendre(ms: number): Promise<void>; ici(): boolean }
export interface Situation { etat?(e: EtatJeu): EtatJeu; montrer(c: Aide): Promise<unknown> }
type P = { x: number; y: number };
const B = brutes as unknown as { lieux: Record<'chez' | 'cave' | 'chantier', P> } & Record<string, string>;
/** Un tracé laissé par l'écran d'avant ne se rappelle pas au suivant ; et il fait jour. */
const lire = (k: string) => (): EtatJeu => { localStorage.clear(); const r = M.deserialiser(B[k] as string); if (!r.ok) throw new Error(r.raison); return { ...r.etat, horloge: { ...r.etat.horloge, heure: 11 } }; };
const neuf = (): boolean => 'vueDuNiveau' in M;
const visible = (sel: string): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>(sel)].find((x) => x.getClientRects().length > 0);
async function toucher(c: Aide, sel: string): Promise<boolean> {
  for (let i = 0; i < 20; i++) { const b = visible(sel); if (b) { b.click(); await c.attendre(280); return true; } await c.attendre(70); }
  console.warn('PAS TROUVE', sel);
  return false;
}
const mot = async (c: Aide, sel: string, m: string): Promise<void> => { [...document.querySelectorAll<HTMLElement>(sel)].find((x) => x.getClientRects().length > 0 && x.textContent!.replace(/\u00a0/g, ' ').includes(m))?.click(); await c.attendre(350); };
async function autour(c: Aide, q: P, k: number): Promise<void> {
  c.session.partie.reglerVitesse(0);
  c.session.camera.recadrer({ x0: q.x - k, y0: q.y - k, x1: q.x + k, y1: q.y + k }, { marge: 0, anime: false });
  await c.attendre(600);
}
/** Ce moment-là, à ce niveau-là. `vivre` : le temps passe tout de suite. */
const voir = (base: string, ou: 'chez' | 'cave' | 'chantier', n: number, k = 4.5, d: P = { x: 0, y: 0 }, vivre = false): Situation => ({
  etat: lire(base),
  montrer: async (c) => {
    await autour(c, { x: B.lieux[ou].x + d.x, y: B.lieux[ou].y + d.y }, k);
    if (neuf() && n) { await toucher(c, `.etages.maison [data-niveau="${n}"]`); await c.attendre(700); }
    if (vivre) c.session.partie.reglerVitesse(1);
  },
});
async function glisser(c: Aide, points: readonly P[]): Promise<void> {
  const ecran = points.map((p) => c.session.camera.versEcran(p));
  const cible = document.elementFromPoint(ecran[0]!.x, ecran[0]!.y);
  const dire = (type: string, q: P): void => void cible?.dispatchEvent(new PointerEvent(type, { clientX: q.x, clientY: q.y, pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: type === 'pointerup' ? 0 : 1 }));
  dire('pointerdown', ecran[0]!);
  for (let i = 1; i < ecran.length; i++) for (let k = 1; k <= 8; k++) { const [a, b] = [ecran[i - 1]!, ecran[i]!]; dire('pointermove', { x: a.x + ((b.x - a.x) * k) / 8, y: a.y + ((b.y - a.y) * k) / 8 }); await c.attendre(25); }
  dire('pointerup', ecran.at(-1)!);
  await c.attendre(400);
}
/** L'échelle en main, menant au sous-sol, puis bâtie, puis la zone que le doigt peint. */
const poser = (ou: 'chez' | 'chantier', jusque: 'main' | 'zone' | 'peinte' | 'eau'): Situation => ({
  etat: lire('e'),
  montrer: async (c) => {
    const q = B.lieux[ou];
    await autour(c, q, 5);
    await toucher(c, '.outils button[data-commande="construire"]');
    await toucher(c, '.sections-k [data-section="maison"]');
    await c.attendre(300);
    if (!neuf()) return;
    await toucher(c, '.case-k[data-cle="h-echelle"]');
    await mot(c, '.ligne-k', 'Planches clouées');
    await toucher(c, '.fort-k');
    await c.attendre(700);
    await toucher(c, '.outils [data-commande="mene-soussol"]');
    if (jusque === 'main') return;
    await toucher(c, '.outils .terminer');
    await c.attendre(700);
    if (jusque === 'zone') return;
    await mot(c, '.modif-k button', 'Zone');
    await c.attendre(500);
    const o = { x: q.x - 3.5, y: q.y - 3 };
    await autour(c, { x: q.x - (jusque === 'eau' ? 1.6 : 0), y: q.y + 0.6 }, 5.4);
    for (const y of [1, 2.9, 4.8]) await glisser(c, [{ x: o.x + 1, y: o.y + y }, { x: o.x + 5.9, y: o.y + y }]);
    if (jusque === 'eau') await glisser(c, [{ x: o.x + 0.5, y: o.y + 2 }, { x: o.x - 3.4, y: o.y + 2 }]);
  },
});
export const SITUATIONS: Record<string, Situation> = {
  mene: poser('chez', 'main'),
  choisir: poser('chez', 'zone'),
  zone: poser('chez', 'peinte'),
  eau: poser('chez', 'eau'),
  deux: poser('chantier', 'main'),
  debut: voir('debut', 'chantier', -1, 4.5, undefined, true),
  moitie: voir('moitie', 'chantier', -1, 4.5, undefined, true),
  murs: voir('murs', 'chantier', -1, 4.5, undefined, true),
  trappe: voir('e', 'cave', 0, 4.8),
  cave: voir('e', 'cave', -1, 6.6),
  fond: voir('e', 'cave', -2, 4.6, { x: -3.5, y: 0 }),
};
