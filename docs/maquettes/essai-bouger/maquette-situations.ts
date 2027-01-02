import type { EtatJeu } from './jeu/contrat';
import { batiTout } from './jeu/banc/ferme';
import * as M from './modele';
import * as C from './modele/chantier-etages';
import type { Session } from './jeu/interface/session';
import L from './maquette-lieux.json';

/** Ce qui se déplace une fois bâti : le jeu en ligne à gauche, la proposition à droite (`patch.mjs`). */
interface Aide { session: Session; attendre(ms: number): Promise<void>; ici(): boolean }
export interface Situation { etat?(e: EtatJeu): EtatJeu; montrer(c: Aide): Promise<unknown> }
type P = { x: number; y: number };
/** Une étape : ce que l'on lit, et ce qu'elle fait à la partie telle qu'elle est (le joueur a pu agir lui-même). */
interface Etape { dit: string; faire?(e: EtatJeu): EtatJeu }
const NEUF = 'vueDuNiveau' in M;
const o = L.o as P;
const au = (x: number, y: number): P => ({ x: o.x + x, y: o.y + y });
const ok = (r: M.ResultatDetaille, e: EtatJeu): EtatJeu => { if (!r.ok) { console.warn('REFUS', r.raison); return e; } return r.etat; };
const CHEZ = L.ids.chez;
const chez = (e: EtatJeu): EtatJeu['maisons'][number] => e.maisons.find((m) => m.id === CHEZ)!;
const visible = (sel: string): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>(sel)].find((x) => x.getClientRects().length > 0);

