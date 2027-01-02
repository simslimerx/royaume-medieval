import type { Affichage, EtatJeu } from './jeu/contrat';
import type { Session } from './jeu/interface/session';
import { deserialiser } from './modele';
import * as S from './simulation';
import brutes from './maquette-bases.json';

/** L'essai des meubles neufs : le jeu en ligne à gauche, qui ne les connaît pas, celui du lot 7 à droite. */
interface Aide { session: Session; attendre(ms: number): Promise<void>; ici(): boolean }
export interface Situation { etat?(e: EtatJeu): EtatJeu; montrer(c: Aide): Promise<unknown> }
type P = { x: number; y: number };
type Logis = { maison: string; salle: P; chambre: P; poulie: P };
const B = brutes as unknown as { lieux: Record<string, P & { k: number }> & { presentoirs: Record<string, P>; logis: Logis[] } } & Record<string, string>;
const lire = (k: string) => (): EtatJeu => { const r = deserialiser(B[k] as unknown as string); if (!r.ok) throw new Error(r.raison); return r.etat; };
type Moteur = { rendre(e: EtatJeu, c: unknown, a: Affichage, t: number): unknown };
async function voir(c: Aide, q: P, k: number, maison?: string): Promise<void> {
  if (maison) { const { moteur } = (window as unknown as { jeu: { moteur: Moteur } }).jeu; const rendre = moteur.rendre.bind(moteur); moteur.rendre = (e, cam, a, t) => rendre(e, cam, { ...a, toitsOuverts: [maison] }, t); }
  c.session.partie.reglerVitesse(0);
  c.session.camera.recadrer({ x0: q.x - k, y0: q.y - k, x1: q.x + k, y1: q.y + k }, { marge: 0, anime: false });
  await c.attendre(600);
}
/** Les quatre richesses : simple et bon en haut, beau et superbe en bas. */
const sorte = (f: string, base = 'sortes'): Situation => ({ etat: lire(base), montrer: (c) => voir(c, B.lieux[f]!, B.lieux[f]!.k * 0.82) });
const presentoirs = (a: string, b: string): Situation => ({ etat: lire('presentoirs'), montrer: (c) => { const [p, q] = [B.lieux.presentoirs[a]!, B.lieux.presentoirs[b]!]; return voir(c, { x: p.x, y: (p.y + q.y) / 2 }, 2.7); } });
const maison = (r: 0 | 1, moment: 'jour' | 'nuit', ou: 'salle' | 'chambre' | 'poulie' | 'tout', k: number): Situation => ({
  etat: lire(`${moment}${r ? 3 : 0}`),
  montrer: (c) => { const l = B.lieux.logis[r]!; return voir(c, ou === 'tout' ? { x: (l.salle.x + l.chambre.x) / 2, y: l.salle.y } : l[ou], k, ou === 'poulie' ? undefined : l.maison); },
});
export const SITUATIONS: Record<string, Situation> = {
  lits: sorte('lits_superposes'),
  malle: sorte('malle_basse'),
  banc: sorte('banc_coffre'),
  poele: sorte('poele'),
  paravent: sorte('paravent'),
  panier: sorte('panier_chat'),
  poulie: maison(0, 'jour', 'poulie', 1.7),
  poulies: maison(1, 'jour', 'poulie', 1.7),
  presentoirs1: presentoirs('presentoir_outils', 'presentoir_ratelier'),
  presentoirs2: presentoirs('presentoir_armurier', 'presentoir_table'),
  maison: maison(0, 'jour', 'tout', 6.6),
  maisons: maison(1, 'jour', 'tout', 6.6),
  nuitpoele: maison(1, 'nuit', 'salle', 3.6),
  nuitlits: maison(1, 'nuit', 'chambre', 3.4),
  lanternes: sorte('lanterne', 'nuit'),
  ranger: {
    etat: lire('sortes'),
    montrer: async (c) => {
      const q = B.lieux['malle_basse']!;
      await voir(c, q, q.k);
      if (!('activerDemeures' in S)) return;
      [...document.querySelectorAll<HTMLElement>('.outils button[data-commande="construire"]')].find((x) => x.getClientRects().length > 0)?.click();
      await c.attendre(400);
      (c.session as unknown as { ouvrir(x: null): void }).ouvrir(null);
      await c.attendre(400);
      await voir(c, q, q.k);
      const m = c.session.partie.etat.meubles.find((x) => x.type === 'malle_basse')!;
      c.session.modifier(c.session.camera.versEcran({ x: m.x, y: m.y }));
      await c.attendre(400);
    },
  },
};
