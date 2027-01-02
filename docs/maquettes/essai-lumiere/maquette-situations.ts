import type { Affichage, EtatJeu } from './jeu/contrat';
import type { Session } from './jeu/interface/session';
import * as M from './modele';
import brutes from './maquette-bases.json';

/** L'essai de la lumière : le jeu en ligne à gauche, celui du lot 3 à droite, sur la même maison, la nuit. */
interface Aide { session: Session; attendre(ms: number): Promise<void>; cle(k: string): Promise<boolean>; mot(m: string): Promise<boolean>; page(nom: string, rubrique?: string): Promise<void>; ici(): boolean }
export interface Situation { etat?(e: EtatJeu): EtatJeu; montrer(c: Aide): Promise<unknown> }
type P = { x: number; y: number };
const B = brutes as unknown as { lieux: { aubin: string; maison: string; milieu: P; gauche: P } } & Record<string, string | undefined>;
const lire = (k: string) => (): EtatJeu => { const r = M.deserialiser(B[k] ?? B['nuit']!); if (!r.ok) throw new Error(r.raison); return r.etat; };
type Moteur = { rendre(e: EtatJeu, c: unknown, a: Affichage, t: number): unknown };
/** Toit ouvert ; au sous-sol, le niveau est demandé au moteur comme le fera le lot des étages. */
function montrerAuMoteur(n: number, ouvert: boolean): void {
  const { moteur } = (window as unknown as { jeu: { moteur: Moteur } }).jeu;
  const rendre = moteur.rendre.bind(moteur);
  const { maison } = B.lieux;
  const voir = (M as unknown as { vueDuNiveau?: (e: EtatJeu, n: number, id: string) => EtatJeu }).vueDuNiveau;
  let vu: { maisons: unknown; meubles: unknown; r: EtatJeu } | null = null;
  const vue = (e: EtatJeu): EtatJeu => {
    if (!vu || vu.maisons !== e.maisons || vu.meubles !== e.meubles) { const r = voir!(e, n, maison); vu = { maisons: e.maisons, meubles: e.meubles, r: { ...r, meubles: r.meubles.map((m) => { const { auNiveau: _n, ...x } = m as typeof m & { auNiveau?: number }; return x; }) } }; }
    return { ...vu.r, horloge: e.horloge };
  };
  moteur.rendre = (e, c, a, t) => rendre(e, c, { ...a, ...(ouvert && { toitsOuverts: [maison] }), ...(n && voir && { apercu: vue(e), etage: { lieu: maison, n } }) }, t);
}
const scene = (k: string, n = 0, ouvert = true, centre: P = { x: 0, y: 0.6 }, cote = 5.4): Situation => ({
  etat: lire(k),
  montrer: async (c) => {
    montrerAuMoteur(n, ouvert);
    c.session.partie.reglerVitesse(0);
    const q = { x: B.lieux.milieu.x + centre.x, y: B.lieux.milieu.y + centre.y };
    c.session.camera.recadrer({ x0: q.x - cote, y0: q.y - cote, x1: q.x + cote, y1: q.y + cote }, { marge: 0, anime: false });
    await c.attendre(900);
  },
});
/** La place Lumière en haut de l'écran : ses tuiles tiennent toutes dessous. */
const montrerLumiere = (): void => void [...document.querySelectorAll<HTMLElement>('[data-cle$="/lumiere"]')].find((x) => x.getClientRects().length > 0)?.scrollIntoView({ block: 'start', behavior: 'instant' });
/** La place « Lumière », dans Royaume, Domaine, Équipement ; `cles` : ce que l'on touche ensuite. */
const place = (k: string, ...cles: string[]): Situation => ({ etat: lire(k), montrer: async (c) => { c.session.partie.reglerVitesse(0); await c.page('Équipement', 'Domaine'); if ('vueDuNiveau' in M) for (const x of cles) await c.cle(x); montrerLumiere(); } });
/** Le doigt tenu sur la lanterne posée, en Agir, toit ouvert ; `cran` : ce que l'on choisit ensuite. */
const posee = (cran?: string): Situation => ({
  etat: lire('choix'),
  montrer: async (c) => {
    const s = c.session;
    await scene('choix', 0, true, { x: -1, y: 1.4 }, 3.6).montrer(c);
    if (!('vueDuNiveau' in M)) return;
    s.changerOutil('agir');
    // Le doigt ne touche dedans que si le jeu lui-même sait le toit ouvert.
    const t = s as unknown as { toits: Set<string>; basculerToitDe(id: string): void };
    if (!t.toits.has(B.lieux.maison)) t.basculerToitDe(B.lieux.maison);
    await c.attendre(300);
    const m = s.partie.etat.meubles.find((x) => x.type === 'lanterne')!;
    const h = s.partie.etat.maisons.find((x) => x.id === B.lieux.maison)!;
    (s as unknown as { derouler(p: P): void }).derouler(s.camera.versEcran({ x: h.x + m.x, y: h.y + m.y }));
    await c.attendre(700);
    if (cran) { [...document.querySelectorAll<HTMLElement>('.roulette button')].find((x) => x.textContent!.replace(/\u00a0/g, ' ').includes(cran))?.click(); await c.attendre(600); }
  },
});
/** La même place, dans la fiche d'un de ses gens. */
const chezAubin: Situation = { etat: lire('pleines'), montrer: async (c) => { c.session.partie.reglerVitesse(0); if (!('vueDuNiveau' in M)) return; await c.page('Mes gens', 'Gens'); await c.mot('Mes gens'); for (const x of [`gens-fiche/${B.lieux.aubin}`, `equipement/${B.lieux.aubin}`, `place/${B.lieux.aubin}/lumiere`]) await c.cle(x); montrerLumiere(); } };
export const SITUATIONS: Record<string, Situation> = {
  dehors: scene('nuit', 0, false, { x: 4, y: 0.4 }, 2.6),
  dedans: scene('nuit', 0, true, { x: 4, y: 0.4 }, 2.6),
  portes: scene('portes', 0, true, { x: -0.4, y: 1 }, 3.6),
  place: place('sans', 'place/joueur/lumiere'),
  mise: place('pleines', 'place/joueur/lumiere'),
  ou: place('pleines', 'place/joueur/lumiere', 'bougies/joueur'),
  vides: place('vides', 'place/joueur/lumiere'),
  aubin: chezAubin,
  choix: posee(),
  eteinte: posee('Éteinte'),
  lampes: scene('avec', 0, true, { x: 2, y: 3 }, 4.6),
  sanslampe: scene('sans', 0, true, { x: 2, y: 3 }, 4.6),
  rien: scene('rien', -1),
  torche: scene('torche', -1),
  simple: scene('simple', -1),
  superbe: scene('superbe', -1),
  posees: scene('posees', -1),
  fond: scene('fond', -2),
};