async function construire(c: Aide, q: P, k: number): Promise<void> {
  c.session.partie.reglerVitesse(0);
  visible('.outils button[data-commande="construire"]')?.click();
  await c.attendre(400);
  (c.session as unknown as { ouvrir(x: null): void }).ouvrir(null);
  await c.attendre(300);
  c.session.camera.recadrer({ x0: q.x - k, y0: q.y - k, x1: q.x + k, y1: q.y + k }, { marge: 0, anime: false });
  await c.attendre(500);
}
const toucher = async (c: Aide, p: P): Promise<void> => { c.session.modifier(c.session.camera.versEcran(p)); await c.attendre(400); };
/** Le bandeau des étapes, par-dessus le jeu. */
function bandeau(c: Aide, etapes: readonly Etape[], debut = 0): void {
  document.querySelector('#etapes')?.remove();
  const b = document.createElement('div');
  b.id = 'etapes';
  b.style.cssText = 'position:fixed;z-index:60;left:10px;right:10px;top:118px;background:#fff;color:#171513;border:2px solid #2f6b35;border-radius:12px;padding:10px 12px;font:600 15px/1.35 system-ui,sans-serif;display:flex;gap:10px;align-items:center';
  const t = document.createElement('div');
  t.style.flex = '1';
  const s = document.createElement('button');
  s.type = 'button';
  s.style.cssText = 'min-height:48px;padding:6px 14px;border:0;border-radius:10px;background:#2f6b35;color:#fff;font:700 15px system-ui,sans-serif';
  const depart = c.session.partie.etat;
  let i = 0;
  const aller = (n: number): void => {
    const { session } = c;
    if (n === 0) { if (i) { session.selection.choisir(null); session.partie.remplacer(depart); } }
    else for (let k = i + 1; k <= n; k++) { const f = etapes[k]!.faire; if (f) { session.selection.choisir(null); session.partie.remplacer(f(session.partie.etat)); } }
    i = n;
    t.textContent = `${i + 1} sur ${etapes.length}. ${etapes[i]!.dit}`;
    s.textContent = i === etapes.length - 1 ? 'Revoir' : 'Suite';
  };
  s.onclick = () => aller((i + 1) % etapes.length);
  b.append(t, s);
  document.querySelector('#jeu')!.append(b);
  aller(0);
  if (debut) aller(debut);
}
const fini = (e: EtatJeu): EtatJeu => batiTout(e);
/** Une porte ou une fenêtre : tirée à gauche, rebâtie à droite. */
function ouverture(type: 'porte' | 'fenetre', vers: P, mots: readonly [string, string]): Situation {
  const [la, Une] = mots;
  const vieille = (e: EtatJeu) => chez(e).ouvertures.find((x) => x.type === type)!;
  const combien = (e: EtatJeu): number => chez(e).ouvertures.filter((x) => x.type === type).length;
  return { montrer: async (c) => {
    await construire(c, au(3.5, type === 'porte' ? 3.2 : 2), 4.6);
    bandeau(c, NEUF ? [
      { dit: `${la} est bâtie. Tire-la le long du mur, ou touche Suite.` },
      { dit: `${Une} neuve est en chantier. L’ancienne sert encore.`, faire: (e) => { const v = vieille(e); return combien(e) > 1 ? e : ok(M.poserOuvertureAuPoint(e, type, vers, 1.5, v.largeur, v.style), e); } },
      { dit: 'La neuve est bâtie. Il y en a deux un moment.', faire: fini },
      { dit: 'L’ancienne est démolie, le mur est rebouché. La moitié de ses matériaux revient.', faire: (e) => fini(combien(e) > 1 ? ok(M.supprimerOuverture(e, CHEZ, vieille(e).id), e) : e) },
    ] : [
      { dit: `${la} est bâtie. Tire-la le long du mur, ou touche Suite.` },
      { dit: 'Elle change de place d’un coup, sans travail et sans matériaux.', faire: (e) => ok(M.glisserOuverture(e, CHEZ, vieille(e).id, vers), e) },
    ], 1);
  } };
}
const ESCALIER = { l: au(10, 0) };
export const SITUATIONS: Record<string, Situation> = {
  maison: { montrer: async (c) => { await construire(c, au(3.5, 3), 5); c.session.selection.choisir({ genre: 'maison', maisonId: CHEZ }); await c.attendre(400); } },
  mur: { montrer: async (c) => {
    await construire(c, au(2.6, 3), 5);
    const pousse = (e: EtatJeu): EtatJeu => { const m = chez(e); const w = m.murs!.find((x) => { const [a, b] = [x.a, x.b].map((id) => m.coins!.find((q) => q.id === id)!); return a!.x < 0.1 && b!.x < 0.1; }); return w ? ok(M.deplacerPan(e, CHEZ, w.id, 1.5), e) : e; };
    bandeau(c, [
      { dit: 'Le mur est bâti. Touche la maison, « Agrandir », et tire le mur de gauche ; ou touche Suite.' },
      { dit: 'Le mur neuf est en chantier. L’ancien tient encore.', faire: pousse },
      { dit: 'Le mur neuf est bâti. L’ancien est démoli, et la moitié de ses matériaux revient.', faire: fini },
    ], 1);
  } },
  porte: ouverture('porte', au(6, 6), ['La porte', 'La porte']),
  fenetre: ouverture('fenetre', au(5, 0), ['La fenêtre', 'La fenêtre']),
  sol: { montrer: async (c) => {
    await construire(c, au(3.5, 3), 4.6);
    const change = (e: EtatJeu): EtatJeu => ok(M.changerSol(e, CHEZ, chez(e).pieces[0]!.id, 'pierre'), e);
    bandeau(c, NEUF ? [
      { dit: 'Le sol est en terre battue. On veut des dalles de pierre.' },
      { dit: 'C’est un chantier : il faut la pierre, et du travail.', faire: change },
      { dit: 'Le sol neuf est posé.', faire: fini },
    ] : [
      { dit: 'Le sol est en terre battue. On veut des dalles de pierre.' },
      { dit: 'Il change d’un coup, sans travail et sans matériaux.', faire: change },
    ], 1);
  } },
  escalier: { montrer: async (c) => {
    const V = L.ids.voisine;
    const v = ESCALIER.l;
    await construire(c, { x: v.x + 3, y: v.y + 2.5 }, 4);
    if (!NEUF) return bandeau(c, [{ dit: 'Le jeu d’aujourd’hui n’a pas d’escalier.' }]);
    const les = (e: EtatJeu) => (e.maisons.find((m) => m.id === V) as unknown as { liaisons: { id: string; x: number; y: number }[] }).liaisons;
    const avant = les(c.session.partie.etat).map((x) => x.id);
    const X = C as unknown as { poserLiaison(e: EtatJeu, n: number, q: object): M.ResultatDetaille; retirerLiaison(e: EtatJeu, id: string, l: string): M.ResultatDetaille };
    bandeau(c, [
      { dit: 'L’échelle est bâtie, en haut à gauche. Elle ne se déplace pas.' },
      { dit: 'La neuve est en chantier, à droite. On monte encore par l’ancienne.', faire: (e) => ok(X.poserLiaison(e, 0, { forme: 'echelle', richesse: 3, point: { x: v.x + 4.8, y: v.y + 1 } }), e) },
      { dit: 'La neuve est bâtie.', faire: fini },
      { dit: 'L’ancienne est démolie. On n’est jamais bloqué en haut.', faire: (e) => (les(e).length > avant.length ? fini(ok(X.retirerLiaison(e, V, avant[0]!), e)) : e) },
    ], 1);
  } },
  leger: { montrer: async (c) => { await construire(c, au(3.5, 3.6), 3.6); await toucher(c, au(4.2, 4.6)); } },
  lourd: { montrer: async (c) => { await construire(c, au(3.5, 2.4), 3.6); await toucher(c, au(5.5, 1.3)); } },
  feu: { montrer: async (c) => { await construire(c, au(3.5, 2.4), 3.6); await toucher(c, au(3.1, 0.7)); } },
  lourds: { montrer: (c) => construire(c, { x: L.rangs.x + 4, y: L.rangs.y + 5.6 }, 5.2) },
  legers: { montrer: (c) => construire(c, { x: L.rangs.x + 13.6, y: L.rangs.y + 4.4 }, 5.2) },
  puits: { montrer: async (c) => { await construire(c, au(8.4, 4), 3.6); await toucher(c, au(8.6, 4)); } },
};
